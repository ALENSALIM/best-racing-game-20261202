// ai.js — rival racing-line driving for Cliffside Circuit.
// Each rival follows the centreline with its own pace: Mara is steady,
// Iko is tidy in corners, Sera is fastest on the straights but slowest in
// corners. They wobble on the sweeper, brake a touch late into the hairpin,
// and their mistakes keep the field close for a whole race.
import { PLAYER_TOP_SPEED } from './config.js';
import { clamp } from './random.js';

export function rivalControl(car, dt, track, time, playerProgress = null) {
  // Look ahead along the racing line; further ahead at higher speed.
  const look = 90 + Math.abs(car.speed) * 0.35;
  const ahead = track.pointAt(car.sUnwrapped + look);
  const curvature = track.curvatureAt(car.sUnwrapped + 110);

  // Wobble: a slow lateral drift, biggest on the sweeper.
  const wob = Math.sin(time * 0.9 + car.phase) * car.wobble * 14;
  const angle = track.tangentAt(car.sUnwrapped + look);
  const nx = Math.cos(angle + Math.PI / 2);
  const ny = Math.sin(angle + Math.PI / 2);
  const tx = ahead.x + nx * wob;
  const ty = ahead.y + ny * wob;

  let want = Math.atan2(ty - car.y, tx - car.x) - car.angle;
  while (want > Math.PI) want -= Math.PI * 2;
  while (want < -Math.PI) want += Math.PI * 2;
  const steer = clamp(want * 2.4, -1, 1);

  // Target speed: pace on straights, corner factor where the track bends.
  // The hairpin (high curvature) makes them brake a touch late: they carry
  // a little too much speed in, then scrub it in the corner.
  const cornerFactor = clamp(1 - curvature * 2.1, 0.42, 1);
  let target = car.pace * car.straight * cornerFactor;
  if (curvature > 0.012) target *= 0.94; // late braking into the hairpin
  target = Math.min(target, PLAYER_TOP_SPEED * 1.02);
  // Gentle rubber-banding: a rival far behind digs a little deeper, one far
  // ahead eases off, so the field stays close for a whole race.
  if (playerProgress !== null) {
    const gap = playerProgress - car.progress;
    target *= clamp(1 + gap / 4000, 0.93, 1.07);
  }

  const throttle = car.speed < target ? 1 : (car.speed > target + 26 ? -0.7 : 0);
  return { steer, throttle };
}
