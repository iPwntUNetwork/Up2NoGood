/* Dump Southern Cross's geometry so it can be drawn without a browser.
   Builds the station exactly as the game does (same code, same survey data), then walks the
   group and writes every triangle with its flat colour to a raw float file:
       node tools/cross_dump.mjs [out.bin]
   tools/cross_render.py turns that into pictures from anywhere inside the station. */
import { build } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';
import fs from 'fs';
import os from 'os';
import path from 'path';

const out = path.join(os.tmpdir(), 'u2-cross-bundle.mjs');
await build({
  stdin: { contents: "export { initCross } from './src/city/cross.js'; export { THREE, gth, phys } from './src/core.js'; export { H } from './src/city/data.js';", resolveDir: process.cwd(), loader: 'js' },
  bundle: true, write: false, format: 'esm', target: 'es2020', outfile: out,
  loader: { '.json': 'json', '.bin': 'binary', '.png': 'dataurl', '.jpg': 'dataurl' }, logLevel: 'error',
}).then(r => fs.writeFileSync(out, r.outputFiles[0].text));

const vc = new VirtualConsole();
vc.on('jsdomError', e => console.log('JSDOM ERR:', e.message));
const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true, virtualConsole: vc });
const win = dom.window;
globalThis.window = win; globalThis.document = win.document; globalThis.matchMedia = win.matchMedia || (q => ({ matches: false, media: q, addEventListener() { }, removeEventListener() { }, addListener() { }, removeListener() { } })); globalThis.location = win.location; globalThis.devicePixelRatio = 1;
const ctx = () => new Proxy({ canvas: { width: 1, height: 1 } }, {
  get: (t, k) => k in t ? t[k] : (k === 'measureText' ? () => ({ width: 40 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() { } }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h }) : typeof k === 'string' ? () => { } : undefined),
  set: (t, k, v) => { t[k] = v; return true; },
});
win.HTMLCanvasElement.prototype.getContext = function () { if (!this._c) this._c = ctx(); return this._c; };
win.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,';

const M = await import(out);
const { THREE, initCross, H, gth, phys } = M;
if (process.argv.includes('--probe')) {
  const X = H.sx;
  const bb = r => { let a = [1e9, 1e9, -1e9, -1e9]; for (const [x, z] of r) { a = [Math.min(a[0], x), Math.min(a[1], z), Math.max(a[2], x), Math.max(a[3], z)]; } return a.map(v => Math.round(v)); };
  const gs = []; for (let x = -1360; x <= -1330; x += 6) for (let z = -450; z <= -230; z += 20) gs.push(+gth(x, z).toFixed(3));
  console.log('hall ground', Math.min(...gs), Math.max(...gs), gs.join(','));
  console.log('conc', bb(X.conc), 'br1', bb(X.br1), 'ld', bb(X.ld), 'pf0', bb(X.pf[0]), 'nPf', X.pf.length, 'sof', X.sof.length, 'st', X.st.length, 'col', X.col.length);
  console.log(JSON.stringify({ cy: X.cy, by: X.by, py: X.py, ry: X.ry, ld: X.ld,
    g: [gth(-1440, -260), gth(-1436, -440), gth(-1340, -340), gth(-1360, -250)],
    counts: { conc: X.conc.length, pf: X.pf.length, col: X.col.length, st: X.st.length, gl: X.gl.length, sof: X.sof.length },
    st: X.st.slice(0, 4) }, null, 1));
  process.exit(0);
}
const mat = new THREE.MeshStandardMaterial({ vertexColors: true });
mat.onBeforeCompile = () => { }; mat.customProgramCacheKey = () => 'x';
const cull = { add: () => ({ visible: true }), remove() { }, };
const city = { group: new THREE.Group(), material: mat, cull, near() { } };
initCross(city, new THREE.Scene());
if (process.argv.includes('--check')) {
  /* the inside has to be there: the shell, the floor, the fit-out, and a way up to the bridge */
  const names = new Set(); let tris = 0;
  city.group.traverse(o => { if (o.isMesh && o.geometry) { names.add(o.name); const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
  const bad = [];
  for (const n of ['fit:cross_hall', 'fit:cross_boards', 'fit:cross_collins', 'fit:cross_bridge', 'fit:cross_spencer']) if (!names.has(n)) bad.push('no ' + n);
  /* the figures that used to fill the concourse are gone with the rest of the people, so the shell,
     the floor and the fit-out are what is left to count */
  if (tris < 60000) bad.push('only ' + (tris | 0) + ' triangles: the station is thin');
  const X = H.sx, foot = phys.ground(-1336.6, -429.6, 0), mid = phys.ground(-1342.5, -429.6, 2.6), top = phys.ground(-1348.3, -429.6, 5.1);
  console.log('triangles', tris | 0, 'meshes', names.size, 'fit groups', [...names].filter(n => n[0] === 'f' && n[1] === 'i').length);
  console.log('escalator foot', foot.toFixed(2), 'mid', mid.toFixed(2), 'top', top.toFixed(2), 'bridge', X.by.toFixed(2));
  if (!(mid > foot + .6 && mid < top - .6)) bad.push('the escalator beside the Spencer Street stair is not walkable');
  if (Math.abs(top - X.by) > .35) bad.push('the escalator does not reach the bridge');
  const hall = phys.ground(-1340, -300, 1.6), plat = phys.ground(-1420, -300, -1.2);
  console.log('hall ground', hall.toFixed(2), 'platform deck', plat.toFixed(2), '(platforms sit at', X.py + ')');
  if (bad.length) { for (const b of bad) console.error('CROSS FAIL: ' + b); process.exit(1); }
  console.log('CROSS OK'); process.exit(0);
}

const tris = [];
let skipped = 0;
city.group.traverse(o => {
  if (!o.isMesh || !o.geometry) return;
  const g = o.geometry, P = g.getAttribute('position'), C = g.getAttribute('color'), I = g.getIndex();
  if (!P) return;
  const n = I ? I.count : P.count, hasC = !!C;
  if (!hasC) { skipped++; return; }
  for (let i = 0; i < n; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = I ? I.getX(i + k) : i + k;
      tris.push(P.getX(v), P.getY(v), P.getZ(v));
    }
    const v0 = I ? I.getX(i) : i;
    tris.push(C.getX(v0), C.getY(v0), C.getZ(v0));
  }
});
const flat = new Float32Array(tris);
const head = new Float32Array(1); head[0] = flat.length / 12;
const fn = process.argv[2] || '/tmp/cross.bin';
fs.writeFileSync(fn, Buffer.concat([Buffer.from(head.buffer), Buffer.from(flat.buffer)]));
console.log('wrote', fn, (flat.length / 12 | 0), 'triangles,', skipped, 'uncoloured meshes skipped,', (fs.statSync(fn).size / 1e6).toFixed(1), 'MB');
