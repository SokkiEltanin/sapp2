import { betterName, fixPhotoName, knownNames, type KnownNames } from './receiptNames';
import { parseReceiptText, printedTotal, type ParsedReceipt } from './receiptParser';

// Tekst paragonu odczytany ze zdjęcia (2026-12-28, plugins/ocr/ReceiptOcr.java). Model myli zawsze te same rzeczy: gubi ogonki
// w słowach kasowych, literę VAT „B” czyta jako „8”, a kropkę w cenie jako odstęp. Kwot nie zgadujemy poza tym układem.
const WORDS: [RegExp, string][] = [
  [/\bZAP[ŁLK]ATY\b/gi, 'ZAPŁATY'],
  [/\bP[ŁLtl1I]at?no[śsŚS][ćcĆC](?=\s|:|$)/gi, 'Płatność'],
  [/\bGo[tlf][óoÓO]wka\b/gi, 'Gotówka'],
  [/\b[O0]BNI[ZŻŽ][KH]A\b/gi, 'OBNIŻKA'],
  [/\bSPRZEDA[ZŽ]\b/gi, 'SPRZEDAŻ'],
  [/\bSUMA(?=P(?:LN|TU)\b)/gi, 'SUMA '],
];

/**
 * Skrawek paragonu leżącego obok (2026-12-29, Biedronka): „8,99C  Sz”, „7,19  01”. Dopiero gdy wiele wierszy kończy się takim
 * strzępem, a zdejmujemy go tylko zza kwoty. Osobna litera VAT („17,98  B”) i jednostki zostają.
 */
function cutNeighbour(text: string): string {
  const lines = text.split('\n');
  if (lines.filter((l) => /\S {2,}[\p{L}\d.]{1,2}$/u.test(l)).length < 6) return text;
  return lines.map((l) => l.replace(/(\d[.,]\d{2}(?:\s?[A-G])?|PLN) {2,}(?!z[łl]$|kg$|[A-G]$)[\p{L}\d.]{1,2}$/iu, '$1')).join('\n');
}

export function cleanPhotoText(text: string): string {
  return cutNeighbour(text).split('\n').map((line) => {
    let l = line.replace(/\s+$/, '').replace(/(?<=\p{L})_(?=[x×]\d)/u, ' ');
    for (const [re, to] of WORDS) l = l.replace(re, to);
    return l
      .replace(/(\d[.,]\d{2})\s?([a-e])$/, (_, p, v) => p + v.toUpperCase())
      .replace(/^(.*(?:SUMA|PLN|ZAPŁATY|Karta|Gotówka|OBNIŻKA|RABAT|OPUST)[^\d]*\d+) (\d{2}[A-E]?)$/i, '$1.$2')
      .replace(/([-–]\s?\d+[.,]\d{2})8$/, '$1B')
      .replace(/(20\d\d-\d\d-\d\d|\d\d[-.]\d\d[-.]20\d\d)(?=\d{1,2}:\d\d)/, '$1 ') // data sklejona z godziną
      .replace(/(?<=\p{L})\}(?=\p{L})/gu, 'ł').replace(/(?<=\d)[UO](?=szt\b)/g, '0').replace(/(?<=\p{Ll}\d)I(?=\s{2})/gu, 'l').replace(/(?<=[Kk]apsu)I/g, 'l').replace(/(?<=\p{L})[;:](?=\s{2,}[A-G]\s)/gu, '') // „1Uszt”, „1I”, ucięta nazwa
      .replace(/(\d)m1(?=-|\s|$)/g, '$1ml').replace(/(?<![\d.,])([0-3][.,]\d{1,2})1(?=-[A-G]\s)/g, '$1l').replace(/(?<=\s[1-3])1(?=-[A-G]\s)/g, 'l'); // „850m1”, „1,51-A”, „11-A” = ml, l
  }).join('\n');
}

/**
 * Strony PDF → paragony (2026-12-29). Długi e-paragon Biedronki ma sumę dopiero na ostatniej stronie, więc strony idą razem;
 * nowy paragon zaczyna się dopiero, gdy poprzedni ma już sumę, a ta strona ma własną. „Strona 1 z 3” wypada.
 */
export function joinPages(pages: string[]): string[] {
  const out: string[] = [];
  let closed = false;
  for (const page of pages) {
    const text = page.split('\n').filter((l) => !/\bstrona\s+\d+\s+z\s+\d+\b/i.test(l)).join('\n').trim();
    if (!text) continue;
    const total = printedTotal(cleanPhotoText(text)) > 0;
    if (!out.length || (closed && total)) { out.push(text); closed = total; } else { out[out.length - 1] += `\n${text}`; closed ||= total; }
  }
  return out;
}

const cents = (n: number) => Math.round(n * 100);
const num = (s: string) => parseFloat(s.replace(',', '.'));
const P = String.raw`\d{1,4}[.,]\d{2}`;
const ITEM = new RegExp(String.raw`^(.+?)(?:\s+[FI]|\s{2,}[1l|])?\s+(\d+(?:[.,]\d{1,3})?)\s?[x×]\s?(${P})(?:\s*(${P})\s?[A-E8]?)?$`);
const END = /^(podsu|suma|sprzeda|ptu|razem|do zap)/i;
/** Litera „F”/„I” za nazwą (Lidl), też doklejona: „kiszone700gF”. */
const bare = (s: string) => s.replace(/\s+[FI]$/, '').replace(/(?<=[a-ząćęłńóśżź0-9])[FI]$/, '').replace(/(\d(?:g|kg|ml|l))\s?[1l|]$/, '$1').trim();

/**
 * Lidl z kasy (2026-12-28): „Nazwa F 2 ×8,99 17,98B”, „OPUST Nazwa F −2,24”, „15,74B”. Nazwa jest wydrukowana dwa razy, a kwoty
 * sprawdzają się nawzajem (ilość × cena, cena po rabacie), więc jedną zgubioną liczbę da się policzyć, nie zgadywać.
 * Blok, w którym jest coś jeszcze albo rachunek się nie zgadza, zostaje bez zmian.
 */
function lidlBlocks(text: string, known?: KnownNames): string {
  if (!/\blidl\b/i.test(text) && (text.match(/^OPUST\s/gim) ?? []).length < 2) return text; // nagłówek bywa nieczytelny
  const lines = text.split('\n'), out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(ITEM);
    if (!m || /^(opust|kaucja|opakow)/i.test(m[1])) { out.push(lines[i]); continue; }
    let j = i + 1, minus: number | null = null, after: number | null = null, name2: string | undefined, coupons = 0, odd = false, noise = false;
    for (; j < lines.length && !ITEM.test(lines[j]) && !END.test(lines[j]); j++) {
      const l = lines[j].trim();
      const o = l.match(/^OPUST\s+(.*)$/i), rest = o ? o[1] : l;
      const neg = rest.match(new RegExp(String.raw`(?:^|\s)[-–]\s?(${P})$`)), pos = neg ? null : rest.match(new RegExp(String.raw`(?:^|\s{2,})(${P})\s?[A-E8]?$`));
      if (o) { coupons++; name2 = rest.slice(0, neg?.index ?? pos?.index ?? rest.length).trim(); } else if (!neg && !pos) { if (/\d[.,]\s?\d/.test(l)) { odd = true; break; } noise = true; } // reklama prześwitująca z tyłu papieru
      if (neg) { if (minus !== null) odd = true; minus = num(neg[1]); }
      if (pos) { if (after !== null) odd = true; after = num(pos[1]); }
    }
    const count = cents(num(m[2]) * num(m[3])), read = m[4] ? cents(num(m[4])) : null;
    const total = read !== null && Math.abs(read - count) <= 1 ? read : after !== null && minus !== null && Math.abs(cents(after) + cents(minus) - count) <= 1 ? cents(after) + cents(minus) : read === null ? count : null;
    let off = minus !== null ? cents(minus) : 0;
    if (coupons && minus === null && after !== null && total !== null) off = total - cents(after);
    const two = name2 && bare(name2); // „Chipsy AF”, „120g FV6M6S” = nazwa z „OPUST” + F i śmieć
    const one = two && m[1].startsWith(two) && /^\s*[FI][A-Z0-9|]{0,8}$/.test(m[1].slice(two.length)) ? two : bare(m[1]);
    const name = fixPhotoName(betterName(one, two), known), label = `${name}${/\s[A-E]$/.test(name) ? ' C' : ''}`; // litera VAT, żeby parser nie wziął „A” za nią
    if (noise && (read === null || minus === null || after === null)) odd = true; // przy śmieciach tylko pełny, zgodny rachunek
    if (odd || coupons > 1 || total === null || off < 0 || (after !== null && total - off !== cents(after)) || (coupons === 1 && !off)) { out.push(m[4] ? `${label}  ${m[2]} × ${m[3]}  ${m[4]}` : lines[i]); continue; }
    const zl = (c: number) => (c / 100).toFixed(2).replace('.', ',');
    out.push(`${label}  ${m[2]} × ${m[3]}  ${zl(total)}`);
    if (off) out.push(`OPUST  -${zl(off)}`);
    i = j - 1;
  }
  return out.join('\n');
}

/** Nazwy w każdym sklepie: poprawka wchodzi do tekstu, a gdy po niej wyjdą inne kwoty, tekst zostaje jak był. */
function namesFixed(text: string, known?: KnownNames): string {
  const before = parseReceiptText(text);
  const mine = before.items.filter((i) => i.kind !== 'deposit');
  const same = knownNames(mine.map((i) => fixPhotoName(i.name, known))); // ten sam produkt dwa razy na paragonie = jedna pisownia
  let t = text;
  for (const it of mine) {
    const good = fixPhotoName(fixPhotoName(it.name, known), same);
    if (good === it.name) continue;
    if (t.includes(it.name)) { t = t.replace(it.name, () => good); continue; }
    const a = it.name.match(/\p{L}{4,}/gu) ?? [], b = good.match(/\p{L}{4,}/gu) ?? []; // parser przestawił nazwę (Action: kod z przodu)
    if (a.length === b.length) a.forEach((w, i) => { if (w !== b[i]) t = t.replace(new RegExp(`(?<!\\p{L})${w}(?!\\p{L})`, 'u'), () => b[i]); });
  }
  const key = (r: ParsedReceipt) => r.items.map((i) => `${i.quantity}|${cents(i.price)}`).join();
  return t === text || key(parseReceiptText(t)) === key(before) ? t : text;
}

export interface PhotoReceipt { text: string; storeName?: string; total: number; items: number; /** pozycje = suma wydrukowana */ sure: boolean }

/** Paragony ze zdjęcia, najlepszy pierwszy. Wydruk „NIEFISKALNY” (zamówienie, potwierdzenie z terminala) tylko, gdy nie ma innego. */
export function photoReceipts(texts: string[], known?: KnownNames): PhotoReceipt[] {
  const all = texts.map((raw) => {
    const text = namesFixed(lidlBlocks(cleanPhotoText(raw), known), known), r: ParsedReceipt = parseReceiptText(text), printed = printedTotal(text);
    const sum = r.items.reduce((a, i) => a + i.price, 0);
    return {
      text, storeName: r.storeName, total: printed, items: r.items.length, sure: printed > 0 && cents(sum) === cents(printed),
      side: /NIE\s?FISKALN/i.test(raw) && !/PARAGON\s+FISKALN/i.test(raw),
    };
  }).filter((x) => x.items > 0 || x.total > 0);
  const main = all.filter((x) => !x.side);
  return (main.length ? main : all).sort((a, b) => Number(b.sure) - Number(a.sure)).map(({ side: _, ...x }) => x);
}
