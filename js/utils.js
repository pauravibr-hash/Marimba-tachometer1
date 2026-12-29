(function (global) {
  'use strict';

  const HS = (global.HorrorStage = global.HorrorStage || {});

  /**
   * Deterministic Mulberry32 PRNG so stone masonry, cracks, trees, and dust
   * stay rock-solid across frames and resizes without strobing.
   */
  function createRng(seed) {
    let a = seed >>> 0;
    return function rand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function range(rng, min, max) {
    return min + (max - min) * rng();
  }

  function intRange(rng, min, max) {
    return Math.floor(range(rng, min, max + 1));
  }

  function rgba(r, g, b, a) {
    return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${clamp(a, 0, 1).toFixed(3)})`;
  }

  function mixColor(c1, c2, t) {
    const k = clamp(t, 0, 1);
    return [
      lerp(c1[0], c2[0], k),
      lerp(c1[1], c2[1], k),
      lerp(c1[2], c2[2], k),
    ];
  }

  function createOffscreen(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    return canvas;
  }

  /**
   * Builds a subtle repeatable film/soot grain texture once.
   */
  function buildGrainPattern(ctx) {
    const size = 160;
    const tile = createOffscreen(size, size);
    const tctx = tile.getContext('2d');
    const img = tctx.createImageData(size, size);
    const data = img.data;
    const rng = createRng(99417);

    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(rng() * 255);
      data[i] = v;
      data[i + 1] = Math.max(0, v - 8);
      data[i + 2] = Math.max(0, v - 14);
      data[i + 3] = Math.floor(rng() * 24);
    }

    tctx.putImageData(img, 0, 0);
    return ctx.createPattern(tile, 'repeat');
  }

  /**
   * Point on an ellipse arc (angle in radians).
   */
  function ellipsePoint(cx, cy, rx, ry, angle) {
    return {
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
    };
  }

  /**
   * Draws a jagged organic crack polyline from (x, y).
   */
  function strokeCrack(ctx, rng, x, y, angle, length, segments, width, color) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    let cx = x;
    let cy = y;
    let dir = angle;
    const step = length / segments;

    for (let i = 0; i < segments; i++) {
      dir += range(rng, -0.55, 0.55);
      const len = step * range(rng, 0.65, 1.35);
      cx += Math.cos(dir) * len;
      cy += Math.sin(dir) * len;
      ctx.lineTo(cx, cy);

      if (segments > 3 && i > 1 && i < segments - 1 && rng() > 0.68) {
        const branchAngle = dir + (rng() > 0.5 ? 1 : -1) * range(rng, 0.45, 1.0);
        const bx = cx + Math.cos(branchAngle) * len * range(rng, 0.8, 1.6);
        const by = cy + Math.sin(branchAngle) * len * range(rng, 0.8, 1.6);
        ctx.moveTo(cx, cy);
        ctx.lineTo(bx, by);
        ctx.moveTo(cx, cy);
      }
    }

    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.restore();
  }

  HS.utils = {
    createRng,
    clamp,
    lerp,
    smoothstep,
    range,
    intRange,
    rgba,
    mixColor,
    createOffscreen,
    buildGrainPattern,
    ellipsePoint,
    strokeCrack,
  };
})(window);
