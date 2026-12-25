// Pure state machine for the teaser-wand 大肥鱼 (ToyFish) collectible.
// Lifecycle: 'dropping' (falls from ceiling on rope) -> 'retracting' (rope zips back up) -> 'idle' (soft hover).

import { FISH_SPAWN_MARGIN } from './config.js';

export class ToyFish {
  constructor() {
    this.state = 'idle';
    this.targetX = 0;
    this.targetY = 0;
    this.x = 0;
    this.y = -60;
    this.vy = 0;
    this.sway = 0;
    this.swayV = 0;
    this.ropeEndY = -10;
    this.ropeSpeed = 0;
    this.scaleX = 1;
    this.scaleY = 1;
    this.scaleV = 0;
    this.bobT = 0;
    this.ringOffsetY = 26;
    this.events = [];
  }

  spawn(bounds, spine, headPos, bodyLen, rng = Math.random) {
    const minX = bounds.minX + FISH_SPAWN_MARGIN;
    const maxX = bounds.maxX - FISH_SPAWN_MARGIN;
    const minY = bounds.minY + FISH_SPAWN_MARGIN + 10;
    const maxY = bounds.maxY - FISH_SPAWN_MARGIN;

    let bestX = (minX + maxX) * 0.5;
    let bestY = (minY + maxY) * 0.5;
    let bestScore = -1;

    for (let i = 0; i < 60; i++) {
      const cx = minX + rng() * (maxX - minX);
      const cy = minY + rng() * (maxY - minY);
      const dHead = headPos ? Math.hypot(cx - headPos.x, cy - headPos.y) : 200;
      const dBody = spine ? spine.distanceToBody(cx, cy, bodyLen, 0) : 200;

      if (dHead >= 95 && dBody >= 54) {
        bestX = cx;
        bestY = cy;
        bestScore = Infinity;
        break;
      }

      const score = Math.min(dHead * 0.8, dBody * 1.4);
      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
        bestY = cy;
      }
    }

    this.targetX = bestX;
    this.targetY = bestY;
    this.x = bestX;
    this.y = -60;
    this.vy = 180;
    this.sway = (rng() > 0.5 ? 1 : -1) * 0.32;
    this.swayV = 0;
    this.ropeEndY = -60 + this.ringOffsetY;
    this.ropeSpeed = 0;
    this.scaleX = 1;
    this.scaleY = 1;
    this.scaleV = 0;
    this.bobT = 0;
    this.state = 'dropping';
  }

  step(dt) {
    this.bobT += dt;

    if (this.state === 'dropping') {
      // Gravity drop with gentle pendulum swing
      this.vy += 2400 * dt;
      this.y += this.vy * dt;

      const swayA = -28 * this.sway - 3.6 * this.swayV;
      this.swayV += swayA * dt;
      this.sway += this.swayV * dt;

      this.x = this.targetX + Math.sin(this.sway) * 18;
      this.ropeEndY = this.y - this.ringOffsetY;

      if (this.y >= this.targetY) {
        this.y = this.targetY;
        this.x = this.targetX;
        this.vy = 0;
        this.scaleY = 0.82;
        this.scaleX = 1.18;
        this.scaleV = 3.2;
        this.ropeEndY = this.targetY - this.ringOffsetY;
        this.ropeSpeed = 240;
        this.state = 'retracting';
        this.events.push('land');
      }
      return;
    }

    // Spring-damper settle for squash/stretch back toward (1, 1)
    const diff = 1 - this.scaleY;
    this.scaleV += (diff * 150 - this.scaleV * 13) * dt;
    this.scaleY = Math.max(0.7, Math.min(1.25, this.scaleY + this.scaleV * dt));
    this.scaleX = 1 / Math.sqrt(this.scaleY);

    // Gentle sway settle
    const swayA = -24 * this.sway - 5.2 * this.swayV;
    this.swayV += swayA * dt;
    this.sway += this.swayV * dt;

    if (this.state === 'retracting') {
      this.ropeSpeed = Math.min(1800, this.ropeSpeed + 6500 * dt);
      this.ropeEndY -= this.ropeSpeed * dt;
      if (this.ropeEndY <= 0) {
        this.ropeEndY = -10;
        this.state = 'idle';
        this.events.push('retract_done');
      }
    }
  }

  drainEvents() {
    if (!this.events.length) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  isEdible() {
    return this.state !== 'dropping' || this.y >= this.targetY - 45;
  }

  getVisualState() {
    const hoverY = this.state === 'idle' ? Math.sin(this.bobT * 3.1) * 3.5 : 0;
    const hoverAngle =
      this.state === 'idle' ? Math.sin(this.bobT * 2.1) * 0.05 : this.sway;
    return {
      x: this.x,
      y: this.y + hoverY,
      targetY: this.targetY,
      angle: hoverAngle,
      scaleX: this.scaleX,
      scaleY: this.scaleY,
      showRope: this.state === 'dropping' || this.state === 'retracting',
      ropeTopX: this.targetX,
      ropeEndY: this.ropeEndY,
    };
  }
}
