import { readFileSync } from 'fs';
import { join } from 'path';
// Moduł ładuje serwisy przez import() (tu niedostępny), więc test pilnuje samej reguły w kodzie.
const src = (p: string) => readFileSync(join(__dirname, '../src/services', p), 'utf8');

test('zmiana strefy czasowej planuje od nowa wszystkie przypomnienia, także z tła', () => {
  const s = src('dueReminders.ts');
  const body = s.slice(s.indexOf('export async function syncDueReminders'), s.indexOf('export async function replanAll'));
  expect(body.indexOf('zone !== lastZone')).toBeGreaterThan(0);
  expect(body.indexOf('zone !== lastZone')).toBeLessThan(body.indexOf('day === lastDay')); // przed skrótem „dziś już było”
  expect(body).toContain('await replanAll()');
  expect(src('backgroundRefresh.ts')).toContain('syncDueReminders()');
});
