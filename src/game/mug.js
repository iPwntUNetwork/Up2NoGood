/* Holding people up.
   Walk up to somebody on the footpath and the button offers to lean on them: with a weapon
   it is a proper hold-up, without one it is a shove and loose change. Either way they run
   for it, and a copper watching puts a star on you. You can only lean on the same person
   once every couple of minutes. */
import { S, toast, money, paint, blink } from './state.js';
import { charge, nearestCopDist } from './police.js';
import { sfx } from '../audio.js';

let clock = 0;
const COOL = 110;                 // seconds before the same person has anything again
const RUN = 24;                   // how long they keep running for
const running = [];               // people still sprinting off, and the pace to give back

export function tickMug(dt) {
  clock += dt;
  for (let i = running.length - 1; i >= 0; i--) {
    const r = running[i];
    if (clock < r.until) continue;
    r.p.v = r.v0; r.p.still = r.still; running.splice(i, 1);
  }
}

export function nearestPerson(world, P, r = 2.6) {
  const list = (world.people && world.people.list) || [];
  let best = null, bd = r;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p || p.x === undefined || (p.vis !== undefined && p.vis < .35)) continue;
    if (Math.abs((p.y || 0) - P.y) > 2.2) continue;
    const d = Math.hypot(p.x - P.x, p.z - P.z);
    if (d < bd) { bd = d; best = p; }
  }
  return best ? { person: best, dist: bd } : null;
}

function flee(p) {
  /* send them off at a run along whichever way they were already going, then let them settle */
  if (!p.__v0) p.__v0 = p.v || 1.2;
  p.v = Math.max(1.4, Math.min(4.2, p.__v0 * 2.8));
  p.still = 0;
  running.push({ p, v0: p.__v0, still: p.__still0 || 0, until: clock + RUN });
}

export function holdUp(world, hit, P) {
  if (!hit || !hit.person) { toast('Nobody close enough.', 1500); sfx('deny'); return false; }
  const p = hit.person, armed = !!S.weapon;
  if (p.__robbed && clock - p.__robbed < COOL) { toast('They already handed everything over. Nothing left.', 1900); sfx('deny'); return false; }
  p.__robbed = clock; p.__still0 = p.still || 0;
  const amount = armed ? 18 + Math.round(Math.random() * 110) : 4 + Math.round(Math.random() * 24);
  S.cash += amount;
  const repLoss = armed ? 2 : 1;
  S.rep = Math.max(0, S.rep - repLoss);
  flee(p);
  paint(); blink(70);
  sfx(armed ? 'hit' : 'punch'); sfx('cash', { at: .28, vol: .9 });
  toast((armed ? 'Held up' : 'Shoved') + ' a local for ' + money(amount) + '. Rep -' + repLoss + '. They bolted.', 2600);
  try {
    if (armed) charge(1, 'Somebody always sees a hold-up.');
    else if (nearestCopDist(P) < 30) charge(1, 'A cop saw the shove.');
  } catch (e) { }
  return true;
}
export const robHint = () => S.weapon ? 'ROB — hold up this person' : 'SHAKE DOWN — this person\'s loose change';
