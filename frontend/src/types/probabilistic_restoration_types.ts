/**
 * Stage R8.8: Frontend Types for Probabilistic Multi-Hazard Restoration Sequencing
 *
 * Scientific Basis:
 * Wu et al. (2026) - Reliability Engineering & System Safety 274, 112459.
 * Cao et al. (2026) - Advanced Engineering Informatics 72, 104432.
 */

export interface ProbabilisticRestorationCandidate {
  road_id: string;
  road_name: string;
  corridor_id: string;
  highway_class: string;
  length_km: number;
  cost_inr: number;
  cost_cr: number;
  treatment_type: string;
  source_node: string;
  target_node: string;
  p_closure: number;
  expected_delta_efficiency: number;
  delta_efficiency_variance: number;
  delta_efficiency_std: number;
  delta_efficiency_p05: number;
  delta_efficiency_p50: number;
  delta_efficiency_p95: number;
  benefit_cost_ratio: number;
  states_benefited_count: number;
  ensemble_size: number;
  selection_status: 'SELECTED' | 'UNSELECTED';
  priority_rank: number;
  reason_selected_or_unselected?: string;
}

export interface ProbabilisticRestorationStep {
  step_number: number;
  road_id: string;
  road_name: string;
  corridor_id: string;
  highway_class: string;
  treatment_type: string;
  cost_inr: number;
  cost_cr: number;
  cumulative_cost_inr: number;
  cumulative_cost_cr: number;
  remaining_budget_inr: number;
  remaining_budget_cr: number;
  marginal_expected_delta_efficiency: number;
  marginal_gain_per_cr: number;
  delta_efficiency_p05: number;
  delta_efficiency_p50: number;
  delta_efficiency_p95: number;
  states_benefited_count: number;
  pre_step_expected_efficiency: number;
  post_step_expected_efficiency: number;
  cumulative_network_recovery_pct: number;
  selection_rationale: string;
}

export interface HazardRestorationCapability {
  hazard_type: string;
  probabilistic_restoration_status: 'AVAILABLE' | 'NOT_AVAILABLE_FOR_PROBABILISTIC_RESTORATION';
  ensemble_model_provenance: string | null;
  reason_if_unavailable?: string;
}

export interface ProbabilisticRestorationPlan {
  plan_id: string;
  city_id: string;
  hazard_type: string;
  ensemble_size: number;
  budget_cap_inr: number;
  budget_cap_cr: number;
  total_allocated_inr: number;
  total_allocated_cr: number;
  remaining_budget_inr: number;
  remaining_budget_cr: number;
  baseline_intact_efficiency: number;
  disrupted_expected_efficiency: number;
  post_restoration_expected_efficiency: number;
  expected_connectivity_loss_pre: number;
  expected_connectivity_loss_post: number;
  expected_efficiency_gain_total: number;
  recovery_ratio_pct: number;
  total_steps_executed: number;
  steps: ProbabilisticRestorationStep[];
  unselected_candidates: ProbabilisticRestorationCandidate[];
  all_evaluated_candidates: ProbabilisticRestorationCandidate[];
  optimization_method: 'GREEDY_SEQUENTIAL_MARGINAL_RESTORATION';
  optimality_status: 'HEURISTIC_RECOMMENDATION';
  scientific_provenance: {
    network_efficiency_model: string;
    flood_probabilistic_model: string;
    cost_source: string;
    ensemble_realizations: number;
    prng_seed: number;
  };
  hazard_capability: HazardRestorationCapability;
  generated_at: string;
}
