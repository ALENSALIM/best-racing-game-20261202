// render.js — canvas drawing for Cliffside Circuit: sea, cliffs, palms, the
// asphalt ribbon with kerbs and the checkered start line, cars, particles,
// skid marks, and the whole HUD (lap, position, times, speed, boost, minimap)
// drawn on the canvas so screenshots show it exactly.
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, TRACK_HALF, COLORS, TOTAL_LAPS, CAMERA_ZOOM } from './config.js';
import { clamp, formatTime } from './random.js';
import { kmh } from './cars.js';
import { lapDisplay } from './race.js';

export function computeCamera(state) {
  const player = state.cars[0];
  const zoom = CAMERA_ZOOM;
  let cx = player.x - VIEW_W / 2 / zoom;
  let cy = player.y - VIEW_H / 2 / zoom;
  cx = clamp(cx, -40, WORLD_W - VIEW_W / zoom + 40);
  cy = clamp(cy, -40, WORLD_H - VIEW_H / zoom + 40);
  return { x: cx, y: cy, zoom };
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 26, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  // wheels (front pair turns with steering)
  ctx.fillStyle = '#14161c';
  const steer = car.steerVis * 0.45;
  const wheels = [[13, -13, steer], [13, 13, steer], [-13, -13, 0], [-13, 13, 0]];
  for (const [wx, wy, wa] of wheels) {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(wa);
    ctx.fillRect(-7, -4, 14, 8);
    ctx.restore();
  }
  // body: single-seater with nose, cockpit and rear wing
  const grad = ctx.createLinearGradient(-24, 0, 24, 0);
  grad.addColorStop(0, shade(car.color, -28));
  grad.addColorStop(0.55, car.color);
  grad.addColorStop(1, shade(car.color, 22));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(16, -9);
  ctx.lineTo(-6, -11);
  ctx.lineTo(-20, -9);
  ctx.lineTo(-24, -5);
  ctx.lineTo(-24, 5);
  ctx.lineTo(-20, 9);
  ctx.lineTo(-6, 11);
  ctx.lineTo(16, 9);
  ctx.closePath();
  ctx.fill();
  // rear wing
  ctx.fillStyle = shade(car.color, -42);
  ctx.fillRect(-26, -13, 6, 26);
  // cockpit + helmet
  ctx.fillStyle = '#10131a';
  ctx.beginPath();
  ctx.ellipse(-2, 0, 8, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4f6f8';
  ctx.beginPath();
  ctx.arc(1, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  // nose stripe
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(14, -2, 10, 4);
  ctx.restore();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255);
  const g = clamp(((n >> 8) & 255) + amt, 0, 255);
  const b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawTrack(ctx, track, time) {
  const pts = track.samples;
  // Asphalt ribbon.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = COLORS.asphalt;
  ctx.lineWidth = TRACK_HALF * 2;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();
  // Warm centre tint.
  ctx.strokeStyle = 'rgba(70,65,60,0.35)';
  ctx.lineWidth = TRACK_HALF * 2 - 26;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();
  // White edge lines.
  ctx.strokeStyle = COLORS.edgeLine;
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    pts.forEach((p, i) => {
      const a = Math.atan2(pts[(i + 1) % pts.length].y - pts[(i - 1 + pts.length) % pts.length].y, pts[(i + 1) % pts.length].x - pts[(i - 1 + pts.length) % pts.length].x);
      const ox = Math.cos(a + Math.PI / 2) * (TRACK_HALF - 6) * side;
      const oy = Math.sin(a + Math.PI / 2) * (TRACK_HALF - 6) * side;
      if (i === 0) ctx.moveTo(p.x + ox, p.y + oy);
      else ctx.lineTo(p.x + ox, p.y + oy);
    });
    ctx.closePath();
    ctx.stroke();
  }
  // Red-white kerbs on the inside of the corners: segments where the
  // centreline bends hard get alternating kerb blocks.
  for (let i = 0; i < pts.length; i += 2) {
    const s = track.cum[i];
    if (track.curvatureAt(s) < 0.006) continue;
    const a = Math.atan2(pts[(i + 1) % pts.length].y - pts[(i - 1 + pts.length) % pts.length].y, pts[(i + 1) % pts.length].x - pts[(i - 1 + pts.length) % pts.length].x);
    const side = track.kerbSideAt(s);
    const ox = Math.cos(a + Math.PI / 2) * (TRACK_HALF - 2) * side;
    const oy = Math.sin(a + Math.PI / 2) * (TRACK_HALF - 2) * side;
    ctx.fillStyle = (Math.floor(i / 2) % 2 === 0) ? COLORS.kerbRed : COLORS.kerbWhite;
    ctx.save();
    ctx.translate(pts[i].x + ox, pts[i].y + oy);
    ctx.rotate(a);
    ctx.fillRect(-4, -7, 9, 14);
    ctx.restore();
  }
  // Checkered start/finish line.
  const p0 = track.pointAt(0);
  const a0 = track.tangentAt(0);
  ctx.save();
  ctx.translate(p0.x, p0.y);
  ctx.rotate(a0 + Math.PI / 2);
  for (let r = -2; r < 2; r++) {
    for (let c = 0; c < 12; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-TRACK_HALF + c * (TRACK_HALF * 2 / 12), r * 7, TRACK_HALF * 2 / 12 + 0.5, 7);
    }
  }
  ctx.restore();
  // Boost pads: glowing cyan chevrons.
  for (const pad of track.pads) {
    const pulse = 0.65 + 0.35 * Math.sin(time * 5 + pad.s);
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(track.tangentAt(pad.s));
    const live = pad.cooldown <= 0;
    ctx.globalAlpha = live ? pulse : 0.25;
    ctx.fillStyle = COLORS.boost;
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(-6, -26);
    ctx.lineTo(-14, -26);
    ctx.lineTo(10, 0);
    ctx.lineTo(-14, 26);
    ctx.lineTo(-6, 26);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

function drawScenery(ctx, track, time) {
  // Grass base.
  ctx.fillStyle = COLORS.grass;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Mown stripes.
  ctx.fillStyle = COLORS.grassDark;
  for (let y = 0; y < WORLD_H; y += 160) {
    ctx.fillRect(0, y, WORLD_W, 80);
  }
  // Sea on the west, with a sand beach.
  const seaGrad = ctx.createLinearGradient(0, 0, 240, 0);
  seaGrad.addColorStop(0, COLORS.seaDeep);
  seaGrad.addColorStop(1, COLORS.sea);
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, 0, 235, WORLD_H);
  ctx.fillStyle = COLORS.sand;
  ctx.fillRect(235, 0, 42, WORLD_H);
  // Sparkles on the water.
  ctx.fillStyle = COLORS.seaSparkle;
  for (const sp of track.sparkles) {
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.6 + sp.phase));
    ctx.globalAlpha = tw * 0.85;
    ctx.fillRect(sp.x, sp.y, 5, 2);
  }
  ctx.globalAlpha = 1;
  // Cliffs along the north edge.
  ctx.fillStyle = COLORS.cliff;
  ctx.fillRect(0, 0, WORLD_W, 150);
  ctx.fillStyle = COLORS.cliffDark;
  for (let x = 0; x < WORLD_W; x += 90) {
    ctx.beginPath();
    ctx.moveTo(x, 150);
    ctx.lineTo(x + 45, 60 + (x % 170) * 0.2);
    ctx.lineTo(x + 90, 150);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = COLORS.grass;
  ctx.fillRect(0, 150, WORLD_W, 52);
  // Palms with long shadows.
  for (const palm of track.palms) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(palm.x + 26, palm.y + 20, palm.r * 1.5, palm.r * 0.5, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.palmTrunk;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(palm.x, palm.y);
    ctx.lineTo(palm.x + palm.lean * 14, palm.y - 20);
    ctx.stroke();
    ctx.fillStyle = COLORS.palm;
    for (let f = 0; f < 6; f++) {
      const fa = (f / 6) * Math.PI * 2 + palm.lean;
      ctx.beginPath();
      ctx.ellipse(palm.x + palm.lean * 14 + Math.cos(fa) * palm.r * 0.85, palm.y - 20 + Math.sin(fa) * palm.r * 0.55, palm.r * 0.85, palm.r * 0.32, fa, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = COLORS.palmDark;
    ctx.beginPath();
    ctx.arc(palm.x + palm.lean * 14, palm.y - 20, palm.r * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, state) {
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.kind === 'boost' ? COLORS.boost : pt.kind === 'smoke' ? 'rgba(40,40,46,0.8)' : 'rgba(214,186,130,0.9)';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * (1 + (1 - pt.life / pt.max) * 1.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSkids(ctx, state) {
  ctx.strokeStyle = 'rgba(20,20,24,0.4)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const skid of state.skids) {
    ctx.globalAlpha = Math.max(0, skid.life / 6);
    ctx.beginPath();
    ctx.moveTo(skid.x1, skid.y1);
    ctx.lineTo(skid.x2, skid.y2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawMinimap(ctx, state, track) {
  const w = 190;
  const h = 124;
  const x0 = 18;
  const y0 = VIEW_H - h - 16;
  ctx.fillStyle = COLORS.panel;
  ctx.beginPath();
  ctx.roundRect(x0 - 8, y0 - 8, w + 16, h + 16, 10);
  ctx.fill();
  const sx = w / WORLD_W;
  const sy = h / WORLD_H;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    const mx = x0 + p.x * sx;
    const my = y0 + p.y * sy;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of state.cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(x0 + car.x * sx, y0 + car.y * sy, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function drawHUD(ctx, state) {
  const race = state.race;
  const player = state.cars[0];
  const lap = race.phase === 'results' ? TOTAL_LAPS : lapDisplay(race, player);
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap + position.
  ctx.fillStyle = COLORS.panel;
  ctx.beginPath();
  ctx.roundRect(14, 12, 250, 108, 12);
  ctx.fill();
  ctx.fillStyle = COLORS.hud;
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.fillText(`LAP ${lap}/${TOTAL_LAPS}`, 28, 58);
  ctx.fillStyle = COLORS.gold;
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.fillText(`P${race.position}`, 196, 58);
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '600 17px system-ui, sans-serif';
  // On the results screen the HUD shows the total time, not a dead lap clock.
  const lapLabel = race.phase === 'results' ? 'TOTAL' : 'LAP';
  const lapTime = race.phase === 'results' ? race.totalTime
    : (race.phase === 'race' || race.phase === 'countdown' ? race.time - race.lapStart : 0);
  ctx.fillText(`${lapLabel}  ${formatTime(lapTime)}`, 28, 86);
  ctx.fillText(`LAST ${formatTime(race.lastLap)}   BEST ${formatTime(race.bestLap)}`, 28, 108);
  if (race.positionFlash > 0) {
    ctx.globalAlpha = Math.min(1, race.positionFlash);
    ctx.fillStyle = COLORS.gold;
    ctx.font = '800 54px system-ui, sans-serif';
    ctx.fillText(race.flashText, VIEW_W / 2 - 40, 120);
    ctx.globalAlpha = 1;
  }
  // Bottom-right: speed + boost bar.
  const speed = kmh(player);
  ctx.fillStyle = COLORS.panel;
  ctx.beginPath();
  ctx.roundRect(VIEW_W - 238, VIEW_H - 96, 224, 82, 12);
  ctx.fill();
  ctx.fillStyle = COLORS.hud;
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(speed), VIEW_W - 78, VIEW_H - 34);
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillStyle = COLORS.hudDim;
  ctx.fillText('km/h', VIEW_W - 30, VIEW_H - 34);
  ctx.textAlign = 'left';
  const speed01 = clamp(Math.abs(player.speed) / 545, 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(VIEW_W - 224, VIEW_H - 26, 196, 7);
  ctx.fillStyle = player.boost > 0 ? COLORS.boost : COLORS.hud;
  ctx.fillRect(VIEW_W - 224, VIEW_H - 26, 196 * speed01, 7);
  if (player.boost > 0) {
    ctx.fillStyle = COLORS.boost;
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText('BOOST', VIEW_W - 224, VIEW_H - 104);
    ctx.fillStyle = COLORS.boostDim;
    ctx.fillRect(VIEW_W - 224, VIEW_H - 100, 196, 5);
    ctx.fillStyle = COLORS.boost;
    ctx.fillRect(VIEW_W - 224, VIEW_H - 100, 196 * (player.boost / 2), 5);
  }
  drawMinimap(ctx, state, state.track);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.panel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(8,12,24,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 430, 108, 860, 420);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.hud;
  ctx.font = '800 84px system-ui, sans-serif';
  ctx.fillText('CLIFFSIDE CIRCUIT', VIEW_W / 2, 208);
  ctx.fillStyle = COLORS.gold;
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText('three laps above the sea — beat Mara, Iko and Sera', VIEW_W / 2, 252);
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD to drive  •  Up accelerates, Down brakes', VIEW_W / 2, 312);
  ctx.fillText('Mouse steers while held  •  P pauses  •  M mutes  •  R restarts', VIEW_W / 2, 344);
  ctx.fillText('Boost pads glow cyan — hit one for a 2-second surge', VIEW_W / 2, 376);
  ctx.fillStyle = COLORS.hud;
  ctx.font = '800 30px system-ui, sans-serif';
  const blink = 0.65 + 0.35 * Math.sin(state.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillText('Press ENTER to start', VIEW_W / 2, 440);
  ctx.globalAlpha = 1;
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Best total time: —', VIEW_W / 2, 488);
  ctx.textAlign = 'left';
}

function drawCountdown(ctx, state) {
  const race = state.race;
  const n = race.countdownShown;
  ctx.textAlign = 'center';
  if (n > 0) {
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < n ? '#ff5340' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(VIEW_W / 2 - 70 + i * 70, 130, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = COLORS.hud;
    ctx.font = '800 120px system-ui, sans-serif';
    ctx.fillText(String(n), VIEW_W / 2, VIEW_H / 2 + 40);
  } else {
    ctx.fillStyle = '#3ddc5f';
    ctx.font = '800 120px system-ui, sans-serif';
    ctx.fillText('GO!', VIEW_W / 2, VIEW_H / 2 + 40);
  }
  ctx.textAlign = 'left';
}

function drawResults(ctx, state) {
  const race = state.race;
  const player = state.cars[0];
  ctx.fillStyle = 'rgba(8,12,24,0.5)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 360, 84, 720, 520);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.gold;
  ctx.font = '800 72px system-ui, sans-serif';
  ctx.fillText(race.position === 1 ? 'YOU WIN!' : `P${race.position} — RACE OVER`, VIEW_W / 2, 176);
  ctx.fillStyle = COLORS.hud;
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillText(`P${race.position}  •  Total ${formatTime(race.totalTime)}`, VIEW_W / 2, 232);
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillStyle = COLORS.hudDim;
  ctx.fillText(`Best lap ${formatTime(race.bestLap)}`, VIEW_W / 2, 272);
  race.lapTimes.forEach((t, i) => {
    ctx.fillText(`Lap ${i + 1}   ${formatTime(t)}`, VIEW_W / 2, 312 + i * 34);
  });
  const order = [...state.cars].sort((a, b) => (a.finishTime || 9999) - (b.finishTime || 9999));
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '600 22px system-ui, sans-serif';
  order.forEach((car, i) => {
    ctx.fillStyle = car.color;
    ctx.fillText(`${i + 1}. ${car.isPlayer ? 'You (Aurelia GT)' : car.name}  ${car.finishTime ? formatTime(car.finishTime) : '—'}`, VIEW_W / 2, 440 + i * 30);
  });
  ctx.fillStyle = COLORS.hud;
  ctx.font = '800 26px system-ui, sans-serif';
  const blink = 0.65 + 0.35 * Math.sin(state.time * 4);
  ctx.globalAlpha = blink;
  ctx.fillText('Press R to race again', VIEW_W / 2, 580);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,12,24,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.hud;
  ctx.font = '800 72px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillStyle = COLORS.hudDim;
  ctx.fillText('Press P to resume', VIEW_W / 2, VIEW_H / 2 + 48);
  ctx.textAlign = 'left';
}

export function render(ctx, state) {
  const track = state.track;
  const cam = state.camera;
  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  drawScenery(ctx, track, state.time);
  drawSkids(ctx, state);
  drawTrack(ctx, track, state.time);
  drawParticles(ctx, state);
  for (const car of state.cars) drawCar(ctx, car);
  ctx.restore();
  if (state.race.phase !== 'title') drawHUD(ctx, state);
  if (state.race.phase === 'title') drawTitle(ctx, state);
  if (state.race.phase === 'countdown') drawCountdown(ctx, state);
  if (state.race.phase === 'results') drawResults(ctx, state);
  if (state.race.paused) drawPaused(ctx);
  ctx.restore();
}
