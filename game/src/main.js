// main.js — game loop and entry point for Cliffside Circuit.
// Fixed 1/60s timestep, live play from a time-based seed, and the ?shot=
// deterministic mode that renders one fixed frame and stops.
import { VIEW_W, VIEW_H, PLAYER_COLOR, RIVALS, CAMERA_ZOOM } from './config.js';
import { mulberry32, clamp, randomSeed } from './random.js';import { buildTrack } from './track.js';
import { createCar, stepCar, resolveCollisions } from './cars.js';
import { rivalControl } from './ai.js';
import { createRace, resetRace, updateRace } from './race.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { render, computeCamera } from './render.js';
import { buildShotState } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');
// Shot mode pins the seed (7) for reproducible frames; live play seeds
// the scenery from the clock.
const seed = parseInt(params.get('seed') || String(randomSeed()), 10) || 7;

const track = buildTrack(seed);
const audio = createAudio();
const input = createInput(canvas);

const state = {
  track,
  audio,
  time: 0,
  shake: 0,
  boostFlash: 0,
  particles: [],
  skids: [],
  race: createRace(),
  cars: [],
  camera: { x: 0, y: 0, zoom: CAMERA_ZOOM },
  spawnDust(x, y, kind) {
    if (state.particles.length > 220) return;
    state.particles.push({
      x: x + (Math.random() - 0.5) * 10,
      y: y + (Math.random() - 0.5) * 10,
      life: 0.9,
      max: 0.9,
      size: 5 + Math.random() * 6,
      kind,
    });
  },
};

function freshCars() {
  const L = track.length;
  state.cars = [
    createCar({ name: 'You', color: PLAYER_COLOR }, track, L - 34, -30, true),
    createCar(RIVALS[0], track, L - 34, 30, false),
    createCar(RIVALS[1], track, L - 86, -30, false),
    createCar(RIVALS[2], track, L - 86, 30, false),
  ];
}

function update(dt) {
  const race = state.race;
  state.time += dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
  if (state.boostFlash > 0) state.boostFlash -= dt;
  for (const p of state.particles) p.life -= dt;
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const s of state.skids) s.life -= dt;
  state.skids = state.skids.filter((s) => s.life > 0);
  for (const pad of track.pads) if (pad.cooldown > 0) pad.cooldown -= dt;

  if (input.pressed('KeyM')) {
    audio.ensure();
    audio.setMuted(!audio.muted);
  }

  if (race.phase === 'title') {
    // Ambience: rivals cruise the loop behind the title panel.
    for (let i = 1; i < state.cars.length; i++) {
      const car = state.cars[i];
      const control = rivalControl(car, dt, track, state.time, state.cars[0].progress);
      stepCar(car, control, dt, track, state);
    }
    if (input.pressed('Enter') || input.pressed('Space')) {
      audio.ensure();
      audio.startJingle();
      resetRace(state, track);
    }
    return;
  }

  if (input.pressed('KeyP') && (race.phase === 'race' || race.phase === 'countdown')) {
    race.paused = !race.paused;
  }
  if (input.pressed('KeyR')) {
    input.reset();
    freshCars();
    resetRace(state, track);
    return;
  }
  if (race.paused) return;

  if (race.phase === 'countdown') {
    // Cars hold on the grid; rev the engine.
    audio.engine(0.08, false, true);
    updateRace(state, dt, track);
    return;
  }

  if (race.phase === 'results') {
    audio.engine(0, false, false);
    if (input.pressed('Enter')) {
      freshCars();
      resetRace(state, track);
    }
    return;
  }

  // Racing: player input, rival AI, collisions, lap logic.
  const player = state.cars[0];
  const drive = input.drive(player.angle, player.x, player.y, state.camera);
  const prevX = player.x;
  const prevY = player.y;
  stepCar(player, drive, dt, track, state);
  // Skid marks on hard cornering.
  if (Math.abs(drive.steer) > 0.75 && Math.abs(player.speed) > 240) {
    state.skids.push({
      x1: prevX - Math.cos(player.angle) * 14, y1: prevY - Math.sin(player.angle) * 14,
      x2: player.x - Math.cos(player.angle) * 14, y2: player.y - Math.sin(player.angle) * 14,
      life: 6,
    });
    if (state.skids.length > 160) state.skids.splice(0, state.skids.length - 160);
  }
  for (let i = 1; i < state.cars.length; i++) {
    const car = state.cars[i];
    if (car.finished) {
      stepCar(car, { throttle: 0.4, steer: 0 }, dt, track, state);
      continue;
    }
    stepCar(car, rivalControl(car, dt, track, state.time, player.progress), dt, track, state);
  }
  resolveCollisions(state.cars, state);
  updateRace(state, dt, track);
  audio.engine(clamp(Math.abs(player.speed) / 545, 0, 1), player.boost > 0, true);

  // Camera follows the player smoothly.
  const target = computeCamera(state);
  state.camera.x += (target.x - state.camera.x) * Math.min(1, dt * 5);
  state.camera.y += (target.y - state.camera.y) * Math.min(1, dt * 5);
  state.camera.zoom = target.zoom;
}

if (shotMode) {
  // Deterministic single frame: build the fixed state, paint once, signal.
  const shot = buildShotState(shotMode, seed, track);
  if (shot) {
    shot.audio = audio;
    render(ctx, shot);
    window.__shotReady = true;
  } else {
    document.title = 'Unknown shot: ' + shotMode;
  }
} else {
  freshCars();
  // Title ambience: rivals start spread around the loop.
  const L = track.length;
  state.cars[1].sUnwrapped = L * 0.31;
  state.cars[1].s = L * 0.31;
  state.cars[2].sUnwrapped = L * 0.58;
  state.cars[2].s = L * 0.58;
  state.cars[3].sUnwrapped = L * 0.82;
  state.cars[3].s = L * 0.82;
  const places = [L * 0.31, L * 0.58, L * 0.82];
  for (let i = 1; i < state.cars.length; i++) {
    const p = track.pointAt(places[i - 1]);
    state.cars[i].x = p.x;
    state.cars[i].y = p.y;
    state.cars[i].angle = track.tangentAt(places[i - 1]);
    state.cars[i].speed = 260;
  }
  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 60;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 5) {
      update(STEP);
      acc -= STEP;
      n++;
    }
    render(ctx, state);
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

export { state, track };

// Playtest hook: exposes the live state (car speeds, lap, phase) so an
// automated harness can drive the game and assert on it. Harmless in play.
window.__cliffside = { state, track };
