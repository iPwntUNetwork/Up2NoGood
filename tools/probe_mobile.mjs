import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })).newPage(); p.on('pageerror', e => console.log(e.stack)); await p.goto('file:///home/user/melbourne/index.html'); await p.waitForFunction(() => window.melbourne); await p.evaluate(() => melbourne.manual = true);
console.log(await p.evaluate(process.argv[2])); await b.close();
