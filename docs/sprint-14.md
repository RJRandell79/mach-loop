# Sprint 14: the jet

2 January 2027. Branch `sprint-14-jet`, pull request #19. **Not flown on a phone yet, and not merged.** The control is `main` with Sprint 13 merged, `13d72b7`.

**For the player:** the jet shows what its engines are doing. They're nearly out when you cruise, and light when you climb, turn hard or push the speed up. You can see the back of the aircraft, which a fixed glow used to hide. And if the title is slow, Auto can now do something about it.

**Left alone:** flight, speed, scoring, crashes, controls, camera, saved scores, the engine sound, the cockpit gauge, the model and its paint, the scenery, the evening light and the markers.

## Before and after

Easy is 1.0×, half is 1.275× and full is 1.65×, held steady. Same camera, light and size. Taken by `tests/play/engines.mjs`.

| Mach Loop | Before | After |
|---|---|---|
| Chase | ![](sprint-14/mach-loop-chase-before.jpg) | ![](sprint-14/mach-loop-chase-after.jpg) |
| Bank | ![](sprint-14/mach-loop-bank-before.jpg) | ![](sprint-14/mach-loop-bank-after.jpg) |
| Cockpit | ![](sprint-14/mach-loop-cockpit-before.jpg) | ![](sprint-14/mach-loop-cockpit-after.jpg) |
| Fly-by | ![](sprint-14/mach-loop-flyby-before.jpg) | ![](sprint-14/mach-loop-flyby-after.jpg) |

| Canyon Run | Before | After |
|---|---|---|
| Chase | ![](sprint-14/canyon-chase-before.jpg) | ![](sprint-14/canyon-chase-after.jpg) |
| Bank | ![](sprint-14/canyon-bank-before.jpg) | ![](sprint-14/canyon-bank-after.jpg) |
| Cockpit | ![](sprint-14/canyon-cockpit-before.jpg) | ![](sprint-14/canyon-cockpit-after.jpg) |
| Fly-by | ![](sprint-14/canyon-flyby-before.jpg) | ![](sprint-14/canyon-flyby-after.jpg) |

The title and results once Auto has taken the frosted glass off. Before, the buttons and the card kept theirs, and only the panel lost it:

| Before | After |
|---|---|
| ![](sprint-14/title-without-frost-before.jpg) | ![](sprint-14/title-without-frost-after.jpg) |

## The engines

One number, `lit` in `aircraft/f15/power.js`, from 0 to 1. The flames, the disc in each nozzle, the halo and the puffs behind all go by it.

- **What drives it:** the speed, plus three times however far the jet is below the speed asked for. That gap grows in climbs and hard turns.
- **They light faster than they die,** hold still while paused, and start afresh after a cut.
- **A puff keeps the brightness it was made with,** so a burst stays where it happened.

| | `lit` |
|---|---|
| A steady 1.0×, anywhere round the loop | 0.02, 0.04 at most |
| A lap on the autopilot at 1.15× | 0.22 to 0.59 for nine tenths of it, 0.16 at least and 0.85 at most |
| A simulated pilot flying to the markers at 1.15× | 0.31 in the middle, 0.87 at most |
| The canyon on the autopilot at 1.0× | 0.03 in the middle, 0.46 at most |

The brief expected about 0.25 to 0.5 on the autopilot. That's where it spends most of the lap, but the steepest climbs go higher.

**In the canyon, speed never drops,** so there the G stands in for it. The brief suggested starting at 0.06 for each G over 1. That kept the engines partly lit round every gentle bend, 0.08 in the middle of the range at 1.0×. It's 0.08 for each G over 2 instead, which leaves gentle bends dark and makes the canyon's engines about as lively as the Mach Loop's.

## Reflections

The Mach Loop's jet now reflects its own evening sky over dark green ground, where it used to reflect the canyon. It's a slight change. The canyon keeps exactly what it had. Another course can have its own by adding `beneath` to its light.

The sky follows the camera, so a reflection made after flying somewhere else came out wrong, by up to 40 shades of 255. That's fixed, and `graphics.mjs` checks that the jet looks the same whichever course is opened first.

## The title

- **Auto can take all the frosted glass off.** Ten things had it after Auto stepped down, seven of them buttons on the title. Now none do. Their backgrounds turn more solid, to stay readable.
- **The amber buttons never have it.** Nothing shows through them.
- **Once it's off a screen, it stays off until you fly.** This wasn't in the brief. Without the glass a slow title runs well, so Auto would step back up and put it back, and then have to take it off again: five changes in two and a half minutes, in a made-up phone. If taking it off makes no difference, as in Low Power Mode, it goes back.
- **The run summary says how the title really ran,** all the time it was up:

```
On the title for 0:05: 19.7 fps, slowest 5% 66.7 ms
Auto eased off on the title, at 19 fps: 1.28× > 1.28×
```

The second line used to read "Before this, on the title: 1.28× > 1.28×  41 fps". That was the one second that made Auto act, and it was easily taken for an average.

**Whether frosted glass is why the title is slow isn't known yet.** Only the iPhone can show it. Turn on Stats before the run.

## The Canyon check

The engines now differ from the original on purpose. `pictures.mjs` leaves out the flames, discs, halos and puffs in both versions, and compares everything else as before, the jet and its reflections included. To be sure it still notices a change to the jet, its reflections were dimmed by an eighth, and it failed.

## Cost

Software renderer, compared in pairs. The limit was 2%.

| At | Draw calls before | After | Drawing time, 61 goes | At full power, 41 goes |
|---|---|---|---|---|
| Machynlleth | 201 | 201 | 0.1% less, then 0.3% more | 0.2% less |
| s 28900 | 222 | 222 | 0.1% less | |
| s 33900 | 114 | 114 | 0.5% less | |
| s 42900 | 182 | 178 | 0.5% less | 0.1% more |
| s 45800 | 203 | 203 | 0.2% less | |
| s 50100 | 223 | 219 | 0.5% less | |
| s 53800 | 222 | 222 | 0.5% less | No change |

- **Round the whole loop, in cruise:** 559,229 triangles and 235 draw calls at most, from 560,509 and 239. With the flames lit it's the same as before. The limits were 570k and 240.
- **Loading** took 6.6 s against 6.4 s in the test browser, the middle of nine goes each. Making the second reflection is part of that.
- The single file is 9.2 MB, 1 KB more.
- **The software renderer can't predict an iPhone.**

## Tests

| Check | Result |
|---|---|
| Unit tests | 161 pass, 12 of them new |
| `engines.mjs`, new | Pass. In cruise nothing glows round or behind the nozzles. Before this sprint's change to the puffs, 2% of the picture did |
| Canyon pictures, 30 | All match, with the same tiny differences as `main` |
| The canyon's simulated pilots, 11 flights | Score and path identical to the original |
| `loop`, `ghost`, `session`, `results`, `messages`, `survey` | Output identical to the control |
| `graphics` | Pass, with new checks of reflections, frosted glass and the title's summary. No shader prepared in flight |
| Marker contrast | None fell. The lowest is 2.14, from 2.13 |
| The single file, opened offline | Loads and flies, no errors, and asks for nothing from the network |

The drawing and loading times, draw calls and triangles were measured before the last change, which only decides when frosted glass comes back. Everything else here was run again after it.

## Not tested

- **Anything on a phone.** See below.
- The heat check, several runs in a row, and faster than 1.15× on a phone.

## On Rob's iPhone, still to do

Same day, Low Power Mode off, Stats on, one full ranked Mach Loop run on Auto at 1.15× with each:

1. `mach-loop-sprint-13.html`
2. `mach-loop-sprint-14.html`

| | Target |
|---|---|
| Average | 57 fps or more |
| Slowest 5% of frames | 23 ms or less |
| Frames over 33.4 ms | 0.5% or less |
| At 1.28× or sharper | 95% or more |

And by eye: do the engines light when you work the jet, is there any flicker as they come and go, and is the back of the jet clear in cruise?

## Known gaps

- The sound and the cockpit gauge still have rules of their own, so they don't always agree with the flames.
- `session.mjs` can fail at "pausing brings the controls back" if the computer is busy. It looks at a button while it's still fading in. It passes by itself, and was the same before this sprint.

## Going back

Revert the pull request. Nothing saved has changed.
