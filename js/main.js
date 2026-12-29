(function () {
  'use strict';

  const canvas = document.getElementById('game-canvas');
  if (!canvas) return;

  const scene = new window.HorrorStage.HorrorAmphitheaterScene(canvas);
  const player = new window.HorrorStage.HollowMarimbist(scene);

  scene.onStageUpdate((dt, stage, elapsed, tension) => {
    player.update(dt, stage, elapsed, tension);
  });

  scene.onStageRender((ctx, stage, elapsed, tension, lightningFlash) => {
    player.render(ctx, stage, elapsed, tension, lightningFlash);
  });

  scene.start();

  // Expose public APIs so upcoming game mechanics (marimba bars, tachometer needle, audio) can drive the stage
  window.MARIMBA_SCENE = scene;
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

  if (lightningBtn) {
    lightningBtn.addEventListener('click', () => scene.triggerLightning());
  }

  if (pulseBtn) {
    pulseBtn.addEventListener('click', () => scene.triggerStrike(1.0));
  }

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
