/* Cars.
   Two things live here:
   1. Traffic — cars driving along the tram streets, each with somebody in it.
   2. Stealing them. Walk up to a moving car and you pull the driver out; walk up to a
      parked one and you break in. Either way you end up driving it, and the kerb where it
      was parked is left empty.
   The car physics is the bicycle model from src/game/ride.js with four wheels and more
   weight; the walker's own movement is overwritten every frame while you are in the car. */
import { THREE, Batch, MAT, th, phys } from '../core.js';
import { LITE } from '../quality.js';
import { toast, blink } from './state.js';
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
function carGeos(colour, van) {
  const key = colour + (van ? 'v' : 'c');
  if (geoCache.has(key)) return geoCache.get(key);
  const b = new Batch('car'); b.chunked = false;
  const L = van ? 5.1 : 4.5, W = van ? 2.02 : 1.86;
  const DARK = '#1b1f22', GLASS = '#26303a';
  if (van) {
    b.box('plain', .05, .42, 0, L * .96, 1.6, W, colour);                          // box body
    b.box('plain', L * .34, 1.18, 0, .1, .62, W * .86, GLASS);                     // windscreen
    b.box('glow', L * .49, .72, W * .34, .06, .16, .3, '#fff6d8');                 // headlights
    b.box('glow', L * .49, .72, -W * .34, .06, .16, .3, '#fff6d8');
    b.box('glow', -L * .49, .9, W * .36, .05, .3, .22, '#ff4a3a');                 // tail lights
    b.box('glow', -L * .49, .9, -W * .36, .05, .3, .22, '#ff4a3a');
  } else {
    b.box('plain', .05, .42, 0, L * .96, .62, W, colour);                          // sills / lower body
    b.box('plain', -.12, 1.0, 0, L * .5, .46, W * .94, GLASS);                     // glasshouse
    b.box('plain', -.12, 1.44, 0, L * .46, .1, W * .9, colour);                    // roof
    b.box('plain', .05, .34, 0, L * .9, .18, W * 1.01, DARK);                      // skirt
    b.box('plain', L * .3, .98, 0, L * .3, .1, W * .8, colour);                    // bonnet line
    b.box('glow', L * .47, .74, W * .33, .06, .13, .3, '#fff6d8');
    b.box('glow', L * .47, .74, -W * .33, .06, .13, .3, '#fff6d8');
    b.box('glow', -L * .47, .76, W * .33, .05, .12, .26, '#ff4a3a');
    b.box('glow', -L * .47, .76, -W * .33, .05, .12, .26, '#ff4a3a');
  }
  const body = [...b.m].map(([k, B]) => [B.geo(), MAT[k] || MAT.plain]);
  const wb = new Batch('wheel'); wb.chunked = false;
  wb.cyl('plain', 0, -.11, 0, .33, .22, '#15181b', 10);                                   // tyre
  wb.cyl('plain', 0, -.13, 0, .17, .24, '#8f979c', 8);                                    // hub
  const wheel = [...wb.m].map(([k, B]) => [B.geo().rotateX(Math.PI / 2), MAT[k] || MAT.plain]);
  const made = { body, wheel, L, W };
  geoCache.set(key, made);
  return made;
}
function makeCar(colour, van) {
  const m = carGeos(colour, van), g = new THREE.Group(); g.name = 'live_car';
  for (const [geo, mat] of m.body) { const o = new THREE.Mesh(geo, mat); o.castShadow = true; o.receiveShadow = true; g.add(o); }
  const wheels = [];
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const hub = new THREE.Group();
    for (const [geo, mat] of m.wheel) { const o = new THREE.Mesh(geo, mat); o.castShadow = true; hub.add(o); }
    hub.position.set(sx * m.L * .32, .33, sz * (m.W / 2 - .02));
    g.add(hub); wheels.push(hub);
  }
  return { g, wheels, L: m.L, W: m.W };
}

/* ---------- traffic ---------- */
const TRAFFIC = LITE ? 5 : 12;
function start(c) { try { step(c, 0, null, false); } catch (e) { } }
function addCar(path, d) {
  const colour = COLOURS[(cars.length * 3) % COLOURS.length], van = cars.length % 5 === 4;
  const car = makeCar(colour, van);
  car.d = d; car.v = 7; car.travel = 0;
  car.spec = { accel: 4.2, brake: 6, top: van ? 15 : 17.5, wheelbase: van ? 3.1 : 2.6, wheelRadius: .33 };
  car.path = path; car.colour = colour; car.van = van; car.driver = true;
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

function mountCar(colour, van, x, z, heading, P) {
  const car = makeCar(colour, van);
  car.colour = colour; car.van = van; car.x = x; car.z = z; car.y = th(x, z); car.heading = heading;
  car.v = 0; car.steer = 0; car.travel = 0; car.spec = { accel: 4.2, brake: 6, top: van ? 15 : 17.5, wheelbase: van ? 3.1 : 2.6, wheelRadius: .33 };
  car.g.position.set(x, car.y + KH, z); car.g.rotation.y = -heading;
  scene.add(car.g);
  me = car;
  if (P) { P.x = x; P.z = z; P.y = car.y; P.yaw = heading + Math.PI / 2; P.vx = P.vz = 0; P.u = 0; }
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
    mountCar(c.colour, c.van, p.x, p.z, c.heading, P);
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
    } else { if (pl.row) vanish(pl); try { phys.kill(pl.edges); } catch (e) { } pl.taken = true; mountCar(pl.colour || COLOURS[0], !!pl.van, pl.x, pl.z, pl.rot || 0, P); }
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
  P.run = 0; P.vx = Math.cos(me.heading) * me.v; P.vz = Math.sin(me.heading) * me.v;
}
export function exitCar(P) {
  if (!me) return false;
  const c = me;
  liveParked.push({ x: c.x, z: c.z, y: c.y, rot: c.heading, colour: c.colour, van: c.van, car: c });
  me = null;
  /* step out to the driver's side so you are not standing in the middle of it */
  try { P.x = c.x - Math.sin(c.heading) * 1.5; P.z = c.z + Math.cos(c.heading) * 1.5; phys.resolve(P, .38, P.y); } catch (e) { }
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
