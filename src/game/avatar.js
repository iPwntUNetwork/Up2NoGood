/* The player's body.
   The game used to have an invisible player: the camera rode 4.7 m behind a point in space,
   so nothing about the character could be seen. This builds him: 25, pale, in an "Old Souls"
   cap, Burberry BE4291 sunglasses, a skull-print bandana over the nose and mouth, a navy
   Ralph Lauren Polo hoody with the pony on the chest, navy Nautica shorts and white/orange
   Off-White 3.0s. He is a small skeleton of groups (hips, chest, head, two arms, two legs,
   two shins) so he walks with a swing instead of sliding along.
   Built from the same Batch toolkit as the city and lit by the same materials, so he sits in
   the scene rather than on top of it. The model faces +z; the walker's forward is
   (sin yaw, -cos yaw), so rotation.y = PI - yaw.
   Note: Batch.rev profiles must run bottom to top or the normals come out inside-out. */
import { THREE, Batch, MAT, geosOf } from '../core.js';
import { LITE } from '../quality.js';

export const LOOK = {
  skin: '#eec6a4', skinD: '#dcae8b', hair: '#3a2a1e',
  cap: '#15161a', capInk: '#efe3c8', capDark: '#1b1d22',
  lens: '#0e1014', frame: '#c9a24c',
  bandana: '#17181c', skull: '#e9e4d8',
  hoodie: '#1e2c4a', hoodieD: '#151f36', cord: '#e9e9e9',
  shorts: '#15181d', trim: '#f1f1ee',
  shoe: '#f6f5f1', shoeO: '#f4561c', sole: '#ece9e1',
  polo: '#f4f2ec',
};

/* ---------- painted bits ---------- */
function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const decalMat = map => new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: .3, roughness: .85, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });

/* skull print for the bandana: white skulls on black cloth, tiles sideways */
const skullTex = () => tex(256, 64, (x, w, h) => {
  x.fillStyle = LOOK.bandana; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.28)'; x.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
  for (let k = 0; k < 4; k++) {
    const cx = 32 + k * 64, cy = 32;
    x.fillStyle = LOOK.skull;
    x.beginPath(); x.ellipse(cx, cy - 4, 13, 11, 0, 0, 7); x.fill();                       // cranium
    x.beginPath(); x.rect(cx - 8, cy + 4, 16, 7); x.fill();                                 // jaw
    x.fillStyle = LOOK.bandana;
    x.beginPath(); x.ellipse(cx - 5.5, cy - 5, 4.3, 4.7, 0, 0, 7); x.fill();                // sockets
    x.beginPath(); x.ellipse(cx + 5.5, cy - 5, 4.3, 4.7, 0, 0, 7); x.fill();
    x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx - 2.4, cy + 4); x.lineTo(cx + 2.4, cy + 4); x.fill();
    x.fillRect(cx - 5, cy + 7, 1.6, 5); x.fillRect(cx - 1, cy + 7, 1.6, 5); x.fillRect(cx + 3.5, cy + 7, 1.6, 5);
  }
}, true);

/* "OLD SOULS" across the cap front */
const capTex = () => tex(256, 80, (x, w, h) => {
  x.fillStyle = LOOK.cap; x.fillRect(0, 0, w, h);
  x.fillStyle = LOOK.capInk; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 34px "Arial Narrow",Arial,sans-serif';
  const k = Math.min(1, 208 / x.measureText('OLD SOULS').width);
  x.save(); x.translate(w / 2, h * .54); x.scale(k, 1); x.fillText('OLD SOULS', 0, 0); x.restore();
});

/* the polo player on the chest */
const poloTex = () => tex(64, 64, (x) => {
  x.clearRect(0, 0, 64, 64); x.fillStyle = LOOK.polo; x.strokeStyle = LOOK.polo; x.lineCap = 'round';
  x.lineWidth = 3.2;
  x.beginPath(); x.ellipse(31, 40, 15, 7, -.12, 0, 7); x.fill();                    // horse
  x.beginPath(); x.moveTo(42, 39); x.lineTo(49, 25); x.lineTo(54, 27); x.stroke();   // neck and head
  x.beginPath(); x.moveTo(20, 44); x.lineTo(16, 55); x.stroke();                     // legs
  x.beginPath(); x.moveTo(35, 44); x.lineTo(38, 55); x.stroke();
  x.beginPath(); x.arc(34, 28, 5, 0, 7); x.fill();                                   // rider
  x.beginPath(); x.moveTo(34, 24); x.lineTo(21, 12); x.stroke();                     // mallet
  x.beginPath(); x.arc(19, 11, 3.4, 0, 7); x.fill();
});

/* NAUTICA on the shorts */
const nauticaTex = () => tex(128, 28, (x, w, h) => {
  x.clearRect(0, 0, w, h); x.fillStyle = LOOK.trim; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 17px Arial,sans-serif'; x.fillText('NAUTICA', w / 2, h * .56);
});

/* ---------- building blocks ---------- */
const parts = fn => { const g = geosOf(fn); const out = []; for (const [k, geo] of Object.entries(g)) out.push(new THREE.Mesh(geo, MAT[k] || MAT.plain)); return out; };
const grp = (name, list) => { const g = new THREE.Group(); g.name = name; for (const m of list) { m.castShadow = true; m.receiveShadow = true; g.add(m); } return g; };
const decal = (w, h, map) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), decalMat(map));
/* a strip of shell round the head: used for the hair and the bandana */
function shell(b, a0, a1, segs, y0, y1, rx, rz, color) {
  const pt = (t, y) => [Math.sin(t) * rx(y), y, Math.cos(t) * rz(y)];
  for (let i = 0; i < segs; i++) {
    const t0 = a0 + (a1 - a0) * i / segs, t1 = a0 + (a1 - a0) * (i + 1) / segs;
    b.quad('plain', pt(t0, y0), pt(t1, y0), pt(t1, y1), pt(t0, y1), color);
  }
}

/* one thigh: shorts to the knee, then skin. Local 0 = hip, so the shorts hang to -0.43. */
const thighMesh = () => parts(b => {
  b.rev('plain', 0, 0, [[.074, 0], [.078, .12], [.080, .26], [.076, .41]], 10, LOOK.shorts, -.43);   // short leg
  b.box('plain', 0, -.447, .004, .158, .020, .166, LOOK.trim);                                        // hem
  b.box('plain', .058, -.35, .02, .010, .13, .10, LOOK.trim);                                         // side stripe
  b.rev('plain', 0, 0, [[.052, 0], [.055, .05], [.057, .10]], 9, LOOK.skin, -.52);                    // knee
});
/* one shin: calf, then the sneaker. Local 0 = knee. */
const shinMesh = (side) => parts(b => {
  b.rev('plain', 0, 0, [[.042, 0], [.040, .07], [.047, .21], [.055, .39]], 9, LOOK.skin, -.39);
  b.box('plain', 0, -.475, .040, .108, .040, .270, LOOK.sole);                                        // chunky sole
  b.box('plain', 0, -.440, .036, .100, .052, .245, LOOK.shoe);                                        // upper
  b.box('plain', 0, -.440, .120, .096, .048, .058, LOOK.shoeO);                                       // toe flash
  b.box('plain', 0, -.446, -.068, .102, .054, .050, LOOK.shoeO);                                      // heel panel
  b.box('plain', side * .050, -.424, .010, .008, .020, .120, LOOK.shoeO);                             // side stripe
  b.box('plain', 0, -.402, .062, .082, .024, .012, '#cac7be');                                        // laces
  b.box('plain', side * .056, -.432, -.058, .012, .012, .064, LOOK.shoeO);                            // the orange zip tie
});

export function buildAvatar(scene) {
  const root = new THREE.Group(); root.name = 'player_body'; root.visible = false;
  scene.add(root);

  /* hips and the waistband of the shorts */
  const hips = grp('p_hips', parts(b => {
    b.rev('plain', 0, 0, [[.140, 0], [.144, .040], [.138, .072]], 12, LOOK.shorts, .858);
    b.box('plain', 0, .898, .004, .278, .026, .196, LOOK.trim);
  }));
  root.add(hips);

  /* chest: hoody body, ribbed hem, kangaroo pocket, cords, hood bunched behind the neck */
  const torso = grp('p_torso', parts(b => {
    b.rev('plain', 0, 0, [[.130, 0], [.138, .07], [.146, .16], [.154, .25], [.162, .32], [.168, .38], [.166, .43], [.150, .47], [.112, .51], [.070, .535]], 16, LOOK.hoodie, .900);
    b.box('plain', 0, .898, .096, .230, .030, .020, LOOK.hoodieD);                   // ribbed hem
    b.box('plain', 0, 1.045, .112, .230, .110, .014, LOOK.hoodieD);                  // kangaroo pocket
    b.box('plain', .048, 1.130, .124, .010, .140, .010, LOOK.cord);                  // cords
    b.box('plain', -.048, 1.130, .124, .010, .140, .010, LOOK.cord);
    b.rev('plain', 0, 0, [[.062, 0], [.086, .030], [.092, .070], [.080, .100], [.050, .118]], 12, LOOK.hoodieD, 1.296);   // hood, down
    b.box('plain', 0, 1.372, 0, .320, .036, .200, LOOK.hoodie);                      // shoulder line
    b.box('plain', 0, 1.398, .02, .150, .030, .120, LOOK.hoodieD);                   // collar rib
  }));
  /* the hood lump sits behind the neck: shift the geometry back */
  torso.children.forEach(m => { });
  if (!LITE) { const pony = decal(.032, .032, poloTex()); pony.position.set(.068, 1.238, .148); torso.add(pony); }
  root.add(torso);

  /* head: neck, skull, ears, hair, cap, sunglasses, bandana. Local 0 = shoulder top. */
  const head = new THREE.Group(); head.name = 'p_head'; head.position.set(0, 1.430, 0);
  head.add(...parts(b => {
    b.rev('plain', 0, 0, [[.040, 0], [.047, .040], [.049, .070]], 10, LOOK.skinD, 0);                      // neck
    b.rev('plain', 0, 0, [[.022, 0], [.056, .020], [.070, .044], [.077, .074], [.078, .106], [.073, .136], [.060, .164], [.038, .190], [.012, .203]], 16, LOOK.skin, .042);
    for (const s of [-1, 1]) {
      b.box('plain', s * .076, .108, .004, .014, .042, .026, LOOK.skinD);                                  // ears
    }
    shell(b, 1.52, 6.28 - 1.52, 12, .050, .158, y => .0805, y => .0805, LOOK.hair);                             // hair round the back
  }));
  /* the cap, worn over the crown: peak forward and down, sits just above the glasses */
  const cap = grp('p_cap', parts(b => {
    b.rev('plain', 0, 0, [[.081, 0], [.082, .020], [.080, .046], [.072, .070], [.058, .088], [.038, .099], [.013, .104]], 18, LOOK.cap, .160);
    b.box('plain', 0, .166, .058, .130, .014, .050, LOOK.cap);                      // peak root
    b.box('plain', 0, .156, .098, .150, .013, .056, LOOK.capDark);                  // peak, tipped down
    b.box('plain', 0, .148, .124, .138, .012, .022, LOOK.capDark);                  // peak tip
    b.box('plain', 0, .259, .004, .020, .011, .020, LOOK.capDark);                  // button
  }));
  const capFront = decal(.100, .030, capTex());
  capFront.position.set(0, .205, .0815); capFront.rotation.x = -.10;
  cap.add(capFront);
  head.add(cap);
  /* Burberry BE4291: bold square lens, thin gold rim and gold temples */
  head.add(...parts(b => {
    for (const s of [-1, 1]) {
      b.box('gloss', s * .032, .122, .0790, .048, .034, .008, LOOK.lens);           // lens
      b.box('metal', s * .032, .120, .0800, .054, .006, .011, LOOK.frame);          // lower rim
      b.box('metal', s * .032, .154, .0800, .054, .006, .011, LOOK.frame);          // upper rim
      b.box('metal', s * .056, .137, .0800, .006, .040, .011, LOOK.frame);          // outer rim
      b.box('metal', s * .072, .144, .034, .004, .006, .070, LOOK.frame);           // temple arm
    }
    b.box('metal', 0, .139, .0815, .018, .006, .006, LOOK.frame);                   // bridge
  }));
  /* the bandana: cloth over the nose and mouth with skulls printed on it */
  head.add((() => {
    const b = new Batch('bandana'); b.chunked = false; b.keep = true;
    const segs = 28, a0 = -1.44, a1 = 1.44, y0 = .034, y1 = .114;
    /* three rings: tucked in at the jaw, out over the nose */
    const R = y => { const k = (y - y0) / (y1 - y0); return [0.058 + k * 0.016, 0.070 + k * 0.020]; };
    const pt = (t, y) => { const [rx, rz] = R(y); return [Math.sin(t) * rx, y, Math.cos(t) * (rz + .006 * Math.max(0, Math.cos(t)) * Math.max(0, Math.cos(t)))]; };
    for (let i = 0; i < segs; i++) {
      const t0 = a0 + (a1 - a0) * i / segs, t1 = a0 + (a1 - a0) * (i + 1) / segs;
      const u0 = i / segs * 2.4, u1 = (i + 1) / segs * 2.4;
      const ym = (y0 + y1) / 2;
      b.quad('plain', pt(t0, y0), pt(t1, y0), pt(t1, ym), pt(t0, ym), '#ffffff', [[u0, 0], [u1, 0], [u1, .5], [u0, .5]]);
      b.quad('plain', pt(t0, ym), pt(t1, ym), pt(t1, y1), pt(t0, y1), '#ffffff', [[u0, .5], [u1, .5], [u1, 1], [u0, 1]]);
    }
    b.quad('plain', pt(a0, y0), [0, y0, .020], [0, y1, .016], pt(a0, y1), '#ffffff', [[0, 0], [.3, 0], [.3, 1], [0, 1]]);
    b.quad('plain', pt(a1, y0), [0, y0, .020], [0, y1, .016], pt(a1, y1), '#ffffff', [[0, 0], [.3, 0], [.3, 1], [0, 1]]);
    const g = new THREE.Group(); g.name = 'p_bandana';
    const m = new THREE.Mesh(b.m.get('plain').geo(), new THREE.MeshStandardMaterial({ map: skullTex(), roughness: .93, metalness: 0, vertexColors: true, side: THREE.DoubleSide }));
    m.castShadow = true; g.add(m);
    return g;
  })());
  torso.add(head);

  /* arms: sleeve, ribbed cuff, hand. One piece swinging from the shoulder. */
  const arms = [];
  for (const s of [-1, 1]) {
    const a = grp('p_arm' + s, parts(b => {
      b.rev('plain', 0, 0, [[.048, 0], [.052, .10], [.058, .22], [.062, .32], [.064, .35]], 10, LOOK.hoodie, -.37);
      b.box('plain', 0, -.398, 0, .094, .044, .094, LOOK.hoodieD);                  // cuff
      b.rev('plain', 0, 0, [[.030, 0], [.038, .030], [.038, .060], [.032, .108]], 8, LOOK.skin, -.506);
    }));
    a.position.set(s * .178, 1.362, .004);
    a.rotation.z = s * .05;
    arms.push(a); torso.add(a);
  }

  /* legs */
  const legs = [];
  for (const s of [-1, 1]) {
    const th = grp('p_thigh' + s, thighMesh());
    th.position.set(s * .098, .930, 0);
    const sh = grp('p_shin' + s, shinMesh(s));
    sh.position.set(0, -.428, 0);
    th.add(sh);
    legs.push({ th, sh });
    root.add(th);
  }
  if (!LITE) { const nat = decal(.046, .011, nauticaTex()); nat.position.set(-.100, -.240, .050); nat.rotation.y = -.4; legs[0].th.add(nat); }

  const A = {
    root, torso, head, cap, arms, legs,
    outfit: ['Old Souls cap', 'Burberry BE4291 sunglasses', 'skull bandana', 'Ralph Lauren Polo hoody', 'Nautica shorts', 'Off-White 3.0s'],
    t: 0, ph: 0, visible: false,
    update(dt, P, mode) {
      A.t += dt;
      const show = mode === 'walk' || mode === 'idle';
      if (root.visible !== show) root.visible = show;
      if (!show) { A.mode = mode; return; }
      const sp = Math.hypot(P.vx || 0, P.vz || 0);
      root.rotation.y = Math.PI - P.yaw;
      const walk = Math.min(1, sp / 3.1);
      A.ph += dt * (2.0 + sp * 1.4);
      /* nearly still when standing: only a little weight shift, no marching on the spot */
      const s = Math.sin(A.ph), amp = .03 + walk * .55;
      for (let i = 0; i < 2; i++) {
        const d = i ? 1 : -1, leg = legs[i];
        leg.th.rotation.x = s * d * amp;
        leg.sh.rotation.x = Math.max(0, -Math.cos(A.ph + (i ? Math.PI : 0)) * (walk * .82));
        arms[i].rotation.x = -s * d * amp * .82;
        arms[i].rotation.z = d * (.05 + Math.sin(A.t * 1.1 + i) * .012);
      }
      torso.rotation.x = walk * .10 + Math.sin(A.t * 1.5) * .008;
      torso.rotation.z = s * .028 * walk;
      head.rotation.x = -walk * .06 + Math.sin(A.t * 1.2) * .01;
      head.rotation.y = Math.sin(A.t * .45) * .18 * (1 - walk);
      root.position.set(P.x, P.y + Math.abs(s) * .032 * walk, P.z);
      A.mode = mode;
    },
  };
  return A;
}
