/* 大厅手牌动画：在减少动态效果模式下验证真实位移动画，而非瞬移。 */
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(
  'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'
);

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 1600, height: 1000 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await page.goto(pathToFileURL(
      path.join(__dirname, '..', 'index.html')
    ).href);
    const profile = page.locator(
      '.profile-row:not(:has(.profile-admin-badge))'
    ).first();
    if (await profile.count()) await profile.click();
    await page.waitForSelector('.hero-fan-card');

    const transforms = () => page.evaluate(() =>
      [...document.querySelectorAll('.hero-fan-card')]
        .map(card => getComputedStyle(card).transform)
    );
    const before = await transforms();
    await page.click('.hero-card-stack');
    const animations = await page.evaluate(() =>
      [...document.querySelectorAll('.hero-fan-card')]
        .reduce((sum, card) => sum + card.getAnimations().length, 0)
    );
    await page.evaluate(() => {
      document.querySelectorAll('.hero-fan-card').forEach(card => {
        const animation = card.getAnimations()[0];
        if (!animation) return;
        animation.pause();
        animation.currentTime = 80;
      });
    });
    await page.waitForTimeout(20);
    const middle = await transforms();
    await page.evaluate(() => {
      document.querySelectorAll('.hero-fan-card').forEach(card => {
        const animation = card.getAnimations()[0];
        if (animation) animation.finish();
      });
    });
    await page.waitForTimeout(20);
    const after = await transforms();

    assert.ok(animations > 0, '没有创建位移动画');
    assert.strictEqual(
      await page.evaluate(() => window.__lobbyFanState.visibleCount),
      1,
      '第一次点击没有进入开扇第一步'
    );
    assert.notDeepStrictEqual(middle, before, '80ms 时牌面没有移动');
    assert.deepStrictEqual(
      middle.slice(0, 4),
      before.slice(0, 4),
      '第一步误展开了最上面的牌之前的牌'
    );
    assert.notStrictEqual(
      middle[4],
      before[4],
      '第一步没有先展开最上面的 A♦'
    );
    assert.notDeepStrictEqual(after, middle, '480ms 后没有到达新位置');
    assert.notStrictEqual(after[4], middle[4], '最上面的 A♦ 没有完成展开');
    assert.strictEqual(
      await page.evaluate(() =>
        window.matchMedia('(prefers-reduced-motion: reduce)').matches),
      true,
      '测试环境没有启用减少动态效果'
    );

    // 后续四步都应只移动刚露出的下一张牌，不能仍被上一张盖住。
    for (const expectedIndex of [3, 2, 1, 0]) {
      const beforeStep = await transforms();
      await page.click('.hero-card-stack');
      const stepAnimations = await page.evaluate(() =>
        [...document.querySelectorAll('.hero-fan-card')]
          .reduce((sum, card) => sum + card.getAnimations().length, 0)
      );
      assert.ok(stepAnimations > 0, '下一张开扇没有创建位移动画');
      await page.evaluate(() => {
        document.querySelectorAll('.hero-fan-card').forEach(card => {
          card.getAnimations().forEach(animation => animation.finish());
        });
      });
      await page.waitForTimeout(20);
      const afterStep = await transforms();
      const changed = afterStep
        .map((transform, index) => transform === beforeStep[index] ? -1 : index)
        .filter(index => index >= 0);
      assert.deepStrictEqual(
        changed,
        [expectedIndex],
        '本次开扇没有只露出下一张牌'
      );
    }
    assert.strictEqual(
      await page.evaluate(() => window.__lobbyFanState.visibleCount),
      5,
      '第五次开扇后没有展开五张牌'
    );
    assert.strictEqual(
      await page.evaluate(() => window.__lobbyFanState.arcMode),
      true,
      '第五次开扇后没有进入圆弧'
    );
    assert.strictEqual(
      new Set(await transforms()).size,
      5,
      '展开五张后仍有牌重叠在同一位置'
    );

    console.log('LOBBY CARD FAN ANIMATION OK');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
