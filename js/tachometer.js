(function (global) {
  'use strict';

  const HS = (global.HorrorStage = global.HorrorStage || {});
  const { clamp, lerp, rgba, mixColor } = HS.utils;

  /**
   * Two connected brass-and-bone tachometer nodes mounted on the rosewood stage
   * deck, complete with damped needles, numeric RPM speed indicators,
   * an animated energy conduit linking them, and adjustable coupling/decay.
   */
  class TachometerNetwork {
    constructor(scene) {
      this.scene = scene;

      this.maxRpm = 1200;
      this.coupling = 0.65; // 0..1 how strongly Node A & Node B transfer speed
      this.decayRate = 0.14; // 0..0.6 RPM bleed per second when not driven
      this.warningRpm = 750;
      this.redlineRpm = 900;
      this.ebbStrength = 0.55; // 0..1 strength of ebb currents
      this.ebbCurrent = 0; // -1..+1 current direction & intensity
      this.direction = 1; // +1 CW, -1 CCW
      this.floodTimer = 0; // >0 when a flood current surge is active
      this.floodDuration = 3.5;
      this.tideWarning = 0; // 0..1 pre-reversal warning intensity
      this.nextDirection = 1;
      this.interferenceLevel = 0; // 0..1 irregular interference affecting control timing
      this.pressure = 0; // 0..1 increasing pressure over time
      this.onTideWarningCallback = null;
      this._warningFiredForDir = null;
      this.syncDread = true;

      this.nodes = [
        {
          id: 'A',
          label: 'NODE A · DRIVE',
          nx: -0.44,
          ny: -0.14,
          rpm: 320,
          targetRpm: 320,
          needleRpm: 320,
          needleVel: 0,
          flash: 0,
          px: 0,
          py: 0,
          r: 42,
          angle: 0,
          angularVel: 0,
        },
        {
          id: 'B',
          label: 'NODE B · RESONANCE',
          nx: 0.44,
          ny: -0.14,
          rpm: 280,
          targetRpm: 280,
          needleRpm: 280,
          needleVel: 0,
          flash: 0,
          px: 0,
          py: 0,
          r: 42,
          angle: 0.4,
          angularVel: 0,
        },
        {
          id: 'C',
          label: 'NODE C · HARMONIC',
          nx: -0.22,
          ny: -0.46,
          rpm: 300,
          targetRpm: 300,
          needleRpm: 300,
          needleVel: 0,
          flash: 0,
          px: 0,
          py: 0,
          r: 34,
          angle: 0.8,
          angularVel: 0,
        },
        {
          id: 'D',
          label: 'NODE D · AUXILIARY',
          nx: 0.22,
          ny: -0.46,
          rpm: 290,
          targetRpm: 290,
          needleRpm: 290,
          needleVel: 0,
          flash: 0,
          px: 0,
          py: 0,
          r: 34,
          angle: 1.2,
          angularVel: 0,
        },
        {
          id: 'E',
          label: 'NODE E · SUB-BASS',
          nx: -0.62,
          ny: -0.34,
          rpm: 210,
          targetRpm: 210,
          needleRpm: 210,
          needleVel: 0,
          flash: 0,
          px: 0,
          py: 0,
          r: 28,
          angle: 0.3,
          angularVel: 0,
        },
        {
          id: 'F',
          label: 'NODE F · TREBLE',
          nx: 0.62,
          ny: -0.34,
          rpm: 410,
          targetRpm: 410,
          needleRpm: 410,
          needleVel: 0,
          flash: 0,
          px: 0,
          py: 0,
          r: 28,
          angle: 1.7,
          angularVel: 0,
        },
      ];
      this.links = [
        [0, 1],
        [0, 2],
        [1, 3],
        [2, 3],
        [0, 4],
        [2, 4],
        [1, 5],
        [3, 5],
      ];

      this.pulses = [];
      this.pulseSpawnAccum = 0;
    }

    setNodeTargetRpm(index, rpm) {
      const node = this.nodes[index];
      if (!node) return;
      node.targetRpm = clamp(rpm, 0, this.maxRpm);
      node.rpm = node.targetRpm;
    }

    setCoupling(value) {
      this.coupling = clamp(value, 0, 1);
    }

    setDecayRate(value) {
      this.decayRate = clamp(value, 0, 0.6);
    }

    onTideWarning(fn) {
      this.onTideWarningCallback = typeof fn === 'function' ? fn : null;
    }

    setEbbStrength(value) {
      this.ebbStrength = clamp(value, 0, 1);
    }

    setInterferenceLevel(value) {
      this.interferenceLevel = clamp(value, 0, 1);
    }

    setPressure(value) {
      this.pressure = clamp(value, 0, 1);
    }

    setOperatingLimits(warningRpm, redlineRpm = 900) {
      this.warningRpm = clamp(warningRpm, 0, this.maxRpm);
      this.redlineRpm = clamp(redlineRpm, this.warningRpm, this.maxRpm);
    }

    triggerFlood(duration = 3.5) {
      this.floodDuration = Math.max(0.5, duration);
      this.floodTimer = this.floodDuration;
      this.direction = -this.direction;
      this.pulses.push({ from: 0, t: 0, speed: 2.1, power: 1.35 });
      this.pulses.push({ from: 1, t: 0, speed: 2.1, power: 1.35 });
    }

    setSyncDread(enabled) {
      this.syncDread = Boolean(enabled);
    }

    getState() {
      return {
        nodeA: Math.round(this.nodes[0].rpm),
        nodeB: Math.round(this.nodes[1].rpm),
        coupling: this.coupling,
        decayRate: this.decayRate,
        ebbStrength: this.ebbStrength,
        ebbCurrent: this.ebbCurrent,
        direction: this.direction,
        floodActive: this.floodTimer > 0,
        tideWarning: this.tideWarning,
        nextDirection: this.nextDirection,
        combinedNorm: this.getCombinedNorm(),
      };
    }

    getCombinedNorm() {
      return clamp((this.nodes[0].rpm + this.nodes[1].rpm) / (2 * this.maxRpm), 0, 1);
    }

    /**
     * Applies an RPM impulse to the nearest node when the player strikes on stage.
     */
    applyStrikeImpulse(stageX, stageY, power = 0.85) {
      let nearestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < this.nodes.length; i++) {
        const d = Math.hypot(stageX - this.nodes[i].px, stageY - this.nodes[i].py);
        if (d < bestDist) {
          bestDist = d;
          nearestIdx = i;
        }
      }

      const proximity = clamp(1.25 - bestDist / 260, 0.35, 1.25);
      const boost = 165 * power * proximity;
      const node = this.nodes[nearestIdx];
      node.rpm = clamp(node.rpm + boost, 0, this.maxRpm);
      node.targetRpm = node.rpm;
      node.flash = Math.min(1, node.flash + 0.75 * power);

      // Spawn a visible conduit energy pulse from the struck node to its partner
      this.pulses.push({
        from: nearestIdx,
        t: 0,
        speed: 1.4 + this.coupling * 1.1,
        power: clamp(power, 0.4, 1.4),
      });
    }

    surgeBoth(rpm = 1080) {
      for (const n of this.nodes) {
        n.rpm = clamp(rpm, 0, this.maxRpm);
        n.targetRpm = n.rpm;
        n.flash = 1;
      }
      this.pulses.push({ from: 0, t: 0, speed: 1.8, power: 1.2 });
      this.pulses.push({ from: 1, t: 0, speed: 1.8, power: 1.2 });
    }

    update(dt, stage, elapsed = 0) {
      const a = this.nodes[0];
      const b = this.nodes[1];
      const currentResponse = 1 - this.interferenceLevel * 0.65;
      const acousticRipple = Math.sin(elapsed * 17) * this.interferenceLevel * 0.08;

      // Update ebb / flood currents influencing direction and flywheel behaviour
      if (this.floodTimer > 0) {
        this.floodTimer = Math.max(0, this.floodTimer - dt);
        const floodWave = Math.sin(elapsed * 9.5) * 0.25 + 0.75;
        // Flood current reverses normal ebb direction and surges flywheel RPM with turbulence
        const ebbDir = this.ebbStrength > 0.01
          ? ((Math.sin(elapsed * 0.45) * 0.7 + Math.sin(elapsed * 0.19) * 0.3) >= -0.05 ? 1 : -1)
          : 1;
        this.direction = -ebbDir;
        this.ebbCurrent = this.direction * floodWave * currentResponse + acousticRipple;

        const floodTorque = 195 * floodWave * currentResponse * dt;
        for (let i = 0; i < this.nodes.length; i++) {
          const node = this.nodes[i];
          const networkFactor = 0.72 + (i % 3) * 0.14;
          node.rpm = clamp(node.rpm + floodTorque * networkFactor, 0, this.maxRpm);
        }
      } else if (this.ebbStrength > 0.01) {
        const wave = Math.sin(elapsed * 0.45) * 0.7 + Math.sin(elapsed * 0.19) * 0.3;
        this.ebbCurrent = clamp(wave * this.ebbStrength * currentResponse + acousticRipple, -1, 1);
        this.direction = this.ebbCurrent >= -0.05 ? 1 : -1;

        // Ebb current pushes/pulls flywheel RPM (amplified by rising pressure)
        const ebbForce = this.ebbCurrent * (110 + this.pressure * 75) * dt;
        for (let i = 0; i < this.nodes.length; i++) {
          const node = this.nodes[i];
          const networkFactor = 0.72 + (i % 3) * 0.14;
          node.rpm = clamp(node.rpm + ebbForce * networkFactor, 0, this.maxRpm);
        }

        // Look ahead 1.8s to warn before tide reversal
        const futureWave = Math.sin((elapsed + 1.8) * 0.45) * 0.7 + Math.sin((elapsed + 1.8) * 0.19) * 0.3;
        const futureDir = (futureWave * this.ebbStrength) >= -0.05 ? 1 : -1;
        if (futureDir !== this.direction) {
          this.tideWarning = clamp(this.tideWarning + dt * 2.5, 0, 1);
          this.nextDirection = futureDir;
          if (this._warningFiredForDir !== futureDir) {
            this._warningFiredForDir = futureDir;
            if (this.onTideWarningCallback) this.onTideWarningCallback(futureDir);
          }
        } else {
          this.tideWarning = Math.max(0, this.tideWarning - dt * 3);
          this._warningFiredForDir = null;
        }
      } else {
        this.ebbCurrent = 0;
        this.direction = 1;
        this.tideWarning = 0;
      }

      // Update pixel positions locked to stage metrics
      const baseR = clamp(Math.min(stage.rx * 0.115, stage.ry * 0.44), 28, 54);
      for (const n of this.nodes) {
        n.px = stage.x + n.nx * stage.rx;
        n.py = stage.y + n.ny * stage.ry;
        n.r = baseR;
        n.flash = Math.max(0, n.flash - dt * 2.2);
      }

      // Coupling: all connected node pairs exchange speed proportional to difference * coupling
      if (this.coupling > 0.001) {
        for (const [i, j] of this.links) {
          const n1 = this.nodes[i];
          const n2 = this.nodes[j];
          const diff = n1.rpm - n2.rpm;
          const transfer = diff * this.coupling * 1.8 * dt;
          n1.rpm = clamp(n1.rpm - transfer, 0, this.maxRpm);
          n2.rpm = clamp(n2.rpm + transfer, 0, this.maxRpm);
        }
      }

      // Natural decay / drag (amplified by rising pressure)
      if (this.decayRate > 0.001) {
        const keep = Math.exp(-this.decayRate * (1 + this.pressure * 0.8) * dt);
        for (const n of this.nodes) {
          n.rpm *= keep;
        }
      }

      // Damped spring physics for each needle + flywheel rotation (slowed/jittered by interference)
      const responseScale = 1 - this.interferenceLevel * 0.45;
      for (const n of this.nodes) {
        const accel = (110 * responseScale) * (n.rpm - n.needleRpm) - 14 * n.needleVel;
        n.needleVel += accel * dt;
        n.needleRpm = clamp(n.needleRpm + n.needleVel * dt, 0, this.maxRpm * 1.05);

        // True angular velocity in rad/s: (RPM * 2π) / 60, signed by ebb direction
        n.angularVel = this.direction * ((n.rpm * Math.PI * 2) / 60);
        // Visual rotation scaled slightly so spokes remain readable at high RPM
        n.angle = (n.angle + n.angularVel * 0.22 * dt) % (Math.PI * 2);
      }

      // Ambient conduit pulses proportional to combined speed
      const combined = this.getCombinedNorm();
      this.pulseSpawnAccum += dt * (0.4 + combined * 3.2) * (0.3 + this.coupling * 0.7);
      if (this.pulseSpawnAccum >= 1) {
        this.pulseSpawnAccum -= 1;
        if (this.pulses.length < 12) {
          this.pulses.push({
            from: a.rpm >= b.rpm ? 0 : 1,
            t: 0,
            speed: 0.75 + combined * 1.4,
            power: 0.45 + combined * 0.55,
          });
        }
      }

      for (let i = this.pulses.length - 1; i >= 0; i--) {
        const p = this.pulses[i];
        p.t += p.speed * dt;
        if (p.t >= 1) {
          this.pulses.splice(i, 1);
        }
      }

      if (this.syncDread) {
        this.scene.setTension(combined);
      }
    }

    render(ctx, stage, elapsed, tension, lightningFlash) {
      this.renderConduit(ctx, stage, elapsed, tension);
      for (const n of this.nodes) {
        this.renderNode(ctx, n, elapsed, tension, lightningFlash);
      }
    }

    renderConduit(ctx, stage, elapsed, tension) {
      const a = this.nodes[0];
      const b = this.nodes[1];
      const cx = stage.x;
      const cy = stage.y - stage.ry * 0.08 + stage.ry * 0.22;
      const combined = this.getCombinedNorm();
      const col = mixColor([168, 128, 68], [236, 74, 54], Math.max(combined * 0.85, tension * 0.5));

      ctx.save();

      // Dark iron conduit pipes linking all connected tachometer nodes
      ctx.strokeStyle = '#120a0f';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      for (const [i, j] of this.links) {
        const n1 = this.nodes[i];
        const n2 = this.nodes[j];
        ctx.beginPath();
        ctx.moveTo(n1.px, n1.py);
        ctx.quadraticCurveTo((n1.px + n2.px) * 0.5, (n1.py + n2.py) * 0.5 + 14, n2.px, n2.py);
        ctx.stroke();

        ctx.strokeStyle = rgba(col[0], col[1], col[2], 0.3 + this.coupling * 0.32);
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.strokeStyle = '#120a0f';
        ctx.lineWidth = 6;
      }

      // Animated dashed energy flow along the conduit (reverses with ebb direction)
      if (this.coupling > 0.02) {
        ctx.setLineDash([6, 12]);
        ctx.lineDashOffset = -elapsed * (28 + combined * 120) * this.direction;
        ctx.strokeStyle = rgba(255, 212, 136, 0.28 + combined * 0.45);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Pre-reversal visual warning pulse & banner above conduit
      if (this.tideWarning > 0.05 && this.floodTimer <= 0) {
        const pulse = 0.55 + 0.45 * Math.sin(elapsed * 14);
        const warnAlpha = this.tideWarning * pulse;
        ctx.strokeStyle = rgba(255, 198, 78, warnAlpha * 0.85);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 16 + pulse * 8, 0, Math.PI * 2);
        ctx.stroke();

        const nextTag = this.nextDirection >= 0 ? 'CW' : 'CCW';
        ctx.fillStyle = rgba(255, 212, 112, clamp(warnAlpha + 0.25, 0, 1));
        ctx.font = '700 9.5px "Courier New", Courier, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`⚠ TIDE REVERSAL → ${nextTag}`, cx, cy - 24);
      }

      // Ebb / Flood current indicator label above conduit midpoint
      if (this.floodTimer > 0) {
        const dirLabel = this.direction >= 0 ? 'FLOOD → CW' : 'FLOOD ← CCW';
        ctx.fillStyle = '#6ce8ff';
        ctx.font = '700 9.5px "Courier New", Courier, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${dirLabel} · SURGE (${this.floodTimer.toFixed(1)}s)`, cx, cy - 10);
      } else if (this.ebbStrength > 0.01) {
        const dirLabel = this.direction >= 0 ? 'EBB → CW' : 'EBB ← CCW';
        ctx.fillStyle = this.direction >= 0 ? 'rgba(136, 216, 198, 0.78)' : 'rgba(232, 148, 112, 0.82)';
        ctx.font = '700 9px "Courier New", Courier, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${dirLabel} (${Math.round(Math.abs(this.ebbCurrent) * 100)}%)`, cx, cy - 10);
      }

      // Traveling energy pulses between Node A and Node B
      for (const p of this.pulses) {
        const t = p.from === 0 ? p.t : 1 - p.t;
        const inv = 1 - t;
        const px = inv * inv * a.px + 2 * inv * t * cx + t * t * b.px;
        const py = inv * inv * a.py + 2 * inv * t * cy + t * t * b.py;

        const g = ctx.createRadialGradient(px, py, 1, px, py, 14 * p.power);
        g.addColorStop(0, rgba(255, 236, 184, 0.92));
        g.addColorStop(0.45, rgba(col[0], col[1], col[2], 0.65));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, 14 * p.power, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    renderNode(ctx, n, elapsed, tension, flash) {
      const norm = clamp(n.rpm / this.maxRpm, 0, 1);
      const needleNorm = clamp(n.needleRpm / this.maxRpm, 0, 1.05);
      const r = n.r;
      const col = mixColor([194, 148, 78], [238, 66, 52], Math.max(norm, tension * 0.45));
      const warning = n.rpm >= this.warningRpm && n.rpm < this.redlineRpm;
      const critical = n.rpm >= this.redlineRpm;

      ctx.save();
      ctx.translate(n.px, n.py);

      // Tachometer warning lamps pulse as RPM enters the approach zone,
      // then switch to a faster redline pulse at 900 RPM.
      if (warning || critical) {
        const pulseSpeed = critical ? 14 : 7;
        const pulse = 0.72 + 0.28 * Math.sin(elapsed * pulseSpeed);
        const lampColor = critical ? [255, 71, 56] : [255, 195, 77];
        const lampX = r * 0.72;
        const lampY = -r * 0.72;

        const glow = ctx.createRadialGradient(lampX, lampY, 1, lampX, lampY, r * 0.34);
        glow.addColorStop(0, rgba(lampColor[0], lampColor[1], lampColor[2], 0.78 * pulse));
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lampX, lampY, r * 0.34, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = rgba(lampColor[0], lampColor[1], lampColor[2], 0.88 * pulse);
        ctx.beginPath();
        ctx.arc(lampX, lampY, r * 0.09, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = rgba(lampColor[0], lampColor[1], lampColor[2], 0.82 * pulse);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(lampX, lampY, r * 0.16, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Grounding shadow
      ctx.fillStyle = 'rgba(4, 2, 6, 0.72)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.34, r * 1.18, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle under-glow when spinning fast or struck
      if (norm > 0.15 || n.flash > 0.02) {
        const halo = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.65);
        halo.addColorStop(0, rgba(col[0], col[1], col[2], 0.25 * norm + n.flash * 0.35));
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.65, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cast-iron & tarnished brass rotating flywheel behind the dial
      this.renderFlywheel(ctx, n, norm, col);

      // Cast-iron & tarnished brass circular dial housing
      const rimGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
      rimGrad.addColorStop(0, '#2a1c22');
      rimGrad.addColorStop(0.75, '#120b12');
      rimGrad.addColorStop(1, '#080509');
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rgba(col[0], col[1], col[2], 0.72 + flash * 0.25 + n.flash * 0.28);
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Radial tachometer ticks (225 deg sweep from 135 deg to 405 deg)
      const startAng = Math.PI * 0.75;
      const endAng = Math.PI * 2.25;

      // Safe speed objective arc (450 - 750 RPM)
      const safeStart = lerp(startAng, endAng, 450 / this.maxRpm);
      const safeEnd = lerp(startAng, endAng, 750 / this.maxRpm);
      ctx.strokeStyle = 'rgba(98, 198, 134, 0.36)';
      ctx.lineWidth = Math.max(4, r * 0.12);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.76, safeStart, safeEnd);
      ctx.stroke();

      const tickCount = 16;
      for (let i = 0; i <= tickCount; i++) {
        const frac = i / tickCount;
        const a = lerp(startAng, endAng, frac);
        const major = i % 4 === 0;
        const inR = r * (major ? 0.64 : 0.74);
        const outR = r * 0.86;
        ctx.strokeStyle =
          frac >= 0.75
            ? rgba(232, 68, 56, major ? 0.92 : 0.62)
            : rgba(212, 172, 108, major ? 0.78 : 0.42);
        ctx.lineWidth = major ? 2 : 1.1;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inR, Math.sin(a) * inR);
        ctx.lineTo(Math.cos(a) * outR, Math.sin(a) * outR);
        ctx.stroke();
      }

      // Sweeping needle
      const needleAng = lerp(startAng, endAng, needleNorm);
      ctx.save();
      ctx.rotate(needleAng);
      ctx.strokeStyle = norm > 0.75 ? '#ff5c46' : '#f4e4c8';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.16, 0);
      ctx.lineTo(r * 0.72, 0);
      ctx.stroke();
      ctx.restore();

      // Center brass pivot cap
      ctx.fillStyle = '#c89b52';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3.5, r * 0.11), 0, Math.PI * 2);
      ctx.fill();

      // Numeric RPM speed indicator inside lower dial
      ctx.fillStyle = norm > 0.75 ? '#ff7c66' : '#e8dcc8';
      ctx.font = `700 ${Math.max(9, Math.round(r * 0.25))}px "Courier New", Courier, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.round(n.rpm)}`, 0, r * 0.44);

      // Node label placard + live rotation speed (RPM & rad/s) below flywheel
      ctx.fillStyle = 'rgba(232, 220, 200, 0.78)';
      ctx.font = `700 ${Math.max(8, Math.round(r * 0.19))}px "Courier New", Courier, monospace`;
      ctx.fillText(n.label, 0, r * 1.38 + 10);

      ctx.fillStyle = norm > 0.75 ? '#ff8a75' : 'rgba(212, 172, 108, 0.9)';
      ctx.font = `700 ${Math.max(8, Math.round(r * 0.18))}px "Courier New", Courier, monospace`;
      const dirTag = this.direction >= 0 ? 'CW' : 'CCW';
      ctx.fillText(`${Math.round(n.rpm)} RPM · ${Math.abs(n.angularVel).toFixed(1)} rad/s ${dirTag}`, 0, r * 1.38 + 22);

      ctx.restore();
    }

    renderFlywheel(ctx, n, norm, col) {
      const fwR = n.r * 1.32;
      ctx.save();
      ctx.rotate(n.angle);

      // Outer toothed cast-iron flywheel rim
      ctx.strokeStyle = '#1b1218';
      ctx.lineWidth = Math.max(5, n.r * 0.16);
      ctx.beginPath();
      ctx.arc(0, 0, fwR, 0, Math.PI * 2);
      ctx.stroke();

      // Tarnished brass rim highlight
      ctx.strokeStyle = rgba(col[0], col[1], col[2], 0.42 + norm * 0.35);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, fwR + n.r * 0.06, 0, Math.PI * 2);
      ctx.stroke();

      // 6 rotating spokes + rim rivets
      const spokes = 6;
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * Math.PI * 2;
        ctx.strokeStyle = '#2c1e24';
        ctx.lineWidth = Math.max(3, n.r * 0.09);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * fwR, Math.sin(a) * fwR);
        ctx.stroke();

        // Brass rivet on flywheel rim
        ctx.fillStyle = '#b68c4c';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * fwR, Math.sin(a) * fwR, Math.max(1.8, n.r * 0.05), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  HS.TachometerNetwork = TachometerNetwork;
})(window);
