// Klatki ludzika + mapy stukania → assets/body/*.webp, src/data/bodyHit.json (README.md).
// `node sheet.js [widoki, np. body-f,head]` — domyślnie wszystkie. Wymaga `node serve.js &`.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const OUT = path.join(__dirname, '../../assets/body'); fs.mkdirSync(OUT, { recursive: true });
const N = 16, COLS = 4;
// [nazwa pliku, płeć ('h' = osobna strona head.html ze skanem głowy), widok, klatki, kratka mapy w px]
const JOBS = [
  ['body-f', 'f', 'body', N, 3], ['body-m', 'm', 'body', N, 3],
  ['torso-f', 'f', 'torso', N, 3], ['torso-m', 'm', 'torso', N, 3],
  ['organs-f', 'f', 'organs', N, 3], ['organs-m', 'm', 'organs', N, 3],
  ['organsBody-f', 'f', 'organsBody', N, 3], ['organsBody-m', 'm', 'organsBody', N, 3],
  ['muscles-f', 'f', 'muscles', N, 3], ['muscles-m', 'm', 'muscles', N, 3],
  ['musclesTorso-f', 'f', 'musclesTorso', N, 3], ['musclesTorso-m', 'm', 'musclesTorso', N, 3],
  ['head', 'h', 'head', N, 4], ['armL', 'f', 'armL', N, 3], ['armR', 'f', 'armR', N, 3],
  ['legL', 'f', 'legL', N, 3], ['legR', 'f', 'legR', N, 3], ['handL', 'f', 'handL', N, 4], ['handR', 'f', 'handR', N, 4],
  ['teethU', 'f', 'teethU', 1, 4], ['teethL', 'f', 'teethL', 1, 4],
];
const ONLY = process.argv[2] ? process.argv[2].split(',') : null;
const HIT = path.join(__dirname, '../../src/data/bodyHit.json');
(async () => {
  const hit = fs.existsSync(HIT) ? JSON.parse(fs.readFileSync(HIT, 'utf8')) : {};
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const sex of ['f', 'm', 'h']) {
    const jobs = JOBS.filter((j) => j[1] === sex && (!ONLY || ONLY.includes(j[0])));
    if (!jobs.length) continue;
    const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
    await p.goto(sex === 'h' ? 'http://localhost:8124/head.html' : `http://localhost:8124/render.html?sex=${sex}`); await p.waitForFunction(() => window.ready, null, { timeout: 180000 });
    for (const [file, , view, n, cell] of jobs) {
      const res = await p.evaluate(async ({ view, n, cell, COLS }) => {
        const load = async (u) => { const im = new Image(); im.src = u; await im.decode(); return im; };
        const views = window.views; const key = view.startsWith('teeth') ? 'teeth' : view.startsWith('muscles') ? 'muscles' : view.replace(/[LR]$/, '');
        const parts = views[key] ?? views[view];
        let sheet = null, sctx = null, W = 0, Hh = 0; const frames = [];
        for (let i = 0; i < n; i++) {
          const deg = (i * 360) / n;
          const shadedIm = await load(window.shot(view, deg, 'shaded'));
          const idIm = await load(window.shot(view, deg, 'id'));
          W = shadedIm.width; Hh = shadedIm.height;
          if (!sheet) { sheet = document.createElement('canvas'); sheet.width = W * Math.min(COLS, n); sheet.height = Hh * Math.ceil(n / COLS); sctx = sheet.getContext('2d'); }
          const c1 = document.createElement('canvas'); c1.width = W; c1.height = Hh; const x1 = c1.getContext('2d'); x1.drawImage(shadedIm, 0, 0);
          const c2 = document.createElement('canvas'); c2.width = W; c2.height = Hh; const x2 = c2.getContext('2d'); x2.drawImage(idIm, 0, 0);
          const sd = x1.getImageData(0, 0, W, Hh), idd = x2.getImageData(0, 0, W, Hh).data;
          const idAt = (x, y) => { const k = (y * W + x) * 4; return idd[k + 3] > 200 && (key === 'teeth' || idd[k + 1] > 200) ? idd[k] : 0; };
          // kontury między częściami wpieczone w obraz (widać, gdzie stuknąć)
          for (let y = 1; y < Hh - 1; y++) for (let x = 1; x < W - 1; x++) {
            const a = idAt(x, y); if (!a) continue;
            // mięśnie: szersze bruzdy (2 px) między grupami
            const nb = [idAt(x + 1, y), idAt(x, y + 1), idAt(x - 1, y), idAt(x, y - 1)];
            if (key === 'muscles' && x > 1 && y > 1 && x < W - 2 && y < Hh - 2) nb.push(idAt(x + 2, y), idAt(x, y + 2), idAt(x - 2, y), idAt(x, y - 2));
            if (nb.some((q) => q && q !== a)) { const k = (y * W + x) * 4; for (let c = 0; c < 3; c++) sd.data[k + c] *= key === 'muscles' ? 0.5 : 0.6; }
          }
          x1.putImageData(sd, 0, 0);
          sctx.drawImage(c1, (i % COLS) * W, Math.floor(i / COLS) * Hh);
          // mapa: kratka cell×cell, większość głosów; RLE wiersza: litera części (a = 1.) / "." tło + długość
          const gw = Math.ceil(W / cell), gh = Math.ceil(Hh / cell);
          const AL = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
          const rows = [];
          for (let gy = 0; gy < gh; gy++) {
            let row = '', prev = null, len = 0;
            for (let gx = 0; gx < gw; gx++) {
              const cnt = {};
              for (let yy = gy * cell; yy < Math.min(Hh, gy * cell + cell); yy++) for (let xx = gx * cell; xx < Math.min(W, gx * cell + cell); xx++) { const v = idAt(xx, yy); cnt[v] = (cnt[v] || 0) + 1; }
              let best = 0, bn = -1; for (const [k2, c2] of Object.entries(cnt)) if (c2 > bn) { bn = c2; best = +k2; }
              const ch = best ? AL[best - 1] : '.';
              if (ch === prev) len++; else { if (prev) row += prev + (len > 1 ? len : ''); prev = ch; len = 1; }
            }
            row += prev + (len > 1 ? len : '');
            rows.push(row);
          }
          frames.push(rows.join('|'));
        }
        return { img: sheet.toDataURL('image/webp', 0.82), w: W, h: Hh, cell, cols: Math.min(COLS, n), parts, frames };
      }, { view, n, cell, COLS });
      fs.writeFileSync(path.join(OUT, `${file}.webp`), Buffer.from(res.img.split(',')[1], 'base64'));
      hit[file] = { w: res.w, h: res.h, cell: res.cell, cols: res.cols, parts: res.parts, frames: res.frames };
      console.log(file, res.w, res.h, res.frames.reduce((a, f) => a + f.length, 0));
    }
    await p.close();
  }
  fs.writeFileSync(HIT, JSON.stringify(hit));
  await b.close();
})();
