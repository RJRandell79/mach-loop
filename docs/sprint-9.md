# Sprint 9: results that show where to improve

31 December 2026. Branch `sprint-9-results`. **Meets every target on Rob's iPhone**, over two full ranked runs, and **merged** on 31 December as pull request #14. The control is `main` at `08cdd8a`.

**For the player:** after a ranked run round the Mach Loop, the results say which stretch cost the most against your best run, in points and in seconds. The phone also has far less to draw while the game is paused.

**Left alone:** flight, scoring, controls, camera, saved scores, everything drawn in flight, and the Canyon Run with its results card.

**Left out:** practising from a marker, replays, a map, online scores and new scenery.

## The results card

| Portrait | A marker missed | A crash | A crash before the first marker |
|---|---|---|---|
| ![](sprint-9/best.jpg) | ![](sprint-9/missed.jpg) | ![](sprint-9/crash.jpg) | ![](sprint-9/early.jpg) |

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
| Crash before the first marker | The usual list, and that no stretch was finished to compare |
| Best score set before runs were recorded | The comparison with your best *recorded* run, and it says so. If there's no recorded run yet, it says that |

## How it works

- **Ranking** goes by what a stretch really cost in points. [Which stretch comes first](#which-stretch-comes-first) has the rules. Points and seconds are always shown separately.
- **Nothing is rounded until it's shown.** Overall time is the difference between the two runs' times at the finish, or at the last marker before a crash. It isn't added up from the stretches, and nor are the overall points. The one exception is older than this sprint: a saved best run keeps its running totals in whole points, so a stretch can be out by a point at most, and that can't build up.
- **The sums** are in `scoring/stretches.ts`, which knows nothing of the screen or the place.
- **Times for the best run** come from its saved path: `crossings` in the course finds where it crossed each marker's line, by the same rules that count markers in flight. On two runs saved by `main`, all 22 came within 0.02 s of the real times.
- **The recording stops up to a sixth of a second before the finish.** The brief said to use the end of the path. Carrying on at the same speed to the line is closer, so it does that.
- **A marker that was cut past** has no time of its own, so its stretch is joined to the next one, points and all.
- **The full loop's 3,000 points** are taken out of the last stretch and put on a line that names the marker where nothing was scored.

### Which stretch comes first

| What was lost | How it counts |
|---|---|
| Points | As they are |
| Time, when both runs beat the target | 60 points a second, which is what the game pays |
| Time, when neither run did | Nothing, because it paid nothing. It only settles ties. The seconds are still shown |
| Time, when only one run did | The whole time bonus, 3,000 and up, shared out among the seconds that decided it |
| The full loop | 3,000, charged to the marker where nothing was scored, or shared if there were several |
| The bonus for no blackouts | 1,500, charged to the stretch where the blackout began |

Rob agreed on 31 December that time counts for nothing when both runs are over the target.

After a crash there are no bonuses, so none are charged. A second then counts as 60 points if the run was on course to beat the target, or if the best run did.

A stretch is level if neither its points nor its seconds would show a difference. Time under 0.05 s doesn't affect the order, because it's hardly more than the error in timing a crossing. A stretch that lost a bonus gets a full bar, and the other bars keep their own scale, or they'd be too small to see.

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

**Long freezes were cut short too.** The game never moves on by more than a quarter of a second at once, and the read-out used that figure, so a freeze of any length read as 250 ms. The percentages stopped at 250 ms as well. Both now give the real time, and so do the average and the length of the flight. A page frozen on purpose for 1.5 seconds read 250 ms before and 1,483 ms now. Rob's earlier results aren't affected, as his longest frame was 34 ms. Flight still moves on by the same small step.

## On the iPhone

Two full ranked Mach Loop runs on Auto, flown by Rob on 31 December and sent at 12:37.

| | Target | First run | Second run |
|---|---|---|---|
| Time, with the way in | | 3:15 | 3:06 |
| Speed setting at the end | | 1.2× | 1.25× |
| Average | 57 fps or more | 59.5 | 59.3 |
| By the minute | | 59.8, 59.8, 58.9 | 59.3, 59.1, 59.5 |
| Slowest 5% of frames | 23 ms or less | 18.1 ms | 19.1 ms |
| Frames over 33.4 ms | 0.5% or less | 2 frames | 0.1%, which was 9 frames |
| At 1.28× or sharper | 95% or more | 98.6% | 96.0% |
| Began at | | 1.02× | 0.82× |
| Falls in sharpness during the run | | 0 | 0 |
| 99% and 99.9% of frames within | | 23.1 and 30.1 ms | 24.1 and 32.1 ms |
| Longest frame | | 36 ms | 43 ms |
| Most time building ahead in one frame | | 3 ms | 3 ms |

- **The start is what cost sharpness.** Both runs began below 1.28× and climbed back, in 2 and 7 seconds. `main` has always done this, and nobody knows why yet. The second run was only a point above the target because of it.
- **One shader was prepared in flight in the second run.** There should never be any. It's almost certainly the ghost, which only appears once there's a best run to race: here it needs two shaders the first time it's drawn, and `main` does the same. The summary doesn't say which frame it was.
- The second run was as quick at the end as at the start, so heat hadn't slowed it. The heat check needs a third run.

**The card did its job.** After the second run, Rob could name the stretch with the most to win back, Minffordd to Corris Corner, without being told how to read it.

## Changed after the first build

Rob asked for four checks on 31 December, and all four turned up something:

| What was wrong | Example |
|---|---|
| Seconds were rounded on every stretch, then added up | 0.06 s lost on each of 22 stretches read as 2.2 s, not 1.3 s |
| Stutters stopped at 250 ms | See above |
| The advice left out lost bonuses, and always counted a second as 60 points | A missed marker that cost 3,400 points came second to a stretch that cost 600 |
| Crashing before the first marker said there was no run to beat, when there was | |

## Tests

| Check | Result |
|---|---|
| Unit tests | 133 pass, 50 of them new |
| The brief's two runs: 1,306 from stretches, 5,820 from bonuses, 7,126 in all | Exact |
| 2,000 made-up pairs of runs, with missed and cut markers, blackouts, and over the target time | Every one adds up |
| Runs saved by `main` | Load, and compare correctly |
| `results.mjs`, new: the card after real flights, in every case above | Pass. Fits 393 × 739 and 740 × 360, and buttons are at least 44 px tall |
| `session.mjs`, with the Mach Loop's card added | Pass. Everything else prints what the control does |
| `loop`, `run`, `pictures`, `ghost`, `graphics`, `messages`, `survey`, `weight` | Output identical to the control |
| Pictures at three places round the loop | Identical |
| Marker contrast | Identical, but for one pixel at two markers |
| The Canyon Run's card, in three sizes | Same. The blur behind it varies by 2 levels in 255 at most, as the control's does from one run to the next |
| The single file, opened offline | Loads and flies, no errors |

These draw without a graphics chip, so their timings say nothing about a phone.

## Not tested

- Whether pausing really keeps the phone cooler.
- Whether a phone's graphics chip takes a moment to speed up again after a pause. Auto ignores the first 0.75 seconds in case it does.
- The card on phones smaller than Rob's. At 375 × 600 the longest cards scroll, with the buttons held in view.

## Going back

Revert the pull request. Saved runs and scores still work.
