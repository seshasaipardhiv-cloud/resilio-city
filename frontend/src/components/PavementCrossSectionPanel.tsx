import React, { useState } from 'react';

export interface PavementLayer {
  name: 'SURFACE' | 'BASE' | 'SUBBASE' | 'SUBGRADE';
  material: string;
  thickness_mm?: number;
  temperature_c?: number;
  moisture_pct?: number;
  damage_state: 'GOOD' | 'FAIR' | 'POOR' | 'CRITICAL' | 'UNKNOWN';
  disaster_effect?: string;
  confidence: 'KNOWN' | 'PARTIAL' | 'UNKNOWN';
  data_source: string;
}

export interface PavementLayerModel {
  road_id: string;
  road_name: string;
  corridor_id?: string;
  pavement_type: 'FLEXIBLE' | 'RIGID' | 'COMPOSITE' | 'UNKNOWN';
  layers: PavementLayer[];
  overall_confidence: 'KNOWN' | 'PARTIAL' | 'UNKNOWN';
  mechanistic_engine_label: 'MECHANISTIC_EMPIRICAL_ENGINE';
  traffic_data_status: 'OBSERVED_TRAFFIC' | 'ESTIMATED_NETWORK_CRITICALITY' | 'TRAFFIC_DATA_UNAVAILABLE';
  disaster_overlay?: {
    hazard: string;
    damage_type: string;
    affected_layers: Array<'SURFACE' | 'BASE' | 'SUBBASE' | 'SUBGRADE'>;
    notes: string;
  };
}

interface Props {
  data: PavementLayerModel | null;
  loading?: boolean;
  onRefresh?: () => void;
  disasterContext?: string;
  damageFusion?: any;
}

const LAYER_META: Record<string, { label: string; desc: string; color: string; bg: string; standardIRC: string }> = {
  SURFACE: {
    label: 'Surface Course (Wearing)',
    desc: 'Bituminous Concrete (BC) / Stone Matrix Asphalt wearing layer resisting tire shear & abrasion.',
    color: '#00e5ff',
    bg: 'rgba(0, 229, 255, 0.12)',
    standardIRC: '40–50 mm (Typical IRC:37)',
  },
  BASE: {
    label: 'Base Course (Structural)',
    desc: 'Dense Bituminous Macadam (DBM) or Wet Mix Macadam distributing tensile wheel loads.',
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.12)',
    standardIRC: '75–150 mm (Typical IRC:37)',
  },
  SUBBASE: {
    label: 'Sub-Base Course (Drainage)',
    desc: 'Granular Sub-Base (GSB) grading facilitating lateral drainage & capillary break.',
    color: '#a855f7',
    bg: 'rgba(168, 85, 247, 0.12)',
    standardIRC: '150–200 mm (Typical IRC:37)',
  },
  SUBGRADE: {
    label: 'Subgrade Substrate (Foundation)',
    desc: 'Compacted natural foundation soil characterised by 4-day soaked California Bearing Ratio (CBR).',
    color: '#eab308',
    bg: 'rgba(234, 179, 8, 0.12)',
    standardIRC: '500 mm compacted (IRC:37)',
  },
};

const DAMAGE_STYLE: Record<string, { color: string; bg: string }> = {
  GOOD:     { color: '#00ff9d', bg: 'rgba(0, 255, 157, 0.15)' },
  FAIR:     { color: '#ffd93d', bg: 'rgba(255, 217, 61, 0.15)' },
  POOR:     { color: '#ffb830', bg: 'rgba(255, 184, 48, 0.18)' },
  CRITICAL: { color: '#ff3b6b', bg: 'rgba(255, 59, 107, 0.22)' },
  UNKNOWN:  { color: '#9ca3af', bg: 'rgba(156, 163, 175, 0.12)' },
};

export const PavementCrossSectionPanel: React.FC<Props> = ({
  data,
  loading = false,
  onRefresh,
  disasterContext,
  damageFusion,
}) => {
  const [expandedLayer, setExpandedLayer] = useState<string | null>('SURFACE');
  const [showDisasterDiff, setShowDisasterDiff] = useState<boolean>(true);

  if (loading) {
    return (
      <div id="pavement-cross-section-panel" data-testid="pavement-cross-section-panel" style={{ padding: 24, textAlign: 'center', color: '#00e5ff', fontFamily: 'Space Grotesk' }}>
        <div style={{ fontSize: 24, marginBottom: 8, animation: 'spin 1.5s linear infinite' }}>⚙️</div>
        <div>Loading Mechanistic-Empirical Cross-Section...</div>
      </div>
    );
  }

  const model: PavementLayerModel | null = (data as any)?.layer_model || data;

  if (!model || !model.layers || model.layers.length === 0) {
    return (
      <div id="pavement-cross-section-panel" data-testid="pavement-cross-section-panel" style={{ padding: 24, textAlign: 'center', color: 'rgba(160, 200, 230, 0.6)', fontSize: 12 }}>
        <div style={{ fontSize: 20, marginBottom: 6 }}>📐</div>
        <div>No engineering cross-section telemetry available for this alignment.</div>
        <div style={{ fontSize: 10, marginTop: 4, color: 'rgba(255,255,255,0.4)' }}>
          Sub-surface strata are rendered according to standardized IRC:37 engineering profiles when available.
        </div>
      </div>
    );
  }

  const layers = model.layers || [];
  const trafficStatus = model.traffic_data_status ? String(model.traffic_data_status).replace(/_/g, ' ') : 'DATA UNAVAILABLE';

  return (
    <div
      id="pavement-cross-section-panel"
      data-testid="pavement-cross-section-panel"
      style={{ display: 'flex', flexDirection: 'column', gap: 14, fontFamily: 'Inter, sans-serif' }}
    >

      {/* ── STAGE 8B: LINKED FUSED DAMAGE EVIDENCE ── */}
      {damageFusion && (
        <div style={{
          background: 'rgba(0, 229, 255, 0.08)',
          border: '1px solid rgba(0, 229, 255, 0.3)',
          borderRadius: 12,
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12
        }}>
          <div>
            <div style={{ fontSize: 10, color: '#00e5ff', textTransform: 'uppercase', letterSpacing: 1, fontWeight: 700 }}>
              🧬 Linked Fused Damage Evidence
            </div>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#fff', marginTop: 2 }}>
              State: <span style={{ color: damageFusion.fused_damage_state === 'CRITICAL' ? '#ff3b6b' : damageFusion.fused_damage_state === 'SEVERE' ? '#ff7043' : damageFusion.fused_damage_state === 'MODERATE' ? '#ffd93d' : '#00ff9d' }}>[{damageFusion.fused_damage_state}]</span> (P={(damageFusion.fused_state_probability * 100).toFixed(1)}%)
            </div>
            <div style={{ fontSize: 11, color: 'rgba(160,200,230,0.7)', marginTop: 2 }}>
              {damageFusion.causal_attribution?.narrative}
            </div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <span style={{ fontSize: 10, background: 'rgba(0, 229, 255, 0.15)', color: '#00e5ff', padding: '4px 8px', borderRadius: 6, fontWeight: 700 }}>
              STRATA LINKED
            </span>
          </div>
        </div>
      )}

      {/* ── TOP HEADER & ENGINE PROVENANCE ── */}
      <div style={{
        background: 'rgba(5, 12, 24, 0.85)',
        border: '1px solid rgba(0, 229, 255, 0.25)',
        borderRadius: 12,
        padding: '12px 16px',
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.4)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 16 }}>📐</span>
            <span style={{ fontSize: 12, fontWeight: 800, color: '#fff', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              IRC:37-2018 Flexible Pavement Strata
            </span>
          </div>
          <span style={{
            fontSize: 9,
            padding: '2px 8px',
            borderRadius: 4,
            fontWeight: 800,
            background: 'rgba(0, 229, 255, 0.15)',
            color: '#00e5ff',
            border: '1px solid rgba(0, 229, 255, 0.4)',
            letterSpacing: '0.04em',
          }}>
            {model.mechanistic_engine_label || 'MECHANISTIC_EMPIRICAL_ENGINE'}
          </span>
        </div>

        {/* Alignment Metadata Badges */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 10 }}>
          <span style={{ padding: '3px 8px', background: 'rgba(255,255,255,0.06)', borderRadius: 6, color: '#bfe7ff' }}>
            Alignment: <b>{model.road_name || 'Corridor Alignment'}</b>
          </span>
          <span style={{ padding: '3px 8px', background: 'rgba(255,255,255,0.06)', borderRadius: 6, color: '#bfe7ff' }}>
            Structure: <b>{model.pavement_type || 'FLEXIBLE'}</b>
          </span>
          <span style={{
            padding: '3px 8px',
            borderRadius: 6,
            background: model.traffic_data_status === 'OBSERVED_TRAFFIC' ? 'rgba(0,255,157,0.15)' : 'rgba(234,179,8,0.15)',
            color: model.traffic_data_status === 'OBSERVED_TRAFFIC' ? '#00ff9d' : '#fde047',
            border: `1px solid ${model.traffic_data_status === 'OBSERVED_TRAFFIC' ? '#00ff9d' : '#eab308'}`,
            fontWeight: 700,
          }}>
            Traffic: {trafficStatus}
          </span>
          <span style={{
            padding: '3px 8px',
            borderRadius: 6,
            background: model.overall_confidence === 'KNOWN' ? 'rgba(0,255,157,0.15)' : 'rgba(156,163,175,0.15)',
            color: model.overall_confidence === 'KNOWN' ? '#00ff9d' : '#9ca3af',
            border: '1px solid rgba(255,255,255,0.15)',
            fontWeight: 700,
          }}>
            Confidence: {model.overall_confidence || 'PARTIAL'}
          </span>
        </div>
      </div>

      {/* ── 2D/3D STRATA DIAGRAM (CANVAS/SVG VISUALIZER) ── */}
      <div style={{
        background: 'rgba(4, 8, 18, 0.95)',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        borderRadius: 12,
        padding: '14px',
        position: 'relative',
        overflow: 'hidden',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(160,200,230,0.8)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Cross-Sectional Strata Profile
          </span>
          <button
            onClick={() => setShowDisasterDiff(p => !p)}
            style={{
              fontSize: 9,
              padding: '3px 8px',
              borderRadius: 6,
              background: showDisasterDiff ? 'rgba(255, 59, 107, 0.2)' : 'rgba(255, 255, 255, 0.05)',
              border: `1px solid ${showDisasterDiff ? '#ff3b6b' : 'rgba(255,255,255,0.15)'}`,
              color: showDisasterDiff ? '#ff3b6b' : 'rgba(160,200,230,0.6)',
              cursor: 'pointer',
              fontWeight: 700,
            }}
          >
            {showDisasterDiff ? '💥 Disaster Stress Overlay: ON' : 'Baseline Strata Only'}
          </button>
        </div>

        {/* Strata Stack */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {layers.map((layer: any) => {
            const meta = LAYER_META[layer.name] || LAYER_META.SURFACE;
            const isAffected = showDisasterDiff && model.disaster_overlay?.affected_layers?.includes(layer.name);
            const isExpanded = expandedLayer === layer.name;

            return (
              <div
                key={layer.name}
                id={`strata-layer-${layer.name.toLowerCase()}`}
                data-testid={`layer-${layer.name.toLowerCase()}`}
                data-layer-name={layer.name}
                onClick={() => setExpandedLayer(isExpanded ? null : layer.name)}
                style={{
                  background: isAffected
                    ? `linear-gradient(90deg, ${meta.bg} 0%, rgba(255, 59, 107, 0.2) 100%)`
                    : meta.bg,
                  borderLeft: `4px solid ${isAffected ? '#ff3b6b' : meta.color}`,
                  borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
                  borderRight: '1px solid rgba(255, 255, 255, 0.06)',
                  borderRadius: 6,
                  padding: '8px 12px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  position: 'relative',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: meta.color }}></span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#fff' }}>
                      {layer.name}
                    </span>
                    <span style={{ fontSize: 10, color: 'rgba(160, 200, 230, 0.7)' }}>
                      — {layer.material}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {/* Thickness display: honest UNKNOWN if undefined */}
                    <span style={{
                      fontSize: 10,
                      fontFamily: 'JetBrains Mono, monospace',
                      color: layer.thickness_mm !== undefined ? '#fff' : '#fde047',
                      background: 'rgba(0,0,0,0.3)',
                      padding: '2px 6px',
                      borderRadius: 4,
                    }}>
                      {layer.thickness_mm !== undefined
                        ? `${layer.thickness_mm} mm`
                        : 'UNKNOWN (Unmeasured)'}
                    </span>

                    {/* Condition badge */}
                    <span style={{
                      fontSize: 9,
                      padding: '2px 6px',
                      borderRadius: 4,
                      fontWeight: 800,
                      background: DAMAGE_STYLE[layer.damage_state]?.bg || DAMAGE_STYLE.UNKNOWN.bg,
                      color: DAMAGE_STYLE[layer.damage_state]?.color || DAMAGE_STYLE.UNKNOWN.color,
                    }}>
                      {layer.damage_state}
                    </span>

                    <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>
                      {isExpanded ? '▲' : '▼'}
                    </span>
                  </div>
                </div>

                {/* Expanded Details */}
                {isExpanded && (
                  <div style={{
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                    fontSize: 10,
                    color: 'rgba(160, 200, 230, 0.85)',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '6px 12px',
                  }}>
                    <div>
                      <span style={{ color: 'rgba(255,255,255,0.4)' }}>Function: </span>
                      {meta.desc}
                    </div>
                    <div>
                      <span style={{ color: 'rgba(255,255,255,0.4)' }}>Typical Spec: </span>
                      {meta.standardIRC}
                    </div>
                    <div>
                      <span style={{ color: 'rgba(255,255,255,0.4)' }}>Field Thickness: </span>
                      <b style={{ color: layer.thickness_mm !== undefined ? '#00ff9d' : '#ffd93d' }}>
                        {layer.thickness_mm !== undefined ? `${layer.thickness_mm} mm` : 'UNKNOWN (Not measured in field survey)'}
                      </b>
                    </div>
                    <div>
                      <span style={{ color: 'rgba(255,255,255,0.4)' }}>Data Provenance: </span>
                      <b style={{ color: '#00e5ff' }}>{layer.data_source}</b>
                    </div>
                    {layer.temperature_c !== undefined && (
                      <div>
                        <span style={{ color: 'rgba(255,255,255,0.4)' }}>Pavement Temp: </span>
                        <b style={{ color: layer.temperature_c > 50 ? '#ff3b6b' : '#00ff9d' }}>{layer.temperature_c.toFixed(1)} °C</b>
                      </div>
                    )}
                    {layer.moisture_pct !== undefined && (
                      <div>
                        <span style={{ color: 'rgba(255,255,255,0.4)' }}>Moisture Content: </span>
                        <b style={{ color: layer.moisture_pct > 80 ? '#00d4ff' : '#fff' }}>{layer.moisture_pct.toFixed(0)} %</b>
                      </div>
                    )}
                    {layer.damage_evidence && (
                      <div style={{ gridColumn: '1 / -1', color: '#00e5ff', background: 'rgba(0, 229, 255, 0.08)', border: '1px solid rgba(0, 229, 255, 0.2)', padding: '5px 8px', borderRadius: 4 }}>
                        🔍 <b>Evidence Link:</b> {layer.damage_evidence}
                      </div>
                    )}
                    {layer.disaster_effect && (
                      <div style={{ gridColumn: '1 / -1', color: '#ff7043', background: 'rgba(255, 112, 67, 0.1)', padding: '4px 8px', borderRadius: 4 }}>
                        ⚡ <b>Disaster Mechanism:</b> {layer.disaster_effect}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── DISASTER OVERLAY SCENARIO IMPACT ── */}
      {model.disaster_overlay && showDisasterDiff && (
        <div style={{
          background: 'rgba(255, 59, 107, 0.08)',
          border: '1px solid rgba(255, 59, 107, 0.3)',
          borderRadius: 10,
          padding: '10px 14px',
          fontSize: 11,
          color: '#ffb3c0',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ fontWeight: 800, color: '#ff3b6b' }}>
              💥 {model.disaster_overlay.hazard} Mechanistic Damage Impact
            </span>
            <span style={{ fontSize: 9, padding: '2px 6px', background: 'rgba(255, 59, 107, 0.25)', borderRadius: 4, color: '#ff3b6b', fontWeight: 700 }}>
              {model.disaster_overlay.damage_type}
            </span>
          </div>
          <div>{model.disaster_overlay.notes}</div>
          <div style={{ marginTop: 4, fontSize: 10, color: 'rgba(255, 255, 255, 0.5)' }}>
            Affected Strata: {model.disaster_overlay.affected_layers.join(' → ')}
          </div>
        </div>
      )}

      {/* ── SCIENTIFIC HONESTY DISCLAIMER ── */}
      <div style={{
        fontSize: 9.5,
        color: 'rgba(160, 200, 230, 0.5)',
        fontStyle: 'italic',
        lineHeight: 1.4,
        padding: '0 4px',
      }}>
        ℹ️ Scientific Honesty Guarantee: Layer thicknesses marked UNKNOWN are not field-measured by current municipal or image datasets. Resilio does not synthesize fake millimeter dimensions.
      </div>
    </div>
  );
};

export default PavementCrossSectionPanel;
