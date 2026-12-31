import { completedDay } from './taskProgress';
import type { CalendarEvent } from '@/types/calendar';
import type { Employer } from '@/types/work';
import type { MoodEntry } from '@/types/mood';
import type { GoodThing } from './goodThings';
import type { Pain } from '@/types/wellbeing';
import { isOthersMoney } from './payer';
import { buildYearCard, type YearCard, type YearCardInput } from './yearCard';
import { trendSeries, MONTHS_SHORT } from './trend';
import { computePayMonthsForEmployers } from './workSummary';
import { bucketOf, isOwnTransfer } from './fixedVariable';
import { netSpent } from './refund';
import { dailyMood, yearPixels } from './moodStats';
import { placeStats } from './bodyHistory';
import { productGroupKey, productGroupLabel } from './productMemory';
import { round2 } from './money';
import { seriesMeta } from './seriesMeta';

// „Twój rok” (2026-12-26): podsumowanie roku jako strony do przesuwania (components/daily/YearStory.tsx). Liczby bazowe
// z karty roku (utils/yearCard.ts), tu to, czego karta nie ma: miesiące, sklepy, praca, humor dzień po dniu, dobre
// rzeczy, ciało. Nic się nie zapisuje. Sekcja bez danych = null i jej strona znika.
export interface YearStory {
  year: number;
  /** Rok jeszcze trwa → „dotychczas”. */
  running: boolean;
  card: YearCard;
  /** Pierwszy dzień z jakimkolwiek zapisem w tym roku (appka mogła zacząć się w połowie) i ile dni ma zapis. */
  from: string; days: number;
  months: { label: string; spent: number }[];
  /** Na co poszło: całe jedzenie i całe stałe opłaty jako jedna pozycja, reszta po kategoriach. */
  groups: { label: string; color: string; v: number }[];
  dear: { label: string; spent: number } | null;
  cheap: { label: string; spent: number } | null;
  shop: { name: string; visits: number; spent: number } | null;
  product: { name: string; times: number; spent: number } | null;
  work: { earned: number; hours: number | null; rate: number | null; pays: number } | null;
  mood: { pixels: (number | null)[][]; days: number; good: number; bad: number } | null;
  body: { label: string; days: number } | null;
  goods: { date: string; text: string }[]; goodsCount: number;
  totalSteps: number | null; stepDays: number;
}

export interface YearStoryInput extends YearCardInput {
  events: CalendarEvent[]; employers: Employer[]; goods: GoodThing[]; pains: Pain[];
}

/** Od 20.12 można obejrzeć bieżący rok („dotychczas”); samo wyskakuje dopiero 31.12 (yearPopupFor). */
export const storyYear = (now: Date = new Date()): number | null =>
  now.getMonth() === 11 && now.getDate() >= 20 ? now.getFullYear() : now.getMonth() === 0 ? now.getFullYear() - 1 : null;

/** Wpis o bólu czy kłótni w polu „dobra rzecz” zostaje w historii, ale nie w podsumowaniu roku (2026-12-31). */
const NOT_GOOD = /(^|[^\p{L}])(boli|bolał|bolal|ból|zabol|chor(y|a|ob|ował)|smut|źle|zle |kłót|klot|płacz|umar|zmar|pogrzeb|okropn|fataln|beznadziej)/iu;
const NOT_PRODUCT = /kaucj|reklam|torba|torebk|siatk|opakowan|rabat|usług/i;

export function buildYearStory(year: number, d: YearStoryInput, now: Date = new Date()): YearStory | null {
  const card = buildYearCard(year, d, now);
  if (!card) return null;
  const Y = String(year);
  const inY = (s?: string | null) => (s ?? '').startsWith(Y);
  const running = now.getFullYear() === year && !(now.getMonth() === 11 && now.getDate() === 31);
  const exp = d.expenses.filter((e) => e.type === 'expense' && inY(e.date) && !isOwnTransfer(e) && !isOthersMoney(e));

  const dates = new Set<string>();
  for (const e of d.expenses) if (inY(e.date) && e.date.slice(0, 10) <= ymd(now)) dates.add(e.date.slice(0, 10));
  for (const m of d.moods) if (inY(m.date)) dates.add(m.date);
  for (const [k, [st, sl]] of Object.entries(d.log)) if (inY(k) && (st || sl)) dates.add(k);
  for (const t of d.tasks) { const k = completedDay(t); if (k && inY(k)) dates.add(k); }
  // Pojedynczy wpis dużo wcześniej (stary rachunek ze stycznia) to nie początek (2026-12-31): liczę od dnia, po którym
  // w ciągu miesiąca są jeszcze co najmniej dwa inne.
  const all0 = [...dates].sort();
  const at = all0.findIndex((k, i) => i + 2 < all0.length && Date.parse(all0[i + 2]) - Date.parse(k) <= 30 * 864e5);
  const sorted = at > 0 ? all0.slice(at) : all0;

  // Miesiące: najdroższy z wszystkich, najtańszy tylko z pełnych (bez trwającego i bez pierwszego zaczętego w połowie).
  const { series } = trendSeries(d.expenses, 12, new Date(year, 11, 15));
  const sumOf = (k: string) => round2((series.get(k) ?? []).reduce((a, b) => a + b, 0));
  const groups = [
    { label: 'Jedzenie', color: '#F0A35A', v: sumOf('food') }, { label: 'Stałe opłaty', color: '#8FA8FF', v: sumOf('fixed') },
    ...[...series.keys()].filter((k) => k.startsWith('cat:')).map((k) => ({ ...seriesMeta(k), v: sumOf(k) })),
  ].filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 6);
  // „Bez kategorii” może być w słupkach, ale nie jest odpowiedzią na „na co poszło”.
  if (groups.length > 1 && groups[0].label === 'Bez kategorii') groups.push(groups.shift()!);
  const all = series.get('all') ?? new Array(12).fill(0);
  const months = MONTHS_SHORT.map((label, i) => ({ label, spent: round2(all[i] ?? 0) }));
  // Miesiąc, w którym appka dopiero ruszała, ma parę wydatków i wygrywał jako „najtańszy” (2026-12-31).
  const daysIn = months.map((_, i) => new Set(exp.filter((e) => e.date.slice(5, 7) === String(i + 1).padStart(2, '0')).map((e) => e.date.slice(0, 10))).size);
  const mid = daysIn.filter((n) => n > 0).sort((a, b) => a - b);
  const half = (mid[Math.floor(mid.length / 2)] ?? 0) / 2;
  const firstExp = exp.reduce((m, e) => (e.date < m ? e.date : m), `${Y}-99`).slice(0, 10);
  const full = months.filter((m, i) => {
    if (!m.spent || daysIn[i] < half || (running && i >= now.getMonth())) return false;
    const key = `${Y}-${String(i + 1).padStart(2, '0')}`;
    return firstExp.slice(0, 7) !== key || Number(firstExp.slice(8, 10)) <= 3;
  });
  const dear = months.reduce<YearStory['dear']>((m, x) => (x.spent > (m?.spent ?? 0) ? x : m), null);
  const cheap = full.length >= 2 ? full.reduce((m, x) => (x.spent < m.spent ? x : m)) : null;

  // Ulubiony sklep = najwięcej wizyt (dni), bez stałych opłat; produkt = najczęściej kupowane jedzenie z paragonów.
  const shops = new Map<string, { name: string; days: Set<string>; spent: number }>();
  const prods = new Map<string, { names: string[]; times: number; spent: number }>();
  for (const e of exp) {
    const name = e.storeName?.trim();
    if (name && bucketOf(e) !== 'fixed') {
      const s = shops.get(name.toLowerCase()) ?? { name, days: new Set<string>(), spent: 0 };
      s.days.add(e.date.slice(0, 10)); s.spent += netSpent(e);
      shops.set(name.toLowerCase(), s);
    }
    for (const it of e.receiptItems ?? []) {
      if (!it.foodSubcat || it.excluded || NOT_PRODUCT.test(it.name)) continue;
      const k = productGroupKey(it.name);
      const p = prods.get(k) ?? { names: [], times: 0, spent: 0 };
      p.names.push(it.name); p.times++; p.spent += it.price;
      prods.set(k, p);
    }
  }
  const s0 = [...shops.values()].sort((a, b) => b.days.size - a.days.size || b.spent - a.spent)[0];
  const p0 = [...prods.values()].sort((a, b) => b.times - a.times || b.spent - a.spent)[0];

  // Praca: wypłaty, które przyszły w tym roku (jak „w 2026 roku” w Pracy); godziny tylko, gdy znane prawie dla wszystkich.
  // Po pojedynczych wpłatach: pensja 30.12 i premia 4.01 to dwa lata (2026-12-27); godziny miesiąca dzielą się jak kwota.
  const pays = computePayMonthsForEmployers(d.expenses, d.events, d.employers).filter((r) => !r.employerHidden)
    .map((r) => { const amount = round2(r.parts.reduce((a, x) => a + (inY(x.date) ? x.amount : 0), 0)); return { amount, hours: r.amount > 0 ? r.hours * amount / r.amount : 0 }; })
    .filter((r) => r.amount > 0);
  const earned = round2(pays.reduce((a, r) => a + r.amount, 0));
  const withH = pays.filter((r) => r.hours > 0);
  const hSum = withH.reduce((a, r) => a + r.hours, 0);
  const work = earned > 0 ? {
    earned, pays: pays.length,
    hours: withH.length >= pays.length * 0.8 && hSum > 0 ? Math.round(hSum) : null,
    rate: hSum > 0 ? round2(withH.reduce((a, r) => a + r.amount, 0) / hSum) : null,
  } : null;

  const dm = dailyMood(d.moods as MoodEntry[]);
  const pixels = yearPixels(dm, year);
  const vals = pixels.flat().filter((v): v is number => v != null);
  const hurt = placeStats(d.pains.map((p) => ({ ...p, days: Object.fromEntries(Object.entries(p.days).filter(([k]) => inY(k))) })), null).find((x) => !x.soft);

  const goods = d.goods.filter((g) => inY(g.date) && g.text?.trim() && !NOT_GOOD.test(g.text)).sort((a, b) => a.date.localeCompare(b.date));
  const stepVals = Object.entries(d.log).filter(([k, [st]]) => inY(k) && !!st).map(([, [st]]) => st as number);
  const stepsAll = stepVals.reduce((a, b) => a + b, 0);

  return {
    year, running, card,
    from: sorted[0] ?? `${Y}-01-01`, days: sorted.length,
    months, groups, dear, cheap: cheap && dear && cheap.label !== dear.label ? cheap : null,
    shop: s0 && s0.days.size >= 3 ? { name: s0.name, visits: s0.days.size, spent: round2(s0.spent) } : null,
    product: p0 && p0.times >= 3 ? { name: productGroupLabel(p0.names), times: p0.times, spent: round2(p0.spent) } : null,
    work,
    mood: vals.length >= 5 ? { pixels, days: vals.length, good: vals.filter((v) => Math.round(v) >= 4).length, bad: vals.filter((v) => Math.round(v) <= 2).length } : null,
    body: hurt ? { label: hurt.label, days: hurt.days } : null,
    goods: spread(goods, 4).map((g) => ({ date: g.date, text: g.text.trim() })), goodsCount: goods.length,
    totalSteps: stepsAll || null, stepDays: stepVals.length,
  };
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** `n` pozycji równo rozłożonych po roku (pierwsza i ostatnia zawsze). */
export function spread<T>(xs: T[], n: number): T[] {
  if (xs.length <= n) return xs;
  return Array.from({ length: n }, (_, i) => xs[Math.round((i * (xs.length - 1)) / (n - 1))]);
}
