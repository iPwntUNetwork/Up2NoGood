/* Southern Cross: shops, ticket offices, gates, lifts and seating. Tenants and places come from the OpenStreetMap survey. */
import { gth, phys } from '../core.js';
import { Fit } from '../fit.js';
import { H } from './data.js';
import { LOW } from '../quality.js';
const E = Math.PI / 2, W = -Math.PI / 2, N = Math.PI, S = 0, DK = '#14202a', YEL = '#ffd84a', NAVY = '#0b4f9e';
const FIT = [];
/* shops and people are too small to matter from the far end of the viaduct */
export function fitRange(P) { for (const [m, x, z, r] of FIT) { const f = Math.hypot(P.x - x, P.z - z) - r > (LOW ? 35 : 90); if (f) m.visible = false; m.userData.far = f; } }
export function fitCross(group, cull) {
  if (!H.sx) return; const X = H.sx, add = (F, x, z, r, top) => { const m = F.build(group); if (m) { cull.add([m], x, z, r, top); m.userData.far = true; FIT.push([m, x, z, r]); } };
  const unit = (F, x, y, z, a, w, d, t, n, bg, fg = '#ffffff', o = {}) => { F.at(x, y, z, a).shop({ t, n, w, d, h: 3.1, bg, fg, shell: 1, ...o }); F.box(-w / 2 - .06, w / 2 + .06, 3.1, 3.28, -d - .05, .1, '#dfe3e4', 1, 'fklrt'); F.box(-w / 2 - .02, w / 2 + .02, -.8, .02, -d, .02, '#5f696d', .9, 'fklr'); for (const e of [-1, 1]) F.q(...(e > 0 ? [[w / 2 + .01, 0, .02], [w / 2 + .01, 0, -d], [w / 2 + .01, 3.1, -d], [w / 2 + .01, 3.1, .02]] : [[-w / 2 - .01, 0, -d], [-w / 2 - .01, 0, .02], [-w / 2 - .01, 3.1, .02], [-w / 2 - .01, 3.1, -d]]), '#d3d8d9', .9); if (!o.back) F.q([w / 2, 0, -d - .01], [-w / 2, 0, -d - .01], [-w / 2, 3.1, -d - .01], [w / 2, 3.1, -d - .01], '#d3d8d9', .85); };
  const totem = (F, x, y, z, a) => { F.at(x, y, z, a); for (const e of [-1.62, 1.62]) { F.box(e - .06, e + .06, 0, 3.6, -.06, .06, '#5a646a', 1, 'fklr'); F.solid(e - .08, e + .08, -.08, .08, 3); } F.board(0, 2.35, 0, 3.1, 1.2, .02); };
  const post = (F, x, y, z, a, t, bg = DK, fg = YEL, w = 3.4) => { F.at(x, y, z, a); for (const e of [-w / 2 - .06, w / 2 + .06]) F.box(e - .05, e + .05, 0, 3.1, -.05, .05, '#5a646a', 1, 'fklr'); F.sign(t, 0, 2.6, 0, w, bg, fg, { drop: .02 }); };
  { /* Collins Street concourse */
    const F = new Fit('cross_collins'), y = X.cy;
    unit(F, -1501, y, -253.4, N, 8, 4, 'cafe', 'Supagrino', '#5a3a26', '#ffe9b8'); unit(F, -1491.6, y, -253.4, N, 8.4, 4, 'news', 'Newsagent', '#1f5fa0', '#ffffff', { in: 1 }); unit(F, -1481.6, y, -253.4, N, 8.4, 4, 'food', 'Red Rooster', '#b8242c');
    ['atm', 'vend1', 'vend2', 'vend1'].forEach((k, i) => F.at(-1475.6 + i * 1.15, y, -249.9, N).mach(k)); unit(F, -1399.4, y, -253.6, N, 7, 3.6, 'food', 'Old Man Pho', '#7a2a22', '#ffe9b8'); unit(F, -1391, y, -253.6, N, 8.2, 3.6, 'goods', 'Woolworths Metro', '#2f7a4a');
    unit(F, -1460.4, y, -242.2, E, 8.4, 4.6, 'food', 'PappaRich', '#1d1d1f', '#f2b632'); unit(F, -1412.6, y, -243.6, W, 7, 4.4, 'food', 'Kwafood Skewers', '#7a2a22', '#ffd84a'); unit(F, -1412.6, y, -232, W, 7, 4.4, 'goods', 'Vodafone', '#c8202c'); unit(F, -1412.6, y, -226, W, 4.6, 4.4, 'cafe', 'Mixue', '#d8332a');
    F.at(-1411, y, -260.6, N).shop({ t: 'cafe', n: 'Dropout Chaiwala', w: 4.6, d: 4.6, h: 2.9, bg: '#e87a2a', shell: 1, back: 1 }); F.box(-2.35, 2.35, 2.9, 3.05, -4.65, .05, '#dfe3e4', 1, 'fklrt');
    F.at(-1435.6, y, -237, 0).fence(-24.6, 0, -10.8, 0); F.fence(9.6, 0, 22.8, 0); for (let i = 0; i < 4; i++) F.at(-1452.6 + i * 1.12, y, -235.7, S).mach('myki'); unit(F, -1456.6, y, -229.4, S, 6, 4, 'ticket', 'Booking office', '#0b3d6e');
    totem(F, -1436, y, -256.5, 0); totem(F, -1470, y, -258.6, 0); totem(F, -1398, y, -262.4, 0); totem(F, -1424, y, -228, 0);
    for (const [x, t] of [[-1437, 'Platforms 13 & 14'], [-1460.8, 'Platforms 11 & 12'], [-1479.6, 'Platforms 9 & 10'], [-1501, 'Platforms 15 & 16']]) post(F, x, y, -269.2, 0, t, NAVY, '#ffffff', 3.9); post(F, -1384, y, -258.6, E, 'Spencer Street');
    for (const [x, z] of [[-1449, -262.6], [-1425, -262.6], [-1489, -262.6], [-1470, -264]]) { F.at(x, y, z, 0).bench(0, 0); F.bench(0, -.8, N); F.bin(1.6, -.4); } F.at(-1446, y, -251, 0).help(); F.at(-1420, y, -257, 0).plant(); F.at(-1452, y, -257, 0).plant(); F.at(-1400, y, -266.6, 0).bench(0, 0); F.at(-1469.4, y, -249.9, N).frame('map', 0, .8, 2, 2);
    [[-1437.4, -258.6, .1], [-1434.8, -258.9, -.2], [-1480, -255.2, N], [-1410.4, -262.2, 0], [-1414.6, -243, E], [-1399, -255.6, 0], [-1470.6, -260.8, .1], [-1451.4, -234.2, N], [-1457.6, -227.6, N], [-1427, -248, .7], [-1414.8, -225.6, E], [-1392.4, -256, .3]].forEach(([x, z, r], i) => F.at(x, y, z, 0).man(0, 0, r, i)); add(F, -1440, -250, 75, 12); }
  { /* Bourke Street bridge */
    const F = new Fit('cross_bridge'), y = X.by; unit(F, -1452, y, -440.4, S, 8, 3.8, 'cafe', "Gloria Jean's", '#3a2418', '#ffe9b8'); unit(F, -1462.6, y, -440.4, S, 9, 3.8, 'ticket', 'Metro tickets', '#0b3d6e'); unit(F, -1378.8, y, -440.4, S, 8, 3.8, 'food', 'Lord of the Fries', '#1d1d1f', '#f2b632'); unit(F, -1367.6, y, -440.4, S, 9, 3.8, 'goods', 'EzyMart', '#2f7a4a'); unit(F, -1355, y, -440.4, S, 10, 3.8, 'ticket', 'NSW TrainLink', '#1f3f6a');
    ['vend1', 'vend2', 'vend1', 'vend2'].forEach((k, i) => F.at(-1496 + i * 1.15, y, -443.6, S).mach(k)); F.at(-1385.8, y, -433.75, E).gates(9, -10.6, 10.4); for (let i = 0; i < 3; i++) F.at(-1384.6, y, -442.6 + i * 1.12, E).mach(i < 2 ? 'myki' : 'atm');
    for (const [x, t] of [[-1511.5, '15 & 16'], [-1492.4, '13 & 14'], [-1468.3, '11 & 12'], [-1445, '9 & 10'], [-1422.6, '5 & 6'], [-1400.8, '3 & 4']]) post(F, x, y, -426.4, 0, 'Platforms ' + t, NAVY, '#ffffff', 4.2); post(F, -1367.5, y, -426.4, 0, 'Spencer Street', DK, YEL, 4.2);
    for (const x of [-1392, -1432, -1480]) totem(F, x, y, -438.6, E); for (const x of [-1410, -1434, -1456, -1482, -1503]) { F.at(x, y, -429.4, 0).bench(0, 0); F.bin(1.5, 0); } F.at(-1405, y, -441, 0).plant(); F.at(-1425, y, -441, 0).plant(); F.at(-1440, y, -441.4, 0).help();
    [[-1451, -438.6, N], [-1463.6, -438.4, N], [-1378, -438.4, N], [-1354, -438.5, N], [-1393.6, -438.2, E], [-1481.6, -438.8, E], [-1410.4, -431, .2]].forEach(([x, z, r], i) => F.at(x, y, z, 0).man(0, 0, r, i + 3)); add(F, -1435, -434, 88, 10); }
  { /* the Spencer Street concourse at street level: a line of shops facing the country platforms */
    const F = new Fit('cross_spencer'), G = (x, z) => gth(x, z); const u = (x, z, a, w, d, t, n, bg, fg, o) => unit(F, x, G(x, z) + .03, z, a, w, d, t, n, bg, fg, { back: 1, ...o });
    for (const [z, w, t, n, bg, fg] of [[-414.4, 7, 'food', 'KFC', '#b8242c'], [-407, 6, 'cafe', 'In a Rush', '#5a3a26', '#ffe9b8'], [-372, 9, 'food', 'Network Bar & Pizzeria', '#26343f', '#ffd84a'], [-361, 7, 'news', 'Newsagent', '#1f5fa0'], [-338, 7, 'bakery', 'Mochi Donuts', '#d9578a'], [-318, 7, 'goods', 'QuikStop', '#2f7a4a'], [-286, 7, 'cafe', 'Rozzis', '#2f5a3a', '#ffe9b8']]) u(-1335.6, z, W, w, 5, t, n, bg, fg);
    for (const [z, w, t, n, bg, fg] of [[-414.2, 7, 'sushi', 'Tower Sushi', '#26343f'], [-406.6, 7, 'cafe', 'Cotti Coffee', '#1f3f6a']]) u(-1350.4, z, E, w, 4, t, n, bg, fg); u(-1341.6, -238, S, 5, 4.4, 'cafe', 'Boost Juice', '#e87a2a'); u(-1335, -247.6, W, 6, 4.4, 'food', "Daniel's Donuts", '#d9578a');
    u(-1356, -451, E, 8, 4, 'ticket', 'V/Line tickets', '#5b2f7a', '#ffffff', { back: 0 });
    for (const [x, z, a] of [[-1343, -396, W], [-1344, -350, W], [-1342, -310, W], [-1343, -430, W]]) totem(F, x, G(x, z), z, a); for (const z of [-400, -390, -384, -354, -346, -309, -302, -296]) { const x = -1338; F.at(x, G(x, z), z, W).bench(0, 0); F.bench(0, -.8, N); } for (const z of [-393, -343, -306]) F.at(-1337.4, G(-1337.4, z), z, 0).bin(); for (const [x, z] of [[-1338, -379], [-1337, -330], [-1338, -291]]) F.at(x, G(x, z), z, 0).help();
    [['lock', -434], ['lock', -432.4], ['lock', -430.8], ['atm', -429.6], ['vend1', -428.6], ['vend2', -427.6]].forEach(([k, z]) => F.at(-1331, G(-1331, z), z, W).mach(k, 0, 0, k === 'lock' ? 1.5 : .95, 1.95, .6)); { const z = -431, x = -1330.2; F.at(x, G(x, z), z, E).frame('map', -2.4, .7, 2, 2); F.frame('ad1', 0, .7, 2, 2); F.frame('ad2', 2.4, .7, 2, 2); }
    /* the Spencer Street frontage: shopfronts that face the street itself, with Hungry Jack's and the coach terminal at the Bourke Street end, beside the stairs up to the bridge */
    const FX = -1326.2, face = (z, w, d, t, n, bg, fg, o) => unit(F, FX, G(FX, z) + .03, z, E, w, d, t, n, bg, fg, { in: 1, ...o });
    face(-438.6, 8.4, 4.4, 'food', "Hungry Jack's", '#b8242c', '#ffd84a');
    F.at(FX, G(FX, -438.6) + .03, -438.6, E).sign("Hungry Jack's", 0, 3.36, .14, 6.2, '#b8242c', '#ffd84a', { drop: .3 });
    face(-445.8, 6.4, 4, 'ticket', 'Coach Terminal', '#0b3d6e', '#ffffff');
    face(-411, 8, 4, 'news', 'Spencer St Lotto', '#8a1f2c', '#ffe9b8');
    face(-399, 8, 4, 'chem', 'Pharmacy', '#1f6b4a', '#ffffff');
    post(F, -1333.2, G(-1333.2, -420.6), -420.6, 0, 'Bourke Street Bridge', DK, YEL, 4.4);
    [[-1337.6, -413.6, E], [-1337.8, -371, E], [-1337.6, -338.6, E], [-1348.6, -414.6, W], [-1348.4, -406, W], [-1346, -395.4, E], [-1347, -349, E], [-1344.6, -309.6, E], [-1339, -286, E], [-1341, -236, N]].forEach(([x, z, r], i) => F.at(x, G(x, z), z, 0).man(0, 0, r, i + 5)); add(F, -1340, -340, 115, 8); }
  { /* the hall inside the Spencer Street doors: the boards everybody reads, the gateline, kiosks,
       tables, a lift up to the bridge and the signs that tell you where anything is */
    const F = new Fit('cross_hall'), G = (x, z) => gth(x, z) + .03;
    for (const [x, z] of [[-1341, -296], [-1341, -350], [-1341, -402]]) F.at(x, G(x, z), z, E).board(0, 3.55, 0, 5.4, 1.6, 6.9);
    { const LY = G(-1355.4, -433); F.at(-1355.4, LY, -433, E).lift(X.by - LY + .2, 2.2, 2.2, 'Bridge & platforms'); }
    F.at(-1355.4, G(-1355.4, -433) + 3.05, -433, E).sign('Lifts', 2.9, 0, -.1, 1.5, DK, YEL, { one: 1 });
    /* the gateline, with a way past it at either end */
    F.at(-1358.6, G(-1358.6, -316), -316, W).gates(4, -7.2, 7.2);
    for (const z of [-322.4, -309.6]) F.at(-1359.6, G(-1359.6, z), z, W).reader(0, .55);
    F.at(-1358.4, G(-1358.4, -316) + 2.85, -316, W).sign('Platforms 1 - 8', 0, 0, -.6, 4.6, NAVY, '#ffffff', { drop: .9 });
    F.at(-1359.4, G(-1359.4, -330) + 2.8, -330, W).sign('myki  -  touch on and off', 0, 0, -.4, 4.4, DK, YEL, { drop: .8 });
    /* two kiosks and somewhere to sit with a coffee */
    unit(F, -1344.6, G(-1344.6, -318), -318, E, 3.4, 2.6, 'cafe', 'Spencer St Coffee', '#4a3527', '#ffe9b8');
    unit(F, -1344.6, G(-1344.6, -382), -382, E, 3.2, 2.6, 'news', 'Herald & Weekly', '#1f5fa0');
    for (let i = 0; i < 7; i++) { const x = -1353.6 + i % 2 * 3.4, z = -292 - (i / 2 | 0) * 3.6; F.at(x, G(x, z), z, 0).table(0, 0, i); }
    for (const [x, z] of [[-1352, -276], [-1352, -410], [-1346, -444]]) { F.at(x, G(x, z), z, 0).bench(0, 0); F.bench(.95, 0, N); }
    for (const [x, z] of [[-1348, -270], [-1344, -368], [-1356, -390]]) F.at(x, G(x, z), z, 0).bin();
    /* the toilets and the way out, low enough to read from under the bridge */
    F.at(-1354.6, G(-1354.6, -447), -447, N).sign('Toilets   -   male, female, accessible', 0, 2.6, 0, 4.8, DK, '#ffffff', { drop: .12 });
    for (const x of [-1.5, 1.5]) F.box(x - .62, x + .62, 0, 2.16, -.04, .04, '#3b4448', 1, 'f');
    F.at(-1343.6, G(-1343.6, -262), -262, E).sign('Way out  -  Spencer Street', 0, 2.85, 0, 4.6, DK, YEL, { drop: .5 });
    F.at(-1348.6, G(-1348.6, -404), -404, E).sign('Bourke Street Bridge  ^', 0, 3.1, 0, 4.2, DK, '#ffffff', { drop: .3 });
    F.at(-1349.6, G(-1349.6, -246), -246, E).sign('Taxis  -  24 hours', 0, 2.9, 0, 3.2, DK, YEL, { drop: .3 });
    [[-1346.4, -290, N], [-1342.8, -304, .4], [-1351.2, -327, N], [-1343.2, -344, W], [-1347.6, -362, N], [-1349.8, -376, E], [-1342.4, -392, .6], [-1353.2, -412, N], [-1346, -428, E], [-1350.4, -440, .2]].forEach(([x, z, r], i) => F.at(x, G(x, z), z, 0).man(0, 0, r, i + 11));
    add(F, -1345, -360, 118, 13);
  }
  { /* the boards over the two concourses, where you look up on the way in */
    const F = new Fit('cross_boards'), y = X.cy, B = X.by;
    for (const [x, z] of [[-1470, -240], [-1420, -240], [-1444, -256]]) F.at(x, y, z, 0).board(0, 3.4, 0, 5.6, 1.7, 4.6);
    for (const [x, z] of [[-1490, -436], [-1436, -436], [-1382, -436]]) F.at(x, B, z, 0).board(0, 3.2, 0, 5.6, 1.7, 3.4);
    for (const [x, z, a, yy] of [[-1500, -244, N, y], [-1390, -244, N, y], [-1502, -434, S, B], [-1360, -434, S, B]]) F.at(x, yy, z, a).sign('Way out  -  Spencer Street', 0, 2.9, 0, 3.6, DK, YEL, { drop: .4 });
    add(F, -1440, -330, 130, 14);
  }
}
