import { execSync } from 'child_process';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { patch } = require('../plugins/withFreshIntent');

// Prawdziwy szablon MainActivity z zainstalowanego Expo — nowa wersja z innym układem ma tu paść, nie dopiero w buildzie.
const src = execSync("tar xzOf node_modules/expo/template.tgz --wildcards '*MainActivity.kt'").toString();
test('intent czyszczony przed super.onCreate, najnowszy zapamiętany, raz', () => {
  const out: string = patch(src);
  expect(out.indexOf('LAUNCHED_FROM_HISTORY')).toBeLessThan(out.indexOf('super.onCreate('));
  expect(out.indexOf('LAUNCHED_FROM_HISTORY')).toBeGreaterThan(out.indexOf('override fun onCreate'));
  expect(out).toMatch(/onNewIntent\(intent: Intent\) \{\s+setIntent\(intent\)\s+super\.onNewIntent/);
  expect(out.match(/^import android\.content\.Intent$/gm)).toHaveLength(1);
  expect(patch(out)).toBe(out);
});
test('nieznany układ = błąd, nie cicha dziura', () => expect(() => patch('package a\nclass X')).toThrow());
