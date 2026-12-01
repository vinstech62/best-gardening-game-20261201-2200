// Keyboard and pointer input. Held keys are read every frame; one-shot presses
// (start, pause, end day, buy, mute) are queued as bit flags and taken once by
// the loop, so a press between two frames is never lost and never counted twice.
// Pointer clicks are queued with their logical playfield coordinates, and the
// mouse position is tracked every move so the watering can follows the hand.

import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_END_DAY = 4;
export const ACTION_BUY = 8;
export const ACTION_MUTE = 16;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const END_DAY = new Set(['KeyN']);
const BUY = new Set(['KeyB']);
const MUTE = new Set(['KeyM']);
const SELECT = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 };

export function createInput(canvas, toLogical) {
  let actions = 0;
  let select = -1;
  let clicks = [];
  const mouse = { x: FIELD.width / 2, y: 380, inside: false, down: false };

  window.addEventListener('keydown', (event) => {
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (END_DAY.has(event.code)) {
      if (!event.repeat) actions |= ACTION_END_DAY;
    } else if (BUY.has(event.code)) {
      if (!event.repeat) actions |= ACTION_BUY;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (event.code in SELECT) {
      select = SELECT[event.code];
    } else return;
    event.preventDefault();
  });

  function track(event) {
    const p = toLogical(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
  }
  canvas.addEventListener('pointermove', track);
  canvas.addEventListener('pointerdown', (event) => {
    track(event);
    mouse.down = true;
    const p = toLogical(event.clientX, event.clientY);
    clicks.push({ x: p.x, y: p.y });
  });
  window.addEventListener('pointerup', () => {
    mouse.down = false;
  });
  canvas.addEventListener('pointerleave', () => {
    mouse.inside = false;
  });

  return {
    mouse,
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** A seed index (0-3) chosen with keys 1-4 since the last call, or -1. */
    takeSelect() {
      const taken = select;
      select = -1;
      return taken;
    },
    /** Clicks since the last call, as logical {x, y} points. */
    takeClicks() {
      const taken = clicks;
      clicks = [];
      return taken;
    },
  };
}
