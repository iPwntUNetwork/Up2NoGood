/* UP2NOGOOD — BURN CITY ADVENTURES
   The game layer: you are a writer in Melbourne. Paint walls for cash and rep, spend the
   cash on paint, food, clothes and gear, own a place to sleep, and catch trains to the
   other side of the map where the walls are still blank.

   Everything is in src/game/:
     state.js   money, health, what you carry, the hud, the menus, the save file
     places.js  shops, paint suppliers, safehouses, train and tram stops
     items.js   cans, textas, weapons and wallets lying around the streets
     tag.js     finding a wall and painting your name on it
   This file joins them up: one button does whatever is nearest. */

import { THREE } from './core.js';
import { S, load, store, money, buildHud, paint, setTarget, toast, closePanel, panelOpen, blink } from './game/state.js';
import { buildPlaces, updatePlaces, nearest, shopPanel, savePanel, propPanel, trainPanel, tramPanel, nearTram, pinsFor, PROPS, PLACES } from './game/places.js';
import { mount, dismount, drive, riding, speedKmh } from './game/ride.js';
import { buildPolice, updatePolice, charge, setBustHook, clearCops, copCount, copList, bustNow } from './game/police.js';
import { PINS } from './minimap.js';
import { buildCars, updateCars, nearestStealable, hintFor as carHint, steal, driveCar, exitCar, drivingCar, carSpeed, setHitHook, liveCars, stealing, trafficList } from './game/cars.js';
import { nearestPerson, holdUp, tickMug, robHint } from './game/mug.js';
import { buildAvatar } from './game/avatar.js';
import { buildStations, updateStations, stations } from './game/stations.js';
import { PARKED } from './props.js';
import { buildItems, updateItems, itemParts } from './game/items.js';
import { buildTags, nearestWall, spray } from './game/tag.js';

let ready = false, w = null, P = null, K = null, world = null;
let target = null, clock = 0, check = 0, runFor = 0, rentAt = 0, lastY = 1e9, failed = false;
let held = null, swingT = 1e9, avatar = null;

/* ---------- a weapon in your hand ---------- */
function swing() {
  if (!S.weapon) return false;
  if (!held) {
    held = new THREE.Group(); held.name = 'held_weapon';
    for (const [geo, mat] of itemParts(S.weapon)) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; held.add(m); }
    held.scale.setScalar(1.5);
    world.scene.add(held);
  }
  swingT = 0;
  return true;
}
function placeHeld(dt) {
  if (!held) return;
  const showing = swingT < .34 && S.weapon;
  held.visible = !!showing;
  if (!showing) return;
  swingT += dt;
  const sn = Math.sin(P.yaw), cs = Math.cos(P.yaw), k = swingT / .34;
  /* out of the right hand, which the body now actually has */
  const reach = .34 + Math.sin(Math.min(1, k) * Math.PI) * .62;
  held.position.set(P.x + sn * reach + cs * .21, P.y + .95 + Math.sin(k * Math.PI) * .22, P.z - cs * reach + sn * .21);
  held.rotation.set(k * 2.6, -P.yaw, .5 - k * 1.4);
}

/* ---------- one button, whatever is nearest ---------- */
function findTarget() {
  const wall = nearestWall(P);
  if (wall) return { kind: 'tag', verb: 'SPRAY', hint: 'SPRAY — this wall (' + wall.w.toFixed(1) + ' m' + (wall.painted ? ', already painted' : ', blank') + ')', wall };
  const n = nearest(P);
  const bike = bikeNear();
  const car = nearestStealable(P);
  const who = nearestPerson(world, P);
  /* the closest of the three wins, then the nearest place if it beats them */
  const cand = [];
  if (bike) cand.push({ kind: 'ride', verb: 'RIDE', hint: 'RIDE — ' + bikeName(bike), bike, dist: Math.hypot(bike.x - P.x, bike.z - P.z) });
  if (car) cand.push({ kind: 'car', verb: 'STEAL', hint: carHint(car), carTarget: car, dist: car.dist });
  if (who) cand.push({ kind: 'person', verb: S.weapon ? 'ROB' : 'SHAKE', hint: robHint(), target: who, dist: who.dist });
  cand.sort((a, b) => a.dist - b.dist);
  if (cand.length && (!n || cand[0].dist < n.dist)) return cand[0];
  if (n) return Object.assign(n, { verb: n.kind === 'shop' || n.kind === 'paint' ? 'SHOP' : n.kind === 'save' ? 'SAVE' : n.kind === 'property' ? 'BUY' : 'RIDE' });
  const tram = nearTram(P);
  if (tram) return { kind: 'tram', place: tram, verb: 'RIDE', hint: 'CATCH A TRAM — ' + tram.name };
  return null;
}

const bikeName = b => ((world.rides && world.rides.spec && world.rides.spec[b.type]) || {}).name || 'Lime';
function bikeNear() {
  if (riding() || !world.rides) return null;
  try { return world.rides.nearest(P.x, P.z, 3.4); } catch (e) { return null; }
}

function act() {
  if (panelOpen()) { closePanel(); return; }
  if (stealing()) return;
  if (drivingCar()) { exitCar(P); setTarget(null); return; }
  if (riding()) { dismount(world, P); setTarget(null); return; }
  const t = target;
  if (!t) {
    if (swing()) return;
    toast('Nothing here. Walls to paint, shops for paint, trains to the suburbs.', 2200);
    return;
  }
  if (t.kind === 'tag') { if (spray(world, t.wall)) { runFor = 0; } return; }
  if (t.kind === 'ride') { if (mount(world, t.bike, P)) setTarget(null); return; }
  if (t.kind === 'car') { if (steal(world, t.carTarget, P)) setTarget(null); return; }
  if (t.kind === 'person') { if (holdUp(world, t.target, P)) setTarget(null); return; }
  if (t.kind === 'shop' || t.kind === 'paint') return shopPanel(t.place);
  if (t.kind === 'save') return savePanel(t.place);
  if (t.kind === 'property') return propPanel(t.place);
  if (t.kind === 'station') return trainPanel(t.place.name);
  if (t.kind === 'tram') return tramPanel(t.place.name);
}

/* ---------- health, rent, getting wasted ---------- */
function hurt(amount, why) {
  S.health = Math.max(0, S.health - amount);
  paint();
  if (S.health <= 0) wasted(why);
}
function wasted(why) {
  if (drivingCar()) exitCar(P);
  if (riding()) dismount(world, P);
  const home = PROPS.find(p => S.props.includes(p.id));
  const spot = home ? home.station : 'Flinders Street';
  const lost = Math.round(S.cash * .1);
  S.cash -= lost; S.health = 55; lastY = 1e9;
  paint();
  toast('You went down — ' + (why || 'too much') + '. Someone took ' + money(lost) + ' off you. Back to ' + spot + '.', 4200);
  try { world.go(spot); } catch (e) { }
}
function rent(dt) {
  if (!S.props.length) return;
  rentAt += dt;
  if (rentAt < 45) return;
  rentAt = 0;
  const sum = PROPS.filter(p => S.props.includes(p.id)).reduce((a, p) => a + p.rent, 0);
  if (!sum) return;
  S.cash += sum; paint();
  toast('Rent came in: ' + money(sum) + ' from your ' + (S.props.length === 1 ? 'place' : 'places') + '.', 2400);
}

/* ---------- start and update ---------- */
export function startGame(world_) {
  world = world_; P = world.player; K = world.keys || {};
  load();
  try {
    buildHud(act);
    buildItems(world.scene);
    buildTags(world);
    buildPlaces(world);
    buildPolice(world.scene);
    buildCars(world);
    avatar = buildAvatar(world.scene);
    buildStations(world);
    updateStations(P, 1);   // any station already in sight gets its board
    setHitHook((n, why) => { hurt(n, why); toast('Hit by ' + why + ' — ' + n + ' health gone.', 2200); });
    pinsFor(PINS);
    /* out of whatever you were in before the cells, or the car would drag you back off the station step */
    setBustHook(() => { if (drivingCar()) exitCar(P); if (riding()) dismount(world, P); });
    paint();
    ready = true;
    toast('Melbourne. Paint walls for cash and rep. Pink poles are paint shops, blue is a train you can catch, green is a place to sleep.', 7000);
  } catch (e) {
    failed = true;
    console.error('game', e);
    try { toast('Game could not start: ' + (e && e.message ? e.message : e), 9000); } catch (_) { }
  }
  addEventListener('keydown', e => {
    const k = (e.key || '').toLowerCase();
    if (k === 'escape') { if (panelOpen()) { closePanel(); e.preventDefault(); } return; }
    if (panelOpen()) return;
    if (k === 'e' || k === 'f' || k === 'enter') { e.preventDefault(); act(); }
  });
  /* a weapon in hand for the rest of the session, once bought or found */
  rentAt = 0;
}

export function updateGame(dt, world_) {
  if (!ready) return;
  if (world_ && world_ !== world) world = world_;
  try {
    P = world.player;
    clock += dt;
    if (panelOpen()) {
      /* keep the player still while a menu is up */
      if (K) { K.u = K.d = K.l = K.r = 0; }
      if (held) held.visible = false;
      updatePlaces(P);
      return;
    }
    if (drivingCar()) driveCar(world, P, K || {}, dt);
    else if (riding()) drive(world, P, K || {}, dt);
    updateItems(P, dt, clock);
    updateCars(P, dt);
    if (avatar) avatar.update(dt, P, drivingCar() ? 'car' : riding() ? 'ride' : Math.hypot(P.vx || 0, P.vz || 0) > .35 ? 'walk' : 'idle');
    tickMug(dt);
    updatePlaces(P);
    placeHeld(dt);
    rent(dt);
    updatePolice(P, dt, world);
    updateStations(P, dt);
    /* a real fall costs a little health; a big jump is a train ride, not a fall */
    const drop = lastY - P.y;
    if (drop > 1.4 && drop < 8 && !P.u) hurt(4, 'a fall');
    lastY = P.y;
    /* running for ages tires you out; food puts it back */
    if (P.run > .82) { runFor += dt; if (runFor > 2.5) hurt(dt * .9, 'exhaustion'); } else runFor = Math.max(0, runFor - dt * 2);
    check -= dt;
    if (check <= 0) {
      check = .18;
      const t = stealing() ? { kind: 'anim', verb: '…', hint: stealing() } : drivingCar() ? { kind: 'offc', verb: 'OUT', hint: 'DRIVING — ' + Math.round(carSpeed()) + ' km/h · USE to get out' } : riding() ? { kind: 'off', verb: 'OFF', hint: 'RIDING — ' + Math.round(speedKmh()) + ' km/h · USE to get off' } : findTarget();
      const sig = t ? t.kind + (t.place ? t.place.name : '') + (t.wall ? t.wall.id : '') + (t.bike ? t.bike.id : '') + (t.kind === 'off' ? Math.round(speedKmh() / 4) : t.kind === 'offc' ? Math.round(carSpeed() / 4) : '') : '';
      const was = target ? target.kind + (target.place ? target.place.name : '') + (target.wall ? target.wall.id : '') : '';
      target = t;
      if (sig !== was) setTarget(t);
    }
  } catch (e) {
    if (!failed) { failed = true; console.error('game update', e); try { toast('Game error: ' + (e && e.message ? e.message : e), 9000); } catch (_) { } }
  }
}

/* handy from the browser console: window.melbourneGame */
if (typeof window !== 'undefined') window.melbourneGame = { state: S, get target() { return target; }, get riding() { return riding(); }, get cops() { return copCount(); }, get copList() { return copList(); }, act, save: () => store(P), places: PLACES, charge, clearCops, bust: bustNow, parked: PARKED, liveParked: liveCars(), get driving() { return drivingCar(); }, get inCar() { return drivingCar(); }, get stealing() { return stealing(); }, get traffic() { return trafficList(); }, get avatar() { return avatar; }, get policeStations() { return stations(); } };
