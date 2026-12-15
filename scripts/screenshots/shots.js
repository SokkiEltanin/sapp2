// Zrzuty ekranów appki w kilku rozmiarach (JAKOŚĆ pkt 13, 2026-12-13) — patrz scripts/screenshots/README.md.
const { chromium } = require('playwright');
const OUT = process.env.OUT || require('path').join(__dirname, 'out');
require('fs').mkdirSync(OUT, { recursive: true });
const SIZES = (process.env.SIZES || '320x640,360x760,412x915').split(',').map((s) => s.split('x').map(Number));
const ROUTES = (process.env.ROUTES || '/,/finances,/tasks,/daily,/vehicles,/settings').split(',');
const d = (o) => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() - o); return t.toISOString().slice(0, 10); };
const ex = (i, amount, store, o, extra = {}) => ({ id: 'e' + i, type: 'expense', amount, date: d(o), note: '', storeName: store, tags: [], source: 'manual', createdAt: d(o) + 'T12:00:00.000Z', updatedAt: d(o) + 'T12:00:00.000Z', ...extra });
const expenses = [
  ex(1, 87.4, 'Biedronka', 0), ex(2, 245.1, 'Orlen', 1), ex(3, 32.99, 'Żabka', 1), ex(4, 1800, 'Czynsz', 3), ex(5, 59.99, 'Rossmann', 4),
  ex(6, 129, 'Decathlon', 6), ex(7, 23.5, 'McDonald\'s', 7), ex(8, 312.4, 'Lidl', 9), ex(9, 49, 'Netflix', 12), ex(10, 18, 'Apteka', 14),
  { ...ex(11, 7200, 'Wypłata — Firma Sp. z o.o.', 10), type: 'income' },
];
// Sen i kroki z „zegarka” (Daily, Dashboard): realistyczna noc z fazami + tydzień kroków
const night = (o, from, total, [deep, rem, awake]) => {
  const light = total - deep - rem - awake;
  const [fh, fm] = from.split(':').map(Number);
  const start = new Date(d(o + 1) + 'T00:00:00'); start.setHours(fh, fm);
  const startMs = start.getTime(), endMs = startMs + total * 60000;
  const to = new Date(endMs); const hhmm = (x) => String(x).padStart(2, '0');
  // 5 cykli: lekki → głęboki (więcej na początku) → lekki → REM (więcej pod koniec), krótkie wybudzenia
  const stages = []; let t = startMs; const cyc = 5;
  for (let c = 0; c < cyc; c++) {
    const w = [deep * [0.34, 0.28, 0.2, 0.12, 0.06][c], rem * [0.1, 0.16, 0.2, 0.24, 0.3][c], awake / cyc];
    const l = light / cyc;
    for (const [stage, m] of [['light', l * 0.6], ['deep', w[0]], ['light', l * 0.4], ['rem', w[1]], ['awake', w[2]]]) {
      if (m <= 0) continue; stages.push({ stage, start: Math.round(t), end: Math.round(t + m * 60000) }); t += m * 60000;
    }
  }
  return { sleepMinutes: total, sleepDeepMin: deep, sleepRemMin: rem, sleepLightMin: light, sleepAwakeMin: awake,
    sleepFrom: from, sleepTo: hhmm(to.getHours()) + ':' + hhmm(to.getMinutes()), sleepStages: stages, sleepStartMs: startMs, sleepEndMs: endMs };
};
const hourly = (total) => { const w = [0,0,0,0,0,0,1,4,7,5,4,5,8,6,4,4,5,9,10,8,5,3,2,0]; const sum = w.reduce((a, b) => a + b, 0); return w.map((x) => Math.round((x / sum) * total)); };
const NIGHTS = [['23:20', 458, [74, 98, 22]], ['00:05', 402, [61, 84, 25]], ['23:45', 441, [70, 92, 19]], ['22:58', 489, [83, 106, 24]], ['23:30', 425, [66, 90, 21]], ['00:40', 376, [55, 72, 28]], ['23:10', 467, [79, 101, 20]]];
const STEPS = [6842, 9310, 7455, 12034, 5120, 8766, 10418];
const day = (o) => ({ date: d(o), steps: STEPS[o], stepsHourly: hourly(STEPS[o]), stepsHourlyV: 3, weightKg: 64.2, weightDate: d(3), restingHeartRate: 58 + (o % 3), hydrationMl: null, ...night(o, ...NIGHTS[o]) });
const history = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((o) => [d(o), day(o)]));
const now = Date.now(); const iso = new Date().toISOString();
const seed = {
  'onboarding-v1': { done: true },
  'profile-v1': { name: 'Ola', birthDate: null, heightCm: null, sex: null },
  'expenses-store-v1': { expenses },
  'health-store-v1': { connected: true, today: history[d(0)], history, manualWeights: [], lastSyncedAt: iso, brand: null },
  'vehicles-storage': { vehicles: [{ id: 'v1', name: 'Golf', kind: 'car', tag: 'golf', color: '#6C9EFF', paint: '#2B4C7E', gloss: 0.5, lights: 'high', body: 'hatchback', isMainCar: true, fuelTypes: ['pb95'],
    maintenance: [
      { id: 'm1', label: 'Rozrząd', date: '2020-05-10', intervalMonths: 60, intervalKm: 90000, odometerKm: 60000 },
      { id: 'm2', label: 'OC', kind: 'oc', date: d(355), dueDate: d(-10) },
      { id: 'm3', label: 'Przegląd techniczny', kind: 'przeglad', date: d(100), dueDate: d(-265) },
    ], fuelLog: [
      { id: 'f1', date: d(40), odometerKm: 151000, fuelType: 'benzyna', liters: 40, amount: 236 },
      { id: 'f2', date: d(20), odometerKm: 151700, fuelType: 'benzyna', liters: 41.3, amount: 240.4 },
      { id: 'f3', date: d(2), odometerKm: 152420, fuelType: 'benzyna', liters: 42.1, amount: 244.6 },
    ], odometerLog: [{ id: 'o1', date: d(30), km: 151200 }, { id: 'o2', date: d(1), km: 152480 }], createdAt: now, updatedAt: now }] },
  'calendar-store-v1': { events: [], tasks: [
    { id: 't1', title: '[DOM] Wymienić filtr w okapie', status: 'pending', priority: 'medium', tags: ['DOM'], createdAt: iso, updatedAt: iso },
    { id: 't2', title: 'Zadzwonić do mechanika', status: 'pending', priority: 'high', tags: [], deadline: d(0), createdAt: iso, updatedAt: iso },
    { id: 't3', title: 'Oddać książki do biblioteki', status: 'pending', priority: 'low', tags: [], scheduledDate: d(-2), scheduledTime: '18:00', createdAt: iso, updatedAt: iso },
  ] },
};
module.exports = { seed };
if (require.main === module) (async () => {
  const b = await chromium.launch();
  for (const [w, h] of SIZES) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    // THEME=light → jasny motyw (theme/mode.ts czyta localStorage 'theme-pref' na web)
    await ctx.addInitScript((theme) => { if (theme) localStorage.setItem('theme-pref', theme); }, process.env.THEME || '');
    await ctx.addInitScript((seed) => {
      if (localStorage.getItem('__seeded')) return;
      for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify({ state: v, version: 0 }));
      localStorage.setItem('__seeded', '1');
    }, seed);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('ERR', w, e.message.slice(0, 200)));
    for (const r of ROUTES) {
      await p.goto('http://localhost:8082' + r, { waitUntil: 'networkidle', timeout: 180000 }).catch(() => {});
      await p.waitForTimeout(2500);
      if (r === '/daily') { await p.keyboard.press('Escape'); await p.waitForTimeout(600); }
      const name = `${w}-${r === '/' ? 'dash' : r.slice(1)}.png`;
      await p.screenshot({ path: `${OUT}/${name}` });
    }
    await ctx.close();
  }
  await b.close();
})();
