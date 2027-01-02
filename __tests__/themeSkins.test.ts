import fs from 'fs';
import path from 'path';
import { SKIN_TONES } from '@/theme/skins';
import { tinted } from '@/theme/colors';

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const settings = fs.readFileSync(path.join(__dirname, '../src/components/settings/settingsSections.tsx'), 'utf8');

// `theme/mode` jest w testach atrapą (jest.config.js), więc lista idzie z odcieni; typ `Record<Skin, …>` pilnuje zgodności.
const SKINS = Object.keys(SKIN_TONES) as (keyof typeof SKIN_TONES)[];

describe.each(SKINS)('motyw %s', (skin) => {
  const t = SKIN_TONES[skin], c = tinted(t);
  it('napisy mają kontrast 4,5:1 na każdym tle', () => {
    const grounds = [t.bg, t.card, t.in, t.in2];
    const bad = [...grounds.flatMap((b) => [t.txt, t.sec, t.mut, t.hi, c.accent.redTxt, c.accent.green, c.accent.orange].map((f) => [f, b, contrast(f, b)] as const)),
      [c.text.inverse, t.txt, contrast(c.text.inverse, t.txt)] as const].filter((x) => x[2] < 4.5);
    expect(bad).toEqual([]);
  });
  it('ekran przezroczysty, kolory znaczące z ciemnego, wybór w Ustawieniach', () => {
    expect(c.bg.screen).toBe('transparent');
    expect(c.accent.red).toBe('#EF4444');
    expect(settings).toContain(`key: '${skin}'`);
  });
});

it('korzeń ekranu i pasek przycisków używają bg.screen, inaczej zasłaniają tło motywu', () => {
  const dir = path.join(__dirname, '../app');
  const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : e.name.endsWith('.tsx') ? [path.join(d, e.name)] : []));
  const bad = files(dir).flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').filter((l) => /^\s+(safe|footer): \{.*bg\.primary/.test(l)).map((l) => `${path.basename(f)}: ${l.trim()}`));
  expect(bad).toEqual([]);
});
