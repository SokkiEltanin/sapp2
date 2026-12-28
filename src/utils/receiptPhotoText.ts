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

export function cleanPhotoText(text: string): string {
  return text.split('\n').map((line) => {
    let l = line.replace(/\s+$/, '');
    for (const [re, to] of WORDS) l = l.replace(re, to);
    return l
      .replace(/(\d[.,]\d{2})\s?([a-e])$/, (_, p, v) => p + v.toUpperCase())
      .replace(/^(.*(?:SUMA|PLN|ZAPŁATY|Karta|Gotówka|OBNIŻKA|RABAT|OPUST)[^\d]*\d+) (\d{2}[A-E]?)$/i, '$1.$2')
      .replace(/([-–]\s?\d+[.,]\d{2})8$/, '$1B');
  }).join('\n');
}

export interface PhotoReceipt { text: string; storeName?: string; total: number; items: number; /** pozycje = suma wydrukowana */ sure: boolean }

const cents = (n: number) => Math.round(n * 100);

/** Paragony ze zdjęcia, najlepszy pierwszy. Wydruk „NIEFISKALNY” (zamówienie, potwierdzenie z terminala) tylko, gdy nie ma innego. */
export function photoReceipts(texts: string[]): PhotoReceipt[] {
  const all = texts.map((raw) => {
    const text = cleanPhotoText(raw), r: ParsedReceipt = parseReceiptText(text), printed = printedTotal(text);
    const sum = r.items.reduce((a, i) => a + i.price, 0);
    return {
      text, storeName: r.storeName, total: printed, items: r.items.length, sure: printed > 0 && cents(sum) === cents(printed),
      side: /NIE\s?FISKALN/i.test(raw) && !/PARAGON\s+FISKALN/i.test(raw),
    };
  }).filter((x) => x.items > 0 || x.total > 0);
  const main = all.filter((x) => !x.side);
  return (main.length ? main : all).sort((a, b) => Number(b.sure) - Number(a.sure)).map(({ side: _, ...x }) => x);
}
