/**
 * RESILIO CITY — STAGE R10: ADAPTATION & POLICY INTERVENTION TYPES
 *
 * Frontend TypeScript contracts matching backend AdaptationInterventionEngine.
 */

export type AdaptationType =
  | 'SEAWALL_CREST_RAISING'
  | 'POROUS_PAVEMENT_RETROFIT'
  | 'SUBSURFACE_DRAINAGE_ENLARGEMENT'
  | 'UNSUPPORTED_INTERVENTION';

export type AdaptationStatus =
  | 'AVAILABLE'
  | 'NOT_AVAILABLE_FOR_ADAPTATION_SIMULATION';

export type EvidenceTier = 'DIRECT' | 'ADAPTED' | 'PROXY' | 'UNIMPLEMENTED';

export type InteractionType =
  | 'INDEPENDENT'
  | 'SUB_ADDITIVE_REDUNDANT'
  | 'SUPER_ADDITIVE_SYNERGISTIC';

export interface InterventionProvenance {
  standard_or_paper: string;
  year: number;
  governing_equation: string;
  source_institution: string;
  evidence_tier: EvidenceTier;
  notes: string;
}

export interface PhysicalParameterSpec {
  name: string;
  label: string;
  unit: string;
  default_value: number;
  min_valid: number;
  max_valid: number;
  description: string;
}

export interface AdaptationInterventionDefinition {
  id: string;
  type: AdaptationType;
  name: string;
  primary_hazard: 'CYCLONE' | 'FLOOD' | 'HEATWAVE' | 'MULTI_HAZARD';
  status: AdaptationStatus;
  status_reason?: string | undefined;
  description: string;
  physical_mechanism_summary: string;
  parameters: Record<string, PhysicalParameterSpec>;
  standard_unit_cost_inr: number;
  cost_unit: 'INR/m' | 'INR/m2' | 'INR/km';
  cost_source: string;
  typical_duration_months: number;
  annual_opex_pct: number;
  provenance: InterventionProvenance;
  limitations: string[];
}

export interface EconomicEvaluation10Year {
  horizon_years: number;
  discount_rate: number;
  capex_inr: number;
  capex_cr: number;
  annual_opex_inr: number;
  annual_opex_cr: number;
  cumulative_opex_undiscounted_cr: number;
  total_lifecycle_cost_undiscounted_cr: number;
  annual_avoided_loss_inr: number;
  annual_avoided_loss_cr: number;
  cumulative_benefit_undiscounted_cr: number;
  cumulative_benefit_discounted_cr: number;
  npv_cr: number;
  benefit_cost_ratio: number;
  economic_assumptions: {
    discount_rate_source: string;
    monetization_basis: string;
    has_fabricated_values: boolean;
  };
}

export interface CorridorAdaptationImpact {
  corridor_id: string;
  baseline_capacity_loss: number;
  adapted_capacity_loss: number;
  capacity_loss_reduction: number;
  baseline_p_closure: number;
  adapted_p_closure: number;
  closure_risk_reduction: number;
  hazard_mitigation_details: Record<string, {
    baseline_val: number;
    adapted_val: number;
    unit: string;
    mechanism: string;
  }>;
}

export interface AdaptationSimulationResult {
  simulation_id: string;
  city_id: string;
  scenario_id: string;
  intervention: {
    id: string;
    type: AdaptationType;
    name: string;
    status: AdaptationStatus;
    applied_parameters: Record<string, number>;
    target_corridor_ids: string[];
    target_length_m: number;
  };
  implementation_timeline: {
    construction_months: number;
    operational_onset_month: number;
    benefits_active: boolean;
  };
  baseline_state: {
    network_expected_connectivity_loss: number;
    network_connectivity_ci_95: [number, number];
    mean_corridor_capacity_loss: number;
    corridors: any[];
  };
  adapted_state: {
    network_expected_connectivity_loss: number;
    network_connectivity_ci_95: [number, number];
    mean_corridor_capacity_loss: number;
    corridors: CorridorAdaptationImpact[];
  };
  marginal_gains: {
    connectivity_loss_reduction: number;
    relative_connectivity_gain_pct: number;
    mean_capacity_loss_reduction: number;
    ensemble_delta_efficiency: {
      mean: number;
      p05: number;
      p50: number;
      p95: number;
      variance: number;
      ensemble_size: number;
    };
  };
  economics_10_year: EconomicEvaluation10Year;
  downstream_lineage: {
    r8_8_restoration_linkage: {
      baseline_required_budget_cr: number;
      adapted_required_budget_cr: number;
      avoided_restoration_budget_cr: number;
      restoration_steps_avoided: number;
    };
    r8_9_citizen_telemetry_linkage: {
      active_citizen_observations: number;
      observed_vs_modelled_rule: string;
    };
  };
  provenance: InterventionProvenance;
  scientific_integrity_verified: boolean;
  zero_arbitrary_multipliers_verified: boolean;
}

export interface MultiInterventionInteractionResult {
  intervention_a: string;
  intervention_b: string;
  gain_a_alone: number;
  gain_b_alone: number;
  gain_combined: number;
  sum_of_individual_gains: number;
  interaction_delta: number;
  interaction_type: InteractionType;
  scientific_explanation: string;
}

export interface PortfolioSolution {
  portfolio_id: string;
  city_id: string;
  budget_cap_cr: number;
  total_allocated_cr: number;
  remaining_budget_cr: number;
  selected_interventions: {
    intervention_id: string;
    name: string;
    type: AdaptationType;
    cost_cr: number;
    marginal_gain: number;
    gain_per_cr: number;
  }[];
  unselected_interventions: {
    intervention_id: string;
    name: string;
    cost_cr: number;
    reason_unselected: string;
  }[];
  portfolio_expected_connectivity_loss_reduction: number;
  portfolio_10_year_npv_cr: number;
  portfolio_bcr: number;
  optimization_method: 'GREEDY_ADAPTATION_PORTFOLIO';
  optimality_status: 'HEURISTIC_RECOMMENDATION';
}
