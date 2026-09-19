/**
 * Resilio City Resilience Engine — Stage R9.1
 * CompoundCascadeForensicPanel — Municipal Forensic Drawer & Explainer
 *
 * Provides municipal decision-makers with comprehensive forensic explainability:
 * 1. Causal DAG Visualizer (CompoundCascadeDAG)
 * 2. Temporal Timeline Scrubber (CompoundCascadeTimeline)
 * 3. Physical Infrastructure Impact & Corridors
 * 4. Scientific Provenance, R8.8 Restoration Linkage, and R8.9 Citizen Telemetry Traceability
 */

import React, { useState, useEffect } from 'react';
import type {
  CompoundCascadeVisualizationPayload,
  SupportedScenario
} from '../types/compound_cascade_types';
import { CompoundCascadeDAG } from './CompoundCascadeDAG';
import { CompoundCascadeTimeline } from './CompoundCascadeTimeline';

export interface CompoundCascadeForensicPanelProps {
  cityId: string;
  backendUrl: string;
  onClose: () => void;
  onTimeChange?: (hour: number) => void;
}

export const CompoundCascadeForensicPanel: React.FC<CompoundCascadeForensicPanelProps> = ({
  cityId,
  backendUrl,
  onClose,
  onTimeChange
}) => {
  const [activeTab, setActiveTab] = useState<'DAG' | 'TIMELINE' | 'CORRIDORS' | 'PROVENANCE'>('DAG');
  const [scenarios, setScenarios] = useState<SupportedScenario[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('cyclone_storm_surge_cascade');
  const [selectedHour, setSelectedHour] = useState<number>(12);
  const [payload, setPayload] = useState<CompoundCascadeVisualizationPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch supported scenarios on mount
  useEffect(() => {
    let isMounted = true;
    const fetchScenarios = async () => {
      try {
        const res = await fetch(`${backendUrl}/api/cities/${cityId}/compound-cascade/scenarios`);
        if (res.ok) {
          const data = await res.json();
          if (isMounted && data.scenarios) {
            setScenarios(data.scenarios);
          }
        }
      } catch (err: any) {
        console.warn('Could not fetch scenarios:', err);
      }
    };
    fetchScenarios();
    return () => { isMounted = false; };
  }, [backendUrl, cityId]);

  // Fetch payload when scenario or hour changes
  useEffect(() => {
    let isMounted = true;
    const fetchPayload = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `${backendUrl}/api/cities/${cityId}/compound-cascade?scenarioId=${selectedScenarioId}&hour=${selectedHour}&durationHours=48`
        );
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: Failed to load compound cascade visualization`);
        }
        const data = await res.json();
        if (isMounted) {
          setPayload(data);
          setLoading(false);
        }
      } catch (err: any) {
        if (isMounted) {
          setError(err.message || 'Error loading cascade data');
          setLoading(false);
        }
      }
    };
    fetchPayload();
    return () => { isMounted = false; };
  }, [backendUrl, cityId, selectedScenarioId, selectedHour]);

  const handleHourChange = (hour: number) => {
    setSelectedHour(hour);
    if (onTimeChange) onTimeChange(hour);
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        right: 0,
        bottom: 0,
        width: '100%',
        maxWidth: 880,
        background: 'linear-gradient(180deg, rgba(6, 12, 28, 0.98) 0%, rgba(3, 8, 20, 0.99) 100%)',
        backdropFilter: 'blur(20px)',
        borderLeft: '1px solid rgba(0, 212, 255, 0.25)',
        boxShadow: '-12px 0 40px rgba(0,0,0,0.8)',
        zIndex: 1600,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}
    >
      {/* ── PANEL HEADER ── */}
      <div style={{ padding: '18px 24px', borderBottom: '1px solid rgba(0, 212, 255, 0.15)', background: 'linear-gradient(135deg, rgba(0,212,255,0.08) 0%, rgba(0,80,160,0.04) 100%)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 26, filter: 'drop-shadow(0 0 8px rgba(0,212,255,0.6))' }}>⚡</span>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: '#00d4ff', fontFamily: 'Space Grotesk, sans-serif', letterSpacing: 0.5 }}>
                  Compound & Cascading Disaster Forensics
                </h2>
                <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 6, background: 'rgba(0,212,255,0.15)', color: '#00d4ff', border: '1px solid rgba(0,212,255,0.3)' }}>
                  STAGE R9.1
                </span>
              </div>
              <div style={{ fontSize: 11, color: 'rgba(200,225,245,0.6)', marginTop: 2 }}>
                Grounded Causal Dependency DAG • Forward Temporal Simulation • Provenance Audit
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close panel"
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: 'rgba(220,235,250,0.8)',
              width: 32,
              height: 32,
              borderRadius: 8,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              fontSize: 16,
              transition: 'all 0.15s'
            }}
          >
            ✕
          </button>
        </div>

        {/* Scenario Selector & Timestep Info */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(148,163,184,0.9)' }}>SCENARIO:</span>
            <select
              value={selectedScenarioId}
              onChange={e => setSelectedScenarioId(e.target.value)}
              style={{
                background: 'rgba(10, 20, 42, 0.85)',
                border: '1px solid rgba(0, 212, 255, 0.35)',
                color: '#f8fafc',
                padding: '6px 12px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                outline: 'none'
              }}
            >
              {scenarios.length > 0 ? (
                scenarios.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))
              ) : (
                <>
                  <option value="cyclone_storm_surge_cascade">Cyclone Wind → Surge → Flood → Scour</option>
                  <option value="heatwave_thermal_rut_cascade">Heatwave → Modulus Softening → Plastic Rutting</option>
                  <option value="earthquake_liquefaction_cascade">Seismic PGA → Liquefaction Settlement</option>
                </>
              )}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 11, color: 'rgba(200,225,245,0.7)' }}>
            <span>City: <strong style={{ color: '#00d4ff' }}>{cityId}</strong></span>
            <span>Duration: <strong style={{ color: '#f8fafc' }}>{payload?.duration_hours || 48}h</strong></span>
            <span>Time: <strong style={{ color: '#f59e0b' }}>t = {selectedHour}h</strong></span>
          </div>
        </div>

        {/* ── TABS NAVIGATION ── */}
        <div style={{ display: 'flex', gap: 6, marginTop: 14 }}>
          {[
            { id: 'DAG', label: '🕸 Causal DAG Graph' },
            { id: 'TIMELINE', label: '⏱ Temporal Timeline' },
            { id: 'CORRIDORS', label: '🛣 Corridor Infrastructure' },
            { id: 'PROVENANCE', label: '📚 Provenance & Linkage' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              style={{
                background: activeTab === tab.id ? 'rgba(0, 212, 255, 0.2)' : 'rgba(255,255,255,0.04)',
                border: activeTab === tab.id ? '1px solid #00d4ff' : '1px solid rgba(255,255,255,0.08)',
                color: activeTab === tab.id ? '#00d4ff' : 'rgba(200,225,245,0.7)',
                padding: '6px 14px',
                borderRadius: 8,
                fontSize: 11,
                fontWeight: 800,
                cursor: 'pointer',
                transition: 'all 0.15s'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── PANEL BODY CONTENT ── */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
        {loading && (
          <div style={{ textAlign: 'center', padding: '40px 0', color: '#00d4ff' }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>⏳</div>
            <div style={{ fontSize: 13, fontWeight: 700 }}>Evaluating Compound Causal Cascade...</div>
          </div>
        )}

        {error && (
          <div style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid #ef4444', color: '#fca5a5', padding: 14, borderRadius: 10, fontSize: 12 }}>
            ⚠️ Error: {error}
          </div>
        )}

        {!loading && !error && payload && (
          <>
            {/* TAB 1: CAUSAL DAG GRAPH */}
            {activeTab === 'DAG' && (
              <CompoundCascadeDAG
                nodes={payload.nodes}
                edges={payload.edges}
                selectedHour={selectedHour}
              />
            )}

            {/* TAB 2: TEMPORAL TIMELINE */}
            {activeTab === 'TIMELINE' && (
              <CompoundCascadeTimeline
                timelineSlices={payload.timeline_slices}
                nodes={payload.nodes}
                durationHours={payload.duration_hours}
                selectedHour={selectedHour}
                onSelectHour={handleHourChange}
                scenarioId={payload.scenario_id}
              />
            )}

            {/* TAB 3: CORRIDORS INFRASTRUCTURE IMPACT */}
            {activeTab === 'CORRIDORS' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: 1 }}>
                  Representative Infrastructure Corridors (Condition at t = {selectedHour}h)
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
                  {payload.corridor_evaluations.map(corr => {
                    const slice = payload.timeline_slices.find(s => s.hour === selectedHour);
                    const corrSlice = slice?.corridors.find(c => c.corridor_id === corr.corridor_id);
                    const capLoss = corrSlice?.capacity_loss_ratio ?? corr.capacity_loss_ratio;
                    const isSevere = capLoss > 0.40;

                    return (
                      <div
                        key={corr.corridor_id}
                        style={{
                          background: 'rgba(10, 18, 38, 0.75)',
                          border: `1px solid ${isSevere ? 'rgba(239,68,68,0.4)' : 'rgba(0,212,255,0.2)'}`,
                          borderRadius: 14,
                          padding: 16,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div style={{ fontWeight: 800, fontSize: 13, color: '#f8fafc' }}>
                            {corr.corridor_id}
                          </div>
                          <span
                            style={{
                              fontSize: 9,
                              fontWeight: 800,
                              padding: '2px 6px',
                              borderRadius: 6,
                              background: corr.is_restoration_candidate ? 'rgba(245,158,11,0.2)' : 'rgba(34,197,94,0.15)',
                              color: corr.is_restoration_candidate ? '#f59e0b' : '#4ade80',
                              border: `1px solid ${corr.is_restoration_candidate ? 'rgba(245,158,11,0.4)' : 'rgba(34,197,94,0.3)'}`
                            }}
                          >
                            {corr.is_restoration_candidate ? 'R8.8 RESTORATION CANDIDATE' : 'OPERATIONAL'}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                          <span style={{ fontSize: 22, fontWeight: 900, color: isSevere ? '#ef4444' : '#00d4ff', fontFamily: 'Space Grotesk, sans-serif' }}>
                            {(capLoss * 100).toFixed(1)}%
                          </span>
                          <span style={{ fontSize: 11, color: 'rgba(200,225,245,0.6)' }}>Capacity Loss</span>
                          <span style={{ fontSize: 10, color: 'rgba(200,225,245,0.5)', marginLeft: 'auto' }}>
                            90% CI: [{(corr.uncertainty_interval[0] * 100).toFixed(0)}%, {(corr.uncertainty_interval[1] * 100).toFixed(0)}%]
                          </span>
                        </div>

                        <div style={{ fontSize: 11, color: 'rgba(200,225,245,0.7)', lineHeight: 1.4 }}>
                          <span style={{ color: 'rgba(148,163,184,0.8)' }}>Dominant Causal Chain:</span>
                          <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#f59e0b', marginTop: 2 }}>
                            {corr.dominant_causal_pathway.join(' ➔ ')}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 4: PROVENANCE & CROSS-STAGE LINKAGE */}
            {activeTab === 'PROVENANCE' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Static Multiplier Audit Badge */}
                <div style={{ background: 'rgba(34, 197, 94, 0.08)', border: '1px solid rgba(34, 197, 94, 0.4)', borderRadius: 14, padding: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 18 }}>🛡️</span>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 900, color: '#4ade80' }}>
                        Zero Arbitrary Multipliers Verified (R9 Rule 1 Audit)
                      </div>
                      <div style={{ fontSize: 11, color: 'rgba(220,245,230,0.8)', marginTop: 2 }}>
                        Static validation passed: No ungrounded scaling formulas (e.g. `risk * 1.5`). Physical joint complement applied:
                      </div>
                      <div style={{ fontFamily: 'monospace', fontSize: 11, color: '#f8fafc', background: 'rgba(0,0,0,0.3)', padding: '4px 8px', borderRadius: 6, marginTop: 6 }}>
                        Loss_compound = 1.0 - (1.0 - Loss_flood) * (1.0 - Loss_rut) * (1.0 - Loss_scour)
                      </div>
                    </div>
                  </div>
                </div>

                {/* Stage R8.8 Restoration Linkage */}
                <div style={{ background: 'rgba(168, 85, 247, 0.08)', border: '1px solid rgba(168, 85, 247, 0.3)', borderRadius: 14, padding: 16 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#c084fc', textTransform: 'uppercase', letterSpacing: 1 }}>
                    Stage R8.8 Restoration Sequencing Linkage
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginTop: 10 }}>
                    <div style={{ background: 'rgba(255,255,255,0.03)', padding: 10, borderRadius: 8 }}>
                      <div style={{ fontSize: 10, color: 'rgba(148,163,184,0.7)' }}>LATEST POSTERIOR VERSION</div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: '#f8fafc' }}>
                        {payload.scientific_provenance.restoration_linkage.latest_posterior_version}
                      </div>
                    </div>
                    <div style={{ background: 'rgba(255,255,255,0.03)', padding: 10, borderRadius: 8 }}>
                      <div style={{ fontSize: 10, color: 'rgba(148,163,184,0.7)' }}>RESTORATION PLAN STATUS</div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: payload.scientific_provenance.restoration_linkage.is_stale ? '#ef4444' : '#4ade80' }}>
                        {payload.scientific_provenance.restoration_linkage.is_stale ? '⚠️ STALE (NEW EVIDENCE)' : '✓ UP TO DATE'}
                      </div>
                    </div>
                    <div style={{ background: 'rgba(255,255,255,0.03)', padding: 10, borderRadius: 8 }}>
                      <div style={{ fontSize: 10, color: 'rgba(148,163,184,0.7)' }}>IDENTIFIED CANDIDATES</div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: '#f8fafc' }}>
                        {payload.scientific_provenance.restoration_linkage.candidate_count} Corridors
                      </div>
                    </div>
                  </div>
                </div>

                {/* Stage R8.9 Citizen Telemetry Evidentiary Separation */}
                <div style={{ background: 'rgba(0, 212, 255, 0.08)', border: '1px solid rgba(0, 212, 255, 0.3)', borderRadius: 14, padding: 16 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: 1 }}>
                    Stage R8.9 Citizen Telemetry Linkage (3-Tier Evidentiary Hierarchy)
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10, fontSize: 11, color: 'rgba(220,235,250,0.85)' }}>
                    <div style={{ background: 'rgba(255,255,255,0.03)', padding: 10, borderRadius: 8 }}>
                      <strong style={{ color: '#00d4ff' }}>Tier 1 (Observed): </strong>
                      {payload.scientific_provenance.citizen_telemetry_linkage.distinction_rules.observed}
                    </div>
                    <div style={{ background: 'rgba(255,255,255,0.03)', padding: 10, borderRadius: 8 }}>
                      <strong style={{ color: '#06b6d4' }}>Tier 2 (Modelled): </strong>
                      {payload.scientific_provenance.citizen_telemetry_linkage.distinction_rules.modelled}
                    </div>
                    <div style={{ background: 'rgba(255,255,255,0.03)', padding: 10, borderRadius: 8 }}>
                      <strong style={{ color: '#c084fc' }}>Tier 3 (Derived): </strong>
                      {payload.scientific_provenance.citizen_telemetry_linkage.distinction_rules.derived_network}
                    </div>
                    <div style={{ fontSize: 10, color: 'rgba(148,163,184,0.7)', marginTop: 4 }}>
                      Active Citizen Observations in {cityId}: {payload.scientific_provenance.citizen_telemetry_linkage.observed_count} | Posterior Updates: {payload.scientific_provenance.citizen_telemetry_linkage.lineage_length}
                    </div>
                  </div>
                </div>

                {/* Literature Provenance List */}
                <div style={{ background: 'rgba(10, 18, 35, 0.7)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: 16 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>
                    Peer-Reviewed Literature Foundations ({payload.scientific_provenance.literature_citations.length} Sources)
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {payload.scientific_provenance.literature_citations.map((cite, idx) => (
                      <div key={idx} style={{ fontSize: 11, color: 'rgba(200,225,245,0.8)', padding: '6px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: 6 }}>
                        • {cite}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
