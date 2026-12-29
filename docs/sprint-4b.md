# Sprint 4B: sky and light

29 December 2026. Branch `sprint-4b-sky-and-light`. **Meets every target on Rob's iPhone**, over one full ranked run: 58.6 fps, the same as the control. The control is `main` with Sprint 4A merged, `a0b8974`.

**For the player:** an evening sky with real shape to it, golden light on the fields, and far hills that stand out from the sky.

**Left alone:** flight, scoring, controls, camera, saved scores, the sun's position, trees, buildings, fields and the Canyon Run.

## What changed

All of it is in the Mach Loop only.

| Change | Where |
|---|---|
| Broken cloud, lit on the side facing the sun, over a sky from violet to gold | `weather/valley.ts` |
| Haze in layers: thicker with distance, and thicker low in the valleys | `weather/haze.js` |
| Haze a little darker than the sky, so far hills keep their outline | `weather/valley.ts` |
| Warmer, stronger sun and cooler shade | `missions/mach-loop/index.ts` |
| Soft cloud shadows on the ground, trees, houses and jet | `weather/shade.ts`, `terrain/land.ts` |
| The river reflects the new sky | `terrain/land.ts` |

- The cloud is drawn once at load and read twice for each pixel of sky. The old sky worked its cloud out from scratch for every pixel.
- Cloud shadows are worked out as the land and trees are built, so they cost nothing to draw. **They stay still, and so do the clouds.** They don't line up with the clouds you see.
- The shadows were placed so that the river bend by Machynlleth is in the sun. They never take more than about half of the sunlight.

## Closer to the target?

Measured at the comparison view against `reference/02-simulation.png`. Colour difference is Lab distance, where 0 is a match and about 2 is just visible.

| | Control | Now |
|---|---|---|
| Sky, average of 40 places | 6.6 | 3.9 |
| Nearest pasture | 13.0 | 6.9 |
| Hillside | 6.3 | 1.8 |
| Contrast in the sky (target 21.2) | 12.2 | 22.4 |

These are a few chosen places, not the whole picture. The middle of the river's fields hardly changed, because tree shadows fall there.

## Can you still see the markers?

Contrast between each marker and what's behind it, from 1300 m before it. Higher is clearer, and 1 is invisible.

| | Control | Now |
|---|---|---|
| Average of the 21 in sight | 3.5 | 3.4 |
| Faintest | 2.3 (Llanwrin) | 2.2 (Dinas Mawddwy) |
| Corris, flying into the sun | 6.2 | 3.3 |
| Corris Uchaf, flying into the sun | 2.8 | 2.4 |

The first version washed out the last two, so haze on the ground is now dimmer towards the sun. Corris is still less stark than it was, but close to the average.

## Before and after

| | Before | After |
|---|---|---|
| Machynlleth, the comparison view | ![](sprint-4b/machynlleth-before.jpg) | ![](sprint-4b/machynlleth-after.jpg) |
| The Bwlch | ![](sprint-4b/bwlch-before.jpg) | ![](sprint-4b/bwlch-after.jpg) |
| Cad East | ![](sprint-4b/cad-east-before.jpg) | ![](sprint-4b/cad-east-after.jpg) |
| Into the sun | ![](sprint-4b/sun-before.jpg) | ![](sprint-4b/sun-after.jpg) |
| Away from the sun | ![](sprint-4b/away-before.jpg) | ![](sprint-4b/away-after.jpg) |
| From 700 m up | ![](sprint-4b/high-before.jpg) | ![](sprint-4b/high-after.jpg) |

## Cost

- Triangles and draw calls are the same as before.
- The software renderer takes about 2% longer. **This doesn't predict an iPhone.**
- One more texture, about 3 MB on a phone's graphics chip. The single-file build is still 7.0 MB.
- Shapes settle at the same number as the control after eight flights.

## Tests

| Check | Result |
|---|---|
| Unit tests | 61 pass, 3 of them new |
| Canyon pictures, 30 | All match |
| Canyon flights, 11 | Same scores |
| `loop.mjs`, autopilot and 28 simulated pilots | Output identical to the control |
| Ghost and every screen | Output identical to the control |
| Graphics settings | Pass, and now checks that each course keeps its own air |
| The canyon after visiting the Mach Loop | No different from how the control does it |
| The single file, opened offline | Loads and flies, no errors |

New check: `markers.mjs`, for how clearly each marker stands out.

## On the iPhone

Full ranked Mach Loop runs on Auto, one of each, flown by Rob on 29 December. Both finished with speed at 1.15×.

| | Target | Sprint 4B | Control (4A), same day |
|---|---|---|---|
| Time | | 3:22 | 3:23 |
| Average | 57 fps or more | 58.6 | 58.6 |
| By the minute | | 58.2, 58.9, 58.5 | 58.1, 58.3, 59.0 |
| Slowest 5% of frames | 23 ms or less | 21.1 ms | 21.1 ms |
| Frames over 33.4 ms | 0.5% or less | 0.1% | 0.2% |
| At 1.28× or sharper | 95% or more | 98.6% | 100% |
| Step-downs during the run | | 0 | 0 |

The missing 1.4% is the start: it began at 1.02× and had every effect back at 1.28× by 0:05.

**Corris:** Rob finds the marker borderline for being washed out by the sun, and chose to keep the light as it is, because it's a highlight near the end of the run. If it needs help later, change the marker, not the light.

## Not tested

- Bands or crawling in the sky on a real screen. A trace of grain is there to prevent bands.
- How dark the cloud shadows look outdoors, or with the screen turned down.

## Going back

Revert the pull request. Nothing saved has changed.
