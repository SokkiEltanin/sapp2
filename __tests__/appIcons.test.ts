import { iconsFrom, iconsToSend } from '@/utils/appIcons';
const png = (n: number) => 'data:image/png;base64,' + 'A'.repeat(n);
const day = (...apps: [string, number][]) => ({ apps: apps.map(([p, m]) => ({ p, l: p, m })) }) as any;
test('ikony tylko najczęstszych appek, stała kolejność, limity', () => {
  const icons = { b: png(10), a: png(10), stara: png(10), wielka: png(50_000) };
  const days = { '2026-12-01': day(['stara', 90]), ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [`2026-12-2${d}`, day(['b', 50], ['a', 5], ['wielka', 70], ['bezikony', 80])])) };
  expect(iconsToSend(days, icons).map((x) => x.p)).toEqual(['a', 'b']);
  const many = Object.fromEntries(Array.from({ length: 30 }, (_, k) => [`p${k}`, png(39_000)]));
  const week = Object.fromEntries([0, 1, 2, 3].map((d) => [`2026-12-2${d}`, day(...Array.from({ length: 7 }, (_, k): [string, number] => [`p${d * 7 + k}`, 100 - k]))]));
  expect(iconsToSend(week, many).reduce((s, x) => s + x.i.length, 0)).toBeLessThanOrEqual(500_000);
});
test('z chmury tylko obrazki', () => {
  expect(iconsFrom([{ p: 'a', i: png(4) }, { p: 'b', i: 'https://x' }, null, { i: png(1) }])).toEqual({ a: png(4) });
  expect(iconsFrom(undefined)).toEqual({});
});
