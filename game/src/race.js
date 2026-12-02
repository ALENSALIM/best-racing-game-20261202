// race.js — laps, checkpoints, live position, timing and race flow.
// A lap counts only after the 4 checkpoints are passed in order around the
// loop (checkpoint 0 is the start/finish line), so cutting a corner cannot
// cheat a lap. Position comes from lap + checkpoint progress + arc distance.
import { TOTAL_LAPS } from './config.js';
import { formatTime } from './random.js';

export function createRace() {
  return {
    phase: 'title', // title | countdown | race | results
    paused: false,
    countdown: 0,
    countdownShown: 3,
    time: 0,
    lapStart: 0,
    lapTimes: [],
    lastLap: null,
    bestLap: null,
    totalTime: null,
    position: 4,
    positionFlash: 0,
    flashText: '',
    winner: null,
  };
}

export function resetRace(state, track) {
  const L = track.length;
  const grid = [0, 1, 2, 3];
  state.cars.forEach((car, i) => {
    const slot = grid[i];
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const s = L - 34 - row * 52;
    const lateral = col === 0 ? -30 : 30;
    const p = track.pointAt(s);
    const angle = track.tangentAt(s);
    const nx = Math.cos(angle + Math.PI / 2);
    const ny = Math.sin(angle + Math.PI / 2);
    car.x = p.x + nx * lateral;
    car.y = p.y + ny * lateral;
    car.angle = angle;
    car.speed = 0;
    car.s = s;
    car.sUnwrapped = s - L; // grid sits just behind the line: s<0 until crossed
    car.nearestIdx = 0;
    car.boost = 0;
    car.lap = 1;
    car.cpIndex = 0;
    car.progress = car.sUnwrapped;
    car.finished = false;
    car.finishTime = null;
  });
  const race = state.race;
  race.phase = 'countdown';
  race.countdown = 3.6;
  race.countdownShown = 4;
  race.time = 0;
  race.lapStart = 0;
  race.lapTimes = [];
  race.lastLap = null;
  race.bestLap = null;
  race.totalTime = null;
  race.position = 4;
  race.positionFlash = 0;
  race.flashText = '';
  race.winner = null;
  state.particles.length = 0;
  state.skids.length = 0;
}

export function updateRace(state, dt, track) {
  const race = state.race;
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    const shown = Math.ceil(race.countdown - 0.6);
    if (shown !== race.countdownShown && shown >= 0) {
      race.countdownShown = shown;
      if (shown > 0) state.audio.beep(440, 0.12);
      else state.audio.goTone();
    }
    if (race.countdown <= 0) {
      race.phase = 'race';
      race.time = 0;
      race.lapStart = 0;
    }
    return;
  }
  if (race.phase !== 'race') return;

  race.time += dt;
  const L = track.length;
  const player = state.cars[0];

  // Checkpoint / lap progression from unwrapped arc distance.
  const target = (player.cpIndex + 1) * (L / 4);
  if (player.sUnwrapped >= target) {
    player.cpIndex += 1;
    if (player.cpIndex % 4 === 0 && player.cpIndex > 0) {
      const lapTime = race.time - race.lapStart;
      race.lapTimes.push(lapTime);
      race.lastLap = lapTime;
      if (race.bestLap === null || lapTime < race.bestLap) race.bestLap = lapTime;
      race.lapStart = race.time;
      player.lap = Math.min(TOTAL_LAPS, player.cpIndex / 4 + 1);
      race.flashText = 'LAP ' + player.lap;
      race.positionFlash = 1.4;
      if (player.cpIndex < TOTAL_LAPS * 4) state.audio.jingle();
      else state.audio.chime();
    } else {
      state.audio.chime();
    }
    if (player.cpIndex >= TOTAL_LAPS * 4) {
      player.finished = true;
      player.finishTime = race.time;
      race.totalTime = race.time;
      race.phase = 'results';
      state.audio.fanfare();
    }
  }

  // Rivals keep their own checkpoint counts so position is honest.
  for (const car of state.cars) {
    if (car.isPlayer) continue;
    const t = (car.cpIndex + 1) * (L / 4);
    if (car.sUnwrapped >= t) {
      car.cpIndex += 1;
      if (car.cpIndex >= TOTAL_LAPS * 4 && !car.finished) {
        car.finished = true;
        car.finishTime = race.time;
      }
    }
  }

  // Live position: most progress wins; finished cars keep their order.
  const order = [...state.cars].sort((a, b) => {
    const fa = a.finished ? 1e9 - (a.finishTime || 0) : a.progress;
    const fb = b.finished ? 1e9 - (b.finishTime || 0) : b.progress;
    return fb - fa;
  });
  const pos = order.indexOf(player) + 1;
  if (pos < race.position) {
    race.flashText = 'P' + pos + '!';
    race.positionFlash = 1.4;
    state.audio.blip();
  }
  race.position = pos;
  if (race.positionFlash > 0) race.positionFlash -= dt;
}

export function lapDisplay(race, player) {
  return Math.min(TOTAL_LAPS, Math.max(1, player.lap));
}

export { formatTime };
