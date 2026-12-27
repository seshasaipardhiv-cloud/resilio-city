/**
 * Resilio City Resilience Engine — Stage R12
 * Canonical Municipal Data Ingestion & Live Evidence Types
 *
 * Enforces:
 * - Single-class, auditable data contracts for authentic municipal & external sources.
 * - Strict separation of raw source records (immutable with SHA-256 hash) and normalized evidence records.
 * - Zero synthetic telemetry: unmeasured network variables preserve INSUFFICIENT_OBSERVATIONAL_DATA.
 * - Multi-gate quality control statuses: VALID, SUSPECT, DUPLICATE, INVALID, OUT_OF_RANGE, UNMAPPED.
 * - Ingestion lifecycle: RECEIVED -> VALIDATING -> NORMALIZED -> QUALITY_CHECKED -> EVIDENCE_REGISTERED -> MODEL_ELIGIBLE.
 */

export type MunicipalDataSourceType =
  | 'WEATHER'
  | 'RAIN_GAUGE'
  | 'WATER_LEVEL'
  | 'TRAFFIC_SPEED'
  | 'TRAFFIC_VOLUME'
  | 'ROAD_CLOSURE'
  | 'DRAINAGE_STATUS'
  | 'PUMP_STATUS'
  | 'EMERGENCY_RESPONSE'
  | 'GIS_ASSET'
  | 'SATELLITE_REFERENCE'
  | 'CITIZEN_OBSERVATION';

export type MunicipalSourceStatus =
  | 'AVAILABLE'
  | 'CONFIGURED'
  | 'UNAVAILABLE'
  | 'REQUIRES_CREDENTIALS'
  | 'REQUIRES_MUNICIPAL_ACCESS'
  | 'REFERENCE_ONLY';

export type DataFreshnessStatus =
  | 'CURRENT'
  | 'AGING'
  | 'STALE'
  | 'UNKNOWN';

export type QualityControlStatus =
  | 'VALID'
  | 'SUSPECT'
  | 'DUPLICATE'
  | 'INVALID'
  | 'OUT_OF_RANGE'
  | 'UNMAPPED';

export type IngestionLifecycleStatus =
  | 'RECEIVED'
  | 'VALIDATING'
  | 'NORMALIZED'
  | 'QUALITY_CHECKED'
  | 'EVIDENCE_REGISTERED'
  | 'MODEL_ELIGIBLE';

export type ModelEligibility =
  | 'MODEL_ELIGIBLE'
  | 'MODEL_INELIGIBLE';

export type EvidenceProvenanceTier =
  | 'OBSERVED'
  | 'MODELLED'
  | 'DERIVED'
  | 'REFERENCE_BENCHMARK'
  | 'CITIZEN_OBSERVED'
  | 'CITIZEN_VALIDATED';

export type SpatialMappingStatus =
  | 'MAPPED'
  | 'UNMAPPED_OBSERVATION';

export interface GeographicCoverageArea {
  city_id: string;
  city_name: string;
  bounding_box: [number, number, number, number]; // [minLat, minLon, maxLat, maxLon]
}

export interface FreshnessThresholds {
  aging_threshold_seconds: number;
  stale_threshold_seconds: number;
}

export interface MunicipalDataSource {
  source_id: string;
  name: string;
  source_type: MunicipalDataSourceType;
  provider: string;
  status: MunicipalSourceStatus;
  auth_type: 'NONE' | 'API_KEY' | 'BEARER_TOKEN' | 'OAUTH2' | 'VPN_MUNICIPAL_INTRANET';
  endpoint_url?: string;
  update_frequency_seconds: number;
  freshness_thresholds: FreshnessThresholds;
  geographic_coverage: GeographicCoverageArea[];
  temporal_resolution: string;
  supported_variables: string[];
  license: string;
  reliability_metadata: {
    latency_seconds: number;
    uptime_percentage?: number;
    historical_observations_count: number;
  };
  failure_reason?: string;
}

export interface RawMunicipalRecord {
  raw_id: string;
  source_id: string;
  collection_timestamp: string; // ISO-8601
  payload: Record<string, any>;
  raw_record_hash: string; // SHA-256 hex
}

export interface SpatialMappingDetails {
  mapping_status: SpatialMappingStatus;
  spatial_tier?: 'METROPOLITAN_CANONICAL' | 'OFF_GRID' | 'UNMAPPED';
  mrf_grid_cell?: { grid_i: number; grid_j: number };
  mapped_road_id?: string;
  mapped_cell_id?: string;
  mapped_asset_id?: string;
  distance_to_asset_m?: number;
}

export interface QualityCheckSummary {
  schema_valid: boolean;
  range_valid: boolean;
  temporal_valid: boolean;
  spatial_valid: boolean;
  is_duplicate: boolean;
  is_outlier: boolean;
  flags: string[];
}

export interface MunicipalObservation {
  observation_id: string;
  raw_record_hash: string;
  source_id: string;
  source_type: MunicipalDataSourceType;
  provider: string;
  collection_timestamp: string;
  observation_timestamp: string;
  normalized_utc_timestamp: string;
  timezone: string;
  temporal_resolution: string;
  city_id: string;
  latitude: number;
  longitude: number;
  spatial_mapping: SpatialMappingDetails;
  variable: string;
  raw_value: any;
  raw_unit: string;
  normalized_value: number | string | boolean;
  normalized_unit: string;
  quality_status: QualityControlStatus;
  quality_checks: QualityCheckSummary;
  provenance_tier: EvidenceProvenanceTier;
  lifecycle_status: IngestionLifecycleStatus;
  model_eligibility: ModelEligibility;
  ineligibility_reasons: string[];
  ingestion_timestamp: string;
}

export interface MunicipalDataBatch {
  batch_id: string;
  source_id: string;
  received_timestamp: string;
  raw_records: RawMunicipalRecord[];
  total_records: number;
}

export interface IngestionResult {
  batch_id: string;
  source_id: string;
  total_received: number;
  valid_count: number;
  suspect_count: number;
  invalid_count: number;
  duplicate_count: number;
  out_of_range_count: number;
  unmapped_count: number;
  model_eligible_count: number;
  observations: MunicipalObservation[];
  processing_time_ms: number;
  status_message: string;
}

export interface NetworkVariableReadiness {
  name: string;
  availability: 'AVAILABLE' | 'PARTIAL' | 'NOT_AVAILABLE';
  required_unit: string;
  candidate_sources: string[];
  description: string;
}

export interface NetworkValidationReadiness {
  readiness_status: 'INSUFFICIENT_OBSERVATIONAL_DATA';
  available_network_observations_count: number;
  variables: Record<'link_speed' | 'traffic_volume' | 'travel_time' | 'queue_delay' | 'signal_state', NetworkVariableReadiness>;
  governance_notice: string;
}

export interface EvidenceCoverageBreakdown {
  city_id: string;
  city_name: string;
  total_observations: number;
  observations_by_variable: Record<string, number>;
  observations_by_quality: Record<QualityControlStatus, number>;
  active_sources: string[];
  last_ingestion_timestamp: string | null;
}
