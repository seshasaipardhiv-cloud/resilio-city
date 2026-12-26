/**
 * Resilio City — Stage R13 Frontend Multi-Hazard Monitoring Types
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

export interface FeedHealthRecord {
  source_id: string;
  name: string;
  provider: string;
  hazard_categories: HazardCategory[];
  status: FeedStatus;
  last_poll_attempt?: string;
  last_successful_fetch?: string;
  last_observation_time?: string;
  latency_ms?: number;
  consecutive_failures: number;
  last_error_message?: string;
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
  observation_timestamp: string;
  received_timestamp: string;
  provenance_type: ProvenanceType;
  raw_payload_hash: string;
  qc_status: 'VALID' | 'SUSPECT' | 'INVALID' | 'OUT_OF_BOUNDS';
  metadata: Record<string, any>;
}

export interface AlertTransition {
  timestamp: string;
  action: AlertActionType;
  from_severity?: AlertSeverity;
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
  affected_radius_km?: number;
  triggering_rule_id: string;
  triggering_rule_name: string;
  provenance_type: ProvenanceType;
  source_id: string;
  source_provider: string;
  source_advisory_url?: string;
  observation_timestamp: string;
  received_timestamp: string;
  issued_at: string;
  valid_until?: string;
  is_active: boolean;
  is_acknowledged: boolean;
  acknowledged_by?: string;
  acknowledged_at?: string;
  email_notification_id?: string;
  email_dispatch_status: 'QUEUED' | 'SENT_TO_PROVIDER' | 'RELAY_ACCEPTED' | 'DELIVERED' | 'FAILED' | 'SKIPPED_COOLDOWN' | 'NOT_CONFIGURED';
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

export interface EmailSettingsSummary {
  primary_recipient: string;
  provider_type: 'GOOGLE_APPS_SCRIPT' | 'SMTP' | 'GMAIL_SERVICE' | 'LOCAL_DEV_SIMULATOR';
  is_configured: boolean;
  relay_url_masked?: string;
  host?: string;
  port?: number;
  secure?: boolean;
  sender_address: string;
  last_test_result?: {
    timestamp: string;
    success: boolean;
    recipient: string;
    message: string;
    message_id?: string;
    provider_type?: string;
  } | null;
  last_verify_result?: {
    timestamp: string;
    success: boolean;
    message: string;
    code?: string;
    provider_type?: string;
  } | null;
  outbox_queue_count: number;
  total_sent_count: number;
  total_failed_count: number;
  retryable_count?: number;
  permanent_failed_count?: number;
}

export interface QueuedEmail {
  id: string;
  to: string;
  subject: string;
  status: 'QUEUED' | 'SENDING' | 'SENT_TO_PROVIDER' | 'RELAY_ACCEPTED' | 'DELIVERED' | 'FAILED';
  attempts: number;
  max_attempts: number;
  created_at: string;
  last_attempt_at?: string;
  next_retry_at?: string;
  error_message?: string;
  error_code?: string;
  error_category?: string;
  provider_message_id?: string;
}

export interface CityHazardSnapshotDetail {
  zone: 'RED' | 'AMBER' | 'GREEN' | 'UNKNOWN';
  severity?: AlertSeverity;
  alert_id?: string;
  title?: string;
  description?: string;
  triggering_rule_id?: string;
  triggering_rule_name?: string;
  threshold?: number | string;
  observed_value?: any;
  unit?: string;
  evidence_provenance?: ProvenanceType;
  source_provider?: string;
  source_timestamp?: string;
  evaluation_timestamp: string;
  is_fresh: boolean;
  freshness_status: 'FRESH' | 'AGING' | 'STALE' | 'UNKNOWN';
  rationale: string;
  dashboard_url?: string;
}

export interface CityAlertSnapshotEntry {
  city_id: string;
  city_name: string;
  state: string;
  country: string;
  center: [number, number];
  overall_zone: 'RED' | 'AMBER' | 'GREEN' | 'UNKNOWN';
  highest_severity?: AlertSeverity;
  active_red_hazards: HazardCategory[];
  hazards: Record<HazardCategory, CityHazardSnapshotDetail>;
  source_type: 'VERIFIED_MUNICIPALITY' | 'CANONICAL_PACKAGE' | 'USER_PETITION';
}

export interface AlertSnapshotResponse {
  success: boolean;
  snapshot_timestamp: string;
  total_cities_registered: number;
  cities_in_snapshot: number;
  red_zone_count: number;
  amber_zone_count: number;
  green_zone_count: number;
  unknown_count: number;
  total_active_red_hazards: number;
  monitored_hazard_categories: HazardCategory[];
  cities: CityAlertSnapshotEntry[];
  error?: string;
}
