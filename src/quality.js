import * as THREE from 'three';
/* Three render tiers. LITE is what every phone and tablet gets: LOW, plus only the nearby part of the city in memory, small textures and plain trees.
   MIN is LITE cut further, used by itself after the browser has run out of memory and thrown the page away.
   Two older tiers: LOW is for weaker phones and tablets: diffuse shading, light shadows, no reflections.
   Add ?lite, ?low or ?high to the address to force one. */
const gpu = (() => { try { const c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl'), e = g.getExtension('WEBGL_debug_renderer_info'); const n = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER) || ''); g.getExtension('WEBGL_lose_context')?.loseContext(); return n; } catch (e) { return ''; } })();
export const TOUCH = matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints > 0, HANDHELD = matchMedia('(pointer: coarse)').matches || /Android|iPad|iPhone|Mobile|Silk/i.test(navigator.userAgent);
const q = (location.search + location.hash).toLowerCase();
export const LITE = /high|low/.test(q) ? false : /lite|min/.test(q) || HANDHELD, LOW = LITE || /low/.test(q), GPU = gpu;
/* where the player was, so a page the browser killed comes back to the same spot */
const KEY = 'melbourne-3d', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } }, write = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { } };
const was = read(), died = !!was && was.open && Date.now() - was.at < 45000; let kills = died ? (was.kills || 0) + 1 : 0;
export const MIN = LITE && (/min/.test(q) || kills > 0), RESUME = died && kills < 3 ? was : null;
export const keep = P => write({ open: 1, at: Date.now(), kills, x: P.x, z: P.z, yaw: P.yaw, u: P.u }), closed = () => write({ open: 0 });
/* a long quiet spell means the lighter settings are holding */
setTimeout(() => { if (kills > 1) kills = 1; }, 120000);
const DROP = ['roughness', 'metalness', 'envMapIntensity', 'bumpMap', 'bumpScale'];
export function stdMat(o) { if (!LOW) return new THREE.MeshStandardMaterial(o); const k = { ...o }; for (const d of DROP) delete k[d]; return new THREE.MeshLambertMaterial(k); }
/* four-tap smoothed shadow lookup in place of the unfiltered one */
if (LOW) THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/shadow = texture2DCompare\( shadowMap, shadowCoord\.xy, shadowCoord\.z \);/, `vec2 tx = shadowCoord.xy * shadowMapSize - .5, f4 = fract(tx), b4 = (floor(tx) + .5) / shadowMapSize, s4 = 1. / shadowMapSize;
			shadow = mix(mix(texture2DCompare(shadowMap, b4, shadowCoord.z), texture2DCompare(shadowMap, b4 + vec2(s4.x, 0.), shadowCoord.z), f4.x), mix(texture2DCompare(shadowMap, b4 + vec2(0., s4.y), shadowCoord.z), texture2DCompare(shadowMap, b4 + s4, shadowCoord.z), f4.x), f4.y);`);
