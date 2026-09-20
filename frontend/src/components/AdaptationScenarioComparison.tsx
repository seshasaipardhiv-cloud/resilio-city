/**
 * RESILIO CITY — STAGE R10.1: COUNTERFACTUAL SCENARIO COMPARISON
 *
 * Side-by-side multi-scenario comparative grid and table:
 * 1. Current Baseline (No disaster shock)
 * 2. Hazard Unmitigated (Zero adaptation)
 * 3. Single Intervention (Seawall / Porous / Drainage)
 * 4. Multi-Intervention (A+B non-linear interaction)
 * 5. Full Municipal Portfolio (Budget cap-optimized)
 *
 * Shows physical exposure, network resilience, downstream restoration needs, and lifecycle economics.
 */

import React from 'react';
import type {
  CounterfactualComparisonAtYear,
  ScenarioComparisonItem,
  CounterfactualScenarioType
} from '../types/adaptation_scenario_types';

interface AdaptationScenarioComparisonProps {
  comparisonData: CounterfactualComparisonAtYear | null;
  selectedYear: number;
  onSelectScenario?: (scenType: CounterfactualScenarioType) => void;
  activeScenarioType?: CounterfactualScenarioType;
}

export const AdaptationScenarioComparison: React.FC<AdaptationScenarioComparisonProps> = ({
  comparisonData,
  selectedYear,
  onSelectScenario,
  activeScenarioType = 'PORTFOLIO'
}) => {
  if (!comparisonData) {
    return (
      <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
        Loading counterfactual comparative analysis...
      </div>
    );
  }

  const { comparison, key_findings } = comparisonData;

  const scenarios: { key: CounterfactualScenarioType; item: ScenarioComparisonItem; icon: string; accentColor: string }[] = [
    { key: 'BASELINE', item: comparison.BASELINE, icon: '🏙️', accentColor: '#38bdf8' },
    { key: 'HAZARD_UNMITIGATED', item: comparison.HAZARD_UNMITIGATED, icon: '⚠️', accentColor: '#ef4444' },
    { key: 'SINGLE_INTERVENTION', item: comparison.SINGLE_INTERVENTION, icon: '🛡️', accentColor: '#f59e0b' },
    { key: 'MULTI_INTERVENTION', item: comparison.MULTI_INTERVENTION, icon: '⚡', accentColor: '#a855f7' },
    { key: 'PORTFOLIO', item: comparison.PORTFOLIO, icon: '🏆', accentColor: '#00ff9d' }
  ];

  return (
    <div
      id="adaptation-scenario-comparison-container"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
        fontFamily: 'Space Grotesk, sans-serif',
        color: '#e2e8f0'
      }}
    >
      {/* Key Findings Callout */}
      {key_findings.length > 0 && (
        <div
          id="callout-counterfactual-findings"
          style={{
            background: 'linear-gradient(135deg, rgba(0, 212, 255, 0.08) 0%, rgba(168, 85, 247, 0.08) 100%)',
            border: '1px solid rgba(0, 212, 255, 0.3)',
            borderRadius: 12,
            padding: '12px 16px',
            fontSize: 12
          }}
        >
          <div style={{ fontWeight: 800, color: '#00d4ff', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>💡 Counterfactual Insights (Year {selectedYear})</span>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, color: 'rgba(226, 232, 240, 0.9)', lineHeight: 1.5 }}>
            {key_findings.map((f, idx) => (
              <li key={idx}>{f}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Scenario Cards Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 12
        }}
      >
        {scenarios.map(({ key, item, icon, accentColor }) => {
          const isSelected = activeScenarioType === key;
          const connLossPct = (item.connectivity_loss.mean * 100).toFixed(1);

          return (
            <div
              key={key}
              id={`card-scenario-${key.toLowerCase()}`}
              onClick={() => onSelectScenario && onSelectScenario(key)}
              style={{
                background: isSelected
                  ? `linear-gradient(180deg, rgba(6, 12, 28, 0.95) 0%, rgba(10, 20, 45, 0.9) 100%)`
                  : 'rgba(10, 16, 32, 0.7)',
                border: isSelected ? `2px solid ${accentColor}` : '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: 12,
                padding: '14px 16px',
                cursor: 'pointer',
                transition: 'all 0.2s',
                boxShadow: isSelected ? `0 0 20px ${accentColor}30` : 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: 10
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 18 }}>{icon}</span>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: accentColor }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: 10, color: 'rgba(148, 163, 184, 0.7)' }}>
                      {key.replace('_', ' ')}
                    </div>
                  </div>
                </div>
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 700,
                    padding: '2px 6px',
                    borderRadius: 4,
                    background: item.is_operational ? 'rgba(0, 255, 157, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                    color: item.is_operational ? '#00ff9d' : '#f59e0b',
                    border: `1px solid ${item.is_operational ? 'rgba(0, 255, 157, 0.4)' : 'rgba(245, 158, 11, 0.4)'}`
                  }}
                >
                  {item.is_operational ? 'OPERATIONAL' : 'PENDING'}
                </span>
              </div>

              {/* Resilience Metric */}
              <div style={{ background: 'rgba(0, 0, 0, 0.3)', borderRadius: 8, padding: '8px 10px' }}>
                <div style={{ fontSize: 10, color: 'rgba(148, 163, 184, 0.7)', textTransform: 'uppercase' }}>
                  Network Connectivity Loss E[C_loss]
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 2 }}>
                  <span style={{ fontSize: 18, fontWeight: 900, color: item.connectivity_loss.mean > 0.15 ? '#ef4444' : '#00ff9d' }}>
                    {connLossPct}%
                  </span>
                  <span style={{ fontSize: 10, color: 'rgba(148, 163, 184, 0.6)' }}>
                    [{ (item.connectivity_loss.p05 * 100).toFixed(1) }% – { (item.connectivity_loss.p95 * 100).toFixed(1) }%]
                  </span>
                </div>
              </div>

              {/* Avoided Loss & Restoration Need */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11 }}>
                <div>
                  <div style={{ fontSize: 9, color: 'rgba(148, 163, 184, 0.6)' }}>Resilience Gain</div>
                  <div style={{ fontWeight: 700, color: item.avoided_connectivity_loss_vs_hazard > 0 ? '#00ff9d' : 'inherit' }}>
                    +{item.relative_resilience_gain_pct}%
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 9, color: 'rgba(148, 163, 184, 0.6)' }}>Restoration Need</div>
                  <div style={{ fontWeight: 700, color: item.required_restoration_budget_cr > 1.0 ? '#ef4444' : '#00d4ff' }}>
                    ₹{item.required_restoration_budget_cr} Cr
                  </div>
                </div>
              </div>

              {/* Economics (NPV & BCR) */}
              {key !== 'BASELINE' && (
                <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.06)', paddingTop: 6, display: 'flex', justifyContent: 'space-between', fontSize: 10 }}>
                  <span style={{ color: 'rgba(148, 163, 184, 0.7)' }}>
                    NPV: <strong style={{ color: item.npv_cr >= 0 ? '#00ff9d' : '#f87171' }}>₹{item.npv_cr} Cr</strong>
                  </span>
                  <span style={{ color: 'rgba(148, 163, 184, 0.7)' }}>
                    BCR: <strong style={{ color: item.bcr >= 1.0 ? '#00ff9d' : '#f59e0b' }}>{item.bcr}</strong>
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Full Cross-Scenario Comparison Table */}
      <div
        style={{
          background: 'rgba(8, 14, 28, 0.9)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: 12,
          padding: '16px',
          overflowX: 'auto'
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 800, color: '#00d4ff', marginBottom: 12 }}>
          📋 Multi-Scenario Matrix at Year {selectedYear}
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(0, 212, 255, 0.2)', color: '#94a3b8' }}>
              <th style={{ padding: '8px 10px' }}>Scenario</th>
              <th style={{ padding: '8px 10px' }}>Status (Y{selectedYear})</th>
              <th style={{ padding: '8px 10px' }}>Inundation (km)</th>
              <th style={{ padding: '8px 10px' }}>E[C_loss] (p05–p95)</th>
              <th style={{ padding: '8px 10px' }}>Avoided Loss</th>
              <th style={{ padding: '8px 10px' }}>R8.8 Restoration Req.</th>
              <th style={{ padding: '8px 10px' }}>Avoided Restoration</th>
              <th style={{ padding: '8px 10px' }}>Running NPV</th>
              <th style={{ padding: '8px 10px' }}>Running BCR</th>
            </tr>
          </thead>
          <tbody>
            {scenarios.map(({ key, item, accentColor }) => (
              <tr
                key={key}
                style={{
                  borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                  background: activeScenarioType === key ? 'rgba(0, 212, 255, 0.06)' : 'transparent'
                }}
              >
                <td style={{ padding: '10px', fontWeight: 700, color: accentColor }}>
                  {item.title}
                </td>
                <td style={{ padding: '10px' }}>
                  <span
                    style={{
                      fontSize: 10,
                      padding: '2px 6px',
                      borderRadius: 4,
                      background: item.is_operational ? 'rgba(0, 255, 157, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                      color: item.is_operational ? '#00ff9d' : '#f59e0b'
                    }}
                  >
                    {item.is_operational ? 'OPERATIONAL' : 'CONSTRUCTION'}
                  </span>
                </td>
                <td style={{ padding: '10px' }}>{item.inundation_exposure_km} km</td>
                <td style={{ padding: '10px', fontWeight: 700 }}>
                  {(item.connectivity_loss.mean * 100).toFixed(1)}%
                  <span style={{ fontSize: 9, color: 'rgba(148, 163, 184, 0.6)', marginLeft: 4 }}>
                    ({(item.connectivity_loss.p05 * 100).toFixed(1)}%–{(item.connectivity_loss.p95 * 100).toFixed(1)}%)
                  </span>
                </td>
                <td style={{ padding: '10px', color: item.avoided_connectivity_loss_vs_hazard > 0 ? '#00ff9d' : '#94a3b8' }}>
                  {item.avoided_connectivity_loss_vs_hazard > 0
                    ? `+${(item.avoided_connectivity_loss_vs_hazard * 100).toFixed(1)}%`
                    : '—'}
                </td>
                <td style={{ padding: '10px', color: item.required_restoration_budget_cr > 1.0 ? '#ef4444' : '#00d4ff' }}>
                  ₹{item.required_restoration_budget_cr} Cr
                </td>
                <td style={{ padding: '10px', color: item.avoided_restoration_budget_cr > 0 ? '#00ff9d' : '#94a3b8' }}>
                  {item.avoided_restoration_budget_cr > 0 ? `₹${item.avoided_restoration_budget_cr} Cr` : '—'}
                </td>
                <td style={{ padding: '10px', color: item.npv_cr >= 0 ? '#00ff9d' : '#f87171' }}>
                  {key === 'BASELINE' ? '—' : `₹${item.npv_cr} Cr`}
                </td>
                <td style={{ padding: '10px', color: item.bcr >= 1.0 ? '#00ff9d' : '#f59e0b' }}>
                  {key === 'BASELINE' ? '—' : item.bcr}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
