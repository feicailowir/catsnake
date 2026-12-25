// Pure configuration constants for 长条猫贪吃蛇 (CatSnake).
// Zero DOM / WebGL dependencies so pure modules run cleanly in Node.js tests.

export const ARENA_W = 960;
export const ARENA_H = 640;
export const PORTRAIT_ARENA_W = 640;
export const PORTRAIT_ARENA_H = 840;
export const WALL_PAD = 24;

export const makeBounds = (w, h) =>
  Object.freeze({
    minX: WALL_PAD,
    maxX: w - WALL_PAD,
    minY: WALL_PAD,
    maxY: h - WALL_PAD,
  });

export const BOUNDS = makeBounds(ARENA_W, ARENA_H);

// Cat geometry & gameplay tuning (logical px / seconds)
export const BODY_WIDTH = 34;
export const INITIAL_LEN = 150;
export const GROW_PER_FISH = 34;
export const MAX_VISIBLE_LEN = 2600;

export const BASE_SPEED = 190;
export const SPEED_PER_FISH = 3.5;
export const MAX_BASE_SPEED = 290;
export const BOOST_MULT = 1.45;

// Ensures inner bend radius >= MIN_TURN_RADIUS - BODY_WIDTH / 2 = 21px > 0
export const MIN_TURN_RADIUS = 38;
export const HEAD_HIT_OFFSET = 22;
export const HEAD_RADIUS = 13;
export const BODY_RADIUS = 13;
export const SAFE_NECK_LEN = 130;

export const FISH_EAT_RADIUS = 28;
export const FISH_TARGET_HEIGHT = 74;
export const FISH_SPAWN_MARGIN = 56;
export const SCORE_MILESTONE_STEP = 50;

export const PANIC_LOOKAHEAD = 62;
export const REACH_DISTANCE = 140;

export const SKINS = Object.freeze([
  { id: 'anime', label: '原版' },
  { id: 'tang', label: '糖猫' },
]);

// Verified pixel bounds for stripping only the vertical teaser-wand rope above the clasp tab,
// preserving 100% of 大肥鱼's ahoge (呆毛) and clasp ring.
export const ROPE_MASK = Object.freeze({
  anime: {
    xMin: 249,
    xMax: 263,
    yMax: 294,
    bodyTop: 264,
    bodyBottom: 763,
    ringY: 296,
    color: '#7f67ad',
    highlight: '#efe3fb',
    border: '#5f498b',
  },
  tang: {
    xMin: 249,
    xMax: 264,
    yMax: 286,
    bodyTop: 254,
    bodyBottom: 767,
    ringY: 288,
    color: '#a392c3',
    highlight: '#ded2f0',
    border: '#7c6aa0',
  },
});

// Extensible mode registry — foundation for adding future modes (obstacles, wrap, timed, etc.)
export const MODES = Object.freeze({
  classic: {
    id: 'classic',
    label: '经典模式',
    wallWrap: false,
    scorePerFish: 10,
    boostScoreBonus: 5,
  },
});

export const GAME_STATUS = Object.freeze({
  TITLE: 'TITLE',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  GAME_OVER: 'GAME_OVER',
});

// Named in homage to the author's original C snake.h enum GAME_STATUS
export const DEATH_REASON = Object.freeze({
  NONE: 'NONE',
  KILL_BY_WALL: 'KILL_BY_WALL',
  KILL_BY_SELF: 'KILL_BY_SELF',
});

export const STORAGE_KEYS = Object.freeze({
  bestScore: 'catsnake.bestScore.v1',
  skin: 'catsnake.skin.v1',
  soundOn: 'catsnake.soundOn.v1',
});

export const normalizeAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export const angleDiff = (from, to) => normalizeAngle(to - from);
