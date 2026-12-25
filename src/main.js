import { LOW, LITE, MIN, HANDHELD, GPU, RESUME, keep, closed } from './quality.js';
import { stdMat } from './quality.js';
import { THREE, slim, W, th, phys, setAO, clamp, lerp, MAT, inCross, inCore } from './core.js';
import { buildGround } from './ground.js';
import { buildGeneric, finishBuildings, buildSigns, buildArt, graffiti } from './buildings.js';
import { buildStation, buildCathedral, buildForum, buildFed } from './landmarks.js';
import { buildVehicles } from './vehicles.js';
import { buildPeople } from './people.js';
import { buildProps } from './props.js';
import { buildMinimap } from './minimap.js';
import { buildDpad } from './dpad.js';
import { stride } from './game/run.js';
import { unlock, sfx, engine } from './audio.js';
import { buildOcclusion } from './occlusion.js';
import { initTiles } from './city/tiles.js';
import { initDetail } from './city/detail.js';
import { H } from './city/data.js';
import { initMarks } from './city/marks.js';
import { initCross } from './city/cross.js';
import { initRail } from './city/rail.js';
import { initRides } from './city/rides.js';
import { initMetro } from './metro/metro.js';
import { buildMapView } from './metro/mapview.js';
import { startGame, updateGame } from './game.js';
import { stepWalk } from './game/kin.js';
import { bootStep, bootFail, bootWatch, bootDone, bootYield } from './boot.js';
import { initUnder, prepUnder, punch } from './city/under.js';
import { SHOPIN, ROOMIN } from './interiors.js';
import { showFits } from './flinders.js';
import ao from './ao.png'; import m1 from './art/m1.jpg'; import m2 from './art/m2.jpg'; import m3 from './art/m3.jpg'; import m4 from './art/m4.jpg'; import m5 from './art/m5.jpg'; import m6 from './art/m6.jpg'; import m7 from './art/m7.jpg'; import m8 from './art/m8.jpg';
const load = s => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(s === ao ? i : slim(i)); i.onerror = no; i.src = s; });

async function start() {
  bootStep('engine started'); const mobile = HANDHELD || LOW; // phones and tablets: lighter shadow map and pixel ratio
  const [aoImg, ...art] = await Promise.all([ao, m1, m2, m3, m4, m5, m6, m7, m8].map(load)); setAO(aoImg); bootStep('artwork and signs loaded'); await bootYield();
  const R = new THREE.WebGLRenderer({ antialias: !LOW, powerPreference: 'high-performance' }); document.body.appendChild(R.domElement); R.domElement.tabIndex = 0; bootStep(THREE.REVISION ? 'webgl ready (' + (LITE ? 'lite' : LOW ? 'low' : 'full') + ')' : 'webgl ready'); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.enabled = !MIN; R.shadowMap.type = LOW ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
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
  let baked = null, showAll = null; const bake = P => { if (baked && Math.hypot(P.x - baked[0], P.z - baked[1]) < SR * (LITE ? .4 : .28)) return; baked = [P.x, P.z]; const y = th(P.x, P.z); L.target.position.set(P.x, y, P.z); L.position.copy(L.target.position).addScaledVector(sun, 420); L.updateMatrixWorld(); L.target.updateMatrixWorld(); R.shadowMap.needsUpdate = true; };
  { const sm = R.shadowMap, r0 = sm.render; /* culled objects still cast into the bake */ sm.render = (l, s, c) => { if (!sm.needsUpdate || !showAll) return r0.call(sm, l, s, c); const h = showAll(); for (const o of h) o.visible = true; r0.call(sm, l, s, c); for (const o of h) o.visible = false; }; }

  bootStep('building the city'); await bootYield(); prepUnder(); const st = buildGround(scene); buildGeneric(); buildStation(scene); buildCathedral(scene); buildForum(scene); buildFed(scene, art[2]); const sig = buildProps(scene); st.build(scene); finishBuildings(scene); buildSigns(scene); buildArt(scene, art); const veh = buildVehicles(scene), ppl = buildPeople(scene);
  scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh) punch(o); });
  bootStep('laying tiles, streets, stations'); await bootYield(); const city = initTiles(scene), detailC = initDetail(city, scene, W, sig); initMarks(city, scene); const under = initUnder(scene), cross = initCross(city, scene); const railway = initRail(city, scene, under); const rides = initRides(scene), metro = initMetro(scene, city, veh); metro.rides = rides;
  scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.matrixAutoUpdate === false) o.updateMatrix(); });

  /* ---------- invisible player origin ---------- */
  const P = { x: 31.3, z: 10.2, y: 0, vx: 0, vz: 0, yaw: 0, w: 0, run: 0, cx: 31.3, cz: 15 }; P.y = th(P.x, P.z); city.near(P, LITE ? 170 : 260); detailC.update(P, true); const K = {}, HELD = {}, TAP = {};
  /* arrows or WASD, read by key, physical position or legacy code so tablet keyboards of every kind work.
     A press always counts for at least one step, even if it is released before the next frame. */
  const NAME = { ArrowUp: 'u', Up: 'u', w: 'u', KeyW: 'u', 38: 'u', 87: 'u', ArrowDown: 'd', Down: 'd', 40: 'd', ArrowLeft: 'l', Left: 'l', 37: 'l', ArrowRight: 'r', Right: 'r', d: 'r', KeyD: 'r', 39: 'r', 68: 'r', q: 'l', KeyQ: 'l', 81: 'l', x: 'd', KeyX: 'd', 88: 'd' };
  const dirOf = e => e.ctrlKey || e.metaKey || e.altKey ? null : NAME[e.key] || NAME[(e.key || '').toLowerCase()] || NAME[e.code] || NAME[e.keyCode];
  addEventListener('keydown', e => { const k = dirOf(e); if (!k) return; K[k] = HELD[k] = 1; TAP[k] = .12; e.preventDefault(); }, { passive: false, capture: true }); addEventListener('keyup', e => { const k = NAME[e.key] || NAME[(e.key || '').toLowerCase()] || NAME[e.code] || NAME[e.keyCode]; if (!k || !HELD[k]) return; HELD[k] = 0; if (!(TAP[k] > 0)) K[k] = 0; e.preventDefault(); }, true);
  const release = dt => { for (const k in TAP) if (TAP[k] > 0) { TAP[k] -= dt; if (TAP[k] <= 0 && !HELD[k]) K[k] = 0; } };
  addEventListener('blur', () => { for (const k in K) K[k] = HELD[k] = TAP[k] = 0; });
  /* take keyboard focus on any touch or click; touch only counts as a user gesture when the finger lifts */
  const focus = () => { try { window.focus(); R.domElement.focus({ preventScroll: true }); } catch (e) { } }; for (const n of ['pointerdown', 'pointerup', 'touchend', 'click']) addEventListener(n, focus, { capture: true, passive: true }); focus();
  buildDpad(K); const map = buildMinimap(metro);
  /* stand at any station by name, or on the street nearest any point */
  const go = (a, b) => { const q = metro.spot(a, b); if (!q) return false; P.x = q[0]; P.z = q[1]; P.y = q[2]; P.yaw = q[3]; P.u = 0; P.vx = P.vz = P.w = P.run = 0; P.cx = P.x; P.cz = P.z; C.sy = P.y; C.d = 4.7; metro.ready(P, 170); if (metro.inCity(P.x, P.z)) city.near(P, LITE ? 170 : 260); detailC.update(P, true); baked = null; return true; };
  const chart = buildMapView(metro, P, go); map.el.addEventListener('click', () => chart.show());
  const RAD = .36, C = { y: P.y, d: 4.7, yaw: 0, sy: P.y };
  const move = dt => {
    const f = (K.u ? 1 : 0) - (K.d ? 1 : 0), s = (K.r ? 1 : 0) - (K.l ? 1 : 0); const sp = stride(K, P, dt, f);
    /* left/right walks sideways while the fixed chase camera swings round behind */
    const tw = s * (f ? 1.45 : 1.75); P.w += (tw - P.w) * Math.min(1, dt * 7); P.yaw += P.w * dt; const n = Math.hypot(f, s * .6) || 1, sn = Math.sin(P.yaw), cs = Math.cos(P.yaw), tx = (sn * f + cs * s * .6) / n * sp * (f || s ? 1 : 0), tz = (-cs * f + sn * s * .6) / n * sp * (f || s ? 1 : 0); const a = Math.min(1, dt * (f || s ? 8 : 11)); P.vx += (tx - P.vx) * a; P.vz += (tz - P.vz) * a;
    const k = Math.max(1, Math.ceil(Math.hypot(P.vx, P.vz) * dt / .16)); const ox = P.x, oz = P.z; for (let i = 0; i < k; i++) { const px = P.x, pz = P.z; P.x += P.vx * dt / k; P.z += P.vz * dt / k; phys.resolve(P, RAD, P.y); veh.collide(P, RAD); rides.collide(P, RAD); metro.collide(P, RAD); under.collide(P, RAD); phys.resolve(P, RAD, P.y); const g = phys.ground(P.x, P.z, P.y), gu = phys.gu; if (P.up ? g > P.y + .25 : (g < P.y - 1.5 || g > P.y + .8)) { P.x = px; P.z = pz; P.vx *= .2; P.vz *= .2; } else if (!P.up) { P.y = g; P.u = gu; /* climb from the rails back on to a platform */ if (P.vx || P.vz) { const s = Math.hypot(P.vx, P.vz) || 1, h = phys.ground(P.x + P.vx / s * .5, P.z + P.vz / s * .5, P.y + .6), hu = phys.gu, d = h - P.y; if (d > .8 && d < 1.3 && (P.u || inCross(P.x, P.z) || (inCore(P.x, P.z) && P.z > 43) || (!metro.inCity(P.x, P.z) && metro.has(P.x, P.z)))) { P.x += P.vx / s * .5; P.z += P.vz / s * .5; P.y = h; P.u = hu; } } } } /* jump, crouch and roll, and the arc back down on to whatever is under him */
    stepWalk(P, K, phys, dt); if (P.took) { P.took = 0; sfx('step', { vol: .45, gap: .05 }); } if (P.land) { P.land = 0; sfx('land', { vol: .3, gap: .1 }); }
    if (dt > 0) { P.vx = lerp(P.vx, (P.x - ox) / dt, .5); P.vz = lerp(P.vz, (P.z - oz) / dt, .5); }
  };
  const look = new THREE.Vector3(); const view = dt => { phys.u = P.u;
    C.sy += (P.y - C.sy) * Math.min(1, dt * 9);
    /* stand still for a few seconds and the camera drifts round to the front, so the cap, the
       sunglasses and the bandana are actually visible. Any movement swings it straight back. */
    const spd = Math.hypot(P.vx || 0, P.vz || 0);
    C.still = spd < .2 && !P.u ? (C.still || 0) + dt : 0;
    const spinWanted = C.still > 4.5 ? Math.PI * .78 : 0;
    C.spin = (C.spin || 0) + (spinWanted - (C.spin || 0)) * Math.min(1, dt * (spinWanted > (C.spin || 0) ? .85 : 2.4));
    if (Math.abs(C.spin) < .004) C.spin = 0;
    const sp = C.spin, sn = Math.sin(P.yaw + sp), cs = Math.cos(P.yaw + sp), D = 4.7 * (1 - .64 * Math.min(1, sp / (Math.PI * .78))), hy = C.sy + 1.55 - .68 * (P.cr || 0); let fr = 1; for (const o of [-.28, 0, .28]) fr = Math.min(fr, phys.ray(P.x + cs * o * .6, P.z + sn * o * .6, (-sn * (D + .35) + cs * o), (cs * (D + .35) + sn * o), hy + .5)); const want = clamp(fr * (D + .35) - .35, .35, D); C.d += (want - C.d) * (want < C.d ? Math.min(1, dt * 22) : Math.min(1, dt * 3.5)); if (want < C.d - .6) C.d = want + .1; const t = C.d / 4.7; const cx = P.x - sn * C.d, cz = P.z + cs * C.d;
    /* when it has swung round, sit near his eye line instead of looking down from above */
    const near = Math.min(1, sp / (Math.PI * .78));
    let cy = (hy + .35 + .95 * t) * (1 - near) + (C.sy + 1.60 - .68 * (P.cr || 0)) * near; const cg = phys.ground(cx, cz, P.y + 1); cy = Math.max(cy, cg + .6); let lk = 0; if (P.u) { cy = Math.min(cy, phys.ceilAt(cx, cz, Math.max(cg, P.y - 4) + .5) - .3); const q = phys.ground(P.x + sn * 3, P.z - cs * 3, P.y + 1.8), w = q > -1e6 ? clamp(q - P.y, -2.4, 2.4) : 0; lk = w; } C.lk = (C.lk || 0) + (lk - (C.lk || 0)) * Math.min(1, dt * 4); cam.position.set(cx, cy, cz); P.cx = cx; P.cz = cz; const fw = 1 - Math.min(1, sp / (Math.PI * .4));
    look.set(P.x + sn * 7 * fw, hy + .22 + C.lk * 1.6 - (1 - fw) * .34, P.z - cs * 7 * fw); cam.lookAt(look);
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
  let tk = 0; const step = dt => { const n = Math.max(1, Math.ceil(dt / (LITE ? .1 : .05) - 1e-6)), h = dt / n; for (let i = 0; i < n; i++) { move(h); release(h); veh.update(h, P, sig, ppl.list); under.update(h, P); sig.update(h); ppl.update(h, P, sig, veh); } view(dt); under.cull(P); dive(under.deep, under.mouth); if (!under.deep) { metro.update(dt, P, mBudget); const o = clamp(metro.far(P) / 300, 0, 1); scene.fog.far = Math.min(fogCap, lerp(fogN[1], MIN ? 290 : LITE ? 420 : LOW ? 700 : 1060, o)); scene.fog.near = lerp(fogN[0], LITE ? 80 : 120, o); } if (LITE) { const f = Math.min(Math.max(scene.fog.far, 330) + 15, viewCap); /* nothing past the haze is sent to the GPU */ if (Math.abs(cam.far - f) > 5) { cam.far = f; cam.updateProjectionMatrix(); } } if (LITE) railway.hall.visible = P.x > -215 && P.x < 120 && P.z > 35 && P.z < 180; under.show(P); veh.show(P); ppl.cull(cam); if (!under.deep) { cross.show(P); cull(); showFits(P); city.more(P, cBudget); detailC.update(P); rides.update(P); bake(P); city.cull.update(P, cullFar); } if (!LOW) map.update(P, rides); else { const T = performance.now(); if (T - tk > (LITE ? 150 : 110)) { tk = T; map.update(P, rides); } } };
  const frame = now => { const raw = (now - last) / 1000; last = now;
    /* the picture size changes here, before drawing: changing it after a frame throws that frame away and leaves the canvas blank until the next one, which is the flash */
    if (Math.abs(wantPr - pr) > Math.max(.02, pr * .06)) { pr = wantPr; R.setPixelRatio(pr); }
    const t0 = performance.now(), dt = Math.max(0, Math.min(LITE ? .2 : .3, raw)); step(dt); updateGame(dt, window.melbourne); const t1 = performance.now(); R.render(scene, cam); /* quiet resolution scaling keeps weaker GPUs smooth */ if (raw < .5) { acc += raw; fn++; } if (acc > (LOW ? 1 : 1.5)) { const fps = fn / acc, min = LITE ? .42 : LOW ? .42 : .7; if (warm++ > 0) { if (fps < 42 && wantPr > min) { wantPr = Math.max(min, wantPr * clamp(Math.sqrt(fps / 45), .7, .92)); slow = 0; } else if (fps < 26 && !LOW && ++slow > 2 && /^http/.test(location.protocol) && window.origin !== 'null') location.replace(location.pathname + '?low'); else if (fps > 57 && wantPr < maxPr * .99 && warm > 4 && warm % 6 === 0) wantPr = Math.min(wantPr * 1.08, maxPr);
      if (LITE && !MIN && warm > 5 && cut < 2 && fps < (cut ? 30 : 36) && ++starved > 2) trim(); else if (fps > 44) starved = 0;
      if (dbg) dbg.textContent = fps.toFixed(0) + ' fps  ' + (t1 - t0).toFixed(1) + '+' + (performance.now() - t1).toFixed(1) + ' ms  ' + R.info.render.calls + ' draws  ' + (R.info.render.triangles / 1000 | 0) + 'k tris  pr ' + wantPr.toFixed(2) + '  ' + (MIN ? 'min' : LITE ? 'lite' : LOW ? 'low' : 'high') + (cut ? ' cut' : '') + '  ' + (city.cull.list.filter(e => e.on).length) + '/' + city.cull.list.length + ' blocks'; } acc = 0; fn = 0; } };
  /* mobile budget: drop small props past ~95 m, and trains whenever the station hides them */
  const small = []; if (mobile) scene.traverse(o => { if (o.isInstancedMesh && /^(bollard|bike_hoop|seat|litter_bin|planter|drinking|phone|post_box|hydrant|street_cab|bluestone|info_|wheelie|dumpster|milk|fare_|car:|van:)/.test(o.name)) small.push([o, o.boundingSphere.center, o.boundingSphere.radius]); }); let tick = 0;
  /* detail by distance: far windows keep only their outward faces, far building fittings are skipped */
  const flat = new Map(), front = g => { let f = flat.get(g); if (!f) { f = g.clone(); const n = g.attributes.normal, I = []; for (let i = 0; i < g.index.count; i += 3) { const a = g.index.getX(i); if (n.getZ(a) > .5) I.push(a, g.index.getX(i + 1), g.index.getX(i + 2)); } f.setIndex(I); flat.set(g, f); } return f; };
  const occ = buildOcclusion(scene); showAll = () => { const h = []; const near = (x, z, r) => Math.hypot(x - P.x, z - P.z) < SR * 1.5 + r + 60; for (const e of occ.list) if (!e.o.visible && e.o.castShadow) h.push(e.o); for (const e of city.cull.list) if (near(e.x, e.z, e.r + 100)) for (const m of e.o) if (m && !m.visible && m.castShadow) h.push(m); return h; };
  const wins = [], fit = []; scene.traverse(o => { if (o.isInstancedMesh && /^win_/.test(o.name)) wins.push({ o, hi: o.geometry, lo: front(o.geometry), mat: o.material, room: o.material === SHOPIN ? 2 : o.material === ROOMIN ? 1 : 0, c: o.boundingSphere.center, r: o.boundingSphere.radius }); else if (o.isMesh && /^fittings/.test(o.name)) { o.geometry.computeBoundingSphere(); fit.push([o, o.geometry.boundingSphere.center, o.geometry.boundingSphere.radius]); } });
  const detail = () => { for (const w of wins) { const e = Math.hypot(w.c.x - P.x, w.c.z - P.z) - w.r; w.o.geometry = e > (mobile ? 12 : 45) ? w.lo : w.hi; if (LOW) { if (w.room) w.o.material = e < (w.room === 2 ? 15 : -8) ? w.mat : MAT.glass; else w.o.userData.far = e >= 75; } } for (const [o, c, r] of fit) o.userData.far = Math.hypot(c.x - P.x, c.z - P.z) - r >= (LOW ? 20 : mobile ? 45 : 110); };
  const cull = () => { if (tick++ % 10) return; detail(); { for (const [o, c, r] of small) o.userData.far = Math.hypot(c.x - P.x, c.z - P.z) - r >= (LOW ? 55 : 95); for (const e of occ.list) if (e.o.userData.far) e.o.visible = false; occ.update(P); } const seen = P.x < -155 && P.z > 43 || under.hall; for (const t of veh.trains) for (const c of t.cars) c.o.visible = seen; };
  /* the GPU has its own copy of everything that never changes: let go of ours */
  if (LITE) { const drop = function () { this.array = null; }; scene.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o.matrixAutoUpdate) return; let r = o; while (r.parent && r.parent !== scene && r.parent !== surface) r = r.parent; if (!/^(station|fittings|buildings|city|fed_square|under|forum|streets|cathedral|street_infrastructure|ground|terrain)/.test(r.name)) return; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); for (const k in g.attributes) if (g.attributes[k].isBufferAttribute) g.attributes[k].onUpload(drop); if (g.index) g.index.onUpload(drop); }); }
  bootStep('first frame'); await bootYield(); step(.016);
  /* show a real picture behind the splash before it fades, so nothing flashes blue */
  try { R.render(scene, cam); } catch (e) { console.error(e); }
  /* developer hooks for the next stage: graffiti layers bind to named wall panels */
  window.melbourne = { rides, metro, map: chart, go, under, underData: H.under, railData: H.rail, crossData: H.sx, city, detail: detailC, THREE, scene, camera: cam, renderer: R, player: P, physics: phys, keys: K, step, vehicles: veh, people: ppl, signals: sig, occlusion: occ, quality: { low: LOW, lite: LITE, min: MIN, gpu: GPU, get ratio() { return pr; } }, manual: false, graffiti: { surfaces: graffiti.surfaces, baseArt: graffiti.art, apply(id, image) { const m = graffiti.surfaces.get(id); if (!m) return null; const t = image && image.isTexture ? image : new THREE.CanvasTexture(image); t.colorSpace = THREE.SRGBColorSpace; m.material = stdMat({ map: t, transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 }); m.receiveShadow = true; m.visible = true; return m; }, clear(id) { const m = graffiti.surfaces.get(id); if (m) m.visible = false; } } };
  startGame(window.melbourne);
  bootStep('ready'); bootDone(); sfx('open', { vol: .7 });
  R.setAnimationLoop(t => { if (!window.melbourne.manual && !window.melbourne.map.open) frame(t); });
}
/* the startup page is already parsed and painted before this script runs, so start straight away;
   anything that goes wrong lands on the page instead of leaving the splash up with no reason */
bootWatch(); start().catch(e => { console.error(e); bootFail(e); });
