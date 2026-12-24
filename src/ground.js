import { stdMat } from './quality.js';
import { THREE, W, th as th0, Batch, MAT, UVS, phys, col, shade, inRing, railY } from './core.js';
const KH = .13;
/* points on the border of the old model take the street side's height, not the rail yard's 7 m below */
const th = (x, z) => th0(x >= 99.99 && x < 100.6 && z >= 46 && z < 170 ? 99.98 : x, z);
export function buildGround(scene) {
  const G = new THREE.Group(); G.name = 'ground';
  const layers = { road: ['asphalt', '#6d7177', 0], tram: ['asphalt', '#94938f', .004], sett: ['sett', '#7f868e', .01], laneway: ['paver', '#8f959b', .01], foot: ['paver', '#8f9aa3', KH], fed: ['fed', '#f0d9c4', KH], grass: ['grass', '#8fbf5a', KH + .03] };
  for (const [k, [mat, c, dy]] of Object.entries(layers)) {
    const s = W.ground[k]; if (!s) continue; const n = s.v.length / 2, P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3), cc = col(c), q = UVS[mat];
    for (let i = 0; i < n; i++) { const x = s.v[i * 2] / 100, z = s.v[i * 2 + 1] / 100, y = th(x, z) + dy; P.set([x, y, z], i * 3); const gx = th(x + .7, z) - th(x - .7, z), gz = th(x, z + .7) - th(x, z - .7), l = Math.hypot(gx, 1.4, gz); N.set([-gx / l, 1.4 / l, -gz / l], i * 3); U.set([x / q[0], -z / q[1]], i * 2); C.set([cc.r, cc.g, cc.b], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(s.i);
    const m = new THREE.Mesh(g, MAT[mat]); m.name = 'ground:' + k; m.receiveShadow = true; G.add(m);
  }
  scene.add(G);
  const B = new Batch('streets'); const v = (p, y) => [p[0], th(p[0], p[1]) + y, p[1]];
  // bluestone kerbs
  for (const k of W.kerb) for (let i = 0; i < k.length - 1; i++) { let a = k[i], b = k[i + 1]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 5)); const nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L; for (let s = 0; s < n; s++) { const p = [a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n], q = [a[0] + (b[0] - a[0]) * (s + 1) / n, a[1] + (b[1] - a[1]) * (s + 1) / n], pi = [p[0] + nx * .3, p[1] + nz * .3], qi = [q[0] + nx * .3, q[1] + nz * .3]; B.quad('plain', v(p, -.05), v(q, -.05), v(q, KH + .012), v(p, KH + .012), '#5f666d'); B.quad('plain', v(p, KH + .012), v(q, KH + .012), v(qi, KH + .012), v(pi, KH + .012), '#aab2b8'); } }
  // paint helper: ribbon following terrain
  const ribbon = (a, b, w, c, y = .014, mat = 'paint') => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .05) return; const nx = -(b[1] - a[1]) / L * w / 2, nz = (b[0] - a[0]) / L * w / 2, n = Math.max(1, Math.ceil(L / 3)); for (let s = 0; s < n; s++) { const p = [a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n], q = [a[0] + (b[0] - a[0]) * (s + 1) / n, a[1] + (b[1] - a[1]) * (s + 1) / n]; B.quad(mat, v([p[0] + nx, p[1] + nz], y), v([q[0] + nx, q[1] + nz], y), v([q[0] - nx, q[1] - nz], y), v([p[0] - nx, p[1] - nz], y), c); } };
  const inter = (x, z) => W.pts.signal.some(s => Math.hypot(s[0] - x, s[1] - z) < 4) || W.cross.some(c => c.p.some(p => Math.hypot(p[0] - x, p[1] - z) < 7)); 
  // dashed lane lines on the two-lane carriageways
  for (const l of W.centre) { let acc = 0; for (let i = 0; i < l.length - 1; i++) { const a = l[i], b = l[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s < L; s += 6) { const e = Math.min(L, s + 2.6), p = [a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L], q = [a[0] + (b[0] - a[0]) * e / L, a[1] + (b[1] - a[1]) * e / L]; if (!inter(p[0], p[1])) ribbon(p, q, .11, '#f1f1ea'); } acc += L; } }
  // pedestrian crossings: Melbourne-style parallel lines (signalised) or zebra
  for (const c of W.cross) { const a = c.p[0], b = c.p[c.p.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, off = 1.7; if (L > 34) continue; for (const s of [-off, off]) ribbon([a[0] - uz * s, a[1] + ux * s], [b[0] - uz * s, b[1] + ux * s], .16, '#f4f4ee', .02); }
  // tram rails, grooves, and yellow separation lines
  for (const l of W.tram) for (let i = 0; i < l.length - 1; i++) { const a = l[i], b = l[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L; for (const s of [-.72, .72]) { ribbon([a[0] + nx * s, a[1] + nz * s], [b[0] + nx * s, b[1] + nz * s], .2, '#5c5a58', .016); ribbon([a[0] + nx * s, a[1] + nz * s], [b[0] + nx * s, b[1] + nz * s], .075, '#d3d6d8', .022); } }
  // raised accessible tram stops
  const stops = W.tramstops.filter(s => !/Platform/.test(s.n));
  for (const s of stops) { let A = 0; const n = s.r.length; for (let i = 0; i < n; i++) { const a = s.r[i], b = s.r[(i + 1) % n]; A += a[0] * b[1] - b[0] * a[1]; } const R = A > 0 ? s.r : [...s.r].reverse(); const y = (x, z) => th(x, z) + .3; B.prism('conc', R, (x, z) => th(x, z) - .1, y, '#c9c5bb', true, 'tile', '#b4b2ab'); const xs = bb(R), long = xs[1] - xs[0] > xs[3] - xs[2]; const cx = (xs[0] + xs[1]) / 2, cz = (xs[2] + xs[3]) / 2; for (const e of [-1, 1]) { const P = long ? [[xs[0] + .8, cz + e * ((xs[3] - xs[2]) / 2 - .75)], [xs[1] - .8, cz + e * ((xs[3] - xs[2]) / 2 - .75)]] : [[cx + e * ((xs[1] - xs[0]) / 2 - .6), xs[2] + .8], [cx + e * ((xs[1] - xs[0]) / 2 - .6), xs[3] - .8]]; if (inRing(R, (P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2)) ribbon(...P, .35, '#f0c531', .315); } phys.deck(R, y); s.box = xs; s.long = long; }
  // dark ground skirt far below so gaps never show the void
  const wm = new THREE.Mesh(new THREE.CircleGeometry(3200, 48).rotateX(-Math.PI / 2), stdMat({ color: '#6f8f8c', roughness: .35, metalness: .1 })); wm.position.set(-400, -11.5, -300); wm.name = 'yarra_level'; scene.add(wm);
  for (const [a, b, c, d] of [[100, 53, 100, 170], [100, 170, -121, 170]]) phys.seg(a, b, c, d, -9.5, 98, false);
  return B;
}
export function bb(r) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of r) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); } return [a, b, c, d]; }
