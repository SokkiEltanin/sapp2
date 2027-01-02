import type { ReplaceItem, ReplaceUnit } from '@/types/replacements';
import type { Expense } from '@/types/finances';
import type { MaintKind, Vehicle, VehicleMaintenance } from '@/types/vehicles';
import { addMonthsClipped, ymdLocal } from './dateMath';
import { unitsOf } from './vehicleItems';
import { maintKindOf, maintenanceDue, spanMonths, dueCtx, partStatuses } from './vehicleDeadlines';
import { round2 } from './money';

// Logika wymian domowych (2026-11-13) — czyste funkcje, testy w
// __tests__/replacements.test.ts.

export interface ReplacePreset {
  key: string; name: string; every: number; unit: ReplaceUnit; icon: string; keywords: string[];
}

// Typowe interwały wg zaleceń producentów (zaokrąglone, do zmiany w formularzu).
export const REPLACE_PRESETS: ReplacePreset[] = [
  { key: 'jug', name: 'Filtr w dzbanku', every: 1, unit: 'm', icon: 'GlassWater', keywords: ['dafi', 'brita', 'aquaphor', 'maxtra', 'unimax', 'wklad filtr', 'filtr do dzbanka', 'filtr wody'] },
  { key: 'air', name: 'Filtr oczyszczacza', every: 6, unit: 'm', icon: 'Wind', keywords: ['hepa', 'oczyszczacz', 'filtr powietrza'] },
  { key: 'brushHead', name: 'Końcówki szczoteczki', every: 3, unit: 'm', icon: 'Toothbrush', keywords: ['koncowk', 'oral-b', 'oral b', 'sonicare', 'glowki do szczoteczki', 'glowka szczoteczki'] },
  { key: 'toothbrush', name: 'Szczoteczka do zębów', every: 3, unit: 'm', icon: 'Toothbrush', keywords: ['szczoteczka do zebow', 'szczoteczka'] },
  { key: 'razor', name: 'Ostrza maszynki', every: 1, unit: 'm', icon: 'Scissors', keywords: ['gillette', 'wilkinson', 'ostrz', 'wklady do maszynki', 'maszynk'] },
  { key: 'sponge', name: 'Gąbka do naczyń', every: 2, unit: 'w', icon: 'Square', keywords: ['gabk', 'zmywak'] },
  { key: 'hood', name: 'Filtr okapu', every: 3, unit: 'm', icon: 'Fan', keywords: ['filtr do okapu', 'filtr okapu', 'okap'] },
  { key: 'fridge', name: 'Filtr wody w lodówce', every: 6, unit: 'm', icon: 'Refrigerator', keywords: ['filtr do lodowki', 'filtr lodowki'] },
  { key: 'vacuum', name: 'Filtr odkurzacza', every: 6, unit: 'm', icon: 'Wind', keywords: ['filtr do odkurzacza', 'worki do odkurzacza', 'odkurzacz'] },
  { key: 'ac', name: 'Filtr klimatyzacji', every: 6, unit: 'm', icon: 'Snowflake', keywords: ['filtr klimatyzacji'] },
  { key: 'smoke', name: 'Bateria czujnika dymu', every: 12, unit: 'm', icon: 'BatteryLow', keywords: ['bateria 9v', '9v'] },
  { key: 'pillow', name: 'Poduszka', every: 24, unit: 'm', icon: 'BedDouble', keywords: ['poduszka'] },
];

export const presetByKey = (k?: string) => REPLACE_PRESETS.find((p) => p.key === k);
export const UNIT_LABEL: Record<ReplaceUnit, [string, string, string]> = {
  d: ['dzień', 'dni', 'dni'], w: ['tydzień', 'tygodnie', 'tygodni'], m: ['miesiąc', 'miesiące', 'miesięcy'],
};

function plForm(n: number, forms: [string, string, string]): string {
  if (n === 1) return forms[0];
  const t = n % 10, h = n % 100;
  if (t >= 2 && t <= 4 && !(h >= 12 && h <= 14)) return forms[1];
  return forms[2];
}

// "co 3 miesiące", "co 2 tygodnie", "co miesiąc"
export function everyLabel(every: number, unit: ReplaceUnit): string {
  if (every === 1) return `co ${UNIT_LABEL[unit][0]}`;
  return `co ${every} ${plForm(every, UNIT_LABEL[unit])}`;
}

// Krótko: "3 mies.", "2 tyg.", "10 dni".
export function shortEvery(every: number, unit: ReplaceUnit): string {
  if (unit === 'm' && every % 12 === 0) { const y = every / 12; return y === 1 ? 'rok' : `${y} ${y < 5 ? 'lata' : 'lat'}`; }
  return `${every} ${unit === 'm' ? 'mies.' : unit === 'w' ? 'tyg.' : every === 1 ? 'dzień' : 'dni'}`;
}

const parse = (ymd: string) => { const [y, m, d] = ymd.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const dayDiff = (a: Date, b: Date) => Math.round((new Date(a).setHours(0, 0, 0, 0) - new Date(b).setHours(0, 0, 0, 0)) / 86400000);

export function addInterval(fromYmd: string, every: number, unit: ReplaceUnit): string {
  const d = parse(fromYmd);
  if (unit === 'm') return ymdLocal(addMonthsClipped(d, every));
  d.setDate(d.getDate() + every * (unit === 'w' ? 7 : 1));
  return ymdLocal(d);
}

export interface ReplaceDue {
  nextDate: string;   // YYYY-MM-DD
  daysLeft: number;   // <0 = po terminie
  used: number;       // 0..1+ zużycia okresu
  label: string;      // "za 5 dni" / "dziś" / "3 dni po terminie"
}

export function dueLabel(daysLeft: number): string {
  if (daysLeft < 0) { const n = -daysLeft; if (n > 60) return `${Math.round(n / 30.44)} mies. po terminie`; return `${n} ${n === 1 ? 'dzień' : 'dni'} po terminie`; }
  if (daysLeft === 0) return 'dziś';
  if (daysLeft === 1) return 'jutro';
  if (daysLeft < 45) return `za ${daysLeft} dni`;
  return `za ~${Math.round(daysLeft / 30.44)} mies.`;
}

export function replaceDue(item: Pick<ReplaceItem, 'lastDate' | 'every' | 'unit'> & { dueDate?: string }, now: Date = new Date()): ReplaceDue {
  const nextDate = item.dueDate ?? addInterval(item.lastDate, item.every, item.unit);
  const daysLeft = dayDiff(parse(nextDate), now);
  const total = Math.max(1, dayDiff(parse(nextDate), parse(item.lastDate)));
  const used = Math.max(0, dayDiff(now, parse(item.lastDate)) / total);
  return { nextDate, daysLeft, used, label: dueLabel(daysLeft) };
}

export function sortByDue(items: ReplaceItem[], now: Date = new Date()): { item: ReplaceItem; due: ReplaceDue }[] {
  return items.map((item) => ({ item, due: replaceDue(item, now) })).sort((a, b) => a.due.daysLeft - b.due.daysLeft);
}

// Oznaczenie wymiany: nowa data na szczyt, poprzednia do historii (bez duplikatów).
export function markReplaced(item: ReplaceItem, when: string, nowIso: string = new Date().toISOString()): ReplaceItem {
  const date = when.slice(0, 10); // data płatności z banku ma godzinę
  if (date === item.lastDate) return item;
  const all = [...new Set([item.lastDate, ...item.history, date])].sort().reverse();
  const [lastDate, ...history] = all;
  return { ...item, lastDate, history: history.slice(0, 50), updatedAt: nowIso };
}

// Cofnięcie ostatniej wymiany (pomyłka) — poprzednia data wraca jako ostatnia.
export function undoLastReplace(item: ReplaceItem, nowIso: string = new Date().toISOString()): ReplaceItem {
  if (item.history.length === 0) return item;
  const [lastDate, ...history] = item.history;
  return { ...item, lastDate, history, updatedAt: nowIso };
}

// Średni realny odstęp między wymianami (dni) — z historii, gdy ≥2 daty.
export function realAvgDays(item: Pick<ReplaceItem, 'lastDate' | 'history'>): number | null {
  const dates = [item.lastDate, ...item.history].sort();
  if (dates.length < 2) return null;
  const span = dayDiff(parse(dates[dates.length - 1]), parse(dates[0]));
  return Math.round(span / (dates.length - 1));
}

// ── Zakupy z paragonów ────────────────────────────────────────────────────────
const fold = (s: string) => s.toLowerCase()
  .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e').replace(/ł/g, 'l').replace(/ń/g, 'n')
  .replace(/ó/g, 'o').replace(/ś/g, 's').replace(/ż/g, 'z').replace(/ź/g, 'z');

export interface ReplaceBuy { expenseId: string; date: string; text: string; price: number | null; unitPrice?: number }

// Zakupy pasujące do słów rzeczy (pozycje paragonu, a bez pozycji — notatka).
export function findBuys(item: Pick<ReplaceItem, 'keywords'>, expenses: Expense[]): ReplaceBuy[] {
  const kws = item.keywords.map(fold).filter((k) => k.length >= 2);
  if (kws.length === 0) return [];
  const out: ReplaceBuy[] = [];
  for (const e of expenses) {
    if (e.type !== 'expense') continue;
    const hit = e.receiptItems?.find((ri) => !ri.excluded && kws.some((k) => fold(ri.name).includes(k)));
    if (hit) { out.push({ expenseId: e.id, date: e.date.slice(0, 10), text: hit.name, price: hit.price, unitPrice: unitsOf(hit).unitPrice }); continue; }
    if (!e.receiptItems?.length && e.note && kws.some((k) => fold(e.note).includes(k))) {
      out.push({ expenseId: e.id, date: e.date.slice(0, 10), text: e.note, price: e.amount });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : -1));
}

// Zakup PO ostatniej wymianie (i nieodrzucony) → "Kupione 12.11 — wymienione?".
export function pendingBuy(item: ReplaceItem, expenses: Expense[]): ReplaceBuy | null {
  const dismissed = new Set(item.dismissedBuys ?? []);
  return findBuys(item, expenses).find((b) => b.date > item.lastDate && !dismissed.has(b.expenseId)) ?? null;
}

// Koszt roczny: ostatnia cena za sztukę × liczba wymian w roku.
export function yearlyCost(item: Pick<ReplaceItem, 'every' | 'unit' | 'keywords'>, expenses: Expense[]): number | null {
  const last = findBuys(item, expenses).find((b) => b.price != null && b.price > 0);
  if (!last || last.price == null) return null;
  const perYear = item.unit === 'm' ? 12 / item.every : item.unit === 'w' ? 52 / item.every : 365 / item.every;
  return round2((last.unitPrice ?? last.price) * perYear); // opakowanie 4 końcówek za 80 zł = 20 zł za wymianę
}

// ── Wspólna lista: dom + pojazdy ─────────────────────────────────────────────
// (2026-11-13, user: "tutaj też muszą się pokazywać zwykłe rzeczy, ale też te
// rzeczy z samochodu — olej do wymienienia za tydzień"). Serwis pojazdów żyje w
// vehiclesStore (ekran Pojazdy); tu najnowszy wpis per pozycja z interwałem.
export interface CarMaint {
  vehicleId: string; vehicleName: string; vehicleColor: string; label: string; every: number; lastDate: string;
  entryId: string; kind: MaintKind | null; dueDate: string;
  /** przypomnienie części (Vehicle.partIntervals) — "Wymienione" dodaje wpis z tą częścią, nie odnawia wpisu */
  part?: string;
  /** termin to szacunek z tempa jazdy, a licznik limitu jeszcze nie przekroczył */
  guess?: boolean;
}
export type ReplaceRow =
  | { key: string; kind: 'home'; item: ReplaceItem; due: ReplaceDue }
  | { key: string; kind: 'car'; car: CarMaint; due: ReplaceDue };

type CarSource = Pick<Vehicle, 'id' | 'name' | 'color' | 'maintenance'> & Partial<Pick<Vehicle, 'fuelLog' | 'odometerLog' | 'ownedSince' | 'ownedKm' | 'partIntervals' | 'odoSwaps' | 'soldOn'>>;

// Najnowszy wpis per pozycja, z terminem z utils/vehicleDeadlines.ts (2026-11-29: jawne "do kiedy"
// dla OC/przeglądu, olej także po km) — wpis bez żadnego terminu = bez przypomnienia.
export function carMaintItems(vehicles: CarSource[], now: Date = new Date()): CarMaint[] {
  const out: CarMaint[] = [];
  for (const v of vehicles) {
    if (v.soldOn) continue; // sprzedany pojazd niczego nie przypomina
    const ctx = dueCtx(v);
    const latest = new Map<string, VehicleMaintenance>();
    for (const m of v.maintenance) {
      const key = maintKindOf(m) ?? m.label;
      const cur = latest.get(key);
      if (!cur || m.date > cur.date) latest.set(key, m);
    }
    for (const m of latest.values()) {
      const due = maintenanceDue(m, ctx, now);
      if (!due.dueDate) continue;
      out.push({
        vehicleId: v.id, vehicleName: v.name, vehicleColor: v.color, label: m.label,
        every: spanMonths(m) ?? m.intervalMonths ?? 12, lastDate: m.date.slice(0, 10),
        entryId: m.id, kind: maintKindOf(m), dueDate: due.dueDate, guess: due.byKm && (due.kmLeft ?? 0) > 0,
      });
    }
    // części z ustawionym interwałem (2026-11-29)
    for (const ps of partStatuses(v, now)) {
      if (!ps.due?.dueDate) continue;
      const work = latest.get(ps.name);
      if (work && maintenanceDue(work, ctx, now).dueDate) continue; // ta sama rzecz jako praca z własnym terminem — już jest
      out.push({
        vehicleId: v.id, vehicleName: v.name, vehicleColor: v.color, label: ps.name,
        every: ps.interval?.months ?? 12, lastDate: ps.last.date.slice(0, 10),
        entryId: ps.last.id, kind: null, dueDate: ps.due.dueDate, part: ps.name, guess: ps.due.byKm && (ps.due.kmLeft ?? 0) > 0,
      });
    }
  }
  return out;
}

export function allReplaceRows(items: ReplaceItem[], vehicles: CarSource[], now: Date = new Date()): ReplaceRow[] {
  const rows: ReplaceRow[] = items.map((item) => ({ key: item.id, kind: 'home' as const, item, due: replaceDue(item, now) }));
  const today = ymdLocal(now);
  for (const c of carMaintItems(vehicles, now)) {
    // Szacunek nie pokazuje „4 mies. po terminie”, dopóki licznik tego nie potwierdzi — najwyżej „dziś”.
    const car = c.guess && c.dueDate < today ? { ...c, dueDate: today } : c;
    rows.push({ key: `car:${car.vehicleId}:${car.part ? 'part:' : ''}${car.label}`, kind: 'car', car, due: replaceDue({ lastDate: car.lastDate, every: car.every, unit: 'm', dueDate: car.dueDate }, now) });
  }
  return rows.sort((a, b) => a.due.daysLeft - b.due.daysLeft);
}

export const rowName = (r: ReplaceRow) => (r.kind === 'home' ? r.item.name : r.car.label);

// Przypomnienia dla serwisu pojazdów: tydzień przed (czas na umówienie warsztatu). OC i przegląd
// (2026-11-29): 14 dni przed (czas na porównanie ofert / wizytę na stacji) i jeszcze 2 dni przed.
export const CAR_REMIND_DAYS = 7;
export const CAR_DEADLINE_REMIND_DAYS = 14;
export const CAR_DEADLINE_REMIND_AGAIN = 2;
export function carReminderItems(cars: CarMaint[]): ReplaceItem[] {
  return cars.map((c) => {
    const deadline = c.kind === 'oc' || c.kind === 'przeglad';
    return {
      id: `car_${c.vehicleId}_${c.part ? 'part_' : ''}${(c.kind ?? c.label).replace(/[^A-Za-z0-9]/g, '').slice(0, 24)}`,
      name: `${c.vehicleName}: ${c.label}`, every: c.every, unit: 'm' as const, lastDate: c.lastDate, history: [],
      remindDaysBefore: deadline ? CAR_DEADLINE_REMIND_DAYS : CAR_REMIND_DAYS,
      ...(deadline ? { remindAgainDaysBefore: CAR_DEADLINE_REMIND_AGAIN, deadline: true } : {}),
      dueDate: c.dueDate, vehicleId: c.vehicleId, ...(c.guess ? { guess: true } : {}),
      keywords: [], createdAt: '', updatedAt: '',
    };
  });
}
