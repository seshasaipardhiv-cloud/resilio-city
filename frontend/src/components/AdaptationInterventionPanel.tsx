/**
 * RESILIO CITY — STAGE R10: ADAPTATION & POLICY INTERVENTION FORENSIC PANEL
 *
 * Grounded Municipal Adaptation Simulator UI.
 * Connects directly to backend AdaptationInterventionEngine.
 */

import React, { useState, useEffect, useCallback } from 'react';
import type {
  AdaptationInterventionDefinition,
  AdaptationSimulationResult,
  MultiInterventionInteractionResult,
  PortfolioSolution
} from '../types/adaptation_types';

interface AdaptationInterventionPanelProps {
  cityId: string;
  backendUrl: string;
  onClose: () => void;
  onSelectIntervention?: (interventionId: string) => void;
}

export const AdaptationInterventionPanel: React.FC<AdaptationInterventionPanelProps> = ({
  cityId,
  backendUrl,
  onClose,
  onSelectIntervention
}) => {
  const [activeTab, setActiveTab] = useState<'CONFIG' | 'MECHANISM' | 'COMPARISON' | 'ECONOMICS' | 'PORTFOLIO'>('CONFIG');
  const [catalog, setCatalog] = useState<AdaptationInterventionDefinition[]>([]);
  const [selectedInterventionId, setSelectedInterventionId] = useState<string>('SEAWALL_CREST_RAISING');
  const [customParams, setCustomParams] = useState<Record<string, number>>({});
  const [targetLengthM, setTargetLengthM] = useState<number>(3000);
  const [discountRate, setDiscountRate] = useState<number>(0.08);

  const [loading, setLoading] = useState<boolean>(false);
  const [simResult, setSimResult] = useState<AdaptationSimulationResult | null>(null);
  const [interactionResult, setInteractionResult] = useState<MultiInterventionInteractionResult | null>(null);
  const [portfolioResult, setPortfolioResult] = useState<PortfolioSolution | null>(null);
  const [budgetCapCr, setBudgetCapCr] = useState<number>(10.0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Fetch catalog on mount
  useEffect(() => {
    fetch(`${backendUrl}/api/adaptation/interventions`)
      .then(res => res.json())
      .then(data => {
        const items = data.interventions || data.catalog;
        if (data.success && Array.isArray(items)) {
          setCatalog(items);
        }
      })
      .catch(() => {
        setErrorMsg('Failed to load adaptation intervention catalog.');
      });
  }, [backendUrl]);

  // Run simulation whenever selected intervention or parameters change
  const runSimulation = useCallback(() => {
    setLoading(true);
    setErrorMsg(null);
    fetch(`${backendUrl}/api/cities/${cityId}/adaptation/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        interventionId: selectedInterventionId,
        customParameters: customParams,
        targetLengthM,
        discountRate
      })
    })
      .then(res => res.json())
      .then(data => {
        setLoading(false);
        if (data.success) {
          setSimResult(data);
          if (onSelectIntervention) onSelectIntervention(selectedInterventionId);
        } else {
          setErrorMsg(data.message || 'Simulation execution failed.');
        }
      })
      .catch(err => {
        setLoading(false);
        setErrorMsg(`Simulation error: ${err.message}`);
      });
  }, [backendUrl, cityId, selectedInterventionId, customParams, targetLengthM, discountRate, onSelectIntervention]);

  useEffect(() => {
    if (selectedInterventionId) {
      runSimulation();
    }
  }, [selectedInterventionId, discountRate, runSimulation]);

  // Run interaction test
  const runInteractionTest = (interA: string, interB: string) => {
    fetch(`${backendUrl}/api/cities/${cityId}/adaptation/interaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        interventionAId: interA,
        interventionBId: interB,
        targetLengthM
      })
    })
      .then(r => r.json())
      .then(d => {
        if (d.success) setInteractionResult(d);
      })
      .catch(() => {});
  };

  // Run portfolio solver
  const runPortfolioSolver = () => {
    fetch(`${backendUrl}/api/cities/${cityId}/adaptation/portfolio`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        budgetCapCr,
        candidates: [
          { intervention_id: 'SEAWALL_CREST_RAISING', target_corridor_ids: ['c1', 'c2'], target_length_m: 2000 },
          { intervention_id: 'POROUS_PAVEMENT_RETROFIT', target_corridor_ids: ['c3', 'c4'], target_length_m: 3000 },
          { intervention_id: 'SUBSURFACE_DRAINAGE_ENLARGEMENT', target_corridor_ids: ['c5'], target_length_m: 2500 }
        ]
      })
    })
      .then(r => r.json())
      .then(d => {
        if (d.success) setPortfolioResult(d);
      })
      .catch(() => {});
  };

  const currentDef = catalog.find(c => c.id === selectedInterventionId) || catalog[0];

  return (
    <div
      id="adaptation-forensic-panel"
      data-testid="adaptation-forensic-panel"
      style={{
        position: 'fixed',
        top: 0,
        right: 0,
        width: 620,
        maxWidth: '96vw',
        height: '100vh',
        zIndex: 1600,
        background: 'linear-gradient(180deg, rgba(6,10,24,0.98) 0%, rgba(3,6,16,0.99) 100%)',
        backdropFilter: 'blur(24px)',
        borderLeft: '1px solid rgba(0, 212, 255, 0.25)',
        boxShadow: '-12px 0 60px rgba(0, 0, 0, 0.8)',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'Space Grotesk, sans-serif',
        color: '#e2e8f0'
      }}
    >
      {/* ── HEADER ── */}
      <div
        style={{
          padding: '18px 24px',
          borderBottom: '1px solid rgba(0, 212, 255, 0.15)',
          background: 'linear-gradient(135deg, rgba(0, 212, 255, 0.08) 0%, rgba(168, 85, 247, 0.05) 100%)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 24 }}>🛡️</span>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontWeight: 900, fontSize: 16, color: '#00d4ff', letterSpacing: 0.5 }}>
                INFRASTRUCTURE ADAPTATION SIMULATOR
              </span>
              <span
                id="badge-r10"
                style={{
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '2px 7px',
                  borderRadius: 6,
                  background: 'rgba(0, 255, 157, 0.15)',
                  color: '#00ff9d',
                  border: '1px solid rgba(0, 255, 157, 0.4)'
                }}
              >
                STAGE R10
              </span>
            </div>
            <div style={{ fontSize: 11, color: 'rgba(148, 163, 184, 0.8)', marginTop: 2 }}>
              Physical Interventions · S=100 Ensemble · 10-Year Capital Economics · {cityId}
            </div>
          </div>
        </div>
        <button
          id="btn-close-adaptation-panel"
          onClick={onClose}
          style={{
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.15)',
            color: '#94a3b8',
            borderRadius: 8,
            width: 32,
            height: 32,
            cursor: 'pointer',
            fontSize: 14,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          ✕
        </button>
      </div>

      {/* ── TABS TOOLBAR ── */}
      <div
        style={{
          display: 'flex',
          background: 'rgba(0,0,0,0.3)',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          padding: '4px 12px',
          gap: 6
        }}
      >
        {[
          { id: 'CONFIG', label: '⚙️ Configurator' },
          { id: 'MECHANISM', label: '🔬 Mechanism' },
          { id: 'COMPARISON', label: '📊 Baseline vs Adapted' },
          { id: 'ECONOMICS', label: '💰 10-Yr ROI' },
          { id: 'PORTFOLIO', label: '🧩 Portfolio & A+B' }
        ].map(tab => (
          <button
            key={tab.id}
            id={`tab-adaptation-${tab.id.toLowerCase()}`}
            onClick={() => setActiveTab(tab.id as any)}
            style={{
              flex: 1,
              padding: '8px 4px',
              fontSize: 11,
              fontWeight: 700,
              background: activeTab === tab.id ? 'rgba(0, 212, 255, 0.18)' : 'transparent',
              border: activeTab === tab.id ? '1px solid rgba(0, 212, 255, 0.5)' : '1px solid transparent',
              borderRadius: 8,
              color: activeTab === tab.id ? '#00d4ff' : 'rgba(148, 163, 184, 0.7)',
              cursor: 'pointer',
              transition: 'all 0.2s',
              whiteSpace: 'nowrap'
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── BODY ── */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {errorMsg && (
          <div style={{ background: 'rgba(255, 59, 107, 0.15)', border: '1px solid #ff3b6b', borderRadius: 10, padding: 12, fontSize: 12, color: '#ff3b6b' }}>
            ⚠️ {errorMsg}
          </div>
        )}

        {/* ── TAB 1: CONFIGURATOR & CATALOG ── */}
        {activeTab === 'CONFIG' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'rgba(148, 163, 184, 0.9)', textTransform: 'uppercase', letterSpacing: 1 }}>
                Select Infrastructure Intervention
              </label>
              <select
                id="select-adaptation-intervention"
                value={selectedInterventionId}
                onChange={e => {
                  setSelectedInterventionId(e.target.value);
                  setCustomParams({});
                }}
                style={{
                  width: '100%',
                  marginTop: 6,
                  padding: '10px 14px',
                  background: 'rgba(15, 23, 42, 0.9)',
                  border: '1px solid rgba(0, 212, 255, 0.35)',
                  borderRadius: 10,
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 700,
                  outline: 'none'
                }}
              >
                {catalog.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.status === 'AVAILABLE' ? '✅' : '🚫'} {c.name} ({c.cost_source.split('/')[0]})
                  </option>
                ))}
              </select>
            </div>

            {currentDef && (
              <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: 16 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#00ff9d', marginBottom: 4 }}>
                  {currentDef.name}
                </div>
                <div style={{ fontSize: 12, color: 'rgba(148, 163, 184, 0.9)', lineHeight: 1.5, marginBottom: 12 }}>
                  {currentDef.description}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 11, background: 'rgba(0,0,0,0.3)', padding: 12, borderRadius: 8 }}>
                  <div>
                    <span style={{ color: 'rgba(148,163,184,0.7)' }}>Standard Unit Rate:</span>{' '}
                    <b style={{ color: '#00d4ff' }}>₹{currentDef.standard_unit_cost_inr.toLocaleString()} / m</b>
                  </div>
                  <div>
                    <span style={{ color: 'rgba(148,163,184,0.7)' }}>Implementation Time:</span>{' '}
                    <b style={{ color: '#ffd93d' }}>{currentDef.typical_duration_months} Months</b>
                  </div>
                  <div>
                    <span style={{ color: 'rgba(148,163,184,0.7)' }}>Cost Basis:</span>{' '}
                    <b style={{ color: '#fff' }}>{currentDef.cost_source}</b>
                  </div>
                  <div>
                    <span style={{ color: 'rgba(148,163,184,0.7)' }}>Annual Maintenance:</span>{' '}
                    <b style={{ color: '#a855f7' }}>{(currentDef.annual_opex_pct * 100).toFixed(1)}% CAPEX</b>
                  </div>
                </div>
              </div>
            )}

            {/* Parameter Sliders */}
            {currentDef && Object.keys(currentDef.parameters).length > 0 && (
              <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#00d4ff', marginBottom: 12, textTransform: 'uppercase', letterSpacing: 1 }}>
                  Physical Intervention Parameters
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {Object.entries(currentDef.parameters).map(([key, spec]) => {
                    const curVal = customParams[key] !== undefined ? customParams[key]! : spec.default_value;
                    const step = spec.unit === 'dimensionless' ? 0.05 : (spec.unit === 'm' ? 0.1 : 10);
                    return (
                      <div key={key}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                          <span style={{ color: 'rgba(226, 232, 240, 0.9)' }}>{spec.label}</span>
                          <span style={{ color: '#00ff9d', fontWeight: 800 }}>
                            {curVal} {spec.unit}
                          </span>
                        </div>
                        <input
                          id={`input-param-${key}`}
                          type="range"
                          min={spec.min_valid}
                          max={spec.max_valid}
                          step={step}
                          value={curVal}
                          onChange={e => {
                            setCustomParams({
                              ...customParams,
                              [key]: Number(e.target.value)
                            });
                          }}
                          style={{ width: '100%', accentColor: '#00d4ff', cursor: 'pointer' }}
                        />
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'rgba(148, 163, 184, 0.6)' }}>
                          <span>Min: {spec.min_valid} {spec.unit}</span>
                          <span>Max: {spec.max_valid} {spec.unit}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Scope / Length */}
            <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                <span style={{ fontWeight: 700, color: 'rgba(148, 163, 184, 0.9)' }}>Target Intervention Scope</span>
                <span style={{ color: '#00d4ff', fontWeight: 800 }}>{(targetLengthM / 1000).toFixed(1)} km</span>
              </div>
              <input
                type="range"
                min={500}
                max={10000}
                step={500}
                value={targetLengthM}
                onChange={e => setTargetLengthM(Number(e.target.value))}
                style={{ width: '100%', accentColor: '#00d4ff', cursor: 'pointer' }}
              />
              <div style={{ marginTop: 8, fontSize: 11, color: 'rgba(148, 163, 184, 0.7)' }}>
                Estimated Project CAPEX:{' '}
                <b style={{ color: '#00ff9d' }}>
                  ₹{(((targetLengthM * (currentDef?.standard_unit_cost_inr || 10000)) / 10000000)).toFixed(2)} Cr
                </b>
              </div>
            </div>

            <button
              id="btn-run-adaptation-sim"
              onClick={runSimulation}
              disabled={loading}
              style={{
                padding: '12px 20px',
                background: loading ? 'rgba(100,100,100,0.3)' : 'linear-gradient(135deg, #00d4ff 0%, #0284c7 100%)',
                border: 'none',
                borderRadius: 12,
                color: '#000',
                fontSize: 13,
                fontWeight: 900,
                cursor: loading ? 'wait' : 'pointer',
                boxShadow: '0 4px 20px rgba(0, 212, 255, 0.3)',
                transition: 'all 0.2s'
              }}
            >
              {loading ? '⏳ RUNNING S=100 MONTE CARLO SIMULATION...' : '🚀 EXECUTE ADAPTATION SIMULATION'}
            </button>
          </div>
        )}

        {/* ── TAB 2: PHYSICAL MECHANISM & PROVENANCE ── */}
        {activeTab === 'MECHANISM' && currentDef && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ background: 'rgba(0, 212, 255, 0.05)', border: '1px solid rgba(0, 212, 255, 0.2)', borderRadius: 12, padding: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
                Physical Causation Chain
              </div>
              <div style={{ fontSize: 12, lineHeight: 1.6, color: '#e2e8f0' }}>
                {currentDef.physical_mechanism_summary}
              </div>
            </div>

            <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#a855f7', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 }}>
                Statutory Standard / Literature Provenance
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12 }}>
                <div>
                  <span style={{ color: 'rgba(148,163,184,0.7)' }}>Standard / Paper:</span>{' '}
                  <b style={{ color: '#fff' }}>{currentDef.provenance.standard_or_paper} ({currentDef.provenance.year})</b>
                </div>
                <div>
                  <span style={{ color: 'rgba(148,163,184,0.7)' }}>Governing Equation:</span>
                  <div style={{ marginTop: 4, padding: 8, background: 'rgba(0,0,0,0.4)', borderRadius: 6, fontFamily: 'monospace', color: '#00d4ff', fontSize: 11 }}>
                    {currentDef.provenance.governing_equation}
                  </div>
                </div>
                <div>
                  <span style={{ color: 'rgba(148,163,184,0.7)' }}>Source Institution:</span>{' '}
                  <span style={{ color: '#e2e8f0' }}>{currentDef.provenance.source_institution}</span>
                </div>
                <div>
                  <span style={{ color: 'rgba(148,163,184,0.7)' }}>Evidence Classification:</span>{' '}
                  <span style={{ color: '#00ff9d', fontWeight: 700 }}>{currentDef.provenance.evidence_tier} PHYSICAL TRANSFORMATION</span>
                </div>
              </div>
            </div>

            <div style={{ background: 'rgba(255, 123, 53, 0.08)', border: '1px solid rgba(255, 123, 53, 0.3)', borderRadius: 12, padding: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#ff7b35', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
                Engineering Limitations & Caveats
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11.5, color: 'rgba(226, 232, 240, 0.85)', lineHeight: 1.5 }}>
                {currentDef.limitations.map((lim, i) => (
                  <li key={i} style={{ marginBottom: 4 }}>{lim}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* ── TAB 3: BASELINE VS ADAPTED COMPARISON ── */}
        {activeTab === 'COMPARISON' && simResult && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Top Metric Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div style={{ background: 'rgba(255,59,107,0.08)', border: '1px solid rgba(255,59,107,0.3)', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11, color: 'rgba(255,59,107,0.8)', fontWeight: 700, textTransform: 'uppercase' }}>Baseline Connectivity Loss</div>
                <div style={{ fontSize: 22, fontWeight: 900, color: '#ff3b6b', marginTop: 4 }}>
                  {(simResult.baseline_state.network_expected_connectivity_loss * 100).toFixed(1)}%
                </div>
                <div style={{ fontSize: 10, color: 'rgba(148,163,184,0.7)', marginTop: 4 }}>
                  95% CI: [{(simResult.baseline_state.network_connectivity_ci_95[0]*100).toFixed(1)}%, {(simResult.baseline_state.network_connectivity_ci_95[1]*100).toFixed(1)}%]
                </div>
              </div>

              <div style={{ background: 'rgba(0,255,157,0.08)', border: '1px solid rgba(0,255,157,0.3)', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 11, color: 'rgba(0,255,157,0.8)', fontWeight: 700, textTransform: 'uppercase' }}>Modelled with Intervention</div>
                <div style={{ fontSize: 22, fontWeight: 900, color: '#00ff9d', marginTop: 4 }}>
                  {(simResult.adapted_state.network_expected_connectivity_loss * 100).toFixed(1)}%
                </div>
                <div style={{ fontSize: 10, color: '#00d4ff', marginTop: 4 }}>
                  Net Loss Reduction: -{(simResult.marginal_gains.connectivity_loss_reduction * 100).toFixed(1)}%
                </div>
              </div>
            </div>

            {/* Uncertainty Distribution */}
            <div style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(0,212,255,0.2)', borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', marginBottom: 8 }}>
                Ensemble Delta Efficiency Distribution (S=100)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, textAlign: 'center', fontSize: 11 }}>
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: 8, borderRadius: 6 }}>
                  <div style={{ color: 'rgba(148,163,184,0.7)' }}>p05</div>
                  <div style={{ fontWeight: 800, color: '#00d4ff', marginTop: 2 }}>{simResult.marginal_gains.ensemble_delta_efficiency.p05.toFixed(4)}</div>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: 8, borderRadius: 6 }}>
                  <div style={{ color: 'rgba(148,163,184,0.7)' }}>p50 (Median)</div>
                  <div style={{ fontWeight: 800, color: '#00ff9d', marginTop: 2 }}>{simResult.marginal_gains.ensemble_delta_efficiency.p50.toFixed(4)}</div>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: 8, borderRadius: 6 }}>
                  <div style={{ color: 'rgba(148,163,184,0.7)' }}>Mean</div>
                  <div style={{ fontWeight: 800, color: '#fff', marginTop: 2 }}>{simResult.marginal_gains.ensemble_delta_efficiency.mean.toFixed(4)}</div>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.04)', padding: 8, borderRadius: 6 }}>
                  <div style={{ color: 'rgba(148,163,184,0.7)' }}>p95</div>
                  <div style={{ fontWeight: 800, color: '#a855f7', marginTop: 2 }}>{simResult.marginal_gains.ensemble_delta_efficiency.p95.toFixed(4)}</div>
                </div>
              </div>
            </div>

            {/* Corridor Table */}
            <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: 'rgba(148,163,184,0.9)', textTransform: 'uppercase', marginBottom: 10 }}>
                Corridor Performance Impact
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', color: 'rgba(148,163,184,0.7)', textAlign: 'left' }}>
                    <th style={{ padding: '6px 4px' }}>Corridor</th>
                    <th style={{ padding: '6px 4px' }}>Baseline Loss</th>
                    <th style={{ padding: '6px 4px' }}>Adapted Loss</th>
                    <th style={{ padding: '6px 4px' }}>Mitigation</th>
                  </tr>
                </thead>
                <tbody>
                  {simResult.adapted_state.corridors.map(c => (
                    <tr key={c.corridor_id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                      <td style={{ padding: '6px 4px', fontWeight: 700 }}>{c.corridor_id}</td>
                      <td style={{ padding: '6px 4px', color: '#ff3b6b' }}>{(c.baseline_capacity_loss * 100).toFixed(1)}%</td>
                      <td style={{ padding: '6px 4px', color: '#00ff9d' }}>{(c.adapted_capacity_loss * 100).toFixed(1)}%</td>
                      <td style={{ padding: '6px 4px', color: '#00d4ff', fontWeight: 800 }}>-{(c.capacity_loss_reduction * 100).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── TAB 4: 10-YEAR LIFECYCLE & ROI ── */}
        {activeTab === 'ECONOMICS' && simResult && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Discount Rate Controller */}
            <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span style={{ fontWeight: 700, color: 'rgba(148,163,184,0.9)' }}>Social Discount Rate (Economic Assumption)</span>
                <span style={{ color: '#ffd93d', fontWeight: 800 }}>{(discountRate * 100).toFixed(1)}%</span>
              </div>
              <input
                id="input-discount-rate"
                type="range"
                min={0.02}
                max={0.15}
                step={0.01}
                value={discountRate}
                onChange={e => setDiscountRate(Number(e.target.value))}
                style={{ width: '100%', accentColor: '#ffd93d', cursor: 'pointer' }}
              />
              <div style={{ fontSize: 10, color: 'rgba(148,163,184,0.6)', marginTop: 4 }}>
                Source: {simResult.economics_10_year.economic_assumptions.discount_rate_source}
              </div>
            </div>

            {/* Key Economics Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              <div style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 10.5, color: 'rgba(148,163,184,0.7)' }}>Capital Cost (CAPEX)</div>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#fff', marginTop: 4 }}>
                  ₹{simResult.economics_10_year.capex_cr} Cr
                </div>
              </div>
              <div style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(0,212,255,0.2)', borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 10.5, color: 'rgba(148,163,184,0.7)' }}>10-Yr Net Present Value</div>
                <div style={{ fontSize: 18, fontWeight: 900, color: simResult.economics_10_year.npv_cr >= 0 ? '#00ff9d' : '#ff7b35', marginTop: 4 }}>
                  ₹{simResult.economics_10_year.npv_cr} Cr
                </div>
              </div>
              <div style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(0,255,157,0.2)', borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 10.5, color: 'rgba(148,163,184,0.7)' }}>Benefit-Cost Ratio (BCR)</div>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#00ff9d', marginTop: 4 }}>
                  {simResult.economics_10_year.benefit_cost_ratio}
                </div>
              </div>
            </div>

            {/* Lifecycle Breakdown Table */}
            <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', marginBottom: 8 }}>
                10-Year Cash Flow Breakdown
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'rgba(148,163,184,0.7)' }}>Annual Maintenance OPEX:</span>
                  <b>₹{simResult.economics_10_year.annual_opex_cr} Cr / yr</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'rgba(148,163,184,0.7)' }}>10-Yr Total Lifecycle Cost:</span>
                  <b>₹{simResult.economics_10_year.total_lifecycle_cost_undiscounted_cr} Cr</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'rgba(148,163,184,0.7)' }}>Annual Avoided Structural Loss:</span>
                  <b style={{ color: '#00ff9d' }}>₹{simResult.economics_10_year.annual_avoided_loss_cr} Cr / yr</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'rgba(148,163,184,0.7)' }}>Discounted Cumulative Benefit:</span>
                  <b style={{ color: '#00d4ff' }}>₹{simResult.economics_10_year.cumulative_benefit_discounted_cr} Cr</b>
                </div>
              </div>
            </div>

            {/* Downstream R8.8 Restoration Linkage */}
            <div style={{ background: 'rgba(168, 85, 247, 0.08)', border: '1px solid rgba(168, 85, 247, 0.3)', borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#a855f7', textTransform: 'uppercase', marginBottom: 6 }}>
                Downstream R8.8 Post-Disaster Restoration Savings
              </div>
              <div style={{ fontSize: 11.5, color: '#e2e8f0', lineHeight: 1.5 }}>
                Pre-event adaptation averts severe impairment across corridors, reducing downstream post-disaster repair budget requirement from{' '}
                <b style={{ color: '#ff3b6b' }}>₹{simResult.downstream_lineage.r8_8_restoration_linkage.baseline_required_budget_cr} Cr</b> to{' '}
                <b style={{ color: '#00ff9d' }}>₹{simResult.downstream_lineage.r8_8_restoration_linkage.adapted_required_budget_cr} Cr</b>{' '}
                (Saving <b>₹{simResult.downstream_lineage.r8_8_restoration_linkage.avoided_restoration_budget_cr} Cr</b>).
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 5: PORTFOLIO SOLVER & MULTI-INTERVENTION INTERACTIONS ── */}
        {activeTab === 'PORTFOLIO' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Interaction A+B Tester */}
            <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', marginBottom: 10 }}>
                Combined A+B Physical Interaction Testing
              </div>
              <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                <button
                  id="btn-test-interaction"
                  onClick={() => runInteractionTest('SEAWALL_CREST_RAISING', 'SUBSURFACE_DRAINAGE_ENLARGEMENT')}
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    background: 'rgba(0, 212, 255, 0.15)',
                    border: '1px solid rgba(0, 212, 255, 0.4)',
                    borderRadius: 8,
                    color: '#00d4ff',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Test Seawall + Drainage
                </button>
                <button
                  onClick={() => runInteractionTest('POROUS_PAVEMENT_RETROFIT', 'SUBSURFACE_DRAINAGE_ENLARGEMENT')}
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    background: 'rgba(168, 85, 247, 0.15)',
                    border: '1px solid rgba(168, 85, 247, 0.4)',
                    borderRadius: 8,
                    color: '#a855f7',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Test Porous + Drainage
                </button>
              </div>

              {interactionResult && (
                <div style={{ background: 'rgba(0,0,0,0.3)', padding: 10, borderRadius: 8, fontSize: 11 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ color: 'rgba(148,163,184,0.7)' }}>Interaction Classification:</span>
                    <b style={{ color: interactionResult.interaction_type === 'SUB_ADDITIVE_REDUNDANT' ? '#ffd93d' : '#00ff9d' }}>
                      {interactionResult.interaction_type}
                    </b>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={{ color: 'rgba(148,163,184,0.7)' }}>Interaction Delta:</span>
                    <b style={{ color: '#00d4ff' }}>{(interactionResult.interaction_delta * 100).toFixed(2)}%</b>
                  </div>
                  <div style={{ fontSize: 10.5, color: 'rgba(226,232,240,0.8)', lineHeight: 1.4 }}>
                    {interactionResult.scientific_explanation}
                  </div>
                </div>
              )}
            </div>

            {/* Portfolio Optimizer */}
            <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#00ff9d', textTransform: 'uppercase' }}>
                  Greedy Portfolio Solver
                </span>
                <span style={{ fontSize: 11, color: '#ffd93d', fontWeight: 800 }}>
                  Budget Cap: ₹{budgetCapCr} Cr
                </span>
              </div>
              <input
                id="input-portfolio-budget"
                type="range"
                min={2.0}
                max={30.0}
                step={1.0}
                value={budgetCapCr}
                onChange={e => setBudgetCapCr(Number(e.target.value))}
                style={{ width: '100%', accentColor: '#00ff9d', cursor: 'pointer', marginBottom: 12 }}
              />

              <button
                id="btn-solve-portfolio"
                onClick={runPortfolioSolver}
                style={{
                  width: '100%',
                  padding: '10px 16px',
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  border: 'none',
                  borderRadius: 10,
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: 'pointer',
                  marginBottom: 12
                }}
              >
                SOLVE OPTIMAL ADAPTATION PORTFOLIO
              </button>

              {portfolioResult && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 11 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', background: 'rgba(0,0,0,0.25)', padding: '6px 8px', borderRadius: 6 }}>
                    <span style={{ color: 'rgba(148,163,184,0.8)' }}>Allocated / Remaining:</span>
                    <b>₹{portfolioResult.total_allocated_cr} Cr / ₹{portfolioResult.remaining_budget_cr} Cr</b>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', background: 'rgba(0,0,0,0.25)', padding: '6px 8px', borderRadius: 6 }}>
                    <span style={{ color: 'rgba(148,163,184,0.8)' }}>Network Loss Reduction:</span>
                    <b style={{ color: '#00ff9d' }}>-{(portfolioResult.portfolio_expected_connectivity_loss_reduction * 100).toFixed(1)}%</b>
                  </div>
                  <div style={{ marginTop: 4, fontWeight: 700, color: '#00d4ff' }}>Selected Interventions ({portfolioResult.selected_interventions.length}):</div>
                  {portfolioResult.selected_interventions.map((s, idx) => (
                    <div key={idx} style={{ background: 'rgba(0,255,157,0.06)', border: '1px solid rgba(0,255,157,0.2)', padding: '6px 8px', borderRadius: 6 }}>
                      <div style={{ fontWeight: 700, color: '#fff' }}>{s.name}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'rgba(148,163,184,0.8)', fontSize: 10, marginTop: 2 }}>
                        <span>Cost: ₹{s.cost_cr} Cr</span>
                        <span style={{ color: '#00d4ff' }}>Gain: -{(s.marginal_gain * 100).toFixed(1)}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── FOOTER ── */}
      <div
        style={{
          padding: '12px 24px',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          background: 'rgba(0,0,0,0.4)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 10.5,
          color: 'rgba(148, 163, 184, 0.7)'
        }}
      >
        <span>⚡ ZERO ARBITRARY MULTIPLIERS ENFORCED</span>
        <span>IRC:SP:100 / CPWD DSR 2023 / MoRTH</span>
      </div>
    </div>
  );
};
