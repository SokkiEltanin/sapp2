// Arkusze (4×6 klatek po 720×360, co 15°): MASK (kształt lakieru), SHADE (cieniowanie), REST (reszta auta),
// SPEC (połysk / metalik: białe odblaski z alfą, w appce opacity = poziom połysku).
// `node sheet.js [katalog] [warstwy, np. spec]` — domyślnie wszystkie.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, '../../assets/car');
// + koła (2026-12-08): wheel-<hub|alu>-<silver|graphite|black>, światła: light-front, light-rear, light-left, light-right
// (świecące części z poświatą „bloom” wpieczoną w arkusz; w appce opacity = moc, migacz = miganie opacity).
const WHEELS = [];
for (const [si, st] of ['hub', 'alu'].entries()) for (const [ci, co] of ['silver', 'graphite', 'black'].entries()) WHEELS.push([5, `wheel-${st}-${co}`, 0.85, { style: si, color: ci }]);
const LIGHTS = [['front', 1], ['rear', 2], ['left', 4], ['right', 3]].map(([n, l]) => [6, `light-${n}`, 0.9, { light: l, bloom: l === 1 ? 7 : 6 }]);
const ALL = [[1, 'mask', 1.0, {}], [2, 'shade', 0.9, {}], [3, 'rest', 0.85, {}], [4, 'spec', 0.85, {}], ...WHEELS, ...LIGHTS];
const ONLY = (process.argv[3] || ALL.map((x) => x[1]).join(',')).split(',');
(async () => {
  // HERO=1 (2026-12-13, user: „modele rozmyte”): tylko klatka spoczynkowa 45° (CarSpin CAR_HERO_FRAME=3) w 960×480 →
  // <typ>-hero-<warstwa>.webp; appka pokazuje ją, gdy auto stoi, arkusz tylko przy obracaniu.
  const HERO = !!process.env.HERO;
  // arkusz obrotu 4×6 klatek po 720×360 (2026-12-21, user: „ostrzejsze klatki auta”; wcześniej 6×4 po 480×240) — 2880×2160,
  // szerokość ≤ 4096 (limit tekstury części telefonów)
  const N = HERO ? 1 : 24, COLS = HERO ? 1 : 4, FW = HERO ? 960 : 720, FH = HERO ? 480 : 360;
  const DEG = (i) => (HERO ? 45 : i * 15);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  await p.goto(`http://localhost:8123/index.html?w=${FW}&h=${FH}&scale=0.6&gamma=1.3&gain=1&sthr=0.8&sgain=2.2&spenv=0.7&srough=0.22&spkey=3`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 120000 });
  for (const [mode, name, q, opt] of ALL.filter(([, n]) => ONLY.includes(n) || ONLY.some((o) => o.endsWith('*') && n.startsWith(o.slice(0, -1))))) {
    const url = await p.evaluate(async ({ N, COLS, FW, FH, mode, q, opt, HERO }) => {
        const DEG = (i) => (HERO ? 45 : i * 15);
      const sheet = document.createElement('canvas'); sheet.width = COLS * FW; sheet.height = Math.ceil(N / COLS) * FH;
      const ctx = sheet.getContext('2d');
      for (let i = 0; i < N; i++) {
        const im = new Image(); im.src = window.frame(DEG(i), mode, opt); await im.decode();
        const x = (i % COLS) * FW, y = Math.floor(i / COLS) * FH;
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, FW, FH); ctx.clip();
        ctx.drawImage(im, x, y);
        ctx.restore();
      }
      return sheet.toDataURL(opt.light ? 'image/png' : 'image/webp', q);
    }, { N, COLS, FW, FH, mode, q, opt, HERO });
    fs.writeFileSync(path.join(OUT, `octavia-${HERO ? 'hero-' : ''}${name}.webp`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await b.close();
})();
