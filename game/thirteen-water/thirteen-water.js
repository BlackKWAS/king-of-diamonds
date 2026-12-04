(function () {
  'use strict';

  const Cards = window.CasinoCards;
  const Rules = window.PlayRules;
  const STYLES = [
    { key: 'balanced', label: '均衡' },
    { key: 'tight', label: '保守' },
    { key: 'aggressive', label: '激进' },
    { key: 'bluffer', label: '奇袭' },
  ];

  class ThirteenWaterGame {
    constructor(ui) {
      this.ui = ui;
      this.startChips = 5000;
      this.ante = 10;
      this.seatCount = 4;
      this.players = this.createPlayers();
      this.phase = 'idle';
      this.handNumber = 0;
      this.dealer = -1;
      this.pot = 0;
      this.pending = [];
      this.groups = { front: [], middle: [], back: [] };
      this.arrangements = [];
      this.target = 'front';
      this.selected = [];
      this.scores = [];
      this.logs = [];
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

    startHand() {
      if (this.phase === 'arranging') return;
      this.players.forEach(player => { player.bankrupt = player.chips < this.ante; });
      if (this.players[0].bankrupt ||
          this.players.filter(player => !player.bankrupt).length < 2) {
        this.phase = 'over';
        this.log('可继续的玩家不足，游戏结束');
        this.render();
        return;
      }
      this.handNumber++;
      this.dealer = this.nextAny(this.dealer);
      this.pot = 0;
      const deck = Cards.shuffle(Cards.createDeck());
      this.players.forEach(player => {
        player.hand = [];
        player.won = 0;
        if (!player.bankrupt) {
          player.hand = deck.splice(0, 13);
          const paid = Math.min(player.chips, this.ante);
          player.chips -= paid;
          this.pot += paid;
        }
      });
      this.pending = this.players[0].hand.slice();
      this.groups = { front: [], middle: [], back: [] };
      this.target = 'front';
      this.selected = [];
      this.arrangements = this.players.map(player =>
        player.bankrupt ? null : Rules.autoArrangeThirteen(player.hand));
      this.phase = 'arranging';
      this.log('第 ' + this.handNumber + ' 手：请把 13 张牌分成 3 / 5 / 5 三道');
      this.render();
    }

    toggleCard(index) {
      if (this.phase !== 'arranging') return;
      if (index < 0 || index >= this.pending.length) return;
      const found = this.selected.indexOf(index);
      if (found >= 0) this.selected.splice(found, 1);
      else this.selected.push(index);
      this.render();
    }

    targetSize() {
      return this.target === 'front' ? 3 : 5;
    }

    placeSelected() {
      if (this.phase !== 'arranging' || this.selected.length !== this.targetSize()) {
        return false;
      }
      const picked = this.selected.map(index => this.pending[index]).filter(Boolean);
      const pickedIds = new Set(picked.map(card => card.id));
      const placedName = { front: '前墩', middle: '中墩', back: '后墩' }[this.target];
      this.groups[this.target] = picked;
      this.pending = this.pending.filter(card => !pickedIds.has(card.id));
      this.selected = [];
      if (this.target === 'front') this.target = 'middle';
      else if (this.target === 'middle') this.target = 'back';
      this.log('已放入' + placedName);
      this.render();
      return true;
    }

    autoArrange() {
      if (this.phase !== 'arranging') return false;
      const result = Rules.autoArrangeThirteen(this.players[0].hand);
      if (!result) {
        this.log('自动分道失败，请手动调整');
        this.render();
        return false;
      }
      this.groups = result;
      this.pending = [];
      this.selected = [];
      this.target = 'back';
      this.log('已自动分成三道，可确认或重新分道');
      this.render();
      return true;
    }

    resetArrangement() {
      if (this.phase !== 'arranging') return;
      this.pending = this.players[0].hand.slice();
      this.groups = { front: [], middle: [], back: [] };
      this.target = 'front';
      this.selected = [];
      this.render();
    }

    confirmArrangement() {
      if (this.phase !== 'arranging' ||
          !Rules.validateThirteen(this.groups)) {
        this.log('分道无效：后墩必须不小于中墩，中墩必须不小于前墩');
        this.render();
        return false;
      }
      this.settle();
      return true;
    }

    comparePair(left, right) {
      const leftGroups = left === 0 ? this.groups : this.arrangements[left];
      const rightGroups = right === 0 ? this.groups : this.arrangements[right];
      if (!leftGroups || !rightGroups) return 0;
      return Rules.compareThirteenGroups(leftGroups, rightGroups);
    }

    settle() {
      this.scores = this.players.map(() => 0);
      for (let left = 0; left < this.players.length; left++) {
        if (this.players[left].bankrupt) continue;
        for (let right = left + 1; right < this.players.length; right++) {
          if (this.players[right].bankrupt) continue;
          const margin = this.comparePair(left, right);
          this.scores[left] += margin;
          this.scores[right] -= margin;
        }
      }
      const best = Math.max(...this.scores.filter((_, index) => !this.players[index].bankrupt));
      const winners = this.players
        .filter((player, index) => !player.bankrupt && this.scores[index] === best)
        .map(player => player.index);
      const share = Math.floor(this.pot / Math.max(1, winners.length));
      const remainder = this.pot - share * winners.length;
      winners.forEach((index, order) => {
        const prize = share + (order === 0 ? remainder : 0);
        this.players[index].chips += prize;
        this.players[index].won = prize;
      });
      this.log('比牌完成：' + this.players.map((player, index) =>
        player.name + ' ' + this.scores[index] + ' 分').join('，'));
      this.log(winners.map(index => this.players[index].name).join('、') +
        ' 赢得 ' + this.pot);
      this.pot = 0;
      this.phase = 'settled';
      this.selected = [];
      this.players.forEach(player => { player.bankrupt = player.chips < this.ante; });
      this.render();
    }

    groupSummary(groups) {
      if (!groups) return '未分道';
      if (Array.isArray(groups)) {
        const result = Rules.evaluateThirteenPart(groups);
        return result ? result.name : '-';
      }
      return ['front', 'middle', 'back'].map(section => {
        const result = Rules.evaluateThirteenPart(groups[section]);
        return result ? result.name : '-';
      }).join(' / ');
    }

    action(action, value) {
      if (action === 'setPlayers') {
        this.setPlayerCount(Number(value));
        return;
      }
      if (action === 'start') this.startHand();
      else if (action === 'place') this.placeSelected();
      else if (action === 'auto') this.autoArrange();
      else if (action === 'reset') this.resetArrangement();
      else if (action === 'confirm') this.confirmArrangement();
      else if (action === 'restart') {
        this.players = this.createPlayers();
        this.phase = 'idle';
        this.handNumber = 0;
        this.dealer = -1;
        this.pot = 0;
        this.pending = [];
        this.groups = { front: [], middle: [], back: [] };
        this.arrangements = [];
        this.selected = [];
        this.scores = [];
        this.log('重新开桌，筹码恢复到 ' + this.startChips);
        this.render();
      }
    }

    setPlayerCount(count) {
      const next = Math.max(2, Math.min(4, Number(count) || this.seatCount));
      this.seatCount = next;
      this.players = this.createPlayers();
      this.phase = 'idle';
      this.handNumber = 0;
      this.dealer = -1;
      this.pot = 0;
      this.pending = [];
      this.groups = { front: [], middle: [], back: [] };
      this.arrangements = [];
      this.selected = [];
      this.scores = [];
      this.log('重新组局：' + next + ' 人桌');
      this.render();
    }

    humanVisibleCards() {
      if (this.phase === 'settled') {
        return this.groups.front.concat(this.groups.middle, this.groups.back);
      }
      return this.pending;
    }

    state() {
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
      } else if (this.phase === 'arranging') {
        actions.push({ action: 'auto', label: '自动分三道', kind: 'blue' });
        actions.push({
          action: 'place',
          label: '把选中的 ' + this.selected.length + ' 张放入' +
            ({ front: '前墩', middle: '中墩', back: '后墩' }[this.target]),
          disabled: this.selected.length !== this.targetSize(),
        });
        actions.push({
          action: 'confirm',
          label: '确认分道并比牌',
          disabled: !Rules.validateThirteen(this.groups),
        });
        actions.push({ action: 'reset', label: '重新分道' });
      }
      const groups = this.phase === 'arranging' ? this.groups : this.arrangements[0];
      const targetName = { front: '前墩（3 张）', middle: '中墩（5 张）', back: '后墩（5 张）' };
      return {
        phase: this.phase,
        phaseLabel: settled ? '比牌结算' : (this.phase === 'arranging' ? '分三道' : '十三水'),
        status: '第 ' + this.handNumber + ' 手 · 前墩 3 张 · 中墩 5 张 · 后墩 5 张',
        progress: ['发牌', '分三道', '逐墩比牌', '结算'],
        progressIndex: this.phase === 'arranging' ? 1 : (settled ? 3 : 0),
        playerCounts: { min: 2, max: 4, current: this.seatCount },
        hint: this.phase === 'arranging'
          ? '当前放入' + targetName[this.target] + '，点击手牌选择，或直接自动分三道'
          : (settled ? '本手比牌完成' : '点击下一手开始'),
        pot: this.pot,
        potLabel: '底池',
        dealer: this.dealer,
        seats: this.players.map((player, index) => {
          const visibleCards = player.isHuman ? this.humanVisibleCards() : player.hand;
          return {
          name: player.name,
          chips: player.chips,
          bankrupt: player.bankrupt,
          active: this.phase === 'arranging' && index === 0,
          winner: player.won > 0,
          folded: false,
          allIn: false,
          styleLabel: player.style ? player.style.label : '',
          label: settled ? '比分 ' + this.scores[index] + ' · ' +
            this.groupSummary(index === 0 ? this.groups : this.arrangements[index]) :
            (index === 0 ? '正在分道' : '已自动分道'),
          cards: visibleCards.map(card => ({ card, faceUp: settled || index === 0 })),
          };
        }),
        community: [],
        communityLabel: '',
        playerCardsLabel: this.phase === 'arranging'
          ? '待分 ' + this.pending.length + ' 张 · ' + targetName[this.target]
          : '你的三道牌',
        playerRank: this.phase === 'arranging'
          ? '前墩：' + (this.groups.front.length ? this.groupSummary(this.groups.front) : '未定') +
            ' · 中墩：' + (this.groups.middle.length ? this.groupSummary(this.groups.middle) : '未定')
          : (settled ? '总比分 ' + this.scores[0] : ''),
        selectedCards: this.selected,
        cardsClickable: this.phase === 'arranging',
        turn: this.phase === 'arranging' ? '请分三道' : '等待开局',
        actions,
        logs: this.logs,
      };
    }

    render() {
      this.ui.render(this.state());
    }
  }

  const ui = new window.CasinoUI({
    title: '十三水',
    subtitle: 'THIRTEEN WATER · 2–4 人分三道',
    rules: '每人 13 张，分成前墩 3 张、中墩 5 张、后墩 5 张。后墩必须不小于中墩，中墩必须不小于前墩，否则倒水。每对玩家逐墩比较，胜一墩得 1 分，三墩全胜额外得 3 分；总比分最高者赢得底池。首版不含三同花、三顺子等特殊牌型加注。',
    onAction(action, value) {
      if (game) game.action(action, value);
    },
    onCardClick(index) {
      if (game) game.toggleCard(index);
    },
  });

  const game = new ThirteenWaterGame(ui);
  window.__casinoGame = game;
})();
