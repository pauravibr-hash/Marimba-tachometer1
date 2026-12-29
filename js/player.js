(function (global) {
  'use strict';

  const HS = (global.HorrorStage = global.HorrorStage || {});
  const { clamp, lerp, rgba, mixColor } = HS.utils;

  /**
   * Playable horror percussionist ("The Hollow Marimbist") locked to the
   * amphitheater's raised rosewood stage deck.
   * Supports WASD / Arrow movement, Space / Shift phantom dash,
   * live mouse aiming, Left-Click / Hold alternating mallet strikes,
   * and Right-Click heavy double-mallet cross slam.
   */
  class HollowMarimbist {
    constructor(scene) {
      this.scene = scene;

      // Normalized position on the elliptical stage floor (-1..1 inside deck)
      this.nx = 0;
      this.ny = 0.08;
      this.vx = 0;
      this.vy = 0;

      // Character animation state
      this.facing = 1; // 1 right, -1 left
      this.lean = 0;
      this.walkPhase = 0;
      this.stepAccum = 0;
      this.bob = 0;
      this.coatLagX = 0;
      this.coatLagY = 0;
      this.hatBob = 0;
      this.hatVel = 0;

      // Mouse aim in stage coordinates
      this.hasAim = false;
      this.aimStageX = 640;
      this.aimStageY = 520;
      this.aimAngle = 0;
      this.aimDist = 80;
      this.mouseDown = false;
      this.holdCooldown = 0;

      // Dual-mallet strike animations (0 = rest, >0 = active swing timer)
      this.nextHand = 0; // 0 left, 1 right
      this.arms = [
        { swing: 0, dur: 0.24, angle: -0.6, targetAngle: -0.6, power: 1 },
        { swing: 0, dur: 0.24, angle: 0.6, targetAngle: 0.6, power: 1 },
      ];
      this.slamCooldown = 0;
      this.cadence = 0; // 0..1 rhythmic excitement gauge from consecutive strikes

      // Dash / phantom sidestep state
      this.dashTimer = 0;
      this.dashCooldown = 0;
      this.dashDirX = 0;
      this.dashDirY = 0;
      this.afterimages = [];

      // Local stage-space VFX (dust puffs, impact ripples, spark streaks, smear arcs)
      this.dustPuffs = [];
      this.impactRings = [];
      this.sparks = [];
      this.smears = [];

      // Input state
      this.keys = Object.create(null);

      // Last computed pixel anchor on stage
      this.px = 640;
      this.py = 520;
      this.scale = 1;

      this._onKeyDown = this.handleKeyDown.bind(this);
      this._onKeyUp = this.handleKeyUp.bind(this);
      this._onBlur = this.handleBlur.bind(this);
      this._onPointerMove = this.handlePointerMove.bind(this);
      this._onPointerDown = this.handlePointerDown.bind(this);
      this._onPointerUp = this.handlePointerUp.bind(this);
      this._onContextMenu = (e) => e.preventDefault();

      this.bindEvents();
    }

    bindEvents() {
      const canvas = this.scene.canvas;
      window.addEventListener('keydown', this._onKeyDown);
      window.addEventListener('keyup', this._onKeyUp);
      window.addEventListener('blur', this._onBlur);
      window.addEventListener('pointermove', this._onPointerMove, { passive: true });
      window.addEventListener('pointerup', this._onPointerUp, { passive: true });
      canvas.addEventListener('pointerdown', this._onPointerDown);
      canvas.addEventListener('contextmenu', this._onContextMenu);
    }

    destroy() {
      const canvas = this.scene.canvas;
      window.removeEventListener('keydown', this._onKeyDown);
      window.removeEventListener('keyup', this._onKeyUp);
      window.removeEventListener('blur', this._onBlur);
      window.removeEventListener('pointermove', this._onPointerMove);
      window.removeEventListener('pointerup', this._onPointerUp);
      canvas.removeEventListener('pointerdown', this._onPointerDown);
      canvas.removeEventListener('contextmenu', this._onContextMenu);
    }

    reset() {
      this.nx = 0;
      this.ny = 0.08;
      this.vx = 0;
      this.vy = 0;
      this.dashTimer = 0;
      this.dashCooldown = 0;
      this.cadence = 0;
      this.afterimages.length = 0;
      this.impactRings.length = 0;
      this.sparks.length = 0;
      this.smears.length = 0;
    }

    moveToStation(nx, ny) {
      const dx = nx - this.nx;
      const dy = ny - this.ny;
      const len = Math.hypot(dx, dy) || 1;
      this.dashDirX = dx / len;
      this.dashDirY = dy / len;
      this.dashTimer = 0.18;
      this.facing = dx >= 0 ? 1 : -1;
      this.hatVel -= 3.5;
    }

    getState() {
      return {
        nx: this.nx,
        ny: this.ny,
        x: this.px,
        y: this.py,
        vx: this.vx,
        vy: this.vy,
        cadence: this.cadence,
        dashing: this.dashTimer > 0,
      };
    }

    isInputFocused(target) {
      if (!target) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    }

    handleKeyDown(e) {
      if (this.isInputFocused(e.target)) return;
      const code = e.code;

      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }

      this.keys[code] = true;

      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        this.tryDash();
      } else if (code === 'KeyE') {
        this.performHeavySlam();
      } else if (code === 'KeyR') {
        this.reset();
      }
    }

    handleKeyUp(e) {
      this.keys[e.code] = false;
    }

    handleBlur() {
      this.keys = Object.create(null);
      this.mouseDown = false;
    }

    handlePointerMove(e) {
      const pt = this.scene.screenToStage(e.clientX, e.clientY);
      this.hasAim = true;
      this.aimStageX = pt.x;
      this.aimStageY = pt.y;
    }

    handlePointerDown(e) {
      if (e.target !== this.scene.canvas) return;
      const pt = this.scene.screenToStage(e.clientX, e.clientY);
      this.hasAim = true;
      this.aimStageX = pt.x;
      this.aimStageY = pt.y;

      if (e.button === 2) {
        this.performHeavySlam();
      } else if (e.button === 0) {
        this.mouseDown = true;
        this.performMalletStrike(0.88);
        this.holdCooldown = 0.16;
      }
    }

    handlePointerUp(e) {
      if (e.button === 0) {
        this.mouseDown = false;
      }
    }

    getMoveInput() {
      let ix = 0;
      let iy = 0;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) ix -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) ix += 1;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) iy -= 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) iy += 1;

      const len = Math.hypot(ix, iy);
      if (len > 1) {
        ix /= len;
        iy /= len;
      }
      return { ix, iy };
    }

    tryDash() {
      if (this.dashCooldown > 0 || this.dashTimer > 0) return;
      const { ix, iy } = this.getMoveInput();
      let dx = ix;
      let dy = iy;

      if (Math.hypot(dx, dy) < 0.1) {
        // Dash toward mouse aim direction if stationary
        dx = Math.cos(this.aimAngle);
        dy = Math.sin(this.aimAngle);
      }

      const norm = Math.hypot(dx, dy) || 1;
      this.dashDirX = dx / norm;
      this.dashDirY = dy / norm;
      this.dashTimer = 0.17;
      this.dashCooldown = 0.62;
      this.hatVel -= 4.2;

      // Kick up phantom dust plume on launch
      for (let i = 0; i < 8; i++) {
        this.spawnDust(this.px, this.py, -this.dashDirX * 45, -this.dashDirY * 22, 1.25);
      }
    }

    computeStrikePoint(stage, maxReach) {
      const targetX = this.hasAim ? this.aimStageX : this.px + this.facing * maxReach * 0.65;
      const targetY = this.hasAim ? this.aimStageY : this.py + 8;
      const dx = targetX - this.px;
      const dy = targetY - (this.py - 28 * this.scale);
      const dist = Math.hypot(dx, dy) || 1;
      const clamped = Math.min(dist, maxReach);
      return {
        x: this.px + (dx / dist) * clamped,
        y: clamp(
          this.py - 12 * this.scale + (dy / dist) * clamped * 0.72,
          stage.y - stage.ry * 0.92,
          stage.y + stage.ry * 0.95
        ),
        angle: Math.atan2(dy, dx),
      };
    }

    performMalletStrike(power = 0.85) {
      const stage = this.scene.getStageMetrics();
      const hand = this.nextHand;
      this.nextHand = 1 - this.nextHand;

      const arm = this.arms[hand];
      arm.dur = 0.22;
      arm.swing = arm.dur;
      arm.power = power;

      const hit = this.computeStrikePoint(stage, 128 * this.scale);
      arm.targetAngle = hit.angle;
      this.facing = Math.cos(hit.angle) >= -0.05 ? 1 : -1;
      this.cadence = clamp(this.cadence + 0.18, 0, 1);
      this.hatVel -= 1.8 * power;

      // Sweeping ivory/ember smear arc toward impact point
      this.smears.push({
        ox: this.px + (hand === 0 ? -12 : 12) * this.scale,
        oy: this.py - 46 * this.scale,
        angle: hit.angle,
        radius: Math.min(92 * this.scale, Math.max(46 * this.scale, Math.hypot(hit.x - this.px, hit.y - (this.py - 36 * this.scale)))),
        hand,
        life: 0.18,
        maxLife: 0.18,
        heavy: false,
      });

      this.impactRings.push({
        x: hit.x,
        y: hit.y,
        rx: 10 * this.scale,
        ry: 4.5 * this.scale,
        speed: 145 * this.scale,
        life: 0.42,
        maxLife: 0.42,
        color: this.cadence > 0.65 ? [242, 92, 62] : [236, 178, 92],
      });

      for (let i = 0; i < 10; i++) {
        this.spawnSpark(hit.x, hit.y, power, false);
      }
      for (let i = 0; i < 3; i++) {
        this.spawnDust(hit.x, hit.y, (Math.random() - 0.5) * 28, -Math.random() * 14, 0.8);
      }

      // Gently resonate the entire horror amphitheater (gong sway + sparks + micro-shake)
      this.scene.triggerStrike(0.32 + power * 0.28);
    }

    performHeavySlam() {
      if (this.slamCooldown > 0) return;
      const stage = this.scene.getStageMetrics();
      this.slamCooldown = 0.55;

      const hit = this.computeStrikePoint(stage, 140 * this.scale);
      for (let h = 0; h < 2; h++) {
        const arm = this.arms[h];
        arm.dur = 0.3;
        arm.swing = arm.dur;
        arm.power = 1.4;
        arm.targetAngle = hit.angle;
      }

      this.facing = Math.cos(hit.angle) >= -0.05 ? 1 : -1;
      this.cadence = clamp(this.cadence + 0.42, 0, 1);
      this.hatVel -= 4.8;

      this.smears.push({
        ox: this.px,
        oy: this.py - 46 * this.scale,
        angle: hit.angle,
        radius: 96 * this.scale,
        hand: 0,
        life: 0.24,
        maxLife: 0.24,
        heavy: true,
      });

      this.impactRings.push({
        x: hit.x,
        y: hit.y,
        rx: 18 * this.scale,
        ry: 7.5 * this.scale,
        speed: 260 * this.scale,
        life: 0.58,
        maxLife: 0.58,
        color: [238, 72, 54],
      });

      for (let i = 0; i < 20; i++) {
        this.spawnSpark(hit.x, hit.y, 1.35, true);
      }
      for (let i = 0; i < 7; i++) {
        this.spawnDust(hit.x, hit.y, (Math.random() - 0.5) * 65, -Math.random() * 20, 1.35);
      }

      this.scene.triggerStrike(1.12);
    }

    spawnDust(x, y, vx, vy, scale = 1) {
      if (this.dustPuffs.length > 60) this.dustPuffs.shift();
      this.dustPuffs.push({
        x: x + (Math.random() - 0.5) * 12,
        y: y + (Math.random() - 0.5) * 4,
        vx: vx + (Math.random() - 0.5) * 20,
        vy: vy - 8 - Math.random() * 16,
        r: (4 + Math.random() * 5) * scale,
        life: 0.45 + Math.random() * 0.28,
        maxLife: 0.72,
      });
    }

    spawnSpark(x, y, power, heavy) {
      if (this.sparks.length > 90) this.sparks.shift();
      const ang = -Math.PI * Math.random();
      const spd = (65 + Math.random() * 125) * power;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd * 1.15,
        vy: Math.sin(ang) * spd * 0.85 - 24,
        life: 0.24 + Math.random() * 0.26,
        maxLife: 0.5,
        r: (heavy ? 2.2 : 1.6) + Math.random() * 1.4,
        heavy,
      });
    }

    update(dt, stage, elapsed, tension) {
      // Decay cooldowns & strike cadence
      this.dashCooldown = Math.max(0, this.dashCooldown - dt);
      this.slamCooldown = Math.max(0, this.slamCooldown - dt);
      this.cadence = Math.max(0, this.cadence - dt * 0.22);

      // Continuous rhythmic roll while holding left mouse button
      if (this.mouseDown) {
        this.holdCooldown -= dt;
        if (this.holdCooldown <= 0) {
          this.performMalletStrike(0.72);
          this.holdCooldown = lerp(0.165, 0.105, this.cadence);
        }
      }

      // Compute stage pixel scale & perspective depth scaling
      const baseScale = clamp(Math.min(stage.rx / 430, stage.ry / 104), 0.58, 1.32);
      const depthPerspective = lerp(0.84, 1.14, clamp((this.ny + 0.85) / 1.7, 0, 1));
      this.scale = baseScale * depthPerspective;

      // Keyboard movement physics in normalized elliptical stage coordinates
      const { ix, iy } = this.getMoveInput();
      const accel = 6.8;
      const drag = 8.4;

      if (this.dashTimer > 0) {
        this.dashTimer -= dt;
        this.vx = this.dashDirX * 1.95;
        this.vy = this.dashDirY * 2.15;

        // Drop spectral afterimage silhouette every frame of dash
        this.afterimages.push({
          x: this.px,
          y: this.py,
          scale: this.scale,
          facing: this.facing,
          lean: this.lean,
          life: 0.24,
          maxLife: 0.24,
        });
      } else {
        if (Math.hypot(ix, iy) > 0.01) {
          this.vx += ix * accel * dt;
          this.vy += iy * accel * 1.18 * dt;
          if (!this.hasAim && Math.abs(ix) > 0.05) {
            this.facing = ix > 0 ? 1 : -1;
          }
        }
        const damp = Math.exp(-drag * dt);
        this.vx *= damp;
        this.vy *= damp;
      }

      // Clamp max run speed smoothly
      const maxSpeed = this.dashTimer > 0 ? 2.5 : 0.88;
      const speed = Math.hypot(this.vx, this.vy);
      if (speed > maxSpeed) {
        this.vx = (this.vx / speed) * maxSpeed;
        this.vy = (this.vy / speed) * maxSpeed;
      }

      this.nx += this.vx * dt;
      this.ny += this.vy * dt;

      // Smooth elliptical stage boundary containment so feet never leave the deck
      const boundRx = 0.84;
      const boundRy = 0.79;
      const ellDist = Math.hypot(this.nx / boundRx, this.ny / boundRy);
      if (ellDist > 1) {
        this.nx /= ellDist;
        this.ny /= ellDist;
        // Soft slide along curved rim
        if (this.dashTimer <= 0) {
          this.vx *= 0.65;
          this.vy *= 0.65;
        }
      }

      // Convert normalized stage coords -> actual stage-space pixels
      this.px = stage.x + this.nx * stage.rx;
      this.py = stage.y + this.ny * stage.ry;

      // Walk cycle bob & footstep dust
      const movingFactor = clamp(speed / 0.52, 0, 1);
      if (movingFactor > 0.08 && this.dashTimer <= 0) {
        const freq = lerp(7, 13.5, movingFactor);
        this.walkPhase += dt * freq;
        this.stepAccum += dt * freq;
        if (this.stepAccum >= Math.PI) {
          this.stepAccum -= Math.PI;
          this.spawnDust(this.px, this.py, -this.vx * 18, -8, 0.72);
        }
        this.bob = Math.abs(Math.sin(this.walkPhase)) * 5.2 * movingFactor;
      } else {
        this.bob = lerp(this.bob, Math.sin(elapsed * 2.4) * 1.4, clamp(dt * 8, 0, 1));
      }

      // Secondary motion: coat lag, torso lean, hat spring bounce
      this.lean = lerp(this.lean, clamp(this.vx * 0.28, -0.22, 0.22), clamp(dt * 10, 0, 1));
      this.coatLagX = lerp(this.coatLagX, -this.vx * 26, clamp(dt * 7, 0, 1));
      this.coatLagY = lerp(this.coatLagY, -this.vy * 8, clamp(dt * 7, 0, 1));

      const hatTarget = -movingFactor * 1.6;
      const hatAccel = -75 * (this.hatBob - hatTarget) - 10 * this.hatVel;
      this.hatVel += hatAccel * dt;
      this.hatBob += this.hatVel * dt;

      // Update live mouse aim vector relative to character chest
      if (this.hasAim) {
        const dx = this.aimStageX - this.px;
        const dy = this.aimStageY - (this.py - 46 * this.scale);
        this.aimAngle = Math.atan2(dy, dx);
        this.aimDist = Math.hypot(dx, dy);
        if (Math.abs(dx) > 6) {
          this.facing = dx >= 0 ? 1 : -1;
        }
      }

      // Update arm swing timers
      for (const arm of this.arms) {
        if (arm.swing > 0) {
          arm.swing = Math.max(0, arm.swing - dt);
        }
      }

      // Decay VFX lists
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].life -= dt;
        if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
      }

      for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
        const p = this.dustPuffs[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.dustPuffs.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - 2.6 * dt;
        p.r += 11 * dt;
      }

      for (let i = this.impactRings.length - 1; i >= 0; i--) {
        const r = this.impactRings[i];
        r.life -= dt;
        if (r.life <= 0) {
          this.impactRings.splice(i, 1);
          continue;
        }
        r.rx += r.speed * dt;
        r.ry += r.speed * 0.38 * dt;
      }

      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.life -= dt;
        if (s.life <= 0) {
          this.sparks.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 320 * dt;
      }

      for (let i = this.smears.length - 1; i >= 0; i--) {
        this.smears[i].life -= dt;
        if (this.smears[i].life <= 0) this.smears.splice(i, 1);
      }

      void tension;
    }

    render(ctx, stage, elapsed, tension, lightningFlash) {
      // 1. Subtle diegetic mouse aim reticle + ground tether on the rosewood stage
      this.renderAimReticle(ctx, stage, elapsed, tension);

      // 2. Stage-floor impact shockwave rings
      this.renderImpactRings(ctx);

      // 3. Footstep & slam dust clouds behind feet
      this.renderDust(ctx);

      // 4. Spectral dash afterimages
      this.renderAfterimages(ctx);

      // 5. Player ground shadow & cadence glow ring
      this.renderShadowAndRing(ctx, elapsed, tension);

      // 6. Character body, tattered tailcoat, porcelain mask, crooked hat, dual mallets
      this.renderCharacter(ctx, elapsed, tension, lightningFlash);

      // 7. Mallet swing smear arcs & crisp impact sparks
      this.renderSmearsAndSparks(ctx);
    }

    renderAimReticle(ctx, stage, elapsed, tension) {
      if (!this.hasAim) return;
      const rx = this.aimStageX;
      const ry = this.aimStageY;

      // Only draw bright floor ring near/over the stage deck; fade subtly farther away
      const ell = Math.hypot((rx - stage.x) / (stage.rx * 1.15), (ry - stage.y) / (stage.ry * 1.35));
      const vis = clamp(1.3 - ell * 0.55, 0.16, 0.72);
      const col = mixColor([204, 158, 86], [238, 78, 56], Math.max(this.cadence * 0.7, tension * 0.45));

      ctx.save();
      // Subtle dotted directional arc from feet toward cursor
      if (this.aimDist > 42 * this.scale) {
        ctx.setLineDash([4, 7]);
        ctx.lineDashOffset = -elapsed * 22;
        ctx.strokeStyle = rgba(col[0], col[1], col[2], vis * 0.34);
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(this.px, this.py - 8 * this.scale);
        ctx.lineTo(rx, ry);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Flattened elliptical brass reticle ring matching stage perspective
      const pulse = 1 + Math.sin(elapsed * 5.2) * 0.08 + (this.mouseDown ? 0.14 : 0);
      const ringR = 16 * this.scale * pulse;
      ctx.strokeStyle = rgba(col[0], col[1], col[2], vis);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(rx, ry, ringR, ringR * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Cardinal crosshair ticks
      ctx.beginPath();
      ctx.moveTo(rx - ringR * 1.35, ry);
      ctx.lineTo(rx - ringR * 0.65, ry);
      ctx.moveTo(rx + ringR * 0.65, ry);
      ctx.lineTo(rx + ringR * 1.35, ry);
      ctx.moveTo(rx, ry - ringR * 0.68);
      ctx.lineTo(rx, ry - ringR * 0.25);
      ctx.moveTo(rx, ry + ringR * 0.25);
      ctx.lineTo(rx, ry + ringR * 0.68);
      ctx.stroke();

      // Tiny glowing center pip
      ctx.fillStyle = rgba(255, 224, 168, vis * 0.9);
      ctx.beginPath();
      ctx.arc(rx, ry, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    renderImpactRings(ctx) {
      for (const r of this.impactRings) {
        const t = clamp(r.life / r.maxLife, 0, 1);
        ctx.save();
        ctx.strokeStyle = rgba(r.color[0], r.color[1], r.color[2], t * 0.78);
        ctx.lineWidth = 1.2 + t * 2.8;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, r.rx, r.ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    renderDust(ctx) {
      for (const p of this.dustPuffs) {
        const t = clamp(p.life / p.maxLife, 0, 1);
        ctx.fillStyle = rgba(152, 118, 108, t * 0.28);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    renderAfterimages(ctx) {
      for (const a of this.afterimages) {
        const t = clamp(a.life / a.maxLife, 0, 1);
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.scale(a.scale, a.scale);
        ctx.rotate(a.lean * 0.8);
        ctx.fillStyle = rgba(168, 36, 48, t * 0.34);
        ctx.beginPath();
        ctx.ellipse(0, -44, 17, 36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rgba(232, 206, 178, t * 0.24);
        ctx.beginPath();
        ctx.arc(a.facing * 2, -74, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    renderShadowAndRing(ctx, elapsed, tension) {
      const s = this.scale;
      const shadowStretch = 1 - clamp(this.bob / 24, 0, 0.25);

      // Soft dark grounding ellipse beneath boots
      ctx.save();
      ctx.fillStyle = 'rgba(4, 2, 6, 0.68)';
      ctx.beginPath();
      ctx.ellipse(this.px, this.py + 2 * s, 26 * s * shadowStretch, 9.5 * s * shadowStretch, 0, 0, Math.PI * 2);
      ctx.fill();

      // Diegetic cadence / dash-ready brass halo on stage floor
      const activeAlpha = 0.22 + this.cadence * 0.5 + (this.dashCooldown > 0 ? 0.15 : 0);
      const col = mixColor([184, 138, 72], [238, 74, 54], Math.max(this.cadence * 0.85, tension * 0.35));
      ctx.strokeStyle = rgba(col[0], col[1], col[2], activeAlpha);
      ctx.lineWidth = 1.6;

      const dashFrac = this.dashCooldown > 0 ? 1 - clamp(this.dashCooldown / 0.62, 0, 1) : 1;
      ctx.beginPath();
      ctx.ellipse(
        this.px,
        this.py + 1.5 * s,
        32 * s,
        11.5 * s,
        0,
        -Math.PI * 0.5 + elapsed * (0.45 + this.cadence * 2.2),
        -Math.PI * 0.5 + elapsed * (0.45 + this.cadence * 2.2) + Math.PI * 2 * dashFrac
      );
      ctx.stroke();
      ctx.restore();
    }

    renderCharacter(ctx, elapsed, tension, flash) {
      const s = this.scale;
      const speed = Math.hypot(this.vx, this.vy);
      const isMoving = speed > 0.08 && this.dashTimer <= 0;
      const stride = isMoving ? Math.sin(this.walkPhase) : 0;
      const wind = Math.sin(elapsed * (2.6 + tension * 2.1)) * (4 + tension * 6);
      const glowTint = mixColor([255, 194, 98], [255, 68, 52], Math.max(tension * 0.6, this.cadence * 0.65));

      ctx.save();
      ctx.translate(this.px, this.py);
      ctx.scale(s, s);

      // 1. Boots & articulated dark legs (stay planted below body bob)
      const leftFootX = -8 + stride * 9;
      const rightFootX = 8 - stride * 9;
      const leftFootY = stride > 0 ? -stride * 5 : 0;
      const rightFootY = stride < 0 ? stride * 5 : 0;

      ctx.strokeStyle = '#0d090f';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, -24 - this.bob);
      ctx.lineTo(leftFootX, -3 + leftFootY);
      ctx.moveTo(6, -24 - this.bob);
      ctx.lineTo(rightFootX, -3 + rightFootY);
      ctx.stroke();

      // Pointed gothic boots with slight brass heel highlight
      ctx.fillStyle = '#0a070c';
      ctx.beginPath();
      ctx.ellipse(leftFootX + this.facing * 3, leftFootY, 7.5, 3.8, 0, 0, Math.PI * 2);
      ctx.ellipse(rightFootX + this.facing * 3, rightFootY, 7.5, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Apply torso lean & vertical bounce for upper body
      ctx.save();
      ctx.translate(0, -this.bob);
      ctx.rotate(this.lean);

      // 2. Trailing tattered crimson-lined coattails (behind torso)
      const tailX = this.coatLagX * 0.52 + wind * 0.7;
      const tailY = this.coatLagY * 0.2;
      const tailGrad = ctx.createLinearGradient(0, -48, tailX, -4);
      tailGrad.addColorStop(0, '#1e1018');
      tailGrad.addColorStop(0.55, '#46101b');
      tailGrad.addColorStop(1, '#12060b');
      ctx.fillStyle = tailGrad;

      ctx.beginPath();
      ctx.moveTo(-12, -46);
      ctx.quadraticCurveTo(-18 + tailX * 0.45, -24, -22 + tailX, -6 + tailY);
      ctx.lineTo(-9 + tailX * 0.75, -13 + tailY);
      ctx.lineTo(-2 + tailX * 0.55, -2 + tailY);
      ctx.lineTo(5 + tailX * 0.65, -12 + tailY);
      ctx.lineTo(14 + tailX * 0.85, -4 + tailY);
      ctx.quadraticCurveTo(16 + tailX * 0.3, -24, 12, -46);
      ctx.closePath();
      ctx.fill();

      // Tattered crimson scarf fluttering from neck
      ctx.save();
      ctx.strokeStyle = '#8e1c2b';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-this.facing * 3, -59);
      ctx.quadraticCurveTo(
        -this.facing * 14 + tailX * 0.6,
        -52 + Math.sin(elapsed * 5.2) * 3,
        -this.facing * 24 + tailX * 1.15,
        -42 + Math.cos(elapsed * 4.4) * 5
      );
      ctx.stroke();
      ctx.restore();

      // 3. Back arm (drawn behind torso depending on facing)
      const backArmIdx = this.facing >= 0 ? 0 : 1;
      const frontArmIdx = 1 - backArmIdx;
      this.renderMalletArm(ctx, backArmIdx, glowTint, elapsed, flash);

      // 4. Structured Victorian Ossuary Tailcoat Torso
      const bodyGrad = ctx.createLinearGradient(-15, -62, 15, -22);
      bodyGrad.addColorStop(0, '#0c080f');
      bodyGrad.addColorStop(0.35, '#251924');
      bodyGrad.addColorStop(0.8, '#170f18');
      bodyGrad.addColorStop(1, '#08050a');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(-15, -59);
      ctx.lineTo(15, -59);
      ctx.lineTo(10, -24);
      ctx.lineTo(-10, -24);
      ctx.closePath();
      ctx.fill();

      // Moonlight / lightning rim edge along shoulders
      ctx.strokeStyle = rgba(216, 178, 162, 0.28 + flash * 0.48);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-15, -58);
      ctx.lineTo(0, -61);
      ctx.lineTo(15, -58);
      ctx.stroke();

      // Upturned jagged gothic collar
      ctx.fillStyle = '#1b111a';
      ctx.beginPath();
      ctx.moveTo(-13, -58);
      ctx.lineTo(-17, -69);
      ctx.lineTo(-6, -63);
      ctx.moveTo(13, -58);
      ctx.lineTo(17, -69);
      ctx.lineTo(6, -63);
      ctx.fill();

      // Crimson satin lapels & double row of brass buttons
      ctx.strokeStyle = '#7e1826';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-6, -59);
      ctx.lineTo(0, -40);
      ctx.lineTo(6, -59);
      ctx.stroke();

      ctx.fillStyle = '#c89b52';
      for (const by of [-48, -40, -32]) {
        ctx.beginPath();
        ctx.arc(-4.5, by, 1.5, 0, Math.PI * 2);
        ctx.arc(4.5, by, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Narrow tarnished brass belt buckle
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(-10.5, -28, 21, 3.6);
      ctx.fillStyle = '#c49650';
      ctx.fillRect(-3.2, -29, 6.4, 5.2);

      // 5. Fractured Porcelain / Bone Mask Head (tracks cursor slightly!)
      const lookX = this.hasAim ? clamp(Math.cos(this.aimAngle) * 3.8, -3.8, 3.8) : this.facing * 2.2;
      const lookY = this.hasAim ? clamp(Math.sin(this.aimAngle) * 2.2, -2.5, 2.2) : 0;

      ctx.save();
      ctx.translate(0, -72 + this.hatBob * 0.35);

      // Pale bone mask contour
      const maskGrad = ctx.createRadialGradient(-3 + lookX * 0.4, -3, 2, 0, 0, 14);
      maskGrad.addColorStop(0, '#f4ead8');
      maskGrad.addColorStop(0.62, '#c8b6a2');
      maskGrad.addColorStop(1, '#5d4a44');
      ctx.fillStyle = maskGrad;
      ctx.beginPath();
      ctx.moveTo(-10.5, -6);
      ctx.quadraticCurveTo(-11.5, 6, 0, 12.5);
      ctx.quadraticCurveTo(11.5, 6, 10.5, -6);
      ctx.quadraticCurveTo(0, -13, -10.5, -6);
      ctx.closePath();
      ctx.fill();

      // Eerie hairline fracture crack across left cheek
      ctx.strokeStyle = 'rgba(42, 22, 26, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-5.5, -8.5);
      ctx.lineTo(-4, -3);
      ctx.lineTo(-6.2, 2.5);
      ctx.lineTo(-4.8, 7.5);
      ctx.stroke();

      // Hollow dark sockets + glowing ember/amber pupils tracking cursor
      const eyeLX = -3.8 + lookX * 0.55;
      const eyeRX = 3.8 + lookX * 0.55;
      const eyeY = -1.2 + lookY * 0.55;
      ctx.fillStyle = '#0e070b';
      ctx.beginPath();
      ctx.ellipse(eyeLX, eyeY, 2.7, 3.3, -0.14, 0, Math.PI * 2);
      ctx.ellipse(eyeRX, eyeY, 2.7, 3.3, 0.14, 0, Math.PI * 2);
      ctx.fill();

      // Expressive pinhole fire glow inside sockets
      const eyeGlow = ctx.createRadialGradient(eyeLX, eyeY, 0.5, eyeLX, eyeY, 7);
      eyeGlow.addColorStop(0, rgba(glowTint[0], glowTint[1], glowTint[2], 0.85));
      eyeGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = eyeGlow;
      ctx.beginPath();
      ctx.arc(eyeLX, eyeY, 7, 0, Math.PI * 2);
      ctx.arc(eyeRX, eyeY, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff0cc';
      ctx.beginPath();
      ctx.arc(eyeLX + lookX * 0.18, eyeY + lookY * 0.18, 1.35, 0, Math.PI * 2);
      ctx.arc(eyeRX + lookX * 0.18, eyeY + lookY * 0.18, 1.35, 0, Math.PI * 2);
      ctx.fill();

      // Carved tiny marionette stitch smile
      ctx.strokeStyle = 'rgba(28, 14, 18, 0.72)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(lookX * 0.35, 3.5, 4.2, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();

      // 6. Crooked Tall Conductor's Hat with Brass Tuning-Fork Band
      ctx.save();
      ctx.translate(0, -8.5 + this.hatBob * 0.7);
      ctx.rotate(-this.facing * 0.08 + this.lean * 0.35);

      // Hat crown (slightly flared top)
      ctx.fillStyle = '#0d0910';
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(-14.5, -26);
      ctx.quadraticCurveTo(0, -29.5, 14.5, -26);
      ctx.lineTo(11, 0);
      ctx.closePath();
      ctx.fill();

      // Moonlit edge catch on hat crown
      ctx.strokeStyle = rgba(204, 152, 138, 0.25 + flash * 0.45);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-14.5, -26);
      ctx.quadraticCurveTo(0, -29.5, 14.5, -26);
      ctx.stroke();

      // Crimson-and-brass hatband
      ctx.fillStyle = '#7c1824';
      ctx.fillRect(-11.4, -6.5, 22.8, 4.8);
      ctx.strokeStyle = '#c89b52';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-11.4, -1.7);
      ctx.lineTo(11.4, -1.7);
      ctx.stroke();

      // Swept wide gothic hat brim
      ctx.fillStyle = '#08050b';
      ctx.beginPath();
      ctx.ellipse(0, 0.5, 23, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(196, 154, 128, 0.24);
      ctx.lineWidth = 1;
      ctx.stroke();

      // Brass tuning-fork crest pin on hat front
      ctx.strokeStyle = '#d4a65a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(this.facing * 4, -7.5);
      ctx.lineTo(this.facing * 4, -14.5);
      ctx.moveTo(this.facing * 2, -14.5);
      ctx.lineTo(this.facing * 2, -20.5);
      ctx.moveTo(this.facing * 6, -14.5);
      ctx.lineTo(this.facing * 6, -20.5);
      ctx.moveTo(this.facing * 2, -14.5);
      ctx.lineTo(this.facing * 6, -14.5);
      ctx.stroke();

      ctx.restore(); // hat
      ctx.restore(); // head

      // 7. Front aiming mallet arm (drawn cleanly over torso)
      this.renderMalletArm(ctx, frontArmIdx, glowTint, elapsed, flash);

      ctx.restore(); // torso lean/bob
      ctx.restore(); // player root transform
    }

    renderMalletArm(ctx, handIdx, glowTint, elapsed, flash) {
      const arm = this.arms[handIdx];
      const side = handIdx === 0 ? -1 : 1;
      const shoulderX = side * 12.5;
      const shoulderY = -54;

      // Idle aiming pose tracks cursor gently; active swing whips back then snaps down
      const idleBase = this.hasAim
        ? this.aimAngle + side * 0.26
        : (this.facing >= 0 ? 0.22 : Math.PI - 0.22) + side * 0.28;

      let poseAngle = idleBase + Math.sin(elapsed * 2.8 + handIdx * 1.4) * 0.08;
      if (arm.swing > 0) {
        const progress = 1 - arm.swing / arm.dur; // 0 -> 1
        if (progress < 0.24) {
          // Snappy anticipation cock-back
          const k = progress / 0.24;
          poseAngle = lerp(idleBase, arm.targetAngle - this.facing * 1.35, k);
        } else {
          // Fast whip strike downward through aim angle & rebound
          const k = (progress - 0.24) / 0.76;
          const snap = 1 - Math.pow(1 - k, 3);
          poseAngle = lerp(arm.targetAngle - this.facing * 1.35, arm.targetAngle + this.facing * 0.14, snap);
        }
      }

      const armLen = 22;
      const handX = shoulderX + Math.cos(poseAngle) * armLen;
      const handY = shoulderY + Math.sin(poseAngle) * armLen;

      // Tailcoat sleeve
      ctx.save();
      ctx.strokeStyle = '#18101a';
      ctx.lineWidth = 7.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(shoulderX, shoulderY);
      ctx.lineTo(handX, handY);
      ctx.stroke();

      // Sleeve edge highlight
      ctx.strokeStyle = rgba(212, 162, 148, 0.22 + flash * 0.3);
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Pale gloved hand
      ctx.fillStyle = '#ddd0bc';
      ctx.beginPath();
      ctx.arc(handX, handY, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // Rosewood & bone marimba mallet extending from hand
      const malletAngle = poseAngle + (arm.swing > 0 ? 0.12 * this.facing : -0.18 * this.facing);
      const malletLen = 30;
      const tipX = handX + Math.cos(malletAngle) * malletLen;
      const tipY = handY + Math.sin(malletAngle) * malletLen;

      ctx.strokeStyle = '#7c4c2f';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(handX - Math.cos(malletAngle) * 5, handY - Math.sin(malletAngle) * 5);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      // Glowing yarn mallet head (brightens with cadence & strikes)
      const heat = clamp(0.45 + this.cadence * 0.55 + (arm.swing > 0 ? 0.4 : 0), 0, 1);
      const halo = ctx.createRadialGradient(tipX, tipY, 1, tipX, tipY, 12 + heat * 6);
      halo.addColorStop(0, rgba(glowTint[0], glowTint[1], glowTint[2], 0.5 * heat));
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 12 + heat * 6, 0, Math.PI * 2);
      ctx.fill();

      const headCol = mixColor([184, 34, 48], [255, 198, 112], heat * 0.55);
      ctx.fillStyle = rgba(headCol[0], headCol[1], headCol[2], 1);
      ctx.beginPath();
      ctx.ellipse(tipX, tipY, 6.2, 5.2, malletAngle, 0, Math.PI * 2);
      ctx.fill();

      // Bone-white yarn highlight core
      ctx.fillStyle = 'rgba(255, 240, 212, 0.72)';
      ctx.beginPath();
      ctx.arc(tipX - 1.2, tipY - 1.2, 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    renderSmearsAndSparks(ctx) {
      // Sweeping mallet motion smear arcs
      for (const sm of this.smears) {
        const t = clamp(sm.life / sm.maxLife, 0, 1);
        ctx.save();
        ctx.translate(sm.ox, sm.oy);
        ctx.strokeStyle = sm.heavy
          ? rgba(238, 72, 54, t * 0.75)
          : rgba(255, 216, 146, t * 0.65);
        ctx.lineWidth = (sm.heavy ? 9 : 5) * t;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, sm.radius, sm.angle - 0.58, sm.angle + 0.58);
        ctx.stroke();
        ctx.restore();
      }

      // Additive glowing impact sparks
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const sp of this.sparks) {
        const t = clamp(sp.life / sp.maxLife, 0, 1);
        const col = sp.heavy ? [255, 92, 52] : [255, 212, 118];
        ctx.fillStyle = rgba(col[0], col[1], col[2], t * 0.9);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * (0.6 + t * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  HS.HollowMarimbist = HollowMarimbist;
})(window);
