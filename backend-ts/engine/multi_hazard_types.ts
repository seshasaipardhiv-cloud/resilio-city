import { GraphNode, GraphEdge, EnvironmentalTelemetry } from './types.js';

/**
 * RESILIO CITY — STAGE 9 MULTI-HAZARD RESILIENCE TYPES
 * 
 * Standardized schemas enabling cross-hazard comparison across distinct physical hazard engines
 * on an immutable city snapshot baseline.
 */

export interface CommonScenarioSpec {
  scenario_id?: string;
  hazard: string; // 'Earthquake' | 'Flood' | 'Cyclone' | 'Wildfire'
  intensity: number | string; // 0.0 to 1.0 or 'low' | 'medium' | 'high'
  seed?: number;
  epicenter?: {
    lat: number;
    lon: number;
    depth_km?: number;
    source_assumption?: string;
  };
}

export interface CommonScenarioModel {
  scenario_id: string;
  city_id: string;
  snapshot_version: string;
  hazard: string;
  intensity: number;
  intensity_label: 'low' | 'medium' | 'high';
  seed: number;
  model_version: string;
  created_at: string;
}

export type DamageState = 'none' | 'flooded' | 'subsided' | 'collapsed' | 'obstructed';
export type StructuralState = 'INTACT' | 'DEGRADED' | 'COLLAPSED' | 'OBSTRUCTED';
export type NavigabilityState = 'PASSABLE' | 'CAUTION_NAVIGABLE' | 'IMPASSABLE';
export type ImpactRating = 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';

export interface CommonRoadImpact {
  road_id: string;
  hazard: string;
  hazard_intensity: number;
  failure_probability: number;
  damage_state: DamageState;
  structural_state: StructuralState;
  navigability: NavigabilityState;
  speed: number;
  rci: number;
  is_affected: boolean;
  hazard_specific_metrics: Record<string, any>;
  provenance: {
    model_name: string;
    version: string;
    source_reference: string;
    scientific_basis: string;
    limitations: string[];
    calibration_status: string;
    assumptions?: string[];
  };
}

export interface ScenarioMetrics {
  intact_roads: number;
  degraded_roads: number;
  collapsed_roads: number;
  blocked_roads: number;
  disconnected_roads: number;
  gcc_pct: number;
  reachability_pct: number;
  affected_emergency_facilities: number;
  emergency_route_availability_pct: number;
  mean_failure_probability: number;
  median_failure_probability: number;
  p90_failure_probability: number;
}

export interface CrossHazardRoadCriticality {
  road_id: string;
  road_name: string;
  is_bridge: boolean;
  highway_class: string;
  lanes: number;
  hazards_affected: string[];
  hazard_coverage: number; // 0.0 to 1.0 (affected_scenarios / total_scenarios)
  failure_frequency: number; // count of scenarios with failure_prob >= 0.25
  network_criticality: number; // 0.0 to 1.0 proxy
  network_consequence: number; // 0.0 to 1.0 consequence on connectivity
  emergency_significance: number; // 0.0 to 1.0 facility corridor importance
  emergency_consequence: number; // 0.0 to 1.0
  composite_criticality_index: number; // 0.0 to 1.0 transparent weighted score
  rank: number;
  why_ranked: string; // Transparent explainability
  joint_failure_probability: number; // 1 - prod(1 - Pf_i) assuming independent events
  envelope_failure_probability: number; // max(Pf_i)
}

export interface CrossHazardMatrixEntry {
  road_id: string;
  road_name: string;
  is_bridge: boolean;
  highway_class: string;
  ratings: Record<string, ImpactRating>;
  raw_probabilities: Record<string, number>;
  damage_states: Record<string, DamageState>;
}

export interface EmergencyAccessibilityComparison {
  facility_id: string;
  facility_name: string;
  facility_type: 'hospital' | 'fire_station' | 'police';
  ownership: string;
  lat: number;
  lon: number;
  baseline: {
    status: 'VIABLE' | 'CAUTION' | 'BLOCKED';
    eta_minutes: number;
    distance_km: number;
    provenance: string;
  };
  scenario_evaluations: Record<string, {
    scenario_id: string;
    hazard: string;
    intensity: number;
    status: 'VIABLE' | 'CAUTION' | 'BLOCKED';
    eta_minutes: number;
    distance_km: number;
    blocked_corridor_count: number;
    provenance: string;
  }>;
}

export interface OptimizationInputCandidate {
  candidate_road_id: string;
  road_name: string;
  is_bridge: boolean;
  hazard_coverage: number;
  network_consequence: number;
  emergency_consequence: number;
  estimated_resilience_benefit: number;
  estimated_cost_inr: number;
}

export interface MultiHazardAnalysisResult {
  analysis_id: string;
  city_id: string;
  city_name: string;
  snapshot_version: string;
  created_at: string;
  scenarios: Array<{
    scenario_spec: CommonScenarioModel;
    metrics: ScenarioMetrics;
    provenance: any;
  }>;
  cross_hazard_critical_roads: CrossHazardRoadCriticality[];
  emergency_accessibility: EmergencyAccessibilityComparison[];
  cross_hazard_matrix: CrossHazardMatrixEntry[];
  optimization_candidates: OptimizationInputCandidate[];
  aggregation_assumptions: {
    independence_assumption: string;
    scoring_formula: string;
    hazard_coverage_definition: string;
  };
  cached: boolean;
}
