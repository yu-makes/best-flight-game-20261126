# Valley Wings

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/c/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/yu-makes/best-flight-game-20261126/rank.svg)](https://make.fun/c/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/yu-makes/best-flight-game-20261126/reward.svg)](https://make.fun/c/best-flight-game-20261126-0057)

A complete little flight game in vanilla JavaScript — no engine, no libraries, no build
step. You fly a high-wing propeller tourer from a chase camera over a procedurally built
valley at dusk: rolling hills in long shadow, a river winding down the valley floor, a
village, farms, tree-covered slopes and snow-capped peaks catching the last pink light
on the horizon.

**The sorties:** the mission-select menu offers three. **Ring Run** threads all eight
glowing rings in order — each pass scores by how close to the centre you cross — then
comes home to land on the runway. **Time Trial** flies the same course against the
clock, par 2:30, with a landing bonus for beating it. **Landing Drill** starts you on
final approach and judges the touchdown itself. A gentle, straight touchdown earns the
landing bonus; a rough one costs you. Mind the fuel gauge, and mind your speed: drop
below the stall and the wing gives up, the nose drops, and the ground comes up to meet
you.

Entered in the make.fun bounty
[Best Flight Game (best-flight-game-20261126-0057)](https://make.fun/c/best-flight-game-20261126-0057).

## How to fly

| Control | Keys |
| --- | --- |
| Choose a sortie | ↑ / ↓ or W / S, then Enter / Space / click (or press 1, 2, 3) |
| Pitch | Mouse, ↑ / ↓ or W / S |
| Roll & turn | Mouse, ← / → or A / D |
| Throttle | Shift / Ctrl, Q / E, or the mouse wheel |
| Pause | P or Esc |
| Fly again | R |
| Back to the menu | Esc (from the crash or debrief screen) |

The cockpit is always in front of you: airspeed, artificial horizon, altimeter and
compass gauges — each with a boxed digital readout — a fuel tank and throttle readout,
and a HUD with altitude, speed and heading plus a mission panel carrying the current
objective and its progress, the score, the fuel state and the clock, and a steering cue
to the next target.

## Run it locally

You need Node.js 22 or later. There is nothing to install.

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Then open <http://localhost:8080> in a desktop browser and pick a sortie.

To produce the competition hand-in (the game, the screenshots and `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the page; `game/css/style.css` — the page shell.
- `game/src/` — the game itself, one job per file:
  - `main.js` — boot, the fixed-step loop, the screen state machine
  - `config.js` — world, flight-model and course tuning
  - `random.js` — seeded randomness and the value-noise field
  - `terrain.js` — the heightfield valley, river carve, runway, scenery placement
  - `render3d.js` — the software 3D renderer: chase camera, projection, polygon queue
  - `world.js` — sky, terrain mesh, river, runway, trees, houses, clouds, rings
  - `aircraft.js` — the propeller tourer as flat-shaded polygons
  - `flight.js` — the flight model: throttle, lift, stall, fuel, ground roll
  - `course.js` — the ring course, pass detection, touchdown judging, scoring
  - `instruments.js` — the lit gauge cluster: airspeed, horizon, altimeter, compass
  - `hud.js` — the head-up display: ALT / SPD / HDG, the mission panel, warnings
  - `input.js` — keyboard and mouse controls
  - `audio.js` — WebAudio engine, wind, chimes and thuds, synthesised live
  - `screens.js` — the mission-select menu, pause, crash and flight-complete panels
  - `shots.js` — the deterministic `?shot=1..4` screenshot scenes
- `main.ts` — the hand-in program; `vendor/makefun-game.ts` — the make.fun dossier library.
- `screenshots/` — four captures of the game running, taken with headless Chrome.

## License

MIT — see `LICENSE`.
