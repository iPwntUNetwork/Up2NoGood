/* Is this point inside a building?
   A point test alone calls the middle of a hollow building "clear": nothing moves a body that is
   standing three metres from every wall, so a busted player was left inside an empty shell on
   Flinders Lane. The footprints (city tiles plus the hand-modelled landmarks) are indexed on a
   coarse grid and built once, the first time anybody asks. */
import { H, arr } from './data.js';
import W from '../world.json';
const IDX = (() => {
  let built = null;
  const S = 40;
  const build = () => {
    const G = new Map(), bb = [], flat = [], off = [0];
    const add = r => {
      if (!r || r.length < 3) return;
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const q of r) { const x = q[0], z = q[1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      const k = bb.length / 4;
      bb.push(x0, x1, z0, z1);
      for (const q of r) flat.push(q[0], q[1]);
      off.push(off[off.length - 1] + r.length);
      for (let i = Math.floor(x0 / S); i <= Math.floor(x1 / S); i++) for (let j = Math.floor(z0 / S); j <= Math.floor(z1 / S); j++) {
        const key = i * 8192 + j, a = G.get(key); if (a) a.push(k); else G.set(key, [k]);
      }
    };
    try {
      const rows = arr(H.b.rows), XY = arr(H.b.xy); let p = 0;
      for (let k = 0; k < H.b.n; k++) {
        const o = k * 8, n = rows[o], nh = rows[o + 1], r = [];
        for (let i = 0; i < n; i++) { r.push([XY[p] / 20, XY[p + 1] / 20]); p += 2; }
        for (let q = 0; q < nh; q++) { const m = XY[p]; p += 1 + m * 2; }
        add(r);
      }
    } catch (e) { console.error('building index', e); }
    for (const b of (W.buildings || [])) if (b && b.r) add(b.r);
    return { G, P: new Float32Array(flat), O: new Int32Array(off), B: new Float32Array(bb) };
  };
  return {
    inside(x, z, pad = 0) {
      if (!built) built = build();
      const a = built.G.get(Math.floor(x / S) * 8192 + Math.floor(z / S));
      if (!a) return false;
      const { P, O, B } = built;
      for (let i = 0; i < a.length; i++) {
        const k = a[i], o = k * 4;
        if (x < B[o] - pad || x > B[o + 1] + pad || z < B[o + 2] - pad || z > B[o + 3] + pad) continue;
        const s = O[k], e = O[k + 1];
        let c = false;
        for (let j = s, q = e - 1; j < e; q = j++) {
          const ax = P[j * 2], az = P[j * 2 + 1], bx = P[q * 2], bz = P[q * 2 + 1];
          if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c;
        }
        if (c) return true;
      }
      return false;
    },
  };
})();

export const inBuilding = (x, z, pad = 0) => IDX.inside(x, z, pad);
