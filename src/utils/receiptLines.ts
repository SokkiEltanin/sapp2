import type { ReceiptItem } from '@/types/finances';
import { applyReceiptDiscount, grossPrice, setItemDiscount } from './receiptDiscount';
import { categorizeFoodSubcat, cleanName, parseReceiptText, printedTotal, type ParsedReceipt } from './receiptParser';

// „Popraw linie” (2026-12-29, user: „wrzucasz zdjęcie, a ty tylko zaznaczasz, które to produkty, które linijki nieważne”).
// Każda linia z kwotą ma rolę; start = to, co zrozumiał parser, a zmiana roli to różnica względem jego pozycji (bez zmian =
// te same pozycje). Zmiany zapamiętuje się dla sklepu i stosuje tylko wtedy, gdy dają sumę wydrukowaną na paragonie.
export type LineRole = 'item' | 'discount' | 'total' | 'skip';
export interface ReceiptLine {
  text: string; name: string; amount: number; quantity: number; unitPrice: number;
  role: LineRole; was: LineRole;
  /** pozycja parsera, która stoi w tej linii */
  base: number | null;
  /** płatność, VAT, numery: w arkuszu pod „Pozostałe linie” */
  noise: boolean;
  /** klucz do zapamiętania: same litery, '' = nie da się */
  key: string;
}

const cents = (n: number) => Math.round(n * 100);
const num = (s: string) => parseFloat(s.replace(',', '.'));
const MONEY = /(?:^|[^\d.,/:-])([-–]\s?)?(\d{1,5}[.,]\d{2})\s?(?:[A-G8]|PLN|zł)?$/;
const QTY = /(\d+(?:[.,]\d{1,3})?)\s?(?:kg|szt\.?|l)?\s?[x×*]\s?(\d+[.,]\d{1,2})(?=\s|$|[A-G/])/i;
const NOISE = /^(?:ptu|vat|sprzeda|suma\s*ptu|numer|nr\b|nip|tid|mid|rrn|trx|aid|karta|p[łl]atno|got[óo]wka|reszta|wydano|data|godz|kasa|kwota|udzielono|oszcz|zaoszcz|w\s+tym|punkt|saldo|taxed|[A-G]\s?[=:]?\s?\d+(?:[.,]\d+)?\s?%|[A-G]\s?=)/i;
const TOTAL = /suma|razem|do\s*zap|total|nale[żz]|[łl][ąa]cznie/i;
const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim();
/** Bez pojedynczych liter (stawka VAT, „x” przy ilości). */
const keyOf = (s: string) => { const k = letters(s).split(' ').filter((w) => w.length > 1).join(' ').slice(0, 40); return k.length >= 3 ? k : ''; };

/** Suma, którą na paragonie widać; 0 = nie wiadomo (`total` to wtedy suma pozycji). */
export const seenTotal = (r: ParsedReceipt) => (r.totalSeen ? r.total : printedTotal(r.raw));

/** Linie z kwotą i ich role według parsera. */
export function readLines(r: ParsedReceipt): ReceiptLine[] {
  const rows = r.raw.split('\n').map((l) => l.trim()).filter(Boolean);
  const out: ReceiptLine[] = [];
  let above = '';
  for (const text of rows) {
    const m = text.match(MONEY), q = text.match(QTY);
    if (!m) { above = text; continue; }
    const cut = q ? q.index! : m.index! + (/^[^\d–-]/.test(m[0]) ? 1 : 0);
    let name = cleanName(text.slice(0, cut).replace(/\s+[A-G]\s*$/, '').replace(/[\s*:–-]+$/, ''));
    const own = letters(name).length >= 2;
    if (!own) name = letters(above).length >= 2 ? cleanName(above) : '';
    const unit = q ? num(q[2]) : num(m[2]), quantity = q ? num(q[1]) : 1;
    // „2 × 8,99” bez wartości na końcu: kwota linii to ilość razy cena
    const amount = q && q.index! + q[0].length >= text.replace(/\s?[A-G]$/, '').length ? Math.round(quantity * unit * 100) / 100 : num(m[2]);
    const fits = !!q && Math.abs(cents(quantity * unit) - cents(amount)) <= 1;
    out.push({
      text, name, amount: m[1] ? -amount : amount, quantity: fits ? quantity : 1, unitPrice: fits ? unit : amount, role: 'skip', was: 'skip', base: null,
      noise: NOISE.test(text) || !name, key: own ? keyOf(text) : '',
    });
    above = '';
  }

  const free = (l: ReceiptLine) => l.base === null && l.amount > 0;
  r.items.forEach((it, i) => {
    const same = out.filter((l) => free(l) && (cents(l.amount) === cents(grossPrice(it)) || cents(l.amount) === cents(it.price)));
    const n = letters(it.name), hit = same.find((l) => letters(l.name) === n) ?? same.find((l) => { const a = letters(l.name); return !!a && (a.includes(n) || n.includes(a)); }) ?? same.find((l) => !l.noise && !TOTAL.test(l.text));
    const role: LineRole = it.suspect ? 'skip' : 'item';
    if (hit) Object.assign(hit, { base: i, role, was: role, noise: hit.noise && !!it.suspect, name: it.name });
    else out.push({ text: it.name, name: it.name, amount: grossPrice(it), quantity: it.quantity, unitPrice: it.unitPrice, role, was: role, base: i, noise: false, key: '' });
  });
  const printed = seenTotal(r);
  const total = printed > 0 ? out.find((l) => l.base === null && cents(l.amount) === cents(printed) && TOTAL.test(l.text)) ?? out.find((l) => l.base === null && cents(l.amount) === cents(printed)) : undefined;
  if (total) Object.assign(total, { role: 'total', was: 'total', noise: false });
  const saved = r.items.some((i) => (i.discount ?? 0) > 0);
  for (const l of out) if (l.amount < 0 && saved && !/razem|[łl][ąa]czn|suma|udzielono/i.test(l.text)) { l.role = l.was = 'discount'; }
  return out;
}

/** Rabat stoi pod swoją pozycją; za sumą albo większy niż ona = na cały paragon. */
function above(lines: ReceiptLine[], i: number): number {
  for (let j = i - 1; j >= 0; j--) { if (lines[j].role === 'item') return j; if (TOTAL.test(lines[j].text)) return -1; }
  return -1;
}

export function itemsFromLines(items: ReceiptItem[], lines: ReceiptLine[]): ReceiptItem[] {
  let out: ReceiptItem[] = [];
  const at = new Map<number, number>();
  lines.forEach((l, i) => {
    if (l.role !== 'item') return;
    at.set(i, out.length);
    const b = l.base !== null ? items[l.base] : undefined;
    if (b) { const { suspect: _s, ...rest } = b; out.push(rest); return; }
    const price = Math.abs(l.amount), food = categorizeFoodSubcat(l.name);
    out.push({ name: l.name || 'Pozycja', quantity: l.quantity, unitPrice: l.quantity === 1 ? price : l.unitPrice, price, ...(food ? { foodSubcat: food } : {}) });
  });
  lines.forEach((l, i) => {
    if ((l.role === 'discount') === (l.was === 'discount')) return;
    const amt = Math.abs(l.amount), j = above(lines, i), k = j >= 0 ? at.get(j)! : -1, it = out[k];
    if (l.role === 'discount') {
      if (it && it.price >= amt) out[k] = { ...setItemDiscount(it, (it.discount ?? 0) + amt), promotion: it.promotion ?? (l.name || undefined) };
      else out = applyReceiptDiscount(out, amt, l.name || undefined);
    } else if (it && cents(it.discount ?? 0) >= cents(amt)) out[k] = setItemDiscount(it, (it.discount ?? 0) - amt);
    else {
      const all = out.reduce((s, x) => s + cents(x.discount ?? 0), 0), back = Math.min(all, cents(amt));
      let seen = 0, given = 0;
      out = out.map((x) => {
        if (!x.discount) return x;
        seen += cents(x.discount);
        const share = Math.round((back * seen) / all) - given;
        given += share;
        return setItemDiscount(x, x.discount - share / 100);
      });
    }
  });
  return out;
}

export const sumOf = (items: ReceiptItem[]) => items.reduce((s, i) => s + (i.excluded || i.suspect ? 0 : cents(i.price)), 0) / 100;
/** Suma wskazana w liniach; 0 = nie widać. */
export const totalOf = (lines: ReceiptLine[]) => Math.abs(lines.find((l) => l.role === 'total')?.amount ?? 0);
export const agrees = (items: ReceiptItem[], total: number) => total > 0 && items.length > 0 && cents(sumOf(items)) === cents(total);

/** Zmiana roli; suma jest jedna, więc nowa zdejmuje poprzednią. */
export function setRole(lines: ReceiptLine[], i: number, role: LineRole): ReceiptLine[] {
  return lines.map((l, j) => (j === i ? { ...l, role } : role === 'total' && l.role === 'total' ? { ...l, role: 'skip' } : l));
}

// ─── Pamięć sklepu ────────────────────────────────────────────────────────────
// Płaska mapa (łączy się między urządzeniami klucz po kluczu): „sklep|litery z linii” → rola, „nip:…|@” → nazwa sklepu.
export type ReceiptRules = Record<string, string>;
const MAX_RULES = 400;

function nipOf(text: string): string | null {
  const m = text.match(/\bNIP\D{0,6}((?:\d[\s-]?){9}\d)(?!\d)/i);
  if (!m) return null;
  const d = m[1].replace(/\D/g, ''), w = [6, 5, 7, 2, 3, 4, 5, 6, 7];
  return w.reduce((s, x, i) => s + x * Number(d[i]), 0) % 11 === Number(d[9]) ? d : null; // źle odczytany numer nie przejdzie
}
const shopsOf = (r: ParsedReceipt) => [r.storeName && !r.storeGuess ? `sklep:${r.storeName.toLowerCase()}` : '', nipOf(r.raw) ? `nip:${nipOf(r.raw)}` : ''].filter(Boolean);

export function applyRules(r: ParsedReceipt, rules: ReceiptRules): ParsedReceipt {
  const nip = nipOf(r.raw), name = nip ? rules[`nip:${nip}|@`] : undefined;
  const out = name ? { ...r, storeName: name, storeGuess: false } : r;
  if (agrees(r.items, printedTotal(r.raw))) return out;
  const shops = [...new Set([...shopsOf(r), ...shopsOf(out)])];
  let lines = readLines(r), hit = false;
  lines.forEach((l, i) => {
    const role = l.key && shops.map((x) => rules[`${x}|${l.key}`]).find(Boolean) as LineRole | undefined;
    if (role && role !== l.role) { lines = setRole(lines, i, role); hit = true; }
  });
  if (!hit) return out;
  const items = itemsFromLines(r.items, lines), total = totalOf(lines);
  return agrees(items, total) ? { ...out, items, total, subtotal: total, totalSeen: true } : out;
}

/** Co zapamiętać po poprawkach: tylko zmienione linie i tylko, gdy wszystko się zgadza. */
export function learnLines(rules: ReceiptRules, r: ParsedReceipt, lines: ReceiptLine[]): ReceiptRules | null {
  if (!agrees(itemsFromLines(r.items, lines), totalOf(lines))) return null;
  const shop = shopsOf(r)[0], changed = lines.filter((l) => l.key && l.role !== l.was);
  return shop && changed.length ? capped(rules, Object.fromEntries(changed.map((l) => [`${shop}|${l.key}`, l.role]))) : null;
}

/** Nazwa wpisana przy sklepie, którego appka nie zna albo pomyliła: następnym razem po numerze NIP. */
export function learnShop(rules: ReceiptRules, text: string, name: string): ReceiptRules | null {
  const r = parseReceiptText(text), nip = nipOf(r.raw), key = `nip:${nip}|@`, n = name.trim();
  if (!nip || !n || (rules[key] ?? r.storeName ?? '') === n) return null;
  return capped(rules, { [key]: n });
}

function capped(rules: ReceiptRules, more: ReceiptRules): ReceiptRules {
  const old = Object.entries(rules).filter(([k]) => !(k in more)), add = Object.entries(more);
  return Object.fromEntries([...old.slice(Math.max(0, old.length + add.length - MAX_RULES)), ...add]);
}
