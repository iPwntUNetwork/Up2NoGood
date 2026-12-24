import { W, inCore } from './core.js';
import { H } from './city/data.js';
/* stage 1 crossings first, then the rest of the city: ids match the tram blocks and pedestrian graph in city.bin */
const XS = [...W.cross, ...H.cross]; export const NC = W.cross.length;
/* Crossings as single locks. Every pedestrian edge on or beside a tram track belongs to one crossing group;
   a group is held either by people or by a tram, never both, so neither can block or pass through the other. */
const segd = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t); };
const lined = (p, l) => { let d = 1e9; for (let i = 0; i < l.length - 1; i++) d = Math.min(d, segd(p, l[i], l[i + 1])); return d; };
const samp = (a, b) => { const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .4)), o = []; for (let i = 0; i <= n; i++) o.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); return o; };
export const groups = XS.map((c, i) => { const a = c.p[0], b = c.p[c.p.length - 1], dx = Math.abs(b[0] - a[0]), dz = Math.abs(b[1] - a[1]); return { id: i, sig: c.sig, line: c.p, axis: dx > dz * 1.4 ? 1 : 2, len: c.p.reduce((s, p, k) => k ? s + Math.hypot(p[0] - c.p[k - 1][0], p[1] - c.p[k - 1][1]) : 0, 0), occ: 0 }; });
const TR = W.tram; const trackD = p => { let d = 1e9; for (const l of TR) d = Math.min(d, lined(p, l)); return d; };
/* edge index -> crossing group id, or -1 */
export const edgeGroup = W.ped.e.map(([a, b, c]) => {
  const A = W.ped.n[a], Q = W.ped.n[b], S = samp(A, Q), nearT = Math.min(...S.map(trackD)); if (!c && nearT > 2.5) return -1; const L = Math.hypot(Q[0] - A[0], Q[1] - A[1]) || 1e-6, ux = (Q[0] - A[0]) / L, uz = (Q[1] - A[1]) / L; let best = -1, bd = nearT < 2.5 ? 7 : 2.5;
  groups.forEach((g, i) => { if (i >= W.cross.length) return; const p = g.line[0], q = g.line[g.line.length - 1], m = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, al = Math.abs(ux * (q[0] - p[0]) / m + uz * (q[1] - p[1]) / m); const d = Math.max(...S.map(s => lined(s, g.line))) + (1 - al) * 3; if (d < bd) { bd = d; best = i; } });
  if (best < 0) { const near = groups.find(g => g.own && g.pts.some(p => Math.hypot(p[0] - A[0], p[1] - A[1]) < .5 || Math.hypot(p[0] - Q[0], p[1] - Q[1]) < .5) && g.axis === (Math.abs(ux) > Math.abs(uz) ? 1 : 2)); if (near) { near.pts.push(A, Q); near.segs.push([A, Q]); near.len += L; best = near.id; } else { best = groups.length; groups.push({ id: best, own: 1, sig: false, axis: Math.abs(ux) > Math.abs(uz) ? 1 : 2, pts: [A, Q], segs: [[A, Q]], len: L, occ: 0 }); } }
  return best;
});
/* the walked pieces decide the lock area as well as the painted line */
for (const g of groups) { g.walk = g.line ? [g.line] : []; } W.ped.e.forEach(([a, b], i) => { if (edgeGroup[i] >= 0) groups[edgeGroup[i]].walk.push([W.ped.n[a], W.ped.n[b]]); });
export const groupDist = (g, p) => Math.min(...g.walk.map(l => lined(p, l)));
/* tram paths come with their crossings and junctions worked out; unmarked crossings in the detailed centre are added here */
export function blocks(line, path, len) {
  const ev = line.bl.map(([a, b, c, z, sig]) => ({ a, b, c: [...c.map(i => ({ g: groups[i], a, b })), ...z.map(j => ({ zone: j + 1, a, b }))], sig: !!sig }));
  for (const g of groups) if (g.own) { let a = null, b = null; for (let d = 0; d <= path.L; d += .5) { const p = path.at(d); if (!inCore(p[0], p[1])) { d += 1.5; continue; } if (groupDist(g, p) < 2) { if (a === null) a = d; b = d; } } if (a !== null) ev.push({ a: a - .4, b: b + .4, c: [{ g, a, b }], sig: false }); }
  ev.sort((p, q) => p.a - q.a); const o = []; for (const e of ev) { const l = o[o.length - 1]; if (l && e.a - l.b < len + 6) { l.b = Math.max(l.b, e.b); l.c.push(...e.c); l.sig = l.sig || e.sig; } else o.push({ ...e }); } return o;
}
