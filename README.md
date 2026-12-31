# Downhill Bam!

A comedic physics game: boot a shopping trolley (and Hamish, its kilted passenger) down Edinburgh's Royal Mile with a giant kilted leg, smash everything you can, and get the biggest score — and council damage invoice — you can. Points bank into a career that opens up the rest of the city, a stage at a time, all the way to the Firth of Forth.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5173.

## Controls

| Key | Action |
| --- | --- |
| A / D or ◀ ▶ | Aim before the swing · steer during the run · swivel when nearly stopped |
| Click / Space | The Big Boot: start the wind-up → set power → time the kick (hit the green as the boot comes down) |
| Space / W / ▲ | Hop during the run (one hop; it comes back 5 seconds after you use it). The hop shoves you forward too, hardest when you're stuck, so it gets you out of craters |
| R | Restart |
| Esc | Pause a run (and carry on with it), or close the kit bag, the leaderboards or the credits |

## Screensaver

**SCREENSAVER** in the garage clears the menus away and leaves the camera gliding down the course and back, for as long as you like. It goes full screen, hides the pointer and keeps the display awake where the browser allows (`src/ui/Screensaver.ts`). Any key, click or tap brings the garage back; moving the mouse only shows a reminder. It runs along the route of the vehicle you've picked: the Royal Mile for the trolley, and as much of the long way as you've opened for the rest.

## SKOOSH

Giant cans of SKOOSH (Scots for a fizzy drink: fizzy ginger, extra fizz) float over the road at the start of the long runs: on the Royal Mile after the Fringe stage (a straight shot at the World's End wall), as you enter the Grassmarket, and at the top of Leith Walk. Drive through one for 4 seconds of shove up to about 58 mph, engine or no engine.

## On phones

Phones and tablets get their own version automatically (`src/core/Platform.ts`): the browser's user agent says it's a phone or tablet *and* it has a touchscreen. iPads, which call themselves a Mac, are caught by the touchscreen check. Add `?mobile=1` or `?mobile=0` to the URL to force one version; the choice is remembered.

- **Steer by tilting** the phone in landscape like a steering wheel. Whatever angle you're holding it at when the swing starts counts as straight ahead. There's a sensitivity slider on the title screen. iPhones ask permission for the tilt sensor when you press PLAY; if there's no sensor (or you say no), ◀ ▶ buttons appear instead.
- **Tap** to kick (the same three-tap swing) and press the **HOP** button to hop.
- Landscape only (portrait shows a "turn your phone sideways" screen). Android goes fullscreen and buzzes on big hits.
- Lighter on the hardware: lower resolution (dropped further on the fly if the frame rate sags below 40 fps), smaller shadows, shorter draw distance, half the background crowds, a smaller backdrop city, fewer pieces of debris, and every model built with fewer segments.

On every device, people standing more than a short distance away are swapped for a low-detail copy frozen in their pose, and switch back to the full posable figure as you get close or the moment they're knocked flying.

## Nods to the local games industry

No names or logos, just homages: troupes of **wee marchers** (green hair, blue robes) cross the street in single file, turning at the kerb, with a blocker in the middle and one floating down on an umbrella; they pop when hit, and flattening a whole troupe is NONE SAVED. Smash **POLIS cars** and old **police boxes** to raise a **wanted level** (★ in the HUD, plus a siren); five stars pays out. There are **PIXEL RAMPAGE** arcade cabinets on the pavements, with a top-down city on the screen. They're on both the Royal Mile and the long course.

## The launch

Click to start and the camera swings round 90° to watch the Big Boot™ from the side. The swing meter is an arc that follows the boot: the marker rides up as the leg winds back (click for power), then falls with it (click in the green right where the boot meets the vehicle). Contact gives a rumble and a short freeze, then the camera follows the vehicle away and swings round behind it.

## Career and stages

The vehicle picks the stage: each one starts on the stage it's for (the trolley on 1, the leaf-blower on 2, the scooter on 3, the buggy and the gritter on 4). Once there's more than one stage open, the slider by the stage's name on the title screen takes it to any of the others instead, until you pick another vehicle. The exception is the plain trolley, which has no engine for the climb and only ever goes down the Royal Mile. Stage 1 is the Royal Mile to Holyrood; the rest take the long way, and each goal opens the next stretch of it plus a new vehicle. Progress is saved in the browser (`localStorage`).

| Goal | Unlocks |
| --- | --- |
| Score 5,000 in one run | Stage 2 — the Grassmarket Diversion · Leaf-Blower Trolley |
| Bank 25,000 career points | Stage 3 — Up to Princes Street · Granny McLeod's Mobility Scooter |
| Reach the East End of Princes Street | Stage 4 — Leith Walk & the Shore · Golf Buggy |
| Drive off Starbank Road into the Forth | Sir Saltalot, the council gritter: seven tonnes, a snowplough, the fastest thing in the garage |

On the long way the Royal Mile is shut at the George IV Bridge junction and you follow the diversion: Victoria Street → the Grassmarket → King's Stables Road → Lothian Road → Princes Street → Leith Street → Leith Walk → Great Junction Street → Starbank Road → off the slipway into the sea. Each stage ends at a ROAD CLOSED hoarding.

Motorised vehicles freewheel down to the Grassmarket, then their engine starts for the climb (and cuts out if Hamish falls off). On the Royal Mile it's downhill all the way, so it never starts. The last two unlocks are at the far end of the long way, so they can't be earned in the trolley or on a stage that stops short of them (the garage says so). The title screen is the garage: pick a vehicle, see the next goal.

## Leaderboards

Each stage has its own board of the ten best runs, kept in the browser (`localStorage`) and nowhere else. A run that makes it goes up as soon as it's over, whether or not anybody puts a name to it. The results screen has a box beside the score for one; it's saved as you type, and offered again after the next run. **LEADERBOARDS** in the garage shows all four stages, where any name can be changed and a board can be cleared. Resetting your career leaves the boards alone. The first time, each one starts with the best score your career already had for that stage.

A run given up part-way (R, or back to the garage) doesn't count, the same as for the career.

`src/game/Boards.ts` keeps the scores; `src/ui/Leaderboard.ts` shows them.

## Set pieces

### Stage 1 — The Royal Mile

Castle Esplanade launch · whisky barrel pyramid · the piper & tartan shop · St Giles' crown spire (veer right into Parliament Square and knock out the scaffolding) · Adam Smith statue (market correction) · Mercat Cross unicorn · Heart of Midlothian (take the wee ramp and land on it) · Fringe stage ramp · Tron Kirk market in Hunter Square (haggis hat-trick, phone box) · World's End wall · Canongate Tolbooth clock (branch right and hit the ramp) · Holyrood Palace gates.

### Stages 2–4 — the long way round (`src/level/Diversion.ts`)

George IV Bridge diversion (signs, an occupied portaloo) · Victoria Street's painted shops, Victoria Terrace and the broom shop (BROOM BROOM) · Grassmarket beer garden (ROUND'S ON YOU), the Covenanters' Memorial and the ENGINES ON gantry · King's Stables Road under the castle crags, parked cars and a traffic warden · the Caledonian Hotel · Princes Street: the sunken gardens (lawns, railway and a parked train, the Mound with its two galleries, the Ross Fountain, the floral clock, Waverley's glass roof, castle rock rising to the Old Town), the Scott Monument, the Christmas market, a big wheel that rolls away when you knock its legs out, and a tram coming the other way · the Balmoral clock · the "Walnut Whip" · Leith Walk on derby day: fans down both pavements, bunting, a green cycle lane with commuters who set off as you arrive (the bikes fly off separately), stewards' cone chicanes, a burst sack of footballs and the fan zone's giant inflatables, a ramp that jumps you into a Hearts v Hibs squabble across the road (a scoreboard counts each side knocked over; at full time the side with more fans still standing wins), then the polis, the pie stalls and a cone slalom down to the Foot of the Walk · Queen Victoria at the Foot of the Walk (WE ARE NOT AMUSED) · Newhaven lighthouse · the Starbank sea wall and slipway, and SPLASHDOWN in the Forth.

## Christmas

Through December (on the player's own clock) the whole game is the Christmas one: there's no switch and no separate mode. On 1 January it goes back to normal by itself, and it returns the next December. The test is `inSeason()` in `src/season/Season.ts`, made once per page load, and none of what follows is built or drawn the rest of the year. The redrawn stone, setts, paving, windows and shopfronts that came with it (`src/art/Textures.ts`, with relief maps on computers) are there all year.

- **Weather.** Snow lies on everything that faces up, drifts at the kerbs and wears down to wet setts in the wheel tracks. Vehicles leave ruts in it. It's all done by extending three.js's own shaders in one place (`src/season/Winter.ts`), so new models get snow without asking. A material opts out with `userData.win = 'dry'`, or `dry(() => …)` round the code that makes it.
- **Light.** Dusk, a full moon and the northern lights; lamps, shop windows and lit trees that colour the street around them; floodlit landmarks (`Flood.ts`); a soft glow on bright things (`Bloom.ts`), which a slow computer drops on its own. Phones do without it.
- **Decorations.** Lights across every street, dressed shopfronts and lamp posts, big trees, a market, the Star Flyer and a working big wheel on Princes Street, a lit tram, and fishing boats off Newhaven. The five vehicles have coloured lights of their own, and the Boot has a fur trim.
- **Things to hit.** Snowmen, presents, potted trees, nutcrackers, candy canes, and carol singers, who sing in parts and lose a voice for each one you bowl over. Get the whole choir for SILENT NIGHT!

To see the ordinary game in December (or this one in June), change your computer's date and reload.

## Edinburgh

Both courses follow the real streets, shortened to about 0.4 of their length. Every side street that joins them is there, in the right place, with its houses and paving running on past the junction and a curved line of barriers across its mouth. The barriers have a smooth, slippery rail behind them (`rails` in `src/city/Town.ts`), so you glance off instead of getting wedged.

- **The map** (`src/world/StreetMap.ts`, `Road.ts`) is a list of streets, bends and junctions; everything else hangs off it.
- **Street fronts** (`src/city/`) are put up plot by plot. `Styles.ts` says what each part of town is built like (rubble and crow-steps on the Royal Mile, ashlar and iron balconies in the New Town, long four-storey terraces down Leith Walk), `Land.ts` makes a building, `Front.ts` its shopfront and windows, `Signs.ts` letters the names. Landmarks have a file each.
- **The rest of the city** (`FarCity.ts`, `src/world/Country.ts`) is a few thousand real buildings with their real roof shapes, on the real lie of the land, at a bit under half size. The files in `public/land` are worked out offline from map and laser-scan data; see [tools/land](tools/land/README.md).
- **Landmarks on the skyline** (castle, Arthur's Seat, Calton Hill, the spires) are modelled in real metres in `Skyline.ts` and `Castle.ts` and set down where the map puts them.

## Light and materials

- One shader extension (`src/art/Shade.ts`) covers every surface: sunlight, sky light, light bounced off the street, haze and the ground's wear and paint. `Light.ts` surveys the finished street at start-up and works out how much sky each spot can see.
- Stone, setts, slate, paving, grass and bark (`public/tex`) are tiling textures with relief, made by the scripts in `tools/textures`. The skies are rendered by `tools/sky/sky.c`. `Post.ts` does the final grade, bloom and contact shading.
- The sea (`Water.ts`) is waves in a shader over a map of how far it is to the shore, which is where the froth goes.
- Only what can be seen from the street is drawn (`Sight.ts`), and a slow computer steps down through lighter settings by itself, remembering where it got to. If a step down doesn't speed things up, it goes back to the better picture.
- Levels of detail (`src/world/Lod.ts`): props, birds, traffic, far-off people, greenery and broken bits that share a material are drawn in one go, each in one of three versions made at start-up by `Coarse.ts` (as built, nothing under 2.5 cm, nothing under 7 cm). Which one depends on how many pixels the difference would cover, so the change shouldn't show. Shadows always use the lighter ones.
- Shaders and textures are handed to the graphics card while loading and on the title screen (`src/art/Warm.ts`), not the first time they come into view.

## Shop interiors

Every ground-floor shop window shows a room behind the glass using interior mapping, the trick open-world games use for city windows. At start-up a set of little 3D rooms (pub, gift shop, café, kilt shop and so on) is built and rendered once (`src/art/Interiors.ts`). Each window is then a flat quad whose shader traces the view ray into an imaginary box room, so the rooms have depth as you drive past. The name over the door decides which room you see (`roomFor`).

## Models

Props, vehicles and landmarks are modelled in code (`src/art/Model.ts`): shapes are lofted through cross-sections, lathed, swept along paths and extruded. A finished model is merged into a handful of meshes, with every plain coloured surface stored as vertex colour on a shared material.

- **People** (`src/art/Humanoid.ts`, `People.ts`) are skinned bodies, clothes, hair and shoes packed into `public/people` by `tools/people`, mixed and coloured per person.
- **Trees** (`src/art/Trees.ts`, `src/world/Forest.ts`) are grown branch by branch, six kinds; the far ones are pictures of the near ones taken at start-up. Most stand where the laser scan found a tree. `StreetTree.ts` plants one on purpose.
- **Set pieces** (`src/art/Fixtures.ts`): each model fits the collision box its set piece gives it, so you can change one without changing how it falls over.

`viewer.html` (dev server only, e.g. `/viewer.html?m=people`) is a turntable for looking at models under the game's lighting; `window.cam(yaw, pitch, distance)` moves the camera.

## Code map

- `src/game/` — game flow (`Game.ts`: title/attract mode, tour, aim, run, results), career save (`Career.ts`), leaderboards (`Boards.ts`), swing meter, camera, scoring, commentary
- `src/vehicle/` — the five vehicles (`Vehicles.ts`), the Rapier ray-cast vehicle that drives them (`Trolley.ts`) and Hamish's ragdoll
- `src/destruction/` — breakable parts: fixed-until-hit, collapse cascades, fracturing into chunks, debris cap
- `src/world/` — the street map and its geometry, craterable terrain, the ground, trees and hills round about, static scenery batching
- `src/city/` — the buildings: street fronts, landmarks, side-street barriers, shop signs, the far city
- `src/level/` — Edinburgh set pieces, Princes Street Gardens (`Gardens.ts`), the Big Boot launcher, the Royal Mile and long-course layouts with their tours
- `src/props/` — bins, bollards, barrels, scaffolding, tourists, pigeons
- `src/art/` — the modelling toolkit, lighting, sky, water and surfaces, people, trees and road vehicles
- `src/season/` — Christmas: the snow and lamplight shader (`Winter.ts`, `Lamps.ts`), sky, falling snow and fireworks, fairy lights (`Bulbs.ts`), decorations (`Decor.ts`, `Dressing.ts`, `Rides.ts`, `Bling.ts`), carols, the page's own dressing (`Page.ts`, `xmas.css`), and `Festive.ts`, which puts it all together
- `tools/` — the offline scripts that make what's in `public/` (land, textures, skies, people); you don't need them to run or build the game

Add `?debug` to the URL to expose test helpers in the console: `autopilot()`, `launchOnly()`, `drive(frames)`, `F(n)` frame stepping (pauses the live loop), a line with the frame rate and draw calls, and `setCareer(tier, vehicle)` to jump to any stage, e.g. `setCareer(4, 'buggy')`.

## Credits and licences

The same list is in the game, under **credits & map data** on the title screen. Two of these need to stay there: the map data and the height data are free to use only with their credit shown.

- Streets, buildings and rooflines: © OpenStreetMap contributors, via the Overture Maps Foundation (ODbL). Heights: the Scottish Government's LiDAR (Open Government Licence v3), and Mapzen terrain tiles for the hills further off.
- People: MakeHuman and its community packs (CC0).
- Trees' leaves: EZ-Tree by Daniel Greenheck (MIT).
- Texture scans: Poly Haven (CC0). The skies were rendered for the game.
- Sign lettering: SIL Open Font Licence (`public/fonts/LICENSES.txt`).
- three.js and Rapier.
