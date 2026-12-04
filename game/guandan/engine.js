/* 掼蛋四人牌局状态机：规则、回合、队伍胜负和基础 AI。 */
(function (global) {
  'use strict';

  const Rules = global.CasinoGuandanRules ||
    (typeof require === 'function' ? require('./rules.js') : null);
  const STYLES = [
    { key: 'balanced', label: '均衡' },
    { key: 'tight', label: '保守' },
    { key: 'aggressive', label: '激进' },
    { key: 'bluffer', label: '诈唬' },
  ];

  class GuandanGame {
    constructor(ui, options) {
      const config = options || {};
      this.ui = ui || {
        render() {},
        showBubble() {},
      };
      this.humanSeat = config.humanSeat == null ? 0 : Number(config.humanSeat);
      this.startChips = 5000;
      this.players = this.createPlayers();
      this.phase = 'idle';
      this.handNumber = 0;
      this.dealer = -1;
      this.level = '2';
      this.teamLevels = ['2', '2'];
      this.actingSeat = null;
      this.selected = [];
      this.lastPlay = null;
      this.passCount = 0;
      this.winner = -1;
      this.winningTeam = -1;
      this.lastHint = null;
      this.logs = [];
      this.render();
    }

    createPlayers() {
      return Array.from({ length: 4 }, (_, index) => ({
        index,
        name: index === 0 ? '你' : '玩家' + index,
        isHuman: index === this.humanSeat,
        chips: this.startChips,
        hand: [],
        style: index === this.humanSeat ? null :
          STYLES[(index - Math.max(0, this.humanSeat) - 1 + 4) % STYLES.length],
        team: Rules.teamOf(index),
      }));
    }

    log(text) {
      this.logs.push(text);
      if (this.logs.length > 260) this.logs.shift();
    }

    sortHand(player) {
      player.hand = Rules.sortCards(player.hand, this.level);
    }

    startHand() {
      if (this.phase === 'playing') return false;
      this.handNumber++;
      this.selected = [];
      this.lastPlay = null;
      this.passCount = 0;
      this.winner = -1;
      this.winningTeam = -1;
      this.lastHint = null;
      const deck = Rules.shuffle(Rules.createDeck());
      this.players.forEach(player => { player.hand = []; });
      for (let index = 0; index < deck.length; index++) {
        this.players[index % 4].hand.push(deck[index]);
      }
      this.players.forEach(player => this.sortHand(player));
      this.dealer = (this.dealer + 1) % 4;
      this.actingSeat = (this.dealer + 1) % 4;
      this.phase = 'playing';
      this.log(
        '第 ' + this.handNumber + ' 手：打 ' + this.level +
        '，' + this.players[this.actingSeat].name + ' 先出'
      );
      this.render();
      return true;
    }

    toggleCard(index) {
      if (this.phase !== 'playing' || this.actingSeat !== this.humanSeat) {
        return false;
      }
      const hand = this.players[this.humanSeat].hand;
      if (index < 0 || index >= hand.length) return false;
      const found = this.selected.indexOf(index);
      if (found >= 0) this.selected.splice(found, 1);
      else this.selected.push(index);
      this.lastHint = null;
      this.render();
      return true;
    }

    selectedCards() {
      const seat = this.humanSeat >= 0 ? this.humanSeat : 0;
      return this.selected
        .slice()
        .sort((left, right) => left - right)
        .map(index => this.players[seat].hand[index])
        .filter(Boolean);
    }

    removeCards(seat, cards) {
      const ids = new Set(cards.map(card => card.id));
      this.players[seat].hand = this.players[seat].hand
        .filter(card => !ids.has(card.id));
    }

    playCards(seat, cards) {
      if (this.phase !== 'playing' || this.actingSeat !== seat) return false;
      if (!Array.isArray(cards) || !cards.length) return false;
      const handIds = new Set(
        this.players[seat].hand.map(card => card.id));
      if (cards.some(card => !handIds.has(card.id))) return false;
      const combo = Rules.classify(cards, this.level);
      if (!combo || !Rules.canBeat(
        combo,
        this.lastPlay && this.lastPlay.combo
      )) {
        return false;
      }
      this.removeCards(seat, cards);
      this.lastPlay = {
        seat,
        cards: cards.slice(),
        combo,
      };
      this.passCount = 0;
      this.selected = [];
      this.lastHint = null;
      this.log(
        this.players[seat].name + '出' + combo.name + '：' +
        combo.cards.map(card => card.rank).join(' ')
      );
      this.ui.showBubble(seat, combo.name);
      if (!this.players[seat].hand.length) {
        this.settle(seat);
        return true;
      }
      this.actingSeat = (seat + 1) % 4;
      this.render();
      return true;
    }

    pass(seat) {
      if (this.phase !== 'playing' || this.actingSeat !== seat ||
          !this.lastPlay || this.lastPlay.seat === seat) {
        return false;
      }
      this.passCount++;
      this.lastHint = null;
      this.log(this.players[seat].name + '不要');
      this.ui.showBubble(seat, '不要');
      if (this.passCount >= this.players.length - 1) {
        const leader = this.lastPlay.seat;
        this.lastPlay = null;
        this.passCount = 0;
        this.actingSeat = leader;
        this.log('其余玩家都不要，' + this.players[leader].name + '重新领出');
      } else {
        this.actingSeat = (seat + 1) % 4;
      }
      this.render();
      return true;
    }

    settle(winner) {
      this.phase = 'settled';
      this.actingSeat = null;
      this.winner = winner;
      this.winningTeam = Rules.teamOf(winner);
      const previousLevel = this.level;
      this.level = Rules.nextLevel(this.level);
      this.teamLevels[this.winningTeam] = this.level;
      this.log(
        this.players[winner].name + '率先出完，队伍获胜：' +
        previousLevel + ' → ' + this.level
      );
      this.render();
    }

    moveContext(seat) {
      const partnerSeat = (seat + 2) % 4;
      const opponents = this.players.filter(player =>
        Rules.teamOf(player.index) !== Rules.teamOf(seat));
      return {
        seat,
        lastSeat: this.lastPlay ? this.lastPlay.seat : null,
        partnerCards: this.players[partnerSeat].hand.length,
        opponentMinCards: Math.min(
          ...opponents.map(player => player.hand.length)
        ),
      };
    }

    hint() {
      if (this.phase !== 'playing' || this.actingSeat !== this.humanSeat) {
        return false;
      }
      const previous = this.lastPlay && this.lastPlay.combo;
      const move = Rules.chooseMove(
        this.players[this.humanSeat].hand,
        previous,
        this.level,
        this.moveContext(this.humanSeat)
      );
      if (!move) {
        const teammateControls = this.lastPlay &&
          Rules.teamOf(this.lastPlay.seat) ===
            Rules.teamOf(this.humanSeat);
        const hasLegalResponse = Rules.generatePlays(
          this.players[this.humanSeat].hand,
          this.level
        ).some(combo => Rules.canBeat(combo, previous));
        this.lastHint = {
          action: 'pass',
          title: teammateControls
            ? '队友当前掌控牌权，建议先不要抢'
            : hasLegalResponse
              ? '可以接牌，但现在更适合保留关键牌'
              : '没有能压过桌面的牌，建议不要',
          detail: previous ? '桌面牌型：' + previous.name : '',
        };
        this.render();
        return false;
      }
      const ids = new Set(move.map(card => card.id));
      this.selected = this.players[this.humanSeat].hand
        .map((card, index) => (ids.has(card.id) ? index : -1))
        .filter(index => index >= 0);
      const combo = Rules.classify(move, this.level);
      this.lastHint = {
        action: 'play',
        title: previous
          ? '建议用' + combo.name + '接牌'
          : '建议领出' + combo.name,
        detail: previous
          ? '点数高于桌面' + previous.name + '，已选中建议牌'
          : '优先保留更大的牌，已选中建议牌',
      };
      this.render();
      return true;
    }

    aiStep() {
      if (this.phase !== 'playing' || this.actingSeat == null) return false;
      const seat = this.actingSeat;
      const player = this.players[seat];
      if (player.isHuman) return false;
      const move = Rules.chooseMove(
        player.hand,
        this.lastPlay && this.lastPlay.combo,
        this.level,
        this.moveContext(seat)
      );
      if (move) return this.playCards(seat, move);
      return this.pass(seat);
    }

    action(action, value) {
      if (action === 'start') {
        this.startHand();
        return;
      }
      if (action === 'restart') {
        this.players = this.createPlayers();
        this.phase = 'idle';
        this.handNumber = 0;
        this.dealer = -1;
        this.level = '2';
        this.teamLevels = ['2', '2'];
        this.actingSeat = null;
        this.selected = [];
        this.lastPlay = null;
        this.passCount = 0;
        this.winner = -1;
        this.winningTeam = -1;
        this.lastHint = null;
        this.log('重新开桌，级牌回到 2');
        this.render();
        return;
      }
      if (action === 'hint') {
        this.hint();
        return;
      }
      if (action === 'play' &&
          this.actingSeat === this.humanSeat) {
        this.playCards(this.humanSeat, this.selectedCards());
        return;
      }
      if (action === 'pass' &&
          this.actingSeat === this.humanSeat) {
        this.pass(this.humanSeat);
      }
    }

    state() {
      const viewSeat = this.humanSeat >= 0 ? this.humanSeat : 0;
      const active = this.actingSeat == null ?
        null : this.players[this.actingSeat];
      const selectedCombo = Rules.classify(
        this.selectedCards(), this.level);
      const lastCards = this.lastPlay ? this.lastPlay.cards : [];
      const actions = [];
      if (this.phase === 'idle' || this.phase === 'settled') {
        actions.push({
          action: 'start',
          label: this.phase === 'idle' ? '开始' : '下一手',
          kind: 'blue',
        });
        actions.push({ action: 'restart', label: '重新开桌' });
      } else if (this.phase === 'playing' &&
          this.actingSeat === this.humanSeat) {
        const playable = !!selectedCombo && Rules.canBeat(
          selectedCombo,
          this.lastPlay && this.lastPlay.combo
        );
        actions.push({
          action: 'play',
          label: selectedCombo ? '出牌 · ' + selectedCombo.name : '出牌',
          kind: 'blue',
          disabled: !playable,
        });
        actions.push({ action: 'hint', label: '提示' });
        actions.push({
          action: 'pass',
          label: '不要',
          kind: 'danger',
          disabled: !this.lastPlay ||
            this.lastPlay.seat === this.humanSeat,
        });
      }
      const winners = new Set(this.winner >= 0 ? [this.winner] : []);
      return {
        phase: this.phase,
        phaseLabel: this.phase === 'playing' ? '出牌' :
          (this.phase === 'settled' ? '结算' : '掼蛋'),
        status: '打 ' + this.level + ' · 第 ' + this.handNumber + ' 手',
        progress: ['发牌', '出牌', '接牌', '升级'],
        progressIndex: this.phase === 'playing' ? 1 :
          (this.phase === 'settled' ? 3 : 0),
        hint: active ? (active.isHuman ?
          '轮到你：点选手牌后出牌，或使用提示' :
          active.name + ' 思考中…') :
          '点击开始进入掼蛋牌局',
        pot: 0,
        potLabel: '底池',
        dealer: this.dealer,
        seats: this.players.map(player => ({
          name: player.name,
          chips: player.chips,
          bankrupt: false,
          active: this.actingSeat === player.index,
          winner: winners.has(player.index),
          folded: false,
          allIn: false,
          styleLabel: player.style ? player.style.label : '',
          team: player.team,
          label: '剩 ' + player.hand.length + ' 张',
          cards: player.hand.map(card => ({
            card,
            faceUp: this.phase === 'settled' || player.isHuman,
          })),
        })),
        community: lastCards.map(card => ({ card, faceUp: true })),
        communityLabel: this.lastPlay ?
          this.players[this.lastPlay.seat].name + ' · ' +
            this.lastPlay.combo.name : '桌面',
        playerCardsLabel: '你的手牌 · ' +
          this.players[viewSeat].hand.length + ' 张' +
          (this.selected.length ?
            ' · 已选 ' + this.selected.length + ' 张' : ''),
        playerRank: selectedCombo ?
          '所选牌型：' + selectedCombo.name : '',
        selectedCards: this.selected,
        hintAdvice: this.lastHint,
        cardsClickable: this.phase === 'playing' &&
          this.actingSeat === this.humanSeat,
        turn: active ? (active.isHuman ? '轮到你' :
          active.name + ' 行动中') : '等待开局',
        actions,
        logs: this.logs,
      };
    }

    render() {
      this.ui.render(this.state());
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = GuandanGame;
  }
  if (global) global.GuandanGame = GuandanGame;
})(typeof window !== 'undefined' ? window : globalThis);
