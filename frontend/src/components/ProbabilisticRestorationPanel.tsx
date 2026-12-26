import React, { useState, useMemo } from 'react';
import type {
  ProbabilisticRestorationPlan,
  ProbabilisticRestorationStep,
  ProbabilisticRestorationCandidate
} from '../types/probabilistic_restoration_types';

interface ProbabilisticRestorationPanelProps {
  plan?: ProbabilisticRestorationPlan | null;
  loading?: boolean;
  onSelectRoad?: (roadId: string) => void;
  onClose?: () => void;
  className?: string;
}

export const ProbabilisticRestorationPanel: React.FC<ProbabilisticRestorationPanelProps> = ({
  plan,
  loading = false,
  onSelectRoad,
  onClose,
  className
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SELECTED' | 'UNSELECTED'>('ALL');
  const [showCoverageModal, setShowCoverageModal] = useState(false);

  // Filter candidates
  const filteredCandidates = useMemo(() => {
    if (!plan) return [];
    let list = plan.all_evaluated_candidates && plan.all_evaluated_candidates.length > 0
      ? plan.all_evaluated_candidates
      : [
          ...plan.steps.map(s => ({
            road_id: s.road_id,
            road_name: s.road_name,
            corridor_id: s.corridor_id,
            highway_class: s.highway_class,
            length_km: 0.5,
            cost_inr: s.cost_inr,
            cost_cr: s.cost_cr,
            treatment_type: s.treatment_type,
            source_node: '',
            target_node: '',
            p_closure: 0.5,
            expected_delta_efficiency: s.marginal_expected_delta_efficiency,
            delta_efficiency_variance: 0,
            delta_efficiency_std: 0,
            delta_efficiency_p05: s.delta_efficiency_p05,
            delta_efficiency_p50: s.delta_efficiency_p50,
            delta_efficiency_p95: s.delta_efficiency_p95,
            benefit_cost_ratio: s.marginal_gain_per_cr,
            states_benefited_count: s.states_benefited_count,
            ensemble_size: plan.ensemble_size,
            selection_status: 'SELECTED' as const,
            priority_rank: s.step_number
          })),
          ...plan.unselected_candidates
        ];

    if (statusFilter !== 'ALL') {
      list = list.filter(c => c.selection_status === statusFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(c =>
        c.road_id.toLowerCase().includes(q) ||
        c.road_name.toLowerCase().includes(q) ||
        c.corridor_id.toLowerCase().includes(q) ||
        c.treatment_type.toLowerCase().includes(q)
      );
    }
    return list;
  }, [plan, statusFilter, searchQuery]);

  if (loading) {
    return (
      <div
        className={`probabilistic-restoration-panel ${className || ''}`}
        style={{
          background: 'rgba(7, 16, 34, 0.95)',
          borderRadius: '16px',
          padding: '24px',
          color: '#e0edff',
          border: '1px solid rgba(80, 160, 255, 0.2)',
          boxShadow: '0 12px 40px rgba(0, 0, 0, 0.6)',
          backdropFilter: 'blur(20px)',
          textAlign: 'center'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '40px 0' }}>
          <div style={{
            width: '24px',
            height: '24px',
            border: '3px solid rgba(56, 189, 248, 0.2)',
            borderTopColor: '#38bdf8',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite'
          }} />
          <span style={{ fontSize: '14px', fontWeight: 600, color: '#93c5fd' }}>
            Evaluating S=100 Monte Carlo Restoration Sequence (Wu et al. 2026)...
          </span>
        </div>
      </div>
    );
  }

  if (!plan) {
    return (
      <div
        className={`probabilistic-restoration-panel ${className || ''}`}
        style={{
          background: 'rgba(7, 16, 34, 0.95)',
          borderRadius: '16px',
          padding: '24px',
          color: '#94a3b8',
          border: '1px solid rgba(148, 163, 184, 0.2)',
          backdropFilter: 'blur(16px)',
          textAlign: 'center'
        }}
      >
        <p style={{ margin: 0, fontSize: '13px' }}>
          No probabilistic restoration plan computed yet. Select "Probabilistic Ensemble Sequencing" to evaluate.
        </p>
      </div>
    );
  }

  const isAvailable = plan.hazard_capability.probabilistic_restoration_status === 'AVAILABLE';

  return (
    <div
      className={`probabilistic-restoration-panel ${className || ''}`}
      style={{
        background: 'linear-gradient(180deg, rgba(8, 19, 41, 0.96) 0%, rgba(4, 10, 24, 0.98) 100%)',
        borderRadius: '16px',
        padding: '22px',
        color: '#f1f5f9',
        border: '1px solid rgba(56, 189, 248, 0.25)',
        boxShadow: '0 16px 48px rgba(0, 0, 0, 0.7)',
        backdropFilter: 'blur(24px)',
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif'
      }}
    >
      {/* 1. Header & Provenance */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '20px' }}>⚡</span>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#f8fafc', letterSpacing: '-0.01em' }}>
              Probabilistic Multi-Hazard Restoration Sequencing
            </h3>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 700,
                padding: '3px 8px',
                borderRadius: '6px',
                background: isAvailable ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                color: isAvailable ? '#4ade80' : '#f87171',
                border: `1px solid ${isAvailable ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
              }}
            >
              {isAvailable ? 'S=100 ENSEMBLE ACTIVE' : 'HAZARD UNAVAILABLE'}
            </span>
          </div>
          <p style={{ margin: '4px 0 0 0', fontSize: '11px', color: '#94a3b8', lineHeight: 1.4 }}>
            Wu et al. (2026) sequential greedy marginal restoration E[ΔE_r] / Cost_r across Cao et al. (2026) S={plan.ensemble_size} Bayesian MRF realizations.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            onClick={() => setShowCoverageModal(true)}
            style={{
              background: 'rgba(30, 41, 59, 0.7)',
              border: '1px solid rgba(148, 163, 184, 0.3)',
              borderRadius: '8px',
              color: '#93c5fd',
              fontSize: '11px',
              fontWeight: 600,
              padding: '6px 12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <span>🛡️</span>
            <span>Multi-Hazard Audit</span>
          </button>
          {onClose && (
            <button
              onClick={onClose}
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                border: 'none',
                borderRadius: '6px',
                color: '#94a3b8',
                cursor: 'pointer',
                fontSize: '16px',
                padding: '4px 8px'
              }}
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* 2. Key Performance Indicators HUD */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '12px',
          background: 'rgba(15, 23, 42, 0.65)',
          padding: '14px',
          borderRadius: '12px',
          border: '1px solid rgba(148, 163, 184, 0.15)'
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase' }}>Available Budget</span>
          <span style={{ fontSize: '17px', fontWeight: 800, color: '#38bdf8' }}>₹{plan.budget_cap_cr.toFixed(2)} Cr</span>
          <span style={{ fontSize: '10px', color: '#64748b' }}>Municipal Allocation</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase' }}>Allocated Capital</span>
          <span style={{ fontSize: '17px', fontWeight: 800, color: '#4ade80' }}>₹{plan.total_allocated_cr.toFixed(2)} Cr</span>
          <span style={{ fontSize: '10px', color: '#64748b' }}>Surplus: ₹{plan.remaining_budget_cr.toFixed(2)} Cr</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase' }}>Intact Baseline E(G0)</span>
          <span style={{ fontSize: '17px', fontWeight: 800, color: '#f8fafc' }}>{plan.baseline_intact_efficiency.toFixed(4)}</span>
          <span style={{ fontSize: '10px', color: '#64748b' }}>Latora-Marchiori</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase' }}>Disrupted E(G)</span>
          <span style={{ fontSize: '17px', fontWeight: 800, color: '#f87171' }}>{plan.disrupted_expected_efficiency.toFixed(4)}</span>
          <span style={{ fontSize: '10px', color: '#ef4444' }}>-{(plan.expected_connectivity_loss_pre * 100).toFixed(1)}% Loss</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase' }}>Post-Restoration E(G)</span>
          <span style={{ fontSize: '17px', fontWeight: 800, color: '#2dd4bf' }}>{plan.post_restoration_expected_efficiency.toFixed(4)}</span>
          <span style={{ fontSize: '10px', color: '#14b8a6' }}>+{(plan.expected_efficiency_gain_total).toFixed(4)} Gain</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase' }}>Recovery Ratio</span>
          <span style={{ fontSize: '17px', fontWeight: 800, color: '#fbbf24' }}>{plan.recovery_ratio_pct.toFixed(1)}%</span>
          <div style={{ width: '100%', height: '4px', background: 'rgba(255,255,255,0.1)', borderRadius: '2px', marginTop: '4px', overflow: 'hidden' }}>
            <div style={{ width: `${Math.min(100, plan.recovery_ratio_pct)}%`, height: '100%', background: 'linear-gradient(90deg, #f59e0b, #10b981)' }} />
          </div>
        </div>
      </div>

      {/* 3. Sequential Restoration Timeline */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <h4 style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: '#cbd5e1', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Sequential Dynamic Restoration Timeline ({plan.total_steps_executed} Projects Selected)
          </h4>
          <span style={{ fontSize: '11px', color: '#64748b' }}>
            Ordered dynamically by max E[ΔE_r] / Cost_r
          </span>
        </div>

        {plan.steps.length === 0 ? (
          <div style={{ padding: '16px', borderRadius: '8px', background: 'rgba(30, 41, 59, 0.4)', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
            No candidate corridors met the marginal recovery criteria within the provided budget.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {plan.steps.map((step) => (
              <div
                key={step.step_number}
                onClick={() => onSelectRoad && onSelectRoad(step.road_id)}
                style={{
                  background: 'rgba(15, 23, 42, 0.85)',
                  border: '1px solid rgba(56, 189, 248, 0.2)',
                  borderRadius: '10px',
                  padding: '12px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  cursor: onSelectRoad ? 'pointer' : 'default',
                  transition: 'transform 0.15s ease, border-color 0.15s ease'
                }}
                onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'rgba(56, 189, 248, 0.5)')}
                onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'rgba(56, 189, 248, 0.2)')}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span
                      style={{
                        background: 'linear-gradient(135deg, #0284c7, #0369a1)',
                        color: '#ffffff',
                        fontSize: '11px',
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: '6px',
                        boxShadow: '0 2px 8px rgba(2, 132, 199, 0.4)'
                      }}
                    >
                      Step #{step.step_number}
                    </span>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#f1f5f9' }}>{step.road_name}</span>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>({step.road_id})</span>
                    <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '4px', background: 'rgba(148, 163, 184, 0.15)', color: '#cbd5e1' }}>
                      {step.treatment_type}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '10px', color: '#94a3b8' }}>Cost</span>
                      <div style={{ fontSize: '13px', fontWeight: 700, color: '#38bdf8' }}>₹{step.cost_cr.toFixed(2)} Cr</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '10px', color: '#94a3b8' }}>Expected Gain E[ΔE]</span>
                      <div style={{ fontSize: '13px', fontWeight: 700, color: '#4ade80' }}>+{step.marginal_expected_delta_efficiency.toFixed(4)}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '10px', color: '#94a3b8' }}>Benefit/Cost</span>
                      <div style={{ fontSize: '13px', fontWeight: 700, color: '#fbbf24' }}>{step.marginal_gain_per_cr.toFixed(3)} / Cr</div>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: '#94a3b8', flexWrap: 'wrap', gap: '6px' }}>
                  <span style={{ fontStyle: 'italic', color: '#cbd5e1' }}>
                    {step.selection_rationale}
                  </span>
                  <span style={{ display: 'flex', gap: '10px' }}>
                    <span>90% CI: [{step.delta_efficiency_p05.toFixed(4)} - {step.delta_efficiency_p95.toFixed(4)}]</span>
                    <span>Benefited: {step.states_benefited_count}/{plan.ensemble_size} states</span>
                    <span style={{ color: '#38bdf8', fontWeight: 600 }}>Cumulative: {step.cumulative_network_recovery_pct}%</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Candidate Exploration Table */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '10px' }}>
          <h4 style={{ margin: 0, fontSize: '13px', fontWeight: 700, color: '#cbd5e1', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            All Evaluated Candidates ({filteredCandidates.length})
          </h4>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input
              type="text"
              placeholder="Search corridor..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                background: 'rgba(15, 23, 42, 0.8)',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                borderRadius: '6px',
                color: '#f8fafc',
                fontSize: '11px',
                padding: '5px 10px',
                outline: 'none',
                width: '140px'
              }}
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              style={{
                background: 'rgba(15, 23, 42, 0.8)',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                borderRadius: '6px',
                color: '#f8fafc',
                fontSize: '11px',
                padding: '5px 8px',
                outline: 'none'
              }}
            >
              <option value="ALL">All Status</option>
              <option value="SELECTED">Selected Only</option>
              <option value="UNSELECTED">Unselected Only</option>
            </select>
          </div>
        </div>

        <div
          style={{
            maxHeight: '260px',
            overflowY: 'auto',
            borderRadius: '8px',
            border: '1px solid rgba(148, 163, 184, 0.15)',
            background: 'rgba(11, 19, 38, 0.8)'
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: 'rgba(15, 23, 42, 0.9)', color: '#94a3b8', borderBottom: '1px solid rgba(148, 163, 184, 0.2)' }}>
                <th style={{ padding: '8px 12px' }}>Rank</th>
                <th style={{ padding: '8px 12px' }}>Corridor</th>
                <th style={{ padding: '8px 12px' }}>Treatment</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>Cost (₹Cr)</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>E[ΔE]</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>90% CI</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>Gain/₹Cr</th>
                <th style={{ padding: '8px 12px', textAlign: 'center' }}>States</th>
                <th style={{ padding: '8px 12px', textAlign: 'center' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredCandidates.map((c) => {
                const isSel = c.selection_status === 'SELECTED';
                return (
                  <tr
                    key={c.road_id}
                    onClick={() => onSelectRoad && onSelectRoad(c.road_id)}
                    style={{
                      borderBottom: '1px solid rgba(148, 163, 184, 0.08)',
                      background: isSel ? 'rgba(34, 197, 94, 0.05)' : 'transparent',
                      cursor: onSelectRoad ? 'pointer' : 'default'
                    }}
                  >
                    <td style={{ padding: '8px 12px', fontWeight: 700, color: isSel ? '#38bdf8' : '#64748b' }}>
                      #{c.priority_rank}
                    </td>
                    <td style={{ padding: '8px 12px' }}>
                      <div style={{ fontWeight: 600, color: '#f1f5f9' }}>{c.road_name}</div>
                      <div style={{ fontSize: '10px', color: '#64748b' }}>{c.road_id}</div>
                    </td>
                    <td style={{ padding: '8px 12px', color: '#cbd5e1' }}>{c.treatment_type}</td>
                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600, color: '#38bdf8' }}>
                      ₹{c.cost_cr.toFixed(2)}
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600, color: '#4ade80' }}>
                      +{c.expected_delta_efficiency.toFixed(4)}
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'right', color: '#94a3b8' }}>
                      [{c.delta_efficiency_p05.toFixed(4)} - {c.delta_efficiency_p95.toFixed(4)}]
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700, color: '#fbbf24' }}>
                      {c.benefit_cost_ratio.toFixed(3)}
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'center', color: '#cbd5e1' }}>
                      {c.states_benefited_count}/{c.ensemble_size}
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                      <span
                        style={{
                          fontSize: '9px',
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: '4px',
                          background: isSel ? 'rgba(34, 197, 94, 0.2)' : 'rgba(148, 163, 184, 0.15)',
                          color: isSel ? '#4ade80' : '#94a3b8'
                        }}
                      >
                        {c.selection_status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Multi-Hazard Coverage Audit Modal */}
      {showCoverageModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000
          }}
        >
          <div
            style={{
              background: 'rgba(15, 23, 42, 0.98)',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              borderRadius: '16px',
              padding: '24px',
              maxWidth: '600px',
              width: '90%',
              boxShadow: '0 24px 60px rgba(0,0,0,0.8)',
              color: '#f8fafc'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 800, color: '#38bdf8' }}>
                Multi-Hazard Probabilistic Restoration Audit
              </h4>
              <button
                onClick={() => setShowCoverageModal(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '18px', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: '12px', color: '#94a3b8', lineHeight: 1.5, marginBottom: '16px' }}>
              To prevent scientific fabrication, Resilio City strictly prohibits running Monte Carlo restoration sequencing on hazard models that lack calibrated probabilistic spatial ensembles.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '320px', overflowY: 'auto' }}>
              {[
                { hazard: 'FLOOD', status: 'AVAILABLE', detail: 'Cao et al. (2026) Bayesian MRF + Liu et al. (2026) Transport Ensemble (S=100 realizations).' },
                { hazard: 'EARTHQUAKE', status: 'NOT AVAILABLE', detail: 'Boore-Atkinson (2008) GMPE evaluates deterministic scenario shaking; S=100 stochastic graph ensemble uncalibrated.' },
                { hazard: 'CYCLONE', status: 'NOT AVAILABLE', detail: 'Holland (1980) parametric wind field operates deterministically; multi-realization wind ensemble uncalibrated.' },
                { hazard: 'WILDFIRE', status: 'NOT AVAILABLE', detail: 'Rothermel fire-spread model produces deterministic perimeter; stochastic ignition ensemble uncalibrated.' },
                { hazard: 'HEATWAVE', status: 'NOT AVAILABLE', detail: 'Thermal pavement softening evaluates scalar operational degradation without stochastic link severance.' },
                { hazard: 'LANDSLIDE', status: 'NOT AVAILABLE', detail: 'Deterministic factor-of-safety slope stability; geotechnical slip ensemble uncalibrated.' }
              ].map((item) => (
                <div
                  key={item.hazard}
                  style={{
                    padding: '10px 14px',
                    borderRadius: '8px',
                    background: 'rgba(30, 41, 59, 0.5)',
                    border: `1px solid ${item.status === 'AVAILABLE' ? 'rgba(34, 197, 94, 0.3)' : 'rgba(148, 163, 184, 0.15)'}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 700, fontSize: '12px', color: '#f1f5f9' }}>{item.hazard}</span>
                    <span
                      style={{
                        fontSize: '9px',
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: '4px',
                        background: item.status === 'AVAILABLE' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                        color: item.status === 'AVAILABLE' ? '#4ade80' : '#f87171'
                      }}
                    >
                      {item.status}
                    </span>
                  </div>
                  <span style={{ fontSize: '11px', color: '#94a3b8' }}>{item.detail}</span>
                </div>
              ))}
            </div>

            <div style={{ marginTop: '16px', textAlign: 'right' }}>
              <button
                onClick={() => setShowCoverageModal(false)}
                style={{
                  background: '#0284c7',
                  border: 'none',
                  borderRadius: '6px',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 600,
                  padding: '8px 16px',
                  cursor: 'pointer'
                }}
              >
                Close Audit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
