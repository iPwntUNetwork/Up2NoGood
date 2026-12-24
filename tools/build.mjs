import { build } from 'esbuild'; import fs from 'fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.json': 'json', '.bin': 'binary' }, legalComments: 'none' });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script'); const h = fs.readFileSync('src/index.html', 'utf8').replace('/*BUNDLE*/', () => js);
const poster = 'data:image/jpeg;base64,' + fs.readFileSync('src/assets/up2nogood.jpg').toString('base64');
const tl = fs.readFileSync('src/metro/tiles.txt', 'utf8').trim().split('\n'); const page = h.replace('<!--TILES-->', () => tl.map((t, i) => `<script type="t" id="m${i}">${t}</script>`).join('\n')).replace('__POSTER__', () => poster); if (!h.includes('<!--TILES-->')) throw Error('no tile slot'); fs.writeFileSync('index.html', page); console.log('index.html', (page.length / 1e6).toFixed(2) + ' MB');
