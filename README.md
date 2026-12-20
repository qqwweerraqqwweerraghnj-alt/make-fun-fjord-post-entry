# FJORD POST — Arctic Air Mail

![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)
![rank](https://make.fun/badge/best-flight-game-20261220-1200/qqwweerraqqwweerraghnj-alt/make-fun-fjord-post-entry/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261220-1200/qqwweerraqqwweerraghnj-alt/make-fun-fjord-post-entry/reward.svg)

An entry for the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261220-1200).

## The game

Polar night is coming and one twin-float seaplane keeps the fjord villages
in mail. Five sorties up the same arctic fjord — dawn, the supply-ship
scoop, a dusk delivery, a blizzard run and an aurora-night finale — each
ending the way floatplane days end: on the water.

- **A working fjord, not a backdrop** — snow mountains and a glacier tongue,
  ice floes and bergs, the red cabins and jetty of Rodvig, a lighthouse with
  a sweeping beam, pine shores, and the supply ship *Kvitbjorn* steaming up
  the channel with your crate hanging from its stern crane.
- **Jobs with a loop** — thread light-pillar gates (aurora columns at
  night), ride thermals for lift and combo, scoop the crate off the moving
  ship at low speed, parachute it onto the jetty, then judge a water
  landing by speed and sink rate. Fuel, hull, stall, wind and blizzard
  gusts all bite.
- **The plane** — teal fuselage, cream high wing with red tips, red twin
  floats on struts, prop blur disc, nav lights, spray and wake particles,
  a cargo crate slung underneath once scooped. Chase view or a lit cockpit
  (C) with working gauges.
- **HUD** — dark glass panels: objective banner with steering chevron and
  distance, compass tape, speed/altitude/heading, score and combo, fuel
  and hull bars, and a fjord-chart minimap showing village, ship, objective
  and you.
- **Scoring** — gate quality, scoop and bullseye bonuses, touchdown bonus,
  combo multiplier to ×3, fuel/hull leftovers, S–D debrief grade, sorties
  unlock and bests persist locally.
- **Sound** — synthesized WebAudio engine and chimes; no audio files.
- **Offline** — plain static files, classic scripts, no libraries, no
  network requests. Open `game/index.html` in a desktop browser, or on a
  phone: drag to steer, BOOST / BRAKE / DROP / CAMERA buttons on screen.

## Controls

| Input | Action |
| --- | --- |
| Arrow keys / WASD | bank, climb, dive |
| Shift | boost (also lifts you off the water) |
| Space | brake |
| F | drop cargo |
| Mouse / touch drag | steer |
| C | cockpit / chase view |
| P / Esc | pause |
| M | mute |
| 1–5 / Enter | pick a sortie on the title screen |

## Layout

- `game/` — the playable game (`index.html`, `assets/styles.css`,
  `src/*.js`, one clear job per file: core, world, render, hud, game, boot).
  The renderer projects the 3D scene into a draw list; the browser paints
  it on canvas and `tools/raster.js` rasterises the identical list, which
  is how the screenshots were taken — real renders of the game's own code.
- `main.ts` — Node 22 entry that copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via the vendored library.
- `vendor/makefun-game.ts` — make.fun kit library, copied unchanged.
- `screenshots/` — four renders: aurora gate, ship scoop, cockpit, dusk
  touchdown.
- `tools/` — `test.js` flies all five sorties with an autopilot;
  `make-shots.js` retakes the screenshots.

## Run the entry program

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
node tools/test.js        # autopilot: all five sorties, landed
node tools/make-shots.js  # retake screenshots/
```

MIT licensed; see `LICENSE`.
