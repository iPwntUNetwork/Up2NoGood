/* Dump the player body as triangles, so tools/avatar_render.py can draw it without a browser.
   npm i --no-save jsdom && node tools/avatar_dump.mjs  ->  /tmp/avatar.json */
import { build } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';
import fs from 'fs';
import os from 'os';
import path from 'path';

const out = path.join(os.tmpdir(), 'u2-avatar-bundle.mjs');
const r = await build({ entryPoints: ['src/game/avatar.js'], bundle: true, write: false, format: 'esm', target: 'es2020', loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.json': 'json', '.bin': 'binary' }, logLevel: 'error' });
fs.writeFileSync(out, r.outputFiles[0].text);

const vc = new VirtualConsole();
const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true, virtualConsole: vc });
const win = dom.window;
const put = (k, v) => { try { Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); } catch (e) { } };
put('window', win); put('document', win.document); put('navigator', win.navigator);
put('matchMedia', win.matchMedia ? win.matchMedia.bind(win) : () => ({ matches: false }));
put('HTMLCanvasElement', win.HTMLCanvasElement); put('Element', win.Element); put('HTMLElement', win.HTMLElement); put('Node', win.Node);
put('getComputedStyle', win.getComputedStyle.bind(win)); put('requestAnimationFrame', cb => setTimeout(() => cb(16), 0));
put('localStorage', win.localStorage); put('CustomEvent', win.CustomEvent); put('Event', win.Event);
put('location', win.location); put('devicePixelRatio', 1);
globalThis.self = win; globalThis.addEventListener = win.addEventListener.bind(win);
const grad = { addColorStop() { } };
const ctx = () => new Proxy({ canvas: { width: 1, height: 1 } }, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => grad;
    if (k === 'measureText') return () => ({ width: 60 });
    if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 });
    return () => grad;
  }, set(t, k, v) { t[k] = v; return true; },
});
win.HTMLCanvasElement.prototype.getContext = function () { if (!this._c) this._c = ctx(); return this._c; };

const THREE = await import('three');
const G = await import(out);

const scene = new THREE.Scene();
const A = G.buildAvatar(scene);
const P = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0 };
A.update(.016, P, 'idle');
scene.updateMatrixWorld(true);

/* a flat colour for the painted parts: the canvas is a stub in here */
const PAINTED = { p_bandana: [.36, .36, .38], p_cap: [.10, .11, .12] };
const tris = [];
A.root.traverse(o => {
  if (!o.isMesh) return;
  const g = o.geometry, pos = g.attributes.position, col = g.attributes.color;
  const m = o.matrixWorld, nm = new THREE.Matrix3().getNormalMatrix(m);
  const isDecal = !!o.material.map;
  const key = o.parent.name;
  const V = new THREE.Vector3();
  const p = [];
  for (let i = 0; i < pos.count; i++) { V.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m); p.push([V.x, V.y, V.z]); }
  const idx = g.index;
  const n = idx ? idx.count : pos.count;
  for (let i = 0; i < n; i += 3) {
    const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
    let cc = [1, 1, 1];
    if (isDecal && PAINTED[key]) cc = PAINTED[key];
    else if (col && !isDecal) cc = [(col.getX(a) + col.getX(b) + col.getX(c)) / 3, (col.getY(a) + col.getY(b) + col.getY(c)) / 3, (col.getZ(a) + col.getZ(b) + col.getZ(c)) / 3];
    else if (isDecal) cc = [.85, .85, .80];
    tris.push([p[a], p[b], p[c], cc]);
  }
});
fs.writeFileSync('/tmp/avatar.json', JSON.stringify(tris));
console.log('triangles', tris.length);
process.exit(0);
