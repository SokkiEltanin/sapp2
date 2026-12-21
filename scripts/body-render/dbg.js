const { chromium } = require('playwright');
(async () => { const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
 const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
 await p.goto('http://localhost:8124/render.html?sex=f'); await p.waitForFunction(() => window.ready, null, { timeout: 180000 });
 console.log(await p.evaluate(() => JSON.stringify(window.dbg))); await b.close(); })();
