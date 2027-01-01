import fs from 'fs';
import path from 'path';
import { keepAlive, START_MS } from '@/utils/errorLog';

// Czarny ekran w Produktach (2027-01-01): błąd w liczeniu odłożonym licznikiem czasu zamykał całą appkę. Trzy zabezpieczenia muszą zostać.
const APP = path.join(__dirname, '../app');
const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? files(path.join(d, x.name)) : /\.tsx$/.test(x.name) ? [path.join(d, x.name)] : []));

test('każdy ekran ma własną granicę błędu, więc psuje się tylko on', () => {
  const bad = files(APP).filter((f) => !/native-intent/.test(f)).filter((f) => { const s = fs.readFileSync(f, 'utf8'); return !/export \{ ErrorBoundary \} from '@\/components\/ScreenError'/.test(s) && !/\(tabs\)\/_layout/.test(f.replace(/\\/g, '/')); });
  expect(bad.map((f) => path.relative(APP, f))).toEqual([]);
});

test('błąd poza rysowaniem nie zamyka appki, chyba że psuje się sam start', () => {
  expect(keepAlive(true, START_MS + 1)).toBe(true);
  expect(keepAlive(true, 3000)).toBe(false); // zepsuta paczka: expo-updates ma wrócić do poprzedniej
  expect(keepAlive(false, START_MS + 1)).toBe(false); // zwykły wyjątek idzie jak dotąd
});
