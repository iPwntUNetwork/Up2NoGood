import { build } from 'esbuild'; import fs from 'fs'; import zlib from 'zlib';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.json': 'json', '.bin': 'binary' }, legalComments: 'none' });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script'); const h = fs.readFileSync('src/index.html', 'utf8').replace('/*BUNDLE*/', () => js);
if (!h.includes('<!--TILES-->')) throw Error('no tile slot');

/* The wider network is the whole of Melbourne, one base64 tile per 384 m square, and on a phone that
   payload is the load time and the memory. Keep the tiles within METRO_KM kilometres of the CBD (5 by
   default, 0 keeps everything) and leave the rest out of the page: a tile with no element decodes to
   null, which the streamer already treats as nothing there. Ids are kept, not renumbered. */
const KM = Number(process.env.METRO_KM ?? 5);
const raw = zlib.gunzipSync(fs.readFileSync('src/metro/index.bin'));
const hl = raw.readInt32LE(0), M = JSON.parse(raw.subarray(4, 4 + hl).toString());
const ints = new Int32Array(raw.buffer.slice(raw.byteOffset + 4 + hl, raw.byteOffset + raw.length));
const tri = ints.subarray(M.tiles[0], M.tiles[0] + M.tiles[1]);
let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
for (const p of M.ground.flat()) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, TS = M.ts, keep = new Set();
for (let k = 0; k < tri.length; k += 3) {
  const id = tri[k + 2]; if (id < 0) continue;
  if (!KM || Math.hypot((tri[k] + .5) * TS - cx, (tri[k + 1] + .5) * TS - cz) <= KM * 1000) keep.add(id);
}
const tl = fs.readFileSync('src/metro/tiles.txt', 'utf8').trim().split('\n');
const kept = tl.map((t, id) => keep.has(id) ? `<script type="t" id="m${id}">${t}</script>` : null).filter(Boolean);
if (kept.length !== keep.size) throw Error('the index names ' + keep.size + ' tiles but tiles.txt only has ' + kept.length + ' of them: the tile files are out of step');
const page = h.replace('<!--TILES-->', () => kept.join('\n'));
fs.writeFileSync('index.html', page);
console.log('index.html ' + (page.length / 1e6).toFixed(2) + ' MB — tiles ' + kept.length + '/' + tl.length
  + (KM ? ' within ' + KM + ' km of the CBD' : ' (all)'));
/* this is a phone game on phone data: a page that grows past the budget is a bug, not a build */
const MAX = Number(process.env.MAX_MB || 14);
if (page.length > MAX * 1e6) throw Error('index.html is ' + (page.length / 1e6).toFixed(2) + ' MB, over the ' + MAX + ' MB budget: lower METRO_KM, or raise MAX_MB on purpose');
