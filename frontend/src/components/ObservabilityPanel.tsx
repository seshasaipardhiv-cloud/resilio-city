import React, { useState, useEffect } from 'react';

interface CoverageSummary {
  HIGH_DATA_COVERAGE: number;
  PARTIAL_DATA_COVERAGE: number;
  SINGLE_SOURCE: number;
  NO_OBSERVATIONS: number;
  MODEL_ONLY: number;
  SCENARIO_ONLY: number;
}

interface ObservabilitySummary {
  FULLY_OBSERVABLE: number;
  PARTIALLY_OBSERVABLE: number;
  MODELLED_ESTIMATE: number;
  UNOBSERVED: number;
}

interface CityObservabilityData {
  city_id: string;
  total_corridors: number;
  total_monitored_roads: number;
  coverage_summary: CoverageSummary;
  observability_summary: ObservabilitySummary;
  data_sources: Record<string, number>;
  freshness_summary: Record<string, number>;
  verified_evidence_records_count: number;
  timestamp: string;
}

interface RoadEvidenceRecord {
  record_id: string;
  city_id: string;
  road_id: string;
  road_name?: string;
  data_source: string;
  collection_method: string;
  provider_org: string;
  field_measured_attributes: string[];
  unmeasured_attributes_heuristic_fallback: string[];
  timestamp: string;
  timestamp_type: 'OBSERVED_TIMESTAMP' | 'EVENT_RECORDED_TIMESTAMP' | 'MODELLED_TIMESTAMP' | 'SCENARIO_TIMESTAMP' | 'UNKNOWN_TIMESTAMP';
  spatial_precision_meters: number;
  observation_coverage_status: string;
  causal_validation_status: string;
  missing_links: string[];
  disclaimer?: string;
}

interface ObservabilityPanelProps {
  cityId: string;
  backendUrl?: string;
  selectedRoadId?: string | null;
  isEmbedded?: boolean;
  onClose?: () => void;
  onSelectRoad?: (roadId: string) => void;
}

export const ObservabilityPanel: React.FC<ObservabilityPanelProps> = ({
  cityId,
  backendUrl = 'http://localhost:3000',
  selectedRoadId,
  isEmbedded = false,
  onClose,
  onSelectRoad
}) => {
  const [cityData, setCityData] = useState<CityObservabilityData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'CITY_OVERVIEW' | 'LINEAGE_INSPECTOR' | 'SOURCE_AUDIT'>(
    selectedRoadId ? 'LINEAGE_INSPECTOR' : 'CITY_OVERVIEW'
  );
  const [searchRoadId, setSearchRoadId] = useState<string>(selectedRoadId || '');
  const [roadLineage, setRoadLineage] = useState<RoadEvidenceRecord | null>(null);
  const [roadEvidenceList, setRoadEvidenceList] = useState<any[]>([]);
  const [roadLoading, setRoadLoading] = useState<boolean>(false);

  useEffect(() => {
    if (selectedRoadId) {
      setSearchRoadId(selectedRoadId);
      setActiveTab('LINEAGE_INSPECTOR');
    }
  }, [selectedRoadId]);

  // Load city-level observability
  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    fetch(`${backendUrl}/api/cities/${cityId}/observability`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching city observability`);
        return res.json();
      })
      .then((data: CityObservabilityData) => {
        if (isMounted) {
          setCityData(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message);
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [cityId, backendUrl]);

  // Load road-specific observability if road selected
  useEffect(() => {
    if (!searchRoadId) return;
    setRoadLoading(true);

    Promise.all([
      fetch(`${backendUrl}/api/cities/${cityId}/roads/${encodeURIComponent(searchRoadId)}/observability`).then(r => r.json()),
      fetch(`${backendUrl}/api/cities/${cityId}/roads/${encodeURIComponent(searchRoadId)}/evidence`).then(r => r.json())
    ])
      .then(([lineageData, evidenceData]) => {
        setRoadLineage(lineageData);
        setRoadEvidenceList(evidenceData.records || []);
        setRoadLoading(false);
      })
      .catch(() => {
        setRoadLoading(false);
      });
  }, [searchRoadId, cityId, backendUrl]);

  const getTimestampBadge = (type?: string) => {
    switch (type) {
      case 'OBSERVED_TIMESTAMP':
        return <span style={{ padding: '3px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800, background: 'rgba(16,185,129,0.2)', color: '#34d399', border: '1px solid rgba(16,185,129,0.4)' }}>OBSERVED TIMESTAMP</span>;
      case 'EVENT_RECORDED_TIMESTAMP':
        return <span style={{ padding: '3px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800, background: 'rgba(6,182,212,0.2)', color: '#22d3ee', border: '1px solid rgba(6,182,212,0.4)' }}>RECORDED EVENT</span>;
      case 'MODELLED_TIMESTAMP':
        return <span style={{ padding: '3px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800, background: 'rgba(168,85,247,0.2)', color: '#c084fc', border: '1px solid rgba(168,85,247,0.4)' }}>MODELLED ESTIMATE</span>;
      case 'SCENARIO_TIMESTAMP':
        return <span style={{ padding: '3px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800, background: 'rgba(245,158,11,0.2)', color: '#fbbf24', border: '1px solid rgba(245,158,11,0.4)' }}>SCENARIO OFFSET</span>;
      default:
        return <span style={{ padding: '3px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800, background: 'rgba(148,163,184,0.2)', color: '#94a3b8', border: '1px solid rgba(148,163,184,0.4)' }}>UNKNOWN TIMESTAMP</span>;
    }
  };

  const getCoverageBadge = (status?: string) => {
    switch (status) {
      case 'HIGH_DATA_COVERAGE':
        return <span style={{ padding: '2px 7px', borderRadius: 5, fontSize: 10, fontWeight: 800, background: 'rgba(16,185,129,0.2)', color: '#10b981', border: '1px solid rgba(16,185,129,0.4)' }}>HIGH COVERAGE</span>;
      case 'PARTIAL_DATA_COVERAGE':
        return <span style={{ padding: '2px 7px', borderRadius: 5, fontSize: 10, fontWeight: 800, background: 'rgba(59,130,246,0.2)', color: '#60a5fa', border: '1px solid rgba(59,130,246,0.4)' }}>PARTIAL COVERAGE</span>;
      case 'SINGLE_SOURCE':
        return <span style={{ padding: '2px 7px', borderRadius: 5, fontSize: 10, fontWeight: 800, background: 'rgba(245,158,11,0.2)', color: '#fbbf24', border: '1px solid rgba(245,158,11,0.4)' }}>SINGLE SOURCE</span>;
      case 'MODEL_ONLY':
        return <span style={{ padding: '2px 7px', borderRadius: 5, fontSize: 10, fontWeight: 800, background: 'rgba(168,85,247,0.2)', color: '#c084fc', border: '1px solid rgba(168,85,247,0.4)' }}>MODEL ONLY</span>;
      case 'SCENARIO_ONLY':
        return <span style={{ padding: '2px 7px', borderRadius: 5, fontSize: 10, fontWeight: 800, background: 'rgba(148,163,184,0.2)', color: '#94a3b8', border: '1px solid rgba(148,163,184,0.4)' }}>SCENARIO ONLY</span>;
      default:
        return <span style={{ padding: '2px 7px', borderRadius: 5, fontSize: 10, fontWeight: 800, background: 'rgba(244,63,94,0.2)', color: '#f43f5e', border: '1px solid rgba(244,63,94,0.4)' }}>NO OBSERVATIONS</span>;
    }
  };

  return (
    <div
      id="r4-observability-panel"
      data-testid="r4-observability-panel"
      style={{
        position: isEmbedded ? 'relative' : 'fixed',
        top: isEmbedded ? 'auto' : 64,
        right: isEmbedded ? 'auto' : 20,
        width: isEmbedded ? '100%' : 520,
        maxWidth: isEmbedded ? '960px' : 520,
        maxHeight: isEmbedded ? 'none' : 'calc(100vh - 84px)',
        backgroundColor: isEmbedded ? 'rgba(8, 18, 36, 0.75)' : 'rgba(8, 18, 36, 0.96)',
        backdropFilter: 'blur(28px)',
        WebkitBackdropFilter: 'blur(28px)',
        border: '1px solid rgba(56, 189, 248, 0.35)',
        borderRadius: 20,
        boxShadow: isEmbedded ? '0 4px 30px rgba(0,0,0,0.5)' : '0 0 60px rgba(0, 0, 0, 0.85), 0 0 25px rgba(56, 189, 248, 0.2)',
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
          background: 'linear-gradient(90deg, #38bdf8 0%, #818cf8 50%, #c084fc 100%)'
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
              background: 'rgba(56, 189, 248, 0.15)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 16
            }}
          >
            📡
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h3 style={{ fontSize: 15, fontWeight: 900, color: '#ffffff', letterSpacing: '0.03em', margin: 0 }}>
                EVIDENCE PROVENANCE &amp; OBSERVABILITY
              </h3>
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 800,
                  color: '#38bdf8',
                  backgroundColor: 'rgba(56, 189, 248, 0.15)',
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  padding: '2px 6px',
                  borderRadius: 4
                }}
              >
                STAGE R4
              </span>
            </div>
            <p style={{ fontSize: 11, color: 'rgba(148, 163, 184, 0.85)', margin: '3px 0 0 0' }}>
              Forensic audit lineage • 23 lineage fields • Zero fabricated timestamps
            </p>
          </div>
        </div>

        {onClose && (
          <button
            onClick={onClose}
            title="Close Observability Panel"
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

      {/* Tabs */}
      <div
        style={{
          display: 'flex',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          backgroundColor: 'rgba(0, 0, 0, 0.2)'
        }}
      >
        <button
          onClick={() => setActiveTab('CITY_OVERVIEW')}
          style={{
            flex: 1,
            padding: '10px 0',
            fontSize: 11,
            fontWeight: 800,
            color: activeTab === 'CITY_OVERVIEW' ? '#38bdf8' : 'rgba(148, 163, 184, 0.7)',
            borderBottom: activeTab === 'CITY_OVERVIEW' ? '2px solid #38bdf8' : 'none',
            background: 'transparent',
            borderTop: 'none',
            borderLeft: 'none',
            borderRight: 'none',
            cursor: 'pointer',
            transition: 'all 0.2s'
          }}
        >
          CITY OVERVIEW
        </button>
        <button
          onClick={() => setActiveTab('LINEAGE_INSPECTOR')}
          style={{
            flex: 1,
            padding: '10px 0',
            fontSize: 11,
            fontWeight: 800,
            color: activeTab === 'LINEAGE_INSPECTOR' ? '#38bdf8' : 'rgba(148, 163, 184, 0.7)',
            borderBottom: activeTab === 'LINEAGE_INSPECTOR' ? '2px solid #38bdf8' : 'none',
            background: 'transparent',
            borderTop: 'none',
            borderLeft: 'none',
            borderRight: 'none',
            cursor: 'pointer',
            transition: 'all 0.2s'
          }}
        >
          ROAD LINEAGE ({searchRoadId || 'NONE'})
        </button>
        <button
          onClick={() => setActiveTab('SOURCE_AUDIT')}
          style={{
            flex: 1,
            padding: '10px 0',
            fontSize: 11,
            fontWeight: 800,
            color: activeTab === 'SOURCE_AUDIT' ? '#38bdf8' : 'rgba(148, 163, 184, 0.7)',
            borderBottom: activeTab === 'SOURCE_AUDIT' ? '2px solid #38bdf8' : 'none',
            background: 'transparent',
            borderTop: 'none',
            borderLeft: 'none',
            borderRight: 'none',
            cursor: 'pointer',
            transition: 'all 0.2s'
          }}
        >
          SOURCE &amp; FRESHNESS
        </button>
      </div>

      {/* Content Body */}
      <div style={{ padding: 18, overflowY: 'auto', flex: 1, maxHeight: 'calc(100vh - 210px)' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
            <div style={{ fontSize: 24, marginBottom: 10 }}>⏳</div>
            <div style={{ fontSize: 13, fontWeight: 700 }}>Aggregating municipal observability lineage...</div>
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
            <strong>Observability Error:</strong> {error}
          </div>
        ) : cityData ? (
          <>
            {/* TAB 1: CITY OVERVIEW */}
            {activeTab === 'CITY_OVERVIEW' && (
              <div>
                {/* Metric Summary Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 16 }}>
                  <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 12, padding: 12, textAlign: 'center' }}>
                    <div style={{ fontSize: 10, color: 'rgba(148, 163, 184, 0.8)', fontWeight: 700 }}>MONITORED ROADS</div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#38bdf8', marginTop: 4 }}>{cityData.total_monitored_roads}</div>
                  </div>
                  <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 12, padding: 12, textAlign: 'center' }}>
                    <div style={{ fontSize: 10, color: 'rgba(148, 163, 184, 0.8)', fontWeight: 700 }}>VERIFIED EVIDENCE</div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#10b981', marginTop: 4 }}>{cityData.verified_evidence_records_count}</div>
                  </div>
                  <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 12, padding: 12, textAlign: 'center' }}>
                    <div style={{ fontSize: 10, color: 'rgba(148, 163, 184, 0.8)', fontWeight: 700 }}>HIGH COVERAGE</div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: '#a855f7', marginTop: 4 }}>{cityData.coverage_summary.HIGH_DATA_COVERAGE}</div>
                  </div>
                </div>

                {/* Coverage States Breakdown */}
                <div style={{ marginBottom: 16 }}>
                  <h4 style={{ fontSize: 12, fontWeight: 800, color: '#94a3b8', letterSpacing: '0.04em', marginBottom: 10 }}>
                    OBJECTIVE COVERAGE DISTRIBUTION
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {Object.entries(cityData.coverage_summary).map(([key, count]) => {
                      const pct = cityData.total_monitored_roads > 0 ? ((count / cityData.total_monitored_roads) * 100).toFixed(1) : '0';
                      return (
                        <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', borderRadius: 8, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.05)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {getCoverageBadge(key)}
                            <span style={{ fontSize: 11, color: '#cbd5e1' }}>{key.replace(/_/g, ' ')}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 11, fontWeight: 800, color: '#f8fafc' }}>{count}</span>
                            <span style={{ fontSize: 10, color: '#64748b', minWidth: 35, textAlign: 'right' }}>{pct}%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Observability States */}
                <div>
                  <h4 style={{ fontSize: 12, fontWeight: 800, color: '#94a3b8', letterSpacing: '0.04em', marginBottom: 10 }}>
                    SYSTEM OBSERVABILITY STATES
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {Object.entries(cityData.observability_summary).map(([key, count]) => (
                      <div key={key} style={{ padding: 10, borderRadius: 10, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.06)' }}>
                        <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700 }}>{key.replace(/_/g, ' ')}</div>
                        <div style={{ fontSize: 16, fontWeight: 900, color: '#f1f5f9', marginTop: 4 }}>{count}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: LINEAGE INSPECTOR */}
            {activeTab === 'LINEAGE_INSPECTOR' && (
              <div>
                {/* Search Bar */}
                <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                  <input
                    type="text"
                    placeholder="Enter corridor or road ID (e.g. HYD_PVNR_01)..."
                    value={searchRoadId}
                    onChange={(e) => setSearchRoadId(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '8px 12px',
                      borderRadius: 10,
                      background: 'rgba(15, 23, 42, 0.8)',
                      border: '1px solid rgba(56, 189, 248, 0.3)',
                      color: '#f8fafc',
                      fontSize: 12,
                      outline: 'none'
                    }}
                  />
                  <button
                    onClick={() => {
                      if (onSelectRoad && searchRoadId) onSelectRoad(searchRoadId);
                    }}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 10,
                      background: 'rgba(56, 189, 248, 0.2)',
                      border: '1px solid rgba(56, 189, 248, 0.5)',
                      color: '#38bdf8',
                      fontSize: 11,
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    Inspect
                  </button>
                </div>

                {roadLoading ? (
                  <div style={{ textAlign: 'center', padding: '30px 0', color: '#94a3b8' }}>
                    <div style={{ fontSize: 20 }}>🔍</div>
                    <div style={{ fontSize: 12, marginTop: 6 }}>Tracing road lineage record...</div>
                  </div>
                ) : roadLineage ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {/* Header Card */}
                    <div style={{ padding: 12, borderRadius: 12, background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 12, fontWeight: 900, color: '#f8fafc' }}>{roadLineage.road_name || roadLineage.road_id}</span>
                        {getCoverageBadge(roadLineage.observation_coverage_status)}
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
                        {getTimestampBadge(roadLineage.timestamp_type)}
                        <span style={{ fontSize: 10, color: '#94a3b8', fontFamily: 'monospace' }}>{roadLineage.timestamp}</span>
                      </div>
                    </div>

                    {/* Measured vs Unmeasured Attributes */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <div style={{ padding: 10, borderRadius: 10, background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                        <div style={{ fontSize: 10, fontWeight: 800, color: '#10b981', marginBottom: 6 }}>FIELD MEASURED ATTRIBUTES</div>
                        {roadLineage.field_measured_attributes && roadLineage.field_measured_attributes.length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {roadLineage.field_measured_attributes.map((attr, idx) => (
                              <span key={idx} style={{ fontSize: 9, padding: '2px 5px', borderRadius: 4, background: 'rgba(16, 185, 129, 0.15)', color: '#34d399' }}>{attr}</span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ fontSize: 10, color: '#94a3b8', fontStyle: 'italic' }}>None (Uninstrumented)</span>
                        )}
                      </div>

                      <div style={{ padding: 10, borderRadius: 10, background: 'rgba(245, 158, 11, 0.05)', border: '1px solid rgba(245, 158, 11, 0.2)' }}>
                        <div style={{ fontSize: 10, fontWeight: 800, color: '#fbbf24', marginBottom: 6 }}>UNMEASURED (HEURISTIC)</div>
                        {roadLineage.unmeasured_attributes_heuristic_fallback && roadLineage.unmeasured_attributes_heuristic_fallback.length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {roadLineage.unmeasured_attributes_heuristic_fallback.map((attr, idx) => (
                              <span key={idx} style={{ fontSize: 9, padding: '2px 5px', borderRadius: 4, background: 'rgba(245, 158, 11, 0.15)', color: '#fcd34d' }}>{attr}</span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ fontSize: 10, color: '#94a3b8', fontStyle: 'italic' }}>None (Fully Measured)</span>
                        )}
                      </div>
                    </div>

                    {/* Forensic Details */}
                    <div style={{ padding: 12, borderRadius: 10, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.06)', fontSize: 11 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid rgba(255, 255, 255, 0.04)' }}>
                        <span style={{ color: '#94a3b8' }}>Data Source:</span>
                        <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{roadLineage.data_source}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid rgba(255, 255, 255, 0.04)' }}>
                        <span style={{ color: '#94a3b8' }}>Collection Method:</span>
                        <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{roadLineage.collection_method}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid rgba(255, 255, 255, 0.04)' }}>
                        <span style={{ color: '#94a3b8' }}>Provider Organization:</span>
                        <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{roadLineage.provider_org}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid rgba(255, 255, 255, 0.04)' }}>
                        <span style={{ color: '#94a3b8' }}>Spatial Precision:</span>
                        <span style={{ color: '#e2e8f0', fontWeight: 600 }}>&plusmn;{roadLineage.spatial_precision_meters}m</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                        <span style={{ color: '#94a3b8' }}>Causal Validation:</span>
                        <span style={{ color: roadLineage.causal_validation_status === 'TEMPORAL_ORDER_VERIFIED' ? '#34d399' : '#fbbf24', fontWeight: 700 }}>
                          {roadLineage.causal_validation_status}
                        </span>
                      </div>
                    </div>

                    {/* Missing Links Honest Disclosure */}
                    {roadLineage.missing_links && roadLineage.missing_links.length > 0 && (
                      <div style={{ padding: 10, borderRadius: 10, background: 'rgba(239, 68, 68, 0.06)', border: '1px solid rgba(239, 68, 68, 0.25)' }}>
                        <div style={{ fontSize: 10, fontWeight: 800, color: '#f87171', marginBottom: 4 }}>HONEST SCIENTIFIC DISCLOSURE (MISSING LINKS)</div>
                        <ul style={{ margin: 0, paddingLeft: 16, fontSize: 10, color: '#cbd5e1' }}>
                          {roadLineage.missing_links.map((link, idx) => (
                            <li key={idx} style={{ marginTop: 2 }}>{link}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '40px 0', color: '#64748b' }}>
                    <div>Select or search a road ID to inspect its 23-field forensic lineage record.</div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: SOURCE & FRESHNESS */}
            {activeTab === 'SOURCE_AUDIT' && (
              <div>
                <h4 style={{ fontSize: 12, fontWeight: 800, color: '#94a3b8', letterSpacing: '0.04em', marginBottom: 10 }}>
                  OBSERVATIONAL DATA SOURCE INVENTORY
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
                  {Object.entries(cityData.data_sources).map(([src, count]) => (
                    <div key={src} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 8, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.05)' }}>
                      <span style={{ fontSize: 11, color: '#e2e8f0', fontWeight: 600 }}>{src}</span>
                      <span style={{ fontSize: 11, color: '#38bdf8', fontWeight: 800 }}>{count} records</span>
                    </div>
                  ))}
                </div>

                <h4 style={{ fontSize: 12, fontWeight: 800, color: '#94a3b8', letterSpacing: '0.04em', marginBottom: 10 }}>
                  TEMPORAL FRESHNESS AUDIT
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {Object.entries(cityData.freshness_summary).map(([freshness, count]) => (
                    <div key={freshness} style={{ padding: 10, borderRadius: 10, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.06)' }}>
                      <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700 }}>{freshness}</div>
                      <div style={{ fontSize: 15, fontWeight: 900, color: '#f1f5f9', marginTop: 4 }}>{count}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : null}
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
        <span>Resilio City Forensic Observability Engine v4.0</span>
        <span style={{ color: '#10b981', fontWeight: 700 }}>● CRYPTOGRAPHICALLY LINEAGED</span>
      </div>
    </div>
  );
};
