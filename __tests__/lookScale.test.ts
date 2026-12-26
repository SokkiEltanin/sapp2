import { execSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { weekLabel } from '@/utils/weekLabel';

// Skala pisma (2026-12-26): wcześniej 33 rozmiary, różnice po pół punktu. Nowy tekst = najbliższy z listy.
// Od 2026-12-27 najmniejszy tekst to 11 (user: „popraw drobny tekst”); 10 tylko w ciasnych kratkach kalendarza i widżetach.
const SCALE = new Set([11, 12, 13, 14, 15, 18, 20, 24, 30, 34, 38, 40, 46]);
const SKIP = /i18n\/|health-debug|src\/widgets?\//;
const TEN_OK = /CalChipText|MonthViewModal|WeekStrip|WidgetAppearance|notify-test|alert-test/;
const root = join(__dirname, '..');

test('rozmiary pisma tylko ze skali', () => {
  const files = execSync("git ls-files -co --exclude-standard src app", { cwd: root }).toString().split('\n').filter((f) => /\.tsx?$/.test(f) && !SKIP.test(f));
  const bad: string[] = [];
  for (const f of files) {
    let src = '';
    try { src = readFileSync(join(root, f), 'utf8'); } catch { continue; }
    for (const m of src.matchAll(/\bfontSize: ?(\d+(?:\.\d+)?)(?=\s*[,}\n])/g)) if (!SCALE.has(Number(m[1])) && !(m[1] === '10' && TEN_OK.test(f))) bad.push(`${f}: ${m[1]}`);
  }
  expect(bad).toEqual([]);
});

test('podpis tygodnia', () => {
  const d = (s: string) => new Date(`${s}T12:00:00`);
  expect(weekLabel(0, d('2026-12-21'), d('2026-12-27'))).toBe('Ten tydzień');
  expect(weekLabel(1, d('2026-12-28'), d('2027-01-03'))).toBe('Następny tydzień');
  expect(weekLabel(2, d('2027-01-04'), d('2027-01-10'))).toBe('4–10 sty');
  expect(weekLabel(-4, d('2026-11-23'), d('2026-11-29'))).toBe('23–29 lis');
  expect(weekLabel(-8, d('2026-10-26'), d('2026-11-01'))).toBe('26 paź – 1 lis');
});
