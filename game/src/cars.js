// cars.js — player and rival car physics for Cliffside Circuit.
// Arcade handling: acceleration and braking, steering that bites harder at
// low speed and drifts a little at high speed, gentle lateral grip, hard
// slowdown off the asphalt, and solid sea/cliff walls that bounce the car
// back instead of trapping it. Boost pads add a timed top-speed lift.
import {
  PLAYER_ACCEL, PLAYER_BRAKE, PLAYER_REVERSE_MAX, PLAYER_TOP_SPEED,
  PLAYER_TOP_BOOST, PLAYER_TURN, OFFTRACK_FACTOR,
  BOOST_DURATION, BOOST_PAD_RECHARGE, CAR_RADIUS,
  TRACK_HALF, RUNOFF,
} from './config.js';
import { clamp } from './random.js';

export function createCar(def, track, s, lateral, isPlayer) {
  const p = track.pointAt(s);
  const angle = track.tangentAt(s);
  const nx = Math.cos(angle + Math.PI / 2);
  const ny = Math.sin(angle + Math.PI / 2);
  return {
    name: def.name,
    color: def.color,
    isPlayer,
    x: p.x + nx * lateral,
    y: p.y + ny * lateral,
    angle,
    speed: 0,
    steerVis: 0,
    s,
    sUnwrapped: s,
    nearestIdx: 0,
    offTrack: false,
    boost: 0,
    boostPadAt: -1,
    lap: 1,
    cpIndex: 0,
    progress: s,
    finished: false,
    finishTime: null,
    pace: def.pace || PLAYER_TOP_SPEED,
    corner: def.corner || 0.9,
    wobble: def.wobble || 0,
    straight: def.straight || 1,
    phase: Math.random() * Math.PI * 2,
    // Per-car boost-pad recharge: every car gets its own pad, so a rival
    // crossing a pad first never steals the player's boost.
    padReady: [0, 0, 0],
  };
}

// control: { throttle: -1..1, steer: -1..1 }. dt in seconds.
export function stepCar(car, control, dt, track, state) {
  const near = track.nearest(car.x, car.y, car.nearestIdx);
  car.nearestIdx = near.index;
  car.offTrack = near.dist > TRACK_HALF + 4;

  // Unwrapped arc position: clamp per-frame jumps so cutting a corner can
  // never skip a checkpoint.
  let ds = near.s - car.s;
  if (ds < -track.length / 2) ds += track.length;
  if (ds > track.length / 2) ds -= track.length;
  ds = clamp(ds, -50, 50);
  car.s = near.s;
  car.sUnwrapped += ds;
  car.progress = car.sUnwrapped;

  const boosting = car.boost > 0;
  if (car.boost > 0) car.boost -= dt;
  const top = (boosting ? PLAYER_TOP_BOOST : PLAYER_TOP_SPEED) * (car.offTrack ? OFFTRACK_FACTOR : 1);
  const accel = PLAYER_ACCEL * (boosting ? 1.7 : 1);

  if (control.throttle > 0) {
    car.speed += accel * control.throttle * dt;
  } else if (control.throttle < 0) {
    if (car.speed > 12) car.speed -= PLAYER_BRAKE * dt;
    else car.speed -= accel * 0.55 * dt; // reverse
  } else {
    car.speed -= Math.sign(car.speed) * 60 * dt; // coast drag
  }
  if (car.speed > top) car.speed = Math.max(top, car.speed - 900 * dt);
  if (car.speed < -PLAYER_REVERSE_MAX) car.speed = -PLAYER_REVERSE_MAX;
  if (Math.abs(car.speed) < 4 && control.throttle === 0) car.speed = 0;

  // Steering: sharper at low speed, looser and drifty at high speed.
  const speed01 = clamp(Math.abs(car.speed) / PLAYER_TOP_SPEED, 0, 1);
  const turnRate = PLAYER_TURN * (1.25 - speed01 * 0.62);
  const dir = car.speed >= 0 ? 1 : -1;
  car.angle += control.steer * turnRate * dir * dt * clamp(Math.abs(car.speed) / 60, 0, 1);
  car.steerVis += (control.steer - car.steerVis) * Math.min(1, dt * 10);

  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  // Lateral grip: bleed sideways velocity so the car slides, never spins.
  const vx = nx * car.speed;
  const vy = ny * car.speed;
  car.x += vx * dt;
  car.y += vy * dt;

  // Walls: sea and cliffs are solid past the runoff band.
  const after = track.nearest(car.x, car.y, car.nearestIdx);
  car.nearestIdx = after.index;
  const wallDist = TRACK_HALF + RUNOFF;
  if (after.dist > wallDist) {
    const px = car.x - after.x;
    const py = car.y - after.y;
    const len = Math.hypot(px, py) || 1;
    car.x = after.x + (px / len) * wallDist;
    car.y = after.y + (py / len) * wallDist;
    if (Math.abs(car.speed) > 60) {
      if (car.isPlayer && state) {
        state.shake = Math.min(10, Math.abs(car.speed) * 0.03);
        state.audio.thud();
      }
      car.speed *= 0.45;
    }
  }

  // Boost pads: driving over a live pad gives a 2-second lift. Each car has
  // its own recharge timer; the track pad's cooldown is only the glow.
  for (let i = 0; i < track.pads.length; i++) {
    const pad = track.pads[i];
    if (state && state.time < car.padReady[i]) continue;
    const dx = car.x - pad.x;
    const dy = car.y - pad.y;
    if (dx * dx + dy * dy < 72 * 72) {
      car.boost = BOOST_DURATION;
      car.padReady[i] = (state ? state.time : 0) + BOOST_PAD_RECHARGE;
      pad.cooldown = BOOST_PAD_RECHARGE;
      if (car.isPlayer && state) {
        state.audio.whoosh();
        state.boostFlash = 1;
      }
    }
  }
  if (car.offTrack && Math.abs(car.speed) > 40 && state) {
    state.spawnDust(car.x - Math.cos(car.angle) * 18, car.y - Math.sin(car.angle) * 18, car.offTrack ? 'dust' : 'smoke');
  }
  if (boosting && state) {
    state.spawnDust(car.x - Math.cos(car.angle) * 22, car.y - Math.sin(car.angle) * 22, 'boost');
  }
  return car;
}

export function resolveCollisions(cars, state) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR_RADIUS * 2 - 6;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        a.speed *= 0.88;
        b.speed *= 0.88;
        if ((a.isPlayer || b.isPlayer) && state && Math.abs(a.speed) + Math.abs(b.speed) > 120) {
          state.audio.thud();
        }
      }
    }
  }
}

export function kmh(car) {
  return Math.round(Math.abs(car.speed) * 0.55);
}
