/* Police stations, so getting busted puts you outside one instead of on a train platform.
   Positions are real Victorian police stations, converted from latitude/longitude with the same
   projection the city was built with (EPSG:28355, rotated onto the street grid) — the numbers in
   POLICE are world metres, the comment next to each is the address it came from.
   A station is only snapped to a clear footpath when it is used (metro.spot is what the map
   teleport uses too), so nothing is loaded for the far suburbs at start-up. Each one gets a small
   blue POLICE board on a post, because otherwise "you wake up outside Melbourne East Police
   Station" is a sentence with nothing to look at. */
import { THREE, th } from '../core.js';
import { LITE } from '../quality.js';

/* name, world x, world z  (address in the comment) */
export const POLICE = [
  ['Melbourne West', -1074.2, -1241.6],      // 311 Spencer St, West Melbourne
  ['Melbourne East', 18.4, -25.8],           // 226 Flinders Lane
  ['Fitzroy', 1396.6, -1636.7],              // 20 Napier St
  ['Richmond', 2405.5, 932.1],               // 43 Coppin St
  ['South Melbourne', -1475.2, 1235.6],      // 208 Ferrars St
  ['St Kilda Road', -427.6, 2470.5],         // 484 St Kilda Rd
  ['North Melbourne', -1106.0, -2128.0],     // 62 Courtney St
  ['Carlton', 292.2, -1438.5],               // Lygon St, Carlton
  ['Prahran', 798.6, 4137.7],                // Greville St, Prahran
  ['Footscray', -5083.0, -3843.2],           // Irving St, Footscray
  ['Essendon', -2039.8, -7906.7],            // Keilor Rd, Essendon
  ['Coburg', 2373.3, -7733.0],               // Bell St, Coburg
  ['Preston', 5963.5, -6771.2],              // Plenty Rd, Preston
  ['Heidelberg', 10691.5, -3284.6],          // Burgundy St, Heidelberg
  ['Brunswick', 1049.6, -5144.6],            // Sydney Rd, Brunswick
  ['Moonee Ponds', -1859.0, -6682.3],        // Puckle St, Moonee Ponds
  ['Sunshine', -10227.3, -7139.9],           // Sun Cres, Sunshine
  ['Werribee', -28724.2, -579.2],            // Synnot St, Werribee
  ['Broadmeadows', 918.2, -15298.6],         // Pearcedale Pde, Broadmeadows
  ['Box Hill', 12523.0, 4899.0],             // Market St, Box Hill
  ['Ringwood', 21457.6, 7745.8],             // Wantirna Rd, Ringwood
  ['Glen Waverley', 13699.4, 12370.4],       // Kingsway, Glen Waverley
  ['Dandenong', 13687.2, 25225.3],           // Langhorne St, Dandenong
  ['Frankston', 166.9, 38811.9],             // Davey St, Frankston
];

const OUT = [];       // one record per station: n, x, z (as built), y, yaw, g (its sign)
let sceneRef = null;  // where the signs go
let tick = 0;

const boardTex = name => {
  const W = LITE ? 256 : 384, H = Math.round(W * .5);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#12407f'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#ffffff'; x.lineWidth = Math.max(2, W * .012); x.strokeRect(W * .03, H * .06, W * .94, H * .88);
  x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `800 ${Math.round(H * .40)}px "Arial Narrow",Arial,sans-serif`;
  x.fillText('POLICE', W / 2, H * .40);
  x.font = `600 ${Math.round(H * .17)}px Arial,sans-serif`;
  x.fillText(String(name).toUpperCase(), W / 2, H * .74);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
};

export function buildStations(world) {
  if (OUT.length) return OUT;
  sceneRef = (world && world.scene) || null;
  tick = 0;
  for (const [n, x, z] of POLICE) OUT.push({ n, x, z, y: th(x, z), yaw: 0, g: null });
  return OUT;
}

/* the board on its post: the post stands a step to one side of where you wake up, the board
   faces back at you, so the first thing you see in the morning is the name of the place */
function makeSign(rec, x, z, y, yaw) {
  const g = new THREE.Group(); g.name = 'police_sign:' + rec.n;
  const px = x - Math.cos(yaw) * 1.5, pz = z - Math.sin(yaw) * 1.5;
  const post = new THREE.Mesh(new THREE.BoxGeometry(.09, 2.9, .09),
    new THREE.MeshStandardMaterial({ color: '#2c333a', roughness: .7, metalness: .3 }));
  post.position.set(px, y + 1.45, pz); post.castShadow = true; g.add(post);
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.32, .66, .06),
    new THREE.MeshStandardMaterial({ color: '#12407f', roughness: .75 }));
  board.position.set(px, y + 2.55, pz); board.rotation.y = Math.PI / 2 - yaw; board.castShadow = true; g.add(board);
  const tex = boardTex(rec.n);
  for (const side of [1, -1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.24, .60),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: true, side: THREE.FrontSide }));
    p.position.set(0, 0, side * .033);
    p.rotation.y = side > 0 ? 0 : Math.PI;
    board.add(p);
  }
  g.userData.station = rec;
  return g;
}

/* put the sign up (or move it) at a known clear spot — used both as you walk past and when you
   are dropped there after a night in the cells */
export function placeSign(rec, x, z, y, yaw) {
  if (!sceneRef || !rec) return null;
  x = isFinite(x) ? x : rec.x; z = isFinite(z) ? z : rec.z;
  y = isFinite(y) ? y : rec.y; yaw = isFinite(yaw) ? yaw : (rec.yaw || 0);
  if (rec.g) { try { sceneRef.remove(rec.g); } catch (e) { console.error(e); } }
  rec.sx = x; rec.sz = z; rec.sy = y; rec.yaw = yaw;
  const g = makeSign(rec, x, z, y, yaw);
  rec.g = g;
  try { sceneRef.add(g); } catch (e) { console.error(e); return null; }
  return g;
}

/* signs go up as you come within sight of a station — cheap, and the far suburbs cost nothing */
export function updateStations(P, dt) {
  if (!sceneRef || !P) return;
  tick += dt || 0;
  if (tick < .9) return;
  tick = 0;
  for (const rec of OUT) if (!rec.g && Math.hypot(rec.x - P.x, rec.z - P.z) < 220) placeSign(rec);
}

export function nearestStation(P) {
  let best = null, bd = 1e18;
  for (const s of OUT) {
    const x = isFinite(s.sx) ? s.sx : s.x, z = isFinite(s.sz) ? s.sz : s.z;
    const d = Math.hypot(x - P.x, z - P.z);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
export const stations = () => OUT;
export const resetStations = () => { OUT.length = 0; sceneRef = null; tick = 0; };
