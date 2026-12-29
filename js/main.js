(function () {
  'use strict';

  const canvas = document.getElementById('game-canvas');
  if (!canvas) return;

  const scene = new window.HorrorStage.HorrorAmphitheaterScene(canvas);
  const audio = new window.HorrorStage.StageAudio();
  const tachometer = new window.HorrorStage.TachometerNetwork(scene);
  const dampeners = new window.HorrorStage.AcousticDampenerManager(scene, tachometer);
  const level = new window.HorrorStage.IntroLevelManager(tachometer, scene);
  const player = new window.HorrorStage.HollowMarimbist(scene);

  tachometer.onTideWarning((nextDir) => {
    audio.playTideWarning(nextDir);
  });

  // Unlock Web Audio on first user interaction
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true, passive: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true, passive: true });

  const objHud = document.getElementById('objective-hud');
  const objTimer = document.getElementById('obj-timer');
  const objSafeBand = document.getElementById('obj-safe-band');
  const challengeStatus = document.getElementById('challenge-status');
  const objHarmonyFill = document.getElementById('obj-harmony-fill');
  const redlineAlert = document.getElementById('redline-alert');
  const redlineFill = document.getElementById('redline-fill');
  const nodeAlerts = [
    {
      light: document.getElementById('node-a-light'),
      text: document.getElementById('node-a-alert'),
    },
    {
      light: document.getElementById('node-b-light'),
      text: document.getElementById('node-b-alert'),
    },
    {
      light: document.getElementById('node-c-light'),
      text: document.getElementById('node-c-alert'),
    },
    {
      light: document.getElementById('node-d-light'),
      text: document.getElementById('node-d-alert'),
    },
    {
      light: document.getElementById('node-e-light'),
      text: document.getElementById('node-e-alert'),
    },
    {
      light: document.getElementById('node-f-light'),
      text: document.getElementById('node-f-alert'),
    },
  ];
  const outcomeModal = document.getElementById('outcome-modal');
  const outcomeKicker = document.getElementById('outcome-kicker');
  const outcomeTitle = document.getElementById('outcome-title');
  const outcomeDesc = document.getElementById('outcome-desc');
  const resultStability = document.getElementById('result-stability');
  const resultSafeTime = document.getElementById('result-safe-time');
  const resultRedlineTime = document.getElementById('result-redline-time');
  const resultPhases = document.getElementById('result-phases');
  const resultPeakRpm = document.getElementById('result-peak-rpm');
  const resultGrade = document.getElementById('result-grade');
  const retryBtn = document.getElementById('btn-retry');
  const nextLevelBtn = document.getElementById('btn-next-level');
  let previousStatus = 'playing';
  let previousChallenge = 0;
  let wasRedline = false;

  function syncLevelHud() {
    const ls = level.getState();
    if (ls.challengeIndex !== previousChallenge && previousChallenge >= 0) {
      audio.playPhaseChange();
    }
    previousChallenge = ls.challengeIndex;
    if (ls.inRedline && !wasRedline) audio.playRedline();
    wasRedline = ls.inRedline;
    if (ls.status !== previousStatus) {
      if (ls.status === 'won') audio.playCompletion(ls.stageNumber === 5);
      if (ls.status === 'lost') audio.playGameOver();
      previousStatus = ls.status;
    }
    if (objSafeBand) {
      objSafeBand.textContent = `SAFE BAND: ${ls.safeMin}–${ls.safeMax} RPM`;
    }
    if (challengeStatus) {
      challengeStatus.textContent =
        `${ls.challengeName} · ${ls.challengeIndex + 1}/${ls.challengeCount} · ${ls.challengeElapsed.toFixed(1)}s/${ls.challengeDuration.toFixed(0)}s`;
    }
    if (objTimer) objTimer.textContent = `${ls.nodesInSafe}/${ls.totalNodes} · ${ls.harmonyTime.toFixed(1)}s/${ls.targetHarmony.toFixed(0)}s · P:${Math.round(ls.pressure * 100)}%`;
    if (objHarmonyFill) objHarmonyFill.style.width = `${(ls.harmonyPct * 100).toFixed(1)}%`;
    if (objHud) {
      objHud.classList.toggle('in-safe', ls.inSafeBand);
      objHud.classList.toggle('in-redline', ls.inRedline);
    }
    tachometer.nodes.forEach((node, index) => {
      const alert = nodeAlerts[index];
      if (!alert || !alert.light || !alert.text) return;
      const critical = node.rpm >= 900;
      const warning = node.rpm >= ls.safeMax && node.rpm < 900;
      alert.light.classList.toggle('warning', warning);
      alert.light.classList.toggle('critical', critical);
      alert.text.textContent = critical
        ? `${node.label} · REDLINE`
        : warning
          ? `${node.label} · APPROACHING`
          : `${node.label} · NORMAL`;
    });
    if (redlineAlert && redlineFill) {
      redlineAlert.hidden = !ls.inRedline && ls.overload <= 0.02;
      redlineFill.style.width = `${(ls.overload * 100).toFixed(1)}%`;
    }
    if (resultStability) resultStability.textContent = `${ls.stabilityPct.toFixed(1)}%`;
    if (resultSafeTime) resultSafeTime.textContent = `${ls.safeTime.toFixed(1)}s`;
    if (resultRedlineTime) resultRedlineTime.textContent = `${ls.redlineTime.toFixed(1)}s`;
    if (resultPhases) resultPhases.textContent = `${ls.phaseCompletions}/${ls.challengeCount}`;
    if (resultPeakRpm) resultPeakRpm.textContent = `${Math.round(ls.peakRpm)} RPM`;
    if (resultGrade) resultGrade.textContent = getPerformanceGrade(ls);
    if (outcomeModal && ls.status !== 'playing' && outcomeModal.hidden) {
      outcomeModal.hidden = false;
      outcomeModal.classList.toggle('lost', ls.status === 'lost');
      if (ls.status === 'won') {
        if (outcomeKicker) outcomeKicker.textContent = `STAGE 0${ls.stageNumber} COMPLETE`;
        if (outcomeTitle) {
          outcomeTitle.textContent = ls.stageNumber === 2
            ? 'Final Amphitheater Conquered'
            : ls.stageNumber === 5
              ? 'The Complete Network Endures'
            : 'Harmonic Equilibrium';
        }
        if (outcomeDesc) {
          outcomeDesc.textContent = stageNetworkComplete(ls)
            ? `All ${ls.totalNodes} mechanical nodes held steady within the safe band (${ls.elapsed.toFixed(1)}s total).`
            : 'The mechanical network did not remain within safe operating limits.';
        }
        if (retryBtn) retryBtn.textContent = ls.stageNumber === 5 ? 'Play Again' : 'Replay Stage';
        if (nextLevelBtn) {
          nextLevelBtn.hidden = ls.stageNumber >= 5;
          nextLevelBtn.textContent = `Next Level ${ls.stageNumber + 1} →`;
        }
        if (envSelect && ls.unlockedStage2) {
          const opt2 = envSelect.querySelector('option[value="clockwork"]');
          if (opt2) {
            opt2.disabled = false;
            opt2.textContent = '02 · Grand Percussion Clockwork';
          }
        }
        if (envSelect && ls.stageNumber >= 2) {
          const stageOptions = envSelect.options;
          for (let i = 2; i < stageOptions.length; i++) {
            stageOptions[i].disabled = i > ls.stageNumber;
          }
        }
      } else {
        if (outcomeKicker) outcomeKicker.textContent = `GAME OVER · STAGE 0${ls.stageNumber}`;
        if (outcomeTitle) outcomeTitle.textContent = 'Mechanical Network Lost';
        if (outcomeDesc) outcomeDesc.textContent = 'The network exceeded redline limits. Review the performance report and try again.';
        if (retryBtn) retryBtn.textContent = 'Retry Stage';
        if (nextLevelBtn) nextLevelBtn.hidden = true;
      }
    }
  }

  function stageNetworkComplete(levelState) {
    return levelState.status === 'won'
      && levelState.nodesInSafe === levelState.totalNodes
      && levelState.harmonyTime >= levelState.targetHarmony;
  }

  function getPerformanceGrade(levelState) {
    if (levelState.status === 'lost') return 'F';
    if (levelState.stabilityPct >= 95 && levelState.redlineTime <= 0.5) return 'S';
    if (levelState.stabilityPct >= 85 && levelState.redlineTime <= 1.5) return 'A';
    if (levelState.stabilityPct >= 70) return 'B';
    return 'C';
  }

  if (retryBtn) {
    retryBtn.addEventListener('click', () => {
      level.reset();
      dampeners.reset();
      player.reset();
      previousStatus = 'playing';
      previousChallenge = 0;
      wasRedline = false;
      if (outcomeModal) outcomeModal.hidden = true;
      syncLevelHud();
    });
  }

  if (nextLevelBtn) {
    nextLevelBtn.addEventListener('click', () => {
      const nextStage = Math.min(5, level.getState().stageNumber + 1);
      scene.setEnvironment(nextStage === 1 || nextStage === 3 ? 'ossuary' : 'clockwork');
      level.configureStage(nextStage);
      dampeners.reset();
      player.reset();
      previousStatus = 'playing';
      previousChallenge = 0;
      wasRedline = false;
      if (envSelect) envSelect.value = nextStage === 1 || nextStage === 3 ? 'ossuary' : 'clockwork';
      if (hudKicker) hudKicker.textContent = `STAGE 0${nextStage}`;
      if (hudSub) hudSub.textContent = getStageName(nextStage);
      if (outcomeModal) outcomeModal.hidden = true;
      syncLevelHud();
    });
  }

  function getStageName(stageNumber) {
    return [
      '',
      'The Ossuary Amphitheater',
      'The Grand Percussion Clockwork',
      'The Resonance Crypt',
      'The Foundry Inferno',
      'The Final Mechanical Cathedral',
    ][stageNumber] || 'The Mechanical Network';
  }

  scene.onStageUpdate((dt, stage, elapsed, tension) => {
    tachometer.update(dt, stage, elapsed);
    dampeners.update(dt, stage);
    level.update(dt);
    player.update(dt, stage, elapsed, tension);
    syncLevelHud();
  });

  scene.onStageRender((ctx, stage, elapsed, tension, lightningFlash) => {
    tachometer.render(ctx, stage, elapsed, tension, lightningFlash);
    dampeners.render(ctx, elapsed);
    player.render(ctx, stage, elapsed, tension, lightningFlash);
  });

  scene.start();

  // Expose public APIs so upcoming game mechanics (marimba bars, audio) can drive the stage
  window.MARIMBA_SCENE = scene;
  window.MARIMBA_TACHOMETER = tachometer;
  window.MARIMBA_LEVEL = level;
  window.MARIMBA_PLAYER = player;

  // Pointer & touch subtle parallax tracking
  function handlePointerMove(e) {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = (e.clientY / window.innerHeight) * 2 - 1;
    scene.setPointer(nx, ny);
  }

  window.addEventListener('pointermove', handlePointerMove, { passive: true });
  window.addEventListener('pointerleave', () => scene.setPointer(0, 0));

  // Optional Stage Rig preview controls
  const toggleBtn = document.getElementById('env-toggle');
  const panel = document.getElementById('env-panel');
  const tensionSlider = document.getElementById('tension-slider');
  const tensionValue = document.getElementById('tension-value');
  const lightningBtn = document.getElementById('btn-lightning');
  const pulseBtn = document.getElementById('btn-pulse');
  const floodBtn = document.getElementById('btn-flood');
  const chkParallax = document.getElementById('chk-parallax');
  const chkEyes = document.getElementById('chk-eyes');

  const envSelect = document.getElementById('env-select');
  const hudKicker = document.querySelector('.hud-kicker');
  const hudSub = document.querySelector('.hud-sub');

  if (envSelect) {
    envSelect.addEventListener('change', () => {
      const val = envSelect.value;
      const selectedStage = clampSelectedStage(envSelect.selectedIndex + 1);
      level.configureStage(selectedStage);
      dampeners.reset();
      player.reset();
      previousStatus = 'playing';
      previousChallenge = 0;
      wasRedline = false;
      scene.setEnvironment(val);
      if (hudKicker && hudSub) {
        hudKicker.textContent = `STAGE 0${selectedStage}`;
        hudSub.textContent = getStageName(selectedStage);
      }
      syncLevelHud();
    });
  }

  function clampSelectedStage(value) {
    return Math.max(1, Math.min(5, value));
  }

  if (toggleBtn && panel) {
    toggleBtn.addEventListener('click', () => {
      const willOpen = panel.hidden;
      panel.hidden = !willOpen;
      toggleBtn.setAttribute('aria-expanded', String(willOpen));
    });
  }

  if (tensionSlider && tensionValue) {
    const applyTension = () => {
      const pct = Number(tensionSlider.value);
      tensionValue.textContent = `${pct}%`;
      scene.setTension(pct / 100);
    };
    tensionSlider.addEventListener('input', applyTension);
    applyTension();
  }

  const nodeASlider = document.getElementById('node-a-slider');
  const nodeAValue = document.getElementById('node-a-value');
  const nodeBSlider = document.getElementById('node-b-slider');
  const nodeBValue = document.getElementById('node-b-value');
  const couplingSlider = document.getElementById('coupling-slider');
  const couplingValue = document.getElementById('coupling-value');
  const decaySlider = document.getElementById('decay-slider');
  const decayValue = document.getElementById('decay-value');
  const ebbSlider = document.getElementById('ebb-slider');
  const ebbValue = document.getElementById('ebb-value');

  if (nodeASlider && nodeAValue) {
    nodeASlider.addEventListener('input', () => {
      const rpm = Number(nodeASlider.value);
      nodeAValue.textContent = `${rpm} RPM`;
      tachometer.setNodeTargetRpm(0, rpm);
    });
  }

  if (nodeBSlider && nodeBValue) {
    nodeBSlider.addEventListener('input', () => {
      const rpm = Number(nodeBSlider.value);
      nodeBValue.textContent = `${rpm} RPM`;
      tachometer.setNodeTargetRpm(1, rpm);
    });
  }

  if (couplingSlider && couplingValue) {
    couplingSlider.addEventListener('input', () => {
      const pct = Number(couplingSlider.value);
      couplingValue.textContent = `${pct}%`;
      tachometer.setCoupling(pct / 100);
    });
  }

  if (decaySlider && decayValue) {
    decaySlider.addEventListener('input', () => {
      const pct = Number(decaySlider.value);
      decayValue.textContent = `${pct}%`;
      tachometer.setDecayRate(pct / 100);
    });
  }

  if (ebbSlider && ebbValue) {
    ebbSlider.addEventListener('input', () => {
      const pct = Number(ebbSlider.value);
      ebbValue.textContent = `${pct}%`;
      tachometer.setEbbStrength(pct / 100);
    });
  }

  if (lightningBtn) {
    lightningBtn.addEventListener('click', () => scene.triggerLightning());
  }

  if (pulseBtn) {
    pulseBtn.addEventListener('click', () => {
      tachometer.surgeBoth(1080);
      scene.triggerStrike(1.0);
    });
  }

  if (floodBtn) {
    floodBtn.addEventListener('click', () => {
      tachometer.triggerFlood(3.5);
      scene.triggerStrike(0.9);
    });
  }

  // Forward stage clicks to dampeners first, then nearest tachometer node
  canvas.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas) return;
    const pt = scene.screenToStage(e.clientX, e.clientY);
    if (dampeners.handleStrike(pt.x, pt.y)) return;
    const power = dampeners.isInsideInterference(pt.x, pt.y) ? 0.45 : (e.button === 2 ? 1.35 : 0.85);
    tachometer.applyStrikeImpulse(pt.x, pt.y, power);
  });

  if (chkParallax) {
    chkParallax.addEventListener('change', () => scene.setParallaxEnabled(chkParallax.checked));
  }

  if (chkEyes) {
    chkEyes.addEventListener('change', () => scene.setCrowdEyesVisible(chkEyes.checked));
  }

  // Handy environment shortcuts (movement, dash, slam handled inside HollowMarimbist)
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.code === 'KeyL') {
      scene.triggerLightning();
    } else if (e.code === 'KeyF') {
      tachometer.triggerFlood(3.5);
      scene.triggerStrike(0.9);
    } else if (e.code === 'Digit1') {
      player.moveToStation(-0.44, 0.04);
    } else if (e.code === 'Digit2') {
      player.moveToStation(0.44, 0.04);
    } else if (e.code === 'Tab') {
      e.preventDefault();
      const st = player.getState();
      player.moveToStation(st.nx < 0 ? 0.44 : -0.44, 0.04);
    } else if (e.code === 'KeyH') {
      document.body.classList.toggle('hud-hidden');
    }
  });
})();
