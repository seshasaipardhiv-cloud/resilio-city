import React, { useState } from 'react';
import { clamp, cx, useIsCoarsePointer, usePrefersReducedMotion } from './motion-utils';

export interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Maximum pixel drift toward the cursor. Defaults to 10. */
  strength?: number;
}

/**
 * MagneticButton — Original spring-return pointer-attracted button.
 */
export function MagneticButton({
  strength = 10,
  className,
  style,
  children,
  ...rest
}: MagneticButtonProps) {
  const [offset, setOffset] = useState({ x: 0, y: 0, active: false });
  const reducedMotion = usePrefersReducedMotion();
  const coarsePointer = useIsCoarsePointer();
  const enabled = !reducedMotion && !coarsePointer;

  return (
    <button
      type={rest.type ?? 'button'}
      className={cx('cml-magnetic-btn cml-focusable', className)}
      onPointerMove={(e) => {
        if (!enabled) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = clamp(((e.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1);
        const ny = clamp(((e.clientY - rect.top) / rect.height - 0.5) * 2, -1, 1);
        setOffset({ x: nx * strength, y: ny * strength, active: true });
      }}
      onPointerLeave={() => setOffset({ x: 0, y: 0, active: false })}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        padding: '12px 22px',
        borderRadius: 999,
        border: '1px solid var(--cml-border, rgba(255,255,255,0.18))',
        background: 'var(--cml-text, #f3f5f8)',
        color: 'var(--cml-bg, #0c0e12)',
        fontSize: 14,
        fontWeight: 600,
        cursor: 'pointer',
        transform: enabled ? `translate3d(${offset.x}px, ${offset.y}px, 0)` : 'none',
        transition: offset.active
          ? 'transform 90ms linear, box-shadow 180ms ease'
          : 'transform 420ms cubic-bezier(0.34, 1.45, 0.64, 1), box-shadow 180ms ease',
        ...style,
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
