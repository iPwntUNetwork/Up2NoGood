/* How fast the walker is going: a walk, or a run while the run button is held.
   The button lives in the hud and writes K.sh; the keyboard sets the same key with Shift. */
import { lerp } from '../core.js';

export const SPRINT_KEY = 'sh';

/* returns the stride in metres a second, and builds P.run up or back down to match.
   Crouched, he creeps: half speed, and no sprinting while he is down. */
export function stride(K, P, dt, f) {
  const cr = P.cr || 0, r0 = P.run || 0, sprint = !!K[SPRINT_KEY] && f > 0 && cr < .4;
  P.run = sprint ? Math.min(1, r0 + dt * 2.4) : Math.max(0, r0 - dt * 3.2);
  return (f < 0 ? 3 : lerp(4.3, 7.9, P.run * P.run)) * (f ? 1 : .62) * (1 - .48 * cr);
}
