import { useExpensesStore } from '@/store/expensesStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { FUEL_TYPE_LABEL, type FuelType, type MaintItem, type Vehicle, type VehicleMaintenance } from '@/types/vehicles';
import { itemsCost } from '@/utils/vehicleItems';
import { PARTS_CATEGORY } from '@/utils/vehicleMatch';
import { maintKindOf, sameMaintDay } from '@/utils/vehicleDeadlines';
import { offerUndo } from '@/services/undo';
import { zl } from '@/utils/money';

function genId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

// Jedno "Zatankuj" = przebieg+typ+litry+kwota RAZEM (patrz src/types/vehicles.ts —
// to jest ULEPSZENIE względem sapp, który trzyma te dane osobno). Tworzy PRAWDZIWY,
// otagowany `Expense` (synchronicznie, ten sam offline-first wzorzec co
// bankCommit.ts) ORAZ `FuelLog` powiązany z nim przez `expenseId` — wydatek wpada w
// ISTNIEJĄCE agregaty Finansów (saldo, Stałe/Zmienne, Ostatnie transakcje) za darmo,
// bo tag pojazdu już jest tym czego `expenseMatchesVehicle` szuka.
export function logFuelFillUp(
  vehicleId: string,
  input: { date: string; odometerKm: number; fuelType: FuelType; liters: number; amount: number; partial?: boolean },
): void {
  const vehicle = useVehiclesStore.getState().vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) return;

  const now = new Date().toISOString();
  const expenseId = genId();
  const tags = ['paliwo', vehicle.tag].filter((t, i, arr) => t && arr.indexOf(t) === i);
  useExpensesStore.getState().addExpense({
    id: expenseId,
    type: 'expense',
    amount: input.amount,
    date: input.date,
    note: `Tankowanie · ${FUEL_TYPE_LABEL[input.fuelType]} · ${vehicle.name}`,
    tags,
    // Przypięty do TEGO pojazdu (2026-11-29) — przy kilku autach tankowanie drugiego nie wpada
    // głównemu przez "wygląda jak paliwo" (utils/vehicleMatch.ts expenseMatchesVehicle).
    vehicleId: vehicle.id,
    source: 'manual',
    createdAt: now,
    updatedAt: now,
  });

  useVehiclesStore.getState().addFuelLog(vehicleId, {
    date: input.date,
    odometerKm: input.odometerKm,
    fuelType: input.fuelType,
    liters: input.liters,
    amount: input.amount,
    expenseId,
    ...(input.partial ? { partial: true } : {}),
  });
}

// Przełącz "do pełna" / "dolewka" na zapisanym tankowaniu (2026-12-03) — stuknięcie w
// liście tankowań. Spalanie przelicza się samo (fuelSegments).
export function setFuelPartial(vehicleId: string, entryId: string, partial: boolean): void {
  const st = useVehiclesStore.getState();
  const v = st.vehicles.find((x) => x.id === vehicleId);
  if (!v) return;
  st.updateVehicle(vehicleId, {
    fuelLog: v.fuelLog.map((f) => {
      if (f.id !== entryId) return f;
      const { partial: _p, ...rest } = f;
      return partial ? { ...rest, partial: true } : rest;
    }),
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
  input: { date: string; odometerKm: number; fuelType: FuelType; liters: number; amount: number; partial?: boolean },
): void {
  const vehicle = useVehiclesStore.getState().vehicles.find((v) => v.id === vehicleId);
  const exp = useExpensesStore.getState().expenses.find((e) => e.id === expenseId);
  if (!vehicle || !exp) return;
  const tags = [...(exp.tags ?? [])];
  for (const t of ['paliwo', vehicle.tag]) if (t && !tags.some((x) => x.toLowerCase() === t.toLowerCase())) tags.push(t);
  useExpensesStore.getState().updateExpense(expenseId, {
    tags,
    vehicleId: vehicle.id,
    ...(Math.abs(exp.amount - input.amount) > 0.001 ? { amount: input.amount } : {}),
    updatedAt: new Date().toISOString(),
  });
  useVehiclesStore.getState().addFuelLog(vehicleId, { ...input, expenseId, linkedExisting: true });
}

// Usuwa wpis tankowania I powiązany wydatek razem — inaczej user widziałby "duch"
// wydatku w Finansach bez możliwości powiązania go z niczym.
export function deleteFuelLogEntry(vehicleId: string, entryId: string): void {
  const vehicle = useVehiclesStore.getState().vehicles.find((v) => v.id === vehicleId);
  const entry = vehicle?.fuelLog.find((f) => f.id === entryId);
  if (!entry) return;
  const exp = entry.expenseId && !entry.linkedExisting
    ? useExpensesStore.getState().expenses.find((e) => e.id === entry.expenseId)
    : undefined;
  useVehiclesStore.getState().deleteFuelLog(vehicleId, entryId);
  if (exp) useExpensesStore.getState().deleteExpense(exp.id);
  // "Cofnij" (2026-11-14) — wraca wpis tankowania i jego wydatek (to samo id).
  offerUndo(`Usunięto tankowanie · ${zl(entry.amount)}`, () => {
    restoreVehicleEntry(vehicleId, 'fuelLog', entry);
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
  const exp = entry.expenseId && !entry.linkedExisting
    ? useExpensesStore.getState().expenses.find((e) => e.id === entry.expenseId)
    : undefined;
  useVehiclesStore.getState().deleteMaintenance(vehicleId, entryId);
  if (exp) useExpensesStore.getState().deleteExpense(exp.id);
  offerUndo(`Usunięto: ${entry.label}`, () => {
    restoreVehicleEntry(vehicleId, 'maintenance', entry);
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

/** Pozycje użyte w aucie liczą się do kosztów auta: kategoria „Części i motoryzacja”, jeśli pozycja nie ma innej. */
function markPartsItems(items: MaintItem[]): void {
  const st = useExpensesStore.getState();
  for (const id of new Set(items.map((x) => x.expenseId))) {
    const e = st.expenses.find((x) => x.id === id);
    if (!e?.receiptItems) continue;
    const names = new Set(items.filter((x) => x.expenseId === id).map((x) => x.name));
    let changed = false;
    const receiptItems = e.receiptItems.map((it) => {
      if (!names.has(it.name) || it.nonFoodCategory || it.foodSubcat) return it;
      changed = true; return { ...it, nonFoodCategory: PARTS_CATEGORY };
    });
    if (changed) st.updateExpense(id, { receiptItems, updatedAt: new Date().toISOString() });
  }
}

function attachCost(vehicle: Vehicle, entry: Pick<VehicleMaintenance, 'label' | 'kind' | 'date'>, cost: number, linkExpenseId?: string | null, payer?: string): Pick<VehicleMaintenance, 'expenseId' | 'linkedExisting' | 'cost'> {
  const st = useExpensesStore.getState();
  const now = new Date().toISOString();
  const f = maintExpenseFields(vehicle, entry);
  const existing = linkExpenseId ? st.expenses.find((e) => e.id === linkExpenseId) : undefined;
  if (existing) {
    const tags = [...(existing.tags ?? [])];
    for (const t of f.tags) if (!tags.some((x) => x.toLowerCase() === t.toLowerCase())) tags.push(t);
    st.updateExpense(existing.id, { tags, vehicleId: vehicle.id, ...(payer ? payerField(payer) : {}), updatedAt: now });
    return { expenseId: existing.id, linkedExisting: true, cost };
  }
  const expenseId = genId();
  st.addExpense({
    id: expenseId, type: 'expense', amount: cost, date: entry.date.slice(0, 10), ...f,
    vehicleId: vehicle.id, ...payerField(payer), source: 'manual', createdAt: now, updatedAt: now,
  });
  return { expenseId, cost };
}

export function logMaintenance(
  vehicleId: string,
  entry: Omit<VehicleMaintenance, 'id' | 'expenseId' | 'linkedExisting' | 'cost'>,
  money?: MaintMoney,
): void {
  const vehicle = useVehiclesStore.getState().vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) return;
  // Ten sam rodzaj i dzień już jest (np. drugie "Zapisz") → poprawka tamtego, nie drugi wpis.
  const same = vehicle.maintenance.find((m) => sameMaintDay(m, entry));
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
  const prev = vehicle?.maintenance.find((m) => m.id === entryId);
  if (!vehicle || !prev) return;
  const next = { ...prev, ...patch };
  let costPart: Partial<VehicleMaintenance> = {};
  const cost = money?.cost && money.cost > 0 ? money.cost : 0;
  const st = useExpensesStore.getState();
  const own = prev.expenseId && !prev.linkedExisting ? st.expenses.find((e) => e.id === prev.expenseId) : undefined;
  // z paragonu: własny wydatek wpisu (gdyby był) znika — koszt jest już w paragonie
  if (money?.items?.length) {
    markPartsItems(money.items);
    let extraPart: Partial<VehicleMaintenance> = {};
    if (cost && own) st.updateExpense(own.id, { amount: cost, date: next.date.slice(0, 10), ...(money.payer ? payerField(money.payer) : {}), updatedAt: new Date().toISOString() });
    else if (cost && !prev.expenseId) extraPart = attachCost(vehicle, next, cost, money.linkExpenseId, money.payer);
    else if (!cost && own) { st.deleteExpense(own.id); extraPart = { expenseId: undefined }; }
    else if (!cost && prev.linkedExisting) extraPart = { expenseId: undefined, linkedExisting: undefined };
    useVehiclesStore.getState().updateMaintenance(vehicleId, entryId, { ...patch, ...extraPart, items: money.items, cost: r2c(itemsCost(money.items) + cost) });
    return;
  }
  if (prev.items?.length) costPart = { items: undefined, cost: undefined };
  if (cost && own) {
    st.updateExpense(own.id, { amount: cost, date: next.date.slice(0, 10), ...(money?.payer ? payerField(money.payer) : {}), updatedAt: new Date().toISOString() });
    costPart = { cost };
  } else if (cost && !prev.expenseId) {
    costPart = attachCost(vehicle, next, cost, money?.linkExpenseId, money?.payer);
  } else if (!cost && own) {
    st.deleteExpense(own.id);
    costPart = { cost: undefined, expenseId: undefined };
  } else if (cost) {
    costPart = { cost };
    // podpięta płatność (np. z banku) — zmiana płatnika też na niej
    const linked = prev.expenseId ? st.expenses.find((e) => e.id === prev.expenseId) : undefined;
    if (linked && money?.payer) st.updateExpense(linked.id, { ...payerField(money.payer), updatedAt: new Date().toISOString() });
  }
  useVehiclesStore.getState().updateMaintenance(vehicleId, entryId, { ...patch, ...costPart });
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
