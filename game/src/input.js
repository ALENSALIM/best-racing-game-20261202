// input.js — keyboard + mouse state for Cliffside Circuit.
// Arrows or WASD steer and pedal, P pauses, M mutes, R restarts, Enter starts.
// The mouse steers toward the pointer while the button is held.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    justPressed: new Set(),
    mouse: { x: 0, y: 0, down: false },
  };

  const GAME_KEYS = [
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyP', 'KeyM', 'KeyR', 'Enter', 'Space',
  ];

  window.addEventListener('keydown', (event) => {
    if (GAME_KEYS.includes(event.code)) event.preventDefault();
    if (!event.repeat) input.justPressed.add(event.code);
    input.keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouse.down = false;
  });

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) input.mouse.down = true;
  });
  window.addEventListener('mouseup', () => {
    input.mouse.down = false;
  });

  input.down = (code) => input.keys.has(code);
  input.pressed = (code) => input.justPressed.has(code);
  input.endFrame = () => input.justPressed.clear();
  // Clear all held keys (used on restart so a stuck key cannot drive away).
  input.reset = () => {
    input.keys.clear();
    input.justPressed.clear();
    input.mouse.down = false;
  };

  // -1..1 steering and -1..1 throttle from keys, or mouse steering.
  input.drive = (carAngle, carX, carY, camera) => {
    let steer = 0;
    let throttle = 0;
    if (input.down('ArrowLeft') || input.down('KeyA')) steer -= 1;
    if (input.down('ArrowRight') || input.down('KeyD')) steer += 1;
    if (input.down('ArrowUp') || input.down('KeyW')) throttle += 1;
    if (input.down('ArrowDown') || input.down('KeyS')) throttle -= 1;
    if (input.mouse.down && camera) {
      // Steer toward the pointer in world space; hold Up/W to accelerate.
      const wx = camera.x + input.mouse.x / camera.zoom;
      const wy = camera.y + input.mouse.y / camera.zoom;
      let want = Math.atan2(wy - carY, wx - carX) - carAngle;
      while (want > Math.PI) want -= Math.PI * 2;
      while (want < -Math.PI) want += Math.PI * 2;
      steer = Math.max(-1, Math.min(1, want * 2.2));
      if (throttle === 0) throttle = 0.85;
    }
    return { steer, throttle };
  };

  return input;
}
