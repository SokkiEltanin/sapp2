// Arkusze typów nadwozia (2026-12-12): `node body-sheet.js [typy, np. suv,van]` → assets/car/<typ>-{rest,mask,shade,spec}.webp
//   + <typ>-wheel.webp (felgi; warianty kolorów robi wheels.py) i <typ>-light-{front,rear,left,right}.webp (z poświatą).
//   Drugi argument = tylko wybrane warstwy, np. `node body-sheet.js suv wheel,light-front`.
// (4×6 klatek 720×360, co 15°, klatka 0 = przód). Modele w models/<typ>/ (poza repo), konfiguracja w bodies.json.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const OUT = path.join(__dirname, '../../assets/car');
const ALL = Object.keys(require('./bodies.json'));
const TYPES = (process.argv[2] || ALL.join(',')).split(',');
const LAYERS = [[1, 'mask', 1.0], [2, 'shade', 0.9], [3, 'rest', 0.85], [4, 'spec', 0.85], [5, 'wheel', 0.9]]
  .concat(['front', 'rear', 'left', 'right'].map((n) => [6, `light-${n}`, 0.9, { light: n, bloom: n === 'front' ? 7 : 6 }]))
  // snop mijania / drogowych (tryb 7, obróbka beams.py)
  .concat(['low', 'high'].map((n) => [7, `beam-${n}`, 0.9, { beam: n, wide: 2 }])) // kadr 2× szerszy — CarSpin BEAM_WIDE
  .filter(([, n]) => !process.argv[3] || process.argv[3].split(',').includes(n));
(async () => {
  // HERO=1 (2026-12-13, user: „modele rozmyte”): tylko klatka spoczynkowa 45° (CarSpin CAR_HERO_FRAME=3) w 960×480 →
  // <typ>-hero-<warstwa>.webp; appka pokazuje ją, gdy auto stoi, arkusz tylko przy obracaniu.
  const HERO = !!process.env.HERO;
  // arkusz obrotu 4×6 klatek po 720×360 (2026-12-21, user: „ostrzejsze klatki auta”; wcześniej 6×4 po 480×240) — 2880×2160,
  // szerokość ≤ 4096 (limit tekstury części telefonów)
  const N = HERO ? 1 : 24, COLS = HERO ? 1 : 4, FW = HERO ? 960 : 720, FH = HERO ? 480 : 360;
  const DEG = (i) => (HERO ? 45 : i * 15);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const CFGS = require('./bodies.json');
  for (const t of TYPES) {
    // bez felg / świateł w konfiguracji (rower, skuter…) — tych warstw nie ma (CarSpin je pomija)
    const cf = CFGS[t]; const has = (n) => (n === 'wheel' ? !!cf.rims : n.startsWith('light-') ? !!cf.lights && !(cf.lights.noBlink && /left|right/.test(n)) : n.startsWith('beam-') ? !!cf.lights : true);
    const p = await b.newPage();
    // DAY=1 (2026-12-13): studio dzienne pod jasny motyw → <typ>-hero-day-<warstwa>.webp (z HERO=1; tylko rest/shade)
    const DAY = !!process.env.DAY;
    await p.goto(`http://localhost:8123/body.html?m=${t}&w=${FW}&h=${FH}${DAY ? '&studio=1' : ''}`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.ready || window.err, null, { timeout: 240000 });
    for (const [mode, name, q, opt = {}] of LAYERS.filter(([, n]) => has(n))) {
      const url = await p.evaluate(async ({ N, COLS, FW, FH, mode, q, opt, HERO }) => {
        const DEG = (i) => (HERO ? 45 : i * 15);
        const sheet = document.createElement('canvas'); sheet.width = COLS * FW; sheet.height = Math.ceil(N / COLS) * FH;
        const ctx = sheet.getContext('2d');
        for (let i = 0; i < N; i++) {
          const im = new Image(); im.src = window.frame(DEG(i), mode, opt); await im.decode();
          const x = (i % COLS) * FW, y = Math.floor(i / COLS) * FH;
          ctx.save(); ctx.beginPath(); ctx.rect(x, y, FW, FH); ctx.clip();
          ctx.drawImage(im, x, y); ctx.restore();
        }
        return sheet.toDataURL(opt.light || opt.beam ? 'image/png' : 'image/webp', q);
      }, { N, COLS, FW, FH, mode, q, opt, HERO });
      fs.writeFileSync(path.join(OUT, `${t}-${HERO ? 'hero-' : ''}${DAY ? 'day-' : ''}${name}.webp`), Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log(t, 'ok');
    await p.close();
  }
  await b.close();
})();
