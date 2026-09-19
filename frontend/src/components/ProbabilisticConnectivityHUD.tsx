import React, { useState } from 'react';
import type { ProbabilisticConnectivityMetrics } from '../types/probabilistic_impact_types';

interface ProbabilisticConnectivityHUDProps {
  connectivity?: ProbabilisticConnectivityMetrics | null;
  hazardName?: string;
  onClose?: () => void;
  className?: string;
}

/**
 * Stage R8.7: Network-Level Probabilistic Impact HUD
 *
 * Visualizes expected network connectivity loss E[C_loss] and confidence bounds
 * computed via Wu et al. (2026) + Cao et al. (2026) Bernoulli graph ensemble.
 */
export function ProbabilisticConnectivityHUD({
  connectivity,
  hazardName = 'Flood',
  onClose,
  className
}: ProbabilisticConnectivityHUDProps) {
  const [showTooltip, setShowTooltip] = useState(false);

  // Format percentage helper with strict NaN/null check while preserving valid 0.0
  const formatPct = (val?: number): string => {
    if (val === undefined || val === null || isNaN(val)) return 'N/A';
    return `${(val * 100).toFixed(1)}%`;
  };

  const hasData = connectivity !== undefined && connectivity !== null && connectivity.expected_connectivity_loss !== undefined;

  if (!hasData) {
    return (
      <div
        className={`probabilistic-connectivity-hud ${className || ''}`}
        data-testid="probabilistic-connectivity-unavailable"
        style={{
          background: 'rgba(5, 12, 26, 0.92)',
          border: '1px dashed rgba(160, 200, 230, 0.25)',
          borderRadius: '12px',
          padding: '12px 16px',
          color: 'rgba(160, 200, 230, 0.7)',
          fontSize: '11px',
          backdropFilter: 'blur(16px)',
          boxShadow: '0 8px 30px rgba(0,0,0,0.5)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#ffd93d', fontWeight: 700 }}>
            <span>🌐</span>
            <span>Network Probabilistic Impact</span>
          </div>
          {onClose && (
            <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer' }}>✕</button>
          )}
        </div>
        <p style={{ margin: 0, fontStyle: 'italic', color: 'rgba(200, 220, 240, 0.6)' }}>
          Probabilistic impact data unavailable for this simulation.
        </p>
      </div>
    );
  }

  const expectedLoss = connectivity.expected_connectivity_loss;
  const p05 = connectivity.connectivity_loss_p05;
  const p95 = connectivity.connectivity_loss_p95;
  const ensembleSize = connectivity.ensemble_size ?? 100;
  const impassableCount = connectivity.expected_impassable_count ?? 0;
  const pAnyImpassable = connectivity.p_any_impassable ?? 0;
  const derivation = connectivity.derivation || 'MODELLED_CONNECTIVITY_ENSEMBLE';

  return (
    <div
      className={`probabilistic-connectivity-hud ${className || ''}`}
      data-testid="probabilistic-connectivity-hud"
      style={{
        background: 'rgba(5, 12, 26, 0.94)',
        border: '1px solid rgba(0, 212, 255, 0.35)',
        borderRadius: '14px',
        padding: '14px 18px',
        color: '#fff',
        fontFamily: 'Space Grotesk, sans-serif',
        backdropFilter: 'blur(20px)',
        boxShadow: '0 12px 40px rgba(0,0,0,0.65)',
        maxWidth: '380px'
      }}
    >
      {/* ── HEADER ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px', borderBottom: '1px solid rgba(0, 212, 255, 0.2)', paddingBottom: '8px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '15px' }}>🌐</span>
            <span style={{ fontSize: '12px', fontWeight: 800, color: '#00d4ff', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
              Network Probabilistic Impact
            </span>
          </div>
          <div style={{ fontSize: '10px', color: 'rgba(160, 200, 230, 0.6)', marginTop: '2px' }}>
            {hazardName} Event • Wu et al. (2026) + Cao et al. (2026) Ensemble
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span
            data-testid="network-derivation-badge"
            style={{
              fontSize: '9px',
              fontFamily: 'JetBrains Mono, monospace',
              fontWeight: 700,
              padding: '2px 6px',
              borderRadius: '4px',
              background: 'rgba(0, 212, 255, 0.15)',
              color: '#00d4ff',
              border: '1px solid rgba(0, 212, 255, 0.3)'
            }}
          >
            {derivation}
          </span>
          {onClose && (
            <button
              onClick={onClose}
              style={{
                background: 'none',
                border: 'none',
                color: 'rgba(160, 200, 230, 0.6)',
                cursor: 'pointer',
                fontSize: '14px',
                padding: '0 2px'
              }}
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* ── PRIMARY METRICS DISPLAY ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0, 212, 255, 0.05)', padding: '10px 12px', borderRadius: '10px', border: '1px solid rgba(0, 212, 255, 0.15)', marginBottom: '10px' }}>
        <div>
          <div style={{ fontSize: '10px', color: 'rgba(160, 200, 230, 0.8)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Expected Connectivity Loss E[C_loss]
          </div>
          <div
            data-testid="expected-connectivity-loss"
            style={{
              fontSize: '22px',
              fontWeight: 800,
              fontFamily: 'JetBrains Mono, monospace',
              color: expectedLoss > 0.3 ? '#ff3b6b' : expectedLoss > 0.1 ? '#ffd93d' : '#00ff9d',
              marginTop: '2px'
            }}
          >
            {formatPct(expectedLoss)}
          </div>
        </div>

        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '10px', color: 'rgba(160, 200, 230, 0.8)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            90% Confidence Band
          </div>
          <div
            data-testid="connectivity-loss-band"
            style={{
              fontSize: '13px',
              fontWeight: 700,
              fontFamily: 'JetBrains Mono, monospace',
              color: '#00d4ff',
              marginTop: '4px'
            }}
          >
            {p05 !== undefined && p95 !== undefined ? `${formatPct(p05)} – ${formatPct(p95)}` : 'N/A'}
          </div>
          <div style={{ fontSize: '9px', color: 'rgba(160, 200, 230, 0.6)' }}>
            p₀₅: {formatPct(p05)} │ p₉₅: {formatPct(p95)}
          </div>
        </div>
      </div>

      {/* ── SECONDARY ENSEMBLE STATS ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px', fontSize: '10.5px', marginBottom: '10px' }}>
        <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '6px 8px', borderRadius: '6px', border: '1px solid rgba(255, 255, 255, 0.06)' }}>
          <div style={{ color: 'rgba(160, 200, 230, 0.6)', fontSize: '9.5px' }}>Expected Impassable Roads</div>
          <div data-testid="expected-impassable-count" style={{ fontWeight: 800, color: impassableCount > 0 ? '#ff7b35' : '#00ff9d', fontFamily: 'JetBrains Mono, monospace', marginTop: '2px' }}>
            {impassableCount.toFixed(1)}
          </div>
        </div>
        <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '6px 8px', borderRadius: '6px', border: '1px solid rgba(255, 255, 255, 0.06)' }}>
          <div style={{ color: 'rgba(160, 200, 230, 0.6)', fontSize: '9.5px' }}>P(Any Impassable Road)</div>
          <div data-testid="p-any-impassable" style={{ fontWeight: 800, color: pAnyImpassable > 0.5 ? '#ff3b6b' : pAnyImpassable > 0.1 ? '#ffd93d' : '#00ff9d', fontFamily: 'JetBrains Mono, monospace', marginTop: '2px' }}>
            {formatPct(pAnyImpassable)}
          </div>
        </div>
      </div>

      {/* ── SCIENTIFIC INVARIANT & MEANING NOTE ── */}
      <div style={{ fontSize: '10px', color: 'rgba(160, 200, 230, 0.75)', background: 'rgba(0, 0, 0, 0.35)', padding: '8px 10px', borderRadius: '6px', borderLeft: '3px solid #00d4ff', lineHeight: 1.5 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
          <strong style={{ color: '#fff' }}>Scientific Distinction:</strong>
          <span
            style={{ cursor: 'pointer', color: '#00d4ff', textDecoration: 'underline', fontSize: '9.5px' }}
            onClick={() => setShowTooltip(!showTooltip)}
          >
            {showTooltip ? 'Hide details' : 'Learn more'}
          </span>
        </div>
        <div>
          Network-level probabilistic connectivity derived from {ensembleSize} Bernoulli graph realizations. Evaluates global efficiency loss without assuming deterministic road closures.
        </div>
        {showTooltip && (
          <div style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px dashed rgba(255,255,255,0.1)', color: '#ddd' }}>
            In accordance with Wu et al. (2026), each realization samples corridor states x_i ~ Bernoulli(P_i). Global network efficiency E(G) is evaluated on each sampled graph state to produce the true posterior expectation E[C_loss] and 90% confidence band.
          </div>
        )}
      </div>
    </div>
  );
}
