import { readFileSync, readdirSync } from 'fs';
const { patchApplication } = require('../plugins/withReceiptOcr');

const APP = `class MainApplication : Application(), ReactApplication {
          PackageList(this).packages.apply {
              // add(MyReactNativePackage())
            }
  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
  }
}
`;
test('proces :ocr nie uruchamia React Native, moduł dopisany raz', () => {
  const out: string = patchApplication(APP);
  expect(out.indexOf('OcrService.inOcrProcess()')).toBeGreaterThan(out.indexOf('super.onCreate()'));
  expect(out.indexOf('OcrService.inOcrProcess()')).toBeLessThan(out.indexOf('loadReactNative(this)'));
  expect(patchApplication(out).match(/add\(ReceiptOcrPackage\(\)\)/g)).toHaveLength(1);
  expect(() => patchApplication('class X {}')).toThrow();
});
test('tabela znaków modelu ma tyle numerów, ile znaków', () => {
  const src = readFileSync('plugins/ocr/ReceiptOcr.java', 'utf8');
  const chars = JSON.parse(src.match(/CHARS = (".*");/)![1]) as string;
  const runs = src.match(/CLASSES = classes\(([^)]*)\)/)![1].split(',').map(Number);
  let n = 0;
  for (let i = 0; i < runs.length; i += 2) n += runs[i + 1] - runs[i] + 1;
  expect(chars).toHaveLength(n);
  for (const c of 'ąćęłńóśźżĄĆĘŁŃÓŚŹŻ0123456789,.-*:×%') expect(chars).toContain(c);
});
test('rdzeń bez klas Androida, folder liczony do fingerprintu, app.json podpięty', () => {
  expect(readFileSync('plugins/ocr/ReceiptOcr.java', 'utf8')).not.toMatch(/import (android|com\.facebook)/);
  expect(require('../fingerprint.config').extraSources[0].filePath).toBe('plugins/ocr');
  expect(require('../app.json').expo.plugins).toContain('./plugins/withReceiptOcr.js');
  expect(readFileSync('plugins/withReceiptOcr.js', 'utf8')).toContain("value: 'armeabi-v7a,arm64-v8a'");
  expect(readdirSync('plugins/ocr').filter((f) => /\.(onnx|jpe?g|png)$/i.test(f))).toEqual([]);
});
