# Where things stand

2 January 2027. `main` has everything up to pull request #19, [Sprint 14](sprint-14.md), the engines. Pull request #20, [Sprint 15](sprint-15.md), the Strike Eagle, met all four targets on Rob's iPhone and is waiting for his word on how it looks.

Start here, then read the notes for the latest sprint. Update this page whenever a sprint is merged.

## The game

Two courses, both in an F-15E Strike Eagle, in one build: the **Canyon Run**, which still plays exactly as the original did and looks the same in everything but the jet, and the **Mach Loop**, free flight over real mid-Wales with 22 markers and a target of 3:30. "Mach Loop" is a working title. The single-file build is 8.3 MB.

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
| [10](sprint-10.md)     | Flights that start sharp, and nothing left to prepare in flight            | #15          | `3040cad` |
| [11](sprint-11.md)     | Real clearings, heights and kinds of tree, and wooded hillsides far off    | #16          | `92d753d` |
| [12](sprint-12.md)     | Real field shades and gravel bars, and banks with an edge                  | #17          | `e9a6466` |
| [13](sprint-13.md)     | A roads level, smooth and cut into the hills                               | #18          | `13d72b7` |
| [14](sprint-14.md)     | Engines that follow power, and a title that can lose its frosted glass      | #19          | `20c81e9` |
| [15](sprint-15.md)     | An F-15E Strike Eagle, detailed and weathered, with a crew of two          | #20          | not yet   |

## On Rob's iPhone

Targets for a full ranked Mach Loop run on Auto, flown beside the last version on the same day at a similar speed. Runs differ by about 1.5 fps.

|                      | Target         | Sprint 15, 1.15× | Sprint 14, 1.15× | Sprint 13, 1.15× | Sprint 12, 1.15× | Sprint 11, 1.05× | Sprint 10, first run, 1.15× | Sprint 10, second run, 1.15× | Sprint 9, second run, 1.25× | Sprint 6, finishing at 2.0× |
| -------------------- | -------------- | --- | ---------------- | ---------------- | ---------------- | ---------------- | --------------------------- | ---------------------------- | --------------------------- | --------------------------- |
| Average              | 57 fps or more | 59.3 | 59.6             | 58.4             | 59.5             | 59.3             | 59.5                        | 59.4                         | 59.3                        | 59.2                        |
| Slowest 5% of frames | 23 ms or less  | 19.1 ms | 18.1 ms          | 21.1 ms          | 18.1 ms          | 18.1 ms          | 18.1 ms                     | 18.1 ms                      | 19.1 ms                     | 19.1 ms                     |
| Frames over 33.4 ms  | 0.5% or less   | 6 frames | 1 frame          | 2 frames         | 2 frames         | 0.1%             | 1 frame                     | 0.1%                         | 0.1%                        | 0.1%                        |
| At 1.28× or sharper  | 95% or more    | 100% | 100%             | 100%             | 100%             | 100%             | 100%                        | 100%                         | 96.0%                       | 100%                        |

Turn Low Power Mode off first. It holds the phone to 30 fps, and the summary then says "held to 30 fps". Sprint 12's first run was lost to it.

In #12's run the longest frame was 34 ms, and building the world ahead never took more than 2 ms. So predictive streaming and Web Workers have no case for now.

The heaviest place is near Corris: about 515k triangles in cruise. Round the loop it's 235 draw calls at most in cruise, 239 with the engines lit, and 246 flat out with vapour off the wings. Before Sprint 15's jet it was 559k triangles and the same draw calls. Before Sprint 11 it was 670k and 257, in the forest near Esgairgeiliog, and the iPhone held its targets there too. Treat those older figures as the ceiling. The ground's shader uses 14 of the 16 textures an iPhone allows.

### Heat check, waiting for Rob

Rob noticed the phone had warmed up by the end of one run. That run didn't slow down, but nobody has flown several in a row and measured it.

- **What to do:** three ranked Mach Loop runs back to back on Auto, from a cool phone, unplugged and with Low Power Mode off. Turn on Stats, and take a picture of the summary after each run. If that's a nuisance, the last one matters most.
- **Which build:** the latest single-file build he has.
- **What it means:** if the third run still meets the four targets, heat isn't a problem worth sprint time. If it misses, the difference between the first and third runs says how much has to come off.
- Don't run the spare test first. It heats the phone, and spoiled Sprint 8's first run.

## Keep as it is

- `height.bin` and `groundAt`. Height, crashes and scores depend on them. Near the A roads what's drawn is a few metres different, which is `drawnAt`.
- Scoring, controls, camera feel, storage keys and saved scores.
- The Canyon Run, pixel for pixel, all but the jet seen from outside and its vapour. `tests/play/pictures.mjs` checks it, leaving those out.
- The evening light at Corris. If the marker there ever needs help, change the marker, not the light.
- The branch `control-sprint-3`, held as the first benchmark. Don't commit to it.

## Known gaps

- Sprint 10's second run had one frame of 65 ms, 390 m before Minllyn, and nobody knows why. It didn't come back in Sprint 11's run.
- Just after the finish, Sprint 11's run read 42 fps for a moment and Auto turned the motion blur off. It isn't part of the scored run. The frosted panels coming back are the likeliest cause, not proven. Since Sprint 14 Auto can take the frost off the results card too.
- Nothing since Sprint 9 has been flown faster than 1.15×.
- The title is sometimes slow. The 41, 28 and 51 fps read before Sprint 10's, 12's and 13's runs were each one second's reading, when Auto first gave way, not an average. Since Sprint 14 the summary gives the title's own average, and Auto can take off all the frosted glass, which is the likeliest cause. Sprint 14's title averaged 54.9 fps over 5 seconds, too good for Auto to step in, so the cause still isn't proven. Before Sprint 15's run it dropped to 38 fps, Auto took the glass off, and it averaged 56.3 fps over 10 seconds. It hasn't affected a flight.
- Sprint 13's run was 1.1 fps slower than Sprint 12's. Sprint 14's, with the same roads and on the same day, was back to 59.6 fps and 18.1 ms. So the roads probably aren't the reason, and there's 4.9 ms left on the slowest 5% of frames.
- Not tested on a phone: Sprint 7 at 2.0×, where the dashes on the roads may seem to crawl. Landscape, several runs in a row, and any phone but Rob's have never been tested.
- Two to four small shadow shaders for the canyon's scenery are still prepared in flight there. See [Sprint 10](sprint-10.md).
- Apart from the two bridges at Machynlleth, roads cross rivers flat, on the water.
- The A roads' real shape is only how they look. The jet still hits the old ground beside them.
- On a small phone held sideways, 667 by 375, the top of the title's "Start ranked run" is cut off.
- How much Rob's iPhone has to spare isn't known, because the game stops at 60 frames a second. The first try at measuring it, in Sprint 8, was too uneven to use but gave no sign of any. Plan as if there's none.
- Trees, hedges, buildings and bridges can't be hit.
- How pale each field is comes from a satellite picture of one day, 4 September 2023. The colours themselves are made up, and so is everything about a building except its shape, size and place.
- The cockpit's stores page still says three tanks and eight missiles, and the Strike Eagle carries neither. Changing it would break the Canyon check.
- The jet takes no shadow on itself. On a phone its own shadow looked like blocks.
- **Whenever the game is shown,** the title has to credit RaduCarstean for the jet. The model is CC BY 4.0.
- **Before any public release:** the pilot's voice was built on one with its own terms. The first F-15, AI-generated from a picture whose source isn't known, is now only in `prototype/canyon-run.html`. See Credits in the [README](../README.md).

## Next

Agreed in outline with Rob on 1 January 2027, each with its own brief first:

1. **Sprint 15:** the Strike Eagle, which is waiting for Rob's word on how it looks.
2. **Sprint 16:** his to choose. Either traffic on the A roads and simple bridges where they cross other rivers, or a second aircraft, an F-35, with its own handling, target time and leaderboard.

Not agreed:

- Eroded cliffs for the Canyon Run, with ledges and gullies cut by water, and real stone on every side of them. Rob asked for these to be kept for later. Both would mean the canyon stops matching the original.
- Left out of Sprint 11 on purpose: flat pictures of trees for the distance, tested on their own iPhone page first.
- Left out of Sprint 12: reedbed and saltmarsh on the estuary, as every flight starts beyond nearly all of it.

Longer-term ideas are in the [foundation design](superpowers/specs/2026-12-28-foundation-design.md): other places, other aircraft, training and landings.
