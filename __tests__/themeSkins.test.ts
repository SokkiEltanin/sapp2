import fs from 'fs';
import path from 'path';
import { SKIN_TONES } from '@/theme/skins';
import { LIGHT, tinted } from '@/theme/colors';

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const settings = fs.readFileSync(path.join(__dirname, '../src/components/settings/settingsSections.tsx'), 'utf8');

// `theme/mode` jest w testach atrapą (jest.config.js), więc lista idzie z odcieni; typ `Record<Skin, …>` pilnuje zgodności.
const SKINS = Object.keys(SKIN_TONES) as (keyof typeof SKIN_TONES)[];

/** Kolor rgba() położony na nieprzezroczystym tle. */
const over = (top: string, base: string) => {
  const m = top.match(/rgba\((\d+),(\d+),(\d+),([\d.]+)\)/);
  if (!m) return top;
  return `#${[1, 2, 3].map((i) => Math.round(Number(m[i]) * Number(m[4]) + parseInt(base.slice(i * 2 - 1, i * 2 + 1), 16) * (1 - Number(m[4]))).toString(16).padStart(2, '0')).join('')}`;
};
// Skrajny kolor obrazka pod kartą: w ciemnych najjaśniejszy, w jasnych najciemniejszy.
const SKIES: Record<string, string> = { galaxy: '#303030', candy: '#FFC2D8', kitty: '#F0CDA8', clouds: '#735E9B' }; // galaxy: najjaśniejszy fragment obrazka (rozmyty, po CAP w scripts/space/space.py)

describe.each(SKINS)('motyw %s', (skin) => {
  const t = SKIN_TONES[skin], light = lum(t.bg) > 0.5, c = tinted(t, light ? LIGHT : undefined), SKY = SKIES[skin];
  it('napisy mają kontrast 4,5:1 na każdym tle', () => {
    const grounds = [t.bg, SKY].flatMap((b) => { const card = over(t.card, b); return [card, over(t.in, card), over(t.in2, card)]; }).concat(t.bg, t.sheet, t.solid, t.pop, over(t.in, t.sheet), over(t.in2, t.sheet));
    const bad = [...grounds.flatMap((b) => [t.txt, t.sec, t.mut, t.hi, c.accent.redTxt, c.accent.green, c.accent.orange].map((f) => [f, b, contrast(f, b)] as const)),
      [c.text.inverse, t.txt, contrast(c.text.inverse, t.txt)] as const,
      ...(t.hot ?? []).flatMap((h) => [t.hotTxt!, t.hotMut!].map((f) => [f, h, contrast(f, h)] as const))].filter((x) => x[2] < 4.5);
    expect(bad).toEqual([]);
    expect([t.bg, t.sheet, t.solid, t.pop].every((x) => x.startsWith('#'))).toBe(true); // okna nad treścią nie prześwitują
  });
  it('ekran przezroczysty, kolory znaczące z ciemnego, wybór w Ustawieniach', () => {
    expect(c.bg.screen).toBe('transparent');
    expect(c.accent.red).toBe(light ? '#C81E1E' : '#EF4444');
    expect(settings).toContain(`key: '${skin}'`);
  });
});

it('korzeń ekranu i pasek przycisków używają bg.screen, inaczej zasłaniają tło motywu', () => {
  const dir = path.join(__dirname, '../app');
  const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : e.name.endsWith('.tsx') ? [path.join(d, e.name)] : []));
  const bad = files(dir).flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').filter((l) => /^\s+(safe|footer): \{.*bg\.primary/.test(l)).map((l) => `${path.basename(f)}: ${l.trim()}`));
  expect(bad).toEqual([]);
});
