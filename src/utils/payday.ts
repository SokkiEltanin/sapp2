import type { Expense } from '@/types/finances';
import type { CalendarEvent } from '@/types/calendar';
import type { Employer } from '@/types/work';
import type { Vehicle } from '@/types/vehicles';
import { addDaysISO, employerPaychecks, isEtat, plHolidays } from './etat';
import { workMonthProgress } from './workMonth';
import { upcomingPayments, type UpcomingPayment } from './recurringBills';
import { findExpenseForBankTx, type ParsedBankTx } from './bankNotification';
import type { Subscription } from '@/types/subscriptions';
import { ymdLocal } from './dateMath';
import { round2 } from './money';

// „Ile mogę wydać do wypłaty” (2027-01-01, user: „musi być w pełni edytowalne, czyli ile co do czego się zalicza”).
// Saldo − to, co jeszcze przyjdzie przed wypłatą, podzielone na dni. Każdy wiersz da się wyłączyć albo zmienić mu kwotę,
// własne można dopisać. Ustawienia: store/paydayStore.ts, arkusz: components/finances/PaydaySheet.tsx.

const DAY = 86400000;
const noon = (d: string) => new Date(`${d}T12:00:00`).getTime();
export const daysBetween = (a: string, b: string) => Math.round((noon(b) - noon(a)) / DAY);
const monthEnd = (ym: string) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; };
const isFree = (d: string) => { const w = new Date(`${d}T12:00:00`).getDay(); return w === 0 || w === 6 || plHolidays(+d.slice(0, 4)).has(d); };

/** Kiedy przyjdzie wypłata: dzień liczony od końca miesiąca, za który jest (mediana 6 ostatnich); wolne = dzień roboczy wcześniej.
 *  Liczy się miesiąc PO ostatniej wypłacie, a nie grafik: bez wpisanych zmian dzień wypłaty i tak jest znany. */
export function predictPayday(emp: Employer, events: CalendarEvent[], expenses: Expense[], now: Date = new Date()): string | null {
  if (isEtat(emp)) return workMonthProgress(emp, events, expenses, now).nextPay?.date ?? null;
  const today = ymdLocal(now);
  const pays = employerPaychecks(expenses, emp).filter((p) => p.date.slice(0, 10) <= today).sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!pays.length || daysBetween(pays[0].date.slice(0, 10), today) > 75) return null; // dawna praca
  const diffs = pays.slice(0, 6).map((p) => daysBetween(monthEnd(p.month), p.date.slice(0, 10))).filter((d) => d > -31 && d < 46).sort((a, b) => a - b);
  if (!diffs.length) return null;
  let ym = pays.reduce((a, p) => (p.month > a ? p.month : a), pays[0].month);
  for (let i = 0; i < 4; i++) {
    ym = addDaysISO(monthEnd(ym), 1).slice(0, 7);
    if (emp.endDate && ym > emp.endDate.slice(0, 7)) return null;
    let d = addDaysISO(monthEnd(ym), diffs[Math.floor((diffs.length - 1) / 2)]);
    for (let j = 0; j < 6 && isFree(d); j++) d = addDaysISO(d, -1);
    if (daysBetween(d, today) <= 10) return d;
  }
  return null;
}

export type PaydaySource = 'work' | 'manual' | 'month';
/** Najbliższa wypłata z wszystkich prac; bez niej koniec miesiąca. `late` = miała już przyjść (do 10 dni temu). */
export function nextPayday(emps: Employer[], events: CalendarEvent[], expenses: Expense[], manual: string | undefined, now: Date = new Date()): { date: string; source: PaydaySource; late: boolean } {
  const today = ymdLocal(now);
  if (manual && manual > today) return { date: manual, source: 'manual', late: false };
  const dates = emps.map((e) => predictPayday(e, events, expenses, now)).filter((d): d is string => !!d && daysBetween(d, today) <= 10).sort();
  if (dates.length) return { date: dates[0], source: 'work', late: dates[0] < today };
  return { date: addDaysISO(monthEnd(today.slice(0, 7)), 1), source: 'month', late: false };
}

export interface OwnRow { id: string; name: string; amount: number; plus?: boolean; until?: string } // until = tylko do tej wypłaty
export interface PaydayCfg {
  off: string[];                    // wyłączone wiersze (klucz opłaty zostaje na kolejne miesiące)
  amounts: Record<string, number>;  // poprawione kwoty: `klucz@termin` dla opłat (tylko ten termin), `fuel` na stałe
  own: OwnRow[];
  keep: number;                     // „zostaw nietknięte”
  date?: string;                    // ręczny dzień wypłaty, minie = znowu z Pracy
}
export const EMPTY_PAYDAY: PaydayCfg = { off: [], amounts: {}, own: [], keep: 0 };

export function cleanPayday(v: any): PaydayCfg {
  const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  return {
    off: Array.isArray(v?.off) ? v.off.filter((x: unknown) => typeof x === 'string') : [],
    amounts: Object.fromEntries(Object.entries(v?.amounts && typeof v.amounts === 'object' ? v.amounts : {}).filter(([, x]) => num(x))) as Record<string, number>,
    own: Array.isArray(v?.own) ? v.own.filter((o: any) => o && typeof o.id === 'string' && typeof o.name === 'string' && num(o.amount)) : [],
    keep: num(v?.keep) ? v.keep : 0,
    ...(typeof v?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.date) ? { date: v.date } : {}),
  };
}

// Synchronizacja łączy wiersz po wierszu (2027-01-02): własna pozycja dodana w telefonie i druga na komputerze zostają obie.
export const flatPayday = (v: any): Record<string, any> => {
  const p = cleanPayday(v);
  return { keep: p.keep, ...(p.date ? { date: p.date } : {}), ...Object.fromEntries([
    ...p.off.map((k) => [`off:${k}`, true]), ...Object.entries(p.amounts).map(([k, x]) => [`amt:${k}`, x]), ...p.own.map((o) => [`own:${o.id}`, o]),
  ]) };
};
export const unflatPayday = (m: Record<string, any>): PaydayCfg => {
  const of = (pre: string) => Object.entries(m).filter(([k]) => k.startsWith(pre)).map(([k, v]) => [k.slice(pre.length), v] as const);
  return cleanPayday({ keep: m.keep, date: m.date, off: of('off:').map(([k]) => k), amounts: Object.fromEntries(of('amt:')), own: of('own:').map(([, v]) => v) });
};

export type PaydayKind = 'bill' | 'fuel' | 'bank' | 'own' | 'keep';
export interface PaydayRow { key: string; amountKey: string; kind: PaydayKind; name: string; due?: string; times?: number; auto: number; amount: number; plus?: boolean; on: boolean; once?: boolean }
export interface PaydayPlan { rows: PaydayRow[]; left: number; days: number; perDay: number }

/** Średnio na paliwo dziennie z ostatnich 90 dni; 0, gdy tankowań jest za mało, żeby coś mówić. */
export function fuelPerDay(vehicles: Vehicle[], now: Date = new Date()): number {
  const from = addDaysISO(ymdLocal(now), -90), logs = vehicles.filter((v) => !v.soldOn).flatMap((v) => v.fuelLog ?? []).filter((f) => f.date >= from && f.amount > 0);
  if (logs.length < 3) return 0;
  const first = logs.reduce((a, f) => (f.date < a ? f.date : a), logs[0].date).slice(0, 10);
  return logs.reduce((a, f) => a + f.amount, 0) / Math.max(45, daysBetween(first, ymdLocal(now)));
}

/**
 * Płatności czekające z banku (2027-01-02): odejmuje się tylko to, co zatwierdzenie naprawdę zdejmie z salda. Pasująca do
 * wpisu, który już jest, nic nie zmieni, a zapłacony rachunek nie może stać drugi raz na liście opłat.
 */
export function withPendingBank(pending: (ParsedBankTx & { id: string; fvOverride?: string })[], expenses: Expense[], upcoming: UpcomingPayment[], subs: Subscription[], now: Date, dismissed: readonly string[] = []): { bankOut: number; bills: UpcomingPayment[] } {
  const out = pending.filter((p) => p.direction === 'out' && p.currency === 'PLN' && !findExpenseForBankTx(p, expenses));
  if (!out.length) return { bankOut: 0, bills: upcoming };
  const trial = out.filter((p) => p.fvOverride !== 'transfer').map((p): Expense => ({
    id: p.id, type: 'expense', amount: p.amount, date: p.dateISO, note: p.store, storeName: p.store, tags: (p as { tags?: string[] }).tags ?? [], source: 'bank', createdAt: p.dateISO, updatedAt: p.dateISO,
  } as Expense));
  return { bankOut: round2(out.reduce((a, p) => a + p.amount, 0)), bills: upcomingPayments([...expenses, ...trial], subs, now, dismissed) };
}

export function paydayPlan(x: {
  balance: number; bills: { p: UpcomingPayment; dates: string[] }[]; payday: string; today: string;
  fuelDay?: number; bankOut?: number; cfg: PaydayCfg;
}): PaydayPlan {
  const { cfg, today, payday } = x;
  const days = Math.max(0, daysBetween(today, payday)), off = new Set(cfg.off);
  const row = (r: Omit<PaydayRow, 'amount' | 'on' | 'amountKey'> & { amountKey?: string }): PaydayRow => {
    const amountKey = r.amountKey ?? r.key;
    return { ...r, amountKey, amount: round2(cfg.amounts[amountKey] ?? r.auto), on: !off.has(r.key) };
  };
  const rows: PaydayRow[] = [];
  for (const { p, dates } of x.bills) {
    if (!dates.length || (!(p.amount > 0) && cfg.amounts[`${p.id}@${dates[0]}`] == null)) continue; // obca waluta bez złotówek
    rows.push(row({ key: p.id, amountKey: `${p.id}@${dates[0]}`, kind: 'bill', name: p.name, due: dates[0], times: dates.length, auto: p.amount * dates.length }));
  }
  if (x.bankOut && x.bankOut > 0) rows.push(row({ key: 'bank', kind: 'bank', name: 'Czeka z banku', auto: x.bankOut }));
  if (x.fuelDay && x.fuelDay > 0 && days > 0) rows.push(row({ key: 'fuel', kind: 'fuel', name: 'Paliwo', auto: round2(x.fuelDay * days) }));
  for (const o of cfg.own) {
    if (o.until && o.until < today) continue;
    rows.push({ key: o.id, amountKey: o.id, kind: 'own', name: o.name, auto: o.amount, amount: o.amount, plus: o.plus, on: !off.has(o.id), once: !!o.until });
  }
  rows.push({ key: 'keep', amountKey: 'keep', kind: 'keep', name: 'Zostaw nietknięte', auto: cfg.keep, amount: cfg.keep, on: cfg.keep > 0 && !off.has('keep') });
  const left = round2(rows.reduce((a, r) => a + (r.on ? (r.plus ? r.amount : -r.amount) : 0), x.balance));
  return { rows, left, days, perDay: left > 0 ? Math.floor((left / Math.max(1, days)) * 100 + 1e-6) / 100 : 0 };
}
