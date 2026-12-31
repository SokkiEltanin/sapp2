import { readFileSync } from 'fs';
import { execSync } from 'child_process';
import { join } from 'path';
import { netFetch } from '@/utils/netFetch';

test('zawieszone zapytanie kończy się błędem po limicie', async () => {
  jest.useFakeTimers();
  const was = global.fetch;
  global.fetch = ((_: string, i: RequestInit) => new Promise((__, no) => { i.signal!.addEventListener('abort', () => no(new Error('przerwane'))); })) as never;
  const p = netFetch('https://example.com', {}, 5000);
  const got = expect(p).rejects.toThrow('przerwane');
  jest.advanceTimersByTime(5001);
  await got;
  global.fetch = was; jest.useRealTimers();
});

test('nikt nie woła gołego fetch do sieci', () => {
  const root = join(__dirname, '..');
  const files = execSync("grep -rlE '(^|[^.A-Za-z])fetch\\(' src app --include=*.ts --include=*.tsx", { cwd: root }).toString().trim().split('\n');
  expect(files.sort()).toEqual(['src/services/shareImage.ts', 'src/utils/netFetch.ts']); // shareImage = plik z telefonu
  expect(readFileSync(join(root, 'src/services/dueReminders.ts'), 'utf8')).toContain('getTimezoneOffset');
});
