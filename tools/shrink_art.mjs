/* The eight art panels are base64 inside the page, so every kilobyte here is a kilobyte on a phone.
   They are 1024×576 JPEGs; a phone only ever draws them at 512 wide (slim() in src/core.js halves
   anything over 512), so this rewrites them at the size that is actually shown.

       npm i --no-save sharp && node tools/shrink_art.mjs         512 wide
       node tools/shrink_art.mjs 768                               bigger panels, bigger page

   Originals are in the git history — `git show <commit>:src/art/m1.jpg > m1.jpg` brings one back. */
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const WIDTH = Number(process.argv[2] || 512), QUALITY = Number(process.env.Q || 76);
const dir = 'src/art';
let before = 0, after = 0;

for (const name of fs.readdirSync(dir).filter(f => /\.jpe?g$/i.test(f)).sort()) {
  const file = path.join(dir, name), was = fs.statSync(file).size;
  const buf = await sharp(file)
    .resize({ width: WIDTH, kernel: 'lanczos3', withoutEnlargement: true })
    .jpeg({ quality: QUALITY, mozjpeg: true, chromaSubsampling: '4:2:0' })
    .toBuffer();
  fs.writeFileSync(file, buf);
  before += was; after += buf.length;
  const m = await sharp(buf).metadata();
  console.log(name + ' ' + m.width + '×' + m.height + '  ' + (was / 1e3).toFixed(0) + ' → ' + (buf.length / 1e3).toFixed(0) + ' kB');
}
console.log('art ' + (before / 1e3).toFixed(0) + ' → ' + (after / 1e3).toFixed(0) + ' kB (' + (100 - after / before * 100).toFixed(0) + '% smaller)');
