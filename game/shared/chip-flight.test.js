/* 筹码飞行落点回归：飞行动画终点必须与落地后筹码中心重合。 */
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const texasUrl = pathToFileURL(path.join(
  __dirname, '..', 'texas-holdem', 'index.html'
)).href;

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  try {
    await page.addInitScript(() => {
      window.__SMOKE__ = true;
      window.__SMOKE_PAUSE_AI__ = true;
    });
    await page.goto(texasUrl, { waitUntil: 'load' });
    await page.waitForFunction(() => {
      const ui = window.__casinoGame && window.__casinoGame.ui;
      return !!(ui && ui.chipPile && ui.chipLayer && ui.humanSeat);
    });
    // 等开局发牌和盲注产生的旧飞行结束，避免它们混入本次落点采样。
    await page.waitForTimeout(1500);

    const targets = await page.evaluate(() => {
      const ui = window.__casinoGame.ui;
      // 关闭冒烟测试的极短动画，按真实 480ms 节奏验证落点。
      window.__SMOKE__ = false;
      window.__disableChipAutoCollapse = true;
      // 隔离初始盲注和自动发牌产生的筹码更新，只观察本次测试发起的一批。
      ui.updateChipAnimations = () => {};
      [...ui.chipLayer.querySelectorAll('.shared-flying-chip')].forEach(chip => {
        chip.getAnimations().forEach(animation => animation.cancel());
      });
      ui.chipLayer.innerHTML = '';
      ui.clearPileChips();
      ui.animateBetChips(1, 990, false);
      return [...ui.chipLayer.querySelectorAll('.shared-flying-chip')].map(chip => ({
        x: Number(chip.dataset.flightTargetX),
        y: Number(chip.dataset.flightTargetY),
        value: Number(chip.dataset.chipValue),
        opacity: Number(getComputedStyle(chip).opacity),
        rotation: Number(chip.dataset.flightLandingRotation),
        initialRotation: Number(chip.dataset.flightStartRotation),
        rotationDelta: Number(chip.dataset.flightRotationDelta),
        spinDirection: chip.dataset.flightSpinDirection,
      }));
    });

    // 最后一枚筹码有 35px 错峰延迟；给足真实动画和浏览器调度余量。
    await page.waitForTimeout(1600);

    const settled = await page.evaluate(() => {
      const ui = window.__casinoGame.ui;
      const sceneRect = ui.scene.getBoundingClientRect();
      const pileRect = ui.chipPile.getBoundingClientRect();
      const chips = [...ui.chipPile.querySelectorAll('.shared-pile-chip')].map(chip => {
        const rect = chip.getBoundingClientRect();
        const left = parseFloat(chip.style.left);
        const top = parseFloat(chip.style.top);
        return {
          x: rect.left + rect.width / 2 - sceneRect.left,
          y: rect.top + rect.height / 2 - sceneRect.top,
          expectedX: pileRect.left + left - sceneRect.left,
          expectedY: pileRect.top + top - sceneRect.top,
          value: Number(chip.dataset.chipValue),
          opacity: Number(getComputedStyle(chip).opacity),
          rotation: Number(chip.dataset.pileRotation),
        };
      });
      return {
        chips,
        flying: ui.chipLayer.querySelectorAll('.shared-flying-chip').length,
      };
    });

    const comparisons = settled.chips.map((chip, index) => {
      const target = targets[index];
      return {
        value: chip.value,
        targetX: target && target.x,
        targetY: target && target.y,
        targetRotation: target && target.rotation,
        settledX: chip.x,
        settledY: chip.y,
        settledRotation: chip.rotation,
        snapDistance: target ? Math.hypot(chip.x - target.x, chip.y - target.y) : Infinity,
        centerOffset: Math.hypot(
          chip.x - chip.expectedX,
          chip.y - chip.expectedY
        ),
      };
    });
    console.log('chip flight settle:', comparisons);

    if (targets.length < 6 || settled.chips.length !== targets.length ||
        settled.flying !== 0) {
      errors.push('筹码拆分数或落地数量错误');
    }
    if (comparisons.some(item => item.snapDistance > 1)) {
      errors.push('飞行筹码落点与静态筹码中心不重合');
    }
    if (comparisons.some(item => item.centerOffset > .75)) {
      errors.push('静态筹码 left/top 没有按中心点定位');
    }
    if (targets.some(target => target.opacity < .99) ||
        settled.chips.some(chip => chip.opacity < .99)) {
      errors.push('飞行或落桌筹码出现了半透明');
    }
    const rotationValues = targets.map(chip => chip.rotation);
    const initialRotations = targets.map(chip => chip.initialRotation);
    const spinDirections = new Set(targets.map(chip => chip.spinDirection));
    const rotationHelpers = await page.evaluate(() => {
      const ui = window.__casinoGame.ui;
      const facings = Array.from({ length: 120 }, () =>
        ui.randomChipFacing());
      const deltas = Array.from({ length: 120 }, () =>
        ui.randomChipRotation(28));
      return {
        facingMin: Math.min(...facings),
        facingMax: Math.max(...facings),
        hasCw: deltas.some(value => value > 0),
        hasCcw: deltas.some(value => value < 0),
        maxDelta: Math.max(...deltas.map(Math.abs)),
      };
    });
    console.log('chip rotation helpers:', rotationHelpers, spinDirections);
    if (new Set(rotationValues).size < 4 ||
        initialRotations.some(angle => angle < 0 || angle >= 360) ||
        new Set(initialRotations).size < 4 ||
        targets.some(chip => Math.abs(chip.rotationDelta) > 28.1) ||
        rotationHelpers.facingMin < 0 ||
        rotationHelpers.facingMax >= 360 ||
        !rotationHelpers.hasCw ||
        !rotationHelpers.hasCcw ||
        rotationHelpers.maxDelta > 28.1 ||
        comparisons.some(item =>
          Math.abs(item.settledRotation - item.targetRotation) > .2)) {
      errors.push('筹码没有随机且连续地旋转落地');
    }

    const allInMixes = await page.evaluate(() => {
      const ui = window.__casinoGame.ui;
      return [150, 600, 1000, 1500, 2000, 5000].map(amount => {
        const chips = ui.visualAllInChipBreakdown(amount);
        return {
          amount,
          count: chips.length,
          values: chips.reduce((sum, chip) => sum + chip.value, 0),
          denominations: new Set(chips.map(chip => chip.value)).size,
        };
      });
    });
    console.log('all-in visual mixes:', allInMixes);
    if (allInMixes.some(mix =>
      mix.values !== mix.amount ||
      mix.count < 6 ||
      mix.count > 28 ||
      mix.denominations < 2
    )) {
      errors.push('All-in 筹码组合没有保持金额或数量过于单一');
    }

    await page.evaluate(() => {
      const ui = window.__casinoGame.ui;
      window.__lastAllInSettlement = null;
      ui.chipLayer.innerHTML = '';
      ui.clearPileChips();
      ui.animateBetChips(0, 150, true);
    });

    await page.waitForFunction(() => {
      const ui = window.__casinoGame.ui;
      const settling = ui.chipPile.querySelectorAll(
        '.shared-pile-chip[data-all-in-settling]'
      ).length;
      return !document.querySelector('.shared-allin-stack') &&
        settling > 0 &&
        settling === (window.__lastAllInSettlement?.origins.length || 0);
    }, null, { timeout: 2000 });

    const allInContinuity = await page.evaluate(() => {
      const ui = window.__casinoGame.ui;
      const sceneRect = ui.scene.getBoundingClientRect();
      const pileRect = ui.chipPile.getBoundingClientRect();
      const chips = [...ui.chipPile.querySelectorAll(
        '.shared-pile-chip[data-all-in-settling]'
      )].map(chip => {
        const firstFrame = chip.getAnimations()[0]?.effect.getKeyframes()[0];
        const match = firstFrame?.transform?.match(
          /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/
        );
        const finalX = pileRect.left + parseFloat(chip.style.left) - sceneRect.left;
        const finalY = pileRect.top + parseFloat(chip.style.top) - sceneRect.top;
        return {
          x: finalX + (match ? Number(match[1]) : NaN),
          y: finalY + (match ? Number(match[2]) : NaN),
          finalX,
          finalY,
          translate: match ? [Number(match[1]), Number(match[2])] : null,
          value: Number(chip.dataset.chipValue),
          opacity: Number(getComputedStyle(chip).opacity),
          rotation: Number(chip.dataset.pileRotation),
          hasSettlementAnimation: !!firstFrame,
        };
      });
      return {
        chips,
        origins: window.__lastAllInSettlement?.origins || [],
      };
    });

    const allInErrors = allInContinuity.chips.map((chip, index) => {
      const origin = allInContinuity.origins[index];
      return origin ? Math.hypot(chip.x - origin.x, chip.y - origin.y) : Infinity;
    });
    console.log('all-in settlement origins:', allInContinuity.origins);
    console.log('all-in settlement starts:', allInContinuity.chips);
    console.log('all-in settlement continuity:', allInErrors);
    if (allInContinuity.origins.length < 6 ||
        allInContinuity.chips.length !== allInContinuity.origins.length ||
        allInContinuity.chips.reduce((sum, chip) => sum + chip.value, 0) !== 150 ||
        new Set(allInContinuity.chips.map(chip => chip.rotation)).size < 3 ||
        allInContinuity.chips.some(chip =>
          chip.rotation < 0 || chip.rotation >= 360) ||
        allInContinuity.chips.some(chip => chip.opacity < .99) ||
        allInContinuity.chips.some(chip => !chip.hasSettlementAnimation) ||
        allInErrors.some(distance => distance > 1.5)) {
      errors.push('All-in 整堆消失时没有从原位置连续散开');
    }

    await page.evaluate(() => {
      const ui = window.__casinoGame.ui;
      window.__SMOKE__ = false;
      ui.clearPileChips();
      ui.addPileChip(ui.chipCatalogue()[0], 0);
      window.__opacityCollection = ui.startPotCollection({
        handNumber: 900001,
        result: {
          awards: [{ winners: [0], amount: 1000 }],
        },
      });
    });
    await page.waitForFunction(() =>
      document.querySelectorAll('.shared-scoop-chip').length > 0
    );
    const collectionTransparency = await page.evaluate(() => ({
      pileVisibility: getComputedStyle(
        window.__casinoGame.ui.chipPile).visibility,
      pileOpacity: Number(getComputedStyle(
        window.__casinoGame.ui.chipPile).opacity),
      chipOpacities: [
        ...document.querySelectorAll(
          '.shared-pile-chip, .shared-scoop-chip, .shared-flying-chip, .shared-allin-chip'
        ),
      ].map(chip => Number(getComputedStyle(chip).opacity)),
    }));
    console.log('chip collection opacity:', collectionTransparency);
    if (collectionTransparency.pileVisibility !== 'hidden' ||
        collectionTransparency.pileOpacity < .99 ||
        collectionTransparency.chipOpacities.some(opacity => opacity < .99)) {
      errors.push('收池筹码仍通过半透明模拟消失');
    }
    await page.evaluate(() => window.__opacityCollection);
  } catch (error) {
    errors.push(error.stack || error.message);
  } finally {
    await browser.close();
  }

  if (errors.length) {
    console.error('CHIP FLIGHT SETTLE FAILED');
    errors.forEach(error => console.error('- ' + error));
    process.exit(1);
  }
  console.log('CHIP FLIGHT SETTLE OK');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
