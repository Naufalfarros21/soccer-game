// Keyboard and pointer input for Lapangan Senja. Held keys give a steering
// vector; one-shot presses (shoot, pass, switch, start, pause, mute) are queued
// as bit flags and taken once by the loop, so a press between two frames is
// never lost and never counted twice. The mouse aims: its field position is
// kept in `aim`, and a click shoots toward it.
//
// A shot is charged: holding Space / J / the mouse button builds power
// (charge() reports 0..1 while held) and releasing fires it, with the power
// it reached available from takeShotPower(). A quick tap is a weak shot;
// a held strike is a chargedShot. Keys 1, 2 and 3 pick a difficulty level.

import { CHARGE } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SHOOT = 4;
export const ACTION_PASS = 8;
export const ACTION_SWITCH = 16;
export const ACTION_MUTE = 32;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SHOOT = new Set(['Space', 'KeyJ']);
const PASS = new Set(['KeyK', 'KeyX']);
const SWITCH = new Set(['KeyQ']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const DIFFICULTY_KEYS = { Digit1: 'santai', Digit2: 'seru', Digit3: 'sengit' };

export function createInput(target, toField) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let sprint = false;
  let actions = 0;
  const aim = { x: 0, y: 0, active: false };
  // Charged-shot state: when the shoot button went down, and the power the
  // last released shot reached (taken once, with the shoot action).
  let chargeStart = 0;
  let charging = false;
  let lastShotPower = 0;
  let difficultyPick = null;

  function chargePower() {
    if (!charging) return 0;
    return Math.min(1, (performance.now() - chargeStart) / (CHARGE.maxTime * 1000));
  }

  function beginCharge() {
    if (charging) return;
    charging = true;
    chargeStart = performance.now();
  }

  function releaseCharge() {
    if (!charging) return;
    lastShotPower = chargePower();
    charging = false;
    actions |= ACTION_SHOOT;
  }

  function trackPointer(event) {
    const point = toField(event.clientX, event.clientY);
    aim.x = point.x;
    aim.y = point.y;
    aim.active = true;
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else if (SHOOT.has(event.code)) {
      if (!event.repeat) beginCharge();
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (SWITCH.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SWITCH;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (DIFFICULTY_KEYS[event.code]) {
      if (!event.repeat) difficultyPick = DIFFICULTY_KEYS[event.code];
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (SPRINT.has(event.code)) sprint = false;
    else if (SHOOT.has(event.code)) releaseCharge();
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
    sprint = false;
    charging = false;
  });
  target.addEventListener('pointermove', trackPointer);
  target.addEventListener('pointerdown', (event) => {
    trackPointer(event);
    beginCharge();
  });
  target.addEventListener('pointerup', () => {
    releaseCharge();
  });

  return {
    aim,
    /** Power of the shot being wound up, 0..1 (0 when not holding shoot). */
    charge() {
      return chargePower();
    },
    /** Power the last released shot reached; taken once, with its shoot action. */
    takeShotPower() {
      const power = lastShotPower;
      lastShotPower = 0;
      return power;
    },
    /** A difficulty level picked with keys 1/2/3 since the last call, or null. */
    takeDifficulty() {
      const picked = difficultyPick;
      difficultyPick = null;
      return picked;
    },
    /** Normalised steering vector, -1..1 on each axis. */
    move() {
      const x = (right ? 1 : 0) - (left ? 1 : 0);
      const y = (down ? 1 : 0) - (up ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    sprinting() {
      return sprint;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
