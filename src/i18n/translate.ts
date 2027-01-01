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
  // `one` szuka po obciętych spacjach — klucz ze spacją na brzegu („różnica do: ”, „ · dolewka”) nigdy by nie trafił.
  // Klucz „ · X” działa też jako sam kawałek X w dłuższym napisie dzielonym na „ · ”.
  const entries: [string, string][] = Object.entries(dict).filter(([pl]) => pl === pl.trim());
  for (const [pl, en] of Object.entries(dict)) {
    const p = pl.trim(), e = en.trim();
    if (!p || p === pl) continue;
    for (const [a, b] of [[p, e], ...(p.startsWith('· ') && e.startsWith('· ') ? [[p.slice(2), e.slice(2)]] : [])]) {
      if (dict[a] == null && /\p{L}/u.test(a.replace(/\{\d\}/g, ''))) entries.push([a, b]);
    }
  }
  for (let [pl, en] of entries) {
    if (!/\{\d\}/.test(pl)) { exact.set(pl, en); continue; }
    // Sąsiednie miejsca `{0}{1}` (tak samo sąsiednie w angielskim) → jedno miejsce; inaczej podział byłby zgadywany.
    for (let m = /\{(\d)\}\{(\d)\}/.exec(pl); m && en.includes(`{${m[1]}}{${m[2]}}`); m = /\{(\d)\}\{(\d)\}/.exec(pl)) {
      pl = pl.replace(m[0], `{${m[1]}}`);
      en = en.replace(`{${m[1]}}{${m[2]}}`, `{${m[1]}}`);
    }
    const parts = pl.split(/\{(\d)\}/);
    let src = '^';
    const order: number[] = [];
    // Doklejony warunkowy ogon („Wypłaty ÷ godziny.${jest ? …: ''}”) bywa pusty — wtedy wzór ma dalej pasować (2027-01-01).
    const tail = parts.length > 2 && !parts[parts.length - 1] && /\S$/.test(parts[parts.length - 3]) ? parts.length - 2 : -1;
    parts.forEach((p, i) => {
      if (i % 2 === 0) src += esc(p);
      else { src += i === tail ? '([\\s\\S]*?)' : '([\\s\\S]+?)'; order.push(Number(p)); }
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
  const score = (p: Pattern) => -p.re.source.replace(/\(\[\\s\\S\][+*]\?\)/g, '').length;
  for (const arr of byLead.values()) arr.sort((a, b) => score(a) - score(b));
  loose.sort((a, b) => score(a) - score(b));

  const wordKeys = Object.keys(words).sort((a, b) => b.length - a.length);
  const wordRe = wordKeys.length
    ? new RegExp(`(^|[^\\p{L}])(${wordKeys.map(esc).join('|')})(?=$|[^\\p{L}])`, 'gu')
    : null;
  // Zdanie już po angielsku (notatka, ciekawostka) zostaje: „so” to nie sobota, „do” to nie „to” (2026-12-30).
  const ENGLISH = /(^|[^\p{L}])(the|and|of|is|it|you|your|with|not|are|was|have|this|that|for)(?=$|[^\p{L}])/iu;
  const wordPass = (s: string) => (wordRe && !ENGLISH.test(s) ? s.replace(wordRe, (_, pre, w) => pre + words[w]) : s);

  const cache = new Map<string, string>();

  // Wzór bez „ · ” nie może połknąć napisu złożonego z kawałków („do {0}” łapało „do zatwierdzenia · dziś…”).
  const lit = (p: Pattern) => -score(p);
  // Ten sam napis z inną wielkością pierwszej litery („słabo” ↔ „Słabo”).
  function exactAny(s: string): string | null {
    if (!s) return null; // „, reszta zdania” dzielone na „, ” ma pusty początek
    const ex = exact.get(s) ?? words[s];
    if (ex != null) return ex;
    const f = s[0], up = f.toUpperCase(), lo = f.toLowerCase();
    const alt = f === lo ? up : lo;
    const v = alt !== f ? exact.get(alt + s.slice(1)) : undefined;
    return v == null ? null : (f === lo ? v[0].toLowerCase() : v[0].toUpperCase()) + v.slice(1);
  }

  function core(s: string, depth: number): string | null {
    const ex = depth > 0 ? exactAny(s) : exact.get(s) ?? null;
    if (ex != null) return ex;
    if (depth > 3) return null;
    // Lista znanych słów („filtr oleju, filtr powietrza”) przed wzorami — `filtr {0}` połknąłby całą.
    for (const sep of [', ', ' — ']) {
      if (!s.includes(sep)) continue;
      const parts = s.split(sep).map((x) => { const n = /^(.*?)( \+\d+)?$/s.exec(x)!; const e = exactAny(n[1] || x); return e == null ? null : e + (n[2] ?? ''); });
      if (parts.every((x) => x != null)) return parts.join(sep);
    }
    const joined = s.includes(' · ');
    for (const p of [...(byLead.get(s.slice(0, 2)) ?? []), ...loose]) {
      if (joined && !p.re.source.includes(' · ') && lit(p) < 12) continue;
      const m = p.re.exec(s);
      if (!m) continue;
      // Zdanie użytkownika („…pogoda dopisała przez wszystkie dni”) to nie „{0} dni” (2026-12-30).
      if (lit(p) < 8 && m.slice(1).some((g) => (g?.trim().split(/\s+/).length ?? 0) > 6)) continue;
      return p.en.replace(/\{(\d)\}/g, (_, d) => one(m[Number(d) + 1] ?? '', depth + 1));
    }
    if (joined) return s.split(' · ').map((x) => one(x, depth + 1)).join(' · ');
    return null;
  }

  // Podmiana słów tylko w krótkich napisach appki (data, „3 dni temu”), nie w zdaniu usera („Długi dzień, ale…”).
  const known = (body: string) => /\d/.test(body) || (body.match(/\p{L}+/gu) ?? []).every((w) => words[w] != null);

  function one(s: string, depth: number): string {
    const lead = s.match(/^\s*/)![0];
    const trail = s.match(/\s*$/)![0];
    const body = s.slice(lead.length, s.length - trail.length);
    if (!body || !/\p{L}/u.test(body)) return s;
    const hit = core(body, depth);
    return lead + (hit ?? (known(body) ? wordPass(body) : body)) + trail;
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

/** Etykiety czytnika są sklejane („Kwota: puste”, „Jak się spało? Dobrze”): po całości tłumaczymy jeszcze kawałki
 *  między „: ”, „, ” i „? ” (2026-12-30). Tylko dla etykiet — w widocznym tekście ruszyłoby to treść użytkownika. */
export function trPieces(tr: (s: string) => string, s: string): string {
  const t = tr(s);
  if (!/[:,?] /.test(t)) return t;
  return t.split(/(: |, |(?<=\?) )/).map((p, i) => (i % 2 ? p : tr(p))).join('');
}
