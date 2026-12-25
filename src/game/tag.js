/* Painting walls. The city is already built with named, blank wall panels waiting for a
   texture (src/buildings.js); this finds the one in front of you, draws your tag on a
   canvas and hands it to the panel. One can of paint a wall, or a texta for a small one. */
import { THREE } from '../core.js';
import { S, toast, money, paint as repaint, blink } from './state.js';
import { nearestCopDist, charge } from './police.js';
import { sfx } from '../audio.js';

const walls = [];                 // { id, x, z, y, w, h, mesh, painted }
const grid = new Map();           // 40 m cells -> indices
const CELL = 40;
const gk = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);

export function buildTags(world) {
  const src = world.graffiti && world.graffiti.surfaces;
  if (!src) return 0;
  for (const [id, m] of src) {
    const g = m.geometry, p = g && g.attributes && g.attributes.position;
    if (!p || p.count < 4) continue;
    const ox = m.position ? m.position.x : 0, oz = m.position ? m.position.z : 0, oy = m.position ? m.position.y : 0;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + ox, y = p.getY(i) + oy, z = p.getZ(i) + oz; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const w = Math.max(x1 - x0, z1 - z0), h = y1 - y0;
    if (h < .9 || w < 1.2) continue;
    const ax = (x1 - x0) >= (z1 - z0) ? 0 : 1;               // 0: the wall runs along x, 1: along z
    const e = { id, mesh: m, x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: (y0 + y1) / 2, w, h, y0, y1, ax, hw: w / 2, painted: m.visible };
    const k = gk(e.x, e.z), a = grid.get(k); a ? a.push(walls.length) : grid.set(k, [walls.length]);
    walls.push(e);
  }
  return walls.length;
}

/* the closest blank-ish panel you can reach: 4.5 m away, not up a storey */
export function nearestWall(P, reach = 3) {
  let best = null, bd = reach;
  const i0 = Math.floor(P.x / CELL), j0 = Math.floor(P.z / CELL);
  for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const n of grid.get(i + ',' + j) || []) {
    const e = walls[n];
    /* distance to the panel itself, not to its middle: a long wall can be right next to
       you while its centre is metres away */
    const along = Math.max(0, (e.ax ? Math.abs(P.z - e.z) : Math.abs(P.x - e.x)) - e.hw);
    const across = Math.max(0, (e.ax ? Math.abs(P.x - e.x) : Math.abs(P.z - e.z)) - .35);
    const d = Math.hypot(along, across);
    if (d >= bd) continue;
    /* you can reach a panel whose bottom is below your head and whose top is above your feet */
    if (e.y0 > P.y + 2.2 || e.y1 < P.y - .8) continue;
    bd = d; best = e;
  }
  if (best) best.d = bd;          /* how far the panel is, for ordering the action buttons */
  return best;
}

/* ---------- drawing the tag ---------- */
const NEON = [['#ff2fd0', '#7b2ff7'], ['#ffd400', '#ff6a00'], ['#22e0ff', '#0a63ff'], ['#7dff3a', '#1fa02a'], ['#ff4d3a', '#8f1010'], ['#ffffff', '#c9d6dd'], ['#b06cff', '#ff2fd0']];
const ri = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

function canvas(w, h) {
  const c = document.createElement('canvas');
  const asp = w / h;
  c.width = Math.max(64, Math.min(1024, Math.round(asp >= 1 ? 768 : 768 * asp)));
  c.height = Math.max(64, Math.min(1024, Math.round(c.width / asp)));
  return c;
}

function drawTag(c, text, kind, pair) {
  const x = c.getContext('2d'), W = c.width, H = c.height;
  x.clearRect(0, 0, W, H);
  const dark = '#0d0f12';
  if (kind === 'can') {
    /* a soft halo of colour behind the letters, like overspray */
    const g = x.createRadialGradient(W * .5, H * .55, 0, W * .5, H * .55, W * .62);
    g.addColorStop(0, pair[1] + 'cc'); g.addColorStop(.72, pair[0] + '55'); g.addColorStop(1, pair[0] + '00');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    /* a few fat blobs so the wall is not just letters */
    for (let i = 0; i < 5; i++) {
      x.globalAlpha = .35; x.fillStyle = pick([pair[0], pair[1], '#ffffff']);
      x.beginPath(); x.ellipse(ri(0, W), ri(H * .2, H * .9), ri(W * .05, W * .16), ri(W * .03, W * .1), ri(0, 3), 0, 6.2832); x.fill();
    }
    x.globalAlpha = 1;
  }
  const size = Math.min(H * .62, W / Math.max(2.2, text.length * .74));
  x.translate(W * .5, H * .55);
  x.transform(1, 0, -.14, 1, 0, 0);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.miterLimit = 2;
  x.font = `900 ${size}px "Arial Black",Impact,"Arial Narrow",sans-serif`;
  if (kind === 'can') {
    x.lineWidth = size * .22; x.strokeStyle = dark; x.strokeText(text, 0, 0);
    x.lineWidth = size * .1; x.strokeStyle = pair[1]; x.strokeText(text, 0, 0);
    const lg = x.createLinearGradient(0, -size * .6, 0, size * .6);
    lg.addColorStop(0, pair[0]); lg.addColorStop(1, '#ffffff');
    x.fillStyle = lg; x.fillText(text, 0, 0);
    /* highlight streak */
    x.save(); x.beginPath(); x.rect(-W, -size * .5, W * 2, size * .16); x.clip();
    x.globalAlpha = .55; x.fillStyle = '#ffffff'; x.fillText(text, 0, 0); x.restore(); x.globalAlpha = 1;
    /* drips */
    for (let i = 0; i < 7; i++) { const dx = ri(-W * .32, W * .32), dy = size * .42, len = ri(size * .2, size * 1.1); x.fillStyle = Math.random() < .5 ? dark : pair[0]; x.fillRect(dx, dy, Math.max(2, size * .035), len); x.beginPath(); x.arc(dx + Math.max(2, size * .035) / 2, dy + len, Math.max(2.4, size * .035), 0, 6.2832); x.fill(); }
    /* a star, because every good tag has one */
    const sx = -W * .38, sy = -H * .3, sr = size * .2; x.fillStyle = '#ffffff'; x.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? sr * .42 : sr; x[i ? 'lineTo' : 'moveTo'](sx + Math.cos(a) * r, sy + Math.sin(a) * r); }
    x.closePath(); x.fill();
  } else {
    /* texta: thin, fast, one colour, underlined */
    x.lineWidth = Math.max(3, size * .085); x.strokeStyle = pair[0]; x.strokeText(text, 0, 0);
    x.globalAlpha = .75; x.lineWidth = Math.max(2, size * .04); x.strokeStyle = '#ffffff'; x.strokeText(text, 0, 0); x.globalAlpha = 1;
    x.strokeStyle = pair[1]; x.lineWidth = Math.max(4, size * .08);
    x.beginPath(); x.moveTo(-W * .3, size * .62); x.bezierCurveTo(-W * .1, size * .5, W * .12, size * .78, W * .32, size * .58); x.stroke();
  }
}

/* ---------- do it ---------- */
export function spray(world, wall) {
  if (!wall) { toast('Nothing to paint here. Find a wall.', 1800); sfx('deny'); return false; }
  const small = wall.w < 4.5 && wall.h < 3.4;
  const gear = S.cans > 0 ? 'can' : (small && S.textas > 0 ? 'texta' : null);
  if (!gear) {
    toast(S.textas > 0 ? 'Out of cans. Try a texta on a smaller wall, or buy paint.' : 'Out of paint. Paint shops are marked in pink.', 2600);
    sfx('deny');
    return false;
  }
  const pair = pick(NEON);
  const c = canvas(wall.w, wall.h);
  drawTag(c, S.tag, gear, pair);
  try { world.graffiti.apply(wall.id, c); } catch (e) { console.error(e); toast('That wall would not take the paint.', 2000); return false; }
  if (gear === 'can') S.cans--; else S.textas--;
  const over = wall.painted;
  const area = Math.min(30, wall.w * wall.h * .55);
  const cash = Math.round((gear === 'can' ? 16 : 9) + area * (gear === 'can' ? 3.2 : 1.7) + (over ? 12 : 0));
  const rep = 1 + Math.round(area * .12) + (over ? 1 : 0);
  S.cash += cash; S.rep += rep; S.tags++;
  wall.painted = true;
  try { const P = world.player; if (P && nearestCopDist(P) < 22) charge(1, 'A cop watched you paint that.'); } catch (e) { }
  blink();
  sfx(gear === 'can' ? 'spray' : 'texta');
  sfx('cash', { at: gear === 'can' ? .42 : .25, vol: .9 });
  repaint();
  toast((over ? 'Went over an old piece' : 'Fresh wall') + ' — ' + wall.w.toFixed(1) + ' m of wall, ' + money(cash) + ', +' + rep + ' rep' + (gear === 'texta' ? ' (texta)' : ''), 2400);
  return true;
}
export const wallCount = () => walls.length;
export const wallById = id => walls.find(w => w.id === id) || null;
