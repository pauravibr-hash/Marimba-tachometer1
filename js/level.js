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
      this.completedGame = false;
      this.autoFloodTimer = 14.0;

      this.harmonyTime = 0;
      this.overload = 0; // 0..1
      this.status = 'playing'; // 'playing' | 'won' | 'lost'
      this.elapsed = 0;
      this.inSafeBand = false;
      this.inRedline = false;
      this.pressure = 0; // 0..1 ramps up over time
      this.challengeIndex = 0;
      this.challengeElapsed = 0;
      this.challengeName = 'Network Calibration';
      this.challengeDuration = 12;
      this.challengePhases = [
        { name: 'Network Calibration', safeMin: 450, safeMax: 750, duration: 12 },
      ];
      this.safeTime = 0;
      this.outOfBandTime = 0;
      this.redlineTime = 0;
      this.phaseCompletions = 0;
      this.peakRpm = 0;
      this.safeSamples = 0;
      this.totalSamples = 0;
    }

    configureStage(stageNum) {
      this.stageNumber = clamp(Math.round(stageNum || 1), 1, 5);
      if (this.stageNumber === 2) {
        this.challengePhases = [
          { name: 'Coupled Calibration', safeMin: 500, safeMax: 720, duration: 6 },
          { name: 'Reversing Tide Control', safeMin: 530, safeMax: 690, duration: 7 },
          { name: 'Dampened Precision', safeMin: 570, safeMax: 650, duration: 7 },
        ];
        this.targetHarmony = this.challengePhases.reduce((sum, phase) => sum + phase.duration, 0);
        this.tachometer.setEbbStrength(0.8);
        this.autoFloodTimer = 14.0;
      } else if (this.stageNumber === 3) {
        this.challengePhases = [
          { name: 'Network Synchronization', safeMin: 480, safeMax: 700, duration: 7 },
          { name: 'Tidal Counter-Steering', safeMin: 520, safeMax: 680, duration: 8 },
          { name: 'Dampener Evasion', safeMin: 550, safeMax: 660, duration: 8 },
        ];
        this.targetHarmony = 23;
        this.tachometer.setEbbStrength(0.9);
        this.autoFloodTimer = 11.0;
      } else if (this.stageNumber === 4) {
        this.challengePhases = [
          { name: 'All-Node Balance', safeMin: 510, safeMax: 690, duration: 8 },
          { name: 'Cross-Tide Response', safeMin: 540, safeMax: 670, duration: 9 },
          { name: 'Acoustic Interference', safeMin: 560, safeMax: 650, duration: 9 },
        ];
        this.targetHarmony = 26;
        this.tachometer.setEbbStrength(1);
        this.autoFloodTimer = 9.0;
      } else if (this.stageNumber === 5) {
        this.challengePhases = [
          { name: 'Final Coupling Trial', safeMin: 520, safeMax: 680, duration: 9 },
          { name: 'Final Tide Trial', safeMin: 540, safeMax: 660, duration: 10 },
          { name: 'Master Dampened Precision', safeMin: 570, safeMax: 640, duration: 11 },
        ];
        this.targetHarmony = 30;
        this.tachometer.setEbbStrength(1);
        this.autoFloodTimer = 7.5;
      } else {
        this.challengePhases = [
          { name: 'Network Calibration', safeMin: 450, safeMax: 750, duration: 12 },
        ];
        this.targetHarmony = this.challengePhases[0].duration;
        this.tachometer.setEbbStrength(0.55);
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
      this.challengeIndex = 0;
      this.challengeElapsed = 0;
      this.safeTime = 0;
      this.outOfBandTime = 0;
      this.redlineTime = 0;
      this.phaseCompletions = 0;
      this.peakRpm = 0;
      this.safeSamples = 0;
      this.totalSamples = 0;
      this.completedGame = false;
      const challenge = this.challengePhases[this.challengeIndex];
      this.challengeName = challenge.name;
      this.challengeDuration = challenge.duration;
      this.safeMin = challenge.safeMin;
      this.safeMax = challenge.safeMax;
      this.tachometer.setOperatingLimits(this.safeMax, this.redlineRpm);

      const resetSpeeds = [320, 280, 300, 290, 210, 410];
      this.tachometer.nodes.forEach((node, index) => {
        node.rpm = resetSpeeds[index];
        node.targetRpm = resetSpeeds[index];
        node.needleRpm = resetSpeeds[index];
        node.needleVel = 0;
      });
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
        this.peakRpm = Math.max(this.peakRpm, n.rpm);
        if (n.rpm >= this.safeMin && n.rpm <= this.safeMax) safeCount++;
        if (n.rpm >= this.redlineRpm) anyRedline = true;
      }

      this.nodesInSafe = safeCount;
      this.totalNodes = nodes.length;
      this.inSafeBand = safeCount === nodes.length;
      this.inRedline = anyRedline;
      this.totalSamples++;
      if (this.inSafeBand) {
        this.safeSamples++;
        this.safeTime += dt;
      } else {
        this.outOfBandTime += dt;
      }
      if (this.inRedline) {
        this.redlineTime += dt;
      }

      if (this.inSafeBand) {
        this.harmonyTime = clamp(this.harmonyTime + dt, 0, this.targetHarmony);
        this.challengeElapsed = clamp(this.challengeElapsed + dt, 0, this.challengeDuration);
        if (this.challengeElapsed >= this.challengeDuration) {
          const nextChallenge = this.challengePhases[this.challengeIndex + 1];
          this.phaseCompletions = Math.max(
            this.phaseCompletions,
            this.challengeIndex + 1
          );
          if (nextChallenge) {
            this.challengeIndex++;
            this.challengeElapsed = 0;
            this.challengeName = nextChallenge.name;
            this.challengeDuration = nextChallenge.duration;
            this.safeMin = nextChallenge.safeMin;
            this.safeMax = nextChallenge.safeMax;
            this.tachometer.setOperatingLimits(this.safeMax, this.redlineRpm);
            this.scene.triggerStrike(0.7);
          }
        }
        if (this.harmonyTime >= this.targetHarmony) {
          this.status = 'won';
          if (this.stageNumber === 1) {
            this.unlockedStage2 = true;
          }
          if (this.stageNumber === 5) {
            this.completedGame = true;
          }
          this.scene.triggerStrike(1.2);
          return;
        }
      } else {
        // The unlock requirement is continuous: any node leaving the safe
        // operating band resets the network's accumulated harmony time.
        this.harmonyTime = 0;
        this.challengeElapsed = 0;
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
        challengeName: this.challengeName,
        challengeIndex: this.challengeIndex,
        challengeElapsed: this.challengeElapsed,
        challengeDuration: this.challengeDuration,
        challengeCount: this.challengePhases.length,
        completedGame: Boolean(this.completedGame),
        safeTime: this.safeTime,
        outOfBandTime: this.outOfBandTime,
        redlineTime: this.redlineTime,
        phaseCompletions: this.phaseCompletions,
        peakRpm: this.peakRpm,
        stabilityPct: this.totalSamples > 0
          ? (this.safeSamples / this.totalSamples) * 100
          : 0,
      };
    }
  }

  HS.IntroLevelManager = IntroLevelManager;
})(window);
