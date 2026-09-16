import React, { useState, useEffect } from 'react';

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
  const [activeTier, setActiveTier] = useState<'MINIMUM' | 'BALANCED' | 'MAXIMUM' | 'CUSTOM'>('CUSTOM');
  const [planData, setPlanData] = useState<BudgetPlanData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<boolean>(false);

  const fetchPlan = (budgetInr: number) => {
    setLoading(true);
    setError(null);

    fetch(`${backendUrl}/api/cities/${cityId}/recommended-budget`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scenario_id: scenarioId,
        available_budget_inr: budgetInr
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

  useEffect(() => {
    fetchPlan(budgetCr * 10_000_000);
  }, [cityId, scenarioId, budgetCr, backendUrl]);

  const handleTierSelect = (tier: 'MINIMUM' | 'BALANCED' | 'MAXIMUM') => {
    setActiveTier(tier);
    if (planData?.scenarios) {
      const targetScenario = tier === 'MINIMUM'
        ? planData.scenarios.minimum
        : tier === 'BALANCED'
          ? planData.scenarios.balanced
          : planData.scenarios.maximum;

      if (targetScenario && targetScenario.budget_cr) {
        setBudgetCr(targetScenario.budget_cr);
      }
    }
  };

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
        }
      })
      .catch((err) => {
        setExporting(false);
        alert(`Export failed: ${err.message}`);
      });
  };

  return (
    <div
      id="recommended-budget-panel"
      data-testid="recommended-budget-panel"
      className="bg-slate-900/95 border border-slate-700/90 rounded-2xl p-5 shadow-2xl backdrop-blur-xl text-slate-100 max-w-4xl w-full flex flex-col max-h-[90vh] transition-all"
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-700/60 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <span className="text-emerald-400">💰</span>
              Evidence-Conditioned Recommended Budget &amp; Repair Plan
            </h3>
            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-emerald-950 text-emerald-300 border border-emerald-500/50">
              STAGE R3
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {cityName || cityId} &bull; Official Rates: <span className="text-emerald-400 font-mono">CPWD DSR 2023 / MoRTH</span> &bull; Algorithm: <span className="text-slate-300 font-mono">HEURISTIC_RECOMMENDATION</span>
          </p>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white text-sm p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
          >
            ✕
          </button>
        )}
      </div>

      {/* Condition Evidence Status Badge */}
      {planData && planData.condition_evidence_status === 'UNOBSERVED_PRIOR' && (
        <div className="mb-3 p-2.5 bg-amber-950/60 border border-amber-500/50 rounded-xl text-amber-200 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-base">⚠️</span>
            <div>
              <strong className="text-amber-300 font-bold">CONDITION EVIDENCE STATUS: UNOBSERVED PRIOR</strong>
              <div className="text-[11px] text-amber-300/80">
                0 empirical pavement surveys available. Recommendations are <span className="font-bold underline">SCENARIO-ONLY</span> proxies derived from regional priors, not direct capital commitments.
              </div>
            </div>
          </div>
          <span className="px-2 py-1 text-[10px] font-black rounded bg-amber-900 border border-amber-400 text-amber-100 whitespace-nowrap">
            SCENARIO ONLY
          </span>
        </div>
      )}

      {/* Budget Controls & Scenario Tiers */}
      <div className="p-3 bg-slate-800/80 border border-slate-700/60 rounded-xl mb-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        {/* Slider & Value */}
        <div className="flex items-center gap-3 flex-1 min-w-[280px]">
          <span className="text-slate-300 font-bold whitespace-nowrap">
            Budget Cap: <span className="text-emerald-400 font-mono text-sm">₹{budgetCr.toFixed(1)} Cr</span>
          </span>
          <input
            type="range"
            min="0.5"
            max="50.0"
            step="0.5"
            value={budgetCr}
            onChange={(e) => {
              setActiveTier('CUSTOM');
              setBudgetCr(parseFloat(e.target.value));
            }}
            className="w-full accent-emerald-400 cursor-pointer"
          />
        </div>

        {/* Preset Tiers */}
        <div className="flex items-center gap-1.5">
          {(['MINIMUM', 'BALANCED', 'MAXIMUM'] as const).map((tier) => (
            <button
              key={tier}
              onClick={() => handleTierSelect(tier)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                activeTier === tier
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-900/50'
                  : 'bg-slate-750 text-slate-300 hover:bg-slate-700 border border-slate-600/40'
              }`}
            >
              {tier}
            </button>
          ))}
        </div>

        {/* Export JSON Button */}
        <button
          onClick={handleExportRepairPlan}
          disabled={exporting}
          className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-cyan-700 hover:bg-cyan-600 text-white shadow-sm flex items-center gap-1.5 transition-colors disabled:opacity-50"
        >
          <span>📥</span>
          <span>{exporting ? 'Exporting...' : 'Export Repair Plan (JSON)'}</span>
        </button>
      </div>

      {/* Summary Metrics Bar */}
      {planData && !loading && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 mb-3 text-xs">
          <div className="p-2.5 bg-slate-800/90 border border-slate-700/60 rounded-xl">
            <div className="text-slate-400 text-[10px] uppercase font-bold">Total Allocated</div>
            <div className="text-base font-black text-emerald-400 font-mono mt-0.5">
              ₹{planData.total_allocated_cost_cr.toFixed(2)} Cr
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
              Surplus: ₹{(planData.remaining_surplus_inr / 100_000).toFixed(1)} Lakh
            </div>
          </div>

          <div className="p-2.5 bg-slate-800/90 border border-slate-700/60 rounded-xl">
            <div className="text-slate-400 text-[10px] uppercase font-bold">Selected Corridors</div>
            <div className="text-base font-black text-cyan-400 font-mono mt-0.5">
              {planData.selected_count} <span className="text-xs font-normal text-slate-400">/ {planData.candidate_count}</span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Prioritized by Benefit/Cost
            </div>
          </div>

          <div className="p-2.5 bg-slate-800/90 border border-slate-700/60 rounded-xl">
            <div className="text-slate-400 text-[10px] uppercase font-bold">Network Risk Reduction</div>
            <div className="text-base font-black text-purple-400 font-mono mt-0.5">
              +{planData.risk_reduction_pct}%
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
              Baseline: {planData.pre_repair_network_risk_pct}%
            </div>
          </div>

          <div className="p-2.5 bg-slate-800/90 border border-slate-700/60 rounded-xl">
            <div className="text-slate-400 text-[10px] uppercase font-bold">Residual Risk</div>
            <div className="text-base font-black text-amber-400 font-mono mt-0.5">
              {planData.residual_risk_pct}%
            </div>
            <div className="text-[10px] text-purple-300 font-mono mt-0.5">
              MODELLED_POST_REPAIR
            </div>
          </div>
        </div>
      )}

      {loading && (
        <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-2">
          <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-xs font-mono">Optimizing constrained candidate interventions...</span>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-950/70 border border-red-500/40 rounded-xl text-red-300 text-xs">
          <strong>Budget Engine Notice:</strong> {error}
        </div>
      )}

      {/* Selected Interventions Table */}
      {planData && !loading && !error && (
        <div className="flex-1 overflow-y-auto border border-slate-700/60 rounded-xl bg-slate-850/50 pr-1">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-800/90 sticky top-0 border-b border-slate-700/80 text-[11px] text-slate-400 z-10">
              <tr>
                <th className="p-2.5 font-semibold">Rank</th>
                <th className="p-2.5 font-semibold">Road / Corridor</th>
                <th className="p-2.5 font-semibold">Treatment Class</th>
                <th className="p-2.5 font-semibold">Quantity</th>
                <th className="p-2.5 font-semibold">Unit Rate &amp; Source</th>
                <th className="p-2.5 font-semibold">Est. Cost</th>
                <th className="p-2.5 font-semibold">Pre &rarr; Post Risk</th>
                <th className="p-2.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-750">
              {planData.selected_interventions.map((item) => (
                <tr
                  key={item.road_id}
                  onClick={() => onSelectRoad && onSelectRoad(item.road_id)}
                  className="hover:bg-slate-750/50 cursor-pointer transition-colors"
                >
                  <td className="p-2.5 font-mono font-bold text-cyan-400">
                    #{item.priority_rank}
                  </td>
                  <td className="p-2.5">
                    <div className="font-bold text-slate-100">{item.road_name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{item.road_id}</div>
                  </td>
                  <td className="p-2.5">
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-800 border border-slate-600 text-slate-200">
                      {item.treatment_type.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="p-2.5 font-mono text-slate-300">
                    {item.quantity} {item.unit.replace('INR/', '')}
                  </td>
                  <td className="p-2.5">
                    <div className="font-mono font-bold text-emerald-400">
                      ₹{item.unit_cost.toLocaleString()}/{item.unit.replace('INR/', '')}
                    </div>
                    <div className="text-[9px] text-slate-400 max-w-[140px] truncate" title={item.cost_source}>
                      {item.cost_source}
                    </div>
                  </td>
                  <td className="p-2.5 font-mono font-bold text-slate-100">
                    ₹{(item.total_treatment_cost_inr / 100_000).toFixed(1)} L
                  </td>
                  <td className="p-2.5">
                    <span className="font-mono text-rose-400">{item.pre_repair_risk.toFixed(2)}</span>
                    <span className="text-slate-400 mx-1">&rarr;</span>
                    <span className="font-mono text-emerald-400">{item.post_repair_risk.toFixed(2)}</span>
                  </td>
                  <td className="p-2.5 text-right">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onViewExplanation) onViewExplanation(item.road_id);
                      }}
                      className="px-2 py-0.5 text-[10px] font-bold rounded bg-purple-900/60 text-purple-300 hover:bg-purple-800 border border-purple-500/40 transition-colors"
                    >
                      Why Selected?
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Footer Notice */}
      <div className="pt-2.5 border-t border-slate-700/60 mt-2.5 text-[11px] text-slate-400 flex items-center justify-between">
        <span>
          Optimality: <strong className="text-amber-300">HEURISTIC_RECOMMENDATION</strong> (bounded greedy knapsack). Zero phantom optimality.
        </span>
        <span className="font-mono text-slate-400 text-[10px]">
          Post-Repair State: MODELLED_POST_REPAIR
        </span>
      </div>
    </div>
  );
};

export default RecommendedBudgetPanel;
