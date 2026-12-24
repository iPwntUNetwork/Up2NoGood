/* Does the building-footprint index find the places that trap a player?
   The bust spawn on Flinders Lane landed inside a hollow landmark, so this checks the index
   answers sensibly on real city data:
     npm i --no-save jsdom esbuild && node tools/bld_check.mjs
   Exits 1 if a known-inside point reads as clear, or a known street reads as a building. */
import { build } from 'esbuild';
import fs from 'fs';
import os from 'os';
import path from 'path';

const out = path.join(os.tmpdir(), 'u2-bld-bundle.mjs');
await build({
  stdin: { contents: "export { inBuilding } from './src/city/bld.js';", resolveDir: process.cwd(), loader: 'js' },
  bundle: true, write: false, format: 'esm', target: 'es2020', outfile: out,
  loader: { '.json': 'json', '.bin': 'binary', '.png': 'dataurl', '.jpg': 'dataurl' }, logLevel: 'error',
}).then(r => fs.writeFileSync(out, r.outputFiles[0].text));

const M = await import(out);
let t0 = Date.now();
const inside = M.inBuilding(18.4, -25.8);          // 226 Flinders Lane: the landmark shell that trapped a player
const built = Date.now() - t0;
const street = M.inBuilding(31.3, -86);            // Flinders Street, out on the footpath
const shop = M.inBuilding(-272.2, -85.7);          // Centre Place, in the middle of the lane
t0 = Date.now(); for (let i = 0; i < 2000; i++) M.inBuilding(31 + i * .01, -86);
const per = (Date.now() - t0) / 2000;
const bad = [];
if (!inside) bad.push('the Flinders Lane police-station shell reads as clear');
if (street) bad.push('a Flinders Street footpath reads as inside a building');
if (shop) bad.push('Centre Place reads as inside a building');
console.log('index built in', built, 'ms;', per.toFixed(3), 'ms a query');
console.log('18.4,-25.8 inside:', inside, ' 31.3,-86 inside:', street, ' -272.2,-85.7 inside:', shop);
if (bad.length) { for (const b of bad) console.error('BLD FAIL: ' + b); process.exit(1); }
console.log('BLD OK');
