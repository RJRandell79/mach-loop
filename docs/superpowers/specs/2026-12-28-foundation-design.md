# Mach Loop: foundation design

28 December 2026. Status: **approved 28 December 2026. Stages 1 and 2 are built, and so is the ghost from stage 3.** [Status](../../Status.md) has the latest. Covers stage 1 in full and fixes the shape stage 2 will plug into.

## Why

Canyon Run worked as a prototype in a single HTML file. The game now needs room for more aircraft, real places, landings, training, a logbook and game modes. That means separate systems, and aircraft that can fly anywhere over a real map instead of along a set path.

The canyon is not being replaced. It becomes the first run in the new game.

## Stages

| Stage | What you can play at the end |
|---|---|
| **1. Canyon moves in** | Canyon Run, from the new project, playing exactly as it does now |
| **2. Mach Loop** | The F-15 flying freely over the real Mach Loop, with one timed, scored lap |
| 3. Reasons to return | Game modes, training, pilot logbook, personal-best ghost |
| 4. More places | Lake District, then the Scottish Highlands |
| 5. More aircraft | Typhoon, F-35 and others |
| 6. Landings | Runways, then a carrier |

Each stage gets its own short design before it's built. Landings come last because slow flight is the hardest part of the flying to get right.

## Stage 1: what's in and out

**In**

- The project, its build and its automatic checks
- The canyon game split into the folders below
- A place to choose a run, ready for a second one
- A single-file build, so each version can still be opened on a phone

**Out**

- Any change to how the canyon looks, sounds, flies or scores
- Free flight, real terrain, new aircraft and the ghost

**It has failed if** the canyon feels different, runs slower on a phone, or adding a second run means editing canyon code.

## Approaches considered

1. **Move the canyon in first, then add free flight beside it. Recommended.** Keeping the canyon means none of its code is wasted. There's something playable from the first stage, and the original is there to compare against, so mistakes in the move show up straight away. It costs one stage before any new scenery appears.
2. **New core first, canyon brought back later.** Reaches real terrain sooner, but the shared parts get shaped around one place only, and the canyon is likely to need rework to fit back in. This was the earlier recommendation, when the canyon was going to stay behind as a prototype.
3. **Free flight everywhere, canyon included.** One way of flying to maintain, but it changes how the canyon plays and makes every saved score meaningless.

## Two ways to fly

Each run says which one it uses.

- **Guided:** today's canyon flying. The run has a centre line and edges, and the jet is eased back from them.
- **Free:** position and heading anywhere on a map, with nothing holding you in. Arrives in stage 2.

Both take the same stick input and give back the same description of the aircraft: position, direction, bank, speed and G. Cameras, sound, effects, cockpit and G-force read only that, so they work with either.

The canyon could offer free flight later as an expert option, with its own leaderboard.

## Folders

```
src/
  core/        start-up, main loop, clock, shared types, saved data
  input/       touch stick, keyboard, inverted climb setting
  aircraft/    one folder per aircraft: model, paint, moving parts, cockpit
  flight/      guided.js now, free.ts in stage 2, G-force shared by both
  geography/   where things are: map positions, height data loading (stage 2)
  terrain/     what the ground looks like: rock, water, trees, ground height
  weather/     sky, sun, haze
  effects/     vapour, spray, flames, motion blur, G-force greying
  missions/    the runs: canyon/ now, mach-loop/ in stage 2
  scoring/     points, multiplier, ranks, leaderboard
  career/      callsign now, logbook in stage 3
  audio/       engine, wind, radio voices
  cameras/     chase, cockpit, fly-by
  ui/          title screen, racing screen, results
tools/         prepares height data, run by hand and never shipped
tests/
prototype/     canyon-run.html as it stands today, for comparison
```

`core/`, `input/` and `effects/` are additions to the original list. The rest is as proposed.

### Rules between folders

- `flight/` knows nothing about scoring, runs or the screen.
- `scoring/` is told what happened ("passed under the arch, 11 m clear"). It never measures the world itself.
- A run supplies its world, route, points table, radio lines and way of flying. Nothing outside `missions/canyon/` may mention the canyon.
- An aircraft is described by data plus a model. Adding one shouldn't touch `flight/`.

### What a world has to provide

| | Canyon | Mach Loop |
|---|---|---|
| Ground height at a point | Generated | Ordnance Survey data |
| Things to fly under or hit | 5 bridges, repeated | To be designed |
| Scenery to draw nearby | Repeats every 5 km | Map squares loaded around you |
| Guide line and edges | Yes | None |

## Technical choices

These are my calls. Say if you'd do any differently.

- **Vite** for the build. webpack would also work, but needs more setting up for the same result.
- **TypeScript for new code.** Code moved from the prototype stays JavaScript until it's next changed, so the move itself stays easy to check.
- **Three.js stays at 0.170.0** for stage 1, because some effects patch its internals. Upgrading is a separate job.
- **Model and voices become ordinary files** instead of text inside the page. The single-file build folds them back in.
- **Metres throughout.** For real places, x is east and z is south, measured from a fixed point on the National Grid.
- **Saved scores are kept per run.** If the browser holds Canyon Run scores at the same address, they're brought across.

## How we'll know stage 1 is right

- The simulated pilots fly both versions with the same random numbers. Scores must match.
- Pictures from both versions at fixed points, in all three views and both phone directions, must match by eye.
- Checks for black frames, passing through rock, sound and the leaderboard are carried over.
- Drawing work per frame (shapes and draw calls) is no higher than the prototype's.
- You fly it on your phone and it feels the same.

## Stage 2, in outline

- **Area:** 30 km by 40 km of mid-Wales, from the coast at Barmouth and Tywyn to beyond Dinas Mawddwy. That leaves room to fly in from the sea, as the canyon does.
- **Data:** OS Terrain 50, twelve 10 km squares: SH60, SH61, SH62, SH70, SH71, SH72, SH80, SH81, SH82, SN69, SN79, SN89. At one height every 50 m that is 480,000 heights, just under 1 MB before compression.
- **Detail:** a 50 m grid looks soft at low level. The valley floors and sides can be sharpened later with the Welsh laser survey.
- **Credit required:** "Contains OS data © Crown copyright and database right 2026".

**Still to decide before stage 2:** how real the free flying should be. The proposal is in between arcade and simulator: climbs and hard turns cost speed, hitting a hill ends the run, and the stick stays forgiving. It doesn't affect stage 1.
