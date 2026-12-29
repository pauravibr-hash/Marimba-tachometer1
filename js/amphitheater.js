(function (global) {
  'use strict';

  const HS = (global.HorrorStage = global.HorrorStage || {});
  const {
    createRng,
    clamp,
    lerp,
    range,
    rgba,
    mixColor,
    createOffscreen,
    strokeCrack,
  } = HS.utils;

  class HorrorAmphitheater {
    constructor() {
      this.width = 1280;
      this.height = 720;
      this.midCache = null;
      this.fgCache = null;
      this.metrics = null;

      // Dynamic props data
      this.banners = [];
      this.spectators = [];
      this.sconces = [];
      this.footlights = [];
      this.chains = [];
      this.braziers = [];
      this.gongSwing = 0;
      this.gongVel = 0;
      this.gongFlash = 0;
      this.showEyes = true;
      this.pulses = [];
    }

    computeMetrics(w, h) {
      const cx = w * 0.5;
      const bowlCy = h * 0.565;
      const stageCy = h * 0.785;
      const stageRx = Math.min(w * 0.43, h * 0.74);
      const stageRy = h * 0.145;
      return {
        w,
        h,
        cx,
        bowlCy,
        stageCy,
        stageRx,
        stageRy,
        apronDrop: h * 0.088,
        colonnadeY: h * 0.445,
        colonnadeRx: w * 0.52,
        colonnadeRy: h * 0.088,
      };
    }

    resize(w, h) {
      this.width = w;
      this.height = h;
      this.metrics = this.computeMetrics(w, h);
      this.populateDynamicProps();
      this.midCache = this.buildMidArchitecture(w, h, this.metrics);
      this.fgCache = this.buildForegroundFrame(w, h, this.metrics);
    }

    populateDynamicProps() {
      const m = this.metrics;
      const { w, h, cx } = m;
      const rng = createRng(52841);

      // Tattered hanging crimson banners beneath arch piers
      this.banners = [];
      const bannerAngles = [-0.88, -0.58, -0.28, 0.28, 0.58, 0.88];
      bannerAngles.forEach((a, idx) => {
        const bx = cx + Math.sin(a) * w * 0.43;
        const by = m.colonnadeY - Math.cos(a) * h * 0.125;
        this.banners.push({
          x: bx,
          y: by,
          w: Math.max(18, w * (0.02 + Math.abs(a) * 0.008)),
          h: h * range(rng, 0.11, 0.155),
          phase: idx * 1.15 + range(rng, 0, 1.2),
          torn: rng() > 0.35,
          notchDepth: range(rng, 0.16, 0.34),
        });
      });

      // Wall torch sconces tucked along the amphitheater podium wall
      this.sconces = [];
      const sconceCount = 8;
      for (let i = 0; i < sconceCount; i++) {
        const t = i / (sconceCount - 1);
        const angle = lerp(-0.84, 0.84, t);
        if (Math.abs(angle) < 0.09) continue; // keep center arch focal clear
        const sx = cx + Math.sin(angle) * w * 0.455;
        const sy = m.colonnadeY + Math.cos(angle) * h * 0.055 + Math.abs(angle) * h * 0.02;
        this.sconces.push({
          x: sx,
          y: sy,
          scale: lerp(0.86, 1.08, Math.abs(angle)),
          phase: range(rng, 0, Math.PI * 2),
        });
      }

      // Stage front brass footlights along lower curved apron
      this.footlights = [];
      const flCount = 7;
      for (let i = 0; i < flCount; i++) {
        const t = i / (flCount - 1);
        const ang = lerp(Math.PI * 0.2, Math.PI * 0.8, t);
        const fx = cx + Math.cos(ang) * m.stageRx * 0.92;
        const fy = m.stageCy + Math.sin(ang) * m.stageRy * 0.99;
        this.footlights.push({
          x: fx,
          y: fy,
          phase: range(rng, 0, Math.PI * 2),
          dead: i === 2, // one burned-out shell for haunted asymmetry
        });
      }

      // Hanging wrought-iron chains from upper proscenium & truss shadow
      this.chains = [
        { x: w * 0.09, y: 0, len: h * 0.34, links: 13, phase: 0.2, scale: 1.15, hook: 'cage' },
        { x: w * 0.19, y: 0, len: h * 0.22, links: 9, phase: 1.7, scale: 0.85, hook: 'hook' },
        { x: w * 0.81, y: 0, len: h * 0.24, links: 10, phase: 2.5, scale: 0.85, hook: 'chime' },
        { x: w * 0.91, y: 0, len: h * 0.31, links: 12, phase: 0.9, scale: 1.1, hook: 'cage' },
      ];

      // Shadowy spectral audience tucked into the curved seating bowl
      this.spectators = [];
      const tierCount = 5;
      for (let tier = 0; tier < tierCount; tier++) {
        const frac = tier / (tierCount - 1); // 0 bottom -> 1 top
        const rx = lerp(w * 0.36, w * 0.495, frac);
        const ry = lerp(h * 0.068, h * 0.105, frac);
        const baseY = lerp(m.stageCy - h * 0.125, m.colonnadeY + h * 0.032, frac);
        const count = 12 + tier * 4;

        for (let i = 0; i < count; i++) {
          // Leave radial stair aisles clear
          const u = (i + 0.5) / count;
          const angle = lerp(-0.92, 0.92, u);
          if (Math.abs(angle) < 0.055) continue;
          if (Math.abs(Math.abs(angle) - 0.38) < 0.04) continue;
          if (rng() > 0.72) continue; // sparse, eerie half-empty amphitheater

          const sx = cx + Math.sin(angle) * rx;
          const sy = baseY - (1 - Math.cos(angle)) * ry * 0.58;
          const scale = lerp(1.02, 0.62, frac) * range(rng, 0.9, 1.12);
          const hasEyes = rng() > 0.46;
          this.spectators.push({
            x: sx,
            y: sy,
            scale,
            tier,
            hood: rng() > 0.42,
            headTilt: range(rng, -0.14, 0.14),
            swayPhase: range(rng, 0, Math.PI * 2),
            swaySpeed: range(rng, 0.55, 1.2),
            hasEyes,
            eyeColor: rng() > 0.2 ? [232, 198, 132] : [220, 74, 64],
            blinkOffset: range(rng, 0, 9),
          });
        }
      }

      // Twin foreground wrought-iron bone braziers
      this.braziers = [
        { x: w * 0.072, y: h * 0.825, scale: Math.min(w / 1280, h / 720) * 1.05, phase: 0.4 },
        { x: w * 0.928, y: h * 0.825, scale: Math.min(w / 1280, h / 720) * 1.05, phase: 2.1 },
      ];
    }

    triggerStrike(intensity) {
      const power = clamp(intensity, 0.2, 1.5);
      this.gongVel += (Math.random() > 0.35 ? 1 : -1) * power * 0.95;
      this.gongFlash = Math.min(1, this.gongFlash + power * 0.85);
      this.pulses.push({
        radius: 0.08,
        alpha: 0.72 * Math.min(1, power),
        speed: 0.78 + power * 0.32,
      });
    }

    getBrazierPositions() {
      return this.braziers;
    }

    getSconcePositions() {
      return this.sconces;
    }

    getStageCenter() {
      return {
        x: this.metrics.cx,
        y: this.metrics.stageCy - this.metrics.stageRy * 0.08,
        rx: this.metrics.stageRx,
        ry: this.metrics.stageRy,
      };
    }

    update(dt, time, tension) {
      // Damped harmonic pendulum for giant Tam-Tam gong
      const springK = 14;
      const damping = 1.6;
      const ambientWind = Math.sin(time * (0.75 + tension * 0.6)) * (0.008 + tension * 0.015);
      const accel = -springK * (this.gongSwing - ambientWind) - damping * this.gongVel;
      this.gongVel += accel * dt;
      this.gongSwing += this.gongVel * dt;
      this.gongFlash = Math.max(0, this.gongFlash - dt * 1.8);

      // Floor resonance ripples
      for (let i = this.pulses.length - 1; i >= 0; i--) {
        const p = this.pulses[i];
        p.radius += p.speed * dt;
        p.alpha -= dt * 0.92;
        if (p.alpha <= 0 || p.radius > 1.35) {
          this.pulses.splice(i, 1);
        }
      }
    }

    /* ------------------------------------------------------------------ *
     * STATIC MID ARCHITECTURE CACHE
     * ------------------------------------------------------------------ */
    buildMidArchitecture(w, h, m) {
      const c = createOffscreen(w, h);
      const ctx = c.getContext('2d');
      const rng = createRng(88421);

      // 1. Dark cliff mass cradling the amphitheater rim
      ctx.fillStyle = '#09060d';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, m.colonnadeY - h * 0.14);
      ctx.quadraticCurveTo(m.cx, m.colonnadeY - h * 0.02, w, m.colonnadeY - h * 0.14);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // 2. Curved Upper Ruined Gothic Colonnade
      this.drawColonnade(ctx, rng, m);

      // 3. Concentric Stone Seating Tiers (5-step bowl)
      this.drawSeatingTiers(ctx, rng, m);

      // 4. Sunken Orchestra Pit Shadow Well
      const pitGrad = ctx.createRadialGradient(
        m.cx,
        m.stageCy - h * 0.04,
        m.stageRx * 0.15,
        m.cx,
        m.stageCy,
        m.stageRx * 1.35
      );
      pitGrad.addColorStop(0, '#140c14');
      pitGrad.addColorStop(0.65, '#0b060d');
      pitGrad.addColorStop(1, '#040206');
      ctx.fillStyle = pitGrad;
      ctx.beginPath();
      ctx.ellipse(m.cx, m.stageCy, m.stageRx * 1.32, m.stageRy * 1.48, 0, Math.PI, Math.PI * 2);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // 5. Left & Right Orchestral Percussion Wing Ensembles (static frames & drums)
      this.drawLeftPercussionWing(ctx, rng, m);
      this.drawRightPercussionWing(ctx, rng, m);

      // 6. Grand Raised Blackened-Rosewood Stage Deck + Inlaid Brass Tachometer Ring
      this.drawStageDeck(ctx, rng, m);

      return c;
    }

    drawColonnade(ctx, rng, m) {
      const { w, h, cx } = m;
      const archCount = 9;
      const outerSpan = w * 0.56;
      const baseBottomY = m.colonnadeY + h * 0.05;

      // Dark backing parapet wall beneath arches
      ctx.fillStyle = '#120d16';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.6);
      ctx.lineTo(0, m.colonnadeY - h * 0.09);
      ctx.quadraticCurveTo(cx, m.colonnadeY + h * 0.05, w, m.colonnadeY - h * 0.09);
      ctx.lineTo(w, h * 0.6);
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < archCount; i++) {
        const u0 = i / archCount;
        const u1 = (i + 1) / archCount;
        const um = (u0 + u1) * 0.5;
        const curve = Math.pow((um - 0.5) * 2, 2); // 0 center -> 1 edge

        const x0 = cx - outerSpan + u0 * outerSpan * 2;
        const x1 = cx - outerSpan + u1 * outerSpan * 2;
        const xm = (x0 + x1) * 0.5;
        const bayW = x1 - x0;

        // Higher perspective curve at sides, slightly recessed open sky at center
        const pierH = h * (0.19 + curve * 0.09);
        const pierW = Math.max(12, bayW * (0.19 + curve * 0.06));
        const bottomY = baseBottomY - curve * h * 0.025;
        const topY = bottomY - pierH;

        // Ruined gaps on select arches for eerie asymmetry
        const isBrokenTop = i === 1 || i === 4 || i === 7;
        const isCenterArch = i === 4;

        // Arch stone surround (carved open gothic pointed window showing sky/moon!)
        const archOpenW = bayW - pierW * 1.1;
        const archSpringY = bottomY - pierH * 0.56;
        const archApexY = topY + pierH * 0.08;

        // Subtle stone outer cornice / entablature
        if (!isCenterArch) {
          const entH = h * 0.028;
          const stoneGrad = ctx.createLinearGradient(0, topY - entH, 0, bottomY);
          stoneGrad.addColorStop(0, '#362b38');
          stoneGrad.addColorStop(0.28, '#231b27');
          stoneGrad.addColorStop(0.75, '#17111b');
          stoneGrad.addColorStop(1, '#0e0a12');
          ctx.fillStyle = stoneGrad;

          if (isBrokenTop) {
            ctx.beginPath();
            ctx.moveTo(x0, topY + entH * 0.8);
            ctx.lineTo(x0 + bayW * 0.25, topY - entH * 0.5);
            ctx.lineTo(x0 + bayW * 0.42, topY + entH * 0.9);
            ctx.lineTo(x0 + bayW * 0.68, topY + entH * 0.2);
            ctx.lineTo(x1, topY + entH * 1.1);
            ctx.lineTo(x1, archSpringY);
            ctx.lineTo(x0, archSpringY);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillRect(x0 - 1, topY - entH * 0.35, bayW + 2, entH * 1.35);
          }

          // Top moonlight rim bevel
          ctx.strokeStyle = 'rgba(202, 166, 152, 0.24)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x0, topY);
          ctx.lineTo(x1, topY);
          ctx.stroke();

          // Carve pointed arch sky void by filling inner arch silhouette cleanly?
          // Better: draw solid spandrel left and right instead of erasing sky.
          ctx.fillStyle = '#18111d';
          ctx.beginPath();
          ctx.moveTo(x0, topY + entH * 0.35);
          ctx.lineTo(x1, topY + entH * 0.35);
          ctx.lineTo(x1, archSpringY + 2);
          ctx.lineTo(xm + archOpenW * 0.5, archSpringY + 2);
          ctx.quadraticCurveTo(xm + archOpenW * 0.45, archApexY + pierH * 0.14, xm, archApexY);
          ctx.quadraticCurveTo(xm - archOpenW * 0.45, archApexY + pierH * 0.14, xm - archOpenW * 0.5, archSpringY + 2);
          ctx.lineTo(x0, archSpringY + 2);
          ctx.closePath();
          ctx.fill();

          // Inner molded gothic rib trim
          ctx.strokeStyle = 'rgba(196, 134, 118, 0.22)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(xm - archOpenW * 0.5, archSpringY + 2);
          ctx.quadraticCurveTo(xm - archOpenW * 0.45, archApexY + pierH * 0.14, xm, archApexY);
          ctx.quadraticCurveTo(xm + archOpenW * 0.45, archApexY + pierH * 0.14, xm + archOpenW * 0.5, archSpringY + 2);
          ctx.stroke();

          // Carved acoustic keystone emblem
          ctx.fillStyle = '#2d2230';
          ctx.beginPath();
          ctx.moveTo(xm - 5, archApexY - 5);
          ctx.lineTo(xm + 5, archApexY - 5);
          ctx.lineTo(xm + 3, archApexY + 6);
          ctx.lineTo(xm - 3, archApexY + 6);
          ctx.closePath();
          ctx.fill();
        }

        // Draw left pier column
        this.drawGothicPier(ctx, rng, x0 - pierW * 0.5, topY, pierW, pierH + h * 0.055, isCenterArch);
        if (i === archCount - 1) {
          this.drawGothicPier(ctx, rng, x1 - pierW * 0.5, topY, pierW, pierH + h * 0.055, false);
        }
      }

      // Dramatic center broken cathedral arch framing the eclipsed Blood Moon!
      const cArchRx = w * 0.095;
      const cArchTopY = m.colonnadeY - h * 0.22;
      ctx.strokeStyle = '#211824';
      ctx.lineWidth = Math.max(9, w * 0.01);
      ctx.beginPath();
      ctx.moveTo(cx - cArchRx, m.colonnadeY + h * 0.04);
      ctx.lineTo(cx - cArchRx * 0.96, cArchTopY + h * 0.12);
      ctx.quadraticCurveTo(cx - cArchRx * 0.72, cArchTopY + h * 0.02, cx - cArchRx * 0.28, cArchTopY - h * 0.01);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx + cArchRx, m.colonnadeY + h * 0.04);
      ctx.lineTo(cx + cArchRx * 0.96, cArchTopY + h * 0.12);
      ctx.quadraticCurveTo(cx + cArchRx * 0.76, cArchTopY + h * 0.025, cx + cArchRx * 0.34, cArchTopY + h * 0.015);
      ctx.stroke();

      // Iron spike fence remnants across the center moon gap
      ctx.strokeStyle = '#0c080f';
      ctx.lineWidth = 2;
      const spikeCount = 9;
      for (let s = 0; s < spikeCount; s++) {
        const sx = lerp(cx - cArchRx * 0.8, cx + cArchRx * 0.8, s / (spikeCount - 1));
        const syBase = m.colonnadeY + h * 0.02;
        const sh = h * (s % 2 === 0 ? 0.048 : 0.036);
        ctx.beginPath();
        ctx.moveTo(sx, syBase);
        ctx.lineTo(sx + range(rng, -2, 2), syBase - sh);
        ctx.stroke();
        // Spear tip
        ctx.beginPath();
        ctx.moveTo(sx - 2.5, syBase - sh + 5);
        ctx.lineTo(sx, syBase - sh - 4);
        ctx.lineTo(sx + 2.5, syBase - sh + 5);
        ctx.stroke();
      }
    }

    drawGothicPier(ctx, rng, x, y, w, h, brokenCrown) {
      const grad = ctx.createLinearGradient(x, y, x + w, y);
      grad.addColorStop(0, '#0e0a12');
      grad.addColorStop(0.28, '#281e2c');
      grad.addColorStop(0.62, '#1d1522');
      grad.addColorStop(1, '#09060d');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Vertical fluted column ribs
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 1.2;
      for (let i = 1; i <= 2; i++) {
        const rx = x + (w * i) / 3;
        ctx.beginPath();
        ctx.moveTo(rx, y + 6);
        ctx.lineTo(rx, y + h);
        ctx.stroke();
      }

      // Column capital
      ctx.fillStyle = '#332634';
      ctx.fillRect(x - w * 0.16, y - 5, w * 1.32, Math.max(8, h * 0.055));
      ctx.fillStyle = 'rgba(218, 174, 152, 0.24)';
      ctx.fillRect(x - w * 0.16, y - 5, w * 1.32, 1.5);

      // Optional jagged skull/finial spire atop intact piers
      if (!brokenCrown) {
        ctx.fillStyle = '#1c1420';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.12, y - 5);
        ctx.lineTo(x + w * 0.5, y - h * 0.16);
        ctx.lineTo(x + w * 0.88, y - 5);
        ctx.closePath();
        ctx.fill();
      }

      // Masonry cracks
      if (rng() > 0.35) {
        strokeCrack(ctx, rng, x + w * range(rng, 0.2, 0.8), y + h * range(rng, 0.15, 0.6), Math.PI * 0.5, h * 0.22, 5, 1, 'rgba(6,4,9,0.8)');
      }
    }

    drawSeatingTiers(ctx, rng, m) {
      const { w, h, cx } = m;
      const tierCount = 5;

      // Draw from top (farthest) down to bottom (closest to stage)
      for (let t = tierCount - 1; t >= 0; t--) {
        const frac = t / (tierCount - 1); // 0 bottom -> 1 top
        const tierRx = lerp(w * 0.41, w * 0.55, frac);
        const tierRy = lerp(h * 0.068, h * 0.112, frac);
        const frontY = lerp(m.stageCy - h * 0.1, m.colonnadeY + h * 0.052, frac);
        const riserH = lerp(h * 0.044, h * 0.032, frac);
        const seatDepth = h * lerp(0.022, 0.015, frac);

        // 1. Stone seating ledge (horizontal top tread catching moonlit/crimson tint)
        const ledgeShade = lerp(26, 40, frac);
        ctx.fillStyle = rgba(ledgeShade + 6, ledgeShade - 4, ledgeShade + 8, 1);
        ctx.beginPath();
        ctx.moveTo(cx - tierRx, frontY - seatDepth - tierRy * 0.48);
        ctx.quadraticCurveTo(cx, frontY - seatDepth + tierRy * 0.32, cx + tierRx, frontY - seatDepth - tierRy * 0.48);
        ctx.lineTo(cx + tierRx, frontY - tierRy * 0.48);
        ctx.quadraticCurveTo(cx, frontY + tierRy * 0.32, cx - tierRx, frontY - tierRy * 0.48);
        ctx.closePath();
        ctx.fill();

        // Crisp bevel highlight along stone seat lip
        ctx.strokeStyle = rgba(196, 138, 128, lerp(0.14, 0.24, frac));
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - tierRx, frontY - tierRy * 0.48);
        ctx.quadraticCurveTo(cx, frontY + tierRy * 0.32, cx + tierRx, frontY - tierRy * 0.48);
        ctx.stroke();

        // 2. Curved vertical ashlar masonry riser wall
        const wallGrad = ctx.createLinearGradient(0, frontY - tierRy * 0.48, 0, frontY + tierRy * 0.32 + riserH);
        wallGrad.addColorStop(0, rgba(32 + frac * 10, 24 + frac * 6, 36 + frac * 8, 1));
        wallGrad.addColorStop(0.6, '#140e18');
        wallGrad.addColorStop(1, '#09060d');
        ctx.fillStyle = wallGrad;
        ctx.beginPath();
        ctx.moveTo(cx - tierRx, frontY - tierRy * 0.48);
        ctx.quadraticCurveTo(cx, frontY + tierRy * 0.32, cx + tierRx, frontY - tierRy * 0.48);
        ctx.lineTo(cx + tierRx, frontY - tierRy * 0.48 + riserH);
        ctx.quadraticCurveTo(cx, frontY + tierRy * 0.32 + riserH, cx - tierRx, frontY - tierRy * 0.48 + riserH);
        ctx.closePath();
        ctx.fill();

        // Individual mortar block joints along the curved riser
        const blockCount = 26 + t * 4;
        ctx.strokeStyle = 'rgba(6, 4, 9, 0.75)';
        ctx.lineWidth = 1;
        for (let b = 1; b < blockCount; b++) {
          const u = b / blockCount;
          const bx = lerp(cx - tierRx, cx + tierRx, u);
          const q = 4 * u * (1 - u); // quadratic bezier helper (0 edges -> 1 center)
          const byTop = lerp(frontY - tierRy * 0.48, frontY + tierRy * 0.32, q);
          ctx.beginPath();
          ctx.moveTo(bx, byTop);
          ctx.lineTo(bx, byTop + riserH);
          ctx.stroke();
        }

        // Occasional weeping moisture stain or fracture crack on stone tier
        for (let k = 0; k < 5; k++) {
          const u = rng();
          const q = 4 * u * (1 - u);
          const kx = lerp(cx - tierRx * 0.85, cx + tierRx * 0.85, u);
          const ky = lerp(frontY - tierRy * 0.48, frontY + tierRy * 0.32, q);
          if (rng() > 0.45) {
            ctx.fillStyle = 'rgba(5, 3, 7, 0.38)';
            ctx.fillRect(kx, ky, range(rng, 4, 14), riserH * range(rng, 0.5, 0.98));
          } else {
            strokeCrack(ctx, rng, kx, ky, Math.PI * 0.5, riserH * 0.92, 4, 1, 'rgba(4,2,6,0.85)');
          }
        }
      }

      // Three carved radial stair aisles cutting down the amphitheater bowl
      const aisles = [0, -0.38, 0.38];
      for (const ang of aisles) {
        const topX = cx + Math.sin(ang) * w * 0.46;
        const topY = m.colonnadeY + Math.cos(ang) * h * 0.048 - h * 0.015;
        const botX = cx + Math.sin(ang) * w * 0.35;
        const botY = m.stageCy - h * 0.085 - Math.abs(ang) * h * 0.06;
        const topW = w * 0.022;
        const botW = w * 0.042;

        ctx.fillStyle = 'rgba(12, 8, 15, 0.92)';
        ctx.beginPath();
        ctx.moveTo(topX - topW * 0.5, topY);
        ctx.lineTo(topX + topW * 0.5, topY);
        ctx.lineTo(botX + botW * 0.5, botY);
        ctx.lineTo(botX - botW * 0.5, botY);
        ctx.closePath();
        ctx.fill();

        const steps = 11;
        for (let s = 0; s < steps; s++) {
          const k = s / steps;
          const sy = lerp(topY, botY, k);
          const sx = lerp(topX, botX, k);
          const sw = lerp(topW, botW, k);
          ctx.strokeStyle = rgba(176, 130, 120, 0.14 + k * 0.08);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(sx - sw * 0.48, sy);
          ctx.lineTo(sx + sw * 0.48, sy);
          ctx.stroke();
        }
      }

      // Lower carved skull-keyed retaining wall bordering the orchestra pit
      const rimY = m.stageCy - m.stageRy * 0.65;
      ctx.strokeStyle = '#5c4132';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, rimY + h * 0.045, m.stageRx * 1.07, m.stageRy * 0.72, 0, Math.PI * 1.06, Math.PI * 1.94);
      ctx.stroke();

      // Subtle glowing arched acoustic vent alcoves along the lower retaining wall
      const ventAngles = [Math.PI * 1.18, Math.PI * 1.32, Math.PI * 1.5, Math.PI * 1.68, Math.PI * 1.82];
      for (const va of ventAngles) {
        const vx = cx + Math.cos(va) * m.stageRx * 1.03;
        const vy = rimY + h * 0.068 + Math.sin(va) * m.stageRy * 0.68;
        ctx.fillStyle = '#070409';
        ctx.beginPath();
        ctx.arc(vx, vy, 9, Math.PI, 0);
        ctx.lineTo(vx + 9, vy + 18);
        ctx.lineTo(vx - 9, vy + 18);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(138, 72, 54, 0.25)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Iron grate bars
        ctx.strokeStyle = '#1c141d';
        ctx.beginPath();
        ctx.moveTo(vx - 3, vy - 7);
        ctx.lineTo(vx - 3, vy + 18);
        ctx.moveTo(vx + 3, vy - 7);
        ctx.lineTo(vx + 3, vy + 18);
        ctx.stroke();
      }
    }

    drawLeftPercussionWing(ctx, rng, m) {
      const { w, h } = m;
      const baseX = m.cx - m.stageRx * 0.78;
      const baseY = m.stageCy - m.stageRy * 0.28;

      // 1. Skeletal Timber Gong Frame (disc is rendered dynamically so it swings!)
      const frameW = Math.min(w * 0.125, h * 0.22);
      const frameH = frameW * 1.34;
      const gx = baseX - frameW * 0.16;
      const gy = baseY + h * 0.015;

      ctx.save();
      ctx.strokeStyle = '#1a1114';
      ctx.lineCap = 'round';
      // Crossbeam top
      ctx.lineWidth = Math.max(8, frameW * 0.085);
      ctx.beginPath();
      ctx.moveTo(gx - frameW * 0.64, gy - frameH);
      ctx.lineTo(gx + frameW * 0.64, gy - frameH + 6);
      ctx.stroke();
      // Jagged horn finials on gong crossbeam
      ctx.lineWidth = Math.max(4, frameW * 0.045);
      ctx.beginPath();
      ctx.moveTo(gx - frameW * 0.6, gy - frameH);
      ctx.quadraticCurveTo(gx - frameW * 0.78, gy - frameH - 18, gx - frameW * 0.7, gy - frameH - 30);
      ctx.moveTo(gx + frameW * 0.6, gy - frameH + 6);
      ctx.quadraticCurveTo(gx + frameW * 0.78, gy - frameH - 12, gx + frameW * 0.72, gy - frameH - 25);
      ctx.stroke();
      // Upright angled legs
      ctx.lineWidth = Math.max(6, frameW * 0.072);
      ctx.beginPath();
      ctx.moveTo(gx - frameW * 0.5, gy - frameH);
      ctx.lineTo(gx - frameW * 0.58, gy);
      ctx.moveTo(gx + frameW * 0.5, gy - frameH + 5);
      ctx.lineTo(gx + frameW * 0.56, gy + 3);
      ctx.stroke();
      // Highlight bevel on beam
      ctx.strokeStyle = 'rgba(182, 114, 86, 0.25)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(gx - frameW * 0.62, gy - frameH - 3);
      ctx.lineTo(gx + frameW * 0.62, gy - frameH + 3);
      ctx.stroke();
      ctx.restore();

      // Store anchor for dynamic swinging bronze gong disc
      this.gongAnchor = {
        x: gx,
        topY: gy - frameH + 6,
        radius: frameW * 0.42,
        cordLen: frameH * 0.14,
      };

      // 2. Pair of Weathered Copper Timpani Kettles
      this.drawTimpani(ctx, baseX + frameW * 0.62, baseY + h * 0.055, frameW * 0.3, -0.05);
      this.drawTimpani(ctx, baseX + frameW * 1.12, baseY + h * 0.032, frameW * 0.24, 0.04);

      // 3. Tubular Chimes Rack slightly farther back-left
      const cx = baseX - frameW * 0.92;
      const cy = baseY + h * 0.03;
      const chH = frameH * 0.92;
      const chW = frameW * 0.48;
      ctx.save();
      ctx.strokeStyle = '#140f15';
      ctx.lineWidth = 4.5;
      ctx.strokeRect(cx - chW * 0.5, cy - chH, chW, chH);
      for (let i = 0; i < 8; i++) {
        const px = lerp(cx - chW * 0.4, cx + chW * 0.4, i / 7);
        const len = chH * (0.86 - i * 0.065);
        const tubeGrad = ctx.createLinearGradient(px - 3, 0, px + 3, 0);
        tubeGrad.addColorStop(0, '#2a1f16');
        tubeGrad.addColorStop(0.45, '#9d7c52');
        tubeGrad.addColorStop(1, '#1e1612');
        ctx.fillStyle = tubeGrad;
        ctx.fillRect(px - 2.6, cy - chH + 6, 5.2, len);
      }
      ctx.restore();
    }

    drawTimpani(ctx, x, y, r, tilt) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);

      // Contact shadow
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.98, r * 1.05, r * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();

      // Iron tripod cradle
      ctx.strokeStyle = '#151015';
      ctx.lineWidth = Math.max(2.5, r * 0.12);
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, r * 0.22);
      ctx.lineTo(-r * 0.88, r * 0.95);
      ctx.moveTo(r * 0.72, r * 0.22);
      ctx.lineTo(r * 0.88, r * 0.95);
      ctx.moveTo(0, r * 0.4);
      ctx.lineTo(0, r * 1.0);
      ctx.stroke();

      // Burnished oxidized copper bowl
      const bowl = ctx.createRadialGradient(-r * 0.35, -r * 0.1, r * 0.1, 0, r * 0.25, r * 1.15);
      bowl.addColorStop(0, '#9d5938');
      bowl.addColorStop(0.45, '#4b261c');
      bowl.addColorStop(1, '#140a0e');
      ctx.fillStyle = bowl;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI);
      ctx.closePath();
      ctx.fill();

      // Scratched parchment drumhead
      const head = ctx.createRadialGradient(-r * 0.18, -r * 0.12, r * 0.05, 0, 0, r);
      head.addColorStop(0, '#baa486');
      head.addColorStop(0.75, '#725d49');
      head.addColorStop(1, '#362820');
      ctx.fillStyle = head;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.31, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rim hoop & tuning lugs
      ctx.strokeStyle = '#7f623d';
      ctx.lineWidth = Math.max(2, r * 0.08);
      ctx.stroke();
      for (let i = -3; i <= 3; i++) {
        const lx = (i / 3.4) * r * 0.92;
        ctx.strokeStyle = '#33241c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lx, r * 0.18);
        ctx.lineTo(lx, r * 0.42);
        ctx.stroke();
      }

      ctx.restore();
    }

    drawRightPercussionWing(ctx, rng, m) {
      const { w, h } = m;
      const baseX = m.cx + m.stageRx * 0.78;
      const baseY = m.stageCy - m.stageRy * 0.25;
      const unit = Math.min(w * 0.125, h * 0.22);

      // 1. Towering Cathedral-like Giant Marimba Resonator Pipe Array (signature visual!)
      const pipeCount = 11;
      const organW = unit * 1.18;
      const ox = baseX + unit * 0.18;
      const oy = baseY + h * 0.02;

      ctx.save();
      // Back rosewood structural frame
      ctx.fillStyle = '#1b0f13';
      ctx.beginPath();
      ctx.moveTo(ox - organW * 0.56, oy - unit * 0.32);
      ctx.lineTo(ox + organW * 0.56, oy - unit * 0.52);
      ctx.lineTo(ox + organW * 0.56, oy - unit * 0.38);
      ctx.lineTo(ox - organW * 0.56, oy - unit * 0.18);
      ctx.closePath();
      ctx.fill();

      // Graduated brass-verdigris resonator pipes towering upward
      for (let i = 0; i < pipeCount; i++) {
        const t = i / (pipeCount - 1);
        const px = lerp(ox - organW * 0.48, ox + organW * 0.48, t);
        const pH = lerp(unit * 0.72, unit * 1.72, t);
        const pW = Math.max(5.5, (organW / pipeCount) * 0.74);
        const topY = oy - pH * 0.92;

        const tube = ctx.createLinearGradient(px - pW * 0.5, 0, px + pW * 0.5, 0);
        tube.addColorStop(0, '#140f12');
        tube.addColorStop(0.32, '#8b6a44');
        tube.addColorStop(0.55, '#b6905b');
        tube.addColorStop(0.85, '#3b2c20');
        tube.addColorStop(1, '#0c080b');
        ctx.fillStyle = tube;
        ctx.fillRect(px - pW * 0.5, topY, pW, pH * 0.94);

        // Dark open resonator mouth at top
        ctx.fillStyle = '#070408';
        ctx.beginPath();
        ctx.ellipse(px, topY, pW * 0.48, pW * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();

        // Dark rosewood tone bar cap sitting mid-frame
        ctx.fillStyle = '#3c181d';
        ctx.fillRect(px - pW * 0.58, lerp(oy - unit * 0.28, oy - unit * 0.48, t), pW * 1.16, 7);
      }

      // Cross legs under resonator organ
      ctx.strokeStyle = '#140c10';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(ox - organW * 0.48, oy - unit * 0.2);
      ctx.lineTo(ox - organW * 0.55, oy + 14);
      ctx.moveTo(ox + organW * 0.48, oy - unit * 0.4);
      ctx.lineTo(ox + organW * 0.55, oy + 14);
      ctx.stroke();
      ctx.restore();

      // 2. Battered Orchestral Bass Drum on wrought-iron X-cradle
      const bx = baseX - unit * 0.85;
      const by = baseY - unit * 0.12;
      const br = unit * 0.36;
      ctx.save();
      ctx.translate(bx, by);
      // Stand
      ctx.strokeStyle = '#120d13';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-br * 0.8, br * 0.35);
      ctx.lineTo(-br * 1.02, br * 1.25);
      ctx.moveTo(br * 0.8, br * 0.35);
      ctx.lineTo(br * 1.02, br * 1.25);
      ctx.stroke();

      // Deep barrel shadow
      ctx.fillStyle = '#201016';
      ctx.beginPath();
      ctx.ellipse(br * 0.22, 0, br * 0.72, br, 0, 0, Math.PI * 2);
      ctx.fill();

      // Front parchment drumhead angled inward
      const face = ctx.createRadialGradient(-br * 0.15, -br * 0.1, br * 0.08, 0, 0, br);
      face.addColorStop(0, '#c0a988');
      face.addColorStop(0.65, '#725c47');
      face.addColorStop(1, '#2f211b');
      ctx.fillStyle = face;
      ctx.beginPath();
      ctx.ellipse(-br * 0.08, 0, br * 0.68, br * 0.98, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5c422a';
      ctx.lineWidth = 5;
      ctx.stroke();

      // Subtle painted gothic crack/stain on drumhead
      strokeCrack(ctx, rng, -br * 0.25, -br * 0.3, 0.8, br * 0.65, 5, 1.2, 'rgba(38, 18, 18, 0.65)');
      ctx.restore();

      // 3. Crooked Cymbal / Bell-tree stand
      const sx = baseX - unit * 1.38;
      const sy = baseY + h * 0.04;
      ctx.save();
      ctx.strokeStyle = '#21191d';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 6, sy - unit * 1.04);
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 18, sy + 10);
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 18, sy + 10);
      ctx.stroke();
      // Tilted brass crash cymbal silhouette
      ctx.translate(sx - 6, sy - unit * 1.05);
      ctx.rotate(-0.18);
      ctx.fillStyle = '#8b6d43';
      ctx.beginPath();
      ctx.ellipse(0, 0, unit * 0.24, unit * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d1a86b';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    drawStageDeck(ctx, rng, m) {
      const { w, h, cx, stageCy, stageRx, stageRy, apronDrop } = m;

      // Deep ambient floor grounding shadow underneath entire deck
      const underGlow = ctx.createRadialGradient(cx, stageCy + apronDrop * 0.6, stageRx * 0.2, cx, stageCy + apronDrop, stageRx * 1.15);
      underGlow.addColorStop(0, 'rgba(130, 32, 22, 0.35)');
      underGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = underGlow;
      ctx.beginPath();
      ctx.ellipse(cx, stageCy + apronDrop, stageRx * 1.18, stageRy * 1.25, 0, 0, Math.PI * 2);
      ctx.fill();

      // 1. Curved Stone & Iron Stage Apron Wall (front vertical face)
      const apronGrad = ctx.createLinearGradient(0, stageCy + stageRy * 0.4, 0, stageCy + stageRy + apronDrop);
      apronGrad.addColorStop(0, '#3a2220');
      apronGrad.addColorStop(0.35, '#1d1216');
      apronGrad.addColorStop(1, '#09050a');
      ctx.fillStyle = apronGrad;
      ctx.beginPath();
      ctx.ellipse(cx, stageCy, stageRx, stageRy, 0, 0, Math.PI);
      ctx.lineTo(cx - stageRx, stageCy + apronDrop);
      ctx.ellipse(cx, stageCy + apronDrop, stageRx, stageRy, 0, Math.PI, 0, true);
      ctx.closePath();
      ctx.fill();

      // Vertical brass/iron acoustic ribs along front stage apron
      const ribCount = 19;
      for (let i = 1; i < ribCount; i++) {
        const ang = lerp(Math.PI * 0.06, Math.PI * 0.94, i / ribCount);
        const rx = cx + Math.cos(ang) * stageRx;
        const ryTop = stageCy + Math.sin(ang) * stageRy;
        ctx.strokeStyle = 'rgba(138, 94, 54, 0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rx, ryTop);
        ctx.lineTo(rx, ryTop + apronDrop * 0.95);
        ctx.stroke();

        // Dark vertical flute shadow beside rib
        ctx.strokeStyle = 'rgba(0,0,0,0.65)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(rx + 2.5, ryTop + 2);
        ctx.lineTo(rx + 2.5, ryTop + apronDrop * 0.95);
        ctx.stroke();
      }

      // 2. Elliptical Blackened Rosewood Marimba-Plank Stage Floor
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, stageCy, stageRx, stageRy, 0, 0, Math.PI * 2);
      ctx.clip();

      const deckGrad = ctx.createRadialGradient(cx, stageCy - stageRy * 0.28, stageRx * 0.06, cx, stageCy, stageRx * 1.05);
      deckGrad.addColorStop(0.0, '#4f2c27'); // warm key-lit rosewood focal pad
      deckGrad.addColorStop(0.38, '#301a1b');
      deckGrad.addColorStop(0.76, '#180d12');
      deckGrad.addColorStop(1.0, '#0a0509');
      ctx.fillStyle = deckGrad;
      ctx.fillRect(cx - stageRx, stageCy - stageRy, stageRx * 2, stageRy * 2);

      // Horizontal curved plank seams + faint vertical perspective grain
      const plankRows = 12;
      for (let i = 1; i < plankRows; i++) {
        const y = stageCy - stageRy + (stageRy * 2 * i) / plankRows;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(6, 3, 6, 0.72)' : 'rgba(12, 6, 9, 0.5)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - stageRx, y);
        ctx.lineTo(cx + stageRx, y);
        ctx.stroke();

        // Warm ember seam bleed right near middle rows
        if (i >= 4 && i <= 7) {
          ctx.strokeStyle = 'rgba(202, 74, 34, 0.07)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(cx - stageRx * 0.5, y + 1);
          ctx.lineTo(cx + stageRx * 0.5, y + 1);
          ctx.stroke();
        }
      }

      // Radiating perspective wood slats echoing giant marimba bars
      const slatCount = 26;
      ctx.strokeStyle = 'rgba(8, 4, 7, 0.42)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i <= slatCount; i++) {
        const t = i / slatCount;
        const bx = lerp(cx - stageRx * 1.15, cx + stageRx * 1.15, t);
        const tx = lerp(cx - stageRx * 0.72, cx + stageRx * 0.72, t);
        ctx.beginPath();
        ctx.moveTo(tx, stageCy - stageRy);
        ctx.lineTo(bx, stageCy + stageRy);
        ctx.stroke();
      }

      // Scattered subtle hairline wood scratches & rivet studs
      for (let r = 0; r < 60; r++) {
        const rx = cx + range(rng, -stageRx * 0.88, stageRx * 0.88);
        const ry = stageCy + range(rng, -stageRy * 0.75, stageRy * 0.75);
        ctx.fillStyle = 'rgba(218, 162, 114, 0.06)';
        ctx.fillRect(rx, ry, range(rng, 10, 42), 1);
      }

      // 3. Embedded Tarnished Brass Tachometer & Acoustic Dial Inlay (focal stage anchor!)
      const inlayCy = stageCy - stageRy * 0.08;
      const inRx = stageRx * 0.44;
      const inRy = stageRy * 0.56;

      // Outer inlaid double ring
      ctx.strokeStyle = 'rgba(176, 134, 72, 0.38)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(cx, inlayCy, inRx, inRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(176, 134, 72, 0.22)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(cx, inlayCy, inRx * 0.84, inRy * 0.84, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Tachometer radial tick marks etched around upper arc (like a huge stage dial!)
      const tickCount = 24;
      for (let i = 0; i <= tickCount; i++) {
        const a = lerp(Math.PI * 1.08, Math.PI * 1.92, i / tickCount);
        const major = i % 4 === 0;
        const inner = major ? 0.78 : 0.88;
        const x1 = cx + Math.cos(a) * inRx * inner;
        const y1 = inlayCy + Math.sin(a) * inRy * inner;
        const x2 = cx + Math.cos(a) * inRx * 0.99;
        const y2 = inlayCy + Math.sin(a) * inRy * 0.99;
        ctx.strokeStyle =
          i >= 18
            ? rgba(206, 62, 52, major ? 0.55 : 0.32) // redline zone!
            : rgba(188, 148, 86, major ? 0.44 : 0.22);
        ctx.lineWidth = major ? 2.1 : 1.2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Faint inner acoustic rosette lines
      ctx.strokeStyle = 'rgba(168, 126, 70, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, inlayCy, inRx * 0.35, inRy * 0.35, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();

      // Crisp hammered brass stage edge molding
      ctx.strokeStyle = '#9c7240';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(cx, stageCy, stageRx, stageRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 214, 152, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, stageCy - 1, stageRx - 1, stageRy - 1, 0, Math.PI * 0.08, Math.PI * 0.92);
      ctx.stroke();

      // Subtle floor lip grounding bottom of canvas
      const edgeFade = ctx.createLinearGradient(0, h * 0.91, 0, h);
      edgeFade.addColorStop(0, 'rgba(0,0,0,0)');
      edgeFade.addColorStop(1, 'rgba(4,2,6,0.92)');
      ctx.fillStyle = edgeFade;
      ctx.fillRect(0, h * 0.91, w, h * 0.09);
    }

    /* ------------------------------------------------------------------ *
     * FOREGROUND PROSCENIUM FRAME CACHE
     * ------------------------------------------------------------------ */
    buildForegroundFrame(w, h) {
      const c = createOffscreen(w, h);
      const ctx = c.getContext('2d');
      const rng = createRng(61209);

      // Left & Right carved ruined stone foreground columns framing viewport edges
      const colW = Math.max(36, w * 0.056);
      this.drawForegroundColumn(ctx, rng, -colW * 0.25, 0, colW, h, 1);
      this.drawForegroundColumn(ctx, rng, w - colW * 0.75, 0, colW, h, -1);

      // Gnarled dead foreground root tendrils creeping from lower corners
      this.drawCornerRoots(ctx, rng, 0, h, 1, w, h);
      this.drawCornerRoots(ctx, rng, w, h, -1, w, h);

      // Heavy tattered velvet-crimson stage curtains gathered in upper corners
      this.drawCornerCurtain(ctx, 0, 0, w * 0.21, h * 0.34, 1);
      this.drawCornerCurtain(ctx, w, 0, w * 0.21, h * 0.34, -1);

      return c;
    }

    drawForegroundColumn(ctx, rng, x, y, colW, h, side) {
      const grad = ctx.createLinearGradient(
        side > 0 ? x : x + colW,
        0,
        side > 0 ? x + colW : x,
        0
      );
      grad.addColorStop(0, '#040206');
      grad.addColorStop(0.68, '#130c14');
      grad.addColorStop(0.92, '#281820');
      grad.addColorStop(1, '#080409');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, colW, h);

      // Subtle warm ember/rim edge facing inward toward stage
      const rimX = side > 0 ? x + colW - 2 : x + 2;
      ctx.strokeStyle = 'rgba(202, 102, 62, 0.24)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rimX, 0);
      ctx.lineTo(rimX, h);
      ctx.stroke();

      // Deep cracked masonry courses
      for (let i = 1; i < 9; i++) {
        const my = (h * i) / 9;
        ctx.strokeStyle = 'rgba(3, 1, 5, 0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, my);
        ctx.lineTo(x + colW, my + range(rng, -4, 4));
        ctx.stroke();
      }
    }

    drawCornerRoots(ctx, rng, ox, oy, dir, w, h) {
      ctx.save();
      ctx.strokeStyle = '#070408';
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const len = w * range(rng, 0.08, 0.16);
        const ang = -Math.PI * 0.5 + dir * range(rng, 0.65, 1.38);
        const mx = ox + Math.cos(ang) * len * 0.55;
        const my = oy + Math.sin(ang) * len * 0.42;
        const ex = ox + Math.cos(ang + dir * 0.16) * len;
        const ey = oy + Math.sin(ang - 0.12) * len * 0.62;

        ctx.lineWidth = range(rng, 4, 10);
        ctx.beginPath();
        ctx.moveTo(ox, oy + range(rng, -h * 0.08, 0));
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawCornerCurtain(ctx, ox, oy, cw, ch, dir) {
      ctx.save();
      const grad = ctx.createLinearGradient(ox, oy, ox + dir * cw, oy + ch * 0.85);
      grad.addColorStop(0, '#090306');
      grad.addColorStop(0.45, '#2b0911');
      grad.addColorStop(0.85, '#4d111a');
      grad.addColorStop(1, '#140407');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + dir * cw, oy);
      ctx.quadraticCurveTo(
        ox + dir * cw * 0.62,
        oy + ch * 0.45,
        ox + dir * cw * 0.24,
        oy + ch * 0.94
      );
      ctx.lineTo(ox, oy + ch * 1.12);
      ctx.closePath();
      ctx.fill();

      // Draped fold shadows & tarnished gold trim
      for (let i = 1; i <= 3; i++) {
        const f = i / 4;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(ox + dir * cw * f, oy);
        ctx.quadraticCurveTo(ox + dir * cw * f * 0.56, oy + ch * 0.4, ox, oy + ch * (0.35 + f * 0.62));
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(176, 128, 64, 0.36)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ox + dir * cw, oy);
      ctx.quadraticCurveTo(ox + dir * cw * 0.62, oy + ch * 0.45, ox + dir * cw * 0.24, oy + ch * 0.94);
      ctx.stroke();
      ctx.restore();
    }

    /* ------------------------------------------------------------------ *
     * DYNAMIC RENDER PASSES
     * ------------------------------------------------------------------ */
    renderMid(ctx, time, camX, camY, tension, lightningFlash) {
      const shiftX = Math.round(camX * 0.52);
      const shiftY = Math.round(camY * 0.42);

      ctx.save();
      ctx.translate(shiftX, shiftY);

      // 1. Static mid architecture cache
      if (this.midCache) {
        ctx.drawImage(this.midCache, 0, 0);
      }

      // 2. Lightning cold edge wash over amphitheater stone
      if (lightningFlash > 0.02) {
        const lGrad = ctx.createLinearGradient(0, this.metrics.colonnadeY - 120, 0, this.metrics.stageCy);
        lGrad.addColorStop(0, rgba(188, 200, 240, lightningFlash * 0.16));
        lGrad.addColorStop(0.55, rgba(132, 144, 186, lightningFlash * 0.08));
        lGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lGrad;
        ctx.fillRect(0, 0, this.width, this.height * 0.85);
      }

      // 3. Swaying shadowy spectral audience + pale blinking eyes
      this.renderSpectators(ctx, time, tension, lightningFlash);

      // 4. Undulating tattered crimson acoustic banners
      this.renderBanners(ctx, time, tension);

      // 5. Swinging giant oxidized bronze Tam-Tam gong disc
      this.renderDynamicGong(ctx, time, tension);

      // 6. Flickering wall torch sconces casting warm radial light
      this.renderSconces(ctx, time, tension);

      // 7. Expanding acoustic resonance rings on the inlaid brass stage deck
      this.renderStagePulses(ctx, tension);

      // 8. Stage apron footlights casting warm uplight
      this.renderFootlights(ctx, time, tension);

      ctx.restore();
    }

    renderForeground(ctx, time, camX, camY, tension) {
      const shiftX = Math.round(camX * 0.95);
      const shiftY = Math.round(camY * 0.65);

      ctx.save();
      ctx.translate(shiftX, shiftY);

      // 1. Swinging overhead wrought-iron chains & cages
      this.renderChains(ctx, time, tension);

      // 2. Foreground ruined stone columns & gathered curtains
      if (this.fgCache) {
        ctx.drawImage(this.fgCache, 0, 0);
      }

      // 3. Twin ornate wrought-iron bone braziers with roaring ember flames
      this.renderBraziers(ctx, time, tension);

      ctx.restore();
    }

    renderSpectators(ctx, time, tension, flash) {
      for (const sp of this.spectators) {
        const sway = Math.sin(time * (sp.swaySpeed + tension * 0.8) + sp.swayPhase) * (1.6 + tension * 2.2) * sp.scale;
        const headR = 7.2 * sp.scale;
        const shoulderW = 20 * sp.scale;
        const bodyH = 26 * sp.scale;
        const sx = sp.x;
        const sy = sp.y;

        // Subtle silhouette body & hood
        ctx.save();
        ctx.translate(sx, sy);
        ctx.fillStyle = sp.tier >= 3 ? '#0c0811' : '#08050b';
        ctx.beginPath();
        ctx.moveTo(-shoulderW * 0.56, 6 * sp.scale);
        ctx.quadraticCurveTo(-shoulderW * 0.52, -bodyH * 0.55, sway * 0.6, -bodyH * 0.68);
        ctx.quadraticCurveTo(shoulderW * 0.52, -bodyH * 0.55, shoulderW * 0.56, 6 * sp.scale);
        ctx.closePath();
        ctx.fill();

        // Head / pointed cowl
        ctx.save();
        ctx.translate(sway, -bodyH * 0.78);
        ctx.rotate(sp.headTilt);
        ctx.beginPath();
        if (sp.hood) {
          ctx.moveTo(-headR * 1.1, headR * 0.6);
          ctx.quadraticCurveTo(-headR * 0.9, -headR * 1.1, 0, -headR * 1.55);
          ctx.quadraticCurveTo(headR * 0.9, -headR * 1.1, headR * 1.1, headR * 0.6);
        } else {
          ctx.arc(0, 0, headR, 0, Math.PI * 2);
        }
        ctx.fill();

        // Cold moonlight/lightning rim glint on crown
        ctx.strokeStyle = rgba(196, 168, 178, 0.08 + flash * 0.25);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, -headR * 0.2, headR * 0.88, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();

        // Eerie pinhole eyes blinking in the dark
        if (this.showEyes && sp.hasEyes) {
          const blinkCycle = (time + sp.blinkOffset) % 7.5;
          const isClosed = blinkCycle > 7.25 && flash < 0.1;
          if (!isClosed) {
            const eyeAlpha = clamp(0.32 + tension * 0.55 + flash * 0.45, 0, 1);
            const col = mixColor(sp.eyeColor, [255, 62, 54], tension * 0.65);
            const ex = Math.max(2, headR * 0.34);
            const er = Math.max(0.95, headR * 0.17);
            ctx.fillStyle = rgba(col[0], col[1], col[2], eyeAlpha);
            ctx.beginPath();
            ctx.arc(-ex, -headR * 0.08, er, 0, Math.PI * 2);
            ctx.arc(ex, -headR * 0.08, er, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
        ctx.restore();
      }
    }

    renderBanners(ctx, time, tension) {
      for (const b of this.banners) {
        const gust = Math.sin(time * (1.35 + tension * 1.6) + b.phase);
        const swayMid = gust * (5 + tension * 9);
        const swayTip = (gust * 0.8 + Math.sin(time * 2.9 + b.phase * 1.7) * 0.45) * (10 + tension * 15);

        ctx.save();
        const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
        grad.addColorStop(0, '#5a121d');
        grad.addColorStop(0.55, '#3b0b14');
        grad.addColorStop(1, '#180509');
        ctx.fillStyle = grad;

        ctx.beginPath();
        ctx.moveTo(b.x - b.w * 0.5, b.y);
        ctx.lineTo(b.x + b.w * 0.5, b.y);
        ctx.quadraticCurveTo(b.x + b.w * 0.48 + swayMid, b.y + b.h * 0.5, b.x + b.w * 0.42 + swayTip, b.y + b.h);
        if (b.torn) {
          ctx.lineTo(b.x + b.w * 0.16 + swayTip * 0.9, b.y + b.h * (1 - b.notchDepth));
          ctx.lineTo(b.x - b.w * 0.08 + swayTip * 0.95, b.y + b.h * 0.95);
          ctx.lineTo(b.x - b.w * 0.24 + swayTip * 0.9, b.y + b.h * (1 - b.notchDepth * 0.72));
        } else {
          ctx.lineTo(b.x + swayTip * 0.95, b.y + b.h * 0.82);
        }
        ctx.lineTo(b.x - b.w * 0.42 + swayTip, b.y + b.h);
        ctx.quadraticCurveTo(b.x - b.w * 0.48 + swayMid, b.y + b.h * 0.5, b.x - b.w * 0.5, b.y);
        ctx.closePath();
        ctx.fill();

        // Faded gold center sigil stripe
        ctx.strokeStyle = 'rgba(182, 134, 68, 0.34)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y + 6);
        ctx.quadraticCurveTo(b.x + swayMid * 0.8, b.y + b.h * 0.46, b.x + swayTip * 0.6, b.y + b.h * 0.72);
        ctx.stroke();

        // Iron crossbar rod
        ctx.strokeStyle = '#191214';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(b.x - b.w * 0.64, b.y);
        ctx.lineTo(b.x + b.w * 0.64, b.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    renderDynamicGong(ctx, time, tension) {
      if (!this.gongAnchor) return;
      const g = this.gongAnchor;
      const ang = this.gongSwing;
      const discX = g.x + Math.sin(ang) * (g.cordLen + g.radius);
      const discY = g.topY + Math.cos(ang) * (g.cordLen + g.radius);

      // Ropes holding the gong
      ctx.save();
      ctx.strokeStyle = '#2d1e17';
      ctx.lineWidth = 2.4;
      const offset = g.radius * 0.52;
      ctx.beginPath();
      ctx.moveTo(g.x - offset, g.topY);
      ctx.lineTo(discX - offset * 0.9, discY - g.radius * 0.78);
      ctx.moveTo(g.x + offset, g.topY);
      ctx.lineTo(discX + offset * 0.9, discY - g.radius * 0.78);
      ctx.stroke();

      // Resonance shock halo when struck
      if (this.gongFlash > 0.02) {
        const ring = ctx.createRadialGradient(discX, discY, g.radius * 0.6, discX, discY, g.radius * (1.8 + (1 - this.gongFlash) * 1.4));
        ring.addColorStop(0, rgba(242, 168, 86, this.gongFlash * 0.42));
        ring.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = ring;
        ctx.beginPath();
        ctx.arc(discX, discY, g.radius * 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Hammered oxidized bronze gong disc
      ctx.translate(discX, discY);
      const shim = Math.sin(time * 24) * this.gongFlash * 0.03;
      ctx.scale(1 + shim, 1 - shim);

      const disc = ctx.createRadialGradient(-g.radius * 0.2, -g.radius * 0.22, g.radius * 0.06, 0, 0, g.radius);
      disc.addColorStop(0, '#c69958');
      disc.addColorStop(0.28, '#7a562d');
      disc.addColorStop(0.72, '#3d281a');
      disc.addColorStop(1, '#18100d');
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(0, 0, g.radius, 0, Math.PI * 2);
      ctx.fill();

      // Concentric spun brass rings & glowing boss
      ctx.strokeStyle = rgba(218, 174, 98, 0.28 + this.gongFlash * 0.4 + tension * 0.1);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, g.radius * 0.68, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#a67b42';
      ctx.beginPath();
      ctx.arc(0, 0, g.radius * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    renderSconces(ctx, time, tension) {
      for (const s of this.sconces) {
        const flick =
          0.78 +
          0.22 * Math.sin(time * (7.5 + tension * 5) + s.phase) +
          0.12 * Math.sin(time * 17.3 + s.phase * 2);
        const r = 64 * s.scale * flick;

        // Warm wall illumination pool
        const glow = ctx.createRadialGradient(s.x, s.y - 8, 2, s.x, s.y - 8, r);
        glow.addColorStop(0, rgba(255, 168, 72, 0.36 + tension * 0.1));
        glow.addColorStop(0.4, rgba(196, 68, 28, 0.16));
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(s.x, s.y - 8, r, 0, Math.PI * 2);
        ctx.fill();

        // Iron torch bracket
        ctx.fillStyle = '#140f12';
        ctx.fillRect(s.x - 3, s.y - 2, 6, 15 * s.scale);
        ctx.fillRect(s.x - 6, s.y - 4, 12, 4);

        // Animated flame tongue
        this.drawFlame(ctx, s.x, s.y - 4, 7 * s.scale, 18 * s.scale * flick, time, s.phase);
      }
    }

    renderFootlights(ctx, time, tension) {
      for (const fl of this.footlights) {
        // Curved brass clam shell hood
        ctx.fillStyle = '#1c1213';
        ctx.beginPath();
        ctx.ellipse(fl.x, fl.y, 13, 6.5, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(176, 126, 66, 0.48)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        if (fl.dead) continue;

        const flick = 0.8 + 0.2 * Math.sin(time * (6 + tension * 6) + fl.phase);
        const uplight = ctx.createRadialGradient(fl.x, fl.y - 4, 1, fl.x, fl.y - 22, 62 * flick);
        uplight.addColorStop(0, rgba(255, 198, 118, 0.32 * flick));
        uplight.addColorStop(0.45, rgba(212, 84, 34, 0.14 * flick));
        uplight.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = uplight;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y - 20, 62 * flick, 0, Math.PI * 2);
        ctx.fill();

        // Tiny glowing amber bulb filament
        ctx.fillStyle = rgba(255, 224, 158, 0.9 * flick);
        ctx.beginPath();
        ctx.ellipse(fl.x, fl.y - 1.5, 4.5, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    renderStagePulses(ctx, tension) {
      const m = this.metrics;
      const inlayCy = m.stageCy - m.stageRy * 0.08;
      for (const p of this.pulses) {
        ctx.save();
        ctx.strokeStyle = rgba(
          tension > 0.6 ? 236 : 228,
          tension > 0.6 ? 78 : 148,
          tension > 0.6 ? 56 : 74,
          p.alpha
        );
        ctx.lineWidth = 2.6 * p.alpha + 1;
        ctx.beginPath();
        ctx.ellipse(m.cx, inlayCy, m.stageRx * p.radius, m.stageRy * p.radius, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    renderChains(ctx, time, tension) {
      for (const ch of this.chains) {
        const sway = Math.sin(time * (0.72 + tension * 0.48) + ch.phase) * (0.045 + tension * 0.035);
        ctx.save();
        ctx.translate(ch.x, ch.y);
        ctx.rotate(sway);

        const step = ch.len / ch.links;
        for (let i = 0; i < ch.links; i++) {
          const ly = i * step;
          ctx.strokeStyle = i % 2 === 0 ? '#1b141a' : '#2e2228';
          ctx.lineWidth = 3 * ch.scale;
          ctx.beginPath();
          if (i % 2 === 0) {
            ctx.ellipse(0, ly + step * 0.5, 3.6 * ch.scale, step * 0.62, 0, 0, Math.PI * 2);
          } else {
            ctx.moveTo(0, ly);
            ctx.lineTo(0, ly + step * 1.05);
          }
          ctx.stroke();
        }

        // Hanging silhouette charm at chain bottom
        const endY = ch.len;
        ctx.fillStyle = '#0e0a10';
        ctx.strokeStyle = 'rgba(148, 108, 72, 0.28)';
        ctx.lineWidth = 1.4;
        if (ch.hook === 'cage') {
          const cw = 26 * ch.scale;
          const chH = 42 * ch.scale;
          ctx.beginPath();
          ctx.moveTo(0, endY);
          ctx.lineTo(0, endY + 8);
          ctx.stroke();
          ctx.strokeStyle = '#181116';
          ctx.lineWidth = 2.6;
          ctx.strokeRect(-cw * 0.5, endY + 8, cw, chH);
          ctx.beginPath();
          ctx.moveTo(-cw * 0.17, endY + 8);
          ctx.lineTo(-cw * 0.17, endY + 8 + chH);
          ctx.moveTo(cw * 0.17, endY + 8);
          ctx.lineTo(cw * 0.17, endY + 8 + chH);
          ctx.stroke();
          // Tiny eerie dying candle stub glowing faintly inside hanging lantern-cage
          const glow = ctx.createRadialGradient(0, endY + 8 + chH * 0.6, 1, 0, endY + 8 + chH * 0.6, cw * 1.6);
          glow.addColorStop(0, 'rgba(242, 134, 62, 0.32)');
          glow.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, endY + 8 + chH * 0.6, cw * 1.6, 0, Math.PI * 2);
          ctx.fill();
        } else if (ch.hook === 'chime') {
          // Small suspended bronze resonator bar
          ctx.fillStyle = '#5e462d';
          ctx.fillRect(-16 * ch.scale, endY + 4, 32 * ch.scale, 8 * ch.scale);
          ctx.fillRect(-10 * ch.scale, endY + 18, 20 * ch.scale, 6 * ch.scale);
        } else {
          // Iron hook
          ctx.beginPath();
          ctx.arc(0, endY + 8, 7 * ch.scale, -Math.PI * 0.5, Math.PI * 1.1);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    renderBraziers(ctx, time, tension) {
      for (const b of this.braziers) {
        const s = b.scale;
        const flick =
          0.84 +
          0.16 * Math.sin(time * (8.2 + tension * 5) + b.phase) +
          0.09 * Math.cos(time * 19.7 + b.phase);

        // Big warm foreground firelight pool
        const firePool = ctx.createRadialGradient(b.x, b.y - 18 * s, 6 * s, b.x, b.y - 18 * s, 165 * s * flick);
        firePool.addColorStop(0, rgba(255, 164, 68, 0.38 + tension * 0.14));
        firePool.addColorStop(0.38, rgba(198, 52, 24, 0.18));
        firePool.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = firePool;
        ctx.beginPath();
        ctx.arc(b.x, b.y - 18 * s, 165 * s * flick, 0, Math.PI * 2);
        ctx.fill();

        // Pedestal legs
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.fillStyle = '#0d090e';
        ctx.strokeStyle = '#2c2020';
        ctx.lineWidth = 2.5 * s;

        ctx.beginPath();
        ctx.moveTo(-22 * s, 0);
        ctx.lineTo(-10 * s, 100 * s);
        ctx.lineTo(10 * s, 100 * s);
        ctx.lineTo(22 * s, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Ribbed wrought-iron fire bowl
        ctx.fillStyle = '#120b0f';
        ctx.beginPath();
        ctx.moveTo(-42 * s, -12 * s);
        ctx.quadraticCurveTo(-38 * s, 18 * s, 0, 22 * s);
        ctx.quadraticCurveTo(38 * s, 18 * s, 42 * s, -12 * s);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(204, 118, 62, 0.42)';
        ctx.lineWidth = 2 * s;
        ctx.stroke();

        // Iron prong crown
        ctx.strokeStyle = '#1b1113';
        ctx.lineWidth = 3.2 * s;
        for (let i = -2; i <= 2; i++) {
          const px = i * 16 * s;
          ctx.beginPath();
          ctx.moveTo(px, -8 * s);
          ctx.lineTo(px * 1.18, -22 * s);
          ctx.stroke();
        }

        // Glowing coal bed
        ctx.fillStyle = rgba(255, 118, 36, 0.85 * flick);
        ctx.beginPath();
        ctx.ellipse(0, -10 * s, 30 * s, 7 * s, 0, 0, Math.PI * 2);
        ctx.fill();

        // Layered dancing flame tongues
        this.drawFlame(ctx, -10 * s, -10 * s, 14 * s, 42 * s * flick, time * 1.05, b.phase + 0.8);
        this.drawFlame(ctx, 11 * s, -10 * s, 12 * s, 36 * s * flick, time * 1.15, b.phase + 2.1);
        this.drawFlame(ctx, 0, -12 * s, 20 * s, 58 * s * flick, time, b.phase);

        ctx.restore();
      }
    }

    drawFlame(ctx, x, y, width, height, time, phase) {
      const sway = Math.sin(time * 9.4 + phase) * width * 0.32;
      ctx.save();
      ctx.translate(x, y);

      // Outer crimson-orange tongue
      const g1 = ctx.createLinearGradient(0, 0, 0, -height);
      g1.addColorStop(0, 'rgba(255, 142, 34, 0.92)');
      g1.addColorStop(0.55, 'rgba(204, 46, 22, 0.78)');
      g1.addColorStop(1, 'rgba(92, 12, 18, 0)');
      ctx.fillStyle = g1;
      ctx.beginPath();
      ctx.moveTo(-width * 0.55, 0);
      ctx.quadraticCurveTo(-width * 0.65, -height * 0.48, sway, -height);
      ctx.quadraticCurveTo(width * 0.65, -height * 0.48, width * 0.55, 0);
      ctx.closePath();
      ctx.fill();

      // Inner white-amber core
      const g2 = ctx.createLinearGradient(0, 0, 0, -height * 0.62);
      g2.addColorStop(0, 'rgba(255, 246, 198, 0.96)');
      g2.addColorStop(0.65, 'rgba(255, 188, 68, 0.78)');
      g2.addColorStop(1, 'rgba(255, 112, 32, 0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.moveTo(-width * 0.28, 0);
      ctx.quadraticCurveTo(-width * 0.32, -height * 0.32, sway * 0.5, -height * 0.62);
      ctx.quadraticCurveTo(width * 0.32, -height * 0.32, width * 0.28, 0);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  HS.HorrorAmphitheater = HorrorAmphitheater;
})(window);
