// shots.js — deterministic screenshot mode for Cliffside Circuit.
// ?shot=title|action|surge|finish&seed=7 renders exactly one fixed frame
// from a seeded RNG and sets window.__shotReady so a screenshot tool can
// wait for it. The frames are real renders of the game's own code.
import { TOTAL_LAPS, CAMERA_ZOOM } from './config.js';
import { createRace } from './race.js';
import { createCar } from './cars.js';
import { RIVALS, PLAYER_COLOR } from './config.js';
import { formatTime } from './random.js';

function baseState(state, track, seed) {
  state.track = track;
  state.time = seed * 1.7 + 3.2;
  state.shake = 0;
  state.particles = [];
  state.skids = [];
  state.boostFlash = 0;
  state.race = createRace();
  return state;
}

function placeOnTrack(track, car, s, lateral, speed) {
  const p = track.pointAt(s);
  const angle = track.tangentAt(s);
  const nx = Math.cos(angle + Math.PI / 2);
  const ny = Math.sin(angle + Math.PI / 2);
  car.x = p.x + nx * lateral;
  car.y = p.y + ny * lateral;
  car.angle = angle;
  car.speed = speed;
  car.s = s;
  car.sUnwrapped = s;
  car.nearestIdx = 0;
  car.steerVis = 0.12;
  return car;
}

function makeCars(track, playerS, playerSpeed, rivalSpecs) {
  const cars = [];
  const player = createCar({ name: 'You', color: PLAYER_COLOR }, track, playerS, 0, true);
  placeOnTrack(track, player, playerS, -8, playerSpeed);
  cars.push(player);
  for (const spec of rivalSpecs) {
    const def = RIVALS.find((r) => r.name === spec.name);
    const rival = createCar(def, track, spec.s, spec.lateral || 0, false);
    placeOnTrack(track, rival, spec.s, spec.lateral || 0, spec.speed);
    cars.push(rival);
  }
  return cars;
}

export function buildShotState(mode, seed, track) {
  const L = track.length;
  const state = {
    track,
    time: seed * 1.7 + 3.2,
    shake: 0,
    particles: [],
    skids: [],
    boostFlash: 0,
    race: createRace(),
    cars: [],
    camera: { x: 0, y: 0, zoom: 0.92 },
    audio: { ensure() {}, engine() {}, beep() {}, goTone() {}, chime() {}, jingle() {}, thud() {}, whoosh() {}, blip() {}, fanfare() {}, setMuted() {} },
    spawnDust() {},
  };
  baseState(state, track, seed);

  if (mode === 'title') {
    state.race.phase = 'title';
    // Three rivals cruise the loop behind the title panel.
    state.cars = makeCars(track, L * 0.12, 0, [
      { name: 'Mara', s: L * 0.31, speed: 260 },
      { name: 'Iko', s: L * 0.58, speed: 240 },
      { name: 'Sera', s: L * 0.82, speed: 280 },
    ]);
    const p = track.pointAt(L * 0.12);
    state.cars[0].x = p.x;
    state.cars[0].y = p.y;
    state.cars[0].angle = track.tangentAt(L * 0.12);
    state.cars[0].speed = 0;
  } else if (mode === 'action') {
    // Mid-race, lap 2/3, P2, 187 km/h on the seaside straight, a rival just
    // ahead and a boost pad glowing beside the car.
    state.race.phase = 'race';
    state.race.time = 96.4;
    state.race.lapStart = 71.2;
    state.race.lastLap = 74.1;
    state.race.bestLap = 72.8;
    state.race.position = 2;
    state.cars = makeCars(track, L * 0.86, 340, [
      { name: 'Sera', s: L * 0.86 + 95, lateral: 14, speed: 352 },
      { name: 'Mara', s: L * 0.86 - 260, lateral: -12, speed: 330 },
      { name: 'Iko', s: L * 0.86 - 520, lateral: 10, speed: 318 },
    ]);
    state.cars[0].lap = 2;
    state.cars[0].cpIndex = 5;
    state.cars[0].sUnwrapped = L + L * 0.86;
    state.cars[0].progress = state.cars[0].sUnwrapped;
    for (let i = 1; i < state.cars.length; i++) {
      // Rivals are on lap 2 too, spread just behind and ahead of the player.
      state.cars[i].sUnwrapped = L + state.cars[i].s;
      state.cars[i].progress = state.cars[i].sUnwrapped;
      state.cars[i].cpIndex = 5;
    }
    state.cars[1].sUnwrapped = L + L * 0.86 + 95;
    state.cars[1].progress = state.cars[1].sUnwrapped;
    state.cars[1].cpIndex = 5;
    // Dust puffs behind the player from the hairpin fight.
    state.particles.push(
      { x: state.cars[0].x - 60, y: state.cars[0].y + 26, life: 0.7, max: 1, size: 9, kind: 'dust' },
      { x: state.cars[0].x - 90, y: state.cars[0].y - 18, life: 0.5, max: 1, size: 12, kind: 'dust' },
    );
  } else if (mode === 'surge') {
    // Final lap, P1 by a nose on the start/finish straight, 204 km/h, boost
    // active, dust from the hairpin behind.
    state.race.phase = 'race';
    state.race.time = 218.6;
    state.race.lapStart = 146.3;
    state.race.lastLap = 72.3;
    state.race.bestLap = 72.044;
    state.race.position = 1;
    state.cars = makeCars(track, L * 0.985, 371, [
      { name: 'Sera', s: L * 0.985 + 34, lateral: 22, speed: 368 },
      { name: 'Mara', s: L * 0.985 - 210, lateral: -18, speed: 355 },
      { name: 'Iko', s: L * 0.985 - 430, lateral: 12, speed: 348 },
    ]);
    state.cars[0].lap = 3;
    state.cars[0].cpIndex = 9;
    state.cars[0].sUnwrapped = 2 * L + L * 0.985;
    state.cars[0].progress = state.cars[0].sUnwrapped;
    state.cars[0].boost = 1.4;
    for (let i = 1; i < state.cars.length; i++) {
      // Lap 3: every rival's unwrapped progress is two full laps plus its
      // position on this lap, so the P1 fight reads honestly on the HUD.
      state.cars[i].sUnwrapped = 2 * L + state.cars[i].s;
      state.cars[i].progress = state.cars[i].sUnwrapped;
      state.cars[i].cpIndex = 9;
    }
    state.cars[1].sUnwrapped = 2 * L + L * 0.985 + 34;
    state.cars[1].progress = state.cars[1].sUnwrapped;
    state.particles.push(
      { x: state.cars[0].x - 40, y: state.cars[0].y + 20, life: 0.8, max: 1, size: 8, kind: 'boost' },
      { x: state.cars[0].x - 70, y: state.cars[0].y - 14, life: 0.6, max: 1, size: 10, kind: 'boost' },
      { x: state.cars[0].x - 120, y: state.cars[0].y + 30, life: 0.5, max: 1, size: 11, kind: 'dust' },
    );
    state.skids.push({ x1: state.cars[0].x - 130, y1: state.cars[0].y - 8, x2: state.cars[0].x - 70, y2: state.cars[0].y - 6, life: 5 });
  } else if (mode === 'finish') {
    // Results screen: P1, total 3:41.208, best lap 1:12.044.
    state.race.phase = 'results';
    state.race.position = 1;
    state.race.totalTime = 221.208;
    state.race.bestLap = 72.044;
    state.race.lastLap = 73.044;
    state.race.lapTimes = [73.901, 74.263, 73.044];
    state.cars = makeCars(track, L * 0.02, 0, [
      { name: 'Sera', s: L * 0.02 + 60, lateral: 20, speed: 0 },
      { name: 'Mara', s: L * 0.02 - 40, lateral: -20, speed: 0 },
      { name: 'Iko', s: L * 0.02 - 120, lateral: 18, speed: 0 },
    ]);
    state.cars[0].finishTime = 221.208;
    state.cars[1].finishTime = 222.431;
    state.cars[2].finishTime = 224.902;
    state.cars[3].finishTime = 227.315;
    state.cars[0].lap = 3;
    state.cars[0].cpIndex = 12;
  } else {
    return null;
  }

  // Camera follows the player car.
  const player = state.cars[0];
  const zoom = CAMERA_ZOOM;
  state.camera = {
    x: Math.max(-40, Math.min(2600 - 1280 / zoom + 40, player.x - 1280 / 2 / zoom)),
    y: Math.max(-40, Math.min(1700 - 720 / zoom + 40, player.y - 720 / 2 / zoom)),
    zoom,
  };
  return state;
}

export { formatTime };
