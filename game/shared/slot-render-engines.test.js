/* 实时老虎机引擎回归：Canvas 与小 Canvas Web Animations 路径。 */
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--mute-audio'],
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  async function runEngine(engine) {
    await page.evaluate(name => {
      window.CasinoLoader.showRealtime({ admin: true, engine: name });
    }, engine);
    await page.waitForSelector(
      '.desktop-slot-loader[data-animation-engine="' + engine + '"] ' +
      '.desktop-slot-loader__reel.is-ready',
      { timeout: 5000 }
    );
    await page.waitForTimeout(180);
    const first = await page.evaluate(name => {
      const loader = document.querySelector(
        '.desktop-slot-loader[data-animation-engine="' + name + '"]'
      );
      const canvases = [...loader.querySelectorAll(
        '.desktop-slot-loader__reel-canvas'
      )];
      const tracks = [...loader.querySelectorAll(
        '.desktop-slot-loader__reel-track'
      )];
      return {
        frames: window.__slotLoaderFrames || 0,
        offsets: [...(window.__slotLoaderReelOffsets || [])],
        canvases: canvases.map(canvas => [
          canvas.width,
          canvas.height,
        ]),
        animations: tracks.flatMap(track =>
          track.getAnimations()).map(animation =>
          animation.currentTime),
        result: [...loader.querySelectorAll(
          '.desktop-slot-loader__result span'
        )].map(cell => cell.dataset.symbol),
      };
    }, engine);
    await page.waitForTimeout(220);
    const later = await page.evaluate(name => {
      const loader = document.querySelector(
        '.desktop-slot-loader[data-animation-engine="' + name + '"]'
      );
      const tracks = [...loader.querySelectorAll(
        '.desktop-slot-loader__reel-track'
      )];
      return {
        frames: window.__slotLoaderFrames || 0,
        offsets: [...(window.__slotLoaderReelOffsets || [])],
        animations: tracks.flatMap(track =>
          track.getAnimations()).map(animation =>
          animation.currentTime),
      };
    }, engine);
    console.log(engine + ' engine:', { first, later });

    if (first.result.join(',') !== 'K♦,K♦,K♦') {
      errors.push(engine + ' 引擎没有生成管理员三张 K♦');
    }
    if (engine === 'canvas' &&
        (first.canvases.length !== 3 ||
          first.canvases.some(([width, height]) =>
            width > 256 || height > 512) ||
          later.frames <= first.frames ||
          !first.offsets.some((offset, index) =>
            offset !== later.offsets[index]))) {
      errors.push('Canvas 引擎没有使用小画布持续重绘');
    }
    if (engine === 'web' &&
        (first.animations.length !== 3 ||
          !first.animations.some((time, index) =>
            time !== later.animations[index]))) {
      errors.push('Web Animations 引擎没有持续推进时间轴');
    }

    await page.waitForSelector(
      '.desktop-slot-loader[data-animation-engine="' + engine + '"]',
      { state: 'detached', timeout: 9000 }
    );
  }

  try {
    await page.addInitScript(() => {
      window.__CASINO_FORCE_ADMIN__ = true;
      sessionStorage.setItem('night-card-room-profile-picked-session', '1');
    });
    await page.goto(pathToFileURL(
      path.resolve('game/5-card-draw/index.html')
    ).href, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.desktop-slot-loader', {
      state: 'detached',
      timeout: 9000,
    });
    await runEngine('canvas');
    await runEngine('web');
  } catch (error) {
    errors.push(error.stack || error.message);
  } finally {
    await browser.close();
  }

  if (errors.length) {
    console.error('SLOT RENDER ENGINES FAILED');
    errors.forEach(error => console.error('- ' + error));
    process.exit(1);
  }
  console.log('SLOT RENDER ENGINES OK');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
