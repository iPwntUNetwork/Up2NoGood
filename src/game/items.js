/* Things lying about the streets: spray cans, textas, the odd weapon, the odd wallet.
   They are made from a hash of the 26 m square they sit in, so the same corner always has
   the same thing on it and nothing has to be stored. Walk over one to pick it up. */
import { THREE, Batch, MAT, th, phys } from '../core.js';
import { LITE } from '../quality.js';
import { sfx } from '../audio.js';
import { S, toast, money, paint, blink } from './state.js';

export const CAN_COLOURS = ['#e2452f', '#2b7fd4', '#f0c419', '#3fbf6a', '#b45ce0', '#f2f2f0'];

export const ITEMS = {
  can: { name: 'Spray can', short: 'can', take(n = 1) { S.cans += n; return '+1 can'; } },
  texta: { name: 'Texta', short: 'texta', take(n = 1) { S.textas += n; return '+1 texta'; } },
  cash: { name: 'Wallet', short: 'wallet', take(n) { S.cash += n; return money(n) + ' in the wallet'; } },
  bat: { name: 'Baseball bat', short: 'bat', take() { S.weapon = 'bat'; return 'a baseball bat'; } },
  hammer: { name: 'Hammer', short: 'hammer', take() { S.weapon = 'hammer'; return 'a hammer'; } },
  crowbar: { name: 'Crowbar', short: 'crowbar', take() { S.weapon = 'crowbar'; return 'a crowbar'; } },
};

/* one small model per kind, in the same vertex-coloured batch the city is built from */
const made = {};
export function itemParts(kind) { return model(kind); }
function model(kind) {
  if (made[kind]) return made[kind];
  const b = new Batch('pickup:' + kind); b.chunked = false;
  if (kind === 'can') {
    b.cyl('metal', 0, 0, 0, .055, .21, '#d8dde0', 9);
    b.cyl('gloss', 0, .02, 0, .049, .17, CAN_COLOURS[Math.floor(S.cans) % CAN_COLOURS.length], 9);
    b.box('plain', 0, .225, 0, .035, .03, .035, '#f4f4f2');
  } else if (kind === 'texta') {
    b.cyl('gloss', 0, 0, 0, .026, .15, '#2c3238', 7);
    b.cyl('plain', 0, .15, 0, .022, .035, '#e4e4e0', 7);
    b.box('gloss', .022, .08, 0, .012, .07, .012, '#ffd45e');
  } else if (kind === 'cash') {
    b.box('plain', 0, .03, 0, .16, .06, .1, '#2f7d4a');
    b.box('glow', 0, .062, 0, .07, .008, .04, '#8ff08a');
  } else if (kind === 'bat') {
    b.cyl('wood', 0, 0, 0, .028, .16, '#3a2c22', 7);
    b.cyl('wood', 0, .16, 0, .045, .42, '#c9a56f', 8);
  } else if (kind === 'hammer') {
    b.cyl('wood', 0, 0, 0, .018, .3, '#8a6a42', 6);
    b.box('metal', .05, .3, 0, .16, .05, .05, '#6c747a');
  } else {
    b.box('metal', 0, .04, 0, .04, .3, .04, '#5d666c');
    b.box('metal', .09, .19, 0, .22, .04, .04, '#5d666c');
    b.box('metal', .19, .1, 0, .04, .18, .04, '#5d666c');
  }
  const out = [...b.m].map(([k, B]) => [B.geo(), MAT[k] || MAT.plain]);
  made[kind] = out;
  return out;
}

/* ---------- where they are ---------- */
const CELL = 26, SPAWN = { can: .34, texta: .55, cash: .63, bat: .665, hammer: .69, crowbar: .71 };
const hash = (i, j) => { let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const key = (i, j) => i + ',' + j;
const dead = new Map();          // "i,j" -> when it was taken, so it grows back later
const alive = new Map();         // "i,j" -> the live pickup
const RESPAWN = 8 * 60 * 1000;

function roll(i, j) {
  const a = hash(i, j), b = hash(i + 91, j - 17), c = hash(i - 53, j + 41), d = hash(i + 7, j + 7);
  let kind = null;
  for (const k in SPAWN) if (a < SPAWN[k]) kind = k;
  if (!kind) return null;
  const x = i * CELL + 3 + b * (CELL - 6), z = j * CELL + 3 + c * (CELL - 6), y = th(x, z);
  const g = phys.ground(x, z, y + .7);
  if (Math.abs(g - y) > .55) return null;            // inside a building, on a roof, in the river
  const p = { x, z, u: 0 }; phys.resolve(p, .35, y);
  if (Math.hypot(p.x - x, p.z - z) > .3) return null; // a wall or a pole is in the way
  return { kind, x, z, y, amount: kind === 'cash' ? 10 + Math.round(d * 55) : 0, id: key(i, j) };
}

const group = new THREE.Group(); group.name = 'pickups';
let built = false, last = [1e9, 1e9];

export function buildItems(scene) {
  if (built) return; built = true; scene.add(group);
}

function show(p) {
  const g = new THREE.Group();
  for (const [geo, mat] of model(p.kind)) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  g.position.set(p.x, p.y + .06, p.z); g.userData = { spin: Math.random() * 6.28 };
  group.add(g); p.mesh = g;
  return p;
}
function hide(p) { if (p.mesh) { group.remove(p.mesh); p.mesh = null; } }

/* the squares around the player, kept between 40 m and 110 m away */
function refill(P, force) {
  if (!built) return;
  if (!force && Math.hypot(P.x - last[0], P.z - last[1]) < 9) return;
  last = [P.x, P.z];
  const i0 = Math.floor(P.x / CELL), j0 = Math.floor(P.z / CELL), R = LITE ? 2 : 3, now = Date.now(), want = new Set();
  for (let i = i0 - R; i <= i0 + R; i++) for (let j = j0 - R; j <= j0 + R; j++) {
    if (Math.hypot(i - i0, j - j0) > R + .4) continue;
    const k = key(i, j); want.add(k);
    if (alive.has(k)) continue;
    const took = dead.get(k);
    if (took !== undefined) { if (now - took < RESPAWN) continue; dead.delete(k); }
    const p = roll(i, j); if (p) alive.set(k, show(p));
  }
  for (const [k, p] of alive) if (!want.has(k)) { hide(p); alive.delete(k); }
}

let picked = 0;
export function updateItems(P, dt, t) {
  if (!built) return;
  refill(P);
  for (const [k, p] of alive) {
    const g = p.mesh; if (!g) continue;
    g.rotation.y = (g.userData.spin += dt * 1.1);
    g.position.y = p.y + .07 + Math.sin(t * 2.2 + g.userData.spin) * .035;
    if (S.health <= 0) continue;
    if (Math.hypot(P.x - p.x, P.z - p.z) < 1.7 && Math.abs(P.y - p.y) < 2.2) {
      const it = ITEMS[p.kind], said = it.take(p.amount);
      sfx(p.kind === 'cash' ? 'cash' : 'pickup');
      if (p.kind === 'cash') blink();
      toast(`${it.name} — ${said}`, 1700);
      paint(); dead.set(k, Date.now()); hide(p); alive.delete(k); picked++;
    }
  }
}
export const pickupsNear = (x, z) => [...alive.values()].filter(p => Math.hypot(p.x - x, p.z - z) < 30);
export const taken = () => picked;
