/* 录制大厅平面推筹码背景，生成 1920×1200、60 FPS 无缝循环视频。 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const root = __dirname;

(async () => {
  const frameDir = path.join(root, 'frames');
  fs.mkdirSync(frameDir, { recursive: true });
  for (const file of fs.readdirSync(frameDir)) {
    if (file.endsWith('.jpg')) fs.unlinkSync(path.join(frameDir, file));
  }
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--mute-audio', '--disable-background-timer-throttling'],
  });
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1200 },
  });
  await page.goto(pathToFileURL(
    path.join(root, 'animation.html')
  ).href, { waitUntil: 'load' });
  await page.waitForSelector('body[data-ready="true"]');
  const session = await page.context().newCDPSession(page);
  const frames = [];
  let writing = Promise.resolve();
  session.on('Page.screencastFrame', event => {
    const filename = 'frame-' + String(frames.length).padStart(4, '0') + '.jpg';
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
  await page.waitForTimeout(10500);
  await session.send('Page.stopScreencast');
  await writing;
  await browser.close();
  fs.writeFileSync(
    path.join(root, 'frames.json'),
    JSON.stringify(frames, null, 2)
  );

  const python = 'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe';
  const result = spawnSync(python, [
    path.join(root, 'encode.py'),
    root,
  ], { encoding: 'utf8', stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
})().catch(error => {
  console.error(error);
  process.exit(1);
});
