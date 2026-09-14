import React, { useState } from 'react';

export interface ScientificStatusBannerProps {
  activeHazard?: string;
  className?: string;
}

export const ScientificStatusBanner: React.FC<ScientificStatusBannerProps> = ({ activeHazard, className = '' }) => {
  const [expanded, setExpanded] = useState<boolean>(false);

  const hazardStatuses = [
    { hazard: 'Flood', status: 'LITERATURE_PRIOR', color: '#38bdf8', badge: 'LITERATURE PRIOR', desc: 'Baseline lookup thresholds derived from literature priors; empirical parameter fitting deferred.' },
    { hazard: 'Earthquake', status: 'LITERATURE_PRIOR', color: '#38bdf8', badge: 'LITERATURE PRIOR', desc: 'Literature prior fragility curves; ongoing empirical parameter fitting.' },
    { hazard: 'Cyclone', status: 'LITERATURE_PRIOR', color: '#38bdf8', badge: 'LITERATURE PRIOR', desc: 'Literature prior wind and surge decay; ongoing empirical parameter fitting.' },
    { hazard: 'Landslide', status: 'LITERATURE_PRIOR', color: '#38bdf8', badge: 'LITERATURE PRIOR', desc: 'Limit equilibrium heuristics; ongoing empirical parameter fitting.' },
    { hazard: 'Heatwave', status: 'ENGINEERING_HEURISTIC', color: '#38bdf8', badge: 'ENGINEERING HEURISTIC', desc: 'Engineering physics approximation; empirical Landsat fitting deferred.' },
    { hazard: 'Wildfire', status: 'INSUFFICIENT_DATA', color: '#ef4444', badge: 'INSUFFICIENT DATA', desc: 'Safety fallback: structural road fragility uncalibrated (N=0 verified Indian structural records).' },
  ];

  const currentHazard = hazardStatuses.find(h => h.hazard.toLowerCase() === (activeHazard || 'flood').toLowerCase()) || hazardStatuses[0];

  return (
    <div
      className={`scientific-status-banner ${className}`}
      style={{
        background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(30, 41, 59, 0.9))',
        border: `1px solid ${currentHazard.color}40`,
        borderRadius: 12,
        padding: '10px 16px',
        color: '#e2e8f0',
        fontFamily: 'Inter, system-ui, sans-serif',
        marginBottom: 14,
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.35)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 16 }}>🔬</span>
          <div>
            <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, color: 'rgba(148, 163, 184, 0.9)', fontWeight: 700 }}>
              Primary-Source Hazard Calibration
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>
                {activeHazard || 'Multi-Hazard Resilience'}:
              </span>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: 6,
                  background: `${currentHazard.color}20`,
                  color: currentHazard.color,
                  border: `1px solid ${currentHazard.color}60`,
                  letterSpacing: 0.5,
                }}
              >
                {currentHazard.badge}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 11, color: 'rgba(203, 213, 225, 0.8)' }}>
            MULTIHAZARD_CALIBRATION_CLOSED: <b style={{ color: '#f59e0b' }}>FALSE</b>
          </span>
          <button
            onClick={() => setExpanded(!expanded)}
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: 6,
              color: '#38bdf8',
              padding: '3px 10px',
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            {expanded ? '▲ Hide Matrix' : '▼ Audit Matrix'}
          </button>
        </div>
      </div>

      {expanded && (
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(255, 255, 255, 0.1)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8, marginBottom: 8 }}>
            {hazardStatuses.map(h => (
              <div
                key={h.hazard}
                style={{
                  background: 'rgba(0, 0, 0, 0.25)',
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: `1px solid ${h.color}30`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#f1f5f9' }}>{h.hazard}</span>
                  <span
                    style={{
                      fontSize: 9,
                      fontWeight: 800,
                      padding: '1px 6px',
                      borderRadius: 4,
                      background: `${h.color}20`,
                      color: h.color,
                    }}
                  >
                    {h.status}
                  </span>
                </div>
                <div style={{ fontSize: 10, color: 'rgba(148, 163, 184, 0.8)', lineHeight: 1.3 }}>{h.desc}</div>
              </div>
            ))}
          </div>

          <div
            style={{
              fontSize: 11,
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              borderRadius: 8,
              padding: '8px 12px',
              color: '#fca5a5',
              marginTop: 6,
            }}
          >
            ⚠️ <b>Wildfire Safety Mode Active:</b> Due to N=0 verified Indian structural wildfire damage records in official catalogs, structural road fragility remains scientifically uncalibrated. Empirical bridge/culvert loss benchmarks are used with widened Bayesian uncertainty bounds [0.45–0.90].
          </div>
        </div>
      )}
    </div>
  );
};
