/* Dump the things that get looked at closely as raw triangles, so tools/model_render.py can draw
   them without a browser. Three subjects in one run:
     /tmp/avatar.json  the player
     /tmp/car.json     one traffic car (sedan) and one van
     /tmp/person.json  a few pedestrians
   npm i --no-save jsdom && node tools/model_dump.mjs */
import { build } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';
import fs from 'fs';
import os from 'os';
import path from 'path';

const out = path.join(os.tmpdir(), 'u2-model-bundle.mjs');
const r = await build({
  entryPoints: ['tools/_model_entries.js'], bundle: true, write: false, format: 'esm', target: 'es2020',
  loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.json': 'json', '.bin': 'binary' }, logLevel: 'error',
});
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
const M = await import(out);

/* ---------- collecting triangles ---------- */
const PAINTED = { p_bandana: [.36, .36, .38], p_cap: [.10, .11, .12] };
function trisOfObject(obj, list) {
  const V = new THREE.Vector3();
  obj.traverse(o => {
    if (!o.isMesh && !o.isInstancedMesh) return;
    const g = o.geometry, pos = g.attributes.position, col = g.attributes.color;
    const one = (m, inst) => {
      const p = [];
      for (let i = 0; i < pos.count; i++) { V.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m); p.push([V.x, V.y, V.z]); }
      const idx = g.index, n = idx ? idx.count : pos.count;
      const isDecal = !!o.material.map;
      for (let i = 0; i < n; i += 3) {
        const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
        let cc = [1, 1, 1];
        if (isDecal && PAINTED[o.parent.name]) cc = PAINTED[o.parent.name];
        else if (isDecal) cc = [.85, .85, .80];
        else if (col && inst) cc = [inst.r, inst.g, inst.b];
        else if (col) cc = [(col.getX(a) + col.getX(b) + col.getX(c)) / 3, (col.getY(a) + col.getY(b) + col.getY(c)) / 3, (col.getZ(a) + col.getZ(b) + col.getZ(c)) / 3];
        list.push([p[a], p[b], p[c], cc]);
      }
    };
    if (o.isInstancedMesh) {
      const m = new THREE.Matrix4(), c = new THREE.Color();
      for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, m); m.premultiply(o.matrixWorld); c.setRGB(1, 1, 1); if (o.instanceColor) { const a = o.instanceColor; c.setRGB(a.getX(k), a.getY(k), a.getZ(k)); } one(m, c); }
    } else one(o.matrixWorld, null);
  });
  return list;
}
/* the Fig class is raw arrays, no three geometry */
function trisOfFig(f, list, slots) {
  const slotOf = k => (slots && slots[f.a[k * 2]]) || [1, 1, 1];
  for (let i = 0; i < f.i.length; i += 3) {
    const A = f.i[i], B = f.i[i + 1], C = f.i[i + 2];
    const p = k => [f.p[k * 3], f.p[k * 3 + 1], f.p[k * 3 + 2]];
    const c = [0, 1, 2].map(k => (f.c[A * 3 + k] * slotOf(A)[k] + f.c[B * 3 + k] * slotOf(B)[k] + f.c[C * 3 + k] * slotOf(C)[k]) / 3);
    list.push([p(A), p(B), p(C), c]);
  }
  return list;
}

/* ---------- the player ---------- */
{
  const scene = new THREE.Scene();
  const A = M.buildAvatar(scene);
  A.update(.016, { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0 }, 'idle');
  scene.updateMatrixWorld(true);
  const tris = trisOfObject(scene, []);
  fs.writeFileSync('/tmp/avatar.json', JSON.stringify(tris));
  console.log('avatar', tris.length);
}

/* ---------- the player on a Lime bike, and on a scooter ---------- */
for (const [fn, type, yaw, lean] of [['/tmp/ride_bike.json', 'bike', Math.PI / 2, 0], ['/tmp/ride_lean.json', 'bike', Math.PI / 2, .45], ['/tmp/ride_scooter.json', 'scooter', Math.PI / 2, 0]]) {
  const scene = new THREE.Scene();
  const A = M.buildAvatar(scene);
  const spec = M.SPEC[type];
  A.update(.016, { x: 0, y: 0, z: 0, yaw, vx: 0, vz: 0 }, 'ride', { spec, lean });
  /* the bike itself, placed exactly as ride.js places it */
  const bike = new THREE.Mesh(M.geoFor(type), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  bike.position.set(0, .13, 0);
  bike.rotation.order = 'YXZ'; bike.rotation.set(lean, -(yaw - Math.PI / 2), 0);
  scene.add(bike);
  scene.updateMatrixWorld(true);
  const tris = trisOfObject(scene, []);
  const box = { x: [1e9, -1e9], y: [1e9, -1e9], z: [1e9, -1e9] };
  for (const t of tris) for (const p of t.slice(0, 3)) for (let k = 0; k < 3; k++) {
    const ax = 'xyz'[k];
    box[ax][0] = Math.min(box[ax][0], p[k]); box[ax][1] = Math.max(box[ax][1], p[k]);
  }
  fs.writeFileSync(fn, JSON.stringify(tris));
  console.log(fn, tris.length, 'top', box.y[1].toFixed(2), 'low', box.y[0].toFixed(2));
  /* the rider must actually be on the bike, not floating above it or buried in it */
  if (box.y[0] < -.02 || box.y[1] < 1.2 || box.y[1] > 2.1) { console.error('RIDE FAIL ' + type + ': body spans y ' + box.y[0].toFixed(2) + '..' + box.y[1].toFixed(2)); process.exitCode = 1; }
}

/* ---------- traffic cars ---------- */
{
  for (const [fn, colour, kind] of [['/tmp/car_sedan.json', '#c9d0d3', 'sedan'], ['/tmp/car_van.json', '#3f5d7a', 'van'], ['/tmp/car_hatch.json', '#b8423a', 'hatch']]) {
    const scene = new THREE.Scene();
    scene.add(M.makeCar(colour, kind).g);
    scene.updateMatrixWorld(true);
    const tris = trisOfObject(scene, []);
    /* a broken loft shows up as a car that is the wrong size or floats off the road */
    const box = { x: [1e9, -1e9], y: [1e9, -1e9], z: [1e9, -1e9] };
    for (const t of tris) for (const p of t.slice(0, 3)) for (let k = 0; k < 3; k++) {
      const v = p[k], ax = 'xyz'[k];
      box[ax][0] = Math.min(box[ax][0], v); box[ax][1] = Math.max(box[ax][1], v);
    }
    const L = box.x[1] - box.x[0], W = box.z[1] - box.z[0];
    const say = m => { console.error('CAR FAIL ' + kind + ': ' + m); process.exitCode = 1; };
    if (L < 3.6 || L > 6.2) say('length ' + L.toFixed(2));
    if (W < 1.6 || W > 2.3) say('width ' + W.toFixed(2));
    if (Math.abs(box.y[0]) > .06) say('sits at y ' + box.y[0].toFixed(3) + ', not on the road');
    if (box.y[1] < 1.3 || box.y[1] > 2.3) say('height ' + box.y[1].toFixed(2));
    if (tris.length > 3200) say('too many triangles: ' + tris.length);
    fs.writeFileSync(fn, JSON.stringify(tris));
    console.log(fn, tris.length, 'L', L.toFixed(2), 'W', W.toFixed(2), 'H', box.y[1].toFixed(2));
  }
}

/* ---------- the police ---------- */
{
  const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  const list = [];
  for (const [look, slots, dx] of [[M.COP_LOOK, ['#f0c9a4', '#2b3d6d', '#1b2745', '#2a1d16', '#141d33', '#ffffff'], -0.7],
                                   [M.PSO_LOOK, ['#c68d62', '#2b3d6d', '#1b2745', '#16161a', '#141d33', '#ffffff'], 0.7]]) {
    const f = M.figureOf(look, 0);
    for (let i = 0; i < f.p.length / 3; i++) f.p[i * 3] += dx;
    trisOfFig(f, list, slots.map(hex));
  }
  fs.writeFileSync('/tmp/cop.json', JSON.stringify(list));
  console.log('police', list.length);
}

/* ---------- pedestrians ---------- */
{
  const list = [];
  for (let t = 0; t < M.CAST.length; t++) {
    for (const lo of [0]) {
      const f = M.figure(t, lo);
      for (let i = 0; i < f.p.length / 3; i++) f.p[i * 3] += (t % 5) * 1.05 - 2.1;
      trisOfFig(f, list);
    }
  }
  fs.writeFileSync('/tmp/person.json', JSON.stringify(list));
  console.log('people', list.length);
}
process.exit(0);
