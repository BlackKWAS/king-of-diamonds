/* 斗牛与三公共用的庄家轮换、下注和比牌状态机。 */
(function (global) {
  'use strict';

  const Cards = global.CasinoCards;
  const STYLES = [
    { key: 'balanced', label: '均衡', bet: 20 },
    { key: 'tight', label: '保守', bet: 10 },
    { key: 'aggressive', label: '激进', bet: 40 },
    { key: 'bluffer', label: '冒险', bet: 30 },
  ];

  class BankerGame {
    constructor(ui, options) {
      const config = options || {};
      this.ui = ui;
      this.mode = config.mode || 'bull';
      this.evaluate = config.evaluate;
      this.title = config.title || '比牌';
      this.handSize = config.handSize || 5;
      this.startChips = 5000;
      this.minimumBet = 10;
      this.defaultSeats = config.defaultSeats || 5;
      this.minSeats = config.minSeats || 2;
      this.maxSeats = config.maxSeats || 10;
      this.seatCount = this.defaultSeats;
      this.players = this.createPlayers();
      this.dealer = -1;
      this.round = 0;
      this.phase = 'idle';
      this.pot = 0;
      this.bets = [];
      this.results = [];
      this.logs = [];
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
        result: null,
        bankrupt: false,
        won: 0,
        style: index === 0 ? null : STYLES[(index - 1) % STYLES.length],
      }));
    }

    log(text) {
      this.logs.push(text);
      if (this.logs.length > 220) this.logs.shift();
    }

    nextAny(from) {
      for (let step = 1; step <= this.players.length; step++) {
        const index = (from + step + this.players.length) % this.players.length;
        if (!this.players[index].bankrupt && this.players[index].chips >= this.minimumBet) {
          return index;
        }
      }
      return null;
    }

    snapBet(value, maximum) {
      const capped = Math.max(this.minimumBet, Math.min(maximum, Number(value) || this.minimumBet));
      return Math.floor(capped / 10) * 10;
    }

    maxWager(seat, bankerSeat) {
      const dealer = bankerSeat == null ? this.dealer : bankerSeat;
      if (dealer < 0 || seat === dealer) return 0;
      const banker = this.players[dealer];
      const opponents = Math.max(1, this.players.filter(player => !player.bankrupt).length - 1);
      // 最高倍数为 3 倍净胜，另退回本金；预留庄家最多赔付 4 倍总下注。
      const safe = Math.floor((banker.chips / (opponents * 3)) / 10) * 10;
      return Math.max(0, Math.min(200, safe, this.players[seat].chips));
    }

    startRound(requestedBet) {
      if (this.phase === 'reveal') return;
      this.players.forEach(player => { player.bankrupt = player.chips < this.minimumBet; });
      if (this.players[0].bankrupt ||
          this.players.filter(player => !player.bankrupt).length < 2) {
        this.phase = 'over';
        this.log('可继续的玩家不足，游戏结束');
        this.render();
        return;
      }
      this.dealer = this.nextAny(this.dealer);
      const active = this.players.filter(player => !player.bankrupt);
      if (this.dealer == null || active.length < 2) {
        this.phase = 'over';
        this.log('庄家筹码不足，游戏结束');
        this.render();
        return;
      }
      this.round++;
      this.results = [];
      this.bets = this.players.map(() => 0);
      this.pot = 0;
      const deck = Cards.shuffle(Cards.createDeck());
      this.players.forEach(player => {
        player.cards = [];
        player.bet = 0;
        player.result = null;
        player.won = 0;
      });
      active.forEach(player => {
        if (player.index === this.dealer) return;
        const maximum = this.maxWager(player.index, this.dealer);
        let requested = player.isHuman
          ? this.snapBet(requestedBet, maximum)
          : this.snapBet(player.style ? player.style.bet : 20, maximum);
        if (maximum < this.minimumBet) requested = 0;
        const paid = Math.min(player.chips, requested);
        player.bet = paid;
        player.chips -= paid;
        this.pot += paid;
      });
      active.forEach(player => {
        player.cards = deck.splice(0, this.handSize);
      });
      this.phase = 'reveal';
      this.log('第 ' + this.round + ' 局：' + this.players[this.dealer].name +
        ' 坐庄，桌上注额 ' + this.pot);
      this.render();
    }

    reveal() {
      if (this.phase !== 'reveal') return false;
      const banker = this.players[this.dealer];
      const bankerResult = this.evaluate(banker.cards);
      let remainingPot = this.pot;
      const awards = [];
      this.players.forEach(player => {
        if (player.bankrupt || player.index === this.dealer || !player.cards.length) return;
        const result = this.evaluate(player.cards);
        player.result = result;
        const comparison = Cards.compareEvaluations(result, bankerResult);
        let payout = 0;
        if (comparison > 0) {
          const requestedPayout = player.bet * ((result.multiplier || 1) + 1);
          payout = requestedPayout;
          if (payout > remainingPot) {
            banker.chips -= payout - remainingPot;
            payout = requestedPayout;
            remainingPot = 0;
          } else {
            remainingPot -= payout;
          }
          player.won = payout;
          player.chips += payout;
          awards.push(player.name + '「' + result.name + '」赢 ' + payout);
        } else if (comparison === 0) {
          payout = Math.min(remainingPot, player.bet);
          player.chips += payout;
          remainingPot -= payout;
          awards.push(player.name + '与庄家同点，退回 ' + payout);
        } else {
          awards.push(player.name + '「' + result.name + '」输 ' + player.bet);
        }
      });
      banker.result = bankerResult;
      banker.chips += remainingPot;
      banker.won = remainingPot;
      this.log('庄家 ' + banker.name + '：' + bankerResult.name + '；' + awards.join('；'));
      this.pot = 0;
      this.phase = 'settled';
      this.players.forEach(player => { player.bankrupt = player.chips < this.minimumBet; });
      this.render();
      return true;
    }

    humanAction(action, value) {
      if (action === 'setPlayers') {
        this.setPlayerCount(value);
        return;
      }
      if (action === 'restart') {
        this.players = this.createPlayers();
        this.dealer = -1;
        this.round = 0;
        this.phase = 'idle';
        this.pot = 0;
        this.bets = [];
        this.results = [];
        this.log('重新开桌，筹码恢复到 ' + this.startChips);
        this.render();
        return;
      }
      if (action === 'start') {
        this.startRound(value);
        return;
      }
      if (action === 'reveal') this.reveal();
    }

    setPlayerCount(count) {
      const next = Math.max(this.minSeats, Math.min(this.maxSeats, Number(count) || this.seatCount));
      this.seatCount = next;
      this.players = this.createPlayers();
      this.dealer = -1;
      this.round = 0;
      this.phase = 'idle';
      this.pot = 0;
      this.bets = [];
      this.results = [];
      this.log('重新组局：' + next + ' 人桌');
      this.render();
    }

    state() {
      const actions = [];
      const settled = this.phase === 'settled';
      const previewDealer = ['idle', 'over', 'settled'].includes(this.phase)
        ? this.nextAny(this.dealer) : this.dealer;
      const humanIsBanker = previewDealer === 0;
      const humanMaximum = previewDealer >= 0 ? this.maxWager(0, previewDealer) : 50;
      if (this.phase === 'idle' || this.phase === 'over' || settled) {
        const start = {
          action: 'start',
          label: settled || this.phase === 'idle' ? '下一局' : '再来一局',
          kind: 'blue',
        };
        if (!humanIsBanker && humanMaximum >= this.minimumBet) {
          start.input = {
            caption: '你的下注（庄家不参与下注）',
            min: this.minimumBet,
            max: humanMaximum,
            step: 10,
            value: this.snapBet(20, humanMaximum),
          };
        }
        actions.push(start);
        actions.push({ action: 'restart', label: '重新开桌' });
      } else if (this.phase === 'reveal') {
        actions.push({ action: 'reveal', label: '开牌比大小', kind: 'blue' });
      }
      const banker = this.dealer >= 0 ? this.players[this.dealer] : null;
      const bankerResult = banker && banker.cards.length ? this.evaluate(banker.cards) : null;
      return {
        phase: this.phase,
        phaseLabel: settled ? '比牌结算' :
          (this.phase === 'reveal' ? '等待开牌' : this.title),
        status: '第 ' + this.round + ' 局 · 庄家 ' +
          (banker ? banker.name : '未定') + ' · 庄家轮换',
        progress: ['轮庄', '下注', '发牌', '结算'],
        progressIndex: this.phase === 'reveal' ? 2 : (settled ? 3 : 1),
        playerCounts: { min: this.minSeats, max: this.maxSeats, current: this.seatCount },
        hint: this.phase === 'reveal'
          ? '下注已完成，点击开牌查看所有牌型'
          : (settled ? '本局结束，可以继续下一局' : '点击下一局，庄家外玩家下注'),
        pot: this.pot,
        potLabel: '桌上注额',
        dealer: this.dealer,
        seats: this.players.map(player => {
          const result = player.cards.length ? this.evaluate(player.cards) : null;
          return {
            name: player.name,
            chips: player.chips,
            bankrupt: player.bankrupt,
            active: player.index === this.dealer && this.phase === 'reveal',
            winner: player.won > 0,
            folded: false,
            allIn: false,
            styleLabel: player.style ? player.style.label : '',
            label: (player.index === this.dealer ? '庄家' : '闲家') +
              (player.bet ? ' · 下注 ' + player.bet : '') +
              ((settled || player.isHuman) && result ? ' · ' + result.name : ''),
            cards: player.cards.map(card => ({
              card,
              faceUp: settled || player.isHuman,
            })),
          };
        }),
        community: [],
        communityLabel: '',
        playerCardsLabel: '你的' + this.handSize + '张牌' +
          (this.players[0].bet ? ' · 下注 ' + this.players[0].bet : ''),
        playerRank: this.players[0].cards.length
          ? '当前牌型：' + this.evaluate(this.players[0].cards).name
          : '',
        cardsClickable: false,
        selectedCards: [],
        turn: this.phase === 'reveal'
          ? '等待开牌'
          : (settled ? '本局结束' : '等待开局'),
        actions,
        logs: this.logs,
      };
    }

    render() {
      this.ui.render(this.state());
    }
  }

  global.BankerGame = BankerGame;
})(window);
