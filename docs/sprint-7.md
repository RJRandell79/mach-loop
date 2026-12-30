# Sprint 7: the A470, A487 and A489

30 December 2026. Branch `sprint-7-roads`. **Meets every target on Rob's iPhone**, over one full ranked run: 59.6 fps, against 59.0 for the control. The control is `main` with Sprint 6 merged, `342ddf2`.

**For the player:** real roads to follow round the loop, and something on the ground that shows how fast you're going.

**Left alone:** flight, scoring, controls, camera, saved scores, `height.bin`, `cover.webp`, the river, woods, hedges and markers, the sky and light, and the Canyon Run.

**Left out:** bridges, cuttings, embankments, barriers, road signs and traffic.

## What changed

| Change | Where |
|---|---|
| The three A roads at their real width, with tarmac, verges, a dashed centre line and edge lines | `terrain/roads.ts`, `terrain/land.ts` |
| B roads, streets and lanes narrowed to match, all from the same map | the same |
| The road lines themselves, 756 km in 155 KB | `tools/prepare_roads.py`, `data/roads.bin` |
| Trees in mapped woods keep off the roads | `terrain/woods.ts` |
| Buildings standing on a road left out, 21 of 6,232 | `terrain/homes.ts` |

**How it works.** Roads were a blurry picture with 16 m to a dot, which came out about 23 m wide. Now the game has the lines, and any ground with a road close by works out how far it is from the nearest one. Edges stay sharp from any height. Past about 2 km it fades into the old picture, made fainter.

## What's real, and what isn't

- **Real:** the course of every road, from OS VectorMap District, the map the game already used. OS Open Roads has the same centre lines. The lines are smoothed a little, by less than half a metre for 99% of their length.
- **Measured:** widths. The laser survey shows a flat bed about 7 m wide on the three A roads, 4 to 7 m on B roads, and 3 to 3.5 m on lanes. Each kind has one width: A roads 7 m, B roads 5.5 m, streets 4.8 m and lanes 3.5 m. Real roads vary along their length.
- **Made up:** the surface, verges and white lines. The dashes are 3 m long and 6 m apart everywhere, with no solid lines on bends.
- **Roads cross rivers flat, on the water.** They used to stop at the bank. From above it passes for a bridge.
- **Junctions are plain.** Roundabouts are thin rings, and edge lines run straight across side roads.
- **The 21 buildings** include what is almost certainly the A470's bridge over the railway at Cemmaes Road, which the survey sees as a roof. A few may be real buildings that reach over a road.

## Is it in the right place?

The surveyed ground along the three A roads is smoothest right under the mapped line, and equally rough either side of it. So the line runs down the middle of the real road, usually to within a metre or so.

## Before and after

| | Before | After |
|---|---|---|
| On the run, the A470 at Dinas Mawddwy | ![](sprint-7/dinas-before.jpg) | ![](sprint-7/dinas-after.jpg) |
| On the run, the A470 over the Bwlch | ![](sprint-7/bwlch-before.jpg) | ![](sprint-7/bwlch-after.jpg) |
| On the run, the A487 near Esgairgeiliog | ![](sprint-7/esgairgeiliog-before.jpg) | ![](sprint-7/esgairgeiliog-after.jpg) |
| Cemmaes Road, where the A489 meets the A470 | ![](sprint-7/cemmaes-road-before.jpg) | ![](sprint-7/cemmaes-road-after.jpg) |
| Cross Foxes, where the A470 meets the A487 | ![](sprint-7/cross-foxes-before.jpg) | ![](sprint-7/cross-foxes-after.jpg) |
| The A487 over the Dyfi | ![](sprint-7/dyfi-before.jpg) | ![](sprint-7/dyfi-after.jpg) |

## Cost

| Round the whole loop | Control | Now |
|---|---|---|
| Triangles, most, in the forest | 670k | 669k |
| Draw calls, most | 257 | 257 |
| Single-file build | 8.3 MB | 8.5 MB |

- The software renderer takes 0 to 3% longer at five places, three of them in the forest. **This doesn't predict an iPhone.**
- Two more textures, 1.8 MB between them. The ground now uses 14, and an iPhone allows 16.
- Loading took about 0.15 s longer in the test browser when it was measured. Part of that has since been trimmed, and it hasn't been timed again.
- After five laps, shapes and textures settle where the control's do, and script time is the same.

## Do the white lines shimmer?

Each line is drawn by exactly how much of a pixel it covers, so it fades with distance and doesn't break up.

Normal frames were compared with ones drawn at 16 times the detail, half a metre apart, at four places by the A470 and A487. The road's error between frames was about the same as that of the ground round it at two of them, and smaller at the other two: 2.5 to 7.6 shades of 255, against 2.5 to 16.4.

**The dashes are the exception to watch.** At racing speed the jet covers 4 to 7 m a frame, close to the 9 m between dashes, so they may seem to crawl or stand still, like wheels on film. They're softened along the road to help. Only a real flight will show whether that's enough.

## Tests

| Check | Result |
|---|---|
| Unit tests | 71 pass, 5 of them new |
| Canyon pictures, 30, and flights, 11 | Identical to the control |
| `loop.mjs`, ghost and every screen | Output identical to the control |
| `survey.mjs`: hedges, trees and roads against the map | Everything stands where it should |
| Marker contrast | Within 0.04 of the control, or better |
| Graphics settings, points message | Pass |
| The single file, opened offline | Loads and flies, no errors |

## On the iPhone

Full ranked Mach Loop runs on Auto, one of each, sent by Rob on 30 December. Both finished with speed at 1.0×.

| | Target | Sprint 7 | Control (Sprint 6) |
|---|---|---|---|
| Time | | 3:52 | 3:53 |
| Average | 57 fps or more | 59.6 | 59.0 |
| By the minute | | 59.8, 59.7, 59.0, 59.8 | 58.3, 59.8, 59.1, 58.8 |
| Slowest 5% of frames | 23 ms or less | 18.1 ms | 20.1 ms |
| Frames over 33.4 ms | 0.5% or less | 0% | 0.2% |
| At 1.28× or sharper | 95% or more | 100% | 100% |
| Changes of sharpness during the run | | 0 | 0 |

Runs differ by about 1.5 fps, so this shows no measurable cost, not a gain.

- **The roads and the dashes look fine** to Rob at this speed.

## Not tested

- The roads at 2.0×, where the jet covers about twice as much ground in each frame. That's harder on the dashes and on the frame rate.
- Landscape, and any other phone.

## Going back

Revert the pull request. Nothing saved has changed.
