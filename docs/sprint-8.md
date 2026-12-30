# Sprint 8: the bridges at Machynlleth

30 December 2026. Branch `sprint-8-dyfi-bridges`. **Meets every target on Rob's iPhone.** Waiting for his go-ahead to merge. The control is `main` with Sprint 7 merged, `94ddc78`.

**For the player:** the A487 viaduct, a real landmark, crosses your path about 200 m after the Machynlleth marker.

**Left alone:** flight, scoring, controls, camera, saved scores, `height.bin`, `cover.webp`, the river, hedges and markers, the sky and light, and the look of the Canyon Run.

**Left out:** traffic, every other bridge, and crashing into these two. You can fly through them.

## What changed

| Change | Where |
|---|---|
| The A487 viaduct, 722 m on 20 spans, with its columns, girders, railings, footway and grass banks | `terrain/bridges.ts`, `terrain/bridge-parts.ts` |
| Pont ar Ddyfi, the old stone bridge, 64 m on five arches, and the lane that runs to it | `terrain/stone-bridge.ts` |
| Their measurements | `missions/mach-loop/bridges.ts` |
| Roads can be marked as raised on a bridge, so they aren't painted on the ground underneath | `tools/prepare_roads.py`, `terrain/roads.ts` |
| Trees in the survey get the right mix of species everywhere | `terrain/woods.ts` |
| 31 uses of `smoothstep` with its edges the wrong way round put right | nine files |
| A phone page that finds how much sharper the picture could be | `tests/phone` |

**How it works.** Both bridges are one mesh, built once when the course loads. The viaduct follows the map's own line for the A487. Its banks are drawn with the ground's own material, so the road and fields carry on over them without a join. Hills hide both bridges for most of the loop, and then they aren't drawn at all.

**Its shadow.** The game only draws real shadows within 190 m of the jet, so from further off the viaduct seemed to float. A strip of ground with the sunlight turned off now lies where the shadow falls.

## What's real, and what isn't

The laser survey was flown before the viaduct opened in February 2024, so nothing on it could be measured. Its figures come from the published design, [chapter 2 of the 2017 environmental statement](https://www.llyw.cymru/sites/default/files/publications/2017-11/a487-bont-dyfi-newydd-datganiad-amgylcheddol-cyf-1-pennod-2-y-prosiect.pdf) and [appendix 10.3](https://www.llyw.cymru/sites/default/files/publications/2017-11/a487-bont-dyfi-newydd-datganiad-amgylchfyd-cyfnod-3-atodiad-10.3-gdr.pdf). What was built may differ.

**The viaduct**

- **From the map:** its course.
- **From the design:** the spans (74 m over the river, 50 m, sixteen of 34 m and two of 27 m), road heights (17.3 m above sea level at the north end and 12.5 m at the south), lane and footway widths, brown steel girders, pairs of round columns, and stone facing at the north end. The game's ground agrees with the design's levels at both ends to within about half a metre.
- **Estimated:** how thick the columns are and how far apart, how deep the girders are over the river, and the shape of the end walls and railings.
- **Simplified:** the two piers by the river stand square to the road. The real ones are skewed by 30°.

**The old bridge**

- **From the laser survey:** its line, its length and the height of the road and parapets, metre by metre.
- **From [its listing](https://cadwpublic-api.azurewebsites.net/reports/listedbuilding/FullReport?id=8506):** five round arches, thin buttresses between them and low pointed cutwaters.
- **Estimated:** five equal arches. The modern steelwork in two of them is left out.

A Google Street View picture was used only to see roughly how the viaduct looks. No picture of either bridge is in the game.

## Before and after

| | Before | After |
|---|---|---|
| On the run, coming up to the viaduct | ![](sprint-8/approach-before.jpg) | ![](sprint-8/approach-after.jpg) |
| On the run, just before crossing it | ![](sprint-8/over-before.jpg) | ![](sprint-8/over-after.jpg) |
| The viaduct from the south | ![](sprint-8/viaduct-before.jpg) | ![](sprint-8/viaduct-after.jpg) |
| Where it crosses the river | ![](sprint-8/river-before.jpg) | ![](sprint-8/river-after.jpg) |
| On to it from Machynlleth | ![](sprint-8/deck-before.jpg) | ![](sprint-8/deck-after.jpg) |
| Pont ar Ddyfi | ![](sprint-8/stone-bridge-before.jpg) | ![](sprint-8/stone-bridge-after.jpg) |

## The two fixes

- **Trees.** The sum that picks a surveyed tree's species went wrong wherever its position came out negative, which is about a third of the loop. Those trees could only be broadleaves. Few looked wrong: at 28 places round the loop, between none and about 150 of the trees in view have changed.
- **`smoothstep`.** The shader language doesn't say what happens when its edges are given backwards. It has worked on everything tried so far, but another phone's chip needn't agree. The 30 canyon pictures match the original exactly as closely as the control's do, and a unit test now stops it coming back.

## Cost

| Round the whole loop | Control | Now |
|---|---|---|
| Triangles, most, in the forest | 669k | 669k |
| Draw calls, most | 257 | 257 |
| Triangles, coming up to the viaduct | 393k | 408k |
| Draw calls there | 208 | 215 |
| Single-file build | 8.5 MB | 8.5 MB |

- The software renderer takes 0.5 to 4% longer near the viaduct. **This doesn't predict an iPhone.**
- No new textures. The ground still uses 14, and an iPhone allows 16.
- Loading takes the same time, to within what it varies by.
- After five laps, shapes settle four above the control's, which are the four parts of the bridges. Textures and script time are the same.

## Does it flicker?

Normal frames were compared with ones drawn at 16 times the detail, half a metre apart, with the game's own edge smoothing. Three things were fixed because of it: the railings, the pale edge of the deck and the rim of the shadow now all fade when they're too thin to draw cleanly.

**The viaduct is still the thing to watch.** From 1.2 km to 500 m before the crossing its error is about twice that of other edges as strong, because it's a long thin line with bright columns. By 200 m it's about the same. Only a real flight will show whether that's noticeable.

## On the iPhone

**The fixed build meets all four targets.** Full ranked Mach Loop runs on Auto, flown by Rob on 30 December.

| | Target | Sprint 8, fixed | Sprint 8, first build | Control (Sprint 7) |
|---|---|---|---|---|
| Finished at | | 20:29 | 17:51 | 17:55 |
| Time | | 3:31 | 3:53 | 3:53 |
| Speed setting at the end | | 1.1× | 1.0× | 1.0× |
| Average | 57 fps or more | 59.3 | 57.0 | 59.4 |
| By the minute | | 59.5, 59.5, 58.8, 59.5 | 57.0, 56.0, 58.8, 56.3 | 59.8, 59.9, 58.6, 59.0 |
| Slowest 5% of frames | 23 ms or less | 19.1 ms | **23.1 ms** | 18.1 ms |
| Frames over 33.4 ms | 0.5% or less | 0.1% | 0.1% | 0.2% |
| At 1.28× or sharper | 95% or more | 100% | **88.3%** | 100% |
| Changes of sharpness | | 0 | 5 | 0 |

The fixed run was the quicker one, so it had the harder job, and it kept its motion blur on from 0:04 to the end.

### Why the first run was slower

The spare test, which works the phone flat out for five minutes, finished at 17:42. The Sprint 8 run began about five minutes later, and the Sprint 7 run came last.

**The bridges don't explain most of it.** What each version draws was compared every 250 m. From about 0:05 to 2:20, and again from about 3:20 to the last marker, the bridges are hidden and both versions draw exactly the same shapes. Yet Sprint 8 was 3.9 fps slower in the second minute, and both falls in sharpness came in that last stretch. A phone still warm from the spare test is the likeliest reason. The fixed run fits that, but both the build and the phone's state had changed by then, so it doesn't prove which one mattered.

**One real fault turned up, now fixed.** Three of the bridges' shaders weren't prepared until the viaduct first came into view, about 20 seconds before the start line, and a phone can stop for a moment to do that. They're now prepared behind the loading screen. `graphics.mjs` checks that nothing is left to prepare anywhere round the loop, and fails on the first build.

## How much has the phone got to spare?

**Not known, and there's no sign of any.** The game never asks for more than 60 frames a second, so a good result can't show how much is left. `node tests/phone/build.mjs` now also makes `dist-single/spare-test.html`, which flies past the viaduct and through the heaviest forest with a sharper and sharper picture.

The first version of it couldn't answer the question. It mixed the sharp goes in with the light ones, so the phone's own ups and downs swamped the results: the same go varied by up to 19 fps, and 2.6× did better past the viaduct than 1.9×. It did show that finishing a frame at 1.28× takes 15 to 19 ms, against the 16.7 ms there is, though that includes the cost of waiting for it.

It now rests for 10 seconds before every go, works upwards from 1.28× and stops when the phone falls behind. That version hasn't been tried on a phone.

## Tests

| Check | Result |
|---|---|
| Unit tests | 78 pass, 7 of them new |
| Canyon pictures, 30, and flights, 11 | Same results as the control |
| `loop.mjs`, ghost and every screen | Output identical to the control |
| `survey.mjs`: hedges, trees and roads against the map | Everything stands where it should |
| Marker contrast | Identical, but for one pixel at one marker |
| Graphics settings, points message | Pass |
| Every shader ready before the flight, right round the loop | Pass, and it fails without the fix |
| The single file, opened offline | Loads and flies, no errors |

## Not tested

- Whether the viaduct flickers on a phone. Rob hasn't said yet.
- The new version of the spare test.
- Landscape, and 2.0×.

## Going back

Revert the pull request. Nothing saved has changed.
