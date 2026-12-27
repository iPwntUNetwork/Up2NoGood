/* There is no startup page any more, so a boot that fails has nowhere to say so. This is that place: one
   small line at the bottom of the picture, only when something throws, plus a note to whatever served the
   page so a dev server's log shows it too. Nothing appears when the map comes up, and nothing here can
   itself throw the map over. */
const NOTES = 3;
let shown = 0;

export const oops = (what, e) => {
  const m = String((e && (e.stack || e.message)) || e || 'no reason given').split('\n')[0].slice(0, 170);
  const text = what + ': ' + m;
  try { console.error(text); } catch (x) { }
  try { navigator.sendBeacon && navigator.sendBeacon('/__say', text); } catch (x) { }
  if (shown++ >= NOTES) return;
  try {
    let d = document.getElementById('oops');
    if (!d) {
      d = document.createElement('div');
      d.id = 'oops';
      d.style.cssText = 'position:fixed;z-index:5;left:8px;right:8px;bottom:8px;padding:6px 8px;border-radius:4px;'
        + 'background:rgba(38,2,9,.86);color:#ffb3bd;font:600 11px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;'
        + 'white-space:pre-wrap;pointer-events:none';
      document.body.appendChild(d);
    }
    d.textContent = (d.textContent ? d.textContent + '\n' : '') + text;
  } catch (x) { }
};

/* anything that escapes the boot, wherever it escapes from */
export const catchBoot = () => {
  addEventListener('error', e => oops('did not start', e.error || e.message));
  addEventListener('unhandledrejection', e => oops('did not start', e.reason));
};
