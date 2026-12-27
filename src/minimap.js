/* Mini map: a round GTA-style map in the corner.

   The whole city is painted once into a 1024 square from the same street polylines the ground is built
   from — dark blocks, white streets, the Yarra in blue — and then the round widget shows the piece under
   the walker about eleven times a second: one drawImage, the street names that fall inside it, and the
   pink blip. Costs the world's frame budget nothing and cannot drift away from the streets.

   Tap the map and you respawn there (snapped to the nearest street). Hold it and the full map opens,
   where the arrow keys scroll it. Drag either one to scroll it without moving. */
import { H } from './city/data.js';

const X0 = -1400, Z0 = -1300, SPAN = 2000, OP = 1024, MPP = SPAN / OP;
/* drawn widths, in metres, by road class — the reserves the model really uses */
const ROAD = { primary: 30, secondary: 28, tertiary: 24, unclassified: 18, residential: 14, living_street: 14, service: 9, pedestrian: 13, footway: 5, path: 4, track: 6, steps: 4, cycleway: 4 };

/* one label anchor per named street: the middle of its longest straight bit, the angle of it, and how
   important the street is. Lanes are skipped: a corner map should name the streets you navigate by. */
const MAJOR = { primary: 4, secondary: 4, tertiary: 3, unclassified: 3, residential: 2, living_street: 2 };
/* every named street worth labelling, as its segments, so a label can be put on the piece of it nearest the
   middle of the map (lanes are left out: a corner map should name the streets you navigate by) */
function labelStreets() {
  const out = [];
  for (const [name, kind, lines] of H.streets) {
    const rank = MAJOR[kind];
    if (!name || !rank || name.length > 24) continue;
    const segs = []; let bx0 = 1e9, bz0 = 1e9, bx1 = -1e9, bz1 = -1e9, total = 0;
    for (const ln of lines) {
      if (!ln) continue;
      for (let i = 0; i + 1 < ln.length; i++) {
        const ax = ln[i][0], az = ln[i][1], cx = ln[i + 1][0], cz = ln[i + 1][1];
        const d = Math.hypot(cx - ax, cz - az);
        if (d < 12) continue;
        segs.push(ax, az, cx, cz); total += d;
        if (ax < bx0) bx0 = ax; if (ax > bx1) bx1 = ax; if (az < bz0) bz0 = az; if (az > bz1) bz1 = az;
        if (cx < bx0) bx0 = cx; if (cx > bx1) bx1 = cx; if (cz < bz0) bz0 = cz; if (cz > bz1) bz1 = cz;
      }
    }
    if (total < 90 || !segs.length) continue;
    out.push({ name, rank, segs, bx0, bz0, bx1, bz1 });
  }
  return out;
}

function overview() {
  const c = document.createElement('canvas');
  c.width = c.height = OP;
  const g = c.getContext && c.getContext('2d');
  if (!g) return null;
  const px = x => (x - X0) / MPP, pz = z => (z - Z0) / MPP;
  try {
    g.fillStyle = '#1b2228'; g.fillRect(0, 0, OP, OP);
    /* the Yarra */
    const rv = H.river || [];
    if (rv.length > 2) {
      g.beginPath(); g.moveTo(px(rv[0][0]), pz(rv[0][1]));
      for (let i = 1; i < rv.length; i++) g.lineTo(px(rv[i][0]), pz(rv[i][1]));
      g.strokeStyle = '#2f6c94'; g.lineWidth = 46 / MPP; g.lineJoin = g.lineCap = 'round'; g.stroke();
    }
    /* streets: near-white on the dark blocks, with a dark casing so crossings read as junctions */
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass ? '#dfe4e6' : '#0c1114'; g.lineJoin = g.lineCap = 'round';
      for (const [, kind, lines] of H.streets) {
        const w = (ROAD[kind] || 12) / MPP;
        g.lineWidth = pass ? Math.max(1.1, w) : Math.max(2, w + 2);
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
  const hint = document.createElement('div'); hint.className = 'hint'; hint.textContent = 'tap a street to respawn there \u00b7 drag or arrow keys to scroll';
  const shut = document.createElement('div'); shut.className = 'x'; shut.textContent = '\u00d7'; shut.setAttribute('role', 'button'); shut.setAttribute('aria-label', 'Close the map');
  box.append(cv, cap, hint, shut); document.body.append(back, box);
  const gcv = cv.getContext && cv.getContext('2d');

  const SMALL = 380;                             /* metres across the circle when closed */
  const FULL = SPAN - 24;                        /* the whole modelled city when open: there is nothing to scroll */
  const view = { x: P.x, z: P.z };
  let U = 1;   /* device px per CSS px, reset in size() */
  let ov = null, open = false, drag = null, moved = 0, last = 0, street = '', born = performance.now(), pid = null, capX = 1e9, capZ = 1e9, follow = true;
  let labels = null;
  const span = () => open ? FULL : SMALL;
  const dpr = () => Math.min(2, globalThis.devicePixelRatio || 1);

  const size = () => { const s = Math.max(48, box.clientWidth || 132); cv.width = cv.height = Math.round(s * dpr()); U = cv.width / s; };
  const clampView = () => {
    const h = Math.min(SPAN / 2 - 20, span() / 2);   /* the whole city when open, so nothing moves */
    view.x = Math.min(X0 + SPAN - h, Math.max(X0 + h, view.x));
    view.z = Math.min(Z0 + SPAN - h, Math.max(Z0 + h, view.z));
  };

  /* the nearest named street, for the caption on the full map */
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
    return best < 14400 ? nm : '';
  };

  const draw = () => {
    if (!gcv || !ov) return;
    const S = cv.width || 1, sp = span(), src = sp / MPP;
    const cx = (view.x - X0) / MPP, cz = (view.z - Z0) / MPP;
    gcv.imageSmoothingEnabled = true;
    gcv.drawImage(ov, cx - src / 2, cz - src / 2, src, src, 0, 0, S, S);
    const at = (x, z) => [((x - view.x) / sp + .5) * S, ((z - view.z) / sp + .5) * S];

    /* the street names that fall inside the picture: the important streets first, each put on the piece of
       itself nearest the middle of the map, cut with an ellipsis if it will not fit inside the circle */
    if (!labels) labels = labelStreets();
    const fs = Math.round((open ? 8.5 : 10.5) * U), R = S * .46, half = sp * .52, pad = 7 * U;
    gcv.font = '700 ' + fs + 'px system-ui,-apple-system,Roboto,sans-serif';
    gcv.textAlign = 'center'; gcv.textBaseline = 'middle';
    const [px0, py0] = at(P.x, P.z), cand = [];
    for (const L of labels) {
      if (L.bx1 < view.x - half || L.bx0 > view.x + half || L.bz1 < view.z - half || L.bz0 > view.z + half) continue;
      let best = null;
      const g = L.segs;
      for (let i = 0; i < g.length; i += 4) {
        const ax = g[i], az = g[i + 1], cx = g[i + 2], cz = g[i + 3];
        const dx = cx - ax, dz = cz - az, L2 = dx * dx + dz * dz;
        let t = ((view.x - ax) * dx + (view.z - az) * dz) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = ax + dx * t, qz = az + dz * t, d = (qx - view.x) * (qx - view.x) + (qz - view.z) * (qz - view.z);
        if (!best || d < best.d) best = { d, qx, qz, a: Math.atan2(dz, dx) };
      }
      if (best) cand.push([L, best]);
    }
    cand.sort((p, q) => (q[0].rank - p[0].rank) || (p[1].d - q[1].d));
    const placed = [];
    for (const [L, B] of cand) {
      if (placed.length >= (open ? 14 : 4)) break;
      const [lx, lz] = at(B.qx, B.qz);
      let a = B.a; if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
      const dx = Math.cos(a), dz = Math.sin(a);
      /* both ends of the words have to be inside the picture: the circle when it is the corner map, the
         square when it is open. Trim the name with an ellipsis until they are, or leave it off */
      const inside = (qx, qy) => open
        ? (qx > pad && qx < S - pad && qy > pad && qy < S - pad)
        : ((qx - S / 2) * (qx - S / 2) + (qy - S / 2) * (qy - S / 2) < (R - 2 * U) * (R - 2 * U));
      const fits = txt => {
        const ex = gcv.measureText(txt).width / 2 * dx, ez = gcv.measureText(txt).width / 2 * dz;
        return inside(lx - ex, lz - ez) && inside(lx + ex, lz + ez);
      };
      let txt = L.name;
      if (!fits(txt)) {
        let base = L.name;
        for (;;) {
          base = base.slice(0, -1);
          if (base.length < 4) { txt = ''; break; }
          txt = base.replace(/[\s,-]+$/, '') + '\u2026';
          if (fits(txt)) break;
        }
        if (!txt) continue;
      }
      const w = gcv.measureText(txt).width, h = fs * 1.15;
      /* never across the blip: work out where the marker sits in the label's own frame */
      const rbx = px0 - lx, rbz = py0 - lz;
      const along = rbx * dx + rbz * dz, perp = Math.abs(-rbx * dz + rbz * dx);
      if (perp < 9 * U + fs && Math.abs(along) < w / 2 + 11 * U) continue;
      /* the space a rotated line of text really takes, so two labels crossing are caught */
      const bw = Math.abs(w * dx) + Math.abs(h * dz), bh = Math.abs(w * dz) + Math.abs(h * dx);
      if (placed.some(r => Math.abs(r.x - lx) < (r.w + bw) / 2 + 3 * U && Math.abs(r.y - lz) < (r.h + bh) / 2 + 3 * U)) continue;
      placed.push({ x: lx, y: lz, w: bw, h: bh });
      gcv.save(); gcv.translate(lx, lz); gcv.rotate(a);
      gcv.lineWidth = Math.max(2.5, 2.6 * U); gcv.strokeStyle = 'rgba(9,13,16,.92)'; gcv.strokeText(txt, 0, 0);
      gcv.fillStyle = '#eef2f4'; gcv.fillText(txt, 0, 0);
      gcv.restore();
    }

    /* north, up: the grid is drawn axis-aligned, so the caret sits at the top of the circle */
    gcv.font = '700 ' + Math.round(11 * U) + 'px system-ui,sans-serif'; gcv.textAlign = 'center'; gcv.textBaseline = 'middle';
    gcv.lineWidth = Math.max(2, 2.4 * U); gcv.strokeStyle = 'rgba(9,13,16,.85)'; gcv.strokeText('N', S / 2, 15 * U);
    gcv.fillStyle = '#f2f5f7'; gcv.fillText('N', S / 2, 15 * U);

    /* the walker: a pink disc with a white heading arrow, the way the map in GTA reads */
    const [bx, by] = at(P.x, P.z), br = 9.5 * U;
    if (bx > -br * 3 && bx < S + br * 3 && by > -br * 3 && by < S + br * 3) {
      gcv.beginPath(); gcv.arc(bx, by, br, 0, Math.PI * 2);
      gcv.fillStyle = '#ff2f7d'; gcv.fill();
      gcv.lineWidth = Math.max(1.5, 2 * U); gcv.strokeStyle = '#ffffff'; gcv.stroke();
      gcv.save(); gcv.translate(bx, by); gcv.rotate(P.yaw);
      gcv.beginPath(); gcv.moveTo(0, -br * .52); gcv.lineTo(br * .34, br * .3); gcv.lineTo(0, br * .06); gcv.lineTo(-br * .34, br * .3); gcv.closePath();
      gcv.fillStyle = '#ffffff'; gcv.fill(); gcv.restore();
    }
    if (!open) return;

    /* open: a scale, so the size of the city means something */
    const bl = 200 / sp * S, bx0 = 14 * U, by0 = S - 16 * U;
    for (const [col, w] of [['rgba(255,255,255,.9)', Math.max(4, 4 * U)], ['#0e1316', Math.max(2, 2 * U)]]) {
      gcv.strokeStyle = col; gcv.lineWidth = w;
      gcv.beginPath(); gcv.moveTo(bx0, by0); gcv.lineTo(bx0 + bl, by0); gcv.stroke();
    }
    gcv.font = '600 ' + Math.round(10 * U) + 'px system-ui,sans-serif'; gcv.textBaseline = 'bottom'; gcv.textAlign = 'left';
    gcv.fillStyle = 'rgba(255,255,255,.9)'; gcv.fillText('200 m', bx0, by0 - 5 * U);
    gcv.fillStyle = '#0e1316'; gcv.fillText('200 m', bx0, by0 - 5.6 * U);
    gcv.textBaseline = 'middle';
  };

  const show = v => {
    open = !!v; box.classList.toggle('open', v); back.hidden = !v;
    /* open: the whole city in one picture, centred on it, nothing to slide */
    if (v) { view.x = X0 + SPAN / 2; view.z = Z0 + SPAN / 2; follow = false; P.vx = P.vz = 0; }   /* he stops when the map opens */
    else follow = true;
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

  /* one tap opens the map full screen; a tap on that respawns; a drag scrolls either size */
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
    if (!drag || (e && e.pointerId !== pid)) { drag = null; pid = null; return; }
    const was = moved, ev = e; drag = null; pid = null;
    if (was >= 7 || !ev) return;                       /* that was a scroll, not a tap */
    if (!open) { show(true); return; }                 /* one tap opens it full screen */
    const [wx, wz] = toWorld(ev); respawn(wx, wz);     /* then a tap anywhere puts you there */
  };
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) cv.addEventListener(n, end);
  shut.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); show(false); });
  back.addEventListener('pointerdown', e => { e.preventDefault(); show(false); });
  addEventListener('keydown', e => { if (open && (e.key === 'Escape' || e.key === 'Esc')) { show(false); e.preventDefault(); } }, true);
  addEventListener('resize', () => { size(); draw(); });

  /* arrows scroll the map while it is open; movement in main.js stands still so the two do not fight */
  const pan = (dt, K) => {
    const s = (K.r ? 1 : 0) - (K.l ? 1 : 0), f = (K.u ? 1 : 0) - (K.d ? 1 : 0);
    if (!s && !f) return;
    view.x += s * 700 * dt; view.z -= f * 700 * dt; clampView();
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
