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
  | 'DIRECT_FIELD_MEASUREMENT' // PWD engineer field survey / physical measurement / core testing
  | 'OFFICIAL_INSPECTION'      // Formal government engineering inspection (NHAI, DOT, PWD)
  | 'DIRECT_OBSERVED'          // Backward-compat alias for DIRECT_FIELD_MEASUREMENT
  | 'OFFICIAL_REPORTED'        // Formal government disaster authority / police closure registry
  | 'HIGH_QUALITY_REMOTE_SENSING' // Validated post-disaster high-res satellite / UAV / LiDAR imagery
  | 'REMOTE_SENSING_DERIVED'   // Backward-compat alias for HIGH_QUALITY_REMOTE_SENSING
  | 'IMAGE_DERIVED'            // Independent georeferenced ground-level post-disaster imagery
  | 'INFERRED'                 // Derived from proxy variables (DISQUALIFIED as ground truth)
  | 'SIMULATED';               // Simulation engine output (STRICTLY DISQUALIFIED as ground truth)

/**
 * Stage R3 Part 2: Calibration Label Quality Classification
 */
export type CalibrationLabelQualityClassification =
  | 'VERIFIED_PRIMARY_OBSERVATION'
  | 'VERIFIED_SECONDARY_SOURCE'
  | 'HISTORICAL_CATALOG'
  | 'INFERRED'
  | 'TEST_FIXTURE'
  | 'UNKNOWN';

export type CalibrationEvidenceStrength =
  | 'STRONG'
  | 'LIMITED'
  | 'INSUFFICIENT';

export interface AuditedCalibrationLabelRecord {
  source: string;
  source_record_id: string;
  event_id: string;
  road_id: string;
  damage_state: FusedDamageState;
  measurement: Record<string, number | string>;
  timestamp: string;
  verification: string;
  provenance: string;
  classification: CalibrationLabelQualityClassification;
  calibration_evidence: CalibrationEvidenceStrength;
}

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
  | 'LITERATURE_PRIOR'         // Literature prior fragility lookup; empirical parameter fitting deferred
  | 'ENGINEERING_HEURISTIC'    // Engineering heuristic lookup table; empirical parameter fitting deferred
  | 'INSUFFICIENT_REAL_LABELS' // < 15 real records; calibration aborted to protect against overfitting
  | 'INSUFFICIENT_DATA'        // Explicitly defined in Stage 8D for data-deficient hazards
  | 'UNCALIBRATED';

/**
 * Real Dataset Candidate Record (Stage 8E Candidate Audit)
 */
export interface RealDatasetCandidateRecord {
  candidate_id: string;
  source: string;
  event: string;
  date: string;
  country: string;
  road_geometry: string;
  road_id: string;
  damage_label: FusedDamageState;
  damage_measurement: Record<string, number | string>;
  ground_truth_type: GroundTruthQualityLevel;
  license: string;
  actual_record_count: number;
  geolocation_accuracy: string;
  time_accuracy: string;
  validation_eligibility: boolean;
  notes?: string;
}

/**
 * Real Disaster Event Metadata (Stage 8E Event Catalog)
 */
export interface RealDisasterEventMetadata {
  event_id: string;
  event_name: string;
  hazard: 'Earthquake' | 'Flood' | 'Cyclone' | 'Landslide' | 'Wildfire' | 'Heatwave';
  country: 'India' | 'Global_Benchmark';
  region: string;
  start_date: string;
  end_date: string;
  source: string;
  road_observation_count: number;
  ground_truth_quality: GroundTruthQualityLevel;
  geometry_available: boolean;
  damage_measurement_available: boolean;
  validation_eligible: boolean;
  license: string;
  notes?: string;
}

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
    debris_depth_m?: number;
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
    water_depth_m?: number;
    closure_duration_h?: number;
    road_displacement_m?: number;
  };
  causality_classification:
    | 'PRE_EXISTING_DAMAGE'
    | 'POST_DISASTER_DAMAGE'
    | 'COMBINED_LOSS_ACCOUNT'
    | 'UNKNOWN_CAUSALITY';
  classification?: CalibrationLabelQualityClassification;
  calibration_evidence?: CalibrationEvidenceStrength;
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
 * 6-Way Multi-Model Comparison Baseline (Stage 8E Extension)
 */
export interface ModelComparisonResult {
  model_name:
    | 'Current Resilio Fusion (Stage 8B)'
    | 'Hazard-Only Physics Model'
    | 'Existing-Condition-Only Model'
    | 'Image-Only Model'
    | 'Calibrated Fusion (Stage 8C)'
    | 'Calibrated Fusion v2 (Stage 8E Expanded)';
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

/**
 * Domain Transfer Evaluation (India vs Global Benchmarks)
 */
export interface DomainTransferEvaluation {
  hazard: string;
  global_results: {
    record_count: number;
    event_count: number;
    brier_score: number;
    ece: number;
    macro_f1: number;
    auroc: number;
    status: HazardCalibrationStatus;
  };
  india_results: {
    record_count: number;
    event_count: number;
    brier_score: number;
    ece: number;
    macro_f1: number;
    auroc: number;
    status: HazardCalibrationStatus;
  };
  domain_shift_detected: boolean;
  notes: string;
}

/**
 * Calibration Drift Metrics (v1 vs v2)
 */
export interface CalibrationDriftMetrics {
  hazard: string;
  probability_drift_wasserstein: number; // Wasserstein distance between v1 and v2 posterior distributions
  event_domain_drift_divergence: number; // Jensen-Shannon / KL divergence across event categories
  geographic_domain_shift: number;      // Shift between Indian and global benchmark datasets
  drift_acceptable: boolean;
  version_transition_approved: boolean;
  notes?: string;
}

/**
 * Hazard Calibration Production Matrix
 */
export interface HazardCalibrationMatrixEntry {
  hazard: 'Earthquake' | 'Flood' | 'Cyclone' | 'Landslide' | 'Wildfire' | 'Heatwave';
  status: HazardCalibrationStatus;
  india_events: number;
  global_events: number;
  total_events: number;
  india_structural_records: number;
  global_structural_records: number;
  total_records: number;
  calibration_method: 'Isotonic' | 'Platt' | 'Bayesian' | 'Literature_Prior_Preserved';
  holdout_brier: number;
  holdout_ece: number;
  holdout_auroc: number;
  holdout_macro_f1: number;
  domain_transfer_gap: number;
  production_gated: boolean;
  notes: string;
}

/**
 * Stage 8F: Primary-Source Evidence Classification
 */
export type PrimarySourceEvidenceType =
  | 'DIRECT_FIELD_OBSERVATION'
  | 'OFFICIAL_INSPECTION'
  | 'OFFICIAL_ENGINEERING_REPORT'
  | 'PRIMARY_RESEARCH_DATASET'
  | 'HIGH_QUALITY_REMOTE_SENSING';

/**
 * Stage 8F: Primary-Source Provenance Metadata
 */
export interface PrimarySourceMetadata {
  primary_source: string;
  source_url: string;
  source_document: string;
  page_or_table_or_figure?: string;
  ground_truth_type: PrimarySourceEvidenceType;
  doi_or_report_id: string;
  verified_publisher: string;
}

/**
 * Stage 8F: 7-Point Primary Source Verification Result
 */
export interface PrimarySourceVerificationResult {
  observation_id: string;
  source_exists: boolean;
  source_reachable: boolean;
  source_supports_record: boolean;
  event_matches: boolean;
  location_matches: boolean;
  date_matches: boolean;
  damage_label_matches: boolean;
  is_verified: boolean;
  rejection_reasons: string[];
}

/**
 * Stage 8F: Event Independence Summary
 */
export interface EventIndependenceSummary {
  unique_events: number;
  unique_sources: number;
  unique_roads: number;
  total_observations: number;
  event_to_observations_map: Record<string, number>;
  source_to_observations_map: Record<string, number>;
  road_to_observations_map: Record<string, number>;
  duplicated_records_found: number;
  duplicate_record_ids: string[];
}

/**
 * Stage 8F: Synthetic & Derived Record Audit Summary
 */
export interface SyntheticAuditSummary {
  total_audited: number;
  admitted_primary_records: number;
  rejected_synthetic_records: number;
  rejected_inferred_records: number;
  rejected_combined_loss_records: number;
  rejection_log: Array<{
    observation_id: string;
    reason: string;
    ground_truth_quality: string;
  }>;
}

/**
 * Stage 8F: Bootstrap Small-Sample Uncertainty
 */
export interface BootstrapUncertaintyMetrics {
  brier_ci_95: [number, number];
  ece_ci_95: [number, number];
  auroc_ci_95: [number, number];
  macro_f1_ci_95: [number, number];
  brier_se: number;
  ece_se: number;
  auroc_se: number;
  macro_f1_se: number;
  bootstrap_iterations: number;
}

/**
 * Stage 8F: Calibration Curve Slope and Intercept
 */
export interface CalibrationSlopeIntercept {
  slope: number;
  intercept: number;
  r_squared: number;
}

/**
 * Stage 8F: Final Hazard Calibration Production Matrix (16 Columns)
 */
export interface Stage8FFinalMatrixRow {
  hazard: 'Flood' | 'Earthquake' | 'Cyclone' | 'Landslide' | 'Wildfire' | 'Heatwave';
  verified_events: number;
  verified_records: number;
  india_events: number;
  global_events: number;
  calibration_records: number;
  holdout_records: number;
  ground_truth_quality: string;
  brier: number;
  ece: number;
  auroc: number;
  auprc: number;
  f1: number;
  calibration_status: HazardCalibrationStatus;
  uncertainty: string;
  primary_source_verified: boolean;
  blockers: string;
}
