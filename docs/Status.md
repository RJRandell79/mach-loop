# Where things stand

30 December 2026. `main` has everything up to [Sprint 8](sprint-8.md), the bridges at Machynlleth. [Stutter measurements and steadier tree building](stutter.md) meet every target on Rob's iPhone and are waiting in pull request #12 for his go-ahead.

Start here, then read the notes for the latest sprint. Update this page whenever a sprint is merged.

## The game

Two courses, both in an F-15, in one build: the **Canyon Run**, which still plays and looks exactly as the original did, and the **Mach Loop**, free flight over real mid-Wales with 22 markers and a target of 3:30. "Mach Loop" is a working title. The single-file build is 8.5 MB.

## Sprints

| Sprint             | What it did                                                                | Pull request | Merged as |
| ------------------ | -------------------------------------------------------------------------- | ------------ | --------- |
| [1](sprint-1.md)   | Sharper picture on a phone, quality that recovers, light for the Mach Loop | #1           | `9f83914` |
| Ghost              | Race your best run                                                         | #2           | `8daebd3` |
| [2](sprint-2.md)   | River and ground, cheaper motion blur                                      | #3           | `642ae41` |
| [3](sprint-3.md)   | Trees and hedges                                                           | #4           | `8670b16` |
| [4A](sprint-4a.md) | Real hedges, trees and fields round Machynlleth, photographic ground       | #5           | `a0b8974` |
| [4B](sprint-4b.md) | Sky and light                                                              | #6           | `bc61069` |
| [5](sprint-5.md)   | Real hedges and fields round the rest of the loop                          | #7           | `c101611` |
| [6](sprint-6.md)   | Real houses, better trees                                                  | #8           | `342ddf2` |
| [7](sprint-7.md)   | The A470, A487 and A489, and every smaller road                            | #9           | `21fbdaa` |
| [8](sprint-8.md)   | The A487 viaduct and the old stone bridge at Machynlleth                   | #11          | `d500e63` |

## On Rob's iPhone

Targets for a full ranked Mach Loop run on Auto, flown beside the last version on the same day at a similar speed. Runs differ by about 1.5 fps.

|                      | Target         | Sprint 8, at 1.1× | Sprint 7, at 1.0× | Sprint 6, finishing at 2.0× |
| -------------------- | -------------- | ----------------- | ----------------- | --------------------------- |
| Average              | 57 fps or more | 59.3              | 59.6              | 59.2                        |
| Slowest 5% of frames | 23 ms or less  | 19.1 ms           | 18.1 ms           | 19.1 ms                     |
| Frames over 33.4 ms  | 0.5% or less   | 0.1%              | 0%                | 0.1%                        |
| At 1.28× or sharper  | 95% or more    | 100%              | 100%              | 100%                        |

The heaviest place is the forest near Esgairgeiliog: about 670k triangles, and 257 draw calls at most round the loop. Treat those as the ceiling. The ground's shader uses 14 of the 16 textures an iPhone allows.

## Keep as it is

- `height.bin`. Height, crashes and scores depend on it.
- Scoring, controls, camera feel, storage keys and saved scores.
- The Canyon Run, pixel for pixel. `tests/play/pictures.mjs` checks it.
- The evening light at Corris. If the marker there ever needs help, change the marker, not the light.
- The branch `control-sprint-3`, held as the first benchmark. Don't commit to it.

## Known gaps

- Not tested on a phone: Sprint 7 at 2.0×, where the dashes on the roads may seem to crawl. Landscape, sessions longer than one run, and any phone but Rob's have never been tested.
- Auto sometimes starts a flight below 1.28×, then climbs back within seconds. Nobody knows why yet.
- Apart from the two bridges at Machynlleth, roads cross rivers flat, on the water.
- How much Rob's iPhone has to spare isn't known, because the game stops at 60 frames a second. The first try at measuring it, in Sprint 8, was too uneven to use but gave no sign of any. Plan as if there's none.
- Trees, hedges, buildings and bridges can't be hit.
- Field colours are made up, and so is everything about a building except its shape, size and place.
- **Before any public release:** the F-15 model was AI-generated from a reference whose source isn't known, and the pilot's voice was built on one with its own terms. See Credits in the [README](../README.md).

## Next

Suggested, not agreed:

1. **Results that show where to improve.** Points won or lost on each stretch against your best run. The game already saves the score at every marker, but the results screen doesn't use it.
2. A few lorries on the A roads, and simple bridges where they cross other rivers.

Longer-term ideas are in the [foundation design](superpowers/specs/2026-12-28-foundation-design.md): other places, other aircraft, training and landings.
