/* Shopfront signs, on the real shops, where they really are.
   src/city.bin carries 1,927 named businesses from the City of Melbourne's land-use register (CLUE) with
   their position, the direction the frontage faces, the sign width and the ground height. This turns
   those into fascia signs: the chains get their own colours, pubs and clubs get pub colours, and the
   rest keep a colour that is stable for the name so the same shop looks the same every build.

   Everything here is a name on a coloured band — no logo artwork: the wordmark is drawn by the sign
   atlas in src/buildings.js, which only knows text, a background and a colour. */
import { H } from './city/data.js';
import { th, Batch, shade } from './core.js';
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

/* Frontages the land-use register does not carry, placed by street address instead.
   The City of Melbourne register lists land uses, not department stores or chain stores inside shopping
   centres, so these fourteen are given their real addresses and then snapped to the real frontage line of
   that block, on the right side of the street, in the widest stretch of wall nobody else has a sign on:

     MYER             314-336 Bourke St              north side of Bourke Street Mall
     DAVID JONES      310 Bourke St                  south side of the Mall, opposite Myer
     SEPHORA          in David Jones, 310 Bourke St   south side of the Mall
     H&M              350 Bourke St (GPO)            north side of the Mall, Elizabeth end
     KMART            222-236 Bourke St, Kmart Centre  south side of the Mall, Swanston end
     GLORIA JEAN'S    Shop 7-8, 222 Bourke St        Kmart Centre frontage
     UNIQLO           269-321 Lonsdale St, Emporium   south side of Lonsdale Street
     PETER ALEXANDER  269-321 Lonsdale St, Emporium   south side of Lonsdale Street
     COUNTRY ROAD     Melbourne Central, 2 Lonsdale   north side of Lonsdale Street
     COLES            Melbourne Central, 211 La Trobe south side of La Trobe Street
     BOOST JUICE      Emporium, Melbourne Central, Galleria (385 Bourke St)

   Target is not here on purpose: the 222 Bourke Street store closed and became the Kmart. */
export const EXTRA = [
  { name: 'MYER', addr: '314-336 Bourke St', x: -149.3, z: -452.4, nx: 0, nz: 1, w: 26 },
  { name: 'DAVID JONES', addr: '310 Bourke St', x: -250, z: -421.9, nx: 0, nz: -1, w: 24 },
  { name: 'SEPHORA', addr: 'in David Jones, 310 Bourke St', x: -288, z: -421.9, nx: 0, nz: -1, w: 6 },
  { name: 'H&M', addr: '350 Bourke St (GPO)', x: -300, z: -452.4, nx: 0, nz: 1, w: 14 },
  { name: 'KMART', addr: '222-236 Bourke St, Kmart Centre', x: -128, z: -421.9, nx: 0, nz: -1, w: 13 },
  { name: "GLORIA JEAN'S", addr: 'Shop 7-8, 222 Bourke St', x: -137.5, z: -421.9, nx: 0, nz: -1, w: 6 },
  { name: 'UNIQLO', addr: '269-321 Lonsdale St, Emporium', x: -215, z: -654.3, nx: 0, nz: -1, w: 8 },
  { name: 'PETER ALEXANDER', addr: '269-321 Lonsdale St, Emporium', x: -262, z: -654.3, nx: 0, nz: -1, w: 7 },
  { name: 'COUNTRY ROAD', addr: 'Melbourne Central, 2 Lonsdale St', x: -240, z: -684.6, nx: 0, nz: 1, w: 8 },
  { name: 'COLES', addr: 'Melbourne Central, 211 La Trobe St', x: -120, z: -886.3, nx: 0, nz: -1, w: 10 },
  { name: 'BOOST JUICE', addr: '287 Lonsdale St, Emporium', x: -180, z: -654.3, nx: 0, nz: -1, w: 5 },
  { name: 'BOOST JUICE', addr: '211 La Trobe St, Melbourne Central', x: -205, z: -886.3, nx: 0, nz: -1, w: 5 },
  { name: 'BOOST JUICE', addr: '385 Bourke St, Galleria', x: -465.8, z: -451.9, nx: 0, nz: 1, w: 5 },
];

/* a fascia band a little above the shopfront, stood off the wall so it cannot z-fight with it */
export function addShopSigns(scene) {
  const list = EXTRA.map(m => ({ ...m, st: styleOf(m.name) })).concat(shopSigns());
  for (const s of list) {
    /* a department store gets a fascia to match its frontage; a register shop keeps its own width */
    const w = s.addr ? Math.min(Math.max(s.w, 3), 12) : Math.min(Math.max(s.w, 1.6), 7), off = .07;
    addSign(s.st.upper ? s.name.toUpperCase() : s.name, s.x + s.nx * off, th(s.x, s.z) + 4.15, s.z + s.nz * off,
      Math.atan2(s.nx, s.nz), w, .85, s.st.bg, s.st.fg);
  }
  return list.length;
}

/* ---------- shopfront treatment ----------
   A sign on a wall is not a shop. Each frontage gets the ground-floor kit its kind of shop really has:
   the glass box of a convenience store or a bank, the fascia-and-awning of a fast food outlet, the timber
   and frosted glass of a pub, the tall display windows and canopy of a department store, the bright white
   boxes of fashion. Built in the facade's own frame — u along the frontage, d out into the street — so it
   follows whatever angle the building sits at.

   Colours come from the brand table where there is one; the geometry type comes from what the shop sells. */
const FRONT = [
  [/7[- ]?eleven|quickstop|\biga\b|coles|woolworth|^aldi|convenience|milk ?bar|supermarket/i, 'glass'],
  [/mcdonald|kfc|hungry jack|subway|domino|pizza|nando|grill'?d|guzman|schnitz|starbucks|gloria jean|boost|coffee|cafe|bakery|bakers|sushi|noodle|ramen|kebab|juice|donut|gelato|ice cream/i, 'fast'],
  [/hotel|tavern|\bpub\b|\bbar\b|club|brewhouse|brewery|arms|cider|cellar|wine/i, 'pub'],
  [/myer|david jones|department|^kmart|^target|^big w/i, 'dept'],
  [/bank|\banz\b|\bnab\b|westpac|commonwealth|\batm\b|australia post|credit union/i, 'bank'],
  [/chemist|pharmacy|priceline/i, 'pharm'],
  [/cotton on|zara|uniqlo|h ?& ?m|country road|peter alexander|witchery|sass|mecca|sephora|lush|boutique|jewel|optic|watch|fashion/i, 'fashion'],
];
export const frontOf = name => { for (const [re, t] of FRONT) if (re.test(name)) return t; return 'general'; };

const SF = new Batch('shopfronts');
const D = s => .07 + (s % 3) * .02;               /* stood off the wall so nothing z-fights with it */

export function addShopfronts(scene) {
  const list = EXTRA.map(m => ({ ...m, st: styleOf(m.name), front: frontOf(m.name) }))
    .concat(shopSigns().map(s => ({ ...s, front: frontOf(s.name) })));
  let built = 0;
  for (const s of list) {
    const L = Math.hypot(s.nx, s.nz) || 1, nx = s.nx / L, nz = s.nz / L;
    const F = { ox: s.x, oz: s.z, ux: -nz, uz: nx, nx, nz };
    const y = th(s.x, s.z), w = s.addr ? Math.min(Math.max(s.w, 4), 30) : Math.min(Math.max(s.w, 2.4), 7), h = w / 2, d = D(built);
    const bg = s.st.bg, dark = '#22262a', timber = '#3a2a1c', brass = '#8a6b3a';
    const panel = (u0, u1, y0, y1, c, dd = d) => SF.fbox('plain', F, u0, u1, y0, y1, dd - .03, dd, c, 'f');
    const glow = (u0, u1, y0, y1, c, dd = d + .01) => SF.fbox('glow', F, u0, u1, y0, y1, dd - .02, dd, c, 'f');
    const mull = (u, y0, y1, c = dark, dd = d + .02) => SF.fbox('metal', F, u - .045, u + .045, y0, y1, dd - .05, dd, c, 'f');
    const canopy = (y0, proj, c) => { SF.fbox('metal', F, -h, h, y0, y0 + .12, d, d + proj, c); SF.fbox('plain', F, -h, h, y0 - .04, y0, d + proj - .06, d + proj, shade(c, .8)); };
    const awning = (y0, proj, c) => { for (let i = 0; i < 3; i++) SF.fbox('plain', F, -h, h, y0 - i * .11, y0 - i * .11 + .1, d + i * proj / 3, d + (i + 1) * proj / 3, shade(c, .86 + i * .05)); };

    switch (s.front) {
      case 'glass':                                   /* convenience, supermarket: glass to the fascia, bright inside */
        panel(-h, h, y, y + .42, '#3b3f42');
        glow(-h + .06, h - .06, y + .42, y + 3.1, '#fdf6dd');
        for (let u = -h + w / 3; u < h - .2; u += w / 3) mull(u, y + .42, y + 3.1);
        panel(-.55, .55, y + .42, y + 2.5, '#cfd6d2');       /* the door leaf */
        mull(-.62, y + .42, y + 2.55); mull(.62, y + .42, y + 2.55);
        panel(-h, h, y + 3.1, y + 3.95, bg);
        break;
      case 'fast':                                    /* fast food and cafes: glazed, lit warm, awning out */
        panel(-h, h, y, y + .3, '#2e3236');
        glow(-h + .06, h - .06, y + .3, y + 2.9, '#fff3cf');
        for (let u = -h + w / 2.5; u < h - .2; u += w / 2.5) mull(u, y + .3, y + 2.9);
        awning(y + 3.0, 1.15, bg);
        panel(-h, h, y + 3.05, y + 3.9, bg);
        panel(-h, h, y + 3.9, y + 3.96, shade(bg, 1.25));
        break;
      case 'pub':                                     /* timber, frosted glass, dark green band */
        panel(-h, h, y, y + 3.5, timber);
        for (const k of [-1, 1]) { glow(k * w * .27 - .45, k * w * .27 + .45, y + 1.45, y + 2.55, '#ffe9b8', d + .02); mull(k * w * .27 - .5, y + 1.4, y + 2.6, '#241a12'); mull(k * w * .27 + .5, y + 1.4, y + 2.6, '#241a12'); }
        panel(-.6, .6, y, y + 2.35, '#4a3524'); mull(-.66, y, y + 2.4, '#241a12'); mull(.66, y, y + 2.4, '#241a12');
        panel(-h, h, y + 3.5, y + 3.62, '#1f3d2b');
        break;
      case 'dept':                                    /* tall display windows, brass mullions, canopy */
        panel(-h, h, y, y + 1.05, '#23262a');
        glow(-h + .1, h - .1, y + 1.05, y + 3.45, '#fbfaf4');
        for (let u = -h + w / 4; u < h - .2; u += w / 4) mull(u, y + 1.05, y + 3.45, brass);
        panel(-.75, .75, y, y + 2.6, '#2b2e31'); mull(-.8, y, y + 2.62, brass); mull(.8, y, y + 2.62, brass);
        panel(-h, h, y + 3.45, y + 4.0, '#1b1c1e');
        canopy(y + 3.95, 1.45, '#2a2a2c');
        break;
      case 'bank':                                    /* cool glass, and the ATM in the wall */
        panel(-h, h, y, y + .35, '#33383c');
        glow(-h + .06, h - .06, y + .35, y + 3.2, '#e8f1f5');
        for (let u = -h + w / 4; u < h - .2; u += w / 4) mull(u, y + .35, y + 3.2);
        SF.fbox('plain', F, h - 1.35, h - .35, y + .95, y + 2.2, d - .02, d + .12, '#2b3033');
        glow(h - 1.15, h - .55, y + 1.35, y + 1.75, '#9fd8ff', d + .12);
        panel(-h, h, y + 3.2, y + 3.95, bg);
        break;
      case 'pharm':                                   /* bright white, green cross */
        panel(-h, h, y, y + .35, '#e6e8e4');
        glow(-h + .08, h - .08, y + .35, y + 3.0, '#ffffff');
        for (let u = -h + w / 3; u < h - .2; u += w / 3) mull(u, y + .35, y + 3.0, '#9aa39c');
        SF.fbox('glow', F, -0.35, .35, y + 1.1, y + 1.8, d + .02, d + .04, '#2fae52');
        SF.fbox('glow', F, -0.75, .75, y + 1.35, y + 1.55, d + .02, d + .04, '#2fae52');
        panel(-h, h, y + 3.0, y + 3.9, bg);
        break;
      case 'fashion':                                 /* white boxes, thin dark frames */
        panel(-h, h, y, y + .5, '#2a2c2e');
        glow(-h + .08, h - .08, y + .5, y + 3.3, '#ffffff');
        for (let u = -h + w / 3.5; u < h - .2; u += w / 3.5) mull(u, y + .5, y + 3.3, '#1d1f21');
        panel(-h, h, y + 3.3, y + 4.0, bg);
        break;
      default:                                        /* everything else: a glazed shopfront */
        panel(-h, h, y, y + .4, '#3a3e41');
        glow(-h + .06, h - .06, y + .4, y + 3.05, '#f4ecd6');
        mull(0, y + .4, y + 3.05);
        panel(-h, h, y + 3.05, y + 3.9, bg);
        break;
    }
    built++;
  }
  SF.build(scene);
  return built;
}
