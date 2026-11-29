// Trzy arkusze (6×4 klatek po 480×240, co 15°): MASK (kształt lakieru), SHADE (cieniowanie), REST (reszta auta).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../assets/car');
(async () => {
  const N = 24, COLS = 6, FW = 480, FH = 240;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  await p.goto(`http://localhost:8123/index.html?w=${FW}&h=${FH}&scale=0.6&gamma=1.3&gain=1`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 120000 });
  for (const [mode, name, q] of [[1, 'mask', 1.0], [2, 'shade', 0.9], [3, 'rest', 0.85]]) {
    const url = await p.evaluate(async ({ N, COLS, FW, FH, mode, q }) => {
      const sheet = document.createElement('canvas'); sheet.width = COLS * FW; sheet.height = Math.ceil(N / COLS) * FH;
      const ctx = sheet.getContext('2d');
      for (let i = 0; i < N; i++) {
        const im = new Image(); im.src = window.frame(i * 360 / N, mode); await im.decode();
        ctx.drawImage(im, (i % COLS) * FW, Math.floor(i / COLS) * FH);
      }
      return sheet.toDataURL('image/webp', q);
    }, { N, COLS, FW, FH, mode, q });
    fs.writeFileSync(path.join(OUT, `octavia-${name}.webp`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await b.close();
})();
