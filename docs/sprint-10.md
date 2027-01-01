# Sprint 10: ready before the flight

31 December 2026. Branch `sprint-10-tidy-up`. **Meets every target on Rob's iPhone**, over two full ranked runs, and **merged** on 1 January 2027 as pull request #15. The control is `main` with Sprint 9 merged, `9758dc3`.

**For the player:** the picture is at full sharpness from the first moment of a flight, and the first look at the ghost, the marker squares or the cockpit can't cause a hitch.

**Left alone:** flight, scoring, controls, camera, saved scores, the results, and how everything looks at full quality.

## Why Auto started low

**It was judging the title and results screens, then taking the answer into the flight.** Those screens put frosted glass over a moving scene, so they can be slow when the flight isn't. Auto lowered the sharpness there, and a flight began wherever that had ended up. It then took 2 to 10 seconds to climb back.

Made slow on purpose, a title does to `main` exactly what Rob's phone showed: take-off at 1.02×, then 1.28× without blur two seconds later.

There was a second fault, not seen on Rob's phone. If nothing Auto did helped a slow title, it settled for the title's frame rate, and then put up with the same slowness in flight.

**Now** Auto keeps the flight's own level while the title or the results are up, and puts it back for take-off, behind the fade. It still draws less on those screens if they need it. In flight its rules are the same as before.

- If a flight itself ran slow, the next one starts from the level that flight ended at, as before.
- It remembers Low Power Mode, which holds every screen to 30 frames a second.
- **The cost:** a phone too slow for the flight used to find that out on the title. Now its first flight may be rough for about three seconds, on the way to the start line.

**Both screens turned out to be slow on the iPhone.** The summary now says so when it happens, with the frame rate when Auto first gave way, and how far down it took the scale. From Rob's two runs:

```
Before this, on the title: 1.28× > 1.28×  41 fps
Before this, on the results: 1.28× > 1.02×  51 fps
```

In the first, only motion blur was turned off, so the scale reads the same twice. The line could say that better.

## What wasn't ready

A phone stops for a moment to prepare a shader the first time something is drawn with it. Rob's second Sprint 9 run had one, and the check that should have caught it only looked at scenery, from the autopilot.

| First seen in flight on `main` | Shaders |
|---|---|
| The marker squares, on taking the stick | 1 |
| The ghost | 2 |
| Switching to the cockpit | 3, or up to 8 on the first flight |
| A crash | 1 |

The game now draws one of everything that's hidden, behind the loading screen (`core/prepare.js`). It does the same behind the fade when you change course, because the other course has its own light and air.

**A few are left, in the Canyon Run only:** two to four small shadow shaders for its scenery, the same as on `main`. Preparing them early changed the canyon's first two pictures by up to 21 levels in 255 round the exhaust. Nobody would see it, but the canyon is meant to stay the same pixel for pixel, so they're left alone.

## Tests

| Check | Result |
|---|---|
| Unit tests | 139 pass, 6 of them new |
| A whole ranked run with a ghost, then every camera | No shader prepared. `main` prepares 6 |
| `graphics.mjs`, now with the squares, ghost, cockpit and a crash, on both courses, in either order | Pass, apart from the canyon's shadow shaders. It fails on `main` |
| Auto in the real loop, with the title made slow | Takes off at 1.28×. `main` takes off at 1.02× |
| Auto in the real loop, with everything made slow | Still steps down, within three seconds |
| `results`, `session`, `ghost`, `loop`, `run`, `messages`, `survey`, `weight` | Output identical to the control |
| Canyon pictures, 30 | Identical results to the control |
| Pictures at three places round the loop | Identical |
| Marker contrast | Identical, but for one pixel at one marker, as before |
| The single file, opened offline | Loads and flies, no errors |

## On the iPhone

Two full ranked Mach Loop runs on Auto, sent by Rob on 1 January 2027. The ghost appeared in the second.

| | Target | First run | Second run, with the ghost |
|---|---|---|---|
| Time, with the way in | | 3:22 | 3:22 |
| Speed setting at the end | | 1.15× | 1.15× |
| Average | 57 fps or more | 59.5 | 59.4 |
| By the minute | | 59.9, 59.7, 58.9 | 59.8, 58.8, 59.3 |
| Slowest 5% of frames | 23 ms or less | 18.1 ms | 18.1 ms |
| Frames over 33.4 ms | 0.5% or less | 1 frame | 0.1%, which was 8 frames |
| At 1.28× or sharper | 95% or more | 100% | 100% |
| Changes of sharpness during the run | | 0 | 0 |
| Shaders prepared in flight | none | none | none |
| 99% and 99.9% of frames within | | 22.1 and 30.1 ms | 24.1 and 32.1 ms |
| Longest frame | | 37 ms | 65 ms |
| Most time building ahead in one frame | | 3 ms | 2 ms |

**One frame isn't explained.** The second run had a single frame of 65 ms, 390 m before Minllyn. It's the longest in any run since long frames were first listed, where the most before was 43 ms. The game's own code took 3 ms of it, with nothing spent building ahead and no shader prepared, so the wait was somewhere else. One frame isn't enough to say where. If it comes back in the same place, it's worth looking into.

## Not tested

- How much longer the loading screen lasts on a phone. It's one more frame, with about a dozen more shaders to prepare.
- Memory on a phone. The cockpit's eight textures and its shapes are now loaded from the start. On `main` they load the first time you see the cockpit, which includes the demo, and then stay.

## Going back

Revert the pull request. Nothing saved has changed.
