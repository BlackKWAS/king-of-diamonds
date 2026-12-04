/* 大厅筹码运动特效：Canvas 蜂窝列、持续运动、启动时序和系统设置兼容。 */
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const runtime = 'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const { chromium } = require(path.join(runtime, 'playwright'));
const { PNG } = require(path.join(runtime, 'pngjs'));
const pixelmatchModule = require(path.join(runtime, 'pixelmatch'));
const pixelmatch = pixelmatchModule.default || pixelmatchModule;

function sceneData(page) {
  return page.locator('.lobby-chip-motion-bg').screenshot();
}

function changedPixels(first, second) {
  const before = PNG.sync.read(first);
  const after = PNG.sync.read(second);
  const changed = pixelmatch(
    before.data,
    after.data,
    null,
    before.width,
    before.height,
    { threshold: .12 }
  );
  return changed / (before.width * before.height);
}

(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--mute-audio', '--disable-background-timer-throttling'],
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  try {
    await page.addInitScript(() => {
      window.__DEFER_SLOT_LOADER__ = true;
      sessionStorage.setItem('night-card-room-profile-picked-session', '1');
    });
    await page.goto(pathToFileURL(
      path.resolve('game/index.html')
    ).href, { waitUntil: 'load' });
    await page.waitForFunction(() => {
      const state = window.__LOBBY_CHIP_MOTION_STATE;
      return state && state.running && state.frames > 5;
    });
    const first = await page.evaluate(() => {
      const scene = document.querySelector('.lobby-chip-motion-bg');
      const style = getComputedStyle(scene);
      const rect = scene.getBoundingClientRect();
      const canvas = scene.querySelector('.lobby-chip-motion-canvas');
      const canvasRect = canvas.getBoundingClientRect();
      const state = window.__LOBBY_CHIP_MOTION_STATE;
      return {
        running: state.running,
        frames: state.frames,
        time: state.time,
        width: rect.width,
        height: rect.height,
        columnCount: state.layout?.columnCount,
        canvasWidth: canvas.width,
        canvasHeight: canvas.height,
        pointerEvents: style.pointerEvents,
        zIndex: style.zIndex,
        coversViewport: canvasRect.left <= 0 && canvasRect.top <= 0 &&
          canvasRect.right >= innerWidth &&
          canvasRect.bottom >= innerHeight,
        canvasAnimations: canvas.getAnimations().length,
        canvasTransform: getComputedStyle(canvas).transform,
        layout: state.layout,
        paused: scene.classList.contains('is-paused'),
        overlayBefore: getComputedStyle(
          document.body, '::before'
        ).content,
        overlayAfter: getComputedStyle(
          document.body, '::after'
        ).content,
        foregroundAbove: getComputedStyle(
          document.querySelector('.lobby')
        ).zIndex,
      };
    });
    const firstScene = await sceneData(page);
    await page.waitForTimeout(650);
    const later = await page.evaluate(() => ({
      frames: window.__LOBBY_CHIP_MOTION_STATE.frames,
      time: window.__LOBBY_CHIP_MOTION_STATE.time,
      canvasTransform: getComputedStyle(
        document.querySelector('.lobby-chip-motion-canvas')
      ).transform,
    }));
    function translateXY(matrix) {
      const values = String(matrix).match(/matrix\(([^)]+)\)/)?.[1]
        .split(',').map(Number) || [];
      return { x: values[4] || 0, y: values[5] || 0 };
    }
    const firstTranslation = translateXY(first.canvasTransform);
    const laterTranslation = translateXY(later.canvasTransform);
    const laterScene = await sceneData(page);
    const motionRatio = changedPixels(firstScene, laterScene);
    console.log('lobby chip motion:', { first, later, motionRatio });
    if (!first.running || first.width <= 0 || first.height <= 0 ||
        first.pointerEvents !== 'none' || first.zIndex !== '0' ||
        first.foregroundAbove !== '2' || !first.coversViewport ||
        first.columnCount < 20 ||
        first.canvasWidth <= 0 || first.canvasHeight <= 0 ||
        first.canvasAnimations !== 0 ||
        first.paused || first.overlayBefore !== 'none' ||
        first.overlayAfter !== 'none' ||
        first.layout?.type !== 'diagonal-honeycomb' ||
        first.layout?.motion !== 'single-plane-continuous' ||
        first.layout?.distribution !== 'random-on-render' ||
        first.layout?.speedProfile !== 'constant-diagonal-60' ||
        first.layout?.speedVariance !== 'none' ||
        first.layout?.pageRotationDegrees !== 60 ||
        first.layout?.motionAngleDegrees !== 240 ||
        first.layout?.motionDirection !== 'left-up' ||
        first.layout?.motionCycleSeconds !== 4.8 ||
        first.layout?.animationEngine !== 'request-animation-frame' ||
        first.layout?.renderStrategy !== 'static-canvas-transform' ||
        first.layout?.renderScale !== .75 ||
        first.layout?.imageCount !== 6 ||
        first.layout?.rowOffset !== first.layout?.rowSpacing * .5 ||
        first.layout?.columnSpacing > first.layout?.chipRadius * 1.8 ||
        first.layout?.rowSpacing > first.layout?.chipRadius * 1.9 ||
        Math.abs(first.layout?.driftDistance?.[0] /
          first.layout?.driftDistance?.[1] - 1 / Math.sqrt(3)) > .001 ||
        later.frames <= first.frames + 4 ||
        later.time <= first.time + .25 ||
        laterTranslation.x >= firstTranslation.x ||
        laterTranslation.y >= firstTranslation.y ||
        motionRatio < .02) {
      errors.push('大厅筹码没有持续向左上方单向运动或层级错误');
    }

    const artifactDir = path.resolve('artifacts/lobby-chip-motion');
    fs.mkdirSync(artifactDir, { recursive: true });
    await page.screenshot({
      path: path.join(artifactDir, 'lobby-background-preview.png'),
    });

    // 档案弹窗显示时，背后的筹码运动也应持续运行。
    const gatedPage = await browser.newPage({
      viewport: { width: 1600, height: 1000 },
    });
    await gatedPage.addInitScript(() => {
      window.__DEFER_SLOT_LOADER__ = true;
      sessionStorage.removeItem('night-card-room-profile-picked-session');
    });
    await gatedPage.goto(pathToFileURL(
      path.resolve('game/index.html')
    ).href, { waitUntil: 'load' });
    await gatedPage.waitForSelector('.profile-row');
    await gatedPage.waitForFunction(() => {
      const state = window.__LOBBY_CHIP_MOTION_STATE;
      return state.running && state.frames > 5;
    });
    const gatedBefore = await gatedPage.evaluate(() => {
      const state = window.__LOBBY_CHIP_MOTION_STATE;
      return {
        running: state.running,
        frames: state.frames,
        time: state.time,
        modalOpen: document.querySelector('.profile-modal')?.hidden === false,
      };
    });
    await gatedPage.locator('.profile-row').first().click();
    await gatedPage.waitForFunction(() =>
      document.querySelector('.profile-modal')?.hidden === true
    );
    await gatedPage.waitForFunction(() => {
      const state = window.__LOBBY_CHIP_MOTION_STATE;
      return state.running && state.frames > 2 && state.time > .05;
    });
    const gatedAfter = await gatedPage.evaluate(() => {
      const state = window.__LOBBY_CHIP_MOTION_STATE;
      return { running: state.running, frames: state.frames, time: state.time };
    });
    console.log('gated lobby chip motion:', { gatedBefore, gatedAfter });
    if (!gatedBefore.modalOpen || !gatedBefore.running ||
        gatedBefore.frames <= 5 || gatedBefore.time <= .05 ||
        !gatedAfter.running || gatedAfter.time > 1) {
      errors.push('档案弹窗期间大厅筹码运动没有持续运行');
    }

    // 系统“减少动态效果”不再暂停大厅背景，筹码必须继续移动。
    const reducedPage = await browser.newPage({
      viewport: { width: 1600, height: 1000 },
      reducedMotion: 'reduce',
    });
    await reducedPage.addInitScript(() => {
      window.__DEFER_SLOT_LOADER__ = true;
      sessionStorage.setItem('night-card-room-profile-picked-session', '1');
    });
    await reducedPage.goto(pathToFileURL(
      path.resolve('game/index.html')
    ).href, { waitUntil: 'load' });
    await reducedPage.waitForFunction(() => {
      const state = window.__LOBBY_CHIP_MOTION_STATE;
      return state && state.running && state.frames > 5;
    });
    const reducedFirst = await sceneData(reducedPage);
    await reducedPage.waitForTimeout(650);
    const reducedLater = await sceneData(reducedPage);
    const reduced = await reducedPage.evaluate(() => {
      const scene = document.querySelector('.lobby-chip-motion-bg');
      const state = window.__LOBBY_CHIP_MOTION_STATE;
      return {
        running: state.running,
        frames: state.frames,
        time: state.time,
        display: getComputedStyle(scene).display,
        paused: scene.classList.contains('is-paused'),
        hasCanvas: !!scene.querySelector('.lobby-chip-motion-canvas'),
      };
    });
    const reducedMotionRatio = changedPixels(reducedFirst, reducedLater);
    console.log('reduced motion lobby effect:', {
      reduced,
      reducedMotionRatio,
    });
    if (!reduced.running || reduced.frames <= 5 || reduced.time <= .25 ||
        reduced.display === 'none' || reduced.paused ||
        !reduced.hasCanvas || reducedMotionRatio < .02) {
      errors.push('系统开启减少动态效果时筹码背景被错误暂停');
    }
    await reducedPage.screenshot({
      path: path.join(artifactDir, 'lobby-background-reduced-motion.png'),
    });

    // 独立预览页与正式大厅使用同一份脚本，也必须持续运动。
    const previewPage = await browser.newPage({
      viewport: { width: 1600, height: 1000 },
      reducedMotion: 'reduce',
    });
    await previewPage.goto(pathToFileURL(path.resolve(
      'assets/animation/lobby-chip-motion-preview.html'
    )).href, { waitUntil: 'load' });
    await previewPage.waitForFunction(() => {
      const state = window.__LOBBY_CHIP_MOTION_STATE;
      return state && state.ready && state.running && state.frames > 10;
    });
    const previewState = await previewPage.evaluate(() => ({
      reduced: window.__LOBBY_CHIP_MOTION_STATE.reduced,
      running: window.__LOBBY_CHIP_MOTION_STATE.running,
      frames: window.__LOBBY_CHIP_MOTION_STATE.frames,
    }));
    console.log('forced motion preview:', previewState);
    if (previewState.reduced || !previewState.running ||
        previewState.frames <= 10) {
      errors.push('独立预览页没有强制运行筹码运动');
    }
  } catch (error) {
    errors.push(error.stack || error.message);
  } finally {
    await browser.close();
  }

  if (errors.length) {
    console.error('LOBBY CHIP MOTION FAILED');
    errors.forEach(error => console.error('- ' + error));
    process.exit(1);
  }
  console.log('LOBBY CHIP MOTION OK');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
