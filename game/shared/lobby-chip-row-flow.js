/* 大厅筹码流动候选：多组筹码沿斜向桌面轨道持续滑行。 */
(() => {
  const canvas = document.querySelector('.lobby-chip-row-flow');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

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
  const images = [];
  const reduceQuery = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  );
  const forceMotion =
    window.__LOBBY_CHIP_ROW_FLOW_FORCE_MOTION__ === true;
  const state = {
    running: false,
    reduced: reduceQuery.matches && !forceMotion,
    ready: false,
    frames: 0,
    time: 0,
  };
  let width = 0;
  let height = 0;
  let lastTime = 0;
  let animationTimer = 0;
  let loadedImages = 0;

  function random(seed) {
    const value = Math.sin(seed * 73.173 + 11.31) * 43758.5453;
    return value - Math.floor(value);
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    const scale = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawFrame(state.time);
  }

  function drawTable() {
    const base = ctx.createLinearGradient(0, 0, width, height);
    base.addColorStop(0, '#071318');
    base.addColorStop(.48, '#0d2826');
    base.addColorStop(1, '#080c16');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(
      width * .52, height * .47, 20,
      width * .52, height * .47, width * .6
    );
    glow.addColorStop(0, 'rgba(36, 216, 207, .16)');
    glow.addColorStop(.5, 'rgba(86, 138, 105, .055)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

  }

  function drawChip(image, x, y, angle, radius, alpha) {
    if (!image || alpha <= .01) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0, 0, 0, .3)';
    ctx.beginPath();
    ctx.ellipse(3, 7, radius * .92, radius * .52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(
      image,
      -radius,
      -radius,
      radius * 2,
      radius * 2
    );
    ctx.restore();
  }

  function drawHoneycombFlow(time) {
    const chipRadius = clamp(width / 25, 50, 68);
    const columnSpacing = chipRadius * 2.08;
    const rowSpacing = chipRadius * 2.34;
    const angle = -Math.PI / 3;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const overScan = chipRadius * 3;
    const rowCount = Math.ceil((height + overScan * 2) / rowSpacing);
    const columnCount = Math.ceil((width + overScan * 2) / columnSpacing);
    const wave = Math.sin(time * 1.05) * chipRadius * .22;

    for (let column = -1; column <= columnCount; column++) {
      const columnOffset = column % 2 ? rowSpacing * .5 : 0;
      const columnDirection = column % 2 ? 1 : -1;
      const slide = wave * columnDirection;
      const imageIndex = (
        (column % images.length) + images.length
      ) % images.length;
      for (let row = -1; row <= rowCount; row++) {
        const baseX = column * columnSpacing - overScan;
        const baseY = row * rowSpacing + columnOffset - overScan;
        const x = baseX + cos * slide;
        const y = baseY + sin * slide;
        if (x < -chipRadius * 2 || x > width + chipRadius * 2 ||
            y < -chipRadius * 2 || y > height + chipRadius * 2) {
          continue;
        }

        drawChip(
          images[imageIndex],
          x,
          y,
          0,
          chipRadius,
          .82
        );
      }
    }
  }

  function drawFrame(time) {
    ctx.clearRect(0, 0, width, height);
    drawTable();
    drawHoneycombFlow(time);

    const vignette = ctx.createRadialGradient(
      width / 2, height / 2, width * .2,
      width / 2, height / 2, width * .72
    );
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(2,7,10,.7)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }

  function tick() {
    if (!state.running) return;
    const now = performance.now();
    if (lastTime) state.time += Math.min(.05, (now - lastTime) / 1000);
    lastTime = now;
    state.frames += 1;
    drawFrame(state.time);
    animationTimer = window.setTimeout(tick, 1000 / 60);
  }

  function pause() {
    state.running = false;
    if (animationTimer) window.clearTimeout(animationTimer);
    animationTimer = 0;
    lastTime = 0;
  }

  function start() {
    if (state.running || state.reduced || document.hidden) {
      drawFrame(state.time);
      return;
    }
    state.running = true;
    lastTime = performance.now();
    drawFrame(state.time);
    animationTimer = window.setTimeout(tick, 1000 / 60);
  }

  function restart() {
    pause();
    state.time = 0;
    state.frames = 0;
    drawFrame(0);
    start();
  }

  CHIP_SOURCES.forEach((source, index) => {
    const image = new Image();
    image.onload = image.onerror = () => {
      loadedImages += 1;
      if (loadedImages === CHIP_SOURCES.length) state.ready = true;
      drawFrame(state.time);
    };
    image.src = new URL(source, assetBase).href;
    images[index] = image;
  });

  reduceQuery.addEventListener?.('change', event => {
    state.reduced = event.matches && !forceMotion;
    if (state.reduced) pause();
    else if (!document.hidden) start();
    drawFrame(state.time);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else start();
  });
  window.addEventListener('resize', resize);

  window.LobbyChipRowFlow = { start, pause, restart };
  window.__LOBBY_CHIP_ROW_FLOW_STATE = state;
  resize();
})();
