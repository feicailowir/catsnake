import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BODY_WIDTH,
  BOUNDS,
  DEATH_REASON,
  FISH_SPAWN_MARGIN,
  GAME_STATUS,
  GROW_PER_FISH,
  HEAD_HIT_OFFSET,
  INITIAL_LEN,
  MIN_TURN_RADIUS,
  PORTRAIT_ARENA_H,
  PORTRAIT_ARENA_W,
  SAFE_NECK_LEN,
} from '../src/config.js';
import { ToyFish } from '../src/fish.js';
import { CatSnakeGame } from '../src/game.js';
import { InputController, JOYSTICK_FOLLOW_DIST, JOYSTICK_RADIUS } from '../src/input.js';
import { SoundEngine } from '../src/sound.js';
import { Spine } from '../src/spine.js';

const ANIME_NOODLE = {
  w: 981,
  h: 1602,
  cx: 463.0,
  top: 18,
  foot: 1586,
  pit: 450,
  cut1: 943,
  cut2: 1129,
  bodyW: 242,
  headW: 490,
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('Spine: reset, advance, exact head tangent, and finite 3-layer noodle meshes', () => {
  const spine = new Spine();
  spine.reset(300, 300, 0, INITIAL_LEN);
  assert.ok(spine.totalLen >= INITIAL_LEN);

  // Move right smoothly
  for (let i = 1; i <= 20; i++) {
    spine.advance(300 + i * 4, 300, 0, INITIAL_LEN);
  }
  const [hx, hy, tx, ty] = spine.sample(0, 0);
  assert.equal(hx, 380);
  assert.equal(hy, 300);
  // Tangent at l=0 points from head toward tail => (-1, 0) when heading right (0)
  assert.ok(Math.abs(tx + 1) < 1e-6);
  assert.ok(Math.abs(ty) < 1e-6);

  const scale = BODY_WIDTH / ANIME_NOODLE.bodyW;
  const meshes = spine.buildNoodleMeshes(ANIME_NOODLE, scale, INITIAL_LEN, 0, false, 5, 0.2);
  assert.ok(meshes.lower.length >= 2);
  assert.ok(meshes.middle.length >= 2);
  assert.ok(meshes.upper.length >= 2);

  for (const part of [meshes.lower, meshes.middle, meshes.upper]) {
    for (const row of part) {
      for (const v of row) {
        assert.equal(v.length, 4);
        assert.ok(v.every(Number.isFinite));
      }
    }
  }
});

test('Spine: ignores safe neck during tight 180° U-turn and detects deliberate tail loop', () => {
  const spine = new Spine();
  const bodyLen = 360;
  // Walk a smooth tight semicircle of radius MIN_TURN_RADIUS (38px)
  let x = 200;
  let y = 300;
  let h = 0;
  spine.reset(x, y, h, bodyLen);

  // Advance straight right first
  for (let i = 0; i < 60; i++) {
    x += 3;
    spine.advance(x, y, h, bodyLen);
  }

  // Turn 180° smoothly at MIN_TURN_RADIUS
  const steps = 40;
  for (let i = 1; i <= steps; i++) {
    const a = (Math.PI * i) / steps;
    const cx = 380 + Math.sin(a) * MIN_TURN_RADIUS;
    const cy = 300 + (1 - Math.cos(a)) * MIN_TURN_RADIUS;
    h = a;
    spine.advance(cx, cy, h, bodyLen);
  }
  const headHitX = spine.pts[0].x + Math.cos(h) * HEAD_HIT_OFFSET;
  const headHitY = spine.pts[0].y + Math.sin(h) * HEAD_HIT_OFFSET;
  assert.equal(
    spine.checkSelfCollision(headHitX, headHitY, bodyLen, SAFE_NECK_LEN, 23),
    false
  );

  // Now deliberately hit the straight tail segment
  const [tailX, tailY] = spine.posAt(bodyLen - 20);
  assert.equal(
    spine.checkSelfCollision(tailX, tailY, bodyLen, SAFE_NECK_LEN, 23),
    true
  );
});

test('ToyFish: safe spawn bounds and dropping -> retracting -> idle rope lifecycle', () => {
  const rng = mulberry32(42);
  const spine = new Spine();
  spine.reset(300, 320, 0, INITIAL_LEN);

  const fish = new ToyFish();
  fish.spawn(BOUNDS, spine, { x: 322, y: 320 }, INITIAL_LEN, rng);

  assert.equal(fish.state, 'dropping');
  assert.ok(fish.targetX >= BOUNDS.minX + FISH_SPAWN_MARGIN);
  assert.ok(fish.targetX <= BOUNDS.maxX - FISH_SPAWN_MARGIN);
  assert.ok(fish.targetY >= BOUNDS.minY + FISH_SPAWN_MARGIN);
  assert.ok(fish.targetY <= BOUNDS.maxY - FISH_SPAWN_MARGIN);
  assert.ok(Math.hypot(fish.targetX - 322, fish.targetY - 320) >= 95);

  let sawLand = false;
  let sawRetractDone = false;
  for (let i = 0; i < 200; i++) {
    fish.step(1 / 60);
    for (const ev of fish.drainEvents()) {
      if (ev === 'land') {
        sawLand = true;
        assert.equal(fish.state, 'retracting');
        assert.ok(fish.ropeEndY > 0);
      }
      if (ev === 'retract_done') {
        sawRetractDone = true;
        assert.equal(fish.state, 'idle');
        assert.ok(fish.ropeEndY <= 0);
      }
    }
    if (sawRetractDone) break;
  }
  assert.equal(sawLand, true);
  assert.equal(sawRetractDone, true);
  assert.equal(fish.getVisualState().showRope, false);
});

test('InputController: 4-way keyboard, anti-180 guard, and 360° joystick drag ring', () => {
  const input = new InputController();
  input.reset(0);

  // Opposite left while heading right (0) should be ignored
  input.handleKeyDown('ArrowLeft', 0);
  assert.equal(input.turnQueue.length, 0);

  // Up then Left queues cleanly
  input.handleKeyDown('KeyW', 0);
  input.handleKeyDown('KeyA', 0);
  assert.equal(input.turnQueue.length, 2);
  assert.ok(Math.abs(input.getSteering(0).desiredHeading + Math.PI / 2) < 1e-6);

  // Boost tracks Space key
  input.handleKeyDown('Space', 0);
  assert.equal(input.getSteering(0).boost, true);
  input.handleKeyUp('Space');
  assert.equal(input.getSteering(0).boost, false);

  // Mouse joystick deadzone & 360° angle
  input.startJoystick(1, 200, 200);
  input.moveJoystick(1, 204, 202); // inside 8px deadzone
  assert.equal(input.mode, 'keyboard');

  const diag = 20;
  input.moveJoystick(1, 200 + diag, 200 + diag);
  assert.equal(input.mode, 'joystick');
  assert.ok(Math.abs(input.desiredHeading - Math.PI / 4) < 1e-6);
  assert.ok(Math.abs(input.joystick.magnitude - Math.hypot(diag, diag) / JOYSTICK_RADIUS) < 1e-3);

  // Clamp magnitude to 1.0 when dragged past outer ring radius
  input.moveJoystick(1, 200 + 40, 200 + 40);
  assert.equal(input.joystick.magnitude, 1);

  // Soft-follow origin when dragged far past JOYSTICK_FOLLOW_DIST
  input.moveJoystick(1, 200 + 180, 200);
  assert.ok(input.joystick.originX > 200);
  assert.ok(Math.hypot(input.joystick.currX - input.joystick.originX, 0) <= JOYSTICK_FOLLOW_DIST + 0.5);

  input.endJoystick(1);
  assert.equal(input.joystick.active, false);
});

test('CatSnakeGame: start, eat fish growth/score, reach/panic expressions, and wall death', () => {
  const game = new CatSnakeGame({ rng: mulberry32(7) });
  assert.equal(game.status, GAME_STATUS.TITLE);

  game.start();
  assert.equal(game.status, GAME_STATUS.PLAYING);
  assert.equal(game.score, 0);

  // Place fish directly in front of the cat to test reach expression & eating
  const head = game.getHeadHit();
  game.fish.state = 'idle';
  game.fish.x = head.x + 80;
  game.fish.y = head.y;
  game.fish.targetX = game.fish.x;
  game.fish.targetY = game.fish.y;

  game.step(1 / 60, { desiredHeading: 0, boost: false });
  assert.equal(game.expression, 'noodle_reach');

  // Move fish onto cat head -> should eat on next step
  const head2 = game.getHeadHit();
  game.fish.x = head2.x + 5;
  game.fish.y = head2.y;
  game.step(1 / 60, { desiredHeading: 0, boost: false });
  assert.equal(game.score, 10);
  assert.equal(game.fishEaten, 1);
  assert.equal(game.targetBodyLen, INITIAL_LEN + GROW_PER_FISH);
  assert.equal(game.fish.state, 'dropping');

  // Place cat near right wall -> should show panic before hitting, then KILL_BY_WALL
  game.pitX = BOUNDS.maxX - 80;
  game.pitY = 300;
  game.heading = 0;
  game.spine.reset(game.pitX, game.pitY, 0, game.bodyLen);
  game.step(1 / 60, { desiredHeading: 0, boost: false });
  assert.equal(game.expression, 'noodle_panic');

  for (let i = 0; i < 60 && game.status === GAME_STATUS.PLAYING; i++) {
    game.step(1 / 60, { desiredHeading: 0, boost: false });
  }
  assert.equal(game.status, GAME_STATUS.GAME_OVER);
  assert.equal(game.deathReason, DEATH_REASON.KILL_BY_WALL);
});

test('CatSnakeGame: emits score milestone celebrations across 50 and 100 boundaries', () => {
  const game = new CatSnakeGame({ rng: mulberry32(11) });
  game.start();

  const eatNow = (boost = false) => {
    const head = game.getHeadHit();
    game.fish.state = 'idle';
    game.fish.x = head.x + 4;
    game.fish.y = head.y;
    game.fish.targetX = game.fish.x;
    game.fish.targetY = game.fish.y;
    game.drainEvents();
    game.step(1 / 60, { desiredHeading: game.heading, boost });
    return game.drainEvents().find((ev) => ev.type === 'eat');
  };

  // Normal eat below 50 emits milestone: null
  game.score = 20;
  const normalEv = eatNow(false);
  assert.equal(normalEv.score, 30);
  assert.equal(normalEv.milestone, null);

  // Boosted jump across 50 (45 -> 60) emits milestone: 50 and spawns celebration popup
  game.score = 45;
  game.popups = [];
  const ev50 = eatNow(true);
  assert.equal(ev50.score, 60);
  assert.equal(ev50.milestone, 50);
  assert.ok(game.popups.some((p) => p.text.includes('50')));

  // Crossing 100 emits milestone: 100
  game.score = 90;
  game.popups = [];
  const ev100 = eatNow(false);
  assert.equal(ev100.score, 100);
  assert.equal(ev100.milestone, 100);
  assert.ok(game.popups.some((p) => p.text.includes('100')));
});

test('CatSnakeGame: portrait arena sizing (640x840) spawns fish in bounds and kills at bottom wall', () => {
  const game = new CatSnakeGame({ rng: mulberry32(19) });
  game.setArenaSize(PORTRAIT_ARENA_W, PORTRAIT_ARENA_H);
  assert.equal(game.arenaW, 640);
  assert.equal(game.arenaH, 840);
  game.start();
  assert.ok(game.fish.targetX >= game.bounds.minX && game.fish.targetX <= game.bounds.maxX);
  assert.ok(game.fish.targetY >= game.bounds.minY && game.fish.targetY <= game.bounds.maxY);

  // Move downward into the portrait bottom wall near y = 840
  game.pitX = 320;
  game.pitY = PORTRAIT_ARENA_H - 70;
  game.heading = Math.PI / 2;
  game.spine.reset(game.pitX, game.pitY, game.heading, game.bodyLen);
  for (let i = 0; i < 60 && game.status === GAME_STATUS.PLAYING; i++) {
    game.step(1 / 60, { desiredHeading: Math.PI / 2, boost: false });
  }
  assert.equal(game.status, GAME_STATUS.GAME_OVER);
  assert.equal(game.deathReason, DEATH_REASON.KILL_BY_WALL);
});

test('InputController: setTouchBoost works independently from keyboard Space and clears on reset', () => {
  const input = new InputController();
  input.reset(0);
  assert.equal(input.boost, false);

  input.setTouchBoost(true);
  assert.equal(input.boost, true);
  assert.equal(input.getSteering(0).boost, true);

  // Pressing and releasing Space keeps touch boost active
  input.handleKeyDown('Space', 0);
  input.handleKeyUp('Space');
  assert.equal(input.boost, true);

  input.setTouchBoost(false);
  assert.equal(input.boost, false);

  input.setTouchBoost(true);
  input.reset(0);
  assert.equal(input.boost, false);
});

function createMockAudioContextClass() {
  const instances = [];
  class MockAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 1.0;
      this.sampleRate = 44100;
      this.destination = { kind: 'dest' };
      this.onstatechange = null;
      this.resumeCalls = 0;
      this.oscillators = [];
      this.bufferSources = [];
      this.closed = false;
      instances.push(this);
    }
    close() {
      this.closed = true;
      this.state = 'closed';
      return Promise.resolve();
    }
    createGain() {
      return {
        gain: {
          value: 1,
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect(target) {
          return target;
        },
      };
    }
    createOscillator() {
      const osc = {
        type: 'sine',
        startedAt: null,
        stoppedAt: null,
        frequency: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect(target) {
          return target;
        },
        start(t) {
          this.startedAt = t;
        },
        stop(t) {
          this.stoppedAt = t;
        },
      };
      this.oscillators.push(osc);
      return osc;
    }
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        channels,
        length,
        sampleRate,
        getChannelData(idx) {
          return data[idx];
        },
      };
    }
    createBufferSource() {
      const src = {
        buffer: null,
        loop: false,
        started: false,
        stopped: false,
        disconnected: false,
        connect(target) {
          return target;
        },
        start() {
          this.started = true;
        },
        stop() {
          this.stopped = true;
        },
        disconnect() {
          this.disconnected = true;
        },
      };
      this.bufferSources.push(src);
      return src;
    }
    resume() {
      this.resumeCalls += 1;
      this.state = 'running';
      if (this.onstatechange) this.onstatechange();
      return Promise.resolve();
    }
  }
  return { MockAudioContext, instances };
}

test('SoundEngine: resumes suspended/interrupted context and plays score chime on eat', async () => {
  const { MockAudioContext, instances } = createMockAudioContextClass();
  const sfx = new SoundEngine({ AudioContextCtor: MockAudioContext });
  sfx.init();
  const ctx = instances[0];

  // Simulate iOS/WeChat idle audio interruption
  ctx.state = 'interrupted';
  sfx.onEat({ boosted: false, milestone: null });
  await new Promise((r) => setImmediate(r));
  assert.ok(ctx.resumeCalls >= 1);
  assert.equal(ctx.oscillators.length, 2);
  assert.ok(ctx.oscillators.every((o) => o.startedAt !== null));

  // Simulate suspended context after long quiet period
  ctx.oscillators.length = 0;
  ctx.state = 'suspended';
  sfx.onEat({ boosted: true, milestone: null });
  await new Promise((r) => setImmediate(r));
  assert.equal(ctx.oscillators.length, 3);
});

test('SoundEngine: silent keepalive runs only while active, unmuted, and visible', () => {
  const { MockAudioContext, instances } = createMockAudioContextClass();
  const sfx = new SoundEngine({ AudioContextCtor: MockAudioContext });
  sfx.init();
  const ctx = instances[0];

  assert.equal(sfx.keepAliveNode, null);
  sfx.setActive(true);
  assert.ok(sfx.keepAliveNode);
  const loopSrc = sfx.keepAliveNode;
  assert.equal(loopSrc.loop, true);
  assert.equal(loopSrc.started, true);

  sfx.handleVisibilityChange(true);
  assert.equal(sfx.keepAliveNode, null);
  assert.equal(loopSrc.stopped, true);
  assert.equal(loopSrc.disconnected, true);

  sfx.handleVisibilityChange(false);
  assert.ok(sfx.keepAliveNode);

  // Muting stops keepalive and prevents playing chimes
  ctx.oscillators.length = 0;
  sfx.setEnabled(false);
  assert.equal(sfx.keepAliveNode, null);
  sfx.onEat({ boosted: false, milestone: null });
  assert.equal(ctx.oscillators.length, 0);

  // Deactivating stops keepalive too
  sfx.setEnabled(true);
  assert.ok(sfx.keepAliveNode);
  sfx.setActive(false);
  assert.equal(sfx.keepAliveNode, null);
});

test('SoundEngine: keepalive buffer is non-zero and sub-audible micro-dither', () => {
  const { MockAudioContext } = createMockAudioContextClass();
  const sfx = new SoundEngine({ AudioContextCtor: MockAudioContext });
  sfx.init();
  sfx.setActive(true);
  assert.ok(sfx.keepAliveNode && sfx.keepAliveNode.buffer);

  const samples = sfx.keepAliveNode.buffer.getChannelData(0);
  let maxAbs = 0;
  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > maxAbs) maxAbs = abs;
  }
  assert.ok(maxAbs > 0);
  assert.ok(maxAbs <= 0.0002);
});

test('SoundEngine: recovers from stalled AudioContext clock on Windows Edge', () => {
  let fakeNow = 1000;
  const { MockAudioContext, instances } = createMockAudioContextClass();
  const sfx = new SoundEngine({
    AudioContextCtor: MockAudioContext,
    now: () => fakeNow,
  });
  sfx.init();
  sfx.setActive(true);
  assert.equal(instances.length, 1);
  const frozenCtx = instances[0];

  // Advance wall clock by 5s while frozenCtx.currentTime stays stuck at 1.0
  fakeNow += 5000;
  sfx.onEat({ boosted: false, milestone: null });

  assert.equal(frozenCtx.closed, true);
  assert.equal(instances.length, 2);
  const freshCtx = instances[1];
  assert.equal(freshCtx.oscillators.length, 2);
  assert.ok(freshCtx.oscillators.every((o) => o.startedAt !== null));
});
