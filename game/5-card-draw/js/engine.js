/* 五张抽牌扑克（Five-Card Draw）纯游戏逻辑。
 * 2–5 人同桌（1 名真人 + 若干 AI），不依赖 DOM，可在浏览器和 Node.js 中运行。 */
(function (global) {
  'use strict';

  const SUITS = ['S', 'H', 'D', 'C'];
  const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const RANK_VALUES = {};
  RANKS.forEach((r, i) => { RANK_VALUES[r] = i + 2; }); // 2..14，A=14
  const AI_STYLES = {
    balanced: {
      label: '均衡', foldWeak: .42, raiseStrong: .35, raiseMedium: .18,
      bluff: .04, shove: .012, drawLoose: .5,
    },
    tight: {
      label: '保守', foldWeak: .78, raiseStrong: .25, raiseMedium: .08,
      bluff: .01, shove: .004, drawLoose: .32,
    },
    aggressive: {
      label: '激进', foldWeak: .18, raiseStrong: .62, raiseMedium: .4,
      bluff: .14, shove: .03, drawLoose: .72,
    },
    bluffer: {
      label: '诈唬', foldWeak: .3, raiseStrong: .48, raiseMedium: .28,
      bluff: .34, shove: .02, drawLoose: .64,
    },
  };
  const AI_STYLE_ORDER = ['balanced', 'tight', 'aggressive', 'bluffer'];

  function rankValue(rank) { return RANK_VALUES[rank]; }

  function buildDeck() {
    const deck = [];
    for (const s of SUITS) {
      for (const r of RANKS) deck.push({ rank: r, suit: s, id: r + s });
    }
    return deck;
  }

  /* Fisher-Yates 洗牌，rng 可注入以便测试 */
  function shuffle(arr, rng) {
    const r = rng || Math.random;
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* 判定五张牌的牌型。返回 { category, name, tiebreak }
   * category: 9 同花顺(含皇家) 8 四条 7 葫芦 6 同花 5 顺子 4 三条 3 两对 2 一对 1 高牌 */
  function evaluate(hand) {
    const values = hand.map(c => rankValue(c.rank)).sort((a, b) => a - b);
    const isFlush = new Set(hand.map(c => c.suit)).size === 1;

    const count = new Map();
    for (const v of values) count.set(v, (count.get(v) || 0) + 1);
    const groups = [...count.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);

    const unique = [...new Set(values)];
    let straightHigh = 0;
    if (unique.length === 5) {
      if (unique[4] - unique[0] === 4) straightHigh = unique[4];
      else if (unique.join(',') === '2,3,4,5,14') straightHigh = 5; // A2345 最小顺子
    }
    const isStraight = straightHigh > 0;

    let category, name, tiebreak;
    if (isFlush && isStraight) {
      category = 9;
      name = straightHigh === 14 ? '皇家同花顺' : '同花顺';
      tiebreak = [straightHigh];
    } else if (groups[0][1] === 4) {
      category = 8; name = '四条';
      tiebreak = [groups[0][0], groups[1][0]];
    } else if (groups[0][1] === 3 && groups[1][1] === 2) {
      category = 7; name = '葫芦';
      tiebreak = [groups[0][0], groups[1][0]];
    } else if (isFlush) {
      category = 6; name = '同花';
      tiebreak = values.slice().reverse();
    } else if (isStraight) {
      category = 5; name = '顺子';
      tiebreak = [straightHigh];
    } else if (groups[0][1] === 3) {
      category = 4; name = '三条';
      const kickers = groups.slice(1).map(g => g[0]).sort((a, b) => b - a);
      tiebreak = [groups[0][0], ...kickers];
    } else if (groups[0][1] === 2 && groups[1][1] === 2) {
      category = 3; name = '两对';
      const pairs = [groups[0][0], groups[1][0]].sort((a, b) => b - a);
      tiebreak = [...pairs, groups[2][0]];
    } else if (groups[0][1] === 2) {
      category = 2; name = '一对';
      const kickers = groups.slice(1).map(g => g[0]).sort((a, b) => b - a);
      tiebreak = [groups[0][0], ...kickers];
    } else {
      category = 1; name = '高牌';
      tiebreak = values.slice().reverse();
    }
    return { category, name, tiebreak };
  }

  /* 比较两手牌，返回正数 h1 赢、负数 h2 赢、0 平局 */
  function compareHands(h1, h2) {
    if (h1.category !== h2.category) return h1.category - h2.category;
    for (let i = 0; i < h1.tiebreak.length; i++) {
      if (h1.tiebreak[i] !== h2.tiebreak[i]) return h1.tiebreak[i] - h2.tiebreak[i];
    }
    return 0;
  }

  /* AI 换牌决策，返回与手牌等长的布尔数组，true 表示弃掉这张 */
  function aiDecideDraw(hand, styleKey) {
    const style = AI_STYLES[styleKey] || AI_STYLES.balanced;
    const ev = evaluate(hand);
    const vals = hand.map(c => rankValue(c.rank));
    const count = new Map();
    for (const v of vals) count.set(v, (count.get(v) || 0) + 1);

    if (ev.category >= 5) {
      // 顺子/同花/葫芦/四条/同花顺等已成型的牌型，一张都不换
      return hand.map(() => false);
    }
    if (ev.category >= 3) {
      // 两对及以上：只留成对的牌，弃掉散牌
      return hand.map((c, i) => (count.get(vals[i]) || 0) < 2);
    }
    if (ev.category === 2) {
      // 一对：留对子 + 最大的一张单牌，弃另外两张
      const pairVal = [...count.entries()].find(([, n]) => n === 2)[0];
      let bestKicker = -1;
      hand.forEach((c, i) => {
        if (vals[i] !== pairVal && (bestKicker === -1 || vals[i] > vals[bestKicker])) bestKicker = i;
      });
      return hand.map((c, i) => vals[i] !== pairVal && i !== bestKicker);
    }
    // 散牌：优先听四张同花 / 四张顺子，否则弱牌全换，中强牌留两张最大的
    const suitCount = new Map();
    for (const c of hand) suitCount.set(c.suit, (suitCount.get(c.suit) || 0) + 1);
    const flushSuit = [...suitCount.entries()].find(([, n]) => n === 4);
    if (flushSuit) return hand.map(c => c.suit !== flushSuit[0]);

    const seq = new Set(vals);
    for (const base of seq) {
      const need = [base, base + 1, base + 2, base + 3];
      if (need.every(v => seq.has(v))) {
        const inSeq = hand.map((c, i) => need.includes(vals[i]));
        if (inSeq.filter(Boolean).length === 4) return hand.map((c, i) => !inSeq[i]);
      }
    }
    if (vals.every(v => v <= 10)) {
      const order = hand.map((c, i) => i).sort((a, b) => vals[b] - vals[a]);
      const keep = new Set(order.slice(0, styleKey === 'tight' ? 1 : 0));
      return hand.map((c, i) => !keep.has(i));
    }
    const order = hand.map((c, i) => i).sort((a, b) => vals[b] - vals[a]);
    const keepCount = style.drawLoose > .65 ? 1 : 2;
    const keep = new Set(order.slice(0, keepCount));
    return hand.map((c, i) => !keep.has(i));
  }

  /* AI 下注决策：不同风格返回 'fold' / 'call' / 'check' / 'raise' / 'allin' */
  function aiDecision(ev, toCall, raises, maxRaises, rng, styleKey) {
    const r = rng || Math.random;
    const style = AI_STYLES[styleKey] || AI_STYLES.balanced;
    const strong = ev.category >= 3 || (ev.category === 2 && ev.tiebreak[0] >= 11);
    const medium = ev.category === 2;
    const weak = ev.category === 1 || (ev.category === 2 && ev.tiebreak[0] < 9);
    if (strong && r() < style.shove) return 'allin';
    if (styleKey === 'bluffer' && r() < style.bluff * .32) return 'allin';
    if (toCall > 0) {
      if (weak && r() < style.foldWeak) return 'fold';
      if (strong && raises < maxRaises && r() < style.raiseStrong) return 'raise';
      if (medium && raises < maxRaises && r() < style.raiseMedium) return 'raise';
      if (styleKey === 'bluffer' && raises < maxRaises && r() < style.bluff) return 'raise';
      return 'call';
    }
    if (strong && raises < maxRaises && r() < style.raiseStrong) return 'raise';
    if (medium && raises < maxRaises && r() < style.raiseMedium) return 'raise';
    if (styleKey === 'bluffer' && raises < maxRaises && r() < style.bluff) return 'raise';
    return 'check';
  }

  /* 对局状态机：1 名真人（座位 0）+ 若干 AI */
  class DrawPokerGame {
    constructor(opts) {
      const o = opts || {};
      this.rng = o.rng || Math.random;
      this.ante = o.ante != null ? o.ante : 10;
      this.bet = o.bet != null ? o.bet : 20;
      this.maxRaises = o.maxRaises != null ? o.maxRaises : 3;
      this.startChips = o.startChips != null ? o.startChips : 5000;
      this.aiAllIn = o.aiAllIn !== false;
      this.autoSortHand = o.autoSortHand != null ? !!o.autoSortHand : true;
      this.onChange = o.onChange || function () {};
      this.onLog = o.onLog || function () {};
      this.logs = [];
      this.reset();
    }

    log(msg) {
      this.logs.push(msg);
      if (this.logs.length > 300) this.logs.shift();
      this.onLog(msg);
    }

    changed() { this.onChange(this.getState()); }

    /* 回到组局画面 */
    reset() {
      this.seatCount = 0;
      this.seats = [];
      this.dealer = -1;
      this.handNumber = 0;
      this.phase = 'setup'; // setup | idle | betting | draw | showdown | over
      this.bettingRound = 0;
      this.pot = 0;
      this.currentBet = 0;
      this.raises = 0;
      this.actingSeat = null;
      this.result = null;
      this.deck = [];
      this.handDraws = {};
      this.lastAction = null;
      this.actionSeq = 0;
      this.logs = [];
      this.changed();
    }

    /* 开一桌：seatCount 为 2–5 */
    newGame(seatCount) {
      if (!Number.isInteger(seatCount) || seatCount < 2 || seatCount > 5) return false;
      this.seatCount = seatCount;
      this.seats = [];
      for (let i = 0; i < seatCount; i++) {
        const styleKey = i === 0 ? null : AI_STYLE_ORDER[(i - 1) % AI_STYLE_ORDER.length];
        this.seats.push({
          name: i === 0 ? '你' : '玩家' + i,
          isHuman: i === 0,
          aiStyle: styleKey,
          chips: this.startChips,
          hand: [],
          folded: false,
          allIn: false,
          bankrupt: false,
          invested: 0,
          committed: 0,
          acted: false,
        });
      }
      this.dealer = seatCount - 1; // 第一手庄家在末位，开局后轮转
      this.handNumber = 0;
      this.pot = 0;
      this.currentBet = 0;
      this.raises = 0;
      this.bettingRound = 0;
      this.actingSeat = null;
      this.result = null;
      this.deck = [];
      this.handDraws = {};
      this.lastAction = null;
      this.actionSeq = 0;
      this.phase = 'idle';
      this.log('新开一桌，共 ' + seatCount + ' 人，初始筹码各 ' + this.startChips);
      this.changed();
      return true;
    }

    /* 当前仍在牌局中的座位顺序（从庄家左侧开始） */
    activeOrder() {
      const order = [];
      for (let k = 1; k <= this.seatCount; k++) {
        const i = (this.dealer + k) % this.seatCount;
        const s = this.seats[i];
        if (s && !s.bankrupt && !s.folded) order.push(i);
      }
      return order;
    }

    activeCount() { return this.activeOrder().length; }

    nextActor(from) {
      for (let k = 1; k <= this.seatCount; k++) {
        const i = (from + k) % this.seatCount;
        const s = this.seats[i];
        if (s && !s.bankrupt && !s.folded && !s.allIn) return i;
      }
      return null;
    }

    /* 从座位 from 顺时针找下一个仍在牌局的座位（用于弃牌后交接） */
    nextLiveAfter(from) {
      for (let k = 1; k < this.seatCount; k++) {
        const i = (from + k) % this.seatCount;
        const s = this.seats[i];
        if (s && !s.bankrupt && !s.folded) return i;
      }
      return null;
    }

    /* 所有仍在牌局的座位都行动过且注额一致，本轮下注结束 */
    bettingClosed() {
      return this.activeOrder().filter(i => !this.seats[i].allIn).every(i =>
        this.seats[i].acted && this.seats[i].invested === this.currentBet);
    }

    getState() {
      return {
        phase: this.phase,
        seatCount: this.seatCount,
        bettingRound: this.bettingRound,
        handNumber: this.handNumber,
        dealer: this.dealer,
        actingSeat: this.actingSeat,
        seats: this.seats.map(s => ({
          name: s.name,
          isHuman: s.isHuman,
          aiStyle: s.aiStyle,
          aiStyleLabel: s.aiStyle ? AI_STYLES[s.aiStyle].label : '',
          chips: s.chips,
          hand: s.hand.slice(),
          folded: s.folded,
          allIn: s.allIn,
          bankrupt: s.bankrupt,
          invested: s.invested,
          committed: s.committed,
          acted: s.acted,
        })),
        pot: this.pot,
        currentBet: this.currentBet,
        raises: this.raises,
        ante: this.ante,
        bet: this.bet,
        maxRaises: this.maxRaises,
        autoSortHand: this.autoSortHand,
        maxDiscard: this.phase === 'draw' ? 5 : 0,
        aiPending: this.aiTurnPending(),
        lastAction: this.lastAction,
        result: this.result,
        order: this.activeOrder(),
        logs: this.logs.slice(-10),
      };
    }

    startRound() {
      if (this.phase !== 'idle') return;
      for (let i = 1; i < this.seatCount; i++) {
        const s = this.seats[i];
        if (!s.bankrupt && s.chips < this.ante) {
          s.bankrupt = true;
          this.log(s.name + ' 筹码不足，破产出局');
        }
      }
      if (this.seats[0].chips < this.ante || this.activeCount() < 2) {
        this.phase = 'over';
        this.log(this.seats[0].chips < this.ante ? '你的筹码输光了，游戏结束' : '对手全部破产，你获胜！');
        this.changed();
        return;
      }
      this.dealer = (this.dealer + 1) % this.seatCount;
      this.handNumber += 1;
      this.deck = shuffle(buildDeck(), this.rng);
      this.handDraws = {};
      for (const s of this.seats) {
        s.folded = false;
        s.allIn = false;
        s.hand = [];
        s.invested = 0;
        s.committed = 0;
        s.acted = false;
      }
      for (const i of this.activeOrder()) {
        const seat = this.seats[i];
        seat.chips -= this.ante;
        seat.committed += this.ante;
        if (seat.chips === 0) seat.allIn = true;
        this.pot += this.ante;
      }
      for (const i of this.activeOrder()) {
        this.seats[i].hand = this.deck.splice(0, 5);
      }
      this.maybeSortHumanHand();
      this.result = null;
      this.log('第 ' + this.handNumber + ' 手：各下底注 ' + this.ante);
      this.phase = 'dealing';
      this.log('发牌中…');
      this.changed();
    }

    beginBetting(round) {
      this.phase = 'betting';
      this.bettingRound = round;
      this.currentBet = 0;
      this.raises = 0;
      for (const s of this.seats) { s.invested = 0; s.acted = false; }
      this.actingSeat = this.nextActor(this.dealer);
      this.log(round === 1 ? '第一轮下注' : '第二轮下注');
      if (this.actingSeat == null) {
        this.endBetting();
        return;
      }
    }

    /* 发牌动画播放完毕后由界面调用，进入看牌阶段 */
    finishDeal() {
      if (this.phase !== 'dealing') return false;
      this.phase = 'peek';
      this.log('轮到你：点牌看牌，或直接开始下注');
      this.changed();
      return true;
    }

    /* 看牌结束后由界面调用，开始第一轮下注 */
    startBetting() {
      if (this.phase !== 'peek') return false;
      this.beginBetting(1);
      this.changed();
      return true;
    }

    /* 是否轮到 AI 行动（由界面按节奏逐步驱动） */
    aiTurnPending() {
      return this.phase === 'betting' && this.actingSeat != null &&
        !this.seats[this.actingSeat].isHuman;
    }

    /* 执行一个 AI 行动，返回是否还有 AI 待行动 */
    stepAi() {
      if (!this.aiTurnPending()) return false;
      this.aiAct(this.actingSeat);
      this.changed();
      return this.aiTurnPending();
    }

    paySeat(seat, amount) {
      const paid = Math.min(seat.chips, Math.max(0, amount));
      seat.chips -= paid;
      seat.invested += paid;
      seat.committed += paid;
      this.pot += paid;
      if (seat.chips === 0) seat.allIn = true;
      return paid;
    }

    winByFold(winner) {
      const amount = this.pot;
      this.seats[winner].chips += amount;
      this.pot = 0;
      this.log(this.seats[winner].name + '赢得底池 ' + amount);
      this.result = {
        reason: 'fold', winner, winners: [winner], amount,
        payouts: { [winner]: amount }, evals: null, sidePots: []
      };
      this.phase = 'idle';
      this.actingSeat = null;
    }

    processAction(seatIdx, action, amount) {
      if (this.phase !== 'betting' || this.actingSeat !== seatIdx) return false;
      const seat = this.seats[seatIdx];
      if (!seat || seat.folded || seat.allIn || seat.bankrupt) return false;
      const toCall = this.currentBet - seat.invested;

      switch (action) {
        case 'check':
          if (toCall !== 0) return false;
          seat.acted = true;
          this.log(seat.name + '过牌');
          this.recordAction(seatIdx, action, '过牌', 0);
          break;
        case 'bet': {
          if (this.currentBet !== 0) return false;
          const requested = amount == null ? this.bet : Number(amount);
          if (!Number.isInteger(requested) || requested < this.bet ||
              requested % 10 !== 0 || requested > seat.chips) return false;
          const paid = this.paySeat(seat, requested);
          if (paid <= 0) return false;
          this.currentBet = seat.invested;
          seat.acted = true;
          for (const s of this.seats) {
            if (s !== seat && !s.folded && !s.bankrupt && !s.allIn) s.acted = false;
          }
          this.log(seat.name + '下注 ' + paid + (seat.allIn ? '（All-in）' : ''));
          this.recordAction(seatIdx, action, '下注 ' + paid + (seat.allIn ? ' · All-in' : ''), paid);
          break;
        }
        case 'call': {
          if (toCall <= 0) return false;
          const paid = this.paySeat(seat, toCall);
          if (paid <= 0) return false;
          seat.acted = true;
          this.log(seat.name + '跟注 ' + paid + (seat.allIn ? '（All-in）' : ''));
          this.recordAction(seatIdx, action, '跟注 ' + paid + (seat.allIn ? ' · All-in' : ''), paid);
          break;
        }
        case 'raise': {
          if (this.currentBet === 0 || this.raises >= this.maxRaises) return false;
          const target = amount == null ? this.currentBet + this.bet : Number(amount);
          const minimumTarget = this.currentBet + this.bet;
          if (!Number.isInteger(target) || target < minimumTarget ||
              target % 10 !== 0) return false;
          const need = target - seat.invested;
          if (need <= 0 || seat.chips < need) return false;
          this.paySeat(seat, need);
          seat.invested = target;
          this.currentBet = target;
          this.raises += 1;
          seat.acted = true;
          for (const s of this.seats) {
            if (s !== seat && !s.folded && !s.bankrupt && !s.allIn) s.acted = false;
          }
          this.log(seat.name + '加注到 ' + this.currentBet);
          this.recordAction(seatIdx, action, '加注到 ' + this.currentBet, need);
          break;
        }
        case 'allin': {
          if (seat.chips <= 0) return false;
          const previousBet = this.currentBet;
          const paid = this.paySeat(seat, seat.chips);
          seat.allIn = true;
          seat.acted = true;
          if (seat.invested > previousBet) {
            this.currentBet = seat.invested;
            this.raises += 1;
            for (const s of this.seats) {
              if (s !== seat && !s.folded && !s.bankrupt && !s.allIn) s.acted = false;
            }
          }
          const text = 'All-in ' + paid +
            (seat.invested > previousBet ? ' → ' + seat.invested : '');
          this.log(seat.name + text);
          this.recordAction(seatIdx, action, text, paid);
          break;
        }
        case 'fold': {
          seat.folded = true;
          this.log(seat.name + '弃牌');
          this.recordAction(seatIdx, action, '弃牌', 0);
          if (this.activeCount() === 1) {
            this.winByFold(this.activeOrder()[0]);
            this.changed();
            return true;
          }
          if (this.bettingClosed()) this.endBetting();
          else this.actingSeat = this.nextActor(seatIdx);
          return true;
        }
        default:
          return false;
      }

      if (this.activeCount() === 1) {
        this.winByFold(this.activeOrder()[0]);
      } else if (this.bettingClosed()) {
        this.endBetting();
      } else {
        this.actingSeat = this.nextActor(seatIdx);
      }
      return true;
    }

    /* 记录最近一次行动，供界面在座位上显示动作气泡 */
    recordAction(seatIdx, action, text, amount) {
      this.actionSeq = (this.actionSeq || 0) + 1;
      this.lastAction = {
        seat: seatIdx,
        action,
        text,
        amount: amount || 0,
        id: this.actionSeq,
      };
    }

    endBetting() {
      if (this.bettingRound === 1) {
        this.enterDraw();
      } else {
        this.showdown();
      }
    }

    enterDraw() {
      this.phase = 'draw';
      this.actingSeat = null;
      if (this.seats[0].folded) {
        // 真人已弃牌：AI 直接换牌并进入第二轮下注
        this.aiDraws();
        this.announceDraws();
        this.log('你已弃牌，自动进入第二轮下注');
        this.beginBetting(2);
        this.changed();
      } else {
        this.log('换牌阶段：点选要换的牌，最多 5 张（可全换）');
        this.changed();
      }
    }

    /* 换牌上限：任意 0–5 张 */
    maxDiscard() { return 5; }

    /* 手牌排序：点数从大到小，同点数按 黑桃 > 红心 > 方块 > 梅花 */
    sortHumanHand() {
      const SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3 };
      this.seats[0].hand.sort((a, b) =>
        (rankValue(b.rank) - rankValue(a.rank)) ||
        (SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit]));
    }

    maybeSortHumanHand() {
      if (this.autoSortHand && this.seats.length && this.seats[0].hand.length) {
        this.sortHumanHand();
      }
    }

    /* 自动理牌开关，可随时切换；只影响显示顺序，不影响规则 */
    setAutoSortHand(on) {
      this.autoSortHand = !!on;
      if (this.autoSortHand) this.maybeSortHumanHand();
      this.log(this.autoSortHand ? '自动理牌已开启' : '自动理牌已关闭');
      this.changed();
    }

    /* 测试功能：给指定座位加/减筹码 */
    addChips(seatIdx, amount) {
      const seat = this.seats[seatIdx];
      if (!seat) return false;
      seat.chips = Math.max(0, seat.chips + amount);
      this.log(seat.name + ' 筹码 ' + (amount >= 0 ? '+' : '') + amount + '（测试）');
      this.changed();
      return true;
    }

    aiDraws() {
      for (let i = 1; i < this.seatCount; i++) {
        const s = this.seats[i];
        if (s.bankrupt || s.folded) continue;
        const flags = aiDecideDraw(s.hand, s.aiStyle);
        const idxs = flags.map((f, k) => (f ? k : -1)).filter(k => k >= 0)
          .sort((a, b) => b - a);
        for (const k of idxs) s.hand.splice(k, 1);
        for (let k = 0; k < idxs.length; k++) s.hand.push(this.deck.pop());
        this.handDraws[i] = idxs.length;
      }
    }

    /* 换牌完成后通告：公布每个仍在牌局中的玩家的换牌张数 */
    announceDraws() {
      const parts = [];
      for (let i = 0; i < this.seatCount; i++) {
        const s = this.seats[i];
        if (s.bankrupt || s.folded) continue;
        const n = this.handDraws[i] != null ? this.handDraws[i] : 0;
        parts.push(s.name + (n === 0 ? '没换' : ('换 ' + n + ' 张')));
      }
      this.log('换牌完成：' + parts.join('，'));
    }

    playerDiscard(indices) {
      if (this.phase !== 'draw' || this.seats[0].folded) return false;
      const uniq = [...new Set(indices)].filter(i => i >= 0 && i < 5);
      for (const idx of uniq.slice().sort((a, b) => b - a)) {
        this.seats[0].hand.splice(idx, 1);
      }
      for (let i = 0; i < uniq.length; i++) this.seats[0].hand.push(this.deck.pop());
      this.maybeSortHumanHand();
      this.handDraws[0] = uniq.length;
      this.aiDraws();
      this.announceDraws();
      this.beginBetting(2);
      this.changed();
      return true;
    }

    aiAct(seatIdx) {
      if (this.phase !== 'betting' || this.actingSeat !== seatIdx) return;
      const seat = this.seats[seatIdx];
      const ev = evaluate(seat.hand);
      const toCall = this.currentBet - seat.invested;

      if (this.currentBet === 0) {
        const d = aiDecision(ev, 0, this.raises, this.maxRaises, this.rng, seat.aiStyle);
        if (d === 'allin' && this.aiAllIn) this.processAction(seatIdx, 'allin');
        else if (d === 'raise' && seat.chips >= this.bet) this.processAction(seatIdx, 'bet');
        else this.processAction(seatIdx, 'check');
        return;
      }
      const d = aiDecision(ev, toCall, this.raises, this.maxRaises, this.rng, seat.aiStyle);
      if (d === 'allin' && this.aiAllIn) {
        this.processAction(seatIdx, 'allin');
      } else if (d === 'raise' && seat.chips >= toCall + this.bet && this.raises < this.maxRaises) {
        this.processAction(seatIdx, 'raise');
      } else if (d === 'fold') {
        this.processAction(seatIdx, 'fold');
      } else if (seat.chips >= toCall) {
        this.processAction(seatIdx, 'call');
      } else if (ev.category >= 2 && this.aiAllIn) {
        this.processAction(seatIdx, 'allin');
      } else {
        this.log(seat.name + ' 筹码不够跟注，自动弃牌');
        this.processAction(seatIdx, 'fold');
      }
    }

    playerAction(action, amount) {
      if (this.phase !== 'betting' || this.actingSeat == null) return false;
      if (!this.seats[this.actingSeat].isHuman) return false;
      const ok = this.processAction(this.actingSeat, action, amount);
      if (ok) this.changed();
      return ok;
    }

    showdown() {
      const order = this.activeOrder();
      const evals = order.map(i => ({ i, ev: evaluate(this.seats[i].hand) }));
      const evalMap = {};
      for (const e of evals) evalMap[e.i] = e.ev;
      const levels = [...new Set(this.seats
        .map(s => s.committed || 0)
        .filter(amount => amount > 0))].sort((a, b) => a - b);
      const sidePots = [];
      const allWinners = new Set();
      const payouts = {};
      let previous = 0;
      for (const level of levels) {
        const contributors = this.seats
          .map((s, i) => ({ s, i }))
          .filter(entry => (entry.s.committed || 0) >= level);
        const amount = (level - previous) * contributors.length;
        previous = level;
        if (amount <= 0) continue;
        const eligible = contributors
          .map(entry => entry.i)
          .filter(i => !this.seats[i].folded);
        if (!eligible.length) continue;
        let best = evalMap[eligible[0]];
        for (const i of eligible) {
          if (compareHands(evalMap[i], best) > 0) best = evalMap[i];
        }
        const winners = eligible.filter(i => compareHands(evalMap[i], best) === 0);
        const share = Math.floor(amount / winners.length);
        const remainder = amount - share * winners.length;
        winners.forEach((winner, idx) => {
          const payout = share + (idx === 0 ? remainder : 0);
          this.seats[winner].chips += payout;
          payouts[winner] = (payouts[winner] || 0) + payout;
          allWinners.add(winner);
        });
        sidePots.push({ amount, winners, best });
        const names = winners.map(w => this.seats[w].name).join('、');
        this.log('摊牌：' + names + ' 以「' + best.name + '」' +
          (winners.length > 1 ? '平分' : '赢得') + ' ' + amount +
          (levels.length > 1 ? '（边池 ' + sidePots.length + '）' : ''));
      }
      this.pot = 0;
      const winners = [...allWinners];
      this.result = {
        reason: 'showdown',
        winners,
        winner: winners[0],
        payouts,
        evals: evalMap,
        sidePots,
      };
      this.phase = 'showdown';
      this.actingSeat = null;
      this.changed();
    }

    /* UI 在摊牌展示后调用，进入下一手或游戏结束 */
    finishShowdown() {
      if (this.phase !== 'showdown') return;
      if (this.seats[0].chips < this.ante || this.activeCount() < 2) {
        this.phase = 'over';
        this.log(this.seats[0].chips < this.ante ? '你的筹码输光了，游戏结束' : '对手全部破产，你获胜！');
      } else {
        this.phase = 'idle';
      }
      this.changed();
    }
  }

  const api = {
    SUITS, RANKS, rankValue, buildDeck, shuffle,
    evaluate, compareHands, aiDecideDraw, aiDecision, AI_STYLES,
    DrawPokerGame,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.DrawPoker = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
