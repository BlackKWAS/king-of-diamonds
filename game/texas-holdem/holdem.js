(function () {
  'use strict';

  const Cards = window.CasinoCards;
  function readProfileSetting(key, fallback) {
    if (window.CasinoProfiles &&
        typeof window.CasinoProfiles.getSetting === 'function') {
      try {
        return window.CasinoProfiles.getSetting(key, fallback);
      } catch (error) { /* 继续尝试旧存储 */ }
    }
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : raw;
    } catch (error) {
      return fallback;
    }
  }
  function writeProfileSetting(key, value) {
    if (window.CasinoProfiles &&
        typeof window.CasinoProfiles.setSetting === 'function') {
      try {
        return window.CasinoProfiles.setSetting(key, value);
      } catch (error) { /* 继续尝试旧存储 */ }
    }
    try { localStorage.setItem(key, String(value)); } catch (error) {}
    return value;
  }
  /* 五种有明确人设的对手。
   * 翻前看起手牌强度决定弃牌、跟注还是加注；
   * 翻后看是否击中牌面决定价值下注、诈唬还是弃牌。
   * 所有门槛都是 0–1 的强度值，越大代表要求越强。 */
  const AI_STYLES = [
    {
      key: 'balanced', label: '紧凶',
      openRaise: .60,   // 主动开池门槛
      threeBet: .82,    // 再加注门槛
      callRaise: .50,   // 面对加注的跟注门槛
      valueBet: .52,    // 翻后价值下注门槛
      valueRaise: .55,  // 翻后拿到强牌时主动加注的概率
      betSize: .65,     // 下注尺度：底池的百分比
      aggression: .70,  // 强牌时选择加注而不是跟注的倾向
      bluffPreflop: .06,
      bluffPostflop: .12,
      semiBluff: .38,   // 听牌时半诈唬的概率
      stab: .34,        // 无人下注时用小注试探的概率
      station: false,
    },
    {
      key: 'tight', label: '保守',
      openRaise: .70, threeBet: .88, callRaise: .62,
      valueBet: .60, valueRaise: .40, betSize: .55,
      aggression: .45, bluffPreflop: .01, bluffPostflop: .03,
      semiBluff: .18, stab: .18, station: false,
    },
    {
      key: 'aggressive', label: '激进',
      openRaise: .48, threeBet: .72, callRaise: .42,
      valueBet: .46, valueRaise: .70, betSize: .78,
      aggression: .86, bluffPreflop: .14, bluffPostflop: .24,
      semiBluff: .55, stab: .54, station: false,
    },
    {
      key: 'bluffer', label: '诈唬',
      openRaise: .50, threeBet: .74, callRaise: .42,
      valueBet: .46, valueRaise: .72, betSize: .85,
      aggression: .74, bluffPreflop: .14, bluffPostflop: .30,
      semiBluff: .58, stab: .56, station: false,
    },
    {
      key: 'station', label: '跟注站',
      openRaise: .76,   // 很少主动开池
      threeBet: .92,
      callRaise: .34,   // 翻前什么都愿意跟
      valueBet: .58, valueRaise: .24, betSize: .50,
      aggression: .28, bluffPreflop: .02, bluffPostflop: .04,
      semiBluff: .28, stab: .22, station: true,
    },
  ];
  const TEXAS_AI_NAME_SETS = {
    simple: [
      'Jack',
      'John',
      'Tom',
      'Sam',
      'Bill',
      'Nick',
      'Joe',
      'Charlie',
      'Frank',
    ],
    common: [
      'James Carter',
      'Michael Reed',
      'David Brooks',
      'Chris Walker',
      'Daniel Hayes',
      'Matthew Cole',
      'Ryan Bennett',
      'Eric Sullivan',
      'Alexander Morgan',
    ],
  };
  /* 高级托管的可调参数：先按紧凶（TAG）基线，再根据牌桌风格做小幅利用。 */
  const ADVANCED_PROFILE = {
    openRaise: .64,       // 翻前主动加注门槛
    threeBet: .80,        // 翻前再加注门槛
    callRaise: .56,       // 翻前面对加注的跟注门槛
    valueBet: .58,        // 翻后价值下注门槛
    callBet: .42,         // 翻后面对下注的跟注门槛
    bluff: .09,           // 基础诈唬频率
    pressureFold: .38,    // 跟注额占剩余筹码过高时更谨慎
    positionBonus: .04,   // 后位加成
    multiwayPenalty: .012,// 多人底池收缩
  };

  /* 三档托管算法：名字致敬 CFR 系列求解器，这里是单机可运行的简化策略，
   * 不包含完整博弈树求解，但保留它们各自最明显的打法特征。 */
  const ADVANCED_ALGORITHMS = {
    cepheus: {
      key: 'cepheus',
      label: 'Cepheus · CFR+',
      openRaise: .62, threeBet: .80, callRaise: .54,
      valueBet: .56, bluff: .06, pressureFold: .40,
      positionBonus: .04, multiwayPenalty: .012,
      exploit: .10, betScale: .62,
    },
    libratus: {
      key: 'libratus',
      label: 'Libratus · 子博弈',
      openRaise: .58, threeBet: .78, callRaise: .50,
      valueBet: .54, bluff: .10, pressureFold: .38,
      positionBonus: .05, multiwayPenalty: .010,
      exploit: .40, betScale: .66,
    },
    pluribus: {
      key: 'pluribus',
      label: 'Pluribus · MCCFR',
      openRaise: .62, threeBet: .82, callRaise: .56,
      valueBet: .58, bluff: .08, pressureFold: .44,
      positionBonus: .04, multiwayPenalty: .018,
      exploit: .28, betScale: .60,
    },
  };

  class HoldemGame {
    constructor(ui, options) {
      const opts = options || {};
      this.ui = ui;
      this.startChips = Number(opts.startChips) || 5000;
      this.ante = 0;
      this.smallBlind = Math.max(
        10, Math.floor((Number(opts.smallBlind) || 10) / 10) * 10
      );
      this.bigBlind = Math.max(
        this.smallBlind,
        Math.floor((Number(opts.bigBlind) || 20) / 10) * 10
      );
      this.blindLevelId = String(opts.blindLevelId || 'classic');
      this.highStakes = !!opts.highStakes;
      this.seatCount = Math.max(
        2, Math.min(10, Number(opts.seatCount) || 6)
      );
      this.nameStyle = 'simple';
      try {
        const savedNameStyle =
          readProfileSetting('texas-holdem-name-style', null);
        // 旧版本保存的彩蛋名自动迁移到新的简单姓名组。
        const migratedStyle = savedNameStyle === 'easterEgg'
          ? 'simple'
          : savedNameStyle;
        if (TEXAS_AI_NAME_SETS[migratedStyle]) this.nameStyle = migratedStyle;
      } catch (error) { /* file:// 或隐私模式 */ }
      this.logs = [];
      this.replay = [];
      this.players = this.createPlayers();
      this.dealer = -1;
      this.smallBlindSeat = null;
      this.bigBlindSeat = null;
      this.phase = 'idle';
      this.handNumber = 0;
      this.deck = [];
      this.community = [];
      this.pot = 0;
      this.currentBet = 0;
      this.minRaise = this.bigBlind;
      this.actingSeat = null;
      this.raises = 0;
      this.result = null;
      this.guaranteedWinNextHand = false;
      this.coolerHandNextHand = false;
      this.coolerHandActive = false;
      this.advancedAlgorithm = 'cepheus';
      this.render();
    }

    createPlayers() {
      const names = TEXAS_AI_NAME_SETS[this.nameStyle] ||
        TEXAS_AI_NAME_SETS.simple;
      return Array.from({ length: this.seatCount }, (_, index) => ({
        index,
        name: index === 0 ? '您' :
          names[(index - 1) % names.length],
        isHuman: index === 0,
        chips: this.startChips,
        hole: [],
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

    log(text, meta) {
      const options = meta || {};
      const playerSnapshots = this.players.map(player => ({
        index: player.index,
        name: player.name,
        hole: player.hole.map(card => card.id),
        chips: player.chips,
        folded: player.folded,
        allIn: player.allIn,
      }));
      this.logs.push(text);
      if (this.logs.length > 240) this.logs.shift();
      this.replay.push({
        seq: this.replay.length + 1,
        handNumber: this.handNumber,
        phase: this.phase,
        text,
        pot: this.pot,
        currentBet: this.currentBet,
        seat: Number.isInteger(options.seat) ? options.seat : null,
        community: this.community.map(card => card.id),
        players: playerSnapshots,
        time: Date.now(),
      });
      if (this.replay.length > 500) this.replay.shift();
    }

    logHoleCards() {
      this.players.filter(player => !player.folded).forEach(player => {
        const cards = player.hole.map(card =>
          card.rank + ({ S: '♠', H: '♥', D: '♦', C: '♣' }[card.suit] || card.suit)
        ).join(' ');
        this.log((player.isHuman ? '您的底牌' : player.name + ' 的底牌') +
          '：' + cards, { seat: player.index });
      });
    }

    logStreetCards() {
      const cardText = cards => cards.map(card =>
        card.rank + ({ S: '♠', H: '♥', D: '♦', C: '♣' }[card.suit] || card.suit)
      ).join(' ');
      if (this.phase === 'flop') {
        this.log('翻牌：' + cardText(this.community.slice(0, 3)));
      } else if (this.phase === 'turn') {
        this.log('转牌：' + cardText(this.community.slice(3, 4)));
      } else if (this.phase === 'river') {
        this.log('河牌：' + cardText(this.community.slice(4, 5)));
      }
    }

    live() {
      return this.players.filter(player => !player.folded && !player.bankrupt);
    }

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
      if (player.chips === 0) player.allIn = true;
      return paid;
    }

    startHand() {
      if (this.phase === 'preflop' || this.phase === 'flop' ||
          this.phase === 'turn' || this.phase === 'river') return;
      this.players.forEach(player => { player.bankrupt = player.chips <= 0; });
      const eligible = this.players.filter(player => !player.bankrupt && player.chips > 0);
      if (eligible.length < 2 || this.players[0].chips <= 0) {
        this.phase = 'over';
        this.log('可继续的玩家不足，牌局结束');
        this.render();
        return;
      }
      this.handNumber++;
      this.phase = 'preflop';
      const guaranteedWin = this.guaranteedWinNextHand;
      const coolerHand = this.coolerHandNextHand;
      this.guaranteedWinNextHand = false;
      this.coolerHandNextHand = false;
      this.coolerHandActive = coolerHand;
      this.community = [];
      this.pot = 0;
      this.currentBet = 0;
      this.minRaise = this.bigBlind;
      this.raises = 0;
      this.result = null;
      this.players.forEach(player => {
        player.hole = [];
        player.cards = [];
        player.bet = 0;
        player.committed = 0;
        player.folded = player.bankrupt || player.chips <= 0;
        player.allIn = false;
        player.acted = false;
        player.won = 0;
      });
      this.dealer = this.nextAny(this.dealer);
      const sb = this.nextAny(this.dealer);
      const bb = this.nextAny(sb);
      this.smallBlindSeat = sb;
      this.bigBlindSeat = bb;
      this.deck = coolerHand
        ? this.buildCoolerHandDeck(sb)
        : (guaranteedWin
          ? this.buildGuaranteedWinDeck(sb)
          : Cards.shuffle(Cards.createDeck()));
      for (let pass = 0; pass < 2; pass++) {
        let seat = sb;
        for (let count = 0; count < this.seatCount; count++) {
          if (!this.players[seat].folded) this.players[seat].hole.push(this.deck.pop());
          seat = (seat + 1) % this.seatCount;
        }
      }
      if (guaranteedWin) this.log('测试：已为玩家预排下一手稳赢牌');
      if (coolerHand) this.log('测试：已为全桌预排下一手冤家牌');
      this.pay(this.players[sb], this.smallBlind);
      this.pay(this.players[bb], this.bigBlind);
      this.currentBet = Math.max(this.players[sb].bet, this.players[bb].bet);
      this.actingSeat = this.nextLive(bb);
      this.log('第 ' + this.handNumber + ' 手：小盲 ' + this.smallBlind +
        '，大盲 ' + this.bigBlind);
      this.logHoleCards();
      if (this.actingSeat == null) this.runBoardOut();
      else this.render();
    }

    /*
     * 测试用牌序：玩家拿到两张 A，公共牌再补另外两张 A。
     * 公共牌只含两门花色各两张，其他玩家不可能组成同花顺；
     * 四张 A 已全部占用，所以也不会被更大的四条反超。
     */
    buildGuaranteedWinDeck(startSeat) {
      const deck = Cards.createDeck();
      const cardById = new Map(deck.map(card => [card.id, card]));
      const riggedIds = new Set(['AH', 'AS', 'AC', 'AD', '7H', '4D', '2C']);
      const fillers = Cards.shuffle(deck.filter(card => !riggedIds.has(card.id)));
      const dealSeats = [];
      let seat = startSeat;
      for (let count = 0; count < this.seatCount; count++) {
        if (!this.players[seat].folded) dealSeats.push(seat);
        seat = (seat + 1) % this.seatCount;
      }
      const humanOffset = dealSeats.indexOf(0);
      if (humanOffset < 0) return Cards.shuffle(deck);

      const popOrder = [];
      for (let count = 0; count < dealSeats.length * 2; count++) {
        const filler = fillers.pop();
        if (!filler) return Cards.shuffle(deck);
        popOrder.push(filler);
      }
      popOrder[humanOffset] = cardById.get('AH');
      popOrder[dealSeats.length + humanOffset] = cardById.get('AS');

      // 依次对应：翻牌烧牌、三张公共牌、转牌烧牌、转牌、河牌烧牌、河牌。
      popOrder.push(
        fillers.pop(), cardById.get('AC'), cardById.get('AD'), cardById.get('7H'),
        fillers.pop(), cardById.get('4D'), fillers.pop(), cardById.get('2C')
      );
      return popOrder.reverse();
    }

    /*
     * 冤家牌测试：真人以 A♦K♦ 击中 Q♦J♦10♦A♥Q♥ 的方块皇家同花顺。
     * 对手依次拿到 9 高同花顺、四条 Q、葫芦、A 高顺子等强牌，
     * 每一张都来自同一副牌，绝不重复发牌。
     */
    buildCoolerHandDeck(startSeat) {
      const deck = Cards.createDeck();
      const cardById = new Map(deck.map(card => [card.id, card]));
      const board = ['QD', 'JD', '10D', 'AH', 'QH'];
      const humanCards = ['AD', 'KD'];
      const opponentHands = [
        ['8D', '9D'],
        ['QC', 'QS'],
        ['AC', 'AS'],
        ['JC', 'JS'],
        ['10C', '10S'],
        ['KS', '8S'],
        ['KH', '6H'],
        ['KC', '6C'],
        ['6D', '7D'],
      ];
      const dealSeats = [];
      let seat = startSeat;
      for (let count = 0; count < this.seatCount; count++) {
        if (!this.players[seat].folded) dealSeats.push(seat);
        seat = (seat + 1) % this.seatCount;
      }
      const humanOffset = dealSeats.indexOf(0);
      if (humanOffset < 0) return Cards.shuffle(deck);

      const activeOpponents = opponentHands.slice(0, dealSeats.length - 1);
      const riggedIds = new Set([
        ...board,
        ...humanCards,
        ...activeOpponents.flat(),
      ]);
      const expectedRiggedCount = board.length + humanCards.length +
        activeOpponents.length * 2;
      if (riggedIds.size !== expectedRiggedCount ||
          [...riggedIds].some(id => !cardById.has(id))) {
        return Cards.shuffle(deck);
      }
      const fillers = Cards.shuffle(
        deck.filter(card => !riggedIds.has(card.id))
      );
      const popOrder = [];
      for (let count = 0; count < dealSeats.length * 2; count++) {
        const filler = fillers.pop();
        if (!filler) return Cards.shuffle(deck);
        popOrder.push(filler);
      }
      popOrder[humanOffset] = cardById.get('AD');
      popOrder[dealSeats.length + humanOffset] = cardById.get('KD');

      let opponentIndex = 0;
      dealSeats.forEach((dealSeat, offset) => {
        if (dealSeat === 0) return;
        const hand = activeOpponents[opponentIndex];
        if (hand) {
          popOrder[offset] = cardById.get(hand[0]);
          popOrder[dealSeats.length + offset] = cardById.get(hand[1]);
        }
        opponentIndex += 1;
      });

      // 依次对应：翻牌烧牌、三张公共牌、转牌烧牌、转牌、河牌烧牌、河牌。
      popOrder.push(
        fillers.pop(),
        cardById.get('QD'), cardById.get('JD'), cardById.get('10D'),
        fillers.pop(), cardById.get('AH'),
        fillers.pop(), cardById.get('QH')
      );
      return popOrder.reverse();
    }

    toggleGuaranteedWin() {
      this.guaranteedWinNextHand = !this.guaranteedWinNextHand;
      if (this.guaranteedWinNextHand) this.coolerHandNextHand = false;
      this.log('测试：' + (this.guaranteedWinNextHand
        ? '下一手稳赢牌已准备'
        : '已取消下一手稳赢牌'));
      this.render();
      return this.guaranteedWinNextHand;
    }

    toggleCoolerHand() {
      this.coolerHandNextHand = !this.coolerHandNextHand;
      if (this.coolerHandNextHand) this.guaranteedWinNextHand = false;
      this.log('测试：' + (this.coolerHandNextHand
        ? '下一手冤家牌已准备'
        : '已取消下一手冤家牌'));
      this.render();
      return this.coolerHandNextHand;
    }

    callAmount(player) {
      return Math.max(0, this.currentBet - player.bet);
    }

    raiseTarget(player) {
      return Math.min(player.chips + player.bet, Math.max(this.currentBet + this.minRaise, this.bigBlind));
    }

    bettingClosed() {
      const able = this.live().filter(player => !player.allIn);
      return able.every(player => player.acted && player.bet === this.currentBet);
    }

    actPlayer(seat, action, value) {
      const player = this.players[seat];
      if (!player || player.folded || player.allIn) return false;
      const toCall = this.callAmount(player);
      if (action === 'check') {
        if (toCall !== 0) return false;
        player.acted = true;
        this.log(player.name + '过牌', { seat });
        this.ui.showBubble(seat, '过牌', 'check', {
          amount: 0,
          pot: this.pot,
          chips: player.chips,
          emotion: 'calm',
        });
      } else if (action === 'call') {
        if (toCall <= 0) return false;
        const paid = this.pay(player, toCall);
        player.acted = true;
        this.log(player.name + '跟注 ' + paid +
          (player.allIn ? '（All-in）' : ''), { seat });
        this.ui.showBubble(
          seat,
          '跟注 ' + paid + (player.allIn ? ' · All-in' : ''),
          player.allIn ? 'allin' : 'call',
          {
            amount: paid,
            pot: this.pot,
            chips: player.chips,
            emotion: player.allIn ? 'excited' :
              (paid > this.pot * .4 ? 'tense' : 'neutral'),
            intensity: player.allIn ? 1 : undefined,
          }
        );
      } else if (action === 'raise') {
        const requested = value == null ? this.raiseTarget(player) : Number(value);
        if (!Number.isInteger(requested) || requested % 10 !== 0) return false;
        const target = Math.min(player.chips + player.bet,
          Math.max(this.currentBet + this.minRaise, requested));
        if (target <= player.bet) return false;
        const previous = this.currentBet;
        this.pay(player, target - player.bet);
        this.currentBet = player.bet;
        this.minRaise = Math.max(this.bigBlind, this.currentBet - previous);
        this.raises++;
        player.acted = true;
        this.live().forEach(other => {
          if (other !== player && !other.allIn) other.acted = false;
        });
        this.log(player.name + '加注到 ' + this.currentBet, { seat });
        this.ui.showBubble(seat, '加注到 ' + this.currentBet, 'raise', {
          amount: this.currentBet,
          pot: this.pot,
          chips: player.chips,
          emotion: this.currentBet >= this.pot * .6 ? 'confident' : 'neutral',
        });
      } else if (action === 'allin') {
        const oldBet = this.currentBet;
        this.pay(player, player.chips);
        player.allIn = true;
        player.acted = true;
        if (player.bet > oldBet) {
          this.currentBet = player.bet;
          this.minRaise = Math.max(this.bigBlind, this.currentBet - oldBet);
          this.raises++;
          this.live().forEach(other => {
            if (other !== player && !other.allIn) other.acted = false;
          });
        }
        this.log(player.name + ' All-in ' + player.bet, { seat });
        this.ui.showBubble(seat, 'All-in · ' + player.bet, 'allin', {
          amount: player.bet,
          pot: this.pot,
          chips: 0,
          emotion: 'excited',
          intensity: 1,
        });
      } else if (action === 'fold') {
        player.folded = true;
        this.log(player.name + '弃牌', { seat });
        this.ui.showBubble(seat, '弃牌', 'fold', {
          amount: 0,
          pot: this.pot,
          chips: player.chips,
          emotion: toCall > player.chips * .35 ? 'frustrated' : 'neutral',
        });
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

    endStreet() {
      if (this.live().length === 1) {
        this.settleFold(this.live()[0]);
        return;
      }
      if (this.phase === 'river') {
        this.showdown();
        return;
      }
      this.deck.pop(); // 德州规则：发公共牌前先烧一张暗牌
      this.log('荷官烧牌');
      if (this.phase === 'preflop') {
        this.community.push(this.deck.pop(), this.deck.pop(), this.deck.pop());
        this.phase = 'flop';
      } else if (this.phase === 'flop') {
        this.community.push(this.deck.pop());
        this.phase = 'turn';
      } else if (this.phase === 'turn') {
        this.community.push(this.deck.pop());
        this.phase = 'river';
      }
      this.players.forEach(player => {
        player.bet = 0;
        player.acted = false;
      });
      this.currentBet = 0;
      this.minRaise = this.bigBlind;
      this.raises = 0;
      this.actingSeat = this.nextLive(this.dealer);
      this.logStreetCards();
      if (this.actingSeat == null) this.runBoardOut();
      else this.render();
    }

    skipPhase() {
      if (!['preflop', 'flop', 'turn', 'river'].includes(this.phase)) {
        return false;
      }
      this.log('测试：跳过当前下注阶段');
      // 测试功能只推进牌局阶段，不替玩家补下注或改变已投入的筹码。
      this.actingSeat = null;
      this.endStreet();
      return true;
    }

    handleTimeout() {
      if (this.actingSeat !== 0 ||
          !['preflop', 'flop', 'turn', 'river'].includes(this.phase)) {
        return false;
      }
      const player = this.players[0];
      if (!player || player.folded || player.allIn) return false;
      const action = this.callAmount(player) > 0 ? 'fold' : 'check';
      this.log('思考超时：自动' + (action === 'fold' ? '弃牌' : '过牌'), {
        seat: 0,
      });
      return this.actPlayer(0, action);
    }

    runBoardOut() {
      while (this.phase !== 'river') {
        this.deck.pop();
        this.log('荷官烧牌');
        if (this.phase === 'preflop') {
          this.community.push(this.deck.pop(), this.deck.pop(), this.deck.pop());
          this.phase = 'flop';
        } else if (this.phase === 'flop') {
          this.community.push(this.deck.pop());
          this.phase = 'turn';
        } else {
          this.community.push(this.deck.pop());
          this.phase = 'river';
        }
        this.logStreetCards();
      }
      this.showdown();
    }

    settleFold(winner) {
      winner.chips += this.pot;
      this.log(winner.name + '赢得底池 ' + this.pot);
      winner.won = this.pot;
      this.result = { winners: [winner.index], awards: [{ amount: this.pot, winners: [winner.index] }] };
      this.pot = 0;
      this.phase = 'settled';
      this.actingSeat = null;
      this.render();
    }

    showdown() {
      this.players.forEach(player => {
        player.cards = player.hole.concat(this.community);
        player.bankrupt = player.chips <= 0;
      });
      const result = Cards.awardPots(this.players, cards => Cards.best5Of7(cards));
      this.players.forEach(player => { player.bankrupt = player.chips <= 0; });
      this.result = result;
      const handDetails = this.live().map(player => {
        const evaluation = Cards.best5Of7(player.hole.concat(this.community));
        const holeText = player.hole.map(card =>
          card.rank + ({ S: '♠', H: '♥', D: '♦', C: '♣' }[card.suit] || card.suit)
        ).join(' ');
        return player.name + ' ' + holeText + '「' +
          ((evaluation && evaluation.name) || '无牌型') + '」';
      }).join('；');
      this.log('摊牌牌型：' + handDetails);
      this.log('摊牌：' + result.awards.map((award, index) => {
        const names = award.winners.map(index2 => this.players[index2].name).join('、');
        return (index ? '边池 ' + index + ' ' : '') + names + '「' +
          award.name + '」赢 ' + award.amount;
      }).join('；'));
      this.pot = 0;
      this.phase = 'settled';
      this.actingSeat = null;
      this.render();
    }

    aiStep() {
      if (this.actingSeat == null || this.players[this.actingSeat].isHuman ||
          !['preflop', 'flop', 'turn', 'river'].includes(this.phase)) return false;
      const player = this.players[this.actingSeat];
      const decision = this.resolveAiDecision(player, this.aiDecide(player));
      if (this.actPlayer(player.index, decision.action, decision.value)) return true;

      // 兜底：如果目标金额不合法，就退回最基本的过牌、跟注或弃牌。
      const toCall = this.callAmount(player);
      if (toCall > 0 && player.chips >= toCall) return this.actPlayer(player.index, 'call');
      if (toCall > 0 && player.chips > 0) return this.actPlayer(player.index, 'allin');
      return this.actPlayer(player.index, toCall > 0 ? 'fold' : 'check');
    }

    /*
     * 冤家牌测试期间，任何 AI 模型或托管算法主动选择弃牌时，
     * 都替换成过牌、跟注或全下，保证强牌能够进入摊牌。
     */
    resolveAiDecision(player, decision) {
      if (!this.coolerHandActive || !decision ||
          decision.action !== 'fold') {
        return decision;
      }
      const toCall = this.callAmount(player);
      let action = 'check';
      if (toCall > 0) {
        action = player.chips >= toCall ? 'call' : 'allin';
      }
      return {
        action,
        value: null,
        reason: '冤家牌测试：不主动弃牌',
      };
    }

    /* AI 总决策：翻前和翻后分开处理。 */
    aiDecide(player) {
      const style = player.style || AI_STYLES[0];
      const toCall = this.callAmount(player);
      const canRaise = this.raiseTarget(player) > this.currentBet;
      if (this.phase === 'preflop') {
        return this.aiPreflopDecide(player, style, toCall, canRaise);
      }
      return this.aiPostflopDecide(player, style, toCall, canRaise);
    }

    /* 翻前：强牌主动加注，中等牌按位置跟注，弱牌弃掉。
     * 跟注站是唯一允许用很宽范围跟注的角色。 */
    aiPreflopDecide(player, style, toCall, canRaise) {
      const strength = this.advancedPreflopStrength(player.hole);
      const position = this.advancedPositionSteps(player);
      const latePosition = position <= 1;
      const facingRaise = this.currentBet > this.bigBlind;
      const liveOpponents = Math.max(1, this.live().length - 1);
      let adjusted = strength;
      // 后位可以稍微放宽；多人底池需要更强的牌。
      adjusted += latePosition ? .04 : 0;
      adjusted -= Math.max(0, liveOpponents - 1) * .03;
      adjusted = Math.max(0, Math.min(1, adjusted));

      const raisePre = () => {
        const target = this.advancedPreflopRaiseTarget(player, adjusted);
        return target == null ? null : { action: 'raise', value: target };
      };

      // 还没人加注：强牌主动开池，中等牌便宜看牌。
      if (!facingRaise) {
        if (canRaise && adjusted >= style.threeBet &&
            Math.random() < style.aggression) {
          return raisePre() || { action: toCall > 0 ? 'call' : 'check' };
        }
        if (canRaise && adjusted >= style.openRaise &&
            Math.random() < style.aggression) {
          return raisePre() || { action: toCall > 0 ? 'call' : 'check' };
        }
        if (adjusted >= style.callRaise) {
          return { action: toCall > 0 ? 'call' : 'check' };
        }
        if (style.station && toCall <= this.bigBlind) return { action: 'call' };
        return { action: toCall > 0 ? 'fold' : 'check' };
      }

      // 面对加注：超强牌再加注，够强的牌跟注，其余弃牌。
      if (canRaise && adjusted >= style.threeBet &&
          Math.random() < style.aggression) {
        return raisePre() || { action: 'call' };
      }
      if (adjusted >= style.callRaise) {
        const pressure = toCall / Math.max(1, player.chips);
        if (pressure > .35 && adjusted < style.callRaise + .12) {
          return { action: 'fold' };
        }
        return { action: 'call' };
      }
      // 诈唬型偶尔用弱牌再加注，制造压力。
      if (canRaise && Math.random() < style.bluffPreflop) {
        return raisePre() || { action: 'fold' };
      }
      return { action: 'fold' };
    }

    /* 翻后：先判断有没有击中牌面，再决定下注、加注、跟注或弃牌。 */
    aiPostflopDecide(player, style, toCall, canRaise) {
      const hit = this.aiBoardHit(player);
      const draw = this.community.length < 5 ? this.advancedDrawBonus(player) : 0;
      const strength = Math.min(1, this.advancedHandStrength(player) + draw);
      const potOdds = toCall / Math.max(1, this.pot + toCall);
      const pressure = toCall / Math.max(1, player.chips);
      // 三条（包括 set 和公共牌三条）已经是很强的牌，必须主动打价值。
      const monster = ['monster', 'flush', 'straight', 'set', 'trips', 'twoPair']
        .includes(hit.kind);
      const strong = monster ||
        ['topPair', 'overpair'].includes(hit.kind) ||
        strength >= style.valueBet;
      const medium = strength >= .34;
      const drawing = hit.kind === 'draw' && this.community.length < 5;

      const bet = fraction => {
        const maximum = player.chips + player.bet;
        const desired = Math.round(
          Math.max(this.bigBlind, this.pot * fraction) / 5
        ) * 5;
        const minimum = this.currentBet + this.minRaise;
        if (maximum < minimum) return null;
        return { action: 'raise', value: Math.min(maximum, Math.max(minimum, desired)) };
      };
      const raise = () => {
        const target = this.aiRaiseSize(player, style.betSize);
        return target == null ? null : { action: 'raise', value: target };
      };

      // 面对别人的下注。
      if (toCall > 0) {
        if (monster) {
          if (canRaise && Math.random() < style.valueRaise) {
            return raise() || { action: 'call' };
          }
          return { action: 'call' };
        }
        if (strong) {
          if (canRaise && Math.random() < style.valueRaise * .35) {
            return raise() || { action: 'call' };
          }
          return { action: 'call' };
        }
        if (drawing && potOdds < .34 && pressure < .30) {
          return { action: 'call' };
        }
        if (medium && potOdds < .26 && pressure < .22) {
          return { action: 'call' };
        }
        // 跟注站明知落后也可能跟，这是角色特征。
        if (style.station && pressure < .18 && Math.random() < .45) {
          return { action: 'call' };
        }
        if (canRaise && Math.random() < style.bluffPostflop) {
          return raise() || { action: 'fold' };
        }
        return { action: 'fold' };
      }

      // 没人下注：强牌价值下注，听牌半诈唬，弱牌偶尔诈唬。
      if (monster) {
        return bet(style.betSize * 1.15) || { action: 'check' };
      }
      if (strong) {
        return Math.random() < .78 ?
          (bet(style.betSize) || { action: 'check' }) :
          { action: 'check' };
      }
      if (drawing) {
        return Math.random() < style.semiBluff ?
          (bet(style.betSize * .8) || { action: 'check' }) :
          { action: 'check' };
      }
      if (medium) {
        return Math.random() < style.stab ?
          (bet(style.betSize * .7) || { action: 'check' }) :
          { action: 'check' };
      }
      if (canRaise && Math.random() < style.bluffPostflop) {
        return bet(style.betSize * .8) || { action: 'check' };
      }
      return { action: 'check' };
    }

    /* 判断 AI 的底牌和公共牌组合成了什么，用于价值下注和诈唬。 */
    aiBoardHit(player) {
      if (this.phase === 'preflop' || !this.community.length) {
        return { kind: 'preflop', made: false, strength: 0 };
      }
      const evaluation = Cards.best5Of7(player.hole.concat(this.community));
      if (!evaluation) return { kind: 'air', made: false, strength: 0 };
      const category = evaluation.category;
      const topRank = evaluation.tiebreak[0] || 0;
      const holeValues = player.hole.map(card => Cards.value(card));
      const boardHigh = Math.max(...this.community.map(card => Cards.value(card)));

      if (category >= 6) return { kind: 'monster', made: true, strength: 1 };
      if (category === 5) return { kind: 'flush', made: true, strength: .90 };
      if (category === 4) return { kind: 'straight', made: true, strength: .82 };
      if (category === 3) {
        // 底牌参与三条时就是常说的 set / trips，必须主动下注。
        const madeWithHole = holeValues.includes(topRank);
        return { kind: madeWithHole ? 'set' : 'trips', made: true, strength: .70 };
      }
      if (category === 2) return { kind: 'twoPair', made: true, strength: .56 };
      if (category === 1) {
        const pairRank = topRank;
        const madeWithHole = holeValues.includes(pairRank);
        const pocketPair = holeValues[0] === holeValues[1];
        if (!madeWithHole && pocketPair && holeValues[0] > boardHigh) {
          return { kind: 'overpair', made: true, strength: .50 };
        }
        if (madeWithHole) {
          return {
            kind: pairRank >= boardHigh ? 'topPair' : 'pair',
            made: true,
            strength: pairRank >= boardHigh ? .46 : .40,
          };
        }
        return { kind: 'boardPair', made: false, strength: .30 };
      }
      const draw = this.advancedDrawBonus(player);
      if (draw >= .08 && this.community.length < 5) {
        return { kind: 'draw', made: false, strength: .30 + draw };
      }
      return { kind: 'air', made: false, strength: .18 };
    }

    /* 翻后加注尺寸：按底池比例取 5 的整数倍。 */
    aiRaiseSize(player, fraction) {
      const maximum = player.chips + player.bet;
      const desired = Math.round(
        Math.max(this.bigBlind, this.pot * fraction) / 5
      ) * 5;
      const minimum = this.currentBet + this.minRaise;
      if (maximum < minimum) return null;
      return Math.min(maximum, Math.max(minimum, desired));
    }

    advancedPreflopStrength(hole) {
      if (!hole || hole.length < 2) return 0;
      const values = hole.map(card => Cards.value(card)).sort((a, b) => b - a);
      const high = values[0];
      const low = values[1];
      const suited = hole[0].suit === hole[1].suit;
      const gap = high - low;
      if (high === low) {
        return Math.min(.96, .58 + (high - 2) / 12 * .36);
      }
      let score = .2 + (high - 2) / 12 * .3 + (low - 2) / 12 * .12;
      if (suited) score += .07;
      if (gap === 1) score += .07;
      else if (gap === 2) score += .035;
      if (high >= 11 && low >= 10) score += .07;
      if (high === 14) score += .04;
      return Math.min(1, score);
    }

    advancedHandStrength(player) {
      if (!player || !player.hole || player.hole.length < 2) return 0;
      if (this.phase === 'preflop') return this.advancedPreflopStrength(player.hole);
      const evaluation = Cards.best5Of7(player.hole.concat(this.community));
      if (!evaluation) return this.advancedPreflopStrength(player.hole);
      const base = [.12, .32, .48, .66, .78, .87, .94, .98, 1][evaluation.category];
      const top = (evaluation.tiebreak[0] || 0) / 14;
      return Math.min(1, base + top * (evaluation.category === 0 ? .12 : .04));
    }

    advancedPositionSteps(player) {
      let steps = 0;
      let seat = player.index;
      for (let index = 0; index < this.seatCount; index++) {
        seat = (seat + 1) % this.seatCount;
        if (seat === this.dealer) break;
        const other = this.players[seat];
        if (other && !other.folded && !other.bankrupt) steps++;
      }
      return steps;
    }

    advancedRaiseTarget(player, strength) {
      const minimum = this.currentBet + this.minRaise;
      const maximum = player.chips + player.bet;
      if (maximum < minimum) return null;
      const potBase = Math.max(this.pot, this.bigBlind * 2);
      const desiredExtra = Math.max(
        this.minRaise,
        Math.round(potBase * (.45 + strength * .55) / 10) * 10
      );
      const safeExtra = Math.max(
        this.minRaise,
        Math.round(potBase * .9 / 10) * 10
      );
      return Math.max(
        minimum,
        Math.min(maximum, this.currentBet + Math.min(desiredExtra, safeExtra))
      );
    }

    /* 统计仍然在场的对手平均倾向，用于少量针对性调整。 */
    advancedOpponentTendency() {
      const opponents = this.players.filter(player =>
        player.index !== 0 && !player.folded && !player.bankrupt);
      if (!opponents.length) return { fold: .45, raise: .3, bluff: .06 };
      let fold = 0;
      let raise = 0;
      let bluff = 0;
      opponents.forEach(player => {
        const style = player.style || AI_STYLES[0];
        // 用新的人设参数估算：跟注门槛越低越容易留在底池，诈唬越多越难对付。
        fold += Math.max(0, Math.min(1, .55 - (style.callRaise || .5) * .45));
        raise += style.aggression || .5;
        bluff += style.bluffPostflop || .1;
      });
      const count = opponents.length;
      return { fold: fold / count, raise: raise / count, bluff: bluff / count };
    }

    /* 简单的听牌加成：同花听牌、四连顺、翻牌双高张。 */
    advancedDrawBonus(player) {
      if (this.phase === 'preflop' || !player || player.hole.length < 2) return 0;
      const cards = player.hole.concat(this.community);
      if (cards.length < 5) return 0;
      const suits = {};
      const rankSet = new Set();
      cards.forEach(card => {
        suits[card.suit] = (suits[card.suit] || 0) + 1;
        rankSet.add(Cards.value(card));
      });
      let bonus = 0;
      if (Object.keys(suits).some(suit => suits[suit] === 4)) bonus += .10;
      const values = [...rankSet].sort((a, b) => a - b);
      if (values.includes(14)) values.unshift(1);
      const unique = [...new Set(values)].sort((a, b) => a - b);
      let bestRun = 1;
      let run = 1;
      for (let index = 1; index < unique.length; index++) {
        if (unique[index] === unique[index - 1] + 1) {
          run++;
          bestRun = Math.max(bestRun, run);
        } else {
          run = 1;
        }
      }
      if (bestRun === 4) bonus += .08;
      if (this.community.length === 3) {
        const boardHigh = Math.max(...this.community.map(card => Cards.value(card)));
        const overcards = player.hole.filter(card => Cards.value(card) > boardHigh).length;
        if (overcards === 2) bonus += .03;
      }
      return Math.min(.18, bonus);
    }

    /* 翻前加注尺度：按大盲或当前注的 2.5–3.5 倍，取 5 的整数倍。 */
    advancedPreflopRaiseTarget(player, strength) {
      const maximum = player.chips + player.bet;
      const base = Math.max(this.bigBlind, this.currentBet);
      const multiplier = strength >= .9 ? 3.5 : (strength >= .78 ? 3 : 2.6);
      const desired = Math.round(base * multiplier / 10) * 10;
      const minimum = this.currentBet + this.minRaise;
      return Math.min(maximum, Math.max(minimum, desired));
    }

    advancedDecision(player) {
      const algorithm = ADVANCED_ALGORITHMS[this.advancedAlgorithm] ||
        ADVANCED_ALGORITHMS.cepheus;
      const profile = Object.assign({}, ADVANCED_PROFILE, algorithm);
      const toCall = this.callAmount(player);
      const liveOpponents = Math.max(1, this.live().length - 1);
      const positionSteps = this.advancedPositionSteps(player);
      const latePosition = positionSteps <= 1;
      const tendency = this.advancedOpponentTendency();
      const tightTable = tendency.fold > .52;
      const looseTable = tendency.fold < .38;
      // 对手越紧，越值得诈唬；对手越松，越少诈唬、多打价值。
      const bluffFreq = profile.bluff *
        (tightTable ? 1 + profile.exploit : (looseTable ? .7 : 1));
      const valueChance = looseTable ? .82 : .72;
      let strength = this.advancedHandStrength(player);
      const drawBonus = this.advancedDrawBonus(player);
      strength += drawBonus;
      strength += latePosition ? profile.positionBonus : 0;
      strength -= Math.max(0, liveOpponents - 1) * profile.multiwayPenalty;
      strength = Math.max(0, Math.min(1, strength));
      const potOdds = toCall / Math.max(1, this.pot + toCall);
      const pressure = toCall / Math.max(1, player.chips);
      const canRaise = this.raiseTarget(player) > this.currentBet;
      const decide = (action, value, note) => ({
        action,
        value,
        reason: this.advancedReason(
          player, algorithm, strength, potOdds, latePosition, note
        ),
      });
      const raise = () => {
        const target = this.advancedRaiseTarget(player, strength);
        return target == null ? null :
          decide('raise', target, '加注到 ' + target);
      };

      if (this.phase === 'preflop') {
        const facingRaise = this.currentBet > this.bigBlind;
        if (toCall >= player.chips * .65 && strength < .82) {
          return decide('fold', null, '面对巨注，牌力不足弃牌');
        }
        const raisePre = () => {
          const target = this.advancedPreflopRaiseTarget(player, strength);
          return target == null ? null :
            decide('raise', target, '翻前加注到 ' + target);
        };
        if (toCall === 0) {
          if (canRaise && strength >= profile.threeBet) {
            return raisePre() || decide('check', null, '免费看牌');
          }
          if (canRaise && strength >= profile.openRaise && Math.random() < .55) {
            return raisePre() || decide('check', null, '免费看牌');
          }
          return decide('check', null, '免费看牌');
        }
        if (canRaise && strength >= profile.threeBet) {
          return raisePre() || decide('call', null, '强牌但无法加注，跟注');
        }
        if (!facingRaise && canRaise && strength >= profile.openRaise) {
          return raisePre() || decide('call', null, '开池加注');
        }
        if (facingRaise && canRaise && strength >= profile.threeBet &&
            Math.random() < .55) {
          return raisePre() || decide('call', null, '再加注');
        }
        if (strength >= profile.callRaise &&
            (pressure < .12 || (latePosition && pressure < .2))) {
          return decide('call', null, '牌力够跟注，位置有利');
        }
        if (strength >= .82 && player.chips <= this.bigBlind * 8) {
          return decide('allin', null, '短码强牌全下');
        }
        return decide('fold', null, '牌力不足，弃牌');
      }

      if (toCall > 0) {
        if (pressure >= .65 && strength < .80) {
          return decide('fold', null, '跟注压力过大，弃牌');
        }
        if (strength >= .88) {
          if (canRaise && Math.random() < .6) {
            return raise() || decide('call', null, '超强牌跟注');
          }
          return decide('call', null, '超强牌跟注');
        }
        if (strength >= .68) {
          if (canRaise && Math.random() < (latePosition ? .42 : .28)) {
            return raise() || decide('call', null, '强牌加注');
          }
          if (strength >= potOdds + .06 || pressure < .30) {
            return decide('call', null, '强牌跟注');
          }
          return decide('fold', null, '强牌但赔率不够');
        }
        if (strength >= .44) {
          if (canRaise && tightTable && Math.random() < .08) {
            return raise() || decide('call', null, '中等牌跟注');
          }
          if (strength + .06 >= potOdds && pressure < profile.pressureFold) {
            return decide('call', null, '中等牌赔率够');
          }
          if (looseTable && pressure < .22) {
            return decide('call', null, '对手松，便宜跟注');
          }
          return decide('fold', null, '中等牌赔率不足');
        }
        if (drawBonus >= .08 && potOdds < .32 && pressure < .25 &&
            liveOpponents <= 2) {
          return decide('call', null, '听牌赔率合适');
        }
        if (canRaise && tightTable && Math.random() < bluffFreq * .5) {
          return raise() || decide('fold', null, '对手紧，诈唬加注');
        }
        return decide('fold', null, '弱牌弃牌');
      }

      const bet = fraction => {
        const maximum = player.chips + player.bet;
        const desired = Math.round(Math.max(this.bigBlind, this.pot * fraction) / 10) * 10;
        const minimum = this.currentBet + this.minRaise;
        const target = Math.min(maximum, Math.max(minimum, desired));
        return target > this.currentBet ?
          decide('raise', target, '价值下注 ' + target) : null;
      };
      if (strength >= .84) {
        return bet(profile.betScale + .08) || decide('check', null, '过牌');
      }
      if (strength >= profile.valueBet) {
        return Math.random() < valueChance ?
          (bet(profile.betScale) || decide('check', null, '过牌')) :
          decide('check', null, '强牌控池过牌');
      }
      if (strength >= .46) {
        return Math.random() < .38 ?
          (bet(profile.betScale * .8) || decide('check', null, '过牌')) :
          decide('check', null, '中等牌过牌');
      }
      if (canRaise && ((drawBonus >= .08 && Math.random() < .42) ||
          (tightTable && Math.random() < bluffFreq))) {
        return bet(profile.betScale * .85) || decide('check', null, '过牌');
      }
      return decide('check', null, '过牌');
    }

    /* 把当前决策翻译成玩家能看懂的一行理由。 */
    advancedReason(player, algorithm, strength, potOdds, latePosition, note) {
      const phaseNames = {
        preflop: '翻前', flop: '翻牌', turn: '转牌', river: '河牌',
      };
      const cards = player.hole
        .map(card => card.rank + card.suit)
        .join(' ');
      return algorithm.label + ' · ' + (phaseNames[this.phase] || this.phase) +
        ' · ' + cards + ' · 强度 ' + strength.toFixed(2) +
        ' · ' + (latePosition ? '后位' : '前位') +
        ' · 赔率 ' + potOdds.toFixed(2) + ' → ' + note;
    }

    /* 切换托管算法；未知名字回退到 Cepheus。 */
    setAdvancedAlgorithm(key) {
      this.advancedAlgorithm = ADVANCED_ALGORITHMS[key] ? key : 'cepheus';
      return this.advancedAlgorithm;
    }

    advancedHumanStep() {
      const player = this.players[0];
      if (!player || this.actingSeat !== 0 ||
          !['preflop', 'flop', 'turn', 'river'].includes(this.phase) ||
          player.folded || player.allIn) return false;
      const decision = this.resolveAiDecision(
        player, this.advancedDecision(player)
      );
      this.lastAdvancedReason = decision.reason || '';
      if (this.ui && this.ui.setAiReason) {
        this.ui.setAiReason(this.lastAdvancedReason);
      }
      if (this.actPlayer(0, decision.action, decision.value)) return true;
      return this.actPlayer(0, this.callAmount(player) > 0 ? 'fold' : 'check');
    }

    action(action, value) {
      if (action === 'setPlayers') {
        this.setPlayerCount(Number(value));
        return;
      }
      if (action === 'testGuaranteedWin') {
        this.toggleGuaranteedWin();
        return;
      }
      if (action === 'testCoolerHand') {
        this.toggleCoolerHand();
        return;
      }
      if (action === 'skipPhase') {
        this.skipPhase();
        return;
      }
      if (action === 'timeout') {
        this.handleTimeout();
        return;
      }
      if (action === 'setNameStyle') {
        this.setNameStyle(value);
        return;
      }
      if (action === 'start') {
        this.startHand();
        return;
      }
      if (action === 'restart') {
        this.players = this.createPlayers();
        this.dealer = -1;
        this.smallBlindSeat = null;
        this.bigBlindSeat = null;
        this.guaranteedWinNextHand = false;
        this.coolerHandNextHand = false;
        this.coolerHandActive = false;
        this.phase = 'idle';
        this.handNumber = 0;
        this.pot = 0;
        this.community = [];
        this.log('重新开桌，筹码恢复到 ' + this.startChips);
        this.render();
        return;
      }
      if (this.actingSeat !== 0 || this.phase === 'idle' || this.phase === 'settled') return;
      const raiseValue = value != null ? Number(value) : this.raiseTarget(this.players[0]);
      this.actPlayer(0, action, raiseValue);
    }

    setPlayerCount(count) {
      const next = Math.max(2, Math.min(10, Number(count) || this.seatCount));
      if (next === this.seatCount && this.phase === 'idle') return;
      this.seatCount = next;
      this.players = this.createPlayers();
      this.dealer = -1;
      this.smallBlindSeat = null;
      this.bigBlindSeat = null;
      this.guaranteedWinNextHand = false;
      this.coolerHandNextHand = false;
      this.coolerHandActive = false;
      this.phase = 'idle';
      this.handNumber = 0;
      this.pot = 0;
      this.community = [];
      this.currentBet = 0;
      this.minRaise = this.bigBlind;
      this.actingSeat = null;
      this.result = null;
      this.log('重新组局：' + next + ' 人桌');
      this.render();
    }

    setNameStyle(style) {
      if (!TEXAS_AI_NAME_SETS[style]) return;
      this.nameStyle = style;
      const names = TEXAS_AI_NAME_SETS[style];
      this.players.forEach((player, index) => {
        if (index > 0) player.name = names[(index - 1) % names.length];
      });
      writeProfileSetting('texas-holdem-name-style', style);
      this.render();
    }

    /* 测试用预知：用当前牌堆副本补完公共牌，计算本手最终赢家。 */
    predictFinalWinner() {
      if (!this.handNumber || this.phase === 'idle') return null;
      if (this.phase === 'settled' && this.result) {
        return {
          winners: (this.result.winners || []).slice(),
          names: (this.result.winners || [])
            .map(index => this.players[index] && this.players[index].name)
            .filter(Boolean),
        };
      }
      const live = this.live();
      if (!live.length) return null;
      if (live.length === 1) {
        return {
          winners: [live[0].index],
          names: [live[0].name],
        };
      }
      const board = this.community.slice();
      const deck = this.deck.slice();
      while (board.length < 5 && deck.length >= 2) {
        const drawCount = board.length === 0 ? 3 : 1;
        deck.pop();
        for (let index = 0; index < drawCount && deck.length; index++) {
          board.push(deck.pop());
        }
      }
      /*
       * 按当前投入层级模拟主池与边池，避免预知只标出“最大牌型”，
       * 却漏掉只赢得某个边池的玩家。
       */
      const projectedPlayers = this.players.map(player => Object.assign(
        {}, player, {
          cards: player.hole.concat(board),
          chips: 0,
          won: 0,
        }
      ));
      const projected = Cards.awardPots(
        projectedPlayers,
        cards => Cards.best5Of7(cards)
      );
      if (!projected.winners.length) return null;
      return {
        winners: projected.winners,
        names: projected.winners.map(index => this.players[index].name),
        handName: (projected.awards[0] && projected.awards[0].name) || '',
      };
    }

    state() {
      const showCards = this.phase === 'settled';
      const active = this.actingSeat == null ? null : this.players[this.actingSeat];
      const human = this.players[0];
      const humanTurn = !!active && active.isHuman &&
        this.phase !== 'idle' && this.phase !== 'settled';
      const actionsPreview = !!human && !human.folded && !human.allIn &&
        !['idle', 'settled'].includes(this.phase) && !humanTurn;
      const actions = [];
      if (humanTurn || actionsPreview) {
        const toCall = this.callAmount(human);
        // 弃牌放在首位，头像菜单打开后无需滚动即可看到。
        actions.push({
          action: 'fold',
          label: '弃牌',
          kind: 'danger',
          disabled: actionsPreview,
        });
        if (toCall === 0) actions.push({
          action: 'check',
          label: '过牌',
          kind: 'check',
          disabled: actionsPreview,
        });
        else actions.push({
          action: 'call',
          label: '跟注 ' + Math.min(toCall, human.chips),
          kind: 'call',
          disabled: actionsPreview || human.chips <= 0,
        });
        const target = this.raiseTarget(human);
        const minimumTarget = Math.max(this.currentBet + this.minRaise, this.bigBlind);
        const maximumTarget = human.chips + human.bet;
        if (maximumTarget > human.bet) {
          actions.push({
            action: 'raise',
            label: '加注 / 全下',
            kind: 'raise',
            disabled: actionsPreview,
            input: {
              caption: '加注到（长按或向上拖到底全下）',
              min: Math.min(minimumTarget, maximumTarget),
              max: maximumTarget,
              step: 10,
              value: target,
            },
          });
        }
      }
      const winners = this.result ? new Set(this.result.winners || []) : new Set();
      const predictedWinner = this.predictFinalWinner();
      const predictedWinnerSet = new Set(
        predictedWinner ? predictedWinner.winners : []
      );
      return {
        phase: this.phase,
        handNumber: this.handNumber,
        phaseLabel: {
          idle: '等待开局', preflop: '翻牌前', flop: '翻牌', turn: '转牌',
          river: '河牌', settled: '结算',
        }[this.phase] || this.phase,
        status: '第 ' + this.handNumber + ' 手 · 按钮位 ' +
          (this.dealer >= 0 ? this.players[this.dealer].name : '-') +
          ' · 盲注 ' + this.smallBlind + '/' + this.bigBlind +
          ' · 当前注 ' + this.currentBet +
          ' · 最小加注 ' + (this.currentBet + this.minRaise),
        blinds: {
          levelId: this.blindLevelId,
          small: this.smallBlind,
          big: this.bigBlind,
          highStakes: this.highStakes,
        },
        nameStyle: this.nameStyle,
        nameStyleLabel: this.nameStyle === 'common' ? '常见' : '简单',
        progress: ['翻牌前', '翻牌', '转牌', '河牌', '结算'],
        progressIndex: {
          preflop: 0, flop: 1, turn: 2, river: 3, settled: 4,
        }[this.phase] || 0,
        playerCounts: { min: 2, max: 10, current: this.seatCount },
        hint: active ? (active.isHuman ?
          ('轮到你：' + (this.callAmount(active) > 0 ?
            '跟注 ' + this.callAmount(active) + '，或长按加注按钮全下' :
            '过牌，或长按加注按钮全下') + ' · 底池 ' + this.pot) :
          active.name + ' 思考中…') :
          (this.phase === 'settled' ? '本手结束 · 即将自动发下一手' :
            '自动发牌中…'),
        pot: this.pot,
        currentBet: this.currentBet,
        dealer: this.dealer,
        smallBlindSeat: this.smallBlindSeat,
        bigBlindSeat: this.bigBlindSeat,
        testGuaranteedWin: this.guaranteedWinNextHand,
        testCoolerHand: this.coolerHandNextHand,
        testCoolerHandActive: this.coolerHandActive,
        predictedWinner,
        result: this.result,
        seats: this.players.map(player => ({
          name: player.name,
          chips: player.chips,
          folded: player.folded,
          allIn: player.allIn,
          bankrupt: player.bankrupt,
          active: this.actingSeat === player.index,
          winner: winners.has(player.index) || player.won > 0,
          predictedWinner: predictedWinnerSet.has(player.index),
          styleLabel: player.style ? player.style.label : '',
          blindLabel: player.index === this.smallBlindSeat ? 'SB' :
            (player.index === this.bigBlindSeat ? 'BB' : ''),
          markers: [
            ...(player.index === this.dealer ?
              [{ label: 'BTN', kind: 'btn' }] : []),
            ...(player.index === this.smallBlindSeat ?
              [{ label: 'SB', kind: 'sb' }] : []),
            ...(player.index === this.bigBlindSeat ?
              [{ label: 'BB', kind: 'bb' }] : []),
          ],
          label: player.folded ? '已弃牌' :
            (player.hole.length && (showCards || player.isHuman) && player.hole.length === 2 ?
              ((Cards.best5Of7(player.hole.concat(this.community)) || {}).name || '') : ''),
          cards: (showCards && player.cards.length ? player.cards : player.hole)
            .map(card => ({
            card,
            faceUp: showCards || player.isHuman,
          })),
          holeCards: player.hole.map(card => ({
            card,
            faceUp: showCards || player.isHuman,
          })),
          committed: player.committed,
        })),
        community: this.community.map(card => ({ card, faceUp: true })),
        communityLabel: this.community.length ? '公共牌' : '等待翻牌',
        playerCardsLabel: '你的底牌',
        playerRank: this.players[0].hole.length ?
          ('当前牌型：' + ((Cards.best5Of7(this.players[0].hole.concat(this.community)) || {}).name || '等待公共牌')) : '',
        turn: active ? (active.isHuman ? '轮到你' : active.name + ' 行动中') : '等待开局',
        actionsPreview,
        actions,
        logs: this.logs,
        replay: this.replay.slice(-160),
      };
    }

    render() {
      this.ui.render(this.state());
    }
  }

  let game;
  let aiTimer = null;
  let autoStartTimer = null;
  let dealSchedulePending = false;
  let showdownSchedulePending = false;
  let potCollectionSchedulePending = false;
  let advancedAutoplayEnabled = false;
  let advancedAlgorithmKey = 'cepheus';
  function schedule() {
    if (!game) return;
    if (game.phase === 'idle') {
      if (autoStartTimer) return;
      const wait = window.__SMOKE__ ? 30 :
        Math.max(450, Math.round(900 / Math.max(1,
          Number(window.__casinoTestSpeed) || 1)));
      autoStartTimer = setTimeout(function () {
        autoStartTimer = null;
        if (!game || game.phase !== 'idle') return;
        if (ui && ui.dealAnimationActive) {
          schedule();
          return;
        }
        game.action('start');
        schedule();
      }, wait);
      return;
    }
    if (aiTimer) clearTimeout(aiTimer);
    aiTimer = null;
    if (ui && ui.dealAnimationActive) {
      if (window.__SMOKE_PAUSE_AI__ && !advancedAutoplayEnabled) return;
      if (!dealSchedulePending) {
        dealSchedulePending = true;
        ui.dealAnimationPromise.then(function () {
          dealSchedulePending = false;
          if (game) schedule();
        });
      }
      return;
    }
    if (ui && ui.showdownAnimationActive) {
      if (!showdownSchedulePending) {
        showdownSchedulePending = true;
        ui.showdownAnimationPromise.then(function () {
          showdownSchedulePending = false;
          if (game) schedule();
        });
      }
      return;
    }
    if (ui && ui.potCollectionActive) {
      if (!potCollectionSchedulePending) {
        potCollectionSchedulePending = true;
        ui.potCollectionPromise.then(function () {
          potCollectionSchedulePending = false;
          if (game) schedule();
        });
      }
      return;
    }
    const speed = Math.max(1, Number(window.__casinoTestSpeed) || 1);
    if (game.phase === 'settled' && game.handNumber > 0) {
      const wait = window.__SMOKE__ ? 30 :
        Math.max(500, Math.round(1100 / speed));
      aiTimer = setTimeout(function () {
        aiTimer = null;
        if (!game || game.phase !== 'settled') return;
        game.action('start');
        schedule();
      }, wait);
      return;
    }
    if (advancedAutoplayEnabled) {
      if (game.phase === 'over') {
        const wait = window.__SMOKE__ ? 30 : Math.max(500, Math.round(1400 / speed));
        aiTimer = setTimeout(function () {
          aiTimer = null;
          if (!advancedAutoplayEnabled) return;
          game.action('restart');
          schedule();
        }, wait);
        return;
      }
      if (game.actingSeat === 0) {
        if (ui && !ui.fanRevealed) ui.revealHumanHand();
        const think = window.__SMOKE__ ? 35 :
          Math.max(650, Math.round((1100 + Math.random() * 800) / speed));
        aiTimer = setTimeout(function () {
          aiTimer = null;
          if (!advancedAutoplayEnabled || !game.advancedHumanStep()) return;
          schedule();
        }, think);
        return;
      }
    }
    if (window.__SMOKE_PAUSE_AI__) return;
    const active = game && game.actingSeat != null ? game.players[game.actingSeat] : null;
    const delay = window.__SMOKE__ ? 25 : window.CasinoUI.thinkingDelay({
      facing: !!active && game.callAmount(active) > 0,
      pressure: active && active.chips > 0 ? game.currentBet / active.chips : 0,
      style: active && active.style ? active.style.key : '',
      round: { preflop: 1, flop: 2, turn: 3, river: 4 }[game ? game.phase : ''] || 1,
    });
    aiTimer = setTimeout(function tick() {
      aiTimer = null;
      if (!game || !game.aiStep()) return;
      schedule();
    }, delay);
  }

  function texasRules(smallBlind, bigBlind) {
    return '进入牌桌前从本地资金池买入 30–100 BB，当前盲注 ' +
      smallBlind + ' / ' + bigBlind +
      '。依次进行翻牌前、翻牌、转牌和河牌四轮下注。' +
      '可过牌、跟注或加注；长按加注按钮，或向上拖到底，会自动拉到全下并等待确认。' +
      '使用两张底牌与五张公共牌中最好的五张比大小，筹码按投入层级分配主池与边池。';
  }

  const ui = new window.CasinoUI({
    title: '德州扑克',
    subtitle: "TEXAS HOLD'EM · No-Limit · 6 Players",
    allowPlayerCountChange: false,
    enableFan: true,
    showDealer: true,
    animateDeals: true,
    animateShowdowns: true,
    showdownHoleOnly: true,
    texasLayout: true,
    showDiscardPile: true,
    chipDragBetting: true,
    voiceAnnouncements: true,
    onAutoplayToggle(enabled, algorithm) {
      advancedAutoplayEnabled = !!enabled;
      advancedAlgorithmKey = ADVANCED_ALGORITHMS[algorithm] ?
        algorithm : 'cepheus';
      if (game) {
        game.setAdvancedAlgorithm(advancedAlgorithmKey);
        const label = advancedAutoplayEnabled ?
          ADVANCED_ALGORITHMS[advancedAlgorithmKey].label : '关';
        game.log('高级托管：' + label);
        if (!advancedAutoplayEnabled && game.ui && game.ui.setAiReason) {
          game.ui.setAiReason('');
        }
        game.render();
        schedule();
      } else {
        schedule();
      }
    },
    guaranteedWinTest: true,
    coolerHandTest: true,
    rules: texasRules(10, 20),
    onAction(action, value) {
      if (action === 'restart' && !window.__SMOKE__ &&
          window.__texasBuyInController) {
        // 普通界面重新开桌时先结算本桌筹码，再重新进入买入窗口。
        window.__texasBuyInController.cashOut();
        window.location.reload();
        return;
      }
      if (game) {
        game.action(action, value);
        schedule();
      }
    },
  });
  let buyInSession = null;

  function applyAdminDefaults() {
    // 管理员进入德州时默认开启高级托管、透视和日志。
    if (!ui.adminEnabled || window.__SMOKE__) return;
    advancedAutoplayEnabled = true;
    advancedAlgorithmKey = 'cepheus';
    ui.autoplayEnabled = true;
    if (ui.autoplaySelect) {
      ui.autoplaySelect.value = 'cepheus';
      ui.autoplaySelect.classList.add('active');
    }
    game.setAdvancedAlgorithm('cepheus');
    game.log('管理员默认开启高级托管：Cepheus · CFR+');
  }

  async function bootTexasGame() {
    let buyIn = 2000;
    let smallBlind = 10;
    let bigBlind = 20;
    let blindLevelId = 'classic';
    let highStakes = false;
    let playerCount = 6;
    if (window.CasinoProfiles && window.TexasBuyIn) {
      const profileStore = new window.CasinoProfiles.ProfileStore(
        window.localStorage
      );
      window.__texasProfileStore = profileStore;
      window.TexasBuyIn.recoverSession(profileStore, window.localStorage);
      const choice = await window.TexasBuyIn.open({
        store: profileStore,
        initialBuyIn: window.TexasBuyIn.MAX_BUY_IN,
      });
      if (!choice.confirmed) {
        if (window.CasinoPageTransition) {
          window.CasinoPageTransition.navigate('../index.html');
        } else {
          window.location.href = '../index.html';
        }
        return;
      }
      buyIn = choice.buyIn;
      smallBlind = choice.smallBlind || 10;
      bigBlind = choice.bigBlind || 20;
      blindLevelId = choice.blindLevelId || 'classic';
      highStakes = !!choice.highStakes;
      playerCount = Number(choice.playerCount) || 6;
      buyInSession = choice.session;
      if (choice.slotLoaderPromise) {
        // 动画已在确认按钮的点击事件中启动；等完整播放后再创建牌桌。
        await choice.slotLoaderPromise;
      }
    }

    ui.setHighStakesChipMode(highStakes);
    ui.setRules(texasRules(smallBlind, bigBlind));
    ui.setSubtitle(
      "TEXAS HOLD'EM · No-Limit · " + playerCount + ' Players'
    );
    game = new HoldemGame(ui, {
      startChips: buyIn,
      smallBlind,
      bigBlind,
      blindLevelId,
      highStakes,
      seatCount: playerCount,
    });
    applyAdminDefaults();
    const baseRender = game.render.bind(game);
    game.render = function () {
      baseRender();
      if (buyInSession && game.players[0]) {
        buyInSession.updateChips(game.players[0].chips);
      }
      schedule();
    };

    const cashOut = () => {
      if (!buyInSession) return;
      buyInSession.updateChips(game && game.players[0] ? game.players[0].chips : 0);
      buyInSession.cashOut();
      buyInSession = null;
    };
    window.addEventListener('pagehide', cashOut);
    document.addEventListener('click', event => {
      if (event.target.closest('.casino-header a')) cashOut();
    });

    game.render();
    window.__casinoGame = game;
    window.__texasBuyInController = {
      buyIn,
      smallBlind,
      bigBlind,
      blindLevelId,
      highStakes,
      playerCount,
      getSession: () => buyInSession && buyInSession.getSession(),
      cashOut,
    };
  }

  bootTexasGame();
})();
