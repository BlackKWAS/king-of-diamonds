/* 大厅展示手牌：默认正面，逐次点击或滑动展开下一张，最后进入圆弧。 */
(function () {
  'use strict';

  const stack = document.querySelector('.hero-card-stack');
  if (!stack) return;
  const FanLayout = window.CasinoCardFanLayout;
  const cards = [...stack.querySelectorAll('.hero-fan-card')];
  const hint = document.querySelector('.hero-card-hint');
  if (!cards.length) return;

  let visibleCount = 0;
  let arcMode = false;
  let pointer = null;

  function stackPosition(index) {
    return { x: 0, y: 0, rotation: 0 };
  }

  function fanPosition(index) {
    // 最上面的 A 先展开，之后每张新牌直接移到自己的圆弧位置，
    // 不再只做几度旋转而继续被上一张牌盖住。
    const revealed = visibleCount > 0 && index >= 5 - visibleCount;
    if (!revealed) return stackPosition(index);
    const geometry = FanLayout.arcPosition(index);
    const radius = 336;
    return {
      x: radius * geometry.sin,
      // 中间牌的水平位置原本与叠牌相同，额外上移让每次开扇都有可见变化。
      y: radius * geometry.rise - 12,
      rotation: geometry.angle,
    };
  }

  function transformFor(position) {
    return 'translate(' + position.x.toFixed(2) + 'px, ' +
      position.y.toFixed(2) + 'px) rotate(' +
      position.rotation.toFixed(2) + 'deg)';
  }

  function hintText() {
    if (visibleCount === 0) return '点击开扇';
    if (visibleCount < 5) return '滑动或点击 · 展开下一张';
    if (!arcMode) return '再滑动一次';
    return '点击重看';
  }

  function render(animate) {
    cards.forEach((card, index) => {
      const before = card.style.transform;
      const target = transformFor(fanPosition(index));
      card.style.zIndex = String(1 + index);
      if (animate && before && before !== target && card.animate) {
        card.getAnimations().forEach(animation => {
          if (animation.effect &&
              animation.effect.target === card) {
            animation.cancel();
          }
        });
        card.animate([
          { transform: before },
          { transform: target },
        ], {
          duration: 480,
          easing: 'cubic-bezier(.2,.72,.24,1)',
        });
      }
      card.style.transform = target;
    });
    stack.dataset.fanArc = arcMode ? 'true' : 'false';
    stack.dataset.fanStep = String(visibleCount);
    stack.setAttribute('aria-pressed', 'true');
    stack.setAttribute(
      'aria-label',
      visibleCount === 0 ?
        '五张正面手牌整齐叠放，点击开扇' :
        '五张正面手牌，当前展开 ' + visibleCount + ' 张，滑动继续'
    );
    if (hint) hint.textContent = hintText();
    window.__lobbyFanState = {
      visibleCount,
      arcMode,
    };
  }

  function nextStep() {
    if (visibleCount < 5) {
      visibleCount += 1;
      arcMode = visibleCount === 5;
      render(true);
      return;
    }
    visibleCount = 0;
    arcMode = false;
    render(true);
  }

  stack.addEventListener('pointerdown', event => {
    if (event.button != null && event.button !== 0) return;
    event.preventDefault();
    pointer = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dragged: false,
    };
    stack.classList.add('is-dragging');
    stack.setPointerCapture(event.pointerId);
  });

  stack.addEventListener('pointermove', event => {
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.startX;
    const dy = event.clientY - pointer.startY;
    if (Math.hypot(dx, dy) > 10) pointer.dragged = true;
  });

  function finishPointer(event, cancelled) {
    if (!pointer || pointer.id !== event.pointerId) return;
    const state = pointer;
    pointer = null;
    stack.classList.remove('is-dragging');
    if (stack.hasPointerCapture(event.pointerId)) {
      stack.releasePointerCapture(event.pointerId);
    }
    if (cancelled) return;
    if (!state.dragged ||
        Math.abs(event.clientX - state.startX) >= 20) {
      nextStep();
    }
  }

  stack.addEventListener('pointerup', event => finishPointer(event, false));
  stack.addEventListener('pointercancel', event => finishPointer(event, true));

  stack.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ' ||
        event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      nextStep();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (arcMode) {
        arcMode = false;
      } else {
        visibleCount = Math.max(0, visibleCount - 1);
      }
      render(true);
    } else if (event.key === 'Home' || event.key === 'Escape') {
      event.preventDefault();
      visibleCount = 0;
      arcMode = false;
      render(true);
    } else if (event.key === 'End') {
      event.preventDefault();
      visibleCount = 5;
      arcMode = true;
      render(true);
    }
  });

  render(false);
})();
