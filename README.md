# Melbourne 3000: walkable 3D model
`index.html` is the finished model (one offline file).

- `src/`, `tools/`: source code. `data/`: survey and map inputs.
- `melbourne-source.tar.gz`: source of the current build, everything `npm run build` needs. `backups_1-6.tar.xz`: the earlier stages; `backup_stage6` is the last build before the suburbs, `backup_stage5` the one before the railway.
- `data/.cache/`: large files that can be downloaded or generated again; saved snapshots leave this folder out, and links in `data/` point to it.
  If it is missing: `mkdir -p data/.cache/city data/.cache/dsm; tar xJf data/sources.tar.xz -C data/.cache` restores the source layers. For the terrain survey, run `tools/fetch_dsm.py <tile>` for D5-F7 and C6, then the pipeline.
- Code changes only: `npm ci --omit=dev`, then `npm run build`. Needs Node 18 or newer. It writes `index.html` next to `package.json`. The survey `data/` folder is not needed for this: the finished map is already in `src/`.
- Whole pipeline: `bash tools/city_all.sh` (about 2.5 minutes). Order: `city_rail.py area`, build_city, city_ground, city_net, city_extra, city_cross, city_under, city_rail, pack_city, then the build. Station or railway data only: the last four Python scripts and the build.
- Railway: `tools/city_rail.py` (tracks, hall under Federation Square, viaduct, ramps, bridge, train routes), `tools/city_under.py` (tunnels, stations), `src/city/rail.js` and `src/city/under.js` (drawing, trains). Tests: `tools/walk_rail.js`, `tools/trains_loop.js` with `node tools/probe.mjs "$(cat tools/X.js)"`.
- Keep `data/city/dtm_before_rail.npz`: `city_rail.py area` makes the terrain from it.
- Do not run `tools/city_level.py` again on the present `data/city/dtm.npz`: it is already levelled.

## Whole network (suburbs)
- 4,056 map tiles of 384 m, about 340 m either side of every metropolitan train and tram track. V/Line and interstate lines are not included.
- `src/metro/data.js` reads the tiles, `tile.js` draws one, `metro.js` loads them around the walker.
- `src/metro/tiles.txt` and `index.bin` are the packed data. Code changes need only `node tools/build.mjs`.
- To make the data again (needs `pip install osmium duckdb` and about 1 GB of free memory; run one at a time): `metro_osm.py 1`, `metro_osm.py 2`, `metro_net.py`, `metro_dem.py`, `metro_fill.py`, `metro_fetch.py`, `metro_clip.py`, `metro_water.py`, `metro_banks.py`, `metro_rail.py`, `metro_bld.py`, `metro_pack.py`, `metro_index.py`. The inputs live in `data/.cache/metro/`, which snapshots leave out. Three of them (`ov.npz` building outlines, `c_trees.npz` council trees, `places.pkl` suburb names) came from one-off scripts that were not kept.
- Shapes, tracks, roads and levels come from map and survey data. Building fronts are made up, and heights missing from the data are typical values.

## The map
This is a map, not a game. There is no character, no traffic, no trains or trams, no bikes, no people and no items: you walk the streets and the stations yourself, first person, with nothing drawn for you.
- `npm run build` writes `index.html`; `npm run serve` then hands it out on `http://0.0.0.0:8080` (gzipped, no caching), which is all it takes to look at it.
- Walk with the arrows or WASD, or the eight-way pad on a touch screen. Left and right turn on the spot, up and down walk. Drag anywhere on the picture to look round and up.
- `src/main.js` is the whole application: it builds the world, walks the camera through it with `phys` collision, and streams the city and the metro tiles around it. There is no update loop to write; the frame is `move`, `view`, drawing.
- `window.melbourne` is the world for poking at from the console: `scene`, `camera`, `renderer`, `player` (`x, y, z, yaw, pitch`), `physics`, `keys`, `step(dt)`, `metro`, `under`, `city`, `detail`, `occlusion`, `quality`. `go("Box Hill")` or `go(x, z)` puts the walker somewhere; north is negative z, units are metres.
- `metro` gives the wider network: `stations`, `routes`, `far(P)` (distance to the built-up edge, which sets the haze) and `has(x, z)`.

## Layers
Everything in the world is a named group, so a feature can be stacked on the map without touching a
builder. `melbourne.layers()` lists what is loaded; `melbourne.layer(name)` returns one, creating it on
the first call. A created group is parented to the same `surface` the city sits in, so it inherits the
underground cut-away (the street is not drawn in the tunnels), the shadow bake and the distance culling.

| layer | what is in it |
| --- | --- |
| `ground` | the ground mesh, kerbs, road surface, terrain |
| `streets` | markings, crossings, lane ribs, signal poles |
| `buildings` | every building shell, roofline and fitting |
| `fittings` | shopfronts, doors, windows, signage panels |
| `entrances` | station, arcade and shop entrance markers |
| `station`, `rail_hall`, `st_pauls`, `fed_square`, `forum` | the landmarks and their interiors |
| `under` | tunnels, underground platforms, escalators |
| `metro` | the 4,056 packed tiles of the wider network |
| `city` | the packed CBD block data, windows and lamps |
| `street_infrastructure` | poles, bollards, bins, seats, trees, tram stops |
| `graffiti_surfaces`, `graffiti_base_art` | the paintable wall panels and the artwork already on them |
| `city_lamps`, `signal_lamps` | the instanced light pools |

Adding a layer:
```js
const L = melbourne.layer('trams');          // a THREE.Group named 'trams', already in the scene
L.add(thing);                                // meshes, lines, sprites, whatever
```
Collision and heights come from `melbourne.physics` (`phys.ray`, `seg`, `deck`, `ring`, `post`, `ground`,
`ceilAt`) and `th(x, z)` for the terrain height; `melbourne.step(dt)` advances the world by hand (set
`melbourne.manual = true` first), which is what a scripted camera or a test wants.

## Phones and tablets
- Every phone and tablet gets the LITE tier (`src/quality.js`): about 380 m of the city is held around the player and freed behind, textures are smaller, far trees are plain. **No shadow map at all** — a re-bake every few metres is the most expensive
  thing on a phone, so shadows are desktop-only. Computers get full quality. Force a tier with `?lite`, `?low` or `?high`.
- **Art panels are shipped at the size they are drawn.** The eight graffiti/sign panels were 1024×576 (1.34 MB); a phone
  only ever draws them at 512 wide (`slim()` in `src/core.js` halves anything bigger), so they are 512×288 now, 355 kB
  in total. `npm i --no-save sharp && node tools/shrink_art.mjs 768` rebuilds them bigger if a desktop build wants that;
  the originals are in the git history.
- **The page has a weight budget.** `npm run build` keeps the wider network to the tiles within `METRO_KM` of the CBD (5 km, 431 of 4,056 tiles → 11.5 MB page, 7.5 MB gzipped, against 25.5 MB before), fails if the page goes over
  `MAX_MB` (14), and remembers the tiles that were cut so a scan does not look for them again. `METRO_KM=3 npm run build` is 9.9 MB; `METRO_KM=0` ships the whole metro and needs `MAX_MB=30`. Stations past the cut still exist in the
  index — `go()` will take you there, over empty ground.
- If the browser runs out of memory and throws the page away, it opens again at the same spot in the MIN tier (no shadows, shorter view).
- If the boot throws, the page shows one small red line at the bottom with the reason (`src/oops.js`) and posts it
  to `/__say` on `npm run serve`, which logs it; nothing is shown when the map comes up.
- Memory and speed checks: `node tools/mem.mjs phone` or `tablet`, `node tools/longwalk.mjs`, `node tools/what.mjs`, `node tools/crash_check.mjs`. Add nothing that grows as you travel without freeing it.

## Signage and shopfronts
`src/shopfronts.js` reads the 1,927 named businesses in `city.bin` — City of Melbourne land-use register
(CLUE): position, the direction the frontage faces, the sign width — and hangs a fascia on the real
shops, nearest the middle of the city first, 300 of them. The chains get their own colours from a table
(`7-Eleven`, `McDonald's`, `KFC`, `Hungry Jack's`, `Subway`, `Nando's`, `Grill'd`, `Guzman`, `Schnitz`,
`Domino's`, `Starbucks`, the supermarkets, pharmacies, banks, department stores and streetwear), pubs,
taverns, bars and clubs get pub colours, and every other name gets a colour that never changes for it.
Myer and David Jones are placed by street address on Bourke Street Mall because the register does not
carry them; nothing is invented for a brand the data has no location for.

Street posts and road signage live in `src/props.js`: a grey post with a white, black-lettered blade
facing both ways every ~120 m of the 21 named CBD streets, and on one post in three a 40 limit, a
`ONE WAY`, `TRAM`, `LOADING ZONE` or `NO STANDING`.

All of it is one texture. Signs are drawn into 384×48 cells, five to a row, a cell is shared by every
sign with the same words and colours (forty `Swanston Street` blades cost one cell), and each sign's uv
picks the largest sub-rectangle of its cell with the face's own aspect — which is what keeps a 5:1 street
blade and a 1:1 speed sign from being stretched.

## Shopfront treatment
A sign on a wall is not a shop, so every frontage in `src/shopfronts.js` also gets the ground-floor kit its
kind of shop really has, built in the facade's own frame (u along the frontage, d out into the street) and
in brand colours where the table has them:

| kind | what is built |
| --- | --- |
| convenience, supermarket | glass to the fascia, bright inside, three mullions, a door leaf, brand band above |
| fast food, cafe | glazed and lit warm, step-out awning in the brand colour, banded fascia |
| pub, bar, club | timber panelling, two frosted windows with dark frames, door, dark green band |
| department store | tall display windows with brass mullions, stone plinth, projecting canopy |
| bank | cool glass, mullions, an ATM recessed in the wall with a lit slot |
| pharmacy | white glass, green cross in the window |
| fashion | white display boxes with thin dark frames |
| everything else | a glazed shopfront with a plinth and a band |

3,134 panels across 302 frontages, in one chunked mesh (`shopfronts`), so only the nearby chunks draw.

## Bourke Street Mall
Between Swanston and Elizabeth the street is not a road: `src/props.js` paves it across at footpath level,
closes both ends with bollards, puts in the seats and planter boxes that live there, and hangs
`BOURKE STREET MALL` in white on green from a post at each end. Myer and David Jones face each other across
it with the department-store treatment above.

## The mini map
A round, GTA-style map in the top right corner (`src/minimap.js`). The whole city is painted once into a
1024 square from the same street polylines the ground is built from — dark blocks, near-white streets, the
Yarra in blue — and the circle shows the piece under the walker about eleven times a second: one
`drawImage`, the street names that fall inside it, and the blip. It costs the world's frame budget nothing
and cannot drift away from the streets.

- **tap it once:** it opens full screen, `min(88vmin, 560px)`, showing **the whole modelled city at once** —
  2 km across, Spencer Street to Spring Street and Victoria Street to the Yarra. Nothing to scroll: the
  walker stands still while it is open.
- **tap a spot on the open map:** you respawn there, snapped to the nearest street so you never land in a
  wall or on a roof, and the map closes.
- **drag the corner map:** scrolls it without moving you; walk away far enough and it follows you again.
- **✕, Escape, or a tap outside** closes the open map without moving you.
- 380 m across when closed, the whole map when open, with a 200 m scale bar on the full map.
- Street names are drawn along the streets, cut with an ellipsis where they would leave the circle, the way
  the maps in GTA do it. Only real streets are named — lanes are left unlabelled.
- North is up: the grid is drawn axis-aligned because the model is.

## Store addresses the register does not carry
The City of Melbourne land-use register lists land uses, so department stores and shops inside shopping
centres are not in it. These are given their real address and then placed on the real frontage line of
that block, on the right side of the street, in the widest stretch of wall with no other sign on it:

| store | address | where it lands |
| --- | --- | --- |
| Myer | 314-336 Bourke St | north side of Bourke Street Mall |
| David Jones | 310 Bourke St | south side of the Mall, opposite Myer |
| Sephora | in David Jones, 310 Bourke St | south side of the Mall |
| H&M | 350 Bourke St (GPO) | north side of the Mall, Elizabeth end |
| Kmart | 222-236 Bourke St, Kmart Centre | south side of the Mall, Swanston end |
| Gloria Jean's | Shop 7-8, 222 Bourke St | Kmart Centre frontage |
| Uniqlo | 269-321 Lonsdale St, Emporium | south side of Lonsdale Street |
| Peter Alexander | 269-321 Lonsdale St, Emporium | south side of Lonsdale Street |
| Country Road | Melbourne Central, 2 Lonsdale St | north side of Lonsdale Street |
| Coles | Melbourne Central, 211 La Trobe St | south side of La Trobe Street |
| Boost Juice | Emporium, Melbourne Central, 385 Bourke St | three frontages |

Target is not here on purpose: the 222 Bourke Street store closed and became the Kmart, so a Target sign
in the CBD would be a lie.

## Scale
`npm run test:scale` measures the model against real-world dimensions and prints each one beside what
it should be. It reads `scale.reference.json`; the survey data (`city.bin`, `index.bin`) is taken as
given, so what it checks is that the model puts those metres in the right place, and that the
hand-modelled landmarks in `src/city/marks.js` never end up shorter than the survey building they stand
in.

| what | measured | real |
| --- | --- | --- |
| north–south street pitch | 231.7 m | 231.34 m (10-chain block + 1.5-chain street) |
| Flinders St → La Trobe St | 933.1 m | ~930 m |
| street reserve, Elizabeth / Russell / Collins / Lonsdale | 30.30–31.00 m | 30.18 m (1.5 chains) |
| Yarra width across the CBD | 83.5–120.1 m | ~93 m mean |
| metro tile edge / height cell | 384.00 m / 9.60 m | exact grid |

To hold a landmark to a published height, add it to `landmarks` in `scale.reference.json` as
`{ "st_patricks": 105 }` (metres above the ground it stands on) and the audit fails if the model is off
by more than `landmarkTol`. `docs/blueprints.yaml` is the list of source registers this is meant to be
filled from — those URLs are not reachable from a sandbox, so the numbers have to be typed in.

## Tests
`node tools/map_test.mjs` (or `npm run test:map`) boots the whole map headless: it bundles `src/main.js` with three's renderer swapped for a recorder (`tools/three-stub.mjs`), puts the page in jsdom, builds the world and checks that it draws real geometry, that the camera is at the walker's eye height, that the keys walk and turn him and that the metro tiles stream in. It needs `npm ci` and `npm i --no-save jsdom`.
`npm run test:lite` runs the same boot on the phone tier (`MAP_Q=?lite`). LITE is a different code path — less
geometry held around the player, props culled by name, window geometry swapped — and a boot that fails there is
invisible on a phone, so it gets its own run. `MAP_Q=?min` for the tier the page falls back to after a crash.

`npm run test:cross` reads the packed Southern Cross model and checks the interior heights and handrails.

The browser scripts need `npm ci` with the dev packages and `npx playwright install chromium`. The scripts hold the folder they were written in; from your copy run `sed -i "s#/home/user/melbourne#$PWD#g" tools/*.mjs tools/*.py` once.
Run one at a time; two browsers together fail. `node tools/probe.mjs "$(cat tools/X.js)"` with `walk_metro`, `reach_metro`, `tap_check`, `rides_check`, `metro_grades` and others. `node tools/map_check.mjs` uses the map with real touches.

## Credits to show if this is published
- © OpenStreetMap contributors
- Overture Maps Foundation (building outlines, ODbL)
- City of Melbourne open data
- Commonwealth of Australia (Geoscience Australia), 5 m elevation
- State of Victoria, Vicmap contours
- SRTM elevation, used where there are no contours
Check each licence text before publishing; they were not all read in full.
