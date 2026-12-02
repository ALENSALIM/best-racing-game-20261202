# Cliffside Circuit

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/ALENSALIM/best-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/ALENSALIM/best-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An original top-down 2D racing game. Drive the **Aurelia GT**, a sunset-orange
single-seater, on the **Sunset Coast Circuit**: a cliffside loop above a blue
sea, red-and-white kerbs, a checkered start/finish straight, palm shadows on
the asphalt, and the sun low over the water. Three rival cars share the grid.
Three laps. Beat them to the line.

## How to play

Steer with arrow keys / WASD (or hold the mouse to steer toward the pointer),
hold Up to accelerate, brake with Down, and finish 3 laps before Mara, Iko
and Sera do. A lap counts only after passing all 4 checkpoints in order, so
cutting a corner cannot cheat a lap. Three glowing cyan boost pads on the
straights give a 2-second speed surge. Grass and sand slow you hard; the sea
and the cliff walls are solid and bounce you back.

- **Enter** — start from the title screen
- **Arrows / WASD** — steer and pedal (mouse steers while held)
- **P** — pause, **M** — mute, **R** — restart instantly

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

No build step, no network requests, no external assets: everything is drawn
and sounded procedurally in code (WebAudio synth, canvas vector art).

## Screenshots

All four are real renders of the game's own `?shot=` mode (seed 7),
1280×720 each:

- `1-action.jpg` — mid-race, lap 2/3, P2, 187 km/h on the seaside straight
- `2-title.jpg` — title screen with rivals cruising behind it
- `3-surge.jpg` — final lap, P1, 204 km/h, boost active on the start straight
- `4-finish.jpg` — results screen: P1, total 3:41.208, best lap 1:12.044

## Files

- `game/src/config.js` — constants: physics, track data, colours, scoring
- `game/src/random.js` — seeded RNG (mulberry32) and helpers
- `game/src/audio.js` — WebAudio synth: engine, boost, chimes, fanfare
- `game/src/input.js` — keyboard + mouse state
- `game/src/track.js` — centreline, checkpoints, boost pads, scenery
- `game/src/cars.js` — player + rival physics, collisions, off-track
- `game/src/ai.js` — rival racing-line driving with per-car pace
- `game/src/race.js` — laps, checkpoints, position, timing, countdown
- `game/src/render.js` — canvas drawing: world, cars, HUD, screens
- `game/src/shots.js` — deterministic `?shot=` frames for screenshots
- `game/src/main.js` — game loop, fixed timestep, shot-mode entry
- `main.ts` — entrypoint: copies `game/` + `screenshots/` and writes `dossier.json`

## License

MIT — see [LICENSE](LICENSE).
