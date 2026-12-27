import { LITE } from './quality.js';
import { THREE, W, th, rng, MAT, Batch, Inst, geosOf, phys, lerp, clamp, shade, inRing, withAO, bbox, col } from './core.js';
import { addSign } from './buildings.js';
import { H } from './city/data.js';
const G = fn => Object.entries(geosOf(fn)).map(([k, g]) => ({ geo: g, mat: MAT[k], tint: 1, cast: !['glow', 'clear', 'paint'].includes(k) }));
const KH = .13;
function rayKerb(x, z, dx, dz, max = 30) { let b = max; for (const k of W.kerb) for (let i = 0; i < k.length - 1; i++) { const a = k[i], c = k[i + 1], ex = c[0] - a[0], ez = c[1] - a[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const qx = a[0] - x, qz = a[1] - z, t = (qx * ez - qz * ex) / den, u = (qx * dz - qz * dx) / den; if (t > .5 && t < b && u >= 0 && u <= 1) b = t; } return b; }
/* ---------- trees ---------- */
export function treeParts(kind, seed, lod) {
  const r = rng(seed); return G(b => {
    const bark = kind === 'gum' ? '#d9cfc0' : kind === 'palm' ? '#8d7355' : '#a89a84'; if (kind === 'palm') { b.rev('plain', 0, 0, [[.035, 0], [.026, .3], [.024, .78], [.045, .84], [.02, .88]], 8, bark, 0); for (let i = 0; i < 16; i++) { const t = i / 16 * 6.2832 + r() * .2, up = i % 2 ? .13 : .04; let p = [0, .85, 0]; for (let k = 1; k <= 4; k++) { const f = k / 4, R = .32 * f, y = .85 + up * Math.sin(f * 2) * 1.6 - f * f * .22; const q = [Math.cos(t) * R, y, Math.sin(t) * R], w = .045 * (1.15 - f), nx = -Math.sin(t) * w, nz = Math.cos(t) * w; const w0 = .045 * (1.15 - (k - 1) / 4), mx = -Math.sin(t) * w0, mz = Math.cos(t) * w0; b.quad('leaf', [p[0] - mx, p[1] - .02, p[2] - mz], [p[0], p[1], p[2]], [q[0], q[1], q[2]], [q[0] - nx, q[1] - .02, q[2] - nz], '#7fa65a'); b.quad('leaf', [p[0], p[1], p[2]], [p[0] + mx, p[1] - .02, p[2] + mz], [q[0] + nx, q[1] - .02, q[2] + nz], [q[0], q[1], q[2]], '#6c9450'); p = q; } } return; }
    b.rev('plain', 0, 0, [[.03, 0], [.019, .06], [.016, .3], [.012, .5]], 8, bark, 0); const blobs = []; const n = kind === 'gum' ? 7 : 10; for (let i = 0; i < n; i++) { const t = i * 2.4 + r(), R = (kind === 'gum' ? .17 : .23) * Math.sqrt((i + .4) / n) * 1.15, y = (kind === 'gum' ? .62 : .54) + r() * .27, s = (kind === 'gum' ? .115 : .15) + r() * .05; blobs.push([Math.cos(t) * R, y, Math.sin(t) * R, s]); if (i < 5) b.beam('plain', [0, .3 + i * .03, 0], [Math.cos(t) * R * .9, y - .04, Math.sin(t) * R * .9], .014, bark); } blobs.push([0, .84, 0, .15]);
    const ico = new THREE.IcosahedronGeometry(1, lod ? 1 : matchMedia('(pointer: coarse)').matches || kind.far ? 2 : 3), P = ico.attributes.position; const g2 = kind === 'gum' ? ['#7e9a63', '#aebf86'] : ['#4d8038', '#93bb58']; const h3 = (x, y, z) => Math.sin(x * 5.1 + y * 3.7) * Math.sin(y * 6.3 + z * 4.1) * Math.sin(z * 5.7 + x * 2.9);
    if (lod) { const q = blobs.splice(0); for (let i = 0; i < q.length; i += 3) { const g = q.slice(i, i + 3), m = k => g.reduce((a, b) => a + b[k], 0) / g.length; blobs.push([m(0), m(1), m(2), m(3) * 1.5]); } }
    for (const [bx, by, bz, s] of blobs) { const B = b.buf('leaf', 0, 0); for (let i = 0; i < P.count; i += 3) { for (let k = 0; k < 3; k++) { const x = P.getX(i + k), y = P.getY(i + k), z = P.getZ(i + k), d = 1 + .26 * h3(x + bx * 9, y + by * 9, z + bz * 9); const px = bx + x * s * d, py = by + y * s * d * .82, pz = bz + z * s * d; const t = clamp((py - .42) / .55, 0, 1), c = { r: lerp(col(g2[0]).r, col(g2[1]).r, t), g: lerp(col(g2[0]).g, col(g2[1]).g, t), b: lerp(col(g2[0]).b, col(g2[1]).b, t) }; const nx = x * .7 + bx * 1.6, ny = y * .7 + (by - .62) * 1.4 + .25, nz = z * .7 + bz * 1.6, l = Math.hypot(nx, ny, nz); B.v(px, py, pz, nx / l, ny / l, nz / l, 0, 0, c); B.i.push(B.n - 1); } } }
  });
}
/* cars parked on kerbs, so the game can break into one and drive it */
export const furniture = () => { const I = {};
  I.bollard = new Inst('bollard', G(b => { b.rev('metal', 0, 0, [[.1, 0], [.1, .1], [.065, .14], [.06, .82], [.085, .86], [.08, .94], [.03, 1]], 10, '#ffffff', 0); }));
  I.hoop = new Inst('bike_hoop', G(b => { const p = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; p.push([-Math.cos(a) * .38, .52 + Math.sin(a) * .34, 0]); } p.unshift([-.38, 0, 0]); p.push([.38, 0, 0]); for (let i = 0; i < p.length - 1; i++) b.beam('metal', p[i], p[i + 1], .05, '#cfd4d6'); }));
  I.seat = new Inst('seat', G(b => { for (let i = 0; i < 4; i++) b.box('wood', 0, .44, -.2 + i * .13, 1.9, .045, .11, '#c79a63'); for (let i = 0; i < 3; i++) b.box('wood', 0, .56 + i * .13, .27 + i * .025, 1.9, .1, .04, '#c79a63'); for (const s of [-.8, .8]) { b.box('metal', s, 0, 0, .06, .44, .48, '#3f4a4a'); b.beam('metal', [s, .4, .24], [s, .95, .33], .055, '#3f4a4a'); } }));
  I.bin = new Inst('litter_bin', G(b => { b.box('metal', 0, .04, 0, .62, 1.12, .62, '#3f6b57'); b.box('metal', 0, 1.16, 0, .68, .1, .68, '#2c4a3d'); b.box('plain', 0, .82, .32, .4, .16, .02, '#1b1f1f'); b.box('plain', 0, .35, .32, .36, .36, .02, '#8fcf6a'); }));
  I.planter = new Inst('planter', G(b => { b.box('conc', 0, 0, 0, 1.15, .62, 1.15, '#8e9396'); b.box('plain', 0, .6, 0, .98, .05, .98, '#5a4636'); for (const [x, z, s, c] of [[-.22, .1, .34, '#6ea04a'], [.24, -.14, .38, '#7fb457'], [.05, .27, .3, '#8fc265'], [-.12, -.27, .3, '#649243']]) b.rev('leaf', x, z, [[s * .6, 0], [s, s * .5], [s * .85, s * 1.1], [.02, s * 1.45]], 8, c, .6); for (const [x, z, c] of [[-.3, .3, '#f3c74f'], [.32, .2, '#e8607a'], [.1, -.33, '#f4f0e6'], [-.05, .05, '#e8607a']]) b.rev('plain', x, z, [[.05, 0], [.07, .05], [.01, .1]], 6, c, 1.0); }));
  I.fountain = new Inst('drinking_fountain', G(b => { b.box('metal', 0, 0, 0, .3, 1, .3, '#3b8fc4'); b.box('metal', 0, 1, 0, .42, .08, .42, '#d2d8da'); }));
  I.phone = new Inst('phone', G(b => { b.box('plain', 0, 0, -.35, .95, 2.35, .08, '#e8702a'); b.box('plain', 0, 2.25, 0, 1, .25, .85, '#e8702a'); b.box('metal', 0, .9, -.25, .4, .7, .18, '#3c4246'); b.box('clear', -.46, .3, 0, .03, 1.9, .7, '#bfe0e6'); }));
  I.post = new Inst('post_box', G(b => { b.box('plain', 0, .2, 0, .52, 1.05, .5, '#d0312d'); b.rev('plain', 0, 0, [[.36, 0], [.28, .1], [.02, .16]], 10, '#d0312d', 1.25); b.box('plain', 0, 1.02, .255, .34, .05, .02, '#222'); b.box('plain', 0, .7, .255, .3, .2, .01, '#fff'); for (const s of [-.2, .2]) b.box('plain', s, 0, 0, .08, .2, .4, '#333'); }));
  I.hydrant = new Inst('hydrant_plate', G(b => { b.box('plain', 0, 0, 0, .5, .03, .35, '#e9c63d'); }));
  I.cabinet = new Inst('street_cabinet', G(b => { b.box('metal', 0, 0, 0, .9, 1.3, .42, '#7f9186'); b.box('metal', 0, 1.3, 0, .98, .06, .5, '#5f7067'); }));
  I.block = new Inst('bluestone_block', G(b => { b.box('ashlar', 0, 0, 0, .8, .5, .8, '#737a80'); }));
  I.pillar = new Inst('info_pillar', G(b => { b.box('metal', 0, 0, 0, .8, 2.3, .22, '#23577a'); b.box('plain', 0, 1, .12, .66, 1, .01, '#eef3f0'); b.box('plain', 0, 1, -.12, .66, 1, .01, '#eef3f0'); }));
  return I; };
export function buildProps(scene) {
  const r = rng(5), B = new Batch('street_infrastructure'); const gy = (x, z) => th(x, z) + KH; const I = furniture();
  /* trees at surveyed positions; heights measured from the DSM */
  const T = { plane: [1, 2, 3].map(s => new Inst('tree_plane' + s, treeParts('plane', s * 91, LITE))), gum: [new Inst('tree_gum', treeParts('gum', 7, LITE))], palm: [new Inst('tree_palm', treeParts('palm', 9, LITE))] }; for (const t of W.pts.tree) { const [x, z, h, n] = t; const k = /Gum|gum|apple|Eucal/.test(n) ? 'gum' : /Palm/.test(n) ? 'palm' : 'plane'; const A = T[k], H = clamp(h, 5, k === 'gum' ? 17 : 14), w = H * (k === 'plane' ? clamp(1.02, .8, 1.1) : .9); const tone = .9 + r() * .2; A[r() * A.length | 0].add(x, gy(x, z) - .05, z, r() * 6.28, w, H, w, { r: tone, g: tone, b: tone * .97 }); phys.post(x, z, .22); B.box('metal', x, gy(x, z) - .02, z, 1.5, .035, 1.5, '#6a6f72'); } for (const k in T) T[k].forEach(i => i.build(scene));
  /* council + OSM furniture */
  const rad = { bollard: .1, seat: .5, bin: .4, planter: .62, fountain: .2, phone: .5, post: .32, cabinet: .4, block: .45, pillar: .4 }; const tint = d => /Princes|Fed|Town Hall/.test(d || '') ? '#6f787c' : /White/.test(d || '') ? '#f0f0ec' : /Cast Iron|Station/.test(d || '') ? '#3a5b4e' : '#9ba3a6';
  for (const k in I) for (const p of W.pts[k] || []) { if (k === 'art') continue; if (p[0] > 28 && p[0] < 33.5 && p[1] < 13 && p[1] > -90 && k !== 'bin') continue; const y = k === 'hydrant' ? th(p[0], p[1]) + KH : phys.ground(p[0], p[1], 5) + (phys.ground(p[0], p[1], 5) > th(p[0], p[1]) + .05 ? 0 : KH); I[k].add(p[0], y - .02, p[1], -p[2] + (k === 'hoop' ? Math.PI / 2 : 0), 1, 1, 1, k === 'bollard' ? tint(p[3]) : '#ffffff'); if (rad[k]) phys.post(p[0], p[1], rad[k], -99, y + 1.2); }
  /* traffic signals at both ends of every signalised OSM crossing */
  const lamps = []; const pole = (x, z, rot, axis) => { const y = gy(x, z) - .05; B.cyl('metal', x, y, z, .075, 3.9, '#d9b43a', 8); B.cyl('metal', x, y, z, .13, .25, '#5a5f60', 8); phys.post(x, z, .14); for (const f of [0, Math.PI]) { const a = rot + f, c = Math.cos(a), s = Math.sin(a), hx = x + c * .16, hz = z + s * .16; B.box('plain', hx, y + 2.75, hz, .5, 1.15, .05, '#15191b', a + Math.PI / 2); B.box('plain', hx + c * .1, y + 2.85, hz + s * .1, .3, .95, .2, '#23292b', a + Math.PI / 2); for (let i = 0; i < 3; i++) { lamps.push([hx + c * .215, y + 3.65 - i * .31, hz + s * .215, a, axis, i]); B.box('plain', hx + c * .27, y + 3.76 - i * .31, hz + s * .27, .26, .03, .16, '#15191b', a + Math.PI / 2); } } };
  const pedh = (x, z, a, axis) => { const y = gy(x, z) - .05, c = Math.cos(a), s = Math.sin(a); B.box('plain', x + c * .17, y + 2.05, z + s * .17, .28, .56, .18, '#23292b', a + Math.PI / 2); lamps.push([x + c * .275, y + 2.47, z + s * .275, a, axis, 3], [x + c * .275, y + 2.2, z + s * .275, a, axis, 4]); B.box('plain', x - c * .1, y + 1.05, z - s * .1, .14, .26, .1, '#e8c63a', a + Math.PI / 2); };
  const used = []; for (const c of W.cross) { if (!c.sig) continue; const a = c.p[0], b = c.p[c.p.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 7 || L > 45) continue; const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, ax = Math.abs(ux) > Math.abs(uz) ? 1 : 2; for (const [p, s] of [[a, -1], [b, 1]]) { const x = p[0] + ux * s * .75 - uz * 1.9 * s, z = p[1] + uz * s * .75 + ux * 1.9 * s; if (used.some(q => Math.hypot(q[0] - x, q[1] - z) < 1.6) || phys.near(x, z).length && (() => { const q = { x, z }; phys.resolve(q, .3, th(x, z)); return Math.hypot(q.x - x, q.z - z) > .05; })()) continue; used.push([x, z]); const along = Math.atan2(uz, ux); pole(x, z, along + Math.PI / 2, ax); pedh(x, z, along + (s > 0 ? Math.PI : 0), ax); } }
  const LG = new THREE.CircleGeometry(.115, 14), LM = new THREE.MeshBasicMaterial({ toneMapped: false }), lm = new THREE.InstancedMesh(LG, LM, Math.max(1, lamps.length)); lm.name = 'signal_lamps'; { const m = new THREE.Matrix4(), q = new THREE.Quaternion(); lamps.forEach((l, i) => { m.compose(new THREE.Vector3(l[0], l[1], l[2]), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 - l[3]), new THREE.Vector3(1, 1, 1)); lm.setMatrixAt(i, m); lm.setColorAt(i, new THREE.Color('#222')); }); } scene.add(lm);
  const C = { r: new THREE.Color('#ff3b2f'), y: new THREE.Color('#ffc22e'), g: new THREE.Color('#2df08c'), o: new THREE.Color('#20272a') }; const sig = { t: 4, st: -1, phase(ew) { const t = this.t % 44; return ew ? t < 18 : t >= 22 && t < 40; }, tramGo(ew) { const t = this.t % 44; return ew ? t < 14 : t >= 22 && t < 36; }, walk(c) { const t = this.t % 44; return c === 1 ? t < 13 : t > 22 && t < 35; }, update(dt) { this.t += dt; const t = this.t % 44, A = t < 18 ? 2 : t < 21 ? 1 : 0, Bs = t >= 22 && t < 40 ? 2 : t >= 40 && t < 43 ? 1 : 0; const k = A * 10 + Bs + (this.walk(1) ? 100 : 0) + (this.walk(2) ? 200 : 0); if (k === this.st) return; this.st = k; lamps.forEach((l, i) => { const veh = l[4] === 1 ? Bs : A; const c = l[5] < 3 ? (l[5] === 2 - veh ? [C.r, C.y, C.g][l[5]] : C.o) : this.walk(l[4]) ? (l[5] === 4 ? C.g : C.o) : (l[5] === 3 ? C.r : C.o); lm.setColorAt(i, c); }); lm.instanceColor.needsUpdate = true; } };
  /* tram overhead: poles with lights, span wires, contact wires */
  const wire = []; const ln = (a, b) => wire.push(...a, ...b); const lampPole = (x, z, dx, dz) => { if (x > 24 && x < 38 && z < 18 && z > 5) return; const y = gy(x, z); B.rev('metal', x, z, [[.17, 0], [.17, .5], [.11, .6], [.075, 7.6]], 8, '#4a5c56', y - .05); B.beam('metal', [x, y + 7.4, z], [x + dx * 1.9, y + 7.9, z + dz * 1.9], .08, '#4a5c56'); B.box('metal', x + dx * 2.1, y + 7.82, z + dz * 2.1, .4 + Math.abs(dx) * .5, .12, .4 + Math.abs(dz) * .5, '#5b6e67'); B.box('glow', x + dx * 2.1, y + 7.79, z + dz * 2.1, .3 + Math.abs(dx) * .4, .03, .3 + Math.abs(dz) * .4, '#fff7e0'); phys.post(x, z, .2); return y; }; const clearP = (x, z) => { const q = { x, z }; phys.resolve(q, .25, th(x, z)); return Math.hypot(q.x - x, q.z - z) < .02 && !W.cross.some(c => c.p.some(p => Math.hypot(p[0] - x, p[1] - z) < 4)); };
  const span = (x, z, dx, dz) => { const a = rayKerb(x, z, dx, dz), b = rayKerb(x, z, -dx, -dz); const A = [x + dx * (a + .65), z + dz * (a + .65)], Q = [x - dx * (b + .65), z - dz * (b + .65)]; if (a > 28 || b > 28) return; const ok = [A, Q].map(p => clearP(p[0], p[1])); if (!ok[0] && !ok[1]) return; const h = th(x, z) + 6.3; if (ok[0]) lampPole(A[0], A[1], -dx, -dz); if (ok[1]) lampPole(Q[0], Q[1], dx, dz); ln([A[0], h + .4, A[1]], [x, h, z]); ln([x, h, z], [Q[0], h + .4, Q[1]]); };
  for (let x = -372; x < 96; x += 29) span(x, 22.4, 0, 1); for (let z = -88; z < 160; z += 27) span(-148, z, 1, 0); for (let z = -84; z < 4; z += 28) span(-383, z, 1, 0);
  for (const l of W.tram) for (let i = 0; i < l.length - 1; i++) { const a = l[i], b = l[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 8)); for (let s = 0; s < n; s++) { const P = t => { const x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t); return [x, th(x, z) + 5.75, z]; }; ln(P(s / n), P((s + 1) / n)); } } { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#39434a', transparent: true, opacity: .7 })); m.name = 'tram_overhead'; scene.add(m); }
  for (let x = -60; x < 70; x += 26) { const b = rayKerb(x, -92, 0, 1, 12); const z = -92 + b + .5; if (b < 12 && clearP(x, z)) lampPole(x, z, 0, -1); } for (let z = -70; z < 10; z += 26) { const b = rayKerb(88, z, 1, 0, 18); if (b < 18 && clearP(88 + b + .6, z)) lampPole(88 + b + .6, z, -1, 0); const c = rayKerb(78, z, -1, 0, 18); if (c < 18 && clearP(78 - c - .6, z)) lampPole(78 - c - .6, z, 1, 0); }
  /* tram stop shelters */
  for (const s of W.tramstops) { if (!s.box || /Platform/.test(s.n)) continue; const [x0, x1, z0, z1] = s.box, L = s.long ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, wd = s.long ? z1 - z0 : x1 - x0; if (L < 12 || wd < 1.7) continue; const n = L > 40 ? 3 : 2; for (let i = 0; i < n; i++) { const t = (i + 1) / (n + 1), x = s.long ? lerp(x0, x1, t) : cx, z = s.long ? cz : lerp(z0, z1, t); if (!inRing(s.r, x, z)) continue; const y = th(x, z) + .3, rot = s.long ? 0 : Math.PI / 2, c = Math.cos(rot), q = Math.sin(rot); B.box('metal', x, y + 2.35, z, 5, .12, Math.min(1.7, wd - .4), '#dfe4e4', rot); B.box('plain', x, y + 2.22, z, 5.04, .13, Math.min(1.74, wd - .36), '#78be20', rot); for (const e of [-2.2, 0, 2.2]) { B.box('metal', x + c * e, y, z + q * e, .09, 2.3, .09, '#5b666a', rot); phys.post(x + c * e, z + q * e, .1); } for (const e of [-1.1, 1.1]) { B.box('clear', x + c * e, y + .3, z + q * e, 2, 1.8, .03, '#bfe0e6', rot); } phys.seg(x - c * 2.2, z - q * 2.2, x + c * 2.2, z + q * 2.2, y - 1, y + 2.3, false); B.box('wood', x - q * .35, y + .45, z + c * .35, 3.6, .06, .35, '#b98a55', rot); for (const e of [-1.4, 1.4]) B.box('metal', x - q * .35 + c * e, y, z + c * .35 + q * e, .06, .45, .3, '#4c575b', rot); }
    const px = s.long ? x0 + 1.6 : cx, pz = s.long ? cz : z0 + 1.6, y = th(px, pz) + .3; if (inRing(s.r, px, pz)) { B.box('metal', px, y, pz, .1, 3, .1, '#4c575b'); B.box('plain', px, y + 2.3, pz, s.long ? .08 : .62, .8, s.long ? .62 : .08, '#78be20'); phys.post(px, pz, .1); for (const f of s.long ? [Math.PI / 2, -Math.PI / 2] : [0, Math.PI]) addSign('Stop ' + (s.n.match(/\d+/) || [''])[0], px + Math.sin(f) * .05, y + 2.7, pz + Math.cos(f) * .05, f, .56, .24, '#ffffff', '#1d2b1d'); } }
  /* no cars in this map: the kerbs, bays and lanes are left clear */
  /* Hosier Lane dressing: bins, crates, festoon lights, wall lamps */
  const LX = z => 30.5; const D = new Inst('wheelie_bin', G(b => { b.box('plain', 0, .1, 0, .56, .85, .6, '#ffffff'); b.box('plain', 0, .95, .02, .62, .08, .7, '#e0e0e0'); b.box('plain', 0, 1.0, -.33, .5, .05, .06, '#444'); b.box('plain', 0, 0, -.22, .62, .18, .16, '#222'); })), Sk = new Inst('dumpster', G(b => { b.box('metal', 0, .15, 0, 1.9, 1.05, 1, '#ffffff'); for (let i = 0; i < 4; i++) b.box('metal', -.75 + i * .5, .15, .5, .07, 1.05, .06, '#dddddd'); b.box('plain', 0, 1.2, 0, 1.94, .07, 1.04, '#3b4043'); for (const x of [-.7, .7]) b.box('plain', x, 0, 0, .14, .15, .8, '#222'); })), Cr = new Inst('milk_crate', G(b => { b.box('plain', 0, 0, 0, .34, .29, .34, '#ffffff'); b.box('plain', 0, .27, 0, .29, .025, .29, '#5a5a5a'); }));
  const wall = (z, s) => { const f = phys.ray(30.4, z, s * 6, 0, th(30.4, z) + 1); return f < 1 ? 30.4 + s * 6 * f : null; };
  const place = (inst, z, s, off, rot, c, rad, o = 0) => { const x = wall(z, s); if (x === null) return; const px = x - s * off; inst.add(px, th(px, z) + o, z, rot, 1, 1, 1, c); if (!o) phys.post(px, z, rad, -99, th(px, z) + 1.3); };
  for (const [z, s, c] of [[-24.6, -1, '#3f7a4d'], [-25.4, -1, '#b8423a'], [-49, 1, '#3f7a4d'], [-49.8, 1, '#e3b23c'], [-72, -1, '#3f7a4d'], [2.5, 1, '#3f7a4d']]) place(D, z, s, .42, s > 0 ? -Math.PI / 2 : Math.PI / 2, c, .38); place(Sk, -38, 1, .62, Math.PI / 2, '#3f8f86', .75); place(Sk, -64, 1, .62, Math.PI / 2, '#d0803a', .75); for (const [z, s, c] of [[-8, -1, '#2f6fb0'], [-8.4, -1, '#d94f4f'], [-57, -1, '#2f6fb0'], [-31, -1, '#e0b13c']]) { place(Cr, z, s, .3, r(), c, .2); if (r() < .7) place(Cr, z, s, .3, r(), c, 0, .29); }
  const fw = []; for (let z = 6; z > -86; z -= 11) { const a = wall(z, -1), b = wall(z - 3, 1); if (a === null || b === null) continue; const h = Math.max(th(a, z), th(b, z - 3)) + 6.4; let q = null; for (let i = 0; i <= 8; i++) { const t = i / 8, p = [lerp(a, b, t), h - Math.sin(t * Math.PI) * .45, z - 3 * t]; if (q) fw.push(...q, ...p); q = p; if (i > 0 && i < 8) B.rev('glow', p[0], p[2], [[.01, -.13], [.055, -.08], [.05, -.02], [.01, 0]], 6, '#ffe3a0', p[1]); } } { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(fw, 3)); scene.add(Object.assign(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#2b2f33' })), { name: 'hosier_festoon' })); }
  /* ---------- street name posts and road signage ----------
     The City of Melbourne hangs a white blade with black lettering on a grey post at the corner, and the
     signs the street itself carries: the 40 limit, one-way arrows, tram and loading zones. One post every
     ~120 m of each named CBD street, on the kerb side, blade facing along the street both ways. */
  {
    const NAMED = new Set(['Flinders Street', 'Flinders Lane', 'Collins Street', 'Little Collins Street', 'Bourke Street', 'Little Bourke Street',
      'Lonsdale Street', 'Little Lonsdale Street', 'La Trobe Street', 'Swanston Street', 'Elizabeth Street', 'Queen Street', 'William Street',
      'King Street', 'Spencer Street', 'Russell Street', 'Exhibition Street', 'Spring Street', 'Victoria Parade', 'Peel Street', 'Dudley Street']);
    const EXTRA = [['40', '#f7f7f2', '#c8102e'], ['ONE WAY', '#f7f7f2', '#16181a'], ['TRAM', '#f7f7f2', '#1f5b3c'], ['LOADING ZONE', '#f7f7f2', '#16181a'], ['NO STANDING', '#f7f7f2', '#c8102e']];
    let n = 0;
    for (const [name, , lines] of H.streets) {
      if (!NAMED.has(name)) continue;
      for (const ln of lines) {
        let run = 1e9;
        for (let i = 1; i < ln.length; i++) {
          const a = ln[i - 1], b = ln[i], seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (seg < .5) continue;
          run += seg;
          if (run < 120) continue;                                  // a post about every 120 m of frontage
          run = 0;
          const dx = (b[0] - a[0]) / seg, dz = (b[1] - a[1]) / seg, nx = -dz, nz = dx;
          const x = b[0] + nx * 4.6, z = b[1] + nz * 4.6;
          if (th(x, z) < -20 || !clearP(x, z)) continue;
          const y = gy(x, z), rot = Math.atan2(nx, nz);
          B.rev('metal', x, z, [[.055, 0], [.05, 2.9], [.04, 3.06]], 6, '#8a9296', y);   // the post
          for (const s of [0, Math.PI])                                  // the blade, both faces
            addSign(name, x + Math.sin(rot + s) * .07, y + 2.78, z + Math.cos(rot + s) * .07, rot + s, 1.6, .32, '#f4f4ee', '#141414');
          if (n % 3 === 0) {                                             // and, on some posts, a road sign
            const e = EXTRA[(n / 3 | 0) % EXTRA.length];
            addSign(e[0], x + Math.sin(rot + Math.PI / 2) * .07, y + 2.2, z + Math.cos(rot + Math.PI / 2) * .07, rot + Math.PI / 2, .6, .6, e[1], e[2]);
          }
          phys.post(x, z, .07);
          n++;
        }
      }
    }
  }
  /* ---------- Bourke Street Mall ----------
     Between Swanston and Elizabeth the street is not a road: it is paved across at footpath level, closed at
     both ends with bollards, with the seats and planter boxes that live there and the mall's name on a green
     post at each end. The tram tracks stay where they are: the 86 and 96 run through the mall. */
  {
    const X0 = -371, X1 = -146, Z0 = -452, Z1 = -428, NX = 18, NZ = 3;
    for (let i = 0; i < NX; i++) {
      const xa = lerp(X0, X1, i / NX), xb = lerp(X0, X1, (i + 1) / NX);
      for (let j = 0; j < NZ; j++) {
        const za = lerp(Z0, Z1, j / NZ), zb = lerp(Z0, Z1, (j + 1) / NZ), y = (a, b) => th(a, b) + .14;
        B.quad('plain', [xa, y(xa, za), za], [xa, y(xa, zb), zb], [xb, y(xb, zb), zb], [xb, y(xb, za), za], j === 1 ? '#c9c3b6' : '#d2ccbf');
      }
    }
    for (const [xe, dir] of [[X0 + 1.6, 1], [X1 - 1.6, -1]]) {                  /* bollards across each end */
      for (let z = Z0 + 2; z < Z1 - 1; z += 2.9) {
        const y = th(xe, z);
        B.rev('metal', xe, z, [[.1, 0], [.1, .1], [.06, .13], [.055, .92], [.08, .96], [.075, 1.02], [.02, 1.05]], 8, '#3c4245', y);
        phys.post(xe, z, .1);
      }
      const y = gy(X0 + 2, -434);
      addSign('BOURKE STREET MALL', xe + dir * .1, y + 3.25, -434, dir > 0 ? 0 : Math.PI, 3.4, .52, '#1f5b3c', '#ffffff');
      B.rev('metal', xe + dir * .08, -434, [[.05, 0], [.045, 3.1], [.03, 3.25]], 6, '#8a9296', y);
      phys.post(xe + dir * .08, -434, .06);
    }
    for (let x = X0 + 18; x < X1 - 12; x += 26) {                                /* seats and planter boxes */
      for (const [z, s] of [[Z1 - 3.2, 1], [Z0 + 3.2, -1]]) {
        const y = th(x, z);
        B.box('plain', x, y + .42, z, 1.9, .12, .52, '#7a6a55');                 /* seat */
        B.box('metal', x, y + .08, z, 1.7, .34, .16, '#4a4f52');                 /* legs */
        B.box('conc', x + 6, y + .05, z, 2.4, .55, 1.1, '#b4aea2');              /* planter */
        B.box('plain', x + 6, y + .58, z, 2.2, .22, .95, '#4d7a3a');             /* planting */
        phys.post(x, z, .3);
      }
    }
  }
  D.build(scene); Sk.build(scene); Cr.build(scene); addSign('Hosier Lane', 28.3, th(29, 12.6) + 3.1, 12.95, 0, 1.5, .28, '#1f5b3c', '#ffffff');
  /* Fed Square + forecourt deck chairs, umbrellas */
  for (const [x, z, c] of [[-100, 118, '#e8b23c'], [-93, 124, '#d9574a'], [-78, 96, '#e8b23c'], [-74, 103, '#2f8f8f'], [-60, 128, '#d9574a'], [-50, 124, '#e8b23c'], [-42, 130, '#2f8f8f']]) { const y = gy(x, z); if (phys.near(x, z).some(o => o.t === 0 && Math.min(Math.hypot(o.ax - x, o.az - z), Math.hypot(o.bx - x, o.bz - z)) < 2)) continue; B.cyl('metal', x, y, z, .04, 2.6, '#e9e4d8', 6); B.rev('plain', x, z, [[1.5, 0], [.8, .32], [.02, .55]], 8, [c, shade(c, 1.1)], y + 2.2, 0, false); B.rev('plain', x, z, [[.02, .5], [1.5, -.01]], 8, shade(c, .8), y + 2.2, 0, false); B.cyl('wood', x, y + .7, z, .5, .05, '#c79a63', 10); phys.post(x, z, .5, -99, y + 1); }
  for (const k in I) I[k].build(scene); B.build(scene); return sig;
}
