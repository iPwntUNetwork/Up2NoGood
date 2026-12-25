/* The police: a wanted level from nought to five stars, and officers who come looking.
   Painting a wall in front of them or shaking a till gets you noticed; keeping out of
   sight for a while puts the stars back down. Caught close enough and you are BUSTED —
   a quarter of your cash and a night in the cells. */
import { th, phys, col } from '../core.js';
import { crowdPiece, pieceSet, pieceDone, COP_LOOK, PSO_LOOK } from '../people.js';
import { S, toast, paint, money } from './state.js';
import { sfx, siren } from '../audio.js';
import { stations, nearestStation, placeSign } from './stations.js';

const COPS = [];
let scene = null, quiet = 0, cool = 0, alive = false, onBust = null, onHurt = null, patrolT = 0;
const CAP = 8;                                        // officers on screen at once
const SKIN = ['#f0c9a4', '#d9a47a', '#a8704a', '#7a4b32', '#c68d62'], HAIR = ['#2a1d16', '#16161a', '#5b3a22', '#7a4128'];
const NAVY = col('#2b3d6d'), NAVY_D = col('#1b2745'), CAPNAVY = col('#141d33');
const pick = a => a[Math.random() * a.length | 0];

/* the officers are drawn with the crowd's own rig and walk, so they look like people.
   One mesh for the navy uniforms, a second for the hi-vis protective services officers. */
const LOOKS = [COP_LOOK, PSO_LOOK], MESHES = [];
function ensureMesh() {
  if (MESHES.length || !scene) return MESHES;
  for (const look of LOOKS) {
    const m = crowdPiece(look, CAP);
    m.name = 'police';
    scene.add(m);
    MESHES.push(m);
  }
  return MESHES;
}

export function buildPolice(sc) { scene = sc; alive = true; }
/* used by the headless test, and handy from the console */
export function bustNow(P, world) { bust(P, world); }
export function setBustHook(fn) { onBust = fn; }
export function setHurtHook(fn) { onHurt = fn; }

export function charge(n, why) {
  const before = S.wanted || 0;
  S.wanted = Math.max(0, Math.min(5, before + n));
  if (S.wanted > before) { quiet = 0; paint(); sfx('wanted', { gap: .3 }); siren(true); toast((why ? why + ' ' : '') + 'Wanted: ' + S.wanted + ' of 5. Keep out of sight and it drops.', 3000); }
}

/* nothing to remove from the scene any more: an officer is a slot in the instanced mesh */
function remove(c) { const i = COPS.indexOf(c); if (i >= 0) COPS.splice(i, 1); }

function spawnAt(P, near) {
  if (COPS.length >= CAP) return null;
  for (let k = 0; k < 10; k++) {
    const a = Math.random() * 6.2832, d = near ? 40 + Math.random() * 70 : 55 + Math.random() * 35;
    const x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d, y = th(x, z);
    if (!isFinite(y)) continue;
    if (Math.abs(phys.ground(x, z, y + .6) - y) > .9) continue;
    const c = {
      id: 'cop' + Math.random().toString(36).slice(2, 8),
      x, z, y, step: Math.random() * 6, dir: Math.random() * 6.2832, look: Math.random() < .3 ? 1 : 0,
      hp: 3, down: 0, stun: 0, punch: 0, walk: 0,
      cols: { s: col(pick(SKIN)), p: NAVY, b: NAVY_D, h: col(pick(HAIR)), a: CAPNAVY },
    };
    COPS.push(c);
    return c;
  }
  return null;
}
export function clearCops() { COPS.length = 0; }
export const copCount = () => COPS.length;
export const copList = () => COPS;
export function nearestCopDist(P) { let d = 1e9; for (const c of COPS) d = Math.min(d, Math.hypot(c.x - P.x, c.z - P.z)); return d; }
export function nearestCop(P, reach = 2.6) {
  let best = null, bd = reach;
  for (const c of COPS) { if (c.down > 0) continue; const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < bd) { bd = d; best = c; } }
  return best;
}

/* ---------- hitting one ----------
   A swing lands on the nearest officer in reach: they stagger back, and after three they go down
   for a few seconds. Whatever happens, the rest of the force hears about it. */
export function hitCop(P, power = 1, id) {
  const c = (id && COPS.find(q => q.id === id)) || nearestCop(P, 2.6);
  if (!c) return null;
  if (Math.hypot(c.x - P.x, c.z - P.z) > 3.2) return null;      // they stepped out of reach
  c.hp -= power; c.stun = .75; sfx('hit');
  const dx = c.x - P.x, dz = c.z - P.z, d = Math.hypot(dx, dz) || 1;
  c.x += dx / d * .55; c.z += dz / d * .55;            // knocked back a step
  if (c.hp <= 0) { c.down = 7; c.hp = 3; sfx('copDown', { vol: 1.1 }); }
  charge(2, c.down > 0 ? 'You dropped a cop.' : 'You hit a cop.');
  return c;
}

/* walk one officer a step, without going through the ground or a wall */
function stepCop(c, nx, nz, dt) {
  const g = th(nx, nz);
  if (!isFinite(g) || Math.abs(g - c.y) > 1.2) { c.dir += 2.1; return false; }
  c.x = nx; c.z = nz; c.y = phys.ground(nx, nz, c.y + .9);
  c.step += dt * 7;
  c.walk = Math.min(1, c.walk + dt * 4);
  return true;
}

/* put every officer in the one instanced mesh */
function flush() {
  const ms = ensureMesh();
  if (!ms.length) return;
  const n = [0, 0];
  for (const c of COPS) {
    const m = ms[c.look || 0], i = n[c.look || 0]++;
    if (i >= CAP) continue;
    const down = c.down > 0;
    pieceSet(m, i, c.x, c.y, c.z, c.face || 0, c.cols, c.step, down ? 0 : .18 + c.walk * .62, 0, down ? -1.5 : 0);
  }
  pieceDone(ms[0], n[0]); pieceDone(ms[1], n[1]);
}

function bust(P, world) {
  sfx('bust', { gap: 1 }); siren(false);
  const lost = Math.round((S.cash || 0) * .25);
  S.cash -= lost; S.health = Math.max(20, (S.health || 100) - 20); S.wanted = 0;
  clearCops(); quiet = 0; cool = 6;
  if (onBust) { try { onBust(); } catch (e) { console.error(e); } }
  paint();
  setTimeout(() => sfx('station', { vol: .8 }), 600);      // the platform chime you wake up to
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
  const face = (c, dx, dz) => { c.face = Math.atan2(dx, dz); };
  for (const c of COPS) {
    if (c.stun > 0) c.stun -= dt;
    if (c.punch > 0) c.punch -= dt;
    if (c.down > 0) { c.down -= dt; c.walk = Math.max(0, c.walk - dt * 3); continue; }
  }
  if (!want) {
    /* off duty: a couple of officers walk their beat, so there is always a chance of
       being seen painting. They are the reason the wanted level can start at all. */
    quiet = 0;
    if (COPS.length < 2) { patrolT -= dt; if (patrolT <= 0) { patrolT = 2.2; spawnAt(P, true); } }
    for (let i = COPS.length - 1; i >= 0; i--) {
      const c = COPS[i], d = Math.hypot(c.x - P.x, c.z - P.z);
      if (d > 210) { remove(c); continue; }
      if (c.stun > 0) { c.walk = Math.max(0, c.walk - dt * 3); continue; }
      c.dir += (Math.random() - .5) * dt * 2;
      const nx = c.x + Math.cos(c.dir) * 1.3 * dt, nz = c.z + Math.sin(c.dir) * 1.3 * dt;
      if (stepCop(c, nx, nz, dt)) face(c, Math.cos(c.dir), Math.sin(c.dir));
      else c.walk = Math.max(0, c.walk - dt * 3);
    }
    flush();
    return;
  }
  /* wanted: one officer per star, and one more once they are close */
  const targetCount = Math.min(5, want + (nearestCopDist(P) < 45 ? 1 : 0));
  if (COPS.length < targetCount && Math.random() < dt * .9) spawnAt(P, false);
  for (let i = COPS.length - 1; i >= 0; i--) {
    const c = COPS[i], dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz) || 1;
    if (d > 240) { remove(c); continue; }
    if (c.down > 0) continue;
    if (c.stun > 0) { c.walk = Math.max(0, c.walk - dt * 3); face(c, dx, dz); continue; }
    const sp = 3 + want * .5;
    if (d > 1.9) {
      if (!stepCop(c, c.x + dx / d * sp * dt, c.z + dz / d * sp * dt, dt)) {
        const a = (i % 2 ? 1 : -1) * 1.4, ex = c.x + Math.cos(a) * 1.6, ez = c.z + Math.sin(a) * 1.6;
        stepCop(c, ex, ez, dt);
      }
      face(c, dx, dz);
    } else c.walk = Math.max(0, c.walk - dt * 3);
    /* in arm's reach they swing back, so taking a swing at one is a real choice */
    if (d < 1.7 && c.punch <= 0) {
      c.punch = 1.5;
      if (onHurt) { try { onHurt(3 + want, 'a police baton'); } catch (e) { console.error(e); } }
    }
    if (d < 2.2 && cool <= 0) { bust(P, world); return; }
  }
  /* nobody in sight for a while: the stars go out one at a time */
  if (nearestCopDist(P) > 45) {
    quiet += dt;
    if (quiet > 13) {
      quiet = 0; S.wanted = Math.max(0, want - 1); paint(); sfx('calm', { gap: .5 });
      if (S.wanted) toast('Wanted down to ' + S.wanted + '.', 2000);
      else { toast('The heat is off. Eye out for a patrol.', 2200); clearCops(); siren(false); }
    }
  } else quiet = 0;
  flush();
}
