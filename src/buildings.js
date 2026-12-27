import { stdMat, LITE } from './quality.js';
import { THREE, W, th, rng, lerp, clamp, phys, MAT, Batch, Inst, geosOf, geoOf, frame, inRing, bbox, shade, mixc, col, letGo, slim } from './core.js';
import { SHOPIN, ROOMIN } from './interiors.js';
import POIS from './pois.json';
const F0 = { ox: 0, oz: 0, ux: 1, uz: 0, nx: 0, nz: 1 };
const GT = '#a9cbd6', GB = '#46626f';
function glassQuad(b, x0, x1, y0, y1, d) { b.quad('glass', [x0, y0, d], [x1, y0, d], [x1, y1, d], [x0, y1, d], GB, null, GT); }
function win(fn, shop) { const g = geosOf(fn); const p = []; if (g.plain) p.push({ geo: g.plain, mat: MAT.plain, tint: 1 }); if (g.glass) p.push({ geo: g.glass, mat: shop ? SHOPIN : ROOMIN, tint: 2, cast: false }); return p; }
const surround = (b, t = .09, sill = .16, hood = 0) => { b.fbox('plain', F0, -.5 - t * .3, -.5 + t, 0, 1, 0, .11, '#ffffff'); b.fbox('plain', F0, .5 - t, .5 + t * .3, 0, 1, 0, .11, '#ffffff'); b.fbox('plain', F0, -.5, .5, 1 - t * .7, 1, 0, .11, '#ffffff'); b.fbox('plain', F0, -.6, .6, -.05, .03, 0, sill, '#f4f4f4'); if (hood) b.fbox('plain', F0, -.62, .62, 1, 1.07, 0, hood, '#ffffff'); };
export const WIN = {
  sash: new Inst('win_sash', win(b => { surround(b, .08, .2, .2); glassQuad(b, -.44, .44, .02, .95, .03); b.fbox('plain', F0, -.44, .44, .47, .515, .02, .07, '#d8d8d8', 'ft'); b.fbox('plain', F0, -.025, .025, .5, .94, .02, .06, '#d8d8d8', 'flr'); })),
  arch: new Inst('win_arch', win(b => {
    b.fbox('plain', F0, -.55, -.42, 0, .72, 0, .13, '#ffffff'); b.fbox('plain', F0, .42, .55, 0, .72, 0, .13, '#ffffff'); b.fbox('plain', F0, -.62, .62, -.05, .02, 0, .22, '#f0f0f0'); glassQuad(b, -.43, .43, .02, .72, .03);
    const n = 8; for (let i = 0; i < n; i++) { const a = i / n * Math.PI, c = (i + 1) / n * Math.PI, P = (r, t, d, k = 1) => [Math.cos(t) * r, .72 + Math.sin(t) * r * .56, d]; b.quad('plain', P(.43, a, .13), P(.56, a, .13), P(.56, c, .13), P(.43, c, .13), '#ffffff'); b.quad('plain', P(.56, a, .13), P(.56, a, 0), P(.56, c, 0), P(.56, c, .13), '#ffffff'); b.tri('glass', [0, .72, .03], P(.43, a, .03), P(.43, c, .03), GT); }
    b.fbox('plain', F0, -.43, .43, .69, .735, .02, .08, '#dcdcdc', 'ftb'); b.fbox('plain', F0, -.022, .022, .02, .98, .02, .07, '#dcdcdc', 'flr'); b.fbox('plain', F0, -.07, .07, .96, 1.06, 0, .2, '#ffffff'); })),
  grid: new Inst('win_grid', win(b => { glassQuad(b, -.49, .49, .01, .99, .03); for (let i = 0; i <= 4; i++) b.fbox('plain', F0, -.5 + i * .25 - .014, -.5 + i * .25 + .014, 0, 1, .02, .07, '#ffffff', 'flr'); for (let j = 0; j <= 4; j++) b.fbox('plain', F0, -.5, .5, j * .25 - .012, j * .25 + .012, .02, .075, '#ffffff', 'ftb'); b.fbox('plain', F0, -.55, .55, -.05, 0, 0, .16, '#e8e8e8'); b.fbox('plain', F0, -.55, .55, 1, 1.08, 0, .1, '#e8e8e8'); })),
  wide: new Inst('win_wide', win(b => { glassQuad(b, -.5, .5, 0, 1, .04); for (const x of [-.5, -.167, .167, .5]) b.fbox('plain', F0, x - .012, x + .012, 0, 1, 0, .1, '#ffffff', 'flr'); for (const y of [0, .3, 1]) b.fbox('plain', F0, -.5, .5, y - .012, y + .012, 0, .09, '#ffffff', 'ftb'); })),
  shop: new Inst('win_shop', win(b => { glassQuad(b, -.47, .47, .13, .8, .05); glassQuad(b, -.47, .47, .83, .97, .05); b.fbox('plain', F0, -.5, .5, 0, .13, 0, .14, '#8d8d8d'); b.fbox('plain', F0, -.5, -.465, .13, 1, 0, .16, '#ffffff'); b.fbox('plain', F0, .465, .5, .13, 1, 0, .16, '#ffffff'); b.fbox('plain', F0, -.47, .47, .79, .835, 0, .13, '#ffffff'); b.fbox('plain', F0, -.02, .02, .13, .8, 0, .1, '#ffffff', 'flr'); b.fbox('plain', F0, -.5, .5, .97, 1, 0, .16, '#ffffff'); for (const s of [-1, 1]) { b.fbox('plain', F0, s * .25 - .19, s * .25 + .19, .025, .105, .14, .16, '#b9b9b9'); } b.fbox('plain', F0, -.5, .5, .115, .14, 0, .2, '#e2e2e2'); }, 1)),
  door: new Inst('win_door', win(b => { glassQuad(b, -.4, -.03, .04, .76, .05); glassQuad(b, .03, .4, .04, .76, .05); glassQuad(b, -.42, .42, .82, .97, .05); b.fbox('plain', F0, -.5, -.41, 0, 1, 0, .16, '#ffffff'); b.fbox('plain', F0, .41, .5, 0, 1, 0, .16, '#ffffff'); b.fbox('plain', F0, -.42, .42, .76, .82, 0, .14, '#ffffff'); b.fbox('plain', F0, -.03, .03, 0, .76, 0, .11, '#dddddd'); b.fbox('plain', F0, -.42, .42, 0, .04, 0, .1, '#dddddd'); b.fbox('plain', F0, -.5, .5, .97, 1, 0, .16, '#ffffff'); b.fbox('plain', F0, -.08, -.055, .32, .5, .1, .17, '#e8c97a'); b.fbox('plain', F0, .055, .08, .32, .5, .1, .17, '#e8c97a'); for (const [a, c] of [[-.41, -.035], [.035, .41]]) { b.fbox('plain', F0, a, c, .04, .13, .05, .1, '#c9c9c9'); b.fbox('plain', F0, a, a + .03, .13, .76, .05, .09, '#e6e6e6', 'flr'); b.fbox('plain', F0, c - .03, c, .13, .76, .05, .09, '#e6e6e6', 'flr'); } b.fbox('plain', F0, -.5, .5, -.03, .015, 0, .34, '#8f9190'); }, 1)),
  roller: new Inst('win_roller', win(b => { for (let i = 0; i < 12; i++) b.quad('plain', [-.46, i / 12.6, .05], [.46, i / 12.6, .05], [.46, (i + 1) / 12.6, .02], [-.46, (i + 1) / 12.6, .02], i % 2 ? '#d9d9d9' : '#f2f2f2'); b.fbox('plain', F0, -.52, -.45, 0, 1, 0, .1, '#8c8c8c'); b.fbox('plain', F0, .45, .52, 0, 1, 0, .1, '#8c8c8c'); b.fbox('plain', F0, -.52, .52, .94, 1.04, 0, .2, '#9a9a9a'); })),
  sdoor: new Inst('win_sdoor', win(b => { b.fbox('plain', F0, -.42, .42, 0, .95, 0, .04, '#ffffff'); b.fbox('plain', F0, -.5, -.42, 0, 1, 0, .09, '#9b9b9b'); b.fbox('plain', F0, .42, .5, 0, 1, 0, .09, '#9b9b9b'); b.fbox('plain', F0, -.5, .5, .95, 1.01, 0, .09, '#9b9b9b'); b.fbox('plain', F0, .28, .34, .42, .5, .04, .1, '#cfcfcf'); b.fbox('plain', F0, -.34, .34, .06, .2, .04, .05, '#c4c4c4'); })),
  bars: new Inst('win_bars', win(b => { glassQuad(b, -.45, .45, .02, .98, .03); surround(b, .06, .14, 0); for (let i = 1; i < 6; i++) b.fbox('plain', F0, -.5 + i / 6 - .014, -.5 + i / 6 + .014, 0, 1, .07, .11, '#6a6a6a', 'flr'); })),
};
const GLT = ['#ffffff', '#e4f1f5', '#cfdde0', '#f4ead2', '#b9ccd6', '#ffffff', '#d7e6ea'];
function put(k, F, u, y, w, h, tint, r, d = 0, gl) { const p = F.at(u, d); WIN[k].add(p[0], y, p[1], Math.atan2(-F.uz, F.ux), w, h, 1, tint, gl || GLT[r() * GLT.length | 0]); }

/* ---------- fittings ---------- */
const fabric = ['#f4ead2', '#f7f3e8', '#efe2c4'];
function awning(F, u0, u1, y, c, r) { // sloped fabric blind with striped or plain cloth and a scalloped valance
  const P = (u, q, d) => { const p = F.at(u, d); return [p[0], q, p[1]]; }, n = Math.max(4, Math.round((u1 - u0) / .34)), w = (u1 - u0) / n, st = r() < .6, c2 = st ? fabric[r() * 3 | 0] : c, D = 1.3, dr = .72;
  for (let i = 0; i < n; i++) { const a = u0 + i * w, b = a + w, k = i % 2 ? c2 : c; B.quad('plain', P(a, y - dr, D), P(b, y - dr, D), P(b, y, .16), P(a, y, .16), k); B.quad('plain', P(b, y - dr - .01, D), P(a, y - dr - .01, D), P(a, y - .01, .16), P(b, y - .01, .16), shade(k, .55)); const m = (a + b) / 2, z = y - dr; B.quad('plain', P(a, z - .16, D + .01), P(b, z - .16, D + .01), P(b, z, D + .01), P(a, z, D + .01), k); B.tri('plain', P(a, z - .16, D + .01), P(m, z - .25, D + .01), P(b, z - .16, D + .01), k); B.quad('plain', P(b, z - .16, D), P(a, z - .16, D), P(a, z, D), P(b, z, D), shade(k, .6)); }
  for (const u of [u0, u1]) { const s = u === u0; const a = P(u, y, .16), b = P(u, y - dr, D), e = P(u, y - dr, .16); s ? B.tri('plain', a, e, b, shade(c, .8)) : B.tri('plain', a, b, e, shade(c, .8)); B.beam('metal', P(u + (s ? .05 : -.05), y - dr - .02, .14), P(u + (s ? .05 : -.05), y - dr + .02, D - .03), .035, '#c6cbcc'); }
}
function blade(F, u, y, text, c) { const b = F.at(u, .1), e = F.at(u, 1.25), m = F.at(u, .72), rot = Math.atan2(-F.uz, F.ux); B.beam('metal', [b[0], y + .34, b[1]], [e[0], y + .34, e[1]], .045, '#26292b'); B.fbox('plain', F, u - .035, u + .035, y - .27, y + .27, .2, 1.24, '#26292b'); for (const s of [-1, 1]) addSign(text, m[0] + F.ux * .04 * s, y, m[1] + F.uz * .04 * s, rot + s * Math.PI / 2, .98, .48, c, '#fff4dc'); for (const d of [.3, 1.14]) { const p = F.at(u, d); B.cyl('metal', p[0], y + .26, p[1], .012, .1, '#26292b', 4); } }
function sconce(F, u, y) { const p = F.at(u, .3), a = F.at(u, .08); FX.fbox('metal', F, u - .07, u + .07, y - .16, y + .1, .02, .07, '#3a332b'); FX.beam('metal', [a[0], y, a[1]], [p[0], y + .08, p[1]], .03, '#3a332b'); FX.rev('glow', p[0], p[1], [[.05, 0], [.095, .06], [.1, .13], [.05, .21]], 8, '#ffe9bd', y + .06); FX.cyl('metal', p[0], y + .26, p[1], .07, .05, '#3a332b', 8); }
function condenser(F, u, y) { FX.fbox('plain', F, u - .46, u + .46, y, y + .64, .1, .44, '#d9dcd8'); FX.fbox('metal', F, u - .4, u + .4, y - .1, y, .04, .42, '#6c7274'); const c = F.at(u - .1, .447), n = 12, P = (t, q) => [c[0] + F.ux * Math.cos(t) * q, y + .32 + Math.sin(t) * q, c[1] + F.uz * Math.cos(t) * q]; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, e = (i + 1) / n * 6.2832; FX.tri('plain', P(0, 0), P(a, .25), P(e, .25), i % 2 ? '#4c5355' : '#373d3f'); } for (let i = 0; i < 4; i++) FX.fbox('plain', F, u + .22, u + .42, y + .12 + i * .11, y + .16 + i * .11, .44, .455, '#9aa19f', 'ftb'); FX.fbox('metal', F, u + .4, u + .45, y - 1.6, y + .1, .02, .08, '#cfd2cf'); }
function fireEscape(F, u0, y0, y1, fh) { const w = 3.4, c = '#3d4346'; let k = 0; for (let y = y0; y + 1.3 < y1; y += fh, k++) { FX.fbox('metal', F, u0, u0 + w, y - .06, y, .05, 1.05, c); for (let i = 0; i <= 6; i++) { const u = u0 + i * w / 6; FX.fbox('metal', F, u - .015, u + .015, y, y + 1.05, 1.01, 1.04, c, 'flr'); } for (const h of [.55, 1.05]) FX.fbox('metal', F, u0, u0 + w, y + h - .02, y + h + .02, 1, 1.05, c); for (const e of [u0, u0 + w]) FX.fbox('metal', F, e - .015, e + .015, y + 1.03, y + 1.07, .05, 1.04, c); const g = [F.at(u0 + .1, .9), F.at(u0 + .1, .1)]; FX.beam('metal', [g[0][0], y - .05, g[0][1]], [g[1][0], y - .8, g[1][1]], .05, c); if (y + fh + 1.3 < y1) { const a = k % 2 ? u0 + w - .5 : u0 + .5, e = k % 2 ? u0 + .6 : u0 + w - .6; for (const d of [.3, .8]) { const p = F.at(a, d), q = F.at(e, d); FX.beam('metal', [p[0], y, p[1]], [q[0], y + fh, q[1]], .05, c); } for (let s = 1; s < 9; s++) { const u = lerp(a, e, s / 9); FX.fbox('metal', F, u - .11, u + .11, y + fh * s / 9 - .015, y + fh * s / 9 + .01, .3, .8, '#565d60', 'fbt'); } } } }
/* ---------- architectural styles ---------- */
const ST = {
  palazzo: { m: 'ashlar', win: 'sash', bay: 3.6, fh: 4, trim: '#f3ead6', pil: 1, corn: 1.1, ww: .5, wh: .62, shop: 1 },
  edward: { m: 'brick', win: 'arch', bay: 3.7, fh: 4.3, trim: '#efe0c0', pil: 1, corn: .7, ww: .5, wh: .68, shop: 1, ped: 1 },
  ware: { m: 'brick', win: 'grid', bay: 4.2, fh: 4.1, trim: '#d8c7a8', pil: 1, corn: .5, ww: .66, wh: .62, shop: 1 },
  vict: { m: 'render', win: 'sash', bay: 3.1, fh: 4, trim: '#fbf3df', pil: 1, corn: .8, ww: .46, wh: .66, shop: 1, ped: 1 },
  deco: { m: 'render', win: 'sash', bay: 3.2, fh: 3.7, trim: '#fff6e2', pil: 2, corn: .3, ww: .56, wh: .58, shop: 1 },
  modern: { m: 'conc', win: 'wide', bay: 4.6, fh: 3.7, trim: '#4c5358', pil: 0, corn: .15, ww: .86, wh: .6, shop: 1 },
  curtain: { m: 'skin', win: 'wide', bay: 3.4, fh: 3.8, trim: '#3b444b', pil: 0, corn: .1, ww: .97, wh: .86, shop: 1 },
  flats: { m: 'render', win: 'wide', bay: 4.8, fh: 3.3, trim: '#565c60', pil: 0, corn: .2, ww: .62, wh: .62, balc: 1, shop: 1 },
  park: { m: 'conc', bay: 7.5, fh: 3.1, trim: '#d9d6cd', park: 1, corn: 0, shop: 1 },
};
/* hand-assigned looks for buildings in the block (keyed by OSM way id) */
const LOOK = {
  46278162: ['palazzo', '#dccfb4'], 46278471: ['palazzo', '#d8c3a0'], 42181782: ['vict', '#e9dcc0'], 46278442: ['edward', '#b5684b'], 46412526: ['palazzo', '#cfc4b0'], 46414073: ['curtain', '#6c7f8a'], 46412988: ['edward', '#b4614a'],
  35397359: ['park', '#c9c3b6'], 46414426: ['edward', '#c17c56'], 46414427: ['ware', '#9c5744'], 46414428: ['ware', '#b98a68'], 46414425: ['modern', '#c8bfb0'], 46414282: ['ware', '#a9674e'], 13858298: ['deco', '#d9cbb0'], 46414291: ['ware', '#a86650'],
  308811240: ['edward', '#a85a44'], 46414275: ['flats', '#cbb9a0'], 46414274: ['palazzo', '#d9c8ab'], 46280195: ['edward', '#a9543c'], 46280194: ['vict', '#c9b79c'], 46280193: ['edward', '#bb7250'], 46289709: ['deco', '#e6d6b2'], 13728111: ['modern', '#8d9499'], 46289723: ['modern', '#b3aca0'],
  46286765: ['curtain', '#7c8b90'], 46286745: ['deco', '#e4d5b6'], 46286754: ['modern', '#bdb3a4'], 46289698: ['ware', '#b0694c'], 13859957: ['palazzo', '#d2c2a4'], 46295207: ['vict', '#dcc7a2'], 46297072: ['edward', '#ad5b43'], 46500436: ['edward', '#b9764f'], 46500438: ['vict', '#7fa3b8'], 46500442: ['modern', '#a7a9a6'],
  46500444: ['deco', '#dfcfae'], 46500445: ['ware', '#a4604a'], 46500536: ['modern', '#c5bdb0'], 46500571: ['vict', '#d6bd92'], 321282925: ['deco', '#d8ccb4'], 46817117: ['modern', '#9aa3a6'], 1523993880: ['curtain', '#7596a6'], 38338215: ['palazzo', '#dccba9'], 17037841: ['palazzo', '#d3c5a9'], 46206279: ['modern', '#c9b79d'],
  46819338: ['deco', '#d9c9a9'], 47781395: ['modern', '#a5a197'], 47781403: ['vict', '#cda877'], 47781407: ['modern', '#b8b2a6'], 47873632: ['vict', '#c9a98a'], 52094486: ['vict', '#eae3d3'], 308811369: ['ware', '#a65c46'], 308811370: ['vict', '#d5c19c'], 308811371: ['ware', '#b77a59'], 308811504: ['vict', '#c98e66'], 332357901: ['edward', '#b86f50'],
};
const SPECIAL = new Set([13127644, 46278368, 22963243, 22963268, 22963353, 420153509, 778486279, 800163541, 46330906, 46330935]);
export const SHOPC = ['#3f6b5c', '#8c3b34', '#34495e', '#c98a2e', '#5a4a6f', '#2f2f33', '#7a8f4e', '#b5533c', '#2f6f86', '#e2d6bd'];
export const B = new Batch('buildings'), FX = new Batch('fittings'); // FX: small fittings, skipped in the distance

/* ---------- signs (one atlas) ---------- */
const signs = []; const usedPoi = new Set();
export function addSign(text, x, y, z, rot, w, h, bg, fg) { signs.push({ text, x, y, z, rot, w, h, bg, fg }); }
export const signCount = () => signs.length;
export function buildSigns(scene) {
  /* One atlas for every sign in the city. Cells are 384×48, five to a row, and a cell is shared by every
     sign that carries the same words and colours — forty "Swanston Street" blades cost one cell — so the
     shopfronts and the street signs both fit in one texture.

     A sign is drawn into the biggest sub-rectangle of its cell that has the same width-to-height as the
     face it goes on, and the quad's uv picks out exactly that rectangle. That is what keeps a 5:1 street
     blade and a 1:1 speed sign from being stretched by the 8:1 cell they live in. */
  const CW = 384, CH = 48, cols = 5, cell = new Map(), order = [];
  for (const s of signs) {
    const k = s.text + '|' + s.bg + '|' + s.fg;
    if (!cell.has(k)) {
      const q = s.w / s.h, rw = q <= CW / CH ? CH * q : CW, rh = q <= CW / CH ? CH : CW / q;
      cell.set(k, { i: order.length, rw, rh, x0: (CW - rw) / 2, y0: (CH - rh) / 2 });
      order.push(s);
    }
  }
  const rows = Math.max(1, Math.ceil(order.length / cols));
  const c = document.createElement('canvas'); c.width = CW * cols; c.height = CH * rows; const x = c.getContext('2d');
  order.forEach((s, i) => {
    const k = cell.get(s.text + '|' + s.bg + '|' + s.fg), cx = (i % cols) * CW, cy = (i / cols | 0) * CH;
    x.fillStyle = s.bg; x.fillRect(cx, cy, CW, CH);
    x.fillStyle = s.fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    let fs = Math.min(k.rh * .78, 40);
    x.font = `700 ${fs.toFixed(1)}px "Trebuchet MS",Verdana,sans-serif`;
    while (x.measureText(s.text).width > k.rw - 8 && fs > 5) { fs *= .92; x.font = `700 ${fs.toFixed(1)}px "Trebuchet MS",Verdana,sans-serif`; }
    x.fillText(s.text, cx + CW / 2, cy + CH / 2 + 1);
  });
  const P = [], U = [], N = [], I = [];
  for (const s of signs) {
    const k = cell.get(s.text + '|' + s.bg + '|' + s.fg), cx = (k.i % cols) * CW + k.x0, cy = (k.i / cols | 0) * CH + k.y0;
    const co = Math.cos(s.rot), si = Math.sin(s.rot), b = P.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      P.push(s.x + (u - .5) * s.w * co, s.y + (v - .5) * s.h, s.z - (u - .5) * s.w * si);
      N.push(si, 0, co);
      U.push((cx + u * k.rw) / (CW * cols), 1 - (cy + v * k.rh) / (CH * rows));
    }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const t = letGo(new THREE.CanvasTexture(slim(c))); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = LITE ? 2 : 8; const m = new THREE.Mesh(g, stdMat({ map: t, roughness: .7 })); m.name = 'signage'; m.receiveShadow = true; scene.add(m);
  signs.cells = order.length; signs.faces = signs.length;
}

/* ---------- facades ---------- */
function streetFacade(b, F, L, st, colr, gy, top, r, opt) {
  const S = ST[st], gmin = Math.min(...[0, .5, 1].map(t => th(...F.at(L * t, 1.2)))), gmax = Math.max(...[0, .5, 1].map(t => th(...F.at(L * t, 1.2))));
  const g = gmax + .13, gh = L < 3 ? 0 : 4.3, trim = S.trim, base = shade(colr, .78);
  const y1 = g + gh, H = top - y1 - S.corn * .8; const n = Math.max(1, Math.round(H / S.fh)), fh = H / n, nb = Math.max(1, Math.round(L / S.bay)), bw = L / nb;
  // plinth + string courses
  if (L > 2) {
    B.fbox(S.m === 'brick' ? 'ashlar' : S.m, F, 0, L, gmin - .5, g + .5, 0, .04, base, 'flrt');
    B.fbox('plain', F, 0, L, y1 - .28, y1, 0, .32, trim, 'flrtb'); if (S.corn > .25) { B.fbox('plain', F, 0, L, top - S.corn, top - S.corn * .55, 0, S.corn * .45, shade(trim, .93)); B.fbox('plain', F, 0, L, top - S.corn * .55, top + .05, 0, S.corn * .85, trim); for (let u = .3; u < L - .2 && S.corn > .6; u += .75) B.fbox('plain', F, u, u + .25, top - S.corn * .95, top - S.corn * .55, 0, S.corn * .7, shade(trim, .88), 'flrb'); }
    else B.fbox('plain', F, 0, L, top - .4, top + .02, 0, .14, trim, 'flrtb');
    if (n > 3 && S.pil) B.fbox('plain', F, 0, L, y1 + fh - .16, y1 + fh, 0, .22, trim, 'flrtb');
    if (n > 4 && S.pil) B.fbox('plain', F, 0, L, y1 + fh * (n - 1) - .16, y1 + fh * (n - 1), 0, .26, trim, 'flrtb');
    if (S.ped && L > 9) { const cx = L / 2, w = Math.min(5, L * .3); B.fbox(S.m, F, cx - w / 2, cx + w / 2, top, top + 1.7, -.4, .12, colr, 'flrtk'); const P = (u, y, d) => { const q = F.at(u, d); return [q[0], y, q[1]]; }; B.tri('plain', P(cx - w / 2 - .2, top + 1.7, .2), P(cx + w / 2 + .2, top + 1.7, .2), P(cx, top + 2.8, .2), trim); B.tri('plain', P(cx + w / 2 + .2, top + 1.7, -.4), P(cx - w / 2 - .2, top + 1.7, -.4), P(cx, top + 2.8, -.4), trim); B.quad('plain', P(cx - w / 2 - .2, top + 1.7, -.4), P(cx - w / 2 - .2, top + 1.7, .2), P(cx, top + 2.8, .2), P(cx, top + 2.8, -.4), trim); B.quad('plain', P(cx, top + 2.8, -.4), P(cx, top + 2.8, .2), P(cx + w / 2 + .2, top + 1.7, .2), P(cx + w / 2 + .2, top + 1.7, -.4), trim); }
  }
  if (S.park) { // car park: slab edges and dark open decks
    for (let j = 0; j < n; j++) { const y = y1 + j * fh; B.fbox('plain', F, .3, L - .3, y + 1.15, y + fh - .15, 0, .03, '#33383c', 'f'); B.fbox('conc', F, 0, L, y, y + 1.15, 0, .3, colr); for (let i = 0; i <= nb; i++) B.fbox('conc', F, clamp(i * bw - .3, 0, L - .6), clamp(i * bw + .3, .6, L), y + 1.15, y + fh, 0, .2, shade(colr, .9), 'flr'); }
  } else for (let i = 0; i < nb; i++) {
    const u = (i + .5) * bw; if (bw < 1.6) continue;
    for (let j = 0; j < n; j++) {
      const y = y1 + j * fh, ww = Math.min(bw * S.ww, S.win === 'sash' ? 1.7 : 9), hh = fh * S.wh, k = S.win === 'arch' && j < n - 1 && j > 0 && n > 3 ? 'sash' : S.win;
      const double = (S.win === 'sash') && bw * S.ww > 1.5 && st === 'palazzo';
      if (double) { put('sash', F, u - .68, y + fh * .2, 1.12, hh, trim, r); put('sash', F, u + .68, y + fh * .2, 1.12, hh, trim, r); } else put(k, F, u, y + (S.win === 'wide' ? fh * .22 * (1 - S.wh) + .1 : fh * .2), ww, hh, st === 'ware' ? '#4d5a55' : trim, r);
      if (S.balc && (i + j) % 2 === 0) { B.fbox('conc', F, u - bw * .36, u + bw * .36, y - .1, y + .08, 0, 1.1, trim); B.fbox('metal', F, u - bw * .36, u + bw * .36, y + .08, y + 1.05, 1.04, 1.1, '#9fb4ba'); }
    }
    if (S.pil && i > 0) B.fbox(S.m, F, i * bw - .24, i * bw + .24, y1, top - S.corn, 0, S.pil === 2 ? .34 : .16, S.pil === 2 ? trim : shade(colr, 1.06), 'flr');
  }
  /* carved and cast detail on the storeys you can read from the street */
  const near = Math.min(n, 3), tr2 = shade(trim, .94);
  if (S.pil && L > 3) { for (let i = 0; i <= nb; i++) { const u = clamp(i * bw, .24, L - .24); B.fbox('plain', F, u - .32, u + .32, y1, y1 + .34, 0, .25, tr2, 'flrt'); B.fbox('plain', F, u - .33, u + .33, top - S.corn - .5, top - S.corn, 0, .26, trim, 'flrb'); B.fbox('plain', F, u - .28, u + .28, top - S.corn - .62, top - S.corn - .5, 0, .21, tr2, 'flrb'); }
    for (let i = 0; i < nb && bw > 1.6; i++) for (let j = 1; j < near; j++) { const u = (i + .5) * bw, y = y1 + j * fh, hw = Math.min(bw * .3, 1.1); B.fbox('plain', F, u - hw, u + hw, y - fh * .1, y + fh * .1, 0, .07, st === 'ware' ? shade(colr, .86) : tr2, 'flrtb'); }
    if (st === 'vict' || st === 'edward') { for (let i = 0; i < nb && n > 1 && bw > 2; i += 2) { const u = (i + .5) * bw, y = y1 + fh * 1.12, hw = Math.min(bw * .36, 1.15); if (r() < .3) continue; B.fbox('plain', F, u - hw, u + hw, y - .12, y, 0, .62, trim); for (const s of [-.7, .7]) B.fbox('plain', F, u + s * hw - .08, u + s * hw + .08, y - .42, y - .12, 0, .42, tr2, 'flrb'); B.fbox('metal', F, u - hw, u + hw, y + .74, y + .79, .56, .61, '#22282a'); for (let q = 0; q <= 9; q++) { const x = u - hw + q * hw * 2 / 9; B.fbox('metal', F, x - .012, x + .012, y, y + .75, .57, .6, '#22282a', 'flr'); } } }
    if ((st === 'vict' || st === 'palazzo') && L > 8) for (const e of [0, 1]) for (let y = y1 + .4, q = 0; y < top - S.corn - .7; y += .62, q++) { const w = q % 2 ? .42 : .7; B.fbox('plain', F, e ? L - w : 0, e ? L : w, y, y + .56, .14, .2, shade(trim, .97), 'flrtb'); }
    if (st === 'palazzo' && L > 6) { B.fbox('plain', F, 0, L, top + .72, top + .9, -.28, .02, trim); for (let u = .3; u < L - .2; u += .42) B.fbox('plain', F, u, u + .17, top + .05, top + .72, -.2, -.05, tr2, 'flr'); for (let i = 0; i <= nb; i++) { const u = clamp(i * bw, .25, L - .25); B.fbox('plain', F, u - .25, u + .25, top + .05, top + 1.0, -.32, .06, trim); } }
  } else if (L > 4 && !S.park) { for (let j = 0; j <= n; j++) B.fbox('metal', F, 0, L, y1 + j * fh - .07, y1 + j * fh + .07, 0, .13, '#8d9698', 'ftb'); if (st !== 'curtain') for (let i = 1; i < nb; i++) B.fbox('conc', F, i * bw - .13, i * bw + .13, y1, top - .4, 0, .2, shade(colr, 1.05), 'flr'); }
  if (L > 4) for (const u of [.62, L - .62]) if (r() < .55) { const p = F.at(u, .32); B.cyl('metal', p[0], g + .1, p[1], .055, top - S.corn - g - .2, shade('#6b6c66', .8 + r() * .4), 6); B.fbox('metal', F, u - .16, u + .16, top - S.corn - .42, top - S.corn - .1, .1, .46, '#5d605b'); }
  if (S.pil) for (const u of [0, L - .45]) if (L > 3) B.fbox(S.m, F, u, u + .45, y1, top - S.corn, 0, .16, shade(colr, 1.06), 'flr');
  // ground floor
  if (gh && L > 2.4) {
    const sb = Math.max(1, Math.round(L / 4.1)), sw = L / sb, sc = SHOPC[r() * SHOPC.length | 0], dr = r() * sb | 0;
    for (let i = 0; i < sb; i++) {
      const u = (i + .5) * sw, w = sw - .6, c = SHOPC[r() * SHOPC.length | 0]; const loc = th(...F.at(u, 1)) + .13;
      if (S.park && i === (sb >> 1)) { put('roller', F, u, loc, Math.min(w, 3.4), 3, '#cfcfcf', r); continue; }
      put(i % 3 === dr % 3 ? 'door' : 'shop', F, u, loc, i % 3 === dr % 3 ? Math.min(w, 2.6) : w, Math.min(3.1, y1 - loc - .9), shade(opt.flag ? sc : c, .9), r, 0, '#ffe9bd');
      B.fbox('plain', F, i * sw + .24, (i + 1) * sw - .24, y1 - 1.02, y1 - .36, 0, .17, opt.flag ? sc : c, 'flrtb'); B.fbox(S.m === 'skin' ? 'conc' : S.m, F, i * sw - .24, i * sw + .24, gmin - .3, y1 - .3, 0, .24, shade(colr, .92), 'flr');
      { const cc = opt.flag ? sc : c, m = shade(cc, .72), dk = shade(colr, .62); for (const y of [y1 - 1.06, y1 - .4]) B.fbox('plain', F, i * sw + .24, (i + 1) * sw - .24, y, y + .07, 0, .24, m); B.fbox('plain', F, i * sw - .29, i * sw + .29, gmin - .3, loc + .42, 0, .3, dk, 'flrt'); B.fbox('plain', F, i * sw - .29, i * sw + .29, y1 - 1.18, y1 - 1.02, 0, .3, S.trim); for (const s of [-1, 1]) B.fbox('plain', F, u + s * sw * .3 - .2, u + s * sw * .3 + .2, y1 - .33, y1 - .28, .2, .52, '#2a2c2e'); if (S.pil && r() < .4 && i) sconce(F, i * sw, loc + 2.35); if (!(opt.awn && L > 5) && sw > 2.6 && r() < .5) awning(F, i * sw + .32, (i + 1) * sw - .32, y1 - 1.08, shade(cc, .95), r); if (opt.awn && L > 5) { const q = F.at(u, opt.awn * .55); B.fbox('glow', F, u - .55, u + .55, y1 - 1.0, y1 - .955, opt.awn * .55 - .06, opt.awn * .55 + .06, '#fff1cf'); B.fbox('metal', F, u - .6, u + .6, y1 - .99, y1 - .94, opt.awn * .55 - .1, opt.awn * .55 + .1, '#b9bdbd', 'flrk'); } }
    }
    if (opt.awn && L > 5) { const d = opt.awn; B.fbox('metal', F, .15, L - .15, y1 - .95, y1 - .72, .1, d, shade(sc, .8)); B.fbox('plain', F, .15, L - .15, y1 - 1.02, y1 - .55, d - .06, d + .02, sc); for (let u = 1.5; u < L; u += 4.2) { const a = F.at(u, .1), q = F.at(u, d - .2); B.beam('metal', [a[0], y1 + .9, a[1]], [q[0], y1 - .72, q[1]], .05, '#3a3f42'); } }
    // real business names from OSM
    let k = 0; for (const p of POIS) { const dx = p[2] - F.ox, dz = p[3] - F.oz, u = dx * F.ux + dz * F.uz, d = dx * F.nx + dz * F.nz; if (usedPoi.has(p) || u < .5 || u > L - .5 || d > 2.5 || d < -9 || k > 5) continue; usedPoi.add(p); k++; const w = Math.min(3.6, L - .4), uu = clamp(u, w / 2 + .1, L - w / 2 - .1), q = F.at(uu, opt.awn && L > 5 ? opt.awn + .05 : .2); const pc = SHOPC[(p[0].length * 7 + p[0].charCodeAt(0)) % 9]; addSign(p[0], q[0], opt.awn && L > 5 ? y1 - .785 : y1 - .69, q[1], Math.atan2(-F.uz, F.ux), w, opt.awn && L > 5 ? .45 : .6, '#' + col(pc).getHexString(), '#fff4dc'); if (k % 2 && L > 3) { const bu = clamp(u + w / 2 + .3, .4, L - .4), hang = opt.awn && L > 5; blade(F, bu, hang ? y1 - 1.42 : y1 - .1 + .55, p[0], '#' + col(pc).getHexString()); } }
  }
}
function laneFacade(b, F, L, st, colr, top, r, art) {
  const S = ST[st], g = Math.max(th(...F.at(0, 1)), th(...F.at(L, 1))), trim = S.trim; if (L < 1.8) return;
  const y1 = g + (art ? 5.4 : 4.2), H = top - y1 - .5, n = Math.max(1, Math.round(H / S.fh)), fh = H / n, nb = Math.max(1, Math.round(L / (S.bay * 1.15))), bw = L / nb;
  if (S.park) { for (let j = 0; j < n; j++) { const y = y1 + j * fh; B.fbox('plain', F, .2, L - .2, y + 1.15, y + fh - .15, 0, .02, '#33383c', 'f'); B.fbox('conc', F, 0, L, y, y + 1.15, 0, .16, colr); } }
  else for (let i = 0; i < nb; i++) for (let j = 0; j < n; j++) { if (r() < .16 || bw < 1.4) continue; const k = S.win === 'wide' ? 'wide' : S.win === 'grid' ? 'grid' : j === 0 ? 'bars' : 'sash'; put(k, F, (i + .5) * bw, y1 + j * fh + fh * .2, Math.min(bw * .5, k === 'sash' || k === 'bars' ? 1.35 : 2.4), fh * .52, st === 'ware' ? '#55605c' : shade(trim, .92), r); }
  B.fbox('plain', F, 0, L, top - .35, top + .03, 0, .16, shade(trim, .9), 'flrtb');
  // services: downpipes, ducts, conduit
  const np = Math.max(1, Math.round(L / 9)); for (let i = 0; i < np; i++) { const u = (i + .15 + r() * .7) * L / np; const p = F.at(u, .12); B.cyl('metal', p[0], th(...F.at(u, 1)), p[1], .06, top - g - .3, shade(['#6e6a62', '#8a8f91', '#5c6b66'][r() * 3 | 0], 1), 6); if (r() < .5 && L > 5) { const w = .5 + r() * .5, y = y1 + r() * 3; B.fbox('metal', F, clamp(u + .5, 0, L - w), clamp(u + .5 + w, 0, L), y, y + .6, 0, .5, '#c9cdcb'); } }
  /* lane clutter; painted walls stay clear up to the top of their panels */
  { const lo = art ? 9.1 : 4.4, C = ['#8b8f8c', '#6f7674', '#a39c8c']; const hy = art ? g + 4.62 : g + 3.5 + r() * .5; if (L > 3) { FX.fbox('metal', F, .1, L - .1, hy, hy + .05, .02, .07, C[r() * 3 | 0]); FX.fbox('metal', F, .1, L - .1, hy + .08, hy + .11, .02, .05, C[r() * 3 | 0]); for (let u = .6; u < L; u += 1.8) FX.fbox('metal', F, u, u + .05, hy - .03, hy + .14, .01, .08, '#55595a', 'flrtb'); }
    for (let u = 2 + r() * 2; u < L - 1; u += art ? 5.2 : 7.5) { const a = F.at(u, .06), q = F.at(u, .62); FX.beam('metal', [a[0], hy + .1, a[1]], [q[0], hy + .2, q[1]], .035, '#24282a'); FX.rev('metal', q[0], q[1], [[.15, 0], [.13, .07], [.04, .16], [.0, .17]], 9, '#24282a', hy + .05); FX.cyl('glow', q[0], hy + .035, q[1], .085, .03, '#fff0cc', 8); }
    for (let u = 1.2 + r() * 2; u < L - 1; u += 3.2 + r() * 4) { const y = g + lo + (r() * 3 | 0) * fh * .5; if (y + 1.2 < top && r() < .7) condenser(F, u, y); }
    if (L > 11 && top - g > lo + 7 && !S.park && r() < .6) fireEscape(F, 1.5 + r() * (L - 7), y1 + fh + (art ? Math.max(0, 9 - 5.4 - fh) : 0), top - .4, fh);
    if (!art) for (let u = .8 + r(); u < L - .8; u += 5 + r() * 5) { const y = th(...F.at(u, .5)); FX.fbox('metal', F, u - .28, u + .28, y + .9, y + 1.65, .02, .24, '#9aa39d'); FX.fbox('plain', F, u - .2, u + .2, y + 1.28, y + 1.52, .24, .25, '#3a4244', 'f'); FX.fbox('metal', F, u - .03, u + .03, y, y + .9, .04, .1, '#c0b48c'); }
  }
  if (!art) { const k = Math.max(1, Math.round(L / 8)); for (let i = 0; i < k; i++) { const u = (i + .3 + r() * .4) * L / k, loc = th(...F.at(u, .8)); if (L / k < 3.4) continue; if (r() < .45) put('roller', F, u, loc, 2.8, 3, ['#8aa39b', '#b9b4a7', '#7d8fa0', '#a7776a'][r() * 4 | 0], r); else put('sdoor', F, u, loc, 1.1, 2.3, ['#4f6d62', '#7a4238', '#46566a', '#59595c'][r() * 4 | 0], r); } }
}

/* ---------- graffiti-ready wall panels ---------- */
export const graffiti = { surfaces: new Map(), group: new THREE.Group(), art: new THREE.Group() };
graffiti.group.name = 'graffiti_surfaces'; graffiti.art.name = 'graffiti_base_art';
const artB = Array.from({ length: 8 }, () => ({ P: [], N: [], U: [], I: [] })); let artN = 0;
function panel(F, u0, u1, lane, side, level, y0f, y1f, art, r, d = .05) {
  const nx = Math.max(1, Math.round((u1 - u0) / 1.5)), w = u1 - u0, P = [], N = [], U = [], I = []; let lo = 1e9, hi = -1e9; const cols = []; for (let i = 0; i <= nx; i++) { const u = lerp(u0, u1, i / nx), a = y0f(u), b = y1f(u); cols.push([u, a, b]); lo = Math.min(lo, a); hi = Math.max(hi, b); }
  for (const [u, a, b] of cols) for (const y of [a, b]) { const p = F.at(u, d); P.push(p[0], y, p[1]); N.push(F.nx, 0, F.nz); U.push((u - u0) / w, (y - lo) / (hi - lo)); }
  for (let i = 0; i < nx; i++) { const k = i * 2; I.push(k, k + 2, k + 3, k, k + 3, k + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const id = `${lane}-${side}-${String(graffiti.surfaces.size + 1).padStart(3, '0')}-L${level}`; const m = new THREE.Mesh(g); m.name = 'wall:' + id; m.visible = false; m.position.set(F.nx * .012, 0, F.nz * .012); m.userData = { id, lane, side, level, widthM: +w.toFixed(2), heightM: +(hi - lo).toFixed(2) }; graffiti.group.add(m); graffiti.surfaces.set(id, m);
  if (art === null) return; const A = artB[art], b = A.P.length / 3, asp = 16 / 9, hh = hi - lo; let su = 1, sv = 1; if (w / hh > asp) sv = Math.min(1, asp * hh / w); else su = w / hh / asp; const ou = r() * (1 - su), ov = (1 - sv) * .5, fl = r() < .25 && ![1, 5].includes(art);
  A.P.push(...P); A.N.push(...N); for (let i = 0; i < U.length; i += 2) A.U.push(ou + (fl ? 1 - U[i] : U[i]) * su, ov + U[i + 1] * sv); for (const i of I) A.I.push(b + i);
}
export function buildArt(scene, imgs) {
  artB.forEach((A, i) => { if (!A.P.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(A.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(A.U, 2)); g.setIndex(A.I); const t = new THREE.Texture(imgs[i]); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; const m = new THREE.Mesh(g, stdMat({ map: t, roughness: .8, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .16 })); m.name = 'art:' + i; m.receiveShadow = true; graffiti.art.add(m); });
  scene.add(graffiti.group, graffiti.art);
}
/* full-height lane wall for landmark buildings that back onto Hosier Lane */
export function hosierWall(F, L, top, c, trim, seed, artTo) {
  const r = rng(seed), G = u => th(...F.at(clamp(u, 0, L), .6)) - .02, np = Math.round(artTo / 7.6), pw = artTo / np;
  for (let k = 0; k < np; k++) { const u0 = k * pw, u1 = u0 + pw - .04, hi = Math.max(G(u0), G(u1)); panel(F, u0, u1, 'hosier', 'east', 1, G, () => hi + 4.5, artN++ * 3 % 8, r); panel(F, u0 + .3, u1 - .3, 'hosier', 'east', 2, () => hi + 4.8, () => hi + 8.8, k % 3 === 1 ? artN++ * 5 % 8 : null, r); }
  const m = Math.round(L / 7.4), w = L / m; for (let i = 0; i <= m; i++) { const u = clamp(i * w, .4, L - .4), g = G(u); B.fbox('render', F, u - .38, u + .38, g + (u > artTo ? 0 : 4.7), top, 0, .14, shade(c, .92), 'flrb'); if (i < m) { const p = F.at(u + 1.1, .12); B.cyl('metal', p[0], g, p[1], .06, top - g - .3, '#7a7f7c', 6); for (const s of [.32, .68]) put(i % 2 ? 'bars' : 'sash', F, u + w * s, Math.max(g + 9.6, 10.6), 1.2, 2.3, trim, r); if (i % 2) { const y = g + 5.4; B.fbox('metal', F, u + 2.2, u + 3.1, y, y + .6, 0, .42, '#c9cdcb'); } } }
  B.fbox('plain', F, 0, L, top - 2.4, top - 2, 0, .2, trim); B.fbox('plain', F, 0, L, top - .4, top + .05, 0, .22, trim);
  for (const u of [6.5, 21, 35]) put(u === 21 ? 'roller' : 'sdoor', F, u, G(u), u === 21 ? 2.5 : 1.05, u === 21 ? 2.7 : 2.25, ['#4d8b86', '#c9c4b4', '#c25b74'][u % 3 | 0], r, .06);
}
const HOS = [[29.1, 31.9, -92, 14], [7, 30, -55, -51], [6.5, 12, -55, -14], [7, 30, -19, -13]]; // Hosier + Rutledge corridors (local metres)
const inHos = (x, z) => HOS.some(h => x > h[0] - 2.2 && x < h[1] + 2.2 && z > h[2] - .5 && z < h[3] + .5);

export function buildGeneric() {
  for (const b of W.buildings) {
    const n = b.r.length, r = rng(b.id % 99991), sp = SPECIAL.has(b.id); if (b.id !== 13127644 && b.id !== 778486279) phys.ring(b.r, b.base - 4, Math.max(b.top, b.base + 7)); if (sp) continue;
    const [st, c0] = LOOK[b.id] || (b.top - b.base > 40 ? ['modern', '#b5b0a5'] : [['ware', '#a9664d'], ['vict', '#d4bf99'], ['edward', '#b36b4e'], ['deco', '#dccdad']][b.id % 4]); const S = ST[st], top = Math.max(b.top, b.base + 7);
    B.prism(S.m, b.r, b.base - 1, top, c0, false); B.poly('conc', b.r, top - .7, '#b8b2a6'); for (let i = 0; i < n; i++) { const a = b.r[i], q = b.r[(i + 1) % n]; if (Math.hypot(a[0] - q[0], a[1] - q[1]) < .3) continue; const F = frame(q[0], q[1], a[0], a[1]); B.fbox('conc', F, 0, F.L, top - .7, top + .02, -.3, 0, shade(c0, .95), 'tk'); }
    for (const p of b.parts) { const bb = bbox(p.r); const slim = Math.min(bb[1] - bb[0], bb[3] - bb[2]) < 7; B.prism(slim ? 'conc' : S.m, p.r, top - .8, p.h, slim ? '#c4beb2' : shade(c0, .94), true, 'conc', '#aaa59a'); if (p.h - top > 5 && !slim) { const R = p.r; for (let i = 0; i < R.length; i++) { const a = R[i], q = R[(i + 1) % R.length], F = frame(q[0], q[1], a[0], a[1]); if (F.L < 4) continue; const nf = Math.round((p.h - top) / 3.6), nb = Math.round(F.L / 3.6); for (let j = 0; j < nf; j++) for (let k = 0; k < nb; k++) put('wide', F, (k + .5) * F.L / nb, top + .5 + j * (p.h - top - .6) / nf, F.L / nb * .8, 2.1, '#59646a', r); } } }
    let sf = 0;
    for (const [i, t0, t1, kind, clr] of b.runs) {
      const a = b.r[i], q = b.r[(i + 1) % n]; const ax = lerp(a[0], q[0], t0), az = lerp(a[1], q[1], t0), bx = lerp(a[0], q[0], t1), bz = lerp(a[1], q[1], t1), F = frame(bx, bz, ax, az), L = F.L; if (L < .8 || kind === 'p' || kind === 'o') continue;
      const mid = F.at(L / 2, 1.2);
      if (inHos(mid[0], mid[1])) {
        laneFacade(b, F, L, st, c0, top, r, true); const lane = Math.abs(mid[0] - 30.5) < 3.4 ? 'hosier' : 'rutledge', side = F.nx > .7 ? 'west' : F.nx < -.7 ? 'east' : F.nz > 0 ? 'north' : 'south';
        const np = Math.max(1, Math.round(L / 7.6)), pw = L / np, G = u => th(...F.at(clamp(u, 0, L), .6)) - .02;
        for (let k = 0; k < np; k++) { const u0 = k * pw, u1 = u0 + pw - (np > 1 ? .04 : 0), hi = Math.max(G(u0), G(u1)); if (pw < 1.2) continue; const art = artN++ * 3 % 8, H1 = 4.5; panel(F, u0, u1, lane, side, 1, G, () => hi + H1, art, r); if (top > hi + 9.8) panel(F, u0 + .1, u1 - .1, lane, side, 2, () => hi + H1 + .25, () => hi + H1 + 4.4, artN % 3 === 0 ? artN * 5 % 8 : null, r); }
        for (let u = 2.5 + r() * 2; u < L - 2; u += 7 + r() * 5) { const loc = G(u); if (r() < .55) put('sdoor', F, u, loc, 1.05, 2.25, ['#4d8b86', '#c25b74', '#d99a35', '#4a4a78'][r() * 4 | 0], r, .06); else put('roller', F, u, loc, 2.5, 2.7, ['#c9c4b4', '#8fb0a8', '#d8a4b0'][r() * 3 | 0], r, .06); }
      } else if (kind === 'l') laneFacade(b, F, L, st, c0, top, r, false);
      else { const onMain = L > 5; streetFacade(b, F, L, st, c0, 0, top, r, { awn: onMain && S.shop && (b.id * 7 + i) % 10 < (['palazzo', 'vict', 'edward', 'deco', 'ware'].includes(st) ? 7 : 3) && !(b.id === 42181782) ? 2.3 : 0, flag: b.id === 42181782 || (b.id + i) % 3 === 0 }); sf++; }
    }
  }
  const yj = W.buildings.find(b => b.id === 42181782); if (yj) { addSign('YOUNG & JACKSON', -178, yj.top - 1.7, 12.62, 0, 13, 1.25, '#7b2a26', '#ffe9c2'); addSign('YOUNG & JACKSON', -161.95, yj.top - 1.7, 2.5, Math.PI / 2, 12, 1.25, '#7b2a26', '#ffe9c2'); }
}
export function finishBuildings(scene) { B.build(scene); FX.build(scene); let n = 0; for (const k in WIN) n += WIN[k].build(scene); return n; }
