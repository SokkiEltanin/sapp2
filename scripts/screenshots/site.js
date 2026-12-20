// Zrzuty na stronę (public/site/*.webp, 2026-12-20, user: „to stare screeny”) — 390×844 @1.5 = 585×1266,
// czas Warszawa, dziś 10:40, przykładowe dane z shots.js + wydarzenia, praca, humor, pogoda, czas z telefonem.
// Serwer jak w README, potem: node scripts/screenshots/site.js (ROUTES=/,/finances… zawęża).
process.env.TZ = 'Europe/Warsaw';
const { chromium } = require('playwright');
const { seed } = require('./shots.js');
const OUT = require('path').join(__dirname, '../../public/site');
const pad = (n) => String(n).padStart(2, '0');
const ymd = (t) => `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
const dd = (o) => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() + o); return ymd(t); };
const iso = new Date().toISOString();
const now = new Date(); now.setHours(10, 40, 0, 0);

// Wydarzenia: dziś, jutro, za kilka dni (Dashboard „Najbliższe”, odliczanie)
const ev = (id, title, o, s, e, color) => ({ id, title, date: dd(o), startTime: s, endTime: e, allDay: false, priority: 'normal', color, createdAt: iso });
const events = [
  ev('ev1', 'Obiad u rodziców', 0, '13:00', '15:00', '#33B679'),
  ev('ev2', '[SIŁ] Siłownia', 0, '18:00', '19:30', '#F4511E'),
  ev('ev3', 'Dentysta', 1, '09:00', '09:30', '#8E24AA'),
  ev('ev4', 'Kino z Kubą', 2, '19:30', '22:00', '#039BE5'),
  { id: 'ev5', title: 'Wyjazd w góry', date: dd(5), endDate: dd(7), allDay: true, priority: 'normal', color: '#0B8043', createdAt: iso },
];
seed['calendar-store-v1'] = { ...seed['calendar-store-v1'], events };
seed['countdown-storage'] = { selectedEventId: 'ev5' };

// Praca na etacie: wypłata z seeda („Wypłata — Firma Sp. z o.o.”) rozpoznana po nadawcy
seed['work-storage'] = { employers: [{ id: 'emp1', name: 'Firma', payKind: 'etat', paySenders: ['firma sp'], startDate: dd(-400), monthlySalary: 0, hoursPerMonth: 0, createdAt: 0 }], activeEmployerId: 'emp1' };

// Humor z ostatnich dni
seed['mood-store-v1'] = { entries: [1, 2, 3, 4, 5, 6].map((o, i) => ({ id: 'm' + o, date: dd(-o), mood: [4.2, 3.6, 4.6, 3.1, 4.0, 4.4][i], energy: [3.8, 3.2, 4.1, 2.6, 3.5, 4.0][i], tags: [], createdAt: iso, updatedAt: iso })) };

// Pogoda (Kraków, grudzień) — bez sieci
const hourly = Array.from({ length: 24 }, (_, i) => { const t = new Date(now); t.setMinutes(0); t.setHours(t.getHours() + i);
  const hh = t.getHours(); return { time: `${ymd(t)}T${pad(hh)}:00`, temp: Math.round((1.5 + 2.5 * Math.sin(((hh - 8) / 24) * Math.PI * 2)) * 10) / 10, pop: hh >= 16 && hh <= 20 ? 40 : 10, precip: hh >= 17 && hh <= 19 ? 0.3 : 0, code: hh >= 17 && hh <= 19 ? 61 : 3, cloud: 80 }; });
const daily = Array.from({ length: 7 }, (_, i) => ({ date: dd(i), code: [3, 61, 3, 2, 71, 3, 1][i], max: [4, 3, 2, 1, -1, 0, 2][i], min: [-1, 0, -2, -3, -4, -3, -2][i], precipSum: [0.6, 2.1, 0, 0, 1.4, 0.2, 0][i], pop: [40, 70, 10, 5, 60, 20, 5][i], sunrise: `${dd(i)}T07:38`, sunset: `${dd(i)}T15:42`, uvMax: 0.6 }));
const weather = { place: 'Kraków', fetchedAt: 0, current: { time: `${ymd(now)}T10:30`, temp: 2.4, feels: -1.2, humidity: 84, precip: 0, code: 3, isDay: true, wind: 11, gusts: 24, pressure: 1016, uv: 0.4 }, hourly, daily, air: { aqi: 38, pm25: 14, pm10: 22, no2: 18, o3: 31 } };
seed['weather-store-v1'] = { location: { mode: 'city', name: 'Kraków', lat: 50.06, lon: 19.94 }, data: weather, gpsDenied: false };

// Czas z telefonem — 7 dni
const APPS = [['com.google.android.youtube', 'YouTube'], ['com.instagram.android', 'Instagram'], ['com.spotify.music', 'Spotify'], ['com.facebook.orca', 'Messenger'], ['com.android.chrome', 'Chrome']];
const sday = (o) => { const today = o === 0; const scale = today ? 1 : [1, 0.9, 1.15, 0.8, 1.05, 0.95, 1.1][o % 7];
  const hours = Array.from({ length: 24 }, (_, h) => (today && h > 10) ? 0 : (h >= 7 && h <= 23 ? Math.round([0, 0, 0, 0, 0, 0, 0, 6, 9, 7, 8, 9, 14, 8, 7, 9, 11, 12, 14, 18, 20, 16, 12, 6][h] * scale) : 0));
  const tot = hours.reduce((a, b) => a + b, 0);
  const mins = [0.34, 0.25, 0.19, 0.13, 0.09].map((f) => Math.round(f * tot));
  return { date: dd(-o), total: tot, unlocks: Math.round(64 * scale), screenOns: Math.round(80 * scale), first: '07:12',
    apps: APPS.map(([p, l], i) => ({ p, l, m: mins[i], n: Math.round([9, 14, 4, 22, 6][i] * scale), c: 0 })), hours, unlockHours: hours.map((m) => Math.round(m / 3)),
    longest: { p: APPS[0][0], l: APPS[0][1], m: Math.round(26 * scale) }, t: now.getTime() - 4 * 60000, v: 2 }; };
seed['screen-time-v1'] = { days: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((o) => [dd(-o), sday(o)])), access: true, t: now.getTime() - 4 * 60000 };

const ROUTES = (process.env.ROUTES || '/,/finances,/tasks,/daily,/vehicles').split(',');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, timezoneId: 'Europe/Warsaw', locale: 'pl-PL' });
  await ctx.clock.install({ time: now });
  await ctx.addInitScript((seed) => {
    if (localStorage.getItem('__seeded')) return;
    const w = seed['weather-store-v1']; if (w && w.data) w.data.fetchedAt = Date.now();
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify({ state: v, version: 0 }));
    localStorage.setItem('__seeded', '1');
  }, seed);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 200)));
  for (const r of ROUTES) {
    await p.goto('http://localhost:8082' + r, { waitUntil: 'networkidle', timeout: 180000 }).catch(() => {});
    await p.waitForTimeout(3500);
    if (r === '/daily') { await p.keyboard.press('Escape'); await p.waitForTimeout(600); }
    const name = r === '/' ? 'dash' : r.slice(1);
    if (process.env.SCROLL && r === '/') { await p.mouse.move(200, 500); await p.mouse.wheel(0, Number(process.env.SCROLL)); await p.waitForTimeout(800); }
    // PNG → WebP przez canvas przeglądarki (bez dodatkowych narzędzi)
    const png = (await p.screenshot()).toString('base64');
    const webp = await p.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
      return c.toDataURL('image/webp', 0.8).split(',')[1];
    }, png);
    require('fs').writeFileSync(`${OUT}/${name}.webp`, Buffer.from(webp, 'base64'));
  }
  await b.close();
})();
