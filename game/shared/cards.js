/* 多玩法共用的牌组、牌型与边池工具。浏览器和 Node.js 都可加载。 */
(function (global) {
  'use strict';

  const SUITS = [
    { key: 'S', symbol: '♠', name: '黑桃', color: 'black' },
    { key: 'H', symbol: '♥', name: '红心', color: 'red' },
    { key: 'D', symbol: '♦', name: '方块', color: 'red' },
    { key: 'C', symbol: '♣', name: '梅花', color: 'black' },
  ];
  const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const VALUES = {};
  RANKS.forEach((rank, index) => { VALUES[rank] = index + 2; });

  function value(card) {
    return VALUES[String(card.rank)] || 2;
  }

  function createDeck(options) {
    const deck = [];
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        deck.push({ rank, suit: suit.key, id: rank + suit.key });
      }
    }
    if (options && options.jokers) {
      deck.push({ rank: '小王', suit: 'JOKER', id: 'joker-small', joker: true });
      deck.push({ rank: '大王', suit: 'JOKER', id: 'joker-big', joker: true });
    }
    return deck;
  }

  function shuffle(deck, rng) {
    const random = rng || Math.random;
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const temp = deck[i];
      deck[i] = deck[j];
      deck[j] = temp;
    }
    return deck;
  }

  function straightHigh(values) {
    const unique = [...new Set(values)].sort((a, b) => a - b);
    if (unique.length !== 5) return 0;
    if (unique[4] - unique[0] === 4) return unique[4];
    if (unique.join(',') === '2,3,4,5,14') return 5;
    return 0;
  }

  function evaluate5(cards) {
    if (!cards || cards.length !== 5) return null;
    const values = cards.map(value).sort((a, b) => a - b);
    const isFlush = new Set(cards.map(card => card.suit)).size === 1;
    const topStraight = straightHigh(values);
    const counts = new Map();
    for (const n of values) counts.set(n, (counts.get(n) || 0) + 1);
    const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);

    let category;
    let name;
    let tiebreak;
    if (isFlush && topStraight) {
      category = 8;
      name = topStraight === 14 ? '皇家同花顺' : '同花顺';
      tiebreak = [topStraight];
    } else if (groups[0][1] === 4) {
      category = 7;
      name = '四条';
      tiebreak = [groups[0][0], groups[1][0]];
    } else if (groups[0][1] === 3 && groups[1][1] === 2) {
      category = 6;
      name = '葫芦';
      tiebreak = [groups[0][0], groups[1][0]];
    } else if (isFlush) {
      category = 5;
      name = '同花';
      tiebreak = values.slice().reverse();
    } else if (topStraight) {
      category = 4;
      name = '顺子';
      tiebreak = [topStraight];
    } else if (groups[0][1] === 3) {
      category = 3;
      name = '三条';
      tiebreak = [groups[0][0], ...groups.slice(1).map(group => group[0]).sort((a, b) => b - a)];
    } else if (groups[0][1] === 2 && groups[1][1] === 2) {
      category = 2;
      name = '两对';
      tiebreak = [groups[0][0], groups[1][0], groups[2][0]];
    } else if (groups[0][1] === 2) {
      category = 1;
      name = '一对';
      tiebreak = [groups[0][0], ...groups.slice(1).map(group => group[0]).sort((a, b) => b - a)];
    } else {
      category = 0;
      name = '高牌';
      tiebreak = values.slice().reverse();
    }
    return { category, name, tiebreak, cards: cards.slice() };
  }

  function compareEvaluations(left, right) {
    if (!left) return -1;
    if (!right) return 1;
    if (left.category !== right.category) return left.category - right.category;
    for (let i = 0; i < Math.max(left.tiebreak.length, right.tiebreak.length); i++) {
      const a = left.tiebreak[i] || 0;
      const b = right.tiebreak[i] || 0;
      if (a !== b) return a - b;
    }
    return 0;
  }

  function best5Of7(cards) {
    if (!cards || cards.length < 5) return null;
    if (cards.length === 5) return evaluate5(cards);
    if (cards.length === 6) {
      let best = null;
      for (let skip = 0; skip < 6; skip++) {
        const hand = cards.filter((card, index) => index !== skip);
        const current = evaluate5(hand);
        if (!best || compareEvaluations(current, best) > 0) best = current;
      }
      return best;
    }
    let best = null;
    for (let a = 0; a < 3; a++) {
      for (let b = a + 1; b < 4; b++) {
        for (let c = b + 1; c < 5; c++) {
          for (let d = c + 1; d < 6; d++) {
            for (let e = d + 1; e < 7; e++) {
              const hand = [cards[a], cards[b], cards[c], cards[d], cards[e]];
              const current = evaluate5(hand);
              if (!best || compareEvaluations(current, best) > 0) best = current;
            }
          }
        }
      }
    }
    return best;
  }

  function evaluateZhaJinHua(cards) {
    if (!cards || cards.length !== 3) return null;
    const values = cards.map(value).sort((a, b) => a - b);
    const isFlush = new Set(cards.map(card => card.suit)).size === 1;
    let high = 0;
    if (values[2] - values[0] === 2 && values[1] - values[0] === 1) high = values[2];
    if (values.join(',') === '2,3,14') high = 3;
    const counts = new Map();
    for (const n of values) counts.set(n, (counts.get(n) || 0) + 1);
    const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);

    if (groups[0][1] === 3) {
      return { category: 6, name: '豹子', tiebreak: [groups[0][0]], cards: cards.slice() };
    }
    if (isFlush && high) {
      return { category: 5, name: '同花顺', tiebreak: [high], cards: cards.slice() };
    }
    if (isFlush) {
      return { category: 4, name: '金花', tiebreak: values.slice().reverse(), cards: cards.slice() };
    }
    if (high) {
      return { category: 3, name: '顺子', tiebreak: [high], cards: cards.slice() };
    }
    if (groups[0][1] === 2) {
      return {
        category: 2,
        name: '对子',
        tiebreak: [groups[0][0], groups[1][0]],
        cards: cards.slice(),
      };
    }
    return { category: 1, name: '单张', tiebreak: values.slice().reverse(), cards: cards.slice() };
  }

  function buildSidePots(players) {
    const levels = [...new Set(players
      .map(player => Math.max(0, player.committed || 0))
      .filter(amount => amount > 0))].sort((a, b) => a - b);
    const pots = [];
    let previous = 0;
    for (const level of levels) {
      const contributors = players
        .map((player, index) => ({ player, index }))
        .filter(entry => (entry.player.committed || 0) >= level);
      const amount = (level - previous) * contributors.length;
      previous = level;
      if (!amount) continue;
      const eligible = contributors
        .map(entry => entry.index)
        .filter(index => !players[index].folded);
      if (eligible.length) pots.push({ amount, eligible, contributors });
    }
    return pots;
  }

  function awardPots(players, evaluate) {
    const pots = buildSidePots(players);
    const awards = [];
    const won = players.map(() => 0);
    const allWinners = new Set();
    for (let potIndex = 0; potIndex < pots.length; potIndex++) {
      const pot = pots[potIndex];
      let best = null;
      const evaluated = pot.eligible.map(index => ({
        index,
        result: evaluate(players[index].cards, players[index]),
      })).filter(entry => entry.result);
      if (!evaluated.length) continue;
      best = evaluated[0];
      for (const entry of evaluated) {
        if (compareEvaluations(entry.result, best.result) > 0) best = entry;
      }
      const winners = evaluated
        .filter(entry => compareEvaluations(entry.result, best.result) === 0)
        .map(entry => entry.index);
      const share = Math.floor(pot.amount / winners.length);
      const remainder = pot.amount - share * winners.length;
      winners.forEach((winner, index) => {
        const prize = share + (index === 0 ? remainder : 0);
        players[winner].chips += prize;
        won[winner] += prize;
        allWinners.add(winner);
      });
      awards.push({
        potIndex,
        amount: pot.amount,
        winners,
        name: best.result.name,
      });
    }
    return { awards, winners: [...allWinners], won, pots };
  }

  const api = {
    SUITS,
    RANKS,
    value,
    createDeck,
    shuffle,
    evaluate5,
    evaluateZhaJinHua,
    compareEvaluations,
    best5Of7,
    buildSidePots,
    awardPots,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.CasinoCards = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
