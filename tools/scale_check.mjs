/* Is the model to scale? This measures the parts of it that can be measured against a real-world
   dimension and prints the numbers next to what they should be.

   The packed data (src/city.bin, src/metro/index.bin) came from survey sources — OSM footprints, City
   of Melbourne heights, Vicmap terrain — so the survey itself is taken as given here. What this checks
   is that the model puts those metres where they belong, and that the hand-modelled parts (the
   landmarks in src/city/marks.js) do not contradict the survey under them.

       node tools/scale_check.mjs        (or: npm run test:scale)

   Expectations live in scale.reference.json: edit that file to add a dimension from a blueprint or a
   plans register, and this will hold the model to it from then on. */
import fs from 'fs';
import zlib from 'zlib';

const REF = JSON.parse(fs.readFileSync('scale.reference.json', 'utf8'));
const CHAIN = 20.1168;                      // metres in a surveyor's chain

/* ---------- the packed city ---------- */
const raw = zlib.gunzipSync(fs.readFileSync('src/city.bin'));
const hl = raw.readInt32LE(0), H = JSON.parse(raw.subarray(4, 4 + hl).toString());
const K = { i2: Int16Array, u2: Uint16Array, i4: Int32Array, u4: Uint32Array, u1: Uint8Array, f4: Float32Array };
const base = 4 + hl, buf = raw.buffer.slice(raw.byteOffset + base, raw.byteOffset + raw.length);
const arr = r => new K[r[0]](buf, r[1], r[2]);

/* buildings: footprint rings, base and top, in metres (/20 for cm, /10 for dm as src/city/tiles.js reads them) */
const B = (() => {
  const R = arr(H.b.rows), XY = arr(H.b.xy), out = []; let p = 0;
  for (let k = 0; k < H.b.n; k++) {
    const o = k * 8, n = R[o], ring = [];
    for (let i = 0; i < n; i++) ring.push([XY[p++] / 20, XY[p++] / 20]);
    for (let q = 0; q < R[o + 1]; q++) { const m = XY[p++]; p += m * 2; }
    let x = 0, z = 0;
    for (const q of ring) { x += q[0]; z += q[1]; }
    out.push({ x: x / n, z: z / n, ring, y0: R[o + 2] / 10, y1: R[o + 3] / 10 });
  }
  return out;
})();

/* the middle crossing of a named street with a straight cut line */
function crossing(name, axis, at) {
  const hits = [];
  for (const [n, , lines] of H.streets) {
    if (n !== name) continue;
    for (const ln of lines) for (let i = 1; i < ln.length; i++) {
      const a = ln[i - 1], b = ln[i];
      const a1 = axis === 'x' ? a[0] : a[1], b1 = axis === 'x' ? b[0] : b[1];
      if ((a1 - at) * (b1 - at) > 0 || Math.abs(b1 - a1) < 1e-9) continue;
      const t = (at - a1) / (b1 - a1);
      hits.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  hits.sort((p, q) => (axis === 'x' ? p[1] - q[1] : p[0] - q[0]));
  return hits.length ? hits[hits.length >> 1] : null;
}

/* the width of a street: the nearest building face either side of its centreline, measured across it */
function reserve(name, axis, at) {
  const c = crossing(name, axis, at);            // a point on the centreline
  if (!c) return null;
  const [cx, cz] = c, measureX = axis === 'z';   // cutting at z means the street runs north-south
  let a = Infinity, b = Infinity;
  for (const bb of B) for (const [x, z] of bb.ring) {
    if (Math.abs((measureX ? z : x) - (measureX ? cz : cx)) > 12) continue;
    const d = measureX ? x - cx : z - cz;
    if (d > .4 && d < a) a = d;
    if (d < -.4 && -d < b) b = -d;
  }
  return a + b;
}

/* ---------- report ---------- */
let bad = 0;
const T = (name, value, want, tol, unit = 'm') => {
  const ok = want === null ? true : Math.abs(value - want) <= tol;
  const line = (ok ? 'PASS ' : 'FAIL ') + name.padEnd(46)
    + value.toFixed(2).padStart(8) + ' ' + unit + (want === null ? '' : '   want ' + want.toFixed(2) + ' ± ' + tol);
  if (!ok) bad++;
  console.log(line);
};

console.log('# grid — the streets are 1.5 chains (30.18 m) and the blocks 10 chains (201.17 m) on the long side');

/* north–south streets: spring, exhibition, russell, swanston, elizabeth, queen, william, king, spencer */
const ns = REF.grid.northSouth;
const xs = ns.map(n => { const c = crossing(n, 'z', REF.grid.cutZ); return c ? [n, c[0]] : null; }).filter(Boolean);
const pitches = xs.slice(1).map((p, i) => Math.abs(p[1] - xs[i][1]));
const pitch = pitches.slice().sort((a, b) => a - b)[pitches.length >> 1];
T('north–south street pitch (block + street)', pitch, REF.grid.pitch, REF.grid.pitchTol);
for (let i = 1; i < xs.length; i++) {
  const d = Math.abs(xs[i][1] - xs[i - 1][1]);
  if (Math.abs(d - pitch) > REF.grid.pitchTol * 2) console.log('  note: ' + xs[i - 1][0] + ' → ' + xs[i][0] + ' is ' + d.toFixed(2) + ' m');
}
/* the long side of the grid, Flinders to La Trobe, which is about a kilometre */
const fl = crossing('Flinders Street', 'x', REF.grid.cutX), lt = crossing('La Trobe Street', 'x', REF.grid.cutX);
if (fl && lt) T('Flinders St → La Trobe St', Math.abs(lt[1] - fl[1]), REF.grid.flindersToLaTrobe, REF.grid.flindersTol);

for (const [name, cut] of REF.grid.reserves) {
  const w = reserve(name, cut[0], cut[1]);
  if (w) T('street reserve — ' + name, w, REF.grid.street, REF.grid.streetTol);
}

/* ---------- water ---------- */
const ring = H.river;
const widths = [];
for (const X of REF.water.cuts) {
  const zs = [];
  for (let i = 1; i < ring.length; i++) {
    const [ax, az] = ring[i - 1], [bx, bz] = ring[i];
    if ((ax - X) * (bx - X) <= 0 && Math.abs(bx - ax) > 1e-9) zs.push(az + (bz - az) * (X - ax) / (bx - ax));
  }
  zs.sort((a, b) => a - b);
  if (zs.length >= 2) widths.push(zs[zs.length - 1] - zs[0]);
}
if (widths.length) {
  const mean = widths.reduce((a, b) => a + b, 0) / widths.length;
  T('Yarra width across the CBD (mean of ' + widths.length + ')', mean, REF.water.width, REF.water.widthTol);
  console.log('  ' + widths.map(w => w.toFixed(1)).join(', ') + ' m at x = ' + REF.water.cuts.join(', '));
}

/* ---------- the wider network ---------- */
const idx = zlib.gunzipSync(fs.readFileSync('src/metro/index.bin'));
const h2 = idx.readInt32LE(0), M = JSON.parse(idx.subarray(4, 4 + h2).toString());
T('metro tile edge', M.ts, REF.network.tile, 0.001);
T('metro height cell inside a tile', M.ts / M.gn, REF.network.cell, 0.001);
const tl = fs.readFileSync('src/metro/tiles.txt', 'utf8').trim().split('\n');
T('metro tiles in tiles.txt', tl.length, REF.network.tiles, 0, 'of them');

/* ---------- landmarks against the survey under them ---------- */
/* the packed heights are roof heights from the survey: a spire or a dome on top of a roof is not in
   them, so this reports rather than fails — a landmark shorter than its own building would be a bug */
const marks = [...fs.readFileSync('src/city/marks.js', 'utf8')
  .matchAll(/\{ n: '([a-z_0-9]+)', x: (-?[\d.]+), z: (-?[\d.]+), r: ([\d.]+), top: ([\d.]+)/g)]
  .map(m => ({ n: m[1], x: +m[2], z: +m[3], r: +m[4], top: +m[5] }));

const inRing = (ring, x, z) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
};
/* the tallest packed building whose footprint holds the landmark — the one it stands in */
const under = m => {
  let best = 0, near = null, nearD = Infinity;
  for (const b of B) {
    if (b.ring.length > 2 && inRing(b.ring, m.x, m.z)) best = Math.max(best, b.y1);
    const d = Math.hypot(b.x - m.x, b.z - m.z);
    if (d < m.r && d < nearD) { nearD = d; near = b; }
  }
  return best || (near ? near.y1 : 0);
};
console.log('# landmarks — hand-modelled tops against the survey building they stand in');
let short = 0;
for (const m of marks) {
  const h = under(m);
  if (h && m.top < h - 0.5) { short++; bad++; console.log('FAIL ' + m.n.padEnd(24) + ' top ' + m.top + ' m is under its own building at ' + h.toFixed(1) + ' m'); }
}
if (!short) console.log('PASS every landmark reaches at least the building it stands in');
console.log('  ' + Object.keys(REF.landmarks || {}).length + ' landmark heights given in scale.reference.json');

/* landmark heights that a blueprint provided: { mark_name: metres above ground } */
for (const [n, v] of Object.entries(REF.landmarks || {})) {
  const m = marks.find(q => q.n === n);
  if (!m) { console.log('FAIL no landmark called ' + n + ' in src/city/marks.js'); bad++; continue; }
  const base = under(m);                                    /* the survey roof the top is measured from */
  T('landmark top — ' + n, m.top - (base ? 0 : 0), v, REF.landmarkTol || 2);
}

console.log(bad ? 'SCALE: ' + bad + ' out' : 'SCALE OK');
process.exit(bad ? 1 : 0);
