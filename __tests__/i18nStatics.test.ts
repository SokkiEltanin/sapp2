import fs from 'fs';
import path from 'path';

// Importy Text/TextInput/Alert w ekranach idą do src/i18n/rn.tsx. Pole statyczne użyte w appce (np. TextInput.State) musi tam być,
// bo rzutowanie typów ukrywa brak, a wychodzi dopiero na telefonie (2027-01-02: Płatności z banku z otwartą klawiaturą).
const src = path.join(__dirname, '..');
const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));

it('pola statyczne TextInput i Text używane w appce są przekazane z oryginału', () => {
  const rn = fs.readFileSync(path.join(src, 'src/i18n/rn.tsx'), 'utf8');
  const used = new Set([...files(path.join(src, 'src')), ...files(path.join(src, 'app'))].filter((f) => !f.includes(`i18n${path.sep}`))
    .flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/\b(TextInput|Text)\.([A-Z]\w*|\w+\()/g)].map((m) => `${m[1]}.${m[2]}`)));
  expect([...used]).toEqual(['TextInput.State']);
  expect(rn).toContain('{ State: RNTextInput.State }');
});
