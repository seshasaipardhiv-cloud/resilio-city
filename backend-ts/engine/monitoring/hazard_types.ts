/**
 * Resilio City — Stage R13 All-Hazard Live Monitoring & Early Warning Platform
 * Hazard Taxonomy, Alert Severities, Provenance Types, and Feed Interfaces
 */

export type HazardCategory =
  | 'FLOOD'
  | 'CYCLONE'
  | 'HEATWAVE'
  | 'LIGHTNING'
  | 'EARTHQUAKE'
  | 'TSUNAMI'
  | 'LANDSLIDE'
  | 'WILDFIRE'
  | 'DROUGHT'
  | 'OTHER';

export type AlertSeverity =
  | 'INFO'
  | 'WATCH'
  | 'WARNING'
  | 'SEVERE'
  | 'EMERGENCY';

export type AlertActionType =
  | 'NEW'
  | 'UPDATE'
  | 'ESCALATION'
  | 'RESOLVED'
  | 'CANCELLED';

export type ProvenanceType =
  | 'OFFICIAL_WARNING'
  | 'MEASURED_OBSERVATION'
  | 'METEOROLOGICAL_FORECAST'
  | 'MODEL_DERIVED_RISK'
  | 'CITIZEN_REPORT'
  | 'REFERENCE_BENCHMARK';

export type FeedStatus =
  | 'AVAILABLE'
  | 'CONFIGURED'
  | 'FETCH_SUCCEEDED'
  | 'LIVE'
  | 'MODEL_ELIGIBLE'
  | 'REQUIRES_CREDENTIALS'
  | 'STALE'
  | 'ERROR'
  | 'UNAVAILABLE'
  | 'NOT_CONFIGURED';

export interface GeoLocation {
  latitude: number;
  longitude: number;
  city_id?: string;
  city_name?: string;
  region?: string;
}

export interface MonitoredSourceDefinition {
  source_id: string;
  name: string;
  provider: string;
  hazard_categories: HazardCategory[];
  endpoint_url?: string;
  doc_url?: string;
  auth_type: 'NONE' | 'API_KEY' | 'BEARER_TOKEN' | 'BASIC' | 'MUNICIPAL_VPN';
  required_env_vars?: string[];
  polling_interval_seconds: number;
  freshness_threshold_seconds: number;
  stale_threshold_seconds: number;
  is_scheduled: boolean;
  is_eligible_for_alerts: boolean;
  is_eligible_for_models: boolean;
  geographic_coverage_scope: 'NATIONAL_INDIA' | 'GLOBAL_REGIONAL' | 'CITY_SPECIFIC';
  supported_cities?: string[];
}

export interface FeedHealthRecord {
  source_id: string;
  name: string;
  provider: string;
  hazard_categories: HazardCategory[];
  status: FeedStatus;
  last_poll_attempt?: string | undefined;
  last_successful_fetch?: string | undefined;
  last_observation_time?: string | undefined;
  latency_ms?: number | undefined;
  consecutive_failures: number;
  last_error_message?: string | undefined;
  total_observations_ingested: number;
  freshness_status: 'FRESH' | 'AGING' | 'STALE' | 'UNKNOWN';
}

export interface NormalizedHazardObservation {
  observation_id: string;
  source_id: string;
  provider: string;
  hazard_category: HazardCategory;
  city_id: string;
  city_name: string;
  latitude: number;
  longitude: number;
  variable: string;
  value: number | string | boolean;
  unit: string;
  observation_timestamp: string; // ISO8601
  received_timestamp: string;    // ISO8601
  provenance_type: ProvenanceType;
  raw_payload_hash: string;
  qc_status: 'VALID' | 'SUSPECT' | 'INVALID' | 'OUT_OF_BOUNDS';
  metadata: Record<string, any>;
}

export interface AlertTransition {
  timestamp: string;
  action: AlertActionType;
  from_severity?: AlertSeverity | undefined;
  to_severity: AlertSeverity;
  reason: string;
  actor: 'SYSTEM_RULE_ENGINE' | 'ADMIN_USER';
}

export interface HazardAlertRecord {
  alert_id: string;
  idempotency_key: string;
  hazard_category: HazardCategory;
  severity: AlertSeverity;
  action_type: AlertActionType;
  title: string;
  description: string;
  city_id: string;
  city_name: string;
  region_name: string;
  latitude: number;
  longitude: number;
  affected_radius_km?: number | undefined;
  triggering_rule_id: string;
  triggering_rule_name: string;
  provenance_type: ProvenanceType;
  source_id: string;
  source_provider: string;
  source_advisory_url?: string | undefined;
  observation_timestamp: string;
  received_timestamp: string;
  issued_at: string;
  valid_until?: string | undefined;
  is_active: boolean;
  is_acknowledged: boolean;
  acknowledged_by?: string | undefined;
  acknowledged_at?: string | undefined;
  email_notification_id?: string | undefined;
  email_dispatch_status: 'QUEUED' | 'SENT_TO_PROVIDER' | 'FAILED' | 'SKIPPED_COOLDOWN' | 'NOT_CONFIGURED';
  evidence_summary: {
    variable: string;
    value: number | string | boolean;
    unit: string;
    threshold: number | string;
    raw_hash: string;
  };
  uncertainty_notes: string;
  recommended_actions: string[];
  history: AlertTransition[];
}

export interface MonitoringSystemHealth {
  operational_status: 'OPERATIONAL' | 'DEGRADED' | 'STALE' | 'OFFLINE';
  scheduler_heartbeat: string;
  scheduler_uptime_seconds: number;
  total_sources_configured: number;
  healthy_sources_count: number;
  stale_sources_count: number;
  blocked_sources_count: number;
  unmonitored_hazard_categories: HazardCategory[];
  active_alerts_count: number;
  total_observations_24h: number;
  last_cycle_timestamp: string;
  next_cycle_timestamp: string;
}
