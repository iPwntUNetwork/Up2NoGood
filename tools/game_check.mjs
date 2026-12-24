/* does the page start, and is src/game.js being called? node tools/game_check.mjs <index.html> */
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); p.on('pageerror', e => console.log('ERR', e.stack.slice(0, 500)));
await p.goto((/^http/.test(process.argv[2]) ? '' : 'file://') + process.argv[2]); await p.waitForFunction(() => window.melbourne, null, { timeout: 90000 }); await p.waitForTimeout(5000);
console.log(await p.evaluate(() => JSON.stringify({ started: window.gameStarted, ticks: window.gameTicks, lite: melbourne.quality.lite, frames: melbourne.renderer.info.render.frame }))); await p.screenshot({ path: '/tmp/s_game.png' }); await b.close();
