import fs from 'fs';
import path from 'path';

jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } }));
jest.mock('react-native', () => ({ Platform: { OS: 'android', select: (o: any) => o.android ?? o.default }, AppState: { addEventListener: () => ({ remove() {} }) } }));

import { bubblePlace, visibleBox, tourFromPath, TOUR_TABS, TOURS } from '@/utils/tours';
import { DESKTOP_ORDER } from '@/utils/desktopColumns';
import { useOnboardingStore } from '@/store/onboardingStore';

test('każde miejsce z podpowiedzi istnieje na ekranie', () => {
  const root = path.join(__dirname, '..'), found = new Set<string>();
  const walk = (d: string) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (f.name.endsWith('.tsx')) for (const m of fs.readFileSync(p, 'utf8').matchAll(/(?:spot="|spot\(')([\w-]+)/g)) found.add(m[1]); } };
  walk(path.join(root, 'src')); walk(path.join(root, 'app'));
  const used = Object.values(TOURS).flat().map((s) => s.spot);
  expect(used.filter((s) => !found.has(s))).toEqual([]);
  expect(new Set(used).size).toBe(used.length);
  expect([...found].filter((s) => !used.includes(s))).toEqual([]);
});

test('podpowiedzi są na każdej zakładce i krótkie', () => {
  expect([...TOUR_TABS].sort()).toEqual([...DESKTOP_ORDER, 'bank', 'notes', 'replacements', 'subscriptions', 'vehicles', 'work'].sort());
  expect(['/', '/daily', '/work', '/vehicles', '/bank-review', '/settings'].map(tourFromPath)).toEqual(['index', 'daily', 'work', 'vehicles', 'bank', null]);
  for (const tab of TOUR_TABS) {
    expect(TOURS[tab].length).toBeLessThanOrEqual(4);
    for (const s of TOURS[tab]) expect(s.text.length).toBeLessThanOrEqual(105);
  }
});

test('dymek mieści się w oknie i nie zasłania podświetlenia', () => {
  const win = { w: 360, h: 740 };
  for (const [y, h] of [[10, 100], [300, 60], [600, 62], [660, 62]]) {
    const b = { x: 200, y, w: 150, h }, p = bubblePlace(b, win, 160);
    expect(p.left).toBeGreaterThanOrEqual(16);
    expect(p.left + p.width).toBeLessThanOrEqual(win.w - 16);
    expect(p.top).toBeGreaterThanOrEqual(24);
    expect(p.top + 160).toBeLessThanOrEqual(win.h - 24);
    expect(p.top >= y + h || p.top + 160 <= y).toBe(true);
  }
});

test('kafel schowany pod dolnym paskiem: ucięty albo pominięty', () => {
  expect(visibleBox({ y: 100, h: 50 }, 560)).toEqual({ y: 100, h: 50 });
  expect(visibleBox({ y: 300, h: 400 }, 560)).toEqual({ y: 300, h: 260 });
  expect(visibleBox({ y: 570, h: 48 }, 560)).toBeNull();
});

test('nowa osoba dostaje podpowiedzi, istniejąca instalacja nie', () => {
  const st = useOnboardingStore.getState();
  st.finish();
  expect(useOnboardingStore.getState()).toMatchObject({ done: true, tours: [] });
  st.finish(true);
  expect(useOnboardingStore.getState().tours).toEqual(TOUR_TABS);
});
