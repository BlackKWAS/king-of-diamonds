/* 五张手牌共用的扇形角度和圆弧几何。 */
(function (root) {
  'use strict';

  const FULL_ANGLE_STEP = 8;

  function stagedAngle(index, count) {
    const cardIndex = Math.max(0, Math.floor(Number(index) || 0));
    const visible = Math.max(0, Math.min(5, Math.floor(Number(count) || 0)));
    if (visible <= 0) return 0;
    if (visible >= 5) return (cardIndex - 2) * FULL_ANGLE_STEP;
    const start = 4 - visible;
    if (cardIndex < start) return 0;
    return (cardIndex - start) * 16 / visible;
  }

  function arcPosition(index) {
    const cardIndex = Math.max(0, Math.floor(Number(index) || 0));
    const angle = (cardIndex - 2) * FULL_ANGLE_STEP;
    const radians = angle * Math.PI / 180;
    return {
      angle,
      sin: Math.sin(radians),
      rise: 1 - Math.cos(radians),
    };
  }

  const api = {
    FULL_ANGLE_STEP,
    stagedAngle,
    arcPosition,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) root.CasinoCardFanLayout = api;
})(typeof window !== 'undefined' ? window : globalThis);
