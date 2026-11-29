const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const N = 24, COLS = 6, FW = 480, FH = 240;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  await p.goto(`http://localhost:8123/index.html?w=${FW}&h=${FH}&dist=1.45&el=16&fov=28&exp=0.95&paint=%231d2631`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 120000 });
  const out = await p.evaluate(async ({ N, COLS, FW, FH }) => {
    const rows = Math.ceil(N / COLS);
    const sheet = document.createElement('canvas'); sheet.width = COLS * FW; sheet.height = rows * FH;
    const ctx = sheet.getContext('2d');
    for (let i = 0; i < N; i++) {
      const url = window.frame(i * 360 / N);
      const im = new Image(); im.src = url; await im.decode();
      ctx.drawImage(im, (i % COLS) * FW, Math.floor(i / COLS) * FH);
    }
    return { webp: sheet.toDataURL('image/webp', 0.82), png: sheet.toDataURL('image/png') };
  }, { N, COLS, FW, FH });
  fs.writeFileSync(require('path').join(__dirname, '../../assets/car/octavia.webp'), Buffer.from(out.webp.split(',')[1], 'base64'));
  await b.close();
})();
