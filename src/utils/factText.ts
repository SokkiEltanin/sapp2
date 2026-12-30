// Ciekawostka bez kafelków i zajawki (2026-12-15, user: „tytułu skróconego nie czytam, kafelków też nie — wywalmy;
// więcej informacji, ważne rzeczy podkreślone w kolorze pixel artu, heavy bold”). Tu czysta logika:
//   • `accentOf(pal, light)` — kolor wyróżnień z palety ikony: najbardziej nasycony odcień, jasność dobrana do tła,
//   • `factRuns(p)` — akapit → kawałki `{ t, hi }`: `**tak**` w treści = wyróżnienie; akapit bez `**` dostaje
//     wyróżnione liczby z jednostką (stare ciekawostki bez znaczników), bez lat w nawiasie przy cytowaniu.

const hex2rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];

function rgb2hsl([r, g, b]: [number, number, number]): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hsl2hex(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Kolor wyróżnień z palety pixel-artu; null, gdy ikona jest szara (wtedy zwykły jasny tekst). */
export function accentOf(pal: Record<string, string>, light: boolean): string | null {
  let best: [number, number, number] | null = null;
  for (const c of Object.values(pal)) {
    if (!/^#[0-9a-f]{6}$/i.test(c)) continue;
    const hsl = rgb2hsl(hex2rgb(c));
    if (!best || hsl[1] > best[1]) best = hsl;
  }
  if (!best || best[1] < 0.15) return null;
  // Stonowane (2026-12-15, user: „za oczojebne, za bardzo się uwypuklają”): umiarkowane nasycenie, blisko koloru tekstu.
  const s = Math.max(0.3, Math.min(0.5, best[1] * 0.7));
  return hsl2hex(best[0], s, light ? 0.34 : 0.76);
}

/** Paleta ikony na jasny motyw (2026-12-30): rysunki są z białych i pastelowych pikseli, na jasnym tle prawie znikały
 *  (solniczka, ptak, talerz). Jasne odcienie schodzą w dół, ciemne zostają. */
const lightCache = new Map<Record<string, string>, Record<string, string>>();
export function lightPal(pal: Record<string, string>): Record<string, string> {
  const hit = lightCache.get(pal);
  if (hit) return hit;
  const out: Record<string, string> = {};
  for (const [k, c] of Object.entries(pal)) {
    if (!/^#[0-9a-f]{6}$/i.test(c)) { out[k] = c; continue; }
    const [h, s, l] = rgb2hsl(hex2rgb(c));
    out[k] = l <= 0.45 ? c : hsl2hex(h, s, 0.45 + (l - 0.45) * 0.5);
  }
  lightCache.set(pal, out);
  return out;
}

export type FactRun = { t: string; hi: boolean };

const UNIT = '(?:%|‰|°C|°|×|x\\b|h\\b|min\\b|s\\b|lat\\w*|rok\\w*|km\\b|m\\b|cm\\b|mm\\b|µm\\b|nm\\b|kg\\b|g\\b|t\\b|mln\\b|mld\\b|tys\\.|zł|dni\\b|dnia\\b|dzień\\b|godz\\w*|minut\\w*|sekund\\w*|razy|raz\\b|lx\\b|W\\b|V\\b|kWh\\b|mAh\\b|kcal\\b|dB\\b|osób|ludzi|gatunk\\w*)';
const NUM = new RegExp(`(?<![\\w(])(?:~|ok\\. )?[−-]?\\d+(?:[ ,.]\\d+)*(?:[–-]\\d+(?:[,.]\\d+)?)?(?:\\s?${UNIT})?(?![\\w)])`, 'g');

export function factRuns(p: string): FactRun[] {
  const out: FactRun[] = [];
  const push = (t: string, hi: boolean) => { if (t) out.push({ t, hi }); };
  if (p.includes('**')) {
    p.split('**').forEach((t, i) => push(t, i % 2 === 1));
    return out;
  }
  let last = 0;
  for (const m of p.matchAll(NUM)) {
    const i = m.index ?? 0;
    push(p.slice(last, i), false);
    push(m[0], true);
    last = i + m[0].length;
  }
  push(p.slice(last), false);
  return out;
}
