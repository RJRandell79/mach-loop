# Sprint 1: sharper flight

28 December 2026. Branch `sprint-1-sharper-flight`, from `main` at `fdc3905`. **Tested on Rob's iPhone on 29 December: 1.28× held for a whole run.**

**For the player:** the picture stays sharp on a phone and comes back after a busy moment. Trees near the jet look like trees, and Welsh fields are green.

**Left alone:** the Canyon Run's look, flight, scoring, the map, and saved scores. Terrain, more vegetation and water are for later sprints. The simulation concept image in the starter pack stays the target for all of them.

## Why it looked soft

All five in-flight screenshots from Rob's phone had been drawn at 0.82×, which is 321 × 605 pixels on a 1179 × 2217 screen. Auto quality could only ever go down. It had already taken four of its seven steps, and nothing could bring them back.

## What changed

| Change | Where |
|---|---|
| Four samples a pixel for the scene only, plain targets after it, glow added in the last pass | `core/view.js`, `effects/bloom.js` |
| Sky drawn last. Its ridges and cirrus are worked out only where they show | `weather/sky.js` |
| Land skips rock where it's flat, fields where it's steep, and everything under water | `terrain/land.ts` |
| Auto recovers. Auto, Performance and Quality on the title | `core/quality.ts`, `ui/graphics.js` |
| Performance read-out | `ui/stats.js`, `core/frames.ts` |
| Full trees no longer drawn inside the simple cones | `terrain/woods.ts` |
| Each world can bring its own light. The Mach Loop does | `weather/sun.js`, `missions/mach-loop/index.ts` |
| Glow texture computed instead of drawn on a canvas | `effects/glow.js` |

### Profiles, on a phone with a 3× screen

| Profile | What it does |
|---|---|
| **Auto** | 1.6 → 1.28 → 1.28 without motion blur or frosted panel → 1.02 → 0.82 → 0.75 → 0.75 without glow |
| **Performance** | Starts at 1.02 without motion blur or frosted panel, and can go lower |
| **Quality** | Stays at 1.6 with everything on, whatever the frame rate |

Auto steps down after one second below 42 fps, or two below 52. It steps up after 8 smooth seconds, one step at a time. A step that doesn't hold waits 24 seconds for its next try, then 72, then stays off until the next flight. If three steps down don't help, something else is holding the frame rate, such as Low Power Mode, so it puts the sharpness back.

Auto gives up motion blur sooner than it used to, in both runs, because sharpness helps you read the ground more.

### The specks around the afterburners

They were in the glow texture. In `IMG_6073` the pattern of specks repeats at an offset of 102 × 36 pixels, which is the distance between the two nozzles. Both halos use the same 64-pixel texture, so the fault had to be in it, not in the bloom, particles or blur. That texture was drawn on a canvas, and Safari adds noise to canvases as protection against tracking. Adding similar noise to the old build brings the specks back; the new build is unaffected by it. The specks are gone on the phone. **Safari's noise being the cause is still inferred.**

![Phone, old build with noise added, new build with the same noise](sprint-1/afterburner-specks.jpg)

## Before and after

Same position, camera, speed, screen (393 × 739) and scale (1.28), from `tests/play/places.mjs`. The jet is in exactly the same place in each pair.

| | Before (`main`) | After |
|---|---|---|
| Machynlleth, 3,980 m to go | ![](sprint-1/machynlleth-before.jpg) | ![](sprint-1/machynlleth-after.jpg) |
| The Bwlch, 1,550 m to go | ![](sprint-1/bwlch-before.jpg) | ![](sprint-1/bwlch-after.jpg) |
| Cad East, 2,070 m to go | ![](sprint-1/cad-east-before.jpg) | ![](sprint-1/cad-east-after.jpg) |

[Machynlleth before, at the 0.82 the phone was really using](sprint-1/machynlleth-before-at-0.82.jpg)

| | Draw calls | Triangles | Time on a software renderer, median of 3 |
|---|---|---|---|
| Machynlleth | 183 → 181 | 326,600 → 326,544 | 812 → 570 ms (−30%) |
| The Bwlch | 110 → 109 | 255,462 → 255,461 | 664 → 448 ms (−33%) |
| Cad East | 110 → 109 | 257,748 → 257,747 | 745 → 503 ms (−32%) |

**The times are not phone times.** They come from drawing on a computer's processor, which works very differently from an iPhone's graphics chip. They show there is less work to do, and nothing about frame rate. These are still frames, with no motion blur to draw. Measured again on 29 December with the jet moving, the saving was 31 to 36%.

## Tests

| Check | Result |
|---|---|
| Unit tests, including the quality controller against made-up devices | 37 pass |
| Canyon pictures against the original, 30 of them | All match, as closely as `main` does |
| Canyon pilots against the original, 11 flights | Same scores, no drift |
| Mach Loop autopilot at 4 speeds, 28 simulated pilots | Output identical to `main`, line for line |
| Every screen, with real taps and keys | Pass |
| Settings, saved scores, light and graphics memory over 4 trips between the runs | Pass |
| A whole loop in the real game loop with a simulated phone clock | Holds 1.28 or sharper through 40 heavy seconds; Low Power Mode keeps 1.6 |

## Result on the iPhone

One complete ranked run of the Mach Loop on Auto, 29 December 2026. The screen is 393 points wide at 3×. The model and iOS version weren't noted.

| | Whole run, 3:15 |
|---|---|
| Time at 1.28× or sharper | 100% |
| Lowest scale | 1.28× |
| Scale changes | 1 |
| Average | 58.8 fps |
| Typical frame, slowest 5% | 17.1 ms, 20.1 ms |

- **The scale target is met.** At 1.28× the phone draws about 2.4 times the pixels it did at 0.82×.
- **Smoothness was judged by eye.** Rob found it no worse than before. The old build wasn't measured, but the screen tops out at 60 fps, so the old build can't have averaged more than about 1 fps better.
- **1.6× doesn't last on this phone.** Flying on after the finish, Auto had tried it and stepped back twice. 1.28× with everything on is where it settles, so there's little to spare for extra detail.
- **No specks** show around the burners or wingtip lights in four screenshots, though the read-out partly covers the burners.
- "Late" read 0%, but it only counts frames over 33.4 ms, so it misses most single dropped frames. The average suggests about 2% were dropped.

## Testing on the iPhone

The target is **1.28× held for a whole Mach Loop run, no less smooth than before**.

1. Note the model, iOS version and battery. Low Power Mode off. Let the phone cool between runs.
2. **Before:** open the build of the commit "Add an optional performance read-out". It has the old renderer with the new meter. Turn on **Stats** on the title and fly a whole ranked run. Close the results card with "Keep flying" and take a screenshot of the summary.
3. **After:** the same with the branch, on **Auto**.
4. Do each three times, taking turns.
5. Then once more on **Quality**, for the cost with nothing given up.

It passes if "1.28× or sharper" is about 100% after the first few seconds, and "slowest 5%" and "late" are no worse than before. Also look for: specks around the burners, trees near Machynlleth changing over, and a stutter when the scale changes.

## With the `ghost` branch

`ghost` is untouched, at `bd25ba9`. A trial merge had no conflicts, and all of its tests and ours passed on the result. Things to know when it's merged for real:

| Where | What to watch |
|---|---|
| `core/loop.js` | Both add steps to the frame. Git puts them in the right order |
| `effects/blur.js` | Only `ghost` changes it. We left it alone on purpose, though it's the next place to save work |
| `index.html`, `ui/title.js` | Both add to the title, in different places. Check small screens in landscape |
| Auto quality | The second jet costs drawing time, so repeat the iPhone test after merging |
| Without motion blur | Auto now drops blur sooner, so the ghost will more often be seen without it |

## Known limits

- Tested on one iPhone, in one run, in portrait. Landscape, longer sessions and other phones are untested.
- A device too slow for 5 fps never steps down, as before.
- Changing scale rebuilds the drawing targets, which may cost a frame.
- Still to come: stepped river banks, a dotted pattern on distant slopes, cones for far-off broadleaves.

## Going back

Each part is its own commit and can be reverted alone. The new settings are saved as `mach-loop/graphics` and `mach-loop/stats`, and older versions ignore them.
