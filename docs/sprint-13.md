# Sprint 13: roads cut into the hills

1 January 2027. Branch `sprint-13-roads`, pull request #18. **Flown on Rob's iPhone, where it met all four targets, and he thought it looked good. Waiting for his word to merge.** The control is `main` with Sprint 12 merged, `e9a6466`.

**For the player:** the A470, A487 and A489, which you follow for most of the loop, look built and not painted. They're level and smooth, with a bank above and a slope below.

**Left alone:** flight, crashes, scoring, controls, camera, saved scores, `height.bin`, `groundAt`, the evening light, the jet and the Canyon Run. B roads, streets and lanes are as they were.

## Before and after

From 45 m up beside the road, where it shows most:

| | Before | After |
|---|---|---|
| s 28300 | ![](sprint-13/low-s28300-before.jpg) | ![](sprint-13/low-s28300-after.jpg) |
| s 42900 | ![](sprint-13/low-s42900-before.jpg) | ![](sprint-13/low-s42900-after.jpg) |
| s 45800 | ![](sprint-13/low-s45800-before.jpg) | ![](sprint-13/low-s45800-after.jpg) |
| s 54400 | ![](sprint-13/low-s54400-before.jpg) | ![](sprint-13/low-s54400-after.jpg) |

In flight. It's clear where a road is near, and there's little to see where none is:

| | Before | After |
|---|---|---|
| The comparison view, Machynlleth | ![](sprint-13/machynlleth-before.jpg) | ![](sprint-13/machynlleth-after.jpg) |
| s 28900 | ![](sprint-13/s28900-before.jpg) | ![](sprint-13/s28900-after.jpg) |
| s 33900 | ![](sprint-13/s33900-before.jpg) | ![](sprint-13/s33900-after.jpg) |
| s 42900 | ![](sprint-13/s42900-before.jpg) | ![](sprint-13/s42900-after.jpg) |
| s 45800 | ![](sprint-13/s45800-before.jpg) | ![](sprint-13/s45800-after.jpg) |
| s 50100 | ![](sprint-13/s50100-before.jpg) | ![](sprint-13/s50100-after.jpg) |
| s 53800 | ![](sprint-13/s53800-before.jpg) | ![](sprint-13/s53800-after.jpg) |

The pictures in flight were taken by `tests/play/time.mjs` and the low ones by `tests/play/above.mjs`, with the same camera, light and size for both.

## The shape

| A roads within 900 m of the route | Before | After | Limit |
|---|---|---|---|
| Sideways tilt, middle | 15% | 2.5% | 3% |
| Sideways tilt, nine tenths are under | 42% | 5% | 6% |
| Up and down against a smooth line, standard deviation | 0.75 m | 0.30 m | 0.4 m |
| The same, counting river crossings | 0.81 m | 0.41 m | |
| A bank or drop of over 1 m within 11 m | None drawn | 78% of places | |

The roads aren't changed where they cross a river, so the limit is measured without those places. With them it's just over.

## What changed

| Change | Where |
|---|---|
| A tool that reads the real cross-section of 62 km of A road from the laser survey. It writes `cuttings.bin`, 43 KB | `tools/prepare_cuttings.py` |
| Near the jet, each A road is a strip of ground with that shape. The land beneath is lowered out of the way | `terrain/cuttings.ts`, `terrain/land.ts` |
| Trees, hedges and houses beside a road stand on its new shape | `terrain/woods.ts`, `terrain/village.ts` |
| Broken earth and slate where the hill was cut, and rank grass below the road | `terrain/land.ts` |
| A dark line at the foot of a bank, a gritty edge, patched tarmac, and paint that comes and goes | `terrain/land.ts` |
| Less work on ground that's covered: no grass or rock is worked out under tarmac or on a cut face | `terrain/land.ts` |

How a strip works:

- **Across:** as surveyed out to 9 m each side, then eased into the game's own ground by 22 m. Its rim goes under the land at 30 m.
- **Along:** one cross-section every 16 m.
- **Further off:** past 250 m it has fewer triangles. Between 504 m and 686 m it settles on to the old ground, and then goes.

## Faults in the trial, and what became of them

- **A river crossing that turned into a waterfall:** gone. Roads are left as they were at rivers, easing in and out over about 32 m.
- **Kinks at the road's edge near s 28300:** gone. The survey is read down the middle of the real road, which is 0.3 to 0.8 m from the map's line on average, and is level to 5 m each side.
- **241 draw calls:** now 239.
- **Places where the real road and the game's ground are far apart:** the middle of a road is now held within about 3.5 m of what the jet hits. The edges are within 4.1 m for 97% of places. On the steepest hillsides they're further off, by 8 m at most. The brief asked for 4 m everywhere.

## What's real, and what isn't

- **Real:** the level of the road, its tilt, and the height and steepness of the banks. From the Welsh Government's 1 m laser survey, flown in early 2022.
- **Made up:** what the banks are made of, the patches, the worn paint, and how the new shape joins the game's own ground.
- **Not quite real:** about 1 place in 60 is moved up or down by over 1 m, to stay near the ground that the jet hits. The worst is an embankment that's really 14 m above our ground, and is drawn 11 m lower.
- **The jet still hits the old ground, not the new shape.** At normal heights that can't be seen. Skimming a road, you could touch ground a few metres from where it's drawn.

## Cost

Software renderer, 61 goes at each place, compared in pairs. The limit was 5%.

| At | Triangles before | After | Draw calls before | After | Drawing time |
|---|---|---|---|---|---|
| Machynlleth | 455k | 457k | 198 | 201 | 0.9% more, then 1.3% less |
| s 28900 | 497k | 498k | 220 | 222 | 0.2% less |
| s 33900 | 222k | 223k | 111 | 114 | 2.5% more |
| s 42900 | 321k | 322k | 180 | 182 | 2.8% more |
| s 45800 | 349k | 350k | 201 | 203 | 1.5% more |
| s 50100 | 456k | 457k | 220 | 223 | 3.7% more |
| s 53800 | 453k | 454k | 219 | 222 | 4.1% more |

- **Round the whole loop:** 560,509 triangles at most, from 559,213, and 239 draw calls at most, from 236. The limits were 570k and 240.
- **The first version was too slow**, up to 8% more. Most of it was triangles thinner than a pixel a few hundred metres off. Half as many cross-sections, and fewer triangles on the far strips, dealt with that.
- **What's left is ground drawn twice**, the strip and the land under it. The software renderer doesn't skip the hidden one. A graphics chip should, but that isn't shown yet.
- **The software renderer can't predict an iPhone.**
- Loading took 4.4 s against 4.6 s in the test browser, the middle of nine goes each. That's within the difference between goes.
- The single file is 9.2 MB, 68 KB more. The site is 7.0 MB.

## Tests

| Check | Result |
|---|---|
| Unit tests | 149 pass, 7 of them new |
| The new ones | Tilt, waves, banks, distance from what the jet hits, and no gaps, at 466,000 points, for the near and the far strips |
| Canyon pictures, 30 | Identical to the control, pixel for pixel |
| The canyon's simulated pilots, `loop`, `ghost`, `session`, `results`, `messages` | Output identical to the control |
| `graphics` | Pass. 375 shapes in memory, from 374 |
| `survey.mjs` | Everything stands where it should |
| The single file, opened offline | Loads and flies, no errors, and asks for nothing from the network |
| Marker contrast | The same as the control at every marker. The lowest is 2.13 |
| Flicker in the hills, `shimmer.mjs`, at 6 places | Within 0.5% of the control |
| Flicker in the ground near the jet, `LOW=1 shimmer.mjs`, at 6 places | Up to 1% more than the control |
| 53 places looked at by eye: every river crossing, junction and road end, and where the road is furthest from the ground | No gap, step or waterfall |

The times, flicker and heaviest views were measured before one last small fix, to heights where one A road ends against another. Everything else here was run again after it, and so were the pictures of the junctions.

## On Rob's iPhone

One full ranked Mach Loop run on Auto, sent at 10:07 on 2 January 2027, with the game's code as it is at `eebaf24`. **It meets all four targets.**

| | Target | Sprint 13 | Sprint 12, the day before |
|---|---|---|---|
| Time, with the way in | | 3:22 | 3:23 |
| Speed setting at the end | 1.15× or faster | 1.15× | 1.15× |
| Average | 57 fps or more | 58.4 | 59.5 |
| By the minute | | 58.0, 58.4, 59.3 | 59.6, 59.8, 58.8 |
| Slowest 5% of frames | 23 ms or less | 21.1 ms | 18.1 ms |
| Frames over 33.4 ms | 0.5% or less | 0%, which was 2 frames | 0%, which was 2 frames |
| At 1.28× or sharper | 95% or more | 100% | 100% |
| Changes of sharpness | | 0 | 0 |
| 99% and 99.9% of frames within | | 26.1 and 31.1 ms | 23.1 and 30.1 ms |
| Longest frame | | 36 ms | 34 ms |
| Most time building ahead in one frame | | 3 ms | 3 ms |

- **It was a little slower than Sprint 12's run:** 1.1 fps, and 3 ms on the slowest 5%. Runs of the same build have differed by 1.5 fps and 2 ms, so one run each, on different days, can't say how much of it is the roads.
- Rob saw no obvious shifting, shimmer or gaps in the roads.
- The title ran at 51 fps before the flight. It was 28 before Sprint 12's.

## Not tested

- This build and Sprint 12's on the same day, which is what it would take to measure the cost of the roads on a phone.
- Landscape, and faster than 1.15×.

## Known gaps

- At 466,000 points checked, land shows through a strip at 1, by 13 cm, and there's a dip at 4, by 64 cm at most. They're where two A roads join.
- Roads still cross rivers flat, on the water, apart from the two bridges at Machynlleth.
- Seen while checking the title: on a small phone held sideways (667 by 375) the top of "Start ranked run" is cut off. It was the same before this sprint.

## Going back

Revert the pull request. Nothing saved has changed.
