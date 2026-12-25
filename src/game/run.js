/* How fast the walker is going: a walk, or a run while the run button is held.
   The button lives in the hud and writes K.sh; the keyboard sets the same key with Shift. */
import { lerp } from '../core.js';

export const SPRINT_KEY = 'sh';

/* returns the stride in metres a second, and builds P.run up or back down to match */
export function stride(K, P, dt, f) {
  const sprint = !!K[SPRINT_KEY] && f > 0;
  P.run = sprint ? Math.min(1, P.run + dt * 2.4) : Math.max(0, P.run - dt * 3.2);
  return (f < 0 ? 3 : lerp(4.3, 7.9, P.run * P.run)) * (f ? 1 : .62);
}
