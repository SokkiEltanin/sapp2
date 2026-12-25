// Klatki ludzika + mapy stukania → assets/body/*.webp, src/data/bodyHit.json (README.md).
// `node sheet.js [widoki, np. body-f,head]` — domyślnie wszystkie. Wymaga `node serve.js &`.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const OUT = path.join(__dirname, '../../assets/body'); fs.mkdirSync(OUT, { recursive: true });
const N = 16, COLS = 4;
// [nazwa pliku, płeć ('h' = osobna strona head.html ze skanem głowy), widok, klatki, kratka mapy w px]
// [nazwa pliku, płeć ('h' = osobna strona head.html ze skanem głowy), widok, klatki, kratka mapy w px logicznych, gęstość]
// Gęstość (2026-12-22, user: „zwiększ jakość modeli ciała”): klatki ×1,6–2 względem jednostek logicznych (w/h w bodyHit.json
// bez zmian) — na telefonie ludzik ~420 dp × ~2,75 px/dp ≈ 1150 px, więc 1,6 = ostro bez skalowania w górę.
// 16 klatek = 2 pliki po 8 (4×2), żeby żaden bok nie przekraczał 4096 px (limit tekstury na części telefonów).
const JOBS = [
  ['body-f', 'f', 'body', N, 3, 1.6], ['body-m', 'm', 'body', N, 3, 1.6],
  ['torso-f', 'f', 'torso', N, 3, 1.6], ['torso-m', 'm', 'torso', N, 3, 1.6],
  ['organs-f', 'f', 'organs', N, 3, 1.6], ['organs-m', 'm', 'organs', N, 3, 1.6],
  ['muscles-f', 'f', 'muscles', N, 3, 1.6], ['muscles-m', 'm', 'muscles', N, 3, 1.6],
  ['musclesTorso-f', 'f', 'musclesTorso', N, 3, 1.6], ['musclesTorso-m', 'm', 'musclesTorso', N, 3, 1.6],
  ['head', 'h', 'head', N, 4, 2],
  // kończyny osobno dla kobiety i mężczyzny (2026-12-23: przy facecie ręka miała w tle kobiecą pierś)
  ...['f', 'm'].flatMap((x) => [['armL', 3, 1.6], ['armR', 3, 1.6], ['legL', 3, 1.6], ['legR', 3, 1.6], ['handL', 4, 2], ['handR', 4, 2], ['footL', 4, 2], ['footR', 4, 2]]
    .map(([v, cell, pr]) => [`${v}-${x}`, x, v, N, cell, pr])),
  ['teethU', 'f', 'teethU', 1, 4, 2], ['teethL', 'f', 'teethL', 1, 4, 2],
];
const PER_FILE = 8;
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
    for (const [file, , view, n, cell, pr] of jobs) {
      await p.evaluate((pr) => { window.PR = pr; }, pr);
      const res = await p.evaluate(async ({ view, n, cell, COLS, PER_FILE, pr }) => {
        const load = async (u) => { const im = new Image(); im.src = u; await im.decode(); return im; };
        const views = window.views; const key = view.startsWith('teeth') ? 'teeth' : view.startsWith('muscles') ? 'muscles' : view.replace(/[LR]$/, '');
        const parts = views[key] ?? views[view];
        const per = Math.min(n, PER_FILE), cols = Math.min(COLS, per), rowsN = Math.ceil(per / cols);
        const sheets = []; let W = 0, Hh = 0; const frames = [];
        for (let i = 0; i < n; i++) {
          const deg = (i * 360) / n;
          const shadedIm = await load(window.shot(view, deg, 'shaded'));
          const idIm = await load(window.shot(view, deg, 'id'));
          W = shadedIm.width; Hh = shadedIm.height;
          const fi = Math.floor(i / per), li = i % per;
          if (!sheets[fi]) { const c = document.createElement('canvas'); c.width = W * cols; c.height = Hh * rowsN; sheets[fi] = c; }
          const c1 = document.createElement('canvas'); c1.width = W; c1.height = Hh; const x1 = c1.getContext('2d'); x1.drawImage(shadedIm, 0, 0);
          const c2 = document.createElement('canvas'); c2.width = W; c2.height = Hh; const x2 = c2.getContext('2d'); x2.drawImage(idIm, 0, 0);
          const sd = x1.getImageData(0, 0, W, Hh), idd = x2.getImageData(0, 0, W, Hh).data;
          const idAt = (x, y) => { const k = (y * W + x) * 4; return idd[k + 3] > 200 && (key === 'teeth' || idd[k + 1] > 200) ? idd[k] : 0; };
          // kontury między częściami wpieczone w obraz (widać, gdzie stuknąć)
          // maska konturu, potem rozmycie 3×3 → gładka (antyaliasowana) linia zamiast schodków (2026-12-22)
          const seam = new Float32Array(W * Hh);
          for (let y = 1; y < Hh - 1; y++) for (let x = 1; x < W - 1; x++) {
            const a = idAt(x, y); if (!a) continue;
            // mięśnie: szersze bruzdy (2 px) między grupami
            const nb = [idAt(x + 1, y), idAt(x, y + 1), idAt(x - 1, y), idAt(x, y - 1)];
            if (key === 'muscles' && x > 1 && y > 1 && x < W - 2 && y < Hh - 2) nb.push(idAt(x + 2, y), idAt(x, y + 2), idAt(x - 2, y), idAt(x, y - 2));
            if (nb.some((q) => q && q !== a)) seam[y * W + x] = 1;
          }
          // na grafitowej skórze granica jest JASNA (ciemna ginęła); mięśnie i zęby zostają przy ciemnej bruździe
          const light = key !== 'muscles' && key !== 'teeth' && key !== 'organs';
          const dark = key === 'muscles' ? 0.55 : 0.36, LINE = [188, 192, 204];
          for (let y = 1; y < Hh - 1; y++) for (let x = 1; x < W - 1; x++) {
            let m = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) m += seam[(y + dy) * W + x + dx] * (dx || dy ? (dx && dy ? 0.0625 : 0.125) : 0.25);
            if (!m) continue;
            const k = (y * W + x) * 4, f = 1 - dark * Math.min(1, m * 1.25);
            for (let c = 0; c < 3; c++) sd.data[k + c] = light ? sd.data[k + c] + (LINE[c] - sd.data[k + c]) * 0.42 * Math.min(1, m * 1.25) : sd.data[k + c] * f;
          }
          x1.putImageData(sd, 0, 0);
          sheets[fi].getContext('2d').drawImage(c1, (li % cols) * W, Math.floor(li / cols) * Hh);
          // mapa: kratka cell×cell (px logiczne = cell·pr px klatki), większość głosów; RLE wiersza: litera części (a = 1.) / "." tło + długość
          const lw = Math.round(W / pr), lh = Math.round(Hh / pr);
          const gw = Math.ceil(lw / cell), gh = Math.ceil(lh / cell);
          const AL = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
          const rows = [];
          for (let gy = 0; gy < gh; gy++) {
            let row = '', prev = null, len = 0;
            for (let gx = 0; gx < gw; gx++) {
              const cnt = {};
              const y0 = Math.floor(gy * cell * pr), y1 = Math.min(Hh, Math.floor((gy + 1) * cell * pr)), x0 = Math.floor(gx * cell * pr), x1b = Math.min(W, Math.floor((gx + 1) * cell * pr));
              for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1b; xx++) { const v = idAt(xx, yy); cnt[v] = (cnt[v] || 0) + 1; }
              let best = 0, bn = -1; for (const [k2, c2] of Object.entries(cnt)) if (c2 > bn) { bn = c2; best = +k2; }
              const ch = best ? AL[best - 1] : '.';
              if (ch === prev) len++; else { if (prev) row += prev + (len > 1 ? len : ''); prev = ch; len = 1; }
            }
            row += prev + (len > 1 ? len : '');
            rows.push(row);
          }
          frames.push(rows.join('|'));
        }
        return { imgs: sheets.map((c) => c.toDataURL('image/webp', 0.84)), w: Math.round(W / pr), h: Math.round(Hh / pr), cell, cols, per, parts, frames };
      }, { view, n, cell, COLS, PER_FILE, pr });
      // plik 0 = `${file}.webp`, kolejne `${file}.2.webp` …
      res.imgs.forEach((img, k) => fs.writeFileSync(path.join(OUT, `${file}${k ? `.${k + 1}` : ''}.webp`), Buffer.from(img.split(',')[1], 'base64')));
      hit[file] = { w: res.w, h: res.h, cell: res.cell, cols: res.cols, per: res.per, parts: res.parts, frames: res.frames };
      console.log(file, res.w, res.h, res.frames.reduce((a, f) => a + f.length, 0));
    }
    await p.close();
  }
  // procesy równoległe (`node sheet.js a & node sheet.js b`): NOHIT=1, gdy zmienia się tylko wygląd, nie części
  if (!process.env.NOHIT) fs.writeFileSync(HIT, JSON.stringify(hit));
  await b.close();
})();
