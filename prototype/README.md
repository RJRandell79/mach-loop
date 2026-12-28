# Canyon Run: documentation

Describes the build of 27 December 2026.

Canyon Run is a browser game in which you fly an F-15 in from the sea and through a winding canyon, under a series of bridges. It is one HTML file, about 1.7 MB, with no server and no build step. Everything is generated or embedded except the Three.js library, which loads from a CDN.

## Contents

1. [Running it](#1-running-it)
2. [Playing](#2-playing)
3. [The ranked run](#3-the-ranked-run)
4. [G-force](#4-g-force)
5. [Callsign and radio](#5-callsign-and-radio)
6. [Leaderboard and saved data](#6-leaderboard-and-saved-data)
7. [How the code is organised](#7-how-the-code-is-organised)
8. [The world](#8-the-world)
9. [Flight and cameras](#9-flight-and-cameras)
10. [Rendering](#10-rendering)
11. [Sound](#11-sound)
12. [Performance and accessibility](#12-performance-and-accessibility)
13. [Changing things](#13-changing-things)
14. [Hosting](#14-hosting)
15. [Known limits](#15-known-limits)
16. [Troubleshooting](#16-troubleshooting)
17. [Credits and licences](#17-credits-and-licences)

## 1. Running it

Open `canyon-run.html` in a current browser. It needs:

- **WebGL.** Without it, the loading screen says so.
- **An internet connection on load**, to fetch Three.js 0.170.0 from `cdn.jsdelivr.net`. If that fails, the loading screen says so.
- **Import maps and ES modules**, which current versions of Chrome, Edge, Safari and Firefox support.

Sound starts after the first tap, click or key press, because browsers don't allow it sooner.

## 2. Playing

### Title screen

The title sits over a live flight and offers three choices:

| Choice | What it does |
|---|---|
| Start ranked run | Asks for a callsign, then starts a scored run |
| Demo flight | The jet flies itself and changes camera as it goes |
| Leaderboard | Shows the ten best runs on this device |

In the demo, picking a camera stops the automatic changes, and **Fly** hands you the controls. That is free flight and is never scored.

### Controls

Pulling back climbs and pushing forward dives, like a real stick.

| Action | Touch | Keyboard or mouse |
|---|---|---|
| Steer | Drag anywhere on the view | Arrow keys, WASD, or drag |
| Climb / dive | Drag down / drag up | Down or S / Up or W |
| Take or release control | Fly button | F |
| Speed | Slider | + and -, or the slider |
| Chase, Cockpit, Fly-by | Buttons | 1, 2, 3 |
| Pause | Pause button | Space |
| Mute | Speaker button | M |
| Motion blur on or off | None | B |
| Start a ranked run | Ranked run button | Enter |
| Restart, or fly in from the sea | Restart / From the sea | R |
| Back to the title | Title button | Esc |

Notes:

- On autopilot, the arrow keys change speed.
- On autopilot or while paused, dragging looks around instead of steering.
- During a ranked run, the first Esc pauses and the second returns to the title.
- During a ranked run, Restart, Title, mute, the cameras and the Fly button are hidden until you pause. Their keys still work.

### Speed

The slider runs from 0.4× to 2×. 1× is 215 m/s, shown as 774 km/h.

### On screen

- **Top left:** speed, height above the water, and the G meter. In free flight, also the number of bridges flown under.
- **Top right:** distance to the next bridge, the start line or the canyon mouth.

During a ranked run the screen clears to leave the view open:

- **Top centre:** score, multiplier, a bar showing how long the multiplier has left, the countdown and bridges flown under.
- **Bottom:** pause and speed only.
- **Under the jet:** points as you earn them. In Cockpit view they appear near the top.
- **G meter:** a small faint number that grows and changes colour above 5 G.

Pausing brings back every control.

### Safety

You can't crash. The game knows how much room there is at every point and eases the jet away from rock, water, bridges and boats.

## 3. The ranked run

### The course

- The run in over the sea is unscored and takes about 14 seconds at 1×.
- The clock starts at the green gate in the canyon mouth.
- The course finishes at the 27th bridge: five full laps of the canyon plus two more bridges. The last bridge is marked in green.
- The target time is **2:15**. A steady 1× takes 2:17 to 2:18.
- The clock counts down, turns amber for the last 15 seconds, then shows how far over you are in red. You can still finish.

Only your own flying counts. Switching to autopilot or Fly-by ends the run without a score.

### Points

| Move | Points | Conditions |
|---|---|---|
| Low | 15 per 100 m | Below 20 m |
| Very low | 35 per 100 m | Below 10 m (replaces the 15) |
| Close to rock | 60 per 100 m | Near the wall, off the centre line, steering yourself |
| Hard turn | 50 per 100 m | Over 5 G, steering yourself |
| Very hard turn | 90 per 100 m | Over 7 G (replaces the 50) |
| Under a bridge | 250 | |
| Tight squeeze | 150 extra | Within 9 m of the jet's ceiling under the bridge, or 7 m of its side limit |

All of these are multiplied by the **chain multiplier** and by the **square root of your speed**, so 2× pays about 1.4 times as much as 1×, not double. Moves done together all pay.

Fixed bonuses, not multiplied:

| Bonus | Points | Conditions |
|---|---|---|
| Clean sweep | 1,000 per lap | Under all five bridges in one lap |
| No blackouts | 1,000 | At least 14 bridges flown under |
| Target time | 2,500, plus 50 per whole second to spare | At least 14 bridges flown under |

### The chain multiplier

The multiplier runs from ×1 to ×5.

- There are four kinds of move: low, rock, turn and bridge.
- A move adds a link if it differs from your last two linked moves **and** you've moved the stick since the last link.
- Every two links raise the multiplier by one.
- About 645 m with no scoring move breaks the chain (three seconds at 1×).
- About 1,500 m with no new link drops the multiplier by one, then again every 645 m or so (seven and three seconds at 1×).
- Flying over a bridge drops it by one.
- A blackout resets it to ×1, and nothing scores until you come round.

Repeating one move pays less. After 700 m its rate starts to fall, reaching 20% at 1,800 m. Linking a different move restores it.

### Ranks

| Rank | Score needed |
|---|---|
| Cadet | 0 |
| Pilot | 20,000 |
| Wingman | 32,000 |
| Flight lead | 45,000 |
| Ace | 60,000 |
| Legend | 75,000 |

These were set mainly from simulated pilots, with one human score to compare: 21,571 at 1×. Typical simulated scores:

| Pilot | At 1× | At 1.5× | At 2× |
|---|---|---|---|
| Touching nothing | 0 | | |
| Holding the stick forward, never steering | 17,000 | | 19,000 |
| Casual | 16,000 to 36,000 | 23,000 to 39,000 | 36,000 to 56,000 |
| Skilled | 34,000 to 46,000 | 36,000 to 62,000 | 58,000 to 80,000 |

## 4. G-force

The G figure comes from bank angle, how hard you pull up or push down, and speed. It is tuned for play and is not a physical simulation.

Above 5 G, **strain** builds. Below 5 G, it drains.

| Strain | Effect |
|---|---|
| From 0.04 | Colour fades, then the edges close in |
| 0.42 | "Too much G. Ease off" |
| 1.0 | Blackout: near-black screen, no control, jet levels itself |
| Back to 0.45 | You come round, usually after about two seconds |

Strain builds by `0.16 + 0.34 × (G − 5)` per second. It drains by 0.24 per second, or 0.40 while blacked out.

Only hard steering of your own can black you out. Otherwise strain stops at 0.30. Fly-by stays clear, because that camera isn't the pilot's eyes. The sound dulls as your vision goes.

## 5. Callsign and radio

A callsign is 3 to 8 letters. Accents are removed, and anything that isn't a letter is dropped. The first three letters become the on-air name in the NATO alphabet, so HAVOC is "Hotel Alpha Victor".

### On the way in

1. **You:** "Mission Control, this is Hotel Alpha Victor, entering Route Alpha." On a restart: "Mission Control, Hotel Alpha Victor. Going round again."
2. **Control:** one of six replies, never the same one twice running. A seventh, "your best score still stands. Go and beat it," joins in once that callsign has a score.
3. **You:** one of four sign-offs.

At 1× this takes about 11 seconds. No new line starts once you're in the canyon, so at higher speeds the sign-off may be dropped.

### At the finish

Control says you are clear of Route Alpha. The results card then appears as your rank is read out.

| Rank | Line |
|---|---|
| Cadet | Your rank is Cadet. Get some rest, then go again. |
| Pilot | Your rank is Pilot. A solid run. Welcome home. |
| Wingman | Your rank is Wingman. Nice flying. Welcome home. |
| Flight lead | Your rank is Flight lead. Very nicely flown. Welcome home. |
| Ace | Your rank is Ace. Superb flying. Welcome home. |
| Legend | Your rank is Legend. They will be talking about that one. |

"New best score." comes first if you beat that callsign's earlier best. "And try to stay awake next time." comes last if you blacked out.

Every line also appears as text. The **Radio voices** switch on the callsign screen turns speech off and keeps the text.

## 6. Leaderboard and saved data

The leaderboard holds the ten best runs on the device, from any callsign. Ties go to the faster run. Each callsign also has its own best, which "New best" refers to.

Everything is kept in the browser's `localStorage`:

| Key | Contents |
|---|---|
| `canyon-board` | JSON array of up to ten `{c, s, t}`: callsign, score, seconds |
| `canyon-bests` | JSON object of callsign to best score |
| `canyon-callsign` | Last callsign used |
| `canyon-sound` | `on` or `off` |
| `canyon-voices` | `on` or `off` |
| `canyon-best` | Older single best score, moved to the leaderboard when the next run is saved |

- Nothing is sent anywhere. The game has no analytics and no accounts.
- Scores belong to one browser at one address. Another device, browser or web address starts a separate list.
- Clearing browsing data removes them, and some browsers clear data for sites you haven't used in a while. The game asks the browser to keep its data where that's supported.
- If storage is blocked, the leaderboard lasts until the page closes, and says so.
- **Clear** removes the leaderboard and all personal bests, after a second tap to confirm.

## 7. How the code is organised

The file contains the CSS, the page markup, then one ES module. The HTML file is the source, so edit it directly.

Sections of the module, in order, each marked with a comment banner:

| Section | Purpose |
|---|---|
| World constants, noise, canyon geology | Canyon route, repeating noise, cross-sections, ground height, baked sunlight |
| Shared shader code, mesh builder | Haze, fog, lighting patch, low-poly geometry helper |
| Renderer, scene, sky | Lights, shadows, sky dome |
| Terrain, textures, river, planting | Rock and soil textures, ten terrain chunks, water, trees, boulders |
| Bridges | The five bridges |
| The jet, cockpit | Embedded model, paint, moving surfaces, flames, instruments |
| Flight path | Autopilot route |
| Trails, spray and vapour | Particles and wing vapour |
| The sea and the coast | Sea, headlands, sea stacks, lighthouse, boats |
| Post-processing | Motion blur, bloom, final colour, G effect |
| State and controls, simulation | Shared state, input |
| Flying by hand | Player flight model, safety limits, G-force |
| The scored run | Rules, scoring, results card |
| Title screen and demo | Title, demo camera list, ranks |
| Callsign and radio | Phonetic names, script, recorded clips |
| Leaderboard | Saved scores |
| Cameras, read-outs, sound, main loop | As named |

Three embedded blocks make up most of the size: the jet's geometry (about 590 KB), its texture (about 530 KB) and the radio recordings (about 340 KB).

Main state objects:

| Name | Holds |
|---|---|
| `S` | Position along the canyon, speed, camera mode, roll, G, strain, whether you have control |
| `J` | The jet's position, direction and rotation |
| `P` | The jet's position when flown by hand |
| `run` | The current ranked run |
| `radio` | Queued lines and the one playing |
| `board`, `bests`, `best` | Leaderboard, all personal bests, the current callsign's best |

Each frame, `tick()` updates the jet, demo, radio, effects, camera and sound, moves the world around the camera, updates the read-outs, then renders. Simulation steps are capped at 0.05 seconds, so a very slow device runs in slow motion rather than skipping.

## 8. The world

Distances are in metres. The canyon runs along +Z.

- **It repeats.** The canyon is 5,000 m long and joins up with itself. At the end of a lap, the jet, cameras and particles all step back 5,000 m together.
- **It is generated.** Cross-sections combine the river bed, flood plain, scree, cliffs and ledges. The same seeds give the same canyon every time.
- **Sunlight is baked on load** by checking whether the cliffs block the sun. The bridges and jet also cast live shadows.
- **The sea is a one-off opening.** It sits before the first lap, from −3,450 m to the canyon mouth at −500 m, and is removed once the camera passes the 1,100 m mark.

### Bridges

| Bridge | Position | Deck height | Jet's highest line under it, at centre (rounded down) |
|---|---|---|---|
| Steel arch | 480 m | 80 m | 65 m |
| Suspension | 1,420 m | 62 m | 54 m |
| Viaduct | 2,500 m | 88 m | 73 m |
| Cable-stayed | 3,560 m | 58 m | 51 m |
| Truss | 4,460 m | 46 m | 39 m |

The last column is the limit in level flight. Banking lowers it.

## 9. Flight and cameras

**Autopilot** follows a `CatmullRomCurve3` through the canyon and banks from the curve's bend. A separate path covers the sea.

**Flying by hand** uses its own position, heading and climb angle. `limits()` works out the room available from a precomputed corridor, the ground, the rim and the next bridge. As an edge gets closer, it outweighs your steering. Hands off, the jet drifts back in line with the canyon.

`chooseGate()` decides early whether you're going under or over each bridge, so the limits can ease you either way.

**Cameras:**

- **Chase** follows the jet's recent track, with lag, a slight lean and shake. It drops lower when you skim the water.
- **Cockpit** has a working head-up display, artificial horizon, moving map and engine displays.
- **Fly-by** cuts between tracking shots, a fixed point beside the route, and a view back through the next bridge.

## 10. Rendering

Order of drawing each frame:

1. Scene, into a half-float buffer with 4× anti-aliasing
2. Motion blur
3. Bloom
4. Tone mapping, sRGB, and the G-force effect

**Motion blur** uses the depth buffer to find where each pixel was a moment ago. The jet and cockpit are recognised by position and kept sharp.

**Brightness limits matter.** The buffer overflows at 65,504, and one overflowing pixel can turn the whole frame black once bloom spreads it. That happened once, when an edge fade went out of range. Any new transparent shader should clamp its interpolated values, and bright surfaces should stay capped.

**Resizing clears the canvas**, so automatic resolution changes happen before a frame is drawn, never after.

## 11. Sound

The engines, wind, water, bridge echoes and radio static are generated live with Web Audio. The turbine note follows speed with a short lag, and Fly-by adds a Doppler shift.

The radio voices are recordings, not the browser's speech engine. An earlier version used speech synthesis, which took over the phone's audio and silenced the game.

Every clip sits in one mono 16 kHz MP3. `VOICE_AT` lists the start and length of each. The file opens with a short bleep, and the game measures from it to cancel out the small offset each browser adds when decoding an MP3.

While someone speaks, the engines drop in level and dip further in the voice's range. If something else interrupts the audio, the game tries to resume it once a second.

## 12. Performance and accessibility

### Performance

Touch devices get smaller textures and shadows, fewer particles and plants, and a lower maximum resolution.

If the frame rate averages under 42 for 50 frames, the game steps down, in this order:

1. Lowers resolution to about 1×
2. Turns off motion blur
3. Lowers resolution to 0.75×
4. Turns off bloom

It doesn't step back up until the page is reloaded. A phone in low-power mode, held to 30 frames a second, will also trigger this.

### Accessibility

- Every control is a labelled button, slider or switch, usable by keyboard.
- All speech has on-screen text, and messages are announced to screen readers.
- With "reduce motion" set on the device, camera shake is off and motion blur starts off.
- The flying itself is visual and has no non-visual alternative.

## 13. Changing things

| To change | Edit |
|---|---|
| Controls so that pulling back dives | `PULL_TO_CLIMB` to `false` |
| Points | `PAY` |
| How much speed pays | `SPEED_PAY`: 1 in full, 0 not at all, currently 0.5 |
| What's hidden while racing | The `.racing` styles and `racing()` |
| Course length, finish, target time | `RUN` |
| When moves start paying less, and chain timing | `FRESH`, `STALE`, `CHAIN`, `HOLD` |
| Ranks | `RANKS` |
| G threshold | `G_LIMIT`, with the rates in `stepLoad()` |
| Speed at 1× | `BASE` |
| Bridge positions | `BRIDGES`, `KEYS` and `ROOM` together |
| Demo camera order | `DEMO` |
| Leaderboard size | `BOARD_MAX` |
| Motion blur strength | The `.0175` in `MotionBlur.render()` |
| Phone and desktop differences | Search for `TOUCH` |

Things to watch for:

- **If you change the target time**, also change the "2:15" written in the page: once on the title button and once in the run display.
- **If you change `BASE`, the route or the finish**, time the course again. The target only works because 1× comes in just over it.
- **If you rename a rank**, Control's line for it goes silent, because the recording is found by its exact text. The words still show.
- **If you move or add a bridge**, set its `ROOM` limits to match its shape, or the jet may clip it.
- **New radio lines** need new recordings and new `VOICE_AT` entries.

### Checks worth repeating after a change

- Fly all five bridges by hand at 0.5×, 1× and 2×.
- Watch Fly-by for a couple of minutes, looking for black frames.
- Finish a ranked run and check the card, the leaderboard and Control's call.
- Try it on a real phone, both ways up, with the sound on.

## 14. Hosting

It is a static file, so any web host will do. Serve it over HTTPS.

- **On a WordPress site**, upload it to a folder on the server and link to it. Don't paste it into the editor, which may strip the scripts.
- **If the site has a content security policy**, it must allow inline scripts and styles, and scripts from `cdn.jsdelivr.net`.
- **To remove the CDN**, copy `three.module.min.js` and the add-ons it uses to your host, then update the two addresses in the import map near the top of the file. The add-ons are `Pass`, `EffectComposer`, `RenderPass`, `UnrealBloomPass` and `OutputPass`, along with the files they import.

A shared leaderboard would need a small online store and a check on submitted scores, because scores are currently worked out in the browser and can be edited there.

## 15. Known limits

- Scores stay on one device and can be edited by anyone who opens the browser's developer tools.
- The ranked run covers the same 5 km of canyon a little over five times.
- Rank thresholds have been checked against only one real player's score.
- Scores saved before the scoring change stay on the leaderboard. Any flown faster than 1× were paid more generously.
- Automated testing used one desktop browser engine at phone and desktop sizes, with simulated pilots. Real-device testing has been on one player's phone.
- The voices were checked with speech recognition. A few individual NATO words are less clear than the rest.
- It won't load offline, because of the CDN.

## 16. Troubleshooting

| Problem | Likely cause |
|---|---|
| "Three.js could not be loaded" | No connection, or the CDN is blocked |
| "This animation needs WebGL" | WebGL is off or not supported |
| No sound | Not tapped yet, muted, or the phone is on silent |
| Text but no voices | Radio voices is off |
| Picture turns soft, or the blur stops | The game has stepped down to keep up. Turn off low-power mode and reload |
| Scores have gone | Browsing data cleared, private browsing, or a different browser or address |

## 17. Credits and licences

| Item | Source | Terms |
|---|---|---|
| Three.js 0.170.0 | threejs.org | MIT |
| Jet model | ["F-15 Eagle"](https://www.summerengine.com/asset-store/f-15-eagle-b27fdc1f) by kaarosukamikazen, Summer Engine Asset Store, then repainted and re-packed | Marked "Free", which the store [defines as CC0](https://docs.summerengine.com/art-system/licensing): any use, no credit required |
| Pilot's voice | Generated with a Piper voice trained on the CSTR VCTK Corpus, University of Edinburgh | Corpus is CC BY 4.0, so credit is required |
| Control's voice | Generated with the Piper "cori" voice, trained on LibriVox recordings | Public domain recordings |
| Everything else: canyon, sea, bridges, cockpit, effects, sound | Written for this project | |

The jet's licence was checked on 27 December 2026. Its store page says it was generated by AI from a reference image, and doesn't say whose image that was. The licence covers only what the uploader had the right to give, so consider an original model if the game is ever sold. Keep a dated screenshot of the store page as a record.

Keep the voice credit in the code if you publish the game. For commercial use, check the pilot voice's terms as well: it was built on top of another Piper voice, "lessac", which has its own dataset licence.
