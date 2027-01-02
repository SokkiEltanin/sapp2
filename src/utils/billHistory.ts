import type { Expense } from '@/types/finances';
import type { Subscription } from '@/types/subscriptions';
import { fixedCategoryOf } from './fixedCategory';
import { fvSplitOf } from './fixedVariable';
import { round2 } from './money';
import { BILL_TYPES, SUB_SERVICES, billTagFor, subServiceFor, tokensOf } from './recurringBills';

// Rok do roku (2027-01-01, user: „wolę mieć wykres prądu… na skali roku”): ostatnie 12 miesięcy, każdy obok tego samego
// miesiąca rok wcześniej, dla prądu, gazu i każdej stałej opłaty. Sam obraz, bez alertów: raz indukcja, raz piekarnik.
// Płatność liczy się w miesiącu, w którym wyszły pieniądze.

export interface BillMonth { key: string; prevKey: string; now: number; prev: number }
export interface BillHistory {
  key: string; // id opłaty albo `tag:prąd`
  name: string;
  tag?: string;
  months: BillMonth[]; // 12, ostatni = bieżący
  /** Suma miesięcy, które mają swój odpowiednik rok wcześniej (bez bieżącego przed płatnością). null = nie ma z czym porównać. */
  versus: { now: number; prev: number; n: number; delta: number } | null;
  years: { year: string; total: number; count: number }[]; // od najnowszego
}
export interface BillPayment { date: string; amount: number }

const pad = (n: number) => String(n).padStart(2, '0');
const monthKey = (y: number, m: number) => { const d = new Date(y, m, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };

type Bill = { key: string; name: string; tag?: string; service?: string; words: string[]; amount: number };
const textOf = (e: Expense) => `${e.note ?? ''} ${e.storeName ?? ''}`.toLowerCase();

const billOf = (s: Subscription): Bill => ({
  key: s.id, name: s.name, tag: billTagFor({ note: s.name, tags: s.tags })?.tag, service: subServiceFor({ note: s.name, tags: s.tags })?.tag, words: tokensOf(s.name), amount: s.amount,
});

/** Te same reguły, co „opłacone” w Opłatach: rodzaj rachunku, potem znana usługa, potem słowo z nazwy. */
function fits(b: Bill, e: Expense, cat: string, service?: string): boolean {
  if (e.subscriptionId === b.key) return true;
  if (b.tag) return cat === b.tag;
  if (BILL_TYPES.some((t) => t.tag === cat)) return false;
  if (b.service) return service === b.service;
  const hay = textOf(e);
  return b.words.some((w) => hay.includes(w));
}
/** Bez rodzaju rachunku decyduje też kwota: gra z PlayStation to nie abonament, zakupy w Lidlu to nie „Lidl Plus”. */
const near = (b: Bill, amount: number, e: Expense) => !!b.tag || e.subscriptionId === b.key || !(b.amount > 0) || (amount >= b.amount * 0.4 && amount <= b.amount * 2.5);

/** Dwie opłaty tego samego rodzaju (internet i telefon z Play): własne słowo z nazwy, potem bliższa kwota. */
function pickOne(list: Bill[], e: Expense, amount: number): Bill {
  const own = list.find((b) => b.key === e.subscriptionId);
  if (own || list.length === 1) return own ?? list[0];
  const hay = textOf(e);
  const named = list.filter((b) => b.words.some((w) => hay.includes(w) && !list.some((x) => x !== b && x.words.includes(w))));
  const from = named.length ? named : list;
  return from.reduce((a, b) => (Math.abs(b.amount - amount) < Math.abs(a.amount - amount) ? b : a));
}

/** Kwota kilka razy inna niż zwykle to inna rzecz z tym słowem w opisie (czynsz z „prąd” w tytule). Zima bywa 3× droższa niż lato. */
function dropOdd(list: (BillPayment & { sure: boolean })[]): BillPayment[] {
  if (list.length < 3) return list;
  const a = list.map((p) => p.amount).sort((x, y) => x - y), med = a[Math.floor(a.length / 2)];
  return list.filter((p) => p.sure || (p.amount >= med / 5 && p.amount <= med * 5));
}

export function billPayments(expenses: Expense[], subs: Subscription[]): { bill: Bill; list: BillPayment[] }[] {
  const bills = subs.map(billOf);
  const auto = new Map<string, Bill>(); // rachunek płacony, ale niedodany do opłat
  const got = new Map<Bill, (BillPayment & { sure: boolean })[]>(bills.map((b) => [b, []]));
  for (const e of expenses) {
    const date = (e.date ?? '').slice(0, 10);
    if (e.type !== 'expense' || e.fvOverride === 'transfer' || e.payroll || !date) continue;
    const split = fvSplitOf(e), cat = split.fixed > 0 ? fixedCategoryOf(e) : '', service = subServiceFor(e)?.tag;
    const amount = round2(BILL_TYPES.some((t) => t.tag === cat) ? split.fixed : split.fixed + split.variable); // Netflix bywa w Zmiennych
    if (!(amount > 0)) continue;
    const hit = bills.filter((b) => fits(b, e, cat, service) && near(b, amount, e));
    let bill: Bill | undefined = hit.length ? pickOne(hit, e, amount) : undefined;
    if (!bill) {
      const t = BILL_TYPES.find((x) => x.tag === cat) ?? SUB_SERVICES.find((x) => x.tag === service);
      if (!t) continue;
      bill = auto.get(t.tag);
      if (!bill) { bill = { key: `tag:${t.tag}`, name: t.name, tag: t.tag, words: [], amount }; auto.set(t.tag, bill); got.set(bill, []); }
    }
    got.get(bill)!.push({ date, amount, sure: !!e.fixedCategory || e.subscriptionId === bill.key });
  }
  return [...got].map(([bill, list]) => ({ bill, list: dropOdd(list) }));
}

export function yearOverYear(list: BillPayment[], now: Date = new Date()): Pick<BillHistory, 'months' | 'versus' | 'years'> {
  const by = new Map<string, number>();
  const years = new Map<string, { total: number; count: number }>();
  const cur = monthKey(now.getFullYear(), now.getMonth());
  let first = '';
  for (const p of list) {
    const k = p.date.slice(0, 7);
    if (k > cur) continue; // wpis z datą w przód
    if (!first || k < first) first = k;
    by.set(k, round2((by.get(k) ?? 0) + p.amount));
    const y = years.get(k.slice(0, 4)) ?? { total: 0, count: 0 };
    years.set(k.slice(0, 4), { total: round2(y.total + p.amount), count: y.count + 1 });
  }
  const months: BillMonth[] = [];
  for (let i = 11; i >= 0; i--) {
    const key = monthKey(now.getFullYear(), now.getMonth() - i), prevKey = monthKey(now.getFullYear() - 1, now.getMonth() - i);
    months.push({ key, prevKey, now: by.get(key) ?? 0, prev: by.get(prevKey) ?? 0 });
  }
  const pairs = months.filter((m) => first && m.prevKey >= first && !(m.key === cur && !m.now));
  const a = round2(pairs.reduce((s, m) => s + m.now, 0)), b = round2(pairs.reduce((s, m) => s + m.prev, 0));
  return {
    months,
    versus: a > 0 && b > 0 ? { now: a, prev: b, n: pairs.length, delta: Math.round(((a - b) / b) * 100) } : null,
    years: [...years].map(([year, v]) => ({ year, ...v })).sort((x, y) => (x.year < y.year ? 1 : -1)),
  };
}

/** Opłaty z co najmniej dwiema płatnościami w ostatnich dwóch latach; prąd pierwszy, dalej od najdroższej. */
export function billHistories(expenses: Expense[], subs: Subscription[], now: Date = new Date()): BillHistory[] {
  const sum = (h: BillHistory) => h.months.reduce((s, m) => s + m.now + m.prev, 0);
  return billPayments(expenses, subs)
    .map(({ bill, list }) => ({ key: bill.key, name: bill.name, ...(bill.tag ? { tag: bill.tag } : {}), ...yearOverYear(list, now) }))
    .filter((h) => h.months.reduce((n, m) => n + (m.now > 0 ? 1 : 0) + (m.prev > 0 ? 1 : 0), 0) >= 2)
    .sort((a, b) => Number(b.tag === 'prąd') - Number(a.tag === 'prąd') || sum(b) - sum(a));
}

/** Cały rachunek jednego rodzaju (prąd w Daily) niezależnie od tego, ile opłat ma ten rodzaj. */
export function tagHistory(expenses: Expense[], tag: string, now: Date = new Date()): ReturnType<typeof yearOverYear> {
  const mine = expenses.filter((e) => e.type === 'expense' && !e.payroll && !!e.date && fixedCategoryOf(e) === tag);
  return yearOverYear(dropOdd(mine.map((e) => ({ date: e.date.slice(0, 10), amount: round2(fvSplitOf(e).fixed), sure: !!e.fixedCategory })).filter((p) => p.amount > 0)), now);
}
/** 24 miesiące jednym ciągiem, od najstarszego (zima i lato liczą się z dwóch lat). */
export const flat24 = (h: Pick<BillHistory, 'months'>): { key: string; label: string; value: number }[] =>
  [...h.months.map((m) => ({ key: m.prevKey, label: '', value: m.prev })), ...h.months.map((m) => ({ key: m.key, label: '', value: m.now }))];
