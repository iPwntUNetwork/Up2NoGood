/* Headless test for the game layer (src/game.js and src/game/*.js).
   Bundles just the game, then runs it against a fake world inside jsdom: the hud, the
   action button, spraying a wall, buying a can, catching a train, saving. WebGL is never
   touched, so this runs anywhere. esbuild is a normal dev dependency; jsdom is not, so:
       npm i --no-save jsdom && node tools/game_test.mjs
   Add ?  It prints PASS/FAIL per check and exits 1 if anything failed. */
import { build } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';
import fs from 'fs';
import os from 'os';
import path from 'path';

const out = path.join(os.tmpdir(), 'u2-game-test-bundle.mjs');
const r = await build({ entryPoints: ['src/game.js'], bundle: true, write: false, format: 'esm', target: 'es2020', loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.json': 'json', '.bin': 'binary' }, logLevel: 'error' });
fs.writeFileSync(out, r.outputFiles[0].text);
/* the walk's own two modules, bundled the same way, so the jump and the crouch can be measured */
const mod = async (entry, name) => {
  const b = await build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', target: 'es2020', loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.json': 'json', '.bin': 'binary' } });
  const f = path.join(os.tmpdir(), name); fs.writeFileSync(f, b.outputFiles[0].text);
  return import(f);
};


/* ---------- a browser, of sorts ---------- */
const vc = new VirtualConsole();
vc.on('jsdomError', e => console.log('JSDOM ERR:', e.message, (e.detail && e.detail.stack) || ''));
const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true, virtualConsole: vc });
const win = dom.window;
const put = (k, v) => { try { Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); } catch (e) { } };
put('window', win); put('document', win.document); put('navigator', win.navigator);
put('matchMedia', win.matchMedia ? win.matchMedia.bind(win) : () => ({ matches: false }));
put('HTMLCanvasElement', win.HTMLCanvasElement); put('Element', win.Element); put('HTMLElement', win.HTMLElement); put('Node', win.Node);
put('getComputedStyle', win.getComputedStyle.bind(win)); put('requestAnimationFrame', cb => setTimeout(() => cb(16), 0));
put('localStorage', win.localStorage); put('CustomEvent', win.CustomEvent); put('Event', win.Event);
put('location', win.location); put('devicePixelRatio', 1);
globalThis.self = win;
globalThis.addEventListener = win.addEventListener.bind(win);

/* a 2d context that records nothing but never throws */
const grad = { addColorStop() { } };
const ctx = () => new Proxy({ canvas: { width: 1, height: 1 } }, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => grad;
    if (k === 'measureText') return () => ({ width: 40 });
    if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 });
    return () => grad;
  }, set(t, k, v) { t[k] = v; return true; },
});
win.HTMLCanvasElement.prototype.getContext = function () { if (!this._c) this._c = ctx(); return this._c; };
win.HTMLCanvasElement.prototype.toDataURL = () => 'data:,';

const THREE = await import('three');
const G = await import(out);
const KI = await mod('src/game/kin.js', 'u2-kin-test-bundle.mjs');
const RUN = await mod('src/game/run.js', 'u2-run-test-bundle.mjs');

/* ---------- a world with one wall, three stations and nowhere else ---------- */
const wallGeo = new THREE.BufferGeometry();
wallGeo.setAttribute('position', new THREE.Float32BufferAttribute([31, 0, -88, 37, 0, -88, 37, 3, -88, 31, 3, -88], 3));
wallGeo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
wallGeo.setIndex([0, 1, 2, 0, 2, 3]);
const wall = new THREE.Mesh(wallGeo); wall.visible = false; wall.userData = { id: 'W-test' };
const applied = [], went = [];
const scene = new THREE.Scene();
const P = { x: 31.3, y: 0, z: -86, yaw: 0, u: 0, run: 0, vx: 0, vz: 0 };
const world = {
  scene, camera: new THREE.PerspectiveCamera(), THREE, player: P, keys: { u: 0, d: 0, l: 0, r: 0 },
  metro: { stations: [['Flinders Street', -263, 98, ['Belgrave']], ['Richmond', 1414, 1365, ['Glen Waverley']], ['Brunswick', 1106, -5397, ['Upfield']]], live: new Map(), spot(x, z) { return [x + 3, z + 3, 0, .5]; } },
  graffiti: { surfaces: new Map([['W-test', wall]]), apply(id, img) { applied.push([id, img && img.width]); wall.visible = true; return wall; }, clear() { } },
  go(a, b) { went.push([a, b]); return true; }, quality: {},
  rides: null,
  vehicles: { paths: [{ L: 420, at(d) { return [31, -100 + Math.max(0, Math.min(420, d))]; } }], collide() { }, trains: [] },
  people: { list: [] },
};
const use = () => document.getElementById('u2act').dispatchEvent(new win.Event('pointerdown', { bubbles: true }));
const frames = n => { for (let i = 0; i < n; i++) G.updateGame(.016, world); };
/* one parked Lime bike at 2.4 m, so riding can be tested */
const bike = { id: 'lime-test', type: 'bike', x: 31.3, z: -84, heading: 0, y: 0, state: 'parked', battery: 80 };
world.rides = {
  spec: { bike: { name: 'Lime e-bike', topSpeed: 25 / 3.6, accel: 1.6, brake: 3.4, wheelbase: 1.12, wheelRadius: .335 }, scooter: { name: 'Lime e-scooter', topSpeed: 20 / 3.6, accel: 1.4, brake: 3, wheelbase: .94, wheelRadius: .14 } },
  nearest(x, z, r) { return bike.state === 'parked' && Math.hypot(bike.x - x, bike.z - z) < r ? bike : null; },
  take() {
    if (bike.state !== 'parked') return null;
    bike.state = 'ridden'; bike.sets = 0;
    return {
      ride: bike, spec: world.rides.spec[bike.type],
      set(x, y, z, h, o) { bike.x = x; bike.z = z; bike.heading = h; bike.sets++; bike.lean = o && o.lean; },
      park(x, z, h) { bike.state = 'parked'; bike.x = x; bike.z = z; bike.heading = h; },
    };
  },
  collide() { },
};
const ok = [], bad = [];
const T = (name, fn) => { try { fn(); ok.push(name); } catch (e) { bad.push(name + ': ' + e.message); console.log(e); } };

T('startGame runs', () => G.startGame(world));
T('hud and button exist', () => { if (!document.getElementById('u2act')) throw Error('no button'); if (!document.getElementById('u2hud')) throw Error('no hud'); });
T('cash is on the screen', () => { if (!/\$/.test(document.getElementById('u2hud').textContent)) throw Error('no cash'); });
T('updateGame x40', () => frames(40));
T('prompt finds the wall', () => { const p = document.getElementById('u2prompt'); if (p.hidden) throw Error('prompt hidden'); if (!/SPRAY/.test(p.textContent)) throw Error('prompt says ' + p.textContent); });
T('the button paints the wall', () => { use(); if (!applied.length) throw Error('nothing applied'); if (!wall.visible) throw Error('wall still blank'); if (applied[0][1] < 64) throw Error('canvas too small: ' + applied[0][1]); });
T('running out of paint is handled', () => { for (let i = 0; i < 8; i++) use(); if (!document.getElementById('u2toast').textContent) throw Error('no message'); });

T('a shop opens', () => {
  P.x = -272.2; P.z = -85.7;                      // Centre Place paint shop
  frames(40);
  const p = document.getElementById('u2prompt');
  if (!/PAINT|SHOP/.test(p.textContent)) throw Error('prompt: ' + p.textContent);
  use();
  if (document.getElementById('u2menu').hidden) throw Error('menu did not open');
  if (!document.querySelectorAll('#u2menu .row').length) throw Error('menu has no rows');
});
T('buying a can works', () => {
  const rows = [...document.querySelectorAll('#u2menu .row')];
  const r = rows.find(b => /One can/.test(b.textContent));
  if (!r) throw Error('no can in the list');
  if (r.disabled) throw Error('can row disabled while holding cash');
  r.dispatchEvent(new win.Event('click', { bubbles: true }));
  if (!document.getElementById('u2hud').textContent.includes('can')) throw Error('hud did not update');
});
T('a station lists every station and travels', () => {
  document.querySelector('#u2menu .x').dispatchEvent(new win.Event('click', { bubbles: true }));
  P.x = -240; P.z = 60; frames(40);
  const p = document.getElementById('u2prompt');
  if (!/TRAIN/.test(p.textContent)) throw Error('prompt: ' + p.textContent);
  use();
  const rows = [...document.querySelectorAll('#u2menu .row')];
  if (rows.length < 3) throw Error('only ' + rows.length + ' listed');
  rows[rows.length - 1].dispatchEvent(new win.Event('click', { bubbles: true }));
});
T('a save point writes the save', () => {
  P.x = -254; P.z = 107; frames(40);
  use();
  const r = [...document.querySelectorAll('#u2menu .row')].find(b => /Sleep/.test(b.textContent));
  if (!r) throw Error('no sleep row');
  r.dispatchEvent(new win.Event('click', { bubbles: true }));
  if (!localStorage.getItem('up2nogood-save-v1')) throw Error('nothing saved');
});
T('swinging with nothing around does not throw', () => {
  document.querySelector('#u2menu .x').dispatchEvent(new win.Event('click', { bubbles: true }));
  P.x = 2000; P.z = 2000; frames(40);
  use();
});
T('a menu holds the player still', () => {
  P.x = -272.2; P.z = -85.7; frames(40);
  use();
  world.keys.u = 1; G.updateGame(.016, world);
  if (world.keys.u !== 0) throw Error('movement key still held');
});
/* ---------- riding ---------- */
T('a bike is offered when you stand next to it', () => {
  P.x = 31.3; P.z = -82.5; P.y = 0; document.getElementById('u2menu').hidden = true;
  frames(40);
  const p = document.getElementById('u2prompt');
  if (!/RIDE/.test(p.textContent)) throw Error('prompt: ' + p.textContent);
});
T('the button takes the bike', () => { use(); if (bike.state !== 'ridden') throw Error('bike not taken'); });
T('riding moves the player and the bike', () => {
  const x0 = P.x, z0 = P.z;
  world.keys.u = 1; frames(60); world.keys.u = 0;
  if (Math.hypot(P.x - x0, P.z - z0) < .5) throw Error('player did not move: ' + (P.x - x0).toFixed(2));
  if (!bike.sets) throw Error('bike model never placed');
});
T('steering turns while riding', () => {
  world.keys.u = 1; const y0 = P.yaw; world.keys.r = 1; frames(30); world.keys.r = 0; world.keys.u = 0;
  if (Math.abs(P.yaw - y0) < .02) throw Error('yaw did not change');
});
T('the button gets you off and parks the bike', () => { use(); frames(2); if (bike.state !== 'parked') throw Error('bike still ridden'); });

/* ---------- the police ---------- */
T('pins are on the small map', () => { const p = win.melbourneGame.places.filter(q => q.pin); if (p.length < 20) throw Error('only ' + p.length + ' pins'); });
T('a wanted level shows on the hud', () => {
  win.melbourneGame.charge(2, 'Test');
  if (win.melbourneGame.state.wanted !== 2) throw Error('wanted ' + win.melbourneGame.state.wanted);
  if (!/★/.test(document.getElementById('u2hud').textContent)) throw Error('no stars on the hud');
});
T('officers come looking', () => {
  let n = 0;
  for (let i = 0; i < 600 && !n; i++) { G.updateGame(.05, world); n = win.melbourneGame.cops; }
  if (!n) throw Error('no officer appeared');
});
T('being caught costs cash and clears the heat', () => {
  const before = win.melbourneGame.state.cash;
  win.melbourneGame.charge(3, 'Test');
  const copsBefore = win.melbourneGame.cops;
  if (!copsBefore) throw Error('no officers to do the busting');
  const st = win.melbourneGame;
  st.bust(P, world);
  if (st.state.wanted !== 0) throw Error('wanted not cleared');
  if (st.state.cash >= before) throw Error('no cash taken');
  if (st.cops !== 0) throw Error('officers still about');
});
/* ---------- the officers are people, and you can fight them ---------- */
const copNear = d => {
  const st = win.melbourneGame;
  st.charge(1, 'Test');
  let c = st.copList[0];
  for (let i = 0; i < 400 && !c; i++) { G.updateGame(.05, world); c = st.copList[0]; }
  if (!c) throw Error('no officer turned up');
  c.x = P.x + d; c.z = P.z; c.y = P.y; c.down = 0; c.hp = 3; c.stun = 0;
  frames(1);
  return c;
};
T('an officer is built like a person', () => {
  P.x = 31.3; P.z = -86; P.y = 0; frames(2);
  const c = copNear(2.4);
  const ms = scene.children.filter(o => o.name === 'police' && o.count > 0);
  if (!ms.length) throw Error('no officer is drawn');
  if (!ms[0].geometry.attributes.aP) throw Error('the officers have no jointed rig');
  if (ms[0].count !== 1) throw Error('drew ' + ms[0].count + ' officers for one');
  if (!c.cols || !c.cols.p) throw Error('the officer has no uniform colour');
});
T('the officer gets their own button, and the punch puts them down', () => {
  const st = win.melbourneGame;
  P.x = 31.3; P.z = -86; P.y = 0; st.clearCops(); frames(2);
  const c = copNear(2.4);
  const mine = () => st.copList.find(q => q.id === c.id) || null;
  for (let i = 0; i < 3; i++) {
    const t = mine();
    if (!t) throw Error('the officer went missing on hit ' + i);
    t.x = P.x + 2.4; t.z = P.z; t.y = P.y; t.stun = 9; t.down = 0;
    frames(14);                                  // let the buttons redraw
    const a = st.findActions()[0];
    if (!/^cop:/.test(a.id)) throw Error('the officer is not the big button, it is ' + a.id);
    if (!/PUNCH|ATTACK/i.test(a.verb)) throw Error('the officer action says ' + a.verb);
    const q = document.getElementById('u2act');
    if (!q.textContent.trim().startsWith(a.verb)) throw Error('the big button says ' + q.textContent.trim() + ', not ' + a.verb);
    q.dispatchEvent(new win.Event('pointerdown', { bubbles: true }));
  }
  const t = mine();
  if (!t) throw Error('the officer vanished');
  if (!(t.down > 0)) throw Error('three punches did not put the officer down: hp ' + t.hp + ' down ' + t.down);
  if (!st.state.wanted) throw Error('hitting an officer did not make you wanted');
  frames(20);
  const still = mine();
  if (still && still.down <= 0 && still.hp < 3) throw Error('a knocked down officer stood straight back up');
});
T('an angry officer makes you pay', () => {
  const st = win.melbourneGame;
  P.x = 31.3; P.z = -86; P.y = 0; st.state.health = 100; frames(2);
  const c = copNear(1.6);
  let paid = false;
  for (let i = 0; i < 160 && !paid; i++) { if (!c.down) { c.x = P.x + 1.6; c.z = P.z; c.y = P.y; } frames(1); paid = st.state.health < 100; }
  if (!paid) throw Error('standing next to an angry officer cost nothing');
  st.clearCops(); st.state.wanted = 0; st.state.health = 100; P.x = 31.3; P.z = -86; P.y = 0; frames(2);
});
/* ---------- the run button ---------- */
T('the run button, and shift, make you sprint', () => {
  const b = document.getElementById('u2run');
  if (!b) throw Error('no run button on screen');
  b.dispatchEvent(new win.Event('pointerdown', { bubbles: true }));
  if (world.keys.sh !== 1) throw Error('the run button does not set the run key');
  b.dispatchEvent(new win.Event('pointerup', { bubbles: true }));
  if (world.keys.sh !== 1) throw Error('a quick tap should latch the run on, so one thumb can steer');
  b.dispatchEvent(new win.Event('pointerdown', { bubbles: true }));
  if (world.keys.sh !== 0) throw Error('the second tap did not switch the run off');
  b.dispatchEvent(new win.Event('pointerup', { bubbles: true }));
  if (world.keys.sh !== 0) throw Error('the run came back on by itself');
  if (b.classList.contains('on')) throw Error('the button still looks lit');
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Shift' }));
  if (world.keys.sh !== 1) throw Error('shift does not run');
  win.dispatchEvent(new win.KeyboardEvent('keyup', { key: 'Shift' }));
  if (world.keys.sh !== 0) throw Error('letting go of shift did not stop the run');
  const st = win.melbourneGame, Q = { run: 0 };
  const walk = st.stride({}, Q, .05, 1);
  for (let i = 0; i < 60; i++) st.stride({ sh: 1 }, Q, .05, 1);
  const run = st.stride({ sh: 1 }, Q, .05, 1);
  if (!(run > walk * 1.4)) throw Error('running at ' + run.toFixed(2) + ' is no faster than walking at ' + walk.toFixed(2));
  for (let i = 0; i < 80; i++) st.stride({}, Q, .05, 1);
  if (Q.run > .05) throw Error('still puffed after a rest: ' + Q.run.toFixed(2));
  const back = st.stride({}, Q, .05, 1);
  if (Math.abs(back - walk) > .01) throw Error('the walk home is ' + back.toFixed(2) + ', not ' + walk.toFixed(2));
});
/* ---------- police stations ---------- */
T('there are police stations, and a sign at each', () => {
  const list = win.melbourneGame.policeStations;
  if (list.length < 20) throw Error('only ' + list.length + ' stations');
  P.x = 20; P.z = -20; P.y = 0;
  for (let i = 0; i < 30; i++) G.updateGame(.05, world);
  const st = list.slice().sort((a, b) => Math.hypot(a.x - 20, a.z + 20) - Math.hypot(b.x - 20, b.z + 20))[0];
  if (st.n !== 'Melbourne East') throw Error('nearest to Flinders Lane is ' + st.n);
  const sign = scene.getObjectByName('police_sign:' + st.n);
  if (!sign) throw Error('no sign for ' + st.n);
  const gy = isFinite(st.sy) ? st.sy : st.y;   /* wherever it was actually stood up */
  const box = new THREE.Box3().setFromObject(sign);
  if (box.min.y < gy - .5) throw Error('sign sank into the ground: ' + box.min.y.toFixed(1) + ' vs ' + gy.toFixed(1));
  if (box.max.y > gy + 4) throw Error('sign is in the air: ' + box.max.y.toFixed(1) + ' vs ' + gy.toFixed(1));
  /* the projection: Werribee is ~28 km west, Frankston ~39 km south of the city, Ringwood ~21 km east */
  const at = n => list.find(s => s.n === n);
  if (!(at('Werribee').x < -20000)) throw Error('Werribee is not 20+ km west: ' + at('Werribee').x);
  if (!(at('Frankston').z > 30000)) throw Error('Frankston is not 30+ km south: ' + at('Frankston').z);
  if (!(at('Ringwood').x > 18000)) throw Error('Ringwood is not east: ' + at('Ringwood').x);
  if (!(at('Broadmeadows').z < -12000)) throw Error('Broadmeadows is not north: ' + at('Broadmeadows').z);
  console.log('   ' + list.length + ' police stations on record');
});
T('getting busted puts you outside the nearest police station', () => {
  const st = win.melbourneGame;
  P.x = 20; P.z = -20; P.y = 0;
  const near = st.policeStations.slice().sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
  went.length = 0;
  st.charge(3, 'Test');
  st.bust(P, world);
  if (!went.length) throw Error('nothing moved the player');
  const [gx, gz] = went[went.length - 1];
  if (Math.hypot(gx - near.x, gz - near.z) > .01) throw Error('respawned at ' + gx.toFixed(0) + ',' + gz.toFixed(0) + ' but ' + near.n + ' is at ' + near.x.toFixed(0) + ',' + near.z.toFixed(0));
  const t = document.getElementById('u2toast');
  if (!/Police Station/.test(t.textContent)) throw Error('toast: ' + t.textContent);
  if (!new RegExp(near.n).test(t.textContent)) throw Error('toast does not name ' + near.n + ': ' + t.textContent);
});
T('the station it picks is the nearest one', () => {
  const st = win.melbourneGame;
  const near = st.policeStations.slice().sort((a, b) => Math.hypot(a.x - 1396, a.z + 1636) - Math.hypot(b.x - 1396, b.z + 1636))[0];
  if (near.n !== 'Fitzroy') throw Error('nearest to Fitzroy is ' + near.n);
});

/* ---------- the body ---------- */
T('the player has a body, wearing all of it', () => {
  const A = win.melbourneGame.avatar;
  if (!A) throw Error('no avatar');
  P.x = 31.3; P.z = -86; P.y = 0; frames(2);
  if (!A.root.visible) throw Error('body is hidden while standing still');
  if (A.outfit.length !== 6) throw Error('outfit list: ' + A.outfit.join(', '));
  let meshes = 0; A.root.traverse(o => { if (o.isMesh) meshes++; });
  if (meshes < 10) throw Error('only ' + meshes + ' meshes');
  const box = new THREE.Box3().setFromObject(A.root), size = new THREE.Vector3(); box.getSize(size);
  console.log('   avatar', meshes, 'meshes, height', size.y.toFixed(3), 'm');
  if (size.y < 1.62 || size.y > 1.95) throw Error('height ' + size.y.toFixed(2));
  if (Math.abs(box.min.y - P.y) > .12) throw Error('feet at ' + (box.min.y - P.y).toFixed(2));
});
T('he faces the way he is walking', () => {
  const A = win.melbourneGame.avatar;
  P.yaw = .9; frames(2);
  const want = Math.PI - .9, got = A.root.rotation.y;
  if (Math.abs(Math.atan2(Math.sin(got - want), Math.cos(got - want))) > .01) throw Error('facing ' + got.toFixed(2) + ' wanted ' + want.toFixed(2));
});
T('he is not drawn sitting inside a car', () => {
  const A = win.melbourneGame.avatar;
  const row2 = [-262, 0, 62, 0, 1, 1, 1, '#fff', null];
  row2.ims = [[{ setMatrixAt() { }, instanceMatrix: {} }, 0]];
  win.melbourneGame.parked.push({ x: -262, z: 62, y: 0, rot: 0, van: false, colour: '#b8423a', edges: [], row: row2 });
  if (win.melbourneGame.riding) { use(); frames(8); }
  P.x = -260; P.z = 62; P.y = 0; frames(20);
  use();
  for (let i = 0; i < 30; i++) G.updateGame(.05, world);
  if (!win.melbourneGame.driving) throw Error('not in the car');
  if (A.root.visible) throw Error('the body is still standing in the street');
  use(); frames(8);
  if (!A.root.visible) throw Error('the body did not come back');
});

/* ---------- cars ---------- */
T('traffic is driving around', () => {
  const list = win.melbourneGame.traffic;
  if (!list.length) throw Error('no traffic');
  const z0 = list[0].z;
  for (let i = 0; i < 30; i++) G.updateGame(.05, world);
  if (Math.abs(list[0].z - z0) < .5) throw Error('the car did not move');
});
T('a moving car can be stolen, driver and all', () => {
  win.melbourneGame.state.wanted = 0;
  const c = win.melbourneGame.traffic[0];
  P.x = c.x; P.z = c.z; P.y = c.y || 0; frames(20);
  const p = document.getElementById('u2prompt');
  if (!/STEAL/.test(p.textContent)) throw Error('prompt: ' + p.textContent);
  use();
  if (!win.melbourneGame.stealing) throw Error('no pulling-the-driver-out animation');
  for (let i = 0; i < 40; i++) G.updateGame(.05, world);
  if (!win.melbourneGame.driving) throw Error('not in the car after the animation');
  if (!win.melbourneGame.state.wanted) throw Error('carjacking in the open should be noticed');
});
T('a stolen car drives', () => {
  const x0 = P.x, z0 = P.z, yaw0 = P.yaw;
  world.keys.u = 1; frames(120); world.keys.u = 0;
  if (Math.hypot(P.x - x0, P.z - z0) < 2) throw Error('the car did not move: ' + Math.hypot(P.x - x0, P.z - z0).toFixed(2));
  /* and the camera faces where the car is going, not sideways */
  let e = P.yaw - Math.PI / 2 - Math.atan2(P.z - z0, P.x - x0); e = Math.atan2(Math.sin(e), Math.cos(e));
  if (Math.abs(e) > .35) throw Error('facing ' + P.yaw.toFixed(2) + ' but moving ' + Math.atan2(P.z - z0, P.x - x0).toFixed(2) + ' (error ' + e.toFixed(2) + ')');
  if (Math.abs(P.yaw - yaw0) > 3) throw Error('yaw jumped');
  const p = document.getElementById('u2prompt');
  if (!/DRIVING/.test(p.textContent)) throw Error('prompt: ' + p.textContent);
});
T('you can get out and leave it there', () => {
  use(); frames(4);
  if (win.melbourneGame.driving) throw Error('still driving');
  if (!win.melbourneGame.liveParked.length) throw Error('the car was not left on the street');
});
T('a parked car can be broken into', () => {
  let blanked = 0;
  const row = [-240, 0, 62, 0, 1, 1, 1, '#fff', null];
  row.ims = [[{ setMatrixAt() { blanked++; }, instanceMatrix: {} }, 0]];      // what Inst.build attaches
  win.melbourneGame.parked.push({ x: -240, z: 62, y: 0, rot: 0, van: false, colour: '#c9d0d3', edges: [], row });
  win.melbourneGame.state.wanted = 0;
  P.x = -238; P.z = 63; P.y = 0; frames(20);
  const p = document.getElementById('u2prompt');
  if (!/STEAL/.test(p.textContent)) throw Error('prompt: ' + p.textContent);
  use();
  for (let i = 0; i < 30; i++) G.updateGame(.05, world);
  if (!win.melbourneGame.driving) throw Error('not in the parked car');
  if (!blanked) throw Error('the car left behind on the kerb was not cleared');
  use(); frames(3);
});

/* ---------- people ---------- */
T('you can rob somebody', () => {
  const st = win.melbourneGame;
  if (st.driving) { use(); frames(20); }
  P.x = -120; P.z = 70; P.y = 0; frames(20);
  world.people.list.push({ x: P.x + 1.2, z: P.z, y: 0, vis: 1, v: 1.2, still: 0 });
  st.state.weapon = 'bat'; st.state.cash = 100;
  frames(20);
  const p = document.getElementById('u2prompt');
  if (!/ROB/.test(p.textContent)) throw Error('prompt: ' + p.textContent);
  use();
  if (st.state.cash <= 100) throw Error('no money taken');
  const who = world.people.list[0];
  if (!(who.v > 1.2)) throw Error('they did not run');
});
T('the same person has nothing left', () => {
  const st = win.melbourneGame, before = st.state.cash;
  frames(20); use();
  if (st.state.cash !== before) throw Error('robbed the same person twice');
});

T('patrols walk the beat with no wanted level', () => {
  const st = win.melbourneGame;
  st.state.wanted = 0; st.clearCops();
  let n = 0;
  for (let i = 0; i < 400 && !n; i++) { P.x = 31.3; P.z = -82.5; P.y = 0; G.updateGame(.05, world); n = st.cops; }
  if (!n) throw Error('no patrol appeared');
});
T('a patrol sees you paint and the heat starts', () => {
  const st = win.melbourneGame;
  if (!st.cops) throw Error('no cop to see it');
  st.state.wanted = 0;
  P.x = 31.3; P.z = -86; P.y = 0;
  const c = st.copList[0]; if (!c) throw Error('no cop in the list');
  c.x = P.x + 5; c.z = P.z + 2; c.y = 0;            // put them in eyeline
  st.state.cans = 3;
  frames(20);
  use();                                     // spray the test wall with an officer close by
  if (!st.state.wanted) throw Error('painting in front of a cop did nothing — target=' + (st.target && st.target.kind) + ' toast=' + document.getElementById('u2toast').textContent + ' cans=' + st.state.cans + ' cops=' + st.cops + ' at=' + (st.copList[0] && (st.copList[0].x.toFixed(1) + ',' + st.copList[0].z.toFixed(1))) + ' player=' + P.x.toFixed(1) + ',' + P.z.toFixed(1));
});
/* ---------- one button per action ---------- */
const labels = () => [...document.querySelectorAll('#u2acts .u2x')].map(d => d.textContent.trim());
const tap = label => {
  const d = [...document.querySelectorAll('#u2acts .u2x')].find(q => q.textContent.trim() === label);
  if (!d) throw Error('no ' + label + ' button, only: ' + labels().join(','));
  d.dispatchEvent(new win.Event('pointerdown', { bubbles: true }));
  return d;
};
T('a wall and a bike get a button each', () => {
  const st = win.melbourneGame;
  if (st.riding) { P.x = 31.3; P.z = -86; frames(40); }
  P.x = 31.3; P.z = -86; P.y = 0; bike.state = 'parked'; frames(40);
  if (st.riding) throw Error('still riding');
  const main = document.getElementById('u2act').firstChild.textContent;
  if (!/SPRAY/.test(main)) throw Error('big button says ' + main);
  if (!labels().includes('RIDE')) throw Error('no RIDE button, only: ' + labels().join(','));
  tap('RIDE');
  frames(10);
  if (!st.riding) throw Error('tapping RIDE did not put us on the bike');
  if (!labels().every(l => l !== 'RIDE')) throw Error('the bike button is still there while riding');
});
T('getting off is its own button', () => {
  const st = win.melbourneGame;
  const main = document.getElementById('u2act').firstChild.textContent;
  if (!/OFF/.test(main)) throw Error('big button says ' + main + ' while riding');
  use();
  if (st.riding) throw Error('still riding after the button');
});

T('the body stays on the bike instead of vanishing', () => {
  const st = win.melbourneGame;
  if (st.riding) { use(); frames(10); }
  P.x = 31.3; P.z = -86; P.y = 0; bike.x = 31.3; bike.z = -84; bike.state = 'parked'; frames(40);
  if (!labels().includes('RIDE')) throw Error('no RIDE button, only: ' + labels().join(','));
  tap('RIDE'); frames(20);
  if (!st.riding) throw Error('did not get on');
  if (!st.avatar) throw Error('no avatar object');
  if (!st.avatar.root.visible) throw Error('the character disappeared when you got on the bike');
  const lift = st.avatar.root.position.y - P.y;
  if (lift < .1 || lift > .35) throw Error('the rider sits ' + lift.toFixed(2) + ' m over the road, not on the saddle');
  use(); frames(10);
  if (st.riding) throw Error('still on the bike');
  if (!st.avatar.root.visible) throw Error('the character disappeared when you got off');
});

T('a body stuck inside a building gets let out', () => {
  const st = win.melbourneGame;
  if (st.riding) { use(); frames(10); }
  world.metro.inBuilding = () => true;              // pretend we are in the Flinders Lane shell
  P.x = 18.4; P.z = -25.8; P.y = 0; P.vx = P.vz = 0;
  frames(320);                                      // about five seconds standing still
  const moved = Math.hypot(P.x - 18.4, P.z + 25.8);
  delete world.metro.inBuilding;
  if (moved < 2) throw Error('still shut inside: moved ' + moved.toFixed(2) + ' m');
});

/* ---------- the crowd's clothes tables must cover every look ---------- */
T('every crowd look has clothes', () => {
  const src = fs.readFileSync(new URL('../src/people.js', import.meta.url), 'utf8');
  const cast = src.slice(src.indexOf('export const CAST = ['), src.indexOf('];', src.indexOf('export const CAST = [')));
  const looks = (cast.match(/\bf => \{/g) || []).length;
  const rowCount = name => {
    const k = src.indexOf(name + ' = [');
    let d = 0, n = 0, i = src.indexOf('[', k);
    for (; i < src.length; i++) {
      if (src[i] === '[') { d++; if (d === 2) n++; } else if (src[i] === ']') { d--; if (!d) break; }
    }
    return n;
  };
  if (!looks) throw Error('could not count the looks');
  if (looks < 10) throw Error('only found ' + looks + ' looks — the counter is wrong');
  for (const t of ['TP', 'BT', 'AC']) {
    const n = rowCount(t);
    if (n < looks) throw Error(t + ' has ' + n + ' rows for ' + looks + ' looks — the extra looks crash the crowd build');
  }
});

/* ---------- the keys that do one thing each: space, C, A, S, R ---------- */
const key = (k, up) => win.dispatchEvent(new win.KeyboardEvent(up ? 'keyup' : 'keydown', { key: k, bubbles: true }));
T('space asks for a jump and C asks for a crouch', () => {
  P.x = 31.3; P.z = -86; P.y = 0; frames(2);
  key(' ');
  if (world.keys.j !== 1) throw Error('space did not set the jump key');
  key(' ', true);
  if (world.keys.j !== 0) throw Error('letting go of space did not clear the jump key');
  key('c');
  if (world.keys.c !== 1) throw Error('C did not set the crouch key');
  key('c', true);
  if (world.keys.c !== 0) throw Error('letting go of C did not stand him up');
});
T('A attacks the officer in front of you', () => {
  const st = win.melbourneGame;
  P.x = 31.3; P.z = -86; P.y = 0; st.clearCops(); st.state.wanted = 0; frames(2);
  const c = copNear(2.4);
  const at = () => st.copList.find(q => q.id === c.id) || null;
  const before = at().hp;
  key('a');
  const after = at();
  if (!after) throw Error('the officer vanished');
  if (!(after.hp < before)) throw Error('A did not hurt the officer: hp ' + after.hp);
});
T('S sprays the wall you are standing at', () => {
  const st = win.melbourneGame;
  P.x = 31.3; P.z = -86; P.y = 0; st.state.cans = 3; const before = applied.length; frames(2);
  key('s');
  if (applied.length <= before) throw Error('S painted nothing');
});
T('R robs somebody close, and rolls when there is nobody', () => {
  const st = win.melbourneGame;
  P.x = 31.3; P.z = -86; P.y = 0; frames(2);
  const cash = st.state.cash;
  world.people.list = [{ x: P.x + 1.2, z: P.z, y: P.y, v: 1.2, still: 0, vis: 1 }];
  key('r');
  if (!(st.state.cash > cash)) throw Error('R did not rob the person standing there');
  world.people.list = [];
  P.rollT = 0; P.up = 0; P.u = 0;
  key('r');
  if (!(P.rollT > 0)) throw Error('R did not roll when there was nobody to rob');
});
/* ---------- jumping and crouching, measured ---------- */
T('a jump leaves the ground, peaks about a metre up and lands again', () => {
  const Q = { x: 0, y: 0, z: 0, cr: 0, up: 0, vy: 0, rollT: 0, u: 0 }, KQ = { j: 1, c: 0 }, flat = { ground: () => 0, gu: 0 };
  let top = 0, landed = -1;
  for (let i = 0; i < 240; i++) {
    if (i === 2) KQ.j = 0;                    // a tap, not a held key, so he only jumps once
    KI.stepWalk(Q, KQ, flat, 1 / 60);
    top = Math.max(top, Q.y);
    if (landed < 0 && i > 2 && !Q.up) landed = i;
  }
  if (!(top > .5 && top < 1.8)) throw Error('the hop peaked at ' + top.toFixed(2) + ' m');
  if (landed < 0) throw Error('he never came back down');
  if (Math.abs(Q.y) > 1e-6) throw Error('he landed at y ' + Q.y);
  if (!Q.land) throw Error('the landing was not announced');
});
T('C crouches him down, and crouched he creeps at half pace', () => {
  const Q = { x: 0, y: 0, z: 0, cr: 0, up: 0, vy: 0, rollT: 0, u: 0, run: 0 }, flat = { ground: () => 0, gu: 0 };
  const up = RUN.stride({}, Q, 1, 1);
  for (let i = 0; i < 30; i++) KI.stepWalk(Q, { j: 0, c: 1 }, flat, 1 / 60);
  if (Q.cr < .9) throw Error('holding C only crouched him to ' + Q.cr.toFixed(2));
  if (Q.up) throw Error('he jumped while crouched');
  const down = RUN.stride({}, Q, 1, 1);
  if (!(down < up * .6)) throw Error('crouched he still walks at ' + down.toFixed(2) + ' of ' + up.toFixed(2) + ' m/s');
  for (let i = 0; i < 60; i++) KI.stepWalk(Q, { j: 0, c: 0 }, flat, 1 / 60);
  if (Q.cr !== 0) throw Error('letting go of C left him at ' + Q.cr.toFixed(2));
});
T('a roll throws him forward, and he cannot roll in mid-air', () => {
  const Q = { x: 0, y: 0, z: 0, yaw: 0, cr: 0, up: 0, vy: 0, rollT: 0, u: 0, vx: 0, vz: 0 };
  if (!KI.roll(Q)) throw Error('a roll from standing was refused');
  if (!(Q.rollT > 0)) throw Error('the roll has no time on it');
  if (!(Math.abs(Q.vz) > 2)) throw Error('the roll threw him nowhere: vz ' + Q.vz);
  if (KI.roll({ ...Q, rollT: .2 })) throw Error('he rolled twice at once');
  if (KI.roll({ ...Q, rollT: 0, up: 1 })) throw Error('he rolled in mid-air');
});
/* ---------- sound ----------
   jsdom has no Web Audio, so the game has been silent (and must not have fallen over) all the
   way down here. A fake context counts every node it hands out, which is how the wiring below
   is checked: a sound is not "played" until something makes a noise. */
const stat = { made: 0, started: 0 };
const param = v => ({
  value: v,
  setValueAtTime(x) { return this; },
  linearRampToValueAtTime(x) { return this; },
  exponentialRampToValueAtTime(x) { if (!(x > 0)) throw Error('exponential ramp to ' + x); return this; },
  setTargetAtTime(x) { return this; },
  cancelScheduledValues() { return this; },
});
const node = kind => {
  stat.made++;
  const n = {
    kind, type: 'sine', connect() { return n; }, disconnect() { return n; },
    start() { stat.started++; }, stop() { },
  };
  n.frequency = param(440); n.gain = param(1); n.Q = param(1); n.detune = param(0);
  for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = param(0);
  return n;
};
class FakeAudio {
  constructor() { stat.ctx = this; this.currentTime = 0; this.sampleRate = 48000; this.state = 'running'; this.destination = node('dest'); }
  createGain() { return node('gain'); }
  createOscillator() { return node('osc'); }
  createBufferSource() { return node('buf'); }
  createBiquadFilter() { return node('filter'); }
  createDynamicsCompressor() { return node('comp'); }
  createBuffer(ch, len) { const d = new Float32Array(len); return { getChannelData: () => d, length: len }; }
  resume() { this.state = 'running'; return Promise.resolve(); }
}
const SND = () => win.melbourneSound;
T('the game runs silent until a browser gives it a voice', () => {
  if (!SND()) throw Error('no sound module on the window');
  if (SND().on) throw Error('a context exists before one was offered');
  SND().sfx('punch');                       // no context: nothing to play, nothing to throw
  if (stat.started) throw Error('played something with no audio context');
});
T('every sound in the book makes a noise', () => {
  win.AudioContext = FakeAudio;
  if (!SND().unlock()) throw Error('unlock made no context');
  if (!SND().on) throw Error('context not kept');
  const names = SND().names;
  if (names.length < 25) throw Error('only ' + names.length + ' sounds');
  const quiet = names.filter(n => { const b = stat.started; stat.ctx.currentTime += .6; SND().sfx(n, { gap: 0 }); return stat.started === b; });
  if (quiet.length) throw Error('silent: ' + quiet.join(', '));
});
T('the punch, the swing and the paint are all wired up', () => {
  const before = stat.started;
  P.x = 200; P.z = 200; P.y = 0; frames(16);       // nowhere near a wall: the button offers SWING
  const main = document.getElementById('u2act').firstChild.textContent;
  if (!/SWING|ATTACK/.test(main)) throw Error('big button says ' + main);
  use();
  if (stat.started <= before) throw Error('throwing a fist made no sound');
  const b2 = stat.started;
  P.x = 31.3; P.z = -86; P.y = 0; frames(16);       // back to the test wall
  if (!/SPRAY/.test(document.getElementById('u2act').firstChild.textContent)) throw Error('no spray button at the wall');
  use();
  if (stat.started <= b2) throw Error('painting a wall made no sound');
});
T('the speaker button shuts it up, and remembers', () => {
  const b = document.querySelector('#u2hud .u2snd');
  if (!b) throw Error('no speaker button on the hud');
  b.dispatchEvent(new win.Event('pointerdown', { bubbles: true }));
  if (!SND().muted()) throw Error('still making noise after the speaker was tapped');
  if (win.localStorage.getItem('up2nogood-sound') !== '0') throw Error('the choice was not remembered');
  const quiet = stat.started;
  SND().sfx('punch', { gap: 0 }); SND().sfx('cash', { gap: 0 });
  if (stat.started !== quiet) throw Error('a muted game still played a sound');
  if (!b.classList.contains('off')) throw Error('the button does not look switched off');
  b.dispatchEvent(new win.Event('pointerdown', { bubbles: true }));
  if (SND().muted()) throw Error('the speaker will not switch back on');
  const loud = stat.started;
  SND().sfx('punch', { gap: 0 });
  if (stat.started <= loud) throw Error('no sound after switching back on');
});
T('M on the keyboard is the same switch', () => {
  const was = SND().muted();
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'm', bubbles: true }));
  if (SND().muted() === was) throw Error('M did nothing');
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'm', bubbles: true }));
  if (SND().muted() !== was) throw Error('M does not switch back');
});
T('a suspended context makes no noise, and wakes on the next tap', () => {
  const snd = SND();
  stat.ctx.state = 'suspended';                       // what a browser does until it trusts you
  const before = stat.started;
  snd.sfx('punch', { gap: 0 });
  if (stat.started !== before) throw Error('notes were scheduled into a suspended context');
  snd.unlock();                                       // the next tap
  snd.sfx('punch', { gap: 0 });
  if (stat.started <= before) throw Error('still silent after unlock()');
  if (!snd.state().running) throw Error('the mixer does not think it is running');
});
T('the mixer can say what it is doing', () => {
  const st = SND().state();
  if (!st.on || !st.running) throw Error('not running: ' + JSON.stringify(st));
  if (!(st.played > 5)) throw Error('played only ' + st.played + ' sounds');
  if (st.muted) throw Error('left the game muted');
  if (st.voices < 6) throw Error('voice cap is ' + st.voices);
});
T('the car has an engine, and getting out stops it', () => {
  const snd = SND();
  if (typeof snd.engine !== 'function') throw Error('no engine');
  const made = stat.made;
  snd.engine(.6);
  if (stat.made <= made) throw Error('the engine made no nodes');
  const s = snd.siren;
  s(true); s(false);
});

await new Promise(res => setTimeout(res, 200));
T('travel calls go()', () => { if (!went.length) throw Error('go() never called'); });

console.log('\nPASS ' + ok.length + '\nFAIL ' + bad.length);
for (const b of bad) console.log('  ! ' + b);
try { dom.window.close(); } catch (e) { }
process.exit(bad.length ? 1 : 0);
