# Sprint 2: river and ground

29 December 2026. Branch `sprint-2-river-and-ground`. **Not yet tested on an iPhone.**

**For the player:** the river looks like water, and the ground has something to look at when you're low.

**Left alone:** flight, scoring, heights, map data, saved scores and the Canyon Run. Trees, hedges, walls, buildings and sky are for later.

## What changed

| Change | Where |
|---|---|
| Ripples, sparks of low sun, shallows, and bluer water far away | `terrain/land.ts` |
| Banks follow a smooth curve, with shingle in places and a dark wet edge | `terrain/land.ts` |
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

## Did the river move?

Seen from straight above, at four places on the Dyfi between the estuary and Cemmaes:

- Half of the bank moved less than 2 m, and 95% less than 5 m.
- The area of water changed by between −3% and +7%. Narrow stretches change most.

## A decision: which river?

Near Machynlleth, the river is wider than the map says. Any ground below about 0.3 m is also drawn as water, and heights come from points 50 m apart, so low ground beside the river floods in lumps. In the comparison view that adds about 60% to the mapped river. This sprint keeps it that way.

| A: as now | B: only the mapped river |
|---|---|
| ![](sprint-2/machynlleth-after.jpg) | ![](sprint-2/machynlleth-mapped-river.jpg) |

B is truer to the map and has cleaner banks. A is closer to the concept image. B is a one-line change here, and `isWater` in `geography/region.ts` has to match it, so that spray and trees agree with what's drawn.

## Cost

| | Still | Moving |
|---|---|---|
| Machynlleth | −9% | −9% |
| The Bwlch | −7% | −8% |
| Cad East | −11% | −11% |

These are times on a software renderer, median of three. **They don't predict an iPhone.** Texture reads and arithmetic cost different amounts there, and this sprint swaps one for the other.

On `main`, Rob's phone gave up motion blur twice in one flight to hold 1.28×, so there is little to spare.

## Tests

| Check | Result |
|---|---|
| Unit tests | 44 pass |
| Canyon pictures, 30 | All match |
| Canyon flights, 11 | Same scores |
| Mach Loop autopilot and 28 simulated pilots | Output identical |
| Ghost, every screen, graphics settings | Pass |
| Blur against the old way, in three cameras, with the ghost on screen | Identical |

## Testing on the iPhone

1. Fly a full ranked run on Auto with **Stats** on, and take a screenshot of the summary.
2. Look at whether the river shimmers, and whether the grass changes visibly as you get closer.
3. Open the cost test from `node tests/phone/build.mjs`, tap Start, and take a screenshot of the table.

It passes at close to 100% of the time at 1.28× or sharper, and about 58 fps.
