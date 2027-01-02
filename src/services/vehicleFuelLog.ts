import { useExpensesStore } from '@/store/expensesStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { FUEL_TYPE_LABEL, type FuelInput, type FuelLog, type FuelType, type LinkAdded, type MaintItem, type Vehicle, type VehicleMaintenance } from '@/types/vehicles';
import { itemsCost } from '@/utils/vehicleItems';
import { PARTS_CATEGORY } from '@/utils/vehicleMatch';
import { maintKindOf, sameMaint } from '@/utils/vehicleDeadlines';
import { offerUndo } from '@/services/undo';
import { zl } from '@/utils/money';
import { todayISO } from '@/utils/date';
import { addDaysISO } from '@/utils/etat';
import type { Expense } from '@/types/finances';

function genId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** Pola nieobowiązkowe tylko wtedy, gdy coś w nich jest (Firestore nie przyjmuje `undefined`). */
const extras = (i: FuelInput): Partial<FuelLog> => ({
  ...(i.partial ? { partial: true } : {}), ...(i.station ? { station: i.station } : {}), ...(i.discount && i.discount > 0 ? { discount: i.discount } : {}),
});

function addFuelExpense(vehicle: Vehicle, input: { date: string; fuelType: FuelType; amount: number; station?: string }): string {
  const now = new Date().toISOString();
  const expenseId = genId();
  const tags = ['paliwo', vehicle.tag].filter((t, i, arr) => t && arr.indexOf(t) === i);
  useExpensesStore.getState().addExpense({
    id: expenseId,
    type: 'expense',
    amount: input.amount,
    date: input.date,
    note: `Tankowanie · ${FUEL_TYPE_LABEL[input.fuelType]} · ${vehicle.name}`,
    ...(input.station ? { storeName: input.station } : {}),
    tags,
    // Przypięty do TEGO pojazdu (2026-11-29) — przy kilku autach tankowanie drugiego nie wpada
    // głównemu przez "wygląda jak paliwo" (utils/vehicleMatch.ts expenseMatchesVehicle).
    vehicleId: vehicle.id,
    source: 'manual',
    createdAt: now,
    updatedAt: now,
  });
  return expenseId;
}

// Jedno "Zatankuj" = przebieg+typ+litry+kwota RAZEM (patrz src/types/vehicles.ts —
// to jest ULEPSZENIE względem sapp, który trzyma te dane osobno). Tworzy PRAWDZIWY,
// otagowany `Expense` (synchronicznie, ten sam offline-first wzorzec co
// bankCommit.ts) ORAZ `FuelLog` powiązany z nim przez `expenseId` — wydatek wpada w
// ISTNIEJĄCE agregaty Finansów (saldo, Stałe/Zmienne, Ostatnie transakcje) za darmo,
// bo tag pojazdu już jest tym czego `expenseMatchesVehicle` szuka.
export function logFuelFillUp(
  vehicleId: string,
  input: FuelInput,
): void {
  const vehicle = useVehiclesStore.getState().vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) return;

  const expenseId = addFuelExpense(vehicle, input);
  useVehiclesStore.getState().addFuelLog(vehicleId, {
    date: input.date,
    odometerKm: input.odometerKm,
    fuelType: input.fuelType,
    liters: input.liters,
    amount: input.amount,
    expenseId,
    ...extras(input),
  });
}

/**
 * Poprawka zapisanego tankowania (2026-12-26, przegląd UX: dało się je tylko usunąć). Kwota idzie też do wydatku;
 * data i nazwa paliwa tylko wtedy, gdy ten wydatek utworzył sam formularz (płatność z banku ma własną datę).
 */
export function updateFuelLogEntry(
  vehicleId: string, entryId: string,
  input: FuelInput,
): void {
  const st = useVehiclesStore.getState();
  const v = st.vehicles.find((x) => x.id === vehicleId);
  const old = v?.fuelLog.find((f) => f.id === entryId);
  if (!v || !old) return;
  const { partial: _p, ownAmount: _o, station: _s, discount: _d, ...rest } = old;
  const { partial: _p2, station: _s2, discount: _d2, ...vals } = input;
  const exp = old.expenseId ? useExpensesStore.getState().expenses.find((e) => e.id === old.expenseId) : undefined;
  const save = (extra: Partial<FuelLog>) => st.updateVehicle(vehicleId, { fuelLog: v.fuelLog.map((f) => (f.id === entryId ? { ...rest, ...vals, ...extras(input), ...extra } : f)) });
  // Wydatek skasowany w Finansach, a kwota poprawiona (2026-12-27) → nowy wydatek; inaczej koszt auta zostałby 0 zł.
  if (!exp && old.expenseId && Math.abs(old.amount - input.amount) > 0.001) {
    save({ expenseId: addFuelExpense(v, input), linkedExisting: undefined, linkAdded: undefined });
    return;
  }
  save(exp && keepsOwnAmount(exp, input.amount) ? { ownAmount: true } : {});
  if (!exp) return;
  const own = !!ownExpense(old);
  useExpensesStore.getState().updateExpense(exp.id, {
    ...(realPayment(exp) || Math.abs(exp.amount - input.amount) < 0.001 ? {} : { amount: input.amount }),
    ...(own ? { date: input.date } : {}),
    ...(own && exp.note?.startsWith('Tankowanie · ') ? { note: `Tankowanie · ${FUEL_TYPE_LABEL[input.fuelType]} · ${v.name}` } : {}),
    ...(own && (input.station || old.station) ? { storeName: input.station } : {}),
    updatedAt: new Date().toISOString(),
  });
}

// Uzupełnia tankowanie dla wydatku, który JUŻ jest (np. Orlen złapany z
// powiadomienia banku, 2026-11-12, user: "przy wydatku automatycznym z
// tankowania muszę mieć formularz tankowania") — bez drugiego wydatku: FuelLog
// wskazuje istniejący, a wydatek dostaje tagi 'paliwo' + tag pojazdu (i
// ewentualnie poprawioną kwotę z formularza).
export function logFuelForExistingExpense(
  vehicleId: string,
  expenseId: string,
  input: FuelInput,
): void {
  const vehicle = useVehiclesStore.getState().vehicles.find((v) => v.id === vehicleId);
  const exp = useExpensesStore.getState().expenses.find((e) => e.id === expenseId);
  if (!vehicle || !exp) return;
  const tags = [...(exp.tags ?? [])];
  for (const t of ['paliwo', vehicle.tag]) if (t && !tags.some((x) => x.toLowerCase() === t.toLowerCase())) tags.push(t);
  useExpensesStore.getState().updateExpense(expenseId, {
    tags,
    vehicleId: vehicle.id,
    // Kwota z banku i z paragonu zostaje (2026-12-27: 252,35 z hot dogiem spadało do 230,36 i saldo rosło).
    // Obca waluta bez kwoty w zł: wpisana tutaj ją rozstrzyga.
    ...(realPayment(exp) || Math.abs(exp.amount - input.amount) < 0.001 ? {} : { amount: input.amount, originalAmount: undefined, originalCurrency: undefined }),
    updatedAt: new Date().toISOString(),
  });
  useVehiclesStore.getState().addFuelLog(vehicleId, {
    date: input.date, odometerKm: input.odometerKm, fuelType: input.fuelType, liters: input.liters, amount: input.amount, ...extras(input),
    expenseId, linkedExisting: true, linkAdded: linkAddedTo(exp, vehicle.id, tags),
    ...(keepsOwnAmount(exp, input.amount) ? { ownAmount: true } : {}),
  });
}

/** Prawdziwa płatność (bank albo paragon) z kwotą w zł — formularz auta jej nie zmienia. */
const realPayment = (e: Expense) => (!!e.bankMatched && e.amount > 0) || !!e.receiptItems?.length;
const keepsOwnAmount = (e: Expense, amount: number) => realPayment(e) && Math.abs(e.amount - amount) > 0.001;

/** Co podpięcie dopisze do płatności: przypięcie do auta i brakujące tagi. */
function linkAddedTo(e: Expense, vehicleId: string, nextTags: string[]): LinkAdded {
  const had = e.tags ?? [];
  return { ...(e.vehicleId !== vehicleId ? { pin: true } : {}), tags: nextTags.filter((t) => !had.includes(t)) };
}
/** Usunięty / odpięty wpis zdejmuje z płatności to, co sam dopisał; zwraca funkcję, która to oddaje („Cofnij”). */
function unlinkPayment(entry: { id: string; expenseId?: string; linkedExisting?: boolean; linkAdded?: LinkAdded }, vehicleId: string): (() => void) | undefined {
  const a = entry.linkAdded;
  if (!entry.expenseId || !entry.linkedExisting || !a) return undefined;
  const id = entry.expenseId;
  if (useVehiclesStore.getState().vehicles.some((v) => [...v.fuelLog, ...v.maintenance].some((x) => x.id !== entry.id && x.expenseId === id))) return undefined;
  const st = useExpensesStore.getState();
  const e = st.expenses.find((x) => x.id === id);
  if (!e) return undefined;
  const before = { vehicleId: e.vehicleId, tags: e.tags };
  st.updateExpense(id, {
    tags: (e.tags ?? []).filter((t) => !a.tags?.includes(t)),
    ...(a.pin && e.vehicleId === vehicleId ? { vehicleId: null } : {}),
    updatedAt: new Date().toISOString(),
  });
  return () => useExpensesStore.getState().updateExpense(id, { ...before, updatedAt: new Date().toISOString() });
}

// Wydatek utworzony przez wpis auta. Potwierdzony przez bank albo z paragonem = prawdziwa płatność: usunięcie wpisu
// tylko go odpina (2026-12-26 — kasowało zapłacone pieniądze z Finansów).
function ownExpense(entry: { expenseId?: string; linkedExisting?: boolean }): Expense | undefined {
  if (!entry.expenseId || entry.linkedExisting) return undefined;
  const e = useExpensesStore.getState().expenses.find((x) => x.id === entry.expenseId);
  return e && !e.bankMatched && !e.receiptItems?.length ? e : undefined;
}

/** Kwota poprawiona w Finansach (albo przez bank) → ta sama w tankowaniu i serwisie. */
export function syncCarCosts(): void {
  const { vehicles } = useVehiclesStore.getState();
  const want = new Set(vehicles.flatMap((v) => [...v.fuelLog, ...v.maintenance].map((x) => x.expenseId)).filter(Boolean));
  if (!want.size) return;
  const amount = new Map(useExpensesStore.getState().expenses.filter((e) => want.has(e.id) && !e.receiptItems?.length && e.amount > 0).map((e) => [e.id, e.amount]));
  const off = (id: string | undefined, x: number | undefined) => { const a = id ? amount.get(id) : undefined; return a != null && Math.abs(a - (x ?? 0)) > 0.004 ? a : null; };
  let changed = false;
  const next = vehicles.map((v) => {
    let hit = false;
    const fuelLog = v.fuelLog.map((f) => { const a = f.ownAmount ? null : off(f.expenseId, f.amount); if (a == null) return f; hit = true; return { ...f, amount: a }; });
    // serwis podpięty pod cudzą płatność bywa jej częścią, a z paragonu ma własną sumę — tych nie ruszamy
    const maintenance = v.maintenance.map((m) => { const a = m.linkedExisting || m.ownAmount || m.items?.length || !m.cost ? null : off(m.expenseId, m.cost); if (a == null) return m; hit = true; return { ...m, cost: a }; });
    if (!hit) return v;
    changed = true;
    return { ...v, fuelLog, maintenance, updatedAt: Date.now() };
  });
  if (changed) useVehiclesStore.setState({ vehicles: next });
}
export function startCarCostSync(): () => void {
  let t: ReturnType<typeof setTimeout> | null = null;
  const run = () => { if (t) clearTimeout(t); t = setTimeout(syncCarCosts, 800); };
  const un = useExpensesStore.subscribe((s, p) => { if (s.expenses !== p.expenses) run(); });
  return () => { un(); if (t) clearTimeout(t); };
}

// Usuwa wpis tankowania I powiązany wydatek razem — inaczej user widziałby "duch"
// wydatku w Finansach bez możliwości powiązania go z niczym.
export function deleteFuelLogEntry(vehicleId: string, entryId: string): void {
  const vehicle = useVehiclesStore.getState().vehicles.find((v) => v.id === vehicleId);
  const entry = vehicle?.fuelLog.find((f) => f.id === entryId);
  if (!entry) return;
  const exp = ownExpense(entry);
  const relink = unlinkPayment(entry, vehicleId);
  useVehiclesStore.getState().deleteFuelLog(vehicleId, entryId);
  if (exp) useExpensesStore.getState().deleteExpense(exp.id);
  // "Cofnij" (2026-11-14) — wraca wpis tankowania i jego wydatek (to samo id).
  offerUndo(`Usunięto tankowanie · ${zl(entry.amount)}`, () => {
    restoreVehicleEntry(vehicleId, 'fuelLog', entry);
    relink?.();
    if (exp) {
      const st = useExpensesStore.getState();
      if (!st.expenses.some((e) => e.id === exp.id)) useExpensesStore.setState({ expenses: [...st.expenses, { ...exp, updatedAt: new Date().toISOString() }] });
    }
  });
}

/** Usunięcie wpisu serwisu z "Cofnij" — razem z wydatkiem, który ten wpis sam utworzył. */
export function deleteMaintenanceEntry(vehicleId: string, entryId: string): void {
  const entry = useVehiclesStore.getState().vehicles.find((v) => v.id === vehicleId)?.maintenance.find((m) => m.id === entryId);
  if (!entry) return;
  const exp = ownExpense(entry);
  const relink = unlinkPayment(entry, vehicleId);
  useVehiclesStore.getState().deleteMaintenance(vehicleId, entryId);
  if (exp) useExpensesStore.getState().deleteExpense(exp.id);
  offerUndo(`Usunięto: ${entry.label}`, () => {
    restoreVehicleEntry(vehicleId, 'maintenance', entry);
    relink?.();
    if (exp) {
      const st = useExpensesStore.getState();
      if (!st.expenses.some((e) => e.id === exp.id)) useExpensesStore.setState({ expenses: [...st.expenses, { ...exp, updatedAt: new Date().toISOString() }] });
    }
  });
}

// Serwis z kosztem (2026-11-29: przegląd, OC, olej — "żeby się dodawało jako wydatek i podpisywało
// pod tag auta, bez dubli z powiadomień"). `linkExpenseId` = płatność, która już jest (np. z banku):
// dostaje tag i pojazd, bez drugiego wydatku. Inaczej nowy wydatek: OC jako ubezpieczenie, reszta
// w "Części i motoryzacja".
function maintExpenseFields(vehicle: Vehicle, entry: Pick<VehicleMaintenance, 'label' | 'kind'>) {
  const kind = maintKindOf(entry);
  const note = kind === 'oc' ? `Ubezpieczenie OC · ${vehicle.name}` : `${entry.label} · ${vehicle.name}`;
  const tags = [vehicle.tag, ...(kind === 'oc' ? ['ubezpieczenie'] : [])].filter((t, i, a) => t && a.indexOf(t) === i);
  return { note, tags, ...(kind === 'oc' ? {} : { expenseCategory: 'części' }) };
}

// `payer` (2026-11-29): kto zapłacił — 'me' / 'partner' / 'gift' / id osoby (utils/payer.ts); np. akumulator
// od poprzedniego właściciela zostaje w książce serwisowej, ale nie w moich wydatkach.
const payerField = (payer?: string) => ({ payer: payer && payer !== 'me' ? payer : undefined });

const r2c = (n: number) => Math.round(n * 100) / 100;
/** `cost` przy `items` = dopłata ponad części z paragonu (np. robocizna) — własny wydatek. */
export type MaintMoney = { cost?: number; linkExpenseId?: string | null; payer?: string; items?: MaintItem[] };

/** Pozycje użyte w aucie liczą się do kosztów auta: kategoria „Części i motoryzacja”, jeśli pozycja nie ma innej.
 *  Do którego pojazdu — liczy `vehicleShare` z wpisów serwisu, nic nie zapisujemy na paragonie. */
function markPartsItems(items: MaintItem[]): void {
  const st = useExpensesStore.getState();
  for (const id of new Set(items.map((x) => x.expenseId))) {
    const e = st.expenses.find((x) => x.id === id);
    if (!e?.receiptItems) continue;
    const names = new Set(items.filter((x) => x.expenseId === id).map((x) => x.name));
    let changed = false;
    const receiptItems = e.receiptItems.map((it) => {
      if (!names.has(it.name) || it.foodSubcat || it.nonFoodCategory) return it;
      changed = true; return { ...it, nonFoodCategory: PARTS_CATEGORY };
    });
    if (changed) st.updateExpense(id, { receiptItems, updatedAt: new Date().toISOString() });
  }
}

function attachCost(vehicle: Vehicle, entry: Pick<VehicleMaintenance, 'label' | 'kind' | 'date'>, cost: number, linkExpenseId?: string | null, payer?: string): Pick<VehicleMaintenance, 'expenseId' | 'linkedExisting' | 'linkAdded' | 'cost'> {
  const st = useExpensesStore.getState();
  const now = new Date().toISOString();
  const f = maintExpenseFields(vehicle, entry);
  // Polisa opłacona z góry (zwykle przed jej początkiem): ta sama kwota co do grosza w ostatnich 45 dniach = już
  // zapłacone, nie drugi wydatek (2026-12-26).
  const day = entry.date.slice(0, 10), today = todayISO();
  const paidEarlier = () => {
    if (maintKindOf(entry) !== 'oc') return undefined;
    const from = addDaysISO(day, -45);
    const used = new Set(useVehiclesStore.getState().vehicles.flatMap((v) => [...v.fuelLog, ...v.maintenance].map((x) => x.expenseId)));
    return st.expenses.find((e) => e.type === 'expense' && e.fvOverride !== 'transfer' && !used.has(e.id) && Math.abs(e.amount - cost) < 0.005 && e.date.slice(0, 10) >= from && e.date.slice(0, 10) <= day);
  };
  const existing = linkExpenseId ? st.expenses.find((e) => e.id === linkExpenseId) : paidEarlier();
  if (existing) {
    const tags = [...(existing.tags ?? [])];
    for (const t of f.tags) if (!tags.some((x) => x.toLowerCase() === t.toLowerCase())) tags.push(t);
    st.updateExpense(existing.id, { tags, vehicleId: vehicle.id, ...(payer ? payerField(payer) : {}), updatedAt: now });
    return { expenseId: existing.id, linkedExisting: true, linkAdded: linkAddedTo(existing, vehicle.id, tags), cost };
  }
  const expenseId = genId();
  st.addExpense({
    id: expenseId, type: 'expense', amount: cost, date: day > today ? today : day, ...f, // zapłacone dziś, choć polisa rusza później
    vehicleId: vehicle.id, ...payerField(payer), source: 'manual', createdAt: now, updatedAt: now,
  });
  return { expenseId, linkedExisting: undefined, linkAdded: undefined, cost };
}

export function logMaintenance(
  vehicleId: string,
  entry: Omit<VehicleMaintenance, 'id' | 'expenseId' | 'linkedExisting' | 'cost'>,
  money?: MaintMoney,
): void {
  const vehicle = useVehiclesStore.getState().vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) return;
  // Ten sam rodzaj i dzień już jest (np. drugie "Zapisz") → poprawka tamtego, nie drugi wpis.
  const same = vehicle.maintenance.find((m) => sameMaint(m, { ...entry, cost: r2c((money?.items?.length ? itemsCost(money.items) : 0) + (money?.cost ?? 0)) || undefined }));
  if (same) { editMaintenance(vehicleId, same.id, entry, money); return; }
  if (money?.items?.length) {
    // części z paragonu (bez nowego wydatku) + ewentualna dopłata (robocizna) jako własny wydatek
    markPartsItems(money.items);
    const extra = money.cost && money.cost > 0 ? attachCost(vehicle, entry, money.cost, money.linkExpenseId, money.payer) : {};
    useVehiclesStore.getState().addMaintenance(vehicleId, { ...entry, ...extra, items: money.items, cost: r2c(itemsCost(money.items) + (money.cost && money.cost > 0 ? money.cost : 0)) });
    return;
  }
  const costPart = money?.cost && money.cost > 0 ? attachCost(vehicle, entry, money.cost, money.linkExpenseId, money.payer) : {};
  useVehiclesStore.getState().addMaintenance(vehicleId, { ...entry, ...costPart });
}

/** Poprawka wpisu (daty, terminy, koszt). Koszt: zmiana kwoty własnego wydatku albo nowy/podpięty. */
export function editMaintenance(
  vehicleId: string,
  entryId: string,
  patch: Partial<Omit<VehicleMaintenance, 'id' | 'expenseId' | 'linkedExisting' | 'cost'>>,
  money?: MaintMoney,
): void {
  const vehicle = useVehiclesStore.getState().vehicles.find((v) => v.id === vehicleId);
  let prev = vehicle?.maintenance.find((m) => m.id === entryId);
  if (!vehicle || !prev) return;
  // Wydatek skasowany w Finansach, a koszt zmieniony albo wybrana inna płatność (2026-12-27) → jak wpis bez wydatku.
  const lost = !!prev.expenseId && !useExpensesStore.getState().expenses.some((e) => e.id === prev!.expenseId);
  if (lost && (money?.linkExpenseId || (money?.cost ?? 0) !== (prev.cost ?? 0))) prev = { ...prev, expenseId: undefined, linkedExisting: undefined, linkAdded: undefined };
  const next = { ...prev, ...patch };
  let costPart: Partial<VehicleMaintenance> = {};
  const cost = money?.cost && money.cost > 0 ? money.cost : 0;
  const st = useExpensesStore.getState();
  const own = prev.expenseId && !prev.linkedExisting ? st.expenses.find((e) => e.id === prev.expenseId) : undefined;
  const real = !!own && !ownExpense(prev); // płatność z banku / paragon — odpinamy, nie kasujemy
  const date = next.date.slice(0, 10) > todayISO() ? todayISO() : next.date.slice(0, 10);
  // data przelewu z banku zostaje; swoją przesuwamy razem z wpisem, gdy user ją zmienił
  const dated = real || next.date.slice(0, 10) === prev.date.slice(0, 10) ? {} : { date };
  // z paragonu: własny wydatek wpisu (gdyby był) znika — koszt jest już w paragonie
  if (money?.items?.length) {
    markPartsItems(money.items);
    let extraPart: Partial<VehicleMaintenance> = {};
    if (cost && own) st.updateExpense(own.id, { ...(real ? {} : { amount: cost }), ...dated, ...(money.payer ? payerField(money.payer) : {}), updatedAt: new Date().toISOString() });
    else if (cost && !prev.expenseId) extraPart = attachCost(vehicle, next, cost, money.linkExpenseId, money.payer);
    else if (!cost && own) { if (!real) st.deleteExpense(own.id); extraPart = { expenseId: undefined }; }
    else if (!cost && prev.linkedExisting) { unlinkPayment(prev, vehicleId); extraPart = { expenseId: undefined, linkedExisting: undefined, linkAdded: undefined }; }
    useVehiclesStore.getState().updateMaintenance(vehicleId, entryId, { ...patch, ...extraPart, items: money.items, cost: r2c(itemsCost(money.items) + cost) });
    return;
  }
  // Usunięte części (2027-01-02: każda gałąź niżej ustawia `costPart` od nowa, więc części wracały do wpisu).
  const noItems = prev.items?.length ? { items: undefined } : {};
  if (prev.items?.length) costPart = { cost: undefined };
  if (cost && own) {
    // Kwota z banku zostaje (2026-12-27) — poprawka dotyczy tylko wpisu serwisu, jak przy tankowaniu.
    st.updateExpense(own.id, { ...(real ? {} : { amount: cost }), ...dated, ...(money?.payer ? payerField(money.payer) : {}), updatedAt: new Date().toISOString() });
    costPart = { cost, ownAmount: real && Math.abs(own.amount - cost) > 0.004 ? true : undefined };
  } else if (cost && !prev.expenseId) {
    costPart = attachCost(vehicle, next, cost, money?.linkExpenseId, money?.payer);
  } else if (money && !cost && own) {
    if (!real) st.deleteExpense(own.id);
    costPart = { cost: undefined, expenseId: undefined };
  } else if (money && !cost && (prev.cost || prev.linkedExisting)) {
    unlinkPayment(prev, vehicleId);
    costPart = { cost: undefined, expenseId: undefined, linkedExisting: undefined, linkAdded: undefined }; // koszt wyczyszczony: podpięta płatność zostaje w Finansach
  } else if (cost) {
    costPart = { cost };
    // podpięta płatność (np. z banku) — zmiana płatnika też na niej
    const linked = prev.expenseId ? st.expenses.find((e) => e.id === prev.expenseId) : undefined;
    if (linked && money?.payer) st.updateExpense(linked.id, { ...payerField(money.payer), updatedAt: new Date().toISOString() });
  }
  useVehiclesStore.getState().updateMaintenance(vehicleId, entryId, { ...patch, ...noItems, ...costPart });
}

/** Wstawia z powrotem usunięty wpis pojazdu (najnowsze pierwsze, jak w liście). */
function restoreVehicleEntry<K extends 'fuelLog' | 'maintenance'>(vehicleId: string, key: K, entry: Vehicle[K][number]): void {
  useVehiclesStore.setState((s) => ({
    vehicles: s.vehicles.map((v) => {
      if (v.id !== vehicleId) return v;
      const list = v[key] as { id: string; date: string }[];
      if (list.some((x) => x.id === entry.id)) return v;
      const next = [...list, entry as { id: string; date: string }].sort((a, b) => b.date.localeCompare(a.date));
      return { ...v, [key]: next, updatedAt: Date.now() };
    }),
  }));
}
