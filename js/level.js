(function (global) {
  'use strict';

  const HS = (global.HorrorStage = global.HorrorStage || {});
  const { clamp } = HS.utils;

  /**
   * Manages Stage 01 objectives:
   * - Safe speed band (450 - 750 RPM on both nodes)
   * - Redline warning & overload meter (> 900 RPM on either node)
   * - Win (12s sustained/cumulative harmony) and Lose (100% overload) states
   */
  class IntroLevelManager {
    constructor(tachometer, scene) {
      this.tachometer = tachometer;
      this.scene = scene;

      this.safeMin = 450;
      this.safeMax = 750;
      this.redlineRpm = 900;

      this.targetHarmony = 12.0; // seconds in safe band to win
      this.overloadDuration = 4.5; // seconds in redline to lose

      this.stageNumber = 1;
      this.unlockedStage2 = false;
      this.autoFloodTimer = 14.0;

      this.harmonyTime = 0;
      this.overload = 0; // 0..1
      this.status = 'playing'; // 'playing' | 'won' | 'lost'
      this.elapsed = 0;
      this.inSafeBand = false;
      this.inRedline = false;
      this.pressure = 0; // 0..1 ramps up over time
    }

    configureStage(stageNum) {
      this.stageNumber = stageNum === 2 ? 2 : 1;
      if (this.stageNumber === 2) {
        this.safeMin = 500;
        this.safeMax = 720;
        this.targetHarmony = 15.0;
        this.tachometer.setEbbStrength(0.8);
        this.tachometer.setOperatingLimits(this.safeMax, this.redlineRpm);
        this.autoFloodTimer = 14.0;
      } else {
        this.safeMin = 450;
        this.safeMax = 750;
        this.targetHarmony = 12.0;
        this.tachometer.setEbbStrength(0.55);
        this.tachometer.setOperatingLimits(this.safeMax, this.redlineRpm);
      }
      this.reset();
    }

    reset() {
      this.harmonyTime = 0;
      this.overload = 0;
      this.status = 'playing';
      this.elapsed = 0;
      this.inSafeBand = false;
      this.inRedline = false;

      this.tachometer.setNodeTargetRpm(0, 320);
      this.tachometer.setNodeTargetRpm(1, 280);
    }

    update(dt) {
      if (this.status !== 'playing') return;

      this.elapsed += dt;
      this.pressure = clamp(this.elapsed / 45, 0, 1);
      if (this.tachometer.setPressure) {
        this.tachometer.setPressure(this.pressure);
      }
      const nodes = this.tachometer.nodes;
      let safeCount = 0;
      let anyRedline = false;

      for (const n of nodes) {
        if (n.rpm >= this.safeMin && n.rpm <= this.safeMax) safeCount++;
        if (n.rpm >= this.redlineRpm) anyRedline = true;
      }

      this.nodesInSafe = safeCount;
      this.totalNodes = nodes.length;
      this.inSafeBand = safeCount === nodes.length;
      this.inRedline = anyRedline;

      if (this.inSafeBand) {
        this.harmonyTime = clamp(this.harmonyTime + dt, 0, this.targetHarmony);
        if (this.harmonyTime >= this.targetHarmony) {
          this.status = 'won';
          if (this.stageNumber === 1) {
            this.unlockedStage2 = true;
          }
          this.scene.triggerStrike(1.2);
          return;
        }
      } else {
        // The unlock requirement is continuous: any node leaving the safe
        // operating band resets the network's accumulated harmony time.
        this.harmonyTime = 0;
      }

      if (this.stageNumber === 2) {
        this.autoFloodTimer -= dt;
        if (this.autoFloodTimer <= 0) {
          this.autoFloodTimer = 14.0;
          this.tachometer.triggerFlood(3.5);
        }
      }

      if (this.inRedline) {
        this.overload = clamp(this.overload + dt / this.overloadDuration, 0, 1);
        if (this.overload >= 1) {
          this.status = 'lost';
          this.scene.triggerLightning(0.5);
          this.scene.triggerStrike(1.4);
          return;
        }
      } else {
        this.overload = clamp(this.overload - dt * 0.28, 0, 1);
      }
    }

    getState() {
      return {
        status: this.status,
        harmonyTime: this.harmonyTime,
        targetHarmony: this.targetHarmony,
        harmonyPct: clamp(this.harmonyTime / this.targetHarmony, 0, 1),
        overload: this.overload,
        inSafeBand: this.inSafeBand,
        inRedline: this.inRedline,
        safeMin: this.safeMin,
        safeMax: this.safeMax,
        redlineRpm: this.redlineRpm,
        stageNumber: this.stageNumber,
        unlockedStage2: this.unlockedStage2,
        nodesInSafe: this.nodesInSafe || 0,
        totalNodes: this.totalNodes || 6,
        pressure: this.pressure || 0,
        elapsed: this.elapsed,
      };
    }
  }

  HS.IntroLevelManager = IntroLevelManager;
})(window);
