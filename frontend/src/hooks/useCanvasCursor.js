import { useCallback } from 'react';

const useCanvasCursor = () => {
  const init = useCallback((canvas) => {
    const ctx = canvas.getContext('2d', { alpha: true });
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf;
    let isVisible = document.visibilityState === 'visible';
    let reduceMotion = motionQuery.matches;
    let pointerActive = false;
    let lastMove = 0;
    const pointer = { x: -200, y: -200 };
    const head = { x: -200, y: -200, vx: 0, vy: 0 };
    const trail = Array.from({ length: 40 }, () => ({ x: -200, y: -200, life: 0 }));
    const particles = [];

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const addParticle = (x, y, speed) => {
      if (particles.length > 60 || speed < 1.0) return;
      for (let i = 0; i < 3; i++) {
        particles.push({
          x,
          y,
          vx: (Math.random() - 0.5) * 0.6,
          vy: (Math.random() - 0.5) * 0.6,
          radius: 1.5 + Math.random() * 2.5,
          life: 1.5,
        });
      }
    };

    const handlePointerMove = (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointerActive = true;
      lastMove = performance.now();

      if (head.x < -100) {
        head.x = pointer.x;
        head.y = pointer.y;
      }
    };

    const handlePointerLeave = () => {
      pointerActive = false;
    };

    const handleVisibility = () => {
      isVisible = document.visibilityState === 'visible';
    };

    const handleMotion = (event) => {
      reduceMotion = event.matches;
      if (reduceMotion) ctx.clearRect(0, 0, width, height);
    };

    const render = (now) => {
      raf = requestAnimationFrame(render);

      if (!isVisible || reduceMotion) {
        ctx.clearRect(0, 0, width, height);
        return;
      }

      const idle = now - lastMove;
      if (idle > 900) pointerActive = false;

      ctx.clearRect(0, 0, width, height);

      head.vx += (pointer.x - head.x) * 0.16;
      head.vy += (pointer.y - head.y) * 0.16;
      head.vx *= 0.70;
      head.vy *= 0.70;
      head.x += head.vx;
      head.y += head.vy;

      const speed = Math.hypot(head.vx, head.vy);
      const energy = Math.min(speed / 16, 1);

      trail.unshift({ x: head.x, y: head.y, life: pointerActive ? 1 : 0.55 });
      trail.length = 40;

      if (pointerActive) {
        addParticle(head.x, head.y, speed);
        addParticle(head.x, head.y, speed); // spawn extra particles
      }

      for (let i = trail.length - 1; i > 0; i--) {
        const point = trail[i];
        const next = trail[i - 1];
        const alpha = (1 - i / trail.length) * 0.16 * point.life;
        if (alpha <= 0.01) continue;

        ctx.beginPath();
        ctx.moveTo(point.x, point.y);
        ctx.lineTo(next.x, next.y);
        ctx.lineWidth = (1 - i / trail.length) * 4.5;
        ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(99, 102, 241, ${alpha})`;
        ctx.stroke();

        point.life *= 0.94;
      }

      const haloRadius = 24 + energy * 30;
      const halo = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, haloRadius);
      halo.addColorStop(0, `rgba(255, 255, 255, ${0.30 + energy * 0.16})`);
      halo.addColorStop(0.28, `rgba(129, 140, 248, ${0.16 + energy * 0.08})`);
      halo.addColorStop(1, 'rgba(99, 102, 241, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(head.x, head.y, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      for (let i = particles.length - 1; i >= 0; i--) {
        const particle = particles[i];
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.life *= 0.92;

        if (particle.life < 0.04) {
          particles.splice(i, 1);
          continue;
        }

        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(147, 197, 253, ${particle.life * 0.24})`;
        ctx.fill();
      }
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    motionQuery.addEventListener('change', handleMotion);
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      document.removeEventListener('visibilitychange', handleVisibility);
      motionQuery.removeEventListener('change', handleMotion);
    };
  }, []);

  return init;
};

export default useCanvasCursor;
