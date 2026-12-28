import type { ScreenDay } from './screenTime';

// Ikony appek z telefonu na komputer (2026-12-28): 8 najczęstszych z każdego z ostatnich 7 dni, z limitem, bo dokument
// w chmurze ma najwyżej 1 MB. Lista zamiast mapy i stała kolejność: ta sama zawartość = brak ponownego wysłania.
export interface AppIcon { p: string; i: string }
const MAX_ONE = 40_000, MAX_ALL = 500_000;

export function iconsToSend(days: Record<string, ScreenDay>, icons: Record<string, string>): AppIcon[] {
  const min = new Map<string, number>();
  for (const k of Object.keys(days).sort().slice(-7)) {
    for (const a of [...days[k].apps].sort((x, y) => y.m - x.m).slice(0, 8)) min.set(a.p, (min.get(a.p) ?? 0) + a.m);
  }
  const out: AppIcon[] = [];
  let size = 0;
  for (const [p] of [...min].sort((a, b) => b[1] - a[1])) {
    const i = icons[p];
    if (!i || i.length > MAX_ONE || size + i.length > MAX_ALL) continue;
    out.push({ p, i }); size += i.length;
  }
  return out.sort((a, b) => (a.p < b.p ? -1 : 1));
}

export function iconsFrom(list: unknown): Record<string, string> {
  if (!Array.isArray(list)) return {};
  return Object.fromEntries(list.filter((x) => typeof x?.p === 'string' && /^data:image\/png;base64,/.test(x?.i ?? '')).map((x) => [x.p, x.i]));
}
