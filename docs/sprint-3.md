# Sprint 3: trees and hedges, and why the picture softens

29 December 2026. Branch `sprint-3-trees-and-hedges`. **Flown on Rob's iPhone:** no marker hidden, no flicker in the hedges, and up to 59.1 fps. **1.28× doesn't hold all the way yet:** it gave way in the last 11 seconds of the latest run.

**For the player:** the valleys look farmed and wooded, and hedges and trees going past give a better sense of speed down low.

**Left alone:** flight, scoring, heights, the map files, saved scores and the Canyon Run. Trees and hedges can't be hit, the same as before. Stone walls, buildings and sky are for later.

## What changed

| Change | Where |
|---|---|
| Hedges along the field edges, with gaps, and single trees and bushes | `terrain/woods.ts`, `terrain/fields.ts` |
| Bushes and small trees in clumps on the river banks | `terrain/woods.ts` |
| New far trees: ragged conifers and round broadleaves instead of plain cones | `terrain/shapes.ts` |
| New near broadleaves, and denser woods that grow in stands | `terrain/shapes.ts`, `terrain/woods.ts` |
| Solid trees cast the shadows, not thousands of see-through leaves | `terrain/woods.ts` |
| Auto stops at 1.28× on touch screens | `core/quality.ts`, `core/view.js` |
| A log of each quality change in Stats, and a frame rate for each minute | `core/frames.ts`, `ui/stats.js` |
| A phone test for late frames | `tests/phone/pace.js` |

**What's real:** the woods, rivers, roads and buildings are where the map says. The fields, and so the hedges and the trees along them, are made up, because no open map shows them. So is the kind of tree in each wood. Hedges stay off mapped woods, water, roads and buildings.

The ground and the hedges now work out the fields from one formula, so a hedge always stands on its line. That moved field edges by up to about 20 m.

## Before and after

| | Before (`main`) | After |
|---|---|---|
| Machynlleth | ![](sprint-3/machynlleth-before.jpg) | ![](sprint-3/machynlleth-after.jpg) |
| Low pass, 32 m up | ![](sprint-3/low-pass-before.jpg) | ![](sprint-3/low-pass-after.jpg) |
| Llanwrin | ![](sprint-3/llanwrin-before.jpg) | ![](sprint-3/llanwrin-after.jpg) |
| The estuary | ![](sprint-3/estuary-before.jpg) | ![](sprint-3/estuary-after.jpg) |
| The Bwlch | ![](sprint-3/bwlch-before.jpg) | ![](sprint-3/bwlch-after.jpg) |
| Cad East | ![](sprint-3/cad-east-before.jpg) | ![](sprint-3/cad-east-after.jpg) |

The heaviest spot on the loop, in the forest at Esgairgeiliog:

![](sprint-3/esgairgeiliog-after.jpg)

## Cost

Over the whole loop, on a computer:

| | Before | After |
|---|---|---|
| Triangles, typical | 280k | 344k |
| Triangles, most | 579k | 682k |
| Draw calls, typical | 146 | 213 |
| Draw calls, most | 204 | 252 |
| Script, typical frame | 1.0 ms | 1.3 ms |

Drawing time on a software renderer changed by −9% at Machynlleth, −4% at the Bwlch and between +2% and +9% at Cad East. Runs of the same version vary by about as much, and **these times don't predict an iPhone**.

Memory settles after the second lap and stays level through the fourth.

## On the iPhone

Full ranked runs on Auto:

| | Sprint 2 | Sprint 3 | Sprint 3, Auto stopping at 1.28× |
|---|---|---|---|
| Average | 58.4 fps | 57.6 fps | 59.1 fps |
| Slowest 5% of frames | 22.1 ms | 23.1 ms | 21.1 ms |
| Late frames | 0.1% | 0.1% | 0.1% |
| At 1.28× or sharper | 100% | 100% | 92.9% |
| Lowest | 1.28× | 1.28× | 1.02× |

Stopping at 1.28× made the run smoother, but it still stepped down twice in the forest near the end: at 3:09, at 49 fps, and at 3:15, at 51 fps. It also began at 1.02× and took 17 seconds to climb back.

The Canyon Run, flown the same day, had 58.4 fps and was at 1.28× for 42.2% of the time, never with motion blur. This sprint doesn't change what it draws. It's a job of its own.

## Why does the picture soften?

**At 1.60×, the phone has almost no time to spare.** Auto tries 1.60× when things go well, and drops back to 1.28× when a harder stretch comes along.

- Drawing at the pace of the game takes 13 to 15 ms at 1.60×, and 12 to 13 ms at 1.28×. A frame has 16.7 ms.
- The Sprint 2 cost test said about 5 ms because it draws flat out. The likely reason for the gap is that the chip slows down to save power when it isn't kept busy.
- Three lighter loads, with no panels, no blur or glow, or one frozen moment, ran slightly *slower* in every round. That fits a chip that slows down when it has less to do.
- In the ranked run, both step-downs were from 1.60×, at 49 and 51 fps. It didn't have to step down from 1.28× in that run, but it did in the next one.
- The one at 3:16 was in the forest at Esgairgeiliog, the heaviest part of the loop. The one at 2:14 was just past the Bwlch, which has few triangles, so that one isn't explained by the trees.

| Suspect | Result |
|---|---|
| Heat | No. All three rounds were alike |
| Frosted panels | No. Clearing them changed nothing |
| Script, new ground and planting | No. Script stayed at 6 ms or less before each step-down |

The pace test used the trees from before this sprint. Auto had also given up motion blur before the ranked run began, and the log doesn't cover that part.

| Pace test, middle of three | fps | Slowest 5% | Over 25 ms |
|---|---|---|---|
| As played, 1.60× | 59.7 | 18 ms | 0.0% |
| 1.28× | 60.1 | 18 ms | 0.0% |
| 1.02× | 60.1 | 19 ms | 0.0% |
| Clear panels | 59.5 | 19 ms | 0.2% |
| No panels | 57.8 | 23 ms | 1.7% |
| No blur or glow | 59.3 | 20 ms | 0.6% |
| One frozen moment | 57.1 | 24 ms | 2.6% |
| Nothing drawn | 60.1 | 17 ms | 0.2% |

**The fix:** on touch screens, Auto now stops at 1.28×, with every effect on. Rob chose this on 29 December. The picture is slightly less sharp than it was for about three quarters of that run, and changes less. Quality still gives 1.60×, and computers are as before.

It applies to both courses.

**Beginning soft:** Auto used to stay at the level where the last flight ended, even on another course, and then waited 8 seconds for each step up. Now, for the first 15 seconds of a flight, it steps up after 2 smooth seconds.

**The forest:** what the phone finds hard there isn't known yet. On a computer this sprint's forest takes 4 to 17% less time to draw than `main`'s, so it may have been a weak spot all along. Two savings are in that don't change the picture: leaves are drawn last and nearest first, and solid trees near the jet only cast shadows. Neither made a difference that could be measured on a computer. `forest-test.html` leaves out one thing at a time on the phone, to show what to cut.

## Tests

| Check | Result |
|---|---|
| Unit tests | 53 pass |
| Canyon pictures, 30 | All match |
| Canyon flights, 11 | Same scores |
| Mach Loop autopilot and 28 simulated pilots | Output identical |
| Ghost, every screen, graphics settings | Pass |
| Flying at 2× speed, then planting everything at once | The two pictures differ by under 0.6% of pixels, and by as much where nothing was left to plant |

## Not tested

- **The quicker start and the two savings in the forest, on the phone.**
- Landscape, and sessions longer than one run.
- Any other phone.
