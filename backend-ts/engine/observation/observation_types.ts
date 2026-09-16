/**
 * RESILIO CITY — STAGE R5
 * Scientific Observation Types & Source Taxonomy Specification
 *
 * Implements:
 * 1. Observation Classes (ROAD_CONDITION, POTHOLE, FLOOD, EARTHQUAKE_DAMAGE, CYCLONE_DAMAGE,
 *    LANDSLIDE, WILDFIRE, HEATWAVE, BRIDGE_DAMAGE, EMERGENCY_ROUTE_OBSERVATION, ROAD_CLOSURE, REPAIR_COMPLETION)
 * 2. 13-tier Source Taxonomy with strict SYNTHETIC data isolation
 * 3. 18 Mandatory Forensic Fields for real observations
 * 4. Pothole / Distress Measurement Types (DETECTED, GEOMETRICALLY_MEASURED, DEPTH_MEASURED,
 *    AREA_MEASURED, SEVERITY_OBSERVED, MODEL_PREDICTED)
 * 5. Temporal Phase Taxonomy (BEFORE_EVENT, EVENT, AFTER_EVENT, CONTROL_ROAD)
 * 6. Intervention Effect Semantics (OBSERVED, CALIBRATED_MODEL, ENGINEERING_ASSUMPTION,
 *    MODELLED_ONLY, NOT_AVAILABLE)
 * 7. 5-state Output Tagging (OBSERVED, MODELLED, DERIVED, SCENARIO, SYNTHETIC_TEST_ONLY)
 */

export type ObservationClass =
  | 'ROAD_CONDITION'
  | 'POTHOLE'
  | 'FLOOD'
  | 'EARTHQUAKE_DAMAGE'
  | 'CYCLONE_DAMAGE'
  | 'LANDSLIDE'
  | 'WILDFIRE'
  | 'HEATWAVE'
  | 'BRIDGE_DAMAGE'
  | 'EMERGENCY_ROUTE_OBSERVATION'
  | 'ROAD_CLOSURE'
  | 'REPAIR_COMPLETION';

export type SourceType =
  | 'OFFICIAL_GOVERNMENT'
  | 'OFFICIAL_MUNICIPAL'
  | 'OFFICIAL_EMERGENCY'
  | 'REMOTE_SENSING'
  | 'SENSOR'
  | 'SURVEY'
  | 'ENGINEERING_INSPECTION'
  | 'ACADEMIC_DATASET'
  | 'CROWD_SOURCED'
  | 'DERIVED'
  | 'MODELLED'
  | 'SCENARIO'
  | 'SYNTHETIC';

export type QualityFlag =
  | 'VERIFIED'
  | 'CALIBRATED_SENSOR'
  | 'PROVISIONAL'
  | 'UNVERIFIED'
  | 'REJECTED'
  | 'TEST_FIXTURE_ONLY';

export type RoadConditionMeasurementType =
  | 'DETECTED'
  | 'GEOMETRICALLY_MEASURED'
  | 'DEPTH_MEASURED'
  | 'AREA_MEASURED'
  | 'SEVERITY_OBSERVED'
  | 'MODEL_PREDICTED';

export type TemporalPhase =
  | 'BEFORE_EVENT'
  | 'EVENT'
  | 'AFTER_EVENT'
  | 'CONTROL_ROAD';

export type InterventionEffectStatus =
  | 'OBSERVED'
  | 'CALIBRATED_MODEL'
  | 'ENGINEERING_ASSUMPTION'
  | 'MODELLED_ONLY'
  | 'NOT_AVAILABLE';

export type OutputTag =
  | 'OBSERVED'
  | 'MODELLED'
  | 'DERIVED'
  | 'SCENARIO'
  | 'SYNTHETIC_TEST_ONLY';

export type HazardValidationStatus =
  | 'NOT_VALIDATED'
  | 'PARTIALLY_VALIDATED'
  | 'INTERNALLY_VERIFIED'
  | 'EXTERNALLY_VALIDATED';

export type CalibrationStatus =
  | 'CALIBRATED'
  | 'TRAINING_ONLY'
  | 'INSUFFICIENT_DATA'
  | 'NOT_APPLICABLE';

export type SpeedAttribution =
  | 'STATIC_SPEED'
  | 'HISTORICAL_TRAFFIC'
  | 'MODELLED_SPEED'
  | 'LIVE_TRAFFIC'
  | 'NOT_AVAILABLE';

export interface RealObservationRecord {
  // 18 Mandatory Forensic Fields
  readonly observation_id: string;
  readonly city_id: string;
  readonly timestamp: string;
  readonly source_type: SourceType;
  readonly source_name: string;
  readonly source_record_id: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly geometry: {
    type: 'Point' | 'LineString' | 'Polygon' | string;
    coordinates: any;
  };
  readonly observed_variable: string;
  readonly value: number | string | boolean;
  readonly unit: string;
  readonly quality_flag: QualityFlag;
  readonly spatial_accuracy: number; // in meters
  readonly temporal_accuracy: string; // e.g. "EXACT_SECONDS", "HOURLY", "DAILY"
  readonly source_url_or_reference: string;
  readonly ingestion_timestamp: string;
  readonly provenance_hash: string;

  // Domain-specific Context
  readonly observation_class: ObservationClass;
  readonly road_id?: string | undefined;
  readonly road_name?: string | undefined;
  readonly measurement_type?: RoadConditionMeasurementType | undefined;
  readonly temporal_phase?: TemporalPhase | undefined;
  readonly event_id?: string | undefined;
  readonly event_name?: string | undefined;
  readonly is_control_road?: boolean | undefined;
  readonly depth_measured_mm?: number | undefined;
  readonly depth_measurement_method?: string | undefined;
  readonly area_sqm?: number | undefined;
  readonly severity_score?: number | undefined;
  readonly causality_note?: string | undefined;
  readonly notes?: string | undefined;
}

export interface RoadValidationPair {
  road_id: string;
  road_name: string;
  city_id: string;
  observation_date: string;
  prediction_date: string;
  spatial_match_distance_meters: number;
  observed_condition: string;
  predicted_condition: string;
  observed_pothole_count: number;
  predicted_pothole_count: number;
  observed_severity: string;
  predicted_severity: string;
  measurement_type: RoadConditionMeasurementType;
  depth_measured_mm: number | null;
  depth_status: 'DEPTH_MEASURED' | 'DEPTH_NOT_MEASURED';
  temporal_phase: TemporalPhase;
  causality_statement: string;
  supported_metrics: string[];
  metrics: Record<string, number | null>;
}

export interface HazardValidationMatrixRow {
  hazard: 'EARTHQUAKE' | 'FLOOD' | 'CYCLONE' | 'LANDSLIDE' | 'WILDFIRE' | 'HEATWAVE';
  input: string;
  observed_reference: string;
  model_output: string;
  error_residual: string;
  metric: string;
  metric_values: Record<string, number | string | boolean | null>;
  holdout: string;
  limitation: string;
  status: HazardValidationStatus;
  status_reason: string;
}

export interface CalibrationAuditRecord {
  model_id: string;
  model_name: string;
  model_version: string;
  hazard_or_domain: string;
  calibration_dataset_ids: string[];
  training_event_ids: string[];
  excluded_event_ids: string[];
  algorithm: string;
  fitted_parameters: Record<string, any>;
  calibration_metrics: Record<string, number | string | null>;
  holdout_metrics: Record<string, number | string | null>;
  calibration_timestamp: string;
  calibration_status: CalibrationStatus;
  is_empirical_fitting: boolean;
  notes: string;
}
