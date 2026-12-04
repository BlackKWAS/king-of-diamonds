(function () {
  'use strict';

  const Cards = window.CasinoCards;
  const AI_STYLES = [
    { key: 'balanced', label: '均衡', fold: .42, raise: .32, bluff: .05, shove: .012 },
    { key: 'tight', label: '保守', fold: .7, raise: .18, bluff: .01, shove: .004 },
    { key: 'aggressive', label: '激进', fold: .18, raise: .58, bluff: .14, shove: .025 },
    { key: 'bluffer', label: '诈唬', fold: .3, raise: .4, bluff: .34, shove: .015 },
  ];

  class StudGame {
    constructor(ui) {
      this.ui = ui;
      this.startChips = 5000;
      this.ante = 10;
      this.bet = 20;
      this.seatCount = 2;
      this.logs = [];
      this.players = this.createPlayers();
      this.dealer = -1;
      this.phase = 'idle';
      this.handNumber = 0;
      this.street = 0;
      this.deck = [];
      this.pot = 0;
      this.currentBet = 0;
      this.minRaise = this.bet;
      this.raises = 0;
      this.actingSeat = null;
      this.result = null;
      this.render();
    }

    createPlayers() {
      return Array.from({ length: this.seatCount }, (_, index) => ({
        index,
        name: index === 0 ? '你' : '法国赌神皮尔卡松 ' + index,
        isHuman: index === 0,
        chips: this.startChips,
        entries: [],
        cards: [],
        bet: 0,
        committed: 0,
        folded: false,
        allIn: false,
        acted: false,
        bankrupt: false,
        won: 0,
        style: index === 0 ? null : AI_STYLES[(index - 1) % AI_STYLES.length],
      }));
    }

    log(text) {
      this.logs.push(text);
      if (this.logs.length > 240) this.logs.shift();
    }

    live() { return this.players.filter(player => !player.folded && !player.bankrupt); }

    nextLive(from) {
      for (let step = 1; step <= this.players.length; step++) {
        const player = this.players[(from + step) % this.players.length];
        if (!player.folded && !player.bankrupt && !player.allIn) return player.index;
      }
      return null;
    }

    nextAny(from) {
      for (let step = 1; step <= this.players.length; step++) {
        const player = this.players[(from + step) % this.players.length];
        if (!player.bankrupt) return player.index;
      }
      return null;
    }

    pay(player, amount) {
      const paid = Math.min(player.chips, Math.max(0, amount));
      player.chips -= paid;
      player.bet += paid;
      player.committed += paid;
      this.pot += paid;
      if (!player.chips) player.allIn = true;
      return paid;
    }

    startHand() {
      if (['street', 'settled'].includes(this.phase) && this.phase !== 'settled') return;
      if (this.phase === 'street') return;
      this.players.forEach(player => { player.bankrupt = player.chips < this.ante; });
      const canPlay = this.players.filter(player => player.chips >= this.ante && !player.bankrupt);
      if (canPlay.length < 2 || this.players[0].chips < this.ante) {
        this.phase = 'over';
        this.log('可用玩家不足，牌局结束');
        this.render();
        return;
      }
      this.handNumber++;
      this.street = 1;
      this.phase = 'street';
      this.deck = Cards.shuffle(Cards.createDeck());
      this.pot = 0;
      this.currentBet = 0;
      this.minRaise = this.bet;
      this.raises = 0;
      this.result = null;
      this.players.forEach(player => {
        player.entries = [];
        player.cards = [];
        player.bet = 0;
        player.committed = 0;
        player.folded = player.bankrupt || player.chips < this.ante;
        player.allIn = false;
        player.acted = false;
        player.won = 0;
      });
      this.dealer = this.nextAny(this.dealer);
      this.players.forEach(player => {
        if (player.folded) return;
        this.pay(player, this.ante);
      });
      let seat = this.nextAny(this.dealer);
      for (let count = 0; count < this.seatCount; count++) {
        if (!this.players[seat].folded) {
          this.players[seat].entries.push({ card: this.deck.pop(), faceUp: false });
        }
        seat = (seat + 1) % this.seatCount;
      }
      seat = this.nextAny(this.dealer);
      for (let count = 0; count < this.seatCount; count++) {
        if (!this.players[seat].folded) {
          this.players[seat].entries.push({ card: this.deck.pop(), faceUp: true });
        }
        seat = (seat + 1) % this.seatCount;
      }
      this.actingSeat = this.nextLive(this.dealer);
      this.log('第 ' + this.handNumber + ' 手梭哈：底注 ' + this.ante +
        '，首张暗牌和一张明牌已发');
      if (this.actingSeat == null) this.dealOutRemaining();
      else this.render();
    }

    callAmount(player) { return Math.max(0, this.currentBet - player.bet); }
    raiseTarget(player) {
      return Math.min(player.chips + player.bet, Math.max(this.currentBet + this.minRaise, this.bet));
    }

    bettingClosed() {
      return this.live().filter(player => !player.allIn)
        .every(player => player.acted && player.bet === this.currentBet);
    }

    actPlayer(seat, action, value) {
      const player = this.players[seat];
      if (!player || player.folded || player.allIn) return false;
      const toCall = this.callAmount(player);
      if (action === 'check') {
        if (toCall) return false;
        player.acted = true;
        this.log(player.name + '过牌');
        this.ui.showBubble(seat, '过牌');
      } else if (action === 'call') {
        if (toCall <= 0) return false;
        const paid = this.pay(player, toCall);
        player.acted = true;
        this.log(player.name + '跟注 ' + paid + (player.allIn ? '（All-in）' : ''));
        this.ui.showBubble(seat, '跟注 ' + paid);
      } else if (action === 'raise') {
        const requested = value == null ? this.raiseTarget(player) : Number(value);
        if (!Number.isInteger(requested) || requested % 10 !== 0) return false;
        const target = Math.min(player.chips + player.bet,
          Math.max(this.currentBet + this.minRaise, requested));
        if (target <= this.currentBet) return false;
        const previous = this.currentBet;
        this.pay(player, target - player.bet);
        this.currentBet = player.bet;
        this.minRaise = Math.max(this.bet, this.currentBet - previous);
        this.raises++;
        player.acted = true;
        this.live().forEach(other => {
          if (other !== player && !other.allIn) other.acted = false;
        });
        this.log(player.name + '加注到 ' + this.currentBet);
        this.ui.showBubble(seat, '加注到 ' + this.currentBet);
      } else if (action === 'allin') {
        const previous = this.currentBet;
        this.pay(player, player.chips);
        player.allIn = true;
        player.acted = true;
        if (player.bet > previous) {
          this.currentBet = player.bet;
          this.minRaise = Math.max(this.bet, this.currentBet - previous);
          this.raises++;
          this.live().forEach(other => {
            if (other !== player && !other.allIn) other.acted = false;
          });
        }
        this.log(player.name + ' All-in ' + player.bet);
        this.ui.showBubble(seat, 'All-in · ' + player.bet);
      } else if (action === 'fold') {
        player.folded = true;
        this.log(player.name + '弃牌');
        this.ui.showBubble(seat, '弃牌');
      } else {
        return false;
      }

      if (this.live().length === 1) {
        this.settleFold(this.live()[0]);
      } else if (this.bettingClosed()) {
        this.endStreet();
      } else {
        this.actingSeat = this.nextLive(seat);
        this.render();
      }
      return true;
    }

    dealNextStreet() {
      this.street++;
      this.players.forEach(player => {
        player.bet = 0;
        player.acted = false;
      });
      this.currentBet = 0;
      this.minRaise = this.bet;
      this.raises = 0;
      let seat = this.nextAny(this.dealer);
      for (let count = 0; count < this.seatCount; count++) {
        const player = this.players[seat];
        if (!player.folded && player.entries.length < 5) {
          player.entries.push({ card: this.deck.pop(), faceUp: true });
        }
        seat = (seat + 1) % this.seatCount;
      }
      this.log('第 ' + this.street + ' 张牌：明牌下注轮');
      this.actingSeat = this.nextLive(this.dealer);
      if (this.actingSeat == null) this.dealOutRemaining();
      else this.render();
    }

    endStreet() {
      if (this.live().length === 1) {
        this.settleFold(this.live()[0]);
      } else if (this.street >= 4) {
        this.showdown();
      } else {
        this.dealNextStreet();
      }
    }

    dealOutRemaining() {
      while (this.street < 4) {
        this.street++;
        let seat = this.nextAny(this.dealer);
        for (let count = 0; count < this.seatCount; count++) {
          const player = this.players[seat];
          if (!player.folded && player.entries.length < 5) {
            player.entries.push({ card: this.deck.pop(), faceUp: true });
          }
          seat = (seat + 1) % this.seatCount;
        }
      }
      this.showdown();
    }

    settleFold(winner) {
      winner.chips += this.pot;
      winner.won = this.pot;
      this.log(winner.name + '赢得底池 ' + this.pot);
      this.result = { winners: [winner.index], awards: [{ amount: this.pot, winners: [winner.index] }] };
      this.pot = 0;
      this.phase = 'settled';
      this.actingSeat = null;
      this.render();
    }

    showdown() {
      this.players.forEach(player => {
        player.cards = player.entries.map(entry => entry.card);
      });
      const result = Cards.awardPots(this.players, cards => Cards.evaluate5(cards));
      this.players.forEach(player => {
        player.bankrupt = player.chips < this.ante;
        if (player.entries.length === 5) player.cards = player.entries.map(entry => entry.card);
      });
      this.result = result;
      const firstAward = result.awards && result.awards[0];
      const winner = firstAward && firstAward.winners && firstAward.winners[0];
      if (Number.isInteger(winner) && this.ui) {
        const evaluation = Cards.evaluate5(this.players[winner].cards);
        if (evaluation) this.ui.playDealerHandVoice(evaluation, winner);
      }
      this.log('摊牌：' + result.awards.map(award => {
        const names = award.winners.map(index => this.players[index].name).join('、');
        return names + '「' + award.name + '」赢 ' + award.amount;
      }).join('；'));
      this.pot = 0;
      this.phase = 'settled';
      this.actingSeat = null;
      this.render();
    }

    aiValue(player) {
      if (player.entries.length >= 5) {
        const ev = Cards.evaluate5(player.entries.map(entry => entry.card));
        return ev ? ev.category / 8 : 0;
      }
      const values = player.entries.map(entry => Cards.value(entry.card));
      const counts = new Map();
      values.forEach(value => counts.set(value, (counts.get(value) || 0) + 1));
      const pair = Math.max(0, ...counts.values()) >= 2;
      return Math.min(.8, (pair ? .48 : 0) + Math.max(...values) / 35);
    }

    aiStep() {
      if (this.actingSeat == null || this.players[this.actingSeat].isHuman ||
          this.phase !== 'street') return false;
      const player = this.players[this.actingSeat];
      const style = player.style || AI_STYLES[0];
      const strength = this.aiValue(player);
      const toCall = this.callAmount(player);
      const weak = strength < .32;
      const strong = strength > .56;
      const canRaise = this.raiseTarget(player) > this.currentBet;
      let action;
      if (toCall > 0) {
        if (weak && Math.random() < style.fold) action = 'fold';
        else if (strong && Math.random() < style.shove) action = 'allin';
        else if (canRaise && strong && Math.random() < style.raise) action = 'raise';
        else if (canRaise && Math.random() < style.bluff) action = 'raise';
        else if (player.chips + player.bet < this.currentBet && strong) action = 'allin';
        else if (player.chips + player.bet < this.currentBet) action = 'fold';
        else action = 'call';
      } else {
        if (canRaise &&
            ((strong && Math.random() < style.raise) || Math.random() < style.bluff)) {
          action = 'raise';
        }
        else if (strong && Math.random() < style.shove) action = 'allin';
        else action = 'check';
      }
      if (this.actPlayer(player.index, action, this.raiseTarget(player))) return true;
      if (toCall > 0 && player.chips >= toCall) return this.actPlayer(player.index, 'call');
      if (toCall > 0 && player.chips > 0) return this.actPlayer(player.index, 'allin');
      return this.actPlayer(player.index, toCall > 0 ? 'fold' : 'check');
    }

    action(action, value) {
      if (action === 'setPlayers') {
        this.setPlayerCount(Number(value));
        return;
      }
      if (action === 'start') this.startHand();
      else if (action === 'restart') {
        this.players = this.createPlayers();
        this.dealer = -1;
        this.phase = 'idle';
        this.handNumber = 0;
        this.pot = 0;
        this.result = null;
        this.log('重新开桌，筹码恢复到 ' + this.startChips);
        this.render();
      } else if (this.actingSeat === 0 && this.phase === 'street') {
        this.actPlayer(0, action,
          value != null ? Number(value) : this.raiseTarget(this.players[0]));
      }
    }

    setPlayerCount(count) {
      const next = Math.max(2, Math.min(10, Number(count) || this.seatCount));
      this.seatCount = next;
      this.players = this.createPlayers();
      this.dealer = -1;
      this.phase = 'idle';
      this.handNumber = 0;
      this.street = 0;
      this.pot = 0;
      this.currentBet = 0;
      this.actingSeat = null;
      this.result = null;
      this.log('重新组局：' + next + ' 人桌');
      this.render();
    }

    state() {
      const active = this.actingSeat == null ? null : this.players[this.actingSeat];
      const settled = this.phase === 'settled';
      const actions = [];
      if (this.phase === 'idle' || this.phase === 'over') {
        actions.push({ action: 'start', label: '开始下一手', kind: 'blue' });
        actions.push({ action: 'restart', label: '重新开桌' });
      } else if (settled) {
        actions.push({
          action: 'start',
          label: '下一手',
          kind: 'blue',
          disabled: this.players[0].chips < this.ante,
        });
        actions.push({ action: 'restart', label: '重新开桌' });
      } else if (active && active.isHuman) {
        const toCall = this.callAmount(active);
        if (toCall === 0) actions.push({ action: 'check', label: '过牌', kind: 'blue' });
        else actions.push({
          action: 'call',
          label: '跟注 ' + Math.min(toCall, active.chips),
          kind: 'blue',
          disabled: active.chips <= 0,
        });
        const target = this.raiseTarget(active);
        const minimumTarget = Math.max(this.currentBet + this.minRaise, this.bet);
        const maximumTarget = active.chips + active.bet;
        if (maximumTarget > active.bet) {
          actions.push({
            action: 'raise',
            label: '加注 / 全下',
            input: {
              caption: '加注到（向上拖到底全下）',
              min: Math.min(minimumTarget, maximumTarget),
              max: maximumTarget,
              step: 10,
              value: target,
            },
          });
        }
        actions.push({ action: 'fold', label: '弃牌', kind: 'danger' });
      }
      const winners = this.result ? new Set(this.result.winners || []) : new Set();
      return {
        phase: this.phase,
        phaseLabel: settled ? '结算' : (this.phase === 'street' ? '第 ' + this.street + ' 轮' : '梭哈'),
        status: '第 ' + this.handNumber + ' 手 · 第 ' + this.street +
          ' 轮 · 当前注 ' + this.currentBet,
        progress: ['起手', '第 3 张', '第 4 张', '第 5 张', '摊牌'],
        progressIndex: settled ? 4 : Math.max(0, this.street - 1),
        playerCounts: { min: 2, max: 10, current: this.seatCount },
        hint: active ? (active.isHuman ?
          ('轮到你：' + (this.callAmount(active) > 0 ?
            '跟注 ' + this.callAmount(active) + '，或长按拖动加注' :
            '过牌，或长按拖动加注') + ' · 底池 ' + this.pot) :
          active.name + ' 思考中…') :
          (settled ? '本手结束' : '点击开始下一手'),
        pot: this.pot,
        currentBet: this.currentBet,
        dealer: this.dealer,
        seats: this.players.map(player => ({
          name: player.name,
          chips: player.chips,
          folded: player.folded,
          allIn: player.allIn,
          bankrupt: player.bankrupt,
          active: this.actingSeat === player.index,
          winner: winners.has(player.index) || player.won > 0,
          styleLabel: player.style ? player.style.label : '',
          label: player.folded ? '已弃牌' :
            (player.entries.length === 5 ?
              (Cards.evaluate5(player.entries.map(entry => entry.card)) || {}).name || '' :
              (player.entries.length ? '已看 ' + player.entries.length + ' 张' : '')),
          cards: player.entries.map((entry, index) => ({
            card: entry.card,
            faceUp: settled || player.isHuman || entry.faceUp || index === 0 && settled,
          })),
        })),
        community: [],
        communityLabel: '',
        playerCardsLabel: '你的五张梭哈牌',
        playerRank: this.players[0].entries.length === 5 ?
          ('当前牌型：' + Cards.evaluate5(this.players[0].entries.map(entry => entry.card)).name) :
          ('已发 ' + this.players[0].entries.length + ' 张 · 等待后续明牌'),
        turn: active ? (active.isHuman ? '轮到你' : active.name + ' 行动中') : '等待开局',
        actions,
        logs: this.logs,
      };
    }

    render() { this.ui.render(this.state()); }
  }

  let game;
  let aiTimer = null;
  function schedule() {
    if (aiTimer) clearTimeout(aiTimer);
    if (window.__SMOKE_PAUSE_AI__) return;
    const active = game && game.actingSeat != null ? game.players[game.actingSeat] : null;
    const delay = window.__SMOKE__ ? 25 : window.CasinoUI.thinkingDelay({
      facing: !!active && game.callAmount(active) > 0,
      pressure: active && active.chips > 0 ? game.currentBet / active.chips : 0,
      style: active && active.style ? active.style.key : '',
      round: game ? game.street : 1,
    });
    aiTimer = setTimeout(function tick() {
      if (!game || !game.aiStep()) return;
      schedule();
    }, delay);
  }

  const ui = new window.CasinoUI({
    title: '梭哈',
    subtitle: 'FIVE-CARD STUD · 一亮一暗',
    voiceAnnouncements: true,
    rules: '每人初始筹码 5000，每手先下底注 10。依次发一张暗牌、一张明牌，再补三张明牌，每补一张进行一轮下注。可过牌、跟注、加注或弃牌；长按加注按钮向上拖到底会自动全下。最终用五张牌比大小，筹码按投入额分配主池与边池。',
    onAction(action, value) {
      if (game) {
        game.action(action, value);
        schedule();
      }
    },
  });
  game = new StudGame(ui);
  const baseRender = game.render.bind(game);
  game.render = function () {
    baseRender();
    schedule();
  };
  game.render();
  window.__casinoGame = game;
})();
