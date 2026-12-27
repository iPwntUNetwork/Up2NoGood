/* Dev server for the built map: one file, so this only has to hand out index.html.
   Gzips it in memory (a 25 MB page is ~5 MB on the wire), rebuilds the gzip when the file changes,
   and listens on 0.0.0.0 so the sandbox preview can reach it.

       npm run serve          127.0.0.1:8080 and on every interface
       node tools/serve.mjs 9000
*/
import fs from 'fs';
import http from 'http';
import zlib from 'zlib';

const port = Number(process.argv[2] || process.env.PORT || 8080);
const PAGE = 'index.html';
let raw = null, gz = null, stamp = 0, built = 0;

function page() {
  const st = fs.statSync(PAGE);
  if (!raw || st.mtimeMs !== stamp) {
    raw = fs.readFileSync(PAGE);
    gz = zlib.gzipSync(raw, { level: 9 });
    stamp = st.mtimeMs; built = Date.now();
    console.log('page ' + (raw.length / 1e6).toFixed(2) + ' MB, ' + (gz.length / 1e6).toFixed(2) + ' MB gzipped');
  }
  return { raw, gz };
}

const types = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', jpg: 'image/jpeg', ico: 'image/x-icon' };

http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]), t0 = Date.now(); let bytes = 0;
  res.on('finish', () => console.log(new Date().toISOString().slice(11, 19) + ' ' + req.method + ' ' + url + ' ' + res.statusCode + ' ' + (bytes / 1e6).toFixed(2) + ' MB ' + (Date.now() - t0) + ' ms ' + String(req.headers['user-agent'] || '').slice(0, 40)));
  /* the page reports its own failures here: a boot that never arrives leaves a line in this log */
  if (url === '/__say') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 4000) req.destroy(); });
    req.on('end', () => { console.log(new Date().toISOString().slice(11, 19) + ' PAGE SAYS ' + (body || url).slice(0, 300)); res.writeHead(204).end(); });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }

  /* the page itself: the only thing that has to be served, and the only thing worth compressing */
  if (url === '/' || url === '/index.html') {
    const { raw, gz } = page();
    const take = /gzip/.test(req.headers['accept-encoding'] || '');
    const body = take ? gz : raw; bytes = body.length;
    res.writeHead(200, {
      'content-type': types.html, 'cache-control': 'no-store',
      'content-encoding': take ? 'gzip' : 'identity', 'content-length': body.length,
      'x-page-age': Math.round((Date.now() - built) / 1000) + 's',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
    return;
  }

  /* anything else next to package.json, for poking at from the console */
  const name = url.slice(1);
  if (/^[\w./-]+$/.test(name) && !name.includes('..') && fs.existsSync(name) && fs.statSync(name).isFile()) {
    const ext = (name.split('.').pop() || '').toLowerCase();
    res.writeHead(200, { 'content-type': types[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
    const b = fs.readFileSync(name); bytes = b.length; res.end(b);
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain' }).end('not here: build it with npm run build');
}).listen(port, '0.0.0.0', () => {
  page();
  console.log('map on http://0.0.0.0:' + port);
});
