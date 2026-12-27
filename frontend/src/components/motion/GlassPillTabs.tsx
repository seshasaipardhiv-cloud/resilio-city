import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { cx, usePrefersReducedMotion } from './motion-utils';

export interface GlassTabOption {
  id: string;
  label: string;
  badge?: string | number;
}

export interface GlassPillTabsProps {
  tabs: GlassTabOption[];
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
  /** Optional light or dark glass preset. */
  theme?: 'dark' | 'light';
  className?: string;
  style?: React.CSSProperties;
}

/**
 * GlassPillTabs — Original sliding frosted-glass pill tab switcher.
 * Pure React + ResizeObserver transform transition (zero Motion/Framer dependency),
 * full WAI-ARIA tablist semantics, Left/Right/Home/End keyboard navigation,
 * forced-colors visibility, and reduced-motion support.
 */
export function GlassPillTabs({
  tabs,
  activeId,
  onChange,
  ariaLabel = 'View switcher',
  theme = 'dark',
  className,
  style,
}: GlassPillTabsProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const reducedMotion = usePrefersReducedMotion();
  const baseId = useId();
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measure = () => {
    const activeBtn = btnRefs.current[activeId];
    const list = listRef.current;
    if (!activeBtn || !list) return;
    const listRect = list.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    setIndicator({
      left: btnRect.left - listRect.left + list.scrollLeft,
      width: btnRect.width,
      ready: true,
    });
  };

  useLayoutEffect(() => {
    measure();
  }, [activeId, tabs]);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const ro = new ResizeObserver(measure);
    ro.observe(list);
    return () => ro.disconnect();
  }, [activeId, tabs]);

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      const target = tabs[nextIdx];
      onChange(target.id);
      btnRefs.current[target.id]?.focus();
    }
  };

  const isLight = theme === 'light';
  const trackBg = isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.06)';
  const trackBorder = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(255, 255, 255, 0.12)';
  const pillBg = isLight
    ? 'linear-gradient(180deg, rgba(255,255,255,0.95), rgba(241,245,249,0.84))'
    : 'linear-gradient(180deg, rgba(255,255,255,0.22), rgba(255,255,255,0.09))';
  const activeColor = isLight ? '#0f172a' : '#f8fafc';
  const idleColor = isLight ? '#475569' : '#98a2b3';

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cx('cml-glass-pill-tabs', className)}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 2,
        padding: 4,
        borderRadius: 999,
        maxWidth: '100%',
        overflowX: 'auto',
        scrollbarWidth: 'none',
        background: trackBg,
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        border: `1px solid ${trackBorder}`,
        ...style,
      }}
    >
      {/* Sliding frosted indicator pill */}
      {indicator.ready && (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 4,
            bottom: 4,
            left: 0,
            width: indicator.width,
            borderRadius: 999,
            background: pillBg,
            boxShadow: isLight
              ? '0 2px 10px rgba(15, 23, 42, 0.12), inset 0 1px 0 rgba(255,255,255,0.9)'
              : '0 4px 16px rgba(0, 0, 0, 0.32), inset 0 1px 0 rgba(255,255,255,0.28)',
            transform: `translate3d(${indicator.left}px, 0, 0)`,
            transition: reducedMotion
              ? 'none'
              : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            pointerEvents: 'none',
          }}
        />
      )}

      {tabs.map((tab, idx) => {
        const selected = tab.id === activeId;
        return (
          <button
            key={tab.id}
            id={`${baseId}-tab-${tab.id}`}
            ref={(el) => {
              btnRefs.current[tab.id] = el;
            }}
            role="tab"
            type="button"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className="cml-focusable"
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            style={{
              position: 'relative',
              zIndex: 1,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 16px',
              border: 'none',
              borderRadius: 999,
              background: 'transparent',
              color: selected ? activeColor : idleColor,
              fontSize: 13.5,
              fontWeight: selected ? 600 : 500,
              whiteSpace: 'nowrap',
              cursor: 'pointer',
              transition: 'color 180ms ease',
            }}
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                style={{
                  fontSize: 11,
                  padding: '1px 6px',
                  borderRadius: 999,
                  background: isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.12)',
                }}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
