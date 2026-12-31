# Sprint 9: results that show where to improve

31 December 2026. Branch `sprint-9-results`. **Not yet flown on a phone, and not merged.** The control is `main` at `08cdd8a`.

**For the player:** after a ranked run round the Mach Loop, the results say which stretch cost the most against your best run, in points and in seconds. The phone also has far less to draw while the game is paused.

**Left alone:** flight, scoring, controls, camera, saved scores, everything drawn in flight, and the Canyon Run with its results card.

**Left out:** practising from a marker, replays, a map, online scores and new scenery.

## The results card

| Portrait | A marker missed | A crash | First run |
|---|---|---|---|
| ![](sprint-9/best.jpg) | ![](sprint-9/missed.jpg) | ![](sprint-9/crash.jpg) | ![](sprint-9/first.jpg) |

![](sprint-9/landscape.jpg)

The card has two views, with a switch between them. **What for** is the list there has always been. **Where** opens first when there's a best run to compare with:

- One sentence: the stretch with the most to win back.
- A strip of 22 bars, one for each stretch in the order they're flown. Up is gained, down is lost.
- The three worst stretches and the best one, each with its points and seconds.
- The difference in the scores, and what makes it up: the stretches, the full loop if that changed, and the finish bonuses for time and no blackouts. They always add up exactly.

| Case | What it shows |
|---|---|
| First run | The usual list, and that this run is now the one to beat |
| New best | The comparison with the best it replaced |
| Crash | The comparison up to the last marker passed |
| No callsign | The usual list only |
| Best score set before runs were recorded | The comparison with your best *recorded* run, and it says so |

## How it works

- **Ranking.** A second counts as the 60 points it's worth under the target time. The two figures are always shown separately.
- **The sums** are in `scoring/stretches.ts`, which knows nothing of the screen or the place.
- **Times for the best run** come from its saved path: `crossings` in the course finds where it crossed each marker's line, by the same rules that count markers in flight. On two runs saved by `main`, all 22 came within 0.02 s of the real times.
- **The recording stops up to a sixth of a second before the finish.** The brief said to use the end of the path. Carrying on at the same speed to the line is closer, so it does that.
- **A marker that was cut past** has no time of its own, so its stretch is joined to the next one, points and all.
- **The full loop's 3,000 points** are taken out of the last stretch and put on a line that names the marker where nothing was scored.

### What's saved

One optional field, `missed`, on the Mach Loop's saved best run: which markers scored nothing. `VERSION` is still 1, storage names are the same, and `main` ignores the field, so going back is safe.

**A guess, for older runs:** they don't have that field. If their last stretch earned 3,000 or more, it's taken to include the full loop. No stretch earns that much by itself, but it's still a guess, and it can't say which marker was missed.

## Pausing

While paused, the scene is drawn 10 times a second instead of 60. It goes back to the full rate while the camera is being turned, and for a second after a pause, a touch, a key, a resize or a change of camera, because the camera takes about that long to settle. The decision is in `core/pace.ts`.

Frames either side of a rest aren't counted, so resuming can't look like a stutter or make Auto lower the sharpness. The read-out keeps its last flying figures while paused, so it doesn't say "10 fps".

Tried in the real loop, using a throwaway build and a stand-in for the drawing:

| Frames drawn each second | Control | Now |
|---|---|---|
| Title, demo and flying | 60 | 60 |
| Paused | 60 | 10 |
| Turning the camera while paused | 60 | 60 |
| Just after a resize or a change of camera | 60 | 60 |

After pausing and resuming four times, the summary said the longest frame was 17 ms and none were over 33 ms.

## The display fix

The run summary could say "99.9% within 2.1 ms, most 2.0 ms". It can no longer say more than the longest time it has seen.

## Tests

| Check | Result |
|---|---|
| Unit tests | 117 pass, 34 of them new |
| The brief's two runs: 1,306 from stretches, 5,820 from bonuses, 7,126 in all | Exact |
| 2,000 made-up pairs of runs, with missed and cut markers, blackouts, and over the target time | Every one adds up |
| Runs saved by `main` | Load, and compare correctly |
| `results.mjs`, new: the card after real flights, in every case above | Pass. Fits 393 × 739 and 740 × 360, and buttons are at least 44 px tall |
| `session.mjs`, with the Mach Loop's card added | Pass. Everything else prints what the control does |
| `loop`, `run`, `pictures`, `ghost`, `graphics`, `messages`, `survey`, `weight` | Output identical to the control |
| Pictures at three places round the loop | Identical |
| Marker contrast | Identical, but for one pixel at one marker |
| The Canyon Run's card, in three sizes | Same. The blur behind it varies by 2 levels in 255 at most, as the control's does from one run to the next |
| The single file, opened offline | Loads and flies, no errors |

These draw without a graphics chip, so their timings say nothing about a phone.

## Not tested

- **Anything on an iPhone:** the four targets, whether the card reads at a glance, and whether pausing really keeps the phone cooler.
- Whether a phone's graphics chip takes a moment to speed up again after a pause. Auto ignores the first 0.75 seconds in case it does.
- The card on phones smaller than Rob's. At 375 × 600 the longest cards scroll, with the buttons held in view.

## Going back

Revert the pull request. Saved runs and scores still work.
