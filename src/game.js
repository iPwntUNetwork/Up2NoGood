/* Your game goes here. `world` is the same object as window.melbourne in the browser console.
   Useful parts (metres and radians; north is negative z):
     world.player            x, y, z, yaw of the player
     world.go('Box Hill')    jump to a station, or go(x, z) for a spot on the map
     world.scene, world.camera, world.THREE    add your own objects
     world.physics.ground(x, z, y)             floor height near a point
     world.rides             Lime bikes and scooters: nearest, take, park (notes in src/city/rides.js)
     world.metro             trains, trams and stations
   Split bigger games into more files and import them from here. */

/* runs once, when the city is ready */
export function startGame(world) {
}

/* runs every frame, after the player and the city have moved and before the picture is drawn; dt is in seconds.
   It pauses while the full-screen map is open. */
export function updateGame(dt, world) {
}
