# Sprint 11: real woodland

1 January 2027. Branch `sprint-11-real-woodland`. **Meets every target on Rob's iPhone**, over one full ranked run, and **merged** on 1 January 2027 as pull request #16. The control is `main` with Sprint 10 merged, `3040cad`.

**For the player:** the woods are the real ones, with their true clearings, edges, heights and kinds of tree. Distant hillsides look wooded, not stained. The heaviest part of the loop has a sixth less to draw.

**Left alone:** flight, scoring, controls, camera, saved scores, `height.bin`, `cover.webp`, the evening light and the Canyon Run.

## Before and after

| | Before | After |
|---|---|---|
| s 30200, near Dinas Mawddwy | ![](sprint-11/s30200-before.jpg) | ![](sprint-11/s30200-after.jpg) |
| s 46800, above Corris Uchaf | ![](sprint-11/s46800-before.jpg) | ![](sprint-11/s46800-after.jpg) |
| s 49000, before Corris | ![](sprint-11/s49000-before.jpg) | ![](sprint-11/s49000-after.jpg) |
| s 50900, Esgairgeiliog | ![](sprint-11/s50900-before.jpg) | ![](sprint-11/s50900-after.jpg) |
| s 51300 | ![](sprint-11/s51300-before.jpg) | ![](sprint-11/s51300-after.jpg) |
| s 52300 | ![](sprint-11/s52300-before.jpg) | ![](sprint-11/s52300-after.jpg) |

Taken with `PLAIN=1 SIZE=393x739 node tests/play/look.mjs out chase:30200 ...`, with the same camera, light and size for both.

## What changed

| Change | Where |
|---|---|
| A tool that finds what stands in the mapped woods. It writes `clearings.webp` and `trees.webp`, 440 KB together | `tools/prepare_woods.py` |
| Trees only where the survey found some, and as tall as it says | `geography/region.ts`, `terrain/woods.ts` |
| Conifer or broadleaf from the forest inventory, in place of `leafy()` | `terrain/woods.ts` |
| A lighter broadleaf: 26 triangles far off, from 42, and 61 close to, from 77 | `terrain/shapes.ts` |
| Felled ground, with low birch in drifts | `terrain/land.ts`, `terrain/woods.ts` |
| Painted crowns where trees stop being drawn, lit from the sun's side, matched against real trees at the same distance | `terrain/canopy.ts`, `terrain/land.ts` |
| Every tree's shape varied a little in the shader: spire or cone, flattened one way, boughs up or down. No extra triangles | `terrain/woods.ts` |
| Shade beside and under woods past 190 m, where tree shadows stop | `terrain/land.ts` |

`cover.webp` still holds the map's woods, because the hedges and invented fields are kept clear of those. The clearings are a separate file that cuts into them.

## What's real, and what isn't

![](sprint-11/survey.png)

*Esgairgeiliog, 3.2 km across. Green is conifer, yellow is broadleaved, brighter is taller, and pink is open ground in a mapped wood.*

- **Real:** where trees stand and how tall they are, from the Welsh Government's 1 m laser survey, flown here in January and March 2022.
- **Real:** conifer or broadleaf for 71% of the standing wood, from the National Forest Inventory 2020. **For the other 29% it's a guess**, copied from the nearest wood where the inventory has an answer. Most of that is listed as felled or young trees, but had trees over 3 m in the survey.
- **Made up:** everything about a clearing except its outline. The stumps, brash, bracken and birch are an interpretation. Nothing used here says what has grown since 2022.
- **Made up:** each tree's exact place, which conifers are larch, and all the colours.
- Trees were bare when they were surveyed, so leafy woods may be a little low or thin.
- One tree in the game stands for several real ones, so young woods look thinner than they are.

**Not every clearing was felled.** Within 1.5 km of the route, 15% of the mapped wood is open. Of that:

| | Share of the open ground |
|---|---|
| The inventory says felled | 62% |
| Conifer in the inventory, with no trees left by January 2022 | 19% |
| Broadleaved, young trees, or not in the inventory: mostly small glades and edges | 19% |

They're all drawn the same way. Within 700 m of s 51300, where it matters most, the inventory says 93% was felled.

**Does it match?** Within 1.5 km of the route, 2.6% of the inventory's broadleaved wood is now drawn as mostly conifer. It was 72%. The other way round it's 1.8%, from 12%.

## Cost

Each step was measured before the next, round the whole loop, as the brief asked.

| | Most triangles | Typical | Most draw calls |
|---|---|---|---|
| Control | 669k | 374k | 257 |
| Clearings and heights | 627k | 365k | 257 |
| With real kinds of tree | 641k | 382k | 235 |
| With the lighter broadleaf | 549k | 347k | 234 |
| **Finished** | **557k** | **348k** | **236** |

| At | Triangles before | After | Drawing time in the software renderer |
|---|---|---|---|
| s 30200 | 365k | 337k | 4% less |
| s 46800 | 433k | 396k | 7% less |
| s 49000 | 558k | 503k | not timed |
| s 50900 | 659k | 507k | 18% less |
| s 51300 | 631k | 531k | 2% more |
| s 52300 | 523k | 501k | 2% more |

- **The software renderer can't predict an iPhone.** It did show that the first version of the ground shader cost up to 12% more, which the triangle count hid. The ground now skips fields, rock and bracken where a wood or a clearing hides them.
- At the three standard places the first version took from the same time to 4% more. They weren't timed again after that fix.
- The ground's shader uses no more textures than before. The crowns are drawn into two spare channels of the field pattern.
- Loading took 0.1 to 0.3 s longer in the test browser, about 3.9 s against 3.8 s for the first load.
- The single file is 9.1 MB, from 8.5 MB. The site is 7.0 MB, from 6.6 MB.

## Tests

| Check | Result |
|---|---|
| Unit tests | 141 pass, 2 of them new |
| Canyon pictures, 30, and its simulated pilots | Output identical to the control |
| `loop`, `ghost`, `session`, `results`, `messages` | Output identical to the control |
| `graphics` | Pass. 373 shapes in memory, from 396 |
| `survey.mjs`, which now checks that every standing wood has a height and a kind | Everything stands where it should |
| The single file, opened offline | Loads and flies, no errors |
| Marker contrast | Changed where the hillside behind did. See below |
| Flicker in the distance, `tests/play/shimmer.mjs`, new | Between 2% less and 13% more than the control. See below |

**Marker contrast** fell clearly at three markers and rose at two, and the rest stayed within 0.1. Dolobran went from 6.7 to 4.3, Cross Foxes from 4.8 to 3.5, and **Corris Uchaf from 2.4 to 2.1**, which makes it the hardest to see on the loop. It was Dinas Mawddwy, at 2.2.

**Flicker:** the new check draws the hills 24 times as the jet moves, and counts changes that come and go. It's up by 13% at two places, by 4% to 7% at three, and down by 2% at one. That may only be because there's more detail to see. It can't say whether anyone would notice, so this needs Rob's eyes.

## On the iPhone

One full ranked run on Auto, sent 1 January at 14:36, beside Sprint 10's two runs from the same day:

| | Target | Sprint 10 | Sprint 11 |
|---|---|---|---|
| Time, with the way in | | 3:22 and 3:22 | 3:45 |
| Speed setting at the end | | 1.15× | 1.05× |
| Average | 57 fps or more | 59.5 and 59.4 | 59.3 |
| By the minute | | 58.8 to 59.9 | 59.6, 59.4, 58.9, 59.4 |
| Slowest 5% of frames | 23 ms or less | 18.1 ms | 18.1 ms |
| Frames over 33.4 ms | 0.5% or less | 1 and 8 frames | 0.1%, which was 10 frames |
| At 1.28× or sharper | 95% or more | 100% | 100% |
| 99% and 99.9% of frames within | | 22.1 to 24.1, and 30.1 to 32.1 ms | 25.1 and 33.1 ms |
| Longest frame | | 37 and 65 ms | 38 ms |

- **It was flown more slowly**, so it had a slightly easier job. It shows that the targets are met, not that this is faster than Sprint 10.
- Auto changed nothing during the run, no shader was prepared in flight, and the 65 ms frame near Minllyn didn't come back.
- **Just after the finish the live reading was 42 fps**, over the last 120 frames, and Auto turned the motion blur off. That's about 300 m past the last marker, when the autopilot takes over and the frosted panels come back. It isn't part of the scored run. At that spot this version has less to draw than the control, 207 draw calls against 234, so the woods are an unlikely cause. The panels are the likeliest, as they also slow the title and the results, but that isn't proven. There's no reading from the same moment in an earlier sprint.

**By eye**, Rob thought both things he was asked about were fine: the far woods, for shimmer, trees popping in or a line about 1.5 km ahead, and the Corris Uchaf marker.

## Not tested

- A run at 1.15× or faster on the phone, to match Sprint 10's.
- Memory on a phone. The map of woods needs about 6 MB more. The 16 MB copy made for the graphics chip is let go once it's loaded.
- Landscape.

## Known gaps

- Woods have no thickness past 1.5 km on a phone, so a wood on a far skyline is still a smooth line.
- The inventory has newer editions. 2020 was used because it's the closest to the survey.
- The restocking plans from Natural Resources Wales weren't used.

## Going back

Revert the pull request. Nothing saved has changed.
