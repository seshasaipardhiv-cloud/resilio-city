/**
 * Resilio City Resilience Engine — Stage R11
 * Model Validation, Calibration & Historical Backtesting Types
 *
 * Enforces strict scientific contracts:
 * 1. Provenance Classification: OBSERVED, MODELLED, DERIVED, REFERENCE_BENCHMARK.
 * 2. Ground-Truth Quality Levels: DIRECT_FIELD_OBSERVED, OFFICIAL_INSPECTION, REMOTE_SENSING_DERIVED, INSUFFICIENT_DATA.
 * 3. Temporal Isolation: t_prediction <= t_observation; future evidence leakage strictly forbidden.
 * 4. Zero Synthetic Ground Truth: Qualitative reports are never converted into synthetic depths.
 * 5. Honest Missing Data: If network/sensor data are unobserved, report INSUFFICIENT_OBSERVATIONAL_DATA.
 */

export type ProvenanceClassification =
  | 'OBSERVED'
  | 'MODELLED'
  | 'DERIVED'
  | 'REFERENCE_BENCHMARK';

export type GroundTruthQuality =
  | 'DIRECT_FIELD_OBSERVED'
  | 'OFFICIAL_INSPECTION'
  | 'REMOTE_SENSING_DERIVED'
  | 'INSUFFICIENT_DATA';

export type ObservedRoadState =
  | 'DRY'
  | 'IMPAIRED'
  | 'PASSABLE'
  | 'IMPASSABLE'
  | 'CLOSED'
  | 'UNKNOWN';

export type ModelledRoadState =
  | 'ROAD_OPEN'
  | 'ROAD_IMPAIRED'
  | 'ROAD_CLOSED'
  | 'STRUCTURALLY_COLLAPSED';

export type AdaptationEvidenceClassification =
  | 'DIRECTLY_VALIDATED'
  | 'PARTIALLY_VALIDATED'
  | 'REFERENCE_ONLY'
  | 'UNVALIDATED';

export type HazardType =
  | 'FLOOD'
  | 'CYCLONE'
  | 'EARTHQUAKE'
  | 'LANDSLIDE'
  | 'WILDFIRE'
  | 'HEATWAVE'
  | 'COMPOUND_CASCADE';

/**
 * Standardized authentic observation record for validation.
 */
export interface ValidationObservation {
  observation_id: string;
  event_id: string;
  source: string;
  source_provider: string;
  source_url: string;
  source_document_or_doi: string;
  timestamp: string;               // ISO-8601 UTC
  location: {
    latitude: number;
    longitude: number;
    city_id: string;
    city_name: string;
    road_id?: string | undefined;
    road_name?: string | undefined;
  };
  variable: string;                 // 'INUNDATION_STATE' | 'WATER_DEPTH' | 'ROAD_PASSABILITY' | 'ROAD_CLOSURE' | 'CAPACITY_LOSS' | 'TRAFFIC_DELAY' | 'SURGE_HEIGHT' | 'SCOUR_DEPTH'
  measurement: {
    value: number | string | boolean;
    unit: string;
    qualitative_label?: string | undefined;
    uncertainty_std?: number | undefined;
  };
  collection_method: string;
  provenance_class: ProvenanceClassification;
  quality_status: GroundTruthQuality;
  license: string;
  notes?: string | undefined;
}

/**
 * Historical disaster event with documented timeline chronology.
 */
export interface ChronologyStep {
  step_index: number;
  time_iso: string;
  elapsed_hours_from_onset: number;
  stage_name: string;
  variable: string;
  observed_value: string | number;
  unit: string;
  causal_predecessor_step?: number | undefined;
  literature_or_official_source: string;
  is_directly_measured: boolean;
}

export interface HistoricalDisasterEvent {
  event_id: string;
  event_name: string;
  hazard_type: HazardType;
  country: string;
  region: string;
  city_id: string;
  city_name: string;
  start_date: string;              // ISO-8601
  end_date: string;                // ISO-8601
  peak_date: string;               // ISO-8601
  source_authority: string;
  official_report_title: string;
  official_report_url: string;
  license: string;
  observations: ValidationObservation[];
  documented_chronology: ChronologyStep[];
  network_data_availability: {
    has_traffic_sensor_data: boolean;
    has_road_closure_advisories: boolean;
    has_continuous_volume_counts: boolean;
    status_label: 'SUFFICIENT_ROAD_CLOSURES' | 'INSUFFICIENT_OBSERVATIONAL_DATA';
    data_limitations: string;
  };
}

/**
 * Temporal Isolation Guard evaluation result.
 */
export interface TemporalIsolationCheck {
  is_valid: boolean;
  prediction_timestamp: string;
  observation_timestamp: string;
  delta_hours: number;
  error?: string | undefined;
}

/**
 * Probabilistic calibration metrics.
 */
export interface ReliabilityCurveBin {
  bin_index: number;
  bin_center: number;
  confidence_min: number;
  confidence_max: number;
  sample_count: number;
  mean_predicted_confidence: number;
  empirical_accuracy: number;
  calibration_gap: number;
}

export interface ProbabilityCalibrationReport {
  target_variable: string;
  sample_size: number;
  brier_score: number;
  brier_score_ci_95: [number, number];
  expected_calibration_error_ece: number;
  reliability_bins: ReliabilityCurveBin[];
  precision: number;
  recall: number;
  f1_score: number;
  auroc: number | null;
  auroc_warning?: string | undefined;
  pr_auc: number | null;
  small_sample_warning: boolean;
  zero_fabrication_confirmed: boolean;
  class_distribution?: {
    positive_count: number;
    negative_count: number;
    positive_ratio: number;
    negative_ratio: number;
  };
  metric_applicability_status?: 'FULLY_APPLICABLE' | 'SINGLE_CLASS_SUPPRESSED' | 'INSUFFICIENT_SAMPLE_SIZE';
}

/**
 * Spatial flood validation report.
 */
export interface SpatialValidationPointResult {
  observation_id: string;
  latitude: number;
  longitude: number;
  observed_flooded: boolean;
  modeled_flood_probability: number;
  modeled_flooded_binary: boolean; // MAP threshold tau = 0.50
  outcome: 'TRUE_POSITIVE' | 'FALSE_POSITIVE' | 'TRUE_NEGATIVE' | 'FALSE_NEGATIVE';
  distance_to_nearest_flooded_cell_m: number;
}

export interface SpatialValidationReport {
  city_id: string;
  event_id: string;
  total_observations: number;
  hit_rate: number;                // TP / (TP + FN)
  false_alarm_rate: number;        // FP / (FP + TN)
  missed_detection_rate: number;   // FN / (TP + FN)
  threat_score_csi: number;        // TP / (TP + FP + FN)
  mean_spatial_distance_error_m: number;
  contingency_table: {
    true_positives: number;
    false_positives: number;
    true_negatives: number;
    false_negatives: number;
  };
  point_results: SpatialValidationPointResult[];
  data_limitations: string;
}

/**
 * Road passability & condition validation report.
 */
export interface RoadValidationItem {
  road_id: string;
  road_name: string;
  observed_state: ObservedRoadState;
  modeled_state: ModelledRoadState;
  observed_closure: boolean;
  modeled_closure_probability: number;
  is_closure_concordant: boolean;
  observed_depth_m?: number | undefined; // Only if directly measured, never fabricated
  modeled_depth_m?: number | undefined;
  notes: string;
}

export interface RoadValidationReport {
  city_id: string;
  event_id: string;
  total_roads_evaluated: number;
  closure_accuracy: number;
  closure_sensitivity: number;
  closure_specificity: number;
  confusion_matrix: Record<string, Record<string, number>>;
  road_results: RoadValidationItem[];
  depth_fabrication_audit: {
    synthetic_depth_injected: boolean;
    qualitative_observations_unmodified: boolean;
  };
}

/**
 * Network-level disruption validation report.
 */
export interface NetworkValidationReport {
  city_id: string;
  event_id: string;
  status: 'VALIDATED' | 'INSUFFICIENT_OBSERVATIONAL_DATA';
  sample_size_sensors: number;
  predicted_connectivity_loss: number;
  predicted_connectivity_ci_95: [number, number];
  observed_disruption_metric: number | null;
  metric_unit: string;
  observed_vs_predicted_residual: number | null;
  data_limitations: string;
  is_fabricated: boolean;
}

/**
 * Cascade chronology validation report.
 */
export interface CascadeTransitionValidation {
  source_node: string;
  target_node: string;
  expected_sequence_order: number;
  predicted_time_hours: number;
  documented_time_hours: number;
  timing_error_hours: number;
  order_correct: boolean;
  literature_attribution: string;
  is_directly_measured: boolean;
}

export interface CascadeChronologyValidationReport {
  event_id: string;
  event_name: string;
  total_transitions_evaluated: number;
  order_concordance_rate: number;
  mean_timing_error_hours: number;
  max_timing_error_hours: number;
  transitions: CascadeTransitionValidation[];
  scientific_governance: string;
}

/**
 * Empirical adaptation validation report.
 */
export interface AdaptationInterventionValidation {
  intervention_id: string;
  intervention_name: string;
  classification: AdaptationEvidenceClassification;
  governing_standard_or_literature: string;
  observed_benchmarks_available: string;
  modelled_assumptions: string;
  known_field_limitations: string;
}

export interface AdaptationValidationReport {
  catalog_version: string;
  interventions: AdaptationInterventionValidation[];
  overall_summary: string;
}

export type EmpiricalValidationAvailability =
  | 'AVAILABLE'
  | 'PARTIAL'
  | 'INSUFFICIENT_OBSERVATIONAL_DATA'
  | 'NOT_IMPLEMENTED';

export interface DataCoverageSummary {
  historical_events_count: number;
  events_with_spatial_observations: number;
  events_with_road_observations: number;
  events_with_network_observations: number;
  events_with_compound_chronology: number;
  total_observations_count: number;
  observations_by_provenance: {
    observed: number;
    modelled: number;
    derived: number;
    reference_benchmark: number;
  };
}

export interface EventForensicView {
  event_id: string;
  event_name: string;
  city_id: string;
  city_name: string;
  event_date: string;
  prediction_cutoff_timestamp: string;
  prediction_cutoff?: string; // Stage R11.2 alias
  observation_timestamp: string;
  model_version: string;
  dataset_version: string;
  commit_hash: string;
  available_observations_count: number;
  quarantined_holdout_count: number;
  evidence_count?: number; // Stage R11.2 total evidence
  holdout_size?: number; // Stage R11.2 holdout count
  temporal_isolation_status?: 'VERIFIED_ISOLATED' | 'LEAKAGE_DETECTED';
  evaluated_variables: string[];
  available_variables?: string[]; // Stage R11.2 alias
  unsupported_variables: string[];
  missing_variables?: string[]; // Stage R11.2 missing variables
  validation_coverage?: Record<'flood' | 'road' | 'network' | 'cascade' | 'adaptation', EmpiricalValidationAvailability>;
  applicable_model_stages?: string[];
  source_list?: string[];
  evidence_completeness?: {
    score: number; // 0.0 to 1.0 descriptive coverage
    label: string;
    description: string;
  };
  provenance_isolation_audit: {
    observed_metrics_count: number;
    model_predictions_count: number;
    derived_metrics_count: number;
    reference_benchmarks_count: number;
    scores_merged: boolean;
  };
}

/**
 * City-by-city validation matrix row.
 */
export interface CityValidationMatrixRow {
  city_id: string;
  city_name: string;
  primary_event_id: string;
  event_name: string;
  event_count: number;
  observation_count: number;
  flood_validation_status: 'VALIDATED' | 'PARTIALLY_VALIDATED' | 'CALIBRATION_BENCHMARK' | 'VALIDATED_HOLDOUT' | 'NO_DATA';
  flood_validation_availability: EmpiricalValidationAvailability;
  flood_sample_size: number;
  road_validation_status: 'VALIDATED' | 'PARTIALLY_VALIDATED' | 'VALIDATED_HOLDOUT' | 'NO_DATA';
  road_validation_availability: EmpiricalValidationAvailability;
  road_sample_size: number;
  network_validation_status: 'VALIDATED' | 'INSUFFICIENT_OBSERVATIONAL_DATA' | 'NO_DATA';
  network_validation_availability: EmpiricalValidationAvailability;
  network_sensor_count: number;
  cascade_validation_status: 'VALIDATED' | 'VALIDATED_CHRONOLOGY' | 'REFERENCE_ONLY' | 'NOT_APPLICABLE';
  compound_validation_availability: EmpiricalValidationAvailability;
  adaptation_validation_status: 'PARTIALLY_VALIDATED' | 'REFERENCE_ONLY' | 'UNVALIDATED';
  adaptation_validation_availability: EmpiricalValidationAvailability;
  data_limitations: string;
}

/**
 * Historical Backtest execution request & result.
 */
export interface BacktestExecutionRequest {
  event_id: string;
  prediction_cutoff_iso: string;   // t_prediction <= t_observation
  prng_seed?: number | undefined;
  run_flood_validation?: boolean | undefined;
  run_road_validation?: boolean | undefined;
  run_network_validation?: boolean | undefined;
  run_cascade_validation?: boolean | undefined;
}

export interface BacktestExecutionResult {
  backtest_id: string;
  model_version: string;
  parameter_version: string;
  dataset_version: string;
  git_commit: string;
  validation_timestamp: string;
  event: {
    event_id: string;
    event_name: string;
    city_id: string;
    city_name: string;
  };
  temporal_isolation: TemporalIsolationCheck;
  frozen_observations_count: number;
  quarantined_holdout_count: number;
  flood_validation?: SpatialValidationReport | undefined;
  road_validation?: RoadValidationReport | undefined;
  network_validation?: NetworkValidationReport | undefined;
  cascade_validation?: CascadeChronologyValidationReport | undefined;
  calibration_report?: ProbabilityCalibrationReport | undefined;
  overall_integrity: {
    temporal_leakage_prevented: boolean;
    zero_synthetic_observations: boolean;
    deterministic_reproducibility: boolean;
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// STAGE R11.2: CANONICAL EVIDENCE REGISTRY & PRODUCTION CERTIFICATION TYPES
// ═══════════════════════════════════════════════════════════════════════════

export type EvidencePartition = 'TRAINING_CALIBRATION' | 'VALIDATION' | 'REFERENCE_BENCHMARK';

/**
 * Standardized authentic evidence item for Canonical Evidence Registry.
 */
export interface ValidationEvidenceItem {
  evidence_id: string;
  event_id: string;
  city: string;
  date_time: string; // ISO-8601 UTC
  variable: string;
  value: number | string | boolean;
  unit: string;
  source: string;
  source_type: string; // e.g. 'MUNICIPAL_TELEMETRY', 'NHAI_INSPECTION', 'POLICE_ADVISORY', 'REMOTE_SENSING'
  provenance_tier: ProvenanceClassification; // Strictly OBSERVED | MODELLED | DERIVED | REFERENCE_BENCHMARK
  observation_method: string;
  spatial_resolution: string;
  temporal_resolution: string;
  quality_status: GroundTruthQuality;
  license: string;
  dataset_version: string;
  partition: EvidencePartition;
}

/**
 * Canonical evidence registry catalog.
 */
export interface ValidationEvidenceRegistry {
  registry_version: string;
  total_evidence_items: number;
  items: ValidationEvidenceItem[];
  items_by_class: Record<ProvenanceClassification, number>;
  items_by_partition: Record<EvidencePartition, number>;
  items_by_variable: Record<string, number>;
  governance: {
    zero_synthetic_observations: boolean;
    disjoint_provenance_enforced: boolean;
  };
}

/**
 * Explicit Network Validation Gap Coverage report.
 */
export interface NetworkValidationCoverage {
  status: 'INSUFFICIENT_OBSERVATIONAL_DATA';
  available_network_observations_count: number; // Strictly 0
  missing_network_variables: string[];
  required_fields_for_future_validation: string[];
  events_that_could_support_network_validation: string[];
  why_current_events_are_insufficient: string;
  data_limitations: string;
  zero_fabrication_confirmed: boolean;
}

/**
 * Validation coverage scorecard row per event.
 */
export interface ValidationCoverageScorecardRow {
  event_id: string;
  event_name: string;
  city_name: string;
  flood: EmpiricalValidationAvailability;
  road: EmpiricalValidationAvailability;
  network: EmpiricalValidationAvailability;
  cascade: EmpiricalValidationAvailability;
  adaptation: EmpiricalValidationAvailability;
  evidence_completeness_ratio: number; // 0.0 to 1.0 descriptive coverage
  evidence_completeness_label: string; // e.g. "3/4 domains verified (75%)"
}

/**
 * Overall Validation Coverage Scorecard matrix.
 */
export interface ValidationCoverageScorecard {
  matrix: ValidationCoverageScorecardRow[];
  total_events: number;
  summary_counts: {
    available: number;
    partial: number;
    insufficient: number;
    not_implemented: number;
  };
  governance_notice: string;
}

/**
 * Validation Run Reproducibility Metadata.
 */
export interface ValidationRunMetadata {
  validation_run_id: string;
  model_version: string;
  dataset_version: string;
  source_registry_version: string;
  git_commit: string;
  event_ids: string[];
  parameter_version: string;
  timestamp: string; // ISO-8601 UTC
  flood_engine_version?: string | undefined;
  flood_parameter_version?: string | undefined;
  flood_literature_registry_version?: string | undefined;
  prediction_cutoff_timestamp?: string | undefined;
  results_summary?: {
    flood_hit_rate?: number | undefined;
    road_concordance_rate?: number | undefined;
    brier_score?: number | undefined;
    ece?: number | undefined;
    cascade_order_concordance?: number | undefined;
  } | undefined;
}

/**
 * Validation Run History.
 */
export interface ValidationRunHistory {
  runs: ValidationRunMetadata[];
  active_run_id: string;
  total_recorded_runs: number;
}

/**
 * Metric comparison row between two runs.
 */
export interface MetricComparisonItem {
  metric_name: string;
  value_a: number | string | null;
  value_b: number | string | null;
  absolute_change: number | null;
  applicability: 'APPLICABLE' | 'SINGLE_CLASS_SUPPRESSED' | 'INSUFFICIENT_DATA';
}

/**
 * Model Version Comparison Result.
 */
export interface ValidationRunComparison {
  run_a_id: string;
  run_b_id: string;
  model_version_a: string;
  model_version_b: string;
  comparability_status: 'COMPARABLE' | 'INCOMPATIBLE_EVENT_MISMATCH' | 'INCOMPATIBLE_OBSERVATION_MISMATCH' | 'INCOMPATIBLE_CUTOFF_MISMATCH';
  is_comparable: boolean;
  event_id: string;
  metrics: MetricComparisonItem[];
  diagnostic_message: string;
}

/**
 * Partition Holdout Integrity Audit Result.
 */
export interface PartitionIntegrityAudit {
  is_valid: boolean;
  partition_leakage_detected: boolean;
  future_observation_detected: boolean;
  future_parameter_detected: boolean;
  dataset_mismatch_detected: boolean;
  model_mismatch_detected: boolean;
  errors: string[];
  total_observations_audited: number;
  audit_timestamp: string;
}
