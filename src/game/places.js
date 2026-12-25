/* Everywhere the player can do something: shops, paint suppliers, safehouses and the
   train and tram stops. Shops sit on real shopfronts from the city survey (src/pois.json),
   paint shops sit in the real laneways, so the names on the doors are the names outside. */
import { THREE, Batch, MAT, th } from '../core.js';
import { LITE } from '../quality.js';
import { S, money, paint, toast, blink, openPanel, closePanel, store } from './state.js';
import { charge } from './police.js';
import { sfx } from '../audio.js';
import pois from '../pois.json';
import { M } from '../metro/data.js';

/* ---------- what the shops sell ---------- */
const STOCK = {
  food: [
    { label: 'Meat pie', price: 6, heal: 22 },
    { label: 'Bánh mì', price: 11, heal: 34 },
    { label: 'Flat white', price: 5, heal: 12 },
    { label: 'Hot dim sim', price: 4, heal: 14 },
    { label: 'Big feed', price: 22, heal: 60 },
  ],
  grocer: [
    { label: 'Chocolate bar', price: 4, heal: 8 },
    { label: 'Energy drink', price: 5, heal: 10 },
    { label: 'Bottle of water', price: 3, heal: 6 },
    { label: 'Pack of textas', price: 16, textas: 3 },
    { label: 'Two cans', price: 19, cans: 2 },
    { label: 'Six cans', price: 52, cans: 6 },
  ],
  clothes: [
    { label: 'Second-hand hoodie', price: 60, rep: 3 },
    { label: 'Fresh fit', price: 140, rep: 8 },
    { label: 'New kicks', price: 260, rep: 14 },
    { label: 'Bucket hat and sunnies', price: 90, rep: 5 },
  ],
  paint: [
    { label: 'One can', price: 11, cans: 1 },
    { label: 'Three cans', price: 30, cans: 3 },
    { label: 'Six cans', price: 57, cans: 6 },
    { label: 'Three textas', price: 21, textas: 3 },
    { label: 'Fat caps and a box of cans', price: 78, cans: 10 },
  ],
  gear: [
    { label: 'Hammer', price: 130, weapon: 'hammer' },
    { label: 'Crowbar', price: 280, weapon: 'crowbar' },
    { label: 'Baseball bat', price: 95, weapon: 'bat' },
    { label: 'Cans of paint (damaged stock)', price: 24, cans: 3 },
  ],
};
/* which surveyed shopfronts become which kind of shop; the caps keep the list to a
   walkable number of doors instead of every cafe in the city */
const CAT = [
  { cat: 'food', types: ['fast_food', 'restaurant', 'cafe', 'bakery', 'ice_cream', 'confectionery', 'kiosk'], cap: 16 },
  { cat: 'grocer', types: ['supermarket', 'convenience', 'newsagent', 'pharmacy', 'variety_store'], cap: 9 },
  { cat: 'clothes', types: ['clothes', 'shoes', 'bag', 'cosmetics', 'sports'], cap: 9 },
  { cat: 'gear', types: ['houseware', 'electronics', 'hardware'], cap: 4 },
];
const TITLES = { food: 'Something to eat', grocer: 'Corner shop', clothes: 'Clothes', paint: 'Paint supply', gear: 'Gear' };

/* the paint shops, in the laneways the writers actually use */
const PAINT = [
  ['Hosier Lane Paint', 30.2, -90.1], ['Rutledge Lane Re-Up', 30.0, -50.8],
  ['Centre Place Cans', -272.2, -85.7], ['Degraves Street Supplies', -278.8, -90.4],
  ['Cocker Alley Paint', -199.5, -90.6], ['Manchester Lane Marker Co', -219.3, -90.7],
];
/* places you can own; the station is only used to find the spot on the map */
export const PROPS = [
  { id: 'northcote', name: 'Northcote Sharehouse', station: 'Northcote', price: 1800, rent: 26, blurb: 'A room with a mattress and a kettle.' },
  { id: 'brunswick', name: 'Brunswick Rooftop', station: 'Brunswick', price: 6500, rent: 48, blurb: 'Roll-up door, ladder to the roof, nobody asks questions.' },
  { id: 'richmond', name: 'Richmond Loft', station: 'Richmond', price: 12000, rent: 74, blurb: 'Above a pho shop, ten minutes from every wall in the city.' },
  { id: 'footscray', name: 'Footscray Warehouse', station: 'Footscray', price: 22000, rent: 110, blurb: 'Half a warehouse, concrete floor, room for a whole crew.' },
  { id: 'windsor', name: 'Windsor Flat', station: 'Windsor', price: 34000, rent: 150, blurb: 'Chapel Street end. Balcony, lockable shed, good light.' },
  { id: 'cbd', name: 'Flinders Street Loft', station: 'Flinders Street', price: 90000, rent: 320, blurb: 'The city at the end of the street. The whole map from your window.' },
];
const SAVES = ['Flinders Street', 'Richmond', 'Northcote', 'Brunswick', 'Footscray', 'Preston', 'Windsor', 'Dandenong', 'Box Hill', 'Sunbury'];

/* ---------- the list ---------- */
export const PLACES = [];       // everything with a marker: shops, paint, saves, properties
const STATIONS = [];            // [name, x, z] for the train system
let scene = null, w = null, marks = new THREE.Group();

export function buildPlaces(world) {
  w = world; scene = world.scene;
  marks.name = 'game_places'; scene.add(marks);
  const cap = {}, count = {};
  for (const [name, type, x, z] of pois) {
    const c = CAT.find(k => k.types.includes(type));
    if (!c) continue;
    count[c.cat] = (count[c.cat] || 0) + 1;
    if (count[c.cat] > c.cap) continue;
    PLACES.push({ kind: 'shop', cat: c.cat, name, x, z });
  }
  for (const [name, x, z] of PAINT) PLACES.push({ kind: 'paint', cat: 'paint', name, x, z });
  for (const st of world.metro.stations || []) STATIONS.push({ name: st[0], x: st[1], z: st[2], lines: st[3] || [] });
  for (const n of SAVES) { const s = STATIONS.find(q => q.name === n); if (s) PLACES.push({ kind: 'save', name: n, x: s.x + 9, z: s.z + 9 }); }
  for (const p of PROPS) { const s = STATIONS.find(q => q.name === p.station); if (s) PLACES.push({ kind: 'property', name: p.name, prop: p, x: s.x - 13, z: s.z + 6 }); }
  for (const p of PLACES) { p.y = th(p.x, p.z); p.mark = null; }
  return PLACES;
}

/* ---------- the marker: a coloured pole and a ring on the ground ---------- */
export const COLOUR = { shop: '#ffd45e', paint: '#ff8ad2', save: '#8ff08a', property: '#8ad4ff' };
function mark(place) {
  if (place.mark) return place.mark;
  const c = COLOUR[place.kind] || '#fff';
  const b = new Batch('mark:' + place.kind); b.chunked = false;
  b.cyl('glow', 0, 0, 0, .05, 5.5, c, 5);
  b.cyl('glow', 0, .01, 0, 1.05, .03, c, 14);
  b.cyl('glow', 0, .02, 0, .55, .05, c, 12);
  const g = new THREE.Group();
  for (const [k, B] of b.m) { const m = new THREE.Mesh(B.geo(), MAT[k] || MAT.glow); m.matrixAutoUpdate = false; g.add(m); }
  g.position.set(place.x, (isFinite(place.y) ? place.y : th(place.x, place.z)) + .02, place.z); g.name = 'mark:' + place.name;
  g.visible = false; marks.add(g); place.mark = g;
  return g;
}
export function updatePlaces(P) {
  for (const p of PLACES) {
    const far = Math.hypot(p.x - P.x, p.z - P.z);
    if (far < (LITE ? 70 : 120)) { if (!p.mark) mark(p); p.mark.visible = true; }
    else if (p.mark) p.mark.visible = false;
  }
}

/* the game puts every place on the small map: pins.js owns the list, this fills it */
let pinAdded = null;
export function pinsFor(list) {
  pinAdded = list;
  for (const p of PLACES) if (!p.pin) { p.pin = { x: p.x, z: p.z, c: COLOUR[p.kind] || '#fff', n: p.kind === 'property' ? p.name : p.kind === 'save' ? p.name + ' (save)' : p.name }; list.push(p.pin); }
  return list;
}

/* ---------- what is close enough to use ---------- */
const RADIUS = { shop: 26, paint: 26, save: 30, property: 30, station: 55, tram: 16 };
/* every place in reach, in the order they matter — each one gets its own button now, so the
   shop you are next to and the train you are standing in are two different taps */
export function nearby(P) {
  const out = [];
  for (const p of PLACES) {
    const d = Math.hypot(p.x - P.x, p.z - P.z);
    if (d > RADIUS[p.kind] || Math.abs(p.y - P.y) > 12) continue;
    const owned = p.kind === 'property' && S.props.includes(p.prop.id);
    out.push({ kind: p.kind === 'property' && owned ? 'save' : p.kind, place: p, dist: d, rank: p.kind === 'save' || owned ? 2 : p.kind === 'property' ? 3 : 4 });
  }
  for (const s of STATIONS) {
    const d = Math.hypot(s.x - P.x, s.z - P.z);
    if (d < RADIUS.station) out.push({ kind: 'station', place: s, dist: d, rank: 5 });
  }
  out.sort((a, b) => a.rank - b.rank || a.dist - b.dist);
  for (const t of out) t.hint = hintOf(t);
  return out;
}
export function nearest(P) { return nearby(P)[0] || null; }
function hintOf(t) {
  const p = t.place;
  if (t.kind === 'shop') return 'SHOP — ' + p.name + '  (' + TITLES[p.cat] + ')';
  if (t.kind === 'paint') return 'PAINT — ' + p.name;
  if (t.kind === 'save') return 'SAVE — ' + (p.prop ? p.prop.name + ' (your place)' : p.name + ' station');
  if (t.kind === 'property') return 'FOR SALE — ' + p.name + '  ' + money(p.prop.price);
  if (t.kind === 'station') return 'CATCH A TRAIN — ' + p.name;
  return 'USE';
}

/* ---------- panels ---------- */
function buy(item) {
  if (S.cash < item.price) { toast('Not enough cash. You need ' + money(item.price - S.cash) + ' more.', 2000); sfx('deny'); return false; }
  S.cash -= item.price;
  if (item.cans) S.cans += item.cans;
  if (item.textas) S.textas += item.textas;
  if (item.weapon) S.weapon = item.weapon;
  if (item.heal) S.health = Math.min(100, S.health + item.heal);
  if (item.rep) S.rep += item.rep;
  paint(); sfx('buy'); return true;
}
export function shopPanel(place) {
  const stock = STOCK[place.cat] || STOCK.grocer;
  const rows = stock.map(it => ({
    label: it.label, right: money(it.price), cls: S.cash >= it.price ? '' : 'warn', disabled: S.cash < it.price,
    note: [it.heal ? '+' + it.heal + ' health' : '', it.cans ? '+' + it.cans + ' cans' : '', it.textas ? '+' + it.textas + ' textas' : '', it.weapon ? 'weapon' : '', it.rep ? '+' + it.rep + ' rep' : ''].filter(Boolean).join('  ·  '),
    onPick: () => { if (buy(it)) { toast('Bought ' + it.label.toLowerCase() + ' for ' + money(it.price)); shopPanel(place); } },
  }));
  if (S.weapon && !(S.robbed || []).includes(place.name)) rows.push({
    label: 'Shake the till', note: 'you have ' + S.weapon + ' · quick cash, lose rep', cls: 'warn', right: 'quick',
    onPick: () => {
      const take = 45 + Math.round(Math.random() * 120);
      S.cash += take; S.rep = Math.max(0, S.rep - 4); S.robbed = (S.robbed || []).concat(place.name);
      paint(); sfx('cash'); sfx('hit', { at: .12, vol: .7 });
      toast('You leaned on the counter and walked out with ' + money(take) + '. Rep -4. They will remember your face.', 3200); blink(); closePanel(); charge(2, 'The till was shaken.');
    },
  });
  openPanel({ title: place.name, sub: place.kind === 'paint' ? 'Paint supply · ' + money(S.cash) + ' on you' : TITLES[place.cat] + ' · ' + money(S.cash) + ' on you', rows, foot: 'Prices are Melbourne prices. Walk away whenever you like.' });
}

export function savePanel(place) {
  const name = place.prop ? place.prop.name : place.name + ' station';
  openPanel({
    title: 'Save at ' + name,
    sub: 'Sleep here, get your health back and keep everything you have.',
    rows: [
      { label: 'Sleep it off', note: 'saves the game · health back to 100', cls: 'good', onPick: () => { S.health = 100; const ok = store(w.player); paint(); sfx('save'); toast(ok ? 'Game saved. Health back to 100.' : 'Could not save: the browser is blocking storage.', 2600); closePanel(); } },
      { label: 'Your tag name', note: 'the name that goes on the wall', right: S.tag, onPick: () => { closePanel(); renamePanel(); } },
    ],
    foot: 'Everything you own is saved. Your spot on the map is saved too.',
  });
}
function renamePanel() {
  openPanel({
    title: 'Your tag', sub: 'What you write. Four to twelve letters works best on a wall.',
    rows: [{ html: `<input id="u2tag" value="${S.tag.replace(/"/g, '')}" maxlength="12" autocomplete="off" spellcheck="false">` },
    { label: 'Write that', cls: 'good', onPick: () => { const i = document.getElementById('u2tag'); const v = (i && i.value || '').trim().toUpperCase(); if (v.length < 2) { toast('Two letters at least.', 1600); return; } S.tag = v.slice(0, 12); paint(); toast('You write ' + S.tag + ' now.'); closePanel(); } }],
    after: el => { const i = el.querySelector('#u2tag'); if (i) { i.focus(); i.select(); } },
  });
}

export function propPanel(place) {
  const p = place.prop, owned = S.props.includes(p.id);
  if (owned) { savePanel(place); return; }
  openPanel({
    title: p.name, sub: p.blurb + ' · ' + money(p.price) + ' · pays ' + money(p.rent) + ' a minute',
    rows: [
      { label: owned ? 'Already yours' : 'Buy it', right: money(p.price), cls: S.cash >= p.price ? 'good' : 'warn', disabled: S.cash < p.price, note: 'safehouse · save point · rent', onPick: () => { if (!buy({ price: p.price })) return; S.props.push(p.id); if (place.pin) place.pin.c = COLOUR.save; paint(); toast(p.name + ' is yours. ' + money(p.rent) + ' a minute in rent.', 3000); blink(); closePanel(); } },
      { label: 'Never mind', onPick: closePanel },
    ],
    foot: 'Cash you need: ' + money(Math.max(0, p.price - S.cash)) + '. Painting walls is the quickest way to it.',
  });
}

export function trainPanel(from) {
  const P = w.player, rows = [];
  const home = S.props.map(id => PROPS.find(q => q.id === id)).filter(Boolean);
  for (const h of home) {
    const s = STATIONS.find(q => q.name === h.station);
    if (s) rows.push({ label: h.name, note: 'your place · ' + s.name, cls: 'good', onPick: () => travel(s.name) });
  }
  const list = STATIONS.slice().sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
  for (const s of list) rows.push({ label: s.name, note: Math.round(Math.hypot(s.x - P.x, s.z - P.z) / 100) / 10 + ' km · ' + s.lines.slice(0, 2).join(', '), onPick: () => travel(s.name) });
  openPanel({ title: 'Trains', sub: (from ? 'From ' + from + ' · ' : '') + 'Nearest first · tap a station to go there', rows, foot: 'No fare. This is Melbourne, the gates are open.' });
}
export function tramPanel(from) {
  const P = w.player, stops = tramStops().sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)).slice(0, 40);
  if (!stops.length) { toast('No tram stops loaded around here yet. Walk closer to a tram line.', 2600); return; }
  openPanel({
    title: 'Trams', sub: 'From ' + from + ' · the stops along these rails',
    rows: stops.map(s => ({ label: s.name, note: Math.round(Math.hypot(s.x - P.x, s.z - P.z)) + ' m', onPick: () => travel(s.x, s.z, s.name) })),
    foot: 'Tram stops appear as the streets around you load.',
  });
}
function travel(name, z, label) {
  const nm = label || name;
  closePanel(); toast('Going to ' + nm + '…', 1800);
  sfx(z === undefined ? 'train' : 'tram');                 // a ride on the rails, not a walk
  setTimeout(() => {
    let ok = false;
    try { ok = z === undefined ? w.go(name) : w.go(name, z); } catch (e) { console.error(e); }
    if (!ok) toast('Could not get there. The line may not be loaded yet.', 2600);
  }, 60);
}

/* tram stops come out of the tiles that are loaded: name index into the network names */
export function tramStops() {
  const out = [], seen = new Set();
  for (const t of w.metro.live.values()) for (const f of t.plats || []) {
    if (!f.tram || !f.inside) continue;
    const nm = M.names[f.n]; if (!nm || seen.has(nm)) continue;
    const u = (f.lo + f.hi) / 2, a = f.a || 0;
    const X = f.x + Math.cos(a) * u + t.x0, Z = f.z + Math.sin(a) * u + t.z0;
    seen.add(nm); out.push({ name: nm, x: X, z: Z });
  }
  return out;
}
export const nearTram = P => tramStops().filter(s => Math.hypot(s.x - P.x, s.z - P.z) < 40).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0] || null;
export const stationAt = (P, r = 55) => STATIONS.filter(s => Math.hypot(s.x - P.x, s.z - P.z) < r).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0] || null;
export const stationByName = n => STATIONS.find(s => s.name.toLowerCase() === String(n).toLowerCase()) || null;
