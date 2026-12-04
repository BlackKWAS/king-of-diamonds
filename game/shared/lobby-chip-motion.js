/* 大厅筹码背景：只绘制一次，再由浏览器合成器移动单个 Canvas。 */
(() => {
  const scene = document.querySelector('.lobby-chip-motion-bg');
  if (!scene) return;

  const CHIP_SOURCES = [
    'chip-purple-500.png',
    'high-stakes/chip-marble-white-1000.png',
    'high-stakes/chip-emerald-2000.png',
    'high-stakes/chip-ultramarine-5000.png',
    'high-stakes/chip-deep-red-10000.png',
    'high-stakes/chip-marble-black-50000.png',
  ];
  const scriptUrl = document.currentScript && document.currentScript.src ?
    document.currentScript.src : window.location.href;
  const assetBase = new URL('../../assets/ui/chips/', scriptUrl);
  const imageUrls = CHIP_SOURCES.map(source =>
    new URL(source, assetBase).href
  );
  const images = [];
  const state = {
    running: false,
    ready: false,
    layout: null,
  };

  let loadedImages = 0;
  let elapsedBeforeStart = 0;
  let startedAt = 0;
  let resizeTimer = 0;
  let shouldStart = true;
  let animationFrame = 0;
  let motionVector = { x: 0, y: 0 };
  const motionCycleSeconds = 4.8;

  Object.defineProperties(state, {
    time: {
      get() {
        const active = state.running ? performance.now() - startedAt : 0;
        return (elapsedBeforeStart + active) / 1000;
      },
    },
    frames: {
      get() {
        // 保留原有诊断字段；画面本身由 Web Animations 合成，不再逐帧绘制。
        return Math.floor(state.time * 60);
      },
    },
  });

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function randomUnit(seed) {
    const value = Math.sin(seed * 83.17 + 19.31) * 43758.5453;
    return value - Math.floor(value);
  }

  function motionTransform(seconds) {
    // 每次移动到下两个筹码列时回到起点；两列后图案完全重复，因此没有跳帧。
    const phase = (seconds / motionCycleSeconds) % 1;
    const x = phase * motionVector.x;
    const y = phase * motionVector.y;
    const xPart = x >= 0 ?
      '-50% + ' + x.toFixed(2) + 'px' :
      '-50% - ' + Math.abs(x).toFixed(2) + 'px';
    const yPart = y >= 0 ?
      '-50% + ' + y.toFixed(2) + 'px' :
      '-50% - ' + Math.abs(y).toFixed(2) + 'px';
    return 'translate3d(calc(' + xPart + '), calc(' + yPart + '), 0)';
  }

  function renderMotionFrame() {
    animationFrame = 0;
    if (!state.running) return;
    const canvas = scene.querySelector('.lobby-chip-motion-canvas');
    if (canvas) canvas.style.transform = motionTransform(state.time);
    animationFrame = requestAnimationFrame(renderMotionFrame);
  }

  function buildScene() {
    pause();
    elapsedBeforeStart = 0;
    startedAt = 0;
    scene.replaceChildren();
    scene.classList.add('is-paused');

    const width = window.innerWidth;
    const height = window.innerHeight;
    const chipRadius = clamp(width / 25, 50, 68);
    const diameter = chipRadius * 2;
    const columnSpacing = chipRadius * 1.76;
    const rowSpacing = chipRadius * 1.82;
    const overscan = chipRadius * 7;
    const canvasWidth = width + overscan * 2;
    const canvasHeight = height + overscan * 2;
    const renderScale = .75;

    const canvas = document.createElement('canvas');
    canvas.className = 'lobby-chip-motion-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.width = Math.max(1, Math.round(canvasWidth * renderScale));
    canvas.height = Math.max(1, Math.round(canvasHeight * renderScale));
    canvas.style.width = canvasWidth + 'px';
    canvas.style.height = canvasHeight + 'px';
    canvas.style.left = '50%';
    canvas.style.top = '50%';
    canvas.style.transform = 'translate3d(-50%, -50%, 0)';
    canvas.style.willChange = 'transform';
    scene.appendChild(canvas);

    const context = canvas.getContext('2d', { alpha: true });
    context.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    context.globalAlpha = .76;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'low';

    // 整张背景只绘制一次，之后仅移动 Canvas，不再重复绘制数百枚筹码。
    const angle = Math.PI / 3;
    const halfSpan = Math.hypot(canvasWidth, canvasHeight) / 2 +
      chipRadius * 3;
    const columnStart = -Math.ceil(halfSpan / columnSpacing);
    const columnEnd = Math.ceil(halfSpan / columnSpacing);
    const rowStart = -Math.ceil(halfSpan / rowSpacing);
    const rowEnd = Math.ceil(halfSpan / rowSpacing);
    let columnCount = 0;

    context.save();
    context.translate(canvasWidth / 2, canvasHeight / 2);
    context.rotate(angle);
    for (let column = columnStart; column <= columnEnd; column++) {
      const x = column * columnSpacing;
      const rowOffset = column % 2 ? rowSpacing * .5 : 0;
      const faceColumn = ((column % 2) + 2) % 2;
      columnCount += 1;
      for (let row = rowStart; row <= rowEnd; row++) {
        const y = row * rowSpacing + rowOffset;
        if (Math.abs(x) > halfSpan || Math.abs(y) > halfSpan) continue;
        // 面额按两列周期重复，才能和整体循环位移无缝衔接。
        const seed = faceColumn * 131.7 + row * 17.3;
        const face = Math.floor(randomUnit(seed) * images.length) %
          images.length;
        context.drawImage(
          images[face],
          x - chipRadius,
          y - chipRadius,
          diameter,
          diameter
        );
      }
    }
    context.restore();

    // 整幅筹码层沿屏幕左上方 60° 持续前进，不再往返或分列运动。
    const motionAngle = Math.PI * 4 / 3;
    const motionPeriod = columnSpacing * 2;
    const driftX = Math.cos(motionAngle) * motionPeriod;
    const driftY = Math.sin(motionAngle) * motionPeriod;
    motionVector = { x: driftX, y: driftY };
    canvas.style.transform = motionTransform(0);

    state.layout = {
      type: 'diagonal-honeycomb',
      motion: 'single-plane-continuous',
      distribution: 'random-on-render',
      speedProfile: 'constant-diagonal-60',
      speedVariance: 'none',
      imageCount: images.length,
      chipRadius,
      columnSpacing,
      rowSpacing,
      rowOffset: rowSpacing * .5,
      columnCount,
      pageRotationDegrees: 60,
      motionAngleDegrees: 240,
      motionDirection: 'left-up',
      animationEngine: 'request-animation-frame',
      renderStrategy: 'static-canvas-transform',
      renderScale,
      motionCycleSeconds,
      motionPeriod,
      driftDistance: [driftX, driftY],
    };
  }

  function start() {
    if (state.running) return;
    shouldStart = true;
    if (!state.ready || document.hidden) {
      scene.classList.add('is-paused');
      if (animationFrame) cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      return;
    }
    scene.classList.remove('is-paused');
    startedAt = performance.now();
    state.running = true;
    if (!animationFrame) animationFrame = requestAnimationFrame(renderMotionFrame);
  }

  function pause() {
    if (state.running) {
      elapsedBeforeStart += performance.now() - startedAt;
      startedAt = 0;
    }
    state.running = false;
    scene.classList.add('is-paused');
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }

  function restart() {
    pause();
    shouldStart = true;
    if (state.ready) buildScene();
    start();
  }

  imageUrls.forEach((url, index) => {
    const image = new Image();
    image.onload = image.onerror = () => {
      loadedImages += 1;
      if (loadedImages === imageUrls.length) {
        state.ready = true;
        buildScene();
        if (shouldStart) start();
      }
    };
    image.src = url;
    images[index] = image;
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else start();
  });
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const wasRunning = state.running;
      buildScene();
      if (wasRunning) start();
    }, 80);
  });

  window.LobbyChipMotion = { start, pause, restart };
  window.__LOBBY_CHIP_MOTION_STATE = state;
})();
