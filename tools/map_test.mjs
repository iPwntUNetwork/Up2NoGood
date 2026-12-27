/* Headless boot of the map itself.
   Bundles src/main.js with three's WebGLRenderer swapped for a recorder (tools/three-stub.mjs), puts
   the page in jsdom, and lets the whole world build: ground, buildings, props, stations, the packed
   city and the metro tiles. Nothing is drawn, so this runs anywhere, and it catches the thing a
   geometry change breaks first — the boot.

       npm i --no-save jsdom && node tools/map_test.mjs        (or: npm run test:map)
       MAP_Q=?lite npm run test:map                            (or: npm run test:lite)

   MAP_Q is the query string the page is loaded with, so the phone tier (?lite) and the forced tiers
   get the same treatment as the default one: they are different code paths, not different settings.

   Checks: it boots, it puts real geometry in the scene, the camera is where the player is, and the
   keys walk the player. Prints PASS/FAIL per check, exits 1 on any failure, and dumps the last thing
   the page said if the build throws. */
import { build } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';
import fs from 'fs';
import os from 'os';
import path from 'path';

const out = path.join(os.tmpdir(), 'u2-map-test-bundle.mjs');
const r = await build({
  entryPoints: ['src/main.js'], bundle: true, write: false, format: 'esm', target: 'es2020',
  loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.json': 'json', '.bin': 'binary' },
  alias: { three: path.resolve('tools/three-stub.mjs') }, logLevel: 'warning',
});
fs.writeFileSync(out, r.outputFiles[0].text);

/* ---------- the page, with a few real metro tiles in it ---------- */
const tiles = fs.readFileSync('src/metro/tiles.txt', 'utf8').trim().split('\n');
const few = tiles.slice(0, 24).map((t, i) => `<script type="t" id="m${i}">${t}</script>`).join('\n');
const html = fs.readFileSync('src/index.html', 'utf8').replace('<!--TILES-->', () => few);
const Q = process.env.MAP_Q || '';

const vc = new VirtualConsole();
const errors = [], said = [];
vc.on('jsdomError', e => errors.push('jsdom: ' + e.message));
vc.on('error', (...a) => said.push('console: ' + a.map(x => (x && x.message) || x).join(' ').slice(0, 200)));
process.on('unhandledRejection', e => said.push('rejection: ' + String((e && (e.stack || e.message)) || e).split('\n')[0].slice(0, 200)));
const dom = new JSDOM(html, { url: 'http://localhost/' + Q, pretendToBeVisual: true, virtualConsole: vc });
const win = dom.window;
const put = (k, v) => { try { Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); } catch (e) { } };
put('window', win); put('document', win.document); put('navigator', win.navigator);
put('matchMedia', win.matchMedia ? win.matchMedia.bind(win) : () => ({ matches: false, addEventListener() { }, removeEventListener() { } }));
put('HTMLCanvasElement', win.HTMLCanvasElement); put('Element', win.Element); put('HTMLElement', win.HTMLElement); put('Node', win.Node);
put('getComputedStyle', win.getComputedStyle.bind(win));
put('requestAnimationFrame', cb => setTimeout(() => cb(performance.now()), 0));
put('localStorage', win.localStorage); put('CustomEvent', win.CustomEvent); put('Event', win.Event); put('KeyboardEvent', win.KeyboardEvent);
put('location', win.location); put('devicePixelRatio', 1); put('innerWidth', 1280); put('innerHeight', 720);
globalThis.self = win;
globalThis.addEventListener = win.addEventListener.bind(win);
globalThis.removeEventListener = win.removeEventListener.bind(win);

/* a 2d canvas that accepts everything: the world's textures are drawn into these */
const grad = { addColorStop() { } };
const ctx = () => new Proxy({ canvas: { width: 1, height: 1 } }, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => grad;
    if (k === 'measureText') return () => ({ width: 40 });
    if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 });
    if (k === 'putImageData' || k === 'drawImage' || k === 'fillRect' || k === 'fillText') return () => { };
    return () => grad;
  }, set(t, k, v) { t[k] = v; return true; },
});
win.HTMLCanvasElement.prototype.getContext = function () { if (!this._c) this._c = ctx(); return this._c; };
win.HTMLCanvasElement.prototype.toDataURL = () => 'data:,';

/* images: the artwork and signs are data urls, and jsdom will not decode them */
win.focus = () => { };   /* jsdom has no window manager */

put('Image', class {
  constructor() { this.width = 64; this.height = 64; this.naturalWidth = 64; this.naturalHeight = 64; }
  set src(v) { this._src = v; setTimeout(() => { try { this.onload && this.onload(); } catch (e) { errors.push('image: ' + e.message); } }, 0); }
  get src() { return this._src; }
});

/* ---------- boot ---------- */
/* with no startup page the only place a failed boot can appear is the console, so keep the last of it */
const why = () => (said.length ? said.slice(-2).join(' | ') : '(nothing reported)');
const t0 = Date.now();
let boot = null;
try {
  await import(out);
  for (let i = 0; i < 1200 && !(win.melbourne && win.melbourne.scene); i++) {
    if (said.length && i > 30) break;                              // it has already said why it stopped
    await new Promise(r => setTimeout(r, 100));
  }
  boot = win.melbourne;
} catch (e) {
  console.log('BOOT THREW:', e && (e.stack || e.message));
  console.log('the page said:', why());
  process.exit(1);
}
const ms = Date.now() - t0;
if (!boot) { console.log('no window.melbourne after ' + ms + ' ms'); console.log('the page said:', why()); process.exit(1); }

let bad = 0;
const T = (name, fn) => { try { fn(); console.log('PASS ' + name); } catch (e) { bad++; console.log('FAIL ' + name + ': ' + (e && e.message || e)); } };

/* ---------- what was built ---------- */
let meshes = 0, inst = 0, tris = 0, lights = 0;
boot.scene.traverse(o => {
  if (o.isLight) lights++;
  if (!o.isMesh && !o.isLineSegments) return;
  o.isInstancedMesh ? inst++ : meshes++;
  const g = o.geometry; if (!g) return;
  const n = g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0);
  tris += (n / 3) * (o.isInstancedMesh ? o.count : 1);
});
console.log('tier ' + (Q || 'default') + ', built in ' + (ms / 1000).toFixed(1) + ' s: ' + (tris / 1000 | 0) + 'k tris, ' + meshes + ' meshes, ' + inst + ' instanced, ' + lights + ' lights');

/* --report: what is in the world, layer by layer, and then stop */
if (process.argv.includes('--report')) {
  const tri = o => {
    const g = o.geometry; if (!g) return 0;
    const n = g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0);
    return (n / 3) * (o.isInstancedMesh ? o.count : 1);
  };
  const rows = [];
  for (const [name, g] of Object.entries(boot.layers())) {
    let t = 0, m = 0, inst = 0;
    g.traverse(o => { if (!o.isMesh && !o.isLineSegments) return; m++; if (o.isInstancedMesh) inst++; t += tri(o); });
    rows.push([name, t | 0, m, inst]);
  }
  rows.sort((a, b) => b[1] - a[1]);
  console.log('tier ' + (Q || 'default') + ' — ' + (tris / 1000 | 0) + 'k tris, ' + meshes + ' meshes, ' + inst + ' instanced');
  for (const [name, t, m, i] of rows) console.log('  ' + name.padEnd(24) + String(t).padStart(8) + ' tris ' + String(m).padStart(5) + ' meshes ' + String(i).padStart(4) + ' inst');
  process.exit(0);
}

T('the world builds', () => {
  if (tris < 50000) throw Error('only ' + (tris | 0) + ' triangles in the scene');
  if (!boot.camera) throw Error('no camera');
});
T('nothing is in the way: no startup page, no overlay', () => {
  if (win.document.getElementById('load')) throw Error('the splash is still in the page');
  const fixed = [...win.document.body.children].filter(e => /fixed/.test(win.getComputedStyle(e).position));
  const named = fixed.map(e => e.id || e.tagName).join(' ');
  if (/load|splash/i.test(named)) throw Error('a startup overlay is in the body: ' + named);
  if (!win.document.querySelector('canvas')) throw Error('the map did not put a canvas in the page');
  const oopsEl = win.document.getElementById('oops');                 // the page only shows this when it fails
  if (oopsEl) throw Error('the page reported a failure: ' + oopsEl.textContent.replace(/\s+/g, ' '));
});
T('the camera is at the player, at eye height', () => {
  const P = boot.player, c = boot.camera;
  const d = Math.hypot(c.position.x - P.x, c.position.z - P.z);
  if (d > 1.2) throw Error('camera is ' + d.toFixed(2) + ' m from the player');
  const h = c.position.y - P.y;
  if (!(h > 1.2 && h < 2.1)) throw Error('eye is ' + h.toFixed(2) + ' m above his feet');
});
T('the keys walk the player forward', () => {
  const P = boot.player, x = P.x, z = P.z;
  boot.keys.u = 1;
  for (let i = 0; i < 30; i++) boot.step(.05);
  boot.keys.u = 0;
  const d = Math.hypot(P.x - x, P.z - z);
  if (!(d > 1)) throw Error('walking forward for 1.5 s moved him ' + d.toFixed(2) + ' m');
});
T('turning turns him', () => {
  const P = boot.player, y = P.yaw;
  boot.keys.r = 1;
  for (let i = 0; i < 20; i++) boot.step(.05);
  boot.keys.r = 0;
  if (Math.abs(P.yaw - y) < .2) throw Error('holding right turned him ' + (P.yaw - y).toFixed(3) + ' rad');
});
T('the world is a set of named layers a feature can hang off', () => {
  const L = boot.layers();
  const names = Object.keys(L).sort();
  console.log('layers: ' + names.join(' '));
  for (const n of ['ground', 'buildings', 'streets', 'station', 'under']) {
    if (!L[n]) throw Error('no ' + n + ' layer, only: ' + names.join(' '));
  }
  const g = boot.layer('test_layer');
  if (g.name !== 'test_layer') throw Error('layer() returned ' + g.name);
  if (!g.parent || !boot.scene.getObjectByName('test_layer')) throw Error('layer() did not put the group in the world');
  if (boot.layer('test_layer') !== g) throw Error('layer() made a second group for the same name');
  g.removeFromParent();
});
T('the phone tier does not pay for shadows', () => {
  const lit = boot.quality.lite, on = !!boot.renderer.shadowMap.enabled;
  if (lit && on) throw Error('the shadow map is on for LITE: a re-bake every few metres is the most expensive thing on a phone');
  if (!lit && !on) throw Error('the shadow map is off for the full tier');
});
T('the shopfronts and street signs are on the map', () => {
  const sg = boot.signs;
  if (!sg) throw Error('no sign count on the world');
  if (sg.shops < 250) throw Error('only ' + sg.shops + ' real shops got a sign');
  if (sg.total < 450) throw Error('only ' + sg.total + ' signs in the atlas');
  if (!(sg.fronts >= 300)) throw Error('only ' + sg.fronts + ' shopfronts were built');
  const sf = boot.scene.getObjectByName('shopfronts');
  if (!sf) throw Error('no shopfronts mesh in the scene');
  let quads = 0, pieces = 0;
  sf.traverse(o => { if (o.isMesh && o.geometry && o.geometry.index) { quads += o.geometry.index.count / 6; pieces++; } });
  console.log('shopfronts: ' + sg.fronts + ' frontages, ' + (quads | 0) + ' panels in ' + pieces + ' meshes');
  if (quads < sg.fronts * 3) throw Error('shopfronts look empty: ' + (quads | 0) + ' panels for ' + sg.fronts + ' frontages');
  if (!(sg.extra >= 10)) throw Error('only ' + sg.extra + ' frontages placed by street address');
  const mesh = boot.scene.getObjectByName('signage');
  if (!mesh) throw Error('no signage mesh in the scene');
  const n = mesh.geometry.index ? mesh.geometry.index.count / 6 : 0;
  console.log('signs: ' + sg.shops + ' shops, ' + sg.total + ' total, ' + n + ' faces in the atlas mesh');

  if (n < sg.total) throw Error('fewer sign faces drawn (' + n + ') than signs placed (' + sg.total + ')');
});
T('the mini map is in the corner and respawns where you tap', () => {
  const doc = win.document;
  const box = doc.getElementById('minimap');
  if (!box) throw Error('no #minimap in the page');
  if (!box.querySelector('canvas')) throw Error('#minimap has no canvas');
  if (!box.querySelector('.cap')) throw Error('#minimap has no street name');
  const mm = boot.minimap;
  if (!mm) throw Error('window.melbourne.minimap is missing');
  const p = boot.player, x0 = p.x, z0 = p.z;
  const ok = mm.respawn(-200, -440);                       /* Bourke Street Mall */
  if (!ok) throw Error('respawn refused a point on Bourke Street Mall');
  const d = Math.hypot(p.x - x0, p.z - z0);
  if (d < 50) throw Error('respawn moved the walker only ' + d.toFixed(1) + ' m');
  if (Math.hypot(p.x + 260, p.z + 440) > 180) throw Error('respawn landed at ' + p.x.toFixed(0) + ',' + p.z.toFixed(0) + ', not on the mall');
  if (mm.open) throw Error('the map stayed open after a respawn');
  /* the caption follows him: one tick after the respawn it should name a street on the mall */
  mm.tick(performance.now() + 5000);
  if (!/bourke/i.test(mm.street)) throw Error('the map still says "' + mm.street + '" after respawning on Bourke Street Mall');
  console.log('minimap: respawned ' + d.toFixed(0) + ' m away, street now "' + mm.street + '"');
});
T('one tap opens the map, the next tap respawns you', () => {
  const mm = boot.minimap, p = boot.player;
  const cvEl = win.document.querySelector('#minimap canvas');
  if (!cvEl) throw Error('no canvas in #minimap');
  /* jsdom has no layout: give the widget the size the stylesheet gives it */
  cvEl.getBoundingClientRect = () => ({ left: 0, top: 0, width: 132, height: 132, right: 132, bottom: 132 });
  const tap = (x, y) => {
    for (const type of ['pointerdown', 'pointerup']) {
      const e = new win.Event(type, { bubbles: true, cancelable: true });
      e.clientX = x; e.clientY = y; e.pointerId = 1; e.pointerType = 'touch';
      cvEl.dispatchEvent(e);
    }
  };
  if (mm.open) throw Error('the map was already open');
  const x0 = p.x, z0 = p.z;
  tap(66, 66);
  if (!mm.open) throw Error('tapping the corner map did not open it');
  if (Math.hypot(p.x - x0, p.z - z0) > 1) throw Error('opening the map moved the walker');
  /* a tap in the upper part of the open map: north of him, on a street */
  tap(66, 30);
  if (mm.open) throw Error('the map stayed open after a respawn tap');
  const d = Math.hypot(p.x - x0, p.z - z0);
  if (d < 20) throw Error('tapping the open map moved the walker only ' + d.toFixed(1) + ' m');
  console.log('minimap: tap opened the map, second tap respawned ' + d.toFixed(0) + ' m away');
});
T('no people, traffic or transport are drawn', () => {
  const bad = [];
  boot.scene.traverse(o => {
    const n = o.name || '';
    /* tram tracks and bike hoops are part of the map; a tram or a rider is not */
    const vehicle = /^(police|avatar|pedestrian|people|crowd|metro_train|metro_tram|metro_cars|loop_train|taxi|scooter)/i.test(n) || /^(car|van)(:|$)/i.test(n) || (/train_|tram_/.test(n) && !/^ground:/.test(n));
    if (!vehicle) return;
    if (o.isInstancedMesh ? o.count > 0 : (o.isMesh || o.children.length > 0)) bad.push(n);
  });
  if (bad.length) throw Error('still drawing: ' + [...new Set(bad)].slice(0, 6).join(', '));
});
T('the wider network streams its tiles in', () => {
  for (let i = 0; i < 80; i++) boot.step(.05);
  let tiles = 0;
  boot.scene.traverse(o => { if (/^metro_/.test(o.name || '')) tiles++; });
  if (!tiles) throw Error('no metro tile was built around the player');
  if (!(boot.metro && typeof boot.metro.far === 'function')) throw Error('metro has no far() to set the haze');
});
T('nothing threw while it ran', () => {
  if (errors.length) throw Error(errors.slice(0, 3).join(' | '));
});

console.log(bad ? 'FAIL ' + bad : 'MAP OK');
process.exit(bad ? 1 : 0);
