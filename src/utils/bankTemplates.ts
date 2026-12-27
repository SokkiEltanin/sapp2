// Wzory powiadomień uczone przez usera (2026-12-13, user: „zapisze się całe powiadomienie i można podkreślić
// samemu, co jest czym — i tak nauczyć na kilku przypadkach”). Z jednego przykładu + zaznaczonych słów (kwota,
// sklep) budujemy wyrażenie regularne: zaznaczone miejsca = zmienne, cyfry = dowolne cyfry, reszta słów = stały
// tekst. Wzory mają pierwszeństwo przed wbudowanym parserem (bankIngest.ts), więc zmiana formatu w banku
// = nowy przykład, bez czekania na aktualizację appki.

import { num, bankDateISO, type ParsedBankTx } from '@/utils/bankNotification';

export type Range = [number, number]; // indeksy słów (włącznie)
export type TemplateMethod = ParsedBankTx['method'];

export interface BankTemplate {
  id: string;
  pkg: string | null;       // appka banku (null = dowolna)
  pattern: string;          // źródło RegExp (flagi 'i'); grupy: kwota, sklep — w kolejności `order`
  order: ('amount' | 'store')[];
  direction: 'in' | 'out';
  method: TemplateMethod;
  example: string;          // przykład (zamaskowany) — do podglądu i ponownej edycji
  amount: Range;
  store: Range | null;
  createdAt: string;
  updatedAt: string;
}

/** Treść tak, jak widzi ją parser: tytuł + tekst, białe znaki zwinięte. */
export const bankBody = (title: string, text: string) => `${title ?? ''} ${text ?? ''}`.replace(/\s+/g, ' ').trim();
export const tokenize = (body: string) => (body ? body.split(' ') : []);

const AMT = /[-−+]?(?:\d{1,3}(?:[\s.,]\d{3})+|\d+)[.,]\d{2}/;
const AMT_OLD = '([-−+]?\\d[\\d\\s.,]*?[.,]\\d{2})';
// koniec kwoty: bez tego „1.234,56” na końcu wzoru czytało się jako 1,23 (2026-12-26); stare wzory poprawia applyTemplate
const AMT_GROUP = `${AMT_OLD}(?!\\d|[.,]\\d)`;
const CUR_AFTER = /^\s*(PLN|zł|zl|EUR|USD|GBP|CHF|CZK|€|\$|£)/i;
const CUR_BEFORE = /([€$£]|PLN|EUR|USD|GBP)\s*$/i;
const SYM: Record<string, string> = { '€': 'EUR', '$': 'USD', '£': 'GBP', 'zł': 'PLN', 'zl': 'PLN' };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Słowo → wzór: stały tekst, a cyfry (i zamaskowane •) dowolne. */
export function generalize(s: string): string {
  return esc(s)
    // waluta dowolna: wzór z „PLN” złapie też płatność w EUR
    .replace(/(^|[^A-Za-ząęółśżźćńĄĘÓŁŚŻŹĆŃ])(PLN|EUR|USD|GBP|CHF|CZK|zł|zl)(?![A-Za-ząęółśżźćńĄĘÓŁŚŻŹĆŃ])/gi, '$1(?:PLN|EUR|USD|GBP|CHF|CZK|zł|zl)')
    .replace(/[•]+\d*/g, '[\\d•*\\s]+')
    .replace(/\d+/g, '\\d+')
    .replace(/ /g, '\\s+');
}

export type BuildResult = { ok: true; pattern: string; order: ('amount' | 'store')[] } | { ok: false; error: string };

/** Buduje wzór z przykładu. Prefiks = do 4 słów przed pierwszym zaznaczeniem (nie od początku — tytuł bywa zmienny). */
export function buildPattern(tokens: string[], amount: Range | null, store: Range | null): BuildResult {
  if (!amount) return { ok: false, error: 'Zaznacz kwotę' };
  if (store && !(store[1] < amount[0] || store[0] > amount[1])) return { ok: false, error: 'Kwota i sklep nie mogą się nakładać' };
  const amtText = tokens.slice(amount[0], amount[1] + 1).join(' ');
  const am = amtText.match(AMT);
  if (!am || am.index == null) return { ok: false, error: 'W zaznaczonej kwocie brak groszy (np. 12,50)' };
  const amountSeg = [generalize(amtText.slice(0, am.index)), AMT_GROUP, generalize(amtText.slice(am.index + am[0].length))].join('');

  const start = Math.min(amount[0], store?.[0] ?? Infinity);
  const end = Math.max(amount[1], store?.[1] ?? -1);
  const segs: string[] = tokens.slice(Math.max(0, start - 4), start).map(generalize);
  const order: ('amount' | 'store')[] = [];
  for (let i = start; i <= end; i++) {
    if (i === amount[0]) { segs.push(amountSeg); order.push('amount'); i = amount[1]; continue; }
    if (store && i === store[0]) {
      const last = store[1] === end;
      let stop = '';
      if (last) {
        const next = tokens[store[1] + 1];
        const alts = ['\\s+\\S*\\d', '\\s*$'];
        if (next && !/\d/.test(next) && /[A-Za-ząęółśżźćńĄĘÓŁŚŻŹĆŃ]{2}/.test(next)) alts.unshift(`\\s+${generalize(next)}`);
        stop = `(?=${alts.join('|')})`;
      }
      segs.push(`(.+?)${stop}`); order.push('store'); i = store[1]; continue;
    }
    segs.push(generalize(tokens[i]));
  }
  return { ok: true, pattern: segs.filter((x) => x !== '').join('\\s+'), order };
}

const cleanStore = (s: string) => s.replace(/^[\s\-–—.,;:*]+|[\s\-–—.,;:*]+$/g, '').replace(/\s+/g, ' ').slice(0, 40).trim();

/** Odczyt jednym wzorem; null = nie pasuje. */
export function applyTemplate(t: Pick<BankTemplate, 'pattern' | 'order' | 'direction' | 'method'>, title: string, text: string, at0?: number): ParsedBankTx | null {
  const body = bankBody(title, text);
  let m: RegExpExecArray | null;
  try { m = new RegExp(t.pattern.includes(AMT_GROUP) ? t.pattern : t.pattern.replace(AMT_OLD, () => AMT_GROUP), 'i').exec(body); } catch { return null; }
  if (!m) return null;
  const ai = t.order.indexOf('amount') + 1, si = t.order.indexOf('store') + 1;
  const rawAmt = m[ai] ?? '';
  const amount = num(rawAmt.replace(/^[-−+]/, ''));
  if (!(amount > 0)) return null;
  const at = m.index + m[0].indexOf(rawAmt);
  const after = body.slice(at + rawAmt.length).match(CUR_AFTER)?.[1];
  const before = body.slice(Math.max(0, at - 5), at).match(CUR_BEFORE)?.[1];
  const c = after ?? before ?? 'PLN';
  const currency = SYM[c] ?? SYM[c.toLowerCase()] ?? c.toUpperCase();
  const store = si > 0 ? cleanStore(m[si] ?? '') : '';
  const fallback = t.direction === 'in' ? 'Przelew' : '';
  const finalStore = store || fallback;
  const tx: ParsedBankTx = {
    amount, currency, dateISO: bankDateISO(body, at0), store: finalStore,
    storeKey: (t.method === 'transfer' && t.direction === 'out' ? finalStore : finalStore.split(/\s+/)[0] ?? '').toLowerCase(), method: t.method, direction: t.direction, raw: body,
  };
  if (t.direction === 'in') tx.isSalary = /wynagrodzen|wyp[łl]at|pensj|sal(?:ary|ariu)/i.test(body);
  return tx;
}

/** Najpierw wzory tej appki banku, potem ogólne (pkg null). */
export function parseWithTemplates(templates: BankTemplate[], title: string, text: string, pkg: string | null, at?: number): ParsedBankTx | null {
  const list = [...templates.filter((t) => pkg && t.pkg === pkg), ...templates.filter((t) => !t.pkg || !pkg)];
  for (const t of list) {
    const tx = applyTemplate(t, title, text, at);
    if (tx) return tx;
  }
  return null;
}

/** Podpowiedź na start: pierwsze słowo z kwotą (z pominięciem salda); „1 234,56” = dwa słowa. */
export function guessAmount(tokens: string[]): Range | null {
  for (let i = 0; i < tokens.length; i++) {
    if (!AMT.test(tokens[i])) continue;
    if (/saldo|dost[ęe]pn/i.test(tokens.slice(Math.max(0, i - 2), i).join(' '))) continue;
    if (i > 0 && /^\d{1,3}$/.test(tokens[i - 1]) && /^\d{3}[.,]\d{2}/.test(tokens[i])) return [i - 1, i];
    return [i, i];
  }
  return null;
}

// Złapane formaty (2026-12-20, user: „jak coś złapało, niech zapisuje szablon powiadomienia do podglądu oraz
// edycji”). Każde powiadomienie rozpoznane przez wbudowany parser zostawia swój KSZTAŁT: przykład (zamaskowany),
// gdzie w nim była kwota i sklep, co odczytano. Klucz = appka + kierunek + wzór z buildPattern (sklep i cyfry są
// zmiennymi), więc płatności w różnych sklepach w tym samym formacie to jeden wpis z licznikiem. Stuknięcie
// otwiera naukę (BankTeachSheet) z tym przykładem i zaznaczeniami — zapis = własny wzór, który ma pierwszeństwo.
export interface CaughtFormat {
  id: string;                // klucz kształtu
  pkg: string | null;
  example: string;           // ostatni przykład, zamaskowany
  amount: Range;
  store: Range | null;
  direction: 'in' | 'out';
  method: TemplateMethod;
  read: { amount: number; currency: string; store: string };
  count: number;
  firstAt: string;
  lastAt: string;
}
export const CAUGHT_MAX = 30;

const normW = (w: string) => (w ?? '').toLowerCase().replace(/[^0-9a-ząęółśżźćń]/g, '');

/** Słowa przykładu, w których stoi kwota o tej wartości (z tysiącami „1 234,56” = dwa słowa). */
export function amountRange(tokens: string[], amount: number): Range | null {
  for (let i = 0; i < tokens.length; i++) {
    const m = tokens[i].match(AMT);
    if (!m) continue;
    const one = num(m[0].replace(/^[-−+]/, ''));
    if (Math.abs(one - amount) < 0.005) {
      if (i > 0 && /^\d{1,3}$/.test(tokens[i - 1]) && /^\d{3}[.,]\d{2}/.test(tokens[i])) {
        const two = num(`${tokens[i - 1]}${m[0]}`.replace(/^[-−+]/, ''));
        if (Math.abs(two - amount) < 0.005) return [i - 1, i];
      }
      return [i, i];
    }
    if (i > 0 && /^\d{1,3}$/.test(tokens[i - 1])) {
      const two = num(`${tokens[i - 1]}${m[0]}`.replace(/^[-−+]/, ''));
      if (Math.abs(two - amount) < 0.005) return [i - 1, i];
    }
  }
  return null;
}

/** Słowa przykładu z nazwą sklepu (dokładnie te słowa, poza kwotą); null = nie ma jej w treści. */
export function storeRange(tokens: string[], store: string, amount: Range | null): Range | null {
  const sw = store.split(/\s+/).map(normW).filter(Boolean);
  if (!sw.length) return null;
  const clash = (a: number, b: number) => !!amount && a <= amount[1] && b >= amount[0];
  for (let i = 0; i + sw.length <= tokens.length; i++) {
    if (clash(i, i + sw.length - 1)) continue;
    if (sw.every((w, j) => normW(tokens[i + j]) === w)) return [i, i + sw.length - 1];
  }
  return null;
}

/** Kształt powiadomienia rozpoznanego parserem; null, gdy nie da się wskazać kwoty w treści. */
export function caughtFormatOf(masked: string, pkg: string | null, tx: Pick<ParsedBankTx, 'amount' | 'currency' | 'store' | 'direction' | 'method'>): Omit<CaughtFormat, 'count' | 'firstAt' | 'lastAt'> | null {
  const example = masked.replace(/\s+/g, ' ').trim();
  const tokens = tokenize(example);
  const amount = amountRange(tokens, tx.amount);
  if (!amount) return null;
  const store = tx.store ? storeRange(tokens, tx.store, amount) : null;
  const b = buildPattern(tokens, amount, store);
  if (!b.ok) return null;
  return {
    id: `${pkg ?? ''}|${tx.direction}|${b.pattern}`, pkg, example, amount, store, direction: tx.direction, method: tx.method,
    read: { amount: tx.amount, currency: tx.currency, store: tx.store },
  };
}

/** Dopisuje kształt (ten sam → licznik + nowszy przykład, na górę), max CAUGHT_MAX. */
export function pushCaught(list: CaughtFormat[], f: Omit<CaughtFormat, 'count' | 'firstAt' | 'lastAt'>, at = new Date().toISOString()): CaughtFormat[] {
  const old = list.find((x) => x.id === f.id);
  return [{ ...f, count: (old?.count ?? 0) + 1, firstAt: old?.firstAt ?? at, lastAt: at }, ...list.filter((x) => x.id !== f.id)].slice(0, CAUGHT_MAX);
}
