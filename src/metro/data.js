/* The wider network: index of lines, stations and names, and one packed tile per 384 m square.
   Tiles sit in the page as inert text (id m0, m1 ...) and are only unpacked when the player comes near. */
import { gunzipSync, inflateSync } from 'fflate';
import bin from './index.bin';
const raw = gunzipSync(bin), hl = new DataView(raw.buffer, raw.byteOffset).getInt32(0, true);
export const M = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl)));
const ints = new Int32Array(raw.buffer.slice(raw.byteOffset + 4 + hl, raw.byteOffset + raw.byteLength));
export const run = r => ints.subarray(r[0], r[0] + r[1]);
export const TS = M.ts, GN = M.gn, CELL = TS / GN, G1 = GN + 1;
export const ids = new Map(); { const t = run(M.tiles); for (let k = 0; k < t.length; k += 3) ids.set(t[k] * 65536 + t[k + 1], t[k + 2]); }
export const tk = (i, j) => i * 65536 + j;
export const has = (x, z) => ids.has(tk(Math.floor(x / TS), Math.floor(z / TS)));
const B64 = new Uint8Array(128); 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c, i) => { B64[c.charCodeAt(0)] = i; });
function bytes(s) { const n = s.length, o = new Uint8Array(n * 3 >> 2); let p = 0; for (let i = 0; i < n; i += 4) { const a = B64[s.charCodeAt(i)] << 18 | B64[s.charCodeAt(i + 1)] << 12 | (i + 2 < n ? B64[s.charCodeAt(i + 2)] << 6 : 0) | (i + 3 < n ? B64[s.charCodeAt(i + 3)] : 0); o[p++] = a >> 16; if (p < o.length) o[p++] = a >> 8 & 255; if (p < o.length) o[p++] = a & 255; } return o; }
/* everything inside a tile is in metres from its north-west corner (x east-ish, z south-ish) */
export function decode(i, j) {
  const id = ids.get(tk(i, j)); if (id === undefined || id < 0) return null; const el = document.getElementById('m' + id); if (!el) return null;
  const b = inflateSync(bytes(el.textContent.trim())); let p = 0; const I = () => { let v = 0, s = 1, c; do { c = b[p++]; v += (c & 127) * s; s *= 128; } while (c > 127); return v % 2 ? -(v + 1) / 2 : v / 2; };
  const line = (m, q) => { const n = I(), o = new Array(n), c = new Array(m).fill(0); for (let k = 0; k < n; k++) { const e = new Array(m); for (let a = 0; a < m; a++) { c[a] += I(); e[a] = c[a] / q; } o[k] = e; } return o; }, many = f => Array.from({ length: I() }, f);
  const t = { i, j, x0: i * TS, z0: j * TS }, mix = I(), n = G1 * G1, H = new Int32Array(n); for (let k = 0; k < n; k++) { const d = I(), x = k % G1, y = k / G1 | 0; H[k] = d + (x ? H[k - 1] : 0) + (y ? H[k - G1] : 0) - (x && y ? H[k - G1 - 1] : 0); } t.h = Float32Array.from(H, v => v / 10);
  t.in = null; if (mix) { t.in = new Uint8Array(n); for (let k = 0; k < n; k++) t.in[k] = I(); }
  t.cover = many(() => { const k = I(), m = I(); return { k, r: Array.from({ length: m }, () => line(2, 4)) }; });
  t.roads = many(() => { const c = I(), w = I() / 5, n = I(), f = I(), s = I() / 4; return { c, w, n, one: f & 1, shop: f >> 1 & 1, minor: f >> 2 & 1, set: s, p: line(2, 5) }; });
  t.bridges = many(() => { const c = I(), w = I() / 5, n = I(), one = I(); return { c, w, n, one, p: line(3, 10) }; });
  t.rail = many(() => { const f = I(); return { tram: f & 1, k: f >> 1 & 3, el: f >> 3 & 1, main: f >> 4 & 1, p: line(3, 20) }; });
  t.mouth = many(() => ({ x: I() / 10, z: I() / 10, y: I() / 10, a: I() / 100 }));
  { const m = I(), col = q => { const o = new Float32Array(m); for (let k = 0; k < m; k++) o[k] = I() / q; return o; }, sum = q => { const o = new Float32Array(m); let c = 0; for (let k = 0; k < m; k++) { c += I(); o[k] = c / q; } return o; }; t.bl = m ? { n: m, x: sum(4), z: sum(4), a: col(4), b: col(4), an: col(180 / Math.PI), h: col(4), k: col(1) } : { n: 0 }; }
  t.out = many(() => { const k = I(), h = I() / 4, m = I(); return { k, h, r: Array.from({ length: m }, () => line(2, 5)) }; });
  t.plats = many(() => { const tram = I(), n = I(), m = I(), r = Array.from({ length: m }, () => line(2, 10)); return { tram, n, r, x: I() / 10, z: I() / 10, a: I() / 1000, f0: I() / 10000, f1: I() / 100, st: many(() => ({ x: I() / 10, z: I() / 10, a: I() / 1000, L: I() / 10, w: I() / 10, y0: I() / 50, y1: I() / 50, stair: I() })) }; });
  t.stops = many(() => ({ x: I() / 10, z: I() / 10, n: I() })); t.sig = many(() => [I() / 10, I() / 10]);
  t.lx = many(() => ({ x: I() / 10, z: I() / 10, y: I() / 50, a: I() / 100, w: I() / 10, c: I() }));
  t.council = I(); { const m = I(), X = new Float32Array(m), Z = new Float32Array(m), h = new Uint8Array(m); let c = 0; for (let k = 0; k < m; k++) { c += I(); X[k] = c / 4; } c = 0; for (let k = 0; k < m; k++) { c += I(); Z[k] = c / 4; } for (let k = 0; k < m; k++) h[k] = I(); t.trees = { n: m, x: X, z: Z, h }; }
  return t;
}
/* the detailed city keeps its own ground: a 4 m mask tells the two apart */
const MK = 4, X0 = Math.floor(Math.min(...M.ground.flat().map(p => p[0])) / MK) * MK - MK, Z0 = Math.floor(Math.min(...M.ground.flat().map(p => p[1])) / MK) * MK - MK, X1 = Math.max(...M.ground.flat().map(p => p[0])) + MK, Z1 = Math.max(...M.ground.flat().map(p => p[1])) + MK, MW = Math.ceil((X1 - X0) / MK), MHt = Math.ceil((Z1 - Z0) / MK), mask = new Uint8Array(MW * MHt);
for (let j = 0; j < MHt; j++) { const z = Z0 + (j + .5) * MK; for (const r of M.ground) { const xs = []; for (let a = r.length - 1, b = 0; b < r.length; a = b++) { const p = r[a], q = r[b]; if ((p[1] > z) !== (q[1] > z)) xs.push(p[0] + (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1])); } xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - X0) / MK - .5)); i < MW && X0 + (i + .5) * MK < xs[k + 1]; i++) mask[j * MW + i] = 1; } }
export const CB = [X0, Z0, X1, Z1];
export function inCity(x, z) { const i = Math.floor((x - X0) / MK), j = Math.floor((z - Z0) / MK); return i >= 0 && j >= 0 && i < MW && j < MHt && mask[j * MW + i] === 1; }
/* ground height of a loaded tile, on exactly the triangles that are drawn */
export const live = new Map();
export function tileH(t, x, z) { let u = x / CELL, v = z / CELL; u = u < 0 ? 0 : u > GN - 1e-4 ? GN - 1e-4 : u; v = v < 0 ? 0 : v > GN - 1e-4 ? GN - 1e-4 : v; const i = u | 0, j = v | 0, k = j * G1 + i, h = t.h, a = h[k], b = h[k + 1], c = h[k + G1], d = h[k + G1 + 1]; u -= i; v -= j; return u >= v ? a + u * (b - a) + v * (d - b) : a + v * (c - a) + u * (d - c); }
export function mh(x, z) { const i = Math.floor(x / TS), j = Math.floor(z / TS), t = live.get(tk(i, j)); return t ? tileH(t, x - t.x0, z - t.z0) : undefined; }
