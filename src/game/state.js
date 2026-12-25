/* What the player owns, and the on-screen furniture: cash, health, what you carry, the
   action button, the message line and the menus. Nothing in here touches the 3D scene. */
import { SPRINT_KEY } from './run.js';
import { sfx, muted, toggleMute, unlock } from '../audio.js';
const KEY = 'up2nogood-save-v1';
const F = 'system-ui,-apple-system,Roboto,sans-serif';

/* the whole game in one object; saved to the browser after sleeping at a save point */
export const S = {
  v: 1, cash: 350, health: 100, rep: 0, cans: 2, textas: 1, weapon: null,
  props: [], tag: 'UP2', tags: 0, x: -263, z: 98, saved: 0, bank: 0, clues: 0, wanted: 0, robbed: [],
};

export function load() {
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.v === 1) Object.assign(S, o); } catch (e) { }
  if (!Array.isArray(S.props)) S.props = [];
  S.cash = Math.max(0, +S.cash || 0); S.health = Math.min(100, Math.max(1, +S.health || 100));
  S.cans = Math.max(0, +S.cans || 0); S.textas = Math.max(0, +S.textas || 0); S.wanted = Math.max(0, Math.min(5, +S.wanted || 0));
  return S;
}
export function store(P) {
  S.x = P.x; S.z = P.z; S.saved = Date.now(); S.wanted = 0;   // you lay low while you sleep
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch (e) { return false; }
}
export const money = n => '$' + Math.round(n).toLocaleString('en-AU');

/* ---------- the furniture ---------- */
let el = {}, onAct = null, toasting = 0, flash = 0;
const px = v => Math.round(v) + 'px';

const SPEAKER = off => `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M3 9.6h3.1L11 5.5v13L6.1 14.4H3z" fill="currentColor"/>` +
  (off ? `<path d="M14.8 9.6l4.4 4.8M19.2 9.6l-4.4 4.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`
       : `<path d="M14.2 8.8a4.5 4.5 0 0 1 0 6.4M16.9 6.3a8.1 8.1 0 0 1 0 11.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>`) + '</svg>';

export function paintSound() {
  if (!el.snd) return;
  const off = muted();
  el.snd.classList.toggle('off', off);
  el.snd.innerHTML = SPEAKER(off);
  el.snd.setAttribute('aria-label', off ? 'Sound off — tap to turn it on' : 'Sound on — tap to turn it off');
  el.snd.title = off ? 'Sound off (M)' : 'Sound on (M)';
}

export function buildHud(act) {
  onAct = act;
  const wrap = document.createElement('div'); wrap.id = 'u2hud';
  wrap.innerHTML = `<div class="u2line"><b class="c"></b><i class="r"></i></div>
    <div class="u2bar"><i></i></div>
    <div class="u2stars"></div>
    <div class="u2kit"></div>
    <button class="u2snd" aria-label="Sound"></button>`;
  const p = document.createElement('div'); p.id = 'u2prompt'; p.hidden = true;
  /* one big button for whatever is nearest, and a stack of smaller ones for everything else in
     reach: painting a wall, robbing someone and getting in a car are three separate taps */
  const b = document.createElement('div'); b.id = 'u2act'; b.setAttribute('role', 'button'); b.setAttribute('tabindex', '0');
  b.setAttribute('aria-label', 'Do the thing nearest you'); b.innerHTML = '<span>USE</span>';
  const st = document.createElement('div'); st.id = 'u2acts';
  const t = document.createElement('div'); t.id = 'u2toast'; t.setAttribute('role', 'status');
  const fl = document.createElement('div'); fl.id = 'u2flash';
  const m = document.createElement('div'); m.id = 'u2menu'; m.hidden = true;
  m.innerHTML = '<div class="card"><div class="head"><b class="title"></b><button class="x" aria-label="Close">×</button></div><div class="sub"></div><div class="rows"></div><div class="foot"></div></div>';
  document.body.appendChild(wrap); document.body.appendChild(p); document.body.appendChild(st); document.body.appendChild(b); document.body.appendChild(t); document.body.appendChild(fl); document.body.appendChild(m);
  const cs = document.createElement('style');
  cs.textContent = `#u2hud{position:fixed;z-index:3;right:calc(10px + env(safe-area-inset-right));top:calc(10px + env(safe-area-inset-top));font:700 13px/1.3 ${F};color:#fff;text-align:right;pointer-events:none;text-shadow:0 1px 3px #000,0 0 10px rgba(0,0,0,.5)}
#u2hud .c{color:#8ff08a;font-size:20px;letter-spacing:.02em}
#u2hud .r{font-style:normal;color:#ffd45e;margin-left:8px;font-size:12px}
#u2hud .u2bar{margin:4px 0 3px;width:118px;height:9px;margin-left:auto;border-radius:5px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.35);overflow:hidden}
#u2hud .u2bar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ff5a4a,#ffd45e 45%,#5ce27a);transition:width .2s}
#u2hud .u2kit{font:600 11px/1.45 ${F};color:#dbe9f0}
#u2hud .u2stars{font:700 15px/1.15 ${F};color:#ff5a4a;letter-spacing:.1em;text-shadow:0 1px 4px #000}
#u2hud .u2stars:empty{display:none}
#u2hud .u2snd{padding:0;margin:5px 0 0 auto;width:34px;height:34px;display:flex;align-items:center;justify-content:center;border-radius:50%;border:1px solid rgba(255,255,255,.28);background:rgba(12,17,20,.72);color:#eaf4f9;cursor:pointer;pointer-events:auto;-webkit-tap-highlight-color:transparent}
#u2hud .u2snd.off{color:#8d9aa2;border-color:rgba(255,255,255,.16)}
#u2hud .u2snd.on{transform:scale(.94)}
#u2prompt{position:fixed;z-index:3;right:calc(10px + env(safe-area-inset-right));bottom:calc(104px + env(safe-area-inset-bottom));max-width:min(64vw,300px);box-sizing:border-box;padding:9px 13px;border-radius:12px;background:rgba(12,17,20,.86);border:1px solid rgba(255,255,255,.22);color:#fff;font:600 13px/1.35 ${F};text-align:right;pointer-events:none}
#u2act{position:fixed;z-index:4;right:calc(16px + env(safe-area-inset-right));bottom:calc(20px + env(safe-area-inset-bottom));width:84px;height:84px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 35% 30%,#ffe27a,#f5a623 62%,#c67a10);color:#20160a;font:800 15px ${F};letter-spacing:.06em;box-shadow:0 4px 16px rgba(0,0,0,.5),inset 0 -3px 8px rgba(0,0,0,.25);cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;user-select:none}
#u2act.idle{background:radial-gradient(circle at 35% 30%,#c9d6dd,#8c9aa3 62%,#67737a);color:#1d262b;opacity:.86}
#u2act.on{transform:scale(.94)}
#u2acts{position:fixed;z-index:4;right:calc(16px + env(safe-area-inset-right));bottom:calc(20px + env(safe-area-inset-bottom));width:84px;pointer-events:none}
#u2acts .u2x{position:absolute;right:0;width:66px;height:66px;margin-right:9px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 35% 30%,#4a5b66,#2c3841 62%,#1d262c);color:#eaf4f9;font:800 11px/1.1 ${F};letter-spacing:.04em;text-align:center;border:1px solid rgba(255,255,255,.28);box-shadow:0 3px 12px rgba(0,0,0,.5),inset 0 -2px 6px rgba(0,0,0,.3);cursor:pointer;pointer-events:auto;touch-action:none;-webkit-tap-highlight-color:transparent;user-select:none}
#u2acts .u2x.on{transform:scale(.92);background:radial-gradient(circle at 35% 30%,#ffe27a,#f5a623 62%,#c67a10);color:#20160a}
#u2toast{position:fixed;z-index:4;left:50%;transform:translateX(-50%);bottom:calc(126px + env(safe-area-inset-bottom));max-width:min(86vw,440px);box-sizing:border-box;padding:10px 16px;border-radius:12px;background:rgba(10,15,18,.9);border:1px solid rgba(255,255,255,.16);color:#fff;font:600 13.5px/1.35 ${F};text-align:center;opacity:0;transition:opacity .25s;pointer-events:none}
#u2toast.on{opacity:1}
#u2flash{position:fixed;inset:0;z-index:3;background:#fff;opacity:0;pointer-events:none}
#u2menu{position:fixed;inset:0;z-index:7;background:rgba(6,9,11,.82);display:flex;align-items:center;justify-content:center;font:600 14px/1.35 ${F};-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
#u2menu[hidden]{display:none}
#u2menu .card{width:min(94vw,540px);max-height:min(88vh,720px);display:flex;flex-direction:column;background:#131a1f;border:1px solid rgba(255,255,255,.14);border-radius:16px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.6)}
#u2menu .head{display:flex;align-items:center;gap:10px;padding:14px 14px 6px}
#u2menu .title{flex:1;color:#fff;font:800 17px/1.2 ${F}}
#u2menu .x{width:40px;height:40px;flex:0 0 auto;border:0;border-radius:11px;background:#2a343b;color:#fff;font:400 24px/1 ${F};cursor:pointer}
#u2menu .sub{padding:0 14px 8px;color:#9fb2bd;font:600 12px/1.4 ${F}}
#u2menu .rows{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:0 8px 8px}
#u2menu .row{display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;margin:5px 0;padding:12px 12px;border:1px solid rgba(255,255,255,.1);border-radius:11px;background:#1c252b;color:#eaf2f6;font:600 14px/1.25 ${F};text-align:left;cursor:pointer}
#u2menu .row:disabled{opacity:.42;cursor:default}
#u2menu .row.good{background:#1c3a26;border-color:rgba(120,240,140,.3)}
#u2menu .row.warn{background:#3a2418;border-color:rgba(255,180,90,.3)}
#u2menu .row b{flex:1;font-weight:700}
#u2menu .row i{font-style:normal;color:#9fb2bd;font-size:12px;white-space:nowrap}
#u2menu .row em{font-style:normal;color:#8ff08a}
#u2menu .foot{padding:8px 14px 14px;color:#8598a3;font:600 11.5px/1.4 ${F}}
#u2menu input{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:#0e1418;color:#fff;font:700 15px ${F}}
@media (max-width:420px){#u2act{width:74px;height:74px;font-size:14px}#u2acts{width:74px}#u2acts .u2x{width:58px;height:58px;font-size:10.5px;margin-right:8px}#u2hud .c{font-size:18px}#u2prompt{bottom:calc(96px + env(safe-area-inset-bottom))}}`;
  document.head.appendChild(cs);
  el = { wrap, prompt: p, act: b, stack: st, toast: t, flash: fl, menu: m, title: m.querySelector('.title'), sub: m.querySelector('.sub'), rows: m.querySelector('.rows'), foot: m.querySelector('.foot') };
  /* the speaker: tap it to shut the game up, and the choice is remembered */
  el.snd = wrap.querySelector('.u2snd');
  paintSound();
  el.snd.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    const c = unlock();
    if (!c) { try { toast('This browser will not give the game a voice — check the site is allowed to play audio.', 3200); } catch (x) { } return; }
    toggleMute(); paintSound(); sfx('ui');
    el.snd.classList.add('on'); setTimeout(() => el.snd.classList.remove('on'), 120);
  });
  b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('on'); sfx('tap'); if (onAct) onAct(); });
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => b.classList.remove('on'));
  b.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (onAct) onAct(); } });
  /* every extra button does its own thing */
  st.addEventListener('pointerdown', e => {
    const d = e.target && e.target.closest ? e.target.closest('.u2x') : null;
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    d.classList.add('on'); setTimeout(() => d.classList.remove('on'), 140);
    sfx('tap');
    const a = extras[+d.dataset.i];
    if (a && a.run) a.run();
  });
  m.querySelector('.x').addEventListener('click', () => { sfx('ui'); closePanel(); });
  paint();
  return el;
}

/* redraw the numbers; called whenever something is picked up, bought or spent */
export function paint() {
  if (!el.wrap) return;
  el.wrap.querySelector('.c').textContent = money(S.cash);
  el.wrap.querySelector('.r').textContent = 'REP ' + S.rep;
  el.wrap.querySelector('.u2bar i').style.width = Math.max(2, S.health) + '%';
  el.wrap.querySelector('.u2stars').textContent = S.wanted ? '★'.repeat(S.wanted) + '☆'.repeat(Math.max(0, 5 - S.wanted)) : '';
  const kit = [];
  kit.push(S.cans + (S.cans === 1 ? ' can' : ' cans'));
  kit.push(S.textas + (S.textas === 1 ? ' texta' : ' textas'));
  if (S.weapon) kit.push(S.weapon);
  if (S.props.length) kit.push(S.props.length + (S.props.length === 1 ? ' place' : ' places'));
  el.wrap.querySelector('.u2kit').textContent = kit.join('  ·  ');
}

/* the buttons: the nearest thing gets the big one, everything else in reach stacks above it.
   Each entry is { verb, hint, run } and gets its own tap, so you never have to guess which of the
   wall, the car and the bloke is going to be picked. */
let extras = [], mainAction = null;
const narrow = () => { try { return !!(window.matchMedia && window.matchMedia('(max-width:420px)').matches); } catch (e) { return false; } };
const safe = ' + env(safe-area-inset-bottom)';

export function setActions(list) {
  if (!el.act) return;
  list = list || [];
  const main = list[0] || null, rest = list.slice(1, 5);
  mainAction = main; extras = rest;
  el.act.firstChild.textContent = main && main.verb ? main.verb + (main.key ? '  ' + main.key : '') : 'USE';
  el.act.classList.toggle('idle', !main || !main.verb);
  if (el.prompt) { el.prompt.hidden = !main; if (main) el.prompt.textContent = main.hint || main.verb || ''; }
  if (!el.stack) return;
  while (el.stack.children.length > rest.length) el.stack.removeChild(el.stack.lastChild);
  while (el.stack.children.length < rest.length) {
    const d = document.createElement('div'); d.className = 'u2x';
    d.setAttribute('role', 'button'); d.setAttribute('tabindex', '0');
    el.stack.appendChild(d);
  }
  const sm = narrow(), P0 = sm ? 74 : 84, E = sm ? 58 : 66, GAP = 10;
  [...el.stack.children].forEach((d, i) => {
    const a = rest[i];
    d.textContent = (a.verb || 'USE') + (a.key ? '  ' + a.key : '');
    d.setAttribute('aria-label', a.hint || a.verb || 'do it');
    d.dataset.i = i;
    d.style.bottom = 'calc(' + (P0 + GAP + i * (E + GAP)) + 'px' + safe + ')';
  });
  if (el.prompt) el.prompt.style.bottom = 'calc(' + (20 + P0 + GAP + rest.length * (E + GAP) + (rest.length ? 8 : 10)) + 'px' + safe + ')';
}
export const actionAt = i => (i ? extras[i - 1] : mainAction) || null;
export const getTarget = () => mainAction;


/* ---------- the run button ----------
   It writes K.sh, the same key the keyboard's Shift sets. Hold it and you sprint while it is down;
   tap it and the sprint stays on until the next tap, so one thumb can steer while you run. */
export function buildRun(K) {
  const b = document.createElement('div');
  b.id = 'u2run'; b.setAttribute('role', 'button'); b.setAttribute('tabindex', '0');
  b.setAttribute('aria-label', 'Run'); b.innerHTML = '<span>RUN</span>';
  document.body.appendChild(b);
  const cs = document.createElement('style');
  cs.textContent = `#u2run{position:fixed;z-index:4;left:calc(22px + env(safe-area-inset-left));bottom:calc(208px + env(safe-area-inset-bottom));width:66px;height:66px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 35% 30%,#5d6f7c,#33424c 62%,#22303a);color:#eaf4f9;font:800 12px ${F};letter-spacing:.05em;border:1px solid rgba(255,255,255,.3);box-shadow:0 3px 12px rgba(0,0,0,.5),inset 0 -2px 6px rgba(0,0,0,.3);cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;user-select:none;transition:transform .08s}
#u2run.on{background:radial-gradient(circle at 35% 30%,#9ef7a0,#39c46b 62%,#1f7a44);color:#08210f;transform:scale(.94)}
@media (orientation:portrait){#u2run{left:calc(14px + env(safe-area-inset-left));bottom:calc(22px + env(safe-area-inset-bottom))}}
@media (max-width:420px){#u2run{width:58px;height:58px;font-size:11px}}`;
  document.head.appendChild(cs);
  const on = v => { K[SPRINT_KEY] = v ? 1 : 0; b.classList.toggle('on', !!v); };
  /* hold it and you run; a quick tap latches the run on, and the next tap switches it off,
     because one thumb cannot hold the button and steer at the same time */
  let downAt = 0, latched = false;
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    try { b.setPointerCapture(e.pointerId); } catch (x) { }
    downAt = Date.now();
    if (latched) { latched = false; on(0); } else on(1);
  });
  const release = () => { if (!K[SPRINT_KEY]) return; if (!latched && Date.now() - downAt < 220) { latched = true; return; } on(0); };
  for (const n of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) b.addEventListener(n, release);
  b.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); on(1); } });
  b.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') on(0); });
  addEventListener('blur', () => { latched = false; on(0); });
  return b;
}

export function toast(text, ms = 2200) {
  if (!el.toast) return;
  el.toast.innerHTML = text; el.toast.classList.add('on'); clearTimeout(toasting);
  toasting = setTimeout(() => el.toast.classList.remove('on'), ms);
}
export function blink(ms = 90) { if (el.flash) { el.flash.style.transition = 'none'; el.flash.style.opacity = .5; setTimeout(() => { el.flash.style.transition = 'opacity .3s'; el.flash.style.opacity = 0; }, ms); } }

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const panelOpen = () => !!el.menu && !el.menu.hidden;

/* rows: [{ label, note, right, cls, disabled, onPick }] — any row may be { html } instead */
export function openPanel(o) {
  if (!el.menu) return;
  sfx('open');
  el.title.textContent = o.title || '';
  el.sub.innerHTML = o.sub ? esc(o.sub) : '';
  el.foot.innerHTML = o.foot ? esc(o.foot) : '';
  el.rows.innerHTML = '';
  for (const r of o.rows || []) {
    if (r.html !== undefined) { const d = document.createElement('div'); d.innerHTML = r.html; el.rows.appendChild(d); continue; }
    const b = document.createElement('button'); b.className = 'row' + (r.cls ? ' ' + r.cls : '');
    b.innerHTML = `<b>${esc(r.label)}</b>${r.note ? `<i>${esc(r.note)}</i>` : ''}${r.right ? `<em>${esc(r.right)}</em>` : ''}`;
    b.disabled = !!r.disabled;
    if (r.disabled) b.addEventListener('click', () => sfx('deny'));
    if (r.onPick) b.addEventListener('click', () => { sfx('tap'); r.onPick(b); });
    el.rows.appendChild(b);
  }
  el.menu.hidden = false; el.rows.scrollTop = 0;
  if (o.after) o.after(el.menu);
}
export function closePanel() { if (el.menu) { if (!el.menu.hidden) sfx('ui'); el.menu.hidden = true; } }
