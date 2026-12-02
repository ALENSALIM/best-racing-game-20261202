// track.js — the Sunset Coast Circuit: a closed loop above the sea.
// Control points are smoothed with Catmull-Rom into dense centreline samples;
// checkpoints, boost pads, kerb corners, palms and the sea/cliff scenery all
// derive from that one centreline, so the minimap and the AI agree with it.
import { TRACK_WIDTH, TRACK_HALF, RUNOFF, BOOST_PAD_FRACTIONS, WORLD_W, WORLD_H } from './config.js';
import { mulberry32, range } from './random.js';

// Clockwise loop: long start/finish straight, fast sweeper, hairpin,
// S-curve across the top, downhill sweeper, seaside straight home.
const CONTROL = [
  [420, 1290], [1050, 1290], [1780, 1290], [2130, 1200], [2280, 950],
  [2260, 640], [2080, 400], [1820, 330], [1620, 430], [1480, 300],
  [1240, 260], [1010, 380], [820, 300], [560, 330], [380, 520],
  [300, 820], [290, 1080],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleCentreline() {
  const raw = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < 20; k++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, k / 20);
      raw.push({ x, y });
    }
  }
  // Resample to near-even spacing so arc distance is honest.
  const even = [raw[0]];
  let acc = 0;
  const STEP = 7;
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    acc += d;
    while (acc >= STEP) {
      acc -= STEP;
      const t = 1 - acc / d;
      even.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return even;
}

export function buildTrack(seed = 7) {
  const samples = sampleCentreline();
  const cum = [0];
  for (let i = 1; i < samples.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y));
  }
  const length = cum[cum.length - 1] + Math.hypot(samples[0].x - samples[samples.length - 1].x, samples[0].y - samples[samples.length - 1].y);
  const count = samples.length;

  const track = {
    samples, cum, length, count,
    checkpoints: [0, 0.25, 0.5, 0.75].map((f) => f * length),
    pads: BOOST_PAD_FRACTIONS.map((f) => {
      const p = trackPointAt(samples, cum, length, f * length);
      return { s: f * length, x: p.x, y: p.y, cooldown: 0 };
    }),
    palms: [],
    sparkles: [],
  };

  function pointAt(s) {
    return trackPointAt(samples, cum, length, s);
  }
  function tangentAt(s) {
    const a = pointAt(s - 4);
    const b = pointAt(s + 4);
    return Math.atan2(b.y - a.y, b.x - a.x);
  }
  function nearest(x, y, hint = 0) {
    // Local search around the last known sample: cars move ~8px a frame.
    let best = -1;
    let bestD = Infinity;
    const span = 90;
    for (let k = -span; k <= span; k++) {
      const i = (((hint + k) % count) + count) % count;
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) { best = 0; bestD = (samples[0].x - x) ** 2 + (samples[0].y - y) ** 2; }
    // Refine: full scan only if the local window looks lost.
    if (bestD > 400 * 400) {
      for (let i = 0; i < count; i++) {
        const dx = samples[i].x - x;
        const dy = samples[i].y - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    return { index: best, s: cum[best], dist: Math.sqrt(bestD), x: samples[best].x, y: samples[best].y };
  }

  track.pointAt = pointAt;
  track.tangentAt = tangentAt;
  track.nearest = nearest;
  track.curvatureAt = (s) => {
    const a = tangentAt(s - 30);
    const b = tangentAt(s + 30);
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d) / 60;
  };
  // Signed turn direction at s: +1 when the heading rotates clockwise on
  // screen (a right-hander), -1 for a left-hander. Kerbs sit on the inside
  // of a corner, which is the right side for a right-hander, left otherwise.
  track.kerbSideAt = (s) => {
    const a = tangentAt(s - 20);
    const b = tangentAt(s + 20);
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d >= 0 ? 1 : -1;
  };

  // Palms: seeded, kept off the asphalt and off the sea/cliff bands.
  const rng = mulberry32(seed);
  let tries = 0;
  while (track.palms.length < 46 && tries < 900) {
    tries++;
    const x = range(rng, 60, WORLD_W - 60);
    const y = range(rng, 60, WORLD_H - 60);
    if (x < 235) continue; // the sea
    if (y < 200) continue; // the cliffs
    const near = nearest(x, y, 0);
    if (near.dist < TRACK_HALF + 95) continue;
    track.palms.push({ x, y, r: range(rng, 13, 20), lean: range(rng, -0.4, 0.4) });
  }
  // Sea sparkles: fixed positions on the western water.
  for (let i = 0; i < 70; i++) {
    track.sparkles.push({ x: range(rng, 8, 225), y: range(rng, 8, WORLD_H - 8), phase: rng() * Math.PI * 2 });
  }
  return track;
}

function trackPointAt(samples, cum, length, s) {
  let wrapped = ((s % length) + length) % length;
  // Binary search the cumulative table.
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= wrapped) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(0, lo - 1);
  const j = (i + 1) % samples.length;
  const segLen = cum[j] > cum[i] ? cum[j] - cum[i] : length - cum[i];
  const t = segLen > 0 ? (wrapped - cum[i]) / segLen : 0;
  return {
    x: samples[i].x + (samples[j].x - samples[i].x) * t,
    y: samples[i].y + (samples[j].y - samples[i].y) * t,
  };
}

export { TRACK_WIDTH, TRACK_HALF, RUNOFF };
