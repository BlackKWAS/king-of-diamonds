(function () {
  'use strict';

  let game;
  const ui = new window.CasinoUI({
    title: '斗牛',
    subtitle: 'BULLFIGHT · 五张凑十比牌',
    rules: '每人 5 张牌，从五张中任取三张，点数之和为 10 的倍数即可成牛；另外两张相加的个位数就是牛几，个位为 0 是牛牛。J、Q、K 按 10 点计算。无牛、牛 1–6 为 1 倍，牛 7–9 为 2 倍，牛牛为 3 倍。庄家每局轮换，闲家下注后与庄家单独比牌。',
    onAction(action, value) {
      if (game) game.humanAction(action, value);
    },
  });
  game = new window.BankerGame(ui, {
    mode: 'bull',
    title: '斗牛',
    handSize: 5,
    defaultSeats: 5,
    minSeats: 2,
    maxSeats: 10,
    evaluate: window.PlayRules.evaluateBull,
  });
  window.__casinoGame = game;
})();
