(function (global) {
  'use strict';

  const HS = (global.HorrorStage = global.HorrorStage || {});
  const { createRng, clamp, lerp, range, rgba, mixColor, createOffscreen } = HS.utils;

  class HorrorBackground {
    constructor() {
      this.width = 1280;
      this.height = 720;
      this.stars = [];
      this.cloudBanks = [];
      this.gorgeMist = [];
      this.bolt = null;
      this.skyCache = null;
      this.ridgeCache = null;
      this.initData();
    }

    initData() {
      const rng = createRng(13371);

      this.stars = [];
      for (let i = 0; i < 110; i++) {
        this.stars.push({
          nx: rng(),
          ny: rng() * 0.46,
          r: range(rng, 0.5, 1.7),
          alpha: range(rng, 0.14, 0.62),
          twinkleSpeed: range(rng, 0.8, 2.8),
          phase: range(rng, 0, Math.PI * 2),
          tint: rng() > 0.78 ? [242, 190, 178] : [205, 212, 232],
        });
      }

      // Three parallax cloud strata drifting across the moon and horizon
      this.cloudBanks = [];
      for (let layer = 0; layer < 3; layer++) {
        const count = layer === 0 ? 7 : layer === 1 ? 8 : 6;
        for (let i = 0; i < count; i++) {
          const puffs = [];
          const puffCount = 4 + Math.floor(rng() * 5);
          for (let p = 0; p < puffCount; p++) {
            puffs.push({
              ox: (p / (puffCount - 1) - 0.5) * range(rng, 0.85, 1.15),
              oy: range(rng, -0.24, 0.2),
              rx: range(rng, 0.22, 0.42),
              ry: range(rng, 0.26, 0.55),
            });
          }
          this.cloudBanks.push({
            layer,
            nx: (i / count) * 1.45 - 0.22 + range(rng, -0.06, 0.06),
            ny: layer === 0 ? range(rng, 0.08, 0.26) : layer === 1 ? range(rng, 0.18, 0.38) : range(rng, 0.3, 0.49),
            scaleX: layer === 0 ? range(rng, 0.24, 0.42) : layer === 1 ? range(rng, 0.2, 0.35) : range(rng, 0.25, 0.46),
            scaleY: layer === 0 ? range(rng, 0.055, 0.095) : layer === 1 ? range(rng, 0.045, 0.085) : range(rng, 0.05, 0.09),
            speed: (layer === 0 ? 0.004 : layer === 1 ? 0.0085 : 0.015) * range(rng, 0.78, 1.32),
            alpha: layer === 0 ? 0.42 : layer === 1 ? 0.56 : 0.62,
            puffs,
          });
        }
      }

      // Low drifting mist ribbons behind the amphitheater colonnade
      this.gorgeMist = [];
      for (let i = 0; i < 9; i++) {
        this.gorgeMist.push({
          nx: rng() * 1.4 - 0.2,
          ny: range(rng, 0.36, 0.52),
          w: range(rng, 0.28, 0.58),
          h: range(rng, 0.06, 0.14),
          speed: range(rng, 0.006, 0.017) * (rng() > 0.5 ? 1 : -1),
          alpha: range(rng, 0.08, 0.2),
          phase: range(rng, 0, Math.PI * 2),
        });
      }
    }

    resize(w, h) {
      this.width = w;
      this.height = h;
      this.skyCache = this.buildSkyBackdrop(w, h);
      this.ridgeCache = this.buildDistantRidge(w, h);
    }

    buildSkyBackdrop(w, h) {
      const c = createOffscreen(w, h);
      const ctx = c.getContext('2d');

      // Bruised midnight sky warming into muted arterial crimson at horizon
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.65);
      skyGrad.addColorStop(0.0, '#04030a');
      skyGrad.addColorStop(0.24, '#0c0816');
      skyGrad.addColorStop(0.46, '#1c0c1b');
      skyGrad.addColorStop(0.68, '#381320');
      skyGrad.addColorStop(0.88, '#4c1a24');
      skyGrad.addColorStop(1.0, '#120810');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle atmospheric bruise streaks in upper sky
      const streakRng = createRng(4042);
      for (let i = 0; i < 12; i++) {
        const sx = streakRng() * w;
        const sy = streakRng() * h * 0.42;
        const rw = range(streakRng, w * 0.18, w * 0.44);
        const rh = range(streakRng, h * 0.04, h * 0.11);
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, rw);
        if (i % 3 === 0) {
          g.addColorStop(0, 'rgba(130, 32, 48, 0.09)');
        } else {
          g.addColorStop(0, 'rgba(54, 46, 86, 0.11)');
        }
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(1, rh / rw);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rw, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      return c;
    }

    buildDistantRidge(w, h) {
      const c = createOffscreen(w, h);
      const ctx = c.getContext('2d');
      const rng = createRng(7703);
      const horizonY = h * 0.46;

      // Far mountain & ruined aqueduct silhouette
      ctx.fillStyle = '#0d0710';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, horizonY + h * 0.02);
      const steps = 42;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = t * w;
        const valley = Math.sin(t * Math.PI);
        const ridge =
          Math.sin(t * 9.3) * h * 0.026 +
          Math.cos(t * 21.7) * h * 0.011 +
          range(rng, -h * 0.008, h * 0.008);
        const y = horizonY - h * 0.03 * (1 - valley * 0.72) + ridge;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Gothic ruined cathedral spires & broken bell towers rising from the left/right ridge
      const spires = [
        { nx: 0.11, h: 0.155, w: 0.024, kind: 'cathedral' },
        { nx: 0.16, h: 0.105, w: 0.018, kind: 'broken' },
        { nx: 0.25, h: 0.085, w: 0.028, kind: 'arch' },
        { nx: 0.72, h: 0.095, w: 0.022, kind: 'broken' },
        { nx: 0.81, h: 0.175, w: 0.028, kind: 'cathedral' },
        { nx: 0.87, h: 0.118, w: 0.019, kind: 'spire' },
        { nx: 0.93, h: 0.088, w: 0.022, kind: 'broken' },
      ];

      ctx.fillStyle = '#09050c';
      for (const s of spires) {
        const sx = s.nx * w;
        const sw = s.w * w;
        const sh = s.h * h;
        const baseY = horizonY + h * 0.05;

        if (s.kind === 'cathedral') {
          ctx.beginPath();
          ctx.moveTo(sx - sw * 0.72, baseY);
          ctx.lineTo(sx - sw * 0.56, baseY - sh * 0.54);
          ctx.lineTo(sx - sw * 0.3, baseY - sh * 0.62);
          ctx.lineTo(sx - sw * 0.24, baseY - sh * 0.84);
          ctx.lineTo(sx, baseY - sh);
          ctx.lineTo(sx + sw * 0.22, baseY - sh * 0.82);
          ctx.lineTo(sx + sw * 0.32, baseY - sh * 0.6);
          ctx.lineTo(sx + sw * 0.56, baseY - sh * 0.52);
          ctx.lineTo(sx + sw * 0.72, baseY);
          ctx.closePath();
          ctx.fill();

          // Tiny crooked cross/finial
          ctx.strokeStyle = '#09050c';
          ctx.lineWidth = Math.max(1.2, w * 0.0014);
          ctx.beginPath();
          ctx.moveTo(sx, baseY - sh);
          ctx.lineTo(sx + sw * 0.08, baseY - sh - h * 0.025);
          ctx.moveTo(sx - sw * 0.14, baseY - sh - h * 0.014);
          ctx.lineTo(sx + sw * 0.26, baseY - sh - h * 0.01);
          ctx.stroke();

          // Pale eerie lancet window slit
          ctx.fillStyle = 'rgba(205, 86, 62, 0.38)';
          ctx.beginPath();
          ctx.moveTo(sx - sw * 0.09, baseY - sh * 0.36);
          ctx.quadraticCurveTo(sx, baseY - sh * 0.52, sx + sw * 0.09, baseY - sh * 0.36);
          ctx.lineTo(sx + sw * 0.09, baseY - sh * 0.19);
          ctx.lineTo(sx - sw * 0.09, baseY - sh * 0.19);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#09050c';
        } else if (s.kind === 'spire') {
          ctx.beginPath();
          ctx.moveTo(sx - sw * 0.45, baseY);
          ctx.lineTo(sx - sw * 0.32, baseY - sh * 0.55);
          ctx.lineTo(sx, baseY - sh);
          ctx.lineTo(sx + sw * 0.3, baseY - sh * 0.54);
          ctx.lineTo(sx + sw * 0.45, baseY);
          ctx.closePath();
          ctx.fill();
        } else if (s.kind === 'broken') {
          ctx.beginPath();
          ctx.moveTo(sx - sw * 0.55, baseY);
          ctx.lineTo(sx - sw * 0.52, baseY - sh * 0.92);
          ctx.lineTo(sx - sw * 0.22, baseY - sh * 0.68);
          ctx.lineTo(sx - sw * 0.02, baseY - sh * 0.86);
          ctx.lineTo(sx + sw * 0.24, baseY - sh * 0.58);
          ctx.lineTo(sx + sw * 0.52, baseY - sh * 0.72);
          ctx.lineTo(sx + sw * 0.56, baseY);
          ctx.closePath();
          ctx.fill();
        } else {
          // Ruined belfry arch
          ctx.fillRect(sx - sw * 0.65, baseY - sh, sw * 0.28, sh);
          ctx.fillRect(sx + sw * 0.37, baseY - sh * 0.88, sw * 0.28, sh * 0.88);
          ctx.fillRect(sx - sw * 0.65, baseY - sh, sw * 1.12, sh * 0.22);
        }
      }

      // Skeletal twisted dead cypress/deadwood trees framing outer cliffs
      const treePositions = [0.04, 0.075, 0.2, 0.29, 0.71, 0.76, 0.9, 0.96];
      for (const nx of treePositions) {
        this.drawDeadTree(ctx, rng, nx * w, horizonY + h * 0.028, h * range(rng, 0.05, 0.11));
      }

      return c;
    }

    drawDeadTree(ctx, rng, x, y, height) {
      ctx.save();
      ctx.strokeStyle = '#070409';
      ctx.lineCap = 'round';
      const trunkW = Math.max(1.8, height * 0.075);

      const branch = (bx, by, angle, len, width, depth) => {
        if (depth <= 0 || len < 4) return;
        const ex = bx + Math.cos(angle) * len;
        const ey = by + Math.sin(angle) * len;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(
          (bx + ex) * 0.5 + range(rng, -len * 0.12, len * 0.12),
          (by + ey) * 0.5 + range(rng, -len * 0.08, len * 0.08),
          ex,
          ey
        );
        ctx.stroke();

        const forks = depth === 3 ? 3 : 2;
        for (let i = 0; i < forks; i++) {
          const spread = (i - (forks - 1) * 0.5) * range(rng, 0.36, 0.62) + range(rng, -0.18, 0.18);
          branch(ex, ey, angle + spread, len * range(rng, 0.58, 0.78), width * 0.62, depth - 1);
        }
      };

      branch(x, y, -Math.PI * 0.5 + range(rng, -0.12, 0.12), height * 0.48, trunkW, 3);
      ctx.restore();
    }

    spawnLightningBolt(originXNorm) {
      const rng = createRng(Math.floor(Math.random() * 999999));
      const segments = [];
      let x = originXNorm !== undefined ? originXNorm : range(rng, 0.16, 0.84);
      let y = -0.02;
      const steps = 15;

      for (let i = 0; i < steps; i++) {
        const nx = x + range(rng, -0.048, 0.048);
        const ny = y + range(rng, 0.028, 0.048);
        segments.push({ x1: x, y1: y, x2: nx, y2: ny, main: true });

        if (rng() > 0.56 && i > 1 && i < steps - 2) {
          let bx = nx;
          let by = ny;
          const dir = rng() > 0.5 ? 1 : -1;
          for (let b = 0; b < 4; b++) {
            const bnx = bx + dir * range(rng, 0.015, 0.042);
            const bny = by + range(rng, 0.022, 0.04);
            segments.push({ x1: bx, y1: by, x2: bnx, y2: bny, main: false });
            bx = bnx;
            by = bny;
          }
        }
        x = nx;
        y = ny;
        if (y > 0.49) break;
      }

      this.bolt = {
        segments,
        life: 0.42,
        maxLife: 0.42,
      };
    }

    update(dt, time, tension) {
      const speedScale = 1 + tension * 1.4;
      for (const c of this.cloudBanks) {
        c.nx += c.speed * speedScale * dt;
        if (c.nx > 1.32) c.nx = -0.34;
      }
      for (const m of this.gorgeMist) {
        m.nx += m.speed * speedScale * dt;
        if (m.nx > 1.38) m.nx = -0.45;
        if (m.nx < -0.5) m.nx = 1.32;
      }
      if (this.bolt) {
        this.bolt.life -= dt;
        if (this.bolt.life <= 0) this.bolt = null;
      }
    }

    render(ctx, time, camX, camY, tension, lightningFlash) {
      const w = this.width;
      const h = this.height;

      // 1. Static painted sky gradient
      if (this.skyCache) {
        ctx.drawImage(this.skyCache, 0, 0);
      }

      // Dynamic dread glow rising from horizon as tension/RPM climbs
      if (tension > 0.01 || lightningFlash > 0.01) {
        const dreadAlpha = tension * 0.24;
        const hGlow = ctx.createLinearGradient(0, h * 0.15, 0, h * 0.56);
        hGlow.addColorStop(0, 'rgba(0,0,0,0)');
        hGlow.addColorStop(0.7, rgba(164, 24, 34, dreadAlpha));
        hGlow.addColorStop(1, rgba(212, 68, 36, dreadAlpha * 0.85));
        ctx.fillStyle = hGlow;
        ctx.fillRect(0, h * 0.1, w, h * 0.5);
      }

      // Lightning sky flash wash
      if (lightningFlash > 0.01) {
        const flashGrad = ctx.createRadialGradient(
          w * 0.5 + camX * 0.08,
          h * 0.12,
          0,
          w * 0.5,
          h * 0.24,
          Math.max(w, h) * 0.78
        );
        flashGrad.addColorStop(0, rgba(212, 224, 255, lightningFlash * 0.55));
        flashGrad.addColorStop(0.45, rgba(128, 138, 186, lightningFlash * 0.28));
        flashGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = flashGrad;
        ctx.fillRect(0, 0, w, h * 0.65);
      }

      // 2. Faint cold stars peeking through rifts
      ctx.save();
      const starShiftX = camX * 0.04;
      const starShiftY = camY * 0.03;
      for (const s of this.stars) {
        const tw = 0.6 + 0.4 * Math.sin(time * s.twinkleSpeed + s.phase);
        const alpha = s.alpha * tw * (1 - lightningFlash * 0.7);
        ctx.fillStyle = rgba(s.tint[0], s.tint[1], s.tint[2], alpha);
        ctx.beginPath();
        ctx.arc(s.nx * w + starShiftX, s.ny * h + starShiftY, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 3. Eclipsed Blood-Bone Moon
      const moonX = w * 0.5 + camX * 0.08;
      const moonY = h * 0.205 + camY * 0.06;
      const moonR = Math.min(w, h) * 0.098;
      this.renderBloodMoon(ctx, moonX, moonY, moonR, time, tension, lightningFlash);

      // 4. Upper cloud bank (behind lightning)
      this.renderCloudLayer(ctx, 0, camX * 0.14, camY * 0.08, tension, lightningFlash);

      // 5. Forked lightning bolt behind the distant cathedral ridge
      if (this.bolt) {
        this.renderLightningBolt(ctx, camX * 0.12, camY * 0.06);
      }

      // 6. Mid cloud bank
      this.renderCloudLayer(ctx, 1, camX * 0.2, camY * 0.11, tension, lightningFlash);

      // 7. Distant Gothic Cathedral & Ruin Ridge
      if (this.ridgeCache) {
        ctx.drawImage(this.ridgeCache, Math.round(camX * 0.16), Math.round(camY * 0.09));
      }

      // Slight crimson/moonlit rim flash behind ridge during lightning
      if (lightningFlash > 0.02) {
        const rimGrad = ctx.createLinearGradient(0, h * 0.34, 0, h * 0.52);
        rimGrad.addColorStop(0, 'rgba(0,0,0,0)');
        rimGrad.addColorStop(0.6, rgba(176, 188, 224, lightningFlash * 0.18));
        rimGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rimGrad;
        ctx.fillRect(0, h * 0.33, w, h * 0.2);
      }

      // 8. Low cloud bank & creeping abyssal mist behind the amphitheater arches
      this.renderCloudLayer(ctx, 2, camX * 0.28, camY * 0.14, tension, lightningFlash);
      this.renderGorgeMist(ctx, time, camX * 0.3, camY * 0.16, tension, lightningFlash);
    }

    renderBloodMoon(ctx, mx, my, r, time, tension, flash) {
      const pulse = 0.94 + 0.06 * Math.sin(time * (0.9 + tension * 2.2));
      const moonTint = mixColor([228, 206, 182], [220, 96, 82], clamp(tension * 0.85, 0, 1));
      const haloTint = mixColor([178, 72, 66], [220, 42, 36], clamp(tension, 0, 1));

      // Wide eerie corona glow
      const halo = ctx.createRadialGradient(mx, my, r * 0.72, mx, my, r * 3.8 * pulse);
      halo.addColorStop(0.0, rgba(244, 198, 166, 0.32 + tension * 0.1));
      halo.addColorStop(0.24, rgba(haloTint[0], haloTint[1], haloTint[2], 0.24 + tension * 0.14));
      halo.addColorStop(0.55, rgba(96, 20, 34, 0.12 + flash * 0.08));
      halo.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(mx, my, r * 3.8 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Subtle concentric occult/acoustic halo ring around moon
      ctx.save();
      ctx.strokeStyle = rgba(moonTint[0], moonTint[1], moonTint[2], 0.11 + tension * 0.08);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(mx, my, r * 1.62 + Math.sin(time * 0.5) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([4, 9]);
      ctx.strokeStyle = rgba(haloTint[0], haloTint[1], haloTint[2], 0.14);
      ctx.beginPath();
      ctx.arc(mx, my, r * 2.02, time * 0.03, time * 0.03 + Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Moon disc with craters
      ctx.save();
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.clip();

      const disc = ctx.createRadialGradient(mx - r * 0.22, my - r * 0.18, r * 0.1, mx, my, r * 1.05);
      disc.addColorStop(0, rgba(252, 232, 204, 0.98));
      disc.addColorStop(0.55, rgba(moonTint[0], moonTint[1], moonTint[2], 0.96));
      disc.addColorStop(1, rgba(138, 42, 46, 0.94));
      ctx.fillStyle = disc;
      ctx.fillRect(mx - r, my - r, r * 2, r * 2);

      // Painted lunar maria / bruised scars
      const craters = [
        { ox: -0.28, oy: -0.22, cr: 0.24, a: 0.18 },
        { ox: 0.22, oy: -0.1, cr: 0.19, a: 0.2 },
        { ox: -0.12, oy: 0.28, cr: 0.27, a: 0.22 },
        { ox: 0.34, oy: 0.24, cr: 0.16, a: 0.18 },
        { ox: 0.02, oy: -0.36, cr: 0.14, a: 0.15 },
      ];
      for (const c of craters) {
        ctx.fillStyle = rgba(86, 26, 34, c.a);
        ctx.beginPath();
        ctx.arc(mx + c.ox * r, my + c.oy * r, c.cr * r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Partial creeping eclipse shadow crescent for dread
      const eclipseOffset = lerp(0.86, 0.44, tension);
      ctx.fillStyle = rgba(12, 5, 14, 0.68);
      ctx.beginPath();
      ctx.arc(mx + r * eclipseOffset, my - r * 0.12, r * 0.92, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Razor lunar rim highlight
      ctx.strokeStyle = rgba(255, 224, 188, 0.45);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx, my, r, Math.PI * 0.65, Math.PI * 1.55);
      ctx.stroke();
    }

    renderCloudLayer(ctx, layer, shiftX, shiftY, tension, flash) {
      const w = this.width;
      const h = this.height;
      const baseColor = mixColor(
        layer === 0 ? [24, 15, 28] : layer === 1 ? [19, 10, 20] : [15, 8, 14],
        [44, 12, 18],
        tension * 0.5
      );
      const litColor = mixColor(
        [136, 52, 62],
        [204, 214, 248],
        clamp(flash * 0.85, 0, 1)
      );

      for (const c of this.cloudBanks) {
        if (c.layer !== layer) continue;
        const cx = c.nx * w + shiftX;
        const cy = c.ny * h + shiftY;
        const rx = c.scaleX * w;
        const ry = c.scaleY * h;

        // Subtle rim glow on cloud belly
        ctx.save();
        ctx.translate(cx, cy);
        for (const p of c.puffs) {
          const px = p.ox * rx;
          const py = p.oy * ry;
          const prx = p.rx * rx;
          const pry = p.ry * ry;

          const grad = ctx.createLinearGradient(px, py - pry, px, py + pry);
          grad.addColorStop(0, rgba(baseColor[0], baseColor[1], baseColor[2], c.alpha * 0.88));
          grad.addColorStop(0.75, rgba(baseColor[0], baseColor[1], baseColor[2], c.alpha));
          grad.addColorStop(1, rgba(litColor[0], litColor[1], litColor[2], c.alpha * (0.28 + flash * 0.42)));

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(px, py, prx, pry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    renderLightningBolt(ctx, shiftX, shiftY) {
      const bolt = this.bolt;
      const ratio = clamp(bolt.life / bolt.maxLife, 0, 1);
      // Strobe double-flicker feel
      const flicker = ratio > 0.72 ? 1 : ratio > 0.55 ? 0.3 : ratio > 0.35 ? 0.85 : ratio * 2;
      const w = this.width;
      const h = this.height;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Outer violet-blue bloom
      ctx.strokeStyle = rgba(164, 178, 255, flicker * 0.42);
      ctx.lineWidth = 7;
      ctx.beginPath();
      for (const s of bolt.segments) {
        if (!s.main) continue;
        ctx.moveTo(s.x1 * w + shiftX, s.y1 * h + shiftY);
        ctx.lineTo(s.x2 * w + shiftX, s.y2 * h + shiftY);
      }
      ctx.stroke();

      // Core hot white-bone bolt
      ctx.strokeStyle = rgba(244, 246, 255, flicker * 0.96);
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      for (const s of bolt.segments) {
        ctx.moveTo(s.x1 * w + shiftX, s.y1 * h + shiftY);
        ctx.lineTo(s.x2 * w + shiftX, s.y2 * h + shiftY);
      }
      ctx.stroke();

      ctx.restore();
    }

    renderGorgeMist(ctx, time, shiftX, shiftY, tension, flash) {
      const w = this.width;
      const h = this.height;
      const tint = mixColor([118, 66, 78], [164, 52, 54], tension * 0.7);
      const mistColor = mixColor(tint, [188, 198, 232], flash * 0.5);

      for (const m of this.gorgeMist) {
        const mx = m.nx * w + shiftX;
        const my = m.ny * h + shiftY + Math.sin(time * 0.4 + m.phase) * h * 0.008;
        const rw = m.w * w;
        const rh = m.h * h;

        const g = ctx.createRadialGradient(mx, my, 0, mx, my, rw * 0.55);
        g.addColorStop(0, rgba(mistColor[0], mistColor[1], mistColor[2], m.alpha + tension * 0.05));
        g.addColorStop(0.55, rgba(mistColor[0] * 0.7, mistColor[1] * 0.6, mistColor[2] * 0.7, m.alpha * 0.45));
        g.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.save();
        ctx.translate(mx, my);
        ctx.scale(1, rh / (rw * 0.55));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rw * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  HS.HorrorBackground = HorrorBackground;
})(window);
