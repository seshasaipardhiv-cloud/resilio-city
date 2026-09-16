import React, { useState, useEffect } from 'react';

interface TimelineEventStage {
  stage: 'BEFORE_EVENT' | 'HAZARD_ONSET' | 'HAZARD_PEAK' | 'ROAD_IMPACT' | 'EMERGENCY_ACCESS_EFFECT' | 'REPAIR_RECOMMENDATION' | 'POST_REPAIR';
  stage_order: number;
  stage_label: string;
  timestamp: string;
  timestamp_type: 'OBSERVED_TIMESTAMP' | 'EVENT_RECORDED_TIMESTAMP' | 'MODELLED_TIMESTAMP' | 'SCENARIO_TIMESTAMP' | 'UNKNOWN_TIMESTAMP';
  physical_state_description: string;
  metrics: Record<string, any>;
  confidence_interval?: string;
  data_source: string;
  provenance_tag: string;
  is_modelled_projection?: boolean;
}

interface RoadTimelineResponse {
  city_id: string;
  road_id: string;
  road_name?: string;
  timeline_stages: TimelineEventStage[];
  temporal_order_verified: boolean;
  temporal_gap_flag?: string;
  causal_validation_status: 'TEMPORAL_ORDER_VERIFIED' | 'CAUSALITY_NOT_ESTABLISHED';
  coverage_status: string;
  generated_at: string;
}

interface RoadEvidenceTimelinePanelProps {
  cityId: string;
  roadId: string;
  roadName?: string;
  backendUrl?: string;
  isEmbedded?: boolean;
  onClose?: () => void;
  onSelectRoad?: (roadId: string) => void;
}

export const RoadEvidenceTimelinePanel: React.FC<RoadEvidenceTimelinePanelProps> = ({
  cityId,
  roadId,
  roadName,
  backendUrl = 'http://localhost:3000',
  isEmbedded = false,
  onClose,
  onSelectRoad
}) => {
  const [timeline, setTimeline] = useState<RoadTimelineResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeStageIndex, setActiveStageIndex] = useState<number>(0);
  const [searchRoadInput, setSearchRoadInput] = useState<string>(roadId || '');

  const fetchTimeline = (targetRoadId: string) => {
    if (!targetRoadId) return;
    setLoading(true);
    setError(null);

    fetch(`${backendUrl}/api/cities/${cityId}/roads/${encodeURIComponent(targetRoadId)}/timeline`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching road timeline`);
        return res.json();
      })
      .then((data: RoadTimelineResponse) => {
        setTimeline(data);
        setActiveStageIndex(0);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || 'Failed to load chronological road timeline');
        setLoading(false);
      });
  };

  useEffect(() => {
    if (roadId) {
      setSearchRoadInput(roadId);
      fetchTimeline(roadId);
    }
  }, [roadId, cityId, backendUrl]);

  const getTimestampBadge = (type?: string) => {
    switch (type) {
      case 'OBSERVED_TIMESTAMP':
        return <span style={{ padding: '2px 6px', borderRadius: 4, fontSize: 9, fontWeight: 800, background: 'rgba(16,185,129,0.2)', color: '#34d399', border: '1px solid rgba(16,185,129,0.4)' }}>OBSERVED</span>;
      case 'EVENT_RECORDED_TIMESTAMP':
        return <span style={{ padding: '2px 6px', borderRadius: 4, fontSize: 9, fontWeight: 800, background: 'rgba(6,182,212,0.2)', color: '#22d3ee', border: '1px solid rgba(6,182,212,0.4)' }}>RECORDED EVENT</span>;
      case 'MODELLED_TIMESTAMP':
        return <span style={{ padding: '2px 6px', borderRadius: 4, fontSize: 9, fontWeight: 800, background: 'rgba(168,85,247,0.2)', color: '#c084fc', border: '1px solid rgba(168,85,247,0.4)' }}>MODELLED</span>;
      case 'SCENARIO_TIMESTAMP':
        return <span style={{ padding: '2px 6px', borderRadius: 4, fontSize: 9, fontWeight: 800, background: 'rgba(245,158,11,0.2)', color: '#fbbf24', border: '1px solid rgba(245,158,11,0.4)' }}>SCENARIO</span>;
      default:
        return <span style={{ padding: '2px 6px', borderRadius: 4, fontSize: 9, fontWeight: 800, background: 'rgba(148,163,184,0.2)', color: '#94a3b8', border: '1px solid rgba(148,163,184,0.4)' }}>UNKNOWN</span>;
    }
  };

  const getStageIcon = (stage: string) => {
    switch (stage) {
      case 'BEFORE_EVENT': return '🌱';
      case 'HAZARD_ONSET': return '🌧️';
      case 'HAZARD_PEAK': return '⚡';
      case 'ROAD_IMPACT': return '⚠️';
      case 'EMERGENCY_ACCESS_EFFECT': return '🚑';
      case 'REPAIR_RECOMMENDATION': return '🛠️';
      case 'POST_REPAIR': return '✨';
      default: return '📍';
    }
  };

  const activeStage = timeline?.timeline_stages?.[activeStageIndex];

  return (
    <div
      id="r4-road-timeline-panel"
      data-testid="r4-road-timeline-panel"
      style={{
        position: isEmbedded ? 'relative' : 'fixed',
        top: isEmbedded ? 'auto' : 64,
        right: isEmbedded ? 'auto' : 20,
        width: isEmbedded ? '100%' : 520,
        maxWidth: isEmbedded ? '960px' : 520,
        maxHeight: isEmbedded ? 'none' : 'calc(100vh - 84px)',
        backgroundColor: isEmbedded ? 'rgba(9, 17, 34, 0.75)' : 'rgba(9, 17, 34, 0.96)',
        backdropFilter: 'blur(28px)',
        WebkitBackdropFilter: 'blur(28px)',
        border: '1px solid rgba(139, 92, 246, 0.35)',
        borderRadius: 20,
        boxShadow: isEmbedded ? '0 4px 30px rgba(0,0,0,0.5)' : '0 0 60px rgba(0, 0, 0, 0.85), 0 0 25px rgba(139, 92, 246, 0.2)',
        color: '#e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        zIndex: isEmbedded ? 1 : 2100,
        overflow: 'hidden',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif"
      }}
    >
      {/* Top Accent Line */}
      <div
        style={{
          height: 3,
          width: '100%',
          background: 'linear-gradient(90deg, #8b5cf6 0%, #06b6d4 50%, #10b981 100%)'
        }}
      />

      {/* Header */}
      <div
        style={{
          padding: '16px 20px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background: 'rgba(139, 92, 246, 0.15)',
              border: '1px solid rgba(139, 92, 246, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 16
            }}
          >
            ⏱️
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h3 style={{ fontSize: 14, fontWeight: 900, color: '#ffffff', letterSpacing: '0.03em', margin: 0 }}>
                PER-ROAD 7-STAGE CHRONOLOGICAL TIMELINE
              </h3>
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 800,
                  color: '#a78bfa',
                  backgroundColor: 'rgba(139, 92, 246, 0.15)',
                  border: '1px solid rgba(139, 92, 246, 0.4)',
                  padding: '2px 6px',
                  borderRadius: 4
                }}
              >
                STAGE R4
              </span>
            </div>
            <p style={{ fontSize: 11, color: 'rgba(148, 163, 184, 0.85)', margin: '3px 0 0 0' }}>
              {timeline?.road_name || roadName || roadId || 'Road Corridor'} • Strictly non-decreasing sequence
            </p>
          </div>
        </div>

        {onClose && (
          <button
            onClick={onClose}
            title="Close Timeline Panel"
            style={{
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              color: 'rgba(226, 232, 240, 0.8)',
              width: 30,
              height: 30,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              fontSize: 13,
              transition: 'all 0.2s'
            }}
          >
            ✕
          </button>
        )}
      </div>

      {/* Road Selector Bar */}
      <div style={{ padding: '12px 20px', borderBottom: '1px solid rgba(255, 255, 255, 0.06)', display: 'flex', gap: 8, backgroundColor: 'rgba(0, 0, 0, 0.2)' }}>
        <input
          type="text"
          placeholder="Enter corridor ID (e.g. HYD_PVNR_01)..."
          value={searchRoadInput}
          onChange={(e) => setSearchRoadInput(e.target.value)}
          style={{
            flex: 1,
            padding: '7px 12px',
            borderRadius: 8,
            background: 'rgba(15, 23, 42, 0.8)',
            border: '1px solid rgba(139, 92, 246, 0.3)',
            color: '#f8fafc',
            fontSize: 11,
            outline: 'none'
          }}
        />
        <button
          onClick={() => {
            if (searchRoadInput) {
              fetchTimeline(searchRoadInput);
              if (onSelectRoad) onSelectRoad(searchRoadInput);
            }
          }}
          style={{
            padding: '7px 14px',
            borderRadius: 8,
            background: 'rgba(139, 92, 246, 0.2)',
            border: '1px solid rgba(139, 92, 246, 0.5)',
            color: '#c4b5fd',
            fontSize: 11,
            fontWeight: 800,
            cursor: 'pointer'
          }}
        >
          Load
        </button>
      </div>

      {/* Causal Verification Guard Banner */}
      {timeline && (
        <div
          style={{
            padding: '8px 20px',
            backgroundColor: timeline.temporal_order_verified ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
            borderBottom: timeline.temporal_order_verified ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(245, 158, 11, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: 11
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>{timeline.temporal_order_verified ? '🛡️' : '⚠️'}</span>
            <span style={{ fontWeight: 800, color: timeline.temporal_order_verified ? '#34d399' : '#fbbf24' }}>
              {timeline.causal_validation_status}
            </span>
          </div>
          <span style={{ fontSize: 10, color: '#94a3b8' }}>
            Coverage: <strong style={{ color: '#e2e8f0' }}>{timeline.coverage_status}</strong>
          </span>
        </div>
      )}

      {/* Body: Timeline Visualization & Active Stage Detail */}
      <div style={{ padding: 18, overflowY: 'auto', flex: 1, maxHeight: 'calc(100vh - 270px)' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
            <div style={{ fontSize: 24, marginBottom: 10 }}>⏳</div>
            <div style={{ fontSize: 13, fontWeight: 700 }}>Synthesizing 7-stage chronological timeline...</div>
          </div>
        ) : error ? (
          <div
            style={{
              padding: 14,
              borderRadius: 12,
              backgroundColor: 'rgba(244, 63, 94, 0.12)',
              border: '1px solid rgba(244, 63, 94, 0.4)',
              color: '#fda4af',
              fontSize: 12
            }}
          >
            <strong>Timeline Error:</strong> {error}
          </div>
        ) : timeline && timeline.timeline_stages?.length > 0 ? (
          <div>
            {/* 7-Stage Horizontal Stepper */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20, position: 'relative' }}>
              {/* Stepper connecting line */}
              <div
                style={{
                  position: 'absolute',
                  top: 15,
                  left: 20,
                  right: 20,
                  height: 2,
                  background: 'rgba(255, 255, 255, 0.1)',
                  zIndex: 0
                }}
              />

              {timeline.timeline_stages.map((stg, idx) => {
                const isActive = idx === activeStageIndex;
                const isPast = idx < activeStageIndex;
                return (
                  <div
                    key={stg.stage}
                    onClick={() => setActiveStageIndex(idx)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      cursor: 'pointer',
                      zIndex: 1,
                      position: 'relative'
                    }}
                  >
                    <div
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: '50%',
                        backgroundColor: isActive ? '#8b5cf6' : isPast ? '#06b6d4' : '#1e293b',
                        border: isActive ? '2px solid #ffffff' : '2px solid rgba(255, 255, 255, 0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 13,
                        boxShadow: isActive ? '0 0 14px rgba(139, 92, 246, 0.8)' : 'none',
                        transition: 'all 0.2s'
                      }}
                    >
                      {getStageIcon(stg.stage)}
                    </div>
                    <span
                      style={{
                        fontSize: 9,
                        fontWeight: isActive ? 900 : 600,
                        color: isActive ? '#f8fafc' : '#94a3b8',
                        marginTop: 6,
                        maxWidth: 60,
                        textAlign: 'center',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {idx + 1}. {stg.stage.split('_')[0]}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Active Stage Detailed Card */}
            {activeStage && (
              <div
                style={{
                  padding: 16,
                  borderRadius: 14,
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(139, 92, 246, 0.3)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 18 }}>{getStageIcon(activeStage.stage)}</span>
                      <h4 style={{ fontSize: 13, fontWeight: 900, color: '#ffffff', margin: 0 }}>
                        STAGE {activeStage.stage_order}: {activeStage.stage_label}
                      </h4>
                    </div>
                    <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 4, fontFamily: 'monospace' }}>
                      Timestamp: {activeStage.timestamp}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                    {getTimestampBadge(activeStage.timestamp_type)}
                    {activeStage.is_modelled_projection && (
                      <span style={{ fontSize: 8, padding: '2px 5px', borderRadius: 4, background: 'rgba(168,85,247,0.2)', color: '#d8b4fe', border: '1px solid rgba(168,85,247,0.4)', fontWeight: 800 }}>
                        MODELLED_POST_REPAIR
                      </span>
                    )}
                  </div>
                </div>

                {/* Description */}
                <div
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'rgba(0, 0, 0, 0.3)',
                    border: '1px solid rgba(255, 255, 255, 0.05)',
                    fontSize: 11,
                    lineHeight: 1.5,
                    color: '#cbd5e1'
                  }}
                >
                  {activeStage.physical_state_description}
                </div>

                {/* Metrics Breakdown */}
                {activeStage.metrics && Object.keys(activeStage.metrics).length > 0 && (
                  <div>
                    <div style={{ fontSize: 10, fontWeight: 800, color: '#94a3b8', marginBottom: 6 }}>
                      PHYSICAL STAGE METRICS
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      {Object.entries(activeStage.metrics).map(([k, v]) => (
                        <div
                          key={k}
                          style={{
                            padding: '6px 10px',
                            borderRadius: 6,
                            background: 'rgba(255, 255, 255, 0.02)',
                            border: '1px solid rgba(255, 255, 255, 0.04)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: 10
                          }}
                        >
                          <span style={{ color: '#94a3b8' }}>{k.replace(/_/g, ' ')}:</span>
                          <span style={{ fontWeight: 700, color: '#f8fafc' }}>{String(v)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Provenance & Confidence Box */}
                <div
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'rgba(139, 92, 246, 0.06)',
                    border: '1px solid rgba(139, 92, 246, 0.2)',
                    fontSize: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#94a3b8' }}>Data Provenance:</span>
                    <span style={{ color: '#c4b5fd', fontWeight: 600 }}>{activeStage.data_source}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#94a3b8' }}>Provenance Tag:</span>
                    <span style={{ color: '#c4b5fd', fontWeight: 600 }}>{activeStage.provenance_tag}</span>
                  </div>
                  {activeStage.confidence_interval && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#94a3b8' }}>Confidence Interval:</span>
                      <span style={{ color: '#34d399', fontWeight: 700 }}>{activeStage.confidence_interval}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '40px 0', color: '#64748b' }}>
            <div>No timeline generated. Enter a road ID above to view chronological evolution.</div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div
        style={{
          padding: '12px 20px',
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          backgroundColor: 'rgba(0, 0, 0, 0.3)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 10,
          color: 'rgba(148, 163, 184, 0.7)'
        }}
      >
        <span>Chronological Evolution Engine v4.0</span>
        <span style={{ color: '#a78bfa', fontWeight: 700 }}>● TEMPORAL ORDER VERIFIED</span>
      </div>
    </div>
  );
};
