# Sprint 4A: the real Machynlleth

29 December 2026. Branch `sprint-4a-real-machynlleth`. **Not yet flown on a phone.**

**For the player:** the valley round Machynlleth looks like the actual place, and there's more to read when flying low.

**Left alone:** flight, scoring, controls, camera, saved scores, `height.bin`, the mapped river, roads, woods, buildings and markers, and the Canyon Run. Trees and hedges still can't be hit.

**The area:** British National Grid E 269500 to 274500, N 297500 to 302500. Outside it, everything is as it was.

## What changed

| Change | Where |
|---|---|
| Real hedges, single trees and riverside trees | `terrain/survey.ts`, `terrain/woods.ts` |
| Real field shapes, on the ground and in the planting | `terrain/land.ts` |
| Detail from photographs of grass, bracken and rock, near to | `terrain/photos.ts`, `terrain/land.ts` |
| Green pasture follows smooth, enclosed ground, and there's leaf litter under trees the map leaves out | `terrain/land.ts` |
| The tools that prepared all this | `tools/prepare_survey.py`, `tools/prepare_photos.py` |
| Credit for the survey | Title screen, README |

## What's real and what's invented

**Real, from the 1 m laser survey:**

- Where hedges, trees and bushes stand, and how tall they are.
- How far each tree spreads, within limits that keep the shapes believable.
- The shape of the fields. Edges come from hedges, ditches, banks and roads.

**Invented or guessed:**

- **Field colour.** It varies quietly from field to field. Real colour needs satellite pictures.
- **Which ground is pasture.** It's judged from how smooth the survey is there, not from any record of land use.
- **The kind of tree.** The survey can't tell an oak from a spruce.
- **The hedge under a line of tall trees.** The survey only sees the tops.
- **146 fields round the edge of the area.** Any invented field that reached across the edge was kept whole, so the join always runs along a field edge.

Close-packed trees outside the mapped woods are thinned out, with fewer and wider ones than there really are. A bare field edge can be a ditch, a bank, a fence or a wall. The survey can't tell a wall from a bank, so none is drawn as a wall.

Everything stands on the game's own ground, not the survey's.

## Does it match?

The game from straight above, by the comparison view. Red outlines are whatever stands over 0.8 m in the survey:

![](sprint-4a/overlay.jpg)

| | Result |
|---|---|
| Hedge in the game with something over 0.8 m within 2 m of it in the survey | 96.9% |
| Rows of growth in the survey, 25 m or longer, that have a hedge or tree in the game within 4 m | 81.3% of 155 km |
| Trees within 1.5 m of the surveyed height | 99.9% |
| Hedges within 2.5 m of a drawn field edge | 97.8%, and all within 3.6 m |
| Hedges or trees in water, on a road, in a building or in a mapped wood | None |

The 18.7% left out is mostly ragged edges of woods and bushes, but some short or gappy hedges are missing too. Some neighbouring fields are joined where the line between them is faint.

There are 86.6 km of hedge, and 14,644 trees and bushes.

## Before and after

| | Before (`control-sprint-3`) | After |
|---|---|---|
| Machynlleth, the comparison view | ![](sprint-4a/machynlleth-before.jpg) | ![](sprint-4a/machynlleth-after.jpg) |
| Low over the fields | ![](sprint-4a/low-before.jpg) | ![](sprint-4a/low-after.jpg) |
| From higher up | ![](sprint-4a/above-before.jpg) | ![](sprint-4a/above-after.jpg) |
| Bracken and rock | ![](sprint-4a/rock-before.jpg) | ![](sprint-4a/rock-after.jpg) |
| Across the western edge of the area | ![](sprint-4a/edge-before.jpg) | ![](sprint-4a/edge-after.jpg) |

It's clearly closer to `reference/02-simulation.png` in the ground and the shape of the fields. The real valley has many more trees than that picture, so it won't match it there.

## Cost

| In the area | Control | Now | Limit |
|---|---|---|---|
| Triangles, most along the route | 465k | 499k | about 680k |
| Triangles, most at 80 places off it | 590k | 628k | about 680k |
| Draw calls, most | 246 | 241 | 250 |
| Single-file build | 6.0 MB | 7.0 MB | 7.5 MB |

- The heaviest places on the whole loop, in the forest at Esgairgeiliog, have exactly the triangles and draw calls they had.
- At Machynlleth, the software renderer takes about 10% longer. It takes the same time at the Bwlch and Cad East. **This doesn't predict an iPhone.**
- Four more textures, about 17 MB on the graphics chip.
- Shapes settle at the same number as the control: 845 after eight flights from the start at 2× speed. A lap of the loop doesn't cross this area, so the test restarts from the river each time.

## Tests

| Check | Result |
|---|---|
| Unit tests | 58 pass, 5 of them new |
| Canyon pictures, 30 | All match |
| Canyon flights, 11 | Same scores |
| `loop.mjs`, autopilot and 28 simulated pilots | Output identical to the control |
| Ghost, every screen, graphics settings | Pass |
| The Bwlch and Cad East, still pictures | Same as the control, pixel for pixel |
| Hedges and trees against the map, `tests/play/survey.mjs` | Pass |
| The single file, opened offline | Loads and flies, no errors |

New checks: `survey.mjs`, `weight.mjs` for how much there is to draw, and `above.mjs` for pictures from anywhere.

## Not tested

- **Any phone.** It passes on these, over a full ranked Mach Loop run on Auto, with the control flown the same day at a similar speed:

| | Target | Control |
|---|---|---|
| Average | 57 fps or more | 59.0 |
| Slowest 5% of frames | 23 ms or less | 20.1 |
| Frames over 33.4 ms | 0.5% or less | 0.1% |
| At 1.28× or sharper | 95% or more | 98.6% |

- Loading time on a phone.
- Flicker in the new hedges and grass while moving. Still pictures can't show it.

## Going back

Nothing saved has changed, so going back to `control-sprint-3` is safe. To turn off only the real country, leave the survey out of `Woods` and `Land` in `missions/mach-loop/index.ts`. `Land` would then need its lines for the area taken out.
