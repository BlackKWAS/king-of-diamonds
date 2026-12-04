(function () {
  'use strict';

  let game;
  let aiTimer = null;

  function schedule() {
    if (aiTimer) clearTimeout(aiTimer);
    if (window.__SMOKE_PAUSE_AI__) return;
    const active = game && game.actingSeat != null ? game.players[game.actingSeat] : null;
    const delay = window.__SMOKE__ ? 25 : window.CasinoUI.thinkingDelay({
      facing: !!active && game.phase === 'playing',
      pressure: active ? active.hand.length / 17 : 0,
      style: active && active.style ? active.style.key : '',
      round: game ? game.players[0].hand.length : 17,
    });
    aiTimer = setTimeout(function tick() {
      if (!game || !game.aiStep()) return;
      schedule();
    }, delay);
  }

  const ui = new window.CasinoUI({
    title: '斗地主',
    subtitle: 'DOU DIZHU · 三人叫地主',
    rules: '三人使用 54 张牌，每人 17 张并扣 3 张底牌。三家依次叫地主，地主获得底牌，先出完手牌的一方获胜。支持单张、对子、三条、三带一、三带二、顺子、连对、飞机、炸弹和王炸。炸弹与王炸使本局倍数翻倍。',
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
    mode: 'doudizhu',
    defaultSeats: 3,
    minSeats: 3,
    maxSeats: 3,
    jokers: true,
  });
  const baseRender = game.render.bind(game);
  game.render = function () {
    baseRender();
    schedule();
  };
  game.render();
  window.__casinoGame = game;
})();
