// Pure path-history spine & HachiPet-style 3-section noodle mesh builder.
// Zero DOM / WebGL dependencies — directly unit-testable in Node.js.

const SPACING = 3;

// Mirror-tile UV coordinate so fur textures (tang skin) never streak when stretched.
const fold = (d, n) => {
  if (n <= 0) return 0;
  const m = ((d % (2 * n)) + 2 * n) % (2 * n);
  return m < n ? m : 2 * n - m;
};

const lerp = (a, b, t) => a + (b - a) * t;

export class Spine {
  constructor() {
    this.pts = [];
    this.arc = [];
    this.totalLen = 0;
  }

  reset(x, y, heading, length) {
    const backX = -Math.cos(heading);
    const backY = -Math.sin(heading);
    const initLen = length + 60;
    const count = Math.ceil(initLen / SPACING);
    this.pts = [];
    for (let i = 0; i <= count; i++) {
      const d = Math.min(i * SPACING, initLen);
      this.pts.push({ x: x + backX * d, y: y + backY * d });
    }
    this._rebuildArc();
  }

  advance(newX, newY, _heading, targetLen) {
    if (this.pts.length === 0) {
      this.pts.push({ x: newX, y: newY });
      this._rebuildArc();
      return;
    }

    const head = this.pts[0];
    const dist = Math.hypot(newX - head.x, newY - head.y);
    if (dist < 1e-6) return;

    if (this.pts.length === 1) {
      this.pts.unshift({ x: newX, y: newY });
    } else {
      const next = this.pts[1];
      const segLen = Math.hypot(newX - next.x, newY - next.y);
      if (segLen >= SPACING) {
        // Insert evenly spaced breadcrumb points if frame delta moved far
        const steps = Math.floor(segLen / SPACING);
        const dx = newX - next.x;
        const dy = newY - next.y;
        const inserted = [];
        for (let i = 1; i < steps; i++) {
          const f = (i * SPACING) / segLen;
          inserted.push({ x: next.x + dx * f, y: next.y + dy * f });
        }
        inserted.reverse();
        this.pts[0] = { x: newX, y: newY };
        this.pts.splice(1, 0, ...inserted);
      } else {
        this.pts[0] = { x: newX, y: newY };
      }
    }

    this._rebuildArc();

    const keepLen = targetLen + 80;
    if (this.totalLen > keepLen) {
      while (this.pts.length > 2 && this.arc[this.pts.length - 2] > keepLen) {
        this.pts.pop();
        this.arc.pop();
      }
      this.totalLen = this.arc[this.arc.length - 1];
    }
  }

  _rebuildArc() {
    const n = this.pts.length;
    this.arc = new Array(n);
    this.arc[0] = 0;
    for (let i = 1; i < n; i++) {
      const a = this.pts[i - 1];
      const b = this.pts[i];
      this.arc[i] = this.arc[i - 1] + Math.hypot(b.x - a.x, b.y - a.y);
    }
    this.totalLen = this.arc[n - 1] || 0;
  }

  posAt(l) {
    const n = this.pts.length;
    if (n === 0) return [0, 0];
    if (n === 1 || l <= 0) return [this.pts[0].x, this.pts[0].y];
    if (l >= this.totalLen) return [this.pts[n - 1].x, this.pts[n - 1].y];

    // Binary search segment containing arc length l
    let lo = 0;
    let hi = n - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (this.arc[mid] <= l) lo = mid;
      else hi = mid;
    }
    const a0 = this.arc[lo];
    const a1 = this.arc[hi];
    const span = a1 - a0;
    const t = span > 1e-6 ? (l - a0) / span : 0;
    return [
      this.pts[lo].x + (this.pts[hi].x - this.pts[lo].x) * t,
      this.pts[lo].y + (this.pts[hi].y - this.pts[lo].y) * t,
    ];
  }

  // Returns [x, y, tx, ty] where (tx, ty) is the unit tangent from head (l=0) toward tail (l=L).
  sample(l, heading) {
    const clamped = Math.max(0, Math.min(this.totalLen, l));
    const [x, y] = this.posAt(clamped);

    if (clamped <= 2 || this.totalLen < 4) {
      return [x, y, -Math.cos(heading), -Math.sin(heading)];
    }

    const l0 = Math.max(0, clamped - 8);
    const l1 = Math.min(this.totalLen, clamped + 8);
    const [x0, y0] = this.posAt(l0);
    const [x1, y1] = this.posAt(l1);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) {
      return [x, y, -Math.cos(heading), -Math.sin(heading)];
    }
    return [x, y, dx / len, dy / len];
  }

  // Adapted from HachiPet's draw.js noodleMesh().
  // Returns { lower, middle, upper } — render in THAT order so head/paws always sit on top!
  buildNoodleMeshes(cfg, scale, bodyLen, heading, fur, jelly = 0, jt = 0) {
    const { w, h, cx, pit, cut1, cut2, foot, bodyW } = cfg;
    const L = Math.max(40, bodyLen);

    const a = (cut1 - pit) * scale;
    const z = (foot - cut2) * scale;
    const m0 = (cut2 - cut1) * scale;
    const squash = Math.min(1, L / (a + z + m0 * 0.25));
    const A = a * squash;
    const Z = z * squash;
    const M = Math.max(0, L - A - Z);

    const at = (t) => {
      const [x, y, tx, ty] = this.sample(t * L, heading);
      const nx = ty;
      const ny = -tx;
      const j = jelly ? jelly * Math.sin(Math.PI * t) * Math.sin(jt * 24 - t * 6) : 0;
      return [x + j * nx, y + j * ny, nx, ny];
    };

    const row = (l, v, n, u0, u1, thin = 1) => {
      const t = Math.max(0, Math.min(1, l / L));
      const [x, y, nx, ny] = at(t);
      const over = l < 0 ? l : Math.max(0, l - L);
      const out = [];
      for (let i = 0; i <= n; i++) {
        const u = lerp(u0, u1, i / n);
        const d = (u * w - cx) * scale * thin;
        out.push([
          x + nx * d - ny * over,
          y + ny * d + nx * over,
          u,
          v / h,
        ]);
      }
      return out;
    };

    const seg = (n, l0, l1, v0, v1, fn) =>
      Array.from({ length: n + 1 }, (_, i) =>
        fn(lerp(l0, l1, i / n), lerp(v0, v1, i / n), i / n)
      );

    const wide = (l, v) => row(l, v, 20, 0, 1);
    const e = (bodyW * 0.56) / w;
    const c = cx / w;
    const midSteps = Math.max(28, Math.ceil(M / 8));
    const thin = Math.min(0.08, Math.max(0, M / (m0 || 1) - 1) * 0.008);

    const upper = [
      row(-pit * scale, 0, 20, 0, 1),
      ...seg(12, 0, A, pit, cut1, wide),
    ];

    const middle = seg(midSteps, A, A + M, 0, M / scale, (l, d, t) =>
      row(
        l,
        cut1 + (fur ? fold(d, cut2 - cut1) : Math.min(1, m0 / (M || 1)) * d),
        6,
        c - e,
        c + e,
        1 - thin * Math.sin(Math.PI * t)
      )
    );

    const lower = [
      ...seg(10, A + M, L, cut2, foot, wide),
      row(L + (h - foot) * scale, h, 20, 0, 1),
    ];

    return { lower, middle, upper };
  }

  checkSelfCollision(headHitX, headHitY, bodyLen, safeNeckLen, hitDist) {
    if (bodyLen <= safeNeckLen) return false;
    const hitSq = hitDist * hitDist;
    for (let l = safeNeckLen; l <= bodyLen; l += 10) {
      const [bx, by] = this.posAt(l);
      const dx = headHitX - bx;
      const dy = headHitY - by;
      if (dx * dx + dy * dy <= hitSq) return true;
    }
    return false;
  }

  distanceToBody(px, py, bodyLen, startLen = 0) {
    if (this.totalLen <= startLen) return Infinity;
    const end = Math.min(bodyLen, this.totalLen);
    let minSq = Infinity;
    for (let l = startLen; l <= end; l += 12) {
      const [bx, by] = this.posAt(l);
      const dx = px - bx;
      const dy = py - by;
      const dSq = dx * dx + dy * dy;
      if (dSq < minSq) minSq = dSq;
    }
    return Math.sqrt(minSq);
  }
}
