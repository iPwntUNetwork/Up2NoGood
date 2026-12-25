/* Riding a Lime bike or scooter.
   The engine already has every bike parked in the city with its own id and a live model
   (`world.rides`); this takes one, drives the player with it and puts it back down.
   The player is invisible in this game, so the bike is the thing you see under you.

   Steering follows the walker's convention: yaw grows to the right, forward is
   (sin yaw, -cos yaw), and the bike model's own heading is yaw - PI/2 because the model
   faces +x. */
import { phys, th } from '../core.js';
import { S, toast } from './state.js';
import { sfx } from '../audio.js';

const KH = .13, RAD = .42;
let R = null, st = null;

export const riding = () => !!st;
export const rideInfo = () => st;

function groundAt(x, z, y) {
  const t = th(x, z), g = phys.ground(x, z, y + 1.2);
  /* a bike stays on the street: a deck more than a couple of metres off it is not the ground */
  return isFinite(g) && isFinite(t) && Math.abs(g - t) < 2.5 ? g : t;
}

/* climb on: rec is a record from world.rides.nearest() */
export function mount(world, rec, P) {
  if (st) return false;
  let h = null;
  try { h = world.rides.take(rec.id); } catch (e) { console.error(e); }
  if (!h) { toast('That one is stuck. Try another.', 1800); return false; }
  R = h;
  const spec = world.rides.spec[rec.type] || {};
  st = { x: rec.x, z: rec.z, y: groundAt(rec.x, rec.z, rec.y || th(rec.x, rec.z)), yaw: rec.heading + Math.PI / 2, v: 0, steer: 0, lean: 0, dist: 0, type: rec.type, spec, name: spec.name || 'bike' };
  if (P) { P.x = st.x; P.z = st.z; P.y = st.y; P.yaw = st.yaw; P.vx = P.vz = 0; P.u = 0; }
  sfx(st.type === 'scooter' ? 'scooter' : 'bikeBell');       // a Lime bell, or a scooter waking up
  toast(st.name + ' — forward to go, left and right to steer, the button to get off.', 3200);
  return true;
}

export function dismount(world, P) {
  if (!st) return false;
  const { x, z, yaw } = st;
  const heading = yaw - Math.PI / 2;
  try { R.park(x, z, heading); } catch (e) { console.error(e); }
  R = null; st = null;
  if (P) { P.x = x; P.z = z; P.yaw = yaw; P.vx = P.vz = 0; }
  sfx('park');
  toast('Parked it.', 1400);
  return true;
}

/* one frame of riding: this owns the player's position while it runs */
export function drive(world, P, K, dt) {
  if (!st || !R) return;
  /* something else moved the player a long way — the full-screen map, or a train ride.
     Park the bike where it was and let them walk from wherever they landed. */
  if (Math.hypot(P.x - st.x, P.z - st.z) > 6) {
    try { R.park(st.x, st.z, st.yaw - Math.PI / 2); } catch (e) { }
    R = null; st = null;
    return;
  }
  const spec = R.spec, fwd = K.u ? 1 : 0, back = K.d ? 1 : 0, turn = (K.r ? 1 : 0) - (K.l ? 1 : 0);
  st.v += (fwd ? spec.accel : back ? -spec.brake : 0) * dt;
  if (!fwd && !back) st.v *= Math.max(0, 1 - 1.05 * dt);
  st.v = Math.max(-2.2, Math.min(spec.topSpeed, st.v));
  /* steering bites harder the faster you are going, but not at a crawl */
  const grip = Math.min(1, Math.abs(st.v) / 2.2);
  st.steer += (turn * .62 - st.steer) * Math.min(1, dt * 7);
  st.yaw += turn * grip * 1.5 * dt * Math.sign(st.v || 1);
  const dx = Math.sin(st.yaw) * st.v * dt, dz = -Math.cos(st.yaw) * st.v * dt;
  const nx = st.x + dx, nz = st.z + dz;
  const g = groundAt(nx, nz, st.y);
  if (Math.abs(g - st.y) > 1.1) { st.v *= .3; }                 // a kerb, a step, a wall of ground
  else {
    st.x = nx; st.z = nz; st.y = g;
    /* the same collision the walker uses, with a wider body */
    P.x = st.x; P.z = st.z; P.y = st.y; P.u = 0;
    const ox = P.x, oz = P.z;
    phys.resolve(P, RAD, P.y);
    try { world.metro.collide(P, RAD); } catch (e) { }
    try { world.vehicles && world.vehicles.collide(P, RAD); } catch (e) { }
    if (Math.hypot(P.x - ox, P.z - oz) > .04) st.v *= .35;         // hit something solid
    st.x = P.x; st.z = P.z;
  }
  st.dist += Math.abs(st.v) * dt;
  P.x = st.x; P.z = st.z; P.y = st.y; P.yaw = st.yaw; P.u = 0;
  P.run = 0; P.vx = Math.sin(st.yaw) * st.v; P.vz = -Math.cos(st.yaw) * st.v;
  /* lean into the turn, turn the bars */
  const lean = -st.steer * Math.min(1, Math.abs(st.v) / 3) * .9;
  st.lean = lean;                                   // the rider leans with the bike
  try { R.set(st.x, st.y + KH, st.z, st.yaw - Math.PI / 2, { steer: st.steer, lean, travelled: st.dist }); } catch (e) { console.error(e); }
  /* running out of battery puts you on foot */
  const r = R.ride;
  if (r && r.battery !== undefined) {
    r.battery -= Math.abs(st.v) * dt * .03;
    if (r.battery <= 0) { r.battery = 0; toast('Battery flat. You are walking.', 2400); dismount(world, P); }
  }
}
export const speedKmh = () => st ? Math.abs(st.v) * 3.6 : 0;
