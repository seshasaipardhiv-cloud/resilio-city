/**
 * Resilio City — Stage R12 Frontend Types
 * Municipal Data Integration & Live Evidence Ingestion
 */

export type MunicipalDataSourceType =
  | 'RAIN_GAUGE'
  | 'WATER_LEVEL'
  | 'WEATHER'
  | 'ROAD_CLOSURE'
  | 'TRAFFIC_SPEED'
  | 'TRAFFIC_VOLUME'
  | 'PUMP_STATUS'
  | 'SATELLITE_REFERENCE'
  | 'CITIZEN_OBSERVATION'
  | 'GIS_ASSET';

export type MunicipalSourceStatus =
  | 'AVAILABLE'
  | 'CONFIGURED'
  | 'REQUIRES_CREDENTIALS'
  | 'REQUIRES_MUNICIPAL_ACCESS'
  | 'UNAVAILABLE'
  | 'REFERENCE_ONLY';

export type QualityControlStatus =
  | 'VALID'
  | 'SUSPECT'
  | 'DUPLICATE'
  | 'INVALID'
  | 'OUT_OF_RANGE'
  | 'UNMAPPED';

export type DataFreshnessStatus =
  | 'CURRENT'
  | 'AGING'
  | 'STALE'
  | 'UNKNOWN';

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
  bounding_box: [number, number, number, number];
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
  freshness?: DataFreshnessStatus;
}

export interface RawMunicipalRecord {
  raw_id: string;
  source_id: string;
  collection_timestamp: string;
  payload: Record<string, any>;
  raw_record_hash: string;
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

export interface NetworkValidationReadiness {
  readiness_status: 'INSUFFICIENT_OBSERVATIONAL_DATA' | 'PARTIAL' | 'READY';
  available_network_observations_count: number;
  variables: {
    link_speed: NetworkVariableReadiness;
    traffic_volume: NetworkVariableReadiness;
    travel_time: NetworkVariableReadiness;
    queue_delay: NetworkVariableReadiness;
    signal_state: NetworkVariableReadiness;
  };
  governance_notice: string;
}

export interface NetworkVariableReadiness {
  name: string;
  availability: 'AVAILABLE' | 'NOT_AVAILABLE';
  required_unit: string;
  candidate_sources: string[];
  description: string;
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
