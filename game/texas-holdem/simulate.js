/* 德州托管策略离线模拟：不启动浏览器，直接跑大量牌局，统计托管玩家的筹码盈亏。
 * 运行：node simulate.js [局数] [每局手数] */
const path = require('node:path');
const Cards = require(path.join(__dirname, '..', 'shared', 'cards.js'));

class StubUI {
  constructor(options) {
    Object.assign(this, options || {});
    this.fanRevealed = true;
    this.dealAnimationActive = false;
    this.showdownAnimationActive = false;
    this.potCollectionActive = false;
  }
  render() {}
  showBubble() {}
  revealHumanHand() { this.fanRevealed = true; }
}
StubUI.thinkingDelay = function () { return 0; };

global.window = global;
global.CasinoCards = Cards;
global.CasinoUI = StubUI;
global.__SMOKE__ = true;
global.__SMOKE_PAUSE_AI__ = true;
global.__casinoTestSpeed = 1;

require(path.join(__dirname, 'holdem.js'));
const game = global.__casinoGame;
const algorithmKey = process.argv[4] || 'cepheus';

const stats = {
  hands: 0,
  voluntaryHands: 0,
  raisedHands: 0,
  allInCalls: 0,
  showdowns: 0,
  showdownWins: 0,
  actions: {},
  aiTrips: { opportunities: 0, aggressive: 0 },
  aiByStyle: {},
};
let handFlags = { voluntary: false, raised: false };
let lastSettledHand = -1;
const tripsSeen = new Set();

const originalStart = game.startHand.bind(game);
game.startHand = function () {
  stats.hands++;
  handFlags = { voluntary: false, raised: false };
  return originalStart();
};

const originalAct = game.actPlayer.bind(game);
game.actPlayer = function (seat, action, value) {
  if (seat === 0) {
    const me = this.players[0];
    const toCall = this.callAmount(me);
    const key = this.phase + ':' + action;
    stats.actions[key] = (stats.actions[key] || 0) + 1;
    if (this.phase === 'preflop') {
      if (action === 'call' || action === 'raise' || action === 'allin') {
        handFlags.voluntary = true;
      }
      if (action === 'raise' || action === 'allin') handFlags.raised = true;
    }
    if (action === 'call' && toCall >= me.chips) stats.allInCalls++;
  }
  /* 按人设统计 AI 的翻前、翻后动作，确认五种对手打法不同。 */
  if (seat > 0) {
    const player = this.players[seat];
    if (player) {
      const styleKey = player.style ? player.style.key : 'none';
      const entry = stats.aiByStyle[styleKey] ||
        (stats.aiByStyle[styleKey] = {});
      const styleAction = this.phase + ':' + action;
      entry[styleAction] = (entry[styleAction] || 0) + 1;
    }
  }
  /* 统计 AI 翻后拿到三条时，是否主动下注或加注（验证 set 不再只跟注）。 */
  if (seat > 0 && ['flop', 'turn', 'river'].includes(this.phase)) {
    const player = this.players[seat];
    if (player && player.hole.length === 2) {
      const evaluation = Cards.best5Of7(player.hole.concat(this.community));
      if (evaluation && evaluation.category === 3) {
        const tripKey = this.handNumber + ':' + seat + ':' + this.phase;
        if (!tripsSeen.has(tripKey)) {
          tripsSeen.add(tripKey);
          stats.aiTrips.opportunities++;
          if (action === 'raise' || action === 'allin') {
            stats.aiTrips.aggressive++;
          }
        }
      }
    }
  }
  const ok = originalAct(seat, action, value);
  if (ok && this.phase === 'settled' && this.handNumber !== lastSettledHand) {
    lastSettledHand = this.handNumber;
    if (handFlags.voluntary) stats.voluntaryHands++;
    if (handFlags.raised) stats.raisedHands++;
    const liveCount = this.players.filter(player => !player.folded).length;
    if (this.community.length === 5 && liveCount > 1 && !this.players[0].folded) {
      stats.showdowns++;
      if (this.result && this.result.winners.includes(0)) stats.showdownWins++;
    }
  }
  return ok;
};

/* 跑一局，返回托管玩家的筹码变化。 */
function playSession(handLimit) {
  game.setAdvancedAlgorithm(algorithmKey);
  game.action('restart');
  const start = game.players[0].chips;
  let steps = 0;
  while (game.handNumber < handLimit && game.phase !== 'over' &&
         steps < handLimit * 300) {
    steps++;
    if (game.phase === 'idle' || game.phase === 'settled') {
      game.action('start');
      continue;
    }
    if (game.actingSeat === 0) {
      if (!game.advancedHumanStep()) {
        const me = game.players[0];
        const toCall = game.callAmount(me);
        if (!game.actPlayer(0, toCall > 0 ? 'fold' : 'check')) break;
      }
      continue;
    }
    if (!game.aiStep()) {
      const actor = game.players[game.actingSeat];
      const toCall = game.callAmount(actor);
      if (!game.actPlayer(actor.index, toCall > 0 ? 'fold' : 'check')) break;
    }
  }
  return {
    delta: game.players[0].chips - start,
    hands: game.handNumber,
    busted: game.phase === 'over',
  };
}

const sessionCount = Number(process.argv[2]) || 40;
const handsPerSession = Number(process.argv[3]) || 50;
let totalDelta = 0;
let winningSessions = 0;
let busts = 0;
let handsPlayed = 0;
const sessionDeltas = [];
const bustHands = [];

for (let i = 0; i < sessionCount; i++) {
  const result = playSession(handsPerSession);
  totalDelta += result.delta;
  handsPlayed += result.hands;
  if (result.delta > 0) winningSessions++;
  if (result.busted) {
    busts++;
    bustHands.push(result.hands);
  }
  sessionDeltas.push(result.delta);
}

sessionDeltas.sort((a, b) => a - b);
const medianDelta = sessionDeltas[Math.floor(sessionDeltas.length / 2)] || 0;
const averageHandsBeforeBust = bustHands.length ?
  +(bustHands.reduce((sum, value) => sum + value, 0) / bustHands.length).toFixed(1) : 0;

console.log(JSON.stringify({
  advancedAlgorithm: algorithmKey,
  lastReason: game.lastAdvancedReason || '',
  sessions: sessionCount,
  handsPerSession,
  handsPlayed,
  totalDelta,
  averageDeltaPerSession: +(totalDelta / sessionCount).toFixed(1),
  medianDeltaPerSession: medianDelta,
  averageDeltaPerHand: +(totalDelta / Math.max(1, handsPlayed)).toFixed(2),
  sessionWinRate: +(winningSessions / sessionCount).toFixed(3),
  busts,
  averageHandsBeforeBust,
  vpip: +(stats.voluntaryHands / Math.max(1, stats.hands)).toFixed(3),
  pfr: +(stats.raisedHands / Math.max(1, stats.hands)).toFixed(3),
  allInCalls: stats.allInCalls,
  showdowns: stats.showdowns,
  showdownWinRate: +(stats.showdownWins / Math.max(1, stats.showdowns)).toFixed(3),
  aiTrips: stats.aiTrips,
  aiByStyle: stats.aiByStyle,
  actions: stats.actions,
}, null, 2));
