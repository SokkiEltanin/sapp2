import { isOthersMoney } from './payer';
import { FUEL_TYPE_LABEL, type FuelLog, type MaintKind, type Vehicle, type VehicleMaintenance } from '@/types/vehicles';
import { maintKindOf } from './vehicleDeadlines';
import { swapsOf, toDash } from './odoSwap';
import { zl } from './money';

// Książka serwisowa (2026-11-29, user: "wszystko co będę robił przy aucie zapisywał i miał taką księgę
// elektroniczną z kafelkami po kolei datami wymian i prac"). Oś czasu wpisów serwisu (przegląd, OC, olej,
// praca przy aucie), opcjonalnie z tankowaniami, pogrupowana po latach (od najnowszych) z sumami.

export interface BookItem {
  id: string;
  type: 'maint' | 'fuel' | 'swap' | 'sold';
  date: string;              // YYYY-MM-DD
  title: string;
  kind: MaintKind | null;    // przegląd / OC / olej; null = praca przy aucie albo tankowanie
  odometerKm?: number;       // łączny (do odstępów)
  dashKm?: number;           // to samo tak, jak pokazywał zegar
  cost?: number;
  lines: string[];           // szczegóły (krótkie frazy)
  payer?: string;            // kto zapłacił (z wydatku), gdy nie ja — utils/payer.ts
  beforeOwned?: boolean;     // sprzed zakupu (Vehicle.ownedSince) — historia poprzedniego właściciela, poza sumami
  entry?: VehicleMaintenance;
}
export interface BookYear { year: string; service: number; fuel: number; items: BookItem[] }

const ddmmyy = (ymd: string) => `${ymd.slice(8, 10)}.${ymd.slice(5, 7)}.${ymd.slice(0, 4)}`;
const km = (n: number) => `${Math.round(n).toLocaleString('pl-PL')} km`;

export function maintLines(m: VehicleMaintenance): string[] {
  const kind = maintKindOf(m);
  const out: string[] = [];
  if (m.dueDate) out.push(`${kind === 'oc' ? 'do' : 'ważny do'} ${ddmmyy(m.dueDate)}`);
  if (m.oil) out.push(m.oil);
  if (m.filter) out.push(`filtr ${m.filter}`);
  if (m.parts?.length) out.push(`+ ${m.parts.map((p) => p.toLowerCase()).join(', ')}`);
  if (m.items?.length) out.push(`z paragonu: ${m.items.map((x) => (x.qty > 1 ? `${x.name} ×${x.qty}` : x.name)).join(', ')}`);
  if (m.shop) out.push(m.shop);
  if (m.intervalKm || m.intervalMonths) {
    const every = [m.intervalKm ? `co ${km(m.intervalKm)}` : null, m.intervalMonths ? `${m.intervalKm ? 'lub ' : 'co '}${m.intervalMonths} mies.` : null].filter(Boolean).join(' ');
    if (!m.dueDate) out.push(every);
  }
  if (m.note) out.push(m.note);
  return out;
}

/** `payerOf` = płatnik wydatku po id (podarowane / inna osoba nie wchodzą do sum roku, ale zostają w książce). */
export function serviceBook(v: Pick<Vehicle, 'maintenance' | 'fuelLog'> & Partial<Pick<Vehicle, 'ownedSince' | 'odoSwaps' | 'soldOn'>>, opts: { withFuel?: boolean; payerOf?: (expenseId: string) => string | undefined; stationOf?: (f: FuelLog) => string | null } = {}): BookYear[] {
  const items: BookItem[] = (v.maintenance ?? []).map((m) => ({
    id: m.id, type: 'maint' as const, date: m.date.slice(0, 10), title: m.label, kind: maintKindOf(m),
    odometerKm: m.odometerKm, dashKm: m.odometerKm != null ? toDash(v, m.date, m.odometerKm) : undefined, cost: m.cost, lines: maintLines(m), entry: m,
    payer: m.expenseId ? opts.payerOf?.(m.expenseId) : undefined,
    beforeOwned: !!v.ownedSince && m.date.slice(0, 10) < v.ownedSince.slice(0, 10),
  }));
  if (opts.withFuel) {
    for (const f of v.fuelLog ?? []) {
      const st = opts.stationOf ? opts.stationOf(f) : f.station;
      const ppl = f.liters > 0 ? f.amount / f.liters : null;
      items.push({
        id: f.id, type: 'fuel', date: f.date.slice(0, 10), title: `Tankowanie · ${FUEL_TYPE_LABEL[f.fuelType] ?? f.fuelType}`, kind: null,
        odometerKm: f.odometerKm, dashKm: toDash(v, f.date, f.odometerKm), cost: f.amount, payer: f.expenseId ? opts.payerOf?.(f.expenseId) : undefined,
        lines: [`${st ? `${st} · ` : ''}${f.liters.toLocaleString('pl-PL', { maximumFractionDigits: 1 })} l${f.partial ? ' · dolewka' : ''}${ppl != null ? ` · ${ppl.toFixed(2).replace('.', ',')} zł/l` : ''}`, ...(f.discount ? [`rabat ${zl(f.discount)}`] : [])],
      });
    }
  }
  for (const x of swapsOf(v)) items.push({
    id: x.id, type: 'swap', date: x.date.slice(0, 10), title: 'Wymiana licznika', kind: null, odometerKm: x.totalKm,
    lines: [`${km(toDash({ odoSwaps: swapsOf(v).filter((y) => y.id !== x.id && y.date <= x.date) }, x.date, x.totalKm))} → ${km(x.newKm)}`],
  });
  if (v.soldOn) items.push({ id: 'sold', type: 'sold', date: v.soldOn.slice(0, 10), title: 'Sprzedany', kind: null, lines: [] });
  items.sort((a, b) => b.date.localeCompare(a.date) || (b.odometerKm ?? 0) - (a.odometerKm ?? 0));
  const years: BookYear[] = [];
  for (const it of items) {
    const y = it.date.slice(0, 4);
    let g = years[years.length - 1];
    if (!g || g.year !== y) { g = { year: y, service: 0, fuel: 0, items: [] }; years.push(g); }
    g.items.push(it);
    if (it.cost && !it.beforeOwned && !isOthersMoney({ payer: it.payer })) { if (it.type === 'fuel') g.fuel += it.cost; else g.service += it.cost; }
  }
  return years;
}

/** Odstęp między sąsiednimi wpisami osi czasu (2026-12-02, oś czasu pojazdu): dni i km (gdy oba mają licznik). */
export function bookGap(newer: Pick<BookItem, 'date' | 'odometerKm'>, older: Pick<BookItem, 'date' | 'odometerKm'>): { days: number; km: number | null } {
  const d = (ymd: string) => new Date(`${ymd}T12:00:00`).getTime();
  const days = Math.round((d(newer.date) - d(older.date)) / 86400000);
  const km = newer.odometerKm != null && older.odometerKm != null && newer.odometerKm >= older.odometerKm ? newer.odometerKm - older.odometerKm : null;
  return { days, km };
}

export type BookFilter = 'all' | 'service' | 'fuel';
/** Filtr osi czasu: wszystko / sam serwis / same tankowania (puste lata znikają). */
export function filterBook(years: BookYear[], f: BookFilter): BookYear[] {
  if (f === 'all') return years;
  return years
    .map((y) => ({ ...y, items: y.items.filter((it) => (f === 'fuel' ? it.type === 'fuel' : it.type !== 'fuel')) }))
    .filter((y) => y.items.length > 0);
}
