import type { Expense } from '@/types/finances';
import { hitSpent, type TxHit } from './txFilter';
import { colors } from '@/theme/colors';
import { isLight, SKIN } from '@/theme/mode';
import { SKIN_TONES } from '@/theme/skins';
import { bucketOf, isOwnTransfer } from './fixedVariable';
import { FOOD_SUBCAT_META } from './food';
import { EXPENSE_CATEGORY_META } from './expenseCategory';
import { isOthersMoney } from './payer';
import { round2, zl } from './money';
import { countsAsIncome, refundOf, refundTarget } from './refund';
import { accountOut } from './balance';

// Lista transakcji pogrupowana (2026-11-17, user: "po rozwinięciu listy nie tylko sklep
// i data — posegregowane dniami / tygodniami / miesiącami / latami, domyślnie per dzień,
// i żeby wyczytać więcej: jak paragon, to jakie tagi; jak opis, to fragment; nazwa lekko
// wyróżniona"). Czyste — testy __tests__/txGroup.test.ts; UI: TransactionsModal.tsx.
export type GroupMode = 'day' | 'week' | 'month' | 'year';
export interface TxGroup { key: string; label: string; out: number; in: number; hits: TxHit[] }

const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const MON = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const WD_SHORT = ['niedz.', 'pon.', 'wt.', 'śr.', 'czw.', 'pt.', 'sob.'];
const WD = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateOf = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`);

function mondayOf(iso: string): string {
  const d = dateOf(iso);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return ymd(d);
}

export function groupKey(iso: string, mode: GroupMode): string {
  if (mode === 'day') return iso.slice(0, 10);
  if (mode === 'week') return mondayOf(iso);
  if (mode === 'month') return iso.slice(0, 7);
  return iso.slice(0, 4);
}

export function groupLabel(key: string, mode: GroupMode, now: Date = new Date()): string {
  if (mode === 'year') return key;
  // Rok tylko przy dawnych (2026-12-31): „grudzień 2026” ucinał kwoty obok, a w styczniu i tak wiadomo, o który chodzi.
  const old = (d: Date) => (now.getTime() - d.getTime()) / 864e5 > 300 || d > now && d.getFullYear() !== now.getFullYear();
  const suffix = (d: Date) => (old(d) ? ` ${d.getFullYear()}` : '');
  if (mode === 'month') { const d = dateOf(`${key}-15`), m = d.getMonth(); return old(d) ? `${MON[m]} ${d.getFullYear()}` : MONTHS[m]; }
  if (mode === 'week') {
    const a = dateOf(key), b = dateOf(key); b.setDate(b.getDate() + 6);
    const sameMonth = a.getMonth() === b.getMonth();
    const yr = suffix(b);
    if (ymd(a) === mondayOf(ymd(now))) return 'Ten tydzień';
    return sameMonth ? `${a.getDate()}–${b.getDate()} ${MON[b.getMonth()]}${yr}` : `${a.getDate()} ${MON[a.getMonth()]} – ${b.getDate()} ${MON[b.getMonth()]}${yr}`;
  }
  const today = ymd(now);
  const y = new Date(now); y.setDate(y.getDate() - 1);
  if (key === today) return 'Dziś';
  if (key === ymd(y)) return 'Wczoraj';
  const d = dateOf(key);
  return `${(old(d) ? WD_SHORT : WD)[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}${suffix(d)}`;
}

/** Grupy w kolejności trafień (najnowsze pierwsze), z sumami bez przelewów własnych. */
export function groupTransactions(hits: TxHit[], mode: GroupMode, now: Date = new Date()): TxGroup[] {
  const map = new Map<string, TxGroup>();
  for (const h of hits) {
    const key = groupKey(h.e.date ?? '', mode);
    let g = map.get(key);
    if (!g) { g = { key, label: groupLabel(key, mode, now), out: 0, in: 0, hits: [] }; map.set(key, g); }
    g.hits.push(h);
    if (isOwnTransfer(h.e) || h.e.originalCurrency || (h.e.type !== 'income' && isOthersMoney(h.e))) continue; // jak podsumowanie (txFilter)
    if (h.e.type === 'income') { if (countsAsIncome(h.e)) g.in += h.e.amount; } else g.out += hitSpent(h);
  }
  return [...map.values()].map((g) => ({ ...g, out: round2(g.out), in: round2(g.in) }));
}

/** Druga linijka wiersza: zwrot / opis, potem co było na paragonie / fragment notatki / kategoria i tagi. */
export function txDetail(e: Expense): string {
  // Zwrot pod wydatek i opis usera (2026-12-20, utils/refund.ts) — na początku, żeby nie uciekły za ekran.
  const pre: string[] = [];
  const target = refundTarget(e);
  if (target) pre.push(`zwrot za ${target.label}`);
  const back = e.type === 'expense' ? refundOf(e) : 0;
  if (back > 0) pre.push(`zwrot ${zl(back)}`);
  // Pozycja odznaczona w płatności z banku: koszt mniejszy niż to, co zeszło z konta (2026-12-27).
  if (e.type === 'expense' && accountOut(e) - e.amount > 0.004) pre.push(`z konta ${zl(accountOut(e))}`);
  const desc = (e.description ?? '').replace(/\s+/g, ' ').trim();
  if (desc) pre.push(desc.length > 60 ? `${desc.slice(0, 58)}…` : desc);
  const items = (e.receiptItems ?? []).filter((it) => !it.excluded && it.kind !== 'deposit');
  if (items.length) {
    const sums = new Map<string, number>();
    for (const it of items) {
      const label = it.foodSubcat ? (FOOD_SUBCAT_META[it.foodSubcat]?.label ?? (it.foodSubcat === 'inne' ? 'inne jedzenie' : it.foodSubcat))
        : it.nonFoodCategory ? (EXPENSE_CATEGORY_META[it.nonFoodCategory]?.label ?? it.nonFoodCategory) : null;
      if (label) sums.set(label, (sums.get(label) ?? 0) + (it.price ?? 0));
    }
    const top = [...sums.entries()].sort((a, b) => b[1] - a[1]).map(([l]) => l.toLowerCase());
    const cats = top.length ? `${top.slice(0, 3).join(', ')}${top.length > 3 ? ` +${top.length - 3}` : ''}` : items.slice(0, 2).map((it) => it.name).join(', ');
    return [...pre, `${items.length} poz. · ${cats}`].join(' · ');
  }
  const parts: string[] = pre;
  const name = (e.storeName || '').trim();
  const note = (e.note || '').trim();
  if (!desc && note && note !== name && name) parts.push(note.length > 60 ? `${note.slice(0, 58)}…` : note);
  if (e.foodSubcat && FOOD_SUBCAT_META[e.foodSubcat]) parts.push(FOOD_SUBCAT_META[e.foodSubcat].label);
  else if (e.expenseCategory) parts.push(EXPENSE_CATEGORY_META[e.expenseCategory]?.label ?? e.expenseCategory);
  // „[ABC]” i „ABC” to ten sam tag (prefiks pracy z kalendarza) — raz i bez nawiasów (2026-12-25).
  const tags = [...new Map((e.tags ?? []).map((t) => t.replace(/^\[(.*)\]$/, '$1').trim())
    .filter((t) => t && t.toLowerCase() !== name.toLowerCase()).map((t) => [t.toLowerCase(), t])).values()];
  if (tags.length) parts.push(tags.slice(0, 2).map((t) => `#${t}`).join(' '));
  return parts.join(' · ');
}


// Kierunek pieniędzy (2026-11-23, user: "kolory na finansach: czerwony i zielony — wychodzi
// i przychodzi, minimalistycznie; rodzaj kategorii to biały pin z podpisem, kolory dopiero w środku").
// `other` (2026-12-11, user: „jak ktoś inny płacił, niech się lekko wyróżnia”) — wydatek z innym płatnikiem.
// Kolory z motywu (2026-12-26) — zieleń z ciemnego miała na białym 2,3:1.
export const FLOW_COLOR = { out: colors.accent.redTxt, in: colors.accent.green, own: colors.text.muted, other: colors.accent.purple };

/** Pasek/kropka przy wierszu: wydatek czerwony, przychód zielony, przelew własny szary. */
export function txFlow(e: Expense): keyof typeof FLOW_COLOR {
  if (isOwnTransfer(e)) return 'own';
  if (e.type === 'income') return 'in';
  return otherPayer(e) ? 'other' : 'out';
}
export const txColor = (e: Expense): string => FLOW_COLOR[txFlow(e)];

/** Wydatek zapłacony przez kogoś innego niż ja (Olesia, podarowane, inna osoba). */
export function otherPayer(e: Expense): boolean {
  return e.type === 'expense' && !!e.payer && e.payer !== 'me';
}

/** Kubeł wydatku słowem (do białej kropki z podpisem); przychód/przelew własny = null. */
export function bucketLabel(e: Expense): string | null {
  if (isOwnTransfer(e) || e.type === 'income') return null;
  const b = bucketOf(e);
  return b === 'food' ? 'Jedzenie' : b === 'fixed' ? 'Stałe' : 'Zmienne';
}

/** Odcienie szarości od najmocniejszego do najsłabszego — paski podziału bez kolorów kategorii. W jasnym motywie
 *  od ciemnego (2026-12-26): największa część była prawie biała na białym. */
export function grayRamp(n: number, light: boolean = isLight): string[] {
  const ramp = SKIN && light === isLight ? SKIN_TONES[SKIN].ramp : undefined;
  if (ramp) {
    const [p, q] = ramp.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
    return Array.from({ length: Math.max(1, n) }, (_, i) => `#${p.map((v, k) => Math.round(v + (q[k] - v) * (n > 1 ? i / (n - 1) : 0)).toString(16).padStart(2, '0')).join('')}`);
  }
  const [a, b] = light ? [0x26, 0xB5] : [0xE6, 0x4A];
  return Array.from({ length: Math.max(1, n) }, (_, i) => {
    const v = Math.round(a + (b - a) * (n > 1 ? i / (n - 1) : 0));
    const h = v.toString(16).padStart(2, '0').toUpperCase();
    return `#${h}${h}${h}`;
  });
}
