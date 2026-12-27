import React, { useEffect, useRef, useState } from 'react';
import { cx, useInView, usePrefersReducedMotion } from './motion-utils';

export interface MaskedLineRevealProps {
  lines: string[];
  /** Delay between staggered lines in ms. Defaults to 90. */
  staggerMs?: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * MaskedLineReveal — Original overflow-masked line-by-line headline entrance.
 * Ensures final legible state immediately when prefers-reduced-motion is active.
 */
export function MaskedLineReveal({
  lines,
  staggerMs = 90,
  className,
  style,
}: MaskedLineRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, '0px');
  const reducedMotion = usePrefersReducedMotion();
  const shown = reducedMotion || inView;

  return (
    <div ref={ref} className={cx('cml-masked-reveal', className)} style={style}>
      {lines.map((line, i) => (
        <span
          key={`${line}-${i}`}
          style={{ display: 'block', overflow: 'hidden', paddingBottom: '0.08em' }}
        >
          <span
            style={{
              display: 'block',
              transform: shown ? 'translate3d(0, 0, 0)' : 'translate3d(0, 108%, 0)',
              opacity: shown ? 1 : 0,
              transition: reducedMotion
                ? 'none'
                : `transform 680ms cubic-bezier(0.22, 1, 0.36, 1) ${i * staggerMs}ms, opacity 480ms ease ${i * staggerMs}ms`,
            }}
          >
            {line}
          </span>
        </span>
      ))}
    </div>
  );
}

const SCRAMBLE_GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%*';

export interface ScrambleDecodeProps {
  text: string;
  /** Re-run decode animation on hover/focus. Defaults to true. */
  triggerOnHover?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * ScrambleDecode — Original kinetic glyph-decode hover/mount text animation.
 * Preserves real text in aria-label so screen readers never read scrambled characters.
 */
export function ScrambleDecode({
  text,
  triggerOnHover = true,
  className,
  style,
}: ScrambleDecodeProps) {
  const [display, setDisplay] = useState(text);
  const reducedMotion = usePrefersReducedMotion();
  const timerRef = useRef<number | null>(null);

  const runDecode = () => {
    if (reducedMotion) {
      setDisplay(text);
      return;
    }
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    let step = 0;
    timerRef.current = window.setInterval(() => {
      step += 0.5;
      const next = text
        .split('')
        .map((ch, idx) => {
          if (ch === ' ') return ' ';
          if (idx < step) return text[idx];
          return SCRAMBLE_GLYPHS[(idx * 7 + Math.floor(step * 5)) % SCRAMBLE_GLYPHS.length];
        })
        .join('');
      setDisplay(next);
      if (step >= text.length && timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
        setDisplay(text);
      }
    }, 28);
  };

  useEffect(() => {
    setDisplay(text);
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    };
  }, [text]);

  return (
    <span
      aria-label={text}
      className={cx('cml-scramble-decode', className)}
      onPointerEnter={triggerOnHover ? runDecode : undefined}
      onFocus={triggerOnHover ? runDecode : undefined}
      style={{
        fontVariantNumeric: 'tabular-nums',
        ...style,
      }}
    >
      <span aria-hidden="true">{display}</span>
    </span>
  );
}

export interface ShimmerHeadlineProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * ShimmerHeadline — Original subtle sweeping specular gradient headline.
 */
export function ShimmerHeadline({ children, className, style }: ShimmerHeadlineProps) {
  const reducedMotion = usePrefersReducedMotion();
  return (
    <span
      className={cx('cml-shimmer-headline', className)}
      style={{
        display: 'inline-block',
        backgroundImage:
          'linear-gradient(110deg, #b0a79d 20%, #f7f4ef 46%, #dc6b38 54%, #b0a79d 80%)',
        backgroundSize: '220% 100%',
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        color: 'transparent',
        animation: reducedMotion ? undefined : 'cml-shimmer-sweep 5.5s linear infinite',
        ...style,
      }}
    >
      {children}
    </span>
  );
}

export interface KineticMarqueeProps {
  items: string[];
  durationSec?: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * KineticMarquee — Original seamless horizontal marquee with WCAG Pause/Play control.
 */
export function KineticMarquee({
  items,
  durationSec = 24,
  className,
  style,
}: KineticMarqueeProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [paused, setPaused] = useState(false);
  const doubled = [...items, ...items];

  return (
    <div
      className={cx('cml-kinetic-marquee', className)}
      style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 16, width: '100%', ...style }}
    >
      <div
        style={{
          flex: 1,
          minWidth: 0,
          overflow: 'hidden',
          maskImage: 'linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent)',
          WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent)',
        }}
      >
        <div
          style={{
            display: 'flex',
            gap: 32,
            whiteSpace: 'nowrap',
            width: 'max-content',
            animation: reducedMotion ? undefined : `cml-marquee-x ${durationSec}s linear infinite`,
            animationPlayState: paused ? 'paused' : 'running',
          }}
        >
          {doubled.map((item, i) => (
            <span
              key={`${item}-${i}`}
              aria-hidden={i >= items.length}
              style={{
                fontSize: 15,
                fontWeight: 550,
                letterSpacing: '0.02em',
                color: 'var(--cml-text-muted, #98a2b3)',
              }}
            >
              {item}
            </span>
          ))}
        </div>
      </div>
      {!reducedMotion && (
        <button
          type="button"
          className="cml-focusable"
          onClick={() => setPaused((p) => !p)}
          style={{
            flexShrink: 0,
            padding: '5px 12px',
            fontSize: 11.5,
            fontWeight: 550,
            color: '#f1f5f9',
            background: 'rgba(15, 23, 42, 0.85)',
            border: '1px solid rgba(255,255,255,0.18)',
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
