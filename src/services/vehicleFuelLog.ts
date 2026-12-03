import { useExpensesStore } from '@/store/expensesStore';
import { useVehiclesStore } from '@/store/vehiclesStore';
import { FUEL_TYPE_LABEL, type FuelType, type Vehicle, type VehicleMaintenance } from '@/types/vehicles';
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
  money?: { cost?: number; linkExpenseId?: string | null; payer?: string },
): void {
  const vehicle = useVehiclesStore.getState().vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) return;
  // Ten sam rodzaj i dzień już jest (np. drugie "Zapisz") → poprawka tamtego, nie drugi wpis.
  const same = vehicle.maintenance.find((m) => sameMaintDay(m, entry));
  if (same) { editMaintenance(vehicleId, same.id, entry, money); return; }
  const costPart = money?.cost && money.cost > 0 ? attachCost(vehicle, entry, money.cost, money.linkExpenseId, money.payer) : {};
  useVehiclesStore.getState().addMaintenance(vehicleId, { ...entry, ...costPart });
}

/** Poprawka wpisu (daty, terminy, koszt). Koszt: zmiana kwoty własnego wydatku albo nowy/podpięty. */
export function editMaintenance(
  vehicleId: string,
  entryId: string,
  patch: Partial<Omit<VehicleMaintenance, 'id' | 'expenseId' | 'linkedExisting' | 'cost'>>,
  money?: { cost?: number; linkExpenseId?: string | null; payer?: string },
): void {
  const vehicle = useVehiclesStore.getState().vehicles.find((v) => v.id === vehicleId);
  const prev = vehicle?.maintenance.find((m) => m.id === entryId);
  if (!vehicle || !prev) return;
  const next = { ...prev, ...patch };
  let costPart: Partial<VehicleMaintenance> = {};
  const cost = money?.cost && money.cost > 0 ? money.cost : 0;
  const st = useExpensesStore.getState();
  const own = prev.expenseId && !prev.linkedExisting ? st.expenses.find((e) => e.id === prev.expenseId) : undefined;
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
