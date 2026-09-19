/**
 * Resilio City — Stage R8.9
 * CitizenObservationHistoryPanel — Municipal forensic drawer
 *
 * Strict 4-tier provenance separation:
 *  Tier 1: CITIZEN_OBSERVED / CITIZEN_VALIDATED   <- raw evidence
 *  Tier 2: MODEL_UPDATED_FROM_CITIZEN_EVIDENCE    <- Bayesian posterior
 *
 * Zero fabricated depths from qualitative reports.
 */

import React, { useState, useEffect, useCallback } from 'react';
import type {
  CitizenInundationObservation,
  PosteriorVersionRecord,
  CitizenFloodCondition,
  TelemetryValidationStatus,
  CitizenTelemetryProvenance,
  TemporalStatus
} from '../types/citizen_telemetry_types';

function conditionBadge(cond: CitizenFloodCondition) {
  const map: Record<CitizenFloodCondition, { label: string; color: string; bg: string }> = {
    FLOODED:                { label: 'FLOODED',               color: '#ff4c6a', bg: 'rgba(255,76,106,0.15)' },
    NOT_FLOODED:            { label: 'NOT FLOODED',           color: '#00ff9d', bg: 'rgba(0,255,157,0.12)' },
    WATERLOGGED_IMPASSABLE: { label: 'WATERLOGGED IMPASSABLE',color: '#ff8c00', bg: 'rgba(255,140,0,0.15)' },
    WATERLOGGED_PASSABLE:   { label: 'WATERLOGGED PASSABLE',  color: '#ffd700', bg: 'rgba(255,215,0,0.12)' },
  };
  return map[cond] || { label: cond, color: '#94a3b8', bg: 'rgba(148,163,184,0.1)' };
}

function statusBadge(status: TelemetryValidationStatus) {
  const map: Partial<Record<TelemetryValidationStatus, { color: string; label: string }>> = {
    PUBLISHED:                    { color: '#00ff9d', label: 'PUBLISHED'         },
    VALIDATED:                    { color: '#38bdf8', label: 'VALIDATED'         },
    RECEIVED:                     { color: '#94a3b8', label: 'RECEIVED'          },
    VALIDATING:                   { color: '#fbbf24', label: 'VALIDATING'        },
    QUEUED_FOR_BAYESIAN_UPDATE:   { color: '#a78bfa', label: 'QUEUED'            },
    UPDATING:                     { color: '#c084fc', label: 'UPDATING'          },
    CONVERGENCE_CHECK:            { color: '#fb923c', label: 'CONV CHECK'        },
    NON_CONVERGED:                { color: '#f87171', label: 'NON-CONVERGED'     },
    UPDATE_FAILED:                { color: '#ef4444', label: 'FAILED'            },
    DUPLICATE:                    { color: '#6b7280', label: 'DUPLICATE'         },
    INVALID_COORDINATE:           { color: '#ef4444', label: 'INVALID COORD'     },
    INVALID_TIMESTAMP:            { color: '#ef4444', label: 'INVALID TIMESTAMP' },
    UNSUPPORTED_OBSERVATION_TYPE: { color: '#ef4444', label: 'UNSUPPORTED'       },
    UNMAPPED:                     { color: '#dc8f00', label: 'UNMAPPED'          },
  };
  return map[status] || { color: '#94a3b8', label: status };
}

function provenanceBadge(prov: CitizenTelemetryProvenance) {
  const map: Record<CitizenTelemetryProvenance, { label: string; color: string; bg: string }> = {
    CITIZEN_OBSERVED:                    { label: 'CITIZEN_OBSERVED',           color: '#34d399', bg: 'rgba(52,211,153,0.12)'  },
    CITIZEN_VALIDATED:                   { label: 'CITIZEN_VALIDATED',          color: '#60a5fa', bg: 'rgba(96,165,250,0.12)'  },
    MODEL_INFERRED:                      { label: 'MODEL_INFERRED',             color: '#a78bfa', bg: 'rgba(167,139,250,0.12)' },
    MODEL_UPDATED_FROM_CITIZEN_EVIDENCE: { label: 'MODEL_UPDATED_FROM_CITIZEN', color: '#f472b6', bg: 'rgba(244,114,182,0.12)'},
  };
  return map[prov] || { label: prov, color: '#94a3b8', bg: 'rgba(148,163,184,0.1)' };
}

function temporalBadge(ts: TemporalStatus) {
  const map: Record<TemporalStatus, { label: string; color: string }> = {
    CURRENT: { label: 'CURRENT', color: '#00ff9d' },
    AGING:   { label: 'AGING',   color: '#fbbf24' },
    STALE:   { label: 'STALE',   color: '#6b7280' },
  };
  return map[ts] || { label: ts, color: '#94a3b8' };
}

function formatISO(iso: string) {
  try { return new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false }); }
  catch { return iso; }
}

export interface CitizenObservationHistoryPanelProps {
  cityId: string;
  backendUrl: string;
  onClose: () => void;
  onSelectObservation?: (obs: CitizenInundationObservation) => void;
}

export const CitizenObservationHistoryPanel: React.FC<CitizenObservationHistoryPanelProps> = ({
  cityId, backendUrl, onClose, onSelectObservation
}) => {
  const [observations, setObservations] = useState<CitizenInundationObservation[]>([]);
  const [posteriorLineage, setPosteriorLineage] = useState<PosteriorVersionRecord[]>([]);
  const [restorationStale, setRestorationStale] = useState<boolean>(false);
  const [posteriorVersionId, setPosteriorVersionId] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'OBSERVATIONS' | 'LINEAGE'>('OBSERVATIONS');
  const [condFilter, setCondFilter] = useState<'ALL' | CitizenFloodCondition>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PUBLISHED' | 'INVALID' | 'PENDING'>('ALL');

  const fetchData = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [obsRes, postRes] = await Promise.all([
        fetch(`${backendUrl}/api/cities/${cityId}/inundation-observations`),
        fetch(`${backendUrl}/api/cities/${cityId}/inundation-posterior`)
      ]);
      const obsJson = await obsRes.json();
      const postJson = await postRes.json();
      if (obsJson.success) {
        setObservations(obsJson.observations || []);
        setRestorationStale(obsJson.restoration_stale || false);
      }
      if (postJson.success) {
        setPosteriorLineage(postJson.version_lineage || []);
        setPosteriorVersionId(postJson.posterior_version_id || 'post_v0');
        if (postJson.restoration_stale) setRestorationStale(true);
      }
    } catch (e: any) { setError(e?.message || 'Network error.'); }
    finally { setLoading(false); }
  }, [cityId, backendUrl]);

  useEffect(() => { fetchData(); const t = setInterval(fetchData, 30_000); return () => clearInterval(t); }, [fetchData]);

  const filteredObs = observations.filter(obs => {
    const condOk = condFilter === 'ALL' || obs.condition === condFilter;
    const invalidStatuses = ['INVALID_COORDINATE','INVALID_TIMESTAMP','DUPLICATE','UNMAPPED','NON_CONVERGED','UPDATE_FAILED','UNSUPPORTED_OBSERVATION_TYPE'];
    const pendingStatuses = ['RECEIVED','VALIDATING','QUEUED_FOR_BAYESIAN_UPDATE','UPDATING','CONVERGENCE_CHECK','VALIDATED'];
    const stOk = statusFilter === 'ALL'
      || (statusFilter === 'PUBLISHED' && obs.validation_status === 'PUBLISHED')
      || (statusFilter === 'INVALID' && invalidStatuses.includes(obs.validation_status))
      || (statusFilter === 'PENDING' && pendingStatuses.includes(obs.validation_status));
    return condOk && stOk;
  });

  const tabStyle = (active: boolean): React.CSSProperties => ({
    padding: '7px 16px', borderRadius: 8, fontSize: 12, fontWeight: 700, letterSpacing: 0.5, cursor: 'pointer',
    background: active ? 'rgba(0,212,255,0.15)' : 'transparent',
    border: active ? '1px solid rgba(0,212,255,0.4)' : '1px solid rgba(255,255,255,0.06)',
    color: active ? '#00d4ff' : 'rgba(180,200,230,0.5)', transition: 'all 0.2s'
  });

  return (
    <div id="citizen-obs-history-panel" style={{ position: 'fixed', top: 0, right: 0, bottom: 0, zIndex: 1800, width: 620, background: 'linear-gradient(180deg, rgba(6,10,25,0.99) 0%, rgba(4,7,18,0.99) 100%)', borderLeft: '1px solid rgba(0,212,255,0.2)', boxShadow: '-20px 0 60px rgba(0,0,0,0.7)', display: 'flex', flexDirection: 'column', fontFamily: 'Space Grotesk, Inter, system-ui, sans-serif', color: '#e0edff' }}>
      {/* Header */}
      <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid rgba(0,212,255,0.12)', background: 'linear-gradient(135deg, rgba(0,212,255,0.05), rgba(0,100,200,0.03))', flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 22 }}>🌊</span>
              <div>
                <div style={{ fontWeight: 900, fontSize: 16, color: '#00d4ff' }}>Citizen Inundation Telemetry Forensic Audit</div>
                <div style={{ fontSize: 11, color: 'rgba(0,180,220,0.6)', marginTop: 2 }}>Cao et al. (2026) Bayesian MRF · R-hat Gating (threshold: 1.10)</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
              {(['CITIZEN_OBSERVED','CITIZEN_VALIDATED','MODEL_INFERRED','MODEL_UPDATED_FROM_CITIZEN_EVIDENCE'] as CitizenTelemetryProvenance[]).map(p => {
                const b = provenanceBadge(p);
                return <span key={p} style={{ fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 4, background: b.bg, color: b.color, letterSpacing: 0.3 }}>{b.label}</span>;
              })}
            </div>
          </div>
          <button id="citizen-history-close-btn" onClick={onClose} style={{ background: 'none', border: 'none', color: 'rgba(100,150,200,0.7)', cursor: 'pointer', fontSize: 20, padding: 4 }}>X</button>
        </div>
        {restorationStale && (
          <div style={{ marginTop: 12, padding: '8px 14px', borderRadius: 8, background: 'rgba(255,140,0,0.1)', border: '1px solid rgba(255,140,0,0.3)', fontSize: 11, color: '#ff8c00' }}>
            WARNING: R8.8 Restoration plan is STALE — posterior was updated by citizen evidence. Recompute in budget panel.
          </div>
        )}
        {posteriorVersionId && (
          <div style={{ marginTop: 8, fontSize: 10, color: 'rgba(160,200,230,0.5)' }}>
            Active posterior: <span style={{ color: '#a78bfa', fontFamily: 'monospace' }}>{posteriorVersionId}</span>
            {posteriorLineage.length > 0 && <span> · {posteriorLineage.length} version{posteriorLineage.length > 1 ? 's' : ''} in chain</span>}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <button id="tab-observations" style={tabStyle(activeTab === 'OBSERVATIONS')} onClick={() => setActiveTab('OBSERVATIONS')}>
            Observations ({observations.length})
          </button>
          <button id="tab-lineage" style={tabStyle(activeTab === 'LINEAGE')} onClick={() => setActiveTab('LINEAGE')}>
            Posterior Lineage ({posteriorLineage.length})
          </button>
        </div>
      </div>
      {/* Body */}
      {loading ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <div style={{ width: 20, height: 20, border: '2px solid rgba(0,212,255,0.2)', borderTopColor: '#00d4ff', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
          <span style={{ fontSize: 13, color: '#00d4ff' }}>Loading telemetry data…</span>
        </div>
      ) : error ? (
        <div style={{ margin: 24, padding: '14px 18px', background: 'rgba(255,59,107,0.1)', border: '1px solid rgba(255,59,107,0.3)', borderRadius: 10, color: '#ff6b8a', fontSize: 13 }}>
          {error} <button onClick={fetchData} style={{ marginLeft: 12, background: 'none', border: '1px solid #ff6b8a', borderRadius: 6, color: '#ff6b8a', padding: '3px 10px', cursor: 'pointer', fontSize: 11 }}>Retry</button>
        </div>
      ) : activeTab === 'OBSERVATIONS' ? (
        <ObservationsTab observations={filteredObs} total={observations.length} condFilter={condFilter} setCondFilter={setCondFilter} statusFilter={statusFilter} setStatusFilter={setStatusFilter} onSelectObservation={onSelectObservation} />
      ) : (
        <LineageTab lineage={posteriorLineage} />
      )}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
};

interface ObsTabProps {
  observations: CitizenInundationObservation[];
  total: number;
  condFilter: 'ALL' | CitizenFloodCondition;
  setCondFilter: (v: 'ALL' | CitizenFloodCondition) => void;
  statusFilter: 'ALL' | 'PUBLISHED' | 'INVALID' | 'PENDING';
  setStatusFilter: (v: 'ALL' | 'PUBLISHED' | 'INVALID' | 'PENDING') => void;
  onSelectObservation?: (obs: CitizenInundationObservation) => void;
}

function ObservationsTab({ observations, total, condFilter, setCondFilter, statusFilter, setStatusFilter, onSelectObservation }: ObsTabProps) {
  const sel: React.CSSProperties = { background: 'rgba(10,20,38,0.9)', border: '1px solid rgba(0,212,255,0.2)', borderRadius: 7, color: '#94c8f0', fontSize: 11, padding: '5px 10px', fontFamily: 'Space Grotesk, sans-serif', cursor: 'pointer' };
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ padding: '10px 24px', display: 'flex', gap: 10, alignItems: 'center', flexShrink: 0, borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
        <span style={{ fontSize: 10, color: 'rgba(160,200,230,0.5)', textTransform: 'uppercase' }}>Filter:</span>
        <select style={sel} value={condFilter} onChange={e => setCondFilter(e.target.value as any)}>
          <option value="ALL">All Conditions</option>
          <option value="FLOODED">Flooded</option>
          <option value="NOT_FLOODED">Not Flooded</option>
          <option value="WATERLOGGED_IMPASSABLE">Waterlogged Impassable</option>
          <option value="WATERLOGGED_PASSABLE">Waterlogged Passable</option>
        </select>
        <select style={sel} value={statusFilter} onChange={e => setStatusFilter(e.target.value as any)}>
          <option value="ALL">All Statuses</option>
          <option value="PUBLISHED">Published</option>
          <option value="PENDING">Pending</option>
          <option value="INVALID">Invalid/Rejected</option>
        </select>
        <span style={{ fontSize: 10, color: 'rgba(160,200,230,0.4)', marginLeft: 'auto' }}>Showing {observations.length} / {total}</span>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 24px' }}>
        {observations.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: 'rgba(160,200,230,0.4)', fontSize: 13 }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>🌊</div>
            No citizen inundation observations yet for this city.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {observations.map(obs => <ObservationCard key={obs.observation_id} obs={obs} onSelect={onSelectObservation} />)}
          </div>
        )}
      </div>
    </div>
  );
}

function ObservationCard({ obs, onSelect }: { obs: CitizenInundationObservation; onSelect?: (obs: CitizenInundationObservation) => void }) {
  const [expanded, setExpanded] = useState(false);
  const cond = conditionBadge(obs.condition);
  const status = statusBadge(obs.validation_status);
  const prov = provenanceBadge(obs.provenance);
  const temp = temporalBadge(obs.temporal_status);
  return (
    <div
      id={`obs-card-${obs.observation_id}`}
      data-observation-id={obs.observation_id}
      data-validation-status={obs.validation_status}
      data-provenance={obs.provenance}
      onClick={() => setExpanded(e => !e)}
      style={{ background: 'rgba(8,15,32,0.8)', border: '1px solid rgba(0,212,255,0.1)', borderRadius: 10, padding: '10px 14px', cursor: 'pointer', borderLeft: `3px solid ${cond.color}` }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: cond.bg, color: cond.color }}>{cond.label}</span>
          <span style={{ fontSize: 10, fontWeight: 700, color: status.color }}>{status.label}</span>
          {obs.is_conflicting && <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'rgba(255,140,0,0.15)', color: '#ff8c00' }}>CONFLICT</span>}
          {obs.duplicate_of_id && <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'rgba(107,114,128,0.2)', color: '#9ca3af' }}>DUP</span>}
        </div>
        <span style={{ fontSize: 10, color: 'rgba(160,200,230,0.4)', fontFamily: 'monospace' }}>{formatISO(obs.timestamp)}</span>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 4 }}>
        <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 3, background: prov.bg, color: prov.color }}>{prov.label}</span>
        <span style={{ fontSize: 9, fontWeight: 700, color: temp.color }}>{temp.label}</span>
        {obs.spatial_cell_id && <span style={{ fontSize: 9, color: 'rgba(160,200,230,0.4)', fontFamily: 'monospace' }}>cell:{obs.spatial_cell_id}</span>}
        {obs.posterior_version_id && <span style={{ fontSize: 9, color: '#a78bfa', fontFamily: 'monospace' }}>v:{obs.posterior_version_id}</span>}
      </div>
      <div style={{ fontSize: 10, color: 'rgba(160,200,230,0.4)', fontFamily: 'monospace' }}>{obs.observation_id.substring(0,32)}... | {obs.reporter_type}</div>
      {obs.observed_depth_m !== undefined && <div style={{ fontSize: 10, color: '#fbbf24', marginTop: 4 }}>Depth (observer-specified): {obs.observed_depth_m.toFixed(2)}m</div>}
      {expanded && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.05)', fontSize: 11, color: 'rgba(180,210,240,0.7)', lineHeight: 1.7 }}>
          <div>Location: {obs.latitude.toFixed(5)}, {obs.longitude.toFixed(5)}</div>
          {obs.snapped_distance_m !== undefined && <div>Snapped: {obs.snapped_distance_m.toFixed(1)}m</div>}
          {obs.confidence_score !== undefined && <div>Confidence: {(obs.confidence_score*100).toFixed(0)}%</div>}
          {obs.passability_state && <div>Passability: {obs.passability_state}</div>}
          {obs.description && <div>Description: {obs.description}</div>}
          {obs.rejection_reason && <div style={{ color: '#f87171' }}>Rejection: {obs.rejection_reason}</div>}
          {obs.conflict_notes && <div style={{ color: '#fb923c' }}>Conflict: {obs.conflict_notes}</div>}
          {obs.duplicate_of_id && <div style={{ color: '#9ca3af' }}>Duplicate of: {obs.duplicate_of_id}</div>}
          <div style={{ marginTop: 8, padding: '6px 10px', background: 'rgba(148,163,184,0.05)', borderRadius: 6, fontSize: 10, color: 'rgba(148,163,184,0.5)' }}>
            Qualitative flood conditions are NEVER converted to continuous depth values. Evidence quality: {obs.confidence_score !== undefined ? (obs.confidence_score*100).toFixed(0)+'%' : '70% (default)'}.
          </div>
          {onSelect && <button onClick={e => { e.stopPropagation(); onSelect(obs); }} style={{ marginTop: 8, background: 'rgba(0,212,255,0.1)', border: '1px solid rgba(0,212,255,0.3)', borderRadius: 6, color: '#00d4ff', fontSize: 11, padding: '5px 12px', cursor: 'pointer' }}>Show on Map</button>}
        </div>
      )}
    </div>
  );
}

function LineageTab({ lineage }: { lineage: PosteriorVersionRecord[] }) {
  if (lineage.length === 0) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 40, textAlign: 'center', color: 'rgba(160,200,230,0.4)', fontSize: 13 }}>
      <div><div style={{ fontSize: 28, marginBottom: 12 }}>⛓</div>No posterior version history yet. Submit an observation to trigger the first Bayesian update.</div>
    </div>
  );
  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px' }}>
      <div style={{ fontSize: 11, color: 'rgba(160,200,230,0.5)', marginBottom: 12 }}>
        Posterior version chain (newest first) · Cao et al. (2026) Bayesian MRF MCMC · R-hat &lt; 1.10 gating
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {[...lineage].reverse().map((ver, idx) => <LineageCard key={ver.version_id} ver={ver} isLatest={idx === 0} />)}
      </div>
    </div>
  );
}

function LineageCard({ ver, isLatest }: { ver: PosteriorVersionRecord; isLatest: boolean }) {
  const cc = ver.is_converged ? '#00ff9d' : '#f87171';
  const uc = ver.update_status === 'PUBLISHED' ? '#00ff9d' : ver.update_status === 'NON_CONVERGED' ? '#f87171' : '#6b7280';
  return (
    <div id={`lineage-card-${ver.version_id}`} data-version-id={ver.version_id} data-update-status={ver.update_status}
      style={{ background: isLatest ? 'rgba(0,212,255,0.05)' : 'rgba(8,15,32,0.6)', border: isLatest ? '1px solid rgba(0,212,255,0.3)' : '1px solid rgba(255,255,255,0.06)', borderRadius: 10, padding: '12px 14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontFamily: 'monospace', fontSize: 12, color: '#a78bfa', fontWeight: 700 }}>{ver.version_id}</span>
          {isLatest && <span style={{ fontSize: 9, fontWeight: 800, padding: '2px 6px', borderRadius: 3, background: 'rgba(0,212,255,0.15)', color: '#00d4ff' }}>ACTIVE</span>}
          <span style={{ fontSize: 9, fontWeight: 700, color: uc }}>{ver.update_status}</span>
        </div>
        <span style={{ fontSize: 10, color: 'rgba(160,200,230,0.4)', fontFamily: 'monospace' }}>{formatISO(ver.timestamp)}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 8 }}>
        <div style={{ textAlign: 'center', padding: '6px 8px', background: 'rgba(0,0,0,0.3)', borderRadius: 6 }}>
          <div style={{ fontSize: 9, color: 'rgba(160,200,230,0.5)', textTransform: 'uppercase', marginBottom: 2 }}>Mean P(flooded)</div>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#60a5fa', fontFamily: 'monospace' }}>{(ver.mean_flood_probability*100).toFixed(1)}%</div>
        </div>
        <div style={{ textAlign: 'center', padding: '6px 8px', background: 'rgba(0,0,0,0.3)', borderRadius: 6 }}>
          <div style={{ fontSize: 9, color: 'rgba(160,200,230,0.5)', textTransform: 'uppercase', marginBottom: 2 }}>R-hat (Gelman-Rubin)</div>
          <div style={{ fontSize: 14, fontWeight: 800, fontFamily: 'monospace', color: cc }}>{ver.mean_r_hat.toFixed(4)}</div>
        </div>
        <div style={{ textAlign: 'center', padding: '6px 8px', background: 'rgba(0,0,0,0.3)', borderRadius: 6 }}>
          <div style={{ fontSize: 9, color: 'rgba(160,200,230,0.5)', textTransform: 'uppercase', marginBottom: 2 }}>Converged</div>
          <div style={{ fontSize: 14, fontWeight: 800, color: cc }}>{ver.is_converged ? 'YES' : 'NO (R-hat >= 1.10)'}</div>
        </div>
      </div>
      <div style={{ fontSize: 10, color: 'rgba(160,200,230,0.4)', fontFamily: 'monospace' }}>
        Triggered by: <span style={{ color: '#34d399' }}>{ver.triggering_observation_id.substring(0,24)}...</span>
        {' '} | Condition: <span style={{ color: '#fbbf24' }}>{ver.triggering_observation_condition}</span>
      </div>
      {ver.previous_version_id && <div style={{ fontSize: 10, color: 'rgba(160,200,230,0.3)', fontFamily: 'monospace', marginTop: 2 }}>Parent: {ver.previous_version_id}</div>}
      <div style={{ fontSize: 10, color: 'rgba(160,200,230,0.4)', marginTop: 4 }}>{ver.affected_cells.length} cells | {ver.active_observations_count} observations | {ver.chain_count} chains x {ver.sample_count} samples</div>
      {!ver.is_converged && (
        <div style={{ marginTop: 8, padding: '6px 10px', background: 'rgba(248,113,113,0.08)', borderRadius: 6, fontSize: 10, color: '#f87171', borderLeft: '2px solid #f87171' }}>
          This update was REJECTED from publication (R-hat={ver.mean_r_hat.toFixed(4)} &gt;= 1.10). Prior posterior preserved. Retained for forensic audit.
        </div>
      )}
    </div>
  );
}
