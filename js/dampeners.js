(function (global) {
  'use strict';

  const HS = (global.HorrorStage = global.HorrorStage || {});
  const { clamp, rgba } = HS.utils;

  /**
   * Spawns special acoustic dampener pylons on the stage deck that project
   * timed interference zones, dampening strikes and dragging flywheel RPM
   * until shattered by the player or expired.
   */
  class AcousticDampenerManager {
    constructor(scene, tachometer) {
      this.scene = scene;
      this.tachometer = tachometer;
      this.dampeners = [];
      this.spawnTimer = 4.5 + Math.random() * 5.0;
    }

    reset() {
      this.dampeners.length = 0;
      this.spawnTimer = 4.5 + Math.random() * 5.0;
    }

    spawnDampener(nx, ny) {
      if (this.dampeners.length >= 2) return;
      const angle = Math.random() * Math.PI * 2;
      const pxNorm = nx !== undefined ? nx : Math.cos(angle) * 0.36;
      const pyNorm = ny !== undefined ? ny : Math.sin(angle) * 0.28;
      const duration = 6.0 + Math.random() * 4.5;

      this.dampeners.push({
        nx: clamp(pxNorm, -0.65, 0.65),
        ny: clamp(pyNorm, -0.55, 0.55),
        life: duration,
        maxLife: duration,
        radius: 82,
        px: 0,
        py: 0,
        hp: 1,
      });
    }

    /**
     * Checks if a player strike hits a dampener; returns true if shattered.
     */
    handleStrike(stageX, stageY) {
      for (let i = this.dampeners.length - 1; i >= 0; i--) {
        const d = this.dampeners[i];
        if (Math.hypot(stageX - d.px, stageY - d.py) <= 48) {
          this.dampeners.splice(i, 1);
          this.scene.triggerStrike(0.95);
          return true;
        }
      }
      return false;
    }

    isInsideInterference(stageX, stageY) {
      for (const d of this.dampeners) {
        if (Math.hypot(stageX - d.px, stageY - d.py) <= d.radius) {
          return true;
        }
      }
      return false;
    }

    update(dt, stage) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        // Irregular interval between 4.5s and 11.5s
        this.spawnTimer = 4.5 + Math.random() * 7.0;
        this.spawnDampener();
      }

      const interferenceLevel = this.dampeners.length > 0
        ? Math.min(1, this.dampeners.length * 0.6)
        : 0;
      this.tachometer.setInterferenceLevel(interferenceLevel);

      for (let i = this.dampeners.length - 1; i >= 0; i--) {
        const d = this.dampeners[i];
        d.px = stage.x + d.nx * stage.rx;
        d.py = stage.y + d.ny * stage.ry;
        d.life -= dt;

        if (d.life <= 0) {
          this.dampeners.splice(i, 1);
        }
      }

      if (interferenceLevel > 0) {
        // Apply the combined active-zone drag once per frame, rather than once
        // per pylon, so overlapping dampeners remain stable.
        const drag = 38 * interferenceLevel * dt;
        for (let i = 0; i < this.tachometer.nodes.length; i++) {
          const node = this.tachometer.nodes[i];
          node.rpm = Math.max(0, node.rpm - drag);
          node.targetRpm = node.rpm;
        }
      }
    }

    render(ctx, elapsed) {
      for (const d of this.dampeners) {
        const frac = clamp(d.life / d.maxLife, 0, 1);
        const pulse = 0.85 + 0.15 * Math.sin(elapsed * 7);

        ctx.save();
        ctx.translate(d.px, d.py);

        // Timed interference zone field
        const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, d.radius);
        grad.addColorStop(0, rgba(138, 92, 214, 0.28 * pulse));
        grad.addColorStop(0.75, rgba(92, 54, 168, 0.14 * pulse));
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(0, 0, d.radius, d.radius * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();

        // Countdown ring around interference zone
        ctx.strokeStyle = rgba(176, 138, 246, 0.72);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, d.radius, d.radius * 0.44, 0, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
        ctx.stroke();

        // Obsidian & brass tuning-fork dampener pylon
        ctx.fillStyle = '#140e1c';
        ctx.strokeStyle = '#a88246';
        ctx.lineWidth = 1.8;
        ctx.fillRect(-6, -28, 12, 28);
        ctx.strokeRect(-6, -28, 12, 28);

        ctx.fillStyle = '#b08af6';
        ctx.beginPath();
        ctx.arc(0, -32, 4.5 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }
  }

  HS.AcousticDampenerManager = AcousticDampenerManager;
})(window);
