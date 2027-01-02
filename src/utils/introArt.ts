import type { Skin } from '@/theme/mode';

// Animacje startu do wyboru (2027-01-02, user: „może więcej animacji otwierania aplikacji do wyboru w ustawieniach”).
// Czyste kształty i wybór; rysuje components/design/BootIntro.tsx.
export type IntroPref = 'theme' | 'bars' | 'stars' | 'warp' | 'pixel' | 'none';
export type IntroKind = 'bars' | 'stars' | 'warp' | 'pixel' | 'pet' | 'none';
export const INTRO_PREFS: readonly IntroPref[] = ['theme', 'bars', 'stars', 'warp', 'pixel', 'none'];
/** Ile trwa odsłonięcie (ms). Appka działa pod spodem od pierwszej klatki, dotyk przechodzi przez nakładkę. */
export const INTRO_MS: Record<Exclude<IntroKind, 'bars'>, number> = { stars: 1050, warp: 1050, pixel: 950, pet: 1350, none: 120 };

/** „z motywem”: galaktyka = gwiazdy, motywy cute = ich zwierzak, ciemny i jasny = pasy „S” jak dotąd. */
export function introKind(pref: IntroPref, skin: Skin | null): IntroKind {
  if (pref !== 'theme') return INTRO_PREFS.includes(pref) ? pref : 'bars';
  return skin === 'galaxy' ? 'stars' : skin ? 'pet' : 'bars';
}

// Znak „S” z src/ui/Logo.tsx (viewBox 1024): trzy pasy z ćwiartkami koła r = 136 w rogach.
const R = 136, L = 434, P = 590;
const BARS = [
  { y0: 278, y1: 414, left: 414, right: 414 },
  { y0: 442, y1: 578, left: 442, right: 578 },
  { y0: 608, y1: 744, left: 744, right: 608 },
];
export function inLogo(x: number, y: number): boolean {
  const b = BARS.find((v) => y >= v.y0 && y <= v.y1);
  if (!b || x < 298 || x > 726) return false;
  if (x < L) return Math.hypot(x - L, y - b.left) <= R;
  if (x > P) return Math.hypot(x - P, y - b.right) <= R;
  return true;
}

/** Środki pól siatki o boku `step` (w jednostkach logo), które leżą w znaku, względem środka logo. */
export function logoCells(step: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let y = 278 + step / 2; y < 746; y += step) for (let x = 298 + step / 2; x < 728; x += step) if (inLogo(x, y)) out.push({ x: x - 512, y: y - 512 });
  return out;
}

/** Siatka kwadratów zakrywająca ekran; `group` 0…groups−1 = kolejność znikania (ukośnie, z lekkim losem). */
export function coverCells(w: number, h: number, size: number, groups: number, rand: () => number): { x: number; y: number; group: number }[] {
  const cols = Math.ceil(w / size), rows = Math.ceil(h / size), out: { x: number; y: number; group: number }[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const at = (c / (cols - 1) + r / (rows - 1)) / 2 * 0.72 + rand() * 0.28;
    out.push({ x: c * size, y: r * size, group: Math.min(groups - 1, Math.floor(at * groups)) });
  }
  return out;
}
