(function (global) {
  'use strict';

  const HS = (global.HorrorStage = global.HorrorStage || {});
  const { clamp, lerp } = HS.utils;

  /**
   * Main HTML5 Canvas Horror Percussion Amphitheater scene engine.
   * Exposes clean hooks (setTension, triggerStrike, triggerLightning,
   * addStageRenderCallback) so future Marimba Tachometer gameplay layers
   * can draw directly on the rosewood stage plane.
   */
  class HorrorAmphitheaterScene {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.width = 1280;
      this.height = 720;
      this.dpr = 1;

      this.background = new HS.HorrorBackground();
      this.amphitheater = new HS.HorrorAmphitheater();
      this.foundry = HS.ClockworkFoundry ? new HS.ClockworkFoundry() : null;
      this.environment = 'ossuary'; // 'ossuary' | 'clockwork'
      this.particles = new HS.AtmosphereParticles();

      this.rafId = null;
      this.lastTime = 0;
      this.elapsed = 0;

      // Atmospheric controls
      this.tension = 0.28; // 0..1 (ties to tachometer RPM/dread!)
      this.targetTension = 0.28;
      this.lightningFlash = 0;
      this.nextLightningIn = 7.5;
      this.shakeMag = 0;

      // Pointer parallax state
      this.parallaxEnabled = true;
      this.pointerX = 0; // -1..1
      this.pointerY = 0; // -1..1
      this.camX = 0;
      this.camY = 0;

      // External game-layer hooks synchronized to the rosewood stage plane
      this.stageUpdateCallback = null;
      this.stageOverlayCallback = null;

      this._boundLoop = this.loop.bind(this);
      this._boundResize = this.resize.bind(this);

      this.resize();
      window.addEventListener('resize', this._boundResize);
    }

    start() {
      if (this.rafId !== null) return;
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this._boundLoop);
    }

    stop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      window.removeEventListener('resize', this._boundResize);
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width || window.innerWidth));
      const h = Math.max(240, Math.round(rect.height || window.innerHeight));
      const dpr = clamp(window.devicePixelRatio || 1, 1, 2);

      this.width = w;
      this.height = h;
      this.dpr = dpr;

      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      this.background.resize(w, h);
      this.amphitheater.resize(w, h);
      if (this.foundry) this.foundry.resize(w, h);
      this.particles.resize(w, h, this.ctx);
    }

    setEnvironment(name) {
      if (name === 'clockwork' && this.foundry) {
        this.environment = 'clockwork';
      } else {
        this.environment = 'ossuary';
      }
    }

    getActiveStage() {
      return this.environment === 'clockwork' && this.foundry ? this.foundry : this.amphitheater;
    }
    setPointer(normX, normY) {
      this.pointerX = clamp(normX, -1, 1);
      this.pointerY = clamp(normY, -1, 1);
    }

    setParallaxEnabled(enabled) {
      this.parallaxEnabled = Boolean(enabled);
      if (!this.parallaxEnabled) {
        this.pointerX = 0;
        this.pointerY = 0;
      }
    }

    setCrowdEyesVisible(visible) {
      this.amphitheater.showEyes = Boolean(visible);
    }

    setTension(value) {
      this.targetTension = clamp(value, 0, 1);
    }

    triggerLightning(originXNorm) {
      this.background.spawnLightningBolt(originXNorm);
      this.lightningFlash = 1.0;
      this.shakeMag = Math.max(this.shakeMag, 3.5);
      this.nextLightningIn = lerp(12, 4.2, this.targetTension) + Math.random() * 5;
    }

    triggerStrike(intensity = 0.85) {
      const power = clamp(intensity, 0.2, 1.5);
      this.getActiveStage().triggerStrike(power);
      this.shakeMag = Math.max(this.shakeMag, 5.2 * power);

      // Burst sparks from foreground braziers/vents when percussion hits hard
      for (const b of this.getActiveStage().getBrazierPositions()) {
        this.particles.spawnEmberBurst(b.x, b.y - 14 * b.scale, Math.round(7 * power));
      }
    }

    onStageUpdate(fn) {
      this.stageUpdateCallback = typeof fn === 'function' ? fn : null;
    }

    onStageRender(fn) {
      this.stageOverlayCallback = typeof fn === 'function' ? fn : null;
    }

    getStageTransform() {
      return {
        x: Math.round(this.camX * 0.52),
        y: Math.round(this.camY * 0.42),
      };
    }

    screenToStage(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const offset = this.getStageTransform();
      return {
        x: clientX - rect.left - offset.x,
        y: clientY - rect.top - offset.y,
      };
    }

    getStageMetrics() {
      return this.getActiveStage().getStageCenter();
    }

    loop(now) {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      this.elapsed += dt;

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(this._boundLoop);
    }

    update(dt) {
      this.tension = lerp(this.tension, this.targetTension, clamp(dt * 4, 0, 1));

      // Smooth subtle camera parallax (clamped so edges never detach)
      const targetCamX = this.parallaxEnabled ? -this.pointerX * 18 : 0;
      const targetCamY = this.parallaxEnabled ? -this.pointerY * 10 : 0;
      this.camX = lerp(this.camX, targetCamX, clamp(dt * 5.2, 0, 1));
      this.camY = lerp(this.camY, targetCamY, clamp(dt * 5.2, 0, 1));

      // Decay lightning illumination & camera tremor
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.1);
      this.shakeMag = Math.max(0, this.shakeMag - dt * 16);

      // Ambient scheduled thunder-lightning flash (faster at high dread)
      this.nextLightningIn -= dt * (1 + this.tension * 1.15);
      if (this.nextLightningIn <= 0) {
        this.triggerLightning();
      }

      if (this.environment === 'clockwork' && this.foundry) {
        this.foundry.update(dt, this.elapsed, this.tension);
      } else {
        this.background.update(dt, this.elapsed, this.tension);
        this.amphitheater.update(dt, this.elapsed, this.tension);
      }
      const activeStage = this.getActiveStage();
      this.particles.update(
        dt,
        this.elapsed,
        this.tension,
        activeStage.getBrazierPositions(),
        activeStage.getSconcePositions()
      );

      if (this.stageUpdateCallback) {
        this.stageUpdateCallback(dt, activeStage.getStageCenter(), this.elapsed, this.tension);
      }
    }

    render() {
      const ctx = this.ctx;
      const shakeX = this.shakeMag > 0.1 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
      const shakeY = this.shakeMag > 0.1 ? (Math.random() - 0.5) * this.shakeMag * 1.6 : 0;

      ctx.save();
      ctx.translate(shakeX, shakeY);

      const activeStage = this.getActiveStage();

      // 1. Environment Background
      if (this.environment === 'clockwork' && this.foundry) {
        this.foundry.renderBackground(ctx, this.elapsed, this.camX, this.camY, this.tension, this.lightningFlash);
      } else {
        this.background.render(ctx, this.elapsed, this.camX, this.camY, this.tension, this.lightningFlash);
      }

      // 2. Environment Mid Architecture
      activeStage.renderMid(ctx, this.elapsed, this.camX, this.camY, this.tension, this.lightningFlash);

      // 3. Hook for Tachometer & Player entities locked 1:1 to the stage plane
      if (this.stageOverlayCallback) {
        const offset = this.getStageTransform();
        ctx.save();
        ctx.translate(offset.x, offset.y);
        this.stageOverlayCallback(
          ctx,
          activeStage.getStageCenter(),
          this.elapsed,
          this.tension,
          this.lightningFlash
        );
        ctx.restore();
      }

      // 4. Low drifting ground mist across the stage floor
      this.particles.renderStageFog(ctx, this.elapsed, this.camX, this.camY, this.tension, this.lightningFlash);

      // 5. Volumetric moonbeams / dusty spotlight shafts
      this.particles.renderLightShafts(ctx, this.elapsed, this.camX, this.camY, this.tension, this.lightningFlash);

      // 6. Foreground columns/girders & braziers
      activeStage.renderForeground(ctx, this.elapsed, this.camX, this.camY, this.tension);

      // 7. Floating ash motes & glowing ember sparks
      this.particles.renderDustAndEmbers(ctx, this.elapsed, this.camX, this.camY, this.tension);

      // 8. Final atmospheric vignette & subtle tactile grain
      this.particles.renderPostGrade(ctx, this.tension, this.lightningFlash);

      ctx.restore();
    }
  }

  HS.HorrorAmphitheaterScene = HorrorAmphitheaterScene;
})(window);
