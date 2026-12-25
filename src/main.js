// Browser bootstrap: wires GL, assets, sound, input, game state machine, renderer, and HUD.

import { createShadowTexture, dropSkin, loadSkin } from './assets.js';
import {
  ARENA_H,
  ARENA_W,
  DEATH_REASON,
  FISH_TARGET_HEIGHT,
  GAME_STATUS,
  STORAGE_KEYS,
} from './config.js';
import { CatSnakeGame } from './game.js';
import { GL } from './gl.js';
import { InputController } from './input.js';
import { Renderer } from './render.js';
import { sound } from './sound.js';

const $ = (id) => document.getElementById(id);

function readStorage(key, fallback) {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
}

function writeStorage(key, val) {
  try {
    localStorage.setItem(key, String(val));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

async function init() {
  const stage = $('stage');
  const bgCanvas = $('bgCanvas');
  const glCanvas = $('glCanvas');
  const fxCanvas = $('fxCanvas');

  const scoreValue = $('scoreValue');
  const lengthValue = $('lengthValue');
  const bestValue = $('bestValue');
  const soundBtn = $('soundBtn');
  const pauseBtn = $('pauseBtn');
  const skinBtns = [...document.querySelectorAll('.skin-btn')];

  const titleOverlay = $('titleOverlay');
  const pauseOverlay = $('pauseOverlay');
  const gameOverOverlay = $('gameOverOverlay');
  const titleMascot = $('titleMascot');
  const pauseMascot = $('pauseMascot');
  const gameOverMascot = $('gameOverMascot');
  const gameOverTitle = $('gameOverTitle');
  const recordBadge = $('recordBadge');
  const finalScore = $('finalScore');
  const finalFish = $('finalFish');
  const finalLength = $('finalLength');
  const startBtn = $('startBtn');
  const resumeBtn = $('resumeBtn');
  const restartFromPauseBtn = $('restartFromPauseBtn');
  const retryBtn = $('retryBtn');
  const errorText = $('errorText');

  const savedBest = Number(readStorage(STORAGE_KEYS.bestScore, '0')) || 0;
  let currentSkinId = readStorage(STORAGE_KEYS.skin, 'anime');
  if (currentSkinId !== 'anime' && currentSkinId !== 'tang') currentSkinId = 'anime';
  const savedSound = readStorage(STORAGE_KEYS.soundOn, '1') !== '0';

  sound.setEnabled(savedSound);
  soundBtn.textContent = savedSound ? '🔊' : '🔇';
  bestValue.textContent = String(savedBest);

  const game = new CatSnakeGame({ bestScore: savedBest });

  let gl = null;
  let shadowTex = null;
  let skin = null;
  let renderer = null;
  let skinLoading = false;

  try {
    gl = new GL(glCanvas);
    shadowTex = createShadowTexture(gl);
    renderer = new Renderer(bgCanvas, glCanvas, fxCanvas, gl, shadowTex);
    renderer.resize(window.devicePixelRatio || 1);
  } catch (err) {
    errorText.textContent = err.message || 'WebGL2 初始化失败';
    errorText.hidden = false;
    startBtn.disabled = true;
    return;
  }

  function syncMascots(skinId) {
    titleMascot.src = `assets/art/${skinId}/sit.webp`;
    pauseMascot.src = `assets/art/${skinId}/sit_sleep.webp`;
    gameOverMascot.src = `assets/art/${skinId}/${game.newRecord ? 'sit_hug' : 'sit_happy'}.webp`;
    for (const btn of skinBtns) {
      btn.classList.toggle('active', btn.dataset.skin === skinId);
    }
  }

  function syncFishRingOffset(loadedSkin) {
    const fb = loadedSkin.fishBounds;
    const scale = FISH_TARGET_HEIGHT / fb.visibleH;
    game.fish.ringOffsetY = Math.max(12, (fb.centerY - fb.ringY) * scale);
  }

  async function applySkin(skinId) {
    if (skinLoading) return;
    skinLoading = true;
    try {
      const next = await loadSkin(gl, skinId);
      if (skin) dropSkin(gl, skin);
      skin = next;
      currentSkinId = next.skin;
      writeStorage(STORAGE_KEYS.skin, currentSkinId);
      syncFishRingOffset(next);
      syncMascots(currentSkinId);
    } catch (err) {
      console.error(err);
      errorText.textContent = err.message || '皮肤资源加载失败';
      errorText.hidden = false;
    } finally {
      skinLoading = false;
    }
  }

  function syncOverlays() {
    titleOverlay.hidden = game.status !== GAME_STATUS.TITLE;
    pauseOverlay.hidden = game.status !== GAME_STATUS.PAUSED;
    gameOverOverlay.hidden = game.status !== GAME_STATUS.GAME_OVER;

    const canPause =
      game.status === GAME_STATUS.PLAYING || game.status === GAME_STATUS.PAUSED;
    pauseBtn.disabled = !canPause;
    pauseBtn.textContent = game.status === GAME_STATUS.PAUSED ? '▶' : '⏸';

    if (game.status === GAME_STATUS.GAME_OVER) {
      gameOverTitle.textContent =
        game.deathReason === DEATH_REASON.KILL_BY_SELF ? '咬到尾巴啦！' : '撞墙啦！';
      finalScore.textContent = String(game.score);
      finalFish.textContent = String(game.fishEaten);
      finalLength.textContent = `${game.getLengthMeters()} m`;
      recordBadge.hidden = !game.newRecord;
      gameOverMascot.src = `assets/art/${currentSkinId}/${game.newRecord ? 'sit_hug' : 'sit_happy'}.webp`;
    }
  }

  function syncHud() {
    scoreValue.textContent = String(game.score);
    lengthValue.textContent = `${game.getLengthMeters()} m`;
    bestValue.textContent = String(game.bestScore);
  }

  function toArenaCoords(clientX, clientY) {
    const rect = stage.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * ARENA_W,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * ARENA_H,
    };
  }

  const input = new InputController({
    onFirstGesture: () => sound.init(),
    onPauseToggle: () => {
      if (game.status === GAME_STATUS.PLAYING || game.status === GAME_STATUS.PAUSED) {
        input.endJoystick();
        game.togglePause();
        syncOverlays();
      }
    },
    onConfirm: () => {
      if (game.status === GAME_STATUS.TITLE || game.status === GAME_STATUS.GAME_OVER) {
        startGame();
      } else if (game.status === GAME_STATUS.PAUSED) {
        game.togglePause();
        syncOverlays();
      }
    },
  });

  input.attach(
    stage,
    toArenaCoords,
    () => game.heading,
    () => game.status === GAME_STATUS.PLAYING
  );

  function startGame() {
    if (!skin) return;
    sound.init();
    input.reset(0);
    game.start();
    syncFishRingOffset(skin);
    syncHud();
    syncOverlays();
  }

  startBtn.addEventListener('click', startGame);
  retryBtn.addEventListener('click', startGame);
  restartFromPauseBtn.addEventListener('click', startGame);
  resumeBtn.addEventListener('click', () => {
    if (game.status === GAME_STATUS.PAUSED) {
      game.togglePause();
      syncOverlays();
    }
  });
  pauseBtn.addEventListener('click', () => {
    if (game.status === GAME_STATUS.PLAYING || game.status === GAME_STATUS.PAUSED) {
      input.endJoystick();
      game.togglePause();
      syncOverlays();
    }
  });

  soundBtn.addEventListener('click', () => {
    sound.init();
    sound.setEnabled(!sound.on);
    soundBtn.textContent = sound.on ? '🔊' : '🔇';
    writeStorage(STORAGE_KEYS.soundOn, sound.on ? '1' : '0');
  });

  for (const btn of skinBtns) {
    btn.addEventListener('click', () => {
      const target = btn.dataset.skin;
      if (target && target !== currentSkinId) {
        applySkin(target);
      }
    });
  }

  window.addEventListener('resize', () => {
    renderer.resize(window.devicePixelRatio || 1);
  });

  syncMascots(currentSkinId);
  await applySkin(currentSkinId);
  syncHud();
  syncOverlays();

  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    const steering = input.getSteering(game.heading);
    game.step(dt, steering);

    const events = game.drainEvents();
    if (events.length) {
      for (const ev of events) {
        if (ev.type === 'start') {
          sound.onStart();
        } else if (ev.type === 'fish_land') {
          sound.onFishLand();
        } else if (ev.type === 'eat') {
          sound.onEat({ boosted: ev.boosted, milestone: ev.milestone });
          writeStorage(STORAGE_KEYS.bestScore, ev.bestScore);
        } else if (ev.type === 'crash') {
          sound.onCrash();
          input.endJoystick();
          syncOverlays();
        }
      }
      syncHud();
    } else if (game.status === GAME_STATUS.PLAYING) {
      // Smoothly update body length readout while stretching after eating
      lengthValue.textContent = `${game.getLengthMeters()} m`;
    }

    renderer.render(game, skin, steering.joystick);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

init();
