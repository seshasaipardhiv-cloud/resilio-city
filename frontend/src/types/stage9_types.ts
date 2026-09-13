/**
 * RESILIO CITY — STAGE 9 FRONTEND TYPES
 *
 * Types for:
 * 1. Universal Road Risk Profile (6 risk dimensions + provisional weighting)
 * 2. Model Explainability & Scientific Decomposition (6-part breakdown)
 * 3. Temporal Digital Twin (7 states, freshness, gated forecasting)
 * 4. Multi-Criteria Emergency Routing (FASTEST, LOWEST_MODELED_RISK, BALANCED)
 * 5. Municipal Resilience Dashboard (9 panels + provisional resilience index)
 * 6. Compound Hazard Interactions
 */

export type RiskWeightStatus =
  | 'PROVISIONAL_RISK_WEIGHTING'
  | 'LITERATURE_SUPPORTED'
  | 'EMPIRICALLY_CALIBRATED'
  | 'ENGINEERING_ASSUMPTION'
  | 'USER_CONFIGURED';

export type HazardCalibrationStatus =
  | 'CALIBRATED'
  | 'PARTIALLY_CALIBRATED'
  | 'INSUFFICIENT_DATA'
  | 'LITERATURE_PRIOR_ONLY'
  | 'NOT_VALIDATED';

export interface RiskDimensionScores {
  physical_damage_risk: number;
  operational_disruption_risk: number;
  network_connectivity_risk: number;
  emergency_access_risk: number;
  pavement_deterioration_risk: number;
  observed_condition_risk: number;
}

export interface UniversalRoadRiskScore {
  road_id: string;
  road_name: string;
  total_road_risk: number;
  road_risk_state: string;
  risk_dimensions: RiskDimensionScores;
  dimensions?: RiskDimensionScores;
  dimension_weights: Record<string, number>;
  risk_weight_status: RiskWeightStatus;
  risk_probability: number;
  uncertainty: number;
  evidence_count: number;
  evidence_sources: string[];
  calibration_status: HazardCalibrationStatus;
  why_ranked: string;
  top_contributors: Array<{
    factor: string;
    contribution_pct: number;
    evidence_type: 'OBSERVED' | 'MODELLED' | 'INFERRED' | 'SIMULATED';
    citation_or_source: string;
  }>;
  evaluated_at: string;
}

export interface ScientificDecomposition {
  observed: string[];
  modelled: string[];
  inferred: string[];
  simulated: string[];
  calibrated: string[];
  unknown: string[];
}

export interface RiskExplainabilityReport {
  road_id: string;
  road_name: string;
  risk_state: string;
  total_risk_pct: number;
  top_contributors: Array<{
    rank: number;
    factor: string;
    contribution_pct: number;
    evidence_type: 'OBSERVED' | 'MODELLED' | 'INFERRED' | 'SIMULATED';
    citation_or_source: string;
    details: string;
  }>;
  scientific_decomposition: ScientificDecomposition;
  calibration_transparency: {
    hazard: string;
    status: HazardCalibrationStatus;
    validation_level: string;
    empirical_limitations: string;
  };
  uncertainty_budget: {
    total_uncertainty: number;
    epistemic_uncertainty: number;
    aleatory_uncertainty: number;
    freshness_penalty_applied: boolean;
  };
  weighting_explanation: {
    method: 'PROVISIONAL_RISK_WEIGHTING';
    status: 'ENGINEERING_ASSUMPTION';
    description: string;
  };
  plain_language_summary: string;
  generated_at: string;
}

export type TemporalState =
  | 'HISTORICAL'
  | 'BASELINE'
  | 'CURRENT'
  | 'SCENARIO'
  | 'POST_EVENT'
  | 'FORECAST'
  | 'REPAIR_SCENARIO';

export type ObservationFreshness = 'CURRENT' | 'RECENT' | 'STALE' | 'UNKNOWN';

export type MetadataClass = 'OBSERVED' | 'MODELLED' | 'INFERRED' | 'SIMULATED';

export const STAGE_9_VERSION = '9.0.0';

export interface TimelineEvent {
  id: string;
  date: string;
  event_type: 'SURFACE_SURVEY' | 'CITIZEN_GRIEVANCE' | 'MAINTENANCE_RECORD' | 'DISASTER_EVENT' | 'SIMULATED_REPAIR' | 'MODELLED_FORECAST';
  source: string;
  metadata_class: MetadataClass;
  value_description: string;
  metric_name: string;
  metric_value: number;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
  provenance_note?: string;
}

export interface CorridorTimeSeriesResult {
  corridor_id: string;
  road_name: string;
  city_id: string;
  current_freshness: ObservationFreshness;
  data_validity_window_days: number;
  days_since_last_observation: number;
  temporal_states_available: TemporalState[];
  events: TimelineEvent[];
  forecast_status: 'AVAILABLE' | 'INSUFFICIENT_HISTORY';
  forecasts?: Array<{
    target_year: number;
    rci_projected: number;
    rci_lower_bound: number;
    rci_upper_bound: number;
    deterioration_rate_pct_per_yr: number;
    confidence_interval_width: number;
    basis: string;
  }>;
  forecast_ineligibility_reason?: string;
  summary: string;
}

export type EmergencyRouteType = 'FASTEST_ROUTE' | 'LOWEST_MODELED_RISK_ROUTE' | 'BALANCED_ROUTE';

export interface RouteSegmentDetail {
  edgeId: string;
  roadName: string;
  sourceNode: string;
  targetNode: string;
  lengthMeters: number;
  travelTimeSeconds: number;
  damageState: string;
  modeledRiskScore: number;
  potholeCount: number;
  isClosed: boolean;
  coordinates: [number, number][];
}

export interface EmergencyRouteResult {
  routeType: EmergencyRouteType;
  originNodeId: string;
  destinationFacilityId: string;
  destinationFacilityName: string;
  facilityType: string;
  isViable: boolean;
  rejectionReason?: string;
  totalDistanceKm: number;
  estimatedDurationMinutes: number;
  accumulatedModeledRisk: number;
  averageSegmentRisk: number;
  potholeCountOnRoute: number;
  damagedSegmentsCount: number;
  closedSegmentsEncountered: number;
  pathNodeIds: string[];
  segments: RouteSegmentDetail[];
  routeCoordinates: [number, number][];
  whyThisRoute: string;
  riskEvaluationStatus: 'PROVISIONAL_RISK_WEIGHTING';
}

export interface EmergencyConnectivitySummary {
  cityId: string;
  totalFacilities: number;
  operationalFacilities: number;
  isolatedFacilities: Array<{
    id: string;
    name: string;
    type: string;
    status: string;
  }>;
  emergencyReachabilityRatio: number;
  averageResponseTimeMinutes: number;
  baselineResponseTimeMinutes: number;
  responseTimeDelayPercent: number;
  fragmentationRatio: number;
  evaluatedAt: string;
}

export interface MunicipalResilienceDashboardData {
  city_id: string;
  timestamp: string;
  provisional_index: boolean;
  provisional_notice: string;
  panel1_universal_risk: {
    mean_risk: number;
    high_risk_roads: number;
    critical_roads: number;
    total_evaluated: number;
    status: string;
  };
  panel2_compound_vulnerability: {
    active_scenarios_count: number;
    scenarios: Array<{
      id: string;
      name: string;
      hazard_1: string;
      hazard_2: string;
      interaction_status: string;
      scientific_citation: string;
      physical_mechanism: string;
      is_empirical: boolean;
    }>;
  };
  panel3_emergency_readiness: {
    reachability_ratio: number;
    average_response_minutes: number;
    delay_percent: number;
    isolated_facilities_count: number;
    isolated_facilities: any[];
  };
  panel4_pavement_vs_disaster: {
    average_pavement_deterioration_risk: number;
    average_physical_damage_risk: number;
    average_observed_condition_risk: number;
    structural_insight: string;
  };
  panel5_data_freshness: {
    total_observations: number;
    current_count: number;
    recent_count: number;
    stale_count: number;
    expired_count: number;
    stale_warning: string;
  };
  panel6_active_hazards: {
    hazard_count: number;
    statuses: Array<{
      hazard: string;
      calibration_status: string;
      confidence: string;
      note: string;
    }>;
  };
  panel7_critical_corridors: {
    count: number;
    corridors: Array<{
      id: string;
      name: string;
      class: string;
      length_meters: number;
      potholes: number;
      risk: number;
      damage_state: string;
      dimensions: RiskDimensionScores;
    }>;
  };
  panel8_network_fragmentation: {
    component_count: number;
    fragmentation_ratio: number;
    isolated_hospitals: string[];
  };
  panel9_resilience_index: {
    score: number;
    category: 'HIGH_RESILIENCE' | 'MODERATE_RESILIENCE' | 'AT_RISK';
    formula: string;
    components: {
      mean_road_risk: number;
      emergency_reachability: number;
      fragmentation_ratio: number;
      data_freshness_ratio: number;
    };
    provisional_index: boolean;
  };
}
