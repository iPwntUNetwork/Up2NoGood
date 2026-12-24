# memory.md: Up2NoGood

Notes for the AI helper in a new chat. Read this first, then `README.md`, then `src/game.js`.
Last updated: 24 December 2026.

## What this is
The user is making a game called **Up2NoGood**, set in a walkable 3D model of Melbourne. The city is built. The game itself is not started: `src/game.js` still has two empty functions. **The user has not said what the player does in the game. Ask before designing anything.**

It runs in the browser from one file, `index.html` (about 25 MB, no other files needed), made with three.js. It must work on the user's tablet and phone.

## How to talk to the user
- They asked: "tell me one step at a time and make it simple". Give one step, with one command to copy, then wait for the result.
- They work in a terminal on their server. Say which folder to be in.

## Where things are
- **GitHub (private):** `git@github.com:iPwntUNetwork/Up2NoGood.git`, branch `main`.
- **Server (VPS):** login `ops@lab`, source in `~/game/melbourne`, nginx web root `/var/www/html`.
- **Live game:** `/var/www/html/up2nogood/index.html`, address `/up2nogood/`. Only the finished file goes there, never the source or a `.git` folder.
- `.gitignore` skips `node_modules/`, `/index.html`, `/index.html.gz` and `*.tar.gz`. `src/index.html` is a source file and must stay in Git.

## Commands (run in `~/game/melbourne`)
Get changes made elsewhere:
```bash
git pull
```
Build and publish:
```bash
npm run build && sudo install -m 644 index.html /var/www/html/up2nogood/index.html && sudo gzip -9 -k -f /var/www/html/up2nogood/index.html
```
Save to GitHub:
```bash
git add . && git commit -m "What I changed" && git push
```
On a fresh copy, run `npm ci --omit=dev` once first. Node 18 or newer.

## Status
Done:
- Detailed city centre (postcode 3000) with stations, tunnels, shops, people, traffic.
- All of the suburbs along every metropolitan train and tram line: 227 stations, 38 services, moving trains and trams.
- Lime bikes and scooters placed around the map (691 in the centre, more in the suburbs). They are only parked: riding is not built.
- Full-screen map: tap the small map, slide it, tap a place to respawn there.
- Touch controls (D-pad), and lighter settings for phones and tablets.
- Building from source, GitHub and the live site are set up.
- Southern Cross, Spencer Street side (24 Dec 2026). The surveyed stair list (`H.sx.st`) had nothing from Spencer Street up to the Bourke Street bridge, and the street frontage was the blank backs of the inward-facing shops. Added:
  - A walkable stair from the concourse floor up to the bridge's east end. Built by appending `SPST` to the surveyed list in `src/city/cross.js`, so it gets the same steps, balustrades and `phys.deck` as the surveyed ones. It runs x -1336 (foot, ground) to -1348 (top, y 5.0 = `X.by`) at z -425.4, 3.6 m wide. That z band is the only clear one: the luggage lockers are at x -1331, z -427.6..-434 and a small surveyed building sits at x -1360..-1338, z -449..-433.
  - A street-facing row in `src/city/crossfit.js` at front x -1326.2 facing east (E), bodies back to -1330.6 where the inward-facing row's back wall is: Hungry Jack's (red `#b8242c`, yellow `#ffd84a`, walk-in, with a big sign over it) at z -438.6, the Coach Terminal at -445.8, Spencer St Lotto at -411, Pharmacy at -399, and a "Bourke Street Bridge" post sign at (-1333.2, -420.6).
  - Keep z -421..-430 free: that is the walk from the stair foot out to the Spencer Street footpath (x -1322..-1313).
  - The Spencer Street frontage line is x -1322 (also `inCross`), the street edge of the station. Its glass walls start at y 9, so ground level there is open.
- Startup crash, 24 Dec 2026: `TypeError: Cannot read properties of undefined (reading 'length')` in `trainCar`. The V/Line sets at Southern Cross are built by `set()` in `buildVehicles`, which calls `trainCar(-1)` with **only the cab** (the old signature had an optional `tint`). The tram-tooling rebuild started reading `cls.length` for its seat randomiser, so every page threw during `buildVehicles` and the game never got past "building the city" — hidden until the splash printed the error. Fixed by normalising the class at the top of `trainCar` (`if (!CLASSES[cls]) cls = 'comeng'`) and in `trainSet`. Lesson: anything reachable from `trainCar`/`trainSet` must work with the class argument missing.
- Trains rebuilt on the tram tooling (24 Dec 2026). The first version of the four classes used the old `loft()` tube, so the windows were painted on and the cab was a slab. `trainCar(cab, cls)` in `src/vehicles.js` now uses the same three tools as `modernCar`:
  - `shell(b, X, TPROF, cf, hole)` with a real car profile (`TPROF`, 13 points: tuck, skirt, window band at 1.84/1.98/2.95/3.1, then the roof curve) and window plus door openings actually cut out. Ribbed stainless (Hitachi, Comeng) is a set of thin `side` strips on the solid pieces only.
  - `saloon()` behind the glass: floor 1.12, ceiling light strips, blue seats every 1.42 m, grab poles, a few seated passengers (load .16).
  - `nose()` for the cab front, so the X'Trapolis really is the round one and the Comeng the raked one. Front liveries come from the `mc(y, q)` colour function (skirt / yellow / blue / white / light blue / glass by height and across the face), with chevrons and Vees added as `decal` triangles on the returned surface and lamps as glow boxes.
  - Cab destination signs come from `display()` and are attached in `trainSet` (CITY LOOP at one end, FLINDERS ST at the other) at y 3.14, pushed 4 cm proud of the nose so they clear the raked surface; `withBlob` gives each car a contact shadow.
  - The gangway end is closed with a dark cap (`capEnd`) — the shell leaves the ends open and you could see straight through the car.
  - Cost is about 3,000-3,900 triangles a car against 1,900 for a tram section, so keep the seat spacing and `load` low if the tablet struggles.
- Realistic bodies (24 Dec 2026). The player, the moving traffic and the crowd were rebuilt.
  - **Traffic (`src/game/cars.js`)**: the twelve driving cars were a handful of boxes. `carShell` now lofts a car from cross-sections along its length — `[x, sillY, sillHalfW, beltY, beltHalfW, topY, topHalfW]` per station, in `CARS.sedan|hatch|van` — and paints the valance, flank, window band and roof per ring segment, so the glass is part of the body rather than a box stuck on it. The windscreen and rear screen are the "roof" strip wherever the roofline is raked (`|Δ topY| > .05`, painted glass); `glass`/`pillars` x-intervals decide which bands are windows. `surface(st).half(x, y)` returns the body's half width at any point, and every lamp, plate and handle is placed with it, so fittings sit in the panel instead of floating (that was the bug that made red blocks hang off the boot).
  - Three body kinds now: sedan 4.5 m, hatch 4.05 m, van 5.1 m. `makeCar(colour, kind)` and `carGeos` take a kind string (`true` still means van); `ROSTER` in `addCar` decides what drives past. Collision constants (RAD .95, wheel radius .33, wheels at `L * .32`) are unchanged.
  - **Player (`src/game/avatar.js`)**: `Batch.rev` can only make circles, which is why the head read as a bucket. Added `oval()` (different width and depth, superellipse, per-quad outward winding via `qo()`), and the skull is now `HEAD_R` — jaw, cheekbones, crown — with the hair a shell round the back at `headAt(y)` radii, a flattened ear, a small nose bridge and a hand with four fingers and a thumb. The bandana and the hair shells must include the ring's `cz` offset or the chin and nose poke through them (that was the pale cone in the preview).
  - **Crowd (`src/people.js`)**: two more casts (a hi-vis tradie using a new `o.hivis` paint that writes slot 5 fixed colour, and an older shopper in a long coat), and heights now spread .90–1.11 instead of .94–1.08.
  - **Looking at models without a browser**: `tools/model_dump.mjs` (needs `npm i --no-save jsdom`) dumps `/tmp/avatar.json`, `/tmp/car_sedan|car_van|car_hatch.json` and `/tmp/person.json`; `tools/model_render.py` (needs `pip install --break-system-packages pillow numpy`) z-buffers them into `/tmp/avatar.png`, `/tmp/car.png`, `/tmp/van.png`, `/tmp/hatch.png`, `/tmp/person.png`. It replaces `avatar_dump.mjs`/`avatar_render.py`. The dump also fails loudly if a car is the wrong length, floats off the road, or costs more than 3,200 triangles. It is flat-shaded and canvas textures are stubs, so lettering and the skull print do not appear — never judge those from it.
  - Not done: the parked cars stamped into the city tiles (`carModel` in `src/city/detail.js`) are still the old blocky shape, so they look plainer than the driving ones.
- Respawn at a police station (24 Dec 2026). Being busted used to drop you on the nearest **railway** station platform. `src/game/stations.js` (new) lists 24 real Victorian police stations as world metres — converted from lat/long with the same EPSG:28355 transform and street-grid rotation as `tools/citylib.py`, the address in a comment on each row — plus `nearestStation(P)` and a blue "POLICE / <name>" board on a post at each one. `bust()` in `src/game/police.js` now takes the nearest station, snaps it with `world.metro.spot` (the map-teleport snap), goes there and stands the sign on the exact spot you wake up on; the toast names that station. If the nearest few cannot be stood on it falls back to the old railway behaviour. Signs are lazy: `updateStations` puts one up within 220 m of the player, `bust` puts one up where you wake. Nothing is snapped at start-up, so the outer suburbs (Werribee, Frankston) cost nothing and `metro.spot` returns null there anyway — which is also why `bust` checks the spot before it moves you. Also: being busted now calls `exitCar(P)` first, or `driveCar` would drag you back to the arrest point every frame. Tests `node tools/game_test.mjs` → 38 pass (3 new: nearest station chosen, wake-up spot matches the sign, the sign stands on the ground).
- The four Melbourne train classes (24 Dec 2026). Every metro service used to be the same generic train. Now there are four, built in `src/vehicles.js` by `trainCar(cab, cls)` with `cls` = `hitachi` | `comeng` | `xtrap` | `siemens`, and `trainSet(cls, k)` (the old `trainSet(k)` still works and means Comeng, for the standing trains in `src/city/cross.js`; the loop in `src/city/under.js` asks for `xtrap`). Body size is unchanged (half-width 1.52, length 11.7, height 4.05), so the collision constants (11.9 / 1.52) still hold.
  - Hitachi: bare stainless, eight horizontal flute strips, flat square ends, two flat screens, yellow lower front with a blue chevron. Comeng: stainless with flutes, blue band above and below the windows, blue doors, flat raked cab with a three-pane black screen and a blue V. X'Trapolis 100: smooth silver, big blue cant-rail band above the windows and blue doors, rounded nose, yellow surround with a black screen and a blue lower panel. Siemens Nexas: whiter body with a blue waist line and blue doors, raked nose, yellow surround with a light-blue mask, white lower front.
  - The cab face is drawn as flat (z, y) polygons through the local `face(pts, mat, colour, glass, layer)` helper. Each layer steps out by 16 mm (`layer`), which is what stops the cab z-fighting. Winding is fixed automatically by the polygon's signed area, so faces never come out inside-out.
  - Which class runs which line is in `src/metro/metro.js` (`FLEET`, `OLD`, `fleetOf`, `classOf`): X'Trapolis on Alamein, Belgrave, Glen Waverley, Lilydale; Siemens on Hurstbridge, Mernda and the Sunbury - Pakenham through line; Comeng on Craigieburn, Upfield, Cranbourne, Frankston, Williamstown, Werribee - Sandringham and Stony Point; Hitachi mixed back into Craigieburn and Upfield (every 3rd service) and Williamstown (every 4th), which is where they finished in 2014.
  - The free pool is now per class (`free.train` is a Map keyed by class, up to 3 of each), so a Hitachi never comes back as a Siemens. Geometry is cached per class name in `gcache`, so the four classes cost 12 extra cached car models.
- Startup page (24 Dec 2026). The plain `Loading…` div was replaced by a poster splash: the artwork is `src/assets/up2nogood.jpg`, inlined by `tools/build.mjs` into the `__POSTER__` token in `src/index.html` (a `data:image/jpeg;base64,` URL, which is why the built page is 26.5 MB rather than 25.6 MB). The layout is `.art` (poster, `contain`) plus `.panel` (UP2NOGOOD / WORLD MAP GAME, an indeterminate bar and five boot lines that fade in on CSS delays) — a row in landscape, a column in portrait. Only `transform` and `opacity` animate, so the scanner bar keeps moving while the main thread is blocked building the city. `start()` is called straight away again — the splash is parsed and painted before the big inline script runs, which the old "Loading…" div already proved, and deferring it through `requestAnimationFrame` only added a way for the game never to start. `src/boot.js` turns the splash into a real boot log: `bootStep()` replaces the placeholder lines with actual stages (engine started, artwork, webgl, city, tiles, first frame, ready), `bootYield()` hands the thread back for one paint between the heavy stages so the lines appear as they happen, `bootFail()` prints the error in red on the page, and `bootWatch()` says "still building, this device is slow" after 14 s and offers a tap-to-reload after 45 s. The splash fades (`.off`, 0.45 s) and is deleted 560 ms later, after a first `R.render` so nothing flashes blue underneath; any throw in `start()` now lands on the page instead of leaving the poster up forever.
- Map credits on screen (24 Dec 2026). Two places, both plain text with no links:
  - Full-screen map: a small pill at the bottom left shows "© OpenStreetMap contributors" all the time; a tap opens the rest of the list (Overture, City of Melbourne, Geoscience Australia, Vicmap, SRTM). Markup is in `buildMapView` in `src/metro/mapview.js`, styles are the `#netmap .cr` rules in `src/index.html`.
  - Game screen: the words "© OpenStreetMap contributors" in a small strip under the small map, made in `buildMinimap` in `src/minimap.js`; styles are the `#mapcredit` rule in `src/index.html`. It is positioned from the same `clamp(118px,35vmin,196px)` size as `#minimap`, so keep the two in step if that size changes.
  - Each licence still needs reading in full before publishing.

Next, waiting for the user to choose:
1. Rideable Lime bikes and scooters. The user wants these as the way to travel in the game.
2. The game itself. Nothing has been said about what the player does.

The tablet lag is **not** settled. The user said on 24 Dec 2026 that it was better, then on the same day that it is "very slow and laggy" again on an **Android tablet in Chrome**, worst everywhere, about the same, and that "frames flash here and there". `?min` made it only a bit better.

What was done about it on 24 Dec 2026 (`src/main.js` unless said otherwise):
- **The flash was a real bug.** The picture size (`R.setPixelRatio`) was changed *after* `R.render` in the same frame. Resizing the canvas throws the finished frame away, so the screen showed the page background until the next frame: a light blue flash, once a second while the scaler was busy. The wanted size now lives in `wantPr`, is applied at the **top** of `frame()` before drawing, and only when it moves by more than 6%, so it stops churning. `size()` re-applies it. **Never call `setPixelRatio` after `render`.**
- `wantPr` floor on LITE 0.5 to 0.42, so it can drop further before giving up.
- New one-way rung `trim()` (flag `cut`): after 4 s of play and 3 seconds running under 36 fps on LITE, fog far is capped at 270 m, the camera far at 290 m, city blocks are culled at 240 m instead of 300, and the build budgets drop to 1.5 ms. Nothing is recompiled or re-uploaded, so switching costs nothing. LITE only, never MIN.
- Per-frame building budgets cut on LITE: metro tiles 4 to 3 ms, city blocks 3 to 2 ms. They were spending 7 ms of a 16 ms frame while walking.
- Occlusion ray fan refreshed every 5 m on LITE instead of 2.5 m (about 240 raycasts each refresh).
- Small map repaints at most every 150 ms on LITE and only after moving a quarter of a metre or turning 1 degree. It was 12 times a second, on any 1 cm change.
- Shadow re-bake on LITE: map 1024 to 768, and re-baked every 31 m instead of 22.
- **`?stats`** shows one line at the top: fps, milliseconds before and during drawing, draw calls, triangles, picture size, tier, blocks drawn. It is the way to get numbers off a real device, since this sandbox has no browser.

- Metro livery on the trains, 24 Dec 2026 (the user rejected the models twice: "They still dont look like metro Melbourne trains"). Bodywork was never the whole problem — the **livery** carries the recognition, so it is now built in `src/vehicles.js`:
  - `CLASSES` has `livery` (0 none, 1 Metro jumbo patch, 2 Siemens) and `num` (the car number printed on the decal). Colours: cant rail `upper` `#0f57a6` on comeng/xtrap, dark window band `band` `#101d26`, `JUMBO` = `#0f57a6`/`#1b7fc4`/`#2fa3d6`.
  - `cf(y, x)` paints the body sides: `wedge(x)` is the blue angular patch sweeping back and up from the cab end (its front edge runs from 5.3 m behind the cab at the skirt to 2.6 m at the roof), `jb(x)` steps it through the three JUMBO blues. Metro cars also get blue door surrounds and a blue lower door panel.
  - `markMat(cls)` draws one 1024x512 canvas per class — white **METRO** wordmark low, car number above it — used as a transparent `MeshBasicMaterial` on a 4.6 x 2.3 plane (`markGeo`), attached in `trainSet` to both sides of each cab car at `xe = cab*(TL - C.xb - .5 - 2.3)`, y 2.02, mirrored with `scale.x = -1` so the text reads the right way on both sides.
  - Cab nose colour table per class: yellow to just under the roof with a bigger screen (Comeng one screen and a blue V, X'Trapolis yellow-blue-white skirt, Siemens white mask over blue, Hitachi silver over a yellow band). Expect a grey band above the screen — the raked nose shows its own roof head-on; that is normal.
  - Car numbers are stand-ins: 16M (Hitachi), 628M (Comeng), 912M (X'Trapolis), 782M (Siemens).
  - Checked in Node with a stub harness (`/tmp/p4.mjs`, builds every class set plus `trainSet('nonsense')`): 8 meshes a car, 3,854 triangles. `trainSet(cls)` with no count now defaults to 6 cars.

Still to find out: the `?stats` numbers from the tablet, and whether the flashes have stopped. With those, tune `trim()` (its thresholds are in one place) or go further.

- **The game is now "Up2NoGood — Burn City Adventures"**, 24 Dec 2026: a GTA-style game about Melbourne graffiti culture, set in this map. The user's brief: items to pick up (textas, spray paint, weapons), stations and tram stops you can catch transport from and spawn anywhere else, properties to buy, save points, and retail shops for clothes, food (health), paint and weapons. Built in `src/game/` and wired in from `src/game.js`; the city itself is untouched.
  - `src/game/state.js` — `S` (cash, health, rep, cans, textas, weapon, props, tag, tags, robbed), `load`/`store` to `localStorage` key `up2nogood-save-v1`, the HUD (cash, health bar, rep, kit), the one round **USE** button bottom right, the message line, the flash and a generic menu (`openPanel` with rows). Keyboard: **E** or **F** or Enter does the same as the button, Escape closes a menu. While a menu is open `updateGame` zeroes the movement keys so the player stands still.
  - `src/game/places.js` — shops are the **real shopfronts in `src/pois.json`**, capped per category (16 food, 9 grocer, 9 clothes, 4 gear) so the city has about 40 doors, not 151. Six paint shops sit in the **real laneways**: Hosier Lane (30.2, -90.1), Rutledge Lane, Centre Place, Degraves St, Cocker Alley, Manchester Lane — that is where the graffiti actually is. Six properties (`PROPS`) at real stations from $1,800 to $90,000, each paying rent per 45 s of play and acting as a safehouse. Ten save points at stations plus every owned property. Coloured poles mark them: yellow shop, pink paint, green save, blue property (stations have no pole, their buildings are the marker).
  - `src/game/items.js` — pickups come from a hash of **26 m squares**, so the same corner always has the same thing and nothing needs storing: 34% can, 21% texta, 8% wallet, the rest nothing or a rare weapon. A square whose ground is more than .55 m off the street, or where a wall pushes the point back, is skipped. Taken ones come back after 8 minutes. Walk over one to pick it up.
  - `src/game/tag.js` — indexes every blank wall panel the city already builds (`world.graffiti.surfaces`) into 40 m cells, finds the nearest within 4.5 m, draws the player's tag on a canvas (halo, outline, gradient fill, drips, a star; texta is a thin one-colour line) and hands it to `graffiti.apply`, which swaps the panel's material. One can per wall; a texta only on walls under 4.5 m wide. Pay is 16 + 3.2 per m² (capped), +12 for going over an existing piece, and rep. **This is the money loop.**
  - Weapons (bat, hammer, crowbar) are carried, swung with the button when nothing else is near, and give one "shake the till" option at each shop (`S.robbed` remembers them, -4 rep). Health drops from real falls (1.4 to 8 m; more than that is a train ride) and from running hard; food puts it back. At zero health you lose 10% cash and wake up at your place or Flinders Street.
  - Transport: the station panel lists all 227 stations nearest first (owned places pinned at the top) and calls `world.go(name)`. Tram stops are read out of the **loaded** tiles (`metro.live` → `plats` → `M.names[f.n]`), so trams only offer the stops whose streets are loaded around you.
  - `tools/game_test.mjs` — headless test of the whole game layer in jsdom: bundles `src/game.js` with esbuild, fakes a world with one wall and three stations, then drives the real DOM (presses the button, buys a can, catches a train, saves). 14 checks, about 2 seconds: `npm i --no-save jsdom && npm run test:game`. **Use it before every publish** — it is the only part of the game that can be tested without a browser.
  - Not built yet, in the order the user is likely to want: rideable Lime bikes (the `world.rides` API is ready), police/wanted level, missions or a story, pins for shops on the small map, rival crews and turf, and anything the player can see on their own body (clothes do not show yet, they only add rep).

- Pins, bikes and the police, 24 Dec 2026 (the user asked for all of it in one go).
  - **Map pins.** `src/minimap.js` now exports `PINS` (an array of `{ x, z, c, n }`) and draws whatever is in it as small dots; `places.pinsFor(PINS)` fills it once at startup with every shop (yellow), paint shop (pink), save point (green) and property (blue), so the small map finally shows where things are. The full-screen map (`src/metro/mapview.js`) draws the same pins and taps go to their coordinates — tap entries there carry a fifth field, `1`, meaning "go to x,z" rather than "go to a station name".
  - **Riding.** `src/game/ride.js`: stand next to a parked Lime bike and the button says RIDE; `world.rides.take()` gives the live model. `drive()` owns the player's position while riding (the walker's own movement in `main.js` is overwritten each frame), forward/back on the arrow keys, steering with a bicycle model, ground followed with `phys.ground` and a 1.1 m step limit, the same `phys.resolve`/`metro.collide` the walker uses, lean and turning bars, plus a battery that runs flat after a few minutes. Model heading is **yaw - PI/2** (the bike model faces +x, the walker's forward is `(sin yaw, -cos yaw)`).
    - Two guards worth keeping: if something else moves the player more than 6 m (the full map, a train) the bike is parked and riding stops, otherwise the next frame would drag the player back; and `groundAt` refuses a deck more than 2.5 m off the street, so a bike never mounts a roof.
  - **Wanted and police.** `src/game/police.js`: `S.wanted` 0–5 shown as stars on the HUD (`S` gained `wanted`; saving at a safehouse clears it). Heat comes from shaking a till (+2) or being seen painting with an officer within 22 m (+1). One officer per star, one more when they are close; they walk at 3–5.5 m/s and **bust** you at 2.2 m: a quarter of your cash, 20 health, and you wake at the nearest station. Out of sight for 13 s loses a star.
    - Two or three **patrol officers always walk the beat** when the wanted level is 0. Without them nothing could ever start the heat, because "a cop saw you paint" needs a cop to exist first. That was a real hole in the first version of this feature.
  - "Reach a wall" was also fixed in `src/game/tag.js`: panels are now found by **distance to the panel, not its centre**, and by their bottom and top rather than their middle, so a long wall you are standing against and a tall wall above you can both be painted. The test harness caught both.
  - `tools/game_test.mjs` now has 25 checks (riding, steering, parking, pins, wanted stars, officers appearing, patrols, a patrol seeing you paint, being busted) with a fake Lime bike in the fake world. `npm i --no-save jsdom && npm run test:game`, about 2 seconds.

- Stealing cars, and robbing people, 24 Dec 2026 (the user asked for both in one go: "if the cars being driven around animate pulling a person out of the car and stealing it, else animate breaking into the vehicle", plus "attack and rob people as well").
  - **There was no moving traffic.** The city only ever had trams and trains on the move; every car was a parked `Inst('car'|'van')` copy in `src/props.js`. So the first half of the request had nothing to apply to. New `src/game/cars.js` adds real traffic: 12 cars (5 on `LITE`) built from the parked car's looks (`makeCar`, boxes from a `Batch`, four spinnable wheels), driving the tram paths in `world.vehicles.paths` **2.4 m left of the centre line** (keep left), wrapping at the end of a street. Every path gets one car before any path gets two; a carjacked car is put back on its path after 45 s.
  - **Cars brake for you.** A car will slow to a crawl if you are standing in the road within 11 m and ahead of it. Without that the STEAL prompt (4.2 m) flashed past for half a second and stealing was close to impossible. It also means being run over is rare: only a side impact above 1.6 m/s hurts (14 health).
  - **Carjacking.** `steal()` freezes the car, stands a small figure at the driver's door who runs off, plays a 1.5 s "Dragging the driver out…" beat (`stealing()` drives the prompt), removes the car from traffic and puts you in a live one. Always +1 wanted.
  - **Breaking in.** A parked car gets a 1.1 s "Window out, wires crossed…" beat instead; +1 wanted only if an officer is within 30 m. The kerbside copy is hidden by scaling that one instanced row to nothing (`Inst.add` now returns the row; `Inst.build` attaches `row.ims` = every part's `[InstancedMesh, index]`, because a car is more than one mesh and hiding only the last part leaves glass and lights floating).
  - **A parked car takes its collider with it.** `phys.ring` used to return nothing, so a stolen car left an invisible wall you would drive back into. It now returns its edges, `phys.kill(edges)` marks them `dead`, and `resolve`/`ray` skip dead edges. `src/props.js` keeps the edges on each `PARKED` entry.
  - **Driving.** Same bicycle model as the bike (`src/game/ride.js`): forward/back on the arrow keys, steering scaled by speed, `phys.resolve` + `metro.collide` + `vehicles.collide`, wheels spinning on `travel / radius`. The walker's yaw while driving is **heading + PI/2**, the same as the bike. Driving uses speed 17.5 m/s (van 15), reverse capped at 4 m/s. USE gets you out at the driver's door and the car stays where you left it (`liveParked`) — walk back and the prompt says "get back in this car".
  - **Robbing.** New `src/game/mug.js`: `Q` pedestrians within 2.6 m become a target. With a weapon it is a hold-up ($18–128, rep −2, always +1 wanted); with nothing it is a shove ($4–28, rep −1, +1 wanted only if a cop is within 30 m). Either way they bolted: their `v` is tripled for 24 s (the pedestrian sim moves with `p.t += p.v * dt / L`, so raising `v` really is a run) and `still` people start moving. The same person has nothing left for 110 s.
  - `tools/game_test.mjs` now has **32 checks** (traffic moving, carjacking, driving, the camera facing the way the car moves, getting out, breaking into a parked car, the kerb copy being cleared, robbing somebody, nobody being robbable twice). `npm i --no-save jsdom && npm run test:game`, about 2 seconds. Build is unchanged at 26.5 MB.
  - Still not there: cars pass through each other and through trams, there is no car damage or respray, and the driver who gets pulled out is a plain figure, not a full pedestrian.


- The character, 24 Dec 2026 (the user gave the design: "Caucasian, 25 years old" in an Old Souls cap, Burberry BE4291 sunglasses, a skull bandana over the face, a Ralph Lauren Polo hoody, Nautica shorts and white/orange Off-White 3.0s).
  - **There was no body at all.** `src/main.js` calls the player an "invisible player origin": the camera rides 4.7 m behind a point in space, which is why clothes could never show. `src/game/avatar.js` now builds him and `game.js` drives it every frame.
  - **Skeleton.** `root` at the feet holds `p_hips`, `p_torso` and two `p_thigh` groups; the chest holds the head and two arms, each thigh holds a shin. The walk cycle swings thighs, bends shins (one way only) and counter-swings arms from the speed the walker is actually doing (`P.vx/P.vz`), with the bob, the torso lean and the head turn on top. Standing still it is nearly still (amp .03) — the first version marched on the spot.
  - **The outfit**, all in `LOOK` at the top of the file: cap crown + two-step peak with "OLD SOULS" printed on a 10 cm plane, gold-rimmed square BE4291s sitting on the face, a skull-print bandana (canvas texture, 4 skulls to a 256x64 tile, wrapped 2.4 times round the jaw and tucked under the glasses), navy hoody with hood bunched behind the neck, ribbed cuffs, kangaroo pocket, drawstrings and the polo player on the chest, black Nautica shorts with a white hem, side stripe and NAUTICA label, and Off-White 3.0s: cream chunky sole, white upper, orange toe/heel/side and the little orange zip tie. Small printed decals are skipped on `LITE`; body parts are `Batch` geometry, so he costs 16 draw calls.
  - **Facing.** The model is built facing +z, the walker's forward is `(sin yaw, -cos yaw)`, so `root.rotation.y = PI - P.yaw`. He is hidden while riding or driving (no seated pose yet) and comes back on foot.
  - **Seeing the front.** The camera is behind him, so the cap, glasses and mask would never be seen. In `view()` (main.js) the camera now drifts round to a 3/4 front view, closer (4.7 m -> 1.7 m) and at eye line, after **4.5 s standing still**, and swings straight back when you move. `C.spin`/`C.still` are the state; the old `look 7 m ahead` blends to the body as it comes round.
  - **How to look at him without a browser.** `tools/avatar_dump.mjs` builds the avatar in jsdom and writes `/tmp/avatar.json`; `tools/avatar_render.py` (needs `pip install --break-system-packages pillow numpy`) z-buffers it into `/tmp/avatar.png`, six angles including two head close-ups. `tools/avatar_preview.png` is the last one. It is flat-shaded so it looks more faceted than the game, and canvas textures are stubs, so the mask and cap lettering do not appear — but it is the only way to see a model in this repo. It caught a skull poking through the top of the cap, the "shelf" hood and the missing gap between the legs.
  - `tools/game_test.mjs` now has **35 checks** (body exists with all six items, 1.6-1.95 m tall, feet on the ground, facing the walk direction, not drawn while inside a car). Build 26.53 MB.
  - Not there yet: no seated pose, no change of clothes in the shops, and the face is only a skin shell — sunglasses and mask hide nearly all of it, which is what the design asks for.


## Writing the game
Code goes in `src/game.js`; split bigger parts into new files and import them there.
- `startGame(world)` runs once, when the city is ready.
- `updateGame(dt, world)` runs every frame, after the player moves and before drawing. `dt` is in seconds. It pauses while the full map is open.

`world` is also `window.melbourne` in the browser console. Metres and radians; **north is negative z**.
- `world.player`: `x, y, z, yaw`. `world.go('Box Hill')` or `world.go(x, z)` moves the player.
- `world.THREE`, `scene`, `camera`, `renderer`, `keys`.
- `world.physics.ground(x, z, y)`: floor height near a point.
- `world.metro`: `routes`, `stations` (`[name, x, z, lines]`), `position(route, seconds)` gives `[x, y, z, in tunnel]`.
- `world.people`, `vehicles`, `signals`, `map`, `quality` (`low`, `lite`, `min`).
- `world.graffiti`: named wall panels. `surfaces` lists them, `apply(id, image)` paints one, `clear(id)` hides it.
- `world.rides`, with full notes at the top of `src/city/rides.js`:
  - `nearest(x, z, r, type)` and `near(x, z, r)` find free ones. `type` is `bike` (25 km/h) or `scooter` (20 km/h). Each has a battery value.
  - `h = take(id)`, then each frame `h.set(x, y, z, heading, {steer, lean, pitch, travelled})`, then `h.park(x, z, heading)`.
  - Heading 0 faces +x and grows clockwise from above. `spec` has speeds and seat, hand and foot points.

This tested example puts a spinning red box in front of the start point:
```js
let box;
export function startGame(world) {
  const { THREE, scene, player } = world;
  box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#ff3b2f' }));
  box.position.set(player.x, player.y + 1.5, player.z - 6);
  scene.add(box);
}
export function updateGame(dt, world) { box.rotation.y += dt; }
```

## Rules that keep it working
- **Phones run out of memory easily.** Add nothing that grows as the player travels without freeing it. City blocks load within about 380 m and are freed behind the player.
- Settings are in `src/quality.js`. Phones and tablets get `lite`. After the browser kills the page it reopens in `min` at the same spot. Force one with `?lite`, `?min`, `?low` or `?high`.
- Some source files have extremely long lines, and `src/metro/tiles.txt` is 17 MB on 4,056 lines. Never print whole files; search and cut out small pieces.
- Many mesh arrays are freed after upload to the graphics card, so scripts that read `position.array` can find null.
- `src/metro/tiles.txt`, `src/metro/index.bin` and `src/city.bin` are generated map data. Do not edit by hand.

## Not in the GitHub repo
`README.md` mentions `data/`, `melbourne-source.tar.gz` and `backups_1-6.tar.xz`. These exist only in the first chat's workspace. They are not needed to build or to write the game. Regenerating the map would mean downloading the survey data again with the scripts in `tools/`.

## Testing
- Browser tests need `npm ci` (with dev packages) and `npx playwright install chromium`.
- Many scripts have `/home/user/melbourne` written in. In a copy elsewhere, run once: `sed -i "s#/home/user/melbourne#$PWD#g" tools/*.mjs tools/*.py`. Do not commit that change.
- Quick check that the page starts: `node tools/game_check.mjs /full/path/index.html`. It prints page errors and saves `/tmp/s_game.png`. Its `started` and `ticks` values appear only if the game sets `window.gameStarted` and `window.gameTicks`.
- Run one browser at a time. In a small sandbox, use `?lite` or `?low`; `?high` crashed there.
- In the Arena code sandbox there is no browser at all and `npx playwright install chromium` fails (its download host is blocked), so no screenshot tests can be run there. `npm run build` does work. Let the user look at the page instead, or fall back to reading the code.

## Known faults (small, not fixed)
- A building part floats in Bourke Street Mall near x -230, z -420.
- 87 steep places on the train and tram tracks; the Upfield start faces a post; Belgrave's roof covers the platform; jagged ground at Hastings.
- Tram routes 30 and 35 have too few stops (4 and 9).
- On the maps: the legend covers a label, "Melbourne" is drawn twice, and Swanston St is labelled "Knox Pl" on the small map.
- A few walkers get stuck in the city centre.
