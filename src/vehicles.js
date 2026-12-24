import { blocks } from './traffic.js';
import { H } from './city/data.js';
import { LOW, LITE } from './quality.js';
import { THREE, W, th, MAT, Batch, geosOf, lerp, clamp, phys, railY, shade, col } from './core.js';
/* ---------- lofted vehicle bodies: rounded-rectangle sections along x ---------- */
function section(w, y0, y1, r, n = 4) { const p = []; const c = [[w - r, y1 - r, 0], [-w + r, y1 - r, 1], [-w + .1, y0 + .1, 2], [w - .1, y0 + .1, 3]]; for (let k = 0; k < 4; k++) { const rr = k < 2 ? r : .1; for (let i = 0; i <= n; i++) { const a = (k + i / n) * Math.PI / 2; p.push([c[k][0] + Math.cos(a) * rr, c[k][1] + Math.sin(a) * rr]); } } return p; }
function loft(b, rings, colf, mat = 'plain', capc = null) { for (let i = 0; i < rings.length - 1; i++) { const [x0, A] = rings[i], [x1, B] = rings[i + 1], n = A.length; for (let k = 0; k < n; k++) { const m = (k + 1) % n; const a = [x0, A[k][1], A[k][0]], c = [x0, A[m][1], A[m][0]], d = [x1, B[m][1], B[m][0]], e = [x1, B[k][1], B[k][0]]; b.quad(mat, c, a, e, d, colf((a[1] + c[1] + d[1] + e[1]) / 4, (x0 + x1) / 2)); } } const cap = (x, A, s) => { const cy = A.reduce((q, p) => q + p[1], 0) / A.length; for (let k = 0; k < A.length; k++) { const m = (k + 1) % A.length, p = [x, A[k][1], A[k][0]], q = [x, A[m][1], A[m][0]]; s > 0 ? b.tri(mat, [x, cy, 0], q, p, A[0][0] > .84 && x * s < 11.6 && capc ? capc : colf((p[1] + cy) / 2, x)) : b.tri(mat, [x, cy, 0], p, q, A[0][0] > .84 && capc ? capc : colf((p[1] + cy) / 2, x)); } }; cap(rings[rings.length - 1][0], rings[rings.length - 1][1], 1); cap(rings[0][0], rings[0][1], -1); }
const side = (b, mat, x0, x1, y0, y1, w, c, c2) => { b.quad(mat, [x0, y0, w], [x1, y0, w], [x1, y1, w], [x0, y1, w], c, null, c2); b.quad(mat, [x1, y0, -w], [x0, y0, -w], [x0, y1, -w], [x1, y1, -w], c, null, c2); };
const wheels = (b, xs, y, r, w) => { for (const x of xs) for (const s of [-1, 1]) { const seg = 12; for (let i = 0; i < seg; i++) { const t = i / seg * 6.2832, u = (i + 1) / seg * 6.2832; const P = (a, z) => [x + Math.cos(a) * r, y + Math.sin(a) * r, z]; const z = s * w; s > 0 ? b.tri('plain', [x, y, z], P(t, z), P(u, z), '#3d4144') : b.tri('plain', [x, y, z], P(u, z), P(t, z), '#3d4144'); b.quad('plain', P(u, w), P(t, w), P(t, -w), P(u, -w), '#2b2e30'); } } };
const gcache = new Map();
const tramMat = k => MAT[k];
function group(fn, name, tram) { let g = gcache.get(name); if (!g) { const b = new Batch('t'); b.chunked = false; fn(b); g = { o: {}, dest: b.userDest }; for (const [k, B] of b.m) g.o[k] = B.geo(); gcache.set(name, g); } const G = new THREE.Group(); G.name = name; for (const [k, geo] of Object.entries(g.o)) { const m = new THREE.Mesh(geo, tram ? tramMat(k) : MAT[k]); m.receiveShadow = true; if (k === 'tglass') m.renderOrder = 3; G.add(m); } return G; }
/* destination displays */
function display(text, w, h, fg, bg, led) { const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 512, c.height); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; let f = c.height * .82; x.font = `700 ${f}px "Arial Narrow",Arial,sans-serif`; const k = Math.min(1, 480 / x.measureText(text).width); x.save(); x.translate(256, c.height * .54); x.scale(k, 1); x.fillText(text, 0, 0); x.restore(); if (led) { x.fillStyle = 'rgba(0,0,0,.42)'; for (let i = 0; i < 512; i += 4) x.fillRect(i, 0, 1, c.height); for (let i = 0; i < c.height; i += 4) x.fillRect(0, i, 512, 1); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: !led, polygonOffset: true, polygonOffsetFactor: -2 })); }
const GD = '#33505c', GL = '#8fb8c6';
/* ---------- tram modelling ---------- */
const mir = p => [...p, ...p.slice(0, -1).reverse().map(([z, y]) => [-z, y])];
const wAt = (p, y) => { for (let i = 1; i < p.length; i++) if (y <= p[i][1] + 1e-6) return lerp(p[i - 1][0], p[i][0], clamp((y - p[i - 1][1]) / (p[i][1] - p[i - 1][1] || 1), 0, 1)); return p[p.length - 1][0]; };
/* skin of straight body: cross-section swept along stations, leaving real openings where hole() says so */
function shell(b, xs, half, colf, hole, mat = 'gloss') { const A = mir(half), n = A.length; for (let i = 0; i < xs.length - 1; i++) for (let k = 0; k < n - 1; k++) { const lo = Math.min(A[k][1], A[k + 1][1]), hi = Math.max(A[k][1], A[k + 1][1]); if (hole(i, lo, hi)) continue; const P = (x, q) => [x, q[1], q[0]]; b.quad(mat, P(xs[i], A[k + 1]), P(xs[i], A[k]), P(xs[i + 1], A[k]), P(xs[i + 1], A[k + 1]), colf((lo + hi) / 2, (xs[i] + xs[i + 1]) / 2)); } }
/* smooth curved front: rows of height, columns across; returns the surface point for placing lamps and signs */
function nose(b, s, L, xb, half, ys, rake, curve, pow, mc) {
  const cols = 14, pt = (y, q) => { const z = q * wAt(half, y); return [s * (L - rake(y) - curve * Math.pow(Math.min(1, Math.abs(z) / 1.31), pow)), y, z]; }; const G = ys.map(y => { const r = [[s * xb, y, -wAt(half, y)]]; for (let c = 0; c <= cols; c++) r.push(pt(y, c / cols * 2 - 1)); r.push([s * xb, y, wAt(half, y)]); return r; });
  const N = G.map((r, i) => r.map((p, j) => { const u = r[Math.min(j + 1, r.length - 1)], v = r[Math.max(j - 1, 0)], a = G[Math.min(i + 1, G.length - 1)][j], c = G[Math.max(i - 1, 0)][j]; const ux = u[0] - v[0], uy = u[1] - v[1], uz = u[2] - v[2], vx = a[0] - c[0], vy = a[1] - c[1], vz = a[2] - c[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = (Math.hypot(nx, ny, nz) || 1) * (nx * s < 0 ? -1 : 1); return [nx / l, ny / l, nz / l]; }));
  for (let i = 0; i < G.length - 1; i++) for (let j = 0; j < G[0].length - 1; j++) { const q = (j - .5) / cols * 2 - 1, [m, c] = mc((ys[i] + ys[i + 1]) / 2, clamp(q, -1.2, 1.2), j === 0 || j === G[0].length - 2); const B = b.buf(m, 0, 0), k = []; for (const [a, e] of [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]]) { const p = G[a][e], n = N[a][e]; k.push(B.v(...p, ...n, 0, 0, col(c))); } s > 0 ? B.i.push(k[0], k[2], k[1], k[0], k[3], k[2]) : B.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); }
  return pt;
}
/* seated passenger, seen through the glass */
const SKN = ['#e9c09c', '#c98f66', '#8a5a3c', '#f0d0b2', '#6d4630'], CLO = ['#a8473c', '#2f5d7c', '#d9b04a', '#3c4048', '#5d8a6a', '#e4ded0', '#7d5a8c', '#24262b'], HAI = ['#241812', '#54351f', '#b98d4e', '#15151a', '#8d8d8b'];
function rider(b, x, y, z, d, r) { const pick = a => a[r() * a.length | 0], c = pick(CLO), sk = pick(SKN), h = pick(HAI); b.rev('plain', x, z, [[.15, 0], [.19, .2], [.2, .4], [.13, .52], [.05, .56]], 7, c, y); b.box('plain', x + d * .2, y - .02, z, .42, .16, .32, '#2c3440'); b.rev('plain', x, z, [[.05, .52], [.09, .6], [.1, .7], [.075, .8], [.02, .83]], 7, sk, y); b.rev('plain', x - d * .02, z, [[.09, .67], [.112, .74], [.09, .84], [.02, .87]], 7, h, y); }
function saloon(b, xa, xb, w, seats, r, o) {
  const f = o.floor, t = o.top, ins = (x0, x1, y0, y1, c) => { const z = w - .07; b.quad('plain', [x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], c); b.quad('plain', [x0, y0, -z], [x1, y0, -z], [x1, y1, -z], [x0, y1, -z], c); };
  b.quad('plain', [xa, f, w], [xb, f, w], [xb, f, -w], [xa, f, -w], o.fl); b.quad('plain', [xa, t, -w], [xb, t, -w], [xb, t, w], [xa, t, w], o.ceil); for (const [x0, x1] of o.walls) ins(x0, x1, f, o.sill, o.wall); ins(xa, xb, o.head, t, o.ceil); for (const z of [-.45, .45]) b.box('glow', (xa + xb) / 2, t - .05, z, xb - xa - .4, .03, .09, '#fff3d6');
  for (const x of seats) for (const s of [-1, 1]) { const z = s * (w - .5), d = o.face(x); b.box('plain', x, f + .3, z, .46, .12, .82, o.seat); b.box('plain', x - d * .22, f + .4, z, .08, .62, .82, o.seat2); b.box('plain', x, f, z, .3, .3, .5, '#3a3f42'); if (r() < o.load) rider(b, x - d * .04, f + .42, z - s * -.18, d, r); if (r() < o.load * .6) rider(b, x - d * .04, f + .42, z - s * .22, d, r); }
  for (const x of o.poles) { for (const z of [-.42, .42]) b.cyl('metal', x, f, z, .02, t - f, o.pole, 5); } b.box('metal', (xa + xb) / 2, t - .32, .42, xb - xa - .5, .03, .03, o.pole); b.box('metal', (xa + xb) / 2, t - .32, -.42, xb - xa - .5, .03, .03, o.pole);
}
const pantograph = (b, h) => { b.box('metal', 0, h, 0, 1.5, .1, 1.1, '#4b5357'); for (const z of [-.45, .45]) for (const x of [-.6, .6]) b.cyl('plain', x, h + .08, z, .06, .16, '#8a4a34', 6); b.beam('metal', [-.65, h + .26, 0], [.75, h + 1.2, 0], .09, '#3f464a'); for (const z of [-.28, .28]) b.beam('metal', [.75, h + 1.2, z * .4], [-.35, h + 2.06, z], .045, '#4a5256'); for (const x of [-.48, -.22]) { b.box('metal', x, h + 2.05, 0, .06, .05, 1.35, '#2f3437'); for (const s of [-1, 1]) b.beam('metal', [x, h + 2.07, s * .67], [x, h + 1.9, s * .88], .045, '#2f3437'); } };
/* E-class style low-floor articulated tram. cab: -1 rear section, 0 centre, 1 front section */
function modernCar(len, cab, doors) {
  return b => {
    const r = rngLocal(len * 7 + cab * 3 + 11), w = 1.325, half = [[w - .09, .26], [w - .02, .5], [w, .92], [w, 1.3], [w, 2.74], [w - .015, 2.98], [w - .1, 3.2], [w - .3, 3.36], [w - .62, 3.43], [0, 3.46]]; const L = len / 2, C = 1.45, xN = L - C - .82; const xa = cab < 0 ? -xN : -L + .36, xb = cab > 0 ? xN : L - .36;
    const X = [xa], T = []; const cuts = doors.map(d => [d - .74, d + .74]).sort((p, q) => p[0] - q[0]); let x = xa; const fillw = e => { const g = e - x; if (g < .05) return; const n = Math.max(1, Math.round((g - .1) / 1.75)), ww = (g - .1 * (n + 1)) / n; for (let i = 0; i < n; i++) { X.push(x + .1); T.push('p'); X.push(x + .1 + ww); T.push(ww > .5 ? 'w' : 'p'); x += .1 + ww; } X.push(e); T.push('p'); x = e; }; for (const [a, c] of cuts) { fillw(a); X.push(c); T.push('d'); x = c; } fillw(xb);
    const wh = '#f3f5f3', cf = (y, xx) => y < .52 ? '#3c4347' : y < .92 ? '#dfe4e2' : y < 1.3 ? wh : y < 2.75 ? '#15191c' : y < 3 ? wh : y > 3.3 ? '#b9c0c1' : '#e7ebea';
    shell(b, X, half, cf, (i, lo, hi) => T[i] === 'w' ? lo > 1.25 && hi < 2.8 : T[i] === 'd' ? lo > .45 && hi < 2.8 : false);
    for (let i = 0; i < T.length; i++) { const x0 = X[i], x1 = X[i + 1]; if (T[i] === 'w') { side(b, 'tglass', x0, x1, 1.3, 2.74, w - .025, '#6f8c96', '#9fbcc4'); side(b, 'plain', x0, x1, 2.36, 2.385, w - .015, '#15191c'); }
      if (T[i] === 'd') { const m = (x0 + x1) / 2; for (const [p, q] of [[x0 + .03, m - .012], [m + .012, x1 - .03]]) { side(b, 'tglass', p + .07, q - .07, .72, 2.62, w - .045, '#6f8c96', '#a9c4cb'); for (const [a, c, y0, y1] of [[p, q, .5, .72], [p, q, 2.62, 2.74], [p, p + .07, .72, 2.62], [q - .07, q, .72, 2.62]]) side(b, 'gloss', a, c, y0, y1, w - .035, '#23292c'); } for (const e of [-.1, .1]) side(b, 'metal', m + e - .015, m + e + .015, 1.05, 1.75, w - .01, '#f0c419'); side(b, 'glow', x1 + .06, x1 + .13, 1.12, 1.19, w + .012, '#7be04a'); side(b, 'plain', x0, x1, .43, .5, w + .01, '#f0c419'); } }
    // livery: angular greens over a white body
    const tri = (p, c, o = .006) => { for (const s of [1, -1]) { const q = p.map(([u, y]) => [u, y, s * (wAt(half, y) + o)]); s > 0 ? b.tri('gloss', q[0], q[1], q[2], c) : b.tri('gloss', q[0], q[2], q[1], c); } }; const e = cab || 1, u0 = cab ? e * (xN - .1) : -L + .9; const D = cab ? -e : 1; const V = (a, y) => [u0 + D * a, y]; const T3 = (p, c, o) => tri(D > 0 ? p : [p[0], p[2], p[1]], c, o); if (!(cab === 0)) { T3([V(0, .93), V(1.0, .93), V(0, 1.29)], '#78be20'); T3([V(1.0, .93), V(1.0, 1.29), V(0, 1.29)], '#00843d'); T3([V(1.0, .93), V(2.0, .93), V(1.0, 1.29)], '#b5d334', .007); } side(b, 'gloss', xa, xb, .915, .94, w + .005, '#78be20');
    // interior
    const walls = []; for (let i = 0; i < T.length; i++) if (T[i] !== 'd') walls.push([X[i], X[i + 1]]); const seats = []; for (let i = 0; i < T.length; i++) if (T[i] === 'w') for (let q = X[i] + .45; q < X[i + 1] - .3; q += .84) seats.push(q); saloon(b, xa, xb, w - .02, seats, r, { floor: .36, top: 2.96, sill: 1.3, head: 2.74, walls, wall: '#d9dedd', ceil: '#e9eceb', fl: '#5b6468', seat: '#2d6b52', seat2: '#3f8a68', load: .42, pole: '#f0c419', poles: doors.flatMap(d => [d - .95, d + .95]), face: q => q > 0 ? 1 : -1 });
    if (cab) { const rk = y => y < 1.05 ? .16 * Math.pow((1.05 - y) / .8, 2) : .8 * Math.pow((y - 1.05) / 2.41, 1.25), ys = [.26, .5, .72, .92, 1.12, 1.3, 1.7, 2.1, 2.5, 2.74, 2.98, 3.2, 3.36, 3.46];
      const pt = nose(b, cab, L, xN, half, ys, rk, C, 2.7, (y, q, edge) => y < .5 ? ['plain', '#3c4347'] : y < 1.12 ? ['gloss', Math.abs(q) > .62 && y > .72 ? '#1a1f22' : wh] : y < 1.3 ? ['gloss', '#1a1f22'] : y < 2.74 ? ['glass', '#1d2a31'] : y < 2.98 ? ['gloss', '#14181a'] : ['gloss', y > 3.3 ? '#b9c0c1' : wh]);
      const at = (y, q, o = .02) => { const p = pt(y, q); return [p[0] + cab * o, p[1], p[2]]; }; for (const q of [-.72, .72]) { const p = at(.86, q); b.box('glow', p[0], p[1] - .06, p[2], .1, .12, .3, cab > 0 ? '#fffbe8' : '#ff4a3a'); const m = at(.99, q); b.box('glow', m[0], m[1], m[2], .08, .025, .36, cab > 0 ? '#eaf4ff' : '#c22'); } for (const q of [-.35, .3]) b.beam('plain', at(1.32, q, .04), at(2.0, q + .22, .05), .025, '#0c0f10'); { const p = at(.4, 0, .05); b.box('plain', p[0], .3, 0, .2, .26, 1.1, '#2a3033'); } for (const s of [-1, 1]) { b.beam('plain', [cab * (xN + .55), 2.72, s * (w - .1)], [cab * (xN + .75), 2.72, s * (w + .2)], .05, '#15191c'); b.box('plain', cab * (xN + .75), 2.42, s * (w + .2), .1, .34, .14, '#15191c'); }
      b.userDest = [cab * (L - rk(2.86) + .03), 2.86, cab]; for (const s of [-1, 1]) for (const q of [0]) { b.quad('gloss', ...(s > 0 ? [[cab > 0 ? xN - .02 : -xN - .5, 1.34, w + .004], [cab > 0 ? xN + .5 : -xN + .02, 1.34, w + .004], [cab > 0 ? xN + .5 : -xN + .02, 2.7, w + .004], [cab > 0 ? xN - .02 : -xN - .5, 2.7, w + .004]] : [[cab > 0 ? xN + .5 : -xN + .02, 1.34, -w - .004], [cab > 0 ? xN - .02 : -xN - .5, 1.34, -w - .004], [cab > 0 ? xN - .02 : -xN - .5, 2.7, -w - .004], [cab > 0 ? xN + .5 : -xN + .02, 2.7, -w - .004]]), '#15191c'); } }
    // articulation bellows
    const bel = s => { for (let i = 0; i < 5; i++) { const k = i % 2 ? .06 : 0; b.box('plain', s * (L - .36 + .04 + i * .085), .42 + k, 0, .075, 2.86 - k * 2, 2.5 - k * 2, i % 2 ? '#1d2224' : '#3a4145'); } }; if (cab <= 0) bel(1); if (cab >= 0) bel(-1);
    // running gear, roof plant
    wheels(b, len > 10 ? [-1.9, 0].map(q => q + (cab > 0 ? 3.1 : -1.2)) : [-.95, .95], .33, .33, 1.02); for (const [q, l2, c, h2] of cab ? [[-cab * 1.2, 2.6, '#c3c9ca', .34], [cab * 1.5, 1.9, '#aeb5b7', .26]] : [[-3, 1.8, '#c3c9ca', .3], [3, 2, '#aeb5b7', .34]]) { b.box('plain', q, 3.42, 0, l2, h2, 1.75, c); for (let i = 0; i < 5; i++) b.box('plain', q - l2 / 2 + .3 + i * (l2 - .6) / 4, 3.43 + h2, 0, .14, .02, 1.3, '#6b7377'); for (const s of [-1, 1]) b.quad('plain', ...(s > 0 ? [[q - l2 / 2 + .15, 3.5, .88], [q + l2 / 2 - .15, 3.5, .88], [q + l2 / 2 - .15, 3.36 + h2, .88], [q - l2 / 2 + .15, 3.36 + h2, .88]] : [[q + l2 / 2 - .15, 3.5, -.88], [q - l2 / 2 + .15, 3.5, -.88], [q - l2 / 2 + .15, 3.36 + h2, -.88], [q + l2 / 2 - .15, 3.36 + h2, -.88]]), '#7d8689'); } for (const s of [-1, 1]) b.box('plain', 0, 3.38, s * .98, xb - xa - .4, .1, .05, '#9aa2a4'); if (cab === 0) pantograph(b, 3.46);
  };
}
/* heritage W-class (City Circle) */
function wClass(b) {
  const r = rngLocal(35), w = 1.33, L = 7.1, M = '#6e2327', C = '#efe0b9', Y = '#cfa24a', T0 = '#5a3a24'; const half = [[w - .1, .5], [w - .02, .72], [w, 1.0], [w, 1.72], [w, 1.86], [w, 2.66], [w, 2.86], [w - .06, 2.98], [w - .28, 3.1], [w - .62, 3.17], [0, 3.2]]; const xN = L - .95, X = [-xN], T = []; const lay = [['p', .12], ...Array(3).fill(['w', .74]), ['p', .1], ['d', 1.0], ['p', .1], ...Array(2).fill(['w', .74]), ['p', .1]]; const tot = lay.reduce((a, q) => a + q[1] + (q[0] === 'w' ? .09 : 0), 0), k = xN / tot; let x = -xN; const seq = [...lay, ...lay.slice().reverse()]; for (const [t, l] of seq) { x += l * k; X.push(x); T.push(t); if (t === 'w') { x += .09 * k; X.push(x); T.push('p'); } }
  shell(b, X, half, (y, u) => y < .72 ? '#2c2624' : y < 1.72 ? M : y < 1.86 ? C : y < 2.66 ? C : y < 2.9 ? M : y < 3.05 ? '#d9cba4' : '#cfc3a0', (i, lo, hi) => T[i] === 'w' ? lo > 1.8 && hi < 2.7 : T[i] === 'd' ? lo > .7 && hi < 2.7 : false);
  const walls = []; T.forEach((t, i) => { const x0 = X[i], x1 = X[i + 1]; if (t !== 'd') walls.push([x0, x1]); if (t === 'w') { side(b, 'tglass', x0, x1, 1.86, 2.66, w - .03, '#8aa3a6', '#b4c8c6'); for (const [a, c, p, q] of [[x0, x1, 1.86, 1.91], [x0, x1, 2.61, 2.66], [x0, x0 + .035, 1.9, 2.62], [x1 - .035, x1, 1.9, 2.62], [x0, x1, 2.4, 2.435]]) side(b, 'plain', a, c, p, q, w - .012, T0); } if (t === 'd') { const m = (x0 + x1) / 2; for (const [p, q] of [[x0, m - .01], [m + .01, x1]]) { side(b, 'tglass', p + .06, q - .06, 1.5, 2.58, w - .07, '#8aa3a6', '#b4c8c6'); for (const [a, c, y0, y1] of [[p, q, .74, 1.5], [p, q, 2.58, 2.66], [p, p + .06, 1.5, 2.58], [q - .06, q, 1.5, 2.58]]) side(b, 'plain', a, c, y0, y1, w - .06, T0); } side(b, 'metal', m - .09, m - .07, 1.2, 1.7, w - .03, Y); b.box('plain', m, .42, 0, x1 - x0 - .06, .07, 2.95, '#4a3a2c'); for (const e of [x0 - .05, x1 + .05]) side(b, 'metal', e - .014, e + .014, 1.0, 2.1, w + .045, Y); } });
  for (const y of [1.02, 1.66]) side(b, 'gloss', -xN, xN, y, y + .022, w + .006, Y); side(b, 'gloss', -xN, xN, 2.68, 2.7, w + .006, Y); saloon(b, -xN, xN, w - .02, [-5.3, -4.5, -3.7, -1.5, -.7, .7, 1.5, 3.7, 4.5, 5.3], r, { floor: .74, top: 2.95, sill: 1.86, head: 2.66, walls, wall: '#7a5232', ceil: '#efe6cc', fl: '#6b4a30', seat: '#4b6b4a', seat2: '#8a5c36', load: .5, pole: Y, poles: [-2.9, -2, 2, 2.9], face: q => q > 0 ? 1 : -1 });
  const ys = [.5, .72, 1.0, 1.4, 1.72, 1.86, 2.26, 2.66, 2.86, 2.98, 3.1, 3.17, 3.2]; for (const s of [-1, 1]) { const rk = y => y > 2.86 ? .5 * Math.pow((y - 2.86) / .34, 2) : 0; const pt = nose(b, s, L, xN, half, ys, rk, .82, 2.2, (y, q, e) => { const a = Math.abs(q); return y < .72 ? ['plain', '#2c2624'] : y < 1.72 ? ['gloss', M] : y < 1.86 ? ['gloss', C] : y < 2.66 ? (a > .97 || (a > .3 && a < .42) ? ['gloss', C] : ['glass', '#2b3c42']) : y < 2.9 ? ['gloss', M] : ['gloss', '#d9cba4']; }); const at = (y, q, o = .03) => { const p = pt(y, q); return [p[0] + s * o, p[1], p[2]]; };
    { const p = at(1.26, 0, .02); const F = { ox: p[0], oz: 0, ux: 0, uz: s > 0 ? -1 : 1, nx: s, nz: 0 }; const D = (rad, d, c, m) => { for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832, e = (i + 1) / 16 * 6.2832, P = t => [F.ox + s * d, 1.26 + Math.sin(t) * rad, F.uz * Math.cos(t) * rad]; b.tri(m, [F.ox + s * d, 1.26, 0], P(a), P(e), c); } }; D(.19, .03, Y, 'metal'); D(.15, .06, '#fff4cf', 'glow'); } for (const q of [-.7, .7]) { const p = at(2.78, q); b.box('glow', p[0], p[1] - .04, p[2], .05, .08, .08, q > 0 ? '#ffd27a' : '#ff6a4a'); } { const p = at(2.5, .1); b.beam('plain', at(1.9, .02, .02), at(2.4, .16, .02), .02, '#15191c'); } b.box('plain', s * (L + .02), .5, 0, .14, .2, 1.5, '#241f1d'); for (let i = 0; i < 5; i++) b.box('plain', s * (L - .12), .16 + i * .06, 0, .04, .025, 1.7, '#7a6a4c'); for (const z of [-.8, .8]) b.beam('plain', [s * (L - .1), .16, z], [s * (L - .3), .55, z], .04, '#3a332f'); for (let i = 0; i < 3; i++) { const p = at(1.12 + i * .11, i % 2 ? .02 : 0, .015); } b.userDest = [s * (L + .03), 2.76, s]; }
  b.box('gloss', 0, 3.17, 0, 10.4, .3, 1.36, '#cfc3a0'); b.box('gloss', 0, 3.47, 0, 10.8, .05, 1.56, '#bdb18e'); side(b, 'glass', -5.05, 5.05, 3.22, 3.42, .69, '#4a5a58', '#8aa3a0'); for (let q = -5.0; q <= 5.05; q += .84) side(b, 'plain', q - .04, q + .04, 3.2, 3.45, .7, '#8a7a58'); for (const q of [-4.3, 4.3]) { b.box('plain', q, .3, 0, 2.5, .28, 1.9, '#2a2725'); for (const s of [-1, 1]) for (const e of [-.55, .55]) b.box('plain', q + e, .32, s * 1.06, .22, .2, .1, '#4c4640'); } wheels(b, [-5.0, -3.6, 3.6, 5.0], .38, .38, 1.0); b.box('plain', 0, .34, 0, 3.4, .3, 1.7, '#35302d'); pantograph(b, 3.52);
}
const rngLocal = s => { s = Math.abs(Math.round(s * 97)) + 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
/* ---------- the four Melbourne EMU classes ----------
   Same tooling as the trams: `shell` cuts real window and door openings in the body, `nose` builds
   the curved cab front, and `saloon` puts a lit interior behind the glass. */
const TL = 11.7, TW = 1.52;
const TPROF = [[1.34, .32], [1.47, .5], [1.52, .8], [1.52, 1.84], [1.52, 1.98], [1.52, 2.95], [1.52, 3.1], [1.5, 3.3], [1.44, 3.45], [1.3, 3.65], [1.06, 3.82], [.66, 3.95], [0, 4.0]];
const CLASSES = {
  hitachi: { body: '#c1c7ca', roof: '#ccd1d4', skirt: '#4a5055', band: '#c1c7ca', door: '#c1c7ca', win: '#28343a', upper: '#c1c7ca', upTo: 3.55, rib: '#a4abae',
    rake0: .06, rake1: .2, rpow: 2.2, curve: .36, cp: 1.6, xb: .98, tilt: .05, seat: '#25537d', seat2: '#35709f', livery: 0,
    face: '#c6cbce', faceLo: '#eec01c', face2: '#1b4d93', destA: 'FLINDERS ST', destB: 'CITY LOOP', num: '16M' },
  comeng: { body: '#c3c8cb', roof: '#c9ced1', skirt: '#40474e', band: '#101d26', door: '#d2d7da', win: '#1e2c34', upper: '#0f57a6', upTo: 3.5, rib: '#a7aeb2',
    rake0: .1, rake1: .8, rpow: 1.7, curve: .62, cp: 1.8, xb: 1.1, tilt: .3, seat: '#25537d', seat2: '#35709f', livery: 1,
    face: '#f7c62a', faceLo: '#0f57a6', face2: '#f7c62a', destA: 'FLINDERS ST', destB: 'CITY LOOP', num: '628M' },
  xtrap: { body: '#d6dbdf', roof: '#ccd2d5', skirt: '#3c4349', band: '#101d26', door: '#dfe4e7', win: '#1b272d', upper: '#0f57a6', upTo: 3.5, rib: '#c8ced1',
    rake0: .14, rake1: .5, rpow: 1.3, curve: 1.15, cp: 2.3, xb: 1.6, tilt: .2, seat: '#1f4f8f', seat2: '#2f68ad', livery: 1,
    face: '#f8c81c', faceLo: '#0f57a6', face2: '#f8c81c', destA: 'FLINDERS ST', destB: 'CITY LOOP', num: '912M' },
  siemens: { body: '#e6eaec', roof: '#cbd1d3', skirt: '#3f464b', band: '#2f7fc0', door: '#e9edef', win: '#19242a', upper: '#e6eaec', upTo: 3.55, rib: '#d2d8db',
    rake0: .12, rake1: .66, rpow: 1.4, curve: .82, cp: 1.9, xb: 1.4, tilt: .26, seat: '#1f4f8f', seat2: '#2f68ad', livery: 2,
    face: '#f8c81c', faceLo: '#48a5d7', face2: '#e8eef1', destA: 'FLINDERS ST', destB: 'CITY LOOP', num: '782M' },
};
/* the three blues of the Metro jumbo graphic */
const JUMBO = ['#0f57a6', '#1b7fc4', '#2fa3d6'];
const rakeOf = (C, y) => C.rake0 + C.rake1 * Math.pow(clamp((y - 1.05) / 2.55, 0, 1), C.rpow);
function trainCar(cab, cls) {
  /* the V/Line sets at Southern Cross call this with the cab only, so the class is always made safe */
  if (!CLASSES[cls]) cls = 'comeng';
  const C = CLASSES[cls], rib = cls === 'hitachi' || cls === 'comeng', r = rngLocal(cab * 17 + cls.length * 3 + 5);
  return b => {
    const L = TL, xN = L - C.xb - .5, doors = [-7.2, 0, 7.2];
    const xa = cab < 0 ? -xN : -L + .3, xb = cab > 0 ? xN : L - .3;
    /* lay the body out as wall / window / door segments */
    const X = [xa], T = []; let x = xa;
    const fill = e => { const g = e - x; if (g < .15) return; const n = Math.max(1, Math.round((g - .22) / 1.75)), ww = (g - .11 * (n + 1)) / n;
      for (let i = 0; i < n; i++) { X.push(x + .11); T.push('p'); X.push(x + .11 + ww); T.push(ww > .5 ? 'w' : 'p'); x += .11 + ww; } X.push(e); T.push('p'); x = e; };
    for (const d of doors) { const a = d - .8, c = d + .8; if (c < xa + .4 || a > xb - .4) continue; fill(a); X.push(c); T.push('d'); x = c; }
    fill(xb);
    /* the blue jumbo graphic sweeps up and back from the cab end; the cant rail carries it the whole way */
    const wedge = (x, y) => cab && C.livery === 1 && (cab > 0 ? xN - x : x + xN) < 5.3 - clamp((y - .95) / 2.1, 0, 1) * 2.7;
    const jb = x => JUMBO[Math.abs(Math.round(x * 1.7)) % 3];
    const cf = (y, x) => y < .8 ? C.skirt : (y > 2.94 && y < 3.11) || (y > 1.83 && y < 1.99) ? C.band
      : wedge(x, y) ? jb(x) : y > C.upTo ? C.roof : y > 3.09 ? C.upper : y > 2.9 ? C.body : C.body;
    shell(b, X, TPROF, cf, (i, lo, hi) => T[i] === 'w' ? lo > 1.83 && hi < 2.96 : T[i] === 'd' ? lo > .79 && hi < 3.11 : false);
    /* glazing, window frames, doors */
    for (let i = 0; i < T.length; i++) {
      const x0 = X[i], x1 = X[i + 1];
      if (T[i] === 'w') {
        side(b, 'tglass', x0 + .03, x1 - .03, 1.85, 2.95, TW - .02, '#5d7f8c', '#9dbcc6');
        side(b, 'plain', x0, x0 + .045, 1.84, 2.96, TW - .008, '#39424a');
        side(b, 'plain', x1 - .045, x1, 1.84, 2.96, TW - .008, '#39424a');
        side(b, 'plain', x0, x1, 2.38, 2.4, TW - .012, '#39424a');
      }
      if (T[i] === 'd') {
        const m = (x0 + x1) / 2;
        for (const [p, q] of [[x0 + .02, m - .012], [m + .012, x1 - .02]]) {
          side(b, 'plain', p, q, .56, 3.08, TW - .02, C.door);
          side(b, 'tglass', p + .075, q - .075, 1.9, 2.9, TW - .03, '#5d7f8c', '#a3c1cb');
          side(b, 'plain', p, p + .075, 1.9, 2.9, TW - .016, C.door);
          side(b, 'plain', q - .075, q, 1.9, 2.9, TW - .016, C.door);
          side(b, 'plain', p, q, 2.9, 3.08, TW - .016, cls === 'comeng' ? C.band : C.door);
        }
        side(b, 'plain', m - .014, m + .014, .56, 3.08, TW - .012, '#20272b');
        if (C.livery) { for (const e of [x0 - .09, x1]) side(b, 'plain', e, e + .09, .56, 3.11, TW + .006, '#0f57a6'); for (const [p, q] of [[x0 + .02, m - .012], [m + .012, x1 - .02]]) side(b, 'plain', p, q, .62, 1.05, TW - .018, '#0f57a6'); }
        side(b, 'plain', x0, x0 + .025, .56, 3.08, TW - .014, '#8b9296'); side(b, 'plain', x1 - .025, x1, .56, 3.08, TW - .014, '#8b9296');
        side(b, 'plain', x0, x1, .56, .66, TW - .01, '#2f373d');
      }
    }
    /* fluted stainless panels, only on the solid pieces */
    if (rib) for (let i = 0; i < T.length; i++) if (T[i] !== 'd') for (const y of [1.0, 1.16, 1.32, 1.48, 1.64, 3.14, 3.28]) side(b, 'plain', X[i] + .02, X[i + 1] - .02, y, y + .04, TW + .005, C.rib);
    /* interior, seen through the glass */
    const seats = []; for (let q = xa + 1.5; q < xb - 1.2; q += 1.42) if (!doors.some(d => Math.abs(q - d) < 1.55)) seats.push(q);
    const walls = []; for (let i = 0; i < T.length; i++) if (T[i] !== 'd') walls.push([X[i], X[i + 1]]);
    saloon(b, xa, xb, TW - .035, seats, r, { floor: 1.12, top: 3.8, sill: 1.84, head: 2.95, walls, wall: '#cfd5d4', ceil: '#e4e7e6', fl: '#59625f',
      seat: C.seat, seat2: C.seat2, load: .16, pole: '#f0c419', poles: doors.flatMap(d => [d - 1.05, d + 1.05]), face: q => q > 0 ? 1 : -1 });
    /* close the gangway end: the shell leaves it open and you would see straight through the car */
    { const q = [[0, .7, -1.4], [0, .7, 1.4], [0, 3.5, 1.4], [0, 3.5, -1.4]];
      const capEnd = (x, dir) => { const P = q.map(([_, y, z]) => [x, y, z]); dir > 0 ? b.quad('plain', P[1], P[0], P[3], P[2], '#2a3033') : b.quad('plain', P[0], P[1], P[2], P[3], '#2a3033'); };
      if (cab >= 0) capEnd(xa, -1); if (cab <= 0) capEnd(xb, 1); }
    /* gangway bellows, underframe, bogies, roof plant */
    const bel = s => { for (let i = 0; i < 5; i++) { const k = i % 2 ? .07 : 0; b.box('plain', s * (L - .34 + .04 + i * .085), 2.08 + k, 0, .075, 2.86 - k * 2, 2.5 - k * 2, i % 2 ? '#1d2224' : '#3a4145'); } };
    if (cab <= 0) bel(1); if (cab >= 0) bel(-1);
    b.box('plain', 0, .56, 0, 20, .34, 2.62, '#2f3539');
    for (const q of [-8.2, 8.2]) { b.box('plain', q, .62, 0, 2.7, .5, 2.02, '#3a4045'); b.box('plain', q, .95, 0, 1.3, .48, 1.3, '#49505a');
      for (const s of [-1, 1]) b.box('plain', q, .8, s * .86, 2.9, .24, .12, '#5b636b'); }
    wheels(b, [-9.1, -7.3, 7.3, 9.1], .45, .45, 1.08);
    for (const [q, l2, c, h2] of cab ? [[-cab * 1.4, 2.8, '#c3c9ca', .34], [cab * 1.6, 2.0, '#aeb5b7', .26]] : [[-3.2, 2.2, '#c3c9ca', .3], [3.2, 2.4, '#aeb5b7', .34]]) {
      b.box('plain', q, 3.86, 0, l2, h2, 1.72, c);
      for (let i = 0; i < 5; i++) b.box('plain', q - l2 / 2 + .3 + i * (l2 - .6) / 4, 3.87 + h2, 0, .14, .025, 1.28, '#6b7377');
    }
    if (cab === 0) { pantograph(b, 4.0); b.box('plain', 4.9, 3.9, 0, 2.2, .3, 1.5, '#b6bcbe'); }
    /* cab: side door, then the curved front */
    if (cab) { const e = cab * (xN - .95); side(b, 'plain', e - .42, e + .42, .6, 3.0, TW - .02, C.door); side(b, 'tglass', e - .3, e + .3, 1.9, 2.86, TW - .03, '#5d7f8c', '#a8c4cd'); }
    if (!cab) return;
    const s = cab, rake = y => rakeOf(C, y);
    const ys = [.32, .5, .8, 1.1, 1.4, 1.7, 2.0, 2.2, 2.5, 2.8, 2.95, 3.1, 3.3, 3.45, 3.65, 3.82, 3.95];
    const pt = nose(b, s, L, xN, TPROF, ys, rake, C.curve, C.cp, (y, q) => {
      const a = Math.abs(q);
      if (y < .82) return ['plain', C.skirt];
      if (y > 3.66) return ['plain', C.roof];
      if (cls === 'hitachi') {
        if (y < 1.9) return ['plain', C.faceLo];
        if (y < 3.2) return a < .9 && a > .06 ? ['glass', C.win] : ['plain', C.face];
        return ['plain', C.face];
      }
      if (cls === 'comeng') return y > 2.1 && y < 3.2 && a < .93 ? ['glass', C.win] : ['plain', C.face];
      if (cls === 'xtrap') {
        if (y < 1.2) return ['plain', C.face2];
        if (y < 2.1) return ['plain', C.faceLo];
        return y < 3.22 && a < .92 ? ['glass', C.win] : ['plain', C.face];
      }
      if (y < 2.05) return a < .84 ? ['plain', C.face2] : ['plain', C.face];
      if (y < 2.15) return ['plain', C.face];
      return y < 3.18 ? (a < .86 ? ['glass', C.win] : ['plain', C.faceLo]) : ['plain', C.face];
    });
    const at = (y, q, o = .03) => { const p = pt(y, q); return [p[0] + s * o, p[1], p[2]]; };
    const lam = (y, q, sy, sz, c) => { const p = at(y, q, .02); b.box('glow', p[0], p[1], p[2], .07, sy, sz, c); };
    const decal = (pts, c) => { const P = pts.map(([y, q]) => at(y, q, .026)), ar = pts.reduce((A, p, i) => { const n = pts[(i + 1) % pts.length]; return A + p[1] * n[0] - n[1] * p[0]; }, 0);
      if (ar * s > 0) P.reverse(); P.length === 3 ? b.tri('gloss', P[0], P[1], P[2], c) : b.quad('gloss', P[0], P[1], P[2], P[3], c); };
    if (cls === 'hitachi') {
      decal([[1.34, -.92], [1.34, .92], [1.86, 0]], C.face2);
      lam(1.6, -.74, .17, .22, '#fff2c8'); lam(1.6, .74, .17, .22, '#fff2c8');
    } else if (cls === 'comeng') {
      for (const q of [-1, 1]) decal([[1.06, q * .98], [1.06, q * .78], [1.9, q * .1], [1.9, q * .3]], C.faceLo);
      lam(1.3, -.86, .16, .2, '#fff2c8'); lam(1.3, .86, .16, .2, '#fff2c8');
    } else if (cls === 'xtrap') {
      lam(1.94, -.9, .18, .22, '#fff2c8'); lam(1.94, .9, .18, .22, '#fff2c8');
      decal([[1.16, -.9], [1.16, .9], [1.24, .9], [1.24, -.9]], '#132f52');
    } else {
      lam(2.06, -.84, .13, .16, '#fff2c8'); lam(2.06, .84, .13, .16, '#fff2c8');
      decal([[2.02, -.86], [2.02, .86], [2.08, .86], [2.08, -.86]], '#c8ced1');
    }
    { const p = at(.62, 0, .06); b.box('plain', p[0], .6, 0, .18, .26, 1.15, '#2b3236'); }
    for (const q of [-1, 1]) { const p = at(2.72, q * .97, .02); b.beam('plain', p, [p[0] + s * .26, 2.66, p[2] * 1.16], .045, '#15191c'); }
    b.userDest = [at(3.16, 0, .04)[0], 3.16, s];
  };
}
/* the white METRO wordmark and car number on the blue jumbo patch: one canvas per class, shared by every set */
const sideMark = new Map();
const markMat = cls => {
  let m = sideMark.get(cls);
  if (m) return m;
  const C = CLASSES[cls], c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 1024, 512);
  x.fillStyle = '#ffffff'; x.textBaseline = 'alphabetic';
  x.font = '700 150px "Arial Narrow",Arial,Helvetica,sans-serif';
  x.fillText('METRO', 40, 420);
  x.font = '700 86px "Arial Narrow",Arial,Helvetica,sans-serif';
  x.fillText(C.num, 40, 150);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  sideMark.set(cls, m);
  return m;
};
const markGeo = new THREE.PlaneGeometry(4.6, 2.3);
/* a train of k cars: cls is 'hitachi' | 'comeng' | 'xtrap' | 'siemens' */
export const trainSet = (c, k) => {
  if (typeof c === 'number') { k = c; c = 'comeng'; }
  if (!(k > 0)) k = 6;
  if (!CLASSES[c]) c = 'comeng';
  const C = CLASSES[c];
  return Array.from({ length: k }, (_, i) => {
    const cab = i % 3 === 0 ? -1 : i % 3 === 2 ? 1 : 0;
    const G = group(trainCar(cab, c), 'train_' + c + (cab < 0 ? '_cab_a' : cab > 0 ? '_cab_b' : '_mid'));
    withBlob(G, 22.6, 3.5);
    if (cab && C.livery) {
      const xe = cab * (TL - C.xb - .5 - 2.3);
      for (const side of [-1, 1]) {
        const d = new THREE.Mesh(markGeo, markMat(c));
        d.position.set(xe, 2.02, side * (TW + .012));
        d.rotation.set(0, side > 0 ? 0 : Math.PI, 0);
        if (cab * side > 0) d.scale.x = -1;
        G.add(d);
      }
    }
    if (cab) {
      const s = cab, slope = Math.atan((rakeOf(C, 3.3) - rakeOf(C, 3.0)) / .3);
      const m = display(cab > 0 ? 'CITY LOOP' : C.destA, 1.45, .19, '#ffb52e', '#0b0d0e', 1);
      m.position.set(s * (TL - rakeOf(C, 3.16) + .04), 3.14, 0);
      m.rotation.set(0, s * Math.PI / 2, 0); m.rotateX(-slope);
      G.add(m);
    }
    return G;
  });
};
/* ---------- paths ---------- */
class Path { constructor(pts) { this.p = pts; this.s = [0]; for (let i = 1; i < pts.length; i++) this.s.push(this.s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); this.L = this.s[this.s.length - 1]; } at(d) { d = clamp(d, 0, this.L); let lo = 0, hi = this.s.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; this.s[m] <= d ? lo = m : hi = m; } const t = (d - this.s[lo]) / (this.s[hi] - this.s[lo] || 1), a = this.p[lo], b = this.p[hi]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; } near(x, z) { let b = 0, bd = 1e9; for (let d = 0; d < this.L; d += 1) { const p = this.at(d), q = Math.hypot(p[0] - x, p[1] - z); if (q < bd) { bd = q; b = d; } } return [b, bd]; } }
function chain(segs) { segs = segs.map(s => s.slice()); const paths = []; while (segs.length) { let c = segs.shift(), ch = true; while (ch) { ch = false; for (let i = 0; i < segs.length; i++) { const s = segs[i], e = c[c.length - 1], f = c[0], d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); let ok = null; const turn = (p, q, r) => { const a = Math.atan2(q[1] - p[1], q[0] - p[0]), b = Math.atan2(r[1] - q[1], r[0] - q[0]); let t = Math.abs(a - b); if (t > Math.PI) t = 6.2832 - t; return t < .6; }; if (d(e, s[0]) < .3 && turn(c[c.length - 2], e, s[1])) ok = [...c, ...s.slice(1)]; else if (d(e, s[s.length - 1]) < .3 && turn(c[c.length - 2], e, s[s.length - 2])) ok = [...c, ...s.slice(0, -1).reverse()]; else if (d(f, s[s.length - 1]) < .3 && turn(c[1], f, s[s.length - 2])) ok = [...s, ...c.slice(1)]; else if (d(f, s[0]) < .3 && turn(c[1], f, s[1])) ok = [...s.slice().reverse(), ...c.slice(1)]; if (ok) { c = ok; segs.splice(i, 1); ch = true; break; } } } paths.push(new Path(c)); } return paths.sort((a, b) => b.L - a.L); }
/* articulated vehicle following a path; sections = [{obj,len}], pos = distance of its centre */
class Consist {
  constructor(scene, parts, path, yf, name) { this.g = new THREE.Group(); this.g.name = name; this.cars = parts.map(([o, l, wb]) => { this.g.add(o); return { o, l, wb }; }); this.len = parts.reduce((a, p) => a + p[1], 0); this.path = path; this.yf = yf; scene.add(this.g); this.shadow = null; }
  /* light-weight stand-ins keep every tram in the city moving; models are attached only near the player */
  ghost(lens) { const m = () => ({ position: new THREE.Vector3(), rotation: new THREE.Euler(), rotateZ(a) { this.rotation.z = a; } }); this.cars = lens.map(([l, wb]) => ({ o: m(), l, wb })); this.len = lens.reduce((a, p) => a + p[0], 0); }
  place(d) { this.d = d; let s = d - this.len / 2; for (const c of this.cars) { const m = s + c.l / 2, a = this.path.at(m - c.wb), b = this.path.at(m + c.wb); const ya = this.yf(...a), yb = this.yf(...b); c.o.position.set((a[0] + b[0]) / 2, (ya + yb) / 2, (a[1] + b[1]) / 2); c.o.rotation.set(0, -Math.atan2(b[1] - a[1], b[0] - a[0]), 0); c.o.rotateZ(Math.atan2(yb - ya, c.wb * 2)); s += c.l; } }
}
const blob = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'); x.filter = 'blur(7px)'; x.fillStyle = '#000'; x.fillRect(12, 14, 104, 36); const t = new THREE.CanvasTexture(c); return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .5, depthWrite: false, color: 0x101820, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); })();
const withBlob = (o, l, w = 3.6) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(l * 1.12, w).rotateX(-Math.PI / 2), blob); m.position.y = .05; m.renderOrder = 1; o.add(m); return o; };
export function buildVehicles(scene) {
  const V = { trams: [], trains: [] }; const ty = (x, z) => th(x, z) + .02; const paths = chain(W.tram); V.paths = paths;
  const face = (o, m, x, y, z, ry, rz = 0) => { m.position.set(x, y, z); m.rotation.set(0, ry, 0); if (rz) m.rotateX(rz); o.add(m); };
  const mk = t => { const A = group(modernCar(11, -1, [-1.0, 2.9]), 'tram_e_rear', 1), Bm = group(modernCar(9.6, 0, [-2.3, 2.3]), 'tram_e_mid', 1), D = group(modernCar(11, 1, [-2.9, 1.0]), 'tram_e_front', 1); const d = () => { const m = display(t, 1.4, .18, '#ffb52e', '#0b0d0e', 1), g = new THREE.PlaneGeometry(1.4, .18, 12, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -1.45 * Math.pow(Math.abs(p.getX(i)) / 1.31, 2.7)); m.geometry = g; return m; }, sd = () => display(t, 1.5, .19, '#ffb52e', '#0b0d0e', 1); face(D, d(), 5.5 - .8 * Math.pow(1.81 / 2.41, 1.25) + .035, 2.86, 0, Math.PI / 2, -.32); face(A, d(), -5.5 + .8 * Math.pow(1.81 / 2.41, 1.25) - .035, 2.86, 0, -Math.PI / 2, -.32); for (const o of [A, D]) { face(o, sd(), o === A ? 1 : -1, 2.58, 1.318, 0); face(o, sd(), o === A ? 1 : -1, 2.58, -1.318, Math.PI); } return [[withBlob(A, 11), 11, 3.6], [withBlob(Bm, 9.6), 9.6, 2.6], [withBlob(D, 11), 11, 3.6]]; };
  V.tramModel = mk; const mw = () => { const G = group(wClass, 'tram_w', 1); for (const s of [-1, 1]) { face(G, display('35  CITY CIRCLE', 1.15, .17, '#f6ecd0', '#1c1613'), s * 7.115, 2.775, 0, s * Math.PI / 2); face(G, display('CITY CIRCLE', 1.9, .24, '#e0b65c', '#6e2327'), 0, 1.36, s * 1.345, s > 0 ? 0 : Math.PI); face(G, display(s > 0 ? '888' : '888', .3, .14, '#e0b65c', '#6e2327'), s * 7.12, 1.55, 0, s * Math.PI / 2); } return [[withBlob(G, 14), 14.2, 4.3]]; };
  /* sixteen one-way tram paths cover the city grid; trams run left-hand and re-enter at the far end of their street */
  const LEN = [[[11, 3.6], [9.6, 2.6], [11, 3.6]], [[14.2, 4.3]]], RT = { flinders0: ['70 Wattle Park', '75 Vermont South', 'W'], flinders1: ['70 Waterfront City', '75 Central Pier', 'W'], collins0: ['109 Box Hill', '48 North Balwyn', '11 West Preston'], collins1: ['109 Port Melbourne', '48 Victoria Harbour', '12 St Kilda'], bourke0: ['86 Bundoora RMIT', '96 East Brunswick'], bourke1: ['86 Waterfront City', '96 St Kilda Beach'], latrobe0: ['30 St Vincents Plaza', 'W'], latrobe1: ['30 Central Pier', 'W'], swanston0: ['6 Glen Iris', '1 South Melbourne', '72 Camberwell', '64 East Brighton'], swanston1: ['6 Moreland', '1 East Coburg', '16 Melbourne Uni'], elizabeth0: ['59 Flinders Street', '19 Flinders Street', '57 Flinders Street'], elizabeth1: ['59 Airport West', '19 North Coburg', '57 West Maribyrnong'], william0: ['58 Toorak'], william1: ['58 West Coburg'], spencer0: ['96 St Kilda Beach', '35 City Circle'], spencer1: ['96 East Brunswick', '35 City Circle'] };
  const lines = H.lines.map(l => ({ l, id: l.n + l.d, n: l.n, path: new Path(l.p), ew: l.ax === 1, bk: {} })); V.lines = lines; const TERM = 96, el0 = lines.find(q => q.id === 'elizabeth0'), el1 = lines.find(q => q.id === 'elizabeth1');
  const setLine = (c, q) => { c.line = q; c.path = q.path; c.ew = q.ew; const h = c.len / 2, K = c.kind; if (!q.bk[K]) { const bl = blocks(q.l, q.path, c.len); q.bk[K] = [bl, q.l.st.filter(s => s > h + 12 && s < q.path.L - h - 12).map(s => { for (let o = 0; o < 45; o++) for (const e of [s - o, s + o]) if (!bl.some(b => e + h > b.a - 1.5 && e - h < b.b + 1.5)) return e; return s; }).sort((a, b) => a - b)]; } [c.blocks, c.stops] = q.bk[K]; c.grant = null; c.seen = null; c.lead = null; };
  const add = (q, d, r) => { const nm = RT[q.id][r % RT[q.id].length], w = nm === 'W', c = new Consist(scene, [], q.path, ty, 'tram:' + q.id + ':' + r); c.kind = w ? 1 : 0; c.ghost(LEN[c.kind]); c.nm = w ? 'W' : nm; c.k = r; c.v = 0; c.vmax = w ? 7 : 8.3; c.wait = 0; setLine(c, q); const h = c.len / 2; for (let o = 0; o < 90; o++) { const e = [d + o, d - o].find(e => e > h && e < q.path.L - h && !c.blocks.some(b => e + h > b.a - 1.5 && e - h < b.b + 1.5) && !V.trams.some(t => t.path === q.path && Math.abs(t.d - e) < 60)); if (e !== undefined) { c.place(e); V.trams.push(c); return c; } } };
  for (const q of lines) { const n = Math.max(2, Math.round(q.path.L / (q.n === 'swanston' ? 330 : q.n === 'william' ? 700 : 430))); for (let k = 0; k < n; k++) add(q, q === el0 ? 100 + k * (q.path.L - 420) / n : 60 + (k + (q.l.d ? .5 : 0)) * (q.path.L - 120) / n, k); }
  /* models near the player */
  const show = (c, on) => { if (on && !c.vis) { const p = c.kind ? mw() : mk(c.nm); c.vis = p.map(q => q[0]); c.vis.forEach(o => { o.rotation.order = 'XYZ'; c.g.add(o); }); } if (c.vis) c.g.visible = on; if (c.vis && on) c.cars.forEach((k, i) => { const o = c.vis[i]; o.position.copy(k.o.position); o.rotation.set(0, k.o.rotation.y, 0); o.rotateZ(k.o.rotation.z); }); };
  V.show = pl => { const hide = pl.y < th(pl.x, pl.z) - 4; for (const c of V.trams) { const o = c.cars[c.cars.length >> 1].o.position, d = Math.hypot(o.x - pl.x, o.z - pl.z); show(c, !hide && d < (c.vis && c.g.visible ? 330 : 300) * (LITE ? .55 : LOW ? .75 : 1)); } };
  // trains on the OSM platform roads
  const road = n => { const p = []; for (const [k, l] of W.rail) if (k === n) p.push(...l); p.sort((a, b) => a[0] - b[0]); const q = [p[0]]; for (const t of p) if (t[0] - q[q.length - 1][0] > .5) q.push(t); return new Path(q); }; const ry = x => railY(x) + .28; const set = n => { const a = []; for (let k = 0; k < n; k++) a.push([group(trainCar(-1), 'train_cab_a'), 23.9, 7.4], [group(trainCar(0), 'train_mid'), 23.9, 7.4], [group(trainCar(1), 'train_cab_b'), 23.9, 7.4]); return a; };
  const tr = (n, k, x, move) => { const p = road('FSS Platform ' + n + ' road'), c = new Consist(scene, set(k), p, ry, 'train:platform_' + n); const [d] = p.near(x, p.at(p.L / 2)[1]); c.home = clamp(d, c.len / 2 + .5, p.L - c.len / 2 - .5); c.place(c.home); if (move) { c.move = move; c.t = move.t0; } V.trains.push(c); return c; };
  tr(4, 2, -292, { t0: 24, out: 1 }); tr(9, 1, -290); tr(6, 1, -270); /* platforms 2, 3, 5 and 7 belong to the running Loop trains */ tr(8, 1, -262);
  /* a crossing is a tram's from the moment it commits until its tail has cleared */
  const rear = c => c.d - c.len / 2, holds = (c, k) => (c.grant && c.grant.c.includes(k) && rear(c) < k.b + .8) || (c.d + c.len / 2 > k.a - .6 && rear(c) < k.b + .6);
  const heldG = new Map(), heldZ = new Map(); const claim = () => { heldG.clear(); heldZ.clear(); for (const c of V.trams) { const lo = rear(c) - 2, hi = c.d + c.len / 2 + 2; for (const b of c.blocks) { if (b !== c.grant && (b.b < lo || b.a > hi)) continue; for (const k of b.c) if (holds(c, k)) { if (k.g) heldG.set(k.g.id, c); else { const a = heldZ.get(k.zone); a ? a.push(c) : heldZ.set(k.zone, [c]); } } } } };
  V.reserved = id => heldG.has(id); claim(); const zoneBusy = (c, z) => (heldZ.get(z) || []).some(o => o !== c && o.line.n !== c.line.n);
  const inTerm = (o, c) => o !== c && ((o.line === el0 && o.d + o.len / 2 > el0.path.L - TERM + 6) || (o.line === el1 && rear(o) < TERM));
  const brake = (rem, a = 1) => Math.sqrt(2 * a * Math.max(0, rem));
  V.update = (dt, pl, sig, peds) => {
    claim(); const byP = new Map(); for (const c of V.trams) { const a = byP.get(c.path); a ? a.push(c) : byP.set(c.path, [c]); } for (const a of byP.values()) a.sort((p, q) => p.d - q.d).forEach((c, i) => { c.lead = a[i + 1] || null; });
    for (const c of V.trams) {
      const h = c.len / 2, front = c.d + h; let want = c.vmax; if (c.grant && rear(c) > c.grant.b + .8) c.grant = null; const o = c.cars[c.cars.length - 1].o.position, close = Math.abs(o.x - pl.x) < 190 && Math.abs(o.z - pl.z) < 190;
      if (c.wait > 0) { c.wait -= dt; want = 0; if (c.wait <= 0 && c.turn) { const q = c.line === el0 ? el1 : el0; c.turn = 0; setLine(c, q); c.nm = RT[q.id][c.k % 3]; c.place(h + 1.5); if (c.vis && !c.kind) { c.g.clear(); c.vis = null; } } } else {
        for (const s of c.stops) if (c.seen !== s && s - c.d > -.4) { want = Math.min(want, brake(s - c.d)); if (s - c.d < .2) { c.wait = 9; c.seen = s; } break; }
        if (c.line === el0) { const e = c.path.L - h - 1.5; want = Math.min(want, brake(e - c.d)); if (e - c.d < .2) { c.wait = 24; c.turn = 1; } }
        else if (front > c.path.L - .5) { /* leaves the map: comes back at the start of the street */ const first = byP.get(c.line === el1 ? el0.path : c.path)[0]; if (!first || first === c || rear(first) > c.len + 16) { if (c.line === el1) { setLine(c, el0); c.nm = RT.elizabeth0[c.k % 3]; if (c.vis && !c.kind) { c.g.clear(); c.vis = null; } byP.get(el0.path).unshift(c); } c.place(h + .5); c.seen = null; c.grant = null; c.v = 4; continue; } want = 0; }
        const L = c.lead; if (L) want = Math.min(want, brake(rear(L) - front - 3)); const lead = L ? rear(L) : 1e9;
        for (const b of c.blocks) { if (c.grant === b) continue; const gap = b.a - 2.2 - front; if (gap < -1.2) continue; if (gap < c.v * c.v / 1.8 + 5) { const free = b.c.every(k => k.g ? k.g.occ === 0 && (heldG.get(k.g.id) || c) === c || (k.g.occ === 0 && heldG.get(k.g.id).line.n === c.line.n) : !zoneBusy(c, k.zone)) && !(c.line === el0 && b.b > el0.path.L - TERM - 20 && V.trams.some(o => inTerm(o, c))); if (free && (!b.sig || sig.tramGo(c.ew)) && lead > b.b + c.len + 4) { c.grant = b; for (const k of b.c) if (!k.g) { const a = heldZ.get(k.zone); a ? a.push(c) : heldZ.set(k.zone, [c]); } else heldG.set(k.g.id, c); continue; } } want = Math.min(want, brake(gap)); break; }
        if (close) { const n0 = c.path.at(front), n1 = c.path.at(front + 6), nl = Math.hypot(n1[0] - n0[0], n1[1] - n0[1]) || 1, nx = (n1[0] - n0[0]) / nl, nz = (n1[1] - n0[1]) / nl; for (const p of peds) { const dx = p.x - n0[0], dz = p.z - n0[1], u = dx * nx + dz * nz, w = Math.abs(dx * nz - dz * nx); if (u > -.5 && u < 11 && w < 1.45 && Math.abs(p.y - th(p.x, p.z)) < 1.5) want = Math.min(want, brake(u - 2, 1.6)); } const dx = pl.x - n0[0], dz = pl.z - n0[1], u = dx * nx + dz * nz, w = Math.abs(dx * nz - dz * nx); if (u > -1 && u < 16 && w < 2.1 && pl.y > th(pl.x, pl.z) - 2) want = Math.min(want, brake(u - 3.2, 1.8)); }
      }
      c.v += clamp(want - c.v, -3.4 * dt, .95 * dt); if (c.v < .02) c.v = 0; if (c.v < .12 && want > .12) c.v = .12; if (c.v > 0) c.place(c.d + c.v * dt); else if (c.stale) c.place(c.d); c.idle = c.v ? 0 : (c.idle || 0) + dt;
    }
    for (const c of V.trains) { if (!c.move) continue; c.t += dt; const T = 110, t = c.t % T, dist = 215, acc = u => u * u * (3 - 2 * u); const k = t < 50 ? 0 : t < 70 ? acc((t - 50) / 20) : t < 88 ? 1 : t < 108 ? 1 - acc((t - 88) / 20) : 0; c.place(clamp(c.home + dist * k, c.len / 2, 1e9)); c.g.visible = k < .985; }
  };
  V.inside = (x, z, r) => V.trams.some(c => c.cars.some(k => { const o = k.o, dx = x - o.position.x, dz = z - o.position.z; if (dx * dx + dz * dz > 90) return false; const a = -o.rotation.y, cs = Math.cos(a), sn = Math.sin(a); return Math.abs(dx * cs + dz * sn) < k.l / 2 + r + (c.v > .3 ? 1.5 : 0) && Math.abs(-dx * sn + dz * cs) < 1.36 + r; }));
  /* push the player out of trams (oriented boxes) */
  V.collide = (p, r) => { if (p.u || p.y < th(p.x, p.z) - 2) return; for (const c of V.trams) for (const k of c.cars) { const o = k.o, dx = p.x - o.position.x, dz = p.z - o.position.z; if (dx * dx + dz * dz > 100) continue; const a = -o.rotation.y, cs = Math.cos(a), sn = Math.sin(a), u = dx * cs + dz * sn, v = -dx * sn + dz * cs, hx = k.l / 2 + r, hz = 1.36 + r; if (Math.abs(u) < hx && Math.abs(v) < hz) { const px = hx - Math.abs(u), pz = hz - Math.abs(v); let nu = u, nv = v; if (pz < px || k !== c.cars[0] && k !== c.cars[c.cars.length - 1]) nv = Math.sign(v || 1) * hz; else nu = Math.sign(u || 1) * hx; p.x = o.position.x + nu * cs - nv * sn; p.z = o.position.z + nu * sn + nv * cs; } } };
  return V;
}
