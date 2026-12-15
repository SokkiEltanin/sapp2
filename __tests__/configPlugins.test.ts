import fs from 'fs';
import path from 'path';

// Pluginy Expo to JS z kodem natywnym w template stringach — backtick w komentarzu Kotlina
// (2026-12-15) psuł cały plik i build APK/web padał. Każdy plugin musi się dać załadować.
describe('pluginy konfiguracji', () => {
  const dir = path.join(__dirname, '..', 'plugins');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    it(`${f} się ładuje`, () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require(path.join(dir, f));
      expect(typeof (mod.default ?? mod)).toBe('function');
    });
  }
});
