import { isOthersMoney } from './payer';
import { MAINT_KIND_LABEL, OIL_EXTRA_PARTS, maintKindsFor, type MaintKind, type Vehicle, type VehicleMaintenance } from '@/types/vehicles';
import { addMonthsClipped, ymdLocal } from './dateMath';
import { toDash } from './odoSwap';

// Terminy auta (2026-11-29, user: "dodać w pojazdach do kiedy jest przegląd (kiedy był robiony i do
// kiedy), tak samo OC z przypomnieniami, i wymiany oleju"). Czysta logika: termin wpisu serwisu
// (jawne "do kiedy" > interwał miesięcy; olej dodatkowo co N km — wygrywa wcześniejszy, data z km
// szacowana z tempa jazdy), stan (ok / niedługo / po terminie), najbliższy termin na Dashboard i
// "odnowienie" (nowy wpis po zrobieniu). Przypomnienia: utils/replacements.ts carMaintItems.

export const MAINT_KINDS: MaintKind[] = ['przeglad', 'oc', 'olej'];
export const MAINT_KIND_SHORT: Record<MaintKind, string> = { przeglad: 'Przegląd', oc: 'OC', olej: 'Olej' };
export const OIL_DEFAULT_KM = 15000;
export const OIL_DEFAULT_MONTHS = 12;
/** Ile dni przed terminem kafel robi się pomarańczowy ("niedługo"). */
export const DEADLINE_SOON_DAYS = 30;
/** Olej: tyle km przed limitem też "niedługo". */
export const OIL_SOON_KM = 1000;

/** Rodzaj kluczowego wpisu — `kind` albo (stare wpisy) rozpoznany po nazwie. */
export function maintKindOf(m: Pick<VehicleMaintenance, 'label' | 'kind'>): MaintKind | null {
  if (m.kind) return m.kind;
  const l = m.label.toLowerCase();
  if (/przegl[aą]d tech|badanie tech/.test(l)) return 'przeglad';
  if (/^oc\b|\boc\b|ubezpieczenie oc/.test(l)) return 'oc';
  // Tylko olej silnika — skrzynia, wspomaganie, wyciek czy sam filtr to osobne prace (2026-12-26).
  if (/olej/.test(l) && !/skrzyn|przek[łl]adn|dyferen|\bmost|hamulc|wspomag|wyciek|uszczel|dolew|czujnik|chłodnic|misk|pomp|^filtr/.test(l)) return 'olej';
  return null;
}

const parse = (ymd: string) => { const [y, m, d] = ymd.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const days = (a: Date, b: Date) => Math.round((a.getTime() - b.getTime()) / 86400000);
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

type OdoSource = Partial<Pick<Vehicle, 'fuelLog' | 'odometerLog' | 'maintenance' | 'ownedSince' | 'ownedKm' | 'odoSwaps'>>;
/**
 * Wszystkie odczyty licznika pojazdu, od najstarszych: ręczne, z tankowań i z wpisów serwisu z przebiegiem
 * (przegląd, olej, praca przy aucie — 2026-11-29, user: "przy przeglądzie licznik, ile na nim było").
 * Jedno źródło dla przebiegu, km/miesiąc i terminów (utils/vehicleMatch.ts vehicleStats/currentOdometer).
 */
export interface OdoReading {
  date: string; km: number;
  /** skąd odczyt (okno "Skąd te liczby" w Pojazdach): ręczny licznik, tankowanie albo wpis serwisu */
  source: 'odo' | 'fuel' | 'maint' | 'buy' | 'swap';
  label: string; id: string;
}
export function odometerReadings(v: OdoSource): OdoReading[] {
  return [
    ...(v.odometerLog ?? []).map((o) => ({ date: o.date.slice(0, 10), km: o.km, source: 'odo' as const, label: 'Odczyt licznika', id: o.id })),
    ...(v.fuelLog ?? []).map((f) => ({ date: f.date.slice(0, 10), km: f.odometerKm, source: 'fuel' as const, label: 'Tankowanie', id: f.id })),
    ...(v.maintenance ?? []).filter((m) => m.odometerKm != null && m.odometerKm > 0)
      .map((m) => ({ date: m.date.slice(0, 10), km: m.odometerKm as number, source: 'maint' as const, label: m.label, id: m.id })),
    ...(v.ownedSince && v.ownedKm ? [{ date: v.ownedSince.slice(0, 10), km: v.ownedKm, source: 'buy' as const, label: 'Przebieg przy zakupie', id: 'buy' }] : []),
    ...(v.odoSwaps ?? []).map((x) => ({ date: x.date.slice(0, 10), km: x.totalKm, source: 'swap' as const, label: 'Wymiana licznika', id: x.id })),
  ].filter((r) => r.km > 0).sort((a, b) => a.date.localeCompare(b.date) || a.km - b.km);
}
const readings = odometerReadings;
/** Odczyty od zakupu (`ownedSince`) — do średnich i tempa jazdy usera (bez jazdy poprzedniego właściciela). */
export function ownReadings(v: OdoSource): OdoReading[] {
  const r = odometerReadings(v);
  const since = v.ownedSince?.slice(0, 10);
  return since ? r.filter((x) => x.date >= since) : r;
}
export function odometerOf(v: OdoSource): number | null {
  const r = readings(v);
  return r.length ? Math.max(...r.map((x) => x.km)) : null;
}
/** To, co dziś pokazuje zegar w aucie (po wymianie licznika mniej niż przebieg łączny). */
export function dashOf(v: OdoSource): number | null {
  const km = odometerOf(v);
  return km == null ? null : Math.max(0, toDash(v, ymdLocal(new Date()), km));
}
/** Dzień ostatniego odczytu licznika — od niego liczy się szacunek „kiedy dojdzie do limitu km”. */
export function odometerDateOf(v: OdoSource): string | null {
  const r = readings(v);
  return r.length ? r.reduce((a, b) => (b.km >= a.km ? b : a)).date : null;
}
/** Dzień pierwszego odczytu, który doszedł do `km` — stały termin „po limicie”, nie ruszany kolejnymi tankowaniami. */
const crossedAt = (v: OdoSource) => (km: number): string | null => readings(v).filter((x) => x.km >= km).map((x) => x.date.slice(0, 10)).sort()[0] ?? null;
export const dueCtx = (v: OdoSource) => ({ odometer: odometerOf(v), kmPerMonth: kmPerMonthOf(v), odometerAt: odometerDateOf(v), crossedAt: crossedAt(v) });
/** Średnio km/miesiąc z całej historii licznika (≥14 dni) — jak vehicleStats.kmPerMonth. */
export function kmPerMonthOf(v: OdoSource): number | null {
  const r = ownReadings(v);
  if (r.length < 2) return null;
  const first = r[0], last = r[r.length - 1];
  const d = days(parse(last.date), parse(first.date));
  return d >= 14 && last.km > first.km ? ((last.km - first.km) / d) * 30.44 : null;
}

export interface DueInfo {
  dueDate: string | null;   // YYYY-MM-DD
  daysLeft: number | null;  // ujemne = po terminie
  kmLeft: number | null;    // olej: km do limitu (ujemne = przekroczony)
  byKm: boolean;            // termin wyznaczył limit km (szacowany z tempa jazdy)
  used: number | null;      // 0..1 — ile okresu minęło (pasek)
}

export function maintenanceDue(
  m: Pick<VehicleMaintenance, 'date' | 'dueDate' | 'intervalMonths' | 'intervalKm' | 'odometerKm'>,
  ctx: { odometer: number | null; kmPerMonth: number | null; odometerAt?: string | null; crossedAt?: (km: number) => string | null },
  now: Date = new Date(),
): DueInfo {
  const today = startOfDay(now);
  const start = m.date.slice(0, 10);
  let due: string | null = m.dueDate?.slice(0, 10)
    ?? (m.intervalMonths ? ymdLocal(addMonthsClipped(parse(start), m.intervalMonths)) : null);
  let kmLeft: number | null = null;
  let byKm = false;
  if (m.intervalKm && m.odometerKm != null && ctx.odometer != null) {
    kmLeft = m.odometerKm + m.intervalKm - ctx.odometer;
    let kmDate: string | null = null;
    // Termin z km stoi w miejscu także po fakcie (2026-12-27: „dziś” codziennie od nowa = powiadomienie co rano bez końca).
    if (kmLeft <= 0) kmDate = ctx.crossedAt?.(m.odometerKm + m.intervalKm) ?? ymdLocal(today);
    else if (ctx.kmPerMonth && ctx.kmPerMonth > 0) {
      // Od dnia ODCZYTU, nie od dziś: bez nowego odczytu termin uciekał codziennie o dzień i nie przychodził nigdy.
      const from = ctx.odometerAt ? parse(ctx.odometerAt) : today;
      const d = new Date(from); d.setDate(d.getDate() + Math.round((kmLeft / ctx.kmPerMonth) * 30.44));
      kmDate = ymdLocal(d);
    }
    if (kmDate && (!due || kmDate < due)) { due = kmDate; byKm = true; }
  }
  if (!due) return { dueDate: null, daysLeft: null, kmLeft, byKm, used: null };
  const total = days(parse(due), parse(start));
  let used = total > 0 ? clamp01(days(today, parse(start)) / total) : 1;
  if (kmLeft != null && m.intervalKm) used = Math.max(used, clamp01((m.intervalKm - kmLeft) / m.intervalKm));
  return { dueDate: due, daysLeft: days(parse(due), today), kmLeft, byKm, used };
}

export type DeadlineTone = 'ok' | 'soon' | 'late' | 'none';
export function toneOf(due: DueInfo | null): DeadlineTone {
  if (!due || due.dueDate == null) return 'none';
  // Dzień wyliczony z tempa jazdy to szacunek: dopóki licznik nie przekroczył limitu, „wkrótce”, nie „po terminie”.
  const guess = due.byKm && due.kmLeft != null && due.kmLeft > 0;
  if (((due.daysLeft ?? 0) < 0 && !guess) || (due.kmLeft != null && due.kmLeft <= 0)) return 'late';
  if ((due.daysLeft ?? 999) <= DEADLINE_SOON_DAYS || (due.kmLeft != null && due.kmLeft <= OIL_SOON_KM)) return 'soon';
  return 'ok';
}

export interface VehicleDeadline {
  kind: MaintKind;
  label: string;
  entry: VehicleMaintenance | null; // najnowszy wpis tego rodzaju
  due: DueInfo | null;
  tone: DeadlineTone;
}

export function latestOfKind(v: Pick<Vehicle, 'maintenance'>, kind: MaintKind): VehicleMaintenance | null {
  let best: VehicleMaintenance | null = null;
  for (const m of v.maintenance ?? []) {
    if (maintKindOf(m) !== kind) continue;
    if (!best || m.date.slice(0, 10) > best.date.slice(0, 10)) best = m;
  }
  return best;
}

type KindSource = Partial<Pick<Vehicle, 'kind' | 'body' | 'fuelTypes' | 'soldOn'>>;
/** Kluczowe terminy pojazdu (przegląd, OC, olej — wg rodzaju, `maintKindsFor`) — także puste ("dodaj"). */
export function vehicleDeadlines(v: Pick<Vehicle, 'maintenance'> & OdoSource & KindSource, now: Date = new Date()): VehicleDeadline[] {
  const ctx = dueCtx(v);
  const kinds = v.soldOn ? [] : maintKindsFor(v); // sprzedany: nic już nie pilnujemy
  return MAINT_KINDS.filter((k) => kinds.includes(k)).map((kind) => {
    const entry = latestOfKind(v, kind);
    const due = entry ? maintenanceDue(entry, ctx, now) : null;
    return { kind, label: MAINT_KIND_LABEL[kind], entry, due, tone: toneOf(due) };
  });
}

/** "za 12 dni" / "jutro" / "dziś" / "3 dni po terminie" / "za ~4 mies." */
export function daysText(n: number): string {
  if (n < -60) return `${Math.round(-n / 30.44)} mies. po terminie`;
  if (n < 0) return `${-n} ${-n === 1 ? 'dzień' : 'dni'} po terminie`;
  if (n === 0) return 'dziś';
  if (n === 1) return 'jutro';
  if (n < 60) return `za ${n} dni`;
  return `za ~${Math.round(n / 30.44)} mies.`;
}

const fmtKm = (n: number) => Math.round(n).toLocaleString('pl-PL');

/** Główna linijka stanu terminu (karta w Pojazdach). */
export function deadlineText(d: VehicleDeadline): string {
  if (!d.entry) return 'brak danych';
  if (!d.due || d.due.dueDate == null) return d.due?.kmLeft != null ? kmText(d.due.kmLeft) : 'bez terminu';
  if (d.kind === 'olej' && d.due.kmLeft != null && (d.due.byKm || d.due.kmLeft <= OIL_SOON_KM)) return kmText(d.due.kmLeft);
  return daysText(d.due.daysLeft ?? 0);
}
function kmText(kmLeft: number): string {
  return kmLeft <= 0 ? `${fmtKm(-kmLeft)} km po limicie` : `za ${fmtKm(kmLeft)} km`;
}

/** Najpilniejszy termin (po terminie albo ≤30 dni / ≤1000 km) — na kafel auta na Dashboardzie. */
export function urgentDeadline(v: Pick<Vehicle, 'maintenance'> & OdoSource & KindSource, now: Date = new Date()): { kind: MaintKind; text: string; tone: 'soon' | 'late' } | null {
  const list = vehicleDeadlines(v, now).filter((d) => d.tone === 'soon' || d.tone === 'late');
  if (!list.length) return null;
  list.sort((a, b) => (a.tone === b.tone ? (a.due?.daysLeft ?? 0) - (b.due?.daysLeft ?? 0) : a.tone === 'late' ? -1 : 1));
  const d = list[0];
  return { kind: d.kind, text: `${MAINT_KIND_SHORT[d.kind]} ${deadlineText(d)}`, tone: d.tone as 'soon' | 'late' };
}

/** Miesiące między datą wykonania a "do kiedy" (OC/przegląd) — do powtórzenia przy odnowieniu. */
export function spanMonths(m: Pick<VehicleMaintenance, 'date' | 'dueDate' | 'intervalMonths'>): number | null {
  if (m.dueDate) return Math.max(1, Math.round(days(parse(m.dueDate), parse(m.date)) / 30.44));
  return m.intervalMonths ?? null;
}

/**
 * Nowy wpis "zrobione" na bazie poprzedniego (Wymiany → "Wymienione", "Zrobione" w Pojazdach):
 * ten sam rodzaj i interwały; OC = nowa polisa od dnia po końcu starej (gdy ta jeszcze trwa albo
 * skończyła się niedawno), przegląd = od dziś na ten sam okres; olej = przebieg z licznika.
 */
export function renewMaintenance(prev: VehicleMaintenance, today: string, odometer: number | null): Omit<VehicleMaintenance, 'id'> {
  const kind = maintKindOf(prev) ?? undefined;
  const span = spanMonths(prev);
  let date = today;
  if (kind === 'oc' && prev.dueDate) {
    const dayAfter = parse(prev.dueDate); dayAfter.setDate(dayAfter.getDate() + 1);
    if (days(dayAfter, parse(today)) >= -30) date = ymdLocal(dayAfter);
  }
  const out: Omit<VehicleMaintenance, 'id'> = { label: prev.label, date, ...(kind ? { kind } : {}) };
  if (prev.dueDate && span) {
    const d = addMonthsClipped(parse(date), span);
    if (kind === 'oc') d.setDate(d.getDate() - 1); // polisa roczna: 11.12 → 10.12
    out.dueDate = ymdLocal(d);
  } else if (prev.intervalMonths) out.intervalMonths = prev.intervalMonths;
  // olej / filtr zwykle ten sam co ostatnio; część "przy okazji" zaznacza się od nowa (poza filtrem oleju)
  if (kind === 'olej') {
    if (prev.oil) out.oil = prev.oil;
    if (prev.filter) out.filter = prev.filter;
    out.parts = (prev.parts ?? ['Filtr oleju']).filter((p) => p === 'Filtr oleju');
  }
  if (prev.intervalKm) {
    out.intervalKm = prev.intervalKm;
    if (prev.intervalMonths && !out.intervalMonths) out.intervalMonths = prev.intervalMonths;
    if (odometer != null) out.odometerKm = odometer;
  }
  return out;
}

/** Części do zaznaczenia przy wymianie oleju: stałe + własne z historii; bez "Filtry LPG", gdy auto nie ma LPG. */
export function oilPartOptions(v: Pick<Vehicle, 'maintenance'> & Partial<Pick<Vehicle, 'fuelTypes'>>): string[] {
  const base = OIL_EXTRA_PARTS.filter((p) => p !== 'Filtry LPG' || (v.fuelTypes ?? []).includes('lpg'));
  const own = new Set<string>();
  for (const m of v.maintenance ?? []) for (const p of m.parts ?? []) if (!base.includes(p)) own.add(p);
  return [...base, ...own];
}

/** Kiedy ostatnio wymieniono daną część (z wpisów oleju "przy okazji"), YYYY-MM-DD albo null. */
export function lastPartDate(v: Pick<Vehicle, 'maintenance'>, part: string, exceptId?: string): string | null {
  let best: string | null = null;
  for (const m of v.maintenance ?? []) {
    if (m.id === exceptId || !(m.parts ?? []).includes(part)) continue;
    const d = m.date.slice(0, 10);
    if (!best || d > best) best = d;
  }
  return best;
}

// ── Bez zdublowanych wpisów (2026-11-29, user: "usuwanie wpisu oleju nie działa") ─────────────────
// Kilka razy "Zapisz" w trybie nowego wpisu dawało kilka identycznych wpisów z tą samą datą — usunięcie
// jednego odsłaniało następny taki sam. Ten sam rodzaj (albo nazwa) + ten sam dzień = jeden wpis:
// zostaje najpełniejszy (koszt, części, olej, przebieg…), brakujące pola uzupełnia z pozostałych.
const maintKey = (m: Pick<VehicleMaintenance, 'label' | 'kind' | 'date'>) => `${maintKindOf(m) ?? m.label.trim().toLowerCase()}|${m.date.slice(0, 10)}`;
const richness = (m: VehicleMaintenance) =>
  (m.expenseId ? 8 : 0) + (m.cost ? 4 : 0) + (m.parts?.length ?? 0) + (m.oil ? 2 : 0) + (m.filter ? 2 : 0) + (m.odometerKm != null ? 1 : 0) + (m.dueDate ? 1 : 0);

export function sameMaintDay(a: Pick<VehicleMaintenance, 'label' | 'kind' | 'date'>, b: Pick<VehicleMaintenance, 'label' | 'kind' | 'date'>): boolean {
  return maintKey(a) === maintKey(b);
}

/**
 * Czy to ten sam serwis wpisany dwa razy: ten sam rodzaj i dzień, a koszt / przebieg / opis nie mówią czego innego.
 * Dwie różne prace jednego dnia (inna cena albo opis) zostają osobno — druga nadpisywała pierwszą (2026-12-26).
 */
export function sameMaint(a: Partial<VehicleMaintenance> & Pick<VehicleMaintenance, 'label' | 'date'>, b: Partial<VehicleMaintenance> & Pick<VehicleMaintenance, 'label' | 'date'>): boolean {
  if (!sameMaintDay(a, b)) return false;
  const agree = (x: unknown, y: unknown) => x == null || y == null || x === '' || y === '' || x === y;
  return (!a.cost || !b.cost || Math.abs(a.cost - b.cost) < 0.005) && agree(a.odometerKm, b.odometerKm)
    && agree(a.note?.trim().toLowerCase(), b.note?.trim().toLowerCase());
}

export function dedupeMaintenance(list: VehicleMaintenance[]): VehicleMaintenance[] {
  const byKey = new Map<string, VehicleMaintenance[][]>();
  const groups: VehicleMaintenance[][] = [];
  for (const m of list) {
    const k = maintKey(m);
    const gs = byKey.get(k) ?? [];
    const g = gs.find((x) => x.every((y) => sameMaint(y, m)));
    if (g) g.push(m); else { const n = [m]; gs.push(n); groups.push(n); byKey.set(k, gs); }
  }
  if (groups.length === list.length) return list; // nic do scalenia — ta sama tablica (bez zbędnych zapisów)
  const out: VehicleMaintenance[] = [];
  for (const g of groups) {
    if (g.length === 1) { out.push(g[0]); continue; }
    const sorted = [...g].sort((a, b) => richness(b) - richness(a));
    let merged: VehicleMaintenance = sorted[0];
    for (const o of sorted.slice(1)) {
      for (const [k, val] of Object.entries(o) as [keyof VehicleMaintenance, unknown][]) {
        if (merged[k] === undefined && val !== undefined && k !== 'expenseId' && k !== 'linkedExisting') merged = { ...merged, [k]: val };
      }
    }
    out.push(merged);
  }
  return out;
}

// ── Części (2026-11-29, user: "przypomnienia dla części — filtr kabinowy co rok, klocki co 30 tys. km") ───────
// Każda część wymieniona przy okazji (VehicleMaintenance.parts; poza filtrem oleju, który idzie z olejem) ma
// własny termin od OSTATNIEJ wymiany tej części: `Vehicle.partIntervals[nazwa]` (miesiące / km — co pierwsze).
// Karta "Części" w Pojazdach + przypomnienia przez Wymiany (utils/replacements.ts carMaintItems).
export interface PartStatus {
  name: string;
  last: VehicleMaintenance;          // wpis z ostatnią wymianą
  interval: { months?: number; km?: number } | null;
  due: DueInfo | null;
  tone: DeadlineTone;
}
const PART_SKIP = new Set(['Filtr oleju']);

export function partStatuses(v: Pick<Vehicle, 'maintenance'> & OdoSource & Partial<Pick<Vehicle, 'partIntervals' | 'soldOn'>>, now: Date = new Date()): PartStatus[] {
  const last = new Map<string, VehicleMaintenance>();
  for (const m of v.maintenance ?? []) {
    for (const p of m.parts ?? []) {
      if (PART_SKIP.has(p)) continue;
      const cur = last.get(p);
      if (!cur || m.date.slice(0, 10) > cur.date.slice(0, 10)) last.set(p, m);
    }
  }
  // Ta sama część wymieniona jako osobna praca („Wymiana: Filtr powietrza”) też liczy się jako ostatnia wymiana.
  for (const m of v.maintenance ?? []) {
    const name = m.label.replace(/^Wymiana:\s*/i, '').trim();
    const cur = last.get(name);
    if (cur && m.date.slice(0, 10) > cur.date.slice(0, 10)) last.set(name, m);
  }
  const ctx = dueCtx(v);
  const out: PartStatus[] = [];
  for (const [name, m] of last) {
    const iv = v.partIntervals?.[name] ?? null;
    const has = !v.soldOn && (!!iv && ((iv.months ?? 0) > 0 || (iv.km ?? 0) > 0));
    const due = has ? maintenanceDue({ date: m.date, intervalMonths: iv?.months, intervalKm: iv?.km, odometerKm: m.odometerKm }, ctx, now) : null;
    out.push({ name, last: m, interval: has ? iv : null, due, tone: toneOf(due) });
  }
  const rank = (p: PartStatus) => (p.tone === 'late' ? 0 : p.tone === 'soon' ? 1 : p.tone === 'ok' ? 2 : 3);
  return out.sort((a, b) => rank(a) - rank(b) || (a.due?.daysLeft ?? 1e9) - (b.due?.daysLeft ?? 1e9) || a.name.localeCompare(b.name));
}

/** Tekst stanu części: "za 3 mies." / "za 1 200 km" / "bez przypomnienia". */
export function partText(p: PartStatus): string {
  if (!p.due || p.due.dueDate == null) return 'bez przypomnienia';
  if (p.due.kmLeft != null && (p.due.byKm || p.due.kmLeft <= OIL_SOON_KM)) return p.due.kmLeft <= 0 ? `${fmtKm(-p.due.kmLeft)} km po limicie` : `za ${fmtKm(p.due.kmLeft)} km`;
  return daysText(p.due.daysLeft ?? 0);
}


// ── Kontrolki przy aucie (2026-12-13, user: „ROZRZĄD ma się pokazać, jak od ostatniej wymiany minął okres, tak
// samo filtry itp.; każda kontrolka po kliknięciu otwiera panel z tym, co do zrobienia”). Jak deska rozdzielcza:
// świeci tylko to, co wymaga uwagi — termin (przegląd/OC/olej), praca z interwałem (rozrząd, klocki, płyny…)
// i część z przypomnieniem (filtry, świece…), gdy niedługo (≤30 dni / ≤1000 km) albo po terminie. Brak wpisu
// przeglądu/OC/oleju = szara kontrolka (żeby dało się go wpisać).
export type LampTarget =
  | { type: 'deadline'; kind: MaintKind }
  | { type: 'work'; entry: VehicleMaintenance }
  | { type: 'part'; name: string; entry: VehicleMaintenance };
export interface VehicleLamp {
  key: string;
  label: string;
  tone: 'late' | 'soon' | 'missing';
  text: string;               // „po terminie 3 dni”, „za 2 tyg.”, „brak wpisu”
  due: DueInfo | null;
  target: LampTarget;
}

function dueText(due: DueInfo | null): string {
  if (!due || due.dueDate == null) return '';
  if (due.kmLeft != null && (due.byKm || due.kmLeft <= OIL_SOON_KM)) return due.kmLeft <= 0 ? `${fmtKm(-due.kmLeft)} km po limicie` : `za ${fmtKm(due.kmLeft)} km`;
  return daysText(due.daysLeft ?? 0);
}

export function vehicleLamps(
  v: Pick<Vehicle, 'maintenance'> & OdoSource & Partial<Pick<Vehicle, 'partIntervals'>> & KindSource,
  now: Date = new Date(),
): VehicleLamp[] {
  if (v.soldOn) return [];
  const out: VehicleLamp[] = [];
  for (const d of vehicleDeadlines(v, now)) {
    if (!d.entry) { out.push({ key: `dl:${d.kind}`, label: MAINT_KIND_SHORT[d.kind], tone: 'missing', text: 'brak wpisu — stuknij i wpisz', due: null, target: { type: 'deadline', kind: d.kind } }); continue; }
    if (d.tone === 'late' || d.tone === 'soon') out.push({ key: `dl:${d.kind}`, label: MAINT_KIND_SHORT[d.kind], tone: d.tone, text: deadlineText(d), due: d.due, target: { type: 'deadline', kind: d.kind } });
  }
  // prace z interwałem (bez przeglądu/OC/oleju — te wyżej): najnowszy wpis per nazwa
  const ctx = dueCtx(v);
  const latest = new Map<string, VehicleMaintenance>();
  for (const m of v.maintenance ?? []) {
    if (maintKindOf(m)) continue;
    const cur = latest.get(m.label);
    if (!cur || m.date.slice(0, 10) > cur.date.slice(0, 10)) latest.set(m.label, m);
  }
  for (const m of latest.values()) {
    if (!m.intervalMonths && !m.intervalKm && !m.dueDate) continue;
    const due = maintenanceDue(m, ctx, now);
    const tone = toneOf(due);
    if (tone === 'late' || tone === 'soon') out.push({ key: `work:${m.label}`, label: m.label, tone, text: dueText(due), due, target: { type: 'work', entry: m } });
  }
  for (const p of partStatuses(v, now)) {
    if (p.tone !== 'late' && p.tone !== 'soon') continue;
    if (latest.has(p.name)) continue; // ta sama nazwa jako praca — już jest
    out.push({ key: `part:${p.name}`, label: p.name, tone: p.tone, text: partText(p), due: p.due, target: { type: 'part', name: p.name, entry: p.last } });
  }
  const rank = { late: 0, soon: 1, missing: 2 } as const;
  return out.sort((a, b) => rank[a.tone] - rank[b.tone] || (a.due?.daysLeft ?? 1e9) - (b.due?.daysLeft ?? 1e9));
}

// ── Rower i inne bez licznika (2026-12-13, user: „ile się wydało na części, kiedy się ostatnio czyściło łańcuch”) ──
export interface CareStats {
  chainLast: VehicleMaintenance | null; // ostatnie czyszczenie/smarowanie/wymiana łańcucha
  chainDays: number | null;
  yearCost: number;                     // koszty wpisów serwisu w tym roku
  totalCost: number;
  count: number;                        // wpisy serwisu w tym roku
}
export function careStats(v: Pick<Vehicle, 'maintenance'>, now: Date = new Date(), payerOf?: (expenseId: string) => string | undefined): CareStats {
  let chainLast: VehicleMaintenance | null = null;
  let yearCost = 0, totalCost = 0, count = 0;
  const y = String(now.getFullYear());
  for (const m of v.maintenance ?? []) {
    if (/łańcuch|lancuch/i.test(m.label) && (!chainLast || m.date.slice(0, 10) > chainLast.date.slice(0, 10))) chainLast = m;
    const payer = m.expenseId ? payerOf?.(m.expenseId) : undefined;
    const cost = isOthersMoney({ payer }) ? 0 : m.cost ?? 0; // zapłacił ktoś inny (jak w książce serwisowej)
    totalCost += cost;
    if (m.date.slice(0, 4) === y) { yearCost += cost; count++; }
  }
  const chainDays = chainLast ? Math.max(0, days(startOfDay(now), parse(chainLast.date))) : null;
  return { chainLast, chainDays, yearCost, totalCost, count };
}
