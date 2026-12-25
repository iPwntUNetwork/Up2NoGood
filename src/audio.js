/* Sound.
   Every noise in the game is made here, out of oscillators and one second of white noise, so
   there is nothing to load and nothing to break in the single-file build.

     sfx(name, { vol, gap })   one shot
     engine(v)                 the car engine; pitch follows speed 0..1, a negative v turns it off
     siren(on)                 the two-tone loop that runs while you are wanted
     unlock()                  make or wake the audio context, on the first gesture
     muted() / setMuted(v)     the speaker button, remembered between visits

   Nothing in here throws: a browser without Web Audio, or a headless test, just gets silence. */
const KEY = 'up2nogood-sound';
let ctx = null, bus = null, live = 0, quiet = read(), woken = false;
let VOICES = 24;                                    /* how many sounds can ring at once; a phone gets fewer */
let offset = 0;                                     /* a one-shot can be booked for later */
const now = () => ctx.currentTime + offset;
/* how many sounds are still ringing: each one books a voice until it has finished, and the
   oldest are let go by the clock, so nothing can leak when a browser skips an onended */
const until = [];
function room(d) {
  const t = now();
  for (let i = until.length - 1; i >= 0; i--) if (until[i] <= t) until.splice(i, 1);
  live = until.length;
  if (live >= VOICES) return false;
  until.push(t + d); live++;
  return true;
}

function read() { try { return localStorage.getItem(KEY) === '0'; } catch (e) { return false; } }
/* the game tells the mixer how much room it has: a phone gets fewer voices than a desktop */
export function configure(o) { if (o && o.voices) VOICES = Math.max(6, Math.min(40, o.voices | 0)); }
export const voices = () => VOICES;
export const muted = () => quiet;
let played = 0;                                       /* how many one-shots have actually been made */
export function setMuted(v) {
  quiet = !!v;
  try { localStorage.setItem(KEY, quiet ? '0' : '1'); } catch (e) { }
  if (bus) bus.gain.setTargetAtTime(quiet ? 0 : .8, now(), .02);
  return quiet;
}
export const toggleMute = () => setMuted(!quiet);

/* one second of noise, made once, reused by everything that hisses, crunches or bangs */
let NOISE = null;
function noize() {
  if (!NOISE) { NOISE = ctx.createBuffer(1, Math.floor(ctx.sampleRate), ctx.sampleRate); const d = NOISE.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  return NOISE;
}

/* on an iPhone the ringer switch silences Web Audio, but it does not silence a <audio> element:
   so a silent loop is played for as long as the game is open, which puts the page in the
   "playback" audio session and lets the rest of the sounds through even with the switch on */
let hush = null;
function hushIOS() {
  if (hush !== null) return;
  hush = false;
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  if (!/iPhone|iPad|iPod/.test(ua)) return;
  try {
    const n = 800, buf = new ArrayBuffer(44 + n), v = new DataView(buf), put = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVE'); put(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    put(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);           /* digital silence */
    const a = document.createElement('audio');
    a.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
    a.loop = true; a.playsInline = true; a.setAttribute('playsinline', ''); a.volume = .001;
    a.style.display = 'none'; document.body.appendChild(a);
    const p = a.play();
    if (p && p.catch) p.catch(() => { });
    hush = a;
  } catch (e) { hush = false; }
}

/* make the context, wake it up, and keep trying until it is really running: a browser that
   was not ready for the first tap gets another chance on the next one */
export function unlock() {
  if (!ctx) {
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    try {
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -15; comp.knee.value = 22; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .2;
      bus = ctx.createGain(); bus.gain.value = quiet ? 0 : .8;
      bus.connect(comp); comp.connect(ctx.destination);
    } catch (e) { ctx = null; bus = null; return null; }
  }
  if (ctx.state !== 'running') {
    try { const p = ctx.resume(); if (p && p.catch) p.catch(() => { }); } catch (e) { }
    if (ctx.state === 'running') hushIOS();
  } else hushIOS();
  return ctx;
}

/* what the console can look at: melbourneSound.state() */
export const state = () => ({ on: !!ctx, running: !!ctx && ctx.state === 'running', muted: quiet, voices: VOICES, played, live, woken });

/* ---------- the two voices everything is built from ---------- */
function gain(vol, t0, attack, dur) {
  const g = ctx.createGain(), v = Math.max(.0002, vol);
  g.gain.setValueAtTime(.0001, t0);
  g.gain.linearRampToValueAtTime(v, t0 + Math.max(.002, attack));
  g.gain.exponentialRampToValueAtTime(.0001, t0 + Math.max(.03, attack + dur));
  g.connect(bus);
  return g;
}
/* a pitched blip: f slides to f1, and an optional wobble (wob) puts vibrato on it */
function beep(o) {
  const t0 = now() + (o.at || 0), dur = o.dur || .15;
  if (!room(dur + (o.at || 0))) return;
  const g = gain(o.vol == null ? .2 : o.vol, t0, o.attack == null ? .006 : o.attack, dur);
  const osc = ctx.createOscillator();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(Math.max(20, o.f), t0);
  if (o.f1 && o.f1 !== o.f) { try { osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + dur); } catch (e) { } }
  if (o.wob) {
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = o.wob; lg.gain.value = o.depth || 40;
    lfo.connect(lg); lg.connect(osc.frequency); lfo.start(t0); lfo.stop(t0 + dur + .05);
  }
  osc.connect(g); osc.start(t0); osc.stop(t0 + dur + .06);
}
/* a filtered burst of noise: the workhorse for footfalls, spray, tyres and thumps */
function brash(o) {
  const t0 = now() + (o.at || 0), dur = o.dur || .18;
  if (!room(dur + (o.at || 0))) return;
  const g = gain(o.vol == null ? .15 : o.vol, t0, o.attack == null ? .004 : o.attack, dur);
  const src = ctx.createBufferSource();
  src.buffer = noize(); src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = o.type || 'bandpass';
  f.frequency.setValueAtTime(Math.max(40, o.f || 900), t0);
  if (o.f1 && o.f1 !== o.f) { try { f.frequency.exponentialRampToValueAtTime(Math.max(40, o.f1), t0 + dur); } catch (e) { } }
  f.Q.value = o.q == null ? 1 : o.q;
  src.connect(f); f.connect(g);
  src.start(t0); src.stop(t0 + dur + .06);
}

/* ---------- the sounds ---------- */
/* Each one is a small score: pitch, length and loudness chosen so it reads at a glance rather
   than sounding "video gamey". Volumes are already low because the bus is at .8 and compressed. */
const SFX = {
  /* hud, menus, the speaker button */
  ui: v => { beep({ f: 1180, f1: 860, dur: .05, type: 'triangle', vol: .06 * v }); },
  tap: v => { beep({ f: 620, f1: 470, dur: .07, type: 'triangle', vol: .08 * v }); },
  deny: v => { beep({ f: 196, f1: 132, dur: .17, type: 'square', vol: .07 * v }); beep({ f: 98, dur: .2, vol: .09 * v }); },
  open: v => { beep({ f: 520, f1: 700, dur: .09, type: 'triangle', vol: .07 * v }); },

  /* money: coins, a till, a save */
  cash: v => { for (let i = 0; i < 3; i++) beep({ f: 1500 + i * 240 + Math.random() * 40, dur: .11, type: 'triangle', vol: (.075 - i * .012) * v, at: i * .05 }); },
  buy: v => { beep({ f: 900, dur: .07, type: 'triangle', vol: .08 * v }); beep({ f: 1350, dur: .09, type: 'triangle', vol: .07 * v, at: .07 }); beep({ f: 1800, dur: .12, type: 'triangle', vol: .05 * v, at: .14 }); },
  save: v => { beep({ f: 659, dur: .18, type: 'triangle', vol: .10 * v }); beep({ f: 988, dur: .34, type: 'triangle', vol: .09 * v, at: .14 }); },
  pickup: v => { beep({ f: 880, dur: .06, type: 'triangle', vol: .08 * v }); beep({ f: 1320, dur: .1, type: 'triangle', vol: .06 * v, at: .06 }); },

  /* paint */
  spray: v => {
    brash({ type: 'bandpass', f: 1500, f1: 2400, dur: .48, q: .9, vol: .13 * v, attack: .03 });
    brash({ type: 'highpass', f: 4200, dur: .34, vol: .05 * v, attack: .02 });
    for (let i = 0; i < 3; i++) beep({ f: 260 + Math.random() * 90, dur: .05, type: 'square', vol: .03 * v, at: i * .07 });   // the ball in the can
  },
  texta: v => { brash({ type: 'bandpass', f: 3100, f1: 2100, dur: .26, q: 2.5, vol: .06 * v, attack: .02 }); brash({ type: 'lowpass', f: 500, dur: .1, vol: .04 * v, at: .05 }); },
  shake: v => { for (let i = 0; i < 4; i++) brash({ type: 'bandpass', f: 2400, q: 3, dur: .03, vol: .05 * v, at: i * .055 }); },

  /* feet and falls */
  step: v => { brash({ type: 'lowpass', f: 820, f1: 460, dur: .06, vol: .055 * v }); beep({ f: 118, f1: 74, dur: .05, vol: .05 * v }); },
  step2: v => { brash({ type: 'lowpass', f: 700, f1: 400, dur: .07, vol: .05 * v }); beep({ f: 104, f1: 66, dur: .055, vol: .045 * v }); },
  land: v => { beep({ f: 120, f1: 56, dur: .16, vol: .16 * v }); brash({ type: 'lowpass', f: 900, dur: .12, vol: .09 * v }); },
  breath: v => { brash({ type: 'bandpass', f: 640, f1: 420, q: 1.4, dur: .28, vol: .06 * v, attack: .08 }); },

  /* fists and weapons */
  swing: v => { brash({ type: 'bandpass', f: 500, f1: 1900, q: 1.2, dur: .16, vol: .07 * v, attack: .03 }); },
  punch: v => { beep({ f: 160, f1: 58, dur: .12, vol: .2 * v }); brash({ type: 'lowpass', f: 1300, f1: 500, dur: .08, vol: .1 * v }); },
  hit: v => { beep({ f: 128, f1: 46, dur: .17, vol: .24 * v }); brash({ type: 'bandpass', f: 1700, q: .8, dur: .07, vol: .13 * v }); brash({ type: 'lowpass', f: 700, dur: .13, vol: .1 * v, at: .01 }); },
  copDown: v => {
    beep({ f: 100, f1: 44, dur: .26, vol: .2 * v }); brash({ type: 'lowpass', f: 600, dur: .22, vol: .12 * v });
    brash({ type: 'bandpass', f: 3000, q: 6, dur: .05, vol: .05 * v, at: .18 });        // the cap hitting the road
    brash({ type: 'bandpass', f: 2400, q: 6, dur: .05, vol: .04 * v, at: .26 });
  },
  hurt: v => { beep({ f: 330, f1: 150, dur: .18, type: 'square', vol: .1 * v }); brash({ type: 'lowpass', f: 900, dur: .1, vol: .06 * v }); },
  wasted: v => {
    beep({ f: 420, f1: 70, dur: .9, type: 'triangle', vol: .16 * v });
    beep({ f: 210, f1: 48, dur: 1.1, vol: .12 * v, at: .08 });
    brash({ type: 'lowpass', f: 420, dur: 1.0, vol: .07 * v, attack: .2 });
  },

  /* the police */
  wanted: v => {
    beep({ f: 700, f1: 980, dur: .22, type: 'square', vol: .075 * v });
    beep({ f: 980, f1: 700, dur: .26, type: 'square', vol: .075 * v, at: .24 });
  },
  calm: v => { beep({ f: 620, f1: 400, dur: .3, type: 'triangle', vol: .07 * v }); },
  bust: v => {
    /* handcuffs: two bright metallic clicks, then the cell door and a siren falling away */
    brash({ type: 'bandpass', f: 3600, q: 9, dur: .04, vol: .1 * v });
    brash({ type: 'bandpass', f: 2900, q: 9, dur: .05, vol: .09 * v, at: .11 });
    brash({ type: 'lowpass', f: 500, dur: .3, vol: .12 * v, at: .2 });
    beep({ f: 950, f1: 480, dur: .8, type: 'square', vol: .06 * v, at: .26 });
    beep({ f: 260, f1: 60, dur: .5, type: 'sine', vol: .1 * v, at: .3 });
  },
  station: v => {
    /* the two-note chime a Melbourne platform makes before an announcement */
    beep({ f: 1046, dur: .3, type: 'sine', vol: .08 * v });
    beep({ f: 784, dur: .45, type: 'sine', vol: .07 * v, at: .26 });
  },

  /* wheels */
  carDoor: v => { brash({ type: 'lowpass', f: 420, f1: 180, dur: .16, vol: .16 * v }); brash({ type: 'bandpass', f: 1900, q: 5, dur: .05, vol: .05 * v, at: .1 }); },
  carStart: v => {
    brash({ type: 'lowpass', f: 340, dur: .5, vol: .12 * v, attack: .02 });
    beep({ f: 46, f1: 74, dur: .55, type: 'sawtooth', vol: .08 * v });
    beep({ f: 92, f1: 128, dur: .5, type: 'sawtooth', vol: .04 * v, at: .05 });
  },
  horn: v => { beep({ f: 392, dur: .26, type: 'square', vol: .07 * v }); beep({ f: 494, dur: .26, type: 'square', vol: .055 * v }); },
  crash: v => {
    brash({ type: 'bandpass', f: 2200, f1: 700, q: .7, dur: .3, vol: .18 * v });
    beep({ f: 150, f1: 50, dur: .3, vol: .18 * v });
    for (let i = 0; i < 3; i++) brash({ type: 'bandpass', f: 3200 + Math.random() * 1600, q: 8, dur: .06, vol: .05 * v, at: .1 + i * .07 });   // glass
  },
  bikeBell: v => { beep({ f: 2500, dur: .1, type: 'sine', vol: .09 * v }); beep({ f: 2500, dur: .14, type: 'sine', vol: .08 * v, at: .13 }); },
  scooter: v => { beep({ f: 180, f1: 320, dur: .35, type: 'sawtooth', vol: .05 * v }); brash({ type: 'bandpass', f: 900, dur: .3, vol: .03 * v }); },
  park: v => { brash({ type: 'lowpass', f: 500, dur: .14, vol: .1 * v }); brash({ type: 'bandpass', f: 2600, q: 6, dur: .05, vol: .04 * v, at: .12 }); },

  /* the trains and the trams */
  train: v => {
    brash({ type: 'lowpass', f: 260, f1: 420, dur: 1.5, vol: .1 * v, attack: .35 });     // a set rolling in
    beep({ f: 2300, f1: 1900, dur: .8, type: 'sine', vol: .035 * v, at: .5, wob: 7, depth: 90 });   // brakes
    brash({ type: 'highpass', f: 2600, dur: .5, vol: .05 * v, at: 1.1 });                // doors
    beep({ f: 1046, dur: .28, type: 'sine', vol: .06 * v, at: 1.5 }); beep({ f: 784, dur: .4, type: 'sine', vol: .05 * v, at: 1.74 });
  },
  tramBell: v => { beep({ f: 1320, dur: .26, type: 'sine', vol: .07 * v }); beep({ f: 1320, dur: .32, type: 'sine', vol: .055 * v, at: .26 }); },
  trainPass: v => {
    brash({ type: 'lowpass', f: 300, f1: 180, dur: 2.6, vol: .05 * v, attack: 1.0 });
    brash({ type: 'bandpass', f: 1100, q: .8, dur: 2.2, vol: .018 * v, attack: .9 });
    beep({ f: 200, f1: 150, dur: 2.4, type: 'sawtooth', vol: .012 * v, attack: .8 });
  },
  tram: v => {
    brash({ type: 'lowpass', f: 220, dur: .7, vol: .07 * v, attack: .1 });
    beep({ f: 1320, dur: .28, type: 'sine', vol: .07 * v, at: .1 });             // the bell
    beep({ f: 1320, dur: .34, type: 'sine', vol: .06 * v, at: .34 });
  },
};

/* one shot, rate-limited per name so a scuffle cannot machine-gun the speakers */
const lastAt = {};
export function sfx(name, opt) {
  const f = SFX[name];
  if (!f || quiet) return;
  if (!ctx && !unlock()) return;
  if (!ctx) return;
  /* a context the browser has not let us run yet is not worth scheduling into: the notes would
     all sit at time zero and land in one heap when it finally wakes. The next gesture retries. */
  if (ctx.state !== 'running') return;
  const o = opt || {};
  if (ctx.state === 'suspended') { try { ctx.resume().catch(() => { }); } catch (e) { } }
  const t = ctx.currentTime, gap = o.gap == null ? .035 : o.gap;
  if (lastAt[name] != null && t - lastAt[name] < gap) return;
  lastAt[name] = t;
  offset = o.at || 0;
  try { f(o.vol == null ? 1 : Math.max(0, Math.min(1.6, o.vol))); played++; } catch (e) { } finally { offset = 0; }
}

/* ---------- the two loops ---------- */
let eng = null;
export function engine(v) {
  if (!ctx) return;
  if (!eng) {
    if (v == null || v < 0) return;
    try {
      const g = ctx.createGain(), filt = ctx.createBiquadFilter(), o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), n = ctx.createBufferSource(), ng = ctx.createGain();
      filt.type = 'lowpass'; filt.frequency.value = 500;
      o1.type = 'sawtooth'; o2.type = 'sawtooth';
      n.buffer = noize(); n.loop = true;
      ng.gain.value = .25;
      o1.connect(filt); o2.connect(filt); n.connect(ng); ng.connect(filt); filt.connect(g); g.connect(bus);
      g.gain.value = .0001;
      o1.start(); o2.start(); n.start();
      eng = { g, filt, o1, o2 };
    } catch (e) { eng = null; return; }
  }
  const t = now();
  if (v == null || v < 0 || quiet) { eng.g.gain.setTargetAtTime(.0001, t, .12); return; }
  const f = 48 + v * 128;
  eng.o1.frequency.setTargetAtTime(f, t, .09);
  eng.o2.frequency.setTargetAtTime(f * 2.02, t, .09);
  eng.filt.frequency.setTargetAtTime(320 + v * 1100, t, .1);
  eng.g.gain.setTargetAtTime(.05 + v * .06, t, .1);
}

let sir = null;
export function siren(on) {
  if (!ctx) return;
  if (!sir) {
    if (!on) return;
    try {
      const g = ctx.createGain(), o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'square'; o.frequency.value = 820;
      lfo.type = 'triangle'; lfo.frequency.value = .62; lg.gain.value = 190;
      lfo.connect(lg); lg.connect(o.frequency);
      o.connect(g); g.connect(bus); g.gain.value = .0001;
      o.start(); lfo.start();
      sir = { g, o, lg, lfo };
    } catch (e) { sir = null; return; }
  }
  const t = now();
  sir.g.gain.setTargetAtTime(on && !quiet ? .022 : .0001, t, on ? .25 : .5);
}

/* ---------- the first gesture wakes the audio ---------- */
if (typeof window !== 'undefined') {
  const kinds = ['pointerdown', 'touchstart', 'keydown'];
  const wake = () => {
    unlock();
    if (!ctx) return;                      /* no Web Audio here: nothing to wake */
    if (ctx.state !== 'running') return;   /* still blocked: the next gesture tries again */
    sfx('ui', { vol: .5, gap: 1 });
    if (!woken) {
      woken = true;
      try { console.log('[sound] started', state()); } catch (e) { }
    }
    for (const n of kinds) { try { removeEventListener(n, wake, { capture: true }); } catch (e) { } }
  };
  for (const n of kinds) { try { addEventListener(n, wake, { capture: true, passive: true }); } catch (e) { } }
}

/* a background tab makes no noise: the whole context sleeps until it is looked at again */
if (typeof document !== 'undefined') {
  try {
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      try { document.hidden ? ctx.suspend() : ctx.resume(); } catch (e) { }
    });
  } catch (e) { }
}

/* handy from the console, and the one seam the headless test can count through */
if (typeof window !== 'undefined') window.melbourneSound = {
  sfx, unlock, engine, siren, muted, setMuted, toggleMute, configure, voices, state, names: Object.keys(SFX),
  get live() { room(0); return live; }, get on() { return !!ctx; },
};
