/**
 * Resilio City Resilience Engine — Stage R11
 * Frontend Model Validation, Calibration & Historical Backtesting Types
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
  variable: string;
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
  start_date: string;
  end_date: string;
  peak_date: string;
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
}

export interface SpatialValidationPointResult {
  observation_id: string;
  latitude: number;
  longitude: number;
  observed_flooded: boolean;
  modeled_flood_probability: number;
  modeled_flooded_binary: boolean;
  outcome: 'TRUE_POSITIVE' | 'FALSE_POSITIVE' | 'TRUE_NEGATIVE' | 'FALSE_NEGATIVE';
  distance_to_nearest_flooded_cell_m: number;
}

export interface SpatialValidationReport {
  city_id: string;
  event_id: string;
  total_observations: number;
  hit_rate: number;
  false_alarm_rate: number;
  missed_detection_rate: number;
  threat_score_csi: number;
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

export interface RoadValidationItem {
  road_id: string;
  road_name: string;
  observed_state: ObservedRoadState;
  modeled_state: ModelledRoadState;
  observed_closure: boolean;
  modeled_closure_probability: number;
  is_closure_concordant: boolean;
  observed_depth_m?: number | undefined;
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
  observation_timestamp: string;
  model_version: string;
  dataset_version: string;
  commit_hash: string;
  available_observations_count: number;
  quarantined_holdout_count: number;
  evaluated_variables: string[];
  unsupported_variables: string[];
  provenance_isolation_audit: {
    observed_metrics_count: number;
    model_predictions_count: number;
    derived_metrics_count: number;
    reference_benchmarks_count: number;
    scores_merged: boolean;
  };
}

export interface CityValidationMatrixRow {
  city_id: string;
  city_name: string;
  primary_event_id: string;
  event_name: string;
  event_count?: number | undefined;
  observation_count?: number | undefined;
  flood_validation_status: 'VALIDATED' | 'PARTIALLY_VALIDATED' | 'CALIBRATION_BENCHMARK' | 'VALIDATED_HOLDOUT' | 'NO_DATA';
  flood_validation_availability?: EmpiricalValidationAvailability | undefined;
  flood_sample_size: number;
  road_validation_status: 'VALIDATED' | 'PARTIALLY_VALIDATED' | 'VALIDATED_HOLDOUT' | 'NO_DATA';
  road_validation_availability?: EmpiricalValidationAvailability | undefined;
  road_sample_size: number;
  network_validation_status: 'VALIDATED' | 'INSUFFICIENT_OBSERVATIONAL_DATA' | 'NO_DATA';
  network_validation_availability?: EmpiricalValidationAvailability | undefined;
  network_sensor_count: number;
  cascade_validation_status: 'VALIDATED' | 'VALIDATED_CHRONOLOGY' | 'REFERENCE_ONLY' | 'NOT_APPLICABLE';
  compound_validation_availability?: EmpiricalValidationAvailability | undefined;
  adaptation_validation_status: 'PARTIALLY_VALIDATED' | 'REFERENCE_ONLY' | 'UNVALIDATED';
  adaptation_validation_availability?: EmpiricalValidationAvailability | undefined;
  data_limitations: string;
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
  temporal_isolation: {
    is_valid: boolean;
    prediction_timestamp: string;
    observation_timestamp: string;
    delta_hours: number;
    error?: string | undefined;
  };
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
