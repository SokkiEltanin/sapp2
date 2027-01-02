import type { Expense } from '@/types/finances';
import type { Employer } from '@/types/work';
import { normText } from './categoryRules';
import { isPaycheck, paycheckTargetMonth } from './paycheck';

// Praca na etat (2026-12-06, user: "formularz pracodawcy to chaos i liczy źle; zróbmy wykrywanie wypłaty i od
// pierwszej zaczyna liczyć — nie na godzinę, bo pracuję na pełny etat. Ważniejsze: ile godzin w miesiącu, ile
// przepracowanych i ile już zarobiłem, bo mam stałą wypłatę z umowy o pracę; i żeby rozumiała, która wypłata z byłej
// pracy, a która z aktualnej").
// - Wypłata = przychód od NADAWCY przypisanego do pracodawcy (`paySenders`, nazwa z przelewu) albo stary prefiks.
// - Była / aktualna praca = okres `startDate`–`endDate`; wypłata po końcu liczy się jeszcze do ~45 dni (ostatnia pensja).
// - Miesiąc = wymiar czasu pracy: dni robocze (pn–pt bez świąt) × 8 h × etat. Zarobione = pensja × przepracowane / wymiar.
// - Pensja = mediana ostatnich (≤3) wypłat z wpływów; dopóki ich nie ma — brak (0).
// Testy: __tests__/etat.test.ts.

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ymOf = (d: Date) => ymd(d).slice(0, 7);
export const addDaysISO = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return ymd(d); };
const median = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y); const m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };

export const isEtat = (emp: Pick<Employer, 'payKind'>) => emp.payKind === 'etat';

/** Klucz nadawcy przychodu (nazwa z przelewu). */
/** „Przelew” zamiast nadawcy = bank nie podał, od kogo. Nie może oznaczać czyjejś wypłaty (2026-12-26). */
export const isGenericSender = (key: string) => /^(przelew( przychodz\S*)?|przych[óo]d|wp[łl]ata|wp[łl]yw)$/.test(key.trim());
export const senderKey = (e: Pick<Expense, 'note' | 'storeName'>) => normText(e.storeName || e.note).replace(/[^\p{L}\p{N} &.-]/gu, '').trim();

// ─── Święta (dni wolne od pracy w PL) ────────────────────────────────────────
function easter(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day, 12);
}
const holidayCache = new Map<number, Set<string>>();
export function plHolidays(y: number): Set<string> {
  const hit = holidayCache.get(y);
  if (hit) return hit;
  const fixed = ['01-01', '01-06', '05-01', '05-03', '08-15', '11-01', '11-11', '12-25', '12-26', ...(y >= 2025 ? ['12-24'] : [])];
  const e = easter(y);
  const plus = (n: number) => { const d = new Date(e); d.setDate(d.getDate() + n); return ymd(d); };
  const set = new Set([...fixed.map((x) => `${y}-${x}`), plus(1), plus(60)]); // Poniedziałek Wielkanocny, Boże Ciało
  holidayCache.set(y, set);
  return set;
}

/** Dni robocze miesiąca (YYYY-MM-DD), pn–pt bez świąt. */
export function workingDays(ym: string): string[] {
  const [y, m] = ym.split('-').map(Number);
  const hol = plHolidays(y);
  const out: string[] = [];
  for (let d = new Date(y, m - 1, 1, 12); d.getMonth() === m - 1; d.setDate(d.getDate() + 1)) {
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6 && !hol.has(ymd(d))) out.push(ymd(d));
  }
  return out;
}

export const dailyHours = (emp: Pick<Employer, 'etatFraction'>) => 8 * (emp.etatFraction && emp.etatFraction > 0 ? emp.etatFraction : 1);

/** Święta w sobotę: za każde należy się dzień wolny (art. 130 KP), więc wymiar spada o dzień (grudzień 2026: 160 h, nie 168). */
export function saturdayHolidays(ym: string): string[] {
  return [...plHolidays(Number(ym.slice(0, 4)))].filter((d) => d.startsWith(ym) && new Date(`${d}T12:00:00`).getDay() === 6);
}

/** Wymiar godzin w miesiącu (w okresie zatrudnienia). */
export function normHours(emp: Pick<Employer, 'etatFraction' | 'startDate' | 'endDate'>, ym: string): number {
  const inJob = (d: string) => (!emp.startDate || d >= emp.startDate) && (!emp.endDate || d <= emp.endDate);
  return Math.max(0, workingDays(ym).filter(inJob).length - saturdayHolidays(ym).filter(inJob).length) * dailyHours(emp);
}

/** Wymiar pełnego miesiąca, bez względu na datę startu i końca pracy. */
export const fullHours = (emp: Pick<Employer, 'etatFraction'>, ym: string) => normHours({ etatFraction: emp.etatFraction }, ym);

// ─── Wypłaty pracodawcy ──────────────────────────────────────────────────────
type PayEmp = Pick<Employer, 'workPrefix' | 'paySenders' | 'startDate' | 'endDate'> & Partial<Pick<Employer, 'payTiming' | 'id'>>;
// Wszystkie prace usera (ustawia store/workStore.ts) — do rozdzielenia przelewów od tej samej firmy.
let knownJobs: PayEmp[] = [];
export const setKnownJobs = (jobs: PayEmp[]) => { knownJobs = jobs; };
const samePayer = (a: PayEmp, b: PayEmp) => (!!a.workPrefix?.trim() && a.workPrefix.trim().toLowerCase() === b.workPrefix?.trim().toLowerCase())
  || (a.paySenders ?? []).some((x) => x && !isGenericSender(x) && (b.paySenders ?? []).some((y) => y && (x.includes(y) || y.includes(x))));
const isFrom = (e: Expense, emp: PayEmp): boolean => {
  const key = senderKey(e);
  return (!!key && (emp.paySenders ?? []).some((s) => s && !isGenericSender(s) && (key === s || key.includes(s)))) || isPaycheck(e, emp.workPrefix);
};
// `all` = wszystkie wydatki: potrzebne tylko, gdy przelew pasuje do dwóch umów tej samej firmy naraz.
export function isEmployerPaycheck(e: Expense, emp: PayEmp, all?: Expense[]): boolean {
  if (e.type !== 'income' || e.fvOverride === 'transfer' || e.payroll || !(e.amount > 0)) return false;
  if (!isFrom(e, emp)) return false;
  const d = (e.date ?? '').slice(0, 10);
  // Pierwsza pensja przychodzi zwykle w następnym miesiącu — okres liczy się od miesiąca przed startem.
  if (emp.startDate && d < `${emp.startDate.slice(0, 7)}-01`) return false;
  if (emp.endDate && d > addDaysISO(emp.endDate, 45)) return false;
  // Ta sama firma, dwie umowy (zlecenie do 30.11, etat od 1.12): przelew należy do tej, w której miesiącu pracowano —
  // inaczej liczył się w obu, a potrącenie z wypłaty tworzyło się podwójnie (2026-12-27).
  for (const o of knownJobs) {
    if (o === emp || (o.id && o.id === emp.id) || !samePayer(o, emp)) continue;
    const older = emp.endDate && o.startDate && o.startDate > emp.endDate ? emp : emp.startDate && o.endDate && o.endDate < emp.startDate ? o : null;
    if (!older) continue;
    const newer = older === emp ? o : emp;
    const of = (j: PayEmp) => all?.filter((x) => x.type === 'income' && !x.payroll && x.fvOverride !== 'transfer' && isFrom(x, j));
    const oldPays = of(older);
    const last = older.endDate!.slice(0, 7), first = newer.startDate!.slice(0, 7);
    const fitsOld = paycheckTargetMonth(e, older, oldPays) <= last, fitsNew = paycheckTargetMonth(e, newer, of(newer)) >= first;
    if (!(older === emp ? fitsOld : fitsNew)) return false;
    if (!fitsOld || !fitsNew) continue;
    // Pasuje do obu (zmiana umowy w środku miesiąca albo nowa płaci „za ten sam”): pierwszy taki przelew domyka starą, reszta to nowa.
    const closed = !!all?.some((x) => x !== e && (x.date < e.date || (x.date === e.date && x.id < e.id)) && x.type === 'income' && !x.payroll
      && isFrom(x, older) && paycheckTargetMonth(x, older, oldPays) === last);
    if ((older === emp) === closed) return false;
  }
  return true;
}

export interface EtatPay { id: string; date: string; amount: number; month: string; sender: string }
export function employerPaychecks(expenses: Expense[], emp: PayEmp): EtatPay[] {
  const list = expenses.filter((e) => isEmployerPaycheck(e, emp, expenses));
  return list
    .map((e) => ({ id: e.id, date: e.date.slice(0, 10), amount: e.amount, month: paycheckTargetMonth(e, emp, list), sender: e.storeName || e.note || '' }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Pensja: mediana ostatnich ≤3 wypłat (wpływy), bez nich kwota wpisana na start albo 0. */
export function etatSalary(emp: Employer, pays: EtatPay[], now: Date = new Date()): { amount: number; source: 'wypłaty' | 'umowa' | 'brak' } {
  // Z wpływów (2026-12-07: "wypłata musi się liczyć z wpływu z Finansów"). Wpisana `startSalary` tylko, póki nie ma żadnego (2026-12-31).
  void now;
  // Miesiącami, nie przelewami: pensja w dwóch przelewach to jedna pensja (2026-12-26).
  const sums = new Map<string, number>();
  for (const p of pays) sums.set(p.month, (sums.get(p.month) ?? 0) + p.amount);
  // Miesiąc przepracowany w części (start 16., koniec umowy 15.) to nie pełna pensja: pomijamy, a gdy innych nie ma — przeliczamy.
  const etat = isEtat(emp);
  const part = (ym: string) => { const f = etat ? fullHours(emp, ym) : 0; return f > 0 ? normHours(emp, ym) / f : 1; };
  const all = [...sums].sort((a, b) => b[0].localeCompare(a[0]));
  const whole = all.filter(([ym]) => part(ym) >= 0.999 || part(ym) <= 0);
  const use = whole.length ? whole.slice(0, 3).map(([, x]) => x) : all.slice(0, 3).map(([ym, x]) => x / part(ym));
  if (use.length) return { amount: Math.round(median(use) * 100) / 100, source: 'wypłaty' };
  if ((emp.startSalary ?? 0) > 0) return { amount: emp.startSalary!, source: 'umowa' };
  return { amount: 0, source: 'brak' };
}

export interface EtatMonth {
  ym: string;
  daysTotal: number; daysDone: number;
  hoursTotal: number; hoursDone: number;
  salary: number; salarySource: 'wypłaty' | 'umowa' | 'brak';
  deducted: number;                  // potrącenia z pensji w tym miesiącu (LuxMed…), już odjęte od `salary`
  earned: number;
  rate: number | null;               // zł/h (informacyjnie)
  nextPay: { date: string; month: string; amount: number; late: boolean } | null;
  former: boolean;                   // praca zakończona
}

export function etatMonth(emp: Employer, expenses: Expense[], now: Date = new Date()): EtatMonth {
  const ym = ymOf(now), today = ymd(now);
  const pays = employerPaychecks(expenses, emp);
  const sal = etatSalary(emp, pays, now);
  const inJob = (d: string) => (!emp.startDate || d >= emp.startDate) && (!emp.endDate || d <= emp.endDate);
  const days = workingDays(ym).filter(inJob);
  const h = dailyHours(emp);
  let daysDone = 0, hoursDone = 0;
  for (const d of days) {
    if (d < today) { daysDone++; hoursDone += h; } else if (d === today) {
      // dziś: 8:00 → 8:00 + h, liczone na bieżąco
      const frac = Math.min(1, Math.max(0, (now.getHours() + now.getMinutes() / 60 - 8) / h));
      hoursDone += frac * h;
      if (frac >= 1) daysDone++;
    }
  }
  const hoursTotal = normHours(emp, ym);
  hoursDone = Math.min(hoursDone, hoursTotal); // dzień wolny za święto w sobotę bierze się, kiedy się chce
  const fullMonth = fullHours(emp, ym);
  const earned = fullMonth > 0 ? Math.round((sal.amount * hoursDone / fullMonth) * 100) / 100 : 0;
  const former = !!emp.endDate && emp.endDate < today;

  // Następna wypłata: typowy dzień miesiąca z ostatnich wypłat (domyślnie 10.).
  let nextPay: EtatMonth['nextPay'] = null;
  if (sal.amount > 0 && !(former && emp.endDate && addDaysISO(emp.endDate, 45) < today)) {
    const payDay = pays.length ? Math.round(median(pays.slice(0, 3).map((p) => (emp.payTiming !== 'same' && p.month === p.date.slice(0, 7) ? 1 : Number(p.date.slice(8, 10)))))) : 10;
    const prevYm = ymOf(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    const paidPrev = pays.some((p) => p.month === prevYm);
    // Bez żadnej wypłaty w appce nie ma „spóźnionej”: po dniu wypłaty czekamy na następną (2026-12-31).
    const missed = !pays.length && now.getDate() > payDay;
    const workedPrev = normHours(emp, prevYm) > 0;
    const dim = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
    if (emp.payTiming === 'same') {
      // wypłata za bieżący miesiąc: w tym miesiącu (jeszcze nie wpłynęła) albo w następnym za następny
      const paidCur = pays.some((p) => p.month === ym);
      // spóźniona za poprzedni miesiąc ma pierwszeństwo — na początku miesiąca znikała z ekranu
      if (workedPrev && !paidPrev && pays.length && now.getDate() <= 10) {
        nextPay = { date: `${prevYm}-${pad(Math.min(payDay, dim(now.getFullYear(), now.getMonth() - 1)))}`, month: prevYm, amount: sal.amount, late: true };
      } else {
        const n = paidCur || missed ? new Date(now.getFullYear(), now.getMonth() + 1, 1) : new Date(now.getFullYear(), now.getMonth(), 1);
        const date = `${ymOf(n)}-${pad(Math.min(payDay, dim(n.getFullYear(), n.getMonth())))}`;
        if (!former || !paidCur) nextPay = { date, month: ymOf(n), amount: sal.amount, late: date < today };
      }
    } else if (workedPrev && !paidPrev && !missed) {
      const date = `${ym}-${pad(Math.min(payDay, dim(now.getFullYear(), now.getMonth())))}`;
      nextPay = { date, month: prevYm, amount: sal.amount, late: date < today };
    } else if (!former) {
      // ten miesiąc opłacony przed czasem (przelew 31. zamiast 1.) → następna wypłata jest za kolejny
      const ahead = pays.some((p) => p.month === ym) ? 1 : 0;
      const n = new Date(now.getFullYear(), now.getMonth() + 1 + ahead, 1);
      nextPay = { date: `${ymOf(n)}-${pad(Math.min(payDay, dim(n.getFullYear(), n.getMonth())))}`, month: ymOf(new Date(now.getFullYear(), now.getMonth() + ahead, 1)), amount: sal.amount, late: false };
    }
  }
  // Wolny dzień = przelew w roboczy wcześniej, jak w pracy godzinowej (2027-01-02). Gdy ten już minął, a wypłaty nie ma, zostaje data z umowy.
  if (nextPay && !nextPay.late) {
    let d = nextPay.date;
    for (let i = 0; i < 6 && ([0, 6].includes(new Date(`${d}T12:00:00`).getDay()) || plHolidays(+d.slice(0, 4)).has(d)); i++) d = addDaysISO(d, -1);
    if (d >= today) nextPay = { ...nextPay, date: d };
  }
  // Wypłata za miesiąc przepracowany w części — proporcjonalna.
  if (nextPay) { const f = fullHours(emp, nextPay.month), n = normHours(emp, nextPay.month); if (f > 0 && n > 0 && n < f) nextPay = { ...nextPay, amount: Math.round((nextPay.amount * n / f) * 100) / 100 }; }
  return {
    ym, daysTotal: Math.max(daysDone, days.length - saturdayHolidays(ym).filter(inJob).length), daysDone, hoursTotal, hoursDone,
    salary: sal.amount, salarySource: sal.source, earned,
    deducted: (emp.deductions ?? []).filter((d) => d.since <= ym && (!d.until || d.until >= ym)).reduce((a, d) => a + d.amount, 0),
    rate: fullMonth > 0 && sal.amount > 0 ? Math.round((sal.amount / fullMonth) * 100) / 100 : null,
    nextPay, former,
  };
}

// ─── Wykrywanie wypłat ───────────────────────────────────────────────────────
export interface PaySource { key: string; label: string; count: number; avg: number; first: string; last: string; months: number }

/** Propozycje szablonu wypłaty: nadawcy przelewów JUŻ oznaczonych jako wypłata (tag 'wypłata' / kategoria pensja),
 *  jeszcze bez szablonu. Bez zgadywania po samych kwotach (2026-12-07, user: "to moja mama mi przelewała xd —
 *  wypłaty wykrywane po szablonie, prefiksie albo tagu"). */
export function detectPaySources(expenses: Expense[], employers: Pick<Employer, 'paySenders'>[]): PaySource[] {
  const taken = employers.flatMap((e) => e.paySenders ?? []);
  const groups = new Map<string, { label: string; rows: Expense[]; tagged: boolean }>();
  for (const e of expenses) {
    if (e.type !== 'income' || e.fvOverride === 'transfer' || e.payroll || !(e.amount > 0)) continue;
    if (!(e.tags ?? []).some((t) => t.toLowerCase() === 'wypłata') && e.incomeCategory !== 'pensja') continue;
    const key = senderKey(e);
    if (key.length < 3 || taken.some((t) => key === t || key.includes(t))) continue;
    const g = groups.get(key) ?? { label: e.storeName || e.note || key, rows: [], tagged: false };
    g.rows.push(e);
    if ((e.tags ?? []).some((t) => t.toLowerCase() === 'wypłata')) g.tagged = true;
    groups.set(key, g);
  }
  const out: PaySource[] = [];
  for (const [key, g] of groups) {
    const similar = g.rows;
    const months = new Set(similar.map((r) => r.date.slice(0, 7))).size;
    const dates = similar.map((r) => r.date.slice(0, 10)).sort();
    out.push({ key, label: g.label, count: similar.length, avg: Math.round(similar.reduce((a, r) => a + r.amount, 0) / similar.length), first: dates[0], last: dates[dates.length - 1], months });
  }
  return out.sort((a, b) => b.last.localeCompare(a.last));
}

// ─── Szablon wypłaty: tag dopisywany do przelewów od nadawcy ──────────────────
export const payTagsOf = (emp: Pick<Employer, 'workPrefix'>) => ['wypłata', ...(emp.workPrefix?.trim() ? [emp.workPrefix.trim()] : [])];

/** Przychody od nadawcy `key` (w okresie pracy) — po dodaniu szablonu dostają tagi wypłaty, po usunięciu je tracą. */
export function templateTagPatches(expenses: Expense[], emp: PayEmp, key: string, on: boolean): { id: string; tags: string[] }[] {
  const want = payTagsOf(emp).map((t) => t.toLowerCase());
  const single = { ...emp, paySenders: [key], workPrefix: undefined };
  const out: { id: string; tags: string[] }[] = [];
  for (const e of expenses) {
    if (!isEmployerPaycheck(e, single, expenses)) continue;
    const tags = e.tags ?? [];
    const has = (t: string) => tags.some((x) => x.toLowerCase() === t);
    if (on && !want.every(has)) out.push({ id: e.id, tags: [...tags, ...payTagsOf(emp).filter((t) => !has(t.toLowerCase()))] });
    if (!on && want.some(has)) out.push({ id: e.id, tags: tags.filter((x) => !want.includes(x.toLowerCase())) });
  }
  return out;
}

/** Początek pracy z pierwszej wypłaty: 1. dzień miesiąca, ZA który była (pensja z dołu). */
export const startFromFirstPay = (firstPayDate: string) => `${paycheckTargetMonth({ date: firstPayDate })}-01`;
