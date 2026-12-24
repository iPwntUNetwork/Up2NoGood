/* Headless test for the game layer (src/game.js and src/game/*.js).
   Bundles just the game, then runs it against a fake world inside jsdom: the hud, the
   action button, spraying a wall, buying a can, catching a train, saving. WebGL is never
   touched, so this runs anywhere. esbuild is a normal dev dependency; jsdom is not, so:
       npm i --no-save jsdom && node tools/game_test.mjs
   Add ?  It prints PASS/FAIL per check and exits 1 if anything failed. */
import { build } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';
import fs from 'fs';
import os from 'os';
import path from 'path';

const out = path.join(os.tmpdir(), 'u2-game-test-bundle.mjs');
const r = await build({ entryPoints: ['src/game.js'], bundle: true, write: false, format: 'esm', target: 'es2020', loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.json': 'json', '.bin': 'binary' }, logLevel: 'error' });
fs.writeFileSync(out, r.outputFiles[0].text);

/* ---------- a browser, of sorts ---------- */
const vc = new VirtualConsole();
vc.on('jsdomError', e => console.log('JSDOM ERR:', e.message, (e.detail && e.detail.stack) || ''));
const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true, virtualConsole: vc });
const win = dom.window;
const put = (k, v) => { try { Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); } catch (e) { } };
put('window', win); put('document', win.document); put('navigator', win.navigator);
put('matchMedia', win.matchMedia ? win.matchMedia.bind(win) : () => ({ matches: false }));
put('HTMLCanvasElement', win.HTMLCanvasElement); put('Element', win.Element); put('HTMLElement', win.HTMLElement); put('Node', win.Node);
put('getComputedStyle', win.getComputedStyle.bind(win)); put('requestAnimationFrame', cb => setTimeout(() => cb(16), 0));
put('localStorage', win.localStorage); put('CustomEvent', win.CustomEvent); put('Event', win.Event);
put('location', win.location); put('devicePixelRatio', 1);
globalThis.self = win;
globalThis.addEventListener = win.addEventListener.bind(win);

/* a 2d context that records nothing but never throws */
const grad = { addColorStop() { } };
const ctx = () => new Proxy({ canvas: { width: 1, height: 1 } }, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => grad;
    if (k === 'measureText') return () => ({ width: 40 });
    if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 });
    return () => grad;
  }, set(t, k, v) { t[k] = v; return true; },
});
win.HTMLCanvasElement.prototype.getContext = function () { if (!this._c) this._c = ctx(); return this._c; };
win.HTMLCanvasElement.prototype.toDataURL = () => 'data:,';

const THREE = await import('three');
const G = await import(out);

/* ---------- a world with one wall, three stations and nowhere else ---------- */
const wallGeo = new THREE.BufferGeometry();
wallGeo.setAttribute('position', new THREE.Float32BufferAttribute([31, 0, -88, 37, 0, -88, 37, 3, -88, 31, 3, -88], 3));
wallGeo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
wallGeo.setIndex([0, 1, 2, 0, 2, 3]);
const wall = new THREE.Mesh(wallGeo); wall.visible = false; wall.userData = { id: 'W-test' };
const applied = [], went = [];
const scene = new THREE.Scene();
const P = { x: 31.3, y: 0, z: -86, yaw: 0, u: 0, run: 0, vx: 0, vz: 0 };
const world = {
  scene, camera: new THREE.PerspectiveCamera(), THREE, player: P, keys: { u: 0, d: 0, l: 0, r: 0 },
  metro: { stations: [['Flinders Street', -263, 98, ['Belgrave']], ['Richmond', 1414, 1365, ['Glen Waverley']], ['Brunswick', 1106, -5397, ['Upfield']]], live: new Map() },
  graffiti: { surfaces: new Map([['W-test', wall]]), apply(id, img) { applied.push([id, img && img.width]); wall.visible = true; return wall; }, clear() { } },
  go(a, b) { went.push([a, b]); return true; }, rides: { nearest() { return null; } }, quality: {},
};
const use = () => document.getElementById('u2act').dispatchEvent(new win.Event('pointerdown', { bubbles: true }));
const frames = n => { for (let i = 0; i < n; i++) G.updateGame(.016, world); };
const ok = [], bad = [];
const T = (name, fn) => { try { fn(); ok.push(name); } catch (e) { bad.push(name + ': ' + e.message); console.log(e); } };

T('startGame runs', () => G.startGame(world));
T('hud and button exist', () => { if (!document.getElementById('u2act')) throw Error('no button'); if (!document.getElementById('u2hud')) throw Error('no hud'); });
T('cash is on the screen', () => { if (!/\$/.test(document.getElementById('u2hud').textContent)) throw Error('no cash'); });
T('updateGame x40', () => frames(40));
T('prompt finds the wall', () => { const p = document.getElementById('u2prompt'); if (p.hidden) throw Error('prompt hidden'); if (!/SPRAY/.test(p.textContent)) throw Error('prompt says ' + p.textContent); });
T('the button paints the wall', () => { use(); if (!applied.length) throw Error('nothing applied'); if (!wall.visible) throw Error('wall still blank'); if (applied[0][1] < 64) throw Error('canvas too small: ' + applied[0][1]); });
T('running out of paint is handled', () => { for (let i = 0; i < 8; i++) use(); if (!document.getElementById('u2toast').textContent) throw Error('no message'); });

T('a shop opens', () => {
  P.x = -272.2; P.z = -85.7;                      // Centre Place paint shop
  frames(40);
  const p = document.getElementById('u2prompt');
  if (!/PAINT|SHOP/.test(p.textContent)) throw Error('prompt: ' + p.textContent);
  use();
  if (document.getElementById('u2menu').hidden) throw Error('menu did not open');
  if (!document.querySelectorAll('#u2menu .row').length) throw Error('menu has no rows');
});
T('buying a can works', () => {
  const rows = [...document.querySelectorAll('#u2menu .row')];
  const r = rows.find(b => /One can/.test(b.textContent));
  if (!r) throw Error('no can in the list');
  if (r.disabled) throw Error('can row disabled while holding cash');
  r.dispatchEvent(new win.Event('click', { bubbles: true }));
  if (!document.getElementById('u2hud').textContent.includes('can')) throw Error('hud did not update');
});
T('a station lists every station and travels', () => {
  document.querySelector('#u2menu .x').dispatchEvent(new win.Event('click', { bubbles: true }));
  P.x = -240; P.z = 60; frames(40);
  const p = document.getElementById('u2prompt');
  if (!/TRAIN/.test(p.textContent)) throw Error('prompt: ' + p.textContent);
  use();
  const rows = [...document.querySelectorAll('#u2menu .row')];
  if (rows.length < 3) throw Error('only ' + rows.length + ' listed');
  rows[rows.length - 1].dispatchEvent(new win.Event('click', { bubbles: true }));
});
T('a save point writes the save', () => {
  P.x = -254; P.z = 107; frames(40);
  use();
  const r = [...document.querySelectorAll('#u2menu .row')].find(b => /Sleep/.test(b.textContent));
  if (!r) throw Error('no sleep row');
  r.dispatchEvent(new win.Event('click', { bubbles: true }));
  if (!localStorage.getItem('up2nogood-save-v1')) throw Error('nothing saved');
});
T('swinging with nothing around does not throw', () => {
  document.querySelector('#u2menu .x').dispatchEvent(new win.Event('click', { bubbles: true }));
  P.x = 2000; P.z = 2000; frames(40);
  use();
});
T('a menu holds the player still', () => {
  P.x = -272.2; P.z = -85.7; frames(40);
  use();
  world.keys.u = 1; G.updateGame(.016, world);
  if (world.keys.u !== 0) throw Error('movement key still held');
});
await new Promise(res => setTimeout(res, 200));
T('travel calls go()', () => { if (!went.length) throw Error('go() never called'); });

console.log('\nPASS ' + ok.length + '\nFAIL ' + bad.length);
for (const b of bad) console.log('  ! ' + b);
try { dom.window.close(); } catch (e) { }
process.exit(bad.length ? 1 : 0);
