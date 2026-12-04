(function () {
  'use strict';

  let game;
  let aiTimer = null;
  let lastDealtHand = 0;
  let tutorialOpen = false;
  let tutorialStep = 0;
  let tutorialRoot = null;
  let tutorialButton = null;
  let hintCard = null;
  let hintTitle = null;
  let hintDetail = null;
  const TUTORIAL_KEY = 'night-card-room-guandan-tutorial-v1';
  const tutorialSteps = [
    {
      title: '对家是队友',
      body: '你和正对面的玩家是一队。任意一名队友先出完手牌，整个队伍立即获胜。',
    },
    {
      title: '先认识级牌',
      body: '当前打几，那张牌就比 A 大、比王小。顺子、连对和钢板仍按自然点数计算。',
    },
    {
      title: '可以出的牌',
      body: '当前支持单张、对子、三条、三带二、顺子、连对、钢板、炸弹、同花顺和四王。',
    },
    {
      title: '如何接牌',
      body: '接牌必须是同牌型、同张数且点数更大；炸弹可以跨牌型压制普通牌。',
    },
    {
      title: '卡住就点提示',
      body: '“提示”会选中一组建议牌并说明原因。如果队友掌控牌权，也会建议你先不要抢。',
    },
  ];

  function animateGuandanDeal() {
    if (!game || game.phase !== 'playing' || game.handNumber <= 0) return;
    if (game.handNumber === lastDealtHand) return;
    lastDealtHand = game.handNumber;
    const scene = ui.scene;
    const deck = ui.deck;
    if (!scene || !deck) return;
    const sceneRect = scene.getBoundingClientRect();
    const deckRect = deck.getBoundingClientRect();
    const targets = [ui.humanSeat].concat(
      [...scene.querySelectorAll('.shared-seat[data-seat]')]
    );
    const cardBack = getComputedStyle(document.documentElement)
      .getPropertyValue('--card-back-image').trim();
    if (!targets.length || !cardBack) return;

    scene.classList.add('guandan-dealing');
    let remaining = targets.length;
    targets.forEach((target, index) => {
      const targetRect = target.getBoundingClientRect();
      const ghost = document.createElement('div');
      ghost.className = 'shared-flying-card guandan-deal-packet';
      ghost.style.left = (deckRect.left + deckRect.width / 2 -
        sceneRect.left) + 'px';
      ghost.style.top = (deckRect.top + deckRect.height / 2 -
        sceneRect.top) + 'px';
      ghost.style.backgroundImage = cardBack;
      scene.appendChild(ghost);
      const dx = targetRect.left + targetRect.width / 2 -
        (deckRect.left + deckRect.width / 2);
      const dy = targetRect.top + Math.min(targetRect.height * .62, 105) -
        (deckRect.top + deckRect.height / 2);
      const duration = window.__SMOKE__ ? 42 : 480;
      const delay = window.__SMOKE__ ? index * 8 : index * 85;
      const animation = ghost.animate([
        {
          transform: 'translate(-50%, -50%) rotate(-18deg) scale(.78)',
          opacity: .2,
        },
        {
          transform: 'translate(calc(-50% + ' + dx * .54 +
            'px), calc(-50% + ' + dy * .42 +
            'px)) rotate(140deg) scale(.92)',
          opacity: 1,
          offset: .58,
        },
        {
          transform: 'translate(calc(-50% + ' + dx +
            'px), calc(-50% + ' + dy +
            'px)) rotate(360deg) scale(.7)',
          opacity: 0,
        },
      ], {
        duration,
        delay,
        easing: 'cubic-bezier(.2,.7,.28,1)',
        fill: 'forwards',
      });
      window.__guandanDealFlights =
        (window.__guandanDealFlights || 0) + 1;
      const finish = () => {
        ghost.remove();
        remaining--;
        if (!remaining) scene.classList.remove('guandan-dealing');
      };
      animation.finished.then(finish).catch(finish);
    });
  }

  function schedule() {
    if (aiTimer) clearTimeout(aiTimer);
    if (tutorialOpen || window.__SMOKE_PAUSE_AI__ || !game ||
        game.phase !== 'playing' || game.actingSeat === 0) {
      return;
    }
    const active = game.players[game.actingSeat];
    const delay = window.__SMOKE__ ? 25 : window.CasinoUI.thinkingDelay({
      facing: !!game.lastPlay,
      pressure: active ? active.hand.length / 27 : 0,
      style: active && active.style ? active.style.key : '',
      round: Math.max(1, game.players[0].hand.length),
    });
    aiTimer = setTimeout(function tick() {
      if (!game || !game.aiStep()) return;
      schedule();
    }, delay);
  }

  function buildTutorialUI() {
    if (!ui.scene || !ui.settingsButton) return;
    tutorialButton = document.createElement('button');
    tutorialButton.type = 'button';
    tutorialButton.className = 'guandan-tutorial-button';
    tutorialButton.textContent = '教程';
    ui.settingsButton.parentElement.insertBefore(
      tutorialButton,
      ui.settingsButton
    );
    tutorialButton.addEventListener('click', showTutorial);

    tutorialRoot = document.createElement('section');
    tutorialRoot.className = 'guandan-tutorial';
    tutorialRoot.hidden = true;
    tutorialRoot.setAttribute('role', 'dialog');
    tutorialRoot.setAttribute('aria-modal', 'true');
    tutorialRoot.innerHTML = [
      '<div class="guandan-tutorial-card">',
      '  <div class="guandan-tutorial-head">',
      '    <div><p class="eyebrow">QUICK TUTORIAL</p><h2>掼蛋新手教程</h2></div>',
      '    <b class="guandan-tutorial-progress"></b>',
      '  </div>',
      '  <div class="guandan-tutorial-body"><h3></h3><p></p></div>',
      '  <div class="guandan-tutorial-dots"></div>',
      '  <div class="guandan-tutorial-actions">',
      '    <button type="button" data-action="skip">跳过</button>',
      '    <span></span>',
      '    <button type="button" data-action="prev">上一步</button>',
      '    <button type="button" class="primary" data-action="next">下一步</button>',
      '  </div>',
      '</div>',
    ].join('');
    document.body.appendChild(tutorialRoot);
    tutorialRoot.addEventListener('click', event => {
      const action = event.target.dataset.action;
      if (action === 'skip') finishTutorial(false);
      else if (action === 'prev') changeTutorialStep(-1);
      else if (action === 'next') {
        if (tutorialStep >= tutorialSteps.length - 1) finishTutorial(true);
        else changeTutorialStep(1);
      }
    });
    renderTutorialStep();

    hintCard = document.createElement('aside');
    hintCard.className = 'guandan-hint-card';
    hintCard.hidden = true;
    hintCard.setAttribute('aria-live', 'polite');
    hintCard.innerHTML = [
      '<span class="guandan-hint-label">AI提示</span>',
      '<strong class="guandan-hint-title"></strong>',
      '<span class="guandan-hint-detail"></span>',
    ].join('');
    document.body.appendChild(hintCard);
    hintTitle = hintCard.querySelector('.guandan-hint-title');
    hintDetail = hintCard.querySelector('.guandan-hint-detail');
  }

  function renderTutorialStep() {
    if (!tutorialRoot) return;
    const step = tutorialSteps[tutorialStep];
    tutorialRoot.querySelector('.guandan-tutorial-progress').textContent =
      (tutorialStep + 1) + ' / ' + tutorialSteps.length;
    tutorialRoot.querySelector('.guandan-tutorial-body h3').textContent =
      step.title;
    tutorialRoot.querySelector('.guandan-tutorial-body p').textContent =
      step.body;
    const dots = tutorialRoot.querySelector('.guandan-tutorial-dots');
    dots.replaceChildren(...tutorialSteps.map((item, index) => {
      const dot = document.createElement('i');
      dot.className = 'guandan-tutorial-dot' +
        (index === tutorialStep ? ' active' : '');
      return dot;
    }));
    tutorialRoot.querySelector('[data-action="prev"]').disabled =
      tutorialStep === 0;
    tutorialRoot.querySelector('[data-action="next"]').textContent =
      tutorialStep === tutorialSteps.length - 1 ? '开始练习' : '下一步';
  }

  function changeTutorialStep(delta) {
    tutorialStep = Math.max(
      0,
      Math.min(tutorialSteps.length - 1, tutorialStep + delta)
    );
    renderTutorialStep();
  }

  function showTutorial() {
    if (!tutorialRoot) return;
    tutorialOpen = true;
    if (aiTimer) clearTimeout(aiTimer);
    tutorialStep = 0;
    renderTutorialStep();
    tutorialRoot.hidden = false;
  }

  function finishTutorial(startPractice) {
    tutorialRoot.hidden = true;
    tutorialOpen = false;
    try {
      window.localStorage.setItem(TUTORIAL_KEY, '1');
    } catch (error) {
      // 本地存储不可用时，本次页面内仍已完成教程。
    }
    if (startPractice && game && game.phase === 'idle') {
      game.action('start');
    }
    schedule();
  }

  function maybeShowFirstTutorial() {
    const tutorialQuery =
      new URLSearchParams(window.location.search).get('tutorial');
    if (tutorialQuery === '1') {
      showTutorial();
      return;
    }
    if (window.__SMOKE__) return;
    try {
      if (window.localStorage.getItem(TUTORIAL_KEY) === '1') return;
    } catch (error) {
      // 存储不可用时仍显示教程。
    }
    const modal = document.querySelector('.profile-modal[data-required="true"]');
    if (!modal || modal.hidden) {
      showTutorial();
      return;
    }
    const observer = new MutationObserver(() => {
      if (modal.hidden) {
        observer.disconnect();
        showTutorial();
      }
    });
    observer.observe(modal, { attributes: true, attributeFilter: ['hidden'] });
  }

  function renderHintAdvice() {
    if (!hintCard) return;
    const advice = game && game.lastHint;
    const visible = !!advice && game.actingSeat === game.humanSeat &&
      game.phase === 'playing' && !tutorialOpen;
    hintCard.hidden = !visible;
    if (!visible) return;
    hintTitle.textContent = advice.title;
    hintDetail.textContent = advice.detail || '';
  }

  const ui = new window.CasinoUI({
    title: '掼蛋',
    subtitle: 'GUANDAN · FOUR PLAYERS · TWO TEAMS',
    rules: '四人固定，对家为队友；两副牌共 108 张。首版支持常用接牌牌型、级牌、炸弹和同花顺，暂不含进贡、还贡与复杂连升。',
    guandanLayout: true,
    onAction(action, value) {
      if (!game) return;
      game.action(action, value);
      renderHintAdvice();
      schedule();
    },
    onCardClick(index) {
      if (!game) return;
      game.toggleCard(index);
    },
  });

  buildTutorialUI();

  game = new window.GuandanGame(ui);
  const baseRender = game.render.bind(game);
  game.render = function () {
    baseRender();
    if (this.handNumber === 0) lastDealtHand = 0;
    else animateGuandanDeal();
    renderHintAdvice();
    schedule();
  };
  game.render();
  maybeShowFirstTutorial();
  window.__casinoGame = game;
})();
