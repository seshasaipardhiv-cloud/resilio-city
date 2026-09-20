import React, { useState, useEffect } from 'react';
import type {
  MunicipalDataSource,
  NetworkValidationReadiness,
  EvidenceCoverageBreakdown,
  IngestionResult,
  MunicipalObservation
} from '../types/municipal_data_types';
import { DataIngestionForensicPanel } from './DataIngestionForensicPanel';

interface MunicipalDataSourcesPanelProps {
  onClose?: () => void;
  apiBaseUrl?: string;
}

export const MunicipalDataSourcesPanel: React.FC<MunicipalDataSourcesPanelProps> = ({
  onClose,
  apiBaseUrl = ''
}) => {
  const [activeTab, setActiveTab] = useState<'INVENTORY' | 'NETWORK_READINESS' | 'COVERAGE' | 'VALIDATOR'>('INVENTORY');
  const [sources, setSources] = useState<MunicipalDataSource[]>([]);
  const [networkReadiness, setNetworkReadiness] = useState<NetworkValidationReadiness | null>(null);
  const [coverageBreakdown, setCoverageBreakdown] = useState<EvidenceCoverageBreakdown[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Probe feedback state
  const [probingSourceId, setProbingSourceId] = useState<string | null>(null);
  const [probeResult, setProbeResult] = useState<{ sourceId: string; status: string; message: string; success: boolean } | null>(null);

  // Pre-flight validator state
  const [valSourceId, setValSourceId] = useState<string>('SRC_IMD_AWS_RAIN');
  const [valVariable, setValVariable] = useState<string>('ACCUMULATED_RAINFALL_24H');
  const [valRawValue, setValRawValue] = useState<string>('85.0');
  const [valRawUnit, setValRawUnit] = useState<string>('mm');
  const [valLat, setValLat] = useState<string>('17.4399');
  const [valLon, setValLon] = useState<string>('78.3822');
  const [valCityId, setValCityId] = useState<string>('techno_hyderabad');
  const [valTimestamp, setValTimestamp] = useState<string>(new Date().toISOString());

  const [validationResult, setValidationResult] = useState<IngestionResult | null>(null);
  const [validating, setValidating] = useState<boolean>(false);
  const [selectedForensicObs, setSelectedForensicObs] = useState<MunicipalObservation | null>(null);

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    setLoading(true);
    setError(null);
    try {
      // Fetch sources
      const sourcesRes = await fetch(`${apiBaseUrl}/api/data-sources`);
      if (sourcesRes.ok) {
        const data = await sourcesRes.json();
        setSources(data.sources || []);
      }

      // Fetch network readiness
      const netRes = await fetch(`${apiBaseUrl}/api/network-readiness`);
      if (netRes.ok) {
        const netData = await netRes.json();
        setNetworkReadiness(netData.readiness || null);
      }

      // Fetch coverage breakdown
      const covRes = await fetch(`${apiBaseUrl}/api/evidence/coverage`);
      if (covRes.ok) {
        const covData = await covRes.json();
        setCoverageBreakdown(covData.coverage || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to communicate with municipal data registry API.');
    } finally {
      setLoading(false);
    }
  };

  const handleProbeSource = async (sourceId: string) => {
    setProbingSourceId(sourceId);
    setProbeResult(null);
    try {
      const res = await fetch(`${apiBaseUrl}/api/data-sources/${sourceId}/fetch`, {
        method: 'POST'
      });
      const data = await res.json();
      setProbeResult({
        sourceId,
        status: data.status || (data.success ? 'CONNECTED' : 'FAILED'),
        message: data.error || (data.success ? `Connected! ${data.records_count ?? 0} authentic records available.` : 'Refusal verified.'),
        success: data.success
      });
    } catch (err: any) {
      setProbeResult({
        sourceId,
        status: 'FETCH_ERROR',
        message: err.message || 'Network error executing external source probe.',
        success: false
      });
    } finally {
      setProbingSourceId(null);
    }
  };

  const handleRunValidation = async (persist: boolean) => {
    setValidating(true);
    setValidationResult(null);
    setSelectedForensicObs(null);

    const recordPayload = [{
      variable: valVariable,
      raw_value: isNaN(Number(valRawValue)) ? valRawValue : Number(valRawValue),
      raw_unit: valRawUnit,
      latitude: parseFloat(valLat) || 0,
      longitude: parseFloat(valLon) || 0,
      timestamp: valTimestamp,
      city_id: valCityId
    }];

    const endpoint = persist ? '/api/data-ingestion/ingest' : '/api/data-ingestion/validate';

    try {
      const res = await fetch(`${apiBaseUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_id: valSourceId,
          records: recordPayload
        })
      });
      const data = await res.json();
      if (data.result) {
        setValidationResult(data.result);
        if (data.result.observations && data.result.observations.length > 0) {
          setSelectedForensicObs(data.result.observations[0]);
        }
        // If persisted, refresh coverage and sources
        if (persist) {
          fetchInitialData();
        }
      } else {
        setError(data.message || 'Ingestion failed');
      }
    } catch (err: any) {
      setError(err.message || 'Error communicating with ingestion endpoint');
    } finally {
      setValidating(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'AVAILABLE':
        return <span style={{ background: 'rgba(16,185,129,0.2)', color: '#10b981', border: '1px solid rgba(16,185,129,0.5)', padding: '3px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800 }}>AVAILABLE</span>;
      case 'REQUIRES_CREDENTIALS':
        return <span style={{ background: 'rgba(245,158,11,0.2)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.5)', padding: '3px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800 }}>REQUIRES CREDENTIALS</span>;
      case 'REQUIRES_MUNICIPAL_ACCESS':
        return <span style={{ background: 'rgba(168,85,247,0.2)', color: '#c084fc', border: '1px solid rgba(168,85,247,0.5)', padding: '3px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800 }}>MUNICIPAL INTRANET</span>;
      case 'REFERENCE_ONLY':
        return <span style={{ background: 'rgba(56,189,248,0.2)', color: '#38bdf8', border: '1px solid rgba(56,189,248,0.5)', padding: '3px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800 }}>REFERENCE BENCHMARK</span>;
      case 'UNAVAILABLE':
      default:
        return <span style={{ background: 'rgba(239,68,68,0.2)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.5)', padding: '3px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800 }}>UNAVAILABLE</span>;
    }
  };

  const getFreshnessBadge = (freshness?: string) => {
    switch (freshness) {
      case 'CURRENT':
        return <span style={{ color: '#10b981', fontSize: 11, fontWeight: 700 }}>🟢 CURRENT</span>;
      case 'AGING':
        return <span style={{ color: '#f59e0b', fontSize: 11, fontWeight: 700 }}>🟡 AGING</span>;
      case 'STALE':
        return <span style={{ color: '#ef4444', fontSize: 11, fontWeight: 700 }}>🔴 STALE</span>;
      case 'UNKNOWN':
      default:
        return <span style={{ color: '#94a3b8', fontSize: 11, fontWeight: 700 }}>⚪ UNKNOWN</span>;
    }
  };

  return (
    <div
      id="municipal-data-sources-panel"
      data-testid="municipal-data-sources-panel"
      style={{
        position: 'fixed',
        top: '60px',
        right: '20px',
        bottom: '20px',
        width: '920px',
        maxWidth: 'calc(100vw - 40px)',
        background: 'rgba(10, 18, 32, 0.96)',
        backdropFilter: 'blur(20px)',
        border: '1px solid rgba(56, 189, 248, 0.35)',
        borderRadius: 20,
        padding: '24px',
        color: '#e2e8f0',
        fontFamily: 'Inter, system-ui, sans-serif',
        boxShadow: '0 25px 60px rgba(0, 0, 0, 0.7), 0 0 30px rgba(56, 189, 248, 0.2)',
        zIndex: 1500,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}
    >
      {/* Panel Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18, flexShrink: 0 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <span style={{ fontSize: 24 }}>📡</span>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900, color: '#38bdf8', letterSpacing: '-0.02em' }}>
              Municipal Data Integration & Live Evidence Ingestion
            </h2>
            <span style={{ fontSize: 10, background: 'rgba(56, 189, 248, 0.2)', border: '1px solid rgba(56, 189, 248, 0.4)', color: '#38bdf8', padding: '2px 8px', borderRadius: 10, fontWeight: 800 }}>
              STAGE R12
            </span>
          </div>
          <p style={{ margin: 0, fontSize: 12, color: '#94a3b8' }}>
            Production-grade ingestion pipeline: authentic municipal sensors, two-layer evidence registry, multi-gate QC, zero synthetic telemetry.
          </p>
        </div>

        {onClose && (
          <button
            id="btn-close-municipal-panel"
            data-testid="btn-close-municipal-panel"
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              color: '#e2e8f0',
              borderRadius: 10,
              padding: '6px 12px',
              fontSize: 14,
              fontWeight: 800,
              cursor: 'pointer',
              transition: 'all 0.15s'
            }}
          >
            ✕
          </button>
        )}
      </div>

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: 12, marginBottom: 18, flexShrink: 0 }}>
        <button
          id="tab-sources-inventory"
          data-testid="tab-sources-inventory"
          onClick={() => setActiveTab('INVENTORY')}
          style={{
            background: activeTab === 'INVENTORY' ? 'linear-gradient(135deg, rgba(56,189,248,0.3) 0%, rgba(59,130,246,0.2) 100%)' : 'rgba(255,255,255,0.05)',
            border: activeTab === 'INVENTORY' ? '1px solid rgba(56,189,248,0.7)' : '1px solid rgba(255,255,255,0.1)',
            color: activeTab === 'INVENTORY' ? '#38bdf8' : '#94a3b8',
            padding: '8px 16px', borderRadius: 10, cursor: 'pointer',
            fontSize: 12, fontWeight: 800, transition: 'all 0.2s'
          }}
        >
          🏛️ Sources Inventory ({sources.length})
        </button>

        <button
          id="tab-network-readiness"
          data-testid="tab-network-readiness"
          onClick={() => setActiveTab('NETWORK_READINESS')}
          style={{
            background: activeTab === 'NETWORK_READINESS' ? 'linear-gradient(135deg, rgba(239,68,68,0.3) 0%, rgba(185,28,28,0.2) 100%)' : 'rgba(255,255,255,0.05)',
            border: activeTab === 'NETWORK_READINESS' ? '1px solid rgba(239,68,68,0.7)' : '1px solid rgba(255,255,255,0.1)',
            color: activeTab === 'NETWORK_READINESS' ? '#fca5a5' : '#94a3b8',
            padding: '8px 16px', borderRadius: 10, cursor: 'pointer',
            fontSize: 12, fontWeight: 800, transition: 'all 0.2s'
          }}
        >
          🚦 Network Readiness (0 Sensors)
        </button>

        <button
          id="tab-evidence-coverage"
          data-testid="tab-evidence-coverage"
          onClick={() => setActiveTab('COVERAGE')}
          style={{
            background: activeTab === 'COVERAGE' ? 'linear-gradient(135deg, rgba(16,185,129,0.3) 0%, rgba(5,150,105,0.2) 100%)' : 'rgba(255,255,255,0.05)',
            border: activeTab === 'COVERAGE' ? '1px solid rgba(16,185,129,0.7)' : '1px solid rgba(255,255,255,0.1)',
            color: activeTab === 'COVERAGE' ? '#34d399' : '#94a3b8',
            padding: '8px 16px', borderRadius: 10, cursor: 'pointer',
            fontSize: 12, fontWeight: 800, transition: 'all 0.2s'
          }}
        >
          📊 Evidence Coverage ({coverageBreakdown.length} Cities)
        </button>

        <button
          id="tab-preflight-validator"
          data-testid="tab-preflight-validator"
          onClick={() => setActiveTab('VALIDATOR')}
          style={{
            background: activeTab === 'VALIDATOR' ? 'linear-gradient(135deg, rgba(168,85,247,0.3) 0%, rgba(124,58,237,0.2) 100%)' : 'rgba(255,255,255,0.05)',
            border: activeTab === 'VALIDATOR' ? '1px solid rgba(168,85,247,0.7)' : '1px solid rgba(255,255,255,0.1)',
            color: activeTab === 'VALIDATOR' ? '#c084fc' : '#94a3b8',
            padding: '8px 16px', borderRadius: 10, cursor: 'pointer',
            fontSize: 12, fontWeight: 800, transition: 'all 0.2s'
          }}
        >
          🔬 Pre-Flight Validator & Ingestion
        </button>
      </div>

      {/* Main Content Area */}
      <div style={{ flex: 1, overflowY: 'auto', paddingRight: 6 }}>
        {loading && (
          <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
            <span style={{ fontSize: 24, display: 'inline-block', animation: 'spin 1s linear infinite' }}>⚙️</span>
            <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600 }}>Connecting to Municipal Data Registry...</div>
          </div>
        )}

        {error && (
          <div style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.4)', borderRadius: 12, padding: '12px 16px', color: '#fca5a5', marginBottom: 16, fontSize: 12 }}>
            ⚠️ {error}
          </div>
        )}

        {/* ── TAB 1: SOURCES INVENTORY ── */}
        {!loading && activeTab === 'INVENTORY' && (
          <div>
            {probeResult && (
              <div style={{
                background: probeResult.success ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
                border: `1px solid ${probeResult.success ? '#10b981' : '#f59e0b'}60`,
                borderRadius: 12, padding: '12px 16px', marginBottom: 16, fontSize: 12, color: probeResult.success ? '#34d399' : '#fbbf24'
              }}>
                <div style={{ fontWeight: 800 }}>External Probe Response [{probeResult.sourceId}] → {probeResult.status}</div>
                <div style={{ marginTop: 4 }}>{probeResult.message}</div>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 12 }}>
              {sources.map(src => (
                <div
                  key={src.source_id}
                  id={`card-source-${src.source_id}`}
                  data-testid={`card-source-${src.source_id}`}
                  style={{
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: 14,
                    padding: '14px 18px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 16 }}>
                        {src.source_type === 'RAIN_GAUGE' ? '🌧️' :
                         src.source_type === 'WATER_LEVEL' ? '🌊' :
                         src.source_type === 'TRAFFIC_SPEED' || src.source_type === 'TRAFFIC_VOLUME' ? '🚦' :
                         src.source_type === 'PUMP_STATUS' ? '⚙️' :
                         src.source_type === 'CITIZEN_OBSERVATION' ? '👥' :
                         src.source_type === 'GIS_ASSET' ? '🏛️' : '📡'}
                      </span>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc' }}>
                          {src.name}
                        </div>
                        <div style={{ fontSize: 11, color: '#94a3b8' }}>
                          <code style={{ color: '#38bdf8' }}>{src.source_id}</code> · Provider: <strong>{src.provider}</strong>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {getStatusBadge(src.status)}
                      {getFreshnessBadge(src.freshness)}
                    </div>
                  </div>

                  <div style={{ fontSize: 11, color: '#cbd5e1', display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                    <div>Update Freq: <strong>{src.update_frequency_seconds}s</strong></div>
                    <div>Auth: <code style={{ color: '#38bdf8' }}>{src.auth_type}</code></div>
                    <div>License: <span>{src.license}</span></div>
                    <div>Historical Obs: <strong>{src.reliability_metadata.historical_observations_count}</strong></div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                    {src.supported_variables.map((v, i) => (
                      <span key={i} style={{ fontSize: 10, padding: '2px 7px', borderRadius: 6, background: 'rgba(56,189,248,0.1)', color: '#7dd3fc', border: '1px solid rgba(56,189,248,0.2)' }}>
                        {v}
                      </span>
                    ))}
                  </div>

                  {src.failure_reason && (
                    <div style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 8, padding: '8px 12px', fontSize: 11, color: '#fbbf24' }}>
                      🔒 {src.failure_reason}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
                    <button
                      onClick={() => handleProbeSource(src.source_id)}
                      disabled={probingSourceId === src.source_id}
                      style={{
                        background: 'rgba(56,189,248,0.15)',
                        border: '1px solid rgba(56,189,248,0.4)',
                        color: '#38bdf8',
                        padding: '4px 12px',
                        borderRadius: 8,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      {probingSourceId === src.source_id ? 'Probing...' : '📡 Probe External Connector'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── TAB 2: NETWORK VALIDATION READINESS ── */}
        {!loading && activeTab === 'NETWORK_READINESS' && (
          <div>
            <div style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.4)', borderRadius: 14, padding: '16px 20px', marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <span style={{ fontSize: 22 }}>🛑</span>
                <div>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 900, color: '#fca5a5' }}>
                    Continuous Network Telemetry: INSUFFICIENT_OBSERVATIONAL_DATA
                  </h3>
                  <div style={{ fontSize: 11, color: '#cbd5e1' }}>
                    Available continuous network observations: <strong style={{ color: '#f87171' }}>0</strong>
                  </div>
                </div>
              </div>
              <p style={{ margin: 0, fontSize: 12, color: '#cbd5e1', lineHeight: 1.5 }}>
                {networkReadiness?.governance_notice ||
                  'Zero Synthetic Telemetry Constraint: Resilio City strictly guarantees that absent loop detectors or ITS speed telemetry are NOT fabricated. Synthetic traffic counts, speed approximations, or converting missing telemetry into zeros are prohibited by scientific validation standards.'}
              </p>
            </div>

            <h4 style={{ margin: '0 0 12px 0', fontSize: 13, fontWeight: 800, color: '#f8fafc' }}>
              Required Continuous Network Telemetry Variables
            </h4>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10 }}>
              {networkReadiness && Object.entries(networkReadiness.variables).map(([key, v]) => (
                <div
                  key={key}
                  style={{
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: 12,
                    padding: '12px 16px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#f8fafc' }}>
                      {v.name}
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                      {v.description}
                    </div>
                    <div style={{ fontSize: 10, color: '#64748b', marginTop: 4 }}>
                      Required Unit: <code style={{ color: '#38bdf8' }}>{v.required_unit}</code> · Candidate Sources: {v.candidate_sources.join(', ')}
                    </div>
                  </div>

                  <span style={{ background: 'rgba(239,68,68,0.2)', border: '1px solid rgba(239,68,68,0.5)', color: '#ef4444', padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 800 }}>
                    {v.availability}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── TAB 3: EVIDENCE COVERAGE BREAKDOWN ── */}
        {!loading && activeTab === 'COVERAGE' && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 12 }}>
              {coverageBreakdown.map(cov => (
                <div
                  key={cov.city_id}
                  style={{
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: 14,
                    padding: '14px 18px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc' }}>
                        {cov.city_name}
                      </div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>
                        City ID: <code style={{ color: '#38bdf8' }}>{cov.city_id}</code>
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 16, fontWeight: 900, color: '#10b981' }}>
                        {cov.total_observations}
                      </div>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>Total Observations</div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 10, fontSize: 11, color: '#cbd5e1', marginBottom: 8 }}>
                    <div>Valid: <strong style={{ color: '#10b981' }}>{cov.observations_by_quality.VALID}</strong></div>
                    <div>Suspect: <strong style={{ color: '#f59e0b' }}>{cov.observations_by_quality.SUSPECT}</strong></div>
                    <div>Duplicate: <strong style={{ color: '#a855f7' }}>{cov.observations_by_quality.DUPLICATE}</strong></div>
                    <div>Out of Range: <strong style={{ color: '#ef4444' }}>{cov.observations_by_quality.OUT_OF_RANGE}</strong></div>
                    <div>Unmapped: <strong style={{ color: '#ec4899' }}>{cov.observations_by_quality.UNMAPPED}</strong></div>
                  </div>

                  {cov.active_sources.length > 0 && (
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>
                      Active Sources: {cov.active_sources.map((s, i) => (
                        <span key={i} style={{ color: '#38bdf8', fontWeight: 600, marginRight: 8 }}>{s}</span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── TAB 4: PRE-FLIGHT VALIDATOR & INGESTION ── */}
        {!loading && activeTab === 'VALIDATOR' && (
          <div>
            <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: '16px', marginBottom: 16 }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: 13, fontWeight: 800, color: '#f8fafc' }}>
                Municipal Observation Candidate Form
              </h4>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 12 }}>
                <div>
                  <label style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700, display: 'block', marginBottom: 4 }}>SOURCE ID</label>
                  <select
                    id="input-val-source"
                    value={valSourceId}
                    onChange={e => setValSourceId(e.target.value)}
                    style={{ width: '100%', background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff', padding: '6px 10px', borderRadius: 8, fontSize: 12 }}
                  >
                    {sources.map(s => <option key={s.source_id} value={s.source_id}>{s.source_id}</option>)}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700, display: 'block', marginBottom: 4 }}>VARIABLE</label>
                  <input
                    id="input-val-variable"
                    type="text"
                    value={valVariable}
                    onChange={e => setValVariable(e.target.value)}
                    style={{ width: '100%', background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff', padding: '6px 10px', borderRadius: 8, fontSize: 12 }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700, display: 'block', marginBottom: 4 }}>MUNICIPALITY (CITY)</label>
                  <select
                    id="input-val-city"
                    value={valCityId}
                    onChange={e => setValCityId(e.target.value)}
                    style={{ width: '100%', background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff', padding: '6px 10px', borderRadius: 8, fontSize: 12 }}
                  >
                    <option value="techno_hyderabad">techno_hyderabad</option>
                    <option value="mumbai">mumbai</option>
                    <option value="chennai">chennai</option>
                    <option value="bengaluru">bengaluru</option>
                    <option value="delhi">delhi</option>
                    <option value="puri_bhubaneswar">puri_bhubaneswar</option>
                    <option value="himachal_mandi">himachal_mandi</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 14 }}>
                <div>
                  <label style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700, display: 'block', marginBottom: 4 }}>RAW VALUE</label>
                  <input
                    id="input-val-value"
                    type="text"
                    value={valRawValue}
                    onChange={e => setValRawValue(e.target.value)}
                    style={{ width: '100%', background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff', padding: '6px 10px', borderRadius: 8, fontSize: 12 }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700, display: 'block', marginBottom: 4 }}>RAW UNIT</label>
                  <input
                    id="input-val-unit"
                    type="text"
                    value={valRawUnit}
                    onChange={e => setValRawUnit(e.target.value)}
                    style={{ width: '100%', background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff', padding: '6px 10px', borderRadius: 8, fontSize: 12 }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700, display: 'block', marginBottom: 4 }}>LATITUDE</label>
                  <input
                    id="input-val-lat"
                    type="text"
                    value={valLat}
                    onChange={e => setValLat(e.target.value)}
                    style={{ width: '100%', background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff', padding: '6px 10px', borderRadius: 8, fontSize: 12 }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700, display: 'block', marginBottom: 4 }}>LONGITUDE</label>
                  <input
                    id="input-val-lon"
                    type="text"
                    value={valLon}
                    onChange={e => setValLon(e.target.value)}
                    style={{ width: '100%', background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff', padding: '6px 10px', borderRadius: 8, fontSize: 12 }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  id="btn-run-preflight-validate"
                  data-testid="btn-run-preflight-validate"
                  onClick={() => handleRunValidation(false)}
                  disabled={validating}
                  style={{
                    background: 'linear-gradient(135deg, rgba(168,85,247,0.3) 0%, rgba(124,58,237,0.2) 100%)',
                    border: '1px solid rgba(168,85,247,0.7)',
                    color: '#c084fc',
                    padding: '8px 18px',
                    borderRadius: 10,
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  {validating ? 'Evaluating...' : '🔍 Pre-Flight Validate (No Storage)'}
                </button>

                <button
                  id="btn-run-ingest-commit"
                  data-testid="btn-run-ingest-commit"
                  onClick={() => handleRunValidation(true)}
                  disabled={validating}
                  style={{
                    background: 'linear-gradient(135deg, rgba(16,185,129,0.3) 0%, rgba(5,150,105,0.2) 100%)',
                    border: '1px solid rgba(16,185,129,0.7)',
                    color: '#34d399',
                    padding: '8px 18px',
                    borderRadius: 10,
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  {validating ? 'Ingesting...' : '📥 Ingest & Commit to Registry'}
                </button>
              </div>
            </div>

            {/* Validation Results */}
            {validationResult && (
              <div>
                <div style={{
                  background: validationResult.valid_count > 0 ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
                  border: `1px solid ${validationResult.valid_count > 0 ? '#10b981' : '#ef4444'}50`,
                  borderRadius: 12, padding: '12px 16px', marginBottom: 16
                }}>
                  <div style={{ fontWeight: 800, fontSize: 13, color: validationResult.valid_count > 0 ? '#34d399' : '#fca5a5' }}>
                    {validationResult.status_message}
                  </div>
                  <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                    Batch: <code>{validationResult.batch_id}</code> · Time: {validationResult.processing_time_ms}ms ·
                    Valid: <strong style={{ color: '#10b981' }}>{validationResult.valid_count}</strong> ·
                    Model-Eligible: <strong style={{ color: '#10b981' }}>{validationResult.model_eligible_count}</strong>
                  </div>
                </div>

                {selectedForensicObs && (
                  <DataIngestionForensicPanel observation={selectedForensicObs} />
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
