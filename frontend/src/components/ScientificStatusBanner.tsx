import React, { useState, useEffect } from 'react';

export interface ScientificStatusBannerProps {
  activeHazard?: string;
  className?: string;
}

interface HazardCalibrationItem {
  hazard: string;
  key: string;
  status: 'PARTIALLY_CALIBRATED' | 'CALIBRATED' | 'LITERATURE_PRIOR' | 'ENGINEERING_HEURISTIC' | 'INSUFFICIENT_DATA' | 'NOT_PERFORMED';
  color: string;
  badge: string;
  method: string;
  observations: number;
  events: number;
  desc: string;
}

const DEFAULT_R1_HAZARDS: HazardCalibrationItem[] = [
  {
    hazard: 'Earthquake',
    key: 'EARTHQUAKE',
    status: 'PARTIALLY_CALIBRATED',
    color: '#10b981',
    badge: 'PARTIALLY CALIBRATED',
    method: 'Platt Scaling (Logistic)',
    observations: 18,
    events: 9,
    desc: 'Calibrated on 18 primary-verified records (14 Indian, 4 Global) with PGA/PGD physical intensity metrics.'
  },
  {
    hazard: 'Flood',
    key: 'FLOOD',
    status: 'PARTIALLY_CALIBRATED',
    color: '#10b981',
    badge: 'PARTIALLY CALIBRATED',
    method: 'Platt Scaling (Logistic)',
    observations: 16,
    events: 7,
    desc: 'Empirically separates operational road closures from structural washout on 16 verified records across Kerala, Chennai, Himachal.'
  },
  {
    hazard: 'Landslide',
    key: 'LANDSLIDE',
    status: 'PARTIALLY_CALIBRATED',
    color: '#10b981',
    badge: 'PARTIALLY CALIBRATED',
    method: 'Platt Scaling (Logistic)',
    observations: 15,
    events: 8,
    desc: 'Calibrated on Factor of Safety (FoS) and debris runout depth on 15 verified post-slide inspections across Himalayas & Western Ghats.'
  },
  {
    hazard: 'Cyclone',
    key: 'CYCLONE',
    status: 'INSUFFICIENT_DATA',
    color: '#f59e0b',
    badge: 'INSUFFICIENT DATA',
    method: 'Literature Prior (Decoupled)',
    observations: 13,
    events: 10,
    desc: 'Storm surge structural records N=6 (< 15 threshold). Small-sample protection halts empirical fitting; physics literature prior preserved.'
  },
  {
    hazard: 'Wildfire',
    key: 'WILDFIRE',
    status: 'INSUFFICIENT_DATA',
    color: '#ef4444',
    badge: 'INSUFFICIENT DATA',
    method: 'Literature Prior (Decoupled)',
    observations: 20,
    events: 19,
    desc: 'Indian structural road failure records N=0 (global benchmark N=5 < 15). Operational closures decoupled; literature prior preserved.'
  },
  {
    hazard: 'Heatwave',
    key: 'HEATWAVE',
    status: 'LITERATURE_PRIOR',
    color: '#38bdf8',
    badge: 'LITERATURE PRIOR',
    method: 'Engineering Heuristic (IRC)',
    observations: 15,
    events: 10,
    desc: 'Zero synthetic data policy enforced. Authentic high-speed laser profilometry rut depth data absent in repo; IRC engineering heuristic preserved.'
  },
  {
    hazard: 'Pothole Depth',
    key: 'ROAD_DAMAGE',
    status: 'NOT_PERFORMED',
    color: '#94a3b8',
    badge: 'NOT PERFORMED',
    method: 'Unmeasured Physical Gauge',
    observations: 17,
    events: 6,
    desc: 'Demo fixtures lack physical millimeter depth gauge ground truth (NOT_MEASURED). Calibration honestly withheld.'
  }
];

export const ScientificStatusBanner: React.FC<ScientificStatusBannerProps> = ({ activeHazard, className = '' }) => {
  const [expanded, setExpanded] = useState<boolean>(false);
  const [hazards, setHazards] = useState<HazardCalibrationItem[]>(DEFAULT_R1_HAZARDS);

  useEffect(() => {
    fetch('/api/scientific/calibration-status')
      .then(res => res.json())
      .then(data => {
        if (data && data.hazards) {
          const updated = DEFAULT_R1_HAZARDS.map(item => {
            const serverInfo = data.hazards[item.key];
            if (serverInfo) {
              const status = serverInfo.calibration_status;
              const color =
                status === 'CALIBRATED' ? '#10b981' :
                status === 'PARTIALLY_CALIBRATED' ? '#10b981' :
                status === 'LITERATURE_PRIOR' ? '#38bdf8' :
                status === 'ENGINEERING_HEURISTIC' ? '#38bdf8' :
                status === 'INSUFFICIENT_DATA' ? '#f59e0b' : '#94a3b8';

              return {
                ...item,
                status,
                color,
                badge: status.replace(/_/g, ' '),
                observations: serverInfo.sample_size ?? item.observations,
                events: serverInfo.unique_events ?? item.events,
                method: serverInfo.method ?? item.method,
                desc: serverInfo.status_rationale ?? item.desc
              };
            }
            return item;
          });
          setHazards(updated);
        }
      })
      .catch(() => {
        // Retain default verified R1 status
      });
  }, []);

  const normalizedActive = (activeHazard || 'flood').toLowerCase();
  const currentHazard = hazards.find(h => h.hazard.toLowerCase().includes(normalizedActive) || normalizedActive.includes(h.hazard.toLowerCase())) || hazards[1];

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
              Stage R1 Empirical Calibration & Evidence Separation
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>
                {currentHazard.hazard}:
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
              <span style={{ fontSize: 11, color: '#94a3b8' }}>
                (N={currentHazard.observations} verified obs across {currentHazard.events} events · {currentHazard.method})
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
              padding: '4px 12px',
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            {expanded ? '▲ Hide Matrix' : '▼ Empirical Calibration Matrix'}
          </button>
        </div>
      </div>

      {expanded && (
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(255, 255, 255, 0.1)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 8, marginBottom: 8 }}>
            {hazards.map(h => (
              <div
                key={h.hazard}
                style={{
                  background: 'rgba(0, 0, 0, 0.35)',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: `1px solid ${h.color}30`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#f1f5f9' }}>{h.hazard}</span>
                  <span
                    style={{
                      fontSize: 9,
                      fontWeight: 800,
                      padding: '2px 6px',
                      borderRadius: 4,
                      background: `${h.color}20`,
                      color: h.color,
                      border: `1px solid ${h.color}50`
                    }}
                  >
                    {h.status}
                  </span>
                </div>
                <div style={{ fontSize: 10, color: '#38bdf8', marginBottom: 2 }}>
                  Method: <b>{h.method}</b> (N={h.observations}, Events={h.events})
                </div>
                <div style={{ fontSize: 10, color: 'rgba(148, 163, 184, 0.9)', lineHeight: 1.3 }}>{h.desc}</div>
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
            🛡️ <b>Stage R1 Scientific Integrity Policy:</b> Disjoint event-level splits enforced with zero leakage. No synthetic data admitted as ground truth. Data-scarce hazards honestly return INSUFFICIENT_DATA / LITERATURE_PRIOR.
          </div>
        </div>
      )}
    </div>
  );
};
