// Arkusze typów nadwozia (2026-12-12): `node body-sheet.js [typy, np. suv,van]` → assets/car/<typ>-{rest,mask,shade,spec}.webp
// (6×4 klatek 480×240, co 15°, klatka 0 = przód). Modele w models/<typ>/ (poza repo), konfiguracja w bodies.json.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const OUT = path.join(__dirname, '../../assets/car');
const ALL = Object.keys(require('./bodies.json'));
const TYPES = (process.argv[2] || ALL.join(',')).split(',');
const LAYERS = [[1, 'mask', 1.0], [2, 'shade', 0.9], [3, 'rest', 0.85], [4, 'spec', 0.85]];
(async () => {
  const N = 24, COLS = 6, FW = 480, FH = 240;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const t of TYPES) {
    const p = await b.newPage();
    await p.goto(`http://localhost:8123/body.html?m=${t}&w=${FW}&h=${FH}`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.ready || window.err, null, { timeout: 240000 });
    for (const [mode, name, q] of LAYERS) {
      const url = await p.evaluate(async ({ N, COLS, FW, FH, mode, q }) => {
        const sheet = document.createElement('canvas'); sheet.width = COLS * FW; sheet.height = Math.ceil(N / COLS) * FH;
        const ctx = sheet.getContext('2d');
        for (let i = 0; i < N; i++) { const im = new Image(); im.src = window.frame(i * 360 / N, mode); await im.decode(); ctx.drawImage(im, (i % COLS) * FW, Math.floor(i / COLS) * FH); }
        return sheet.toDataURL('image/webp', q);
      }, { N, COLS, FW, FH, mode, q });
      fs.writeFileSync(path.join(OUT, `${t}-${name}.webp`), Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log(t, 'ok');
    await p.close();
  }
  await b.close();
})();
