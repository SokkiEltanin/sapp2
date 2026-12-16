import { agoLabel, syncInfo } from '../src/utils/syncInfo';

const now = new Date(2026, 11, 16, 15, 0).getTime();
const base = { state: 'ok' as const, error: null, pushAt: null, pullAt: null, pending: {}, busy: false };

test('agoLabel', () => {
  expect(agoLabel(null, now)).toBe('jeszcze nigdy');
  expect(agoLabel(now - 20e3, now)).toBe('przed chwilą');
  expect(agoLabel(now - 5 * 60e3, now)).toBe('5 min temu');
  expect(agoLabel(new Date(2026, 11, 16, 9, 5).getTime(), now)).toBe('dziś 9:05');
  expect(agoLabel(new Date(2026, 11, 15, 22, 30).getTime(), now)).toBe('wczoraj 22:30');
  expect(agoLabel(new Date(2026, 11, 2, 8, 0).getTime(), now)).toBe('02.12 8:00');
});

test('syncInfo: czekające zmiany i podsumowanie', () => {
  const i = syncInfo({ ...base, pending: { sync_tasks: 2, sync_vehicles: 1, sync_mood: 0 } }, now, false);
  expect(i.summary).toBe('czeka 3 zmiany');
  expect(i.pending).toBe('3 zmiany');
  expect(i.pendingDesc).toBe('zadania, pojazdy');
  const ok = syncInfo({ ...base, pushAt: now - 120e3 }, now, false);
  expect(ok.summary).toBe('zgrane · 2 min temu');
  expect(ok.pending).toBe('nic');
  const err = syncInfo({ ...base, state: 'error', error: 'permission-denied' }, now, false);
  expect([err.state, err.stateDesc]).toEqual(['błąd', 'permission-denied']);
  expect(syncInfo({ ...base, state: 'off' }, now, false).state).toBe('wstrzymana');
});
