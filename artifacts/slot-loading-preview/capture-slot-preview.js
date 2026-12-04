/* 开发预览：用 Chromium screencast 捕获完整老虎机加载动画并生成 GIF。 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const outputDir = __dirname;
const frameDir = path.join(outputDir, 'frames');
const manifestPath = path.join(outputDir, 'frame-manifest.json');
const gifPath = path.join(outputDir, 'slot-loader-preview.gif');
const python = 'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe';

(async () => {
  fs.mkdirSync(frameDir, { recursive: true });
  for (const file of fs.readdirSync(frameDir)) {
    if (file.endsWith('.jpg')) {
      fs.unlinkSync(path.join(frameDir, file));
    }
  }

  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: [
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
    ],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript(() => {
    sessionStorage.setItem('night-card-room-profile-picked-session', '1');
  });
  await page.goto(pathToFileURL(
    path.resolve('game/5-card-draw/index.html')
  ).href, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.desktop-slot-loader.is-visible');

  const session = await page.context().newCDPSession(page);
  const frames = [];
  let writing = Promise.resolve();
  session.on('Page.screencastFrame', event => {
    const index = frames.length;
    const filename = 'frame-' + String(index).padStart(4, '0') + '.jpg';
    writing = writing.then(() => fs.promises.writeFile(
      path.join(frameDir, filename),
      Buffer.from(event.data, 'base64')
    ));
    frames.push({
      filename,
      timestamp: event.metadata.timestamp,
    });
    session.send('Page.screencastFrameAck', {
      sessionId: event.sessionId,
    }).catch(() => {});
  });
  await session.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 88,
    maxWidth: 1280,
    maxHeight: 800,
    everyNthFrame: 1,
  });

  await page.waitForTimeout(5200);
  await session.send('Page.stopScreencast');
  await writing;
  await browser.close();

  fs.writeFileSync(manifestPath, JSON.stringify(frames, null, 2));
  const convert = spawnSync(python, [
    path.join(outputDir, 'make-slot-gif.py'),
    manifestPath,
    frameDir,
    gifPath,
  ], {
    encoding: 'utf8',
    stdio: 'inherit',
  });
  if (convert.status !== 0) {
    process.exit(convert.status || 1);
  }
  console.log('SLOT PREVIEW GIF:', gifPath);
})().catch(error => {
  console.error(error);
  process.exit(1);
});
