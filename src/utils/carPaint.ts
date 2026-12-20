import { isLight } from '@/theme/mode';

// Jaśniejsze ciemne lakiery na renderze (2026-12-15, user: „ciemne kolory są za ciemne”). Maska lakieru jest
// barwiona `tintColor`, a cieniowanie garażu i tak przyciemnia — czarny/granat/bordo zlewały się w plamę.
// Podnosimy tylko jasność ciemnych odcieni (L < 0,4) w stronę 0,4, odcień i nasycenie zostają; jasne bez zmian.
// Zapisany kolor pojazdu się nie zmienia (wybór w palecie dalej pasuje).
// Jasny motyw (2026-12-20, user: „w jasnym trybie lakiery rozjaśnić, żeby nie były takie ciemne”): na białej karcie
// granat/grafit dalej wyglądały jak czarna plama — mocniej i od wyższego progu (L < 0,55 → w stronę 0,55 o połowę).
const LIFT_DARK = 0.4, K_DARK = 0.4;
const LIFT_LIGHT = 0.55, K_LIGHT = 0.5;

export function renderPaint(hex: string, light = isLight): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const LIFT = light ? LIFT_LIGHT : LIFT_DARK, K = light ? K_LIGHT : K_DARK;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (l >= LIFT) return hex;
  const nl = l + (LIFT - l) * K;
  // skalowanie w stronę jasności nl przy zachowanym odcieniu/nasyceniu (HSL)
  const d = mx - mn, s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const c = (1 - Math.abs(2 * nl - 1)) * s, x = c * (1 - Math.abs((h % 2 + 2) % 2 - 1)), m = nl - c / 2;
  const hh = ((h % 6) + 6) % 6;
  const [rr, gg, bb] = hh < 1 ? [c, x, 0] : hh < 2 ? [x, c, 0] : hh < 3 ? [0, c, x] : hh < 4 ? [0, x, c] : hh < 5 ? [x, 0, c] : [c, 0, x];
  return '#' + [rr, gg, bb].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
