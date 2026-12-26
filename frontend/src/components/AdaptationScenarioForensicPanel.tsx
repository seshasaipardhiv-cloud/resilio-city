/**
 * RESILIO CITY — STAGE R10.1: ADAPTATION SCENARIO FORENSIC PANEL
 *
 * Master 5-Tab Forensic Drawer for Counterfactual Scenario Analysis:
 * 1. ⏱️ Timeline: 0–10 Year Interactive Scrubber with Play/Pause & Speed
 * 2. 📊 Comparison: Side-by-side Baseline vs Hazard vs Intervention vs Portfolio
 * 3. 💰 10-Yr ROI & Economics: Annual Discounted Cash Flows, NPV, BCR (NITI Aayog r=8%)
 * 4. 🎯 Decision Support: Objective-based Ranking (Zero False "Optimal" Claims)
 * 5. 📜 Provenance: IRC Standards, EurOtop (2018), CPWD DSR 2023, Citizen Lineage
 */

import React, { useState, useEffect, useCallback } from 'react';
import { AdaptationScenarioTimeline } from './AdaptationScenarioTimeline';
import { AdaptationScenarioComparison } from './AdaptationScenarioComparison';
import type {
  CounterfactualScenarioBundle,
  CounterfactualComparisonAtYear,
  DecisionSupportRanking,
  DecisionObjective,
  CounterfactualScenarioType
} from '../types/adaptation_scenario_types';

interface AdaptationScenarioForensicPanelProps {
  cityId: string;
  backendUrl: string;
  onClose: () => void;
  onTimeChange?: (year: number) => void;
  onScenarioChange?: (scenarioType: CounterfactualScenarioType, isOperational: boolean) => void;
}

export const AdaptationScenarioForensicPanel: React.FC<AdaptationScenarioForensicPanelProps> = ({
  cityId,
  backendUrl,
  onClose,
  onTimeChange,
  onScenarioChange
}) => {
  const [activeTab, setActiveTab] = useState<'TIMELINE' | 'COMPARISON' | 'ECONOMICS' | 'DECISION' | 'PROVENANCE'>('TIMELINE');
  const [currentYear, setCurrentYear] = useState<number>(5);
  const [activeScenarioType, setActiveScenarioType] = useState<CounterfactualScenarioType>('PORTFOLIO');
  const [selectedObjective, setSelectedObjective] = useState<DecisionObjective>('MAXIMIZE_NETWORK_RECOVERY');
  const [discountRate, setDiscountRate] = useState<number>(0.08);

  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [bundle, setBundle] = useState<CounterfactualScenarioBundle | null>(null);
  const [comparison, setComparison] = useState<CounterfactualComparisonAtYear | null>(null);
  const [decisionRanking, setDecisionRanking] = useState<DecisionSupportRanking | null>(null);

  // Fetch full scenario bundle
  const fetchBundle = useCallback(() => {
    setLoading(true);
    setErrorMsg(null);
    fetch(`${backendUrl}/api/cities/${cityId}/adaptation/scenarios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hazardScenario: 'cyclone_storm_surge_cascade',
        discountRate
      })
    })
      .then(res => res.json())
      .then(data => {
        setLoading(false);
        if (data.success && data.bundle) {
          setBundle(data.bundle);
        } else {
          setErrorMsg(data.message || 'Failed to generate counterfactual scenario bundle.');
        }
      })
      .catch(err => {
        setLoading(false);
        setErrorMsg(`API connection error: ${err.message}`);
      });
  }, [backendUrl, cityId, discountRate]);

  useEffect(() => {
    fetchBundle();
  }, [fetchBundle]);

  // Fetch comparison at selected year
  useEffect(() => {
    if (!bundle) return;
    fetch(`${backendUrl}/api/cities/${cityId}/adaptation/scenarios/compare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bundle,
        year: currentYear
      })
    })
      .then(r => r.json())
      .then(d => {
        if (d.success) setComparison(d);
      })
      .catch(() => {});
  }, [backendUrl, cityId, bundle, currentYear]);

  // Fetch decision support ranking
  useEffect(() => {
    if (!bundle) return;
    fetch(`${backendUrl}/api/cities/${cityId}/adaptation/scenarios/decision-support`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bundle,
        objective: selectedObjective
      })
    })
      .then(r => r.json())
      .then(d => {
        if (d.success) setDecisionRanking(d);
      })
      .catch(() => {});
  }, [backendUrl, cityId, bundle, selectedObjective]);

  // Notify parent on year or scenario change
  const handleYearChange = (year: number) => {
    setCurrentYear(year);
    if (onTimeChange) onTimeChange(year);
    if (bundle && onScenarioChange) {
      const activeScen = getActiveScenario(bundle, activeScenarioType);
      const isOp = activeScen?.timeline_slices[year]?.is_operational ?? false;
      onScenarioChange(activeScenarioType, isOp);
    }
  };

  const handleScenarioChange = (scenType: CounterfactualScenarioType) => {
    setActiveScenarioType(scenType);
    if (bundle && onScenarioChange) {
      const activeScen = getActiveScenario(bundle, scenType);
      const isOp = activeScen?.timeline_slices[currentYear]?.is_operational ?? false;
      onScenarioChange(scenType, isOp);
    }
  };

  const getActiveScenario = (b: CounterfactualScenarioBundle, type: CounterfactualScenarioType) => {
    switch (type) {
      case 'BASELINE': return b.scenarios.baseline;
      case 'HAZARD_UNMITIGATED': return b.scenarios.hazard_unmitigated;
      case 'SINGLE_INTERVENTION': return b.scenarios.single_intervention;
      case 'MULTI_INTERVENTION': return b.scenarios.multi_intervention;
      case 'PORTFOLIO':
      default: return b.scenarios.portfolio;
    }
  };

  const activeScen = bundle ? getActiveScenario(bundle, activeScenarioType) : null;
  const activeSlice = activeScen?.timeline_slices[currentYear];

  return (
    <div
      id="adaptation-scenario-forensic-panel"
      style={{
        position: 'fixed',
        top: 0,
        right: 0,
        width: 660,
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
          padding: '16px 22px',
          borderBottom: '1px solid rgba(0, 212, 255, 0.15)',
          background: 'linear-gradient(135deg, rgba(0, 212, 255, 0.08) 0%, rgba(16, 185, 129, 0.05) 100%)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 24 }}>⏱️</span>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontWeight: 900, fontSize: 16, color: '#00d4ff', letterSpacing: 0.5 }}>
                COUNTERFACTUAL SCENARIO ENGINE
              </span>
              <span
                id="badge-r10-1"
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
                STAGE R10.1
              </span>
            </div>
            <div style={{ fontSize: 11, color: 'rgba(148, 163, 184, 0.8)', marginTop: 2 }}>
              5 Comparative Scenarios · 0–10 Yr Horizon · S=100 Monte Carlo · {cityId}
            </div>
          </div>
        </div>

        <button
          id="btn-close-scenario-panel"
          onClick={onClose}
          style={{
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.15)',
            borderRadius: 8,
            color: '#94a3b8',
            width: 32,
            height: 32,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            fontSize: 16,
            transition: 'all 0.2s'
          }}
        >
          ✕
        </button>
      </div>

      {/* ── SCENARIO SELECTOR BAR ── */}
      <div
        style={{
          display: 'flex',
          background: 'rgba(0, 0, 0, 0.4)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          padding: '6px 12px',
          gap: 6,
          overflowX: 'auto'
        }}
      >
        {[
          { id: 'BASELINE', label: '🏙️ Baseline' },
          { id: 'HAZARD_UNMITIGATED', label: '⚠️ Unmitigated Shock' },
          { id: 'SINGLE_INTERVENTION', label: '🛡️ Single Asset' },
          { id: 'MULTI_INTERVENTION', label: '⚡ A+B Combined' },
          { id: 'PORTFOLIO', label: '🏆 Portfolio' }
        ].map(scen => (
          <button
            key={scen.id}
            id={`btn-select-scenario-${scen.id.toLowerCase()}`}
            onClick={() => handleScenarioChange(scen.id as any)}
            style={{
              flex: 1,
              padding: '6px 8px',
              fontSize: 11,
              fontWeight: 700,
              background: activeScenarioType === scen.id ? 'rgba(0, 212, 255, 0.2)' : 'rgba(255, 255, 255, 0.04)',
              border: activeScenarioType === scen.id ? '1px solid #00d4ff' : '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: 6,
              color: activeScenarioType === scen.id ? '#00d4ff' : '#94a3b8',
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            {scen.label}
          </button>
        ))}
      </div>

      {/* ── TABS TOOLBAR ── */}
      <div
        style={{
          display: 'flex',
          background: 'rgba(0,0,0,0.25)',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          padding: '4px 12px',
          gap: 6
        }}
      >
        {[
          { id: 'TIMELINE', label: '⏱️ Timeline' },
          { id: 'COMPARISON', label: '📊 Comparison' },
          { id: 'ECONOMICS', label: '💰 10-Yr Cash Flow' },
          { id: 'DECISION', label: '🎯 Decision Support' },
          { id: 'PROVENANCE', label: '📜 Provenance' }
        ].map(tab => (
          <button
            key={tab.id}
            id={`tab-scenario-${tab.id.toLowerCase()}`}
            onClick={() => setActiveTab(tab.id as any)}
            style={{
              flex: 1,
              padding: '8px 4px',
              fontSize: 11,
              fontWeight: 700,
              background: activeTab === tab.id ? 'rgba(16, 185, 129, 0.2)' : 'transparent',
              border: activeTab === tab.id ? '1px solid rgba(16, 185, 129, 0.5)' : '1px solid transparent',
              borderRadius: 8,
              color: activeTab === tab.id ? '#10b981' : 'rgba(148, 163, 184, 0.7)',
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
      <div style={{ flex: 1, overflowY: 'auto', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {errorMsg && (
          <div style={{ background: 'rgba(255, 59, 107, 0.15)', border: '1px solid #ff3b6b', borderRadius: 10, padding: 12, fontSize: 12, color: '#ff3b6b' }}>
            ⚠️ {errorMsg}
          </div>
        )}

        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#00d4ff', fontSize: 13 }}>
            Generating counterfactual scenario bundle across 10-year horizon...
          </div>
        ) : (
          <>
            {/* TAB 1: TIMELINE */}
            {activeTab === 'TIMELINE' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {activeScen && (
                  <AdaptationScenarioTimeline
                    currentYear={currentYear}
                    timelineSlices={activeScen.timeline_slices}
                    onYearChange={handleYearChange}
                    scenarioTitle={activeScen.title}
                    isOperational={activeSlice?.is_operational}
                  />
                )}

                {/* Selected Year Metrics Card */}
                {activeSlice && (
                  <div
                    style={{
                      background: 'rgba(10, 16, 32, 0.8)',
                      border: '1px solid rgba(0, 212, 255, 0.2)',
                      borderRadius: 12,
                      padding: 16,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#00d4ff', display: 'flex', justifyContent: 'space-between' }}>
                      <span>Year {currentYear} State Summary</span>
                      <span style={{ fontSize: 11, color: activeSlice.is_operational ? '#00ff9d' : '#f59e0b' }}>
                        {activeSlice.phase}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                      <div style={{ background: 'rgba(0,0,0,0.3)', padding: 10, borderRadius: 8 }}>
                        <div style={{ fontSize: 10, color: 'rgba(148, 163, 184, 0.7)' }}>E[C_loss]</div>
                        <div style={{ fontSize: 16, fontWeight: 900, color: '#00ff9d' }}>
                          {(activeSlice.network_state.network_expected_connectivity_loss * 100).toFixed(1)}%
                        </div>
                        <div style={{ fontSize: 9, color: 'rgba(148, 163, 184, 0.5)' }}>
                          [{ (activeSlice.network_state.network_connectivity_p05 * 100).toFixed(1) }% – { (activeSlice.network_state.network_connectivity_p95 * 100).toFixed(1) }%]
                        </div>
                      </div>

                      <div style={{ background: 'rgba(0,0,0,0.3)', padding: 10, borderRadius: 8 }}>
                        <div style={{ fontSize: 10, color: 'rgba(148, 163, 184, 0.7)' }}>Restoration Req.</div>
                        <div style={{ fontSize: 16, fontWeight: 900, color: '#00d4ff' }}>
                          ₹{activeSlice.restoration_implication.required_budget_cr} Cr
                        </div>
                        <div style={{ fontSize: 9, color: '#00ff9d' }}>
                          Saved: ₹{activeSlice.restoration_implication.avoided_restoration_budget_cr} Cr
                        </div>
                      </div>

                      <div style={{ background: 'rgba(0,0,0,0.3)', padding: 10, borderRadius: 8 }}>
                        <div style={{ fontSize: 10, color: 'rgba(148, 163, 184, 0.7)' }}>Running BCR</div>
                        <div style={{ fontSize: 16, fontWeight: 900, color: activeSlice.economic_state.running_bcr >= 1.0 ? '#00ff9d' : '#f59e0b' }}>
                          {activeSlice.economic_state.running_bcr}
                        </div>
                        <div style={{ fontSize: 9, color: 'rgba(148, 163, 184, 0.5)' }}>
                          NPV: ₹{activeSlice.economic_state.running_npv_cr} Cr
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: COMPARISON */}
            {activeTab === 'COMPARISON' && (
              <AdaptationScenarioComparison
                comparisonData={comparison}
                selectedYear={currentYear}
                onSelectScenario={handleScenarioChange}
                activeScenarioType={activeScenarioType}
              />
            )}

            {/* TAB 3: ECONOMICS */}
            {activeTab === 'ECONOMICS' && activeScen && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#00d4ff' }}>
                    💰 10-Year Discounted Cash Flow Schedule
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'rgba(148, 163, 184, 0.8)' }}>
                    <span>Discount Rate:</span>
                    {[0.06, 0.08, 0.10].map(r => (
                      <button
                        key={r}
                        id={`btn-discount-rate-${r * 100}`}
                        onClick={() => setDiscountRate(r)}
                        style={{
                          background: discountRate === r ? 'rgba(0, 212, 255, 0.25)' : 'rgba(255, 255, 255, 0.05)',
                          border: discountRate === r ? '1px solid #00d4ff' : '1px solid rgba(255, 255, 255, 0.1)',
                          borderRadius: 4,
                          padding: '2px 6px',
                          color: discountRate === r ? '#00d4ff' : '#94a3b8',
                          fontSize: 10,
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {(r * 100).toFixed(0)}%{r === 0.08 ? ' (NITI)' : ''}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ overflowX: 'auto', background: 'rgba(8, 14, 28, 0.9)', borderRadius: 10, border: '1px solid rgba(255, 255, 255, 0.1)', padding: 12 }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(0, 212, 255, 0.3)', color: '#94a3b8' }}>
                        <th style={{ padding: '6px 8px' }}>Yr</th>
                        <th style={{ padding: '6px 8px' }}>Phase</th>
                        <th style={{ padding: '6px 8px' }}>CAPEX</th>
                        <th style={{ padding: '6px 8px' }}>OPEX</th>
                        <th style={{ padding: '6px 8px' }}>Avoided Loss</th>
                        <th style={{ padding: '6px 8px' }}>Cum. Cost (Disc.)</th>
                        <th style={{ padding: '6px 8px' }}>Cum. Benefit (Disc.)</th>
                        <th style={{ padding: '6px 8px' }}>NPV</th>
                        <th style={{ padding: '6px 8px' }}>BCR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeScen.timeline_slices.map((slice) => (
                        <tr
                          key={slice.year}
                          style={{
                            borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                            background: slice.year === currentYear ? 'rgba(0, 212, 255, 0.1)' : 'transparent'
                          }}
                        >
                          <td style={{ padding: '8px', fontWeight: 800 }}>Y{slice.year}</td>
                          <td style={{ padding: '8px', fontSize: 10, color: slice.is_operational ? '#00ff9d' : '#f59e0b' }}>
                            {slice.is_operational ? 'OP' : 'CONST'}
                          </td>
                          <td style={{ padding: '8px' }}>{slice.economic_state.annual_capex_cr > 0 ? `₹${slice.economic_state.annual_capex_cr} Cr` : '—'}</td>
                          <td style={{ padding: '8px' }}>{slice.economic_state.annual_opex_cr > 0 ? `₹${slice.economic_state.annual_opex_cr} Cr` : '—'}</td>
                          <td style={{ padding: '8px', color: '#00ff9d' }}>{slice.economic_state.annual_avoided_loss_cr > 0 ? `₹${slice.economic_state.annual_avoided_loss_cr} Cr` : '—'}</td>
                          <td style={{ padding: '8px' }}>₹{slice.economic_state.cumulative_cost_discounted_cr} Cr</td>
                          <td style={{ padding: '8px', color: '#00ff9d' }}>₹{slice.economic_state.cumulative_benefit_discounted_cr} Cr</td>
                          <td style={{ padding: '8px', color: slice.economic_state.running_npv_cr >= 0 ? '#00ff9d' : '#f87171' }}>
                            ₹{slice.economic_state.running_npv_cr} Cr
                          </td>
                          <td style={{ padding: '8px', fontWeight: 700, color: slice.economic_state.running_bcr >= 1.0 ? '#00ff9d' : '#f59e0b' }}>
                            {slice.economic_state.running_bcr}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 4: DECISION SUPPORT */}
            {activeTab === 'DECISION' && decisionRanking && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#00d4ff' }}>
                    🎯 Objective-Based Scenario Ranking
                  </div>
                  <div style={{ fontSize: 11, color: 'rgba(148, 163, 184, 0.8)', marginTop: 2 }}>
                    Select decision criteria to rank strategies without arbitrary heuristics.
                  </div>
                </div>

                {/* Objective Selector */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {[
                    { id: 'MAXIMIZE_NETWORK_RECOVERY', label: 'Max Recovery' },
                    { id: 'MINIMIZE_CAPITAL_COST', label: 'Min Capital' },
                    { id: 'MAXIMIZE_GAIN_PER_CR', label: 'Max Gain / ₹Cr' },
                    { id: 'MINIMIZE_CONNECTIVITY_LOSS', label: 'Min Disruption' },
                    { id: 'MAXIMIZE_LIFECYCLE_BENEFIT', label: 'Max 10-Yr NPV' }
                  ].map(obj => (
                    <button
                      key={obj.id}
                      id={`btn-obj-${obj.id.toLowerCase()}`}
                      onClick={() => setSelectedObjective(obj.id as any)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 700,
                        background: selectedObjective === obj.id ? 'rgba(0, 212, 255, 0.25)' : 'rgba(255, 255, 255, 0.05)',
                        border: selectedObjective === obj.id ? '1px solid #00d4ff' : '1px solid rgba(255, 255, 255, 0.1)',
                        color: selectedObjective === obj.id ? '#00d4ff' : '#94a3b8',
                        cursor: 'pointer'
                      }}
                    >
                      {obj.label}
                    </button>
                  ))}
                </div>

                <div style={{ fontSize: 11, color: '#cbd5e1', background: 'rgba(0,0,0,0.3)', padding: 10, borderRadius: 8 }}>
                  📌 <strong>Priority:</strong> {decisionRanking.objective_description}
                </div>

                {/* Ranked Cards */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {decisionRanking.ranked_scenarios.map((scen) => (
                    <div
                      key={scen.rank}
                      style={{
                        background: scen.rank === 1 ? 'linear-gradient(135deg, rgba(0, 255, 157, 0.08) 0%, rgba(0, 212, 255, 0.05) 100%)' : 'rgba(10, 16, 32, 0.7)',
                        border: scen.rank === 1 ? '1px solid rgba(0, 255, 157, 0.4)' : '1px solid rgba(255, 255, 255, 0.08)',
                        borderRadius: 10,
                        padding: '12px 14px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            style={{
                              background: scen.rank === 1 ? '#00ff9d' : '#94a3b8',
                              color: '#040812',
                              borderRadius: '50%',
                              width: 20,
                              height: 20,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 11,
                              fontWeight: 900
                            }}
                          >
                            {scen.rank}
                          </span>
                          <span style={{ fontWeight: 800, fontSize: 12, color: scen.rank === 1 ? '#00ff9d' : '#e2e8f0' }}>
                            {scen.title}
                          </span>
                        </div>

                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: 12, fontWeight: 900, color: '#00d4ff' }}>
                            {typeof scen.score_metric_value === 'number' ? scen.score_metric_value.toFixed(2) : scen.score_metric_value}
                          </span>
                          <span style={{ fontSize: 9, color: 'rgba(148, 163, 184, 0.7)', marginLeft: 4 }}>
                            {scen.score_metric_unit}
                          </span>
                        </div>
                      </div>

                      <div style={{ fontSize: 11, color: 'rgba(203, 213, 225, 0.85)', lineHeight: 1.4 }}>
                        {scen.tradeoff_summary}
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ fontSize: 10, color: 'rgba(148, 163, 184, 0.6)', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 8 }}>
                  ⚠️ {decisionRanking.caveat_disclaimer}
                </div>
              </div>
            )}

            {/* TAB 5: PROVENANCE */}
            {activeTab === 'PROVENANCE' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#00d4ff' }}>
                  📜 Statutory Engineering Standards & Provenance
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[
                    { standard: 'IRC:SP:100-2014', title: 'Indian Roads Congress: Permeable Pavements Guidelines', eq: 'S_res = h_res * n; w_eff = max(0, w - S_res)' },
                    { standard: 'IRC:SP:42-2014', title: 'Guidelines on Road Drainage & CPWD Storm Water Drainage', eq: 'Q = (1/n) * A * R^(2/3) * S_0^(1/2)' },
                    { standard: 'EurOtop (2018)', title: 'Overtopping of Sea Defences / Battjes & Janssen (1978)', eq: 'q = sqrt(g * H_s0^3) * 0.067 / sqrt(tan alpha) ...' },
                    { standard: 'CPWD DSR 2023', title: 'Delhi Schedule of Rates Item 16.2 / Road Reconstruction Rates', eq: 'Avoided Direct Destruction Loss Basis: ₹18,000 / linear meter' },
                    { standard: 'NITI Aayog / MoF', title: 'Social Infrastructure Discount Rate Guidelines (2020)', eq: 'r = 8.0% official statutory social discount rate' }
                  ].map((p, idx) => (
                    <div key={idx} style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 8, padding: '10px 12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 800, fontSize: 11, color: '#00ff9d' }}>{p.standard}</span>
                        <span style={{ fontSize: 9, background: 'rgba(0, 212, 255, 0.15)', color: '#00d4ff', padding: '1px 5px', borderRadius: 4 }}>DIRECT</span>
                      </div>
                      <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>{p.title}</div>
                      <div style={{ fontSize: 10, fontFamily: 'monospace', color: '#94a3b8', marginTop: 4, background: 'rgba(0,0,0,0.4)', padding: '4px 6px', borderRadius: 4 }}>
                        {p.eq}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
