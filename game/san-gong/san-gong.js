(function () {
  'use strict';

  let game;
  const ui = new window.CasinoUI({
    title: '三公',
    subtitle: 'SAN GONG · 三张点数比庄闲',
    rules: '每人 3 张牌，A 算 1 点，2–9 按牌面点数，10、J、Q、K 算 10 点。三张牌点数和的个位数决定牌力；三张都是 J/Q/K 时组成“三公”，大于任何点数牌。三公按 3 倍、九点按 2 倍结算。庄家每局轮换，闲家下注后与庄家比牌。',
    onAction(action, value) {
      if (game) game.humanAction(action, value);
    },
  });
  game = new window.BankerGame(ui, {
    mode: 'san-gong',
    title: '三公',
    handSize: 3,
    defaultSeats: 5,
    minSeats: 2,
    maxSeats: 10,
    evaluate: window.PlayRules.evaluateSanGong,
  });
  window.__casinoGame = game;
})();
