// Układ Dashboardu (2026-11-14, plan "appka modyfikowalna bez programisty"): rzędy
// kafli w kolejności usera, z ukrywaniem. Ukryty rząd oddaje miejsce rzędom
// rozciągliwym (notatka, eventy). Czyste funkcje (__tests__/dashboardLayout.test.ts).
export type DashSection = 'top' | 'factWeather' | 'screen' | 'food' | 'note' | 'upcoming';

export const DASH_SECTIONS: { id: DashSection; label: string; hint: string }[] = [
  { id: 'top', label: 'Wzorce i następny event', hint: 'co wpływa na Twoje dni + co za chwilę' },
  { id: 'factWeather', label: 'Baterie i pogoda', hint: 'bateria telefonu i zegarka + pogoda teraz' },
  // 2026-11-22, user: "zamiast #JedzeniePerMiesiąc statystyki użycia aplikacji, włączenia telefonu".
  { id: 'screen', label: 'Czas z telefonem', hint: 'czas w appkach, odblokowania, tydzień' },
  // id zostaje 'note' (zapisane układy), od 2026-11-29 to kafel auta — notatka jest na kaflu Ciekawostki w Daily.
  { id: 'note', label: 'Auto i odliczanie', hint: 'Twoje auto (przebieg, spalanie) + odliczanie do eventu' },
  { id: 'upcoming', label: 'Najbliższe eventy', hint: 'kalendarz, terminy zadań, opłaty' },
  { id: 'food', label: '#JedzeniePerMiesiąc', hint: 'wydatki na jedzenie, 6 miesięcy (domyślnie ukryte)' },
];
export const DEFAULT_ORDER: DashSection[] = DASH_SECTIONS.map((s) => s.id);
export const DEFAULT_HIDDEN: DashSection[] = ['food'];

/**
 * Układ zapisany przed 2026-11-22 (wersja 0): "Czas z telefonem" wchodzi na miejsce
 * #JedzeniePerMiesiąc, a jedzenie zostaje ukryte (do włączenia w Ustawieniach → Układ).
 */
export function migrateLayoutV1(st: { order?: unknown; hidden?: unknown }): { order: DashSection[]; hidden: DashSection[] } {
  const order = (Array.isArray(st.order) ? st.order : []).filter((x): x is string => typeof x === 'string');
  const hidden = (Array.isArray(st.hidden) ? st.hidden : []).filter((x): x is string => typeof x === 'string');
  if (order.length && !order.includes('screen')) {
    const i = order.indexOf('food');
    if (i >= 0) order.splice(i, 0, 'screen'); else order.push('screen');
  }
  if (!hidden.includes('food')) hidden.push('food');
  return { order: normalizeOrder(order), hidden: hidden.filter((x) => (DEFAULT_ORDER as string[]).includes(x)) as DashSection[] };
}

/** Kolejność bez duplikatów i nieznanych; brakujące (np. nowa sekcja po aktualizacji) na końcu. */
export function normalizeOrder<T extends string = DashSection>(order: unknown, all: readonly T[] = DEFAULT_ORDER as readonly string[] as readonly T[]): T[] {
  const known = new Set<string>(all);
  const seen = new Set<string>();
  const out: T[] = [];
  for (const id of Array.isArray(order) ? order : []) {
    if (typeof id === 'string' && known.has(id) && !seen.has(id)) { seen.add(id); out.push(id as T); }
  }
  for (const id of all) if (!seen.has(id)) out.push(id);
  return out;
}

export function moveSection<T extends string>(order: T[], id: T, dir: -1 | 1): T[] {
  const i = order.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return order;
  const out = order.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export function visibleSections(order: DashSection[], hidden: DashSection[]): DashSection[] {
  const h = new Set(hidden);
  return normalizeOrder(order).filter((id) => !h.has(id));
}

// ── Daily i Finanse (2026-12-31, „dostosować appkę pod innych ludzi”) ── ten sam wzór co Start: kolejność + ukryte.
// `fixed` = da się przesunąć, ale nie schować (bez tego nie byłoby dojścia do skrótów i dodawania).
export type DailySection = 'sleep' | 'fact' | 'month' | 'day';
export type FinSection = 'balance' | 'spend' | 'work' | 'recent';
export type LayoutScreen = 'start' | 'daily' | 'fin';
export interface LayoutPart { order: string[]; hidden: string[] }
export interface SectionMeta { id: string; label: string; hint?: string; fixed?: boolean }
export const LAYOUTS: Record<LayoutScreen, { title: string; sections: SectionMeta[]; hidden: string[] }> = {
  start: { title: 'Start', sections: DASH_SECTIONS, hidden: DEFAULT_HIDDEN },
  daily: { title: 'Daily', hidden: [], sections: [
    { id: 'sleep', label: 'Sen' },
    { id: 'fact', label: 'Ciekawostka i notatka' },
    { id: 'month', label: 'Miesiąc' },
    { id: 'day', label: 'Kroki, humor i ciało' },
  ] },
  fin: { title: 'Finanse', hidden: [], sections: [
    { id: 'balance', label: 'Saldo i skróty', hint: 'zawsze widoczne', fixed: true },
    { id: 'spend', label: 'Wydatki miesiąca' },
    { id: 'work', label: 'Praca i opłaty' },
    { id: 'recent', label: 'Ostatnie transakcje', hint: 'zawsze widoczne', fixed: true },
  ] },
};
const idsOf = (screen: LayoutScreen) => LAYOUTS[screen].sections.map((x) => x.id);
export const defaultPart = (screen: LayoutScreen): LayoutPart => ({ order: idsOf(screen), hidden: [...LAYOUTS[screen].hidden] });
/** Układ po odczycie z pamięci albo drugiego urządzenia: znane sekcje, stałe nigdy nie ukryte. */
export function cleanPart(screen: LayoutScreen, p: unknown): LayoutPart {
  const v = (p ?? {}) as Partial<LayoutPart>;
  const can = new Set(LAYOUTS[screen].sections.filter((x) => !x.fixed).map((x) => x.id));
  return { order: normalizeOrder<string>(v.order, idsOf(screen)), hidden: Array.isArray(v.hidden) ? [...new Set(v.hidden)].filter((x) => can.has(x)) : [...LAYOUTS[screen].hidden] };
}
export const shownIn = (screen: LayoutScreen, p: unknown): string[] => { const c = cleanPart(screen, p); return c.order.filter((x) => !c.hidden.includes(x)); };

export type DayTile = 'steps' | 'mood' | 'body';
/** Rząd Daily. `combo` = Miesiąc i dzień obok wysokiego Ciała (tylko gdy stoją przy sobie). */
export type DailyBlock = { kind: 'sleep' } | { kind: 'fact' } | { kind: 'month' } | { kind: 'day'; tiles: DayTile[] } | { kind: 'combo'; tiles: DayTile[]; monthFirst: boolean };
/** Co widać w Daily: moduły, ukryte rzędy i kafle, które mają już co pokazać. */
export function dailyBlocks(shown: string[], on: Partial<Record<string, boolean>>, has: { sleep: boolean; steps: boolean; spend: boolean }): DailyBlock[] {
  const mod = (k: string) => on[k] !== false;
  const tiles = ([mod('watch') && has.steps && 'steps', mod('mood') && 'mood', mod('body') && 'body'] as (DayTile | false)[]).filter((x): x is DayTile => !!x);
  const ids = shown.filter((id) => (id === 'sleep' ? mod('watch') && has.sleep : id === 'month' ? has.spend : id === 'day' ? tiles.length > 0 : true));
  const out: DailyBlock[] = [];
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i], next = ids[i + 1];
    if (tiles.includes('body') && ((id === 'month' && next === 'day') || (id === 'day' && next === 'month'))) { out.push({ kind: 'combo', tiles, monthFirst: id === 'month' }); i++; continue; }
    out.push(id === 'day' ? { kind: 'day', tiles } : ({ kind: id } as DailyBlock));
  }
  return out;
}
/** Czy zegarek dał coś takiego w ostatnich 30 dniach (pusty kafel nie ma czego obiecywać). */
export function hasLately<T>(history: Record<string, T>, today: string, pick: (d: T) => unknown): boolean {
  const from = new Date(`${today}T12:00:00`);
  from.setDate(from.getDate() - 30);
  const min = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
  return Object.entries(history).some(([d, v]) => d >= min && !!pick(v));
}
