/**
 * Resilio City Resilience Engine — Stage 8C
 * Domain Types for Real-Road Empirical Calibration & Independent Validation
 *
 * Grounded in authentic post-disaster observations across 6 disaster hazards.
 * Zero-fabrication policy: strictly excludes synthetic fixtures from ground truth.
 */

import { FusedDamageState } from './road_damage_fusion_types.js';

/**
 * Ground Truth Quality Levels (India-First Hierarchy)
 * Only DIRECT_OBSERVED, OFFICIAL_REPORTED, and validated REMOTE_SENSING_DERIVED
 * qualify as authoritative ground truth. INFERRED and SIMULATED are disqualified.
 */
export type GroundTruthQualityLevel =
  | 'DIRECT_OBSERVED'          // PWD engineer field survey / physical measurement
  | 'OFFICIAL_REPORTED'        // Formal government disaster authority / police closure registry
  | 'REMOTE_SENSING_DERIVED'   // Validated post-disaster high-res satellite / UAV imagery
  | 'INFERRED'                 // Derived from proxy variables (DISQUALIFIED as ground truth)
  | 'SIMULATED';               // Simulation engine output (STRICTLY DISQUALIFIED as ground truth)

/**
 * Audit classification of likelihood mapping rules
 */
export type LikelihoodOriginClassification =
  | 'LITERATURE_DERIVED'       // e.g. HAZUS-MH / FEMA standard damage functions
  | 'EMPIRICALLY_CALIBRATED'   // Fitted to independent post-disaster empirical observations
  | 'ENGINEERING_ASSUMPTION'   // Mechanistic engineering judgment / IRC specifications
  | 'SCENARIO_ONLY';           // Heuristic thresholds for demonstration

/**
 * Hazard-Specific Empirical Calibration Status
 */
export type HazardCalibrationStatus =
  | 'CALIBRATED'               // >= 15 independent real records with full event holdouts
  | 'PARTIALLY_CALIBRATED'     // Real observations available, but limited event holdouts
  | 'INSUFFICIENT_REAL_LABELS' // < 15 real records; calibration aborted to protect against overfitting
  | 'UNCALIBRATED';

/**
 * Real Post-Disaster Road Damage Record
 */
export interface RealRoadDamageObservation {
  observation_id: string;
  event_id: string;
  event_name: string;
  hazard: 'Earthquake' | 'Flood' | 'Cyclone' | 'Landslide' | 'Wildfire' | 'Heatwave';
  country: 'India' | 'Global_Benchmark';
  region: string;
  city_or_district: string;
  date: string; // ISO date
  latitude: number;
  longitude: number;
  road_id: string;
  road_name: string;
  road_class: 'motorway' | 'trunk' | 'primary' | 'secondary' | 'tertiary' | 'residential';
  ground_truth_quality: GroundTruthQualityLevel;
  source_provider: string;
  source_document_or_doi: string;
  license: string;
  validation_eligible: boolean;

  // Physical Hazard Intensity
  intensity_metrics: {
    pga_g?: number;
    pgd_cm?: number;
    water_depth_m?: number;
    flow_velocity_ms?: number;
    scour_depth_m?: number;
    wind_speed_kmh?: number;
    storm_surge_m?: number;
    runout_thickness_m?: number;
    factor_of_safety?: number;
    radiant_heat_flux_kw_m2?: number;
    surface_asphalt_temp_c?: number;
    continuous_days_above_42c?: number;
  };

  // Ground Truth Damage Assessment
  observed_damage_state: FusedDamageState;
  observed_closure: boolean;
  observed_damage_measure?: {
    rut_depth_mm?: number;
    crack_length_m?: number;
    damaged_area_sqm?: number;
    scour_volume_m3?: number;
    debris_depth_m?: number;
  };
  causality_classification: 'PRE_EXISTING_DAMAGE' | 'POST_DISASTER_DAMAGE' | 'UNKNOWN_CAUSALITY';
  notes: string;
}

/**
 * Single Calibration Record in the Unified Calibration Dataset
 */
export interface RoadDamageCalibrationRecord {
  record_id: string;
  event_id: string;
  road_id: string;
  corridor_id?: string;
  hazard: string;
  hazard_intensity_summary: string;
  observed_damage_state: FusedDamageState;
  observed_damage_measure?: Record<string, number>;
  observation_source: string;
  observation_timestamp: string;
  ground_truth_quality: GroundTruthQualityLevel;
  split_assignment: 'CALIBRATION' | 'VALIDATION' | 'FINAL_HOLDOUT';
  model_prediction?: FusedDamageState;
  model_probability?: number;
  full_posterior?: Record<FusedDamageState, number>;
  uncertainty?: number;
  quality_score?: number;
}

/**
 * Event-Level Split Definition
 */
export interface CalibrationDatasetSplit {
  calibration_events: string[];
  validation_events: string[];
  final_holdout_events: string[];
  total_records: number;
  calibration_records: number;
  validation_records: number;
  final_holdout_records: number;
  quarantine_verified: boolean;
}

/**
 * Probability Calibration Metrics (Brier, ECE, Reliability Curve)
 */
export interface CalibrationMetricsResult {
  brier_score: number;
  expected_calibration_error: number; // ECE (0.0 to 1.0)
  maximum_calibration_error: number;  // MCE (0.0 to 1.0)
  reliability_curve: Array<{
    bin_index: number;
    mean_predicted_prob: number;
    observed_frequency: number;
    sample_count: number;
  }>;
  calibration_slope?: number;
  calibration_intercept?: number;
}

/**
 * Classification & Discrimination Metrics
 */
export interface DiscriminationMetricsResult {
  macro_f1: number;
  balanced_accuracy: number;
  auroc: number;
  auprc: number;
  ordinal_error: number; // Mean absolute distance between discrete ordered ranks
  confusion_matrix: Record<FusedDamageState, Record<FusedDamageState, number>>;
  per_class_f1: Record<FusedDamageState, number>;
}

/**
 * Continuous Damage Metric Evaluation (where continuous measures exist)
 */
export interface ContinuousDamageMetrics {
  metric_name: string;
  sample_size: number;
  mae: number;
  rmse: number;
  r2: number;
}

/**
 * 5-Way Multi-Model Comparison Baseline
 */
export interface ModelComparisonResult {
  model_name:
    | 'Current Resilio Fusion (Stage 8B)'
    | 'Hazard-Only Physics Model'
    | 'Existing-Condition-Only Model'
    | 'Image-Only Model'
    | 'Calibrated Fusion (Stage 8C)';
  brier_score: number;
  ece: number;
  macro_f1: number;
  balanced_accuracy: number;
  auroc: number;
  notes: string;
}

/**
 * Spatial GPS-to-Road Validation Report
 */
export interface SpatialValidationResult {
  total_sampled_observations: number;
  matched_count: number;
  unmatched_count: number;
  match_rate_percentage: number;
  median_match_distance_m: number;
  p95_match_distance_m: number;
  max_match_distance_m: number;
}

/**
 * Hazard Calibration Assessment Summary
 */
export interface HazardSpecificCalibrationSummary {
  hazard: string;
  status: HazardCalibrationStatus;
  total_real_events: number;
  total_real_records: number;
  indian_events_count: number;
  calibration_events: string[];
  validation_events: string[];
  holdout_events: string[];
  brier_score_uncalibrated: number;
  brier_score_calibrated: number;
  ece_uncalibrated: number;
  ece_calibrated: number;
  macro_f1: number;
  auroc: number;
  primary_blocker?: string;
}
