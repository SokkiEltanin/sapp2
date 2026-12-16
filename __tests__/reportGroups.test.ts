import { formatReportGroups, groupReports, normalizeMsg } from '../src/utils/reportGroups';

test('normalizeMsg ujednolica liczby i identyfikatory', () => {
  expect(normalizeMsg('Timeout after 8000 ms (id 3f9a1c2b7d)')).toBe(normalizeMsg('Timeout after 12000 ms (id aa01bb22cc)'));
  expect(normalizeMsg('fetch https://x.y/a?b=1 failed')).toBe('fetch <url> failed');
});

test('groupReports: ten sam błąd u dwóch osób = jedna grupa, najpierw najszerszy', () => {
  const g = groupReports([
    { uid: 'a', where: 'sync', msg: 'quota 12 exceeded', t: 1, build: '40', platform: 'android' },
    { uid: 'b', where: 'sync', msg: 'quota 15 exceeded', t: 5, build: '41', platform: 'android', n: 3 },
    { uid: 'a', where: 'bank', msg: 'parse', t: 3 },
    { uid: 'a', where: 'bank', msg: 'parse', t: 4 },
  ]);
  expect(g).toHaveLength(2);
  expect(g[0]).toMatchObject({ where: 'sync', count: 4, users: 2, builds: ['41', '40'], first: 1, last: 5, msg: 'quota 15 exceeded' });
  expect(g[1]).toMatchObject({ where: 'bank', count: 2, users: 1 });
  const txt = formatReportGroups(g, 4, 'Sapp');
  expect(txt).toContain('#1 [sync] ×4 · 2 os. · build 41, 40');
});
