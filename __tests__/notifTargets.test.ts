import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

// Każde powiadomienie prowadzi tam, gdzie notifRoute umie trafić (2026-12-31: „Jak się spało?” otwierało formularz bólu).
const dir = join(__dirname, '../src/services');
const router = readFileSync(join(dir, 'notifRoute.ts'), 'utf8');

test('każdy `route` z powiadomień ma obsługę w notifRoute', () => {
  const used = new Set<string>();
  for (const f of readdirSync(dir)) if (f.endsWith('.ts') && f !== 'notifyTests.ts') for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/route: '([\w-]+)'/g)) used.add(m[1]);
  expect(used.size).toBeGreaterThan(5);
  for (const r of used) expect(router).toContain(`case '${r}':`);
});

test('„Jak się spało?” otwiera formularz humoru, w którym jest sen', () => {
  expect(router).toMatch(/case 'daily': openTab\('\/daily', \{ mood:/);
});
