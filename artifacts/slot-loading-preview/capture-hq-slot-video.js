/* 以实时 DOM 老虎机为源，生成 1920×1200、60 FPS 的普通版和管理员版视频。 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const root = __dirname;
const python = 'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe';

(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--mute-audio'],
  });
  try {
    for (const mode of ['normal', 'admin']) {
      const frameDir = path.join(root, 'hq-' + mode + '-frames');
      const manifestPath = path.join(root, 'hq-' + mode + '.json');
      fs.mkdirSync(frameDir, { recursive: true });
      for (const file of fs.readdirSync(frameDir)) {
        if (file.endsWith('.jpg')) fs.unlinkSync(path.join(frameDir, file));
      }
      const page = await browser.newPage({
        viewport: { width: 1600, height: 1000 },
        deviceScaleFactor: 2,
      });
      await page.addInitScript(() => {
        window.__DEFER_SLOT_LOADER__ = true;
        sessionStorage.setItem('night-card-room-profile-picked-session', '1');
      });
      await page.goto(pathToFileURL(
        path.resolve('game/5-card-draw/index.html')
      ).href, { waitUntil: 'load' });

      await page.evaluate(admin => {
        window.__hqSlotPromise = window.CasinoLoader.showRealtime({
          admin,
          engine: 'dom',
          fps: 60,
        });
      }, mode === 'admin');
      await page.waitForSelector('.desktop-slot-loader__reel.is-ready');

      const session = await page.context().newCDPSession(page);
      const frames = [];
      let writing = Promise.resolve();
      session.on('Page.screencastFrame', event => {
        const filename =
          'frame-' + String(frames.length).padStart(4, '0') + '.jpg';
        writing = writing.then(() => fs.promises.writeFile(
          path.join(frameDir, filename),
          Buffer.from(event.data, 'base64')
        ));
        frames.push({ filename, timestamp: event.metadata.timestamp });
        session.send('Page.screencastFrameAck', {
          sessionId: event.sessionId,
        }).catch(() => {});
      });
      await session.send('Page.startScreencast', {
        format: 'jpeg',
        quality: 96,
        maxWidth: 1920,
        maxHeight: 1200,
        everyNthFrame: 1,
      });
      await page.evaluate(() => window.__hqSlotPromise);
      await session.send('Page.stopScreencast');
      await writing;
      fs.writeFileSync(manifestPath, JSON.stringify(frames, null, 2));
      await page.close();
      console.log(mode + ' captured:', frames.length);
    }
  } finally {
    await browser.close();
  }

  const convert = spawnSync(python, [
    path.join(root, 'encode-hq-slot-video.py'),
    root,
  ], {
    encoding: 'utf8',
    stdio: 'inherit',
  });
  if (convert.status !== 0) process.exit(convert.status || 1);
})().catch(error => {
  console.error(error);
  process.exit(1);
});
