// Paragon ze zdjęcia (2026-12-28, user: „buduj czytanie paragonów”). Kod w plugins/ocr/*.java (czysta Java, bez szablonów w JS):
//  • ReceiptOcr — rdzeń bez Androida, mierzony na komputerze (scripts/ocr-test);
//  • OcrService — osobny proces :ocr, żeby brak pamięci nie zabił appki;
//  • ReceiptOcrModule — aparat, galeria i wywołanie usługi. JS: src/services/receiptPhoto.ts.
// Modele PaddleOCR PP-OCRv6 small (Apache 2.0, 31 MB) nie leżą w repo: prebuild pobiera je i sprawdza sumę kontrolną.
// Zmiana czegokolwiek w plugins/ocr = nowy APK (fingerprint.config.js dolicza ten folder).
const { withAndroidManifest, withDangerousMod, withMainApplication, withAppBuildGradle, withGradleProperties, AndroidConfig } = require('@expo/config-plugins');
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ORT = 'com.microsoft.onnxruntime:onnxruntime-android:1.22.0'; // 1.29 jest prawie 2× większa, czyta tak samo
const MODELS = [
  { as: 'det.onnx', name: 'PP-OCRv6_det_small.onnx', kind: 'det', sha: '090f04abcd9d9a7498bc4ebf677e4cb9bdce1fe4197ddb7e529f1ef44e1ff94f' },
  { as: 'rec.onnx', name: 'PP-OCRv6_rec_small.onnx', kind: 'rec', sha: '6f327246b50388f3c176ae304bd95767ea6dc0c9ae92153ef8cbe210b3c14884' },
];
// Paczka z PyPI ma w środku oba pliki; drugie źródło to repozytorium autorów.
const WHEEL = 'https://files.pythonhosted.org/packages/95/6b/9867b4316ef83931a631470c9a79145a4f1206866085363b012b7bf58c75/rapidocr-3.10.1-py3-none-any.whl';
const DIRECT = (m) => `https://www.modelscope.cn/models/RapidAI/RapidOCR/resolve/v3.10.0/onnx/PP-OCRv6/${m.kind}/${m.name}`;

const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const good = (file, m) => fs.existsSync(file) && sha(file) === m.sha;
const curl = (url, out) => execFileSync('curl', ['-sSfL', '--retry', '3', '--max-time', '300', '-o', out, url], { stdio: ['ignore', 'ignore', 'inherit'] });

function fetchModels(cacheDir) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const missing = () => MODELS.filter((m) => !good(path.join(cacheDir, m.name), m));
  if (missing().length) {
    const whl = path.join(os.tmpdir(), `sapp2-ocr-${process.pid}.whl`);
    try {
      curl(WHEEL, whl);
      for (const m of missing()) fs.writeFileSync(path.join(cacheDir, m.name), execFileSync('unzip', ['-p', whl, `rapidocr/models/${m.name}`], { maxBuffer: 1 << 26 }));
    } catch (e) { console.warn('withReceiptOcr: PyPI nie działa, próbuję drugiego źródła:', e.message); }
    fs.rmSync(whl, { force: true });
  }
  for (const m of missing()) curl(DIRECT(m), path.join(cacheDir, m.name));
  const bad = missing();
  if (bad.length) throw new Error(`withReceiptOcr: zła suma kontrolna albo brak modelu: ${bad.map((m) => m.name).join(', ')}`);
}

function withSources(config) {
  return withDangerousMod(config, ['android', async (cfg) => {
    const pkg = (cfg.android && cfg.android.package) || 'com.sokki.sapp2';
    const main = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main');
    const src = path.join(__dirname, 'ocr'), java = path.join(main, 'java', ...pkg.split('.')), assets = path.join(main, 'assets', 'ocr');
    fs.mkdirSync(java, { recursive: true });
    fs.mkdirSync(assets, { recursive: true });
    for (const f of fs.readdirSync(src).filter((x) => x.endsWith('.java'))) {
      fs.writeFileSync(path.join(java, f), fs.readFileSync(path.join(src, f), 'utf8').replace(/^package .*;$/m, `package ${pkg};`), 'utf8');
    }
    const cache = process.env.SAPP2_OCR_MODELS || path.join(cfg.modRequest.projectRoot, 'node_modules', '.cache', 'sapp2-ocr');
    fetchModels(cache);
    fs.copyFileSync(path.join(src, 'NOTICE.txt'), path.join(assets, 'NOTICE.txt'));
    for (const m of MODELS) fs.copyFileSync(path.join(cache, m.name), path.join(assets, m.as));
    return cfg;
  }]);
}

const GRADLE = `
// plugins/withReceiptOcr.js: model czytany prosto z APK, biblioteka tylko dla telefonów 64-bitowych
android {
    androidResources { noCompress.add("onnx") }
    packagingOptions { jniLibs { excludes += ["lib/armeabi-v7a/libonnxruntime*.so"] } }
}
`;
function withGradle(config) {
  return withAppBuildGradle(config, (cfg) => {
    let s = cfg.modResults.contents;
    if (!s.includes('onnxruntime-android')) s = s.replace(/dependencies\s*\{/, `dependencies {\n    implementation("${ORT}")`);
    if (!s.includes('withReceiptOcr.js')) s += GRADLE;
    cfg.modResults.contents = s;
    return cfg;
  });
}

/** Bez x86 i x86_64 (tylko emulatory): APK chudnie o 38 MB, czyli tyle, ile prawie dokłada czytanie zdjęć. */
function withArchitectures(config) {
  return withGradleProperties(config, (cfg) => {
    cfg.modResults = cfg.modResults.filter((p) => !(p.type === 'property' && p.key === 'reactNativeArchitectures'));
    cfg.modResults.push({ type: 'property', key: 'reactNativeArchitectures', value: 'armeabi-v7a,arm64-v8a' });
    return cfg;
  });
}

function withManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.service = (app.service || []).filter((x) => !(x.$ && x.$['android:name'] === '.OcrService'));
    app.service.push({ $: { 'android:name': '.OcrService', 'android:exported': 'false', 'android:process': ':ocr' } });
    return cfg;
  });
}

function patchApplication(src) {
  let out = src;
  if (!out.includes('OcrService.inOcrProcess()')) {
    out = out.replace(/(override fun onCreate\(\) \{\s*\n\s*super\.onCreate\(\)\n)/, '$1    if (OcrService.inOcrProcess()) return // plugins/withReceiptOcr.js: proces czytania zdjęć bez React Native\n');
    if (!out.includes('OcrService.inOcrProcess()')) throw new Error('withReceiptOcr: MainApplication ma inny układ niż oczekiwany');
  }
  return mergeContents({
    tag: 'sapp2-receipt-ocr-package',
    src: out,
    newSrc: '              add(ReceiptOcrPackage())',
    anchor: /\/\/\s*add\(MyReactNativePackage\(\)\)/,
    offset: 1,
    comment: '              //',
  }).contents;
}

module.exports = function withReceiptOcr(config) {
  config = withSources(config);
  config = withGradle(config);
  config = withArchitectures(config);
  config = withManifest(config);
  return withMainApplication(config, (cfg) => { cfg.modResults.contents = patchApplication(cfg.modResults.contents); return cfg; });
};
module.exports.patchApplication = patchApplication;
