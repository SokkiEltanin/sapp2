import type { Expense } from '@/types/finances';

// Port z sapp (src/utils/paycheck.ts + isPaycheck z hooks/useWorkEarnings.ts) 1:1.

// Usuwa polskie znaki diakrytyczne, żeby "wrzesień"/"września" itp. trafiały w jeden rdzeń.
function dePl(s: string): string {
  return s.toLowerCase()
    .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e').replace(/ł/g, 'l')
    .replace(/ń/g, 'n').replace(/ó/g, 'o').replace(/ś/g, 's').replace(/ż/g, 'z').replace(/ź/g, 'z');
}

const MONTH_STEMS = ['stycz', 'lut', 'mar', 'kwie', 'maj', 'czerw', 'lip', 'sierp', 'wrzes', 'pazdz', 'listop', 'grud'];

function monthIndexFromText(text: string): number {
  const t = dePl(text);
  // Rdzeń miesiąca liczy się TYLKO po "za " (…WYPŁATA ZA KWIECIEŃ) — goły rdzeń fałszywie
  // trafiał w nazwy firm, np. "MARKETING INVESTMENT GROUP" zawiera "mar" (marzec).
  for (let i = 0; i < MONTH_STEMS.length; i++) {
    if (new RegExp(`za\\s+${MONTH_STEMS[i]}`).test(t)) return i;
  }
  return -1;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Praca płacąca na początku miesiąca za poprzedni, a przelew przyszedł w ostatnie 3 dni miesiąca (1. to święto albo
 *  weekend): to wypłata za ten miesiąc, tylko wcześniej (2026-12-29: przelew 31.12 zamiast 1.01 wpadał do listopada).
 *  Tylko gdy pozostałe wypłaty tej pracy zwykle przychodzą do 10.; kto płaci zawsze 30., ma jak dotąd. */
const isMonthEnd = (date: string) => { const [y, m, d] = date.slice(0, 10).split('-').map(Number); return d > new Date(y, m, 0).getDate() - 3; };
export function paidEarly(e: { date: string }, pays: { date: string }[]): boolean {
  if (!isMonthEnd(e.date)) return false;
  const others = pays.filter((x) => x !== e && x.date.slice(0, 10) !== e.date.slice(0, 10));
  const days = others.filter((x) => !isMonthEnd(x.date)).map((x) => Number(x.date.slice(8, 10))).sort((a, b) => a - b);
  return days.length > 0 && days.length * 2 >= others.length && days[Math.floor(days.length / 2)] <= 10;
}

// YYYY-MM za który jest wypłata. Kolejność: ręcznie wybrany miesiąc (`payMonth`, Praca → stuknij wypłatę),
// tytuł "[JD] WYPŁATA ZA <miesiąc>", praca płacąca za bieżący miesiąc (`payTiming: 'same'` — wypłata za miesiąc,
// w którym wpłynęła; 2026-12-22, user: „dostaję wypłatę pod koniec miesiąca, za który pracowałem”).
// `pays` = wszystkie wypłaty tej pracy (do rozpoznania przelewu przed czasem, `paidEarly`).
// Fallback: pensje wypłaca się z dołu, więc wypłata datowana na miesiąc M jest za M-1.
export function paycheckTargetMonth(e: { note?: string; date: string; payMonth?: string }, emp?: { payTiming?: 'prev' | 'same' }, pays?: { date: string }[]): string {
  if (e.payMonth && /^\d{4}-\d{2}$/.test(e.payMonth)) return e.payMonth;
  const [y, m] = e.date.slice(0, 10).split('-').map(Number);
  const mi = monthIndexFromText(e.note ?? '');
  if (mi >= 0) {
    // „za styczeń” z wpływem w grudniu = najbliższy styczeń, nie ten sprzed jedenastu miesięcy (2026-12-27)
    const year = m === 12 && mi === 0 ? y + 1 : mi > (m - 1) ? y - 1 : y;
    return `${year}-${pad(mi + 1)}`;
  }
  // Płatna pod koniec miesiąca, a wpływ 1.–4. (święta, weekend) = jeszcze za poprzedni (2026-12-27).
  const day = Number(e.date.slice(8, 10));
  if (emp?.payTiming === 'same' && !(day >= 1 && day <= 4)) return e.date.slice(0, 7);
  if (emp?.payTiming !== 'same' && pays && paidEarly(e, pays)) return e.date.slice(0, 7);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

// Wypłata dla stawki pracy = przychód niosący prefiks pracodawcy ([JD]) jako tag albo w
// notatce. Celowo rygorystyczne: stawka dzieli przez godziny kalendarza TEGO prefiksu, więc
// generyczny przychód z innego źródła (np. dorywcza fucha) nie może się wliczyć. Brak
// prefiksu → żaden przychód nie liczy się jako wypłata (sapp2 nie ma kategorii "salary" do
// fallbacku jak sapp — `type: 'income'` samo nie wystarcza, zbyt szerokie).
export function isPaycheck(e: Expense, workPrefix?: string): boolean {
  if (e.type !== 'income' || e.fvOverride === 'transfer') return false;
  const wp = workPrefix?.trim().toLowerCase();
  if (!wp) return false;
  return (e.tags ?? []).some((t) => t.toLowerCase() === wp) || (e.note ?? '').toLowerCase().includes(wp);
}
