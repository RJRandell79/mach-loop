# Sprint 5: real hedges and fields round the loop

29 and 30 December 2026. Branch `sprint-5-real-loop`. **Meets every target on Rob's iPhone**, over one full ranked run: 59.3 fps, against 58.6 for the control. The control is `main` with Sprint 4B merged, `bc61069`.

**For the player:** nearly all the farmland you fly over is the real thing, with real hedgerows, riverside trees and field shapes to judge speed and height by.

**Left alone:** flight, scoring, controls, camera, saved scores, `height.bin`, the mapped river, roads, woods, buildings and markers, the sky and light, and the Canyon Run.

## What changed

| Change | Where |
|---|---|
| Real country goes from one 5 km square to 108 tiles of 1 km, along the valleys | `tools/surveys/mach-loop.json` |
| The survey tool works through the country in blocks that overlap, so nothing shows where they meet | `tools/prepare_survey.py` |
| The field map is a stack of tiles, looked up by position | `terrain/survey.ts`, `terrain/land.ts` |
| Photographic grass, bracken and rock on all of it | `terrain/land.ts` |
| Far-off real field edges are drawn thinner, as real fields are smaller | `terrain/land.ts` |

**73% of the route is now over real country, up from 11%.** There are 369 km of hedge, and 56,795 trees and bushes.

## What's still invented

- **High ground.** The passes by the Bwlch and Cad Idris have no tiles, because the game draws no fields up there.
- **The forest at Esgairgeiliog.** Six tiles were left out, because the phone has little time to spare there.
- **Loose trees near Corris and the forest.** The survey has them, but they're left out within about 1.5 km for the same reason. The hedges are real.
- **Fields that reach across the edge of the tiles**, so that the join always runs along a field edge.
- Field colour, which ground is pasture, and the kind of tree, as in [Sprint 4A](sprint-4a.md).

**The survey tool misses faint banks on rough ground**, so some upland fields are larger than the real ones. A looser setting found a few more, but also drew lines across open fields where none could be seen, so it wasn't used.

Six tall, thin things standing alone were left out. They're probably masts, or the wind turbine near Pantperthog, not trees.

## Does it match?

A stretch of valley east of Machynlleth, from 900 m up. Red outlines are whatever stands over 0.8 m in the survey. A block boundary runs down the middle. Towards the corners, higher ground leans outwards because of the perspective.

![](sprint-5/overlay.jpg)

| | Result |
|---|---|
| Hedge in the game with something over 0.8 m within 2 m of it in the survey | 97.5% |
| Trees within 1.5 m of the surveyed height | 99.9% |
| Hedges within 2.5 m of a drawn field edge | 99.7%, and all within 3.3 m |
| Hedges or trees in water, on a road, in a building or in a mapped wood | None |

## Before and after

| | Before | After |
|---|---|---|
| Llanwrin | ![](sprint-5/llanwrin-before.jpg) | ![](sprint-5/llanwrin-after.jpg) |
| Cemmaes | ![](sprint-5/cemmaes-before.jpg) | ![](sprint-5/cemmaes-after.jpg) |
| Dinas Mawddwy | ![](sprint-5/dinas-before.jpg) | ![](sprint-5/dinas-after.jpg) |
| From above | ![](sprint-5/above-before.jpg) | ![](sprint-5/above-after.jpg) |
| On the run, by the Dyfi | ![](sprint-5/river-before.jpg) | ![](sprint-5/river-after.jpg) |
| On the run, near Cemmaes | ![](sprint-5/cemmaes-run-before.jpg) | ![](sprint-5/cemmaes-run-after.jpg) |

## Cost

| Round the whole loop | Control | Now |
|---|---|---|
| Triangles, typical | 346k | 385k |
| Triangles, most, in the forest | 675k | 675k |
| Draw calls, typical | 211 | 216 |
| Draw calls, most | 255 | 256 |
| Single-file build | 7.0 MB | 8.2 MB |

- The software renderer takes about 4% longer at Machynlleth, 8% at the Bwlch and 11% at Cad East. **This doesn't predict an iPhone.**
- The field map takes about 21 MB on the graphics chip, up from about 13 MB.
- Shapes settle within a few of the control after five laps, and script time is the same.

## Tests

| Check | Result |
|---|---|
| Unit tests | 62 pass |
| Canyon pictures, 30 | All match |
| Canyon flights, 11 | Same scores |
| `loop.mjs`, autopilot and 28 simulated pilots | Output identical to the control |
| Ghost and every screen | Output identical to the control |
| Graphics settings | Pass |
| Hedges and trees against the map, `tests/play/survey.mjs` | Pass |
| Marker contrast | 3.3 on average, against 3.4 |
| The single file, opened offline | Loads and flies, no errors |

## On the iPhone

Full ranked Mach Loop runs on Auto, one of each, sent by Rob on 30 December. Both took 3:22, with speed at 1.15× as they finished.

| | Target | Sprint 5 | Control (4B) |
|---|---|---|---|
| Average | 57 fps or more | 59.3 | 58.6 |
| By the minute | | 59.2, 59.3, 59.0 | 58.8, 58.7, 58.3 |
| Slowest 5% of frames | 23 ms or less | 19.1 ms | 21.1 ms |
| Frames over 33.4 ms | 0.5% or less | 0% | 0.1% |
| At 1.28× or sharper | 95% or more | 100% | 100% |
| Step-downs during the run | | 0 | 0 |

Runs differ by about 1.5 fps, so this shows no measurable cost, not a gain.

- **No flicker** that Rob could see.
- **Loading is slightly longer.** Rob noticed it, and expected it. It hasn't been timed.

## Not tested

- Landscape, faster runs, and any other phone.

## Going back

Revert the pull request. Nothing saved has changed.
