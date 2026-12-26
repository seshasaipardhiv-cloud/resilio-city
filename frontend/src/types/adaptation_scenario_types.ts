/**
 * RESILIO CITY — STAGE R10.1: ADAPTATION SCENARIO & COUNTERFACTUAL TYPES
 *
 * Frontend TypeScript contracts matching backend AdaptationScenarioTimelineEngine.
 */

export type CounterfactualScenarioType =
  | 'BASELINE'
  | 'HAZARD_UNMITIGATED'
  | 'SINGLE_INTERVENTION'
  | 'MULTI_INTERVENTION'
  | 'PORTFOLIO';

export type ImplementationPhase =
  | 'PLANNING_T0'
  | 'CONSTRUCTION_T1'
  | 'OPERATIONAL_T2_PLUS';

export type DecisionObjective =
  | 'MAXIMIZE_NETWORK_RECOVERY'
  | 'MINIMIZE_CAPITAL_COST'
  | 'MAXIMIZE_GAIN_PER_CR'
  | 'MINIMIZE_CONNECTIVITY_LOSS'
  | 'MAXIMIZE_LIFECYCLE_BENEFIT';

export interface ScenarioPhysicalState {
  mean_flood_depth_m: number;
  inundation_exposure_km: number;
  max_ponding_depth_m: number;
  attenuation_depth_m: number;
  pavement_temperature_mitigation_c: number;
  is_mitigation_active: boolean;
}

export interface ScenarioNetworkState {
  network_expected_connectivity_loss: number;
  network_connectivity_ci_95: [number, number];
  network_connectivity_p05: number;
  network_connectivity_p50: number;
  network_connectivity_p95: number;
  mean_corridor_capacity_loss: number;
  disrupted_corridors_count: number;
  network_efficiency: number;
}

export interface ScenarioRestorationImplication {
  required_budget_cr: number;
  avoided_restoration_budget_cr: number;
  restoration_steps_count: number;
  steps_avoided: number;
  is_restoration_stale: boolean;
}

export interface ScenarioEconomicState {
  annual_capex_cr: number;
  annual_opex_cr: number;
  annual_avoided_loss_cr: number;
  cumulative_cost_undiscounted_cr: number;
  cumulative_cost_discounted_cr: number;
  cumulative_benefit_undiscounted_cr: number;
  cumulative_benefit_discounted_cr: number;
  running_npv_cr: number;
  running_bcr: number;
  discount_factor: number;
}

export interface ScenarioTimelineSlice {
  year: number;
  phase: ImplementationPhase;
  phase_description: string;
  is_operational: boolean;
  physical_state: ScenarioPhysicalState;
  network_state: ScenarioNetworkState;
  restoration_implication: ScenarioRestorationImplication;
  economic_state: ScenarioEconomicState;
}

export interface CounterfactualScenario {
  scenario_id: string;
  scenario_type: CounterfactualScenarioType;
  title: string;
  hazard_scenario: string;
  intervention_ids: string[];
  intervention_names: string[];
  implementation_duration_months: {
    planning_months: number;
    construction_months: number;
    operational_onset_year: number;
    operational_onset_month: number;
  };
  total_capex_cr: number;
  annual_opex_cr: number;
  timeline_slices: ScenarioTimelineSlice[];
  provenance_records: {
    standard_or_paper: string;
    year: number;
    governing_equation: string;
    source_institution: string;
    evidence_tier: string;
    notes: string;
  }[];
  model_version: string;
}

export interface CounterfactualScenarioBundle {
  bundle_id: string;
  city_id: string;
  hazard_scenario: string;
  horizon_years: number;
  social_discount_rate: number;
  ensemble_size: number;
  scenarios: {
    baseline: CounterfactualScenario;
    hazard_unmitigated: CounterfactualScenario;
    single_intervention: CounterfactualScenario;
    multi_intervention: CounterfactualScenario;
    portfolio: CounterfactualScenario;
  };
  interaction_details?: {
    intervention_a: string;
    intervention_b: string;
    gain_a_alone: number;
    gain_b_alone: number;
    gain_combined: number;
    sum_of_individual_gains: number;
    interaction_delta: number;
    interaction_type: string;
    scientific_explanation: string;
  };
  portfolio_details?: any;
  citizen_evidence_status: {
    active_observations_count: number;
    provenance_rule: string;
  };
  scientific_integrity: {
    zero_arbitrary_multipliers: boolean;
    zero_fabricated_monetary_values: boolean;
    missing_data_preserved: boolean;
    standards_cited: string[];
  };
}

export interface ScenarioComparisonItem {
  scenario_type: CounterfactualScenarioType;
  title: string;
  is_operational: boolean;
  phase: ImplementationPhase;
  inundation_exposure_km: number;
  connectivity_loss: {
    mean: number;
    p05: number;
    p50: number;
    p95: number;
  };
  network_efficiency: number;
  avoided_connectivity_loss_vs_hazard: number;
  relative_resilience_gain_pct: number;
  required_restoration_budget_cr: number;
  avoided_restoration_budget_cr: number;
  cumulative_cost_cr: number;
  cumulative_benefit_cr: number;
  npv_cr: number;
  bcr: number;
}

export interface CounterfactualComparisonAtYear {
  city_id: string;
  year: number;
  hazard_scenario: string;
  comparison: Record<CounterfactualScenarioType, ScenarioComparisonItem>;
  key_findings: string[];
}

export interface DecisionSupportRanking {
  objective: DecisionObjective;
  objective_description: string;
  ranked_scenarios: {
    rank: number;
    scenario_type: CounterfactualScenarioType;
    title: string;
    score_metric_value: number;
    score_metric_unit: string;
    tradeoff_summary: string;
    total_capex_cr: number;
    ten_year_npv_cr: number;
    ten_year_bcr: number;
    connectivity_loss_reduction: number;
  }[];
  caveat_disclaimer: string;
}
