# Sprint 2: river and ground

29 December 2026. Branch `sprint-2-river-and-ground`. **Passed a full run on Rob's iPhone**, in the version just before the river was cut back to the map.

**For the player:** the river looks like water, and the ground has something to look at when you're low.

**Left alone:** flight, scoring, heights, the map files, saved scores and the Canyon Run. Trees, hedges, walls, buildings and sky are for later.

## What changed

| Change | Where |
|---|---|
| Ripples, sparks of low sun, shallows, and bluer water far away | `terrain/land.ts` |
| Banks follow a smooth curve, with shingle in places and a dark wet edge | `terrain/land.ts` |
| The river is only where the map says, for drawing, spray, trees and the cockpit map | `terrain/land.ts`, `geography/region.ts` |
| Finer, sunlit grass within a few hundred metres | `terrain/land.ts` |
| No more rows of dots on distant slopes: the small soil patch now gives way to a larger one | `terrain/land.ts` |
| Softer edges on far woods, water and fields | `terrain/land.ts` |
| Fields drawn once at load instead of worked out for every pixel | `terrain/textures.js` |
| Motion blur skips a check away from the jet. Same picture, bit for bit | `effects/blur.js` |

The fields were always made up, because no open map shows them. They now repeat every 4 km, so most boundaries have moved.

## Before and after

| | Before (`main`) | After |
|---|---|---|
| Machynlleth | ![](sprint-2/machynlleth-before.jpg) | ![](sprint-2/machynlleth-after.jpg) |
| Low pass, 32 m up | ![](sprint-2/low-pass-before.jpg) | ![](sprint-2/low-pass-after.jpg) |
| The Bwlch | ![](sprint-2/bwlch-before.jpg) | ![](sprint-2/bwlch-after.jpg) |
| Cad East | ![](sprint-2/cad-east-before.jpg) | ![](sprint-2/cad-east-after.jpg) |

## Which river?

Before this sprint, any ground below about 0.3 m was drawn as water as well as the mapped river. Heights come from points 50 m apart, so low ground flooded in lumps. In the comparison view, that added about 60% to the river.

Rob chose the mapped river on 29 December. It's narrower than in the concept image, but it's where the river really is.

| Low ground flooded | Mapped river, now used |
|---|---|
| ![](sprint-2/machynlleth-low-ground-flooded.jpg) | ![](sprint-2/machynlleth-after.jpg) |

- **Drawn against the map:** checked every 4 m at five places on the Dyfi. Apart from two points, every difference is within 6 m of a bank.
- **Beyond the mapped area**, ground at sea level still counts as sea. Checked every 50 m along the edges, the two agree at 302 of the 319 places where either has water. The nearest edge is about 8.5 km from the start.

## On the iPhone

A full ranked run on Auto, with the ghost flying:

| | Sprint 1, no ghost | Sprint 2 |
|---|---|---|
| Average | 58.8 fps | 58.4 fps |
| Slowest 5% of frames | 20.1 ms | 22.1 ms |
| Late frames | 0% | 0.1% |
| At 1.28× or sharper | 100% | 100% |

The cost test, 393×739 at 1.28×, in ms per frame:

| | Machynlleth | The Bwlch | Cad East |
|---|---|---|---|
| Everything | 5.2 | 5.5 | 4.8 |
| Varied between repeats by | 1.5 | 2.7 | 2.3 |
| Saved without the land | 1.7 | 2.1 | 1.7 |
| Saved without smooth edges | 1.9 | 2.7 | 2.4 |
| Saved without shadows | 1.6 | 1.9 | 1.6 |
| Saved without trees | 1.1 | 1.3 | 0.9 |
| Saved without motion blur | 0.3 | 1.5 | 1.0 |
| Added by the old motion blur | 0.8 | 0.7 | 0.2 |

- A frame has 16.7 ms, and these take about 5. In short bursts, drawing isn't what holds the phone back.
- Most of the savings are no bigger than the variation, so don't rank them.
- Something else makes Auto step down now and then. It could be heat, a slowed-down chip, new ground and trees loading, or the frosted panels. None of these has been tested.
- On a computer, a whole loop had script spikes (over four times the usual) in 0.4% of frames, and the longest was 12 ms. That's too rare to explain it alone.

On a software renderer, this version takes between 11% less and 2% more time than `main`, median of three. Runs of the same version varied by as much as 30%, and **these times don't predict an iPhone**.

## Tests

| Check | Result |
|---|---|
| Unit tests | 45 pass |
| Canyon pictures, 30 | All match |
| Canyon flights, 11 | Same scores |
| Mach Loop autopilot and 28 simulated pilots | Output identical |
| Ghost, every screen, graphics settings | Pass |
| Blur against the old way, in three cameras, with the ghost on screen | Identical |

## Not tested

- The mapped river on a phone. The change is a few lines in the shader, so it should cost the same.
- Landscape, and sessions longer than one run.
- Any other phone.
