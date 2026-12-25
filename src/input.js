// Hybrid input controller:
// - Keyboard WASD / Arrow keys (4-way queued with anti-180° reversal guard)
// - Left-mouse / Touch hold & drag (360° virtual joystick drag ring with soft-follow)

import { angleDiff } from './config.js';

const KEY_TO_ANGLE = {
  ArrowUp: -Math.PI / 2,
  KeyW: -Math.PI / 2,
  ArrowDown: Math.PI / 2,
  KeyS: Math.PI / 2,
  ArrowLeft: Math.PI,
  KeyA: Math.PI,
  ArrowRight: 0,
  KeyD: 0,
};

export const JOYSTICK_DEADZONE = 8;
export const JOYSTICK_RADIUS = 54;
export const JOYSTICK_FOLLOW_DIST = 82;

export class InputController {
  constructor(callbacks = {}) {
    this.onPauseToggle = callbacks.onPauseToggle || null;
    this.onConfirm = callbacks.onConfirm || null;
    this.onFirstGesture = callbacks.onFirstGesture || null;

    this.mode = 'keyboard';
    this.turnQueue = [];
    this.desiredHeading = 0;
    this.keyBoost = false;
    this.touchBoost = false;
    this.joystick = {
      active: false,
      pointerId: null,
      originX: 0,
      originY: 0,
      currX: 0,
      currY: 0,
      angle: 0,
      magnitude: 0,
    };

    this._el = null;
    this._toArena = null;
    this._handlers = {};
  }

  get boost() {
    return this.keyBoost || this.touchBoost;
  }

  setTouchBoost(active) {
    this.touchBoost = Boolean(active);
  }

  reset(heading = 0) {
    this.desiredHeading = heading;
    this.turnQueue = [];
    this.keyBoost = false;
    this.touchBoost = false;
    this.mode = 'keyboard';
    this.joystick.active = false;
    this.joystick.pointerId = null;
    this.joystick.magnitude = 0;
  }

  handleKeyDown(code, currentHeading) {
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.keyBoost = true;
      return true;
    }
    if (code === 'KeyP' || code === 'Escape') {
      this.onPauseToggle?.();
      return true;
    }
    if (code === 'Enter' || code === 'KeyR') {
      this.onConfirm?.();
      return true;
    }

    if (!(code in KEY_TO_ANGLE)) return false;
    const angle = KEY_TO_ANGLE[code];
    this.mode = 'keyboard';

    const refAngle =
      this.turnQueue.length > 0
        ? this.turnQueue[this.turnQueue.length - 1]
        : currentHeading;

    const diff = Math.abs(angleDiff(refAngle, angle));
    // Anti-180° guard prevents instant self-reversal into own neck
    if (diff > (Math.PI * 3) / 4) return true;
    // Ignore duplicate consecutive direction
    if (this.turnQueue.length > 0 && diff < 0.1) return true;

    if (this.turnQueue.length < 2) {
      this.turnQueue.push(angle);
    } else {
      this.turnQueue[1] = angle;
    }
    return true;
  }

  handleKeyUp(code) {
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.keyBoost = false;
      return true;
    }
    return false;
  }

  startJoystick(pointerId, ax, ay) {
    this.joystick.active = true;
    this.joystick.pointerId = pointerId;
    this.joystick.originX = ax;
    this.joystick.originY = ay;
    this.joystick.currX = ax;
    this.joystick.currY = ay;
    this.joystick.magnitude = 0;
  }

  moveJoystick(pointerId, ax, ay) {
    const j = this.joystick;
    if (!j.active || (j.pointerId !== null && j.pointerId !== pointerId)) return;

    j.currX = ax;
    j.currY = ay;
    let dx = ax - j.originX;
    let dy = ay - j.originY;
    let dist = Math.hypot(dx, dy);

    // Soft-follow origin so dragging near screen corners stays responsive
    if (dist > JOYSTICK_FOLLOW_DIST) {
      const pull = dist - JOYSTICK_FOLLOW_DIST;
      j.originX += (dx / dist) * pull;
      j.originY += (dy / dist) * pull;
      dx = ax - j.originX;
      dy = ay - j.originY;
      dist = Math.hypot(dx, dy);
    }

    j.magnitude = Math.min(1, dist / JOYSTICK_RADIUS);
    if (dist >= JOYSTICK_DEADZONE) {
      this.mode = 'joystick';
      this.turnQueue = [];
      j.angle = Math.atan2(dy, dx);
      this.desiredHeading = j.angle;
    }
  }

  endJoystick(pointerId) {
    if (pointerId !== undefined && this.joystick.pointerId !== pointerId) return;
    this.joystick.active = false;
    this.joystick.pointerId = null;
    this.joystick.magnitude = 0;
  }

  getSteering(currentHeading) {
    if (this.mode === 'keyboard' && this.turnQueue.length > 0) {
      const next = this.turnQueue[0];
      if (Math.abs(angleDiff(currentHeading, next)) < 0.08) {
        this.turnQueue.shift();
      }
      this.desiredHeading = this.turnQueue.length > 0 ? this.turnQueue[0] : next;
    }
    return {
      desiredHeading: this.desiredHeading,
      boost: this.boost,
      mode: this.mode,
      joystick: this.joystick,
    };
  }

  attach(element, toArenaCoords, getCurrentHeading, canUseJoystick = () => true) {
    this.detach();
    this._el = element;
    this._toArena = toArenaCoords;

    const onKeyDown = (e) => {
      this.onFirstGesture?.();
      if (this.handleKeyDown(e.code, getCurrentHeading())) {
        e.preventDefault();
      }
    };

    const onKeyUp = (e) => {
      this.handleKeyUp(e.code);
    };

    const onPointerDown = (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.onFirstGesture?.();
      if (!canUseJoystick()) return;
      const pt = toArenaCoords(e.clientX, e.clientY);
      this.startJoystick(e.pointerId, pt.x, pt.y);
      try {
        element.setPointerCapture(e.pointerId);
      } catch {
        // Ignore browsers/synthetic events that disallow capture
      }
      e.preventDefault();
    };

    const onPointerMove = (e) => {
      if (!this.joystick.active) return;
      const pt = toArenaCoords(e.clientX, e.clientY);
      this.moveJoystick(e.pointerId, pt.x, pt.y);
    };

    const onPointerUp = (e) => {
      this.endJoystick(e.pointerId);
    };

    const onBlur = () => {
      this.keyBoost = false;
      this.touchBoost = false;
      this.endJoystick();
    };

    const onContextMenu = (e) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    element.addEventListener('pointerdown', onPointerDown);
    element.addEventListener('pointermove', onPointerMove);
    element.addEventListener('pointerup', onPointerUp);
    element.addEventListener('pointercancel', onPointerUp);
    element.addEventListener('lostpointercapture', onPointerUp);
    element.addEventListener('contextmenu', onContextMenu);

    this._handlers = {
      onKeyDown,
      onKeyUp,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onBlur,
      onContextMenu,
    };
  }

  detach() {
    if (!this._el) return;
    const h = this._handlers;
    window.removeEventListener('keydown', h.onKeyDown);
    window.removeEventListener('keyup', h.onKeyUp);
    window.removeEventListener('blur', h.onBlur);
    this._el.removeEventListener('pointerdown', h.onPointerDown);
    this._el.removeEventListener('pointermove', h.onPointerMove);
    this._el.removeEventListener('pointerup', h.onPointerUp);
    this._el.removeEventListener('pointercancel', h.onPointerUp);
    this._el.removeEventListener('lostpointercapture', h.onPointerUp);
    this._el.removeEventListener('contextmenu', h.onContextMenu);
    this._el = null;
    this._handlers = {};
  }
}
