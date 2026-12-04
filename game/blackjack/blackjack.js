(function () {
  'use strict';

  const Cards = window.CasinoCards;
  const STYLES = [
    { key: 'balanced', label: '均衡', hitSoft17: true, threshold: 17 },
    { key: 'tight', label: '保守', hitSoft17: false, threshold: 16 },
    { key: 'aggressive', label: '激进', hitSoft17: true, threshold: 18 },
    { key: 'bluffer', label: '冒险', hitSoft17: true, threshold: 17, randomHit: .12 },
  ];

  class BlackjackGame {
    constructor(ui) {
      this.ui = ui;
      this.startChips = 5000;
      this.bet = 20;
      this.lastHumanBet = this.bet;
      this.seatCount = 5;
      this.logs = [];
      this.phase = 'idle';
      this.round = 0;
      this.players = this.createPlayers();
      this.dealer = [];
      this.deck = [];
      this.turn = null;
      this.render();
    }

    createPlayers() {
      return Array.from({ length: this.seatCount }, (_, index) => ({
        index,
        name: index === 0 ? '你' : '玩家' + index,
        isHuman: index === 0,
        chips: this.startChips,
        cards: [],
        bet: 0,
        done: false,
        outcome: '',
        bankrupt: false,
        style: index === 0 ? null : STYLES[(index - 1) % STYLES.length],
      }));
    }

    log(text) {
      this.logs.push(text);
      if (this.logs.length > 200) this.logs.shift();
    }

    cardValue(card) {
      if (card.rank === 'A') return 11;
      if (card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') return 10;
      return Number(card.rank);
    }

    total(hand) {
      let total = hand.reduce((sum, card) => sum + this.cardValue(card), 0);
      let aces = hand.filter(card => card.rank === 'A').length;
      while (total > 21 && aces > 0) {
        total -= 10;
        aces--;
      }
      return total;
    }

    isNatural(hand) {
      return hand.length === 2 && this.total(hand) === 21;
    }

    startRound(humanBet) {
      if (this.phase === 'playing' || this.phase === 'dealer') return;
      const requested = humanBet == null
        ? Math.min(this.lastHumanBet, this.players[0].chips)
        : Number(humanBet);
      if (!Number.isInteger(requested) || requested < this.bet ||
          requested % 10 !== 0 || requested > this.players[0].chips) return;
      this.lastHumanBet = requested;
      this.round++;
      this.deck = Cards.shuffle(Cards.createDeck());
      this.dealer = [];
      this.players.forEach(player => {
        const wager = player.isHuman ? requested : this.bet;
        player.cards = [];
        player.bet = 0;
        player.done = false;
        player.outcome = '';
        if (player.chips < wager) player.bankrupt = true;
        if (!player.bankrupt) {
          player.bet = wager;
          player.chips -= wager;
        }
      });
      const active = this.players.filter(player => !player.bankrupt);
      if (!active.length) {
        this.phase = 'over';
        this.log('所有玩家筹码不足，重新开桌');
        this.render();
        return;
      }
      for (let pass = 0; pass < 2; pass++) {
        active.forEach(player => player.cards.push(this.deck.pop()));
        this.dealer.push(this.deck.pop());
      }
      this.log('第 ' + this.round + ' 局：你下注 ' + requested +
        '，AI 每人下注 ' + this.bet);
      const dealerNatural = this.isNatural(this.dealer);
      active.forEach(player => {
        if (this.isNatural(player.cards)) {
          player.done = true;
          player.outcome = dealerNatural ? 'Push' : 'Blackjack';
        }
      });
      if (dealerNatural) {
        this.log('庄家拿到 Blackjack');
        this.resolveDealer(true);
        return;
      }
      this.phase = 'playing';
      this.turn = this.nextPlayer(-1);
      if (this.turn == null) this.resolveDealer();
      else this.render();
    }

    nextPlayer(from) {
      for (let step = 1; step <= this.players.length; step++) {
        const index = (from + step) % this.players.length;
        const player = this.players[index];
        if (!player.bankrupt && !player.done) return index;
      }
      return null;
    }

    hit(seat) {
      const player = this.players[seat];
      if (!player || player.done) return;
      player.cards.push(this.deck.pop());
      const total = this.total(player.cards);
      this.log(player.name + '要牌，共 ' + total + ' 点');
      this.ui.showBubble(seat, '要牌 · ' + total);
      if (total >= 21) {
        player.done = true;
        player.outcome = total > 21 ? '爆牌' : '21 点';
      }
      this.afterPlayerAction(seat);
    }

    stand(seat) {
      const player = this.players[seat];
      if (!player || player.done) return;
      player.done = true;
      player.outcome = '停牌';
      this.log(player.name + '停牌');
      this.ui.showBubble(seat, '停牌');
      this.afterPlayerAction(seat);
    }

    afterPlayerAction(seat) {
      const next = this.nextPlayer(seat);
      if (next == null) {
        this.resolveDealer();
      } else {
        this.turn = next;
        this.render();
      }
    }

    resolveDealer(force) {
      this.phase = 'dealer';
      if (!force) {
        while (this.total(this.dealer) < 17) {
          this.dealer.push(this.deck.pop());
          this.log('庄家补一张牌');
        }
      }
      const dealerTotal = this.total(this.dealer);
      this.players.forEach(player => {
        if (player.bankrupt || !player.cards.length) return;
        const playerTotal = this.total(player.cards);
        const playerNatural = this.isNatural(player.cards);
        const dealerNatural = this.isNatural(this.dealer);
        if (playerTotal > 21) {
          player.outcome = '输';
        } else if (playerNatural && !dealerNatural) {
          player.outcome = 'Blackjack';
          player.chips += Math.floor(player.bet * 2.5);
        } else if (dealerTotal > 21 || playerTotal > dealerTotal) {
          player.outcome = playerNatural ? 'Blackjack' : '赢';
          player.chips += playerNatural ? Math.floor(player.bet * 2.5) : player.bet * 2;
        } else if (playerTotal === dealerTotal) {
          player.outcome = '平局';
          player.chips += player.bet;
        } else {
          player.outcome = '输';
        }
        if (player.chips < this.bet) player.bankrupt = true;
      });
      this.log('庄家 ' + dealerTotal + ' 点，本局结算');
      this.phase = 'settled';
      this.turn = null;
      this.render();
    }

    aiStep() {
      if (this.phase !== 'playing' || this.turn == null) return false;
      const player = this.players[this.turn];
      if (!player || player.isHuman) return false;
      const total = this.total(player.cards);
      const style = player.style || STYLES[0];
      const shouldHit = total < style.threshold ||
        (total === 17 && style.hitSoft17 && player.cards.some(card => card.rank === 'A')) ||
        (style.randomHit && Math.random() < style.randomHit && total < 19);
      if (shouldHit) this.hit(this.turn);
      else this.stand(this.turn);
      return true;
    }

    humanAction(action) {
      if (this.phase !== 'playing' || this.turn !== 0) return false;
      if (action === 'hit') this.hit(0);
      else if (action === 'stand') this.stand(0);
      else return false;
      return true;
    }

    action(action, value) {
      if (action === 'setPlayers') {
        this.setPlayerCount(Number(value));
        return;
      }
      if (action === 'deal') this.startRound(value);
      else if (action === 'restart') {
        this.players = this.createPlayers();
        this.lastHumanBet = this.bet;
        this.phase = 'idle';
        this.round = 0;
        this.log('重新开桌，筹码恢复到 ' + this.startChips);
        this.render();
      } else {
        this.humanAction(action);
      }
    }

    setPlayerCount(count) {
      const next = Math.max(2, Math.min(10, Number(count) || this.seatCount));
      this.seatCount = next;
      this.players = this.createPlayers();
      this.dealer = [];
      this.phase = 'idle';
      this.round = 0;
      this.turn = null;
      this.lastHumanBet = this.bet;
      this.log('重新组局：' + next + ' 人桌');
      this.render();
    }

    state() {
      const visibleDealer = this.phase === 'settled' || this.phase === 'dealer';
      const dealerTotal = this.total(
        this.dealer.filter((card, index) => visibleDealer || index === 0)
      );
      const active = this.turn != null ? this.players[this.turn] : null;
      const actions = [];
      const humanBetMax = this.players[0].chips;
      const humanBetValue = Math.min(humanBetMax, Math.max(this.bet, this.lastHumanBet));
      if (this.phase === 'idle' || this.phase === 'over') {
        if (humanBetMax >= this.bet) {
          actions.push({
            action: 'deal',
            label: '发牌',
            kind: 'blue',
            input: {
              caption: '你的下注（10 的倍数）',
              min: this.bet,
              max: humanBetMax,
              step: 10,
              value: humanBetValue,
            },
          });
        }
        actions.push({ action: 'restart', label: '重新开桌' });
      } else if (this.phase === 'settled') {
        if (humanBetMax >= this.bet) {
          actions.push({
            action: 'deal',
            label: '下一局',
            kind: 'blue',
            input: {
              caption: '你的下注（10 的倍数）',
              min: this.bet,
              max: humanBetMax,
              step: 10,
              value: humanBetValue,
            },
          });
        }
        actions.push({ action: 'restart', label: '重新开桌' });
      } else if (this.phase === 'playing' && this.turn === 0) {
        actions.push({ action: 'hit', label: '要牌' });
        actions.push({ action: 'stand', label: '停牌', kind: 'blue' });
      }
      return {
        phase: this.phase,
        phaseLabel: this.phase === 'settled' ? '本局结算' :
          (this.phase === 'playing' ? '玩家行动' : '21 点'),
        status: '第 ' + this.round + ' 局 · 你的注 ' +
          (this.players[0].bet || this.bet) +
          ' · 庄家' + (visibleDealer ? ' ' + dealerTotal + ' 点' : '暗牌'),
        progress: ['下注', '玩家行动', '庄家结算', '下一局'],
        progressIndex: this.phase === 'playing' ? 1 :
          (this.phase === 'dealer' ? 2 : (this.phase === 'settled' ? 3 : 0)),
        playerCounts: { min: 2, max: 10, current: this.seatCount },
        hint: active ? (active.isHuman ? '轮到你：要牌或停牌' : active.name + ' 思考中…') :
          (this.phase === 'settled' ? '本局结束，可以继续下一局' : '点击发牌开始'),
        pot: this.players.reduce((sum, player) => sum + player.bet, 0),
        potLabel: '桌上注额',
        dealer: null,
        seats: this.players.map(player => ({
          name: player.name,
          chips: player.chips,
          bankrupt: player.bankrupt,
          active: this.turn === player.index,
          folded: false,
          allIn: false,
          styleLabel: player.style ? player.style.label : '',
          label: player.cards.length ? this.total(player.cards) + ' 点' +
            (player.outcome ? ' · ' + player.outcome : '') : '',
          cards: player.cards.map(card => ({ card, faceUp: true })),
        })),
        community: this.dealer.map((card, index) => ({
          card,
          faceUp: visibleDealer || index === 0,
        })),
        communityLabel: '庄家 · ' + (visibleDealer ? dealerTotal + ' 点' : '暗牌'),
        playerCardsLabel: this.players[0].cards.length ?
          '你的手牌 · ' + this.total(this.players[0].cards) + ' 点' : '你的手牌',
        playerRank: this.players[0].outcome || '',
        turn: active ? (active.isHuman ? '轮到你' : active.name + ' 行动中') : '等待发牌',
        actions,
        logs: this.logs,
      };
    }

    render() {
      this.ui.render(this.state());
    }
  }

  let game;
  let aiTimer = null;
  function schedule() {
    if (aiTimer) clearTimeout(aiTimer);
    if (window.__SMOKE_PAUSE_AI__) return;
    const active = game && game.turn != null ? game.players[game.turn] : null;
    const delay = window.__SMOKE__ ? 25 : window.CasinoUI.thinkingDelay({
      facing: game && game.turn != null,
      pressure: active ? game.total(active.cards) / 21 : 0,
      style: active && active.style ? active.style.key : '',
      round: 1,
    });
    aiTimer = setTimeout(function tick() {
      if (!game || !game.aiStep()) return;
      schedule();
    }, delay);
  }

  const ui = new window.CasinoUI({
    title: '21 点',
    subtitle: 'BLACKJACK · 庄家 17 点停牌',
    chipDragBetting: true,
    blackjackLayout: true,
    rules: '每人下注 20，初始筹码 5000。A 可算 1 或 11；Blackjack 赔付 3:2，普通胜局 1:1，平局退回下注。当前原型不包含分牌、加倍与保险。',
    onAction(action, value) {
      if (game) {
        game.action(action, value);
        schedule();
      }
    },
  });
  game = new BlackjackGame(ui);
  const originalRender = game.render.bind(game);
  game.render = function () {
    originalRender();
    schedule();
  };
  game.render();
  window.__casinoGame = game;
})();
