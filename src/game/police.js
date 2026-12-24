/* The police: a wanted level from nought to five stars, and officers who come looking.
   Painting a wall in front of them or shaking a till gets you noticed; keeping out of
   sight for a while puts the stars back down. Caught close enough and you are BUSTED —
   a quarter of your cash and a night in the cells. */
import { THREE, Batch, MAT, th, phys } from '../core.js';
import { S, toast, paint, money } from './state.js';
import { stations, nearestStation, placeSign } from './stations.js';

const COPS = [];
let scene = null, shapes = null, quiet = 0, cool = 0, alive = false, onBust = null, patrolT = 0;

function build() {
  if (shapes) return shapes;
  const b = new Batch('cop'); b.chunked = false;
  const NAVY = '#22315c', VEST = '#e8f24a', SKIN = '#d8a077', DARK = '#171a1f';
  /* legs, body with a hi-vis vest, head, cap, and a bit of red on the shoulder */
  for (const s of [-1, 1]) b.box('plain', 0, .34, s * .12, .26, .68, .22, DARK);
  b.box('plain', 0, 1.02, 0, .34, .62, .48, NAVY);
  b.box('plain', 0, 1.06, 0, .36, .38, .5, VEST);
  b.box('plain', 0, 1.45, .12, .3, .12, .12, '#d07a2c');
  b.box('skin', 0, 1.56, 0, .25, .26, .25, SKIN);
  b.box('plain', 0, 1.7, 0, .29, .09, .29, NAVY);
  b.box('glow', -.1, 1.24, .27, .07, .05, .03, '#3fa8ff');
  b.box('glow', .1, 1.24, .27, .07, .05, .03, '#ff4a4a');
  shapes = [...b.m].map(([k, B]) => [B.geo(), MAT[k] || MAT.plain]);
  return shapes;
}

export function buildPolice(sc) { scene = sc; alive = true; }
/* used by the headless test, and handy from the console */
export function bustNow(P, world) { bust(P, world); }
export function setBustHook(fn) { onBust = fn; }

export function charge(n, why) {
  const before = S.wanted || 0;
  S.wanted = Math.max(0, Math.min(5, before + n));
  if (S.wanted > before) { quiet = 0; paint(); toast((why ? why + ' ' : '') + 'Wanted: ' + S.wanted + ' of 5. Keep out of sight and it drops.', 3000); }
}

function remove(c) { try { scene.remove(c.g); } catch (e) { } }

function spawnAt(P, near) {
  for (let k = 0; k < 10; k++) {
    const a = Math.random() * 6.2832, d = near ? 40 + Math.random() * 70 : 55 + Math.random() * 35;
    const x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d, y = th(x, z);
    if (!isFinite(y)) continue;
    if (Math.abs(phys.ground(x, z, y + .6) - y) > .9) continue;
    const grp = new THREE.Group(); grp.name = 'cop';
    for (const [geo, mat] of build()) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; grp.add(m); }
    grp.position.set(x, y, z);
    scene.add(grp);
    const c = { g: grp, x, z, y, step: Math.random() * 6, dir: Math.random() * 6.2832 };
    COPS.push(c);
    return c;
  }
  return null;
}
export function clearCops() { for (const c of COPS) remove(c); COPS.length = 0; }
export const copCount = () => COPS.length;
export const copList = () => COPS;
export function nearestCopDist(P) { let d = 1e9; for (const c of COPS) d = Math.min(d, Math.hypot(c.x - P.x, c.z - P.z)); return d; }

/* walk one officer a step, without going through the ground or a wall */
function stepCop(c, nx, nz, dt) {
  const g = th(nx, nz);
  if (!isFinite(g) || Math.abs(g - c.y) > 1.2) { c.dir += 2.1; return false; }
  c.x = nx; c.z = nz; c.y = phys.ground(nx, nz, c.y + .9);
  const dx = nx - c.x, dz = nz - c.z;
  c.step += dt * 7;
  c.g.position.set(c.x, c.y + Math.abs(Math.sin(c.step)) * .05, c.z);
  return true;
}

function bust(P, world) {
  const lost = Math.round((S.cash || 0) * .25);
  S.cash -= lost; S.health = Math.max(20, (S.health || 100) - 20); S.wanted = 0;
  clearCops(); quiet = 0; cool = 6;
  if (onBust) { try { onBust(); } catch (e) { console.error(e); } }
  paint();
  /* straight to the nearest police station, not a train platform */
  let where = null;
  try {
    const st = nearestStation(P);
    const list = [st].concat(stations().filter(q => q !== st).sort((a, b) =>
      Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)));
    for (const q of list.slice(0, 3)) {
      if (!q) continue;
      let spot = null;
      try { spot = world.metro && world.metro.spot ? world.metro.spot(q.x, q.z) : null; } catch (e) { spot = null; }
      if (!spot) continue;              // nothing out there to stand on
      if (!world.go(q.x, q.z)) continue;
      where = q;
      try { placeSign(q, spot[0], spot[1], spot[2], spot[3]); } catch (e) { console.error(e); }
      break;
    }
  } catch (e) { console.error(e); }
  if (!where) {
    /* nowhere to hold you: fall back to the nearest railway station, as it used to */
    try {
      const list = (world.metro && world.metro.stations) || [];
      let best = null, bd = 1e9;
      for (const s of list) { const d = Math.hypot(s[1] - P.x, s[2] - P.z); if (d < bd) { bd = d; best = s; } }
      if (best && world.go(best[0])) where = { n: best[0] };
    } catch (e) { console.error(e); }
  }
  toast('BUSTED. A night in the cells and ' + money(lost) + ' gone. You wake up outside ' +
    (where ? (/Police Station$/.test(where.n) ? where.n : where.n + ' Police Station') : 'the local station') + '.', 5600);
}

export function updatePolice(P, dt, world) {
  if (!alive) return;
  const want = S.wanted | 0;
  if (cool > 0) cool -= dt;
  if (!want) {
    /* off duty: a couple of officers walk their beat, so there is always a chance of
       being seen painting. They are the reason the wanted level can start at all. */
    quiet = 0;
    if (COPS.length < 2) { patrolT -= dt; if (patrolT <= 0) { patrolT = 2.2; spawnAt(P, true); } }
    for (let i = COPS.length - 1; i >= 0; i--) {
      const c = COPS[i], d = Math.hypot(c.x - P.x, c.z - P.z);
      if (d > 210) { remove(c); COPS.splice(i, 1); continue; }
      c.dir += (Math.random() - .5) * dt * 2;
      const nx = c.x + Math.cos(c.dir) * 1.3 * dt, nz = c.z + Math.sin(c.dir) * 1.3 * dt;
      if (stepCop(c, nx, nz, dt)) c.g.rotation.y = -Math.atan2(Math.sin(c.dir), Math.cos(c.dir));
    }
    return;
  }
  /* wanted: one officer per star, and one more once they are close */
  const targetCount = Math.min(5, want + (nearestCopDist(P) < 45 ? 1 : 0));
  if (COPS.length < targetCount && Math.random() < dt * .9) spawnAt(P, false);
  for (let i = COPS.length - 1; i >= 0; i--) {
    const c = COPS[i], dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz) || 1;
    if (d > 240) { remove(c); COPS.splice(i, 1); continue; }
    const sp = 3 + want * .5;
    if (d > 1.9) {
      if (!stepCop(c, c.x + dx / d * sp * dt, c.z + dz / d * sp * dt, dt)) {
        const a = (i % 2 ? 1 : -1) * 1.4, ex = c.x + Math.cos(a) * 1.6, ez = c.z + Math.sin(a) * 1.6;
        stepCop(c, ex, ez, dt);
      }
      c.g.rotation.y = -Math.atan2(dz, dx);
    }
    if (d < 2.2 && cool <= 0) { bust(P, world); return; }
  }
  /* nobody in sight for a while: the stars go out one at a time */
  if (nearestCopDist(P) > 45) {
    quiet += dt;
    if (quiet > 13) {
      quiet = 0; S.wanted = Math.max(0, want - 1); paint();
      if (S.wanted) toast('Wanted down to ' + S.wanted + '.', 2000);
      else { toast('The heat is off. Eye out for a patrol.', 2200); clearCops(); }
    }
  } else quiet = 0;
}
