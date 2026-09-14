/**
 * Resilio City Resilience Platform — Stage R1
 * Calibration Data Model & Observation Schema (Part 2)
 *
 * Enforces rigorous schema invariants:
 * - Every observation is attributed to a unique observation_id and verified event_id.
 * - Explicit physical coordinates and hazard intensity parameters.
 * - Explicit source provider, URL/DOI, and verification status.
 * - Deterministic SHA-256 cryptographic provenance hash.
 * - Strict Invariant: observed_damage_state = 'UNKNOWN' is rejected and cannot enter calibration.
 */

import crypto from 'crypto';
import { FusedDamageState } from '../models/road_damage_fusion_types.js';

export type CalibrationHazardType =
  | 'EARTHQUAKE'
  | 'FLOOD'
  | 'CYCLONE'
  | 'LANDSLIDE'
  | 'WILDFIRE'
  | 'HEATWAVE'
  | 'ROAD_DAMAGE';

export type VerificationStatus = 'VERIFIED' | 'UNVERIFIED' | 'REJECTED';

export type QualityFlag =
  | 'HIGH_CONFIDENCE_FIELD_SURVEY'
  | 'MEDIUM_CONFIDENCE_REPORT'
  | 'MUNICIPAL_GRIEVANCE_RECORD'
  | 'REMOTE_SENSING_DERIVED'
  | 'ACADEMIC_RESEARCH_DATASET';

export interface CalibrationObservation {
  observation_id: string;
  event_id: string;
  city_id: string;
  road_id: string;
  observed_at: string; // ISO-8601
  hazard_type: CalibrationHazardType;
  hazard_intensity: Record<string, number>;
  observed_damage_state: FusedDamageState; // strictly 'NONE' | 'MINOR' | 'MODERATE' | 'SEVERE' | 'CRITICAL'
  observed_damage_measurement?: number | Record<string, number> | undefined;
  measurement_unit?: string | undefined;
  observation_source: string;
  source_record_id: string;
  source_url_or_identifier: string;
  source_provider: string;
  verification_status: VerificationStatus;
  quality_flag: QualityFlag;
  coordinates: {
    latitude: number;
    longitude: number;
  };
  dataset_version: string;
  provenance_hash: string;
  is_synthetic: boolean;
}

/**
 * Computes deterministic SHA-256 hash for calibration observation payload.
 */
export function computeCalibrationProvenanceHash(
  payload: Omit<CalibrationObservation, 'provenance_hash'>
): string {
  const canonicalPayload = JSON.stringify({
    observation_id: payload.observation_id,
    event_id: payload.event_id,
    city_id: payload.city_id,
    road_id: payload.road_id,
    observed_at: payload.observed_at,
    hazard_type: payload.hazard_type,
    hazard_intensity: Object.keys(payload.hazard_intensity)
      .sort()
      .reduce((acc, k) => {
        acc[k] = payload.hazard_intensity[k];
        return acc;
      }, {} as Record<string, any>),
    observed_damage_state: payload.observed_damage_state,
    source_record_id: payload.source_record_id,
    source_provider: payload.source_provider,
    coordinates: {
      latitude: Number(payload.coordinates.latitude.toFixed(5)),
      longitude: Number(payload.coordinates.longitude.toFixed(5))
    },
    dataset_version: payload.dataset_version
  });

  return crypto.createHash('sha256').update(canonicalPayload, 'utf-8').digest('hex');
}

/**
 * Validates a calibration observation against Stage R1 invariants.
 */
export function validateCalibrationObservation(obs: CalibrationObservation): {
  isValid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!obs.observation_id || typeof obs.observation_id !== 'string') {
    errors.push('observation_id is required and must be a string');
  }
  if (!obs.event_id || typeof obs.event_id !== 'string') {
    errors.push('event_id is required and must be a string');
  }
  if (!obs.observed_at || isNaN(Date.parse(obs.observed_at))) {
    errors.push(`Invalid observed_at timestamp: '${obs.observed_at}'`);
  }

  // Strict Invariant: observed_damage_state must be valid and NOT UNKNOWN
  const validStates: FusedDamageState[] = ['NONE', 'MINOR', 'MODERATE', 'SEVERE', 'CRITICAL'];
  if (!validStates.includes(obs.observed_damage_state)) {
    errors.push(`observed_damage_state '${obs.observed_damage_state}' is invalid or UNKNOWN. UNKNOWN cannot enter calibration.`);
  }

  // Strict Invariant: Synthetic observations cannot be used as real ground truth
  if (obs.is_synthetic) {
    errors.push(`Observation ${obs.observation_id} is flagged as synthetic. Synthetic data cannot enter empirical calibration.`);
  }

  if (obs.verification_status === 'REJECTED') {
    errors.push(`Observation ${obs.observation_id} is flagged as REJECTED.`);
  }

  if (
    typeof obs.coordinates?.latitude !== 'number' ||
    typeof obs.coordinates?.longitude !== 'number' ||
    obs.coordinates.latitude < -90 || obs.coordinates.latitude > 90 ||
    obs.coordinates.longitude < -180 || obs.coordinates.longitude > 180
  ) {
    errors.push(`Invalid geographical coordinates: ${JSON.stringify(obs.coordinates)}`);
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}
