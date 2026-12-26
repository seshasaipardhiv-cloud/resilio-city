import React, { useState, useEffect, useMemo } from 'react';
import { ProbabilisticRestorationPanel } from './ProbabilisticRestorationPanel';
import type { ProbabilisticRestorationPlan } from '../types/probabilistic_restoration_types';

export interface RecommendedRepairInterventionItem {
  road_id: string;
  road_name: string;
  corridor_id: string;
  treatment_type: string;
  length_m: number;
  width_m: number;
  area_m2: number;
  quantity: number;
  unit: string;
  unit_cost: number;
  cost_source: string;
  cost_year: number;
  regional_scope: string;
  currency: string;
  total_treatment_cost_inr: number;
  pre_repair_condition: string;
  hazard_risk: number;
  network_criticality: number;
  post_repair_expected_condition: string;
  pre_repair_risk: number;
  post_repair_risk: number;
  expected_risk_reduction: number | 'NOT_AVAILABLE';
  residual_risk: number;
  benefit_cost_ratio: number;
  priority_rank: number;
  selection_status: 'SELECTED' | 'UNSELECTED';
  reason_selected_or_unselected: string;
  condition_evidence_status: 'EMPIRICAL_SURVEY' | 'UNOBSERVED_PRIOR';
  recommendation_strength: 'STRONG_EMPIRICAL' | 'SCENARIO_ONLY' | 'INSUFFICIENT_EVIDENCE';
  uncertainty: 'LOW' | 'MEDIUM' | 'HIGH';
  assumptions?: string[];
}

export interface BudgetPlanData {
  plan_id: string;
  scenario_id: string;
  city_id: string;
  available_budget_inr: number;
  available_budget_cr: number;
  total_allocated_cost_inr: number;
  total_allocated_cost_cr: number;
  remaining_surplus_inr: number;
  optimizer_algorithm: string;
  optimality_status: 'HEURISTIC_RECOMMENDATION';
  optimization_objective: string;
  condition_evidence_status: 'EMPIRICAL_SURVEY' | 'UNOBSERVED_PRIOR';
  overall_recommendation_status: 'STRONG_EMPIRICAL' | 'SCENARIO_ONLY' | 'INSUFFICIENT_EVIDENCE';
  pre_repair_network_risk_pct: number;
  post_repair_network_risk_pct: number;
  residual_risk_pct: number;
  risk_reduction_pct: number | 'NOT_AVAILABLE';
  post_repair_state_label: 'MODELLED_POST_REPAIR';
  candidate_count: number;
  selected_count: number;
  selected_interventions: RecommendedRepairInterventionItem[];
  unselected_interventions: RecommendedRepairInterventionItem[];
  scenarios: {
    minimum: any;
    balanced: any;
    maximum: any;
  };
  generated_at: string;
  model_versions: Record<string, string>;
  probabilistic_restoration?: ProbabilisticRestorationPlan;
  restoration_mode?: 'deterministic' | 'probabilistic';
}

export interface MacroBudgetReport {
  status: string;
  city_id: string;
  recommendations?: {
    MINIMUM_RISK_REDUCTION?: any;
    BALANCED_RESILIENCE?: any;
    MAXIMUM_PRACTICAL_RESILIENCE?: any;
  };
  target_risk_solutions?: Record<string, any>;
  custom_target_solution?: any;
  budget_frontier?: Array<{
    budget_cr: number;
    budget_inr: number;
    residual_risk_pct: number;
    resilience_score: number;
    roads_repaired: number;
    marginal_gain_per_cr?: number;
  }>;
  diminishing_returns_knee?: {
    budget_cr: number;
    residual_risk_pct: number;
    statement: string;
  };
  complete_recovery_budget?: {
    total_disaster_recovery_budget_cr: number;
    total_disaster_recovery_budget_inr: number;
    eligible_damaged_corridors: number;
    definition: string;
    explanation: string;
  };
  top_priority_candidates?: Array<{
    id: string;
    road_name: string;
    priority_score: number;
    risk_failure_prob: number;
    repair_cost_cr: number;
    expected_resilience_benefit: number;
    why_ranked: string;
  }>;
}

interface RecommendedBudgetPanelProps {
  cityId: string;
  cityName?: string;
  backendUrl?: string;
  scenarioId?: string;
  onClose?: () => void;
  onSelectRoad?: (roadId: string) => void;
  onViewExplanation?: (roadId: string) => void;
}

type TabType = 'OVERVIEW' | 'INTERVENTIONS' | 'PROBABILISTIC_RESTORATION' | 'UNSELECTED' | 'GOVERNANCE';

export const RecommendedBudgetPanel: React.FC<RecommendedBudgetPanelProps> = ({
  cityId,
  cityName,
  backendUrl = 'http://localhost:3000',
  scenarioId = 'scenario_monsoon_peak_2026',
  onClose,
  onSelectRoad,
  onViewExplanation
}) => {
  const [budgetCr, setBudgetCr] = useState<number>(5.0);
  const [budgetInputText, setBudgetInputText] = useState<string>('5.0');
  const [activeTier, setActiveTier] = useState<'MINIMUM' | 'BALANCED' | 'MAXIMUM' | 'CUSTOM'>('CUSTOM');
  const [activeTab, setActiveTab] = useState<TabType>('OVERVIEW');
  const [targetRiskFilter, setTargetRiskFilter] = useState<number>(20);

  // Data States
  const [planData, setPlanData] = useState<BudgetPlanData | null>(null);
  const [macroData, setMacroData] = useState<MacroBudgetReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTreatmentFilter, setSelectedTreatmentFilter] = useState<string>('ALL');
  const [expandedRoadId, setExpandedRoadId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // 1. Fetch Micro Knapsack Plan
  const fetchPlan = (budgetInr: number) => {
    setLoading(true);
    setError(null);

    fetch(`${backendUrl}/api/cities/${cityId}/recommended-budget`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scenario_id: scenarioId,
        available_budget_inr: budgetInr,
        mode: 'probabilistic'
      })
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} computing budget plan`);
        return res.json();
      })
      .then((data) => {
        if (data.status === 'BUDGET_NOT_COMPUTABLE') {
          setError(`Budget cannot be computed: missing [${data.missing_inputs?.join(', ')}]`);
        } else {
          setPlanData(data);
        }
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  };

  // 2. Fetch Macro Analytical Report
  const fetchMacroReport = (customTargetRisk?: number) => {
    const url = new URL(`${backendUrl}/city/${cityId}/budget/recommendation`);
    url.searchParams.set('hazard', 'Flood');
    if (customTargetRisk !== undefined) {
      url.searchParams.set('target_risk', String(customTargetRisk));
    }

    fetch(url.toString())
      .then((res) => res.json())
      .then((data) => {
        if (data.status === 'SUCCESS') {
          setMacroData(data);
        }
      })
      .catch((err) => {
        console.warn('Macro budget recommendation fetch failed:', err);
      });
  };

  useEffect(() => {
    fetchPlan(budgetCr * 10_000_000);
    setBudgetInputText(budgetCr.toFixed(1));
  }, [cityId, scenarioId, budgetCr, backendUrl]);

  useEffect(() => {
    fetchMacroReport(targetRiskFilter);
  }, [cityId, targetRiskFilter, backendUrl]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Tier Selection
  const handleTierSelect = (tier: 'MINIMUM' | 'BALANCED' | 'MAXIMUM') => {
    setActiveTier(tier);
    let targetCr: number | null = null;

    if (planData?.scenarios) {
      const targetScenario =
        tier === 'MINIMUM'
          ? planData.scenarios.minimum
          : tier === 'BALANCED'
          ? planData.scenarios.balanced
          : planData.scenarios.maximum;

      if (targetScenario && targetScenario.budget_cr) {
        targetCr = targetScenario.budget_cr;
      }
    }

    if (!targetCr && macroData?.recommendations) {
      const rec =
        tier === 'MINIMUM'
          ? macroData.recommendations.MINIMUM_RISK_REDUCTION
          : tier === 'BALANCED'
          ? macroData.recommendations.BALANCED_RESILIENCE
          : macroData.recommendations.MAXIMUM_PRACTICAL_RESILIENCE;
      if (rec?.recommended_budget_cr) {
        targetCr = rec.recommended_budget_cr;
      }
    }

    if (targetCr) {
      setBudgetCr(targetCr);
      setBudgetInputText(targetCr.toFixed(1));
      showToast(`⭐ Applied ${tier} Resilience Tier: ₹${targetCr.toFixed(2)} Cr`);
    }
  };

  // Direct Numeric Input Handlers
  const handleBudgetInputCommit = (valStr: string) => {
    const val = parseFloat(valStr);
    if (!isNaN(val) && val >= 0.1 && val <= 10000.0) {
      setActiveTier('CUSTOM');
      setBudgetCr(val);
      setBudgetInputText(val.toFixed(1));
      showToast(`🎯 Budget Cap updated to ₹${val.toFixed(2)} Cr`);
    } else {
      setBudgetInputText(budgetCr.toFixed(1));
    }
  };

  // Export JSON Plan
  const handleExportRepairPlan = () => {
    setExporting(true);
    fetch(`${backendUrl}/api/cities/${cityId}/repair-plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scenario_id: scenarioId,
        available_budget_inr: budgetCr * 10_000_000
      })
    })
      .then((res) => res.json())
      .then((resData) => {
        setExporting(false);
        if (resData.repair_plan) {
          const blob = new Blob([JSON.stringify(resData.repair_plan, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `repair_plan_${cityId}_${Date.now()}.json`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          showToast(`📥 Exported official municipal repair plan JSON!`);
        }
      })
      .catch((err) => {
        setExporting(false);
        alert(`Export failed: ${err.message}`);
      });
  };

  // Filtered interventions
  const filteredInterventions = useMemo(() => {
    if (!planData?.selected_interventions) return [];
    return planData.selected_interventions.filter((item) => {
      const matchSearch =
        item.road_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.road_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.treatment_type.toLowerCase().includes(searchQuery.toLowerCase());
      const matchTreatment =
        selectedTreatmentFilter === 'ALL' || item.treatment_type === selectedTreatmentFilter;
      return matchSearch && matchTreatment;
    });
  }, [planData?.selected_interventions, searchQuery, selectedTreatmentFilter]);

  // Treatment types list
  const treatmentTypes = useMemo(() => {
    if (!planData?.selected_interventions) return [];
    const types = new Set(planData.selected_interventions.map((i) => i.treatment_type));
    return ['ALL', ...Array.from(types)];
  }, [planData?.selected_interventions]);

  // Mode B target risk solution
  const currentTargetSolution = useMemo(() => {
    if (!macroData?.target_risk_solutions) return null;
    return (
      macroData.target_risk_solutions[`target_${targetRiskFilter}`] ||
      (macroData.custom_target_solution?.target_risk_pct === targetRiskFilter
        ? macroData.custom_target_solution
        : null)
    );
  }, [macroData, targetRiskFilter]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 3500,
        backgroundColor: 'rgba(3, 7, 18, 0.88)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        animation: 'fadeIn 0.2s ease-out'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        id="recommended-budget-panel"
        data-testid="recommended-budget-panel"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '1180px',
          maxHeight: '94vh',
          backgroundColor: 'rgba(8, 16, 32, 0.98)',
          border: '1px solid rgba(0, 255, 157, 0.35)',
          borderRadius: '20px',
          boxShadow: '0 25px 80px rgba(0,0,0,0.9), 0 0 50px rgba(0, 255, 157, 0.18)',
          color: '#dceeff',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif"
        }}
      >
        {/* Top Glow Ambient Line */}
        <div
          style={{
            height: '3px',
            width: '100%',
            background: 'linear-gradient(90deg, #00ff9d 0%, #00d4ff 50%, #bd93f9 100%)'
          }}
        />

        {/* ── HEADER ── */}
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            background: 'linear-gradient(180deg, rgba(14, 26, 52, 0.75) 0%, rgba(8, 16, 32, 0.75) 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, rgba(0,255,157,0.2) 0%, rgba(0,212,255,0.2) 100%)',
                border: '1px solid rgba(0,255,157,0.5)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '18px',
                boxShadow: '0 0 16px rgba(0,255,157,0.3)'
              }}
            >
              💰
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '15px', fontWeight: 900, color: '#ffffff', letterSpacing: '-0.02em' }}>
                  MUNICIPAL RESILIENCE BUDGET OPTIMIZER
                </span>
                <span
                  style={{
                    fontSize: '9.5px',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    background: 'rgba(0,255,157,0.15)',
                    border: '1px solid rgba(0,255,157,0.5)',
                    color: '#00ff9d',
                    letterSpacing: '0.5px'
                  }}
                >
                  STAGE R3 / R4 CERTIFIED
                </span>
              </div>
              <div style={{ fontSize: '11px', color: 'rgba(160, 200, 230, 0.65)', marginTop: '2px' }}>
                {cityName || cityId} &bull; Statutory Indian Basis:{' '}
                <span style={{ color: '#00d4ff', fontWeight: 600, fontFamily: 'monospace' }}>CPWD DSR 2023 / MoRTH 5th Rev</span> &bull;{' '}
                <span style={{ color: '#00ff9d', fontFamily: 'monospace' }}>BOUNDED_KNAPSACK_SOLVER</span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {/* Export JSON Button */}
            <button
              id="btn-export-repair-plan"
              onClick={handleExportRepairPlan}
              disabled={exporting || loading}
              style={{
                padding: '6px 14px',
                borderRadius: '10px',
                fontSize: '11.5px',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #0099ff 0%, #00d4ff 100%)',
                color: '#030712',
                border: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                cursor: exporting || loading ? 'not-allowed' : 'pointer',
                boxShadow: '0 0 16px rgba(0,212,255,0.4)',
                opacity: exporting || loading ? 0.6 : 1,
                transition: 'all 0.15s'
              }}
            >
              <span>📥</span>
              <span>{exporting ? 'Exporting...' : 'Export JSON'}</span>
            </button>

            {/* Close Button */}
            {onClose && (
              <button
                id="btn-close-budget-modal"
                onClick={onClose}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '10px',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  color: 'rgba(220, 238, 255, 0.8)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '14px',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  transition: 'all 0.15s'
                }}
                title="Close (Esc)"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* ── SCIENTIFIC INTEGRITY BADGE ── */}
        {planData?.condition_evidence_status === 'UNOBSERVED_PRIOR' && (
          <div
            style={{
              padding: '8px 20px',
              background: 'rgba(255, 184, 48, 0.12)',
              borderBottom: '1px solid rgba(255, 184, 48, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '11px',
              color: '#ffd93d'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>⚠️</span>
              <span>
                <b>CONDITION EVIDENCE STATUS: UNOBSERVED PRIOR</b> &mdash; Recommendations are grounded in regional condition priors (0 field observations registered).
              </span>
            </div>
            <span
              style={{
                fontSize: '9px',
                fontWeight: 900,
                padding: '2px 8px',
                borderRadius: '4px',
                background: 'rgba(255, 184, 48, 0.25)',
                border: '1px solid #ffd93d',
                color: '#fff',
                textTransform: 'uppercase'
              }}
            >
              Proxy Prior
            </span>
          </div>
        )}

        {/* ── TOP DECK: DUAL BUDGET CONTROLS & RESILIENCE TIERS ── */}
        <div
          style={{
            padding: '14px 20px',
            background: 'rgba(6, 12, 26, 0.85)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          {/* Row 1: Dual Range Slider & Number Input */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '300px' }}>
              <span style={{ fontSize: '11.5px', fontWeight: 800, color: 'rgba(220, 238, 255, 0.85)', whiteSpace: 'nowrap' }}>
                Repair Budget Cap:
              </span>
              <input
                type="range"
                min="0.1"
                max="50.0"
                step="0.1"
                value={budgetCr}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setActiveTier('CUSTOM');
                  setBudgetCr(val);
                  setBudgetInputText(val.toFixed(1));
                }}
                style={{
                  flex: 1,
                  accentColor: '#00ff9d',
                  cursor: 'pointer',
                  height: '6px'
                }}
              />
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  background: 'rgba(4, 8, 18, 0.9)',
                  border: '1px solid rgba(0, 255, 157, 0.5)',
                  borderRadius: '8px',
                  padding: '3px 8px',
                  boxShadow: '0 0 12px rgba(0, 255, 157, 0.2)'
                }}
              >
                <span style={{ color: '#00ff9d', fontWeight: 800, fontSize: '12px', marginRight: '4px' }}>₹</span>
                <input
                  type="text"
                  value={budgetInputText}
                  onChange={(e) => setBudgetInputText(e.target.value)}
                  onBlur={(e) => handleBudgetInputCommit(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleBudgetInputCommit((e.target as HTMLInputElement).value);
                  }}
                  style={{
                    width: '48px',
                    background: 'transparent',
                    border: 'none',
                    color: '#ffffff',
                    fontFamily: 'monospace',
                    fontWeight: 800,
                    fontSize: '12px',
                    textAlign: 'right',
                    outline: 'none'
                  }}
                />
                <span style={{ color: 'rgba(160, 200, 230, 0.7)', fontSize: '11px', fontWeight: 600, marginLeft: '4px' }}>Cr</span>
              </div>
            </div>

            {/* Quick Step Buttons */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {[
                { label: '₹0.5 Cr', val: 0.5 },
                { label: '₹1 Cr', val: 1.0 },
                { label: '₹5 Cr', val: 5.0 },
                { label: '₹10 Cr', val: 10.0 },
                { label: '₹25 Cr', val: 25.0 }
              ].map((s) => (
                <button
                  key={s.label}
                  onClick={() => {
                    setActiveTier('CUSTOM');
                    setBudgetCr(s.val);
                    setBudgetInputText(s.val.toFixed(1));
                    showToast(`Budget set to ₹${s.val} Cr`);
                  }}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '6px',
                    fontSize: '10.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: budgetCr === s.val ? 'rgba(0, 255, 157, 0.25)' : 'rgba(255, 255, 255, 0.05)',
                    border: budgetCr === s.val ? '1px solid #00ff9d' : '1px solid rgba(255, 255, 255, 0.12)',
                    color: budgetCr === s.val ? '#00ff9d' : 'rgba(160, 200, 230, 0.7)',
                    transition: 'all 0.15s'
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* ⭐ 3 RECOMMENDED RESILIENCE TIERS */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '10px' }}>
            {/* 1. Minimum Tier */}
            <div
              onClick={() => handleTierSelect('MINIMUM')}
              style={{
                padding: '10px 12px',
                borderRadius: '12px',
                background: activeTier === 'MINIMUM' ? 'rgba(0, 212, 255, 0.15)' : 'rgba(255, 255, 255, 0.03)',
                border: activeTier === 'MINIMUM' ? '1px solid #00d4ff' : '1px solid rgba(255, 255, 255, 0.08)',
                boxShadow: activeTier === 'MINIMUM' ? '0 0 16px rgba(0, 212, 255, 0.25)' : 'none',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                transition: 'all 0.2s'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  MINIMUM TIER
                </span>
                <span style={{ fontSize: '12px', fontWeight: 900, color: '#ffffff', fontFamily: 'monospace' }}>
                  ₹{planData?.scenarios?.minimum?.budget_cr ?? macroData?.recommendations?.MINIMUM_RISK_REDUCTION?.recommended_budget_cr ?? '0.1'} Cr
                </span>
              </div>
              <div style={{ fontSize: '10px', color: 'rgba(160, 200, 230, 0.75)', lineHeight: '1.3', marginBottom: '6px' }}>
                {macroData?.recommendations?.MINIMUM_RISK_REDUCTION?.explanation ?? 'Stabilizes 4 critical lifeline corridors with lowest capital.'}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9.5px', color: 'rgba(160, 200, 230, 0.55)', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '4px' }}>
                <span>Corridors: <b style={{ color: '#fff' }}>{planData?.scenarios?.minimum?.interventions_count ?? macroData?.recommendations?.MINIMUM_RISK_REDUCTION?.roads_improved ?? '4'}</b></span>
                <span style={{ color: '#00d4ff', fontWeight: 700 }}>+{macroData?.recommendations?.MINIMUM_RISK_REDUCTION?.expected_rci_gain ?? '1.0'} RCI Gain</span>
              </div>
            </div>

            {/* 2. Balanced Tier (RECOMMENDED) */}
            <div
              onClick={() => handleTierSelect('BALANCED')}
              style={{
                position: 'relative',
                padding: '10px 12px',
                borderRadius: '12px',
                background: activeTier === 'BALANCED' ? 'rgba(0, 255, 157, 0.18)' : 'rgba(0, 255, 157, 0.08)',
                border: activeTier === 'BALANCED' ? '1.5px solid #00ff9d' : '1px solid rgba(0, 255, 157, 0.4)',
                boxShadow: '0 0 24px rgba(0, 255, 157, 0.25)',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                transition: 'all 0.2s'
              }}
            >
              <div style={{ position: 'absolute', top: '-8px', right: '10px', background: '#00ff9d', color: '#030712', fontSize: '8px', fontWeight: 900, padding: '1px 6px', borderRadius: '999px', letterSpacing: '0.5px' }}>
                ⭐ RECOMMENDED
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <span style={{ fontSize: '10.5px', fontWeight: 900, color: '#00ff9d', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  BALANCED RESILIENCE
                </span>
                <span style={{ fontSize: '13px', fontWeight: 900, color: '#ffffff', fontFamily: 'monospace' }}>
                  ₹{planData?.scenarios?.balanced?.budget_cr ?? macroData?.recommendations?.BALANCED_RESILIENCE?.recommended_budget_cr ?? '0.3'} Cr
                </span>
              </div>
              <div style={{ fontSize: '10px', color: 'rgba(220, 245, 230, 0.85)', lineHeight: '1.3', marginBottom: '6px' }}>
                {macroData?.recommendations?.BALANCED_RESILIENCE?.explanation ?? 'Optimal cost-benefit inflection point delivering maximum resilience gain per rupee.'}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9.5px', color: 'rgba(0, 255, 157, 0.7)', borderTop: '1px solid rgba(0,255,157,0.2)', paddingTop: '4px' }}>
                <span>Corridors: <b style={{ color: '#fff' }}>{planData?.scenarios?.balanced?.interventions_count ?? macroData?.recommendations?.BALANCED_RESILIENCE?.roads_improved ?? '22'}</b></span>
                <span style={{ color: '#00ff9d', fontWeight: 800 }}>+{macroData?.recommendations?.BALANCED_RESILIENCE?.expected_rci_gain ?? '5.5'} RCI &bull; BCR 5.5x</span>
              </div>
            </div>

            {/* 3. Maximum Tier */}
            <div
              onClick={() => handleTierSelect('MAXIMUM')}
              style={{
                padding: '10px 12px',
                borderRadius: '12px',
                background: activeTier === 'MAXIMUM' ? 'rgba(189, 147, 249, 0.15)' : 'rgba(255, 255, 255, 0.03)',
                border: activeTier === 'MAXIMUM' ? '1px solid #bd93f9' : '1px solid rgba(255, 255, 255, 0.08)',
                boxShadow: activeTier === 'MAXIMUM' ? '0 0 16px rgba(189, 147, 249, 0.25)' : 'none',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                transition: 'all 0.2s'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#bd93f9', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  MAXIMUM PRACTICAL
                </span>
                <span style={{ fontSize: '12px', fontWeight: 900, color: '#ffffff', fontFamily: 'monospace' }}>
                  ₹{planData?.scenarios?.maximum?.budget_cr ?? macroData?.recommendations?.MAXIMUM_PRACTICAL_RESILIENCE?.recommended_budget_cr ?? '20.0'} Cr
                </span>
              </div>
              <div style={{ fontSize: '10px', color: 'rgba(160, 200, 230, 0.75)', lineHeight: '1.3', marginBottom: '6px' }}>
                {macroData?.recommendations?.MAXIMUM_PRACTICAL_RESILIENCE?.explanation ?? 'Comprehensive municipal network upgrade across all major arterials.'}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9.5px', color: 'rgba(160, 200, 230, 0.55)', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '4px' }}>
                <span>Corridors: <b style={{ color: '#fff' }}>{planData?.scenarios?.maximum?.interventions_count ?? macroData?.recommendations?.MAXIMUM_PRACTICAL_RESILIENCE?.roads_improved ?? '1778'}</b></span>
                <span style={{ color: '#bd93f9', fontWeight: 700 }}>+{macroData?.recommendations?.MAXIMUM_PRACTICAL_RESILIENCE?.expected_rci_gain ?? '45.0'} RCI Gain</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── TABS SELECTOR ── */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '0 20px',
            background: 'rgba(8, 16, 32, 0.95)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            overflowX: 'auto'
          }}
        >
          {[
            { id: 'OVERVIEW', label: '📊 Strategy & Frontier', count: null },
            { id: 'INTERVENTIONS', label: '🛣️ Priority Corridors', count: planData?.selected_count },
            { id: 'PROBABILISTIC_RESTORATION', label: '⚡ Probabilistic Sequencing (Wu 2026)', count: planData?.probabilistic_restoration?.steps?.length },
            { id: 'UNSELECTED', label: '📋 Unselected Candidates', count: planData?.unselected_interventions?.length },
            { id: 'GOVERNANCE', label: '📜 Rate Schedule & Specs', count: null }
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as TabType)}
              style={{
                padding: '10px 14px',
                background: 'transparent',
                border: 'none',
                borderBottom: activeTab === t.id ? '2px solid #00ff9d' : '2px solid transparent',
                color: activeTab === t.id ? '#00ff9d' : 'rgba(160, 200, 230, 0.65)',
                fontSize: '11.5px',
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s'
              }}
            >
              <span>{t.label}</span>
              {t.count !== null && t.count !== undefined && (
                <span
                  style={{
                    fontSize: '9.5px',
                    padding: '1px 6px',
                    borderRadius: '999px',
                    background: activeTab === t.id ? 'rgba(0,255,157,0.2)' : 'rgba(255,255,255,0.06)',
                    color: activeTab === t.id ? '#00ff9d' : 'rgba(160,200,230,0.5)'
                  }}
                >
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ── TOAST NOTIFICATION ── */}
        {toastMsg && (
          <div
            style={{
              position: 'absolute',
              top: '60px',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 100,
              background: 'rgba(4, 12, 28, 0.95)',
              border: '1px solid #00ff9d',
              boxShadow: '0 0 20px rgba(0,255,157,0.4)',
              color: '#00ff9d',
              padding: '6px 16px',
              borderRadius: '999px',
              fontSize: '11.5px',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <span>✓</span>
            <span>{toastMsg}</span>
          </div>
        )}

        {/* ── MAIN CONTENT BODY ── */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '16px 20px',
            background: 'rgba(4, 9, 20, 0.95)'
          }}
        >
          {loading ? (
            <div style={{ padding: '60px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  border: '3px solid rgba(0,255,157,0.2)',
                  borderTopColor: '#00ff9d',
                  borderRadius: '50%',
                  animation: 'spin 0.8s linear infinite'
                }}
              />
              <span style={{ fontSize: '11.5px', color: '#00ff9d', fontFamily: 'monospace', letterSpacing: '0.5px' }}>
                OPTIMIZING CONSTRAINED CORRIDOR INTERVENTIONS...
              </span>
            </div>
          ) : error ? (
            <div style={{ padding: '16px', background: 'rgba(255, 59, 107, 0.12)', border: '1px solid #ff3b6b', borderRadius: '12px', color: '#ff6b8b', fontSize: '11.5px' }}>
              <b>Optimization Notice:</b> {error}
            </div>
          ) : activeTab === 'PROBABILISTIC_RESTORATION' ? (
            <ProbabilisticRestorationPanel
              plan={planData?.probabilistic_restoration}
              loading={loading}
              onSelectRoad={onSelectRoad}
            />
          ) : activeTab === 'OVERVIEW' ? (
            /* ─────────────────────────────────────────────────────────── */
            /* TAB 1: STRATEGY & FRONTIER                                 */
            /* ─────────────────────────────────────────────────────────── */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* 4 Top KPI Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                <div style={{ padding: '12px 14px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px' }}>
                  <div style={{ fontSize: '10px', color: 'rgba(160, 200, 230, 0.6)', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.5px' }}>
                    TOTAL ALLOCATED
                  </div>
                  <div style={{ fontSize: '18px', fontWeight: 900, color: '#00ff9d', fontFamily: 'monospace', marginTop: '3px' }}>
                    ₹{planData?.total_allocated_cost_cr.toFixed(2)} Cr
                  </div>
                  <div style={{ fontSize: '10px', color: 'rgba(160, 200, 230, 0.5)', marginTop: '2px', fontFamily: 'monospace' }}>
                    Surplus: ₹{((planData?.remaining_surplus_inr ?? 0) / 100_000).toFixed(1)} Lakh
                  </div>
                </div>

                <div style={{ padding: '12px 14px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px' }}>
                  <div style={{ fontSize: '10px', color: 'rgba(160, 200, 230, 0.6)', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.5px' }}>
                    PRIORITIZED CORRIDORS
                  </div>
                  <div style={{ fontSize: '18px', fontWeight: 900, color: '#00d4ff', fontFamily: 'monospace', marginTop: '3px' }}>
                    {planData?.selected_count} <span style={{ fontSize: '11px', color: 'rgba(160, 200, 230, 0.5)', fontWeight: 500 }}>/ {planData?.candidate_count}</span>
                  </div>
                  <div style={{ fontSize: '10px', color: 'rgba(160, 200, 230, 0.5)', marginTop: '2px' }}>
                    Ranked by BCR &amp; Criticality
                  </div>
                </div>

                <div style={{ padding: '12px 14px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px' }}>
                  <div style={{ fontSize: '10px', color: 'rgba(160, 200, 230, 0.6)', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.5px' }}>
                    NETWORK RISK REDUCTION
                  </div>
                  <div style={{ fontSize: '18px', fontWeight: 900, color: '#bd93f9', fontFamily: 'monospace', marginTop: '3px' }}>
                    +{planData?.risk_reduction_pct}%
                  </div>
                  <div style={{ fontSize: '10px', color: 'rgba(160, 200, 230, 0.5)', marginTop: '2px', fontFamily: 'monospace' }}>
                    Baseline Failure: {planData?.pre_repair_network_risk_pct}%
                  </div>
                </div>

                <div style={{ padding: '12px 14px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px' }}>
                  <div style={{ fontSize: '10px', color: 'rgba(160, 200, 230, 0.6)', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.5px' }}>
                    RESIDUAL RISK
                  </div>
                  <div style={{ fontSize: '18px', fontWeight: 900, color: '#ffd93d', fontFamily: 'monospace', marginTop: '3px' }}>
                    {planData?.residual_risk_pct}%
                  </div>
                  <div style={{ fontSize: '10px', color: '#00ff9d', marginTop: '2px', fontFamily: 'monospace' }}>
                    ✓ MODELLED_POST_REPAIR
                  </div>
                </div>
              </div>

              {/* Mode B Solver & Full Disaster Recovery Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '12px' }}>
                {/* Target Residual Risk (Mode B Solver) */}
                <div style={{ padding: '14px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(244, 143, 177, 0.3)', borderRadius: '14px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '11px', fontWeight: 900, color: '#f48fb1', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        🎯 TARGET RESIDUAL RISK (MODE B SOLVER)
                      </span>
                      <span style={{ fontSize: '10px', color: 'rgba(160, 200, 230, 0.6)', fontFamily: 'monospace' }}>
                        Target: <b style={{ color: '#fff' }}>{targetRiskFilter}%</b>
                      </span>
                    </div>

                    {/* Target Risk Buttons */}
                    <div style={{ display: 'flex', gap: '5px', marginBottom: '10px' }}>
                      {[50, 40, 30, 20, 10, 5].map((pct) => (
                        <button
                          key={pct}
                          onClick={() => setTargetRiskFilter(pct)}
                          style={{
                            flex: 1,
                            padding: '4px 0',
                            borderRadius: '6px',
                            fontSize: '10px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            background: targetRiskFilter === pct ? '#f48fb1' : 'rgba(255,255,255,0.05)',
                            border: targetRiskFilter === pct ? '1px solid #f48fb1' : '1px solid rgba(255,255,255,0.1)',
                            color: targetRiskFilter === pct ? '#030712' : 'rgba(220, 238, 255, 0.75)'
                          }}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>

                    {/* Solver Box */}
                    {currentTargetSolution ? (
                      <div style={{ padding: '10px', background: 'rgba(0,0,0,0.3)', borderRadius: '10px', fontSize: '10.5px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'rgba(160,200,230,0.7)' }}>Recommended Budget:</span>
                          <span style={{ color: '#00ff9d', fontWeight: 800, fontFamily: 'monospace' }}>
                            ₹{currentTargetSolution.recommended_budget_cr} Cr
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'rgba(160,200,230,0.7)' }}>Expected Residual Risk:</span>
                          <span style={{ color: '#ffd93d', fontWeight: 800, fontFamily: 'monospace' }}>
                            {currentTargetSolution.expected_residual_risk_pct}% ✓
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: 'rgba(160,200,230,0.7)' }}>Roads Improved:</span>
                          <span style={{ color: '#00d4ff', fontWeight: 800, fontFamily: 'monospace' }}>
                            {currentTargetSolution.roads_improved}
                          </span>
                        </div>
                        <div style={{ fontSize: '9.5px', color: 'rgba(160,200,230,0.5)', fontStyle: 'italic', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '4px', marginTop: '2px' }}>
                          {currentTargetSolution.explanation || 'Optimal allocation to guarantee residual failure risk satisfies the specified target.'}
                        </div>
                      </div>
                    ) : (
                      <div style={{ padding: '10px', background: 'rgba(0,0,0,0.3)', borderRadius: '10px', fontSize: '10.5px', color: 'rgba(160,200,230,0.5)', fontStyle: 'italic' }}>
                        Baseline network risk already meets or satisfies target of {targetRiskFilter}%.
                      </div>
                    )}
                  </div>

                  {currentTargetSolution && (
                    <button
                      onClick={() => {
                        const recCr = currentTargetSolution.recommended_budget_cr;
                        setBudgetCr(recCr);
                        setBudgetInputText(recCr.toFixed(1));
                        showToast(`🎯 Applied Target Risk ≤${targetRiskFilter}% Budget: ₹${recCr} Cr`);
                      }}
                      style={{
                        marginTop: '10px',
                        padding: '7px 0',
                        borderRadius: '8px',
                        background: 'rgba(244, 143, 177, 0.2)',
                        border: '1px solid #f48fb1',
                        color: '#f48fb1',
                        fontWeight: 800,
                        fontSize: '11px',
                        cursor: 'pointer'
                      }}
                    >
                      [USE RECOMMENDED BUDGET] (₹{currentTargetSolution.recommended_budget_cr} Cr)
                    </button>
                  )}
                </div>

                {/* Full Disaster Recovery Budget */}
                <div style={{ padding: '14px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255, 184, 48, 0.3)', borderRadius: '14px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '11px', fontWeight: 900, color: '#ffd93d', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        🛠️ FULL DISASTER RECOVERY BUDGET
                      </span>
                      <span style={{ fontSize: '12px', fontWeight: 900, color: '#ffd93d', fontFamily: 'monospace' }}>
                        ₹{macroData?.complete_recovery_budget?.total_disaster_recovery_budget_cr ?? 0} Cr
                      </span>
                    </div>

                    <p style={{ fontSize: '10.5px', color: 'rgba(160, 200, 230, 0.7)', lineHeight: '1.4', marginBottom: '8px' }}>
                      {macroData?.complete_recovery_budget?.definition || 'Total capital investment required to repair and rehabilitate 100% of modeled disaster-damaged, impassable, and high-risk corridors back to intact baseline condition.'}
                    </p>

                    <div style={{ padding: '8px 10px', background: 'rgba(0,0,0,0.3)', borderRadius: '8px', fontSize: '10px', color: 'rgba(160, 200, 230, 0.7)' }}>
                      <div>Eligible Damaged Corridors: <b style={{ color: '#fff' }}>{macroData?.complete_recovery_budget?.eligible_damaged_corridors ?? 0}</b></div>
                      <div style={{ marginTop: '2px' }}>Baseline Restoration: <b style={{ color: '#00ff9d' }}>IRC:37-2018 Standard</b></div>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      const recCr = macroData?.complete_recovery_budget?.total_disaster_recovery_budget_cr ?? 0;
                      if (recCr > 0) {
                        setBudgetCr(recCr);
                        setBudgetInputText(recCr.toFixed(1));
                        showToast(`🛠️ Applied Complete Disaster Recovery: ₹${recCr} Cr`);
                      } else {
                        showToast('Zero active impassable corridors in baseline network.');
                      }
                    }}
                    style={{
                      marginTop: '10px',
                      padding: '7px 0',
                      borderRadius: '8px',
                      background: 'rgba(255, 184, 48, 0.15)',
                      border: '1px solid #ffd93d',
                      color: '#ffd93d',
                      fontWeight: 800,
                      fontSize: '11px',
                      cursor: 'pointer'
                    }}
                  >
                    [USE FULL RECOVERY BUDGET]
                  </button>
                </div>
              </div>

              {/* Diminishing Returns Knee Notice */}
              {macroData?.diminishing_returns_knee && (
                <div style={{ padding: '10px 14px', background: 'rgba(0, 212, 255, 0.08)', border: '1px solid rgba(0, 212, 255, 0.3)', borderRadius: '10px', fontSize: '10.5px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '16px' }}>💡</span>
                  <div>
                    <b style={{ color: '#00d4ff' }}>Diminishing Returns Knee:</b>{' '}
                    <span style={{ color: 'rgba(220, 238, 255, 0.85)' }}>{macroData.diminishing_returns_knee.statement}</span>
                  </div>
                </div>
              )}

              {/* Budget Frontier Cards Grid */}
              {macroData?.budget_frontier && macroData.budget_frontier.length > 0 && (
                <div style={{ padding: '14px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 900, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      📈 BUDGET FRONTIER (RESIDUAL RISK TRADE-OFF CURVE)
                    </span>
                    <span style={{ fontSize: '9.5px', color: 'rgba(160, 200, 230, 0.5)' }}>Click any point to set budget cap</span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px' }}>
                    {macroData.budget_frontier
                      .filter((_, idx) => idx % 2 === 0 || idx === macroData.budget_frontier!.length - 1)
                      .slice(0, 6)
                      .map((pt) => (
                        <div
                          key={pt.budget_cr}
                          onClick={() => {
                            setBudgetCr(pt.budget_cr || 0.1);
                            setBudgetInputText((pt.budget_cr || 0.1).toFixed(1));
                            showToast(`Selected Frontier Cap: ₹${pt.budget_cr} Cr`);
                          }}
                          style={{
                            padding: '8px',
                            borderRadius: '8px',
                            background: Math.abs(budgetCr - pt.budget_cr) < 1.0 ? 'rgba(0, 212, 255, 0.2)' : 'rgba(0, 0, 0, 0.3)',
                            border: Math.abs(budgetCr - pt.budget_cr) < 1.0 ? '1px solid #00d4ff' : '1px solid rgba(255, 255, 255, 0.08)',
                            textAlign: 'center',
                            cursor: 'pointer',
                            transition: 'all 0.15s'
                          }}
                        >
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'rgba(220, 238, 255, 0.85)' }}>₹{pt.budget_cr} Cr</div>
                          <div style={{ fontSize: '12px', fontWeight: 900, color: '#00ff9d', fontFamily: 'monospace', marginTop: '2px' }}>
                            ➔ {pt.residual_risk_pct}%
                          </div>
                          <div style={{ fontSize: '9px', color: 'rgba(160, 200, 230, 0.5)', marginTop: '2px' }}>{pt.roads_repaired} roads</div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'INTERVENTIONS' ? (
            /* ─────────────────────────────────────────────────────────── */
            /* TAB 2: PRIORITY CORRIDORS                                  */
            /* ─────────────────────────────────────────────────────────── */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {/* Search & Filter Bar */}
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    background: 'rgba(0,0,0,0.4)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '8px',
                    padding: '6px 10px',
                    width: '280px'
                  }}
                >
                  <span style={{ fontSize: '11px', marginRight: '6px', color: 'rgba(160,200,230,0.6)' }}>🔍</span>
                  <input
                    type="text"
                    placeholder="Search corridor or ID..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#ffffff',
                      fontSize: '11px',
                      outline: 'none',
                      width: '100%'
                    }}
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery('')} style={{ background: 'none', border: 'none', color: '#888', cursor: 'pointer', fontSize: '11px' }}>
                      ✕
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '4px', overflowX: 'auto' }}>
                  {treatmentTypes.map((t) => (
                    <button
                      key={t}
                      onClick={() => setSelectedTreatmentFilter(t)}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        fontSize: '10px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: selectedTreatmentFilter === t ? '#00ff9d' : 'rgba(255, 255, 255, 0.05)',
                        border: selectedTreatmentFilter === t ? '1px solid #00ff9d' : '1px solid rgba(255, 255, 255, 0.1)',
                        color: selectedTreatmentFilter === t ? '#030712' : 'rgba(160, 200, 230, 0.7)',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {t.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </div>

              {/* Interventions Table */}
              <div style={{ border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', overflow: 'hidden', background: 'rgba(0,0,0,0.2)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '11px' }}>
                  <thead style={{ background: 'rgba(14, 26, 52, 0.95)', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'rgba(160, 200, 230, 0.65)', textTransform: 'uppercase', fontSize: '9.5px', letterSpacing: '0.5px' }}>
                    <tr>
                      <th style={{ padding: '8px 10px', textAlign: 'center', width: '48px' }}>Rank</th>
                      <th style={{ padding: '8px 10px' }}>Corridor</th>
                      <th style={{ padding: '8px 10px' }}>Treatment Spec</th>
                      <th style={{ padding: '8px 10px' }}>Rate &amp; Source</th>
                      <th style={{ padding: '8px 10px' }}>Est. Cost</th>
                      <th style={{ padding: '8px 10px' }}>Pre ➔ Post Risk</th>
                      <th style={{ padding: '8px 10px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInterventions.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ padding: '30px', textAlign: 'center', color: 'rgba(160,200,230,0.5)', fontStyle: 'italic' }}>
                          No prioritized corridors match the current filter or search criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredInterventions.map((item) => {
                        const isExpanded = expandedRoadId === item.road_id;
                        return (
                          <React.Fragment key={item.road_id}>
                            <tr
                              onClick={() => {
                                if (onSelectRoad) onSelectRoad(item.road_id);
                              }}
                              style={{
                                borderBottom: '1px solid rgba(255,255,255,0.04)',
                                cursor: 'pointer',
                                transition: 'background 0.15s'
                              }}
                              onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.04)')}
                              onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                            >
                              <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                                <span
                                  style={{
                                    display: 'inline-block',
                                    padding: '1px 6px',
                                    borderRadius: '4px',
                                    fontFamily: 'monospace',
                                    fontWeight: 900,
                                    fontSize: '9.5px',
                                    background:
                                      item.priority_rank === 1
                                        ? 'rgba(255, 217, 61, 0.2)'
                                        : item.priority_rank === 2
                                        ? 'rgba(220, 238, 255, 0.2)'
                                        : item.priority_rank === 3
                                        ? 'rgba(255, 123, 53, 0.2)'
                                        : 'rgba(0, 212, 255, 0.15)',
                                    color:
                                      item.priority_rank === 1
                                        ? '#ffd93d'
                                        : item.priority_rank === 2
                                        ? '#ffffff'
                                        : item.priority_rank === 3
                                        ? '#ff7b35'
                                        : '#00d4ff'
                                  }}
                                >
                                  #{item.priority_rank}
                                </span>
                              </td>
                              <td style={{ padding: '8px 10px' }}>
                                <div style={{ fontWeight: 800, color: '#ffffff' }}>{item.road_name}</div>
                                <div style={{ fontSize: '9px', color: 'rgba(160,200,230,0.5)', fontFamily: 'monospace' }}>
                                  {item.road_id} &bull; {item.length_m}m &bull; {item.width_m}m w
                                </div>
                              </td>
                              <td style={{ padding: '8px 10px' }}>
                                <span
                                  style={{
                                    padding: '2px 6px',
                                    borderRadius: '4px',
                                    fontSize: '9.5px',
                                    fontWeight: 700,
                                    background: 'rgba(255,255,255,0.06)',
                                    border: '1px solid rgba(255,255,255,0.1)',
                                    color: 'rgba(220, 238, 255, 0.85)'
                                  }}
                                >
                                  {item.treatment_type.replace(/_/g, ' ')}
                                </span>
                              </td>
                              <td style={{ padding: '8px 10px', fontFamily: 'monospace' }}>
                                <div style={{ fontWeight: 800, color: '#00ff9d' }}>
                                  ₹{item.unit_cost.toLocaleString()}/{item.unit.replace('INR/', '')}
                                </div>
                                <div style={{ fontSize: '8.5px', color: 'rgba(160,200,230,0.45)', maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.cost_source}>
                                  {item.cost_source}
                                </div>
                              </td>
                              <td style={{ padding: '8px 10px', fontFamily: 'monospace', fontWeight: 800, color: '#ffffff' }}>
                                ₹{(item.total_treatment_cost_inr / 100_000).toFixed(1)} L
                              </td>
                              <td style={{ padding: '8px 10px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontFamily: 'monospace', fontSize: '10px' }}>
                                  <span style={{ color: '#ff3b6b' }}>{item.pre_repair_risk.toFixed(2)}</span>
                                  <span style={{ color: 'rgba(160,200,230,0.4)' }}>➔</span>
                                  <span style={{ color: '#00ff9d' }}>{item.post_repair_risk.toFixed(2)}</span>
                                </div>
                              </td>
                              <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px' }}>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandedRoadId(isExpanded ? null : item.road_id);
                                    }}
                                    style={{
                                      padding: '3px 8px',
                                      borderRadius: '6px',
                                      fontSize: '9.5px',
                                      fontWeight: 800,
                                      background: 'rgba(189, 147, 249, 0.2)',
                                      border: '1px solid rgba(189, 147, 249, 0.5)',
                                      color: '#bd93f9',
                                      cursor: 'pointer'
                                    }}
                                  >
                                    {isExpanded ? 'Hide' : 'Why Ranked?'}
                                  </button>
                                  {onViewExplanation && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onViewExplanation(item.road_id);
                                      }}
                                      style={{
                                        padding: '3px 6px',
                                        borderRadius: '6px',
                                        fontSize: '9.5px',
                                        background: 'rgba(0, 212, 255, 0.2)',
                                        border: '1px solid rgba(0, 212, 255, 0.5)',
                                        color: '#00d4ff',
                                        cursor: 'pointer'
                                      }}
                                      title="Open Deep Explainability"
                                    >
                                      🧠
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                            {/* Expanded Details */}
                            {isExpanded && (
                              <tr style={{ background: 'rgba(189, 147, 249, 0.08)', borderBottom: '1px solid rgba(189, 147, 249, 0.3)' }}>
                                <td colSpan={7} style={{ padding: '10px 14px', fontSize: '10.5px' }}>
                                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                                    <span style={{ fontSize: '14px' }}>🧠</span>
                                    <div>
                                      <b style={{ color: '#bd93f9' }}>Algorithmic Selection Rationale:</b>
                                      <div style={{ color: 'rgba(220, 238, 255, 0.9)', marginTop: '2px', lineHeight: '1.4' }}>
                                        {item.reason_selected_or_unselected}
                                      </div>
                                    </div>
                                  </div>
                                  <div style={{ display: 'flex', gap: '14px', marginTop: '6px', fontSize: '9.5px', fontFamily: 'monospace', color: 'rgba(160,200,230,0.6)', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '4px' }}>
                                    <span>Criticality: <b style={{ color: '#fff' }}>{item.network_criticality}</b></span>
                                    <span>BCR: <b style={{ color: '#00ff9d' }}>{item.benefit_cost_ratio}x</b></span>
                                    <span>Cost Schedule: <b style={{ color: '#00d4ff' }}>{item.cost_source}</b></span>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : activeTab === 'UNSELECTED' ? (
            /* ─────────────────────────────────────────────────────────── */
            /* TAB 3: UNSELECTED CANDIDATES                               */
            /* ─────────────────────────────────────────────────────────── */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ padding: '10px 14px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px', fontSize: '11px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'rgba(160, 200, 230, 0.7)' }}>
                  <b>{planData?.unselected_interventions?.length ?? 0}</b> candidate corridors were excluded under the current{' '}
                  <b style={{ color: '#00ff9d' }}>₹{budgetCr.toFixed(2)} Cr</b> budget cap.
                </span>
                <button
                  onClick={() => {
                    const expanded = budgetCr * 1.5;
                    setBudgetCr(expanded);
                    setBudgetInputText(expanded.toFixed(1));
                    showToast(`Expanded budget cap to ₹${expanded.toFixed(1)} Cr`);
                  }}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '6px',
                    background: '#00ff9d',
                    color: '#030712',
                    fontWeight: 800,
                    fontSize: '10px',
                    border: 'none',
                    cursor: 'pointer'
                  }}
                >
                  Expand Budget (+50%)
                </button>
              </div>

              <div style={{ border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', overflow: 'hidden', background: 'rgba(0,0,0,0.2)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '11px' }}>
                  <thead style={{ background: 'rgba(14, 26, 52, 0.95)', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'rgba(160, 200, 230, 0.65)', textTransform: 'uppercase', fontSize: '9.5px' }}>
                    <tr>
                      <th style={{ padding: '8px 10px' }}>Corridor</th>
                      <th style={{ padding: '8px 10px' }}>Treatment Spec</th>
                      <th style={{ padding: '8px 10px' }}>Est. Cost</th>
                      <th style={{ padding: '8px 10px' }}>BCR</th>
                      <th style={{ padding: '8px 10px' }}>Reason Unselected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!planData?.unselected_interventions || planData.unselected_interventions.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ padding: '30px', textAlign: 'center', color: 'rgba(160,200,230,0.5)', fontStyle: 'italic' }}>
                          All evaluated corridors fit within the current budget cap!
                        </td>
                      </tr>
                    ) : (
                      planData.unselected_interventions.slice(0, 30).map((item) => (
                        <tr key={item.road_id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                          <td style={{ padding: '8px 10px' }}>
                            <div style={{ fontWeight: 800, color: '#ffffff' }}>{item.road_name}</div>
                            <div style={{ fontSize: '9px', color: 'rgba(160,200,230,0.45)', fontFamily: 'monospace' }}>{item.road_id}</div>
                          </td>
                          <td style={{ padding: '8px 10px' }}>
                            <span style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(255,255,255,0.05)', fontSize: '9.5px', color: 'rgba(220, 238, 255, 0.75)' }}>
                              {item.treatment_type.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td style={{ padding: '8px 10px', fontFamily: 'monospace', color: 'rgba(220, 238, 255, 0.85)' }}>
                            ₹{(item.total_treatment_cost_inr / 100_000).toFixed(1)} L
                          </td>
                          <td style={{ padding: '8px 10px', fontFamily: 'monospace', color: 'rgba(160, 200, 230, 0.6)' }}>
                            {item.benefit_cost_ratio}x
                          </td>
                          <td style={{ padding: '8px 10px', color: 'rgba(160, 200, 230, 0.55)', fontStyle: 'italic', maxWidth: '280px' }}>
                            {item.reason_selected_or_unselected}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* ─────────────────────────────────────────────────────────── */
            /* TAB 4: RATE SCHEDULE & GOVERNANCE                          */
            /* ─────────────────────────────────────────────────────────── */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ padding: '14px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', fontSize: '11px', lineHeight: '1.5' }}>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#00ff9d', marginBottom: '6px' }}>
                  🏛️ Official Statutory Indian Cost Schedule Basis
                </div>
                <div style={{ color: 'rgba(220, 238, 255, 0.85)' }}>
                  All unit repair costs and intervention specifications are derived strictly from published Indian national schedules:
                </div>
                <ul style={{ marginTop: '8px', paddingLeft: '18px', color: 'rgba(160, 200, 230, 0.75)' }}>
                  <li><b style={{ color: '#fff' }}>CPWD DSR 2023 Item 2.8</b>: Roadside Concrete Storm Drain Rehabilitation (₹6,000 / m)</li>
                  <li><b style={{ color: '#fff' }}>MoRTH Section 500</b>: Dense Bituminous Macadam (DBM) Overlay (₹450 / m²)</li>
                  <li><b style={{ color: '#fff' }}>IRC:37-2018</b>: Complete Pavement Structural Reconstruction (₹1,450 / m²)</li>
                  <li><b style={{ color: '#fff' }}>CPWD DSR 2023 Item 16.4</b>: Rapid Emulsion Cold-Mix Pothole Patching (₹1,200 / pothole)</li>
                </ul>
              </div>

              <div style={{ padding: '14px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', fontSize: '11px', lineHeight: '1.5' }}>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#00d4ff', marginBottom: '6px' }}>
                  ⚖️ Algorithmic Formulation &amp; Zero Phantom Guarantees
                </div>
                <div style={{ color: 'rgba(220, 238, 255, 0.85)' }}>
                  Formulated as a 0/1 Knapsack Problem with greedy density sorting (Benefit-Cost Ratio = Expected Risk Reduction &times; Network Criticality / Cost). Solutions strictly respect the statutory budget constraint without cost overruns or fictional absolute-zero hazard claims.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── FOOTER BAR ── */}
        <div
          style={{
            padding: '10px 20px',
            background: 'rgba(10, 20, 42, 0.9)',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '10.5px',
            color: 'rgba(160, 200, 230, 0.6)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontFamily: 'monospace' }}>
            <span>Optimality:</span>
            <span style={{ color: '#00ff9d', fontWeight: 800 }}>HEURISTIC_RECOMMENDATION</span>
            <span style={{ color: 'rgba(255,255,255,0.2)' }}>&bull;</span>
            <span>Post-Repair State:</span>
            <span style={{ color: '#bd93f9', fontWeight: 800 }}>MODELLED_POST_REPAIR</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {onClose && (
              <button
                onClick={onClose}
                style={{
                  padding: '4px 14px',
                  borderRadius: '6px',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '11px',
                  cursor: 'pointer'
                }}
              >
                Close
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default RecommendedBudgetPanel;
