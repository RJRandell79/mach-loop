# Sprint 3: trees and hedges, and why the picture softens

29 December 2026. Branch `sprint-3-trees-and-hedges`. **Not yet tested on an iPhone.**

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

## Why does the picture soften?

On Rob's phone, Auto sometimes draws less finely for a while, even though the Sprint 2 cost test put a whole frame at about 5 ms out of 16.7. **The cause isn't known yet.** This is what has been checked:

| Suspect | What we know |
|---|---|
| Building new ground | Adds about 0.5 ms to the script on a computer. Unlikely |
| Planting trees | Adds about 0.2 ms, measured before this sprint. Unlikely |
| The chip slowing itself between frames | Not known. The cost test draws flat out, so it can't show this |
| Frosted panels over a moving picture | Not known |
| Heat | Not known |

The pace test answers the last three. It flies one stretch at normal speed and changes one thing at a time, three rounds over:

- **1.28× and 1.02× much better than 1.60×:** the graphics chip is the limit at that pace.
- **Clear or no panels much better:** it's the frosted glass.
- **One frozen moment much better:** it's the script or new ground after all.
- **Nothing drawn still late:** it's the browser or the phone, not the game.
- **Each round worse than the last:** heat.
- **"Milliseconds to finish drawing" well above 5:** the chip slows down when it isn't kept busy, and there's less room than the cost test suggested.

No fix has been made, because it would be a guess.

## Tests

| Check | Result |
|---|---|
| Unit tests | 49 pass |
| Canyon pictures, 30 | All match |
| Canyon flights, 11 | Same scores |
| Mach Loop autopilot and 28 simulated pilots | Output identical |
| Ghost, every screen, graphics settings | Pass |
| Flying at 2× speed, then planting everything at once | The two pictures differ by under 0.6% of pixels, and by as much where nothing was left to plant |

## Testing on the iPhone

1. Run the pace test (`node tests/phone/build.mjs` makes it), and take a screenshot of the table.
2. Fly a full ranked run on Auto with **Stats** on, and take a screenshot of the summary. It now says when the quality changed.
3. Look at whether hedges flicker in the distance, and whether any tree hides a marker.

It passes at close to 100% of the time at 1.28× or sharper, and about 58 fps.
