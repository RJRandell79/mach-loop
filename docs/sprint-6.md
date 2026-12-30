# Sprint 6: real houses and better trees

30 December 2026. Branch `sprint-6-trees-and-buildings`. **Not yet flown on a phone.** The control is `main` with Sprint 5 merged, `c101611`.

**For the player:** villages you can recognise, and trees that look like trees, with no more to draw than before.

**Left alone:** flight, scoring, controls, camera, saved scores, `height.bin`, the river, roads, woods and markers, the sky and light, where every wood and hedge is, and the Canyon Run.

## What changed

| Change | Where |
|---|---|
| 6,232 real buildings in place of 1,616 boxes | `tools/prepare_homes.py`, `terrain/homes.ts` |
| Walls, windows, doors, chimneys, and slate or tin roofs | `terrain/village.ts` |
| Broadleaved trees with three-lobed crowns and leafy edges, in place of balls | `terrain/shapes.ts` |
| Spruces with drooping boughs and gaps between the tips | `terrain/shapes.ts` |
| A new sheet of leaves, for the Mach Loop only. Its smaller sizes are made so that leaves don't thin out with distance | `terrain/leaves.ts` |
| The empty part of the G bar shows against bright cloud, on the Mach Loop only | `ui/style.css` |
| After a run, the points message keeps clear of the buttons and the radio, on both runs | `ui/style.css` |

**The map only has the outline of each block of buildings**, so Machynlleth was a few sheds up to 150 m long. The laser survey behind the hedges also shows every roof, so the buildings now come from that.

## What's real, and what isn't

- **Real:** where each building stands, its size, which way it faces, and the height of its eaves and ridge.
- **Made up:** walls, colours, windows, doors, chimneys, roofing, and what each building is used for. The survey only gives shapes.
- **Simplified:** every building is a rectangle with a plain pitched roof. An L-shaped house is two of them. Rows on a slope are cut into pieces that step down it.
- **Left out:** up to 58 of the map's 1,616 blocks have no building near them. Of the 32 looked at, most were wind turbines, empty ground or hidden under trees. A few buildings may be missing elsewhere, and a few may be bushes.
- Buildings still can't be hit.

## Does it match?

The middle of Machynlleth. Yellow outlines are the game's buildings, over the survey. Redder things are taller.

![](sprint-6/overlay.jpg)

| | Result |
|---|---|
| Floor area with something standing on it in the survey | 93% |
| Buildings with at least 70% of their floor on something in the survey | 99.9% |
| Top within 1 m of the surveyed height | 85% |
| Top within 1.5 m | 95% |

This shows that what's there is real. It doesn't count what was missed.

## Before and after

| | Before | After |
|---|---|---|
| Machynlleth, from beside the route | ![](sprint-6/town-before.jpg) | ![](sprint-6/town-after.jpg) |
| On the run, Dinas Mawddwy | ![](sprint-6/dinas-before.jpg) | ![](sprint-6/dinas-after.jpg) |
| On the run, near Esgairgeiliog | ![](sprint-6/esgairgeiliog-before.jpg) | ![](sprint-6/esgairgeiliog-after.jpg) |
| On the run, by the Dyfi | ![](sprint-6/river-before.jpg) | ![](sprint-6/river-after.jpg) |
| Woods, low down | ![](sprint-6/wood-before.jpg) | ![](sprint-6/wood-after.jpg) |

## Cost

| Round the whole loop | Control | Now |
|---|---|---|
| Triangles, typical | 385k | 373k |
| Triangles, most, in the forest | 675k | 670k |
| Draw calls, typical | 216 | 217 |
| Draw calls, most | 256 | 257 |
| Single-file build | 8.2 MB | 8.3 MB |

- Leaf area is what slows a phone in the forest. A near spruce has about the same as before, and a near broadleaf about a tenth less.
- Houses within 450 m have chimneys and eaves. Further off they're plain, and past about 8 km they aren't drawn.
- The software renderer takes the same time, to within 2%, at the three fixed places. **This doesn't predict an iPhone.**
- Loading took about 0.1 s longer in the test browser, 3.2 s against 3.1 s.
- After five laps, shapes and textures settle where the control's do, and script time is the same.

## Tests

| Check | Result |
|---|---|
| Unit tests | 66 pass |
| Canyon pictures, 30 | All match |
| Canyon flights, 11 | Same scores |
| `loop.mjs`, autopilot and 28 simulated pilots | Output identical to the control |
| Ghost and every screen | Output identical to the control |
| Graphics settings | Pass |
| Points message, `tests/play/messages.mjs`, on three screen sizes | Clear of everything. The control fails 8 of 9 |
| Marker contrast | 3.3 on average, the same as the control |
| The single file, opened offline | Loads and flies, no errors |

Contrast at the Dinas Mawddwy marker slips from 2.3 to 2.1, but more of the marker shows, because the big sheds no longer hide its foot.

## Not tested

- Any phone, and flicker in the leaves, windows and roofs while moving.

## Going back

Revert the pull request. Nothing saved has changed.
