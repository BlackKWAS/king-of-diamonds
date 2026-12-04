/* 大厅收藏面板：验证扩展统计、格式和可截图效果。 */
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(
  'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'
);

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1600, height: 1000 },
    });
    await page.goto(pathToFileURL(
      path.join(__dirname, 'index.html')
    ).href);

    const adminText = await page.locator('.profile-row', {
      has: page.locator('.profile-admin-badge'),
    }).textContent();
    assert.match(adminText, /资金 ∞/);
    const gate = page.locator(
      '.profile-row:not(:has(.profile-admin-badge))'
    ).first();
    if (await gate.count()) await gate.click();

    const watermark = await page.evaluate(() => {
      const store = window.CasinoProfiles.getStore();
      const originalId = store.getActiveId();
      const humanId = originalId;
      const first = window.CasinoIdentity.playerUid();
      const admin = store.list().find(profile => profile.role === 'admin');
      store.switch(admin.id);
      const second = window.CasinoIdentity.playerUid();
      store.switch(originalId);
      return {
        first,
        second,
        humanId,
        adminId: admin.id,
        stored: localStorage.getItem(window.CasinoIdentity.playerKey),
      };
    });
    assert.match(watermark.first, /^PUID-[A-F0-9]{16}$/);
    assert.strictEqual(watermark.second, watermark.first);
    assert.notStrictEqual(watermark.first, watermark.humanId);
    assert.notStrictEqual(watermark.first, watermark.adminId);
    assert.strictEqual(watermark.stored, watermark.first);

    const seeded = await page.evaluate(() => {
      const store = window.CasinoProfiles.getStore();
      const profile = store.getActive();
      store.recordHand(profile.id, 'texas-holdem', true, 400, {
        handName: '三条',
        handRank: 80,
      });
      store.recordHand(profile.id, 'texas-holdem', true, 850, {
        handName: '葫芦',
        handRank: 110,
      });
      store.recordHand(profile.id, '5-card-draw', false, 120, {
        handName: '两对',
        handRank: 70,
      });
      return store.getActive().stats;
    });
    assert.strictEqual(seeded.handsPlayed, 3);
    assert.strictEqual(seeded.handsWon, 2);
    assert.strictEqual(seeded.longestWinStreak, 2);
    assert.strictEqual(seeded.bestPot, 850);
    assert.strictEqual(seeded.bestHand.name, '葫芦');

    await page.click('[data-lobby-action="favorites"]');
    await page.waitForSelector('#lobby-collection-modal:not([hidden])');
    const shown = await page.evaluate(() => ({
      hands: document.querySelector('[data-collection-hands]').textContent,
      wins: document.querySelector('[data-collection-wins]').textContent,
      winRate: document.querySelector('[data-collection-win-rate]').textContent,
      bestPot: document.querySelector('[data-collection-best-pot]').textContent,
      streak: document.querySelector('[data-collection-streak]').textContent,
      bestHand: document.querySelector(
        '[data-collection-best-hand]'
      ).textContent,
      bestHandNote: document.querySelector(
        '[data-collection-best-hand-note]'
      ).textContent,
    }));
    assert.deepStrictEqual(shown, {
      hands: '3',
      wins: '2',
      winRate: '胜率 67%',
      bestPot: '850',
      streak: '2',
      bestHand: '葫芦',
      bestHandNote: '德州扑克 · 底池 850',
    });
    await page.screenshot({
      path: path.join(__dirname, 'lobby-collection-preview.png'),
    });

    console.log('COLLECTION UI TEST OK');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
