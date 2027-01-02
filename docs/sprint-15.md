# Sprint 15: the Strike Eagle

2 January 2027. Branch `sprint-15-strike-eagle`, pull request #20. **Flown on Rob's iPhone, where it met all four targets. Not merged yet: he hasn't said how it looks.** The control is `main` with Sprint 14 merged, `20c81e9`.

**For the player:** the aircraft you look at for the whole flight is now a proper F-15E Strike Eagle, the type that flies the real Mach Loop from RAF Lakenheath. It has crisp edges, nozzles made of plates, two people under the canopy, and a surface that looks used.

**Left alone:** flight, speed, scoring, crashes, controls, camera, saved scores, the engines' power, flames and glow, the cockpit view, the scenery and the markers.

## Before and after

Same moment, camera, light and size. Taken by `tests/play/portraits.mjs`, which is new.

| Mach Loop | Before | After |
|---|---|---|
| Chase | ![](sprint-15/mach-loop-chase-before.jpg) | ![](sprint-15/mach-loop-chase-after.jpg) |
| Bank | ![](sprint-15/mach-loop-bank-before.jpg) | ![](sprint-15/mach-loop-bank-after.jpg) |
| Fly-by | ![](sprint-15/mach-loop-flyby-before.jpg) | ![](sprint-15/mach-loop-flyby-after.jpg) |
| Close up, front | ![](sprint-15/mach-loop-front-before.jpg) | ![](sprint-15/mach-loop-front-after.jpg) |
| Close up, behind | ![](sprint-15/mach-loop-behind-before.jpg) | ![](sprint-15/mach-loop-behind-after.jpg) |
| Title | ![](sprint-15/mach-loop-title-before.jpg) | ![](sprint-15/mach-loop-title-after.jpg) |

| Canyon Run | Before | After |
|---|---|---|
| Chase | ![](sprint-15/canyon-chase-before.jpg) | ![](sprint-15/canyon-chase-after.jpg) |
| Bank | ![](sprint-15/canyon-bank-before.jpg) | ![](sprint-15/canyon-bank-after.jpg) |
| Fly-by | ![](sprint-15/canyon-flyby-before.jpg) | ![](sprint-15/canyon-flyby-after.jpg) |
| Close up, front | ![](sprint-15/canyon-front-before.jpg) | ![](sprint-15/canyon-front-after.jpg) |
| Close up, behind | ![](sprint-15/canyon-behind-before.jpg) | ![](sprint-15/canyon-behind-after.jpg) |
| Title | ![](sprint-15/canyon-title-before.jpg) | ![](sprint-15/canyon-title-after.jpg) |

Sideways, before on the left and after on the right:

![](sprint-15/mach-loop-sideways-chase.jpg)

![](sprint-15/mach-loop-sideways-bank.jpg)

![](sprint-15/mach-loop-sideways-flyby.jpg)

![](sprint-15/mach-loop-sideways-front.jpg)

![](sprint-15/mach-loop-sideways-behind.jpg)

![](sprint-15/mach-loop-sideways-title.jpg)

![](sprint-15/canyon-sideways-chase.jpg)

![](sprint-15/canyon-sideways-bank.jpg)

![](sprint-15/canyon-sideways-flyby.jpg)

![](sprint-15/canyon-sideways-front.jpg)

![](sprint-15/canyon-sideways-behind.jpg)

![](sprint-15/canyon-sideways-title.jpg)

## The aircraft

- **Where it came from:** [F-15 Eagle No Textures](https://sketchfab.com/3d-models/f-15-eagle-no-textures-2ccc179201f844fb97ebeefd15183b64) by RaduCarstean, CC BY 4.0. The licence needs a credit, which is in the README and on the title of both courses.
- **How it's packed:** `tools/prepare_strike_eagle.py` turns the download into `strike-eagle.mesh.bin`. The download itself isn't in the repository. The script holds its address and fingerprint, and refuses any other file.
- **Left out:** wheels, wheel bays, bomb racks, and the slats of the cooling grille, which is drawn on.
- **The nozzles are rebuilt.** Each was 20,000 triangles of plates, struts, bolts and brackets. Simplifying them gave ragged shards, so each plate and strut is now one tapered box fitted to the original.
- **All its measurements are at the top of `model.js`:** nozzles, wingtips, hinges, lights and seats. The next aircraft will need the same list.

## The surface

There's no painted texture. `surface.js` draws two sheets when the game loads: one for panel lines, dirt and fading, and one for markings. Each triangle knows which view of the aircraft it takes its detail from, so a line carries on round a corner. The top, the sides and the fins each have their own wear. Only the underside is the same on both halves.

- **Grey:** Rob chose 1.5 times lighter than the trial's. In the trial's grey the new jet stood out from the woods at s 28900 only a third as much as the old one, and the limit was half.
- **Flat paint.** The trial treated it as partly metal, and the low sun then bleached a whole wing in the canyon.
- **Markings:** LN, a red band edged in white, and 91-0324 of the 494th Fighter Squadron. Following photographs of the 494th's jets, the tail code is only on the outside of each fin, and there's no star on the intake. The lettering is drawn from strokes, so it looks the same on every phone.
- **Panel lines** follow the edges in the model, and photographs for the avionics doors, grilles and pale green strips.
- **Wear:** panels faded by different amounts, streaks behind lines and grilles, heat-stained metal round the engines, soot behind the gun and the fuel tanks, worn leading edges, and boot marks on top of the intakes. Dirt also dulls the paint.
- **Rivets** are drawn on a desktop only. On a phone they'd be finer than a pixel.

## The crew

A pilot and a weapon systems officer, 1,308 triangles together. They're part of the canopy's mesh, so they cost no draw calls and darken with the jet. Nothing pokes through: the nearest point is 8 cm inside the glass.

## Two things the new check found

`tests/play/jet.mjs` measures how well the jet stands out from behind, and how much its surface flickers, beside another version.

- **Dots round the flaps, rudders and intakes.** They looked like broken panel lines. They were hairline gaps in the model, narrower than a pixel, whose walls caught the light. Those walls are now shaded like the skin beside them.
- **The first version of the check was unfair.** It counted ordinary movement, such as a fin passing in front of the body, as flicker, and it included the wing vapour. It now leaves the vapour out, and compares each frame with the same moment drawn three times sharper.

| At | How far it stands out, before | After | How unsteady, before | After |
|---|---|---|---|---|
| Machynlleth | 1.03 | 0.72 | 1.75 | 1.60 |
| s 28900 | 1.01 | 0.54 | 1.78 | 1.62 |
| s 33900, near Cad East | 0.45 | 0.31 | 1.30 | 1.11 |
| s 42900 | 1.12 | 0.86 | 1.45 | 1.28 |
| s 45800 | 1.19 | 1.48 | 2.41 | 2.01 |
| s 50100 | 1.84 | 1.59 | 2.15 | 1.60 |
| s 53800 | 0.58 | 0.45 | 2.05 | 2.04 |

**It does stand out less than the old one,** at six of the seven places. That's the price of one grey in place of pale grey and dark patches. The closest to the limit is s 28900, at 53% of the old figure.

## Cost

| | Before | After |
|---|---|---|
| Triangles in the jet, crew included | 37,560 | 18,924 |
| Its files | 842 KB | 166 KB |
| The single file | 9.2 MB | 8.3 MB |
| Most triangles round the loop, in cruise | 559,229 | 515,015 |
| Most draw calls round the loop, in cruise | 235 | 235 |

Drawing time, software renderer, 61 goes each in pairs:

| At | Draw calls, before and after | Drawing time |
|---|---|---|
| Machynlleth | 201 | 10.2% less |
| s 28900 | 222 | 9.8% less |
| s 33900 | 114 | 15.1% less |
| s 42900 | 178 | 11.5% less |
| s 45800 | 203 | 13.0% less |
| s 50100 | 219 | 10.4% less |
| s 53800 | 222 | 9.5% less |

- **Draw calls are the same with the engines lit too.** Flat out, with vapour off the wings, both versions reached 246 at the busiest place tried, s 52550. That's over the 240 in the brief, which only counted the flames. It was so before this sprint.
- **Loading is about the same:** 1% quicker in one lot of 12 goes and 2% slower in another.
- **The software renderer can't predict an iPhone.**

## The jet takes no shadow on itself

On a phone each spot of shadow is 25 cm across, and the jet's own looked like blocks on its tail. So it no longer shades itself, though it still goes dark behind a mountain. In place of that, the pylons, the gap beside the cockpit and the insides of the nozzles and intakes are drawn darker.

## Tests

| Check | Result |
|---|---|
| Unit tests | 165 pass, 4 of them new, on the packed jet and its credit |
| Canyon pictures, 30 | All match, leaving out the jet and its vapour. The check still notices a change to the cockpit's paint or the rock |
| The canyon's simulated pilots, 11 flights | Score and path identical to the original |
| `loop`, `ghost`, `results`, `messages`, `survey` | Output identical to the control |
| `session` | Pass, with new checks that the credit shows on both titles |
| `graphics`, `engines` | Pass. No shader prepared in flight |
| `jet`, new | Pass |
| Marker contrast | Unchanged at 19 of 23. Corris, Corris Uchaf and Esgairgeiliog rose. See below for Cad West. The lowest is 2.15 |
| The single file, opened offline | Loads and flies, no errors, and asks for nothing from the network |

**Cad West's figure fell, from 5.86 to 4.76, though the marker is no fainter.** From where it's measured, the jet hides part of it. The new jet hides less, so 218 of its pixels show instead of 147, and the average takes in different ones. Compared pixel by pixel at nearly the same moment, the ones that show in both went from 4.58 to 4.68.

## Not tested

- By eye, on a phone: whether the surface flickers, whether the jet is clear enough against dark hills, and whether it's worn enough. Rob has flown it but hasn't said yet.
- On a phone: the Canyon Run with this jet, and anything faster than 1.15×.
- On a desktop, its sharper sheet is 4,096 pixels across. That hasn't been timed.

## On Rob's iPhone

One full ranked Mach Loop run on Auto with each build, both on 2 January 2027. Sprint 14's is the run already in [its notes](sprint-14.md), finished by 12:21, so the two are about six hours apart. Sprint 15's was sent at 18:27, with the game's code as it is at `40f1b6c`. **It meets all four targets.**

| | Target | Sprint 14 | Sprint 15 |
|---|---|---|---|
| Time, with the way in | | 3:23 | 3:23 |
| Speed setting at the end | 1.15× | 1.15× | 1.15× |
| Average | 57 fps or more | 59.6 | 59.3 |
| By the minute | | 59.6, 59.9, 59.5 | 59.1, 59.8, 58.9 |
| Slowest 5% of frames | 23 ms or less | 18.1 ms | 19.1 ms |
| Frames over 33.4 ms | 0.5% or less | 0%, which was 1 frame | 0%, which was 6 frames |
| At 1.28× or sharper | 95% or more | 100% | 100% |
| Changes of sharpness | | 0 | 0 |
| 99% and 99.9% of frames within | | 22.1 and 30.1 ms | 24.1 and 32.1 ms |
| Longest frame | | 34 ms | 37 ms |
| Most time building ahead in one frame | | 2 ms | 3 ms |

- **It isn't measurably slower, and there's no sign it's faster.** Every small difference goes against the new jet, but runs of one build have differed by 1.5 fps and 2 ms, so this is within that. The game stops at 60 frames a second, so drawing less can't show up as a higher average.
- **Two of its three longest frames came on the way in,** at 0:00 and 0:06. The other, 36 ms, was 290 m before Corris Corner.
- **Auto stepped in on the title for the first time since Sprint 14,** at 38 fps, and took the frosted glass off. The title averaged 56.3 fps over 10 seconds, slowest 5% 24.1 ms, against 54.9 fps over 5 seconds and 27.1 ms. The summary doesn't split that into before and after, so it still doesn't prove that the glass is the cause.

## Known gaps

- The cockpit's stores page still says three tanks and eight missiles, and this jet carries neither. Changing it would break the Canyon check.
- The cockpit view is still from between the two seats.
- The rudders don't move.
- The pylons' shade is fixed, so they stay dark even if a roll turns them to the sun.

## Going back

Revert the pull request. Nothing saved has changed.
