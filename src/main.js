import { LOW, LITE, MIN, HANDHELD, GPU, RESUME, keep, closed } from './quality.js';
import { stdMat } from './quality.js';
import { THREE, slim, W, th, phys, setAO, clamp, lerp, MAT, inCross, inCore } from './core.js';
import { buildGround } from './ground.js';
import { buildGeneric, finishBuildings, buildSigns, buildArt, graffiti, signCount } from './buildings.js';
import { addShopSigns, addShopfronts, EXTRA } from './shopfronts.js';
import { buildStation, buildCathedral, buildForum, buildFed } from './landmarks.js';
import { buildProps } from './props.js';
import { buildDpad } from './dpad.js';
import { buildMinimap } from './minimap.js';
import { buildOcclusion } from './occlusion.js';
import { initTiles } from './city/tiles.js';
import { initDetail } from './city/detail.js';
import { H } from './city/data.js';
import { initMarks } from './city/marks.js';
import { initCross } from './city/cross.js';
import { initRail } from './city/rail.js';
import { initMetro } from './metro/metro.js';
import { initUnder, prepUnder, punch } from './city/under.js';
import { oops, catchBoot } from './oops.js';
import { SHOPIN, ROOMIN } from './interiors.js';
import { showFits } from './flinders.js';
import ao from './ao.png'; import m1 from './art/m1.jpg'; import m2 from './art/m2.jpg'; import m3 from './art/m3.jpg'; import m4 from './art/m4.jpg'; import m5 from './art/m5.jpg'; import m6 from './art/m6.jpg'; import m7 from './art/m7.jpg'; import m8 from './art/m8.jpg';
/* hand the thread back for a moment so the browser can breathe during the build */
const paint = () => new Promise(r => setTimeout(r, 0));
const load = s => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(s === ao ? i : slim(i)); i.onerror = no; i.src = s; });

async function start() {
  const mobile = HANDHELD || LOW; // phones and tablets: lighter shadow map and pixel ratio
  const [aoImg, ...art] = await Promise.all([ao, m1, m2, m3, m4, m5, m6, m7, m8].map(load)); setAO(aoImg); await paint();
  const R = new THREE.WebGLRenderer({ antialias: !LOW, powerPreference: 'high-performance' }); document.body.appendChild(R.domElement); R.domElement.tabIndex = 0; R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.enabled = !LOW; R.shadowMap.type = LOW ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .12, LITE ? 900 : LOW ? 1300 : 2400); scene.fog = new THREE.Fog('#cfe3ef', LITE ? 110 : 200, MIN ? 440 : LITE ? 640 : LOW ? 900 : 1500);
  /* sky */
  const az = 21 * Math.PI / 180, el = 53 * Math.PI / 180, sun = new THREE.Vector3(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  const skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sun } }, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: `varying vec3 d;uniform vec3 sun;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float f(vec2 p){float a=0.,s=.5;for(int i=0;i<5;i++){a+=s*n(p);p=p*2.03+7.1;s*=.5;}return a;}
    void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(vec3(.62,.80,.90),vec3(.13,.40,.76),pow(y,.55));c=mix(c,vec3(.80,.88,.90),exp(-y*9.)*.75);if(v.y>.015){vec2 p=v.xz/(v.y+.16)*1.25;float k=f(p+3.7),k2=f(p+sun.xz*.12+3.7);float m=smoothstep(.52,.66,k)*smoothstep(.015,.16,v.y);vec3 cl=mix(vec3(.74,.81,.89),vec3(1.0,.985,.95),smoothstep(-.03,.10,k-k2+.03));c=mix(c,cl,m*.92);}float s=max(dot(v,sun),0.);c+=vec3(1.,.85,.6)*(pow(s,900.)*3.+pow(s,24.)*.13);
    #ifdef ENVSKY
    c=mix(vec3(dot(c,vec3(.3,.55,.15)))*vec3(1.03,1.,.96),c,.38);
    #endif
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(LITE ? 700 : 900, 32, 20), skyM); sky.frustumCulled = false; sky.renderOrder = -10; { const es = new THREE.Scene(); const e = new THREE.Mesh(sky.geometry, new THREE.ShaderMaterial({ side: THREE.BackSide, defines: { ENVSKY: 1 }, uniforms: skyM.uniforms, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: skyM.fragmentShader.replace('#include <tonemapping_fragment>', 'if(v.y<0.)gl_FragColor.rgb=mix(vec3(.60,.62,.60),vec3(.44,.41,.37),min(1.,-v.y*2.));').replace('#include <colorspace_fragment>', '') })); es.add(e); const pm = new THREE.PMREMGenerator(R); if (!LOW) scene.environment = pm.fromScene(es, .02, .1, 2000).texture; scene.environmentIntensity = .78; pm.dispose(); } scene.add(sky);
  { /* the clouds never move, so paint them once into a cube map and just look them up; drawn last, only where sky shows */
    const rt = new THREE.WebGLCubeRenderTarget(LITE ? 320 : LOW ? 512 : 1024, { type: THREE.HalfFloatType, generateMipmaps: false }), ss = new THREE.Scene(), cc = new THREE.CubeCamera(.1, 2000, rt), sm = new THREE.Mesh(sky.geometry, new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: skyM.uniforms, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: skyM.fragmentShader.replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '') })); ss.add(sm); cc.update(R, ss); sm.material.dispose();
    sky.material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sk: { value: rt.texture } }, vertexShader: skyM.vertexShader, fragmentShader: 'varying vec3 d;uniform samplerCube sk;void main(){gl_FragColor=vec4(textureCube(sk,vec3(-d.x,d.y,d.z)).rgb,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }); sky.renderOrder = 900; }
  if (LOW) scene.add(new THREE.AmbientLight('#dfe6ea', 1.45));
  /* light: one static, map-wide shadow bake for crisp, cheap daylight */
  const L = new THREE.DirectionalLight('#fff0d2', 3.35), ctr = new THREE.Vector3(0, 0, 0); L.position.copy(ctr).addScaledVector(sun, 420); L.target.position.copy(ctr); scene.add(L, L.target, new THREE.HemisphereLight('#f1f3f5', '#d8bd98', .95)); L.castShadow = true;
  /* a crisp shadow window that follows the player: rendered once, then again only after walking some way */
  const SR = LITE ? 78 : LOW ? 120 : 150; { L.updateMatrixWorld(); L.target.updateMatrixWorld(); const S = L.shadow.camera, M = new THREE.Matrix4().lookAt(L.position, L.target.position, S.up).setPosition(L.position).invert(); let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const x of [-SR, SR]) for (const z of [-SR, SR]) for (const y of [-7, 16]) { const v = new THREE.Vector3(ctr.x + x, y, ctr.z + z).applyMatrix4(M); a = Math.min(a, v.x); b = Math.max(b, v.x); c = Math.min(c, v.y); d = Math.max(d, v.y); } S.left = a; S.right = b; S.bottom = c; S.top = d; S.near = 10; S.far = 640; const soft = /swiftshader|llvmpipe/i.test(R.getContext().getParameter(R.getContext().RENDERER) || GPU || ''), sw = Math.min(LITE ? 768 : LOW || soft ? 2048 : mobile ? 3072 : 4096, R.capabilities.maxTextureSize); L.shadow.mapSize.set(sw, sw); L.shadow.bias = -.0005; L.shadow.normalBias = .08; L.shadow.radius = 1.6; }
  let baked = null, showAll = null; const bake = P => { if (!R.shadowMap.enabled) return; if (baked && Math.hypot(P.x - baked[0], P.z - baked[1]) < SR * (LITE ? .4 : .28)) return; baked = [P.x, P.z]; const y = th(P.x, P.z); L.target.position.set(P.x, y, P.z); L.position.copy(L.target.position).addScaledVector(sun, 420); L.updateMatrixWorld(); L.target.updateMatrixWorld(); R.shadowMap.needsUpdate = true; };
  { const sm = R.shadowMap, r0 = sm.render; /* culled objects still cast into the bake */ sm.render = (l, s, c) => { if (!sm.needsUpdate || !showAll) return r0.call(sm, l, s, c); const h = showAll(); for (const o of h) o.visible = true; r0.call(sm, l, s, c); for (const o of h) o.visible = false; }; }

  await paint(); prepUnder(); const st = buildGround(scene); buildGeneric(); buildStation(scene); buildCathedral(scene); buildForum(scene); buildFed(scene, art[2]); const sig = buildProps(scene); st.build(scene); finishBuildings(scene); const shopCount = addShopSigns(), frontCount = addShopfronts(scene); buildSigns(scene); buildArt(scene, art);
  scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh) punch(o); });
  await paint(); const city = initTiles(scene), detailC = initDetail(city, scene, W, sig); initMarks(city, scene); const under = initUnder(scene), cross = initCross(city, scene); const railway = initRail(city, scene, under); const metro = initMetro(scene, city);
  scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.matrixAutoUpdate === false) o.updateMatrix(); });

  /* ---------- the walker: a place on the ground and an eye above it ---------- */
  /* the walker: a point on the ground with an eye on top of it, nothing drawn for it */
  const P = { x: 31.3, z: 10.2, y: 0, vx: 0, vz: 0, yaw: 0, pitch: 0 }; P.y = th(P.x, P.z); city.near(P, LITE ? 170 : 260); detailC.update(P, true); const K = {}, HELD = {}, TAP = {};
  /* arrows or WASD, read by key, physical position or legacy code so tablet keyboards of every kind work.
     A press always counts for at least one step, even if it is released before the next frame. */
  const NAME = { ArrowUp: 'u', Up: 'u', w: 'u', KeyW: 'u', 38: 'u', 87: 'u', ArrowDown: 'd', Down: 'd', s: 'd', KeyS: 'd', 40: 'd', 83: 'd', ArrowLeft: 'l', Left: 'l', a: 'l', KeyA: 'l', 37: 'l', 65: 'l', ArrowRight: 'r', Right: 'r', d: 'r', KeyD: 'r', 39: 'r', 68: 'r' };
  const dirOf = e => e.ctrlKey || e.metaKey || e.altKey ? null : NAME[e.key] || NAME[(e.key || '').toLowerCase()] || NAME[e.code] || NAME[e.keyCode];
  addEventListener('keydown', e => { const k = dirOf(e); if (!k) return; K[k] = HELD[k] = 1; TAP[k] = .12; e.preventDefault(); }, { passive: false, capture: true }); addEventListener('keyup', e => { const k = NAME[e.key] || NAME[(e.key || '').toLowerCase()] || NAME[e.code] || NAME[e.keyCode]; if (!k || !HELD[k]) return; HELD[k] = 0; if (!(TAP[k] > 0)) K[k] = 0; e.preventDefault(); }, true);
  const release = dt => { for (const k in TAP) if (TAP[k] > 0) { TAP[k] -= dt; if (TAP[k] <= 0 && !HELD[k]) K[k] = 0; } };
  addEventListener('blur', () => { for (const k in K) K[k] = HELD[k] = TAP[k] = 0; });
  /* take keyboard focus on any touch or click; touch only counts as a user gesture when the finger lifts */
  const focus = () => { try { window.focus(); R.domElement.focus({ preventScroll: true }); } catch (e) { } }; for (const n of ['pointerdown', 'pointerup', 'touchend', 'click']) addEventListener(n, focus, { capture: true, passive: true }); focus();
  buildDpad(K);
  /* stand at any station by name, or on the street nearest any point */
  const go = (a, b) => { const q = metro.spot(a, b); if (!q) return false; P.x = q[0]; P.z = q[1]; P.y = q[2]; P.yaw = q[3]; P.vx = P.vz = 0; P.pitch = 0; C.sy = P.y; metro.ready(P, 170); if (metro.inCity(P.x, P.z)) city.near(P, LITE ? 170 : 260); detailC.update(P, true); baked = null; return true; };
  /* the mini map in the corner: tap it to open, arrows scroll it, tap a street to respawn there */
  const MAP = buildMinimap({ P, go });
  const RAD = .36, EYE = 1.62, WALK = 7, TURN = 2.1, C = { sy: P.y, lk: 0 };
  /* ---------- walking: nothing is drawn for the player, so the camera is the walker ---------- */
  const move = dt => {
    if (MAP.open) { MAP.pan(dt, K); return; }   /* the map has the arrows while it is open */
    const f = (K.u ? 1 : 0) - (K.d ? 1 : 0), s = (K.r ? 1 : 0) - (K.l ? 1 : 0);
    /* left and right turn on the spot; forward and back walk along whichever way he is facing */
    P.yaw += s * TURN * dt;
    const sn = Math.sin(P.yaw), cs = Math.cos(P.yaw), tx = sn * f * WALK, tz = -cs * f * WALK;
    const a = Math.min(1, dt * (f ? 9 : 12)); P.vx += (tx - P.vx) * a; P.vz += (tz - P.vz) * a;
    const k = Math.max(1, Math.ceil(Math.hypot(P.vx, P.vz) * dt / .16)); const ox = P.x, oz = P.z; for (let i = 0; i < k; i++) { const px = P.x, pz = P.z; P.x += P.vx * dt / k; P.z += P.vz * dt / k; phys.resolve(P, RAD, P.y); metro.collide(P, RAD); phys.resolve(P, RAD, P.y); const g = phys.ground(P.x, P.z, P.y), gu = phys.gu; if (g < P.y - 1.5 || g > P.y + .8) { P.x = px; P.z = pz; P.vx *= .2; P.vz *= .2; } else { P.y = g; P.u = gu; /* climb from the rails back on to a platform */ if (P.vx || P.vz) { const s = Math.hypot(P.vx, P.vz) || 1, h = phys.ground(P.x + P.vx / s * .5, P.z + P.vz / s * .5, P.y + .6), hu = phys.gu, d = h - P.y; if (d > .8 && d < 1.3 && (P.u || inCross(P.x, P.z) || (inCore(P.x, P.z) && P.z > 43) || (!metro.inCity(P.x, P.z) && metro.has(P.x, P.z)))) { P.x += P.vx / s; P.z += P.vz / s; P.y = h; P.u = hu; } } } }
    if (dt > 0) { P.vx = lerp(P.vx, (P.x - ox) / dt, .5); P.vz = lerp(P.vz, (P.z - oz) / dt, .5); }
  };
  /* drag anywhere on the picture to look up and down as well as round */
  let drag = null;
  R.domElement.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY, P.yaw, P.pitch]; try { R.domElement.setPointerCapture(e.pointerId); } catch (_) { } });
  R.domElement.addEventListener('pointermove', e => { if (!drag) return; P.yaw = drag[2] + (e.clientX - drag[0]) * .0034; P.pitch = clamp(drag[3] - (e.clientY - drag[1]) * .0028, -1.2, 1.2); });
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) R.domElement.addEventListener(n, () => { drag = null; });
  const look = new THREE.Vector3(); const view = dt => { phys.u = P.u;
    C.sy += (P.y - C.sy) * Math.min(1, dt * 14);
    /* the eye stays under a ceiling: in the tunnels, under the station, inside a shop */
    let eye = C.sy + EYE; const cg = phys.ground(P.x, P.z, P.y + 1); if (cg > -1e6 && cg > P.y + .2) eye = Math.max(eye, cg + .6);
    const ceil = phys.ceilAt(P.x, P.z, Math.max(cg, P.y) + .5); if (ceil < 1e6 && ceil > P.y + .3) eye = Math.min(eye, ceil - .22);
    /* underground the haze and the lamps take over the sky */
    let lk = 0; if (P.u) { const q = phys.ground(P.x + Math.sin(P.yaw) * 3, P.z - Math.cos(P.yaw) * 3, P.y + 1.8), w = q > -1e6 ? clamp(q - P.y, -2.4, 2.4) : 0; lk = w; }
    C.lk = (C.lk || 0) + (lk - (C.lk || 0)) * Math.min(1, dt * 4);
    cam.position.set(P.x, eye + C.lk * .5, P.z);
    const cp = Math.cos(P.pitch || 0), sn = Math.sin(P.yaw), cs = Math.cos(P.yaw);
    look.set(P.x + sn * cp * 8, eye + C.lk * .5 + Math.sin(P.pitch || 0) * 8, P.z - cs * cp * 8);
    cam.lookAt(look);
  };
  const size = () => { R.setSize(innerWidth, innerHeight); pr = wantPr; R.setPixelRatio(pr); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 76 : 62; cam.updateProjectionMatrix(); }; const maxPr = Math.min(devicePixelRatio || 1, MIN ? 1 : LOW ? 1.25 : 2); let pr = LOW ? Math.min(maxPr, Math.sqrt(6e5 / (innerWidth * innerHeight))) : maxPr, wantPr = pr; R.setPixelRatio(pr);
  /* a tablet that still cannot keep up after the picture has been made smaller gets less city drawn instead: no shader rebuilds, nothing new to upload */
  let cut = 0, starved = 0, fogCap = 1e9, viewCap = 1e9, cullFar = LITE ? 300 : LOW ? 420 : 900, mBudget = LITE ? 3 : LOW ? 6 : 5, cBudget = LITE ? 2 : 6;
  /* two steps, each a little less city drawn and a little more haze, which cost nothing but time to switch over */
  const trim = () => { cut++; fogCap = cut > 1 ? 200 : 250; viewCap = cut > 1 ? 220 : 270; cullFar = cut > 1 ? 180 : 235; mBudget = cBudget = cut > 1 ? 1 : 1.5; starved = 0; }; addEventListener('resize', size); size();
  R.domElement.addEventListener('webglcontextlost', e => e.preventDefault()); R.domElement.addEventListener('webglcontextrestored', () => { try { location.reload(); } catch (e) { } });
  /* remember the spot; if the browser throws the page away it opens there again with lighter settings */
  if (RESUME && !RESUME.u && go(RESUME.x, RESUME.z)) P.yaw = RESUME.yaw; if (HANDHELD || LITE) { keep(P); setInterval(() => document.hidden || keep(P), 4000); addEventListener('pagehide', closed); document.addEventListener('visibilitychange', () => document.hidden ? closed() : keep(P)); }
  let slow = 0, last = performance.now(), acc = 0, fn = 0, warm = 0; bake(P);
  /* ?stats: frame rate, milliseconds spent before and during drawing, draw calls, picture size */
  let dbg = null; if (/[?&]stats/.test(location.search)) { dbg = document.createElement('div'); dbg.id = 'stats'; dbg.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:calc(6px + env(safe-area-inset-top));z-index:9;padding:5px 9px;border-radius:8px;background:rgba(12,17,20,.78);color:#eaf2f6;font:600 11px/1.35 system-ui,sans-serif;text-align:center;max-width:96%;pointer-events:none'; document.body.appendChild(dbg); }
  /* the world keeps real time on slow devices: long frames are simulated in short slices */
  /* below ground: the street is not drawn, lamps replace the sun */
  const hemi = scene.children.find(o => o.isHemisphereLight), amb = scene.children.find(o => o.isAmbientLight), sunI = L.intensity, hemiI = hemi.intensity, fogA = scene.fog.color.clone(), fogB = new THREE.Color('#5a6063'), fogN = [scene.fog.near, scene.fog.far]; let dv = null; const surface = new THREE.Group(); surface.name = 'surface'; for (const o of [...scene.children]) if (!o.isLight && o !== L.target && o !== sky && !/^(under|pedestrian)/.test(o.name)) surface.add(o); scene.add(surface);
  const dive = (q, m) => { const d = q ? (m ? 2 : 1) : 0; if (d === dv) return; dv = d; surface.visible = !d; sky.visible = !d; L.intensity = d ? .35 : sunI; hemi.intensity = d ? 2.3 : hemiI; if (amb) amb.intensity = d ? 1.6 : 1.45; scene.fog.color.copy(d ? fogB : fogA); scene.fog.near = d ? 60 : fogN[0]; scene.fog.far = d ? 330 : fogN[1]; R.setClearColor(d === 1 ? '#3a3f42' : '#cfe3ef') /* a tunnel mouth still shows daylight */; };
  let tk = 0; const step = dt => { MAP.tick();  const n = Math.max(1, Math.ceil(dt / (LITE ? .1 : .05) - 1e-6)), h = dt / n; for (let i = 0; i < n; i++) { move(h); release(h); } view(dt); under.cull(P); dive(under.deep, under.mouth); if (!under.deep) { metro.update(dt, P, mBudget); const o = clamp(metro.far(P) / 300, 0, 1); scene.fog.far = Math.min(fogCap, lerp(fogN[1], MIN ? 290 : LITE ? 420 : LOW ? 700 : 1060, o)); scene.fog.near = lerp(fogN[0], LITE ? 80 : 120, o); } if (LITE) { const f = Math.min(Math.max(scene.fog.far, 330) + 15, viewCap); /* nothing past the haze is sent to the GPU */ if (Math.abs(cam.far - f) > 5) { cam.far = f; cam.updateProjectionMatrix(); } } if (LITE) railway.hall.visible = P.x > -215 && P.x < 120 && P.z > 35 && P.z < 180; if (!under.deep) { cross.show(P); cull(); showFits(P); city.more(P, cBudget); detailC.update(P); bake(P); city.cull.update(P, cullFar); } };
  const frame = now => { const raw = (now - last) / 1000; last = now;
    /* the picture size changes here, before drawing: changing it after a frame throws that frame away and leaves the canvas blank until the next one, which is the flash */
    if (Math.abs(wantPr - pr) > Math.max(.02, pr * .06)) { pr = wantPr; R.setPixelRatio(pr); }
    const t0 = performance.now(), dt = Math.max(0, Math.min(LITE ? .2 : .3, raw)); step(dt); const t1 = performance.now(); R.render(scene, cam); /* quiet resolution scaling keeps weaker GPUs smooth */ if (raw < .5) { acc += raw; fn++; } if (acc > (LOW ? 1 : 1.5)) { const fps = fn / acc, min = LITE ? .42 : LOW ? .42 : .7; if (warm++ > 0) { if (fps < 42 && wantPr > min) { wantPr = Math.max(min, wantPr * clamp(Math.sqrt(fps / 45), .7, .92)); slow = 0; } else if (fps < 26 && !LOW && ++slow > 2 && /^http/.test(location.protocol) && window.origin !== 'null') location.replace(location.pathname + '?low'); else if (fps > 57 && wantPr < maxPr * .99 && warm > 4 && warm % 6 === 0) wantPr = Math.min(wantPr * 1.08, maxPr);
      if (LITE && !MIN && warm > 5 && cut < 2 && fps < (cut ? 30 : 36) && ++starved > 2) trim(); else if (fps > 44) starved = 0;
      if (dbg) dbg.textContent = fps.toFixed(0) + ' fps  ' + (t1 - t0).toFixed(1) + '+' + (performance.now() - t1).toFixed(1) + ' ms  ' + R.info.render.calls + ' draws  ' + (R.info.render.triangles / 1000 | 0) + 'k tris  pr ' + wantPr.toFixed(2) + '  ' + (MIN ? 'min' : LITE ? 'lite' : LOW ? 'low' : 'high') + (cut ? ' cut' : '') + '  ' + (city.cull.list.filter(e => e.on).length) + '/' + city.cull.list.length + ' blocks'; } acc = 0; fn = 0; } };
  /* mobile budget: drop small props past ~95 m, and trains whenever the station hides them */
  /* three leaves an instanced mesh's bounding sphere null until something asks for it, and the frustum
     only asks during the first render — so ask here, once, before anything reads it */
  const ball = o => o.boundingSphere || (o.computeBoundingSphere && o.computeBoundingSphere(), o.boundingSphere || (o.boundingSphere = { center: new THREE.Vector3(), radius: 1e4 }));
  const small = []; if (mobile) scene.traverse(o => { if (o.isInstancedMesh && /^(bollard|bike_hoop|seat|litter_bin|planter|drinking|phone|post_box|hydrant|street_cab|bluestone|info_|wheelie|dumpster|milk|fare_|)/.test(o.name)) { const B = ball(o); small.push([o, B.center, B.radius]); } }); let tick = 0;
  /* detail by distance: far windows keep only their outward faces, far building fittings are skipped */
  const flat = new Map(), front = g => { let f = flat.get(g); if (!f) { f = g.clone(); const n = g.attributes.normal, I = []; for (let i = 0; i < g.index.count; i += 3) { const a = g.index.getX(i); if (n.getZ(a) > .5) I.push(a, g.index.getX(i + 1), g.index.getX(i + 2)); } f.setIndex(I); flat.set(g, f); } return f; };
  const occ = buildOcclusion(scene); showAll = () => { const h = []; const near = (x, z, r) => Math.hypot(x - P.x, z - P.z) < SR * 1.5 + r + 60; for (const e of occ.list) if (!e.o.visible && e.o.castShadow) h.push(e.o); for (const e of city.cull.list) if (near(e.x, e.z, e.r + 100)) for (const m of e.o) if (m && !m.visible && m.castShadow) h.push(m); return h; };
  const wins = [], fit = []; scene.traverse(o => { if (o.isInstancedMesh && /^win_/.test(o.name)) wins.push({ o, hi: o.geometry, lo: front(o.geometry), mat: o.material, room: o.material === SHOPIN ? 2 : o.material === ROOMIN ? 1 : 0, c: ball(o).center, r: ball(o).radius }); else if (o.isMesh && /^fittings/.test(o.name)) { o.geometry.computeBoundingSphere(); fit.push([o, o.geometry.boundingSphere.center, o.geometry.boundingSphere.radius]); } });
  const detail = () => { for (const w of wins) { const e = Math.hypot(w.c.x - P.x, w.c.z - P.z) - w.r; w.o.geometry = e > (mobile ? 12 : 45) ? w.lo : w.hi; if (LOW) { if (w.room) w.o.material = e < (w.room === 2 ? 15 : -8) ? w.mat : MAT.glass; else w.o.userData.far = e >= 75; } } for (const [o, c, r] of fit) o.userData.far = Math.hypot(c.x - P.x, c.z - P.z) - r >= (LOW ? 20 : mobile ? 45 : 110); };
  const cull = () => { if (tick++ % 10) return; detail(); { for (const [o, c, r] of small) o.userData.far = Math.hypot(c.x - P.x, c.z - P.z) - r >= (LOW ? 55 : 95); for (const e of occ.list) if (e.o.userData.far) e.o.visible = false; occ.update(P); } };
  /* the GPU has its own copy of everything that never changes: let go of ours */
  if (LITE) { const drop = function () { this.array = null; }; scene.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o.matrixAutoUpdate) return; let r = o; while (r.parent && r.parent !== scene && r.parent !== surface) r = r.parent; if (!/^(station|fittings|buildings|city|fed_square|under|forum|streets|cathedral|street_infrastructure|ground|terrain)/.test(r.name)) return; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); for (const k in g.attributes) if (g.attributes[k].isBufferAttribute) g.attributes[k].onUpload(drop); if (g.index) g.index.onUpload(drop); }); }
  await paint(); step(.016);
  /* draw one frame before the loop takes over */
  try { R.render(scene, cam); } catch (e) { console.error(e); }
  /* developer hooks for the next stage: graffiti layers bind to named wall panels */
  /* ---------- layers ----------
     Everything in the world hangs off a named group: ground, streets, buildings, station, under,
     metro and so on. `layers` lists them, and `layer(name)` hands one back, making it on the first
     call. A group made this way is parented to the same `surface` the city sits in, so it gets the
     underground cut-away, the shadow bake and the culling for free — the place to stack a feature
     layer on the map without touching any of the builders. */
  const made = new Map();
  const layer = name => {
    let g = made.get(name);
    if (!g) {
      scene.traverse(o => { if (!g && o.name === name && o !== surface) g = o; });
      if (!g) { g = new THREE.Group(); g.name = name; surface.add(g); }
      made.set(name, g);
    }
    return g;
  };
  const layers = () => {
    const m = {};
    for (const o of scene.children) if (o.name && o !== surface) m[o.name] = o;
    for (const o of surface.children) if (o.name && o.isGroup) m[o.name] = o;
    return m;
  };

  /* the whole product is this: the world, and the walker in it */
  window.melbourne = { go, metro, minimap: MAP, layer, layers, signs: { total: signCount(), shops: shopCount, fronts: frontCount, extra: EXTRA.length }, under, underData: H.under, railData: H.rail, crossData: H.sx, city, detail: detailC, THREE, scene, camera: cam, renderer: R, player: P, physics: phys, keys: K, step, occlusion: occ, quality: { low: LOW, lite: LITE, min: MIN, gpu: GPU, get ratio() { return pr; } }, manual: false, graffiti: { surfaces: graffiti.surfaces, baseArt: graffiti.art, apply(id, image) { const m = graffiti.surfaces.get(id); if (!m) return null; const t = image && image.isTexture ? image : new THREE.CanvasTexture(image); t.colorSpace = THREE.SRGBColorSpace; m.material = stdMat({ map: t, transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 }); m.receiveShadow = true; m.visible = true; return m; }, clear(id) { const m = graffiti.surfaces.get(id); if (m) m.visible = false; } } };
  /* no startup page: the first frame is drawn above, the loop takes over here */
  /* a frame that throws is reported, not repeated forever in silence */
  let frameErrors = 0;
  R.setAnimationLoop(t => { try { if (!window.melbourne.manual) frame(t); } catch (e) { if (frameErrors++ < 3) oops('stopped drawing', e); } });
}
/* there is no startup page to wait for: the map itself is the whole document, so go straight in.
   Anything that goes wrong is left in the console. */
catchBoot(); start().catch(e => oops('did not start', e));
