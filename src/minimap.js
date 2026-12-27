/* Mini map: the whole city drawn once into one canvas, then the piece under you handed to a small
   square in the corner, GTA style.

   Cost on a phone is one `drawImage` of a pre-painted overview plus a triangle, at about 11 frames a
   second, so it does not touch the frame budget of the world. The overview is painted once, lazily,
   a moment after the first frame, from the same street polylines the ground is built from — so the map
   cannot drift away from the streets.

   Tap the small map to open it. Open, the arrow keys scroll it (and dragging scrolls it on a tablet);
   tap a street and you respawn there. The walking keys still walk when it is closed. */
import { H } from './city/data.js';

const X0 = -1400, Z0 = -1300, SPAN = 2000, OP = 1024, MPP = SPAN / OP;
/* The streets are drawn axis-aligned because the model is, but the Hoddle Grid sits 20.1 degrees west of
   true north, so the north arrow leans that much east of straight up. */
const NORTH = 20.1 * Math.PI / 180;
/* drawn widths, in metres, by road class — the reserves the model really uses */
const ROAD = { primary: 30, secondary: 28, tertiary: 24, unclassified: 18, residential: 14, living_street: 14, service: 9, pedestrian: 13, footway: 5, path: 4, track: 6, steps: 4, cycleway: 4, track_: 6 };

function overview() {
  const c = document.createElement('canvas');
  c.width = c.height = OP;
  const g = c.getContext && c.getContext('2d');
  if (!g) return null;
  const px = x => (x - X0) / MPP, pz = z => (z - Z0) / MPP;
  try {
    g.fillStyle = '#c3c8ca'; g.fillRect(0, 0, OP, OP);   /* built land: every block in the grid is built on */
    /* the Yarra */
    const rv = H.river || [];
    if (rv.length > 2) {
      g.beginPath(); g.moveTo(px(rv[0][0]), pz(rv[0][1]));
      for (let i = 1; i < rv.length; i++) g.lineTo(px(rv[i][0]), pz(rv[i][1]));
      g.strokeStyle = '#3f7ea6'; g.lineWidth = 46 / MPP; g.lineJoin = g.lineCap = 'round'; g.stroke();
    }
    /* streets: a dark casing and a light surface, so crossings read as junctions and the blocks stay dark */
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass ? '#7f898d' : '#a8aeb1';       /* roads sit darker than the blocks, as they do on a street directory */ g.lineJoin = g.lineCap = 'round';
      for (const [, kind, lines] of H.streets) {
        const w = (ROAD[kind] || 12) / MPP;
        g.lineWidth = pass ? Math.max(1.1, w) : Math.max(2.2, w + 2);
        g.beginPath();
        for (const ln of lines) {
          if (!ln || ln.length < 2) continue;
          g.moveTo(px(ln[0][0]), pz(ln[0][1]));
          for (let i = 1; i < ln.length; i++) g.lineTo(px(ln[i][0]), pz(ln[i][1]));
        }
        g.stroke();
      }
    }
  } catch (e) { return c; }
  return c;
}

export function buildMinimap({ P, go }) {
  const box = document.createElement('div'); box.id = 'minimap';
  const back = document.createElement('div'); back.id = 'mmback'; back.hidden = true;
  const cv = document.createElement('canvas');
  const cap = document.createElement('div'); cap.className = 'cap'; cap.textContent = '';
  const hint = document.createElement('div'); hint.className = 'hint'; hint.textContent = 'drag or arrow keys to scroll \u00b7 tap a street to respawn there';
  const wide = document.createElement('div'); wide.className = 'big'; wide.setAttribute('role', 'button'); wide.setAttribute('aria-label', 'Open the full map');
  wide.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/></svg>';
  const shut = document.createElement('div'); shut.className = 'x'; shut.textContent = '\u00d7'; shut.setAttribute('role', 'button'); shut.setAttribute('aria-label', 'Close the map');
  box.append(cv, cap, hint, wide, shut); document.body.append(back, box);
  const gcv = cv.getContext && cv.getContext('2d');

  const SMALL = 620, WIDE = 1200;                /* metres across the map when closed / open */
  const view = { x: P.x, z: P.z };
  let ov = null, open = false, drag = null, moved = 0, last = 0, street = '', born = performance.now(), pid = null, capX = 1e9, capZ = 1e9, follow = true;
  const span = () => open ? WIDE : SMALL;
  const dpr = () => Math.min(2, globalThis.devicePixelRatio || 1);

  const size = () => { const s = Math.max(48, box.clientWidth || 132); cv.width = cv.height = Math.round(s * dpr()); };
  const clampView = () => {
    view.x = Math.min(X0 + SPAN - 120, Math.max(X0 + 120, view.x));
    view.z = Math.min(Z0 + SPAN - 120, Math.max(Z0 + 120, view.z));
  };

  /* the nearest named street, for the caption */
  let near = null;
  const streets = () => {
    if (near) return near;
    near = [];
    for (const [name, , lines] of H.streets) {
      if (!name) continue;
      let n = 0; for (const l of lines) n += l ? l.length : 0;
      if (n < 2) continue;
      const a = new Float32Array(n * 2); let i = 0;
      for (const l of lines) if (l) for (const p of l) { a[i++] = p[0]; a[i++] = p[1]; }
      near.push([name, a]);
    }
    return near;
  };
  const streetAt = (x, z) => {
    let best = 1e9, nm = '';
    for (const [name, a] of streets()) for (let i = 0; i < a.length; i += 4) {
      const dx = a[i] - x, dz = a[i + 1] - z, d = dx * dx + dz * dz;
      if (d < best) { best = d; nm = name; }
    }
    return best < 14400 ? nm : '';   /* 120 m: a lane with no name still gets its street named */
  };

  const draw = () => {
    if (!gcv || !ov) return;
    const S = cv.width || 1, sp = span(), src = sp / MPP;
    const cx = (view.x - X0) / MPP, cz = (view.z - Z0) / MPP;
    gcv.imageSmoothingEnabled = true;
    gcv.drawImage(ov, cx - src / 2, cz - src / 2, src, src, 0, 0, S, S);
    const at = (x, z) => [((x - view.x) / sp + .5) * S, ((z - view.z) / sp + .5) * S];
    /* the walker: a heading arrow, the way the map in GTA reads */
    const [bx, by] = at(P.x, P.z);
    if (bx > -S * .2 && bx < S * 1.2 && by > -S * .2 && by < S * 1.2) {
      gcv.save(); gcv.translate(bx, by); gcv.rotate(P.yaw);
      gcv.beginPath(); gcv.moveTo(0, -S * .06); gcv.lineTo(S * .04, S * .046); gcv.lineTo(0, S * .02); gcv.lineTo(-S * .04, S * .046); gcv.closePath();
      gcv.fillStyle = '#ffffff'; gcv.strokeStyle = '#0d1316'; gcv.lineWidth = Math.max(1, S * .009);
      gcv.fill(); gcv.stroke(); gcv.restore();
    }
    /* true north, leaning the way the grid leans; drawn in ink, because the map is light now */
    const ink = '#1e2a32';
    gcv.save(); gcv.translate(S * .875, S * .1); gcv.rotate(NORTH);
    gcv.beginPath(); gcv.moveTo(0, -S * .042); gcv.lineTo(S * .026, S * .028); gcv.lineTo(0, S * .006); gcv.lineTo(-S * .026, S * .028); gcv.closePath();
    gcv.strokeStyle = 'rgba(255,255,255,.85)'; gcv.lineWidth = Math.max(1.5, S * .012); gcv.stroke();
    gcv.fillStyle = ink; gcv.fill();
    gcv.font = '700 ' + Math.round(S * .055) + 'px system-ui,sans-serif'; gcv.textAlign = 'center';
    gcv.fillStyle = 'rgba(255,255,255,.85)'; gcv.fillText('N', 0, S * .102);
    gcv.fillStyle = ink; gcv.fillText('N', 0, S * .099);
    gcv.textAlign = 'left'; gcv.restore();
    if (!open) return;
    /* open: the centre of the map is the place you would land, so mark it */
    gcv.strokeStyle = 'rgba(255,255,255,.9)'; gcv.lineWidth = Math.max(2, S * .011);
    gcv.beginPath(); gcv.arc(S / 2, S / 2, S * .022, 0, Math.PI * 2); gcv.stroke();
    gcv.strokeStyle = ink; gcv.lineWidth = Math.max(1, S * .005);
    gcv.beginPath(); gcv.arc(S / 2, S / 2, S * .022, 0, Math.PI * 2); gcv.stroke();
    /* a scale bar, 200 m, white under ink so it reads on a block or a road */
    const bl = 200 / sp * S;
    for (const [col, w] of [['rgba(255,255,255,.9)', Math.max(4, S * .017)], [ink, Math.max(2, S * .008)]]) {
      gcv.strokeStyle = col; gcv.lineWidth = w;
      gcv.beginPath(); gcv.moveTo(S * .05, S * .94); gcv.lineTo(S * .05 + bl, S * .94); gcv.stroke();
    }
    gcv.font = '600 ' + Math.round(S * .04) + 'px system-ui,sans-serif'; gcv.textBaseline = 'bottom';
    gcv.fillStyle = 'rgba(255,255,255,.9)'; gcv.fillText('200 m', S * .05, S * .925);
    gcv.fillStyle = ink; gcv.fillText('200 m', S * .05, S * .922);
  };

  const show = v => {
    open = !!v; box.classList.toggle('open', v); back.hidden = !v;
    if (v) { view.x = P.x; view.z = P.z; follow = true; clampView(); P.vx = P.vz = 0; }   /* he stops when the map opens */
    size(); draw();
  };

  /* respawn: hand the point to the walker, which snaps it to the nearest street and re-bakes around it */
  const respawn = (x, z) => {
    if (typeof go !== 'function' || !go(x, z)) return false;
    view.x = P.x; view.z = P.z; follow = true; show(false);
    return true;
  };

  const toWorld = e => {
    const r = cv.getBoundingClientRect(), sp = span();
    return [view.x + ((e.clientX - r.left) / (r.width || 1) - .5) * sp, view.z + ((e.clientY - r.top) / (r.height || 1) - .5) * sp];
  };

  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    pid = e.pointerId; drag = [e.clientX, e.clientY, view.x, view.z]; moved = 0;
    try { cv.setPointerCapture(pid); } catch (_) { }
  });
  cv.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== pid) return;
    const r = cv.getBoundingClientRect(), sp = span();
    moved = Math.max(moved, Math.abs(e.clientX - drag[0]) + Math.abs(e.clientY - drag[1]));
    view.x = drag[2] - (e.clientX - drag[0]) / (r.width || 1) * sp;
    view.z = drag[3] - (e.clientY - drag[1]) / (r.height || 1) * sp;
    if (moved > 7) follow = false;
    clampView(); draw();
  });
  const end = e => {
    if (!drag || (e && e.pointerId !== pid)) return;
    const was = moved, ev = e; drag = null; pid = null;
    if (was < 7 && ev) { const [wx, wz] = toWorld(ev); respawn(wx, wz); }
  };
  for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, end);
  shut.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); show(false); });
  wide.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); show(true); });
  back.addEventListener('pointerdown', e => { e.preventDefault(); show(false); });
  addEventListener('keydown', e => { if (open && (e.key === 'Escape' || e.key === 'Esc')) { show(false); e.preventDefault(); } }, true);
  addEventListener('resize', () => { size(); draw(); });

  /* arrows scroll the map while it is open; movement in main.js stands still so the two do not fight */
  const pan = (dt, K) => {
    const s = (K.r ? 1 : 0) - (K.l ? 1 : 0), f = (K.u ? 1 : 0) - (K.d ? 1 : 0);
    if (!s && !f) return;
    view.x += s * 540 * dt; view.z -= f * 540 * dt; clampView();
  };

  const tick = (now = performance.now()) => {
    if (!open) {
      if (!follow && Math.hypot(P.x - view.x, P.z - view.z) > 420) follow = true;
      if (follow) { const k = .18; view.x += (P.x - view.x) * k; view.z += (P.z - view.z) * k; }
    }
    if (!ov && now - born > 350) ov = overview();
    if (now - last < 85) return;
    last = now; draw();
    /* the caption only needs to be right, not fresh: look again when he has walked somewhere */
    if (Math.hypot(P.x - capX, P.z - capZ) > 8) {
      capX = P.x; capZ = P.z;
      const nm = streetAt(P.x, P.z);
      if (nm !== street) { street = nm; cap.textContent = nm || 'Melbourne'; }
    }
  };

  size(); tick(born + 400);
  /* the box animates open, so measure again whenever it actually changes size (and after a rotation) */
  try { if (typeof ResizeObserver === 'function') new ResizeObserver(() => { size(); draw(); }).observe(box); } catch (e) { }
  document.addEventListener('visibilitychange', () => { drag = null; pid = null; });
  return { get open() { return open; }, tick, draw, pan, respawn, show, close: () => show(false), get street() { return street; } };
}
