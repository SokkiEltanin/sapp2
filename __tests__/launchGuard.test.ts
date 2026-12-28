const mockMem = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => mockMem.get(k) ?? null),
  setItem: jest.fn(async (k: string, v: string) => { mockMem.set(k, v); }),
  removeItem: jest.fn(async (k: string) => { mockMem.delete(k); }),
}));
// Każdy `start()` = nowy start JS: pamięć modułu znika, zapis zostaje.
const start = (): typeof import('@/services/launchGuard') => { let m: any; jest.isolateModules(() => { m = require('@/services/launchGuard'); }); return m; };
const task = (id: string, press?: string) => ({ notification: { id: `t-${id}`, data: { route: 'tasks', taskId: id } }, ...(press ? { pressAction: { id: press } } : {}) });
const no = async () => false, yes = async () => true;
beforeEach(() => mockMem.clear());

test('po aktualizacji stary link i stare powiadomienie nic nie otwierają', async () => {
  const a = start();
  expect(await a.startLink('/tasks?task=1', no)).toBe('/tasks?task=1');
  expect(await a.staleLaunch(task('1', 'default'))).toBe(false);
  await a.markReload();
  const b = start();
  expect(await b.startLink('/tasks?task=1', no)).toBe('/');
  expect(await b.staleLaunch(task('1'))).toBe(true);
  const c = start(); // następny zwykły start
  expect(await c.startLink('/tasks?task=1', no)).toBe('/tasks?task=1');
});
test('stary znacznik (przeładowanie się nie udało) nie blokuje', async () => {
  mockMem.set('cache-reload', String(Date.now() - 10 * 60_000));
  expect(await start().startLink('/note?id=1', no)).toBe('/note?id=1');
});
test('to samo powiadomienie z intentu drugi raz jest stare, nowe stuknięcie i alarm nie', async () => {
  expect(await start().staleLaunch(task('1', 'default'))).toBe(false);
  expect(await start().staleLaunch(task('1'))).toBe(true);
  expect(await start().staleLaunch(task('1', 'default'))).toBe(false);
  expect(await start().staleLaunch(task('2'))).toBe(false);
  const alarm = { notification: { id: 'a', data: { route: 'alert-test' } } };
  expect(await start().staleLaunch(alarm)).toBe(false);
  expect(await start().staleLaunch(alarm)).toBe(false);
});
test('widget: zrobione zadanie → sama lista', async () => {
  expect(await start().startLink('/tasks?task=a%20b', yes)).toBe('/tasks');
  expect(await start().startLink('/tasks', yes)).toBe('/tasks');
  expect(await start().startLink('/?weather=1', yes)).toBe('/?weather=1');
});
