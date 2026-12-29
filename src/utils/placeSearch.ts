import { normText } from './categoryRules';

// Szukanie ekranów i czynności (2026-12-29): każde słowo zapytania musi zaczynać jakieś słowo nazwy, opisu albo `kw`.
// Początek, nie środek — „kasa” nie ma łapać „przekasać”. Dłuższe słowa bez dwóch ostatnich liter, więc odmiana nie
// przeszkadza („budżetu”, „opłat”). Trafienie w nazwę przed trafieniem w opis; po dwóch literach tylko nazwa.
const split = (t: string) => normText(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const stem = (w: string) => (w.length >= 7 ? w.slice(0, -2) : w.length >= 5 ? w.slice(0, -1) : w);

export function findPlaces<T extends { name: string; what?: string; kw: string }>(all: T[], q: string, translate: (s: string) => string = (s) => s, max = 4): T[] {
  const ws = split(q).filter((w) => w.length >= 2).map(stem);
  if (!ws.length) return [];
  const wide = ws.some((w) => w.length > 2);
  const has = (text: string) => { const hs = split(text); return ws.every((w) => hs.some((h) => h.startsWith(w))); };
  return all
    .map((x, i) => {
      const name = `${x.name} ${translate(x.name)}`;
      return { x, i, rank: has(name) ? 0 : wide && has(`${name} ${x.what ?? ''} ${x.what ? translate(x.what) : ''} ${x.kw}`) ? 1 : 2 };
    })
    .filter((x) => x.rank < 2)
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .slice(0, max)
    .map((x) => x.x);
}
