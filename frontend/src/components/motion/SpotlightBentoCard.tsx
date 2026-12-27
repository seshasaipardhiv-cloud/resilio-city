import React, { useState } from 'react';
import { cx, useIsCoarsePointer, usePrefersReducedMotion } from './motion-utils';

export interface SpotlightBentoCardProps {
  /** Spotlight tint color. Defaults to soft cyan. */
  spotlightColor?: string;
  /** Spotlight diameter in pixels. */
  radius?: number;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

/**
 * SpotlightBentoCard — Original pointer-tracked radial glow card suited for SaaS & dashboards.
 */
export function SpotlightBentoCard({
  spotlightColor = 'rgba(200, 138, 91, 0.14)',
  radius = 280,
  className,
  style,
  children,
}: SpotlightBentoCardProps) {
  const [pos, setPos] = useState({ x: 0, y: 0, active: false });
  const reducedMotion = usePrefersReducedMotion();
  const coarsePointer = useIsCoarsePointer();
  const enabled = !reducedMotion && !coarsePointer;

  return (
    <div
      className={cx('cml-spotlight-card', className)}
      onPointerMove={(e) => {
        if (!enabled) return;
        const rect = e.currentTarget.getBoundingClientRect();
        setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top, active: true });
      }}
      onPointerLeave={() => setPos((p) => ({ ...p, active: false }))}
      style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 'var(--cml-radius-md, 16px)',
        padding: 20,
        background: 'var(--cml-surface, #141821)',
        border: '1px solid var(--cml-border, rgba(255,255,255,0.12))',
        color: 'var(--cml-text, #f3f5f8)',
        ...style,
      }}
    >
      {enabled && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            opacity: pos.active ? 1 : 0,
            background: `radial-gradient(${radius}px circle at ${pos.x}px ${pos.y}px, ${spotlightColor}, transparent 70%)`,
            transition: 'opacity 240ms ease',
          }}
        />
      )}
      <div style={{ position: 'relative', zIndex: 1 }}>{children}</div>
    </div>
  );
}
