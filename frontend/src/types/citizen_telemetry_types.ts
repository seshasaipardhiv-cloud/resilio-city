/**
 * Resilio City — Stage R8.9
 * Citizen Inundation Telemetry & Bayesian MRF Frontend Types
 */

export type CitizenFloodCondition =
  | 'FLOODED'
  | 'NOT_FLOODED'
  | 'WATERLOGGED_IMPASSABLE'
  | 'WATERLOGGED_PASSABLE';

export type PassabilityState = 'OPEN' | 'IMPAIRED' | 'CLOSED' | 'UNKNOWN';

export type TemporalStatus = 'CURRENT' | 'AGING' | 'STALE';

export type TelemetryValidationStatus =
  | 'RECEIVED'
  | 'VALIDATING'
  | 'VALIDATED'
  | 'QUEUED_FOR_BAYESIAN_UPDATE'
  | 'UPDATING'
  | 'CONVERGENCE_CHECK'
  | 'PUBLISHED'
  | 'INVALID_COORDINATE'
  | 'INVALID_TIMESTAMP'
  | 'UNSUPPORTED_OBSERVATION_TYPE'
  | 'DUPLICATE'
  | 'UNMAPPED'
  | 'NON_CONVERGED'
  | 'UPDATE_FAILED';

export type CitizenTelemetryProvenance =
  | 'CITIZEN_OBSERVED'
  | 'CITIZEN_VALIDATED'
  | 'MODEL_INFERRED'
  | 'MODEL_UPDATED_FROM_CITIZEN_EVIDENCE';

export interface CitizenInundationObservation {
  observation_id: string;
  city_id: string;
  latitude: number;
  longitude: number;
  timestamp: string;               // ISO-8601
  condition: CitizenFloodCondition;
  passability_state?: PassabilityState | undefined;
  observed_depth_m?: number | undefined; // Strictly undefined for qualitative statements
  waterlogging_extent?: 'LOCALIZED' | 'WIDESPREAD' | undefined;
  duration_hours?: number | undefined;
  confidence_score?: number | undefined;
  reporter_type: 'CITIZEN_MOBILE' | 'CITIZEN_PORTAL' | 'FIELD_VOLUNTEER' | 'MUNICIPAL_WARD_ENGINEER';
  reporter_id?: string | undefined;
  description?: string | undefined;
  image_reference?: string | undefined;
  validation_status: TelemetryValidationStatus;
  rejection_reason?: string | undefined;
  spatial_cell_id?: string | undefined;
  snapped_distance_m?: number | undefined;
  mapping_method?: string | undefined;
  temporal_status: TemporalStatus;
  posterior_version_id?: string | undefined;
  provenance: CitizenTelemetryProvenance;
  is_conflicting?: boolean | undefined;
  conflict_notes?: string | undefined;
  duplicate_of_id?: string | undefined;
}

export interface PosteriorVersionRecord {
  version_id: string;
  previous_version_id: string;
  city_id: string;
  timestamp: string;
  triggering_observation_id: string;
  triggering_observation_condition: CitizenFloodCondition;
  affected_cells: string[];
  mean_flood_probability: number;
  mean_r_hat: number;
  is_converged: boolean;
  active_observations_count: number;
  chain_count: number;
  sample_count: number;
  update_status: 'PUBLISHED' | 'NON_CONVERGED' | 'REJECTED';
  provenance: 'MODEL_UPDATED_FROM_CITIZEN_EVIDENCE';
  r8_7_recomputed: boolean;
  r8_8_plan_stale: boolean;
}

export interface ObservationValidationResult {
  is_valid: boolean;
  status: TelemetryValidationStatus;
  rejection_code?: string | undefined;
  reason?: string | undefined;
  snapped_cell_id?: string | undefined;
  distance_m?: number | undefined;
  is_duplicate?: boolean | undefined;
  duplicate_of_id?: string | undefined;
  is_conflicting?: boolean | undefined;
  conflicting_with_id?: string | undefined;
}

export interface CitizenTelemetryProcessingResult {
  success: boolean;
  observation: CitizenInundationObservation;
  validation: ObservationValidationResult;
  posterior_version?: PosteriorVersionRecord | undefined;
  r8_7_summary?: {
    city_id: string;
    expected_connectivity_loss: number;
    connectivity_loss_p05: number;
    connectivity_loss_p95: number;
    ensemble_size: number;
  } | undefined;
  r8_8_restoration_stale: boolean;
  message: string;
}
