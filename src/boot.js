/* the startup page doubles as a boot log: real progress while the city is built, and any error in red */
const el = () => document.getElementById('load');
let rows = null, live = false, t0 = 0, watch = 0, slow = false;
const line = (text, cls) => {
  const L = el(); if (!L) return null;
  if (!rows) rows = L.querySelector('.rows');
  if (!rows) return null;
  if (!live) { rows.textContent = ''; live = true; }
  const d = document.createElement('div');
  if (cls) d.className = cls;
  d.textContent = text;
  rows.appendChild(d);
  while (rows.children.length > 7) rows.removeChild(rows.firstChild);
  return d;
};
export const bootStep = t => { t0 = performance.now(); line('> ' + t); };
/* hand the thread back for one paint so the boot line above actually shows while the build blocks */
export const bootYield = () => new Promise(r => {
  let done = false;
  const f = () => { if (done) return; done = true; r(); };
  requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 80);
});
export const bootFail = e => {
  if (watch) clearInterval(watch);
  const m = String((e && (e.stack || e.message)) || e).split('\n').slice(0, 2).join(' ');
  line('> ERROR ' + m.slice(0, 150), 'err');
  line('> the engine did not start', 'err');
  const L = el(); if (L) { L.style.pointerEvents = 'auto'; L.onclick = () => location.reload(); }
};
/* a device that is only slow, not broken, is told so instead of being left to guess */
export const bootWatch = () => {
  if (watch) return;
  t0 = performance.now();
  watch = setInterval(() => {
    const L = el(); if (!L) { clearInterval(watch); watch = 0; return; }
    const dt = performance.now() - t0;
    if (!slow && dt > 14000) { slow = true; line('> still building, this device is slow …', 'slowly'); }
    if (dt > 45000) { line('> tap here to reload', 'slowly'); L.style.pointerEvents = 'auto'; L.onclick = () => location.reload(); }
  }, 5000);
};
export const bootDone = () => {
  if (watch) { clearInterval(watch); watch = 0; }
  const L = el(); if (!L) return;
  L.classList.add('off');
  setTimeout(() => L.remove(), 560);
};
