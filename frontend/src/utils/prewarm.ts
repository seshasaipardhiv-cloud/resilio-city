/**
 * RESILIO CITY — Lightweight Production Pre-Warming Utility
 * 
 * Requirements:
 * - Does not perform expensive city ingestion on every ping
 * - Does not prevent Render services from starting normally
 * - Does not perform unnecessary external API calls
 * - Does not create an infinite ping loop
 * - Configurable interval with tab visibility detection
 */

const API = import.meta.env.VITE_API_URL || 'http://localhost:3000';
// Default interval: 10 minutes (600,000 ms) — keeps free-tier container warm before 15m idle shutdown
const PREWARM_INTERVAL_MS = Number(import.meta.env.VITE_PREWARM_INTERVAL_MS || 600000);

let prewarmTimer: any = null;
let consecutiveFailures = 0;
const MAX_FAILURES = 3;

export function pingBackend(): void {
  // Only ping if tab is active to avoid burning resources in inactive background tabs
  if (typeof document !== 'undefined' && document.hidden) {
    return;
  }
  if (consecutiveFailures >= MAX_FAILURES) {
    // Backoff if server is down
    return;
  }

  // Use low-priority fetch for non-blocking pre-warm
  fetch(`${API}/health`, {
    method: 'GET',
    headers: { 'Cache-Control': 'no-cache' },
    keepalive: true
  })
    .then(r => {
      if (r.ok) {
        consecutiveFailures = 0;
      } else {
        consecutiveFailures++;
      }
    })
    .catch(() => {
      consecutiveFailures++;
    });
}

export function initProductionPrewarm(): () => void {
  // Fire initial lightweight ping after 500ms to wake backend container during site entry
  const initTimer = setTimeout(pingBackend, 500);

  // Set up periodic interval while tab is open
  prewarmTimer = setInterval(pingBackend, PREWARM_INTERVAL_MS);

  // Wake on visibility change if user returns to tab after a while
  const handleVisibilityChange = () => {
    if (!document.hidden) {
      pingBackend();
    }
  };
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return () => {
    clearTimeout(initTimer);
    if (prewarmTimer) clearInterval(prewarmTimer);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  };
}
