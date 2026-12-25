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
import { S, load, store, money, buildHud, buildRun, paint, paintSound, setActions, toast, closePanel, panelOpen, blink } from './game/state.js';
import { buildPlaces, updatePlaces, nearby, nearest, shopPanel, savePanel, propPanel, trainPanel, tramPanel, nearTram, pinsFor, PROPS, PLACES } from './game/places.js';
import { mount, dismount, drive, riding, rideInfo, speedKmh } from './game/ride.js';
import { buildPolice, updatePolice, charge, setBustHook, setHurtHook, clearCops, copCount, copList, bustNow, nearestCop, hitCop } from './game/police.js';
import { stride } from './game/run.js';
import { roll } from './game/kin.js';
import { sfx, unlock, engine, muted, toggleMute, configure, siren } from './audio.js';
import { LITE } from './quality.js';
import { PINS } from './minimap.js';
import { buildCars, updateCars, nearestStealable, hintFor as carHint, steal, driveCar, exitCar, drivingCar, carSpeed, setHitHook, liveCars, stealing, trafficList } from './game/cars.js';
import { nearestPerson, holdUp, tickMug, robHint } from './game/mug.js';
import { buildAvatar } from './game/avatar.js';
import { buildStations, updateStations, stations } from './game/stations.js';
import { PARKED } from './props.js';
import { buildItems, updateItems, itemParts } from './game/items.js';
import { buildTags, nearestWall, spray } from './game/tag.js';

let ready = false, w = null, P = null, K = null, world = null;
let target = null, clock = 0, check = 0, runFor = 0, rentAt = 0, lastY = 1e9, failed = false, lastSig = '';
let stuckFor = 0, wasX = 0, wasZ = 0, shiftBound = false, stepTo = 0, stepX = 0, stepZ = 0, stepL = false, ambT = 0;
let held = null, swingT = 1e9, avatar = null;

/* ---------- swinging: a weapon if you have one, a fist either way ---------- */
function punch() { if (avatar) avatar.punch(); sfx('punch'); }

/* ---------- a weapon in your hand ---------- */
function swing() {
  if (!S.weapon) return false;
  sfx('swing');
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

/* ---------- what you can do here ----------
   Every action gets its own button. The nearest is the big one at the bottom; anything else in
   reach stacks above it, so a blank wall and somebody's back are two different taps instead of
   one button guessing which you meant. */
const PLACE_VERB = { shop: 'SHOP', paint: 'PAINT', save: 'SAVE', property: 'BUY', station: 'TRAIN' };

function findActions() {
  if (stealing()) return [{ id: 'anim', verb: '…', hint: stealing(), dist: 0, run() { } }];
  if (drivingCar()) return [{ id: 'out', verb: 'GET OUT', hint: 'DRIVING — ' + Math.round(carSpeed()) + ' km/h · tap to get out', dist: 0,
    run() { exitCar(P); refreshActions(); } }];
  if (riding()) return [{ id: 'off', verb: 'GET OFF', hint: 'RIDING — ' + Math.round(speedKmh()) + ' km/h · tap to get off', dist: 0,
    run() { dismount(world, P); refreshActions(); } }];

  const out = [];
  /* an officer in your face outranks the scenery, so the punch is the big button: they swing
     back, and the force notices every time you land one */
  const cop = nearestCop(P, 2.6);
  if (cop) out.push({ id: 'cop:' + cop.id, key: 'A', verb: S.weapon ? 'ATTACK' : 'PUNCH',
    hint: (S.weapon ? 'ATTACK' : 'PUNCH') + ' — a police officer (' + Math.max(1, cop.hp) + ' to put them down, and they swing back)',
    dist: Math.hypot(cop.x - P.x, cop.z - P.z),
    run() { swing(); punch(); if (hitCop(P, S.weapon ? 2 : 1, cop.id)) refreshActions(); } });
  const wall = nearestWall(P);
  if (wall) out.push({ id: 'spray:' + wall.id, key: 'S', verb: 'SPRAY', hint: 'SPRAY — this wall (' + wall.w.toFixed(1) + ' m' + (wall.painted ? ', already painted' : ', blank') + ')',
    dist: wall.d || 0, run() { if (spray(world, wall)) { runFor = 0; refreshActions(); } } });
  const bike = bikeNear();
  if (bike) out.push({ id: 'ride:' + bike.id, verb: 'RIDE', hint: 'RIDE — ' + bikeName(bike),
    dist: Math.hypot(bike.x - P.x, bike.z - P.z), run() { if (mount(world, bike, P)) refreshActions(); } });
  const car = nearestStealable(P);
  if (car) out.push({ id: 'steal', verb: 'STEAL', hint: carHint(car), dist: car.dist,
    run() { if (steal(world, car, P)) refreshActions(); } });
  const who = nearestPerson(world, P);
  if (who) out.push({ id: 'rob', key: 'R', verb: S.weapon ? 'ROB' : 'SHAKE', hint: robHint(), dist: who.dist,
    run() { if (holdUp(world, who, P)) refreshActions(); } });
  for (const n of nearby(P)) out.push({ id: 'at:' + n.kind + ':' + (n.place.name || '') + ':' + Math.round(n.place.x), verb: PLACE_VERB[n.kind] || 'USE', hint: n.hint, dist: n.dist,
    run() { if (n.kind === 'shop' || n.kind === 'paint') shopPanel(n.place); else if (n.kind === 'save') savePanel(n.place); else if (n.kind === 'property') propPanel(n.place); else if (n.kind === 'station') trainPanel(n.place.name); } });
  const tram = nearTram(P);
  if (tram) out.push({ id: 'tram:' + tram.name, verb: 'TRAM', hint: 'CATCH A TRAM — ' + tram.name,
    dist: Math.hypot(tram.x - P.x, tram.z - P.z), run() { tramPanel(tram.name); } });
  /* a swing is always possible, so it is always a button — it just sinks to the bottom */
  out.push({ id: 'attack', key: 'A', verb: S.weapon ? 'ATTACK' : 'SWING', hint: S.weapon ? 'ATTACK — swing the ' + S.weapon : 'SWING — throw a fist',
    dist: 60, run() { swing(); punch(); refreshActions(); } });
  /* nearest first, but an officer swinging at you outranks the scenery: a cop in reach is the
     big button, and everything else stacks above it */
  const top = a => (a.id.startsWith('cop:') ? 0 : 1);
  out.sort((a, b) => top(a) - top(b) || a.dist - b.dist);
  return out.slice(0, 5);
}

const bikeName = b => ((world.rides && world.rides.spec && world.rides.spec[b.type]) || {}).name || 'Lime';
function bikeNear() {
  if (riding() || !world.rides) return null;
  try { return world.rides.nearest(P.x, P.z, 3.4); } catch (e) { return null; }
}

const findTarget = () => findActions()[0] || null;

/* the big button: whatever is nearest, or a swing if there is nothing at all */
function act() {
  if (panelOpen()) { closePanel(); return; }
  if (stealing()) return;
  const a = findActions()[0];
  if (!a) {
    if (swing()) return;
    toast('Nothing here. Walls to paint, shops for paint, trains to the suburbs.', 2200);
    return;
  }
  a.run();
}

/* ---------- the keys that do one thing each ----------
   A attacks: the officer in reach if there is one, otherwise a fist into the air. S sprays the wall
   you are standing at. R robs whoever is closest, or rolls out of the way when there is nobody. */
function attackNow() {
  if (drivingCar() || riding()) return;
  const cop = nearestCop(P, 2.6);
  swing(); punch();
  if (cop) hitCop(P, S.weapon ? 2 : 1, cop.id);
  refreshActions();
}
function sprayNow() {
  if (drivingCar() || riding()) return;
  const wall = nearestWall(P);
  if (spray(world, wall)) { runFor = 0; refreshActions(); }
}
function robOrRoll() {
  if (drivingCar() || riding()) return;
  const who = nearestPerson(world, P);
  if (who && holdUp(world, who, P)) { refreshActions(); return; }
  if (roll(P)) { sfx('step2', { vol: .5 }); refreshActions(); return; }
  toast(P.up ? 'Not in the air.' : 'Nowhere to roll.', 1400);
}

/* a signature per action list, so the buttons are only rebuilt when something has really changed */
const actionSig = list => list.map(a => a.id + (a.id === 'off' ? Math.round(speedKmh() / 4) : a.id === 'out' ? Math.round(carSpeed() / 4) : '')).join('|');

/* re-read the surroundings straight away, e.g. after getting on a bike */
function refreshActions() {
  const list = findActions();
  target = list[0] || null;
  lastSig = actionSig(list);
  setActions(list);
}

/* ---------- health, rent, getting wasted ---------- */
function hurt(amount, why) {
  S.health = Math.max(0, S.health - amount);
  if (amount >= 1) sfx('hurt', { gap: .25 });
  paint();
  if (S.health <= 0) wasted(why);
}
function wasted(why) {
  sfx('wasted', { gap: 2 });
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
  S.cash += sum; paint(); sfx('cash', { vol: .8 });
  toast('Rent came in: ' + money(sum) + ' from your ' + (S.props.length === 1 ? 'place' : 'places') + '.', 2400);
}

/* ---------- start and update ---------- */
export function startGame(world_) {
  world = world_; P = world.player; K = world.keys || {};
  load();
  try {
    configure({ voices: LITE ? 14 : 26 });
    if (S.wanted) siren(true);      // a save with the force on you keeps its sirens
    buildHud(act);
    buildRun(K);
    if (!shiftBound) {
      shiftBound = true;
      const isShift = e => e.key === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight';
      addEventListener('keydown', e => { if (isShift(e) && !e.ctrlKey && !e.metaKey && !e.altKey) K.sh = 1; });
      addEventListener('keyup', e => { if (isShift(e)) K.sh = 0; });
    }
    buildItems(world.scene);
    buildTags(world);
    buildPlaces(world);
    buildPolice(world.scene);
    buildCars(world);
    avatar = buildAvatar(world.scene);
    buildStations(world);
    updateStations(P, 1);   // any station already in sight gets its board
    setHitHook((n, why) => { sfx('crash'); hurt(n, why); toast('Hit by ' + why + ' — ' + n + ' health gone.', 2200); });
    pinsFor(PINS);
    /* out of whatever you were in before the cells, or the car would drag you back off the station step */
    setBustHook(() => { if (drivingCar()) exitCar(P); if (riding()) dismount(world, P); });
    setHurtHook((n, why) => hurt(n, why));
    paint();
    ready = true;
    toast('Melbourne. Paint walls for cash and rep. Pink poles are paint shops, blue is a train you can catch, green is a place to sleep. Keys: move with the arrows or W (forward), D (right), Q (left), X (back). E does whatever is nearest, Space jumps, C crouches, A attacks, S sprays, R robs or rolls.', 9000);
  } catch (e) {
    failed = true;
    console.error('game', e);
    try { toast('Game could not start: ' + (e && e.message ? e.message : e), 9000); } catch (_) { }
  }
  addEventListener('keydown', e => {
    const k = (e.key || '').toLowerCase(), busy = drivingCar() || riding();
    if (k === 'escape') { if (panelOpen()) { closePanel(); e.preventDefault(); } return; }
    if (panelOpen()) return;
    if (k === 'e' || k === 'f' || k === 'enter') { e.preventDefault(); act(); return; }
    /* jump and crouch are held keys, read by the walk itself */
    if (k === ' ') { e.preventDefault(); if (!busy) K.j = 1; return; }
    if (k === 'c') { e.preventDefault(); if (!busy) K.c = 1; return; }
    if (k === 'a') { e.preventDefault(); if (!e.repeat) attackNow(); return; }
    if (k === 's') { e.preventDefault(); if (!e.repeat) sprayNow(); return; }
    if (k === 'r') { e.preventDefault(); if (!e.repeat) robOrRoll(); return; }
    if (k === 'm') {
      e.preventDefault();
      if (!unlock()) { toast('This browser will not give the game a voice.', 2800); return; }
      toggleMute(); paintSound(); sfx('ui'); return;
    }
    if (/^[1-9]$/.test(k)) { const a = findActions()[+k - 1]; if (a) { e.preventDefault(); a.run(); } }
  });
  addEventListener('keyup', e => {
    const k = (e.key || '').toLowerCase();
    if (k === ' ') K.j = 0;
    else if (k === 'c') K.c = 0;
  });
  /* letting go of the keyboard entirely must not leave him crouched or holding a jump */
  addEventListener('blur', () => { if (K) { K.j = 0; K.c = 0; } });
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
    if (avatar) {
      const r = riding() ? rideInfo() : null;
      avatar.update(dt, P, drivingCar() ? 'car' : r ? 'ride' : Math.hypot(P.vx || 0, P.vz || 0) > .35 ? 'walk' : 'idle',
        r ? { spec: r.spec, lean: r.lean || 0 } : null);
    }
    tickMug(dt);
    updatePlaces(P);
    placeHeld(dt);
    rent(dt);
    updatePolice(P, dt, world);
    updateStations(P, dt);
    /* a real fall costs a little health; a big jump is a train ride, not a fall */
    const drop = lastY - P.y;
    if (drop > .8 && drop < 8 && !P.u) sfx('land', { vol: .5 + Math.min(1, drop / 4) * .6, gap: .2 });
    if (drop > 1.4 && drop < 8 && !P.u) hurt(4, 'a fall');
    lastY = P.y;
    /* running for ages tires you out; food puts it back */
    if (P.run > .82) { runFor += dt; if (runFor > 2.5) { hurt(dt * .9, 'exhaustion'); sfx('breath', { gap: 1.1 }); } } else runFor = Math.max(0, runFor - dt * 2);
    /* the city makes its own noise: a tram bell when a tram goes past, and the trains at
       Flinders Street. Cheap: a distance check four times a second, and a cap on how often. */
    ambT -= dt;
    if (ambT <= 0) {
      ambT = .35;
      try {
        const V = world.vehicles;
        const near = list => {
          let d = 1e9;
          for (const c of list) {
            if (c.v !== undefined && !(c.v > .8) && !c.move) continue;
            for (const k of c.cars || []) { const o = k.o; if (!o || !o.position) continue; const q = Math.hypot(o.position.x - P.x, o.position.z - P.z); if (q < d) d = q; }
          }
          return d;
        };
        if (V && V.trams) { const d = near(V.trams); if (d < 18) sfx('tramBell', { vol: Math.max(.18, 1 - d / 20), gap: 6 }); }
        if (V && V.trains) { const d = near(V.trains); if (d < 50) sfx('trainPass', { vol: Math.max(.25, 1 - d / 55), gap: 9 }); }
      } catch (e) { }
    }
    /* feet on the pavement: a step every stride, and a longer stride when you are running */
    stepTo += Math.hypot(P.x - stepX, P.z - stepZ); stepX = P.x; stepZ = P.z;
    if (stepTo > 12) stepTo = 0;                       // a train ride or a teleport, not a walk
    if (stepTo > .95 + .75 * (P.run || 0)) {
      stepTo = 0; stepL = !stepL;
      if (!drivingCar() && !riding() && !P.u) sfx(stepL ? 'step' : 'step2', { vol: .5 + .5 * (P.run || 0), gap: .1 });
    }
    /* a lift out of anywhere you should not be: a body standing still inside a building shell for a
       few seconds gets put back on the nearest bit of street it can legitimately stand on */
    if (Math.hypot(P.x - wasX, P.z - wasZ) < .02 && !P.u) stuckFor += dt; else stuckFor = 0;
    wasX = P.x; wasZ = P.z;
    if (stuckFor > 4) {
      stuckFor = 0;
      try {
        if (world.metro && world.metro.inBuilding && world.metro.inBuilding(P.x, P.z)) {
          const q = world.metro.spot && world.metro.spot(P.x, P.z);
          if (q) { P.x = q[0]; P.z = q[1]; P.y = q[2]; P.yaw = q[3]; P.vx = P.vz = 0; lastY = 1e9; toast('You were shut in — back out on the street.', 2600); }
        }
      } catch (e) { }
    }
    check -= dt;
    if (check <= 0) {
      check = .18;
      const list = findActions();
      const sig = actionSig(list);
      target = list[0] || null;
      if (sig !== lastSig) { lastSig = sig; setActions(list); }
    }
  } catch (e) {
    if (!failed) { failed = true; console.error('game update', e); try { toast('Game error: ' + (e && e.message ? e.message : e), 9000); } catch (_) { } }
  }
}

/* handy from the browser console: window.melbourneGame */
if (typeof window !== 'undefined') window.melbourneGame = { state: S, get target() { return target; }, get riding() { return riding(); }, get cops() { return copCount(); }, get copList() { return copList(); }, act, save: () => store(P), places: PLACES, charge, clearCops, bust: bustNow, parked: PARKED, liveParked: liveCars(), get driving() { return drivingCar(); }, get inCar() { return drivingCar(); }, get stealing() { return stealing(); }, get traffic() { return trafficList(); }, get avatar() { return avatar; }, get policeStations() { return stations(); }, get actions() { return findActions(); }, findActions, stride, sfx, engine, get muted() { return muted(); } };
