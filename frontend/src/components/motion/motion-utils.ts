import { useEffect, useState, useRef, type RefObject } from 'react';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

export function mapRange(
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number,
): number {
  if (inMax === inMin) return outMin;
  return lerp(outMin, outMax, clamp((value - inMin) / (inMax - inMin), 0, 1));
}

/**
 * React hook returning whether the user prefers reduced motion.
 * Defaults to false during SSR and synchronizes on mount and change events.
 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (event: MediaQueryListEvent) => setReduced(event.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
    mq.addListener(handler);
    return () => mq.removeListener(handler);
  }, []);

  return reduced;
}

/**
 * Detects coarse pointer devices (touch phones/tablets) to adapt hover-only effects.
 */
export function useIsCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(pointer: coarse)');
    setCoarse(mq.matches);
    const handler = (event: MediaQueryListEvent) => setCoarse(event.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
    mq.addListener(handler);
    return () => mq.removeListener(handler);
  }, []);

  return coarse;
}

/**
 * Tracks whether a referenced element is currently inside the viewport
 * so heavy rAF/Canvas/WebGL loops pause automatically when offscreen.
 */
export function useInView(
  ref: RefObject<Element | null>,
  rootMargin = '120px',
): boolean {
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setInView(entry.isIntersecting);
        }
      },
      { rootMargin, threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, rootMargin]);

  return inView;
}

/**
 * Tracks document visibility so animation loops sleep on background tabs.
 */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setVisible(!document.hidden);
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  return visible;
}

/**
 * DPR-aware canvas resize helper with safety cap to avoid GPU exhaustion on 3x/4x displays.
 */
export function resizeCanvasToContainer(
  canvas: HTMLCanvasElement,
  container: HTMLElement,
  maxDpr = 2,
): { width: number; height: number; dpr: number } {
  const rect = container.getBoundingClientRect();
  const width = Math.max(1, Math.floor(rect.width));
  const height = Math.max(1, Math.floor(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const targetW = Math.round(width * dpr);
  const targetH = Math.round(height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  return { width, height, dpr };
}

/**
 * Simple critically-damped-style spring step for smooth pointer tracking in rAF loops.
 */
export function stepSpring(
  current: number,
  target: number,
  velocity: number,
  stiffness = 180,
  damping = 24,
  dt = 1 / 60,
): { value: number; velocity: number } {
  const clampedDt = Math.min(dt, 0.05);
  const force = (target - current) * stiffness;
  const accel = force - velocity * damping;
  const nextVelocity = velocity + accel * clampedDt;
  const nextValue = current + nextVelocity * clampedDt;
  return { value: nextValue, velocity: nextVelocity };
}

/**
 * Tracks how many WebGL contexts are mounted via our library to warn against browser context limits.
 */
const WEBGL_REGISTRY_KEY = '__cml_active_webgl_contexts__';
export function acquireWebGLSlot(maxRecommended = 4): { count: number; overBudget: boolean } {
  const g = globalThis as unknown as Record<string, number | undefined>;
  const count = (g[WEBGL_REGISTRY_KEY] ?? 0) + 1;
  g[WEBGL_REGISTRY_KEY] = count;
  return { count, overBudget: count > maxRecommended };
}

export function releaseWebGLSlot(): void {
  const g = globalThis as unknown as Record<string, number | undefined>;
  const current = g[WEBGL_REGISTRY_KEY] ?? 0;
  g[WEBGL_REGISTRY_KEY] = Math.max(0, current - 1);
}

/**
 * Merges optional class names cleanly without requiring clsx/tailwind-merge.
 */
export function cx(...classes: Array<string | undefined | null | false>): string {
  return classes.filter(Boolean).join(' ');
}

/**
 * Checks whether native CSS Scroll-Driven Animations are supported (filtering partial implementations).
 */
export function supportsScrollTimeline(): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return false;
  return (
    CSS.supports('(animation-timeline: view()) and (animation-range: entry)') &&
    CSS.supports('animation-timeline', 'scroll()')
  );
}

/**
 * Stable ref holding the latest callback without resetting rAF/event listeners.
 */
export function useLatestRef<T>(value: T): RefObject<T> {
  const ref = useRef<T>(value);
  ref.current = value;
  return ref;
}

/**
 * Generates deterministic pseudo-random numbers in [0, 1) from an integer seed.
 */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
