/**
 * Resilio City Resilience Engine — Stage 8I
 * Frontend Types: Road Observation Provenance & Verification
 */

export type GroundTruthType =
  | 'DIRECT_OBSERVED'
  | 'OFFICIAL_REPORTED'
  | 'IMAGE_DERIVED'
  | 'REMOTE_SENSING_DERIVED'
  | 'INFERRED'
  | 'SIMULATED';

export type SourceVerificationStatus = 'VERIFIED' | 'UNVERIFIED' | 'REJECTED';

export interface RoadObservationProvenanceRecord {
  observation_id: string;
  source_provider: string;
  source_dataset: string;
  source_record_id: string;
  source_url: string;
  license: string;
  observed_at: string;
  retrieved_at: string;
  latitude: number;
  longitude: number;
  road_id: string;
  corridor_id: string;
  road_name: string;
  raw_evidence_reference: string;
  provenance_hash: string;
  ground_truth_type: GroundTruthType;
  source_verification_status: SourceVerificationStatus;
  is_test_fixture: boolean;
  pothole_count: number;
  pothole_area_sqm?: number;
  depth_measured_mm?: number;
  depth_status: 'MEASURED' | 'NOT_MEASURED' | 'UNAVAILABLE';
  confidence: number;
  verification_notes?: string;
}
