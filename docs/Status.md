# Where things stand

1 January 2027. `main` has everything up to pull request #14, [Sprint 9](sprint-9.md), the results screen. **[Sprint 10](sprint-10.md), a small tidy-up, has met every target on Rob's iPhone and is waiting for his go-ahead** to merge.

Start here, then read the notes for the latest sprint. Update this page whenever a sprint is merged.

## The game

Two courses, both in an F-15, in one build: the **Canyon Run**, which still plays and looks exactly as the original did, and the **Mach Loop**, free flight over real mid-Wales with 22 markers and a target of 3:30. "Mach Loop" is a working title. The single-file build is 8.5 MB.

## Sprints

| Sprint                 | What it did                                                                | Pull request | Merged as |
| ---------------------- | -------------------------------------------------------------------------- | ------------ | --------- |
| [1](sprint-1.md)       | Sharper picture on a phone, quality that recovers, light for the Mach Loop | #1           | `9f83914` |
| Ghost                  | Race your best run                                                         | #2           | `8daebd3` |
| [2](sprint-2.md)       | River and ground, cheaper motion blur                                      | #3           | `642ae41` |
| [3](sprint-3.md)       | Trees and hedges                                                           | #4           | `8670b16` |
| [4A](sprint-4a.md)     | Real hedges, trees and fields round Machynlleth, photographic ground       | #5           | `a0b8974` |
| [4B](sprint-4b.md)     | Sky and light                                                              | #6           | `bc61069` |
| [5](sprint-5.md)       | Real hedges and fields round the rest of the loop                          | #7           | `c101611` |
| [6](sprint-6.md)       | Real houses, better trees                                                  | #8           | `342ddf2` |
| [7](sprint-7.md)       | The A470, A487 and A489, and every smaller road                            | #9           | `21fbdaa` |
| [8](sprint-8.md)       | The A487 viaduct and the old stone bridge at Machynlleth                   | #11          | `d500e63` |
| [Stutters](stutter.md) | A run summary that shows rare long frames, and steadier tree building      | #12          | `396eca4` |
| [9](sprint-9.md)       | Results that show where to improve, and less drawing while paused          | #14          | `9758dc3` |

## On Rob's iPhone

Targets for a full ranked Mach Loop run on Auto, flown beside the last version on the same day at a similar speed. Runs differ by about 1.5 fps.

|                      | Target         | Sprint 10, first run, 1.15× | Sprint 10, second run, 1.15× | Sprint 9, second run, 1.25× | Sprint 6, finishing at 2.0× |
| -------------------- | -------------- | --------------------------- | ---------------------------- | --------------------------- | --------------------------- |
| Average              | 57 fps or more | 59.5                        | 59.4                         | 59.3                        | 59.2                        |
| Slowest 5% of frames | 23 ms or less  | 18.1 ms                     | 18.1 ms                      | 19.1 ms                     | 19.1 ms                     |
| Frames over 33.4 ms  | 0.5% or less   | 1 frame                     | 0.1%                         | 0.1%                        | 0.1%                        |
| At 1.28× or sharper  | 95% or more    | 100%                        | 100%                         | 96.0%                       | 100%                        |

In #12's run the longest frame was 34 ms, and building the world ahead never took more than 2 ms. So predictive streaming and Web Workers have no case for now.

The heaviest place is the forest near Esgairgeiliog: about 670k triangles, and 257 draw calls at most round the loop. Treat those as the ceiling. The ground's shader uses 14 of the 16 textures an iPhone allows.

### Heat check, waiting for Rob

Rob noticed the phone had warmed up by the end of one run. That run didn't slow down, but nobody has flown several in a row and measured it.

- **What to do:** three ranked Mach Loop runs back to back on Auto, from a cool phone, unplugged and with Low Power Mode off. Turn on Stats, and take a picture of the summary after each run. If that's a nuisance, the last one matters most.
- **Which build:** `mach-loop-sprint-9.html`, which is the same game as `main` now.
- **What it means:** if the third run still meets the four targets, heat isn't a problem worth sprint time. If it misses, the difference between the first and third runs says how much has to come off.
- Don't run the spare test first. It heats the phone, and spoiled Sprint 8's first run.

## Keep as it is

- `height.bin`. Height, crashes and scores depend on it.
- Scoring, controls, camera feel, storage keys and saved scores.
- The Canyon Run, pixel for pixel. `tests/play/pictures.mjs` checks it.
- The evening light at Corris. If the marker there ever needs help, change the marker, not the light.
- The branch `control-sprint-3`, held as the first benchmark. Don't commit to it.

## Known gaps

- Sprint 10's second run had one frame of 65 ms, 390 m before Minllyn, and nobody knows why. Look for it in the next runs.
- Not tested on a phone: Sprint 7 at 2.0×, where the dashes on the roads may seem to crawl. Landscape, several runs in a row, and any phone but Rob's have never been tested.
- Until Sprint 10 is merged, Auto can start a flight below 1.28× and the ghost's shaders are prepared in flight.
- Two to four small shadow shaders for the canyon's scenery are still prepared in flight there. See [Sprint 10](sprint-10.md).
- Apart from the two bridges at Machynlleth, roads cross rivers flat, on the water.
- How much Rob's iPhone has to spare isn't known, because the game stops at 60 frames a second. The first try at measuring it, in Sprint 8, was too uneven to use but gave no sign of any. Plan as if there's none.
- Trees, hedges, buildings and bridges can't be hit.
- Field colours are made up, and so is everything about a building except its shape, size and place.
- **Before any public release:** the F-15 model was AI-generated from a reference whose source isn't known, and the pilot's voice was built on one with its own terms. See Credits in the [README](../README.md).

## Next

1. **Sprint 10: ready before the flight.** Built on 31 December, on the branch `sprint-10-tidy-up`. It has had its two ranked runs on Rob's iPhone, both at 1.28× throughout with nothing prepared in flight. It needs his go-ahead to merge.
2. **Sprint 11: real woodland.** Agreed on 31 December, and starts once Sprint 10 is merged. The brief is `claude/sprint-11-brief.md` in the Project. Sprint 10's two runs are its comparison.
3. Suggested, not agreed: a few lorries on the A roads, and simple bridges where they cross other rivers.

Longer-term ideas are in the [foundation design](superpowers/specs/2026-12-28-foundation-design.md): other places, other aircraft, training and landings.
