/* 正式老虎机入场回归：实时三轴牌轮持续运行、完整结束后释放页面。 */
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: [
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--mute-audio',
    ],
  });
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  try {
    await page.addInitScript(() => {
      sessionStorage.setItem('night-card-room-profile-picked-session', '1');
      const playMedia = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        const source = this.currentSrc || this.src || '';
        if (source.includes('slot-ticker.wav')) {
          window.__slotLoaderTickMediaPlays =
            (window.__slotLoaderTickMediaPlays || 0) + 1;
        }
        return playMedia ? playMedia.apply(this, arguments) :
          Promise.resolve();
      };
    });
    await page.goto(pathToFileURL(
      path.resolve('game/5-card-draw/index.html')
    ).href, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(
      '.desktop-slot-loader.is-visible ' +
      '.desktop-slot-loader__reel.is-ready'
    );
    const startedAt = Date.now();
    const read = () => page.evaluate(() => {
      const loader = document.querySelector('.desktop-slot-loader.is-visible');
      const canvases = [...loader.querySelectorAll(
        '.desktop-slot-loader__reel-canvas'
      )];
      return {
        engine: loader.dataset.animationEngine,
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        forceMotion: loader.classList.contains('casino-force-motion'),
        video: !!loader.querySelector('.desktop-slot-video-loader__video'),
        reels: loader.querySelectorAll(
          '.desktop-slot-loader__reel'
        ).length,
        canvases: canvases.map(canvas => [canvas.width, canvas.height]),
        tracks: loader.querySelectorAll(
          '.desktop-slot-loader__reel-track'
        ).length,
        frames: window.__slotLoaderFrames || 0,
        tickPlays: window.__slotLoaderTickPlays || 0,
        tickMediaPlays: window.__slotLoaderTickMediaPlays || 0,
        offsets: [...(window.__slotLoaderReelOffsets || [])],
      };
    });
    const first = await read();
    await page.waitForTimeout(450);
    const later = await read();
    console.log('slot loader playback:', { first, later });
    if (first.engine !== 'canvas' || !first.forceMotion || first.video ||
        first.reels !== 3 || first.tracks !== 0 ||
        first.canvases.length !== 3 ||
        first.canvases.some(([width, height]) =>
          width > 256 || height > 512) ||
        later.frames <= first.frames ||
        first.tickPlays < 1 || first.tickMediaPlays < 1 ||
        later.tickPlays <= first.tickPlays ||
        later.tickMediaPlays <= first.tickMediaPlays ||
        !first.offsets.some((value, index) =>
          value !== later.offsets[index])) {
      errors.push('正式入口没有使用持续运行的实时三轴牌轮');
    }

    const artifactDir = path.resolve('artifacts/slot-loading-preview');
    fs.mkdirSync(artifactDir, { recursive: true });
    await page.screenshot({
      path: path.join(artifactDir, 'slot-realtime-playing.png'),
    });

    await page.waitForFunction(() => {
      const settledAt = window.__slotLoaderSettledAt || 0;
      return settledAt > 0;
    }, { timeout: 8000 });
    await page.waitForTimeout(450);
    const settled = await page.evaluate(() => ({
      results: [...document.querySelectorAll(
        '.desktop-slot-loader__result span'
      )].map(cell => ({
        revealed: cell.classList.contains('is-revealed'),
        symbol: cell.dataset.symbol,
      })),
      canvases: [...document.querySelectorAll(
        '.desktop-slot-loader__reel-canvas'
      )].map(canvas => {
        const style = getComputedStyle(canvas);
        return { filter: style.filter, opacity: Number(style.opacity) };
      }),
    }));
    console.log('slot loader settled:', settled);
    if (settled.results.length !== 3 ||
        settled.results.some(cell => !cell.revealed || !cell.symbol) ||
        settled.canvases.length !== 3 ||
        settled.canvases.some(canvas =>
          canvas.filter !== 'none' || canvas.opacity < .99)) {
      errors.push('停轮后三张结果牌没有全部显示');
    }
    await page.screenshot({
      path: path.join(artifactDir, 'slot-realtime-settled.png'),
    });

    await page.waitForSelector('.desktop-slot-loader', {
      state: 'detached',
      timeout: 9000,
    });
    const elapsed = Date.now() - startedAt;
    const finished = await page.evaluate(() => ({
      loaderGone: !document.querySelector('.desktop-slot-loader'),
      bodyInteractive: !document.body.inert,
      result: window.__slotLoaderResult || [],
      tickPlays: window.__slotLoaderTickPlays || 0,
      tickMediaPlays: window.__slotLoaderTickMediaPlays || 0,
      tickStoppedAt: window.__slotLoaderTickStoppedAt || 0,
      winSoundPlays: window.__slotLoaderWinSoundPlays || 0,
    }));
    console.log('slot loader finished:', { ...finished, elapsed });
    if (!finished.loaderGone || !finished.bodyInteractive ||
        elapsed < 4500 || finished.result.length !== 3 ||
        finished.tickPlays < 20 || finished.tickMediaPlays < 20 ||
        !finished.tickStoppedAt || finished.winSoundPlays !== 1) {
      errors.push('实时老虎机没有完整停轮或结束后未释放页面');
    }
    const tickCountAtFinish = finished.tickPlays;
    await page.waitForTimeout(200);
    const tickAfterFinish = await page.evaluate(() =>
      window.__slotLoaderTickPlays || 0);
    if (tickAfterFinish !== tickCountAtFinish) {
      errors.push('老虎机停轮后棘轮 tick 仍在继续');
    }
  } catch (error) {
    errors.push(error.stack || error.message);
  } finally {
    await browser.close();
  }

  if (errors.length) {
    console.error('SLOT LOADER FAILED');
    errors.forEach(error => console.error('- ' + error));
    process.exit(1);
  }
  console.log('SLOT LOADER OK');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
