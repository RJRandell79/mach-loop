# Sprint 12: river banks and fields

1 January 2027. Branch `sprint-12-banks-and-fields`, pull request #17. **Flown on Rob's iPhone, where it met all four targets. He thought everything looked pretty good, and approved merging it.** The control is `main` with Sprint 11 merged, `92d753d`.

**For the player:** each field has its own shade, taken from the real one, so the valley floor is a patchwork and each bend looks different from the last. The Dyfi has its real gravel bars, and banks with an edge to them.

**Left alone:** flight, scoring, controls, camera, saved scores, `height.bin`, `cover.webp`, the evening light and the Canyon Run.

## Before and after

| | Before | After |
|---|---|---|
| The comparison view, Machynlleth | ![](sprint-12/machynlleth-before.jpg) | ![](sprint-12/machynlleth-after.jpg) |
| s 7100 | ![](sprint-12/s7100-before.jpg) | ![](sprint-12/s7100-after.jpg) |
| s 10000 | ![](sprint-12/s10000-before.jpg) | ![](sprint-12/s10000-after.jpg) |
| s 11800 | ![](sprint-12/s11800-before.jpg) | ![](sprint-12/s11800-after.jpg) |
| s 14700 | ![](sprint-12/s14700-before.jpg) | ![](sprint-12/s14700-after.jpg) |
| s 16500, where there's most growth on the banks | ![](sprint-12/s16500-before.jpg) | ![](sprint-12/s16500-after.jpg) |
| s 21300 | ![](sprint-12/s21300-before.jpg) | ![](sprint-12/s21300-after.jpg) |

Taken by `tests/play/time.mjs`, with the same camera, light and size for both.

## What changed

| Change | Where |
|---|---|
| A tool that averages a satellite picture over each field and finds the gravel bars. It writes `owners.webp`, 228 KB, from 245 KB | `tools/prepare_fields.py` |
| Grass from lush to freshly cut, by each field's shade | `terrain/land.ts` |
| Invented fields have the same spread of shades as real ones, so there's no join where the survey stops | `terrain/fields.ts`, `terrain/textures.js` |
| Real gravel bars, in place of the scattered shingle wherever there's a survey | `terrain/land.ts` |
| Banks with an edge: rough grass, a broken lip of earth that's lit or shaded by which way it faces, and stones | `terrain/land.ts` |
| A tool that finds growth 0.5 to 1.3 m tall within 10 m of the water. It writes `banks.bin`, 17 KB | `tools/prepare_banks.py` |
| 3,614 low bushes on the banks, in the bush shape the game already had. Drawn only near the jet, with no shadow | `terrain/survey.ts`, `terrain/woods.ts` |
| A check that times two versions side by side, turn about | `tests/play/time.mjs` |

The two decisions, as built:

- **Greener**, with the evening light untouched.
- **Cut fields** go two thirds of the way from the old palest green to the trial's straw in green and blue, and a little less, 57%, in red, which is what made them look like sand. Some green shows between the pale tufts.

## What's real, and what isn't

![](sprint-12/overlay.jpg)

*Left: the satellite picture, with the game's field edges in yellow and its gravel bars in red. Right: the game from above. Both are 1.6 km across. The top one is the big bend by Machynlleth, and the bottom one is s 12100.*

- **Real:** which fields were paler or greener on 4 September 2023, and where the gravel lay that day. Copernicus Sentinel-2, 10 m.
- **Real:** where low growth stands on the banks and how tall it is, from the Welsh Government's 1 m laser survey. None is drawn on a gravel bar, even where the survey, from 2022, found some, because the satellite picture is newer and shows nothing green there.
- **Made up:** the colours themselves, the grass, the stones, what kind of plant the low growth is, and the look of the bank edge. The banks really are a step of about a metre, but where the earth shows is invented.

**It's one day.** By 27 November 2024 the same fields had partly changed (greenness, r = 0.48), as grass is cut and grows back.

**Each field has one shade**, the average of the whole of it. So:

- Where the survey couldn't see the line between two fields, they share a shade.
- A field of bare ploughed soil is drawn as freshly cut grass.

**The bars:** 30, covering 5.7 ha, 78% of it on what the map calls land. The rest is left out, as the river stays where the map has it. Two bright patches near the river were turned down: a ploughed field at s 19000, which is redder than gravel, and a caravan park at s 28900, which isn't beside the river.

## Left out

**Reedbed and saltmarsh on the estuary**, which was step 5, if there was room. Every flight starts at s 3600 and heads inland. The saltmarsh ends at s 2800, and nearly all the reedbed is before s 4200, so almost none of it would ever be seen.

## Cost

Measured after each step, as the brief asked.

| | Most triangles | Most draw calls | Drawing time at the six places, software renderer |
|---|---|---|---|
| Control | 557k | 236 | |
| Field shades and gravel bars | The same at all six places | The same | 0.8% less to 2.5% more |
| With bank edges | The same at all six places | The same | 1.8% less to 2.6% more |
| **Finished, with low growth** | **559k** | **236** | **1.5% less to 0.2% more** |

| At | Triangles before | After | Draw calls before | After | Drawing time |
|---|---|---|---|---|---|
| Machynlleth | 449k | 455k | 198 | 198 | 0.2% more |
| s 7100 | 369k | 370k | 203 | 203 | 1.5% less |
| s 10000 | 335k | 335k | 190 | 190 | 0.3% less |
| s 11800 | 339k | 341k | 187 | 188 | 0.9% less |
| s 14700 | 340k | 343k | 188 | 188 | 0.2% less |
| s 21300 | 309k | 312k | 199 | 199 | 1.1% less |

- **The times in the first table aren't all alike.** The finished ones are from 61 goes each, compared in pairs, and small enough to be no real change. The earlier ones are from 35 goes and a cruder sum, so they wander more. Two copies of the same build differed by up to 2.2% in the cruder sum.
- **The software renderer can't predict an iPhone.**
- The ground's shader uses no more textures than before.
- Loading took 4.4 s against 4.3 s in the test browser, over three goes each. That's within the difference between goes.
- The single file is 9.1 MB and the site 7.0 MB, both under 4 KB more.

## Tests

| Check | Result |
|---|---|
| Unit tests | 142 pass, 1 of them new |
| Canyon pictures, 30 | Identical to the control, pixel for pixel |
| The canyon's simulated pilots, `loop`, `ghost`, `session`, `results`, `messages` | Output identical to the control |
| `graphics` | Pass. 374 shapes in memory, from 373 |
| `survey.mjs`, which now checks the shades, the bars and the low growth too | Everything stands where it should |
| The single file, opened offline | Loads and flies, no errors, and asks for nothing from the network |
| Marker contrast | None fell by more than 0.03. The lowest is 2.13, the same as the control: Corris Uchaf, and now Dinas Mawddwy, from 2.16 |
| Flicker in the hills, `shimmer.mjs`, at 11 places | Within 1% of the control |
| Flicker in the ground near the jet, `LOW=1 shimmer.mjs`, at 6 places | Between 6% less and 7% more than the control |

## On Rob's iPhone

One full ranked Mach Loop run on Auto, sent at 20:22 on 1 January 2027, flown with the build from `c089bb7`. **It meets all four targets.** Sprint 11's own run was slower, at 1.05×, so Sprint 10's first run is beside it, which was at the same speed.

| | Target | Sprint 12 | Sprint 10, first run | Sprint 11 |
|---|---|---|---|---|
| Time, with the way in | | 3:23 | 3:22 | 3:45 |
| Speed setting at the end | 1.15× or faster | 1.15× | 1.15× | 1.05× |
| Average | 57 fps or more | 59.5 | 59.5 | 59.3 |
| By the minute | | 59.6, 59.8, 58.8 | 59.9, 59.7, 58.9 | 59.6, 59.4, 58.9, 59.4 |
| Slowest 5% of frames | 23 ms or less | 18.1 ms | 18.1 ms | 18.1 ms |
| Frames over 33.4 ms | 0.5% or less | 0%, which was 2 frames | 0%, which was 1 frame | 0.1%, which was 10 frames |
| At 1.28× or sharper | 95% or more | 100% | 100% | 100% |
| Changes of sharpness | | 0 | 0 | 0 |
| 99% and 99.9% of frames within | | 23.1 and 30.1 ms | 22.1 and 30.1 ms | 25.1 and 33.1 ms |
| Longest frame | | 34 ms | 37 ms | 38 ms |
| Most time building ahead in one frame | | 3 ms | 3 ms | 3 ms |

- An earlier run, at 18:41, doesn't count. Low Power Mode was on, which holds the phone to 30 fps.
- Rob was asked about shimmer on the gravel and the bank edges, a join where the survey stops, and fields that look like sand. He named no problem with any of them.
- The title ran at 28 fps at some point before the flight. Before Sprint 10's run it was 41 fps. The flight still began at 1.28× and stayed there. One reading can't say whether this sprint slowed the title.

## Not tested

- Landscape, and memory on a phone.
- `prepare_survey.py` from start to finish since its last line of output changed. It now leaves the made-up field numbers in the cache for `prepare_fields.py`, and that part was tried on its own. A full run was started before the change and ran out of memory beside the other checks.

## Known gaps

- Up close, the edges of the gravel bars have slight corners, as the map of them is 4 m to a texel.
- Low growth casts no shadow.

## Going back

Revert the pull request. Nothing saved has changed.
