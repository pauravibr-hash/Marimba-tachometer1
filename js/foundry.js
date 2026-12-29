(function (global) {
  'use strict';

  const HS = (global.HorrorStage = global.HorrorStage || {});
  const { createRng, clamp, lerp, rgba, mixColor, createOffscreen } = HS.utils;

  /**
   * Stage 02: The Submerged Clockwork Foundry
   * Cold bioluminescent verdigris/teal-indigo atmosphere with giant rotating
   * gears, reciprocating steam pistons, a swinging counterweight pendulum,
   * and a riveted steel-and-copper stage deck.
   */
  class ClockworkFoundry {
    constructor() {
      this.width = 1280;
      this.height = 720;
      this.metrics = null;
      this.bgCache = null;
      this.fgCache = null;

      this.gears = [];
      this.pistons = [];
      this.pulses = [];
      this.pendulumAngle = 0;
      this.pendulumFlash = 0;
      this.steamVents = [];
    }

    computeMetrics(w, h) {
      const cx = w * 0.5;
      const stageCy = h * 0.785;
      const stageRx = Math.min(w * 0.43, h * 0.74);
      const stageRy = h * 0.145;
      return {
        w,
        h,
        cx,
        stageCy,
        stageRx,
        stageRy,
        apronDrop: h * 0.088,
        horizonY: h * 0.45,
      };
    }

    resize(w, h) {
      this.width = w;
      this.height = h;
      this.metrics = this.computeMetrics(w, h);
      this.initStructures();
      this.bgCache = this.buildBackdrop(w, h, this.metrics);
      this.fgCache = this.buildForeground(w, h, this.metrics);
    }

    initStructures() {
      const { w, h, cx } = this.metrics;
      this.gears = [
        { x: cx - w * 0.24, y: h * 0.42, r: Math.min(w, h) * 0.17, teeth: 16, speed: 0.24, angle: 0 },
        { x: cx + w * 0.24, y: h * 0.42, r: Math.min(w, h) * 0.17, teeth: 16, speed: -0.24, angle: 0.2 },
        { x: cx, y: h * 0.34, r: Math.min(w, h) * 0.12, teeth: 12, speed: 0.38, angle: 0.5 },
        { x: cx - w * 0.38, y: h * 0.55, r: Math.min(w, h) * 0.11, teeth: 10, speed: -0.42, angle: 0.1 },
        { x: cx + w * 0.38, y: h * 0.55, r: Math.min(w, h) * 0.11, teeth: 10, speed: 0.42, angle: 0.3 },
      ];

      this.pistons = [
        { x: cx - this.metrics.stageRx * 0.78, baseY: h * 0.64, h: h * 0.24, phase: 0 },
        { x: cx + this.metrics.stageRx * 0.78, baseY: h * 0.64, h: h * 0.24, phase: Math.PI },
      ];

      this.steamVents = [
        { x: w * 0.08, y: h * 0.82, scale: 1 },
        { x: w * 0.92, y: h * 0.82, scale: 1 },
      ];
    }

    getStageCenter() {
      return {
        x: this.metrics.cx,
        y: this.metrics.stageCy - this.metrics.stageRy * 0.08,
        rx: this.metrics.stageRx,
        ry: this.metrics.stageRy,
      };
    }

    getBrazierPositions() {
      return this.steamVents;
    }

    getSconcePositions() {
      return [];
    }

    triggerStrike(intensity) {
      const power = clamp(intensity, 0.2, 1.5);
      this.pendulumFlash = Math.min(1, this.pendulumFlash + power * 0.8);
      this.pulses.push({
        radius: 0.08,
        alpha: 0.75 * Math.min(1, power),
        speed: 0.82 + power * 0.3,
      });
    }

    update(dt, time, tension) {
      const speedMult = 1 + tension * 2.1;
      for (const g of this.gears) {
        g.angle = (g.angle + g.speed * speedMult * dt) % (Math.PI * 2);
      }
      this.pendulumAngle = Math.sin(time * (1.1 + tension * 0.9)) * (0.34 + tension * 0.14);
      this.pendulumFlash = Math.max(0, this.pendulumFlash - dt * 1.8);

      for (let i = this.pulses.length - 1; i >= 0; i--) {
        const p = this.pulses[i];
        p.radius += p.speed * dt;
        p.alpha -= dt * 0.92;
        if (p.alpha <= 0 || p.radius > 1.35) this.pulses.splice(i, 1);
      }
    }

    buildBackdrop(w, h, m) {
      const c = createOffscreen(w, h);
      const ctx = c.getContext('2d');
      const rng = createRng(20499);

      // Cold abyssal verdigris-indigo sky/cavern gradient
      const grad = ctx.createLinearGradient(0, 0, 0, h * 0.75);
      grad.addColorStop(0.0, '#02060a');
      grad.addColorStop(0.32, '#06151c');
      grad.addColorStop(0.65, '#0b252e');
      grad.addColorStop(1.0, '#040a0e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Overhead steel truss beams
      ctx.strokeStyle = '#081016';
      ctx.lineWidth = Math.max(6, w * 0.008);
      for (let i = 1; i <= 4; i++) {
        const x = (w * i) / 5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (i < 3 ? 40 : -40), h * 0.45);
        ctx.stroke();
      }

      // Riveted steel & copper-grate elliptical stage deck
      const { cx, stageCy, stageRx, stageRy, apronDrop } = m;
      ctx.fillStyle = '#0b141a';
      ctx.beginPath();
      ctx.ellipse(cx, stageCy, stageRx, stageRy, 0, 0, Math.PI);
      ctx.lineTo(cx - stageRx, stageCy + apronDrop);
      ctx.ellipse(cx, stageCy + apronDrop, stageRx, stageRy, 0, Math.PI, 0, true);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, stageCy, stageRx, stageRy, 0, 0, Math.PI * 2);
      ctx.clip();

      const deck = ctx.createRadialGradient(cx, stageCy - stageRy * 0.2, stageRx * 0.05, cx, stageCy, stageRx);
      deck.addColorStop(0, '#1a363e');
      deck.addColorStop(0.5, '#102229');
      deck.addColorStop(1, '#060d12');
      ctx.fillStyle = deck;
      ctx.fillRect(cx - stageRx, stageCy - stageRy, stageRx * 2, stageRy * 2);

      // Steel plate grid lines
      ctx.strokeStyle = 'rgba(4, 10, 14, 0.72)';
      ctx.lineWidth = 1.4;
      for (let i = 1; i < 10; i++) {
        const y = stageCy - stageRy + (stageRy * 2 * i) / 10;
        ctx.beginPath();
        ctx.moveTo(cx - stageRx, y);
        ctx.lineTo(cx + stageRx, y);
        ctx.stroke();
      }
      ctx.restore();

      // Copper-verdigris stage rim
      ctx.strokeStyle = '#4e8a82';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(cx, stageCy, stageRx, stageRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      void rng;
      return c;
    }

    buildForeground(w, h) {
      const c = createOffscreen(w, h);
      const ctx = c.getContext('2d');
      const colW = Math.max(32, w * 0.05);

      // Riveted iron foreground girders
      ctx.fillStyle = '#050a0e';
      ctx.fillRect(0, 0, colW, h);
      ctx.fillRect(w - colW, 0, colW, h);

      ctx.strokeStyle = 'rgba(92, 186, 174, 0.24)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(colW, 0);
      ctx.lineTo(colW, h);
      ctx.moveTo(w - colW, 0);
      ctx.lineTo(w - colW, h);
      ctx.stroke();

      return c;
    }

    renderBackground(ctx, time, camX, camY, tension, flash) {
      if (this.bgCache) {
        ctx.drawImage(this.bgCache, Math.round(camX * 0.2), Math.round(camY * 0.12));
      }

      // Cold bioluminescent oculus glow
      const mx = this.metrics.cx + camX * 0.1;
      const my = this.metrics.h * 0.2 + camY * 0.08;
      const r = Math.min(this.width, this.height) * 0.11;
      const glow = ctx.createRadialGradient(mx, my, r * 0.2, mx, my, r * 3.2);
      glow.addColorStop(0, rgba(146, 242, 228, 0.28 + tension * 0.14 + flash * 0.2));
      glow.addColorStop(0.5, rgba(42, 148, 152, 0.12));
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(mx, my, r * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    renderMid(ctx, time, camX, camY, tension, flash) {
      const shiftX = Math.round(camX * 0.52);
      const shiftY = Math.round(camY * 0.42);
      ctx.save();
      ctx.translate(shiftX, shiftY);

      // 1. Giant rotating background gears
      for (const g of this.gears) {
        this.drawGear(ctx, g, tension, flash);
      }

      // 2. Swinging heavy counterweight pendulum
      this.drawPendulum(ctx, tension);

      // 3. Reciprocating steam pistons
      for (const p of this.pistons) {
        this.drawPiston(ctx, p, time, tension);
      }

      // 4. Floor resonance pulses
      const m = this.metrics;
      for (const p of this.pulses) {
        ctx.strokeStyle = rgba(112, 232, 212, p.alpha);
        ctx.lineWidth = 2.4 * p.alpha + 1;
        ctx.beginPath();
        ctx.ellipse(m.cx, m.stageCy - m.stageRy * 0.08, m.stageRx * p.radius, m.stageRy * p.radius, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }

    drawGear(ctx, g, tension, flash) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.angle);

      const col = mixColor([58, 118, 114], [122, 236, 218], tension * 0.45 + flash * 0.4);
      ctx.strokeStyle = rgba(col[0], col[1], col[2], 0.36);
      ctx.fillStyle = '#071117';
      ctx.lineWidth = 3;

      // Gear teeth
      ctx.beginPath();
      for (let i = 0; i < g.teeth; i++) {
        const a = (i / g.teeth) * Math.PI * 2;
        const nextA = ((i + 0.5) / g.teeth) * Math.PI * 2;
        ctx.lineTo(Math.cos(a) * (g.r + 8), Math.sin(a) * (g.r + 8));
        ctx.lineTo(Math.cos(nextA) * (g.r - 4), Math.sin(nextA) * (g.r - 4));
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner spokes
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * g.r * 0.85, Math.sin(a) * g.r * 0.85);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawPendulum(ctx, tension) {
      const cx = this.metrics.cx;
      const topY = 0;
      const len = this.metrics.h * 0.48;
      ctx.save();
      ctx.translate(cx, topY);
      ctx.rotate(this.pendulumAngle);

      ctx.strokeStyle = '#14262e';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, len);
      ctx.stroke();

      const bobR = Math.min(this.width, this.height) * 0.045;
      ctx.fillStyle = '#1c3b42';
      ctx.beginPath();
      ctx.arc(0, len, bobR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(118, 232, 214, 0.45 + tension * 0.35 + this.pendulumFlash * 0.3);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    drawPiston(ctx, p, time, tension) {
      const stroke = Math.sin(time * (2.8 + tension * 3.2) + p.phase) * p.h * 0.25;
      const rodY = p.baseY - p.h * 0.55 + stroke;

      ctx.save();
      // Cylinder housing
      ctx.fillStyle = '#0c1820';
      ctx.strokeStyle = 'rgba(92, 186, 174, 0.32)';
      ctx.lineWidth = 2;
      ctx.fillRect(p.x - 16, p.baseY - p.h * 0.45, 32, p.h * 0.45);
      ctx.strokeRect(p.x - 16, p.baseY - p.h * 0.45, 32, p.h * 0.45);

      // Moving steel piston rod
      ctx.fillStyle = '#5c8c88';
      ctx.fillRect(p.x - 6, rodY, 12, p.baseY - rodY - p.h * 0.2);
      ctx.restore();
    }

    renderForeground(ctx, time, camX, camY) {
      if (this.fgCache) {
        ctx.drawImage(this.fgCache, Math.round(camX * 0.95), Math.round(camY * 0.65));
      }
      void time;
    }
  }

  HS.ClockworkFoundry = ClockworkFoundry;
})(window);
