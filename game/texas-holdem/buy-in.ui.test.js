/* 德州盲注档位与高端筹码的真实入场流程测试。 */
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
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    const lobbyUrl = pathToFileURL(
      path.join(__dirname, '..', 'index.html')
    ).href;
    const texasUrl = pathToFileURL(
      path.join(__dirname, 'index.html')
    ).href;

    /* 按真实流程先在大厅选择管理员，再进入德州买入窗口。 */
    await page.goto(lobbyUrl);
    await page.waitForSelector('.profile-row', { timeout: 10000 });
    await page.locator('.profile-row', {
      has: page.locator('.profile-admin-badge'),
    }).click();
    await page.waitForFunction(() =>
      document.querySelector('.profile-modal')?.hidden === true
    );
    if (pageErrors.length) {
      throw new Error('页面脚本错误：' + pageErrors.join(' | '));
    }

    await page.goto(texasUrl);
    await page.waitForSelector('.texas-buy-in-panel');
    assert.match(
      await page.locator('.texas-buy-in-intro').textContent(),
      /可用资金 ∞/
    );
    const playerCountSelect = page.locator('.texas-player-count-select');
    assert.strictEqual(await playerCountSelect.locator('option').count(), 9);
    assert.strictEqual(await playerCountSelect.inputValue(), '6');
    await playerCountSelect.selectOption('8');

    const levels = page.locator('.texas-blind-level');
    assert.strictEqual(await levels.count(), 6);
    const highLevel = page.locator(
      '.texas-blind-level[data-blind-level="high-roller"]'
    );
    assert.strictEqual(await highLevel.isEnabled(), true);
    assert.match(await highLevel.textContent(), /高级筹码/);
    assert.match(
      await page.locator(
        '.texas-blind-level[data-blind-level="private-high"]'
      ).textContent(),
      /顶级筹码/
    );

    await highLevel.click();
    const range = await page.evaluate(() => {
      const input = document.querySelector(
        '.texas-buy-in-panel input[type="range"]'
      );
      return {
        min: Number(input.min),
        max: Number(input.max),
        intro: document.querySelector('.texas-buy-in-intro').textContent,
        warning: document.querySelector('.texas-buy-in-warning').textContent,
        wallet: document.querySelector('.texas-buy-in-wallet').textContent,
      };
    });
    assert.deepStrictEqual(
      { min: range.min, max: range.max },
      { min: 80000, max: 200000 }
    );
    assert.match(range.intro, /500 \/ 1000/);
    assert.match(range.warning, /高级筹码/);
    assert.match(range.warning, /管理员资金无限/);
    assert.match(range.wallet, /∞/);
    await page.screenshot({
      path: path.join(__dirname, '../texas-blind-levels-preview.png'),
    });

    await page.locator('.texas-buy-in-confirm').click();
    await page.waitForFunction(() =>
      window.__casinoGame &&
      window.__casinoGame.smallBlind === 500 &&
      window.__casinoGame.bigBlind === 1000 &&
      window.__casinoGame.players.length === 8
    );

    const state = await page.evaluate(() => {
      const game = window.__casinoGame;
      const chips = game.ui.chipBreakdown(120000);
      return {
        blindLevelId: game.blindLevelId,
        highStakes: game.highStakes,
        chipMode: game.ui.highStakesChipMode,
        chipValues: chips.map(chip => chip.value),
        rules: game.ui.rules,
        playerCount: game.seatCount,
        playerCountRowHidden: game.ui.playerCountRow.hidden,
        subtitle: game.ui.subtitleNode.textContent,
      };
    });
    assert.strictEqual(state.blindLevelId, 'high-roller');
    assert.strictEqual(state.highStakes, true);
    assert.strictEqual(state.chipMode, true);
    assert.strictEqual(state.playerCount, 8);
    assert.strictEqual(state.playerCountRowHidden, true);
    assert.match(state.subtitle, /8 Players/);
    assert.ok(state.chipValues.length > 0);
    assert.strictEqual(state.chipValues.every(value => value >= 50), true);
    assert.match(state.rules, /500 \/ 1000/);

    const statState = await page.evaluate(() => {
      const ui = window.__casinoGame.ui;
      const store = window.CasinoProfiles.getStore(window.localStorage);
      const before = store.getActive().stats.handsPlayed;
      const settled = {
        phase: 'settled',
        pot: 360,
        playerRank: '当前牌型：葫芦',
        seats: [{ winner: true }],
        result: {
          winners: [0],
          awards: [{ amount: 360, winners: [0] }],
        },
      };
      ui.profileSettlementOpen = false;
      ui.recordProfileHand(settled);
      const afterFirst = store.getActive().stats.handsPlayed;
      ui.recordProfileHand(settled);
      return {
        before,
        afterFirst,
        afterDuplicate: store.getActive().stats.handsPlayed,
        bestPot: store.getActive().stats.bestPot,
        bestHand: store.getActive().stats.bestHand.name,
        longestWinStreak: store.getActive().stats.longestWinStreak,
      };
    });
    assert.strictEqual(statState.afterFirst, statState.before + 1);
    assert.strictEqual(statState.afterDuplicate, statState.afterFirst);
    assert.strictEqual(statState.bestPot, 360);
    assert.strictEqual(statState.bestHand, '葫芦');
    assert.ok(statState.longestWinStreak >= 1);

    console.log('TEXAS BLIND UI TEST OK');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
