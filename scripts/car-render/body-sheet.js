// Arkusze typów nadwozia (2026-12-12): `node body-sheet.js [typy, np. suv,van]` → assets/car/<typ>-{rest,mask,shade,spec}.webp
//   + <typ>-wheel.webp (felgi; warianty kolorów robi wheels.py) i <typ>-light-{front,rear,left,right}.webp (z poświatą).
//   Drugi argument = tylko wybrane warstwy, np. `node body-sheet.js suv wheel,light-front`.
// (6×4 klatek 480×240, co 15°, klatka 0 = przód). Modele w models/<typ>/ (poza repo), konfiguracja w bodies.json.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const OUT = path.join(__dirname, '../../assets/car');
const ALL = Object.keys(require('./bodies.json'));
const TYPES = (process.argv[2] || ALL.join(',')).split(',');
const LAYERS = [[1, 'mask', 1.0], [2, 'shade', 0.9], [3, 'rest', 0.85], [4, 'spec', 0.85], [5, 'wheel', 0.9]]
  .concat(['front', 'rear', 'left', 'right'].map((n) => [6, `light-${n}`, 0.9, { light: n, bloom: n === 'front' ? 7 : 6 }]))
  .filter(([, n]) => !process.argv[3] || process.argv[3].split(',').includes(n));
(async () => {
  const N = 24, COLS = 6, FW = 480, FH = 240;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const CFGS = require('./bodies.json');
  for (const t of TYPES) {
    // bez felg / świateł w konfiguracji (rower, skuter…) — tych warstw nie ma (CarSpin je pomija)
    const cf = CFGS[t]; const has = (n) => (n === 'wheel' ? !!cf.rims : n.startsWith('light-') ? !!cf.lights && !(cf.lights.noBlink && /left|right/.test(n)) : true);
    const p = await b.newPage();
    await p.goto(`http://localhost:8123/body.html?m=${t}&w=${FW}&h=${FH}`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.ready || window.err, null, { timeout: 240000 });
    for (const [mode, name, q, opt = {}] of LAYERS.filter(([, n]) => has(n))) {
      const url = await p.evaluate(async ({ N, COLS, FW, FH, mode, q, opt }) => {
        const sheet = document.createElement('canvas'); sheet.width = COLS * FW; sheet.height = Math.ceil(N / COLS) * FH;
        const ctx = sheet.getContext('2d');
        for (let i = 0; i < N; i++) {
          const im = new Image(); im.src = window.frame(i * 360 / N, mode, opt); await im.decode();
          const x = (i % COLS) * FW, y = Math.floor(i / COLS) * FH;
          ctx.save(); ctx.beginPath(); ctx.rect(x, y, FW, FH); ctx.clip();
          if (opt.bloom) { ctx.filter = `blur(${opt.bloom}px)`; ctx.drawImage(im, x, y); ctx.drawImage(im, x, y); ctx.filter = 'none'; }
          ctx.drawImage(im, x, y); ctx.restore();
        }
        return sheet.toDataURL('image/webp', q);
      }, { N, COLS, FW, FH, mode, q, opt });
      fs.writeFileSync(path.join(OUT, `${t}-${name}.webp`), Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log(t, 'ok');
    await p.close();
  }
  await b.close();
})();
