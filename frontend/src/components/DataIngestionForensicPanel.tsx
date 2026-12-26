import React from 'react';
import type { MunicipalObservation, RawMunicipalRecord } from '../types/municipal_data_types';

interface DataIngestionForensicPanelProps {
  observation: MunicipalObservation;
  rawRecord?: RawMunicipalRecord | null;
  onClose?: () => void;
}

export const DataIngestionForensicPanel: React.FC<DataIngestionForensicPanelProps> = ({
  observation,
  rawRecord,
  onClose
}) => {
  const qc = observation.quality_checks;
  const isEligible = observation.model_eligibility === 'MODEL_ELIGIBLE';

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'VALID': return '#10b981';
      case 'SUSPECT': return '#f59e0b';
      case 'DUPLICATE': return '#a855f7';
      case 'OUT_OF_RANGE': return '#ef4444';
      case 'UNMAPPED': return '#ec4899';
      case 'INVALID':
      default: return '#ef4444';
    }
  };

  return (
    <div
      id="data-ingestion-forensic-panel"
      data-testid="data-ingestion-forensic-panel"
      style={{
        background: 'rgba(10, 18, 32, 0.95)',
        backdropFilter: 'blur(16px)',
        border: '1px solid rgba(56, 189, 248, 0.3)',
        borderRadius: 16,
        padding: '20px',
        color: '#e2e8f0',
        fontFamily: 'Inter, system-ui, sans-serif',
        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6), 0 0 24px rgba(56, 189, 248, 0.15)',
        maxWidth: 720,
        margin: '0 auto'
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 20 }}>🔬</span>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#38bdf8' }}>
              Data Ingestion Forensic Trace
            </h3>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>
              Observation ID: <code style={{ color: '#e2e8f0' }}>{observation.observation_id}</code>
            </span>
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.15)',
              color: '#94a3b8',
              borderRadius: 8,
              padding: '4px 10px',
              cursor: 'pointer',
              fontWeight: 700
            }}
          >
            ✕
          </button>
        )}
      </div>

      {/* Pipeline Stage Badges */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 18 }}>
        <div style={{ background: 'rgba(56, 189, 248, 0.1)', border: '1px solid rgba(56, 189, 248, 0.3)', borderRadius: 10, padding: '8px', textAlign: 'center' }}>
          <div style={{ fontSize: 9, textTransform: 'uppercase', color: '#94a3b8', fontWeight: 700 }}>Stage 1</div>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#38bdf8' }}>Raw Received</div>
          <div style={{ fontSize: 10, color: '#64748b' }}>Immutable Hash</div>
        </div>
        <div style={{ background: 'rgba(56, 189, 248, 0.1)', border: '1px solid rgba(56, 189, 248, 0.3)', borderRadius: 10, padding: '8px', textAlign: 'center' }}>
          <div style={{ fontSize: 9, textTransform: 'uppercase', color: '#94a3b8', fontWeight: 700 }}>Stage 2</div>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#38bdf8' }}>Normalized</div>
          <div style={{ fontSize: 10, color: '#64748b' }}>SI Units & UTC</div>
        </div>
        <div style={{ background: `${getStatusColor(observation.quality_status)}18`, border: `1px solid ${getStatusColor(observation.quality_status)}60`, borderRadius: 10, padding: '8px', textAlign: 'center' }}>
          <div style={{ fontSize: 9, textTransform: 'uppercase', color: '#94a3b8', fontWeight: 700 }}>Stage 3</div>
          <div style={{ fontSize: 12, fontWeight: 800, color: getStatusColor(observation.quality_status) }}>
            {observation.quality_status}
          </div>
          <div style={{ fontSize: 10, color: '#64748b' }}>6-Gate Quality</div>
        </div>
        <div style={{ background: isEligible ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)', border: `1px solid ${isEligible ? '#10b981' : '#ef4444'}60`, borderRadius: 10, padding: '8px', textAlign: 'center' }}>
          <div style={{ fontSize: 9, textTransform: 'uppercase', color: '#94a3b8', fontWeight: 700 }}>Stage 4</div>
          <div style={{ fontSize: 12, fontWeight: 800, color: isEligible ? '#10b981' : '#ef4444' }}>
            {isEligible ? 'Eligible' : 'Ineligible'}
          </div>
          <div style={{ fontSize: 10, color: '#64748b' }}>Model Gating</div>
        </div>
      </div>

      {/* Layer 1: Raw Record Forensic Box */}
      <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: '12px 14px', marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#f8fafc' }}>
            📦 Layer 1 — Raw Source Record (SHA-256 Verified)
          </span>
          <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 6, background: 'rgba(56, 189, 248, 0.2)', color: '#38bdf8', fontWeight: 600 }}>
            {observation.source_id}
          </span>
        </div>
        <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>
          Raw Hash: <code style={{ color: '#38bdf8', wordBreak: 'break-all' }}>{observation.raw_record_hash}</code>
        </div>
        <div style={{ fontSize: 11, color: '#94a3b8' }}>
          Collection: <span>{new Date(observation.collection_timestamp).toLocaleString()}</span> ·
          Original Ts: <span>{observation.observation_timestamp}</span>
        </div>
        {rawRecord && (
          <pre style={{ margin: '8px 0 0 0', padding: 8, background: 'rgba(0,0,0,0.3)', borderRadius: 8, fontSize: 10, color: '#cbd5e1', maxHeight: 80, overflowY: 'auto' }}>
            {JSON.stringify(rawRecord.payload, null, 2)}
          </pre>
        )}
      </div>

      {/* Layer 2: Normalized Evidence Details */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
        {/* Physical & Temporal */}
        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: '12px' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#f8fafc', marginBottom: 8 }}>
            ⚙️ Physical Normalization
          </div>
          <div style={{ fontSize: 11, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div>Variable: <strong style={{ color: '#38bdf8' }}>{observation.variable}</strong></div>
            <div>Raw: <code style={{ color: '#cbd5e1' }}>{String(observation.raw_value)} {observation.raw_unit}</code></div>
            <div>Normalized: <strong style={{ color: '#10b981' }}>{String(observation.normalized_value)} {observation.normalized_unit}</strong></div>
            <div>UTC Timestamp: <code style={{ color: '#94a3b8', fontSize: 10 }}>{observation.normalized_utc_timestamp}</code></div>
            <div>Resolution: <span style={{ color: '#cbd5e1' }}>{observation.temporal_resolution}</span></div>
          </div>
        </div>

        {/* Spatial Alignment */}
        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: '12px' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#f8fafc', marginBottom: 8 }}>
            🗺️ Spatial Alignment
          </div>
          <div style={{ fontSize: 11, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div>Coordinates: <code style={{ color: '#cbd5e1' }}>{observation.latitude.toFixed(4)}°, {observation.longitude.toFixed(4)}°</code></div>
            <div>Municipality: <strong style={{ color: '#38bdf8' }}>{observation.city_id}</strong></div>
            <div>Lattice Cell: <code style={{ color: '#cbd5e1' }}>{observation.spatial_mapping.mapped_cell_id || 'N/A'}</code></div>
            <div>Road Proximity: <span style={{ color: observation.spatial_mapping.mapped_road_id ? '#10b981' : '#f59e0b' }}>
              {observation.spatial_mapping.mapped_road_id
                ? `${observation.spatial_mapping.mapped_asset_id} (${observation.spatial_mapping.distance_to_asset_m}m)`
                : 'No road within 100m (unmapped to road)'}
            </span></div>
            <div>Tier: <span style={{ color: '#cbd5e1' }}>{observation.spatial_mapping.spatial_tier || 'METROPOLITAN_CANONICAL'}</span></div>
          </div>
        </div>
      </div>

      {/* Multi-Gate Quality Control Results */}
      <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: '12px', marginBottom: 14 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#f8fafc', marginBottom: 8 }}>
          🛡️ Multi-Gate Quality Control Verdicts
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6, textAlign: 'center' }}>
          <div style={{ padding: '6px 4px', borderRadius: 8, background: qc.schema_valid ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)', border: `1px solid ${qc.schema_valid ? '#10b981' : '#ef4444'}40` }}>
            <div style={{ fontSize: 9, color: '#94a3b8' }}>Gate 1</div>
            <div style={{ fontSize: 10, fontWeight: 700, color: qc.schema_valid ? '#10b981' : '#ef4444' }}>Schema</div>
            <div style={{ fontSize: 11 }}>{qc.schema_valid ? '✓' : '✗'}</div>
          </div>
          <div style={{ padding: '6px 4px', borderRadius: 8, background: qc.range_valid ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)', border: `1px solid ${qc.range_valid ? '#10b981' : '#ef4444'}40` }}>
            <div style={{ fontSize: 9, color: '#94a3b8' }}>Gate 2</div>
            <div style={{ fontSize: 10, fontWeight: 700, color: qc.range_valid ? '#10b981' : '#ef4444' }}>Range</div>
            <div style={{ fontSize: 11 }}>{qc.range_valid ? '✓' : '✗'}</div>
          </div>
          <div style={{ padding: '6px 4px', borderRadius: 8, background: qc.temporal_valid ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)', border: `1px solid ${qc.temporal_valid ? '#10b981' : '#ef4444'}40` }}>
            <div style={{ fontSize: 9, color: '#94a3b8' }}>Gate 3</div>
            <div style={{ fontSize: 10, fontWeight: 700, color: qc.temporal_valid ? '#10b981' : '#ef4444' }}>Temporal</div>
            <div style={{ fontSize: 11 }}>{qc.temporal_valid ? '✓' : '✗'}</div>
          </div>
          <div style={{ padding: '6px 4px', borderRadius: 8, background: qc.spatial_valid ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)', border: `1px solid ${qc.spatial_valid ? '#10b981' : '#ef4444'}40` }}>
            <div style={{ fontSize: 9, color: '#94a3b8' }}>Gate 4</div>
            <div style={{ fontSize: 10, fontWeight: 700, color: qc.spatial_valid ? '#10b981' : '#ef4444' }}>Spatial</div>
            <div style={{ fontSize: 11 }}>{qc.spatial_valid ? '✓' : '✗'}</div>
          </div>
          <div style={{ padding: '6px 4px', borderRadius: 8, background: !qc.is_duplicate ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)', border: `1px solid ${!qc.is_duplicate ? '#10b981' : '#ef4444'}40` }}>
            <div style={{ fontSize: 9, color: '#94a3b8' }}>Gate 5</div>
            <div style={{ fontSize: 10, fontWeight: 700, color: !qc.is_duplicate ? '#10b981' : '#ef4444' }}>Duplicate</div>
            <div style={{ fontSize: 11 }}>{!qc.is_duplicate ? '✓' : 'DUP'}</div>
          </div>
          <div style={{ padding: '6px 4px', borderRadius: 8, background: !qc.is_outlier ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)', border: `1px solid ${!qc.is_outlier ? '#10b981' : '#f59e0b'}40` }}>
            <div style={{ fontSize: 9, color: '#94a3b8' }}>Gate 6</div>
            <div style={{ fontSize: 10, fontWeight: 700, color: !qc.is_outlier ? '#10b981' : '#f59e0b' }}>Outlier</div>
            <div style={{ fontSize: 11 }}>{!qc.is_outlier ? '✓' : '⚠️'}</div>
          </div>
        </div>

        {qc.flags.length > 0 && (
          <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {qc.flags.map((flag, idx) => (
              <span key={idx} style={{ fontSize: 10, padding: '2px 8px', borderRadius: 6, background: 'rgba(239,68,68,0.2)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.4)' }}>
                🚩 {flag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Model Eligibility & Downstream Gating */}
      <div style={{
        background: isEligible ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
        border: `1px solid ${isEligible ? '#10b981' : '#ef4444'}40`,
        borderRadius: 12,
        padding: '12px 14px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 800, color: isEligible ? '#10b981' : '#ef4444' }}>
              {isEligible ? '✅ MODEL_ELIGIBLE — Cleared for Predictive Pipeline' : '🚫 MODEL_INELIGIBLE — Quarantined from Physical Models'}
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
              Provenance Tier: <strong style={{ color: '#e2e8f0' }}>{observation.provenance_tier}</strong>
            </div>
          </div>
        </div>

        {observation.ineligibility_reasons.length > 0 && (
          <ul style={{ margin: '8px 0 0 0', paddingLeft: 18, fontSize: 11, color: '#fca5a5' }}>
            {observation.ineligibility_reasons.map((reason, idx) => (
              <li key={idx}>{reason}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
