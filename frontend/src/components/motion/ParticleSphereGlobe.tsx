import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  cx,
  resizeCanvasToContainer,
  useInView,
  usePageVisible,
  usePrefersReducedMotion,
} from './motion-utils';

export interface ParticleSphereGlobeProps {
  /** Number of Fibonacci-distributed surface points. Defaults to 420. */
  pointCount?: number;
  /** Primary dot RGB tint. */
  color?: string;
  /** Secondary highlight dot color for front hemisphere. */
  highlightColor?: string;
  /** Rotation speed in radians/second. Defaults to 0.35. */
  speed?: number;
  /** Component height in pixels. Defaults to 320. */
  height?: number;
  ariaLabel?: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * ParticleSphereGlobe — Original Fibonacci-sphere 3D particle globe on Canvas 2D.
 * Zero Three.js bundle or WebGL context cost. Drag to spin with inertia,
 * pauses offscreen, includes WCAG Pause/Play control, and respects reduced motion.
 */
export function ParticleSphereGlobe({
  pointCount = 420,
  color = '#c88a5b',
  highlightColor = '#f5ede2',
  speed = 0.35,
  height = 320,
  ariaLabel = 'Interactive rotating particle globe',
  className,
  style,
}: ParticleSphereGlobeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const inView = useInView(containerRef);
  const pageVisible = usePageVisible();
  const [paused, setPaused] = useState(false);

  const rotRef = useRef({ yaw: 0.4, pitch: 0.25, velY: 0, dragging: false, lastX: 0, lastY: 0 });

  const points = useMemo(() => {
    const pts: Array<{ x: number; y: number; z: number }> = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < pointCount; i++) {
      const y = 1 - (i / Math.max(1, pointCount - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      pts.push({ x: Math.cos(theta) * r, y, z: Math.sin(theta) * r });
    }
    return pts;
  }, [pointCount]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let size = resizeCanvasToContainer(canvas, container);

    const draw = () => {
      const { width, height: h, dpr } = size;
      const cxPos = width * 0.5;
      const cyPos = h * 0.5;
      const radius = Math.min(width, h) * 0.38;
      const { yaw, pitch } = rotRef.current;
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, h);

      // Subtle atmospheric halo
      const halo = ctx.createRadialGradient(cxPos, cyPos, radius * 0.4, cxPos, cyPos, radius * 1.2);
      halo.addColorStop(0, 'rgba(200, 138, 91, 0.14)');
      halo.addColorStop(1, 'rgba(200, 138, 91, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cxPos, cyPos, radius * 1.2, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        const x1 = pt.x * cy - pt.z * sy;
        const z1 = pt.x * sy + pt.z * cy;
        const y2 = pt.y * cp - z1 * sp;
        const z2 = pt.y * sp + z1 * cp;

        const persp = 2.6 / (2.6 - z2);
        const sx = cxPos + x1 * radius * persp;
        const syPos = cyPos + y2 * radius * persp;
        const depth = (z2 + 1) * 0.5;

        ctx.globalAlpha = 0.14 + depth * 0.86;
        ctx.fillStyle = depth > 0.72 ? highlightColor : color;
        ctx.beginPath();
        ctx.arc(sx, syPos, 1 + depth * 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const ro = new ResizeObserver(() => {
      size = resizeCanvasToContainer(canvas, container);
      draw();
    });
    ro.observe(container);
    draw();

    if (reducedMotion || paused || !inView || !pageVisible) {
      return () => ro.disconnect();
    }

    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!rotRef.current.dragging) {
        rotRef.current.yaw += speed * dt + rotRef.current.velY;
        rotRef.current.velY *= 0.92;
      }
      draw();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [points, color, highlightColor, speed, reducedMotion, paused, inView, pageVisible]);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      className={cx('cml-particle-globe', className)}
      onPointerDown={(e) => {
        rotRef.current.dragging = true;
        rotRef.current.lastX = e.clientX;
        rotRef.current.lastY = e.clientY;
      }}
      onPointerMove={(e) => {
        if (!rotRef.current.dragging) return;
        const dx = e.clientX - rotRef.current.lastX;
        const dy = e.clientY - rotRef.current.lastY;
        rotRef.current.lastX = e.clientX;
        rotRef.current.lastY = e.clientY;
        rotRef.current.yaw += dx * 0.008;
        rotRef.current.velY = dx * 0.003;
        rotRef.current.pitch = Math.max(-1.1, Math.min(1.1, rotRef.current.pitch + dy * 0.006));
      }}
      onPointerUp={() => {
        rotRef.current.dragging = false;
      }}
      onPointerLeave={() => {
        rotRef.current.dragging = false;
      }}
      style={{
        position: 'relative',
        width: '100%',
        height,
        borderRadius: 24,
        overflow: 'hidden',
        background: 'radial-gradient(circle at 50% 45%, #23201d 0%, #11100f 100%)',
        border: '1px solid var(--cml-border, rgba(255,255,255,0.12))',
        cursor: 'grab',
        ...style,
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          display: 'block',
          pointerEvents: 'none',
        }}
      />
      {!reducedMotion && (
        <button
          type="button"
          className="cml-focusable"
          onClick={(e) => {
            e.stopPropagation();
            setPaused((p) => !p);
          }}
          style={{
            position: 'absolute',
            bottom: 12,
            right: 12,
            padding: '5px 10px',
            fontSize: 12,
            color: '#e2e8f0',
            background: 'rgba(15, 23, 42, 0.65)',
            border: '1px solid rgba(255,255,255,0.16)',
            borderRadius: 999,
            cursor: 'pointer',
          }}
        >
          {paused ? 'Play' : 'Pause'}
        </button>
      )}
    </div>
  );
}
