import fs from 'fs';
import path from 'path';
import { askNotifPermission } from '@/services/notifPermission';

// notifee pamięta jednego pytającego o zgodę: równoległe pytania poza ostatnim nigdy nie dostają odpowiedzi.
function fakeNotifee(status: number) {
  let last: ((v: unknown) => void) | null = null;
  const st = { status, asked: 0 };
  const api = {
    getNotificationSettings: async () => ({ authorizationStatus: st.status }),
    requestPermission: () => { st.asked += 1; return new Promise((ok) => { last = ok; }); },
  };
  return { api: api as never, st, answer: (v: number) => { st.status = v; last?.({ authorizationStatus: v }); } };
}
const tick = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

it('zgoda już jest: nikt nie pyta i nikt nie czeka', async () => {
  const f = fakeNotifee(1);
  const r = await Promise.all([1, 2, 3, 4].map(() => askNotifPermission(f.api)));
  expect(r.map((x) => x.authorizationStatus)).toEqual([1, 1, 1, 1]);
  expect(f.st.asked).toBe(0);
});

it('bez zgody: jedno okienko, odpowiedź dostają wszyscy', async () => {
  const f = fakeNotifee(0);
  const all = Promise.all([1, 2, 3, 4].map(() => askNotifPermission(f.api)));
  await tick();
  f.answer(1);
  expect((await all).map((x) => x.authorizationStatus)).toEqual([1, 1, 1, 1]);
  expect(f.st.asked).toBe(1);
});

it('zgubiona odpowiedź nie blokuje na zawsze', async () => {
  jest.useFakeTimers();
  const f = fakeNotifee(0);
  const p = askNotifPermission(f.api);
  await tick();
  jest.advanceTimersByTime(60_000);
  await expect(p).resolves.toEqual({ authorizationStatus: 0 });
  jest.useRealTimers();
});

it('o zgodę notifee pyta tylko wspólna funkcja', () => {
  const root = path.join(__dirname, '..');
  const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
  const bad = [...files(path.join(root, 'src')), ...files(path.join(root, 'app'))]
    .filter((f) => !/notifPermission\.ts$|healthConnectService\.ts$/.test(f) && /\.requestPermission\(/.test(fs.readFileSync(f, 'utf8')));
  expect(bad.map((f) => path.relative(root, f))).toEqual([]);
});
