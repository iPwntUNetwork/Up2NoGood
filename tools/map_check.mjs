/* full-screen map: open by tapping the small one, drag both ways, tap to respawn. node tools/map_check.mjs */
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width: 1180, height: 760 }, hasTouch: true, deviceScaleFactor: 1 }); p.setDefaultTimeout(170000); p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.goto('file:///home/user/melbourne/index.html?lite', { timeout: 120000 }); await p.waitForFunction(() => window.melbourne); 
const V = () => p.evaluate(() => { const m = melbourne, v = m.map.view; return { open: m.map.open, S: +v.S.toFixed(2), cx: v.cx | 0, cz: v.cz | 0, sheets: v.sheets, MB: v.held / 1e6 | 0, P: [m.player.x, m.player.y, m.player.z].map(q => +q.toFixed(1)), say: document.querySelector('#netmap .say').textContent }; }), log = async t => console.log(t, JSON.stringify(await V()));
const settle = async () => { let a = -1; for (let i = 0; i < 40; i++) { await p.waitForTimeout(300); const n = (await V()).sheets; if (n === a) return; a = n; } };
const cdp = await p.context().newCDPSession(p), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
const drag = async (x0, y0, x1, y1) => { await touch('touchStart', [[x0, y0]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8]]); await touch('touchEnd', []); };
const small = await p.evaluate(() => { const r = document.getElementById('minimap').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await p.touchscreen.tap(...small); await settle(); await log('opened'); await p.screenshot({ path: '/tmp/s_n1.png' });
await drag(600, 300, 600, 560); await log('dragged down'); await drag(600, 300, 200, 300); await log('dragged left'); await settle(); await p.screenshot({ path: '/tmp/s_n2.png' });
await touch('touchStart', [[500, 380], [680, 380]]); for (let i = 1; i < 8; i++) await touch('touchMove', [[500 - i * 20, 380], [680 + i * 20, 380]]); await touch('touchEnd', []); await settle(); await log('pinched in'); await p.screenshot({ path: '/tmp/s_n3.png' });
const v = await V(), want = [v.cx + (400 - 590) / v.S, v.cz + (300 - 380) / v.S]; await p.touchscreen.tap(400, 300); await p.waitForFunction(() => !melbourne.map.open); const q = await V(); console.log('tapped', want.map(e => e | 0), 'stands', q.P, 'off by', Math.hypot(q.P[0] - want[0], q.P[2] - want[1]).toFixed(1), 'm');
await p.waitForTimeout(2500); await p.screenshot({ path: '/tmp/s_n4.png' });
/* far out */ await p.touchscreen.tap(...small); for (let i = 0; i < 7; i++) await p.evaluate(() => document.querySelector('#netmap .b').click()); await p.waitForTimeout(500); await log('zoomed out'); await p.screenshot({ path: '/tmp/s_n5.png' }); await p.touchscreen.tap(60, 700); await p.waitForTimeout(300); await log('tapped far corner');
await p.evaluate(() => document.querySelector('#netmap .x').click()); await log('closed');
await b.close();
