# The Mach Loop run: design

28 December 2026. Stage 2. **Built.** The flying was agreed the same day; the rest are my calls, marked for change after a first flight.

## What you play

In along the River Dyfi, near its estuary, then once round the real Mach Loop in the direction jets usually fly it: up the Dyfi valley past Machynlleth and Cemmaes to Dinas Mawddwy, left over the Bwlch, left again down the Cad pass to Tal-y-llyn, hard left at Corris Corner, and out through Corris. About 45 km. The canyon stays exactly as it is, and the title screen lets you pick either.

## Agreed

- You can fly anywhere. Nothing steers you off the hills.
- Climbing and hard turns cost speed. Diving gives it back.
- Hitting the ground ends the run.
- The stick stays forgiving: let go and the jet levels itself. No stalls, fuel or weight.

## My calls

- **Route:** a start line and 22 markers along the valleys, never more than 2.7 km apart. Each is a square 120 m each way, centred on 250 ft, and can be seen from the one before. Fly through to score. Missing one loses its points but doesn't end the run. (First version: 11 wide markers. Doubled and made square after the first flights, because hills hid five of them. Cut from 152 m to 120 m once Rob had flown through all 22.)
- **Points:** same system as the canyon. "Low" is under 250 ft above the ground, which is the usual limit for jets in Wales. Lower still pays more.
- **Crashing:** the run stops there and isn't put on the leaderboard.
- **Skimming:** a shallow brush with flat ground lifts you off instead of ending the run.
- **Edges of the map:** you're warned, then turned round.
- **Look:** the same low sun as the canyon, over autumn hills.

## The land

British National Grid, 250–300 km east and 290–330 km north. In the game x is metres east and z metres south of a fixed point.

| Layer | Source | Kept as |
|---|---|---|
| Height | OS Terrain 50 | 1,000 × 800 heights, 50 m apart |
| Lakes, tidal water, rivers, woods, main roads | OS VectorMap District | Distance maps, one value every 20 m |
| Buildings | OS VectorMap District | Position, size and direction |

Between the 50 m heights the ground is a smooth curve, with invented crags a few metres high on steep slopes only. The hills, lakes and valley floors are where they really are. Small rocks, fields and single trees are not. (That was true when this was written. Since then the hedges, trees, fields and buildings along the valleys have come from a laser survey, and the roads from the map. [Status](../../Status.md) has the latest.)

The ground is drawn in squares that halve in size as you get closer, blending between sizes so nothing pops. What you see is what you hit.

## How we'll know it's right

- Heights in the game match the source at known summits.
- The autopilot flies the whole route at every speed without touching the ground.
- Simulated pilots can finish, and can crash.
- No more shapes or drawing calls per frame than the canyon.
- The canyon still matches the original exactly.
