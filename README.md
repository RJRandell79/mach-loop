# Mach Loop

Low-level jet flying in the browser, built with Three.js.

There's one run so far. **Canyon Run** starts out at sea, then takes an F-15 through five laps of a canyon and under 27 bridges. Next is free flight over the real Mach Loop in Wales, from Ordnance Survey height data.

## Getting started

You'll need Node 22 or later.

```
npm install
npm run dev            # play while you work, at http://localhost:5173
npm run build          # the site, in dist/
npm run build:single   # one file that opens on its own, in dist-single/index.html
```

`dist/` uses relative addresses, so it can be hosted in any folder.

## How it fits together

| Folder | What's in it |
|---|---|
| `core/` | Main loop, drawing, shared state, saved data, messages between systems |
| `input/` | Touch stick and keyboard |
| `aircraft/` | One folder per aircraft: model, paint, moving parts, cockpit |
| `flight/` | Guided flight, G-force, the pilot's position |
| `terrain/` | Rock and soil textures, lit materials, trees and boulders |
| `weather/` | Sun, sky and haze |
| `effects/` | Vapour, spray, dust, glow, motion blur |
| `missions/` | The runs, starting and restarting them, and the demo |
| `scoring/` | Points, multiplier, ranks, leaderboard |
| `career/` | Callsign. The logbook will go here |
| `audio/` | Engine and wind sounds, radio voices |
| `cameras/` | Chase, cockpit and fly-by |
| `ui/` | Title, racing screen, results |

Three rules keep them apart. `npm test` checks the imports behind the first two:

- Only `missions/canyon/` knows about the canyon. Everything else asks the current `world` or `mission`.
- `flight/` never mentions scoring, runs or the screen. `scoring/` never mentions the screen or measures the world.
- Systems pass on news with `emit` and `on` in `core/events.ts`, so the sender doesn't need to know who's listening.

`core/types.ts` describes everything a world, a run and a gate must provide. It's the best place to start reading.

### Adding a run

1. Make a folder in `missions/` that exports a `Mission`: its world, rules, points, ranks and radio lines.
2. Add it to `RUNS` in `missions/index.js`.

Open it with `?run=its-name`. The title screen doesn't have a chooser yet, because there's only one run.

Only guided flight exists today, so a new world needs a `guide` line to follow. Free flight will remove that.

### Changing how it plays

| To change | Look in |
|---|---|
| Points, ranks, target time | `missions/canyon/rules.js` |
| How much speed pays, how long the multiplier lasts | Top of `scoring/run.js` |
| Pull down to climb, or push | `PULL_TO_CLIMB` in `flight/guided.js` |
| When you black out | `flight/load.js` |
| Radio lines | `missions/canyon/radio.js`. New words also need recording in `audio/voices.mp3` |

## Checks

```
npm test                               # scoring, saved scores and the rules above, in a second
npx playwright install chromium        # once, before the slower checks
npm run test:play                      # simulated pilots fly the original and this version: scores and paths must match
node tests/play/pictures.mjs           # 30 pictures of each, compared pixel by pixel
node tests/play/session.mjs            # every screen, with real taps and keys
npm run types
```

To use a browser you already have, set `CHROMIUM_PATH`.

`prototype/` holds the original single-file game that the slower checks compare against. Once the canyon is meant to change, update or retire those comparisons.

## Saved data

Callsign, settings and scores stay in the player's browser. Each run has its own leaderboard. Scores from the single-file version are picked up if the game is opened at the same address.

## Credits

| | Source | Terms |
|---|---|---|
| Three.js 0.170.0 | threejs.org | MIT |
| F-15 model | ["F-15 Eagle"](https://www.summerengine.com/asset-store/f-15-eagle-b27fdc1f) by kaarosukamikazen, repainted and re-packed | Listed as "Free", which the store [defines as CC0](https://docs.summerengine.com/art-system/licensing). It was AI-generated from a reference image whose source isn't given |
| Pilot's voice | Piper voice trained on the CSTR VCTK Corpus, University of Edinburgh | CC BY 4.0, **credit required** |
| Control's voice | Piper "cori" voice, trained on LibriVox recordings | Public domain |

The pilot's voice was built on another Piper voice, "lessac", which has its own terms. Check those before any commercial use.
