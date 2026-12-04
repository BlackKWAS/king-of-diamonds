/* 大厅筹码流动候选：实时绘制、持续运动和预览页强制运动。 */
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const runtime = 'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const { chromium } = require(path.join(runtime, 'playwright'));
const { PNG } = require(path.join(runtime, 'pngjs'));
const pixelmatchModule = require(path.join(runtime, 'pixelmatch'));
const pixelmatch = pixelmatchModule.default || pixelmatchModule;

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
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  try {
    await page.goto(pathToFileURL(path.resolve(
      'assets/animation/lobby-chip-row-flow-preview.html'
    )).href, { waitUntil: 'load' });
    await page.waitForFunction(() => {
      const state = window.__LOBBY_CHIP_ROW_FLOW_STATE;
      return state && state.ready && state.running && state.frames > 10;
    });
    const canvas = page.locator('.lobby-chip-row-flow');
    const firstImage = await canvas.screenshot();
    const first = await page.evaluate(() => ({
      frames: window.__LOBBY_CHIP_ROW_FLOW_STATE.frames,
      time: window.__LOBBY_CHIP_ROW_FLOW_STATE.time,
      reduced: window.__LOBBY_CHIP_ROW_FLOW_STATE.reduced,
      size: [
        document.querySelector('canvas').width,
        document.querySelector('canvas').height,
      ],
    }));
    await page.waitForTimeout(700);
    const later = await page.evaluate(() => ({
      frames: window.__LOBBY_CHIP_ROW_FLOW_STATE.frames,
      time: window.__LOBBY_CHIP_ROW_FLOW_STATE.time,
    }));
    const motionRatio = changedPixels(firstImage, await canvas.screenshot());
    console.log('lobby chip row flow:', { first, later, motionRatio, errors });
    if (errors.length || first.reduced || later.frames <= first.frames + 5 ||
        later.time <= first.time + .2 || motionRatio < .02) {
      errors.push('筹码流动候选没有持续实时运行');
    }
    await page.screenshot({
      path: path.resolve(
        'artifacts/lobby-chip-row-flow/browser-preview.png'
      ),
    });
  } catch (error) {
    errors.push(error.stack || error.message);
  } finally {
    await browser.close();
  }

  if (errors.length) {
    console.error('LOBBY CHIP ROW FLOW FAILED');
    errors.forEach(error => console.error('- ' + error));
    process.exit(1);
  }
  console.log('LOBBY CHIP ROW FLOW OK');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
