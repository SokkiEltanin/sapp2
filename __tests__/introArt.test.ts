import { INTRO_MS, INTRO_PREFS, coverCells, inLogo, introKind, logoCells } from '@/utils/introArt';
import fs from 'fs';
import path from 'path';

it('„z motywem” dobiera animację do motywu, własny wybór wygrywa', () => {
  expect([introKind('theme', null), introKind('theme', 'galaxy'), introKind('theme', 'candy'), introKind('theme', 'kitty'), introKind('theme', 'clouds')]).toEqual(['bars', 'stars', 'pet', 'pet', 'pet']);
  for (const p of INTRO_PREFS) if (p !== 'theme') expect(introKind(p, 'candy')).toBe(p);
  expect(introKind('cokolwiek' as never, null)).toBe('bars'); // wartość z nowszej wersji w kopii
});

it('żadna animacja nie zatrzymuje appki dłużej niż półtorej sekundy', () => {
  for (const ms of Object.values(INTRO_MS)) expect(ms).toBeLessThanOrEqual(1500);
});

it('kształt „S” zgadza się ze znakiem (te same pasy i zaokrąglenia)', () => {
  const logo = fs.readFileSync(path.join(__dirname, '../src/ui/Logo.tsx'), 'utf8');
  for (const d of ['M298 414 A136 136 0 0 1 434 278 H590', 'M298 442 H590 A136 136 0 0 1 726 578', 'M298 744 A136 136 0 0 1 434 608 H726']) expect(logo).toContain(d);
  expect([inLogo(512, 340), inLogo(512, 500), inLogo(512, 700)]).toEqual([true, true, true]);
  expect([inLogo(302, 282), inLogo(722, 282), inLogo(302, 574), inLogo(722, 446), inLogo(302, 612), inLogo(722, 740), inLogo(512, 428)]).toEqual([false, false, false, false, false, false, false]);
  expect([inLogo(302, 410), inLogo(302, 446), inLogo(722, 574), inLogo(302, 740), inLogo(722, 612)]).toEqual([true, true, true, true, true]);
  expect(logoCells(36).length).toBeGreaterThan(90);
});

it('piksele zakrywają cały ekran i każda grupa coś zdejmuje', () => {
  let n = 0;
  const cells = coverCells(411, 914, 46, 12, () => (n = (n * 16.7 + 0.31) % 1));
  expect(Math.max(...cells.map((c) => c.x)) + 46).toBeGreaterThanOrEqual(411);
  expect(Math.max(...cells.map((c) => c.y)) + 46).toBeGreaterThanOrEqual(914);
  expect(new Set(cells.map((c) => c.group)).size).toBeGreaterThanOrEqual(11);
});
