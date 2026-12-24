import { phys, th } from '../core.js';
/* Horizon culling for big things. From the player, 240 rays walk outward through the street plan and note how high the
   nearer roofs stand above the eye. A tile is skipped when it is below that skyline in every direction it covers. */
const N = 240, ST = 16, K = 30, R = ST * K, hor = new Float32Array(N * K), TAU = Math.PI * 2;
function ray(n, x, z, y) {
  const a = n / N * TAU, dx = Math.cos(a), dz = Math.sin(a), o = n * K; let i = Math.floor(x / 4), j = Math.floor(z / 4); const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, tx = Math.abs(4 / dx), tz = Math.abs(4 / dz); let mx = ((dx > 0 ? (i + 1) * 4 - x : x - i * 4)) / Math.abs(dx || 1e-9), mz = ((dz > 0 ? (j + 1) * 4 - z : z - j * 4)) / Math.abs(dz || 1e-9), t = 0; for (let k = 0; k < K; k++) hor[o + k] = -9;
  while (t < R) { const c = phys.cells.get(i * 65536 + j); if (c) for (const s of c) { if (s.t || !s.cam || s.u || s.y1 < y || s.y1 === 98) continue; const ex = s.bx - s.ax, ez = s.bz - s.az, d = dx * ez - dz * ex; if (d < 1e-9 && d > -1e-9) continue; const qx = s.ax - x, qz = s.az - z, u = (qx * ez - qz * ex) / d; if (u < 1 || u > R) continue; const v = (qx * dz - qz * dx) / d; if (v < 0 || v > 1) continue; const k = Math.min(K - 1, Math.ceil(u / ST)), g = (s.y1 - y) / u; if (g > hor[o + k]) hor[o + k] = g; } if (mx < mz) { t = mx; mx += tx; i += si; } else { t = mz; mz += tz; j += sj; } }
  for (let k = 1; k < K; k++) if (hor[o + k - 1] > hor[o + k]) hor[o + k] = hor[o + k - 1];
}
export function culler() {
  const list = []; let next = 0, ox = 1e9, oz = 1e9, oy = 0, nx = 0, nz = 0, ny = 0; hor.fill(-9);
  /* e: {o: meshes, x, z, r (half size), top()} */
  const test = (e, far) => { const dx = e.x - ox, dz = e.z - oz, d = Math.hypot(dx, dz), dn = d - e.r; if (dn > far && (e.top - oy) / dn < .12) return false; if (dn < 40) return true; const h = Math.min(K - 1, Math.floor((dn - 8) / ST)), g = (e.top - oy + 1) / dn, w = Math.asin(Math.min(1, e.r / d)), a = Math.atan2(dz, dx), i0 = Math.floor((a - w) / TAU * N) - 1, i1 = Math.ceil((a + w) / TAU * N) + 1; for (let i = i0; i <= i1; i++) if (hor[((i % N + N) % N) * K + h] < g) return true; return false; };
  return { list, add(o, x, z, r, top) { const e = { o, x, z, r, top, on: true }; list.push(e); return e; }, dirty: true,
    /* spread the rays over a few frames, then judge every tile once */
    update(P, far, all) { if (all) next = 0; if (next === 0) { if (!all && !this.dirty && Math.hypot(P.x - ox, P.z - oz) < 3) return; nx = P.x; nz = P.z; ny = P.y + 2.6; } const n = all ? N : 40; for (let i = 0; i < n && next < N; i++) ray(next++, nx, nz, ny); if (next < N) return; next = 0; ox = nx; oz = nz; oy = ny; this.dirty = false; for (const e of list) e.on = test(e, far); this.apply(); },
    apply(hide) { for (const e of list) for (const m of e.o) if (m) m.visible = !hide && e.on && !m.userData.far; } };
}
