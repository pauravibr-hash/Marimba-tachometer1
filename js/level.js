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

      this.harmonyTime = 0;
      this.overload = 0; // 0..1
      this.status = 'playing'; // 'playing' | 'won' | 'lost'
      this.elapsed = 0;
      this.inSafeBand = false;
      this.inRedline = false;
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
      const state = this.tachometer.getState();
      const a = state.nodeA;
      const b = state.nodeB;

      this.inSafeBand =
        a >= this.safeMin && a <= this.safeMax &&
        b >= this.safeMin && b <= this.safeMax;

      this.inRedline = a > this.redlineRpm || b > this.redlineRpm;

      if (this.inSafeBand) {
        this.harmonyTime = clamp(this.harmonyTime + dt, 0, this.targetHarmony);
        if (this.harmonyTime >= this.targetHarmony) {
          this.status = 'won';
          this.scene.triggerStrike(1.2);
          return;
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
        elapsed: this.elapsed,
      };
    }
  }

  HS.IntroLevelManager = IntroLevelManager;
})(window);
