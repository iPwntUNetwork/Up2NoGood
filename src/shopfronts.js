/* Shopfront signs, on the real shops, where they really are.
   src/city.bin carries 1,927 named businesses from the City of Melbourne's land-use register (CLUE) with
   their position, the direction the frontage faces, the sign width and the ground height. This turns
   those into fascia signs: the chains get their own colours, pubs and clubs get pub colours, and the
   rest keep a colour that is stable for the name so the same shop looks the same every build.

   Everything here is a name on a coloured band — no logo artwork: the wordmark is drawn by the sign
   atlas in src/buildings.js, which only knows text, a background and a colour. */
import { H } from './city/data.js';
import { th } from './core.js';
import { addSign } from './buildings.js';

/* brand sign colours: [test, background, text, uppercase] — checked in order, so put the specific
   names above the general words */
export const BRANDS = [
  [/^7[- ]?eleven/i, '#0b7c3c', '#ffffff', 1],
  [/^mcdonald|maccas/i, '#c8102e', '#ffc300', 0],
  [/^kfc|kentucky fried/i, '#c8102e', '#ffffff', 1],
  [/hungry jack/i, '#123a6b', '#ffc300', 0],
  [/^subway/i, '#008c15', '#ffc600', 0],
  [/nando/i, '#1a1a1a', '#e4002b', 0],
  [/grill'?d/i, '#1b1b1b', '#f2c200', 0],
  [/domino/i, '#1257a6', '#ffffff', 0],
  [/pizza hut/i, '#c8102e', '#ffffff', 0],
  [/guzman/i, '#111111', '#ffd200', 0],
  [/schnitz/i, '#111111', '#f6a21b', 0],
  [/starbucks/i, '#00704a', '#ffffff', 0],
  [/gloria jean/i, '#2b1d16', '#f3e3c3', 0],
  [/boost (juice|drink)/i, '#7b2d8b', '#ffe600', 0],
  [/^quickstop/i, '#146c2e', '#ffffff', 1],
  [/^coles/i, '#e01a22', '#ffffff', 1],
  [/woolworth|^woolies/i, '#178841', '#ffffff', 1],
  [/^iga\b/i, '#e4002b', '#ffffff', 1],
  [/^aldi/i, '#003c78', '#ff7a00', 1],
  [/chemist warehouse/i, '#ffd200', '#1a3f8f', 0],
  [/priceline/i, '#e6007e', '#ffffff', 0],
  [/myer/i, '#000000', '#ffffff', 1],
  [/david jones/i, '#000000', '#ffffff', 1],
  [/jb hi-?fi/i, '#ffe000', '#111111', 0],
  [/^kmart/i, '#e4002b', '#ffffff', 1],
  [/^target\b/i, '#e4002b', '#ffffff', 1],
  [/^big w\b/i, '#004b8d', '#ffffff', 1],
  [/^uniqlo/i, '#e60012', '#ffffff', 1],
  [/^zara\b/i, '#111111', '#ffffff', 1],
  [/^h ?& ?m\b/i, '#e50010', '#ffffff', 1],
  [/cotton on/i, '#111111', '#ffffff', 1],
  [/country road/i, '#1d1d1b', '#f5f2ec', 1],
  [/peter alexander/i, '#111111', '#f7c6d9', 1],
  [/^sass ?(&|and) ?bide/i, '#111111', '#e9c9a0', 1],
  [/witchery|seed heritage/i, '#2a2622', '#e8ded0', 1],
  [/^sephora/i, '#000000', '#ffffff', 1],
  [/^mecca/i, '#111111', '#ffffff', 1],
  [/^lush\b/i, '#111111', '#ffffff', 1],
  [/bakers delight/i, '#e30613', '#ffffff', 0],
  [/coffee club/i, '#3b2417', '#f2e2c4', 0],
  [/^optus/i, '#00a19a', '#111111', 1],
  [/^telstra/i, '#0057b8', '#ffffff', 1],
  [/^vodafone/i, '#e60000', '#ffffff', 1],
  [/commonwealth bank|\bcba\b/i, '#000000', '#ffcc00', 0],
  [/^anz\b/i, '#0072ac', '#ffffff', 1],
  [/^nab\b/i, '#e40000', '#ffffff', 1],
  [/^westpac/i, '#da1710', '#ffffff', 1],
  [/australia post/i, '#e4002b', '#ffffff', 0],
  [/\b(hotel|tavern|pub|brewhouse|brewery|arms)\b/i, '#2b1c12', '#f0dcae', 0],
  [/\b(bar|club|social|cider|wine|cellars?)\b/i, '#241a14', '#e8d3ad', 0],
];

/* a colour for everything else: the same name always gets the same one */
const SHOP_BG = ['#3f6b5c', '#8c3b34', '#34495e', '#b2842e', '#4a3f63', '#2f2f33', '#5c7346', '#8f4436', '#2f6f86', '#6d6455'];
const hash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
export const styleOf = name => {
  for (const [re, bg, fg, upper] of BRANDS) if (re.test(name)) return { bg, fg, upper: !!upper, brand: true };
  return { bg: SHOP_BG[hash(name) % SHOP_BG.length], fg: '#f6f1e6', upper: false, brand: false };
};

/* The register is a whole municipality: keep the fronts the player can actually walk past. LIMIT is an
   atlas budget — every sign is a 384×48 cell in one texture. */
const LIMIT = Number(globalThis.SHOP_SIGN_LIMIT || 300);

export function shopSigns(limit = LIMIT) {
  const out = [], seen = new Set();
  for (const s of H.signs) {
    const [x, z, nx, nz, w, name, kind, , y] = s;
    if (typeof name !== 'string' || name.length < 2 || name.length > 28) continue;
    if (!(w > 0)) continue;
    const st = styleOf(name), key = Math.round(x * 2) + ':' + Math.round(z * 2);
    if (seen.has(key)) continue;
    seen.add(key);
    /* brand first, then hotels and bars, then by how close to the middle of the city it is */
    const rank = st.brand ? 0 : /hotel|tavern|pub|bar|club/i.test(name) ? 1 : 2;
    out.push({ name, x, z, nx, nz, w, y, st, rank, d: Math.hypot(x + 130, z + 430) });
  }
  out.sort((a, b) => a.rank - b.rank || a.d - b.d);
  return out.slice(0, limit);
}

/* Two frontages the land-use register does not carry, placed by street address instead: on Bourke Street
   Mall, Myer on the south side (314 Bourke St) and David Jones on the north side (310 Bourke St), facing
   each other across the mall. Everything else is exactly where the register puts it. */
const MANUAL = [
  { name: 'Myer', x: -290, z: -424, nx: 0, nz: -1, w: 12 },
  { name: 'David Jones', x: -210, z: -444, nx: 0, nz: 1, w: 12 },
];

/* a fascia band a little above the shopfront, stood off the wall so it cannot z-fight with it */
export function addShopSigns(scene) {
  const list = MANUAL.map(m => ({ ...m, st: styleOf(m.name) })).concat(shopSigns());
  for (const s of list) {
    const w = Math.min(Math.max(s.w, 1.6), 7), off = .07;
    addSign(s.st.upper ? s.name.toUpperCase() : s.name, s.x + s.nx * off, th(s.x, s.z) + 4.15, s.z + s.nz * off,
      Math.atan2(s.nx, s.nz), w, .85, s.st.bg, s.st.fg);
  }
  return list.length;
}
