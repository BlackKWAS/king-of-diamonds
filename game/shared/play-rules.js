/* 斗地主、跑得快、十三水、斗牛和三公共用的纯规则。 */
(function (global) {
  'use strict';

  const Cards = global.CasinoCards ||
    (typeof require === 'function' ? require('./cards.js') : null);
  const TYPE_NAME = {
    rocket: '王炸',
    bomb: '炸弹',
    single: '单张',
    pair: '对子',
    triple: '三条',
    triple_single: '三带一',
    triple_pair: '三带二',
    straight: '顺子',
    pair_straight: '连对',
    plane: '飞机',
  };

  function isJoker(card) {
    return !!card && (card.joker || card.suit === 'JOKER' ||
      card.rank === '小王' || card.rank === '大王');
  }

  function climbValue(card) {
    if (!card) return 0;
    if (card.rank === '小王') return 16;
    if (card.rank === '大王') return 17;
    const value = Cards.value(card);
    return value === 2 ? 15 : value;
  }

  function sortedCards(cards) {
    return cards.slice().sort((a, b) =>
      climbValue(a) - climbValue(b) || String(a.suit).localeCompare(String(b.suit)));
  }

  function bucketCards(cards) {
    const buckets = new Map();
    sortedCards(cards).forEach(card => {
      const value = climbValue(card);
      if (!buckets.has(value)) buckets.set(value, []);
      buckets.get(value).push(card);
    });
    return buckets;
  }

  function isConsecutive(values) {
    for (let index = 1; index < values.length; index++) {
      if (values[index] !== values[index - 1] + 1) return false;
    }
    return true;
  }

  function classifyPlay(cards) {
    if (!Array.isArray(cards) || !cards.length) return null;
    const sorted = sortedCards(cards);
    const buckets = bucketCards(sorted);
    const groups = [...buckets.entries()]
      .map(([rank, list]) => ({ rank, cards: list }))
      .sort((a, b) => b.cards.length - a.cards.length || b.rank - a.rank);
    const count = sorted.length;
    const jokers = sorted.filter(isJoker);

    if (count === 2 && jokers.length === 2) {
      return { type: 'rocket', name: TYPE_NAME.rocket, rank: 17, size: 2, cards: sorted };
    }
    if (count === 4 && groups[0].cards.length === 4) {
      return { type: 'bomb', name: TYPE_NAME.bomb, rank: groups[0].rank, size: 4, cards: sorted };
    }
    if (count === 1) {
      return { type: 'single', name: TYPE_NAME.single, rank: climbValue(sorted[0]), size: 1, cards: sorted };
    }
    if (count === 2 && groups[0].cards.length === 2 && !isJoker(groups[0].cards[0])) {
      return { type: 'pair', name: TYPE_NAME.pair, rank: groups[0].rank, size: 2, cards: sorted };
    }
    if (count === 3 && groups[0].cards.length === 3 && !isJoker(groups[0].cards[0])) {
      return { type: 'triple', name: TYPE_NAME.triple, rank: groups[0].rank, size: 3, cards: sorted };
    }
    if (count === 4 && groups[0].cards.length === 3 &&
        groups[1] && groups[1].cards.length === 1) {
      return {
        type: 'triple_single',
        name: TYPE_NAME.triple_single,
        rank: groups[0].rank,
        size: 4,
        cards: sorted,
      };
    }
    if (count === 5 && groups[0].cards.length === 3 &&
        groups[1] && groups[1].cards.length === 2) {
      return {
        type: 'triple_pair',
        name: TYPE_NAME.triple_pair,
        rank: groups[0].rank,
        size: 5,
        cards: sorted,
      };
    }
    const values = [...buckets.keys()].sort((a, b) => a - b);
    if (count >= 5 && groups.every(group => group.cards.length === 1) &&
        values.every(value => value < 15) && isConsecutive(values)) {
      return {
        type: 'straight',
        name: TYPE_NAME.straight,
        rank: values[values.length - 1],
        size: count,
        cards: sorted,
      };
    }
    if (count >= 6 && count % 2 === 0 &&
        groups.every(group => group.cards.length === 2) &&
        values.every(value => value < 15) &&
        values.length >= 3 && isConsecutive(values)) {
      return {
        type: 'pair_straight',
        name: TYPE_NAME.pair_straight,
        rank: values[values.length - 1],
        size: count,
        cards: sorted,
      };
    }
    if (count >= 6 && count % 3 === 0 &&
        groups.every(group => group.cards.length === 3) &&
        values.every(value => value < 15) &&
        values.length >= 2 && isConsecutive(values)) {
      return {
        type: 'plane',
        name: TYPE_NAME.plane,
        rank: values[values.length - 1],
        size: count,
        cards: sorted,
      };
    }
    return null;
  }

  function canBeat(candidate, previous) {
    if (!candidate) return false;
    if (!previous) return true;
    if (candidate.type === 'rocket') return previous.type !== 'rocket';
    if (previous.type === 'rocket') return false;
    if (candidate.type === 'bomb') {
      return previous.type !== 'bomb' || candidate.rank > previous.rank;
    }
    if (previous.type === 'bomb') return false;
    return candidate.type === previous.type &&
      candidate.size === previous.size &&
      candidate.rank > previous.rank;
  }

  function generatePlays(hand) {
    const buckets = bucketCards(hand);
    const plays = [];
    const seen = new Set();
    const add = cards => {
      const combo = classifyPlay(cards);
      if (!combo) return;
      const key = sortedCards(cards).map(card => card.id).join('|');
      if (seen.has(key)) return;
      seen.add(key);
      plays.push(combo);
    };
    const entries = [...buckets.entries()].sort((a, b) => a[0] - b[0]);
    entries.forEach(([, list]) => {
      add([list[0]]);
      if (list.length >= 2) add(list.slice(0, 2));
      if (list.length >= 3) add(list.slice(0, 3));
      if (list.length >= 4) add(list.slice(0, 4));
    });
    entries.forEach(([rank, list]) => {
      if (list.length < 3 || rank >= 15) return;
      const triple = list.slice(0, 3);
      const singles = entries
        .filter(([otherRank]) => otherRank !== rank)
        .map(([, cards]) => cards[0])
        .filter(Boolean)
        .sort((a, b) => climbValue(a) - climbValue(b));
      const pairs = entries
        .filter(([otherRank, cards]) => otherRank !== rank && cards.length >= 2)
        .map(([, cards]) => cards.slice(0, 2))
        .sort((a, b) => climbValue(a[0]) - climbValue(b[0]));
      if (singles[0]) add(triple.concat([singles[0]]));
      if (pairs[0]) add(triple.concat(pairs[0]));
    });

    const singleRuns = entries
      .filter(([rank, list]) => rank < 15 && list.length)
      .map(([rank]) => rank);
    const pairRuns = entries
      .filter(([rank, list]) => rank < 15 && list.length >= 2)
      .map(([rank]) => rank);
    const tripleRuns = entries
      .filter(([rank, list]) => rank < 15 && list.length >= 3)
      .map(([rank]) => rank);

    function contiguousRuns(values) {
      const runs = [];
      let run = [];
      values.forEach(value => {
        if (!run.length || value === run[run.length - 1] + 1) run.push(value);
        else {
          if (run.length) runs.push(run);
          run = [value];
        }
      });
      if (run.length) runs.push(run);
      return runs;
    }

    contiguousRuns(singleRuns).forEach(run => {
      for (let length = 5; length <= run.length; length++) {
        for (let start = 0; start + length <= run.length; start++) {
          add(run.slice(start, start + length).map(rank => buckets.get(rank)[0]));
        }
      }
    });
    contiguousRuns(pairRuns).forEach(run => {
      for (let length = 3; length <= run.length; length++) {
        for (let start = 0; start + length <= run.length; start++) {
          add(run.slice(start, start + length)
            .flatMap(rank => buckets.get(rank).slice(0, 2)));
        }
      }
    });
    contiguousRuns(tripleRuns).forEach(run => {
      for (let length = 2; length <= run.length; length++) {
        for (let start = 0; start + length <= run.length; start++) {
          add(run.slice(start, start + length)
            .flatMap(rank => buckets.get(rank).slice(0, 3)));
        }
      }
    });
    const smallJoker = hand.find(card => card.rank === '小王');
    const bigJoker = hand.find(card => card.rank === '大王');
    if (smallJoker && bigJoker) add([smallJoker, bigJoker]);
    return plays;
  }

  function chooseMove(hand, previous, styleKey) {
    const candidates = generatePlays(hand).filter(play => canBeat(play, previous));
    if (!candidates.length) return null;
    const bombPenalty = play =>
      play.type === 'bomb' ? 1 : (play.type === 'rocket' ? 2 : 0);
    if (!previous) {
      candidates.sort((a, b) =>
        bombPenalty(a) - bombPenalty(b) ||
        b.size - a.size ||
        a.rank - b.rank);
      return candidates[0].cards;
    }
    const normal = candidates.filter(play => play.type !== 'bomb' && play.type !== 'rocket');
    const pool = normal.length ? normal : candidates;
    pool.sort((a, b) =>
      bombPenalty(a) - bombPenalty(b) ||
      a.rank - b.rank ||
      a.size - b.size);
    if (styleKey === 'bluffer' && candidates.length > 1 && Math.random() < .18) {
      return candidates[candidates.length - 1].cards;
    }
    return pool[0].cards;
  }

  function combinationIndexes(length, choose) {
    const output = [];
    const current = [];
    function walk(start) {
      if (current.length === choose) {
        output.push(current.slice());
        return;
      }
      for (let index = start; index < length; index++) {
        current.push(index);
        walk(index + 1);
        current.pop();
      }
    }
    walk(0);
    return output;
  }

  function evaluateThirteenPart(cards) {
    if (cards.length === 5) return Cards.evaluate5(cards);
    if (cards.length !== 3) return null;
    const values = cards.map(Cards.value).sort((a, b) => a - b);
    const flush = new Set(cards.map(card => card.suit)).size === 1;
    const straight = (values[1] === values[0] + 1 && values[2] === values[1] + 1) ||
      values.join(',') === '2,3,14';
    const counts = new Map();
    values.forEach(value => counts.set(value, (counts.get(value) || 0) + 1));
    const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    if (flush && straight) {
      return { category: 8, name: '同花顺', tiebreak: [values[2]], cards: cards.slice() };
    }
    if (flush) {
      return { category: 5, name: '同花', tiebreak: values.slice().reverse(), cards: cards.slice() };
    }
    if (straight) {
      return { category: 4, name: '顺子', tiebreak: [values[2]], cards: cards.slice() };
    }
    if (groups[0][1] === 3) {
      return { category: 3, name: '三条', tiebreak: [groups[0][0]], cards: cards.slice() };
    }
    if (groups[0][1] === 2) {
      return {
        category: 1,
        name: '一对',
        tiebreak: [groups[0][0], groups[1][0]],
        cards: cards.slice(),
      };
    }
    return { category: 0, name: '高牌', tiebreak: values.slice().reverse(), cards: cards.slice() };
  }

  function validateThirteen(groups) {
    if (!groups || !Array.isArray(groups.front) ||
        !Array.isArray(groups.middle) || !Array.isArray(groups.back)) return false;
    if (groups.front.length !== 3 || groups.middle.length !== 5 || groups.back.length !== 5) {
      return false;
    }
    const all = groups.front.concat(groups.middle, groups.back);
    if (new Set(all.map(card => card.id)).size !== 13) return false;
    return Cards.compareEvaluations(
      evaluateThirteenPart(groups.front), evaluateThirteenPart(groups.middle)
    ) <= 0 && Cards.compareEvaluations(
      evaluateThirteenPart(groups.middle), evaluateThirteenPart(groups.back)
    ) <= 0;
  }

  function autoArrangeThirteen(cards) {
    if (!Array.isArray(cards) || cards.length !== 13) return null;
    const backCombos = combinationIndexes(13, 5)
      .map(indexes => indexes.map(index => cards[index]))
      .sort((a, b) => Cards.compareEvaluations(
        Cards.evaluate5(b), Cards.evaluate5(a)
      ));
    for (const back of backCombos) {
      const backIds = new Set(back.map(card => card.id));
      const rest = cards.filter(card => !backIds.has(card.id));
      const middleCombos = combinationIndexes(8, 5)
        .map(indexes => indexes.map(index => rest[index]))
        .sort((a, b) => Cards.compareEvaluations(
          Cards.evaluate5(b), Cards.evaluate5(a)
        ));
      for (const middle of middleCombos) {
        const middleIds = new Set(middle.map(card => card.id));
        const front = rest.filter(card => !middleIds.has(card.id));
        const groups = { front, middle, back };
        if (validateThirteen(groups)) return groups;
      }
    }
    return null;
  }

  function compareThirteenGroups(left, right) {
    const leftValid = validateThirteen(left);
    const rightValid = validateThirteen(right);
    if (!leftValid || !rightValid) {
      if (!leftValid && !rightValid) return 0;
      return leftValid ? 6 : -6;
    }
    let score = 0;
    const sectionPairs = ['front', 'middle', 'back'];
    sectionPairs.forEach(section => {
      const comparison = Cards.compareEvaluations(
        evaluateThirteenPart(left[section]), evaluateThirteenPart(right[section])
      );
      score += comparison > 0 ? 1 : (comparison < 0 ? -1 : 0);
    });
    if (score === 3) score += 3;
    if (score === -3) score -= 3;
    return score;
  }

  function bullPoint(card) {
    if (card.rank === 'A') return 1;
    if (['J', 'Q', 'K'].includes(card.rank)) return 10;
    return Number(card.rank) || 0;
  }

  function evaluateBull(cards) {
    if (!cards || cards.length !== 5) return null;
    let triple = null;
    for (let a = 0; a < 3 && !triple; a++) {
      for (let b = a + 1; b < 4 && !triple; b++) {
        for (let c = b + 1; c < 5; c++) {
          if ((bullPoint(cards[a]) + bullPoint(cards[b]) + bullPoint(cards[c])) % 10 === 0) {
            triple = [a, b, c];
            break;
          }
        }
      }
    }
    const high = cards.map(Cards.value).sort((a, b) => b - a);
    if (!triple) {
      return {
        category: 0,
        name: '无牛',
        tiebreak: high,
        multiplier: 1,
        cards: cards.slice(),
      };
    }
    const chosen = new Set(triple);
    const rest = cards.filter((card, index) => !chosen.has(index));
    const point = (bullPoint(rest[0]) + bullPoint(rest[1])) % 10;
    const category = point === 0 ? 10 : point;
    const name = point === 0 ? '牛牛' : '牛' + point;
    return {
      category,
      name,
      tiebreak: [Math.max(...rest.map(Cards.value))].concat(high),
      multiplier: point === 0 ? 3 : (point >= 7 ? 2 : 1),
      cards: cards.slice(),
    };
  }

  function sanGongPoint(card) {
    if (card.rank === 'A') return 1;
    if (['10', 'J', 'Q', 'K'].includes(card.rank)) return 10;
    return Number(card.rank) || 0;
  }

  function evaluateSanGong(cards) {
    if (!cards || cards.length !== 3) return null;
    const faces = cards.filter(card => ['J', 'Q', 'K'].includes(card.rank));
    const high = cards.map(Cards.value).sort((a, b) => b - a);
    if (faces.length === 3) {
      return {
        category: 11,
        name: '三公',
        tiebreak: high,
        multiplier: 3,
        cards: cards.slice(),
      };
    }
    const point = cards.reduce((sum, card) => sum + sanGongPoint(card), 0) % 10;
    return {
      category: point,
      name: point === 0 ? '零点' : point + '点',
      tiebreak: high,
      multiplier: point === 9 ? 2 : 1,
      cards: cards.slice(),
    };
  }

  const api = {
    climbValue,
    classifyPlay,
    canBeat,
    generatePlays,
    chooseMove,
    evaluateThirteenPart,
    validateThirteen,
    autoArrangeThirteen,
    compareThirteenGroups,
    evaluateBull,
    evaluateSanGong,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.PlayRules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
