import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage(); p.on('console', m => { if (m.text().startsWith('#')) console.log(m.text()); }); p.on('pageerror', e => { console.log(e.stack.slice(0, 900)); process.exit(1); }); await p.goto('file:///home/user/melbourne/index.html?lite'); await p.waitForFunction(() => window.melbourne, null, { timeout: 90000 }); await p.evaluate(() => melbourne.manual = true);
console.log(await p.evaluate(process.argv[2])); await b.close();
