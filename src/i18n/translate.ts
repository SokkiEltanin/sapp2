// Tłumaczenie przy wyświetlaniu (2026-12-16). Dane i kod zostają po polsku; `Text`/`TextInput`/`Alert` z
// src/i18n/rn.tsx przepuszczają tekst przez `tr()`. Słownik: klucz = polski tekst z kodu, wartość = angielski.
// Klucz z `{0}`, `{1}`… = wzór (z template stringa): części w miejscu `{n}` też są tłumaczone (rekurencyjnie).
// Ostatni krok: pojedyncze słowa (miesiące, dni tygodnia, „dziś”…) z WORDS — dla złożonych napisów z datą.
export type Dict = Record<string, string>;

interface Pattern { re: RegExp; en: string }

export interface Translator { tr: (s: string) => string; size: number }

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function makeTranslator(dict: Dict, words: Dict): Translator {
  const exact = new Map<string, string>();
  const byLead = new Map<string, Pattern[]>();
  const loose: Pattern[] = [];
  for (let [pl, en] of Object.entries(dict)) {
    if (!/\{\d\}/.test(pl)) { exact.set(pl, en); continue; }
    // Sąsiednie miejsca `{0}{1}` (tak samo sąsiednie w angielskim) → jedno miejsce; inaczej podział byłby zgadywany.
    for (let m = /\{(\d)\}\{(\d)\}/.exec(pl); m && en.includes(`{${m[1]}}{${m[2]}}`); m = /\{(\d)\}\{(\d)\}/.exec(pl)) {
      pl = pl.replace(m[0], `{${m[1]}}`);
      en = en.replace(`{${m[1]}}{${m[2]}}`, `{${m[1]}}`);
    }
    const parts = pl.split(/\{(\d)\}/);
    let src = '^';
    const order: number[] = [];
    parts.forEach((p, i) => {
      if (i % 2 === 0) src += esc(p);
      else { src += '([\\s\\S]+?)'; order.push(Number(p)); }
    });
    src += '$';
    // Angielski korzysta z numerów {n}; grupa regexu k = n-ty placeholder w polskim kluczu.
    const enMapped = en.replace(/\{(\d)\}/g, (_, d) => `{${order.indexOf(Number(d))}}`);
    const pat = { re: new RegExp(src), en: enMapped };
    if (parts[0].length >= 2) {
      const key = parts[0].slice(0, 2);
      if (!byLead.has(key)) byLead.set(key, []);
      byLead.get(key)!.push(pat);
    } else loose.push(pat);
  }
  // Dłuższe stałe części najpierw (konkretniejszy wzór wygrywa).
  const score = (p: Pattern) => -p.re.source.replace(/\(\[\\s\\S\]\+\?\)/g, '').length;
  for (const arr of byLead.values()) arr.sort((a, b) => score(a) - score(b));
  loose.sort((a, b) => score(a) - score(b));

  const wordKeys = Object.keys(words).sort((a, b) => b.length - a.length);
  const wordRe = wordKeys.length
    ? new RegExp(`(^|[^\\p{L}])(${wordKeys.map(esc).join('|')})(?=$|[^\\p{L}])`, 'gu')
    : null;
  const wordPass = (s: string) => (wordRe ? s.replace(wordRe, (_, pre, w) => pre + words[w]) : s);

  const cache = new Map<string, string>();

  function core(s: string, depth: number): string | null {
    const ex = exact.get(s);
    if (ex != null) return ex;
    if (depth > 3) return null;
    const cands = [...(byLead.get(s.slice(0, 2)) ?? []), ...loose];
    for (const p of cands) {
      const m = p.re.exec(s);
      if (!m) continue;
      return p.en.replace(/\{(\d)\}/g, (_, d) => {
        const part = m[Number(d) + 1] ?? '';
        return one(part, depth + 1);
      });
    }
    return null;
  }

  function one(s: string, depth: number): string {
    const lead = s.match(/^\s*/)![0];
    const trail = s.match(/\s*$/)![0];
    const body = s.slice(lead.length, s.length - trail.length);
    if (!body || !/\p{L}/u.test(body)) return s;
    const hit = core(body, depth);
    return lead + (hit ?? wordPass(body)) + trail;
  }

  function tr(s: string): string {
    const c = cache.get(s);
    if (c != null) return c;
    const out = one(s, 0);
    if (cache.size > 4000) cache.clear();
    cache.set(s, out);
    return out;
  }

  return { tr, size: exact.size };
}
