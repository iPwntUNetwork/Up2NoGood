/* Load the served map in a real headless Chromium (software WebGL) and report what happens. */
import { chromium } from 'playwright';
import fs from 'fs';
import os from 'os';
import path from 'path';

/* the headless shell is not always downloaded, but the full chromium usually is: use whichever is there */
const cache = path.join(os.homedir(), '.cache/ms-playwright');
const browsers = fs.existsSync(cache) ? fs.readdirSync(cache) : [];
const full = browsers.filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => +b.split('-')[1] - +a.split('-')[1])[0];
const exe = full ? path.join(cache, full, 'chrome-linux64/chrome') : null;

const url = process.argv[2] || 'http://127.0.0.1:8080/';
const mobile = process.argv[3] === 'mobile';
const shot = process.argv[4] || (mobile ? '/tmp/phone.png' : '/tmp/desktop.png');

const b = await chromium.launch({ ...(exe && fs.existsSync(exe) ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext(mobile
  ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' }
  : { viewport: { width: 1280, height: 720 } });
const p = await ctx.newPage();
const logs = [];
p.on('console', m => logs.push('console.' + m.type() + ': ' + m.text().slice(0, 400)));
p.on('pageerror', e => logs.push('PAGEERROR: ' + String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')));
p.on('requestfailed', r => logs.push('REQFAIL: ' + r.url().slice(0, 60) + ' ' + ((r.failure() || {}).errorText || '')));

const t0 = Date.now();
await p.goto(url, { waitUntil: 'load', timeout: 180000 });
logs.push('document load: ' + (Date.now() - t0) + ' ms');
let ok = false;
try {
  await p.waitForFunction(() => window.melbourne && window.melbourne.scene, null, { timeout: 240000 });
  ok = true;
} catch (e) { logs.push('never got window.melbourne'); }
logs.push('window.melbourne after ' + (Date.now() - t0) + ' ms: ' + ok);
await p.waitForTimeout(6000);
const info = await p.evaluate(() => {
  const m = window.melbourne;
  if (!m) return { none: true, bodyText: document.body.innerText.trim().slice(0, 120) };
  const r = m.renderer, gl = r.getContext();
  return { tris: r.info.render.triangles, calls: r.info.render.calls, lost: gl.isContextLost(), tier: m.quality, player: [m.player.x.toFixed(1), m.player.z.toFixed(1)] };
}).catch(e => 'eval threw: ' + e.message);
await p.screenshot({ path: shot });
console.log(logs.join('\n'));
console.log('INFO ' + JSON.stringify(info));
console.log('shot ' + shot);
await b.close();
