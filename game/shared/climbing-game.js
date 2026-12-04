/* 斗地主与跑得快共用的登牌状态机。 */
(function (global) {
  'use strict';

  const Cards = global.CasinoCards;
  const Rules = global.PlayRules;
  const STYLES = [
    { key: 'balanced', label: '均衡' },
    { key: 'tight', label: '保守' },
    { key: 'aggressive', label: '激进' },
    { key: 'bluffer', label: '诈唬' },
  ];

  class ClimbingGame {
    constructor(ui, options) {
      const config = options || {};
      this.ui = ui;
      this.mode = config.mode || 'doudizhu';
      this.startChips = 5000;
      this.ante = 10;
      this.baseStake = 20;
      this.defaultSeats = config.defaultSeats || 3;
      this.minSeats = config.minSeats || this.defaultSeats;
      this.maxSeats = config.maxSeats || this.defaultSeats;
      this.useJokers = !!config.jokers;
      this.seatCount = this.defaultSeats;
      this.players = this.createPlayers();
      this.dealer = -1;
      this.phase = 'idle';
      this.handNumber = 0;
      this.landlord = -1;
      this.bidTurn = null;
      this.bidPasses = 0;
      this.bottomCards = [];
      this.pot = 0;
      this.multiplier = 1;
      this.actingSeat = null;
      this.selected = [];
      this.lastPlay = null;
      this.passCount = 0;
      this.logs = [];
      this.winner = -1;
      this.render();
    }

    createPlayers() {
      return Array.from({ length: this.seatCount }, (_, index) => ({
        index,
        name: index === 0 ? '你' : '玩家' + index,
        isHuman: index === 0,
        chips: this.startChips,
        hand: [],
        style: index === 0 ? null : STYLES[(index - 1) % STYLES.length],
        bankrupt: false,
        won: 0,
      }));
    }

    log(text) {
      this.logs.push(text);
      if (this.logs.length > 220) this.logs.shift();
    }

    nextAny(from) {
      for (let step = 1; step <= this.players.length; step++) {
        const index = (from + step + this.players.length) % this.players.length;
        if (!this.players[index].bankrupt) return index;
      }
      return null;
    }

    sortHand(player) {
      player.hand.sort((a, b) =>
        Rules.climbValue(a) - Rules.climbValue(b) ||
        String(a.suit).localeCompare(String(b.suit)));
    }

    startHand() {
      if (['bidding', 'playing'].includes(this.phase)) return;
      this.players.forEach(player => { player.bankrupt = player.chips < this.ante; });
      if (this.players[0].bankrupt ||
          this.players.filter(player => !player.bankrupt).length < 2) {
        this.phase = 'over';
        this.log('可继续的玩家不足，游戏结束');
        this.render();
        return;
      }
      this.handNumber++;
      this.selected = [];
      this.lastPlay = null;
      this.passCount = 0;
      this.winner = -1;
      this.multiplier = 1;
      this.bottomCards = [];
      this.pot = 0;
      const deck = Cards.shuffle(Cards.createDeck({ jokers: this.useJokers }));
      this.players.forEach(player => { player.hand = []; player.won = 0; });
      const activeSeats = this.players
        .filter(player => !player.bankrupt)
        .map(player => player.index);
      const handSize = this.mode === 'doudizhu'
        ? 17
        : Math.floor(deck.length / Math.max(1, activeSeats.length));
      for (let round = 0; round < handSize; round++) {
        activeSeats.forEach(index => {
          if (deck.length) this.players[index].hand.push(deck.pop());
        });
      }
      this.players.forEach(player => this.sortHand(player));
      this.dealer = this.nextAny(this.dealer);
      if (this.mode === 'doudizhu') {
        this.bottomCards = deck.splice(-3);
        this.landlord = -1;
        this.bidPasses = 0;
        this.bidTurn = this.nextAny(this.dealer);
        this.actingSeat = this.bidTurn;
        this.phase = 'bidding';
        this.log('第 ' + this.handNumber + ' 手：三家依次叫地主，底牌已扣下');
      } else {
        activeSeats.forEach(index => {
          const paid = Math.min(this.players[index].chips, this.ante);
          this.players[index].chips -= paid;
          this.pot += paid;
        });
        const starter = activeSeats.find(index =>
          this.players[index].hand.some(card => card.id === '3S')) || this.nextAny(this.dealer);
        this.actingSeat = starter;
        this.phase = 'playing';
        this.log('第 ' + this.handNumber + ' 手：' + this.players[starter].name + ' 先出');
      }
      this.render();
    }

    bidStrength(player) {
      const values = player.hand.map(Rules.climbValue);
      let score = values.filter(value => value >= 15).length * .16;
      if (values.includes(16) && values.includes(17)) score += .42;
      const counts = new Map();
      values.forEach(value => counts.set(value, (counts.get(value) || 0) + 1));
      score += [...counts.values()].filter(count => count >= 4).length * .3;
      score += Math.max(...values) / 17 * .14;
      return Math.min(1, score);
    }

    bid(seat, callLord) {
      if (this.phase !== 'bidding' || this.bidTurn !== seat) return false;
      const player = this.players[seat];
      if (callLord) {
        this.landlord = seat;
        player.hand.push(...this.bottomCards);
        this.sortHand(player);
        this.bottomCards = [];
        this.phase = 'playing';
        this.actingSeat = seat;
        this.log(player.name + '叫地主，获得三张底牌');
        this.ui.showBubble(seat, '叫地主');
        this.render();
        return true;
      }
      this.bidPasses++;
      this.log(player.name + '不叫');
      this.ui.showBubble(seat, '不叫');
      if (this.bidPasses >= this.players.filter(item => !item.bankrupt).length) {
        const fallback = this.nextAny(this.dealer);
        this.landlord = fallback;
        this.players[fallback].hand.push(...this.bottomCards);
        this.sortHand(this.players[fallback]);
        this.bottomCards = [];
        this.phase = 'playing';
        this.actingSeat = fallback;
        this.log('三家都不叫，由 ' + this.players[fallback].name + ' 坐庄');
      } else {
        this.bidTurn = this.nextAny(seat);
        this.actingSeat = this.bidTurn;
      }
      this.render();
      return true;
    }

    toggleCard(index) {
      if (this.phase !== 'playing' || this.actingSeat !== 0) return;
      const hand = this.players[0].hand;
      if (index < 0 || index >= hand.length) return;
      const found = this.selected.indexOf(index);
      if (found >= 0) this.selected.splice(found, 1);
      else this.selected.push(index);
      this.render();
    }

    selectedCards() {
      return this.selected
        .slice()
        .sort((a, b) => a - b)
        .map(index => this.players[0].hand[index])
        .filter(Boolean);
    }

    removeCards(seat, cards) {
      const ids = new Set(cards.map(card => card.id));
      this.players[seat].hand = this.players[seat].hand.filter(card => !ids.has(card.id));
    }

    playCards(seat, cards) {
      if (this.phase !== 'playing' || this.actingSeat !== seat) return false;
      const handIds = new Set(this.players[seat].hand.map(card => card.id));
      if (!cards.length || cards.some(card => !handIds.has(card.id))) return false;
      const combo = Rules.classifyPlay(cards);
      if (!combo || !Rules.canBeat(combo, this.lastPlay && this.lastPlay.combo)) return false;
      this.removeCards(seat, cards);
      this.lastPlay = { seat, cards: cards.slice(), combo };
      this.passCount = 0;
      this.selected = [];
      if (combo.type === 'bomb' || combo.type === 'rocket') {
        this.multiplier *= 2;
        this.log('炸弹！本局倍数提高到 ×' + this.multiplier);
      }
      this.log(this.players[seat].name + '出' + combo.name + '：' +
        cards.map(card => card.rank).join(' '));
      this.ui.showBubble(seat, combo.name);
      if (!this.players[seat].hand.length) {
        this.settle(seat);
        return true;
      }
      this.actingSeat = this.nextAny(seat);
      this.render();
      return true;
    }

    pass(seat) {
      if (this.phase !== 'playing' || this.actingSeat !== seat ||
          !this.lastPlay || this.lastPlay.seat === seat) return false;
      this.passCount++;
      this.log(this.players[seat].name + '不要');
      this.ui.showBubble(seat, '不要');
      const activeCount = this.players.filter(player => !player.bankrupt).length;
      if (this.passCount >= activeCount - 1) {
        const leader = this.lastPlay.seat;
        this.lastPlay = null;
        this.passCount = 0;
        this.actingSeat = leader;
        this.log('其他玩家都不要，' + this.players[leader].name + '重新领出');
      } else {
        this.actingSeat = this.nextAny(seat);
      }
      this.render();
      return true;
    }

    settle(winner) {
      this.phase = 'settled';
      this.actingSeat = null;
      this.winner = winner;
      const champion = this.players[winner];
      if (this.mode === 'doudizhu') {
        const landlordWon = winner === this.landlord;
        const stake = this.baseStake * this.multiplier;
        if (landlordWon) {
          this.players.forEach(player => {
            if (player.index === this.landlord) return;
            const paid = Math.min(player.chips, stake);
            player.chips -= paid;
            champion.chips += paid;
          });
        } else {
          this.players.forEach(player => {
            if (player.index === winner) return;
            const farmer = player.index !== this.landlord;
            if (!farmer) {
              const paid = Math.min(player.chips, stake);
              player.chips -= paid;
              champion.chips += paid;
            }
          });
          this.players.filter(player => player.index !== this.landlord &&
            player.index !== winner).forEach(player => {
            const paid = Math.min(this.players[this.landlord].chips, stake);
            this.players[this.landlord].chips -= paid;
            player.chips += paid;
          });
        }
        this.pot = 0;
        this.log((landlordWon ? '地主' : '农民') + '获胜，倍数 ×' + this.multiplier);
      } else {
        champion.chips += this.pot;
        const basePrize = this.pot;
        const extraPerPlayer = (this.multiplier - 1) * this.ante;
        let extra = 0;
        this.players.forEach(player => {
          if (player.index === winner) return;
          const paid = Math.min(player.chips, extraPerPlayer);
          player.chips -= paid;
          extra += paid;
        });
        champion.chips += extra;
        this.log(champion.name + '率先出完，赢得 ' + (basePrize + extra) +
          (this.multiplier > 1 ? '（炸弹 ×' + this.multiplier + '）' : ''));
        this.pot = 0;
      }
      champion.won = 1;
      this.players.forEach(player => { player.bankrupt = player.chips < this.ante; });
      this.render();
    }

    hint() {
      if (this.actingSeat !== 0) return false;
      const move = Rules.chooseMove(
        this.players[0].hand,
        this.lastPlay && this.lastPlay.combo,
        'balanced'
      );
      if (!move) return false;
      const ids = new Set(move.map(card => card.id));
      this.selected = this.players[0].hand
        .map((card, index) => (ids.has(card.id) ? index : -1))
        .filter(index => index >= 0);
      this.render();
      return true;
    }

    aiStep() {
      if (this.phase === 'bidding' && this.bidTurn != null &&
          !this.players[this.bidTurn].isHuman) {
        const player = this.players[this.bidTurn];
        const style = player.style || STYLES[0];
        const threshold = style.key === 'aggressive' ? .34 :
          (style.key === 'tight' ? .56 : .44);
        return this.bid(player.index, this.bidStrength(player) >= threshold);
      }
      if (this.phase !== 'playing' || this.actingSeat == null ||
          this.players[this.actingSeat].isHuman) return false;
      const seat = this.actingSeat;
      const player = this.players[seat];
      const move = Rules.chooseMove(
        player.hand,
        this.lastPlay && this.lastPlay.combo,
        player.style ? player.style.key : 'balanced'
      );
      if (move) return this.playCards(seat, move);
      return this.pass(seat);
    }

    action(action, value) {
      if (action === 'setPlayers') {
        this.setPlayerCount(Number(value));
        return;
      }
      if (action === 'start') {
        this.startHand();
        return;
      }
      if (action === 'restart') {
        this.players = this.createPlayers();
        this.dealer = -1;
        this.phase = 'idle';
        this.handNumber = 0;
        this.landlord = -1;
        this.bottomCards = [];
        this.pot = 0;
        this.actingSeat = null;
        this.bidTurn = null;
        this.selected = [];
        this.lastPlay = null;
        this.winner = -1;
        this.log('重新开桌，筹码恢复到 ' + this.startChips);
        this.render();
        return;
      }
      if (action === 'call-lord') {
        this.bid(0, true);
        return;
      }
      if (action === 'pass-bid') {
        this.bid(0, false);
        return;
      }
      if (action === 'hint') {
        this.hint();
        return;
      }
      if (action === 'play' && this.actingSeat === 0) {
        this.playCards(0, this.selectedCards());
        return;
      }
      if (action === 'pass' && this.actingSeat === 0) {
        this.pass(0);
      }
    }

    setPlayerCount(count) {
      if (this.minSeats === this.maxSeats) return;
      const next = Math.max(this.minSeats, Math.min(this.maxSeats, Number(count) || this.seatCount));
      this.seatCount = next;
      this.players = this.createPlayers();
      this.dealer = -1;
      this.phase = 'idle';
      this.handNumber = 0;
      this.landlord = -1;
      this.bottomCards = [];
      this.pot = 0;
      this.actingSeat = null;
      this.selected = [];
      this.lastPlay = null;
      this.winner = -1;
      this.log('重新组局：' + next + ' 人桌');
      this.render();
    }

    state() {
      const active = this.actingSeat == null ? null : this.players[this.actingSeat];
      const actions = [];
      const settled = this.phase === 'settled';
      if (this.phase === 'idle' || this.phase === 'over' || settled) {
        actions.push({
          action: 'start',
          label: settled || this.phase === 'idle' ? '下一手' : '再来一局',
          kind: 'blue',
          disabled: this.players[0].chips < this.ante,
        });
        actions.push({ action: 'restart', label: '重新开桌' });
      } else if (this.phase === 'bidding' && this.bidTurn === 0) {
        actions.push({ action: 'call-lord', label: '叫地主', kind: 'blue' });
        actions.push({ action: 'pass-bid', label: '不叫' });
      } else if (this.phase === 'playing' && this.actingSeat === 0) {
        const cards = this.selectedCards();
        const combo = Rules.classifyPlay(cards);
        const canPlay = !!combo && Rules.canBeat(combo, this.lastPlay && this.lastPlay.combo);
        actions.push({
          action: 'play',
          label: combo ? '出牌 · ' + combo.name : '出牌',
          kind: 'blue',
          disabled: !canPlay,
        });
        actions.push({ action: 'hint', label: '提示' });
        actions.push({
          action: 'pass',
          label: '不要',
          kind: 'danger',
          disabled: !this.lastPlay || this.lastPlay.seat === 0,
        });
      }
      const selectedCombo = Rules.classifyPlay(this.selectedCards());
      const lastCards = this.lastPlay ? this.lastPlay.cards : [];
      const winners = new Set(this.winner >= 0 ? [this.winner] : []);
      const phaseLabels = {
        idle: this.mode === 'doudizhu' ? '斗地主' : '跑得快',
        bidding: '叫地主',
        playing: '出牌',
        settled: '结算',
        over: '牌局结束',
      };
      const landlordName = this.landlord >= 0 ? this.players[this.landlord].name : '未定';
      return {
        phase: this.phase,
        phaseLabel: phaseLabels[this.phase] || this.phase,
        status: '第 ' + this.handNumber + ' 手 · ' +
          (this.mode === 'doudizhu' ? '地主 ' + landlordName + ' · 倍数 ×' + this.multiplier :
            '底注 ' + this.ante + ' · 倍数 ×' + this.multiplier),
        progress: this.mode === 'doudizhu'
          ? ['叫地主', '出牌', '炸弹', '结算']
          : ['发牌', '出牌', '接牌', '结算'],
        progressIndex: this.phase === 'bidding' ? 0 :
          (this.phase === 'playing' ? 1 : 3),
        playerCounts: this.minSeats < this.maxSeats
          ? { min: this.minSeats, max: this.maxSeats, current: this.seatCount }
          : null,
        hint: active ? (active.isHuman ?
          (this.phase === 'bidding' ? '轮到你：是否叫地主' :
            '轮到你：点选手牌后出牌，或使用提示') :
          active.name + ' 思考中…') :
          (settled ? '本手结束' : '点击下一手开始'),
        pot: this.pot,
        potLabel: '底池',
        currentBet: this.mode === 'doudizhu' ? null : this.ante,
        dealer: this.dealer,
        seats: this.players.map(player => ({
          name: player.name,
          chips: player.chips,
          bankrupt: player.bankrupt,
          active: this.actingSeat === player.index,
          winner: winners.has(player.index),
          folded: false,
          allIn: false,
          styleLabel: player.style ? player.style.label : '',
          label: player.index === this.landlord ? '地主 · 剩 ' + player.hand.length + ' 张' :
            (this.mode === 'doudizhu' ? '农民 · 剩 ' : '剩 ') + player.hand.length + ' 张',
          cards: player.hand.map(card => ({
            card,
            faceUp: settled || player.isHuman,
          })),
        })),
        community: lastCards.map(card => ({ card, faceUp: true })),
        communityLabel: this.lastPlay ?
          this.players[this.lastPlay.seat].name + ' · ' + this.lastPlay.combo.name : '桌面',
        playerCardsLabel: '你的手牌 · ' + this.players[0].hand.length + ' 张' +
          (this.selected.length ? ' · 已选 ' + this.selected.length + ' 张' : ''),
        playerRank: selectedCombo ? '所选牌型：' + selectedCombo.name : '',
        selectedCards: this.selected,
        cardsClickable: this.phase === 'playing' && this.actingSeat === 0,
        turn: active ? (active.isHuman ? '轮到你' : active.name + ' 行动中') : '等待开局',
        actions,
        logs: this.logs,
      };
    }

    render() {
      this.ui.render(this.state());
    }
  }

  global.ClimbingGame = ClimbingGame;
})(window);
