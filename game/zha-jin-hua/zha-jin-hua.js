(function () {
  'use strict';

  const Cards = window.CasinoCards;
  const AI_STYLES = [
    { key: 'balanced', label: '均衡', fold: .44, raise: .3, bluff: .06, look: .36, shove: .01 },
    { key: 'tight', label: '保守', fold: .72, raise: .17, bluff: .01, look: .6, shove: .003 },
    { key: 'aggressive', label: '激进', fold: .2, raise: .56, bluff: .15, look: .25, shove: .025 },
    { key: 'bluffer', label: '诈唬', fold: .32, raise: .39, bluff: .36, look: .3, shove: .015 },
  ];

  class ZhaJinHuaGame {
    constructor(ui) {
      this.ui = ui;
      this.startChips = 5000;
      this.ante = 10;
      this.baseStake = 10;
      this.maxRounds = 6;
      this.seatCount = 4 + Math.floor(Math.random() * 3);
      this.logs = [];
      this.players = this.createPlayers();
      this.dealer = -1;
      this.phase = 'idle';
      this.handNumber = 0;
      this.pot = 0;
      this.currentStake = this.baseStake;
      this.raiseCount = 0;
      this.round = 0;
      this.actingSeat = null;
      this.deck = [];
      this.result = null;
      this.render();
    }

    createPlayers() {
      return Array.from({ length: this.seatCount }, (_, index) => ({
        index,
        name: index === 0 ? '你' : '玩家' + index,
        isHuman: index === 0,
        chips: this.startChips,
        cards: [],
        folded: false,
        allIn: false,
        bankrupt: false,
        seen: false,
        committed: 0,
        roundPaid: 0,
        acted: false,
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
      player.committed += paid;
      player.roundPaid += paid;
      this.pot += paid;
      if (!player.chips) player.allIn = true;
      return paid;
    }

    required(player) {
      return this.currentStake * (player.seen ? 2 : 1);
    }

    callAmount(player) {
      return Math.max(0, this.required(player) - player.roundPaid);
    }

    startHand() {
      if (this.phase === 'betting') return;
      this.players.forEach(player => { player.bankrupt = player.chips < this.ante; });
      const available = this.players.filter(player => !player.bankrupt && player.chips >= this.ante);
      if (available.length < 2 || this.players[0].chips < this.ante) {
        this.phase = 'over';
        this.log('可用玩家不足，牌局结束');
        this.render();
        return;
      }
      this.handNumber++;
      this.round = 1;
      this.phase = 'betting';
      this.deck = Cards.shuffle(Cards.createDeck());
      this.pot = 0;
      this.currentStake = this.baseStake;
      this.raiseCount = 0;
      this.result = null;
      this.players.forEach(player => {
        player.cards = [];
        player.folded = player.bankrupt || player.chips < this.ante;
        player.allIn = false;
        player.seen = false;
        player.committed = 0;
        player.roundPaid = 0;
        player.acted = false;
        player.won = 0;
      });
      this.dealer = this.nextAny(this.dealer);
      this.players.forEach(player => {
        if (!player.folded) {
          this.pay(player, this.ante);
          player.cards = this.deck.splice(0, 3);
        }
      });
      this.actingSeat = this.nextLive(this.dealer);
      this.log('第 ' + this.handNumber + ' 手炸金花：每人底注 ' + this.ante +
        '，闷牌跟注为 ' + this.currentStake + '，看牌后翻倍');
      if (this.actingSeat == null) this.showdown();
      else this.render();
    }

    look(seat) {
      const player = this.players[seat];
      if (!player || player.folded || player.seen || player.allIn) return false;
      player.seen = true;
      this.log(player.name + '看牌');
      this.ui.showBubble(seat, '看牌');
      this.render();
      return true;
    }

    actPlayer(seat, action, value) {
      const player = this.players[seat];
      if (!player || player.folded || player.allIn) return false;
      const toCall = this.callAmount(player);
      if (action === 'look') return this.look(seat);
      if (action === 'fold') {
        player.folded = true;
        this.log(player.name + '弃牌');
        this.ui.showBubble(seat, '弃牌');
      } else if (action === 'call') {
        const paid = this.pay(player, toCall);
        if (paid <= 0) return false;
        player.acted = true;
        this.log(player.name + '跟注 ' + paid + (player.allIn ? '（All-in）' : ''));
        this.ui.showBubble(seat, '跟注 ' + paid);
      } else if (action === 'raise') {
        if (this.raiseCount >= 3) return false;
        const factor = player.seen ? 2 : 1;
        const maximumStake = Math.floor((player.roundPaid + player.chips) / factor / 10) * 10;
        const requested = Number(value);
        const desiredStake = Number.isFinite(requested) && requested > this.currentStake
          ? requested
          : this.currentStake + this.baseStake;
        const targetStake = Math.min(desiredStake, maximumStake);
        if (targetStake <= this.currentStake) return false;
        this.currentStake = targetStake;
        this.raiseCount++;
        const need = Math.max(0, this.required(player) - player.roundPaid);
        const paid = this.pay(player, need);
        if (paid <= 0) return false;
        player.acted = true;
        this.live().forEach(other => {
          if (other !== player && !other.allIn) other.acted = false;
        });
        this.log(player.name + '加注，闷牌注额升到 ' + this.currentStake);
        this.ui.showBubble(seat, '加注 · 注额 ' + this.currentStake);
      } else if (action === 'allin') {
        const paid = this.pay(player, player.chips);
        if (paid <= 0) return false;
        player.allIn = true;
        player.acted = true;
        this.log(player.name + ' All-in ' + player.committed);
        this.ui.showBubble(seat, 'All-in · ' + player.committed);
      } else {
        return false;
      }
      if (this.live().length === 1) {
        this.settleFold(this.live()[0]);
      } else if (this.roundClosed()) {
        this.endRound();
      } else {
        this.actingSeat = this.nextLive(seat);
        this.render();
      }
      return true;
    }

    roundClosed() {
      return this.live().filter(player => !player.allIn)
        .every(player => player.acted && this.callAmount(player) === 0);
    }

    endRound() {
      if (this.live().length === 1) {
        this.settleFold(this.live()[0]);
      } else if (this.round >= this.maxRounds) {
        this.showdown();
      } else {
        this.round++;
        this.raiseCount = 0;
        this.live().forEach(player => {
          player.roundPaid = 0;
          player.acted = false;
        });
        this.actingSeat = this.nextLive(this.dealer);
        this.log('进入第 ' + this.round + ' 轮，注额基准 ' + this.currentStake);
        if (this.actingSeat == null) this.showdown();
        else this.render();
      }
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
      const result = Cards.awardPots(this.players, cards => Cards.evaluateZhaJinHua(cards));
      this.players.forEach(player => { player.bankrupt = player.chips < this.ante; });
      this.result = result;
      const firstAward = result.awards && result.awards[0];
      const winner = firstAward && firstAward.winners && firstAward.winners[0];
      if (Number.isInteger(winner) && this.ui) {
        const evaluation = Cards.evaluateZhaJinHua(this.players[winner].cards);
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

    strength(player) {
      const ev = Cards.evaluateZhaJinHua(player.cards);
      if (!ev) return 0;
      const base = ev.category / 6;
      const kicker = (ev.tiebreak[0] || 2) / 14 * .12;
      return Math.min(1, base + kicker);
    }

    aiStep() {
      if (this.actingSeat == null || this.players[this.actingSeat].isHuman ||
          this.phase !== 'betting') return false;
      const player = this.players[this.actingSeat];
      const style = player.style || AI_STYLES[0];
      if (!player.seen && Math.random() < style.look) {
        return this.look(player.index);
      }
      const value = this.strength(player);
      const toCall = this.callAmount(player);
      const weak = value < .3;
      const strong = value > .55;
      let action = 'call';
      if (weak && Math.random() < style.fold) action = 'fold';
      else if (strong && Math.random() < style.shove) action = 'allin';
      else if (this.raiseCount < 3 && strong && Math.random() < style.raise) action = 'raise';
      else if (this.raiseCount < 3 && Math.random() < style.bluff) action = 'raise';
      else if (player.chips < toCall) action = strong ? 'allin' : 'fold';
      return this.actPlayer(player.index, action) ||
        this.actPlayer(player.index, 'call') ||
        this.actPlayer(player.index, 'fold');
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
      } else if (this.actingSeat === 0 && this.phase === 'betting') {
        this.actPlayer(0, action, value);
      }
    }

    setPlayerCount(count) {
      const next = Math.max(4, Math.min(10, Number(count) || this.seatCount));
      this.seatCount = next;
      this.players = this.createPlayers();
      this.dealer = -1;
      this.phase = 'idle';
      this.handNumber = 0;
      this.pot = 0;
      this.currentStake = this.baseStake;
      this.raiseCount = 0;
      this.round = 0;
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
        const me = active;
        const toCall = this.callAmount(me);
        if (!me.seen) actions.push({ action: 'look', label: '看牌', kind: 'blue' });
        actions.push({
          action: 'call',
          label: '跟注 ' + Math.min(toCall, me.chips),
          kind: 'blue',
          disabled: me.chips <= 0,
        });
        const factor = me.seen ? 2 : 1;
        const maximumStake = Math.floor((me.roundPaid + me.chips) / factor / 10) * 10;
        const minimumStake = this.currentStake + this.baseStake;
        if (this.raiseCount < 3 && maximumStake > this.currentStake) {
          actions.push({
            action: 'raise',
            label: '加注 / 全下',
            input: {
              caption: '注额（向上拖到底全下）',
              min: Math.min(minimumStake, maximumStake),
              max: maximumStake,
              step: 10,
              value: Math.min(minimumStake, maximumStake),
            },
          });
        }
        actions.push({ action: 'fold', label: '弃牌', kind: 'danger' });
      }
      const winners = this.result ? new Set(this.result.winners || []) : new Set();
      return {
        phase: this.phase,
        phaseLabel: settled ? '结算' : (this.phase === 'betting' ? '第 ' + this.round + ' 轮' : '炸金花'),
        status: '第 ' + this.handNumber + ' 手 · 底注 ' + this.ante +
          ' · 闷注 ' + this.currentStake + ' / 看牌 ' + (this.currentStake * 2),
        progress: ['1', '2', '3', '4', '5', '6', '结算'],
        progressIndex: settled ? 6 : Math.max(0, this.round - 1),
        playerCounts: { min: 4, max: 10, current: this.seatCount },
        hint: active ? (active.isHuman ?
          ('轮到你：' + (active.seen ? '已看牌，需付 ' : '闷牌，可先看牌；本轮需付 ') +
            this.callAmount(active) + ' · 底池 ' + this.pot) :
          active.name + ' 思考中…') :
          (settled ? '本手结束' : '点击开始下一手'),
        pot: this.pot,
        currentBet: this.currentStake,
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
            (settled ? Cards.evaluateZhaJinHua(player.cards).name :
              (player.seen ? '已看牌' : '闷牌')),
          cards: player.cards.map(card => ({
            card,
            faceUp: settled || player.isHuman && player.seen,
          })),
        })),
        community: [],
        communityLabel: '',
        playerCardsLabel: '你的三张牌',
        playerRank: this.players[0].cards.length && this.players[0].seen ?
          '当前牌型：' + Cards.evaluateZhaJinHua(this.players[0].cards).name :
          '闷牌中 · 看牌后显示牌型',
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
      pressure: active && active.chips > 0 ? game.currentStake / active.chips : 0,
      style: active && active.style ? active.style.key : '',
      round: game ? game.round : 1,
    });
    aiTimer = setTimeout(function tick() {
      if (!game || !game.aiStep()) return;
      schedule();
    }, delay);
  }

  const ui = new window.CasinoUI({
    title: '炸金花',
    subtitle: 'THREE-CARD · 闷牌与看牌',
    enableFan: true,
    voiceAnnouncements: true,
    rules: '每人初始筹码 5000，底注 10。牌型从大到小为豹子、同花顺、金花、顺子、对子、单张。闷牌跟注为当前注额，看牌后需付双倍。每手最多 6 轮，可看牌、跟注、加注或弃牌；长按加注按钮向上拖到底会自动全下。',
    onAction(action, value) {
      if (game) {
        game.action(action, value);
        schedule();
      }
    },
  });
  game = new ZhaJinHuaGame(ui);
  const baseRender = game.render.bind(game);
  game.render = function () {
    baseRender();
    schedule();
  };
  game.render();
  window.__casinoGame = game;
})();
