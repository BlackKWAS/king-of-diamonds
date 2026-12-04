(function () {
  'use strict';

  let game;
  let aiTimer = null;

  function schedule() {
    if (aiTimer) clearTimeout(aiTimer);
    if (window.__SMOKE_PAUSE_AI__) return;
    const active = game && game.actingSeat != null ? game.players[game.actingSeat] : null;
    const delay = window.__SMOKE__ ? 25 : window.CasinoUI.thinkingDelay({
      facing: !!(game && game.lastPlay),
      pressure: active ? active.hand.length / 20 : 0,
      style: active && active.style ? active.style.key : '',
      round: game ? Math.max(1, game.players[0].hand.length) : 1,
    });
    aiTimer = setTimeout(function tick() {
      if (!game || !game.aiStep()) return;
      schedule();
    }, delay);
  }

  const ui = new window.CasinoUI({
    title: '跑得快',
    subtitle: 'PAO DE KUAI · 快节奏接牌',
    rules: '使用无王牌组，2–4 人平均发牌，2 最大。可出单张、对子、三条、三带一、三带二、顺子、连对、飞机和炸弹；炸弹使本局筹码翻倍。先出完手牌者赢得底池。',
    onAction(action, value) {
      if (!game) return;
      game.action(action, value);
      schedule();
    },
    onCardClick(index) {
      if (!game) return;
      game.toggleCard(index);
    },
  });

  game = new window.ClimbingGame(ui, {
    mode: 'pao-de-kuai',
    defaultSeats: 3,
    minSeats: 2,
    maxSeats: 4,
    jokers: false,
  });
  const baseRender = game.render.bind(game);
  game.render = function () {
    baseRender();
    schedule();
  };
  game.render();
  window.__casinoGame = game;
})();
