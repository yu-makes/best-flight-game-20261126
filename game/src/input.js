// Pilot input: the keyboard (arrows or WASD for pitch and roll, W/S and Shift/Ctrl for
// throttle) and the mouse (steer toward the pointer, wheel for throttle), gathered into
// one controls object the flight model reads, plus one-shot actions for the screens
// (confirm, pause, restart). Nothing here knows about the flight model itself.

/** One-shot action flags returned by takeActions(). */
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
/** Menu navigation: move the selection up or down one card. */
export const ACTION_PREV = 8;
export const ACTION_NEXT = 16;
/** Menu shortcuts: the digit keys pick a sortie card directly (bit per card, 1–3). */
export const ACTION_MODE_1 = 32;
export const ACTION_MODE_2 = 64;
export const ACTION_MODE_3 = 128;

/** Create the input state bound to a canvas (mouse steering) and the window (keys). */
export function createInput(canvas) {
  const keys = new Set();
  const mouse = { active: false, x: 0, y: 0 };
  let actions = 0;
  let wheelThrottle = 0;
  let click = null;

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (event.code === 'ArrowUp' || event.code === 'KeyW') actions |= ACTION_PREV;
    if (event.code === 'ArrowDown' || event.code === 'KeyS') actions |= ACTION_NEXT;
    if (event.code === 'Digit1') actions |= ACTION_MODE_1;
    if (event.code === 'Digit2') actions |= ACTION_MODE_2;
    if (event.code === 'Digit3') actions |= ACTION_MODE_3;
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) / rect.width;
    mouse.y = (event.clientY - rect.top) / rect.height;
    mouse.active = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    const rect = canvas.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    wheelThrottle += event.deltaY < 0 ? 0.06 : -0.06;
  }, { passive: false });

  /** The continuous controls for this step: pitch/roll in [-1, 1], throttleDelta in [-1, 1]. */
  function controls() {
    let pitch = 0;
    let roll = 0;
    let throttleDelta = 0;
    if (keys.has('ArrowUp') || keys.has('KeyW')) pitch -= 1; // stick forward: nose down
    if (keys.has('ArrowDown') || keys.has('KeyS')) pitch += 1; // stick back: nose up
    if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyE')) throttleDelta += 1;
    if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyQ')) throttleDelta -= 1;
    if (mouse.active && pitch === 0 && roll === 0) {
      roll = clampUnit((mouse.x - 0.5) * 2.2);
      pitch = clampUnit((mouse.y - 0.5) * 1.7);
    }
    return { pitch, roll, throttleDelta };
  }

  /** Consume any queued throttle wheel steps (applied once per frame by the game loop). */
  function takeWheelThrottle() {
    const value = wheelThrottle;
    wheelThrottle = 0;
    return value;
  }

  /** Read and clear the one-shot actions since the last call. */
  function takeActions() {
    const value = actions;
    actions = 0;
    return value;
  }

  /** The last pointer press in canvas coordinates (for menu cards), or null; clears it. */
  function takeClick() {
    const value = click;
    click = null;
    return value;
  }

  return { controls, takeActions, takeWheelThrottle, takeClick };
}

function clampUnit(value) {
  return Math.min(1, Math.max(-1, value));
}
