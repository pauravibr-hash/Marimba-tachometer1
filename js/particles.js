(function (global) {
  'use strict';

  const HS = (global.HorrorStage = global.HorrorStage || {});
  const { createRng, range, rgba, clamp, mixColor, buildGrainPattern } = HS.utils;

  class AtmosphereParticles {
    constructor() {
      this.width = 1280;
      this.height = 720;
      this.dust = [];
      this.embers = [];
      this.stageFog = [];
      this.grainPattern = null;
      this.rng = createRng(314159);
      this.init();
    }

    init() {
      const rng = this.rng;

      // Floating ash & bone-dust motes drifting slowly through volumetric shafts
      this.dust = [];
      for (let i = 0; i < 68; i++) {
        this.dust.push({
          nx: rng(),
          ny: rng(),
          vx: range(rng, -0.008, 0.012),
          vy: range(rng, -0.014, 0.006),
          r: range(rng, 0.7, 2.3),
          alpha: range(rng, 0.14, 0.5),
          phase: range(rng, 0, Math.PI * 2),
          driftFreq: range(rng, 0.6, 1.8),
        });
      }

      // Creeping low stage fog wisps gliding across the wooden rosewood deck
      this.stageFog = [];
      for (let i = 0; i < 11; i++) {
        this.stageFog.push({
          nx: range(rng, -0.25, 1.25),
          ny: range(rng, 0.66, 0.92),
          w: range(rng, 0.24, 0.48),
          h: range(rng, 0.05, 0.11),
          speed: range(rng, 0.01, 0.028) * (rng() > 0.5 ? 1 : -1),
          alpha: range(rng, 0.06, 0.15),
          phase: range(rng, 0, Math.PI * 2),
        });
      }

      this.embers = [];
    }

    resize(w, h, ctx) {
      this.width = w;
      this.height = h;
      if (!this.grainPattern && ctx) {
        this.grainPattern = buildGrainPattern(ctx);
      }
    }

    spawnEmberBurst(x, y, count) {
      const rng = this.rng;
      for (let i = 0; i < count; i++) {
        if (this.embers.length > 130) break;
        this.embers.push({
          x: x + range(rng, -14, 14),
          y: y + range(rng, -8, 4),
          vx: range(rng, -28, 28),
          vy: range(rng, -95, -35),
          life: range(rng, 0.9, 2.6),
          maxLife: 2.6,
          r: range(rng, 1.1, 2.8),
          phase: range(rng, 0, Math.PI * 2),
        });
      }
    }

    update(dt, time, tension, braziers, sconces) {
      const rng = this.rng;
      const wind = 1 + tension * 1.1;

      // Update dust motes
      for (const d of this.dust) {
        d.nx += (d.vx * wind + Math.sin(time * d.driftFreq + d.phase) * 0.004) * dt;
        d.ny += d.vy * dt;
        if (d.nx < -0.05) d.nx = 1.05;
        if (d.nx > 1.05) d.nx = -0.05;
        if (d.ny < -0.05) d.ny = 1.05;
        if (d.ny > 1.05) d.ny = -0.05;
      }

      // Update stage ground fog
      for (const f of this.stageFog) {
        f.nx += f.speed * wind * dt;
        if (f.nx > 1.42) f.nx = -0.45;
        if (f.nx < -0.48) f.nx = 1.4;
      }

      // Continuous sparks from foreground braziers
      if (braziers && rng() < (0.45 + tension * 0.4) * dt * 60) {
        const b = braziers[Math.floor(rng() * braziers.length)];
        if (b && this.embers.length < 110) {
          this.embers.push({
            x: b.x + range(rng, -22 * b.scale, 22 * b.scale),
            y: b.y - 18 * b.scale,
            vx: range(rng, -18, 18),
            vy: range(rng, -78, -32) * (1 + tension * 0.45),
            life: range(rng, 1.2, 2.8),
            maxLife: 2.8,
            r: range(rng, 1.0, 2.6) * b.scale,
            phase: range(rng, 0, Math.PI * 2),
          });
        }
      }

      // Occasional drifting spark from mid-wall sconces
      if (sconces && sconces.length > 0 && rng() < 0.08 * dt * 60 && this.embers.length < 120) {
        const s = sconces[Math.floor(rng() * sconces.length)];
        this.embers.push({
          x: s.x + range(rng, -5, 5),
          y: s.y - 14 * s.scale,
          vx: range(rng, -10, 10),
          vy: range(rng, -42, -18),
          life: range(rng, 0.9, 1.9),
          maxLife: 1.9,
          r: range(rng, 0.9, 1.9),
          phase: range(rng, 0, Math.PI * 2),
        });
      }

      // Update ember particles
      for (let i = this.embers.length - 1; i >= 0; i--) {
        const e = this.embers[i];
        e.life -= dt;
        if (e.life <= 0) {
          this.embers.splice(i, 1);
          continue;
        }
        e.vx += Math.sin(time * 4.5 + e.phase) * 24 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vy *= 1 - 0.12 * dt;
      }
    }

    /**
     * Volumetric spotlight & moonbeams descending onto the center stage.
     */
    renderLightShafts(ctx, time, camX, camY, tension, lightningFlash) {
      const w = this.width;
      const h = this.height;
      const sway = Math.sin(time * 0.42) * w * 0.015;

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // Primary cold-crimson moonbeam falling directly onto center marimba stage pad
      const topX = w * 0.5 + camX * 0.16;
      const botX = w * 0.5 + sway + camX * 0.42;
      const mainBeam = ctx.createLinearGradient(topX, h * 0.14, botX, h * 0.84);
      const beamCol = mixColor([212, 166, 152], [228, 72, 62], tension * 0.55);
      const beamMix = mixColor(beamCol, [198, 214, 255], lightningFlash * 0.65);

      mainBeam.addColorStop(0.0, rgba(beamMix[0], beamMix[1], beamMix[2], 0.14 + lightningFlash * 0.08));
      mainBeam.addColorStop(0.55, rgba(beamMix[0], beamMix[1], beamMix[2], 0.08));
      mainBeam.addColorStop(1.0, 'rgba(0,0,0,0)');

      ctx.fillStyle = mainBeam;
      ctx.beginPath();
      ctx.moveTo(topX - w * 0.065, h * 0.12);
      ctx.lineTo(topX + w * 0.065, h * 0.12);
      ctx.lineTo(botX + w * 0.25, h * 0.86);
      ctx.lineTo(botX - w * 0.25, h * 0.86);
      ctx.closePath();
      ctx.fill();

      // Flanking diagonal dusty god-rays piercing broken colonnade arches
      const sideRays = [
        { ox: 0.24, spread: 0.09, tilt: 0.12, alpha: 0.065 },
        { ox: 0.76, spread: 0.09, tilt: -0.12, alpha: 0.065 },
      ];
      for (const r of sideRays) {
        const rx = w * r.ox + camX * 0.22;
        const bx = rx + w * r.tilt + sway * 0.6;
        const grad = ctx.createLinearGradient(rx, h * 0.18, bx, h * 0.82);
        grad.addColorStop(0, rgba(202, 154, 146, r.alpha + lightningFlash * 0.07));
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(rx - w * r.spread * 0.28, h * 0.16);
        ctx.lineTo(rx + w * r.spread * 0.28, h * 0.16);
        ctx.lineTo(bx + w * r.spread * 1.15, h * 0.84);
        ctx.lineTo(bx - w * r.spread * 1.15, h * 0.84);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }

    renderStageFog(ctx, time, camX, camY, tension, lightningFlash) {
      const w = this.width;
      const h = this.height;
      const fogBase = mixColor([118, 76, 86], [166, 54, 52], tension * 0.48);
      const fogCol = mixColor(fogBase, [186, 200, 232], lightningFlash * 0.45);

      for (const f of this.stageFog) {
        const fx = f.nx * w + camX * 0.62;
        const fy = f.ny * h + camY * 0.45 + Math.sin(time * 0.55 + f.phase) * h * 0.008;
        const rw = f.w * w;
        const rh = f.h * h;

        const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, rw * 0.55);
        g.addColorStop(0, rgba(fogCol[0], fogCol[1], fogCol[2], f.alpha + tension * 0.04));
        g.addColorStop(0.6, rgba(fogCol[0] * 0.65, fogCol[1] * 0.55, fogCol[2] * 0.6, f.alpha * 0.4));
        g.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.save();
        ctx.translate(fx, fy);
        ctx.scale(1, rh / (rw * 0.55));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rw * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    renderDustAndEmbers(ctx, time, camX, camY, tension) {
      const w = this.width;
      const h = this.height;

      // Floating bone-ash dust motes
      for (const d of this.dust) {
        const dx = d.nx * w + camX * 0.7;
        const dy = d.ny * h + camY * 0.45;
        const pulse = 0.55 + 0.45 * Math.sin(time * 2.1 + d.phase);
        ctx.fillStyle = rgba(232, 204, 178, d.alpha * pulse);
        ctx.beginPath();
        ctx.arc(dx, dy, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glowing rising ember sparks
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const e of this.embers) {
        const lifeFrac = clamp(e.life / e.maxLife, 0, 1);
        const col = mixColor([255, 92, 32], [255, 224, 140], lifeFrac);
        const ex = e.x + camX * 0.95;
        const ey = e.y + camY * 0.65;
        const a = lifeFrac * (0.65 + tension * 0.25);

        ctx.fillStyle = rgba(col[0], col[1], col[2], a * 0.35);
        ctx.beginPath();
        ctx.arc(ex, ey, e.r * 2.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = rgba(255, 240, 198, a);
        ctx.beginPath();
        ctx.arc(ex, ey, e.r * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    renderPostGrade(ctx, tension, lightningFlash) {
      const w = this.width;
      const h = this.height;

      // 1. Subtle cinematic horror vignette (tightens crimson hue as dread/RPM climbs)
      const vig = ctx.createRadialGradient(
        w * 0.5,
        h * 0.48,
        Math.min(w, h) * 0.28,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.72
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(0.68, rgba(16, 4, 10, 0.28 + tension * 0.14));
      vig.addColorStop(1, rgba(6 + tension * 28, 2, 5, 0.78 + tension * 0.12));
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      // 2. Micro flash edge sheen on lightning
      if (lightningFlash > 0.05) {
        ctx.fillStyle = rgba(212, 224, 255, lightningFlash * 0.07);
        ctx.fillRect(0, 0, w, h);
      }

      // 3. Soft tactile film/soot grain texture
      if (this.grainPattern) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = this.grainPattern;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }
  }

  HS.AtmosphereParticles = AtmosphereParticles;
})(window);
