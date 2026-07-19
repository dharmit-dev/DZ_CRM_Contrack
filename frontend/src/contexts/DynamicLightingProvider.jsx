import React, { useEffect } from 'react';

const offscreen = { x: -1000, y: -1000 };

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const resetElementVars = (element, vars) => {
  if (!element) return;
  vars.forEach(name => element.style.removeProperty(name));
};

export const DynamicLightingProvider = ({ children }) => {
  useEffect(() => {
    const root = document.documentElement;
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    let frameId;
    let isVisible = document.visibilityState === 'visible';
    let reduceMotion = motionQuery.matches;
    let pointer = { ...offscreen };
    let glow = { ...offscreen, vx: 0, vy: 0 };
    let activeCard = null;
    let activeButton = null;

    const cardVars = [
      '--surface-x',
      '--surface-y',
      '--tilt-x',
      '--tilt-y',
      '--shadow-x',
      '--shadow-y',
      '--card-lift',
    ];
    const buttonVars = ['--magnet-x', '--magnet-y', '--magnet-scale'];

    const isInteractiveButton = element => {
      if (!element) return false;
      return element.closest('button, a.btn-primary, a.btn-secondary, a.btn-danger, a[role="button"]');
    };

    const syncActiveTargets = element => {
      const card = element?.closest?.('.card') || null;
      const button = isInteractiveButton(element);

      if (card !== activeCard) {
        resetElementVars(activeCard, cardVars);
        activeCard = card;
      }

      if (button !== activeButton) {
        resetElementVars(activeButton, buttonVars);
        activeButton = button;
      }
    };

    const setPointer = event => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      if (glow.x === offscreen.x) {
        glow.x = pointer.x;
        glow.y = pointer.y;
      }
    };

    const handlePointerMove = event => {
      setPointer(event);
      syncActiveTargets(document.elementFromPoint(pointer.x, pointer.y));
    };

    const handlePointerOver = event => {
      syncActiveTargets(event.target);
    };

    const handlePointerOut = event => {
      if (activeCard && !activeCard.contains(event.relatedTarget)) {
        resetElementVars(activeCard, cardVars);
        activeCard = null;
      }

      if (activeButton && !activeButton.contains(event.relatedTarget)) {
        resetElementVars(activeButton, buttonVars);
        activeButton = null;
      }
    };

    const handlePointerLeave = () => {
      pointer = { ...offscreen };
      resetElementVars(activeCard, cardVars);
      resetElementVars(activeButton, buttonVars);
      activeCard = null;
      activeButton = null;
    };

    const handleClick = event => {
      if (reduceMotion) return;
      const button = isInteractiveButton(event.target);
      if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') return;

      const rect = button.getBoundingClientRect();
      const ripple = document.createElement('span');
      const size = Math.max(rect.width, rect.height) * 1.35;

      ripple.className = 'button-ripple';
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${event.clientY - rect.top - size / 2}px`;

      button.appendChild(ripple);
      window.setTimeout(() => ripple.remove(), 520);
    };

    const handleVisibility = () => {
      isVisible = document.visibilityState === 'visible';
    };

    const handleMotionChange = event => {
      reduceMotion = event.matches;
      root.toggleAttribute('data-reduced-motion', reduceMotion);
      if (reduceMotion) {
        resetElementVars(activeCard, cardVars);
        resetElementVars(activeButton, buttonVars);
      }
    };

    const updateCard = () => {
      if (!activeCard || reduceMotion) return;

      const rect = activeCard.getBoundingClientRect();
      const localX = pointer.x - rect.left;
      const localY = pointer.y - rect.top;
      const px = clamp(localX / rect.width, 0, 1);
      const py = clamp(localY / rect.height, 0, 1);
      const tiltY = (px - 0.5) * 5.2;
      const tiltX = (0.5 - py) * 5.2;
      const shadowX = (px - 0.5) * -10;
      const shadowY = 12 + py * 7;

      activeCard.style.setProperty('--surface-x', `${localX}px`);
      activeCard.style.setProperty('--surface-y', `${localY}px`);
      activeCard.style.setProperty('--tilt-x', `${tiltX.toFixed(2)}deg`);
      activeCard.style.setProperty('--tilt-y', `${tiltY.toFixed(2)}deg`);
      activeCard.style.setProperty('--shadow-x', `${shadowX.toFixed(1)}px`);
      activeCard.style.setProperty('--shadow-y', `${shadowY.toFixed(1)}px`);
      activeCard.style.setProperty('--card-lift', '-1px');
    };

    const updateButton = () => {
      if (!activeButton || reduceMotion) return;

      const rect = activeButton.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const magnetX = clamp((pointer.x - centerX) * 0.12, -5, 5);
      const magnetY = clamp((pointer.y - centerY) * 0.16, -4, 4);

      activeButton.style.setProperty('--magnet-x', `${magnetX.toFixed(2)}px`);
      activeButton.style.setProperty('--magnet-y', `${magnetY.toFixed(2)}px`);
      activeButton.style.setProperty('--magnet-scale', '1.012');
    };

    const frame = () => {
      frameId = requestAnimationFrame(frame);
      if (!isVisible) return;

      if (reduceMotion) {
        root.style.setProperty('--mouse-x', `${pointer.x}px`);
        root.style.setProperty('--mouse-y', `${pointer.y}px`);
        return;
      }

      glow.vx += (pointer.x - glow.x) * 0.18;
      glow.vy += (pointer.y - glow.y) * 0.18;
      glow.vx *= 0.72;
      glow.vy *= 0.72;
      glow.x += glow.vx;
      glow.y += glow.vy;

      root.style.setProperty('--mouse-x', `${glow.x.toFixed(2)}px`);
      root.style.setProperty('--mouse-y', `${glow.y.toFixed(2)}px`);
      root.style.setProperty('--real-mouse-x', `${pointer.x}px`);
      root.style.setProperty('--real-mouse-y', `${pointer.y}px`);

      updateCard();
      updateButton();
    };

    root.toggleAttribute('data-reduced-motion', reduceMotion);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerover', handlePointerOver, { passive: true });
    window.addEventListener('pointerout', handlePointerOut, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    window.addEventListener('mouseover', handlePointerOver, { passive: true });
    window.addEventListener('mouseout', handlePointerOut, { passive: true });
    window.addEventListener('mouseleave', handlePointerLeave, { passive: true });
    window.addEventListener('click', handleClick);
    document.addEventListener('visibilitychange', handleVisibility);
    motionQuery.addEventListener('change', handleMotionChange);

    frameId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerover', handlePointerOver);
      window.removeEventListener('pointerout', handlePointerOut);
      window.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('mouseover', handlePointerOver);
      window.removeEventListener('mouseout', handlePointerOut);
      window.removeEventListener('mouseleave', handlePointerLeave);
      window.removeEventListener('click', handleClick);
      document.removeEventListener('visibilitychange', handleVisibility);
      motionQuery.removeEventListener('change', handleMotionChange);
      resetElementVars(activeCard, cardVars);
      resetElementVars(activeButton, buttonVars);
    };
  }, []);

  return <>{children}</>;
};
