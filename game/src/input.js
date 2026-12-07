// Keyboard and mouse input. Held keys give a steering direction; one-shot presses
// (shoot, pass, pause, restart, mute, difficulty) are queued as bit flags and taken
// once by the loop, so a press between two frames is never lost and never counted
// twice. A mouse click on the pitch is a pass aimed at that spot; the click point
// is converted into field coordinates by the renderer and handed back here.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_SHOOT = 16;
export const ACTION_PASS = 32;
export const ACTION_DIFF_PREV = 64;
export const ACTION_DIFF_NEXT = 128;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);
const PASS = new Set(['KeyX', 'KeyC', 'KeyQ']);
const DIFF_PREV = new Set(['Digit1', 'ArrowLeft']);
const DIFF_NEXT = new Set(['Digit3', 'ArrowRight']);

export function createInput(target) {
  const held = { up: false, down: false, left: false, right: false, sprint: false };
  let actions = 0;
  // The last click on the pitch, in field coordinates, and whether it is unread.
  let click = null;
  let clickFresh = false;
  // Whether Space is currently held, for charging a shot.
  let shootHeld = false;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (SPRINT.has(event.code)) held.sprint = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      shootHeld = true;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (DIFF_PREV.has(event.code)) {
      if (!event.repeat) actions |= ACTION_DIFF_PREV;
    } else if (DIFF_NEXT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_DIFF_NEXT;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (SPRINT.has(event.code)) held.sprint = false;
    else if (CONFIRM.has(event.code)) {
      shootHeld = false;
      if (!event.repeat) actions |= ACTION_SHOOT;
    }
  });
  // A key released while the tab is hidden never sends keyup: let go of everything.
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = held.sprint = false;
    shootHeld = false;
  });
  target.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    if (typeof event.clientX === 'number') {
      click = { x: event.clientX, y: event.clientY };
      clickFresh = true;
    }
  });

  return {
    /** Normalised steering vector from the held movement keys. */
    move() {
      const x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    sprinting() {
      return held.sprint;
    },
    shooting() {
      return shootHeld;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The latest pitch click in screen pixels, once; null when there is none. */
    takeClick() {
      if (!clickFresh) return null;
      clickFresh = false;
      return click;
    },
  };
}
