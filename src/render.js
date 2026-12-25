// Layered canvas renderer:
// - bgCanvas (2D): cozy cream-lavender arena floor & rounded wall frame (drawn on resize)
// - glCanvas (WebGL2): soft shadows, clean 大肥鱼 body sprite, and 3-layer curved noodle cat
// - fxCanvas (2D): teaser-wand rope, warning vignette, particles/popups, and 360° joystick ring

import {
  ARENA_H,
  ARENA_W,
  BODY_WIDTH,
  BOUNDS,
  FISH_TARGET_HEIGHT,
  GAME_STATUS,
  WALL_PAD,
} from './config.js';
import { JOYSTICK_RADIUS } from './input.js';

function quadRows(cx, cy, halfW, halfH, angle = 0) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pt = (lx, ly, u, v) => [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos, u, v];
  return [
    [pt(-halfW, -halfH, 0, 0), pt(halfW, -halfH, 1, 0)],
    [pt(-halfW, halfH, 0, 1), pt(halfW, halfH, 1, 1)],
  ];
}

function fishRows(fb, targetH, fx, fy, angle, scaleX, scaleY) {
  const s = targetH / fb.visibleH;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pt = (u, v) => {
    const lx = (u * fb.w - fb.cx) * s * scaleX;
    const ly = (v - fb.centerY) * s * scaleY;
    return [fx + lx * cos - ly * sin, fy + lx * sin + ly * cos, u, v / fb.h];
  };
  return [
    [pt(0, fb.top), pt(1, fb.top)],
    [pt(0, fb.bottom), pt(1, fb.bottom)],
  ];
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(bgCanvas, glCanvas, fxCanvas, gl, shadowTex) {
    this.bgCanvas = bgCanvas;
    this.glCanvas = glCanvas;
    this.fxCanvas = fxCanvas;
    this.bgCtx = bgCanvas.getContext('2d');
    this.fxCtx = fxCanvas.getContext('2d');
    this.gl = gl;
    this.shadowTex = shadowTex;
    this.dpr = 1;
    this.arenaW = ARENA_W;
    this.arenaH = ARENA_H;
    this.bounds = BOUNDS;
    this.lastDrawDpr = 0;
    this.lastArenaW = 0;
    this.lastArenaH = 0;
  }

  resize(dpr, arenaW = this.arenaW, arenaH = this.arenaH, bounds = this.bounds) {
    this.dpr = Math.min(2, Math.max(1, dpr || 1));
    this.arenaW = arenaW;
    this.arenaH = arenaH;
    this.bounds = bounds;
    const W = Math.round(this.arenaW * this.dpr);
    const H = Math.round(this.arenaH * this.dpr);
    if (this.bgCanvas.width !== W || this.bgCanvas.height !== H) {
      this.bgCanvas.width = W;
      this.bgCanvas.height = H;
    }
    if (this.fxCanvas.width !== W || this.fxCanvas.height !== H) {
      this.fxCanvas.width = W;
      this.fxCanvas.height = H;
    }
    this.drawBackground();
    this.lastDrawDpr = this.dpr;
    this.lastArenaW = this.arenaW;
    this.lastArenaH = this.arenaH;
  }

  drawBackground() {
    const ctx = this.bgCtx;
    const dpr = this.dpr;
    const arenaW = this.arenaW;
    const arenaH = this.arenaH;
    const b = this.bounds;
    ctx.save();
    ctx.scale(dpr, dpr);

    // Outer border apron (soft lavender-mauve)
    const outerGrad = ctx.createLinearGradient(0, 0, arenaW, arenaH);
    outerGrad.addColorStop(0, '#ebe3fb');
    outerGrad.addColorStop(1, '#dfd5f7');
    ctx.fillStyle = outerGrad;
    ctx.fillRect(0, 0, arenaW, arenaH);

    // Inner playable floor (warm cream-lavender)
    const x = b.minX;
    const y = b.minY;
    const w = b.maxX - b.minX;
    const h = b.maxY - b.minY;
    const r = 20;

    ctx.save();
    roundRectPath(ctx, x, y, w, h, r);
    const floorGrad = ctx.createRadialGradient(
      arenaW * 0.5,
      arenaH * 0.45,
      40,
      arenaW * 0.5,
      arenaH * 0.5,
      Math.max(arenaW, arenaH) * 0.65
    );
    floorGrad.addColorStop(0, '#fffcff');
    floorGrad.addColorStop(1, '#f4effd');
    ctx.fillStyle = floorGrad;
    ctx.fill();
    ctx.clip();

    // Subtle polka-dot grid for spatial motion reference
    ctx.fillStyle = 'rgba(139, 118, 198, 0.14)';
    const step = 40;
    for (let gx = x + 20; gx < b.maxX; gx += step) {
      for (let gy = y + 20; gy < b.maxY; gy += step) {
        ctx.beginPath();
        ctx.arc(gx, gy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Soft inner wall shadow
    ctx.strokeStyle = 'rgba(98, 74, 160, 0.08)';
    ctx.lineWidth = 10;
    roundRectPath(ctx, x, y, w, h, r);
    ctx.stroke();
    ctx.restore();

    // Crisp wall boundary line
    ctx.strokeStyle = '#c5b4ec';
    ctx.lineWidth = 3;
    roundRectPath(ctx, x, y, w, h, r);
    ctx.stroke();

    // Corner tiny diamond accents echoing Hachi's star motif
    ctx.fillStyle = '#c8b6f0';
    for (const [cx, cy] of [
      [WALL_PAD * 0.5, WALL_PAD * 0.5],
      [arenaW - WALL_PAD * 0.5, WALL_PAD * 0.5],
      [WALL_PAD * 0.5, arenaH - WALL_PAD * 0.5],
      [arenaW - WALL_PAD * 0.5, arenaH - WALL_PAD * 0.5],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 4.5);
      ctx.lineTo(cx + 4.5, cy);
      ctx.lineTo(cx, cy + 4.5);
      ctx.lineTo(cx - 4.5, cy);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  render(game, skin, joystick) {
    if (!skin) return;
    if (
      this.lastDrawDpr !== this.dpr ||
      this.lastArenaW !== game.arenaW ||
      this.lastArenaH !== game.arenaH
    ) {
      this.resize(this.dpr, game.arenaW, game.arenaH, game.bounds);
    }

    const gl = this.gl;
    gl.begin(game.arenaW, game.arenaH, this.dpr);

    const fishVis = game.fish.getVisualState();
    const showGameplay = game.status !== GAME_STATUS.TITLE;

    if (showGameplay) {
      // 1. Soft floor shadow under 大肥鱼 (scales up as she descends!)
      const dropProgress = Math.max(
        0.15,
        Math.min(1, 1 - Math.max(0, fishVis.targetY - fishVis.y) / 360)
      );
      gl.mesh(
        this.shadowTex,
        quadRows(fishVis.x, fishVis.targetY + 34, 30 * dropProgress, 10 * dropProgress),
        0.85 * dropProgress
      );

      // 2. Soft floor shadows along sampled cat spine points
      const visLen = game.visibleLen;
      const shadowStep = Math.max(24, visLen / 18);
      for (let l = -12; l <= visLen + 10; l += shadowStep) {
        const [sx, sy] = game.spine.posAt(Math.max(0, l));
        gl.mesh(this.shadowTex, quadRows(sx, sy + 7, 25, 16), 0.34);
      }

      // 3. Clean 大肥鱼 body sprite
      gl.mesh(
        skin.tex.toy_fish_clean,
        fishRows(
          skin.fishBounds,
          FISH_TARGET_HEIGHT,
          fishVis.x,
          fishVis.y,
          fishVis.angle,
          fishVis.scaleX,
          fishVis.scaleY
        ),
        1
      );

      // 4. Long-cat noodle meshes: lower -> middle -> upper so head & paws stay on top!
      const scale = BODY_WIDTH / skin.noodle.bodyW;
      const { lower, middle, upper } = game.spine.buildNoodleMeshes(
        skin.noodle,
        scale,
        visLen,
        game.heading,
        Boolean(skin.fur),
        game.jelly,
        game.jt
      );
      const exprTex = skin.tex[game.expression] || skin.tex.noodle_free;
      gl.mesh(exprTex, lower, 1);
      gl.mesh(exprTex, middle, 1);
      gl.mesh(exprTex, upper, 1);
    }

    // Foreground 2D overlays
    const ctx = this.fxCtx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, game.arenaW, game.arenaH);

    if (showGameplay) {
      this._drawFishRope(ctx, fishVis, skin);
      this._drawDangerVignette(ctx, game.dangerGlow);
      this._drawParticles(ctx, game.particles);
      this._drawPopups(ctx, game.popups);
      if (joystick && joystick.active && game.status === GAME_STATUS.PLAYING) {
        this._drawJoystick(ctx, joystick);
      }
    }

    ctx.restore();
  }

  _drawFishRope(ctx, fishVis, skin) {
    if (!fishVis.showRope || fishVis.ropeEndY <= 0) return;

    const style = skin.ropeStyle;
    // Sync rope attachment point slightly with fish's horizontal sway while dropping
    const endX = fishVis.ropeTopX + (fishVis.x - fishVis.ropeTopX) * 0.65;
    const endY = Math.max(0, fishVis.ropeEndY);

    ctx.save();
    ctx.lineCap = 'round';

    // Outer cord border
    ctx.strokeStyle = style.border;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(fishVis.ropeTopX, -2);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // Main lavender cord
    ctx.strokeStyle = style.color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(fishVis.ropeTopX, -2);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // Inner sheen highlight
    ctx.strokeStyle = style.highlight;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(fishVis.ropeTopX - 0.5, -2);
    ctx.lineTo(endX - 0.5, endY);
    ctx.stroke();

    // Tiny knot/clasp bead at tip when zipping back up
    ctx.fillStyle = style.highlight;
    ctx.strokeStyle = style.border;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(endX, endY, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  _drawDangerVignette(ctx, amount) {
    if (amount <= 0.02) return;
    const b = this.bounds;
    ctx.save();
    roundRectPath(ctx, b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY, 20);
    ctx.strokeStyle = `rgba(235, 92, 134, ${Math.min(0.65, amount * 0.55)})`;
    ctx.lineWidth = 6 + amount * 8;
    ctx.stroke();
    ctx.restore();
  }

  _drawParticles(ctx, particles) {
    if (!particles.length) return;
    ctx.save();
    for (const p of particles) {
      const alpha = Math.max(0, 1 - p.age / p.life);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      // Cute 4-point star sparkle
      const r = p.r * (0.6 + alpha * 0.5);
      ctx.moveTo(p.x, p.y - r * 1.3);
      ctx.lineTo(p.x + r * 0.45, p.y - r * 0.45);
      ctx.lineTo(p.x + r * 1.3, p.y);
      ctx.lineTo(p.x + r * 0.45, p.y + r * 0.45);
      ctx.lineTo(p.x, p.y + r * 1.3);
      ctx.lineTo(p.x - r * 0.45, p.y + r * 0.45);
      ctx.lineTo(p.x - r * 1.3, p.y);
      ctx.lineTo(p.x - r * 0.45, p.y - r * 0.45);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _drawPopups(ctx, popups) {
    if (!popups.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 20px "PingFang SC", "Microsoft YaHei", sans-serif';
    for (const pop of popups) {
      const t = pop.age / pop.life;
      const alpha = Math.max(0, 1 - t * t);
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }

  _drawJoystick(ctx, j) {
    const ox = j.originX;
    const oy = j.originY;
    const R = JOYSTICK_RADIUS;
    const dx = j.currX - ox;
    const dy = j.currY - oy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, R);
    const kx = dist > 0.001 ? ox + (dx / dist) * clamped : ox;
    const ky = dist > 0.001 ? oy + (dy / dist) * clamped : oy;

    ctx.save();

    // Outer translucent drag ring ("拖动圆框")
    ctx.fillStyle = 'rgba(139, 114, 214, 0.12)';
    ctx.strokeStyle = 'rgba(116, 92, 194, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ox, oy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Subtle 4-way tick marks inside outer ring
    ctx.strokeStyle = 'rgba(116, 92, 194, 0.32)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 2) * i;
      ctx.beginPath();
      ctx.moveTo(ox + Math.cos(a) * (R - 8), oy + Math.sin(a) * (R - 8));
      ctx.lineTo(ox + Math.cos(a) * (R - 2), oy + Math.sin(a) * (R - 2));
      ctx.stroke();
    }

    // Active direction arc + chevron arrow
    if (j.magnitude > 0.12) {
      ctx.strokeStyle = 'rgba(124, 92, 224, 0.9)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ox, oy, R, j.angle - 0.5, j.angle + 0.5);
      ctx.stroke();

      const ax = ox + Math.cos(j.angle) * (R + 10);
      const ay = oy + Math.sin(j.angle) * (R + 10);
      const leftX = ax - Math.cos(j.angle - 0.55) * 9;
      const leftY = ay - Math.sin(j.angle - 0.55) * 9;
      const rightX = ax - Math.cos(j.angle + 0.55) * 9;
      const rightY = ay - Math.sin(j.angle + 0.55) * 9;
      ctx.fillStyle = 'rgba(124, 92, 224, 0.9)';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(leftX, leftY);
      ctx.lineTo(rightX, rightY);
      ctx.closePath();
      ctx.fill();
    }

    // Soft tether line from center to thumb knob
    if (clamped > 4) {
      ctx.strokeStyle = 'rgba(124, 92, 224, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(kx, ky);
      ctx.stroke();
    }

    // Center dot
    ctx.fillStyle = 'rgba(116, 92, 194, 0.45)';
    ctx.beginPath();
    ctx.arc(ox, oy, 4, 0, Math.PI * 2);
    ctx.fill();

    // Thumb knob
    ctx.fillStyle = 'rgba(255, 252, 255, 0.92)';
    ctx.strokeStyle = 'rgba(124, 92, 224, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(kx, ky, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
