import React, { useEffect, useRef } from 'react';

/**
 * Premium Interactive Background — Canvas Engine v3
 *
 * Features:
 *  - Perfect dot grid with HiDPI / responsive support
 *  - Independent per-dot breathing (opacity sine wave, randomised phases)
 *  - Magnetic cursor field: dots brighten, scale, glow, elastically displace
 *  - Ripple system: multiple overlapping ripples propagate from cursor movement
 *  - Cursor glow halo painted below grid
 *  - Spring-physics return: dots smoothly snap back
 *  - Colour palette: white bg · #D1D5DB rest · Indigo/Purple hot · white core
 *  - GPU-friendly: opacity + transform only, no layout triggers
 *  - Object pooling for ripples
 *  - requestAnimationFrame, pauses when tab hidden, respects prefers-reduced-motion
 */
const InteractiveBackground = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });

    // ─── Config ───────────────────────────────────────────────────────────────
    const SPACING        = 48;          // px between dot centres
    const DOT_RADIUS     = 2;           // base dot radius (px)
    const CURSOR_RADIUS  = 600;         // magnetic field radius
    const CURSOR_RAD_SQ  = CURSOR_RADIUS * CURSOR_RADIUS;
    const RIPPLE_SPEED   = 200;         // px/s
    const RIPPLE_LIFE    = 2.0;         // seconds
    const RIPPLE_POOL    = 15;          // max simultaneous ripples
    const SPAWN_DIST     = 80;          // px cursor must travel to spawn ripple
    const MAX_DISPLACE   = 60;          // max px a dot can shift (increased for dramatic smooth drift)

    // Spring physics
    const SPRING_K   = 0.015; // Extremely weak spring for slow return
    const SPRING_DAMP = 0.94; // High glide/momentum

    // ─── State ────────────────────────────────────────────────────────────────
    let dpr = 1, W = 0, H = 0;
    let cols = 0, rows = 0;
    let dots = [];           // flat array of dot objects
    let ripples = [];        // object pool
    let mouse = { x: -9999, y: -9999, lx: -9999, ly: -9999, moved: false };
    let distSinceRipple = 0;
    let raf;
    let t = 0;               // cumulative ms
    let lastTs = 0;
    let isVisible  = document.visibilityState === 'visible';
    let reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isDark = () => document.documentElement.classList.contains('dark');

    // ─── Initialise ripple pool ───────────────────────────────────────────────
    const makeRipple = () => ({ active: false, x: 0, y: 0, age: 0 });
    for (let i = 0; i < RIPPLE_POOL; i++) ripples.push(makeRipple());

    const spawnRipple = (x, y) => {
      const r = ripples.find(r => !r.active);
      if (!r) return;
      r.active = true; r.x = x; r.y = y; r.age = 0;
    };

    // ─── Build / rebuild grid ─────────────────────────────────────────────────
    const buildGrid = () => {
      cols = Math.ceil(W / SPACING) + 2;
      rows = Math.ceil(H / SPACING) + 2;
      const offX = ((W % SPACING) / 2);
      const offY = ((H % SPACING) / 2);
      dots = [];
      const cx = W / 2;
      const cy = H / 2;
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const bx = offX + c * SPACING + (Math.random() - 0.5) * SPACING * 0.8;
          const by = offY + r * SPACING + (Math.random() - 0.5) * SPACING * 0.8;
          const dx = bx - cx;
          const dy = by - cy;
          // Perpendicular to the radius, creating concentric circles
          const angle = Math.atan2(dy, dx) + Math.PI / 2 + (Math.random() - 0.5) * 0.2;
          
          dots.push({
            bx, by,
            x: 0, y: 0,               // current (spring-driven)
            vx: 0, vy: 0,             // spring velocity
            phase: Math.random() * Math.PI * 2,
            speed: 0.00035 + Math.random() * 0.00045,
            energy: 0,                // 0→1 cursor proximity energy
            angle,
          });
        }
      }
      // initialise positions
      for (const d of dots) { d.x = d.bx; d.y = d.by; }
    };

    // ─── Resize ───────────────────────────────────────────────────────────────
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width  = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width  = W + 'px';
      canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildGrid();
    };

    // ─── Mouse ────────────────────────────────────────────────────────────────
    const onMouseMove = e => {
      if (reduceMotion) return;
      const nx = e.clientX, ny = e.clientY;
      if (mouse.moved) {
        const dx = nx - mouse.x, dy = ny - mouse.y;
        distSinceRipple += Math.sqrt(dx * dx + dy * dy);
        if (distSinceRipple >= SPAWN_DIST) {
          spawnRipple(nx, ny);
          distSinceRipple = 0;
        }
      }
      mouse.lx = mouse.x; mouse.ly = mouse.y;
      mouse.x  = nx;      mouse.y  = ny;
      mouse.moved = true;
    };

    const onMouseLeave = () => { mouse.x = -9999; mouse.y = -9999; mouse.moved = false; };
    const onVisibility = () => { isVisible = document.visibilityState === 'visible'; };
    const onMotion     = e  => { reduceMotion = e.matches; };

    window.addEventListener('pointermove', onMouseMove, { passive: true });
    window.addEventListener('pointerleave', onMouseLeave, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', onMotion);
    window.addEventListener('resize', resize);
    resize();

    // ─── Helpers ──────────────────────────────────────────────────────────────
    const lerp  = (a, b, t) => a + (b - a) * t;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    // ─── Render loop ──────────────────────────────────────────────────────────
    const frame = (ts) => {
      raf = requestAnimationFrame(frame);
      if (!isVisible) { lastTs = ts; return; }

      const dt = lastTs ? Math.min(ts - lastTs, 50) : 16;  // cap at 50ms to avoid spiral of death
      lastTs = ts;
      t += dt;

      const dark = isDark();
      ctx.fillStyle = dark ? '#020617' : '#f9fafb';
      ctx.fillRect(0, 0, W, H);

      const mx = mouse.x, my = mouse.y;
      const hasMouse = mx > -1000;

      // ── Cursor glow halo ────────────────────────────────────────────────────
      if (hasMouse && !reduceMotion) {
        const grd = ctx.createRadialGradient(mx, my, 0, mx, my, CURSOR_RADIUS * 1.3);
        grd.addColorStop(0,   dark ? 'rgba(99,102,241,0.075)' : 'rgba(79,70,229,0.045)');
        grd.addColorStop(0.5, dark ? 'rgba(14,165,233,0.035)' : 'rgba(14,165,233,0.025)');
        grd.addColorStop(1,   'rgba(0,0,0,0)');
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, W, H);
      }

      // ── Update & draw dots ──────────────────────────────────────────────────
      const baseRGB = dark ? '100,116,139' : '209,213,219';   // slate-500 : gray-300
      const dotLen  = dots.length;

      for (let i = 0; i < dotLen; i++) {
        const d = dots[i];

        // --- Breathing ---
        const breath = 0.22 + Math.sin(t * d.speed + d.phase) * 0.10;

        // --- Cursor field ---
        let energy = 0;
        let tdx = d.bx, tdy = d.by;  // spring target

        if (hasMouse && !reduceMotion) {
          const dx = d.bx - mx, dy = d.by - my;
          const dsq = dx * dx + dy * dy;
          if (dsq < CURSOR_RAD_SQ) {
            const dist = Math.sqrt(dsq);
            const norm = 1 - dist / CURSOR_RADIUS;
            energy = norm * norm;  // smooth quadratic falloff

            // Elastic displacement (away from cursor)
            const push = energy * MAX_DISPLACE;
            const invLen = 1 / (dist || 1);
            tdx = d.bx + dx * invLen * push;
            tdy = d.by + dy * invLen * push;
          }
        }

        // --- Ripple energy accumulation ---
        let rippleE = 0;
        if (!reduceMotion) {
          for (const rp of ripples) {
            if (!rp.active) continue;
            const rprog  = rp.age / RIPPLE_LIFE;
            const rpRad  = rprog * RIPPLE_SPEED * RIPPLE_LIFE;
            const rdx    = d.bx - rp.x, rdy = d.by - rp.y;
            const rdist  = Math.sqrt(rdx * rdx + rdy * rdy);
            const ring   = Math.abs(rdist - rpRad);
            if (ring < 30) {
              const falloff = (1 - ring / 30) * (1 - rprog);
              rippleE = Math.max(rippleE, falloff * 0.34);
            }
          }
        }

        const totalE = clamp(energy + rippleE, 0, 1);
        
        // Smoothly fade in, but fade out VERY slowly to leave a glowing trail
        if (totalE > d.energy) {
          d.energy = lerp(d.energy, totalE, 0.06); 
        } else {
          d.energy = lerp(d.energy, totalE, 0.01);
        }

        // --- Spring physics toward target ---
        if (!reduceMotion) {
          d.vx += (tdx - d.x) * SPRING_K;
          d.vy += (tdy - d.y) * SPRING_K;
          d.vx *= SPRING_DAMP;
          d.vy *= SPRING_DAMP;
          d.x  += d.vx;
          d.y  += d.vy;
        } else {
          d.x = d.bx; d.y = d.by;
        }

        // --- Render ---
        const e      = d.energy;
        const radius = DOT_RADIUS + e * 1.35;
        // Only visible when hovered (energy > 0)
        const opacity = clamp(e * 0.95, 0, 1);

        if (opacity <= 0.01) continue; // Skip rendering if invisible

        const hue = (d.x / W) * 120 + (d.y / H) * 120 + 180;
        
        // Energised dot: glow + colour shift
        const glowR  = radius * (2.2 + e * 2.2);
        const glowA  = e * 0.28;

        // Outer glow
        if (e > 0.1) {
          const glowGrd = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, glowR);
          glowGrd.addColorStop(0, `hsla(${hue}, 100%, 75%, ${glowA})`);
          glowGrd.addColorStop(1, 'rgba(0,0,0,0)');

          ctx.beginPath();
          ctx.arc(d.x, d.y, glowR, 0, Math.PI * 2);
          ctx.fillStyle = glowGrd;
          ctx.fill();
        }

        // Core dot
        ctx.beginPath();
        ctx.arc(d.x, d.y, radius * (1 + e * 0.4), 0, Math.PI * 2);
        ctx.fillStyle = e > 0.6 ? `rgba(255,255,255,${opacity})` : `hsla(${hue}, 90%, 70%, ${opacity})`;
        ctx.fill();
      }

      // ── Update ripples ───────────────────────────────────────────────────────
      for (const rp of ripples) {
        if (!rp.active) continue;
        rp.age += dt / 1000;
        if (rp.age >= RIPPLE_LIFE) rp.active = false;
      }
    };

    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMouseMove);
      window.removeEventListener('pointerleave', onMouseLeave);
      window.removeEventListener('resize',     resize);
      document.removeEventListener('visibilitychange', onVisibility);
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (mq.removeEventListener) mq.removeEventListener('change', onMotion);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-[-1]"
      aria-hidden="true"
    />
  );
};

export default InteractiveBackground;
