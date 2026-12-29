(function () {
  'use strict';

  const canvas = document.getElementById('game-canvas');
  if (!canvas) return;

  const scene = new window.HorrorStage.HorrorAmphitheaterScene(canvas);
  scene.start();

  // Expose public API so upcoming game mechanics (marimba bars, tachometer needle, audio) can drive the stage
  window.MARIMBA_SCENE = scene;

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

  // Click on canvas to test a subtle resonant stage pulse
  canvas.addEventListener('pointerdown', (e) => {
    if (e.target === canvas) {
      scene.triggerStrike(0.75);
    }
  });

  // Handy keyboard shortcuts for testing the environment
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.code === 'KeyL') {
      scene.triggerLightning();
    } else if (e.code === 'Space') {
      e.preventDefault();
      scene.triggerStrike(1.0);
    } else if (e.code === 'KeyH') {
      document.body.classList.toggle('hud-hidden');
    }
  });
})();
