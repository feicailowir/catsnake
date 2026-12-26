// Skin & procedural texture loader for CatSnake.
// Strips only the verified vertical rope strip from toy_fish.png so the ahoge & clasp ring stay intact.

import { ROPE_MASK, SKINS } from './config.js';

// Only load the 5 sprites actually rendered in WebGL2.
// sit*.png portraits are rendered directly by HTML <img> overlays.
const NEEDED_IMAGES = [
  'noodle_free',
  'noodle_reach',
  'noodle_panic',
  'noodle_work',
  'toy_fish',
];

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`加载图片失败: ${src}`));
    img.src = src;
  });

function makeCleanFishCanvas(fishImg, mask) {
  const c = document.createElement('canvas');
  c.width = fishImg.naturalWidth || fishImg.width;
  c.height = fishImg.naturalHeight || fishImg.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(fishImg, 0, 0);
  // Erase only the vertical rope column above the clasp ring tab.
  ctx.clearRect(mask.xMin, 0, mask.xMax - mask.xMin, mask.yMax);
  return c;
}

export function createShadowTexture(gl) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(72, 54, 128, 0.24)');
  grad.addColorStop(0.55, 'rgba(72, 54, 128, 0.12)');
  grad.addColorStop(1, 'rgba(72, 54, 128, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return gl.texture(c);
}

export async function loadSkin(gl, skinId) {
  const valid = SKINS.some((s) => s.id === skinId) ? skinId : SKINS[0].id;
  const res = await fetch(`assets/art/${valid}/art.json`);
  if (!res.ok) throw new Error(`加载皮肤配置失败: ${valid}`);
  const cfg = await res.json();

  const imgs = await Promise.all(
    NEEDED_IMAGES.map((name) => loadImage(`assets/art/${valid}/${name}.webp?v=2`))
  );

  const tex = {};
  let fishImg = null;
  NEEDED_IMAGES.forEach((name, idx) => {
    if (name === 'toy_fish') {
      fishImg = imgs[idx];
    } else {
      tex[name] = gl.texture(imgs[idx]);
    }
  });

  const mask = ROPE_MASK[valid];
  const cleanFish = makeCleanFishCanvas(fishImg, mask);
  tex.toy_fish_clean = gl.texture(cleanFish);

  const fishBounds = {
    w: cfg.toy.w,
    h: cfg.toy.h,
    cx: cfg.toy.cx,
    top: mask.bodyTop,
    bottom: mask.bodyBottom,
    centerY: (mask.bodyTop + mask.bodyBottom) * 0.5,
    visibleH: mask.bodyBottom - mask.bodyTop,
    ringY: mask.ringY,
  };

  return {
    ...cfg,
    skin: valid,
    tex,
    ropeStyle: mask,
    fishBounds,
  };
}

export function dropSkin(gl, skin) {
  if (!skin || !skin.tex) return;
  for (const tex of Object.values(skin.tex)) {
    gl.deleteTexture(tex);
  }
}
