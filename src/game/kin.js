/* The vertical half of walking: jumping, crouching and rolling.
   Kept out of the frame loop so it can be tested on its own, the same way game/run.js holds the
   stride. The player object carries the state:

     P.cr     0 standing .. 1 right down on the heels
     P.up     1 while his feet are off the ground
     P.vy     how fast he is going up (negative coming down)
     P.rollT  seconds left of a roll

   Keys come from the same K the rest of the game reads: K.j is jump (held), K.c is crouch (held). */
export const JUMP = 4.7;          // metres a second at the top of a hop: about a metre off the ground
export const GRAV = 13.5;         // and how hard he comes back down
export const ROLL = .42;          // seconds of roll
export const ROLL_SPEED = 6.4;    // metres a second he throws himself forward

/* crouch down and stand back up; then a hop when jump is asked for and there is ground under him */
export function stepWalk(P, K, phys, dt) {
  const wantCrouch = K && K.c ? 1 : 0;
  P.cr = (P.cr || 0) + (wantCrouch - (P.cr || 0)) * Math.min(1, dt * 9);
  if (P.cr < .004) P.cr = 0;
  if (K && K.j && !P.up && !P.u && P.cr < .55) { P.up = 1; P.vy = JUMP; P.took = 1; }
  if (P.up) {
    P.vy = (P.vy || 0) - GRAV * dt;
    P.y += P.vy * dt;
    const g = phys.ground(P.x, P.z, P.y + .25), gu = phys.gu;
    if (P.y <= g) { P.y = g; P.vy = 0; P.up = 0; P.u = gu; P.land = 1; }
  }
  if (P.rollT > 0) P.rollT = Math.max(0, P.rollT - dt);
  return P;
}

/* a dive forward, out of the way of whatever is coming. Nothing happens in mid-air, already rolling,
   or while driving. */
export function roll(P) {
  if (P.rollT > 0 || P.up || P.u) return false;
  P.rollT = ROLL;
  P.vx = (P.vx || 0) + Math.sin(P.yaw) * ROLL_SPEED;
  P.vz = (P.vz || 0) - Math.cos(P.yaw) * ROLL_SPEED;
  return true;
}

/* stand him back up, e.g. when a menu opens or he gets in a car */
export function uncrouch(P) { P.cr = 0; return P; }
