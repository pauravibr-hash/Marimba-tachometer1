(function (global) {
  'use strict';

  const HS = (global.HorrorStage = global.HorrorStage || {});

  /**
   * Lightweight Web Audio API synthesizer for haunting marimba/bell
   * tide-reversal warning chimes. Safe in headless/no-audio environments.
   */
  class StageAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    unlock() {
      if (this.muted || this.ctx) return;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
    }

    _tone(freq, duration, volume = 0.08, type = 'triangle', delay = 0) {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx || this.ctx.state !== 'running') return;
      const start = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    }

    playPhaseChange() {
      [220, 329.63, 440].forEach((freq, i) => this._tone(freq, 0.42, 0.07, 'triangle', i * 0.09));
    }

    playCompletion(finalStage = false) {
      const notes = finalStage
        ? [261.63, 329.63, 392, 523.25, 659.25]
        : [261.63, 329.63, 392, 523.25];
      notes.forEach((freq, i) => this._tone(freq, 0.55, 0.08, 'sine', i * 0.11));
    }

    playGameOver() {
      [196, 164.81, 130.81].forEach((freq, i) => this._tone(freq, 0.7, 0.09, 'sawtooth', i * 0.18));
    }

    playRedline() {
      this._tone(880, 0.18, 0.06, 'square');
      this._tone(660, 0.18, 0.06, 'square', 0.12);
    }

    /**
     * Plays a two-tone wooden marimba/bell warning chime before a tide reversal.
     */
    playTideWarning(nextDirection = 1) {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx || this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const freqs = nextDirection >= 0 ? [330, 440] : [440, 293.66];

      freqs.forEach((freq, idx) => {
        const start = now + idx * 0.16;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(start);
        osc.stop(start + 0.45);
      });
    }
  }

  HS.StageAudio = StageAudio;
})(window);
