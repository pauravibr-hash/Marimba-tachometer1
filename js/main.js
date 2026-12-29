(function () {
  'use strict';

  const canvas = document.getElementById('game-canvas');
  if (!canvas) return;

  const scene = new window.HorrorStage.HorrorAmphitheaterScene(canvas);
  const tachometer = new window.HorrorStage.TachometerNetwork(scene);
  const player = new window.HorrorStage.HollowMarimbist(scene);

  scene.onStageUpdate((dt, stage, elapsed, tension) => {
    tachometer.update(dt, stage);
    player.update(dt, stage, elapsed, tension);
  });

  scene.onStageRender((ctx, stage, elapsed, tension, lightningFlash) => {
    tachometer.render(ctx, stage, elapsed, tension, lightningFlash);
    player.render(ctx, stage, elapsed, tension, lightningFlash);
  });

  scene.start();

  // Expose public APIs so upcoming game mechanics (marimba bars, audio) can drive the stage
  window.MARIMBA_SCENE = scene;
  window.MARIMBA_TACHOMETER = tachometer;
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
  const chkParallax = document.getElementById('chk-parallax');
  const chkEyes = document.getElementById('chk-eyes');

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

  if (lightningBtn) {
    lightningBtn.addEventListener('click', () => scene.triggerLightning());
  }

  if (pulseBtn) {
    pulseBtn.addEventListener('click', () => {
      tachometer.surgeBoth(1080);
      scene.triggerStrike(1.0);
    });
  }

  // Forward stage clicks to the nearest tachometer node
  canvas.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas) return;
    const pt = scene.screenToStage(e.clientX, e.clientY);
    tachometer.applyStrikeImpulse(pt.x, pt.y, e.button === 2 ? 1.35 : 0.85);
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
    } else if (e.code === 'KeyH') {
      document.body.classList.toggle('hud-hidden');
    }
  });
})();
