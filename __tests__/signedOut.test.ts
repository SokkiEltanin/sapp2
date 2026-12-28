import { readdirSync, readFileSync } from 'fs';

const mockStore: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: async (k: string) => mockStore[k] ?? null, setItem: async (k: string, v: string) => { mockStore[k] = v; }, removeItem: async (k: string) => { delete mockStore[k]; } } }));
const fresh = () => { let m: any; jest.isolateModules(() => { m = require('@/services/signedOut'); }); return m; };

test('wylogowanie pamięta się po restarcie, powrót konta je zdejmuje', async () => {
  expect(await fresh().isSignedOut()).toBe(false);
  const a = fresh();
  await a.silenceAfterSignOut();
  expect(await a.isSignedOut()).toBe(true);
  const b = fresh(); // nowe uruchomienie appki, np. odświeżanie w tle
  expect(await b.isSignedOut()).toBe(true);
  await b.resumeAfterSignIn();
  expect(await b.isSignedOut()).toBe(false);
  expect(mockStore).toEqual({});
});

// Nowe przypomnienie bez tego sprawdzenia dalej pokazywałoby treść po wylogowaniu.
test('każdy serwis, który wysyła powiadomienia, pyta o wylogowanie', () => {
  const missing = readdirSync('src/services').filter((f) => f.endsWith('.ts') && f !== 'notifyTests.ts').filter((f) => {
    const t = readFileSync(`src/services/${f}`, 'utf8');
    return /\.(createTriggerNotification|displayNotification)\(/.test(t) && !/isSignedOut\(\)/.test(t);
  });
  expect(missing).toEqual(['taskNudge.ts']); // jego plan liczy moodReminders.loadEvening, a tam jest to sprawdzenie
  expect(readFileSync('src/services/taskNudge.ts', 'utf8')).toContain('loadEvening()');
});
