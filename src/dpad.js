/* Touch D-pad: one 8-way pad, so a thumb can slide between directions without lifting.
   Writes to the same key state as the arrow keys. Appears only on touch devices. */
export function buildDpad(K, onUse) {
  const el = document.createElement('div'); el.id = 'dpad'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Movement'); const A = { u: 0, r: 90, d: 180, l: 270 }, N = { u: 'Forward', r: 'Right', d: 'Back', l: 'Left' }, B = {};
  for (const k in A) { const b = document.createElement('div'); b.className = 'k ' + k; b.setAttribute('role', 'button'); b.setAttribute('aria-label', N[k]); b.innerHTML = `<svg viewBox="0 0 24 24" style="transform:rotate(${A[k]}deg)"><path d="M12 6.5 19 16H5z"/></svg>`; el.appendChild(b); B[k] = b; } document.body.appendChild(el);
  let id = null; const set = s => { for (const k in B) { const on = s.includes(k); K[k] = on ? 1 : 0; B[k].classList.toggle('on', on); } };
  const at = e => { const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; if (Math.hypot(x, y) < .16) return set(''); const s = Math.round(Math.atan2(x, -y) / (Math.PI / 4)); set({ 0: 'u', 1: 'ur', 2: 'r', 3: 'dr', 4: 'd', '-4': 'd', '-3': 'dl', '-2': 'l', '-1': 'ul' }[s]); };
  const end = e => { if (e && e.pointerId !== id) return; id = null; set(''); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); if (id !== null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch (_) { } onUse && onUse(); at(e); }); el.addEventListener('pointermove', e => { if (e.pointerId === id) at(e); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, end);
  document.addEventListener('touchmove', e => e.preventDefault(), { passive: false }); /* touchstart is left alone: cancelling it would stop the page taking keyboard focus */ document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('visibilitychange', () => { if (document.hidden) { id = null; set(''); } });
  const show = v => el.classList.toggle('show', v); show(matchMedia('(any-pointer: coarse)').matches || navigator.maxTouchPoints > 0); addEventListener('pointerdown', e => { if (e.pointerType === 'touch') show(true); }, true); addEventListener('keydown', e => { if (/^(Arrow|[wasd]$)/i.test(e.key || '')) show(false); }); return el;
}
