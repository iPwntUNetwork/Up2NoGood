/* Southern Cross station and the Collins Street viaduct */
import { THREE, gth, phys, col, lerp, clamp, bbox, inRing, rng, letGo } from '../core.js';
import { LOW } from '../quality.js';
import { H } from './data.js';
import { Mark } from './marks.js';
import { trainSet } from '../vehicles.js';
import { fitCross, fitRange } from './crossfit.js';
const X = H.sx; if (X && H.rail) { /* tracks used by the running Loop trains hold no parked trains */ const Q = H.rail.rt.flatMap(r => r.p.filter(p => p[0] < -1330 && p[1] > -520 && p[1] < -200)); X.tr = X.tr.filter(t => !t.some(([x, z]) => Q.some((p, i) => { const q = Q[i + 1]; if (!q || Math.abs(p[1] - q[1]) > 30 || (p[1] - z) * (q[1] - z) > 0) return false; return Math.abs(p[0] + (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1] || 1) - x) < 2; }))); } const UV = [[.3, .3], [.3, .3], [.3, .3], [.3, .3]];
export class S extends Mark {
  /* flat polygon; up 1 or -1 */
  flat(ring, y, C, L, up = 1, sc = 3) { const K = col(C), o = this.n, V = ring.map(p => new THREE.Vector2(p[0], p[1])), t = THREE.ShapeUtils.triangulateShape(V, []); for (const p of ring) this.v(p[0], y, p[1], 0, up, 0, p[0] / sc, p[1] / sc, K.r, K.g, K.b, L, 0, 30); for (const [a, b, c] of t) { const A = ring[a], B = ring[b], D = ring[c], s = (B[0] - A[0]) * (D[1] - A[1]) - (D[0] - A[0]) * (B[1] - A[1]); (s < 0) === (up > 0) ? this.i.push(o + a, o + b, o + c) : this.i.push(o + a, o + c, o + b); } }
  skirt(ring, y0, y1, C, L = 18) { let A = 0; const n = ring.length; for (let i = 0; i < n; i++) A += ring[i][0] * ring[(i + 1) % n][1] - ring[(i + 1) % n][0] * ring[i][1]; for (let i = 0; i < n; i++) { let a = ring[i], b = ring[(i + 1) % n]; if (A < 0) [a, b] = [b, a]; this.q([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], C, L); } }
}
export function initCross(city, scene) {
  if (!X) return { show() { }, collide() { } };
  const M0 = city.material, group = new THREE.Group(); group.name = 'southern_cross'; city.group.add(group);
  const put = (B, n, x, z, r, top, mat = M0, cast = true) => { if (!B.n) return; const m = new THREE.Mesh(B.geo(), mat); m.name = 'city_cross:' + n; m.castShadow = cast && mat === M0; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); return city.cull.add([m], x, z, r, top); };
  const gm = M0.clone(); gm.onBeforeCompile = M0.onBeforeCompile; gm.customProgramCacheKey = M0.customProgramCacheKey; gm.transparent = true; gm.opacity = .3; gm.depthWrite = false; gm.side = THREE.DoubleSide;
  const B = new S(8192), G = new S(1024), T = new S(8192), R = new S(8192), YEL = '#f0c832', DK = '#3b4146', ST = '#c9ced1';
  const box = (B, x0, z0, x1, z1, y0, y1, C, L) => B.box((x0 + x1) / 2, y0, (z0 + z1) / 2, Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0), C, 0, L);
  /* ---- track bed, sleepers, rails */
  for (const r of X.bed) T.flat(r, X.ry - .16, '#7d766c', 20, 1, 4);
  for (const l of X.rails) for (let i = 0; i < l.length - 1; i++) {
    const [ax, az] = l[i], [bx, bz] = l[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < .05) continue; const ux = (bx - ax) / L, uz = (bz - az) / L, y = X.ry;
    for (const o of [-.76, .76]) { const p = (t, s, h) => [ax + ux * t - uz * (o + s), y + h, az + uz * t + ux * (o + s)]; T.q(p(0, .05, 0), p(L, .05, 0), p(L, -.05, 0), p(0, -.05, 0), '#c8ccce'); if (!LOW) { T.q(p(0, -.05, -.16), p(0, -.05, 0), p(L, -.05, 0), p(L, -.05, -.16), '#6b5c50'); T.q(p(L, .05, -.16), p(L, .05, 0), p(0, .05, 0), p(0, .05, -.16), '#6b5c50'); } }
    if (Math.max(az, bz) > -500 && Math.min(az, bz) < -215) { const st = LOW ? 1.5 : .75, n = Math.floor(L / st); for (let k = 0; k < n; k++) { const t = (k + .5) * L / n, z = az + uz * t; if (z < -500 || z > -215) continue; const p = (d, o) => [ax + ux * (t + d) - uz * o, y - .1, z + uz * d + ux * o]; T.q(p(-.13, 1.25), p(.13, 1.25), p(.13, -1.25), p(-.13, -1.25), '#a9a398'); } }
  }
  /* ---- platforms */
  const r = rng(11);
  for (const p of X.pf) {
    B.flat(p, X.py, '#c3c5c4', 20); B.skirt(p, X.ry - .3, X.py, '#8d8f8d', 18); phys.deck(p, X.py);
    let A = 0; const n = p.length; for (let i = 0; i < n; i++) A += p[i][0] * p[(i + 1) % n][1] - p[(i + 1) % n][0] * p[i][1];
    for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) continue; const s = A > 0 ? 1 : -1, nx = -(b[1] - a[1]) / L * s, nz = (b[0] - a[0]) / L * s, q = (t, o, h) => [lerp(a[0], b[0], t) + nx * o, X.py + h, lerp(a[1], b[1], t) + nz * o]; const Q = (o0, o1, h, C) => s > 0 ? B.q(q(0, o1, h), q(1, o1, h), q(1, o0, h), q(0, o0, h), C) : B.q(q(1, o1, h), q(0, o1, h), q(0, o0, h), q(1, o0, h), C); Q(0, .12, .012, '#eceeec'); Q(.55, .9, .014, YEL); }
    /* seats, bins and hanging signs down the spine */
    const b = bbox(p); for (let z = Math.max(b[2], -466) + 9; z < Math.min(b[3], -232) - 6; z += 19) { let x0 = 1e9, x1 = -1e9; for (let x = b[0]; x < b[1]; x += .5) if (inRing(p, x, z)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } if (x1 - x0 < 5 || X.st.some(s => Math.abs((s[1] + s[4]) / 2 - z) < 13 && Math.abs((s[0] + s[3]) / 2 - (x0 + x1) / 2) < 7)) continue; const x = lerp(x0, x1, .5) + (x1 - x0 > 7 ? 1.5 : 1.1) * (Math.round(z / 19) % 2 ? 1 : -1); B.box(x, X.py + .42, z, .5, .07, 2.4, '#2d6fb0'); B.box(x, X.py, z - .8, .4, .42, .1, DK); B.box(x, X.py, z + .8, .4, .42, .1, DK); B.box(x + .02, X.py + .5, z, .07, .5, 2.4, '#2d6fb0'); phys.ring([[x - .3, z - 1.2], [x + .3, z - 1.2], [x + .3, z + 1.2], [x - .3, z + 1.2]], X.py - .2, X.py + 1, false); if (r() < .6) { B.cyl(x, X.py, z + 3, .28, .95, '#355e45', 8); phys.post(x, z + 3, .3, X.py - .2, X.py + 1); } }
  }
  /* ---- the platform lights: long pale tubes hung from the roof on slim cables, the way the shed is lit */
  for (const p of X.pf) { const b = bbox(p);
    for (let z = Math.max(b[2], -650) + 15; z < Math.min(b[3], -288) - 8; z += 26) {
      if (z > -452 && z < -415) continue; let x0 = 1e9, x1 = -1e9;
      for (let x = b[0]; x < b[1]; x += .5) if (inRing(p, x, z)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      if (x1 - x0 < 5 || !inRing(p, (x0 + x1) / 2, z)) continue;
      const cx = (x0 + x1) / 2, y = X.py + 8.6;
      B.box(cx, y, z, .44, .16, LOW ? 6 : 11, '#fdfbef');
      B.box(cx - .05, y + .16, z, .1, .04, LOW ? 6 : 11, '#cfd3d4');
      if (LOW) continue;
      for (const d of [-4.6, 4.6]) { B.box(cx - .025, y + .16, z + d - .025, .05, 3.3, .05, '#8d9599'); B.box(cx - .11, y + 3.46, z + d - .11, .22, .06, .22, '#8d9599'); }
    } }
  /* ---- raised concourses */
  /* the floor a concourse is walked on: stone tiles laid in a grid, and the lit ceiling panels underneath */
  const tiles = (p, y, S = 3.2) => {
    const b = bbox(p), K = ['#cac8c3', '#c3c1bb', '#c6c4be', '#c0beb8'], on = (x, z) => inRing(p, x, z), e = .06;
    for (let x = Math.floor(b[0] / S) * S; x < b[1]; x += S) for (let z = Math.floor(b[2] / S) * S; z < b[3]; z += S) {
      if (!(on(x + e, z + e) && on(x + S - e, z + e) && on(x + e, z + S - e) && on(x + S - e, z + S - e))) continue;
      B.flat([[x, z], [x + S, z], [x + S, z + S], [x, z + S]], y + .008, K[Math.abs((x / S | 0) * 3 + (z / S | 0) * 5) & 3], 20);
    }
  };
  const ceiling = (p, y) => {
    const b = bbox(p), S = 6.4;
    for (let x = Math.floor(b[0] / S) * S; x < b[1]; x += S) for (let z = Math.floor(b[2] / S) * S; z < b[3]; z += S) for (const t of [.16, .66]) {
      const z0 = z + S * t, x0 = x + .75, x1 = x + S - .75;
      if (x1 - x0 < 1 || !inRing(p, (x0 + x1) / 2, z0 + .32)) continue;
      B.flat([[x0, z0], [x1, z0], [x1, z0 + .64], [x0, z0 + .64]], y - .014, '#fffdf2', 18, -1);
    }
  };
  const deck = (p, y, C) => { B.flat(p, y, C, 21); B.flat(p, y - .7, '#d3d6d6', 18, -1); B.skirt(p, y - .7, y, '#b7bcbf'); phys.deck(p, y); if (!LOW) { tiles(p, y); ceiling(p, y - .7); } };
  deck(X.conc, X.cy, '#c4c3bf'); deck(X.br1, X.by, '#bdbdb9'); deck(X.ld, 3.5, '#bdbdb9');
  /* the floor of the hall you walk into: stone tiles laid on the ground under the roof, following what the
     ground does, so the way in reads as a room instead of a footpath */
  if (!LOW) { const X0 = -1347.4, X1 = -1326.6, Z0 = -451, Z1 = -233, S2 = 3.2, K = ['#c4c2bd', '#bdbbb5', '#c1bfb9', '#b8b6b0'];
    for (let x = X0; x < X1; x += S2) for (let z = Z0; z < Z1; z += S2) {
      const e = .07, x1 = Math.min(x + S2, X1), z1 = Math.min(z + S2, Z1), g = (a2, b2) => gth(a2, b2) + .06;
      B.q([x + e, g(x + e, z + e), z + e], [x + e, g(x + e, z1 - e), z1 - e], [x1 - e, g(x1 - e, z1 - e), z1 - e], [x1 - e, g(x1 - e, z + e), z + e], K[Math.abs((x / S2 | 0) * 3 + (z / S2 | 0) * 5) & 3], 20);
    } }
  const rail = (a, b, y) => { G.q([a[0], y + .05, a[1]], [b[0], y + .05, b[1]], [b[0], y + 1.1, b[1]], [a[0], y + 1.1, a[1]], '#bfe3ea'); B.beam([a[0], y + 1.12, a[1]], [b[0], y + 1.12, b[1]], .07, '#8d9599'); phys.seg(a[0], a[1], b[0], b[1], y - .6, y + 1.2, false); };
  const open = [[-1447.5, -1424.5, -223.5, -219]];
  for (const [p, y] of [[X.conc, X.cy], [X.br1, X.by], [X.ld, 3.5]]) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / .6)); let s = null; for (let k = 0; k <= n; k++) { const t = (k + .5) / n, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), f = k < n && !open.some(o => x > o[0] && x < o[1] && z > o[2] && z < o[3]) && !X.st.some(q => { for (const [ex, ez, ey] of [[q[0], q[1], q[2]], [q[3], q[4], q[5]]]) if (Math.abs(ey - y) < .1) { const l = Math.hypot(q[3] - q[0], q[4] - q[1]), ux = (q[3] - q[0]) / l, uz = (q[4] - q[1]) / l, dx = x - ex, dz = z - ez; if (Math.abs(dx * ux + dz * uz) < 2.2 && Math.abs(-dx * uz + dz * ux) < q[6] / 2 + .05) return true; } return false; }); if (f && s === null) s = k / n; if (!f && s !== null) { rail([lerp(a[0], b[0], s), lerp(a[1], b[1], s)], [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)], y); s = null; } } }
  /* ---- stairs and escalators. The survey has no stair from Spencer Street up to the Bourke Street bridge, so one is built here:
     it climbs from the concourse floor beside the luggage lockers west to the bridge's east end, and is walkable like the surveyed ones */
  const SPZ = -425.4, SPY = gth(-1336, SPZ) + .02, SPST = [[-1336, SPZ, SPY, -1348, SPZ, X.by, 3.6, 0]];
  /* and an escalator beside that stair, so the way up to the bridge reads as the way it does today */
  const SPESC = [[-1336.6, SPZ - 4.3, SPY, -1348.4, SPZ - 4.3, X.by, 3.5, 1]];
  for (const [ax, az, ya, bx, bz, yb, w, kind] of [...X.st, ...SPST, ...SPESC]) {
    const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, fl = kind ? 1.2 : 0, h = w / 2, P = (t, o, y) => [ax + ux * t - uz * o, y, az + uz * t + ux * o], Y = t => lerp(ya, yb, clamp((t - fl) / (L - 2 * fl), 0, 1));
    phys.deck([P(-.4, -h), P(L + .3, -h), P(L + .3, h), P(-.4, h)].map(p => [p[0], p[2]]), (x, z) => Y((x - ax) * ux + (z - az) * uz));
    const run = L - 2 * fl, k = Math.round((ya - yb) / (kind ? .21 : .165)), n = kind ? 3 : 1, lw = kind ? w / n - .3 : w, U = (a, b, c, d, C) => B.q(a, b, c, d, C);
    if (kind) for (const [a, b] of [[0, fl], [L - fl, L]]) U(P(a, h, Y(a) + .01), P(b, h, Y(b) + .01), P(b, -h, Y(b) + .01), P(a, -h, Y(a) + .01), '#9aa1a5');
    for (let l = 0; l < n; l++) { const c = -h + w / n * (l + .5), a = c - lw / 2, b = c + lw / 2; for (let i = 0; i < k; i++) { const t0 = fl + run * i / k, t1 = fl + run * (i + 1) / k, y1 = ya - (ya - yb) * i / k, y0 = ya - (ya - yb) * (i + 1) / k; U(P(t0, b, y0), P(t1, b, y0), P(t1, a, y0), P(t0, a, y0), kind ? '#50575b' : '#c3c0b8'); U(P(t0, a, y0), P(t0, a, y1), P(t0, b, y1), P(t0, b, y0), kind ? '#3a4044' : '#8f8c86'); if (!LOW) U(P(t1 - .07, b, y0 + .008), P(t1, b, y0 + .008), P(t1, a, y0 + .008), P(t1 - .07, a, y0 + .008), YEL); } }
    /* underside and balustrades */
    U(P(fl, -h, ya - .5), P(L - fl, -h, yb - .5), P(L - fl, h, yb - .5), P(fl, h, ya - .5), '#b9bec0');
    for (let e = 0; e <= n; e++) { const o = clamp(-h + w / n * e, -h + .06, h - .06), sd = e === 0 || e === n; const seg = [[0, fl], [fl, L - fl], [L - fl, L]]; for (const [a, b] of seg) { if (b - a < .1) continue; if (kind) for (const q of [-.13, .13]) { const f = [P(a, o + q, Y(a) - .5), P(b, o + q, Y(b) - .5), P(b, o + q, Y(b) + .25), P(a, o + q, Y(a) + .25)]; q > 0 ? U(f[1], f[0], f[3], f[2], '#aab1b4') : U(f[0], f[1], f[2], f[3], '#aab1b4'); } else { const f = [P(a, o, Y(a) - .5), P(b, o, Y(b) - .5), P(b, o, Y(b) + .1), P(a, o, Y(a) + .1)]; U(f[1], f[0], f[3], f[2], '#aab1b4'); U(f[0], f[1], f[2], f[3], '#aab1b4'); } G.q(P(a, o, Y(a) + .2), P(b, o, Y(b) + .2), P(b, o, Y(b) + .95), P(a, o, Y(a) + .95), '#bfe3ea'); B.beam(P(a, o, Y(a) + .97), P(b, o, Y(b) + .97), .08, kind ? '#22272a' : '#8d9599'); }
      const m = Math.ceil(L / 2.5); for (let i = 0; i < m; i++) { const a = L * i / m, b = L * (i + 1) / m, p = P(a, o, 0), q = P(b, o, 0); if (sd || kind) phys.seg(p[0], p[2], q[0], q[2], Math.min(Y(a), Y(b)) - .45, Math.max(Y(a), Y(b)) + 1, false); } }
    /* the dead space under the foot of the flight */
    const t = clamp(fl + run * (1 - 2.3 / (ya - yb)), 0, L), q = P(t, -h, 0), s = P(t, h, 0); phys.seg(q[0], q[2], s[0], s[2], yb - .3, yb + 1.9, false);
  }
  /* ---- columns: a steel stem that opens into four arms under the roof */
  for (const [x, z, y] of X.col) { const g = Math.max(X.py - .1, Math.min(0, gth(x, z))); B.cyl(x, g, z, .62, 1.1, '#8e9498', 12); B.cyl(x, g + 1.1, z, .42, Math.max(2, y - g - 5.6), ST, 10, .34); if (y > 12.2) for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.beam([x, y - 4.6, z], [x + i * 5, y + .2, z + j * 5], .24, ST); else B.cyl(x, y - 4.6, z, .34, 4.7, ST, 10); phys.post(x, z, .62, g - 1, y); }
  /* ---- roof: the surveyed surface, silver above and pale below, with skylight strips */
  { const [v, t] = X.roof, W2 = col('#dfe4e6'), I = col('#f6f9fa'), n = v.length / 3, N = new Float32Array(n * 3); for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i], t[i + 1], t[i + 2]].map(k => k * 3), ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; for (const k of [a, b, c]) { N[k] += nx; N[k + 1] += ny; N[k + 2] += nz; } } for (const s of [1, -1]) { const o = R.n; for (let i = 0; i < n; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1, C = s > 0 ? W2 : I; R.v(v[i * 3], v[i * 3 + 1] - (s < 0 ? .45 : 0), v[i * 3 + 2], s * N[i * 3] / l, s * N[i * 3 + 1] / l, s * N[i * 3 + 2] / l, v[i * 3] / 4, v[i * 3 + 2] / 4, C.r, C.g, C.b, 18, 0, 30); } for (let i = 0; i < t.length; i += 3) s > 0 ? R.i.push(o + t[i], o + t[i + 1], o + t[i + 2]) : R.i.push(o + t[i], o + t[i + 2], o + t[i + 1]); } }
  for (const p of X.sof) R.flat(p, 12.08, '#f0f3f4', 18, -1);
  /* roof edge and the glass walls that hang from it */
  for (const [ax, az, bx, bz, y0, a, b] of X.gl) { const lo = Math.min(y0, a - 1, b - 1); for (const s of [0, 1]) { const [p, q, u, w] = s ? [[bx, bz], [ax, az], b, a] : [[ax, az], [bx, bz], a, b]; R.q([p[0], u - .7, p[1]], [q[0], w - .7, q[1]], [q[0], w + .25, q[1]], [p[0], u + .25, p[1]], '#c3cacd'); } G.q([ax, lo, az], [bx, lo, bz], [bx, b, bz], [ax, a, az], '#9fc6d2'); R.beam([ax, lo, az], [ax, a, az], .16, '#7e878b'); R.beam([ax, lo, az], [bx, lo, bz], .2, '#7e878b'); }
  /* ---- ticket gates on the Collins Street concourse */
  for (let i = 0; i < 9; i++) { const x = -1445 + i * 2.35; B.box(x, X.cy, -237, .34, 1.02, 1.7, '#cfd4d6'); B.box(x, X.cy + 1.02, -237, .36, .05, 1.72, '#1f2427'); B.box(x, X.cy + .78, -236.1, .2, .16, .02, i % 3 ? '#46c35c' : '#e8a33a'); phys.ring([[x - .17, -237.85], [x + .17, -237.85], [x + .17, -236.15], [x - .17, -236.15]], X.cy - .2, X.cy + 1.1, false); }
  /* ---- fence across the tracks at the south end */
  { const z = -226.5; for (const [a, b] of [[-1560, -1476], [-1404, -1392]]) { for (let x = a; x < b; x += 4) { const g = gth(x + 2, z); B.box(x + 2, g, z, 4, 1.7, .06, '#7f888b'); } phys.seg(a, z, b, z, -9, 3, false); } } /* the tracks run on to the viaduct: see rail.js */
  put(T, 'tracks', -1450, -380, 330, 6, M0, false); put(B, 'platforms', -1440, -345, 130, 22); put(R, 'roof', -1440, -330, 130, 26); put(G, 'glass', -1440, -330, 130, 26, gm);
  /* ---- signs */
  { const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), row = (y, h, t, bg, fg, f, al = 'center') => { x.fillStyle = bg; x.fillRect(0, y, 1024, h); x.fillStyle = fg; x.font = `700 ${f}px Arial,sans-serif`; x.textAlign = al; x.textBaseline = 'middle'; x.fillText(t, al === 'center' ? 512 : 40, y + h / 2 + 3); }; row(0, 128, 'Southern Cross', '#0b3d6e', '#fff', 96); row(128, 128, 'Southern Cross Station', '#eef1f2', '#13324a', 84); row(256, 64, '↑ Collins Street      ↑ Trams', '#14202a', '#ffd84a', 44, 'left'); for (let i = 0; i < 16; i++) { const u = i % 8 * 64, v = 320 + (i >> 3) * 64; x.fillStyle = '#14202a'; x.fillRect(u, v, 64, 64); x.fillStyle = '#ffc72c'; x.fillRect(u + 6, v + 6, 52, 52); x.fillStyle = '#14202a'; x.font = '700 40px Arial,sans-serif'; x.textAlign = 'center'; x.fillText(i + 1, u + 32, v + 34); }
    const t = letGo(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const p = [], u = [], ix = []; const add = (cx, y, cz, w, h, a, R4) => { for (const s of [0, 1]) { const o = p.length / 3, e = s ? a + Math.PI : a, dx = Math.cos(e) * w / 2, dz = Math.sin(e) * w / 2, nx = -Math.sin(e) * .06, nz = Math.cos(e) * .06; p.push(cx - dx + nx, y, cz - dz + nz, cx + dx + nx, y, cz + dz + nz, cx + dx + nx, y + h, cz + dz + nz, cx - dx + nx, y + h, cz - dz + nz); u.push(R4[0], R4[1], R4[2], R4[1], R4[2], R4[3], R4[0], R4[3]); ix.push(o, o + 1, o + 2, o, o + 2, o + 3); } };
    const NM = [0, .75, 1, 1], BIG = [0, .5, 1, .75], EX = [0, .375, 1, .5]; add(-1322, 6.2, -300, 22, 2.75, Math.PI / 2, BIG); add(-1322, 6.2, -395, 22, 2.75, Math.PI / 2, BIG); add(-1436, 11.2, -222.6, 20, 2.5, 0, BIG); add(-1436, X.cy + 2.7, -238.4, 8, .5, 0, EX);
    for (const p2 of X.pf) { const b = bbox(p2); for (const z of [-262, -318, -350, -382, -455]) { let x0 = 1e9, x1 = -1e9; for (let x = b[0]; x < b[1]; x += .5) if (inRing(p2, x, z)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } if (x1 - x0 > 4 && inRing(p2, (x0 + x1) / 2, z)) add((x0 + x1) / 2, X.py + 2.75, z, 3.6, .45, 0, NM); } }
    for (const [ref, x, z] of X.num) ref.split(';').slice(0, 2).forEach((n, k) => { const v = parseInt(n.replace(/\D/g, '')) - 1; if (v >= 0) for (const zz of [-300, -365]) { const q = X.pf.find(r => inRing(r, x, z)); if (!q) continue; let x0 = 1e9, x1 = -1e9; const b = bbox(q); for (let a = b[0]; a < b[1]; a += .4) if (inRing(q, a, zz)) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); } if (x1 < x0) continue; const u0 = v % 8 / 16, v1 = 1 - (320 + (v >> 3) * 64) / 512; const two = ref.includes(';') ? k : (v + 1) % 2 ? 0 : 1; const sx = lerp(x0, x1, two ? .3 : .7); if (inRing(q, sx, zz)) add(sx, X.py + 2.7, zz, .9, .9, 0, [u0, v1 - .125, u0 + 1 / 16, v1]); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t })); m.name = 'city_cross:signs'; group.add(m); city.cull.add([m], -1440, -340, 130, 14); }
  viaduct(city, put, gm); fitCross(group, city.cull);
  /* ---- standing trains */
  const cars = []; for (const t of X.tr) t.forEach((c, k) => cars.push({ c, k, n: t.length, first: k === 0, last: k === t.length - 1 }));
  for (const { c: [x, z, a] } of cars) { const ux = Math.cos(a), uz = Math.sin(a), P = (l, o) => [x + ux * l - uz * o, z + uz * l + ux * o]; phys.ring([P(-11.95, -1.5), P(11.95, -1.5), P(11.95, 1.5), P(-11.95, 1.5)], X.ry - .5, X.ry + 3.9, true); }
  let sets = null; return { show(P) { fitRange(P); const d = Math.max(-1553 - P.x, P.x + 1350, -470 - P.z, P.z + 230, 0), on = d < (LOW ? 60 : 160); if (on && !sets) { sets = new THREE.Group(); sets.name = 'cross_trains'; for (const t of X.tr) { const m = trainSet(t.length); m.forEach((o, k) => { const [x, z, a] = t[k]; o.position.set(x, X.ry, z); o.rotation.set(0, -a, 0); sets.add(o); }); } group.add(sets); } if (sets) sets.visible = on; } };
}
/* Collins Street over the railway: deck, kerbs, parapets, piers. Its roadway height comes from the survey. */
function viaduct(city, put, gm) {
  const V = X.br, B = new S(4096), G = new S(256), xs = []; for (let x = V.x0; x < V.x1; x += 4) xs.push(x); xs.push(V.x1); const h = x => { const i = clamp((x - V.x0) / V.dx, 0, V.h.length - 1.001), k = i | 0; return lerp(V.h[k], V.h[k + 1], i - k); };
  const zs = [[V.z0, -217.6, .13, '#8f8d88', 21], [-217.6, -210.6, 0, '#6d7177', 20], [-210.6, -205.2, 0, '#8a8c8e', 20], [-205.2, -198, 0, '#6d7177', 20], [-198, V.z1, .13, '#8f8d88', 21]];
  for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], b = xs[i + 1], ya = h(a), yb = h(b); for (const [z0, z1, u, C, L] of zs) B.quad([a, ya + u, z1], [b, yb + u, z1], [b, yb + u, z0], [a, ya + u, z0], col(C), L); B.q([a, ya - 1.3, V.z0], [b, yb - 1.3, V.z0], [b, yb - 1.3, V.z1], [a, ya - 1.3, V.z1], '#9da1a1'); for (const [z, s] of [[V.z0, 0], [V.z1, 1]]) { const f = [[b, yb - 1.3, z], [a, ya - 1.3, z], [a, ya + .35, z], [b, yb + .35, z]]; s ? B.q(f[1], f[0], f[3], f[2], '#b9bcba') : B.q(...f, '#b9bcba');
      if (!s && a > -1449 && b < -1423) continue; const zz = z + (s ? -.15 : .15); G.q([a, ya + .3, zz], [b, yb + .3, zz], [b, yb + 1.25, zz], [a, ya + 1.25, zz], '#bfe3ea'); B.beam([a, ya + 1.27, zz], [b, yb + 1.27, zz], .08, '#7f888b'); if (b <= V.x1) phys.seg(a, zz, b, zz, Math.min(ya, yb) - 1, Math.max(ya, yb) + 1.4, false); } }
  /* walkable surface: slices follow the slope */
  phys.deck([[V.x0, V.z0], [V.x1 + .3, V.z0], [V.x1 + .3, V.z1], [V.x0, V.z1]], (x, z) => h(x) + (z < -217.6 || z > -198 ? .13 : 0));
  B.q([V.x1, h(V.x1) - .1, V.z1], [V.x1, h(V.x1) - .1, V.z0], [V.x1, X.ry - .4, V.z0], [V.x1, X.ry - .4, V.z1], '#a9aba6'); B.q([V.x1, h(V.x1) - .1, V.z0], [V.x1, h(V.x1) - .1, V.z1], [V.x1, X.ry - .4, V.z1], [V.x1, X.ry - .4, V.z0], '#a9aba6');
  for (let x = V.x1 - 22; x > V.x0; x -= 24) for (const z of [-218, -207, -196]) { if (X.rails.some(l => l.some((p, i) => i && Math.min(l[i - 1][1], p[1]) < z + 1 && Math.max(l[i - 1][1], p[1]) > z - 1 && Math.abs(lerp(l[i - 1][0], p[0], (z - l[i - 1][1]) / ((p[1] - l[i - 1][1]) || 1)) - x) < 2.6))) continue; const g = gth(x, z); B.cyl(x, g - .3, z, .6, h(x) - 1.3 - g + .3, '#a9aba6', 10); phys.post(x, z, .6, g - 1, h(x) - 1.3); }
  put(B, 'viaduct', (V.x0 + V.x1) / 2, -207, 180, 12); put(G, 'viaduct_glass', (V.x0 + V.x1) / 2, -207, 180, 12, gm);
}
