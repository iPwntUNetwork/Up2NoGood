import { gunzipSync } from 'fflate';
import bin from '../city.bin';
/* whole-postcode data: gzip of [header length][json header][typed arrays] */
const raw = gunzipSync(bin), hl = raw[0] | raw[1] << 8 | raw[2] << 16 | raw[3] << 24, base = 4 + hl;
export const H = JSON.parse(new TextDecoder().decode(raw.subarray(4, base)));
const buf = raw.buffer.slice(raw.byteOffset + base, raw.byteOffset + raw.byteLength), K = { i2: Int16Array, u2: Uint16Array, i4: Int32Array, u4: Uint32Array, u1: Uint8Array, f4: Float32Array };
export const arr = r => new K[r[0]](buf, r[1], r[2]);
const T = H.ter, D = new Float32Array(T.w * T.h); { const d = arr(T.d); for (let j = 0; j < T.h; j++) { let v = j ? D[(j - 1) * T.w] * 100 : 0; v += d[j * T.w]; D[j * T.w] = v / 100; for (let i = 1; i < T.w; i++) { v += d[j * T.w + i]; D[j * T.w + i] = v / 100; } } }
export function cth(x, z) { x = (x - T.x0) / T.s; z = (z - T.z0) / T.s; x = x < 0 ? 0 : x > T.w - 1.001 ? T.w - 1.001 : x; z = z < 0 ? 0 : z > T.h - 1.001 ? T.h - 1.001 : z; const i = x | 0, j = z | 0, u = x - i, v = z - j, k = j * T.w + i; return (D[k] * (1 - u) + D[k + 1] * u) * (1 - v) + (D[k + T.w] * (1 - u) + D[k + T.w + 1] * u) * v; }
