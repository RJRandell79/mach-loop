# Finding stutters

30 December 2026. Branch `stutter`. **Meets every target on Rob's iPhone, and merged** on 31 December as pull request #12, `396eca4`. The control is `main` with Sprint 8 merged, `d500e63`.

**For the player:** nothing to see. It's groundwork: a run summary that shows the rare long frames an average hides, and tree building that a slow or hot phone can keep up with.

**Left alone:** everything you see, flight, scoring, controls, camera and saved scores. Every tree and hedge stands exactly where it did.

## On the iPhone

**There are no real stutters to fix, and building ahead isn't what makes the odd frame late.** A full ranked Mach Loop run on Auto, flown by Rob on 31 December from a cool phone.

| | Target | This build, finishing at 1.2× | Sprint 8, finishing at 1.1× |
|---|---|---|---|
| Time | | 3:14 | 3:31 |
| Average | 57 fps or more | 58.7 | 59.3 |
| By the minute | | 58.9, 58.4, 58.8 | 59.5, 59.5, 58.8, 59.5 |
| Slowest 5% of frames | 23 ms or less | 21.1 ms | 19.1 ms |
| Frames over 33.4 ms | 0.5% or less | 0%, which was one frame | 0.1% |
| At 1.28× or sharper | 95% or more | 100% | 100% |
| 99% and 99.9% of frames within | | 25.1 and 30.1 ms | not measured |
| Longest frame | | 34 ms | not measured |
| Most time building ahead in one frame | | 2 ms | not measured |

- The longest frame of about 11,400 took 34 ms, which is one missed screen refresh.
- Its three slowest frames had 3 or 4 ms of script, and 0 or 1 ms of that was building. So the rest was the graphics chip or the phone.
- No shader was prepared in flight.
- It was the faster run and wasn't flown beside Sprint 8, so the small differences between the two don't say which build is quicker.
- This can't say whether the tree change helped, because Sprint 8 didn't measure building.

**Heat.** Rob noticed the phone had warmed up a bit by the end. It didn't slow this run down, but one run doesn't show what several in a row would do. The game also draws the whole scene 60 times a second when it's paused, though nothing is moving, and that warms the phone for nothing.

## What the summary now shows

Turn on Stats on the title, then finish or pause a run. These lines are new:

```
99% within 24.1 ms, 99.9% within 35.0 ms
Worst 52 ms   over 33: 12, 50: 1, 100: 0
Building ahead: 99.9% within 3.0 ms, most 9.0 ms
Stutters      script  building
2:10   52 ms      9       7   1.2 km to Corris Corner
```

The numbers above are made up to show the layout.

- **99% and 99.9%.** A run has about 14,000 frames, so these leave out the worst 140 and the worst 14.
- **Worst**, and how many frames took longer than 33, 50 and 100 ms.
- **Building ahead** is the time spent each frame on ground, trees and houses that are coming up.
- **Stutters** are the three worst, with the time in the run, how long the frame took, how much of that was script, how much of the script was building, and where the jet was. Slow frames within two seconds of each other count as one.
- If any shader is prepared in flight, an extra line says how many. There should never be any.

**How to read it.** A long frame with a high "building" number is the fault of building ahead. A high "script" number with little building is something else in the script. If both are low, it was the graphics chip or the phone itself. An iPhone's browser won't say how long the graphics chip takes, and it rounds times to about a millisecond.

The jump to the start of a flight builds everything there at once, behind a fade. It isn't counted.

## Tree building

Trees were built one 200 m patch per frame, however dense the patch or slow the phone. Now they're built in small steps, most urgent first, in what's left of 1 ms after the ground and houses. That grows to as much as 5 ms as a patch gets close to being needed.

Through the forest, with the processor slowed six times to stand in for a slow phone:

| Out of 3,000 frames at 1.0×, or 1,500 at 2.0× | Control | Now |
|---|---|---|
| Over 4 ms on trees, at 1.0× | 160 | 16 |
| Over 4 ms on trees, at 2.0× | 143 | 35 |
| Over 8 ms on all building, at 1.0× | 23 | 9 |
| Over 8 ms on all building, at 2.0× | 37 | 11 |

- **At full speed here it makes no measurable difference.** Building a patch never took more than about 0.9 ms. The occasional pauses of 10 to 20 ms seen in single flights turn up in both versions, and in different places each time.
- **Trees are never late in the chase camera.** They fade in between 1,500 m and 1,200 m. The nearest any patch came unbuilt was 1,500 m at 2.0×, and 1,370 m with the processor slowed as well.
- Whether this helps Rob's iPhone isn't known. Its Sprint 7 run logged one 9 ms script spike, and the new summary is there to say what that was.

## What was wrong before

Two things said while planning this were wrong, and measuring properly showed it:

- "A dense patch took up to 15 ms." Those pauses were noise in the test, not tree building.
- "At 2.0× a few trees may pop in at 930 m." That was the demo switching to its fly-by camera, not trees being late.

A first try at this gave trees a flat 1 ms. On a slow processor at 2.0× they fell behind and would have popped in at about 900 m, which is why the limit now loosens.

## Tests

| Check | Result |
|---|---|
| Unit tests | 83 pass, 5 of them new |
| Every tree and hedge piece at 23 places round the loop | Identical to the control |
| Building in thousands of tiny steps, or being called away part-way | Same trees, nothing left behind |
| `loop.mjs`, canyon pictures and flights, ghost, every screen | Output identical to the control |
| Pictures at three places on the loop | Identical at two. No visible difference at the third |
| Marker contrast | Identical, but for one pixel at one marker |
| Weight round the loop | Identical |
| Graphics settings, shaders ready before the flight | Pass |
| Five laps at 2.0× | Shapes, textures and memory as steady as the control's |
| A clock rounded to whole milliseconds, like Safari's | Trees still arrive in time |
| The single file, opened offline | Loads and flies, no errors |

## Not tested

- Several runs in a row on a phone, to see what heat does.
- 2.0× on a phone.
- Whether the summary fits other phones' screens. It fits 393 × 739 and 740 × 360.

## Next

Nothing more on building ahead. Predicting the route, uploading things early or moving work to another thread would all speed up something that takes 2 ms at most. Look at it again if the summary ever shows a long frame with a high "building" number.

Drawing far less often while paused would be a small, safe way to keep the phone cooler. It's part of Sprint 9. The heat check is on the [status page](Status.md).

One small oddity to fix: "99.9% within 2.1 ms, most 2.0 ms". The first number is rounded to a tenth, so it can come out above the longest time there was.

## Going back

Revert the pull request. Nothing saved has changed.
