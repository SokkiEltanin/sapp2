import { THRESHOLDS } from './thresholds';
import type { Expense } from '@/types/finances';
import { activeVehicles, type FuelLog, type Vehicle, type VehicleMaintenance, type VehicleKind } from '@/types/vehicles';
import { addMonthsClipped, ymdLocal } from '@/utils/dateMath';
import { odometerReadings, ownReadings } from '@/utils/vehicleDeadlines';
import { isOthersMoney } from '@/utils/payer';
import { netSpent } from '@/utils/refund';
import { isFixedExpense } from '@/utils/fixedVariable';

// Port z sapp (src/utils/vehicleMatch.ts) — adaptowane do sapp2 (bez `Expense.
// vehicleId`/`category` — patrz komentarz w src/types/vehicles.ts). `addMonths`
// WŁASNA implementacja w `dateMath.ts` (sapp używa `date-fns`, sapp2 go nie ma) —
// przycina dzień nieistniejący w docelowym miesiącu zamiast przewijać (ten sam
// fix co sapp's komentarz niżej przy `maintenanceDueMonths` opisuje; wydzielone
// do `dateMath.ts` 2026-11-09, bo port Subskrypcji potrzebował tej samej funkcji
// drugi raz).

export interface CostPerKm {
  value: number;
  kmDelta: number;
  spendDelta: number;
  fromDate: string;
  toDate: string;
}

// Co "wygląda jak paliwo" (tag albo tekst notatki/sklepu) — "bp" jako CAŁE słowo,
// nie fragment innego.
// 2026-11-14 (user: "pójdę na stacji kupić tylko batonika, a każe mi wpisać ile
// paliwa zatankowałem"): sama NAZWA STACJI już nie wystarcza zawsze —
//   • `notFuel` (user: "To nie paliwo") → nigdy,
//   • paragon z pozycjami → paliwo tylko gdy któraś pozycja to paliwo,
//   • sama stacja (bez słów o paliwie) przy kwocie < FUEL_MIN_AMOUNT → nie paliwo.
const FUEL_TAGS = ['paliwo', 'tankowanie', 'benzyna', 'diesel', 'lpg', 'olej napędowy'];
 // domyślny — bieżący w THRESHOLDS.fuelMin (Ustawienia)
const FUEL_WORDS = /paliw|tankow|benzyn|diesel|\blpg\b|olej\s+nap/;
const STATIONS = /orlen|\bbp\b|shell|circle\s*k|\bmoya\b|amic|lotos/;
const FUEL_ITEM = /\bpb\s?9[58]\b|\bbenz\s?9[58]|\bpb\b|\bon\b|diesel|benzyn|\blpg\b|verva|efecta|v-?power|eurosuper|super\s?9[58]|olej\s+nap|paliw|\be(95|98)\b|\bmiles(?:\s*plus|\+)?\s*9[58]\b|adblue/i;
export const isFuelItemName = (name: string) => FUEL_ITEM.test(name);
export function looksLikeFuel(
  e: Pick<Expense, 'tags' | 'note' | 'storeName'> & Partial<Pick<Expense, 'amount' | 'receiptItems' | 'notFuel'>>,
): boolean {
  if (e.notFuel) return false;
  if ((e.tags ?? []).some((t) => FUEL_TAGS.includes(t.toLowerCase()))) return true;
  if (e.receiptItems && e.receiptItems.length > 0) return e.receiptItems.some((it) => isFuelItemName(it.name));
  const txt = `${e.note ?? ''} ${e.storeName ?? ''}`.toLowerCase();
  if (FUEL_WORDS.test(txt)) return true;
  if (!STATIONS.test(txt)) return false;
  return e.amount == null || e.amount >= THRESHOLDS.fuelMin;
}

// Części do auta z paragonu (2026-12-20, user: „zaznaczam, że to do auta — czemu nie nalicza jako wydatek auta?”):
// kategoria „Części i motoryzacja” (`części`, utils/nonFood.ts) na pozycji albo na całym wydatku liczy się do
// GŁÓWNEGO auta — pozycja tylko swoją kwotą (Amazon: pokrowiec 25,99 z 92,81), cały wydatek w całości. Ręczne
// decyzje (przypięty do innego pojazdu / odpięty) wygrywają.
export const PARTS_CATEGORY = 'części';
const r2 = (n: number) => Math.round(n * 100) / 100;

// Lista pojazdów (ustawia store/vehiclesStore.ts): które części z paragonu zużyto przy którym pojeździe i jakie są tagi
// pozostałych (2026-12-27). Liczone z wpisów serwisu, więc usunięcie albo zmiana wpisu od razu oddaje kwotę.
let partUses = new Map<string, { vehicleId: string; name: string; cost: number }[]>();
let vehicleTags: { id: string; tag: string }[] = [];
// Sprzedane (2026-12-28): do dnia sprzedaży paliwo i części bez tagu są auta, które było wtedy główne, także gdy dziś
// główne jest inne. Po tym dniu sprzedany pojazd sam niczego nie łapie; ręczne przypięcie dalej działa.
let sold: { id: string; tag: string; main: boolean; from: string; to: string }[] = [];
const dayOf = (e: Pick<Expense, 'date'>) => (e.date ?? '').slice(0, 10);
const mainFor = (e: Expense, mainId?: string): string | undefined =>
  sold.find((x) => x.main && x.from <= dayOf(e) && dayOf(e) <= x.to)?.id ?? mainId;
/** Pojazd był już sprzedany, albo tag należał wtedy do sprzedanego (to samo „#auto” przeszło na następne). */
function notHis(e: Expense, v: Pick<Vehicle, 'id' | 'tag'> & Partial<Pick<Vehicle, 'ownedSince'>>): boolean {
  const d = dayOf(e), own = sold.find((x) => x.id === v.id);
  if (own) return d > own.to;
  const tag = (v.tag ?? '').toLowerCase().trim();
  return !!tag && !(v.ownedSince && v.ownedSince.slice(0, 10) <= d) && sold.some((x) => x.tag === tag && x.from <= d && d <= x.to);
}
export function setKnownVehicles(vehicles: Vehicle[]): void {
  sold = vehicles.filter((v) => v.soldOn).map((v) => ({ id: v.id, tag: (v.tag ?? '').toLowerCase().trim(), main: v.kind === 'car' && !!v.isMainCar, from: v.ownedSince?.slice(0, 10) ?? '', to: v.soldOn!.slice(0, 10) }))
    .sort((a, b) => a.to.localeCompare(b.to));
  partUses = new Map();
  vehicleTags = vehicles.map((v) => ({ id: v.id, tag: (v.tag ?? '').toLowerCase().trim() })).filter((x) => x.tag);
  for (const v of vehicles) for (const m of v.maintenance ?? []) for (const it of m.items ?? []) {
    const list = partUses.get(it.expenseId) ?? [];
    list.push({ vehicleId: v.id, name: it.name, cost: r2(it.qty * it.unitPrice) });
    partUses.set(it.expenseId, list);
  }
}
const otherTagged = (e: Expense, v: Pick<Vehicle, 'id'>) => vehicleTags.some((x) => x.id !== v.id && (e.tags ?? []).some((t) => t.toLowerCase() === x.tag));
/** Suma pozycji „Części i motoryzacja” (po rabatach pozycji, bez wykluczonych). */
export function partsItemsAmount(e: Pick<Expense, 'receiptItems'>): number {
  return r2((e.receiptItems ?? []).reduce((s, it) => s + (!it.excluded && it.nonFoodCategory === PARTS_CATEGORY ? it.price : 0), 0));
}
function partsEligible(e: Expense, v: Pick<Vehicle, 'id' | 'kind'>, mainId?: string): boolean {
  return e.type === 'expense' && v.id === mainFor(e, mainId) && v.kind === 'car' && !e.vehicleId && !e.vehicleOff?.includes(v.id);
}

// Czy wydatek pasuje do pojazdu? Najpierw ręczne decyzje (vehicleOff / vehicleId,
// 2026-11-15), potem: tag pojazdu na wydatku, LUB prefiks
// #tag/[X] w notatce/sklepie, LUB (tylko dla wyznaczonego głównego samochodu)
// wydatek "wygląda jak paliwo".
export function expenseMatchesVehicle(e: Expense, v: Pick<Vehicle, 'id' | 'kind' | 'tag'>, mainCarId?: string): boolean {
  if (e.type === 'income' || e.fvOverride === 'transfer') return false; // przelew własny to nie koszt auta
  // Ręczne decyzje wygrywają: odpięty od tego pojazdu / przypięty (do tego albo innego).
  if (e.vehicleOff?.includes(v.id)) return false;
  if (e.vehicleId) return e.vehicleId === v.id;
  if (notHis(e, v)) return false;
  const tag = (v.tag ?? '').toLowerCase().trim();
  if (tag) {
    if ((e.tags ?? []).some((t) => t.toLowerCase() === tag)) return true;
    const txt = `${e.note ?? ''} ${e.storeName ?? ''}`.toLowerCase();
    if (txt.includes(`#${tag}`) || txt.includes(`[${tag[0]}]`)) return true;
  }
  if (otherTagged(e, v)) return false; // „Orlen #moto” to nie paliwo głównego auta
  if (v.id === mainFor(e, mainCarId) && v.kind === 'car' && looksLikeFuel(e) && !((v as Vehicle).ownedSince && dayOf(e) < (v as Vehicle).ownedSince!.slice(0, 10))) return true;
  if (partsEligible(e, v, mainCarId) && e.expenseCategory === PARTS_CATEGORY) return true;
  return false;
}

/** Ile z wydatku przypada na pojazd: cały (pasuje) albo tylko pozycje części (główne auto); 0 = nic. */
export function vehicleShare(e: Expense, v: Pick<Vehicle, 'id' | 'kind' | 'tag'>, mainId?: string): number {
  if (e.type === 'income' || e.fvOverride === 'transfer') return 0;
  // Części zużyte przy konkretnym pojeździe (wpisy serwisu) liczą się tylko do niego — sztukami.
  const uses = partUses.get(e.id) ?? [];
  const used = (own: boolean) => r2(uses.reduce((s, u) => s + ((u.vehicleId === v.id) === own ? u.cost : 0), 0));
  if (expenseMatchesVehicle(e, v, mainId)) return Math.max(0, r2(netSpent(e) - used(false)));
  if (e.vehicleOff?.includes(v.id)) return 0;
  // Nieużyta reszta części na paragonie → główne auto.
  const usedParts = r2(uses.reduce((s, u) => s + (e.receiptItems?.some((it) => it.name === u.name && !it.excluded && it.nonFoodCategory === PARTS_CATEGORY) ? u.cost : 0), 0));
  const rest = partsEligible(e, v, mainId) ? Math.max(0, r2(partsItemsAmount(e) - usedParts)) : 0;
  const parts = r2(used(true) + rest);
  return parts > 0 ? Math.max(0, Math.min(r2(netSpent(e) - used(false)), parts)) : 0;
}
/** Ile z kosztu auta to paliwo: na paragonie ze stacji samo paliwo, kawa i hot dog idą do „inne” (jak w Finansach). */
function fuelPart(e: Expense, amt: number, v: Pick<Vehicle, 'id'>): number {
  const fuel = r2((e.receiptItems ?? []).reduce((s, it) => s + (!it.excluded && isFuelItemName(it.name) ? it.price : 0), 0));
  const other = r2((e.receiptItems ?? []).reduce((s, it) => s + (!it.excluded && !isFuelItemName(it.name) && (it.foodSubcat || it.nonFoodCategory) ? it.price : 0), 0));
  // Olej z tego paragonu zużyty przy innym pojeździe jest już odjęty w `amt` — nie odejmuj drugi raz (2026-12-27).
  const gone = r2((partUses.get(e.id) ?? []).reduce((s, u) => s + (u.vehicleId !== v.id ? u.cost : 0), 0));
  return fuel > 0 ? Math.max(0, r2(amt - Math.max(0, other - gone))) : amt; // pozycja bez kategorii zostaje w paliwie, jak w Finansach
}
/** Wydatek liczy się do pojazdu w całości albo częścią (pozycje części). */
export const expenseTouchesVehicle = (e: Expense, v: Pick<Vehicle, 'id' | 'kind' | 'tag'>, mainId?: string): boolean =>
  expenseMatchesVehicle(e, v, mainId) || vehicleShare(e, v, mainId) > 0;

// Samochód który łapie generyczne "wygląda jak paliwo" wydatki — oflagowany
// `isMainCar`, inaczej: dokładnie jeden samochód w ogóle.
type MainPick = Pick<Vehicle, 'id' | 'kind' | 'isMainCar'> & Partial<Pick<Vehicle, 'soldOn'>>;
/** Główne auto w danym roku (podsumowania): sprzedane w tym roku albo później, inaczej dzisiejsze. */
export const mainCarIn = (vehicles: MainPick[], year: string): string | undefined =>
  [...vehicles].filter((v) => v.isMainCar && v.kind === 'car' && v.soldOn && v.soldOn.slice(0, 4) >= year).sort((a, b) => a.soldOn!.localeCompare(b.soldOn!))[0]?.id ?? mainCarId(vehicles);
export function mainCarId(vehicles: MainPick[]): string | undefined {
  const active = activeVehicles(vehicles);
  const flagged = active.find((v) => v.isMainCar && v.kind === 'car');
  if (flagged) return flagged.id;
  const cars = active.filter((v) => v.kind === 'car');
  return cars.length === 1 ? cars[0].id : undefined;
}

/** Dlaczego wydatek liczy się do pojazdu (podpis na liście "Wydatki pojazdu"). */
export function vehicleMatchReason(e: Expense, v: Pick<Vehicle, 'id' | 'kind' | 'tag'>, mainCarId?: string): 'manual' | 'tag' | 'fuel' | 'parts' | null {
  if (!expenseMatchesVehicle(e, v, mainCarId)) return vehicleShare(e, v, mainCarId) > 0 ? 'parts' : null;
  if (e.vehicleId === v.id) return 'manual';
  const tag = (v.tag ?? '').toLowerCase().trim();
  if (tag) {
    if ((e.tags ?? []).some((t) => t.toLowerCase() === tag)) return 'tag';
    const txt = `${e.note ?? ''} ${e.storeName ?? ''}`.toLowerCase();
    if (txt.includes(`#${tag}`) || txt.includes(`[${tag[0]}]`)) return 'tag';
  }
  return looksLikeFuel(e) ? 'fuel' : 'parts';
}

/** Przypięcie / odpięcie wydatku (patch do updateExpense). */
export function attachPatch(e: Pick<Expense, 'vehicleOff'>, vehicleId: string): Pick<Expense, 'vehicleId' | 'vehicleOff'> {
  return { vehicleId, vehicleOff: (e.vehicleOff ?? []).filter((x) => x !== vehicleId) };
}
export function detachPatch(e: Pick<Expense, 'vehicleId' | 'vehicleOff'>, vehicleId: string): Pick<Expense, 'vehicleId' | 'vehicleOff'> {
  return {
    vehicleId: e.vehicleId === vehicleId ? null : e.vehicleId ?? null,
    vehicleOff: [...new Set([...(e.vehicleOff ?? []), vehicleId])],
  };
}

export interface VehicleSummary {
  total: number;
  fuel: number;
  other: number;
  count: number;
  thisMonth: number;
  expenses: Expense[]; // najnowsze pierwsze
  share: Record<string, number>; // id → ile liczy się do pojazdu (mniej niż kwota = same pozycje części)
}

export function summarizeVehicle(v: Pick<Vehicle, 'id' | 'kind' | 'tag'>, expenses: Expense[], mainId?: string, now: Date = new Date()): VehicleSummary {
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const share: Record<string, number> = {};
  const mine = expenses.filter((e) => { const x = vehicleShare(e, v, mainId); if (x > 0 || expenseMatchesVehicle(e, v, mainId)) { share[e.id] = x; return true; } return false; });
  let total = 0, fuel = 0, other = 0, thisMonth = 0;
  for (const e of mine) {
    if (isOthersMoney(e)) continue; // podarowane / zapłacił ktoś inny — widać na liście, nie w kosztach
    const amt = share[e.id]; // same części — tylko ich kwota
    total += amt;
    const f = expenseMatchesVehicle(e, v, mainId) && looksLikeFuel(e) ? fuelPart(e, amt, v) : 0;
    fuel += f; other += amt - f;
    if ((e.date ?? '').slice(0, 7) === ym) thisMonth += amt;
  }
  mine.sort((a, b) => (a.date < b.date ? 1 : -1));
  return { total, fuel, other, count: mine.length, thisMonth, expenses: mine, share };
}

export interface VehicleYearSummary {
  total: number; fuel: number; other: number; count: number;
  prevTotal: number | null;
  deltaPct: number | null;
}

// "Roczne podsumowanie kosztu posiadania" — okno 12 miesięcy wstecz od `now` (nie
// rok kalendarzowy), porównane z KOLEJNYMI 12 miesiącami przed tym oknem.
export function vehicleYearSummary(v: Pick<Vehicle, 'id' | 'kind' | 'tag'>, expenses: Expense[], mainId?: string, now: Date = new Date()): VehicleYearSummary {
  const mine = expenses.filter((e) => expenseTouchesVehicle(e, v, mainId));
  const nowStr = ymdLocal(now);
  const curStart = new Date(now); curStart.setFullYear(curStart.getFullYear() - 1);
  const curStartStr = ymdLocal(curStart);
  const prevStart = new Date(now); prevStart.setFullYear(prevStart.getFullYear() - 2);
  const prevStartStr = ymdLocal(prevStart);

  let total = 0, fuel = 0, other = 0, count = 0, prevTotal = 0, hasPrevData = false, oldest = nowStr;
  for (const e of mine) {
    if (isOthersMoney(e)) continue;
    const d = (e.date ?? '').slice(0, 10);
    const amt = vehicleShare(e, v, mainId);
    if (d && d < oldest) oldest = d;
    if (d >= curStartStr && d <= nowStr) {
      total += amt; count++;
      const f = expenseMatchesVehicle(e, v, mainId) && looksLikeFuel(e) ? fuelPart(e, amt, v) : 0;
    fuel += f; other += amt - f;
    } else if (d >= prevStartStr && d < curStartStr) {
      prevTotal += amt; hasPrevData = true;
    }
  }
  // Procent dopiero, gdy poprzedni rok jest zapisany prawie cały — jeden miesiąc dawał „+3500%”.
  const fullPrev = new Date(prevStart); fullPrev.setDate(fullPrev.getDate() + 31);
  const deltaPct = hasPrevData && prevTotal > 0 && oldest <= ymdLocal(fullPrev) ? Math.round(((total - prevTotal) / prevTotal) * 100) : null;
  return { total, fuel, other, count, prevTotal: hasPrevData ? prevTotal : null, deltaPct };
}

// Miesiące do następnego terminu serwisu (ujemne = przeterminowane). `null` gdy
// brak ustawionego interwału.
export function maintenanceDueMonths(m: Pick<VehicleMaintenance, 'date' | 'intervalMonths'>, now: Date = new Date()): number | null {
  if (!m.intervalMonths) return null;
  const due = addMonthsClipped(new Date(m.date), m.intervalMonths);
  return (due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
}

function plDays(n: number): string {
  if (n === 1) return 'dzień';
  return 'dni';
}

export function maintenanceDueLabel(due: number): string {
  if (due <= 0) return 'zaległe';
  if (due < 1) {
    const days = Math.max(1, Math.round(due * 30.44));
    return `za ${days} ${plDays(days)}`;
  }
  return `za ~${Math.round(due)} mies.`;
}

export function maintenancePresets(kind: VehicleKind, fuelTypes?: string[], kickScooter = false): { label: string; intervalMonths?: number; intervalKm?: number }[] {
  // Rower (2026-12-13, user: „kiedy się ostatnio czyściło łańcuch, ile się wydało na części”).
  if (kind === 'bike') return [
    { label: 'Czyszczenie łańcucha', intervalMonths: 1 },
    { label: 'Smarowanie łańcucha', intervalMonths: 1 },
    { label: 'Wymiana łańcucha', intervalMonths: 24 },
    { label: 'Klocki hamulcowe', intervalMonths: 12 },
    { label: 'Regulacja przerzutek', intervalMonths: 6 },
    { label: 'Wymiana opony' },
    { label: 'Dętka' },
    { label: 'Przegląd / serwis', intervalMonths: 12 },
    { label: 'Części' },
    { label: 'Akcesoria' },
  ];
  // Auto (2026-11-29, książka serwisowa): typowe prace z zalecanym interwałem (do zmiany w formularzu).
  // "Wymiana oleju" i "Przegląd techniczny" otwierają okno terminu (DeadlineSheet), reszta "Praca przy aucie".
  const electric = !!fuelTypes?.length && fuelTypes.every((f) => f === 'elektryczny');
  if (kind === 'car') return [
    ...(electric ? [] : [{ label: 'Wymiana oleju', intervalMonths: 12 }]),
    { label: 'Przegląd techniczny', intervalMonths: 12 },
    { label: 'OC', intervalMonths: 12 },
    { label: 'Klocki hamulcowe', intervalMonths: 24 },
    { label: 'Tarcze hamulcowe' },
    { label: 'Wymiana opon', intervalMonths: 6 },
    { label: 'Akumulator' },
    ...(electric ? [] : [{ label: 'Rozrząd', intervalMonths: 60, intervalKm: 90000 }]),
    { label: 'Płyn hamulcowy', intervalMonths: 24 },
    { label: 'Płyn chłodniczy', intervalMonths: 48 },
    { label: 'Klimatyzacja', intervalMonths: 12 },
    ...((fuelTypes ?? []).includes('lpg') ? [{ label: 'Regulacja LPG', intervalMonths: 12, intervalKm: 15000 }] : []),
    { label: 'Geometria' },
    { label: 'Płyn do spryskiwaczy' },
    { label: 'Naprawa' },
  ];
  // Jednoślady z silnikiem (2026-12-13): bez rozrządu, klimy, geometrii.
  if (kind === 'motorcycle' || (kind === 'scooter' && !kickScooter)) return [
    ...(electric ? [] : [{ label: 'Wymiana oleju', intervalMonths: 12 }]),
    { label: 'Przegląd techniczny', intervalMonths: 12 },
    { label: 'OC', intervalMonths: 12 },
    ...(kind === 'motorcycle' ? [{ label: 'Smarowanie łańcucha', intervalMonths: 1, intervalKm: 800 }, { label: 'Zestaw napędowy', intervalKm: 20000 }] : [{ label: 'Pasek napędowy (wariator)', intervalKm: 15000 }]),
    { label: 'Klocki hamulcowe', intervalMonths: 24 },
    { label: 'Wymiana opon' },
    { label: 'Świeca', intervalKm: 10000 },
    { label: 'Filtr powietrza', intervalMonths: 12 },
    { label: 'Akumulator' },
    { label: 'Płyn hamulcowy', intervalMonths: 24 },
    { label: 'Naprawa' },
  ];
  if (kickScooter) return [
    { label: 'Opona / dętka' },
    { label: 'Hamulce', intervalMonths: 12 },
    { label: 'Dokręcenie i smarowanie', intervalMonths: 3 },
    { label: 'Bateria' },
    { label: 'Serwis', intervalMonths: 12 },
    { label: 'Części / akcesoria' },
  ];
  return [
    { label: 'Serwis', intervalMonths: 12 },
    { label: 'Części / akcesoria' },
  ];
}

/**
 * Wydatek, którym było KUPNO auta (2026-12-31, „Twój rok” pokazał 12,31 zł za kilometr): największy, od 2000 zł, w tygodniu
 * od `ownedSince`, bez paragonu z pozycjami, niepodpięty do tankowania ani serwisu i nie stały (OC). Nie wchodzi do kosztu jazdy.
 * Drugi przelew do tego samego odbiorcy z tego okna (zaliczka + reszta) też należy do zakupu.
 */
export function carPurchase(v: Pick<Vehicle, 'id' | 'kind' | 'tag' | 'fuelLog'> & Partial<Pick<Vehicle, 'ownedSince' | 'maintenance'>>, expenses: Expense[], mainId?: string): { ids: string[]; amount: number } | null {
  if (!v.ownedSince) return null;
  const t = Date.parse(v.ownedSince.slice(0, 10));
  const linked = new Set([...v.fuelLog, ...(v.maintenance ?? [])].map((x) => x.expenseId).filter(Boolean));
  const near = expenses
    .filter((e) => e.type === 'expense' && !linked.has(e.id) && !e.receiptItems?.length && !isOthersMoney(e) && !isFixedExpense(e) && Math.abs(Date.parse(e.date.slice(0, 10)) - t) <= 7 * 864e5)
    .map((e) => ({ id: e.id, who: (e.storeName ?? '').trim().toLowerCase(), amount: vehicleShare(e, v, mainId) }))
    .filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount);
  const top = near[0];
  if (!top || top.amount < 2000) return null;
  const all = near.filter((x) => x === top || (!!top.who && x.who === top.who));
  return { ids: all.map((x) => x.id), amount: Math.round(all.reduce((s, x) => s + x.amount, 0) * 100) / 100 };
}

// Koszt/km — PIERWSZY i OSTATNI odczyt (nie każda kolejna para — stabilniejsza
// "średnia od kiedy zacząłem śledzić"). Odczyty = wszystkie (licznik, tankowania,
// wpisy serwisu, zakup) od `ownedSince`.
// 2026-12-03 (user: "na 100 km wychodzi mi 23 koła"): wcześniej okno 31 km (odczyt →
// tankowanie) dzielone przez wszystkie wydatki z tych dni → absurd. Teraz: okno zaczyna
// się dopiero od pierwszego śledzonego wydatku auta (wcześniej i tak nie ma kosztów),
// i musi mieć ≥ COST_MIN_KM km — inaczej jedna naprawa rozwala wynik → null ("—").
export const COST_MIN_KM = 1000;
export function costPerKm(v: Pick<Vehicle, 'id' | 'kind' | 'tag' | 'fuelLog' | 'odometerLog'> & Partial<Pick<Vehicle, 'ownedSince' | 'ownedKm' | 'maintenance' | 'odoSwaps'>>, expenses: Expense[], mainId?: string): CostPerKm | null {
  const bought = new Set(carPurchase(v, expenses, mainId)?.ids);
  const mine = expenses.filter((e) => e.type !== 'income' && !bought.has(e.id) && expenseTouchesVehicle(e, v, mainId) && !isOthersMoney(e));
  if (!mine.length) return null;
  const trackFrom = mine.reduce((m, e) => (e.date.slice(0, 10) < m ? e.date.slice(0, 10) : m), mine[0].date.slice(0, 10));
  const rs = ownReadings(v).filter((r) => r.date >= trackFrom);
  if (rs.length < 2) return null;
  const first = rs[0];
  const last = rs.reduce((m, r) => (r.km > m.km || (r.km === m.km && r.date > m.date) ? r : m), rs[rs.length - 1]);
  const kmDelta = last.km - first.km;
  if (kmDelta < COST_MIN_KM || last.date <= first.date) return null;
  // Tankowanie otwierające okno poszło na kilometry sprzed niego (2027-01-02), tak samo liczy spalanie.
  const opening = new Set((v.fuelLog ?? []).filter((f) => f.date.slice(0, 10) === first.date && f.odometerKm === first.km).map((f) => f.expenseId));
  const spendDelta = mine
    .filter((e) => !opening.has(e.id) && e.date.slice(0, 10) >= first.date && e.date.slice(0, 10) <= last.date)
    .reduce((s, e) => s + vehicleShare(e, v, mainId), 0);
  return { value: spendDelta / kmDelta, kmDelta, spendDelta, fromDate: first.date, toDate: last.date };
}

// Najświeższy znany przebieg (max km ze wszystkich odczytów — nie zawsze ostatni
// CHRONOLOGICZNIE wpisany jest największy, np. korekta błędnego wpisu).
export function currentOdometer(v: Pick<Vehicle, 'fuelLog' | 'odometerLog'> & Partial<Pick<Vehicle, 'maintenance'>>): number | null {
  const kms = odometerReadings(v).map((r) => r.km);
  return kms.length ? Math.max(...kms) : null;
}

// Odcinki spalania "od pełnego do pełnego" (2026-12-03). Appka nie zna stanu baku —
// wie tylko, ile wlałeś. Jeśli tankujesz do pełna, to wlane = spalone od poprzedniego
// pełnego. Dolewki (`partial`) nie zamykają odcinka: ich litry dolicza się do najbliższego
// tankowania do pełna. Pierwsze pełne (i dolewki przed nim) = tylko punkt startu.
// Wynik: Map id tankowania do pełna → { liters, km } jego odcinka. Osobno na każde paliwo.
export interface FuelSegment { liters: number; km: number; fills: number }
export function fuelSegments(v: Pick<Vehicle, 'fuelLog'>, fuelType?: string): Map<string, FuelSegment> {
  const out = new Map<string, FuelSegment>();
  const types = fuelType ? [fuelType] : [...new Set((v.fuelLog ?? []).map((f) => f.fuelType))];
  for (const t of types) {
    const log = (v.fuelLog ?? []).filter((f) => f.fuelType === t)
      .sort((a, b) => a.odometerKm - b.odometerKm || a.date.localeCompare(b.date));
    let anchorKm: number | null = null;
    let pending = 0, pendingFills = 0;
    for (const f of log) {
      if (f.partial) {
        if (anchorKm != null) { pending += f.liters; pendingFills++; }
        continue;
      }
      if (anchorKm != null && f.odometerKm > anchorKm) {
        out.set(f.id, { liters: pending + f.liters, km: f.odometerKm - anchorKm, fills: pendingFills + 1 });
      }
      anchorKm = f.odometerKm;
      pending = 0; pendingFills = 0;
    }
  }
  return out;
}

// Średnie zużycie L/100km — suma litrów z odcinków "pełny → pełny" / suma ich km.
// Pierwsze tankowanie do pełna każdego paliwa to tylko punkt odniesienia.
// Wiarygodność (2026-12-12, user: „skąd 50,3 l/100?” — 17 l po 34 km): spalanie dopiero z ≥ CONS_MIN_KM km odcinków
// i tylko w rozsądnym zakresie; inaczej null + powód w „Skąd te liczby” (`consumptionWhy`).
export const CONS_MIN_KM = 150;
export const CONS_RANGE: [number, number] = [2, 30];
export function plausibleConsumption(liters: number, km: number): number | null {
  if (km < CONS_MIN_KM) return null;
  const c = (liters / km) * 100;
  return c >= CONS_RANGE[0] && c <= CONS_RANGE[1] ? c : null;
}
const perHundred = (s: { liters: number; km: number }) => (s.liters / s.km) * 100;
const inRange = (c: number) => c >= CONS_RANGE[0] && c <= CONS_RANGE[1];
/** Ile razy odcinek może odbiegać od typowego, zanim uznam, że któreś tankowanie nie było do pełna. */
export const CONS_ODD_FACTOR = 1.8;
/**
 * Odcinki, których nie wliczam do spalania (2026-12-30: 17 l po 34 km podnosiło średnią z 7,6 na 9,6 l/100): wynik poza
 * CONS_RANGE albo (od 3 odcinków) 1,8 raza inny niż typowy. Wyjątek: niezaznaczona dolewka daje odcinek „za mało” i zaraz
 * po nim „za dużo”; razem są prawdziwe, więc taka para zostaje. Auto na dwa paliwa (gaz + benzyna na rozruch) dzieli km
 * między paliwa, więc małe i nierówne wyniki są tam normalne: odpada tylko wynik ponad CONS_RANGE. Klucz = id tankowania, które zamknęło odcinek.
 */
export function oddSegments(v: Pick<Vehicle, 'fuelLog'>, fuelType?: string): Set<string> {
  if (!fuelType) return new Set([...new Set((v.fuelLog ?? []).map((f) => f.fuelType))].filter(Boolean).flatMap((t) => [...oddSegments(v, t)]));
  const segs = [...fuelSegments(v, fuelType)];
  const sane = segs.map(([, s]) => ({ c: perHundred(s), km: s.km })).filter((x) => inRange(x.c)).sort((a, b) => a.c - b.c);
  const half = sane.reduce((n, x) => n + x.km, 0) / 2;
  let acc = 0, mid: number | null = null;
  if (sane.length >= 3) for (const x of sane) { acc += x.km; if (acc >= half) { mid = x.c; break; } }
  const twoFuels = new Set((v.fuelLog ?? []).map((f) => f.fuelType)).size > 1;
  const side = (c: number): -1 | 0 | 1 => {
    if (twoFuels) return c > CONS_RANGE[1] ? 1 : 0;
    if (mid != null) return c > mid * CONS_ODD_FACTOR ? 1 : c < mid / CONS_ODD_FACTOR ? -1 : 0;
    return c > CONS_RANGE[1] ? 1 : c < CONS_RANGE[0] ? -1 : 0;
  };
  const odd = new Set<string>();
  for (let i = 0; i < segs.length; i++) {
    const here = side(perHundred(segs[i][1]));
    if (!here) continue;
    const next = segs[i + 1];
    if (here === -1 && next && perHundred(next[1]) > perHundred(segs[i][1])) {
      const pair = perHundred({ liters: segs[i][1].liters + next[1].liters, km: segs[i][1].km + next[1].km });
      if (inRange(pair) && side(pair) === 0) { i++; continue; }
    }
    odd.add(segs[i][0]);
  }
  return odd;
}
/**
 * O co zapytać przy nierealnym odcinku (2026-12-31, user: „skąd wiadomo, ile auto ma litrów?”): pojemności baku appka nie zna,
 * ale kierunek błędu mówi, które tankowanie nie było do pełna. Za dużo na 100 km = bak nie był pełny przy POPRZEDNIM (teraz
 * wlano też tamten brak); za mało = nie było do pełna TO. null = odcinek w porządku.
 */
export interface FillDoubt { kind: 'prev' | 'this'; cons: number; seg: FuelSegment; prev: FuelLog }
export function fillDoubt(v: Pick<Vehicle, 'fuelLog'>, id: string): FillDoubt | null {
  const f = (v.fuelLog ?? []).find((x) => x.id === id);
  const seg = f && fuelSegments(v, f.fuelType).get(id);
  if (!f || !seg || !oddSegments(v, f.fuelType).has(id)) return null;
  const prev = v.fuelLog.filter((x) => x.fuelType === f.fuelType && !x.partial && x.odometerKm < f.odometerKm)
    .sort((a, b) => b.odometerKm - a.odometerKm || b.date.localeCompare(a.date))[0];
  if (!prev) return null;
  const cons = perHundred(seg), rest = fuelTotals(v, f.fuelType);
  const usual = rest.km > 0 ? perHundred(rest) : 10;
  return { kind: cons > usual ? 'prev' : 'this', cons, seg, prev };
}
/** Odcinki wliczane do spalania (bez oddSegments). */
export function trustedSegments(v: Pick<Vehicle, 'fuelLog'>, fuelType?: string): Map<string, FuelSegment> {
  const odd = oddSegments(v, fuelType);
  return new Map([...fuelSegments(v, fuelType)].filter(([id]) => !odd.has(id)));
}
const sumSegments = (segs: Iterable<FuelSegment>) => {
  let liters = 0, km = 0;
  for (const seg of segs) { liters += seg.liters; km += seg.km; }
  return { liters, km };
};
export const fuelTotals = (v: Pick<Vehicle, 'fuelLog'>, fuelType?: string): { liters: number; km: number } => sumSegments(trustedSegments(v, fuelType).values());
export function avgFuelConsumption(v: Pick<Vehicle, 'fuelLog'>, fuelType?: string): number | null {
  const t = fuelTotals(v, fuelType);
  return t.km > 0 ? plausibleConsumption(t.liters, t.km) : null;
}

// Spalanie miesiąc po miesiącu (2026-12-30, user: „spalanie ogólne jak teraz i miesięczne”). Odcinek należy do miesiąca,
// w którym zamknęło go tankowanie do pełna, bo dopiero wtedy wiadomo, ile auto spaliło. Od najnowszego;
// value = null, gdy w miesiącu jest za mało km (CONS_MIN_KM) albo wynik jest nierealny.
export interface MonthConsumption { ym: string; liters: number; km: number; value: number | null }
export function consumptionByMonth(v: Pick<Vehicle, 'fuelLog'>, fuelType: string): MonthConsumption[] {
  const segs = trustedSegments(v, fuelType);
  const by = new Map<string, { liters: number; km: number }>();
  for (const f of v.fuelLog ?? []) {
    const seg = segs.get(f.id);
    if (!seg) continue;
    const ym = f.date.slice(0, 7);
    const m = by.get(ym) ?? { liters: 0, km: 0 };
    by.set(ym, { liters: m.liters + seg.liters, km: m.km + seg.km });
  }
  return [...by].map(([ym, m]) => ({ ym, ...m, value: plausibleConsumption(m.liters, m.km) })).sort((a, b) => b.ym.localeCompare(a.ym));
}

// ── Widok "dane, nie konfiguracja" (2026-11-12, CLAUDE.md zasada 10) ─────────
// User: "mało danych, np. z przebiegu ile km robię przy jakim spalaniu względem
// wydatków". Jedno miejsce liczące wszystko, co ekran Pojazdy pokazuje na górze.
export interface FuelFillRow {
  id: string;
  date: string;
  odometerKm: number;
  fuelType: string;
  liters: number;
  amount: number;
  pricePerLiter: number | null;
  kmSincePrev: number | null;   // od poprzedniego tankowania TEGO typu
  consumption: number | null;   // l/100km odcinka "pełny → pełny" (null: dolewka albo punkt startu)
  odd: boolean;                 // odcinek niewliczany do spalania (oddSegments)
  partial: boolean;             // dolewka, nie do pełna
  seg: FuelSegment | null;      // odcinek zamknięty tym tankowaniem (litry z dolewkami, km)
}

export interface VehicleStats {
  odometer: number | null;
  kmThisMonth: number | null;
  kmPerMonth: number | null;      // średnio, z całego okresu śledzenia (≥14 dni)
  consumption: number | null;     // l/100km, główne paliwo (najczęściej tankowane)
  consumptionThisMonth: number | null; // l/100km z tankowań w tym miesiącu (główne paliwo)
  consumptionQuarter: number | null; // ostatnie 3 miesiące razem z bieżącym (nie zeruje się 1 stycznia)
  consumptionMonths: MonthConsumption[]; // spalanie miesiąc po miesiącu, od najnowszego (główne paliwo)
  consumptionWhy: { kind: 'short' | 'odd'; km: number; raw: number } | null; // czemu brak spalania mimo odcinków
  mainFuel: string | null;
  avgPricePerLiter: number | null; // z ostatnich 3 tankowań
  lastPricePerLiter: number | null; // z ostatniego tankowania (główne paliwo)
  costPer100km: number | null;    // wszystkie wydatki pojazdu / km × 100 (okno ≥ COST_MIN_KM)
  cost: CostPerKm | null;         // skąd costPer100km (okno, km, kwota)
  fuelPer100km: number | null;    // samo paliwo: spalanie × cena litra
  lastFillDaysAgo: number | null;
  fills: FuelFillRow[];           // najnowsze pierwsze
}

const dayDiff = (a: string, b: string) => Math.round((new Date(`${b.slice(0, 10)}T12:00:00`).getTime() - new Date(`${a.slice(0, 10)}T12:00:00`).getTime()) / 86400000);

export function vehicleStats(
  v: Pick<Vehicle, 'id' | 'kind' | 'tag' | 'fuelLog' | 'odometerLog'> & Partial<Pick<Vehicle, 'maintenance' | 'ownedSince' | 'ownedKm' | 'odoSwaps'>>,
  expenses: Expense[],
  mainId?: string,
  now: Date = new Date(),
): VehicleStats {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const readings = odometerReadings(v); // + przebieg z wpisów serwisu (przegląd, olej…)
  const own = ownReadings(v);           // od zakupu (Vehicle.ownedSince) — średnie i km w miesiącu
  const odometer = readings.length ? Math.max(...readings.map((r) => r.km)) : null;

  const kmThisMonth = kmThisMonthInfo(own, now).km;

  let kmPerMonth: number | null = null;
  if (own.length >= 2) {
    const first = own[0], last = own[own.length - 1];
    const days = dayDiff(first.date, last.date);
    if (days >= 14 && last.km > first.km) kmPerMonth = ((last.km - first.km) / days) * 30.44;
  }

  // Wiersze tankowań z odcinkowym spalaniem (metoda "od pełnego do pełnego", fuelSegments).
  const segs = fuelSegments(v);
  const byKm = [...(v.fuelLog ?? [])].sort((a, b) => a.odometerKm - b.odometerKm);
  const oddIds = oddSegments(v);
  const lastKmByType: Record<string, number> = {};
  const rows: FuelFillRow[] = byKm.map((f) => {
    const prev = lastKmByType[f.fuelType];
    lastKmByType[f.fuelType] = f.odometerKm;
    const kmSincePrev = prev != null && f.odometerKm > prev ? f.odometerKm - prev : null;
    const seg = segs.get(f.id) ?? null;
    return {
      id: f.id, date: f.date, odometerKm: f.odometerKm, fuelType: f.fuelType, liters: f.liters, amount: f.amount,
      pricePerLiter: f.liters > 0 ? f.amount / f.liters : null,
      kmSincePrev,
      consumption: seg && !oddIds.has(f.id) ? perHundred(seg) : null,
      odd: oddIds.has(f.id),
      partial: !!f.partial,
      seg,
    };
  });
  const fills = rows.sort((a, b) => b.date.localeCompare(a.date) || b.odometerKm - a.odometerKm);

  const typeCount: Record<string, number> = {};
  for (const f of v.fuelLog ?? []) typeCount[f.fuelType] = (typeCount[f.fuelType] ?? 0) + 1;
  // Główne paliwo z ostatnich 10 tankowań (2026-12-31): auto przerobione na gaz liczyło się dalej jak benzynowe.
  const recent: Record<string, number> = {};
  for (const f of [...(v.fuelLog ?? [])].sort((x, y) => y.odometerKm - x.odometerKm).slice(0, 10)) recent[f.fuelType] = (recent[f.fuelType] ?? 0) + 1;
  const mainFuel = Object.entries(recent).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const consumption = mainFuel ? avgFuelConsumption(v, mainFuel) : null;

  // Spalanie w tym miesiącu (2026-11-29, kafel auta na Dashboardzie): odcinki zakończone tankowaniem w tym miesiącu.
  const consumptionMonths = mainFuel ? consumptionByMonth(v, mainFuel) : [];
  const consumptionThisMonth = consumptionMonths.find((m) => m.ym === today.slice(0, 7))?.value ?? null;
  const q0 = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const quarterFrom = `${q0.getFullYear()}-${String(q0.getMonth() + 1).padStart(2, '0')}`;
  const inQuarter = consumptionMonths.filter((m) => m.ym >= quarterFrom && m.ym <= today.slice(0, 7));
  const consumptionQuarter = plausibleConsumption(inQuarter.reduce((s, m) => s + m.liters, 0), inQuarter.reduce((s, m) => s + m.km, 0));
  // Dlaczego brak spalania (do „Skąd te liczby”): za krótko albo wynik nierealny (zwykle tankowanie nie do pełna).
  const tot = mainFuel ? sumSegments(fuelSegments(v, mainFuel).values()) : { liters: 0, km: 0 };
  const consumptionWhy: VehicleStats['consumptionWhy'] = consumption != null || tot.km <= 0 ? null
    : tot.km < CONS_MIN_KM ? { kind: 'short', km: tot.km, raw: (tot.liters / tot.km) * 100 }
    : { kind: 'odd', km: tot.km, raw: (tot.liters / tot.km) * 100 };

  const recentMain = fills.filter((f) => f.fuelType === mainFuel && f.pricePerLiter != null).slice(0, 3);
  const avgPricePerLiter = recentMain.length
    ? recentMain.reduce((s, f) => s + f.amount, 0) / recentMain.reduce((s, f) => s + f.liters, 0)
    : null;

  const cpk = costPerKm(v, expenses, mainId);
  const costPer100km = cpk ? cpk.value * 100 : null;
  // Auto na gaz pali też benzynę na rozruchu — koszt 100 km to suma paliw (2026-12-27).
  let fuelPer100km = consumption != null && avgPricePerLiter != null ? (consumption * avgPricePerLiter) : null;
  if (fuelPer100km != null) for (const type of Object.keys(typeCount)) {
    if (type === mainFuel) continue;
    // Drugie paliwo = jego kwoty wydane w czasie odcinków głównego ÷ te same km (sama dolewana benzyna nie liczyła się wcale).
    const segs = [...fuelSegments(v, mainFuel!).entries()].map(([id, g]) => ({ km: g.km, end: v.fuelLog.find((x) => x.id === id)!.odometerKm }));
    const kmM = segs.reduce((q, g) => q + g.km, 0);
    const inWin = v.fuelLog.filter((f) => f.fuelType === type && segs.some((g) => f.odometerKm > g.end - g.km && f.odometerKm <= g.end));
    if (kmM >= CONS_MIN_KM) fuelPer100km += (inWin.reduce((q, f) => q + f.amount, 0) / kmM) * 100;
  }
  const lastFillDaysAgo = fills.length ? dayDiff(fills[0].date, today) : null;

  return { odometer, kmThisMonth, kmPerMonth, consumption, consumptionThisMonth, consumptionQuarter, consumptionMonths, consumptionWhy, mainFuel, avgPricePerLiter, lastPricePerLiter: recentMain[0]?.pricePerLiter ?? null, costPer100km, cost: cpk, fuelPer100km, lastFillDaysAgo, fills };
}

// ── Prognoza na rok (2026-12-30, user: „grudzień × 12 to za mała próbka, oleje i filtry zmienia się raz do roku, powinno
// liczyć bardziej paliwo z poprawką na zimę”) ─────────────────────────────────────────────────────
// Paliwo: km z licznika w skali roku × spalanie sprowadzone do średniej rocznej × cena litra. Serwis: ostatni koszt pracy
// z interwałem tyle razy, ile wypada w roku. Zakupy i naprawy bez interwału (akumulator, zakup auta) nie wchodzą.
/**
 * Zużycie w miesiącu względem średniej rocznej. Amerykański DOE: benzyna w mieście ok. 15% gorzej przy −7°C niż przy 25°C,
 * na trasie mniej; polska zima jest łagodniejsza, opony zimowe dokładają 1–2%. Stąd zima ok. 5% nad średnią, lato 4% pod.
 */
export const FUEL_SEASON = [1.05, 1.05, 1.02, 1, 0.98, 0.96, 0.96, 0.96, 0.98, 1, 1.02, 1.05];
const ELECTRIC_SEASON = 2.5; // prąd: ogrzewanie z baterii, wahania dużo większe
export const seasonFactor = (month: number, fuelType?: string): number =>
  1 + ((FUEL_SEASON[month - 1] ?? 1) - 1) * (fuelType === 'elektryczny' ? ELECTRIC_SEASON : 1);
/** Najkrótszy okres z licznikiem, z którego przeliczam km na rok. */
export const FORECAST_MIN_DAYS = 28;

/** Prognoza to przybliżenie: do 10 zł, żeby nie udawała dokładności. */
export const roughYear = (n: number): number => Math.round(n / 10) * 10;

export interface ForecastService { label: string; cost: number; perYear: number }
export interface VehicleYearForecast {
  total: number; fuel: number; service: number;
  kmYear: number; days: number;     // z ilu dni z licznikiem
  consumption: number;              // po poprawce na porę roku
  season: number;                   // o ile (ułamek) zmierzone jest nad średnią roczną; 0 = pełny rok albo wiosna/jesień
  price: number;
  services: ForecastService[];
  noCost: string[];                 // prace z interwałem albo terminem, ale bez kwoty: nie są wliczone
}
export function vehicleYearForecast(
  v: Pick<Vehicle, 'fuelLog' | 'odometerLog'> & Partial<Pick<Vehicle, 'maintenance' | 'ownedSince' | 'ownedKm' | 'odoSwaps'>>,
  stats: Pick<VehicleStats, 'mainFuel' | 'consumption' | 'avgPricePerLiter' | 'fuelPer100km'>,
): VehicleYearForecast | null {
  const own = ownReadings(v);
  if (own.length < 2 || !stats.mainFuel || stats.consumption == null || stats.avgPricePerLiter == null || stats.fuelPer100km == null) return null;
  const first = own[0], last = own[own.length - 1];
  const days = dayDiff(first.date, last.date);
  if (days < FORECAST_MIN_DAYS || last.km <= first.km) return null;
  const kmYear = ((last.km - first.km) / days) * 365;

  // Litry dzielone przez km ważone porą roku: rok danych sam się wyrównuje, jeden zimny miesiąc dostaje poprawkę.
  const segs = trustedSegments(v, stats.mainFuel);
  let km = 0, weighted = 0;
  for (const f of v.fuelLog ?? []) {
    const seg = segs.get(f.id);
    if (!seg) continue;
    km += seg.km; weighted += seg.km * seasonFactor(Number(f.date.slice(5, 7)), stats.mainFuel);
  }
  const season = km > 0 ? weighted / km : 1;
  const consumption = stats.consumption / season;
  const fuel = (kmYear / 100) * (stats.fuelPer100km / season);

  const seen = new Set<string>(), services: ForecastService[] = [], noCost: string[] = [];
  const maint = [...(v.maintenance ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  for (const m of maint) {
    const key = m.kind ?? m.label.trim().toLowerCase();
    if (seen.has(key)) continue;
    const yearly = m.kind === 'oc' || m.kind === 'przeglad'; // termin bez interwału: raz w roku
    // OC na pół roku albo przegląd ważny 3 lata: okres z samych dat
    const span = yearly && m.dueDate ? Math.round((Date.parse(m.dueDate.slice(0, 10)) - Date.parse(m.date.slice(0, 10))) / 864e5 / 30.44) : 0;
    const months = m.intervalMonths ?? (yearly ? (span > 0 ? span : 12) : undefined);
    if (!months && !m.intervalKm) continue;
    seen.add(key);
    // Ostatni wpis bywa bez kwoty (np. sprzed zakupu), wtedy szukam wcześniejszego z kwotą.
    const cost = maint.find((x) => (x.kind ?? x.label.trim().toLowerCase()) === key && (x.cost ?? 0) > 0 && !(v.ownedSince && x.date.slice(0, 10) < v.ownedSince.slice(0, 10)))?.cost;
    if (!cost) { noCost.push(m.label); continue; }
    services.push({ label: m.label, cost, perYear: Math.max(months ? 12 / months : 0, m.intervalKm ? kmYear / m.intervalKm : 0) });
  }
  const service = services.reduce((s, x) => s + x.cost * x.perYear, 0);
  return { total: fuel + service, fuel, service, kmYear, days, consumption, season: season - 1, price: stats.avgPricePerLiter, services, noCost };
}

// Wydatki "na paliwo" tego pojazdu BEZ wpisu tankowania (np. złapane
// automatycznie z powiadomienia banku) — user: "przy wydatku automatycznym z
// tankowania muszę mieć formularz tankowania". Ekran Pojazdy pokazuje je jako
// "Do uzupełnienia" (litry + przebieg), AddExpenseModal daje skrót do formularza.
export function unlinkedFuelExpenses(
  v: Pick<Vehicle, 'id' | 'kind' | 'tag' | 'fuelLog'>,
  expenses: Expense[],
  mainId?: string,
  sinceDays = 90,
  now: Date = new Date(),
): Expense[] {
  const linked = new Set((v.fuelLog ?? []).map((f) => f.expenseId).filter(Boolean));
  const since = new Date(now.getTime() - sinceDays * 86400000).toISOString().slice(0, 10);
  return expenses
    .filter((e) => e.type === 'expense' && !linked.has(e.id) && looksLikeFuel(e)
      && expenseMatchesVehicle(e, v as Vehicle, mainId) && (e.date ?? '').slice(0, 10) >= since)
    .sort((a, b) => b.date.localeCompare(a.date));
}

// ── Bez dubli z bankiem (2026-11-29, user: "żeby się dodawało jako wydatek, nie dublowało z
// powiadomień i od razu podpisywało pod tag auta") ─────────────────────────────────────────────
// Bank PO wpisie: commitBankTx łączy z wydatkiem o tej kwocie z tego dnia (bankNotification.ts
// findExpenseForBankTx). Bank PRZED wpisem: formularz tankowania/serwisu szuka tu płatności, którą
// już mamy (ta sama kwota, ±1 dzień, jeszcze niepodpięta), pokazuje "połączę z…" i podpina ją
// zamiast tworzyć drugą.
export function linkedVehicleExpenseIds(vehicles: Pick<Vehicle, 'fuelLog' | 'maintenance'>[]): Set<string> {
  const ids = new Set<string>();
  for (const v of vehicles) {
    for (const f of v.fuelLog ?? []) if (f.expenseId) ids.add(f.expenseId);
    for (const m of v.maintenance ?? []) if (m.expenseId) ids.add(m.expenseId);
  }
  return ids;
}

export function findLinkableExpense(
  expenses: Expense[],
  opts: { amount: number; date: string; linked: Set<string>; fuel?: boolean; maxDays?: number },
): Expense | null {
  if (!(opts.amount > 0)) return null;
  const maxDays = opts.maxDays ?? 1;
  const day = opts.date.slice(0, 10);
  let best: { e: Expense; score: number } | null = null;
  for (const e of expenses) {
    if (e.type !== 'expense' || opts.linked.has(e.id)) continue;
    const amountOk = Math.abs(e.amount - opts.amount) <= 0.011 || (e.originalAmount != null && Math.abs(e.originalAmount - opts.amount) <= 0.011);
    if (!amountOk) continue;
    const dd = Math.abs(dayDiff(day, (e.date ?? '').slice(0, 10)));
    if (!(dd <= maxDays)) continue;
    if (opts.fuel && !looksLikeFuel(e)) continue;
    const score = (dd === 0 ? 10 : 0) + (e.source === 'bank' || e.source === 'bank-auto' ? 5 : 0) - dd;
    if (!best || score > best.score) best = { e, score };
  }
  return best?.e ?? null;
}

// ── Km w tym miesiącu (2026-11-29, user: "pokazuje +2857 w miesiącu, a dopiero podjechałem pod blok") ─────
// Wcześniej: najwyższy odczyt w miesiącu − ostatni odczyt PRZED miesiącem, nawet sprzed pół roku (przegląd
// u poprzedniego właściciela) → cała przerwa liczyła się jako "ten miesiąc". Teraz odczyt bazowy musi być
// świeży (≤ KM_MONTH_BASE_MAX_DAYS przed 1. dniem); inaczej tylko odczyty z tego miesiąca (≥2), a bez nich
// brak liczby. Wyjaśnienie trafia do okna "Skąd te liczby" (components/vehicles/VehicleInfoSheet.tsx).
export const KM_MONTH_BASE_MAX_DAYS = 45;
type Reading = { date: string; km: number };
export function kmThisMonthInfo<R extends Reading>(readings: R[], now: Date = new Date()): { km: number | null; base?: R; top?: R; note: string } {
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthStart = `${ym}-01`;
  const inMonth = readings.filter((r) => r.date >= monthStart);
  if (!inMonth.length) return { km: null, note: 'Brak odczytu licznika w tym miesiącu.' };
  const top = inMonth.reduce((a, b) => (b.km > a.km ? b : a));
  const before = readings.filter((r) => r.date < monthStart);
  const last = before.length ? before.reduce((a, b) => (b.date > a.date || (b.date === a.date && b.km > a.km) ? b : a)) : undefined;
  const gap = last ? dayDiff(last.date, monthStart) : null;
  if (last && gap != null && gap <= KM_MONTH_BASE_MAX_DAYS) {
    return { km: Math.max(0, top.km - last.km), base: last, top, note: 'Najwyższy odczyt w tym miesiącu minus ostatni odczyt przed miesiącem.' };
  }
  const low = inMonth.reduce((a, b) => (b.km < a.km ? b : a));
  const why = last ? `Ostatni odczyt przed miesiącem jest sprzed ${gap} dni — nie wiadomo, ile z tego przypada na ten miesiąc.` : 'Nie ma odczytu sprzed tego miesiąca.';
  if (inMonth.length >= 2 && top.km > low.km) return { km: top.km - low.km, base: low, top, note: `${why} Liczę tylko między odczytami z tego miesiąca.` };
  return { km: null, note: `${why} Potrzeba drugiego odczytu w tym miesiącu (tankowanie albo „Licznik”).` };
}

