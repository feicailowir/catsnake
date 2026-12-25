// Pure CatSnake simulation & state machine.
// Zero DOM / WebGL dependencies — directly unit-testable in Node.js.

import {
  ARENA_H,
  ARENA_W,
  BASE_SPEED,
  BODY_RADIUS,
  BOOST_MULT,
  DEATH_REASON,
  FISH_EAT_RADIUS,
  GAME_STATUS,
  GROW_PER_FISH,
  HEAD_HIT_OFFSET,
  HEAD_RADIUS,
  INITIAL_LEN,
  MAX_BASE_SPEED,
  MAX_VISIBLE_LEN,
  MIN_TURN_RADIUS,
  MODES,
  PANIC_LOOKAHEAD,
  REACH_DISTANCE,
  SAFE_NECK_LEN,
  SCORE_MILESTONE_STEP,
  SPEED_PER_FISH,
  angleDiff,
  makeBounds,
  normalizeAngle,
} from './config.js';
import { ToyFish } from './fish.js';
import { Spine } from './spine.js';

export class CatSnakeGame {
  constructor(options = {}) {
    this.mode = MODES[options.modeId] || MODES.classic;
    this.rng = options.rng || Math.random;
    this.bestScore = Number(options.bestScore) || 0;
    this.arenaW = options.arenaW || ARENA_W;
    this.arenaH = options.arenaH || ARENA_H;
    this.bounds = makeBounds(this.arenaW, this.arenaH);

    this.status = GAME_STATUS.TITLE;
    this.deathReason = DEATH_REASON.NONE;
    this.score = 0;
    this.fishEaten = 0;
    this.newRecord = false;

    this.bodyLen = INITIAL_LEN;
    this.targetBodyLen = INITIAL_LEN;
    this.heading = 0;
    this.pitX = this.arenaW * 0.34;
    this.pitY = this.arenaH * 0.52;
    this.speed = BASE_SPEED;
    this.boosting = false;

    this.expression = 'noodle_free';
    this.jelly = 0;
    this.jt = 0;
    this.dangerGlow = 0;
    this.elapsed = 0;

    this.spine = new Spine();
    this.fish = new ToyFish();
    this.particles = [];
    this.popups = [];
    this.events = [];

    this._resetEntities();
  }

  setArenaSize(w, h) {
    if (this.arenaW === w && this.arenaH === h) return;
    this.arenaW = w;
    this.arenaH = h;
    this.bounds = makeBounds(w, h);
    if (this.status === GAME_STATUS.TITLE) {
      this._resetEntities();
    }
  }

  _resetEntities() {
    this.pitX = this.arenaW * 0.34;
    this.pitY = this.arenaH * 0.52;
    this.heading = 0;
    this.bodyLen = INITIAL_LEN;
    this.targetBodyLen = INITIAL_LEN;
    this.speed = BASE_SPEED;
    this.boosting = false;
    this.expression = 'noodle_free';
    this.jelly = 0;
    this.jt = 0;
    this.dangerGlow = 0;
    this.elapsed = 0;
    this.score = 0;
    this.fishEaten = 0;
    this.newRecord = false;
    this.deathReason = DEATH_REASON.NONE;
    this.particles = [];
    this.popups = [];
    this.spine.reset(this.pitX, this.pitY, this.heading, this.bodyLen);
  }

  start() {
    this._resetEntities();
    this.status = GAME_STATUS.PLAYING;
    this.fish.spawn(this.bounds, this.spine, this.getHeadHit(), this.visibleLen, this.rng);
    this.events.push({ type: 'start' });
  }

  togglePause() {
    if (this.status === GAME_STATUS.PLAYING) {
      this.status = GAME_STATUS.PAUSED;
      this.events.push({ type: 'pause' });
    } else if (this.status === GAME_STATUS.PAUSED) {
      this.status = GAME_STATUS.PLAYING;
      this.events.push({ type: 'resume' });
    }
  }

  get visibleLen() {
    return Math.min(MAX_VISIBLE_LEN, this.bodyLen);
  }

  getHeadHit() {
    return {
      x: this.pitX + Math.cos(this.heading) * HEAD_HIT_OFFSET,
      y: this.pitY + Math.sin(this.heading) * HEAD_HIT_OFFSET,
    };
  }

  getLengthMeters() {
    return ((this.bodyLen + 70) / 100).toFixed(2);
  }

  _spawnEatFx(x, y, pts, boosted) {
    const colors = boosted
      ? ['#ff7bb6', '#ffd166', '#9b7dff', '#73c2ff']
      : ['#9b7dff', '#ff99c8', '#7dd3fc', '#fde68a'];
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14 + (this.rng() - 0.5) * 0.4;
      const spd = 70 + this.rng() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        r: 3 + this.rng() * 4,
        color: colors[i % colors.length],
        life: 0.45 + this.rng() * 0.25,
        age: 0,
      });
    }
    this.popups.push({
      x,
      y: y - 14,
      text: `+${pts}`,
      color: boosted ? '#e85d99' : '#6c56c8',
      life: 0.78,
      age: 0,
    });
  }

  _spawnMilestoneFx(x, y, milestone) {
    const isMajor = milestone % 100 === 0;
    const colors = ['#ffd166', '#ff7bb6', '#a78bfa', '#67e8f9'];
    const count = isMajor ? 24 : 18;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (this.rng() - 0.5) * 0.25;
      const spd = (isMajor ? 130 : 100) + this.rng() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 45,
        r: (isMajor ? 4.5 : 3.8) + this.rng() * 3.5,
        color: colors[i % colors.length],
        life: 0.7 + this.rng() * 0.3,
        age: 0,
      });
    }
    this.popups.push({
      x,
      y: y - 44,
      text: `★ ${milestone}分达成!`,
      color: isMajor ? '#d97706' : '#db2777',
      life: 1.25,
      age: 0,
    });
  }

  _stepFx(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 180 * dt;
      p.vx *= Math.exp(-3 * dt);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.age += dt;
      if (pop.age >= pop.life) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y -= 52 * dt;
    }
  }

  die(reason) {
    if (this.status !== GAME_STATUS.PLAYING) return;
    this.status = GAME_STATUS.GAME_OVER;
    this.deathReason = reason;
    this.expression = 'noodle_panic';
    this.dangerGlow = 1;
    this.jelly = 9;
    this.jt = 0;
    this.events.push({ type: 'crash', reason });
  }

  _isWallDanger(x, y, margin) {
    return (
      x < this.bounds.minX + margin ||
      x > this.bounds.maxX - margin ||
      y < this.bounds.minY + margin ||
      y > this.bounds.maxY - margin
    );
  }

  step(rawDt, steering = {}) {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    this.jt += dt;
    this.jelly *= Math.exp(-3.4 * dt);
    this._stepFx(dt);

    if (this.status !== GAME_STATUS.PLAYING) {
      if (this.status === GAME_STATUS.GAME_OVER) {
        this.dangerGlow = Math.max(0.28, this.dangerGlow - dt * 1.2);
      }
      return;
    }

    this.elapsed += dt;
    this.boosting = Boolean(steering.boost);
    const base = Math.min(MAX_BASE_SPEED, BASE_SPEED + this.fishEaten * SPEED_PER_FISH);
    this.speed = this.boosting ? base * BOOST_MULT : base;

    // Smooth steering limited by MIN_TURN_RADIUS so inner mesh bends never pinch
    if (typeof steering.desiredHeading === 'number' && Number.isFinite(steering.desiredHeading)) {
      const diff = angleDiff(this.heading, steering.desiredHeading);
      const maxTurn = (this.speed / MIN_TURN_RADIUS) * dt;
      if (Math.abs(diff) <= maxTurn) {
        this.heading = normalizeAngle(steering.desiredHeading);
      } else {
        this.heading = normalizeAngle(this.heading + Math.sign(diff) * maxTurn);
      }
    }

    // Advance head armpit (pit) & ease visible body length smoothly
    this.pitX += Math.cos(this.heading) * this.speed * dt;
    this.pitY += Math.sin(this.heading) * this.speed * dt;
    this.bodyLen += (this.targetBodyLen - this.bodyLen) * (1 - Math.exp(-7 * dt));

    const visLen = this.visibleLen;
    this.spine.advance(this.pitX, this.pitY, this.heading, visLen);

    const head = this.getHeadHit();

    // Wall collision
    if (!this.mode.wallWrap && this._isWallDanger(head.x, head.y, HEAD_RADIUS)) {
      this.die(DEATH_REASON.KILL_BY_WALL);
      return;
    }

    // Self collision (skips safe neck so tight 180° turns never false-trigger)
    if (
      this.spine.checkSelfCollision(
        head.x,
        head.y,
        visLen,
        SAFE_NECK_LEN,
        HEAD_RADIUS + BODY_RADIUS - 3
      )
    ) {
      this.die(DEATH_REASON.KILL_BY_SELF);
      return;
    }

    // Update collectible 大肥鱼
    this.fish.step(dt);
    for (const ev of this.fish.drainEvents()) {
      if (ev === 'land') this.events.push({ type: 'fish_land' });
    }

    // Check eat collision
    if (this.fish.isEdible()) {
      const fDist = Math.hypot(head.x - this.fish.x, head.y - this.fish.y);
      if (fDist <= FISH_EAT_RADIUS + HEAD_RADIUS) {
        const pts = this.mode.scorePerFish + (this.boosting ? this.mode.boostScoreBonus : 0);
        const prevScore = this.score;
        this.score += pts;
        this.fishEaten += 1;
        this.targetBodyLen += GROW_PER_FISH;
        this.jelly = 7.5;
        this.jt = 0;

        const prevStep = Math.floor(prevScore / SCORE_MILESTONE_STEP);
        const nextStep = Math.floor(this.score / SCORE_MILESTONE_STEP);
        const milestone = nextStep > prevStep ? nextStep * SCORE_MILESTONE_STEP : null;

        if (this.score > this.bestScore) {
          this.bestScore = this.score;
          this.newRecord = true;
        }

        this._spawnEatFx(this.fish.x, this.fish.y, pts, this.boosting);
        if (milestone !== null) {
          this._spawnMilestoneFx(this.fish.x, this.fish.y, milestone);
        }
        this.events.push({
          type: 'eat',
          fishEaten: this.fishEaten,
          score: this.score,
          bestScore: this.bestScore,
          boosted: this.boosting,
          milestone,
        });

        this.fish.spawn(this.bounds, this.spine, head, visLen, this.rng);
      }
    }

    // Expression & danger lookahead
    const lookX = head.x + Math.cos(this.heading) * PANIC_LOOKAHEAD;
    const lookY = head.y + Math.sin(this.heading) * PANIC_LOOKAHEAD;
    const wallNear =
      !this.mode.wallWrap && this._isWallDanger(lookX, lookY, HEAD_RADIUS + 4);
    const bodyNear =
      visLen > SAFE_NECK_LEN &&
      this.spine.distanceToBody(lookX, lookY, visLen, SAFE_NECK_LEN) < HEAD_RADIUS + BODY_RADIUS + 8;

    const dangerTarget = wallNear || bodyNear ? 1 : 0;
    this.dangerGlow += (dangerTarget - this.dangerGlow) * (1 - Math.exp(-8 * dt));

    const dfx = this.fish.x - head.x;
    const dfy = this.fish.y - head.y;
    const fishDist = Math.hypot(dfx, dfy);
    const facingFish = Math.abs(angleDiff(this.heading, Math.atan2(dfy, dfx))) < 1.15;

    if (wallNear || bodyNear) {
      this.expression = 'noodle_panic';
    } else if (fishDist <= REACH_DISTANCE && facingFish) {
      this.expression = 'noodle_reach';
    } else if (this.boosting) {
      this.expression = 'noodle_work';
    } else {
      this.expression = 'noodle_free';
    }
  }

  drainEvents() {
    if (!this.events.length) return [];
    const out = this.events;
    this.events = [];
    return out;
  }
}
