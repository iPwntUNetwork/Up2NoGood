import { stdMat, LOW, LITE } from './quality.js';
import * as THREE from 'three';
import W from './world.json';
import { cth, H } from './city/data.js';
import { inCity, mh } from './metro/data.js';
export { W, THREE };
/* ---------- deterministic random ---------- */
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/* ---------- terrain ---------- */
const T = W.terrain; const TD = Float32Array.from(T.d, v => v / 100);
export const inCore = (x, z) => x > -402 && z > -104 && z < 170 && x < (z < 46 ? 108 : 100);
/* street level: the Collins Street viaduct counts as street, gth is the bare ground below it */
const BR = H.sx && H.sx.br;
export function th(x, z) {
  if (BR && x < BR.x1 && x > BR.x0 && z > BR.z0 && z < BR.z1) { const i = Math.min((x - BR.x0) / BR.dx, BR.h.length - 1.001), k = i | 0; return BR.h[k] + (BR.h[k + 1] - BR.h[k]) * (i - k); }
  return gth(x, z);
}
export const inYard = (x, z) => !!BR && x < -1330 && x > -1560 && z < -224 && z > -640 && H.sx.yard.some(r => inRing(r, x, z));
export const inCross = (x, z) => !!BR && x < -1322 && x > -1560 && z < -222 && z > -476;
export function gth(x, z) {
  if (!inCore(x, z)) { if (!inCity(x, z)) { const h = mh(x, z); if (h !== undefined) return h; } return cth(x, z); }
  x = clamp(x - T.x0, 0, T.w - 1.001); z = clamp(z - T.z0, 0, T.h - 1.001);
  const i = x | 0, j = z | 0, u = x - i, v = z - j, k = j * T.w + i;
  return (TD[k] * (1 - u) + TD[k + 1] * u) * (1 - v) + (TD[k + T.w] * (1 - u) + TD[k + T.w + 1] * u) * v;
}
export function interp(x, xs, ys) { if (x <= xs[0]) return ys[0]; for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return lerp(ys[i - 1], ys[i], (x - xs[i - 1]) / (xs[i] - xs[i - 1])); return ys[ys.length - 1]; }
export const railY = x => interp(x, [-450, -400, -360, -300, -240, -160], [-5.0, -5.35, -5.7, -6.05, -6.4, -6.4]);
export const platY = x => railY(x) + 1.08;
export const concY = z => interp(z, [62, 84, 104, 124, 170], [-1.15, -.9, -.42, -.05, .1]);
export function inRing(r, x, z) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
export function bbox(r) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of r) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); } return [a, b, c, d]; }
/* ---------- physics: walkable decks + vertical wall segments + posts ---------- */
export const phys = {
  decks: [], cells: new Map(), S: 4, dg: new Map(), holes: new Map(),
  /* u: 1 = underground floor (only used once the player is below street level) */
  deck(ring, y, u = 0) { const d = { r: ring, b: bbox(ring), y: typeof y === 'function' ? y : () => y, u }; this.decks.push(d); this.grid(this.dg, d); return d; },
  /* stair wells and escalator shafts: the street surface does not exist inside these rings */
  hole(ring, y0 = -99, y1 = 99) { this.grid(this.holes, { r: ring, b: bbox(ring), y0, y1 }); },
  ceils: new Map(), gu: 0, u: 0, th: (x, z) => th(x, z),
  ceiling(ring, y) { const r = ring.map(p => [p[0], p[1]]); this.grid(this.ceils, { r, b: bbox(r), y }); },
  ceilAt(x, z, y) { let m = 1e9; const a = this.ceils.get(this.key(Math.floor(x / 16), Math.floor(z / 16))); if (a) for (const c of a) { const b = c.b; if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue; const h = c.y(x, z); if (h > y && h < m && inRing(c.r, x, z)) m = h; } return m; },
  nearHole(x, z, r) { for (const [i, j] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (this.inHole(x + i, z + j, null)) return true; return false; },
  grid(m, d) { for (let i = Math.floor(d.b[0] / 16); i <= Math.floor(d.b[1] / 16); i++) for (let j = Math.floor(d.b[2] / 16); j <= Math.floor(d.b[3] / 16); j++) { const k = this.key(i, j); let a = m.get(k); if (!a) m.set(k, a = []); a.push(d); } },
  inHole(x, z, y = 0) { const a = this.holes.get(this.key(Math.floor(x / 16), Math.floor(z / 16))); if (a) for (const h of a) if ((y === null || (y > h.y0 && y < h.y1)) && x > h.b[0] && x < h.b[1] && z > h.b[2] && z < h.b[3] && inRing(h.r, x, z)) return true; return false; },
  key(i, j) { return i * 65536 + j; }, /* the wider network adds its own walls, floors and edges here */ more: null,
  put(o, x0, x1, z0, z1) { this.last = o; for (let i = Math.floor(x0 / 4); i <= Math.floor(x1 / 4); i++) for (let j = Math.floor(z0 / 4); j <= Math.floor(z1 / 4); j++) { const k = this.key(i, j); let a = this.cells.get(k); if (!a) this.cells.set(k, a = []); a.push(o); } },
  seg(ax, az, bx, bz, y0 = -9.5, y1 = 99, cam = true, u = 0) { this.put({ t: 0, ax, az, bx, bz, y0, y1, cam, u }, Math.min(ax, bx) - 1, Math.max(ax, bx) + 1, Math.min(az, bz) - 1, Math.max(az, bz) + 1); },
  /* returns its edges, so a parked car can take its own collider with it when it is driven off */
  ring(r, y0, y1, cam, u) { const out = []; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; this.seg(a[0], a[1], b[0], b[1], y0, y1, cam, u); out.push(this.last); } return out; },
  kill(edges) { if (edges) for (const e of edges) e.dead = 1; },
  post(x, z, rad, y0 = -9.5, y1 = 99, u = 0) { this.put({ t: 1, x, z, rad, y0, y1, u }, x - rad - 1, x + rad + 1, z - rad - 1, z + rad + 1); },
  ground(x, z, y) {
    let best = -1e9; const core = inCore(x, z), t = gth(x, z);
    if (core && (inRing(W.trench, x, z) || (x < -162 && inRing(W.concourse, x, z)) || (x > -222 && inRing(W.station, x, z)))) { best = railY(x); if (y < best - 1.65 || this.inHole(x, z, best)) best = -1e9; } else if (y > t - 1.2 && !this.inHole(x, z, t)) best = t; this.gu = 0;
    let a = this.dg.get(this.key(Math.floor(x / 16), Math.floor(z / 16))); if (this.more) { if (!this.more.land(x, z)) return -1e9; const m = this.more.decks(x, z); if (m) a = a ? a.concat(m) : m; } if (a) for (const d of a) { const b = d.b; if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue; const h = d.y(x, z); if (h > best && h <= y + .7 && (d.t ? d.t(x, z) : inRing(d.r, x, z)) && (d.u || !this.inHole(x, z, h))) { best = h; this.gu = d.u; } }
    return best;
  },
  near(x, z) { const k = this.key(Math.floor(x / 4), Math.floor(z / 4)), a = this.cells.get(k), m = this.more && this.more.walls(x, z, k); return a ? (m ? a.concat(m) : a) : m || []; },
  resolve(p, r, y) {
    for (let it = 0; it < 4; it++) {
      let hit = false;
      for (const o of this.near(p.x, p.z)) {
        if (o.dead || (p.u ? !o.u : o.u === 1)) continue; if (o.y1 < y + .35 || o.y0 > y + 1.7) continue;
        let cx, cz, rr = r;
        if (o.t) { cx = o.x; cz = o.z; rr += o.rad; } else { const dx = o.bx - o.ax, dz = o.bz - o.az, l = dx * dx + dz * dz || 1e-9, t = clamp(((p.x - o.ax) * dx + (p.z - o.az) * dz) / l, 0, 1); cx = o.ax + dx * t; cz = o.az + dz * t; }
        const ex = p.x - cx, ez = p.z - cz, d = Math.hypot(ex, ez);
        if (d < rr && d > 1e-6) { if (o.bank && this.more && this.more.over(p.x, p.z, p.x - ex / d * (d + 1.2), p.z - ez / d * (d + 1.2), y)) continue; p.x += ex / d * (rr - d); p.z += ez / d * (rr - d); hit = true; }
      }
      if (!hit) break;
    }
  },
  /* fraction of the ray (x,z)->(x+dx,z+dz) that is free, for camera pull-in */
  ray(x, z, dx, dz, y) {
    let best = 1; const L = Math.hypot(dx, dz), seen = new Set(), n = Math.ceil(L / 2) + 1;
    for (let s = 0; s <= n; s++) for (const o of this.near(x + dx * s / n, z + dz * s / n)) {
      if (o.dead || o.t || seen.has(o) || !o.cam || (this.u ? !o.u : o.u === 1)) continue; seen.add(o); if (o.y1 < y || o.y0 > y) continue;
      const ex = o.bx - o.ax, ez = o.bz - o.az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
      const qx = o.ax - x, qz = o.az - z, t = (qx * ez - qz * ex) / den, u = (qx * dz - qz * dx) / den;
      if (t > 0 && t < best && u >= -.01 && u <= 1.01) best = t;
    }
    return best;
  }
};
/* ---------- textures ---------- */
function canvas(n, m = n) { const c = document.createElement('canvas'); c.width = n; c.height = m; return [c, c.getContext('2d')]; }
/* small devices: big pictures at half size, and the canvas is let go once the GPU has it */
export const slim = c => { if (!LITE || c.width <= 512) return c; const h = document.createElement('canvas'); h.width = c.width >> 1; h.height = c.height >> 1; const x = h.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, h.width, h.height); c.width = c.height = 1; return h; }, letGo = t => { if (LITE) t.onUpdate = () => { t.image.width = t.image.height = 1; t.onUpdate = null; }; return t; };
function tex(c, srgb = true) { c = slim(c); const t = letGo(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
const g8 = v => { v = Math.round(clamp(v, 0, 255)); return `rgb(${v},${v},${v})`; };
function speck(x, n, k, a, r) { for (let i = 0; i < k; i++) { x.fillStyle = r() < .5 ? `rgba(0,0,0,${a * r()})` : `rgba(255,255,255,${a * r()})`; const s = 1 + r() * 2.4; x.fillRect(r() * n, r() * n, s, s); } }
function blotch(x, n, k, a, r, R = 90) { for (let i = 0; i < k; i++) { const px = r() * n, py = r() * n, rd = R * (.4 + r()), c = r() < .5 ? '0,0,0' : '255,255,255'; for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, rd); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(px + ox - rd, py + oy - rd, rd * 2, rd * 2); } } }
function rr(x, a, b, w, h, r) { x.beginPath(); x.roundRect(a, b, w, h, r); x.fill(); }
function blocks(n, cols, rows, gap, lo, hi, joint, off, rad, seed, extra) {
  const [c, x] = canvas(n), r = rng(seed); x.fillStyle = joint; x.fillRect(0, 0, n, n); const w = n / cols, h = n / rows;
  for (let j = 0; j < rows; j++) for (let i = 0; i <= cols; i++) { const o = (j % 2) * off * w, sd = (i % cols) * 131 + j * 977 + seed, q = rng(sd); const v = lerp(lo, hi, q()); const px = i * w - o, py = j * h; x.fillStyle = extra ? extra(v, q) : g8(v); rr(x, px + gap / 2, py + gap / 2, w - gap, h - gap, rad); x.fillStyle = 'rgba(255,255,255,.10)'; x.fillRect(px + gap / 2 + 2, py + gap / 2, w - gap - 4, Math.max(1, h * .1)); x.fillStyle = 'rgba(0,0,0,.09)'; x.fillRect(px + gap / 2 + 2, py + h - gap / 2 - Math.max(1, h * .1), w - gap - 4, Math.max(1, h * .1)); }
  blotch(x, n, 14, .05, r); return [c, x, r];
}
export const TX = {};
TX.brick = tex(blocks(512, 8, 16, 3.2, 196, 246, '#b9b0a6', .5, 2, 5)[0]);           // 2.4 x 1.6 m
TX.ashlar = tex(blocks(512, 4, 8, 3, 218, 250, '#b5ada2', .5, 2, 7)[0]);            // 3.6 x 3.6 m
TX.conc = (() => { const [c, x, r] = blocks(512, 2, 4, 3, 226, 240, '#a9a9a9', 0, 0, 3); for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) for (const [a, b] of [[.1, .2], [.9, .2], [.1, .8], [.9, .8]]) { x.fillStyle = 'rgba(0,0,0,.18)'; x.beginPath(); x.arc((i + a) * 256, (j + b) * 128, 3, 0, 7); x.fill(); } speck(x, 512, 1500, .05, r); return tex(c); })();
TX.render = (() => { const [c, x] = canvas(256), r = rng(9); x.fillStyle = '#efefef'; x.fillRect(0, 0, 256, 256); blotch(x, 256, 26, .05, r, 60); speck(x, 256, 900, .05, r); return tex(c); })();
TX.asphalt = (() => { const [c, x] = canvas(512), r = rng(12); x.fillStyle = '#e2e2e2'; x.fillRect(0, 0, 512, 512); blotch(x, 512, 30, .06, r, 110); speck(x, 512, 5200, .2, r); return tex(c); })();
TX.paver = tex(blocks(512, 4, 8, 2.4, 205, 246, '#8d8f92', .5, 1, 21)[0]);         // 4 x 4 m
TX.sett = tex((() => { const n = 512, [c, x] = canvas(n), r = rng(33); x.fillStyle = '#5a5a5c'; x.fillRect(0, 0, n, n); const rows = 16; for (let j = 0; j < rows; j++) { let px = -r() * 30; const h = n / rows, first = px; while (px < n) { const w = 38 + r() * 22; const v = 178 + r() * 72; x.fillStyle = `rgb(${v - 4},${v},${v + 5})`; rr(x, px + 2, j * h + 2, w - 4, h - 4, 8); x.fillStyle = 'rgba(255,255,255,.16)'; rr(x, px + 6, j * h + 5, w - 14, h * .3, 5); px += w; } } return c; })());
TX.fed = tex((() => { const n = 512, [c, x] = canvas(n), r = rng(44); x.fillStyle = '#a28a78'; x.fillRect(0, 0, n, n); let y = 0; while (y < n) { const h = [18, 26, 34][r() * 3 | 0]; let px = 0; while (px < n) { const w = 18 + r() * 40, v = r(); x.fillStyle = ['#e9c9ae', '#d9ab8e', '#c99382', '#efd9c4', '#caa9a0', '#dcb9a0'][v * 6 | 0]; rr(x, px + 1, y + 1, w - 2, h - 2, 3); px += w; } y += h; } blotch(x, n, 16, .06, r); return c; })());
TX.grass = (() => { const [c, x] = canvas(256), r = rng(51); x.fillStyle = '#dfe6d2'; x.fillRect(0, 0, 256, 256); blotch(x, 256, 30, .09, r, 40); for (let i = 0; i < 1600; i++) { x.strokeStyle = r() < .5 ? 'rgba(30,60,0,.16)' : 'rgba(255,255,200,.22)'; const a = r() * 256, b = r() * 256; x.beginPath(); x.moveTo(a, b); x.lineTo(a + r() * 4 - 2, b - 6); x.stroke(); } return tex(c); })();
TX.ballast = (() => { const [c, x] = canvas(256), r = rng(61); x.fillStyle = '#7d766e'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { const v = 120 + r() * 120; x.fillStyle = `rgb(${v},${v - 6},${v - 14})`; x.beginPath(); x.ellipse(r() * 256, r() * 256, 2 + r() * 4, 2 + r() * 3, r() * 3, 0, 7); x.fill(); } return tex(c); })();
TX.tile = tex(blocks(256, 4, 4, 2, 232, 248, '#c9c9c9', 0, 0, 71)[0]);
TX.wood = tex((() => { const [c, x] = canvas(256), r = rng(81); for (let i = 0; i < 8; i++) { x.fillStyle = g8(205 + r() * 45); x.fillRect(0, i * 32, 256, 30); x.fillStyle = '#777'; x.fillRect(0, i * 32 + 30, 256, 2); } return c; })());
/* ---------- AO + terrain field (1 m grid shared with physics terrain) ---------- */
export const aoUniform = { value: null };
export function setAO(img) {
  const c = document.createElement('canvas'); c.width = T.w; c.height = T.h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); const p = x.getImageData(0, 0, T.w, T.h).data;
  const d = new Float32Array(T.w * T.h * 4); for (let i = 0; i < T.w * T.h; i++) { d[i * 4] = p[i * 4] / 255; d[i * 4 + 1] = TD[i]; }
  const t = new THREE.DataTexture(Uint16Array.from(d, v => THREE.DataUtils.toHalfFloat(v)), T.w, T.h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; aoUniform.value = t;
}
export function withAO(m, k = 1, contact = true) {
  m.onBeforeCompile = s => {
    s.uniforms.aoF = aoUniform;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;varying float vNy;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wq=vec4(transformed,1.);vec3 wn=objectNormal;
      #ifdef USE_INSTANCING
      wq=instanceMatrix*wq;wn=mat3(instanceMatrix)*wn;
      #endif
      vWP=(modelMatrix*wq).xyz;vNy=normalize(mat3(modelMatrix)*wn).y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D aoF;varying vec3 vWP;varying float vNy;').replace('#include <opaque_fragment>', `
      vec4 aoS=texture2D(aoF,(vWP.xz-vec2(${T.x0.toFixed(1)},${T.z0.toFixed(1)})+.5)/vec2(${T.w.toFixed(1)},${T.h.toFixed(1)}));
      float hh=vWP.y-aoS.g,inC=step(-402.,vWP.x)*step(-104.,vWP.z)*step(vWP.z,170.)*step(vWP.x,vWP.z<46.?108.:100.);float aoV=mix(mix(.66,1.,smoothstep(.05,.8,aoS.r)),1.,smoothstep(1.,26.,hh)*.8);
      ${contact ? 'aoV*=mix(1.,mix(.72,1.,smoothstep(-.1,1.3,hh)),step(vNy,.5)*step(-1.5,hh));' : ''}
      outgoingLight*=mix(vec3(1.),mix(vec3(.97,.97,1.),vec3(1.),aoV)*aoV,${k.toFixed(2)}*inC);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'ao' + k + contact; return m;
}
const std = (o, k, c) => withAO(stdMat({ vertexColors: true, roughness: .92, metalness: 0, ...o }), k, c);
export const MAT = {
  brick: std({ map: TX.brick, bumpMap: TX.brick, bumpScale: .7 }), ashlar: std({ map: TX.ashlar }), conc: std({ map: TX.conc }), render: std({ map: TX.render }),
  plain: std({ roughness: .75 }), skin: std({ roughness: .75 }), metal: std({ roughness: .42, metalness: .45 }), glass: std({ roughness: .12, metalness: .35, envMapIntensity: 1.25 }),
  asphalt: std({ map: TX.asphalt }, 1, false), paver: std({ map: TX.paver }, 1, false), sett: std({ map: TX.sett, bumpMap: TX.sett, bumpScale: 1.6, roughness: .8 }, 1, false),
  fed: std({ map: TX.fed }, 1, false), grass: std({ map: TX.grass }, 1, false), ballast: std({ map: TX.ballast }, 1, false), tile: std({ map: TX.tile, roughness: .55 }, .4, false), wood: std({ map: TX.wood }),
  gloss: std({ roughness: .24, metalness: .08 }), tglass: stdMat({ vertexColors: true, transparent: true, opacity: .42, roughness: .05, metalness: .5, depthWrite: false }),
  paint: std({ roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 1, false),
  leaf: std({ roughness: .95, side: THREE.DoubleSide }, .5), glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  clear: stdMat({ vertexColors: true, transparent: true, opacity: .32, roughness: .08, metalness: .3, depthWrite: false, side: THREE.DoubleSide }),
};
export const UVS = { brick: [2.4, 1.6], ashlar: [3.6, 3.6], conc: [4.8, 4.8], render: [3, 3], asphalt: [5, 5], paver: [4, 4], sett: [2.4, 2.4], fed: [3.4, 3.4], grass: [3, 3], ballast: [2, 2], tile: [2.4, 2.4], wood: [1.6, 1.6] };
/* ---------- batcher ---------- */
const chunk = (x, z) => LOW ? Math.floor((x + 420) / 55) + '|' + (z > 34 ? 2 : z > -50 ? 1 : 0) : Math.floor((x + 420) / 110) + '|' + (z > 34 ? 1 : 0); // light mode: smaller chunks, so more can be skipped
export class Buf {
  constructor() { this.n = 0; this.cap = 1024; this.p = new Float32Array(3072); this.nn = new Int8Array(3072); this.u = new Float32Array(2048); this.c = new Uint16Array(3072); this.i = []; }
  grow() { this.cap *= 2; for (const [k, m] of [['p', 3], ['nn', 3], ['u', 2], ['c', 3]]) { const a = new this[k].constructor(this.cap * m); a.set(this[k]); this[k] = a; } }
  v(x, y, z, nx, ny, nz, u, v, c) { if (this.n >= this.cap) this.grow(); const i = this.n++, j = i * 3; this.p[j] = x; this.p[j + 1] = y; this.p[j + 2] = z; this.nn[j] = nx * 127; this.nn[j + 1] = ny * 127; this.nn[j + 2] = nz * 127; this.u[i * 2] = u; this.u[i * 2 + 1] = v; this.c[j] = c.r * 65535; this.c[j + 1] = c.g * 65535; this.c[j + 2] = c.b * 65535; return i; }
  geo() { const g = new THREE.BufferGeometry(), n = this.n; g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nn.slice(0, n * 3), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(this.u.slice(0, n * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, n * 3), 3, true)); g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); return g; }
}
const cc = new Map(); export function col(h) { if (typeof h !== 'string') return h; let c = cc.get(h); if (!c) cc.set(h, c = new THREE.Color(h)); return c; }
export function shade(h, k) { const c = col(h); return { r: clamp(c.r * k, 0, 1), g: clamp(c.g * k, 0, 1), b: clamp(c.b * k, 0, 1) }; }
export function mixc(a, b, t) { a = col(a); b = col(b); return { r: lerp(a.r, b.r, t), g: lerp(a.g, b.g, t), b: lerp(a.b, b.b, t) }; }
export class Batch {
  constructor(name) { this.name = name; this.m = new Map(); this.chunked = true; }
  buf(mat, x, z) { if (LOW && !this.keep && (mat === 'metal' || mat === 'gloss' || mat === 'glass')) mat = 'plain'; /* identical shading in light mode: one draw instead of four */ const k = this.chunked ? mat + '|' + chunk(x, z) : mat; let b = this.m.get(k); if (!b) this.m.set(k, b = new Buf()); return b; }
  /* quad a,b,c,d counter-clockwise seen from the front */
  quad(mat, a, b, c, d, color, uv, color2) {
    color = col(color); const c2 = color2 ? col(color2) : color, B = this.buf(mat, a[0], a[2]); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (!uv) { const s = UVS[mat] || [1, 1]; if (Math.abs(ny) > .7) uv = [a, b, c, d].map(p => [p[0] / s[0], -p[2] / s[1]]); else { const L = Math.hypot(ux, uz) || 1, o = (a[0] * ux + a[2] * uz) / L; uv = [a, b, c, d].map(p => [((p[0] - a[0]) * ux + (p[2] - a[2]) * uz) / L / s[0] + o / s[0], p[1] / s[1]]); } }
    const i = B.v(...a, nx, ny, nz, ...uv[0], color); B.v(...b, nx, ny, nz, ...uv[1], color); B.v(...c, nx, ny, nz, ...uv[2], c2); B.v(...d, nx, ny, nz, ...uv[3], c2); B.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  tri(mat, a, b, c, color) { color = col(color); const B = this.buf(mat, a[0], a[2]); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const s = UVS[mat] || [1, 1], h = Math.abs(ny) > .7; const L = Math.hypot(ux, uz) || 1, f = p => h ? [p[0] / s[0], -p[2] / s[1]] : [(p[0] * ux + p[2] * uz) / L / s[0], p[1] / s[1]]; const i = B.v(...a, nx, ny, nz, ...f(a), color); B.v(...b, nx, ny, nz, ...f(b), color); B.v(...c, nx, ny, nz, ...f(c), color); B.i.push(i, i + 1, i + 2); }
  /* box in a facade frame: u right, d outward */
  fbox(mat, F, u0, u1, y0, y1, d0, d1, color, faces = 'fltrb') {
    const p = (u, y, d) => [F.ox + F.ux * u + F.nx * d, y, F.oz + F.uz * u + F.nz * d]; color = col(color);
    if (faces.includes('f')) this.quad(mat, p(u0, y0, d1), p(u1, y0, d1), p(u1, y1, d1), p(u0, y1, d1), color);
    if (faces.includes('l')) this.quad(mat, p(u0, y0, d0), p(u0, y0, d1), p(u0, y1, d1), p(u0, y1, d0), color);
    if (faces.includes('r')) this.quad(mat, p(u1, y0, d1), p(u1, y0, d0), p(u1, y1, d0), p(u1, y1, d1), color);
    if (faces.includes('t')) this.quad(mat, p(u0, y1, d1), p(u1, y1, d1), p(u1, y1, d0), p(u0, y1, d0), color);
    if (faces.includes('b')) this.quad(mat, p(u0, y0, d0), p(u1, y0, d0), p(u1, y0, d1), p(u0, y0, d1), color);
    if (faces.includes('k')) this.quad(mat, p(u1, y0, d0), p(u0, y0, d0), p(u0, y1, d0), p(u1, y1, d0), color);
  }
  box(mat, x, y, z, sx, sy, sz, color, rot = 0) { const c = Math.cos(rot), s = Math.sin(rot); this.fbox(mat, { ox: x, oz: z, ux: c, uz: s, nx: -s, nz: c }, -sx / 2, sx / 2, y, y + sy, -sz / 2, sz / 2, color, 'fltrbk'); }
  /* surface of revolution, prof = [[r,y],...] bottom -> top */
  rev(mat, x, z, prof, seg, color, y0 = 0, rot = 0, smooth = true) {
    color = Array.isArray(color) ? color.map(col) : col(color); for (let k = 0; k < prof.length - 1; k++) { const [r0, a] = prof[k], [r1, b] = prof[k + 1], sl = (r0 - r1) / (Math.hypot(b - a, r0 - r1) || 1), h = Math.sqrt(Math.max(0, 1 - sl * sl)) * (b < a ? -1 : 1), cl = Array.isArray(color) ? color[k % color.length] : color;
      if (smooth) { const B = this.buf(mat, x, z), s = B.n, U = UVS[mat] || [1, 1]; for (let i = 0; i <= seg; i++) { const t = rot + i / seg * Math.PI * 2, c = Math.cos(t), q = Math.sin(t), uu = i / seg * Math.max(1, Math.round(6.283 * Math.max(r0, r1) / U[0])); B.v(x + c * r0, y0 + a, z + q * r0, c * h, sl, q * h, uu, a / U[1], cl); B.v(x + c * r1, y0 + b, z + q * r1, c * h, sl, q * h, uu, b / U[1], cl); } for (let i = 0; i < seg; i++) { const j = s + i * 2; B.i.push(j, j + 1, j + 3, j, j + 3, j + 2); } }
      else for (let i = 0; i < seg; i++) { const t = rot + i / seg * Math.PI * 2, t2 = rot + (i + 1) / seg * Math.PI * 2; const A = [x + Math.cos(t) * r0, y0 + a, z + Math.sin(t) * r0], Bq = [x + Math.cos(t2) * r0, y0 + a, z + Math.sin(t2) * r0], C = [x + Math.cos(t2) * r1, y0 + b, z + Math.sin(t2) * r1], D = [x + Math.cos(t) * r1, y0 + b, z + Math.sin(t) * r1]; if (r1 < 1e-3) this.tri(mat, Bq, A, C, cl); else if (r0 < 1e-3) this.tri(mat, A, D, C, cl); else this.quad(mat, Bq, A, D, C, cl); }
    }
  }
  cyl(mat, x, y, z, r, h, color, seg = 8, r2 = r) { this.rev(mat, x, z, [[r, 0], [r2, h], [0, h]], seg, color, y); }
  /* thin box between two 3-D points */
  beam(mat, a, b, w, color, w2 = w) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); d.normalize(); const up = Math.abs(d.y) > .95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); const s = new THREE.Vector3().crossVectors(d, up).normalize(), t = new THREE.Vector3().crossVectors(s, d); const P = (e, i, j) => { const q = e ? b : a; return [q[0] + s.x * i * w / 2 + t.x * j * w2 / 2, q[1] + s.y * i * w / 2 + t.y * j * w2 / 2, q[2] + s.z * i * w / 2 + t.z * j * w2 / 2]; }; for (const [i, j, k, l] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) this.quad(mat, P(0, k, l), P(0, i, j), P(1, i, j), P(1, k, l), color); }
  poly(mat, ring, y, color, up = true, holes) { const f = typeof y === 'function' ? y : () => y; const pts = ring.map(p => new THREE.Vector2(p[0], p[1])); const tr = THREE.ShapeUtils.triangulateShape(pts, []); color = col(color); for (const t of tr) { const [a, b, c] = t.map(i => ring[i]); const A = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); const q = (A < 0) === up ? [a, b, c] : [a, c, b]; this.tri(mat, ...q.map(p => [p[0], f(p[0], p[1]), p[1]]), color); } }
  /* extruded wall loop + cap; ring ccw in x/z => outward normal (dz,-dx) */
  prism(mat, ring, y0, y1, color, cap = true, capMat, capCol) { const n = ring.length, F0 = typeof y0 === 'function' ? y0 : () => y0, F1 = typeof y1 === 'function' ? y1 : () => y1; let A = 0; for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; A += a[0] * b[1] - b[0] * a[1]; } const R = A > 0 ? ring : [...ring].reverse(); for (let i = 0; i < n; i++) { const a = R[i], b = R[(i + 1) % n]; this.quad(mat, [b[0], F0(b[0], b[1]), b[1]], [a[0], F0(a[0], a[1]), a[1]], [a[0], F1(a[0], a[1]), a[1]], [b[0], F1(b[0], b[1]), b[1]], color); } if (cap) this.poly(capMat || mat, R, y1, capCol || color); }
  build(scene, o = {}) { const g = new THREE.Group(); g.name = this.name; for (const [k, b] of this.m) { const mk = k.split('|')[0], me = new THREE.Mesh(b.geo(), MAT[mk]); me.name = this.name + ':' + k; const flat = ['asphalt', 'paver', 'sett', 'fed', 'grass', 'paint', 'ballast', 'glow', 'clear'].includes(mk); me.castShadow = o.cast !== false && !flat; me.receiveShadow = mk !== 'glow'; me.matrixAutoUpdate = false; g.add(me); } this.m.clear(); scene.add(g); return g; }
}
export const frame = (bx, bz, ax, az) => { const L = Math.hypot(ax - bx, az - bz) || 1e-6; const ux = (ax - bx) / L, uz = (az - bz) / L; return { ox: bx, oz: bz, ux, uz, nx: -uz, nz: ux, L, at(u, d = 0) { return [this.ox + this.ux * u + this.nx * d, this.oz + this.uz * u + this.nz * d]; } }; };
/* ---------- instancing helper ---------- */
export class Inst {
  constructor(name, parts, chunked = true) { this.name = name; this.parts = parts; this.c = new Map(); this.chunked = chunked; } // parts:[{geo,mat,tint}]
  /* returns the row, so a caller can find and move or hide that one copy later (see rowsOf) */
  add(x, y, z, rot = 0, sx = 1, sy = 1, sz = 1, color = '#ffffff', color2) { const k = this.chunked ? chunk(x, z) + (y > 15 ? '|t' : '') : '0'; let a = this.c.get(k); if (!a) this.c.set(k, a = []); const row = [x, y, z, rot, sx, sy, sz, color, color2]; a.push(row); return row; }
  build(scene, cast = true) { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0); let n = 0; for (const [k, a] of this.c) for (const p of this.parts) { const im = new THREE.InstancedMesh(p.geo, p.mat, a.length); im.name = this.name + ':' + k; a.forEach((s, i) => { s.im = im; s.at = i; (s.ims || (s.ims = [])).push([im, i]); m.compose(new THREE.Vector3(s[0], s[1], s[2]), q.setFromAxisAngle(Y, s[3]), new THREE.Vector3(s[4], s[5], s[6])); im.setMatrixAt(i, m); const c = p.tint === 2 ? s[8] || s[7] : p.tint ? s[7] : '#ffffff'; const cl = col(c); im.setColorAt(i, new THREE.Color(cl.r, cl.g, cl.b)); }); im.castShadow = cast && p.cast !== false; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); n += a.length; } return n; }
}
/* turn a batch-drawing callback into one reusable geometry */
export function geoOf(fn, mat = 'plain') { const b = new Batch('t'); b.chunked = false; b.keep = true; fn(b); const B = b.m.get(mat); if (!B) throw new Error('no geometry for ' + mat); return B.geo(); }
export function geosOf(fn) { const b = new Batch('t'); b.chunked = false; b.keep = true; fn(b); const o = {}; for (const [k, B] of b.m) o[k] = B.geo(); return o; }
