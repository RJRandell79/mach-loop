# Mach Loop

Low-level jet flying in the browser, built with Three.js.

[Where things stand](docs/Status.md) lists what's been built, what must stay as it is, the known gaps and what's next.

There are two runs, both in an F-15E Strike Eagle:

- **Mach Loop:** free flight over 50 km by 40 km of mid-Wales at its real size, from Ordnance Survey data. In along the River Dyfi, then once round the valleys that jets really train in.
- **Canyon Run:** in from the sea, then five laps of a canyon and under 27 bridges. The jet is guided, so there's nothing to crash into.

## Getting started

You'll need Node 22 or later.

```
npm install
npm run dev            # play while you work, at http://localhost:5173
npm run build          # the site, in dist/
npm run build:single   # one file that opens on its own, in dist-single/index.html
```

`dist/` uses relative addresses, so it can be hosted in any folder.

## How it fits together

| Folder       | What's in it                                                                                |
| ------------ | ------------------------------------------------------------------------------------------- |
| `core/`      | Main loop, drawing, shared state, saved data, messages between systems                      |
| `input/`     | Touch stick and keyboard                                                                    |
| `aircraft/`  | One folder per aircraft: model, surface, crew, moving parts, engine power, cockpit, ghost   |
| `flight/`    | Free flight (`free.ts`), guided flight (`guided.js`), G-force                               |
| `geography/` | Real places: height and land cover from map data                                            |
| `terrain/`   | Ground that sharpens as you approach (`land.ts`), woods, villages, roads and how they're cut into the hills (`cuttings.ts`), bridges, textures |
| `weather/`   | Sun, sky, haze and cloud shadows                                                            |
| `effects/`   | Vapour, spray, dust, glow, motion blur                                                      |
| `missions/`  | The runs, starting and restarting them, and the demo                                        |
| `scoring/`   | Points, multiplier, ranks, leaderboard, your best run (`replay.ts`), and how a run compares with it (`stretches.ts`) |
| `career/`    | Callsign. The logbook will go here                                                          |
| `audio/`     | Engine and wind sounds, radio voices                                                        |
| `cameras/`   | Chase, cockpit and fly-by                                                                   |
| `ui/`        | Title, racing screen, results                                                               |

Three rules keep them apart. `npm test` checks the imports behind the first two:

- Only `missions/canyon/` knows about the canyon. Everything else asks the current `world` or `mission`.
- `flight/` never mentions scoring, runs or the screen. `scoring/` never mentions the screen or measures the world.
- Systems pass on news with `emit` and `on` in `core/events.ts`, so the sender doesn't need to know who's listening.

`core/types.ts` describes everything a world, a run and a gate must provide. It's the best place to start reading.

### Adding a run

1. Make a folder in `missions/` that exports a `Mission`: its world, rules, points, ranks, wording and radio lines.
2. Add it to `RUNS` in `missions/index.js`, and a button for it to `runs-pick` in `index.html`.

To compare results by stretch, give the run `stretches`: its markers' names, and when a recorded flight reached each. The Mach Loop has it and the canyon doesn't.

A run is flown `'free'` or `'guided'`. A free world needs a `route` for the autopilot. A guided one needs a `guide` line with edges.

A world can bring its own `light`. Left out, it gets the canyon's low orange evening. Add `beneath`, the colour of the ground, and the jet reflects that world's own sky and ground too. The Mach Loop also puts up its own sky and haze when it's shown, from `weather/valley.ts`, and takes them down when you leave.

For a real place in Great Britain, copy `tools/regions/mach-loop.json`, change the area and the points along the route, and run `tools/prepare_region.py`. The notes at the top say what to download. It finds the way along the valleys, sets a safe height for the autopilot and writes everything the run needs, about 2.5 MB.

Along the valleys of the Mach Loop, the hedges, trees and field shapes are real too, from a laser survey. `tools/prepare_survey.py` finds them, and only downloads the part it needs. `tools/surveys/mach-loop.json` lists the 1 km tiles it covers, and somewhere else in Wales needs a file like it. All the tiles take about 25 minutes. `tools/prepare_homes.py` finds every house, barn and shed near the route in the same survey, in about 20 minutes. `tools/prepare_roads.py` turns the map's road lines into the ones that are painted on the ground, and marks where they run over a bridge. The two bridges' measurements are in `missions/mach-loop/bridges.ts`. `tools/prepare_woods.py` finds the clearings in the map's woods, how tall the trees are and whether they're conifers, in about 5 minutes. `tools/prepare_fields.py` takes each field's shade and the gravel bars from a satellite picture, in about a minute, and has to be run after `prepare_survey.py`. `tools/prepare_banks.py` comes after that, and finds the low growth on the river banks, in about 4 minutes. `tools/prepare_cuttings.py` reads how the A roads near the route are cut into the hills, in about 2 minutes, and has to be run after `prepare_roads.py`. `tools/prepare_photos.py` prepares the photographs that give the ground there its detail. [Sprint 4A](docs/sprint-4a.md), [Sprint 5](docs/sprint-5.md), [Sprint 6](docs/sprint-6.md), [Sprint 7](docs/sprint-7.md), [Sprint 8](docs/sprint-8.md), [Sprint 11](docs/sprint-11.md), [Sprint 12](docs/sprint-12.md) and [Sprint 13](docs/sprint-13.md) say what's real and what isn't.

### Changing how it plays

| To change                                                                                 | Look in                                                                         |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Points, ranks, target time                                                                | `rules` in each run's folder                                                    |
| Free flight: how tightly it turns, what climbing and turning cost, what counts as a crash | The numbers at the top of `flight/free.ts`                                      |
| How much speed pays, how long the multiplier lasts                                        | Top of `scoring/run.js`                                                         |
| Pull down to climb, or push                                                               | `PULL_TO_CLIMB` in `flight/guided.js`                                           |
| When you black out                                                                        | `flight/load.js`                                                                |
| When the engines light                                                                    | The numbers at the top of `aircraft/f15/power.js`                               |
| Where the jet's nozzles, wingtips, hinges, lights and crew are                            | The top of `aircraft/f15/model.js`                                              |
| The jet's paint, markings, panel lines and wear                                           | `aircraft/f15/surface.js`                                                       |
| Radio lines                                                                               | `radio` in each run's folder. New words also need recording in its `voices.mp3` |

### Graphics

The title screen offers three settings. **Auto** draws less when frames run late and works its way back up when they don't. On a touch screen it goes no higher than 1.28×, which an iPhone can hold. **Performance** starts lower, for a steady frame rate. **Quality** is the sharpest, 1.6× on a phone, and never gives way. It judges each flight on its own, not on how the title or the results ran. If those are slow it takes the frosted glass off them, and leaves it off until you fly. The rules are in `core/quality.ts`.

**Stats** on the title, `P` in flight or `?stats` in the address shows the frame rate, drawing size, draw calls and active effects. Pause or finish a run for a summary of the whole flight. While paused, the picture is drawn about ten times a second (`core/pace.ts`). [Finding stutters](docs/stutter.md) says how to read it. [Sprint 1](docs/sprint-1.md) explains how to test on a phone.

## Checks

```
npm test                               # scoring, saved scores, real heights, houses, roads, cuttings, bridges and trees, frame timing, and the rules above, in a few seconds
npx playwright install chromium        # once, before the slower checks
npm run test:play                      # the canyon: simulated pilots must score exactly as they did in the original
node tests/play/pictures.mjs           # the canyon: 30 pictures, compared with the original pixel by pixel, all but the jet seen from outside
node tests/play/engines.mjs [out]      # the engines follow power, and nothing glows when they're out. Give a folder to save pictures
node tests/play/loop.mjs               # the Mach Loop: the autopilot gets round safely, pilots can finish and crash
node tests/play/ghost.mjs [out]        # the ghost must follow the recorded run. Give a folder to save pictures
node tests/play/look.mjs out chase:41500   # take pictures anywhere along the loop. PLAIN=1 leaves out the screens and blur
node tests/play/shimmer.mjs            # how much the distance flickers as you fly, to compare versions. LOW=1 for the ground near the jet
node tests/play/session.mjs            # every screen, with real taps and keys
node tests/play/results.mjs [out]      # the Mach Loop's results card, in every case. Give a folder to save pictures
node tests/play/graphics.mjs           # graphics settings, the read-out, frosted glass, reflections, memory after moving between runs, and that every shader is ready before the flight, the ghost's and the cockpit's included
node tests/play/places.mjs out         # the same three moments of the Mach Loop, to compare versions
CONTROL=other/dist-test node tests/play/time.mjs   # how long this version and another take to draw the same places, turn about
node tests/play/survey.mjs             # the real hedges, trees, woods, roads, field shades and gravel against the map
node tests/play/messages.mjs           # the points message keeps clear of the buttons and radio, on three screen sizes
node tests/play/weight.mjs             # how much there is to draw round Machynlleth. ALL=1 for the whole loop
node tests/play/markers.mjs            # how clearly each marker stands out from what's behind it
CONTROL=other/dist-test node tests/play/jet.mjs [out]   # how well the jet stands out from behind, and how steady its surface is, beside another version. About four minutes
node tests/play/portraits.mjs out      # the jet from six sides, on both courses, upright and sideways, to compare versions
node tests/play/above.mjs out name:-3979,1300,8502:-3979,0,8502:1200   # pictures from anywhere, or a flat plan
npm run types
```

`node tests/phone/build.mjs` makes four pages to open on a phone. `dist-single/cost-test.html` shows what each part of the picture costs there, `dist-single/pace-test.html` shows what makes frames late, `dist-single/forest-test.html` does that in the heaviest place, and `dist-single/spare-test.html` finds how much sharper the picture could be before the phone falls behind. The checks above draw without a graphics chip, so their timings can't tell you that.

To use a browser you already have, set `CHROMIUM_PATH`.

`prototype/` holds the original single-file game that the slower checks compare against. Once the canyon is meant to change, update or retire those comparisons.

## Saved data

Callsign, settings and scores stay in the player's browser. Each run has its own leaderboard, and keeps each callsign's best run (about 10 KB) to race as a ghost. Scores set before this was added have no recording, so the first run you finish becomes the ghost, even if it scores less. The Mach Loop compares each run with that recording on its results card, stretch by stretch, whether or not you race the ghost, and its recordings also note which markers scored nothing. Recordings from before Sprint 9 don't have that note and still work. Clearing the scores clears the recordings too. Scores from the single-file version are picked up if the game is opened at the same address.

## Credits

|                                                                | Source                                                                                                                                                                                         | Terms                                                                                                                                                                       |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Three.js 0.170.0                                               | threejs.org                                                                                                                                                                                    | MIT                                                                                                                                                                         |
| Heights, water, woods, roads and blocks of buildings           | [OS Terrain 50 and OS VectorMap District](https://osdatahub.os.uk/downloads/open)                                                                                                              | Open Government Licence. **"Contains OS data © Crown copyright and database right 2026" must be shown**, and is, on the title screen                                        |
| Hedges, trees and fields along the valleys, growth on the river banks, clearings and heights in the woods, every building, and the shape of the A roads | [Welsh Government LiDAR](https://datamap.gov.wales/maps/6969), 1 m, bare ground and surface                                                                                                    | Open Government Licence. **"Contains public sector information licensed under the Open Government Licence v3.0" must be shown**, and is, on the title screen                |
| How green each field is, and the gravel bars on the rivers | Copernicus Sentinel-2, [`S2A_30UVD_20230904_0_L2A`](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/30/U/VD/2023/9/S2A_30UVD_20230904_0_L2A/S2A_30UVD_20230904_0_L2A.json), 4 September 2023 | [Free to use and adapt](https://sentinel.esa.int/documents/247904/690755/Sentinel_Data_Legal_Notice). **"Contains modified Copernicus Sentinel data 2023" must be shown**, and is, on the title screen |
| Conifer or broadleaf, in the woods | [National Forest Inventory 2020](https://datamap.gov.wales/layers/geonode:nfi_wales_2020), Forestry Commission, from the Welsh Government's copy | Open Government Licence. **"Contains, or is based on, information supplied by the Forestry Commission. © Crown copyright and database right 2022 Ordnance Survey [100021242]" must be shown**, and is, on the title screen |
| Measurements of the A487 viaduct                               | Welsh Government, [A487 New Dyfi Bridge environmental statement](https://gov.wales/a487-new-dyfi-bridge-environmental-statement-volume-1), 2017                                                | Figures only. Nothing is copied from it                                                                                                                                     |
| Grass, bracken and rock along the valleys                      | Poly Haven: [Leafy Grass](https://polyhaven.com/a/leafy_grass), [Brown Mud Leaves 01](https://polyhaven.com/a/brown_mud_leaves_01), [Aerial Rocks 02](https://polyhaven.com/a/aerial_rocks_02) | CC0                                                                                                                                                                         |
| F-15E model                                                    | ["F-15 Eagle No Textures"](https://sketchfab.com/3d-models/f-15-eagle-no-textures-2ccc179201f844fb97ebeefd15183b64) by [RaduCarstean](https://sketchfab.com/RaduCarstean). Changed: wheels, bomb racks and small parts left out, the nozzles rebuilt, all of it painted and weathered in code, two crew added | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), **credit required**, and shown on the title screen of both runs |
| F-15 model in `prototype/canyon-run.html`, and nowhere else since Sprint 15 | ["F-15 Eagle"](https://www.summerengine.com/asset-store/f-15-eagle-b27fdc1f) by kaarosukamikazen, repainted and re-packed                                                                      | Listed as "Free", which the store [defines as CC0](https://docs.summerengine.com/art-system/licensing). It was AI-generated from a reference image whose source isn't given |
| Pilot's voice                                                  | Piper voice trained on the CSTR VCTK Corpus, University of Edinburgh                                                                                                                           | CC BY 4.0, **credit required**                                                                                                                                              |
| Control's voice                                                | Piper "cori" voice, trained on LibriVox recordings                                                                                                                                             | Public domain                                                                                                                                                               |

The pilot's voice was built on another Piper voice, "lessac", which has its own terms. Check those before any commercial use.
