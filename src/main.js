// Browser bootstrap: wires GL, assets, sound, input, game state machine, renderer, and HUD.

import { createShadowTexture, dropSkin, loadSkin } from './assets.js?v=3';
import {
  ARENA_H,
  ARENA_W,
  DEATH_REASON,
  FISH_TARGET_HEIGHT,
  GAME_STATUS,
  PORTRAIT_ARENA_H,
  PORTRAIT_ARENA_W,
  STORAGE_KEYS,
} from './config.js';
import { CatSnakeGame } from './game.js';
import { GL } from './gl.js';
import { InputController } from './input.js';
import { Renderer } from './render.js';
import { sound } from './sound.js?v=2';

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
  const stageWrap = $('stageWrap');
  const stage = $('stage');
  const bgCanvas = $('bgCanvas');
  const glCanvas = $('glCanvas');
  const fxCanvas = $('fxCanvas');
  const boostBtn = $('boostBtn');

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

  function pickArenaSize() {
    const isPortraitPhone =
      window.innerHeight > window.innerWidth * 1.1 && window.innerWidth <= 768;
    return isPortraitPhone
      ? { w: PORTRAIT_ARENA_W, h: PORTRAIT_ARENA_H }
      : { w: ARENA_W, h: ARENA_H };
  }

  const initialArena = pickArenaSize();
  const game = new CatSnakeGame({
    bestScore: savedBest,
    arenaW: initialArena.w,
    arenaH: initialArena.h,
  });

  let gl = null;
  let shadowTex = null;
  let skin = null;
  let renderer = null;
  let skinLoading = false;

  function fitStage() {
    if (!renderer) return;
    const availW = Math.max(120, stageWrap.clientWidth);
    const availH = Math.max(120, stageWrap.clientHeight);
    const ratio = game.arenaW / game.arenaH;
    let w = availW;
    let h = w / ratio;
    if (h > availH) {
      h = availH;
      w = h * ratio;
    }
    stage.style.width = `${Math.floor(w)}px`;
    stage.style.height = `${Math.floor(h)}px`;
    renderer.resize(window.devicePixelRatio || 1, game.arenaW, game.arenaH, game.bounds);
  }

  function syncOrientationLayout() {
    if (game.status === GAME_STATUS.TITLE || game.status === GAME_STATUS.GAME_OVER) {
      const next = pickArenaSize();
      game.setArenaSize(next.w, next.h);
    }
    fitStage();
  }

  try {
    gl = new GL(glCanvas);
    shadowTex = createShadowTexture(gl);
    renderer = new Renderer(bgCanvas, glCanvas, fxCanvas, gl, shadowTex);
    fitStage();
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
    sound.setActive(game.status === GAME_STATUS.PLAYING);
    boostBtn.hidden = game.status !== GAME_STATUS.PLAYING;
    if (boostBtn.hidden) {
      boostBtn.classList.remove('active');
    }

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
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * game.arenaW,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * game.arenaH,
    };
  }

  // Multi-touch bottom-left boost button (works simultaneously with 360° joystick)
  const boostPointers = new Set();
  function syncTouchBoost() {
    const active = boostPointers.size > 0 && game.status === GAME_STATUS.PLAYING;
    input.setTouchBoost(active);
    boostBtn.classList.toggle('active', active);
  }
  function clearTouchBoost() {
    boostPointers.clear();
    input.setTouchBoost(false);
    boostBtn.classList.remove('active');
  }

  boostBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    sound.init();
    if (game.status !== GAME_STATUS.PLAYING) return;
    boostPointers.add(e.pointerId);
    try {
      boostBtn.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture support
    }
    syncTouchBoost();
  });
  const onBoostEnd = (e) => {
    e.stopPropagation();
    boostPointers.delete(e.pointerId);
    syncTouchBoost();
  };
  boostBtn.addEventListener('pointerup', onBoostEnd);
  boostBtn.addEventListener('pointercancel', onBoostEnd);
  boostBtn.addEventListener('lostpointercapture', onBoostEnd);
  boostBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('blur', clearTouchBoost);

  const input = new InputController({
    onFirstGesture: () => sound.init(),
    onPauseToggle: () => {
      if (game.status === GAME_STATUS.PLAYING || game.status === GAME_STATUS.PAUSED) {
        input.endJoystick();
        clearTouchBoost();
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
    clearTouchBoost();
    const next = pickArenaSize();
    game.setArenaSize(next.w, next.h);
    fitStage();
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
    sound.init();
    if (game.status === GAME_STATUS.PAUSED) {
      game.togglePause();
      syncOverlays();
    }
  });
  pauseBtn.addEventListener('click', () => {
    if (game.status === GAME_STATUS.PLAYING || game.status === GAME_STATUS.PAUSED) {
      input.endJoystick();
      clearTouchBoost();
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
    syncOrientationLayout();
  });

  document.addEventListener('visibilitychange', () => {
    sound.handleVisibilityChange(document.hidden);
  });

  const recoverAudio = () => {
    if (game.status === GAME_STATUS.PLAYING && sound.on) {
      sound.init();
    }
  };
  window.addEventListener('pointerup', recoverAudio);
  window.addEventListener('touchend', recoverAudio, { passive: true });

  syncMascots(currentSkinId);
  await applySkin(currentSkinId);
  syncOrientationLayout();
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
          clearTouchBoost();
          syncOverlays();
        }
      }
      syncHud();
    } else if (game.status === GAME_STATUS.PLAYING) {
      // Smoothly update body length readout while stretching after eating
      lengthValue.textContent = `${game.getLengthMeters()} m`;
    }

    if (game.status === GAME_STATUS.PLAYING) {
      boostBtn.classList.toggle('active', game.boosting);
    }

    renderer.render(game, skin, steering.joystick);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

init();
