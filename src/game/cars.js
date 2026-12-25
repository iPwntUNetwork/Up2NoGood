/* Cars.
   Two things live here:
   1. Traffic — cars driving along the tram streets, each with somebody in it.
   2. Stealing them. Walk up to a moving car and you pull the driver out; walk up to a
      parked one and you break in. Either way you end up driving it, and the kerb where it
      was parked is left empty.
   The car physics is the bicycle model from src/game/ride.js with four wheels and more
   weight; the walker's own movement is overwritten every frame while you are in the car. */
import { THREE, Batch, MAT, th, phys, shade } from '../core.js';
import { LITE } from '../quality.js';
import { toast, blink } from './state.js';
import { sfx, engine } from '../audio.js';
import { charge, nearestCopDist } from './police.js';
import { PARKED } from '../props.js';

const RAD = .95, KH = .0;
const COLOURS = ['#c9d0d3', '#3f5d7a', '#b8423a', '#f0efe9', '#4a4f52', '#7d9a86', '#d9a441', '#2f3338', '#8b5d3a'];
const cars = [];                  // traffic
const liveParked = [];            // cars the player has moved and left somewhere
const respawn = [];               // paths to put a fresh car back on
let scene = null, built = false, anim = null, me = null, onHit = null, clock = 0;

export function setHitHook(fn) { onHit = fn; }
export const drivingCar = () => !!me;
export const carSpeed = () => me ? Math.abs(me.v) * 3.6 : 0;
export const trafficCount = () => cars.length;
export const stealing = () => anim ? anim.said : null;

/* ---------- the model ---------- */
const geoCache = new Map();
/* ---------- the shape of a car ----------
   A car is lofted from cross-sections along its length, so the bonnet, screen rake, roof and boot
   are one surface: [x, sillY, sillHalfW, beltY, beltHalfW, topY, topHalfW]. The belt is the widest
   line (the shoulder), the top is the roof edge or the bonnet edge, whichever the section is.
   Between sections the ring is split into a dark valance, the painted flank, the window band and
   the roof, so glass is painted into the body instead of being a separate box. */
const CARS = {
  sedan: {
    L: 4.5, W: 1.86,
    body: [
      [-2.25, .56, .34, .86, .44, .96, .34],
      [-2.16, .40, .58, .88, .72, 1.02, .62],
      [-2.05, .36, .72, .90, .84, 1.04, .78],
      [-1.90, .34, .80, .91, .89, 1.05, .84],
      [-1.70, .56, .82, .92, .91, 1.05, .85],
      [-1.44, .68, .83, .93, .92, 1.05, .86],
      [-1.18, .50, .83, .93, .92, 1.06, .87],
      [-1.06, .34, .83, .94, .92, 1.07, .87],
      [-0.98, .34, .83, .94, .92, 1.33, .85],
      [-0.88, .34, .83, .94, .92, 1.46, .82],
      [-0.44, .34, .83, .94, .92, 1.48, .81],
      [-0.16, .34, .83, .94, .92, 1.48, .81],
      [0.08, .34, .83, .94, .92, 1.48, .81],
      [0.44, .34, .83, .94, .92, 1.47, .80],
      [0.58, .34, .83, .94, .92, 1.44, .79],
      [0.76, .34, .83, .94, .92, 1.26, .82],
      [1.00, .36, .83, .95, .91, 1.08, .87],
      [1.20, .52, .82, .95, .91, 1.06, .89],
      [1.44, .68, .82, .95, .91, 1.05, .90],
      [1.68, .56, .82, .95, .91, 1.05, .90],
      [1.88, .36, .80, .94, .90, 1.04, .88],
      [2.05, .34, .72, .92, .84, 1.02, .80],
      [2.16, .40, .58, .90, .70, .99, .62],
      [2.25, .56, .34, .88, .44, .96, .34],
    ],
    glass: [[-1.06, .98]],
    pillars: [[-0.16, .08], [0.44, .58]],
    lamp: { f: [1.98, .84, .74, .26, .12, .18], r: [-1.98, .96, .80, .20, .15, .18] },
    grille: [2.17, .76, .13, .56], plate: [2.19, .56], mirror: [.66, 1.00, .92, .15, .09, .12],
    handle: [-.42, .22, .86, .92],
  },
  hatch: {
    L: 4.05, W: 1.82,
    body: [
      [-2.00, .54, .30, .88, .42, .98, .32],
      [-1.94, .38, .56, .90, .70, 1.16, .60],
      [-1.82, .34, .70, .92, .83, 1.34, .74],
      [-1.66, .34, .78, .93, .88, 1.48, .82],
      [-1.20, .34, .81, .94, .90, 1.51, .83],
      [-0.60, .34, .82, .94, .91, 1.52, .82],
      [-0.10, .34, .82, .94, .91, 1.52, .82],
      [0.40, .34, .82, .94, .91, 1.51, .81],
      [0.54, .34, .82, .94, .91, 1.47, .80],
      [0.70, .34, .82, .94, .91, 1.26, .83],
      [0.94, .36, .81, .95, .90, 1.06, .87],
      [1.14, .52, .80, .95, .90, 1.05, .89],
      [1.30, .68, .80, .95, .90, 1.04, .90],
      [1.52, .56, .79, .95, .90, 1.04, .90],
      [1.72, .36, .76, .94, .88, 1.03, .87],
      [1.86, .34, .68, .92, .82, 1.01, .79],
      [1.96, .40, .54, .90, .68, .98, .60],
      [2.03, .54, .30, .88, .42, .94, .32],
    ],
    glass: [[-1.86, .96]],
    pillars: [[-0.10, .06], [0.40, .54]],
    lamp: { f: [1.79, .82, .70, .24, .12, .18], r: [-1.70, 1.14, .82, .16, .20, .18] },
    grille: [1.96, .74, .12, .52], plate: [1.97, .55], mirror: [.62, .99, .90, .14, .09, .11],
    handle: [-.36, .20, .86, .90],
  },
  van: {
    L: 5.1, W: 2.02,
    body: [
      [-2.55, .54, .36, 1.55, .56, 2.00, .44],
      [-2.46, .38, .74, 1.50, .94, 2.03, .90],
      [-2.34, .32, .88, 1.44, 1.00, 2.05, .97],
      [-1.86, .32, .90, 1.42, 1.01, 2.05, .98],
      [-1.63, .68, .90, 1.42, 1.01, 2.05, .98],
      [-1.40, .32, .90, 1.42, 1.01, 2.05, .98],
      [1.16, .32, .90, 1.40, 1.01, 2.05, .98],
      [1.30, .32, .90, 1.38, 1.01, 1.96, .98],
      [1.58, .32, .90, 1.30, 1.01, 1.66, .96],
      [1.90, .32, .88, 1.30, 1.00, 1.34, .93],
      [2.18, .32, .84, 1.26, .96, 1.26, .88],
      [2.38, .34, .72, 1.22, .86, 1.24, .78],
      [2.50, .40, .66, 1.20, .80, 1.22, .70],
      [2.55, .50, .58, 1.18, .72, 1.20, .60],
    ],
    glass: [[1.10, 1.98]],
    pillars: [],
    lamp: { f: [2.24, .92, .82, .24, .16, .20], r: [-2.42, 1.42, .88, .20, .50, .18] },
    grille: [2.36, .74, .24, .70], plate: [2.39, .56], mirror: [1.52, 1.56, 1.01, .10, .28, .12],
    handle: [-.34, null, 1.14, 1.01],
  },
};
/* four sides and two caps of one cross-section */
const ringOf = s => {
  const [x, yb, wb, yB, wm, yT, wt] = s, yl = yb + .13, wl = wb + .02;
  return [[x, yb, wb], [x, yl, wl], [x, yB, wm], [x, yT, wt], [x, yT, -wt], [x, yB, -wm], [x, yl, -wl], [x, yb, -wb]];
};
const SEG_C = [0, 1, 2, 3, 2, 1, 0, 0];    // 0 valance, 1 flank, 2 window band, 3 roof, 4 under
/* how wide and how tall the body is at any point along it, so fittings sit in the panel */
function surface(st) {
  const lerp1 = (a, b, t) => a + (b - a) * t;
  const section = x => {
    let i = 0;
    while (i < st.length - 2 && st[i + 1][0] < x) i++;
    const A = st[i], B = st[i + 1], t = Math.max(0, Math.min(1, (x - A[0]) / ((B[0] - A[0]) || 1)));
    return A.map((v, k) => k ? lerp1(v, B[k], t) : x);
  };
  return {
    half: (x, y) => {
      const q = section(x), [, yb, wb, yB, wm, yT, wt] = q;
      if (y <= yb) return 0;
      if (y < yB) return lerp1(wb, wm, (y - yb) / ((yB - yb) || 1));
      return lerp1(wm, wt, Math.max(0, Math.min(1, (y - yB) / ((yT - yB) || 1))));
    },
    top: x => section(x)[5],
    bottom: x => section(x)[1],
  };
}
function carShell(b, spec, colour) {
  const DARK = shade(colour, .62), UNDER = shade(colour, .40), GLASS = '#1e262d', TRIM = shade(colour, .80);
  const st = spec.body, R = st.map(ringOf);
  const inCabin = x => spec.glass.some(([a, c]) => x > a && x < c);
  const isGlass = (x0, x1) => {
    const m = (x0 + x1) / 2;
    for (const [a, c] of spec.pillars) if (m > a && m < c) return false;
    return inCabin(m);
  };
  const out = (a, c, d, e, C, mat, ref) => {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = e[0] - a[0], vy = e[1] - a[1], vz = e[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const cx = (a[0] + c[0] + d[0] + e[0]) / 4 - ref[0], cy = (a[1] + c[1] + d[1] + e[1]) / 4 - ref[1], cz = (a[2] + c[2] + d[2] + e[2]) / 4 - ref[2];
    if (nx * cx + ny * cy + nz * cz < 0) b.quad(mat, e, d, c, a, C); else b.quad(mat, a, c, d, e, C);
  };
  for (let i = 0; i < st.length - 1; i++) {
    const A = R[i], B = R[i + 1], mid = [(st[i][0] + st[i + 1][0]) / 2, (st[i][1] + st[i + 1][5]) / 2, 0];
    const gl = isGlass(st[i][0], st[i + 1][0]);
    /* the windscreen and rear screen are the "roof" strip wherever the roofline is raked */
    const rake = Math.abs(st[i + 1][5] - st[i][5]) > .05 && inCabin((st[i][0] + st[i + 1][0]) / 2);
    for (let k = 0; k < 8; k++) {
      const j = (k + 1) % 8, kind = SEG_C[k];
      let C = colour, mat = 'plain';
      if (kind === 0) C = DARK; else if (kind === 4) C = UNDER;
      else if (kind === 2) { C = gl ? GLASS : colour; if (gl) mat = 'glass'; }
      else if (k === 3 && rake) { C = GLASS; mat = 'glass'; }
      out(A[k], A[j], B[j], B[k], C, mat, mid);
    }
  }
  /* the two ends: painted bodywork, bumper dark along the bottom */
  const cap = (ring, x, dir) => {
    const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length, cz = 0;
    const c = [x, cy, cz];
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k], d = ring[(k + 1) % ring.length];
      const my = (a[1] + d[1]) / 2;
      const C = my < cy - .04 ? TRIM : colour;
      const ux = a[0] - c[0], uy = a[1] - c[1], uz = a[2] - c[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * dir < 0) b.tri('plain', c, d, a, C); else b.tri('plain', c, a, d, C);
    }
  };
  cap(R[0], st[0][0] - .002, -1);
  cap(R[R.length - 1], st[st.length - 1][0] + .002, 1);
  /* lamps, plates and trim, set into the bodywork rather than hung on it */
  const van = spec.L > 5, S = spec, F = S.lamp.f, Bk = S.lamp.r, SF = surface(st);
  /* a lamp: its outer face is the body surface at that spot, so it can never float */
  const lamp = (x, y, len, tall, deep, C, inset = .012) => {
    const zc = SF.half(x, y) - inset;
    for (const s of [1, -1]) b.box('glow', x, y - tall / 2, s * zc, len, tall, deep, C);
  };
  lamp(F[0], F[1], F[3], F[4], F[5], '#f6efd6');
  lamp(F[0] - .01, F[1] - F[4] * .95, F[3] * .9, F[4] * .3, F[5] * .9, '#e09a34');
  lamp(Bk[0], Bk[1], Bk[3], Bk[4], Bk[5], '#b81d16', .008);
  for (const s of [1, -1]) {
    const M = S.mirror;
    b.box('plain', M[0], M[1], s * (M[2] + M[5] * .55), M[3], M[4], M[5], colour);
    b.box('plain', M[0], M[1] - .02, s * (M[2] + .02), .05, .05, .06, '#2b3033');
    const H1 = S.handle, hz = s * (H1[3] + .012);
    b.box('plain', H1[0], H1[2], hz, .16, .032, .022, '#2b3033');
    if (H1[1] !== null) b.box('plain', H1[1], H1[2], hz, .16, .032, .022, '#2b3033');
  }
  const G = S.grille, P = S.plate;
  b.box('plain', G[0], G[1], 0, .09, G[2], G[3], '#191d20');
  b.box('plain', P[0], P[1], 0, .04, .115, .36, '#e9eae4');
  b.box('plain', Bk[0] - .02, P[1] + (van ? .02 : .03), 0, .04, .115, .36, '#e9eae4');
  /* a thin dark rocker under each door, and the exhaust */
  for (const s of [1, -1]) b.box('plain', van ? 0 : .05, .31, s * (van ? .80 : .72), van ? 4.2 : 3.4, .07, .08, '#1b1f22');
  b.box('plain', Bk[0] + .12, .28, .42, .22, .07, .07, '#8c9298');
}
const kindOf = k => k === true ? 'van' : !k || k === false ? 'sedan' : (CARS[k] ? k : 'sedan');
function carGeos(colour, kind) {
  kind = kindOf(kind);
  const key = colour + '|' + kind;
  if (geoCache.has(key)) return geoCache.get(key);
  const spec = CARS[kind], L = spec.L, W = spec.W;
  const b = new Batch('car'); b.chunked = false;
  carShell(b, spec, colour);
  const body = [...b.m].map(([k, B]) => [B.geo(), MAT[k] || MAT.plain]);
  const wb = new Batch('wheel'); wb.chunked = false;
  wb.rev('plain', 0, 0, [[.245, -.11], [.30, -.105], [.328, -.07], [.33, 0], [.328, .07], [.30, .105], [.245, .11]], 14, '#16191c');
  wb.rev('plain', 0, 0, [[.20, -.062], [.20, .062], [0, .062]], 12, '#b9c0c4');
  wb.cyl('plain', 0, -.068, 0, .20, .012, '#c6ccd0', 12);
  wb.cyl('plain', 0, .056, 0, .062, .012, '#4a5054', 8);
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832; wb.box('plain', Math.cos(a) * .125, .052, Math.sin(a) * .125, .07, .012, .05, '#7d8488'); }
  const wheel = [...wb.m].map(([k, B]) => [B.geo().rotateX(Math.PI / 2), MAT[k] || MAT.plain]);
  const made = { body, wheel, L, W };
  geoCache.set(key, made);
  return made;
}
export function makeCar(colour, kind) {
  const m = carGeos(colour, kind), g = new THREE.Group(); g.name = 'live_car';
  for (const [geo, mat] of m.body) { const o = new THREE.Mesh(geo, mat); o.castShadow = true; o.receiveShadow = true; g.add(o); }
  const wheels = [];
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const hub = new THREE.Group();
    for (const [geo, mat] of m.wheel) { const o = new THREE.Mesh(geo, mat); o.castShadow = true; hub.add(o); }
    hub.position.set(sx * m.L * .32, .33, sz * (m.W / 2 - .02));
    g.add(hub); wheels.push(hub);
  }
  return { g, wheels, L: m.L, W: m.W, kind: kindOf(kind) };
}

/* ---------- traffic ---------- */
const TRAFFIC = LITE ? 5 : 12;
function start(c) { try { step(c, 0, null, false); } catch (e) { } }
/* what is on the road: mostly small cars, a few vans and hatches, in the usual Melbourne colours */
const ROSTER = ['sedan', 'hatch', 'sedan', 'van', 'hatch', 'sedan', 'sedan', 'hatch', 'van', 'sedan', 'hatch', 'sedan'];
function addCar(path, d) {
  const colour = COLOURS[(cars.length * 3) % COLOURS.length], kind = ROSTER[cars.length % ROSTER.length];
  const car = makeCar(colour, kind);
  const van = kind === 'van';
  car.d = d; car.v = 7; car.travel = 0;
  car.spec = { accel: 4.2, brake: 6, top: van ? 15 : 17.5, wheelbase: van ? 3.1 : 2.6, wheelRadius: .33 };
  car.path = path; car.colour = colour; car.kind = kind; car.van = van; car.driver = true;
  scene.add(car.g);
  start(car);
  cars.push(car);
  return car;
}

export function buildCars(world) {
  if (built) return;
  scene = world.scene; built = true;
  const paths = ((world.vehicles && world.vehicles.paths) || []).filter(p => p && p.L && p.L > 90);
  /* one car on every street before any street gets a second */
  for (let slot = 0; cars.length < TRAFFIC && slot < 6; slot++) {
    let added = false;
    for (const p of paths) {
      if (cars.length >= TRAFFIC) break;
      const n = Math.max(1, Math.round(p.L / 260));
      if (slot >= n) continue;
      added = true;
      addCar(p, (p.L / n) * slot + 20);
    }
    if (!added) break;
  }
  return cars;
}

/* what is close enough to steal: a moving car first, then one parked on a kerb */
export function nearestStealable(P) {
  if (me || anim) return null;
  let best = null;
  for (const c of cars) {
    const d = Math.hypot(c.g.position.x - P.x, c.g.position.z - P.z);
    if (d < 4.2 && Math.abs(c.g.position.y - P.y) < 2.4 && (!best || d < best.dist)) best = { kind: 'moving', car: c, dist: d, x: c.g.position.x, z: c.g.position.z };
  }
  for (const p of PARKED) {
    const d = Math.hypot(p.x - P.x, p.z - P.z);
    if (d < 3.4 && !p.taken && Math.abs(p.y - P.y) < 2.4 && p.row && (!best || d < best.dist)) best = { kind: 'parked', place: p, dist: d, x: p.x, z: p.z };
  }
  for (const c of liveParked) {
    const d = Math.hypot(c.x - P.x, c.z - P.z);
    if (d < 3.4 && (!best || d < best.dist)) best = { kind: 'live', car: c, dist: d, x: c.x, z: c.z };
  }
  return best;
}
export function hintFor(t) {
  if (!t) return null;
  if (t.kind === 'moving') return 'STEAL — pull the driver out';
  if (t.kind === 'live') return 'STEAL — get back in this car';
  return 'STEAL — break into this ' + (t.place && t.place.van ? 'van' : 'car');
}

/* the driver who gets pulled out: a small figure that walks off, then fades */
function spook(x, y, z, heading) {
  const b = new Batch('driver'); b.chunked = false;
  const SHIRT = '#b8423a';
  b.box('plain', 0, .42, 0, .26, .84, .26, '#2c3138');
  b.box('plain', 0, 1.06, 0, .34, .5, .28, SHIRT);
  b.box('skin', 0, 1.42, 0, .24, .24, .24, '#d8a077');
  const g = new THREE.Group(); g.name = 'ejected_driver';
  for (const [k, B] of b.m) { const o = new THREE.Mesh(B.geo(), MAT[k] || MAT.plain); o.castShadow = true; g.add(o); }
  g.position.set(x, y, z); g.rotation.y = heading;
  scene.add(g);
  return { g, t: 0, dir: heading + Math.PI / 2 + (Math.random() - .5) };
}

/* ---------- doing it ---------- */
export function steal(world, t, P) {
  if (me || anim || !t) return false;
  if (t.kind === 'moving') {
    const c = t.car;
    c.v = 0; c.stopped = true;
    const p = c.g.position, sn = Math.sin(c.heading), cs = Math.cos(c.heading);
    const fig = spook(p.x - sn * 1.25, p.y, p.z + cs * 1.25, -c.heading);   // out through the driver's door
    anim = { t: 0, dur: 1.5, kind: 'carjack', car: c, fig, said: 'Dragging the driver out…' };
    charge(1, 'Someone saw that.');
  } else {
    const place = t.kind === 'parked' ? t.place : t.car;
    anim = { t: 0, dur: 1.1, kind: 'breakin', place, said: 'Window out, wires crossed…' };
    try { if (nearestCopDist(world.player) < 30) charge(1, 'The alarm went off.'); } catch (e) { }
  }
  blink(60);
  toast(anim.said, 1400);
  return true;
}

/* hide the kerbside copy: an instanced car has a row and an index we can scale to nothing */
function vanish(place) {
  const row = place.row;
  if (!row) return;
  const m = new THREE.Matrix4().makeScale(0, 0, 0).setPosition(row[0], row[1], row[2]);
  const all = row.ims || (row.im ? [[row.im, row.at]] : []);
  for (const [im, at] of all) {
    try { im.setMatrixAt(at, m); im.instanceMatrix.needsUpdate = true; } catch (e) { console.error(e); }
  }
}

function mountCar(colour, kind, x, z, heading, P) {
  const car = makeCar(colour, kind), van = car.kind === 'van';
  car.colour = colour; car.kind = car.kind; car.van = van; car.x = x; car.z = z; car.y = th(x, z); car.heading = heading;
  car.v = 0; car.steer = 0; car.travel = 0; car.spec = { accel: 4.2, brake: 6, top: van ? 15 : 17.5, wheelbase: van ? 3.1 : 2.6, wheelRadius: .33 };
  car.g.position.set(x, car.y + KH, z); car.g.rotation.y = -heading;
  scene.add(car.g);
  me = car;
  if (P) { P.x = x; P.z = z; P.y = car.y; P.yaw = heading + Math.PI / 2; P.vx = P.vz = 0; P.u = 0; }
  sfx('carDoor'); sfx('carStart', { at: .18 });
  toast('In the ' + (van ? 'van' : 'car') + '. Forward to go, the button to get out.', 3000);
  return car;
}

/* one frame of the animation that plays before you get in */
function tickAnim(dt, P) {
  if (!anim) return;
  anim.t += dt;
  if (anim.fig) {
    const f = anim.fig, k = Math.min(1, anim.t / .9);
    f.g.position.x += Math.cos(f.dir) * 2.2 * dt;
    f.g.position.z += Math.sin(f.dir) * 2.2 * dt;
    f.g.position.y = th(f.g.position.x, f.g.position.z);
    f.g.rotation.y = -f.dir;
    f.g.visible = k < .98;
  }
  if (anim.t < anim.dur) return;
  const a = anim; anim = null;
  if (a.fig) { try { scene.remove(a.fig.g); } catch (e) { } }
  if (a.kind === 'carjack') {
    const c = a.car, i = cars.indexOf(c);
    if (i >= 0) cars.splice(i, 1);
    respawn.push({ path: c.path, at: clock + 45 });
    const p = c.g.position;
    try { scene.remove(c.g); } catch (e) { }
    mountCar(c.colour, c.kind, p.x, p.z, c.heading, P);
  } else {
    const pl = a.place;
    if (pl.taken || !pl) return;
    if (pl.car) {                     // one you left somewhere: just get back in
      const i = liveParked.indexOf(pl);
      if (i >= 0) liveParked.splice(i, 1);
      me = pl.car;
      if (P) { P.x = me.x; P.z = me.z; P.y = me.y; P.yaw = me.heading + Math.PI / 2; P.vx = P.vz = 0; P.u = 0; }
      toast('Back in.', 1200);
      return;
    } else { if (pl.row) vanish(pl); try { phys.kill(pl.edges); } catch (e) { } pl.taken = true; mountCar(pl.colour || COLOURS[0], pl.van ? 'van' : 'sedan', pl.x, pl.z, pl.rot || 0, P); }
  }
}

/* ---------- driving ---------- */
export function driveCar(world, P, K, dt) {
  if (!me) return;
  const spec = me.spec, fwd = K.u ? 1 : 0, back = K.d ? 1 : 0, turn = (K.r ? 1 : 0) - (K.l ? 1 : 0);
  me.v += (fwd ? spec.accel : back ? -spec.brake : 0) * dt;
  if (!fwd && !back) me.v *= Math.max(0, 1 - .8 * dt);
  me.v = Math.max(-4, Math.min(spec.top, me.v));
  const grip = Math.min(1, Math.abs(me.v) / 3);
  me.steer += (turn * .5 - me.steer) * Math.min(1, dt * 8);
  me.heading += turn * grip * 1.25 * dt * Math.sign(me.v || 1);
  const nxp = me.x + Math.cos(me.heading) * me.v * dt, nzp = me.z + Math.sin(me.heading) * me.v * dt;
  /* the walker's yaw is heading + PI/2 (the model faces +x, see ride.js) */
  P.x = nxp; P.z = nzp; P.y = me.y; P.u = 0; P.yaw = me.heading + Math.PI / 2;
  const ox = P.x, oz = P.z;
  phys.resolve(P, RAD, P.y);
  try { world.metro.collide(P, RAD); } catch (e) { }
  try { world.vehicles.collide(P, RAD); } catch (e) { }
  if (Math.hypot(P.x - ox, P.z - oz) > .05) { me.v *= .2; }
  const g = th(P.x, P.z);
  if (Math.abs(g - me.y) < 1.1) me.y = g;
  me.x = P.x; me.z = P.z;
  P.y = me.y;
  me.travel += Math.abs(me.v) * dt;
  me.g.position.set(me.x, me.y + KH, me.z);
  me.g.rotation.set(0, -me.heading, 0);
  for (const w of me.wheels) w.rotation.z = -me.travel / spec.wheelRadius;
  /* the engine note follows the road speed; a bump into a wall drops it away for a moment */
  engine(Math.min(1, Math.abs(me.v) / Math.max(1, spec.top)));
  P.run = 0; P.vx = Math.cos(me.heading) * me.v; P.vz = Math.sin(me.heading) * me.v;
}
export function exitCar(P) {
  if (!me) return false;
  const c = me;
  liveParked.push({ x: c.x, z: c.z, y: c.y, rot: c.heading, colour: c.colour, van: c.van, car: c });
  me = null;
  /* step out to the driver's side so you are not standing in the middle of it */
  try { P.x = c.x - Math.sin(c.heading) * 1.5; P.z = c.z + Math.cos(c.heading) * 1.5; phys.resolve(P, .38, P.y); } catch (e) { }
  engine(-1); sfx('carDoor');
  toast('You leave the ' + (c.van ? 'van' : 'car') + ' here. The button gets you back in.', 2200);
  return true;
}

/* ---------- every frame: traffic, the animation, and being run over ---------- */
function step(c, dt, P, drive) {
  if (drive && c !== (anim && anim.car)) {
    /* ease up for somebody standing in the road ahead, so a car is not impossible to catch */
    let want = c.spec.top * .62;
    if (P && c.x !== undefined) {
      const ax = P.x - c.x, az = P.z - c.z, ad = Math.hypot(ax, az);
      if (ad < 11 && Math.abs(P.y - c.y) < 2.2) {
        const fwd = (ax * Math.cos(c.heading) + az * Math.sin(c.heading)) / (ad || 1);
        if (fwd > .25) want = ad < 6 ? 1.2 : 4;
      }
    }
    c.v += (want - c.v) * Math.min(1, dt * (want < c.v ? 2.4 : .8));
    c.d += c.v * dt;
    if (c.d > c.path.L) c.d -= c.path.L;
  }
  const a = c.path.at(c.d), b = c.path.at(Math.min(c.path.L - .01, c.d + 1.2));
  const tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1;
  const nx = tz / l, nz = -tx / l;                       // keep left: one side of the centre line
  const x = a[0] + nx * 2.4, z = a[1] + nz * 2.4, y = th(x, z);
  if (c.heading !== undefined) c.travel += Math.abs(c.v) * dt;
  c.heading = Math.atan2(tz, tx); c.x = x; c.z = z; c.y = y;
  c.g.position.set(x, y + KH, z); c.g.rotation.set(0, -c.heading, 0);
  for (const w of c.wheels) w.rotation.z = -(c.travel || 0) / c.spec.wheelRadius;
}

export function updateCars(P, dt) {
  if (!built) return;
  clock += dt;
  tickAnim(dt, P);
  for (const c of cars) {
    if (c === me) continue;
    step(c, dt, P, true);
    /* run over the player */
    if (P && !me && Math.abs(P.y - c.y) < 1.6) {
      const d = Math.hypot(P.x - c.x, P.z - c.z);
      if (d < 1.7 && Math.abs(c.v) > 1.6 && clock - (c.hitAt || -9) > 2.5) { c.hitAt = clock; if (onHit) { try { onHit(14, 'a car'); } catch (e) { } } }
    }
  }
  for (let i = respawn.length - 1; i >= 0; i--) {
    if (clock < respawn[i].at) continue;
    if (cars.length >= TRAFFIC) break;
    addCar(respawn[i].path, 20 + Math.random() * (respawn[i].path.L - 40));
    respawn.splice(i, 1);
  }
  for (const c of liveParked) if (c.car) { c.x = c.car.x; c.z = c.car.z; }
}
export const liveCars = () => liveParked;
export const trafficList = () => cars;
