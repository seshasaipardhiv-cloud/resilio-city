/**
 * Real Road Condition Data Types & Schema Specifications (Stage 8 / 8A)
 *
 * Strict Scientific & Engineering Invariants:
 * 1. Distinguishes OBSERVED_ROAD_CONDITION from MODEL_ESTIMATE and UNKNOWN.
 * 2. Strict Zero-Fabrication: Unobserved roads MUST remain UNKNOWN.
 * 3. Freshness & Time Decay: Classifies observations into OBSERVED TODAY, RECENT, STALE, or UNKNOWN.
 * 4. Causal Damage Separation: Existing pavement defects != acute disaster damage.
 * 5. Full Provenance Tracking: Every observation records provider, license, access method, and timestamp.
 *
 * Stage 8A additions:
 * - PavementDistressClass — standardized distress codes (IRC:37-2018 / CRRI RDD2022)
 * - DamageEvidenceType   — OBSERVED / ENGINEERING_INFERENCE / MODELLED / SCENARIO
 * - PotholeSeverity       — LOW/MODERATE/HIGH per IRC:37 thresholds
 * - PotholeRecord         — structured pothole metric (count, area, depth, severity, evidence)
 * - PavementLayerModel    — cross-section layers with KNOWN/PARTIAL/UNKNOWN confidence
 * - RoadCorridorSummary   — logical corridor grouping of contiguous same-name segments
 */

export type RoadConditionType =
  | 'OBSERVED_ROAD_CONDITION'
  | 'IMAGE_DERIVED_CONDITION'
  | 'COMPLAINT_DERIVED_CONDITION'
  | 'ENGINEERING_ESTIMATE'
  | 'MODEL_ESTIMATE'
  | 'UNKNOWN';

export type ConditionRating = 'GOOD' | 'FAIR' | 'POOR' | 'CRITICAL' | 'UNKNOWN';

export type FreshnessCategory = 'OBSERVED TODAY' | 'CURRENT' | 'RECENT' | 'STALE' | 'UNKNOWN';

export type MatchConfidence =
  | 'EXACT_GEOMETRY_MATCH'
  | 'HIGH_CONFIDENCE_MATCH'
  | 'PROBABLE_MATCH'
  | 'UNMATCHED';

export type DefectSeverity = 'NONE' | 'LOW' | 'MODERATE' | 'SEVERE' | 'COMPONENT_UNAVAILABLE';
export type SurfaceFailureSeverity = 'NONE' | 'MINOR' | 'CRITICAL' | 'COMPONENT_UNAVAILABLE';
export type WaterloggingSeverity = 'NONE' | 'PUDDLING' | 'DEEP_STAGNATION' | 'COMPONENT_UNAVAILABLE';

export interface RoadConditionObservationProvenance {
  provider: string;
  dataset: string;
  license: string;
  access_method: string;
  retrieval_timestamp: string;
  original_id?: string | undefined;
  source_url?: string | undefined;
}

export interface RoadConditionObservation {
  observation_id: string;
  road_id: string;                      // Canonical Resilio road edge ID
  road_name?: string | undefined;
  road_class?: string | undefined;
  latitude: number;
  longitude: number;
  timestamp: string;                    // ISO 8601 observation date
  source: string;                       // e.g. "GHMC Pothole Grievance", "BBMP Sahaya", "OSM Survey", "CRRI RDD2022"
  condition_type: RoadConditionType;
  condition_score?: number | undefined; // 0 to 100 (100 = perfect, 0 = impassable)
  pothole_count?: number | undefined;
  pothole_area?: number | undefined;    // sq meters
  cracking?: DefectSeverity | undefined;
  rutting?: DefectSeverity | undefined;
  surface_failure?: SurfaceFailureSeverity | undefined;
  waterlogging?: WaterloggingSeverity | undefined;
  roughness?: number | undefined;       // IRI in m/km if available
  image_reference?: string | undefined; // URL or identifier for image
  confidence: number;                   // 0.0 to 1.0
  match_type: MatchConfidence;
  provenance: RoadConditionObservationProvenance;
}

export interface CurrentRoadConditionSummary {
  road_id: string;
  road_name: string;
  road_class: string;
  current_condition_rating: ConditionRating;
  condition_score?: number | undefined; // 0 to 100 or undefined if UNKNOWN
  rci_baseline: number;                 // Pavement Condition Index considering physical distress
  primary_source: string;
  condition_type: RoadConditionType;
  latest_observation_time?: string | undefined;
  age_days?: number | undefined;
  freshness: FreshnessCategory;
  potholes_detected: number;
  pothole_area_sqm: number;
  cracking: DefectSeverity;
  rutting: DefectSeverity;
  surface_failure: SurfaceFailureSeverity;
  waterlogging: WaterloggingSeverity;
  roughness_iri?: number | undefined;
  observations_count: number;
  confidence: number;
  has_image: boolean;
  image_reference?: string | undefined;
  match_confidence: MatchConfidence;
  provenance: RoadConditionObservationProvenance;
  why_condition: string;
}

export interface UniversalRepairPriorityScore {
  road_id: string;
  road_name: string;
  road_class: string;
  priority_score: number;               // 0 to 100 (higher = more urgent)
  current_condition_score?: number | undefined;
  current_condition_rating: ConditionRating;
  condition_type: RoadConditionType;
  disaster_damage_state: string;
  disaster_failure_prob: number;
  disaster_risk_score: number;
  road_criticality: number;
  emergency_importance: number;
  network_centrality: number;
  utilization_score: number;
  traffic_usage_source: 'OBSERVED_TRAFFIC' | 'ESTIMATED_NETWORK_CRITICALITY';
  traffic_volume_vph?: number | undefined;
  estimated_population_served: number;
  repair_cost_inr: number;
  repair_cost_cr: number;
  expected_rci_gain: number;
  expected_resilience_gain: number;
  cost_efficiency: number;              // Gain per Rupee
  is_high_risk: boolean;
  is_disaster_damaged: boolean;
  has_preexisting_pavement_failure: boolean;
  why_ranked: string;
}

export interface RealRoadRepairReportItem {
  priority_rank: number;
  road_name: string;
  road_id: string;
  road_class: string;
  current_condition: ConditionRating;
  current_condition_score?: number | undefined;
  condition_type: RoadConditionType;
  condition_source: string;
  condition_timestamp?: string | undefined;
  freshness: FreshnessCategory;
  disaster_risk: string;
  disaster_failure_probability: number;
  repair_type: string;
  repair_cost_inr: number;
  repair_cost_cr: number;
  expected_rci_improvement: number;
  expected_resilience_gain_pct: number;
  why_ranked: string;
  lat?: number | undefined;
  lon?: number | undefined;
}

export interface CityConditionCoverageAudit {
  city_id: string;
  city_name: string;
  total_canonical_roads: number;
  roads_with_observed_condition: number;
  roads_with_image_derived_condition: number;
  roads_with_complaint_observations: number;
  roads_without_condition_data: number; // UNKNOWN
  coverage_percentage: number;
  audit_timestamp: string;
  sources_summary: Array<{
    source_name: string;
    type: RoadConditionType;
    records_count: number;
    matched_roads_count: number;
  }>;
}

// ── Stage 8A: Standardized Pavement Distress Types ────────────────────────────

/**
 * Standardized pavement distress class codes.
 * Source: CRRI RDD2022 / IRC:37-2018 / AASHTO MEPDG
 */
export type PavementDistressClass =
  | 'POTHOLE'                // Bowl-shaped surface failure (RDD: D40)
  | 'FATIGUE_CRACKING'       // Alligator / load-related cracking (RDD: D20)
  | 'LONGITUDINAL_CRACKING'  // Parallel to centerline (RDD: D00)
  | 'TRANSVERSE_CRACKING'    // Perpendicular to centerline (RDD: D10)
  | 'RUTTING'                // Permanent deformation in wheel path
  | 'SHOVING'                // Localized plastic deformation in direction of traffic
  | 'RAVELING'               // Aggregate disintegration / loss
  | 'BLEEDING'               // Free binder migration to surface
  | 'PATCH_DETERIORATION'    // Failure of previously repaired area
  | 'WATER_BLEEDING';        // Water pumping from joints under load

/**
 * Evidence type separation — every distress metric must declare its evidence basis.
 * Rule: CNN_CONFIDENCE ≠ ENGINEERING_CONDITION (kept strictly separate).
 */
export type DamageEvidenceType =
  | 'OBSERVED_DAMAGE'         // Directly measured / field-confirmed (complaint, OSM survey, PMGSY)
  | 'ENGINEERING_INFERENCE'   // Derived from adjacent observations via engineering rationale
  | 'MODELLED_DAMAGE'         // Output of mechanistic-empirical deterioration model
  | 'SCENARIO_DAMAGE';        // Disaster scenario simulation output (flood, earthquake, etc.)

/**
 * Pothole severity per IRC:37-2018 / CRRI RDD2022 nomenclature.
 * LOW: area < 0.1 m² OR count ≤ 1
 * MODERATE: 0.1–0.5 m² OR count 2–4
 * HIGH: > 0.5 m² OR count ≥ 5
 */
export type PotholeSeverity = 'LOW' | 'MODERATE' | 'HIGH';

/**
 * Structured pothole observation record with full metric fields.
 * maximum_depth_mm is UNKNOWN (undefined) unless a field measurement provides it.
 * Note: CNN image detection bounding-box area ≠ field-measured depth.
 */
export interface PotholeRecord {
  count: number;
  area_sqm: number;
  maximum_depth_mm?: number | undefined;   // undefined = UNKNOWN (not measured)
  severity: PotholeSeverity;
  evidence_type: DamageEvidenceType;
  source: string;
  timestamp: string;
  confidence: number;                       // 0.0–1.0 from source
}

// ── Stage 8A: Pavement Layer Model ───────────────────────────────────────────

export type LayerDataConfidence = 'KNOWN' | 'PARTIAL' | 'UNKNOWN';

/**
 * Individual pavement layer in the cross-section model.
 * thickness_mm is undefined when no measurement is available — rule: do NOT draw
 * a precise thickness when the actual value is UNKNOWN.
 */
export interface PavementLayer {
  name: 'SURFACE' | 'BASE' | 'SUBBASE' | 'SUBGRADE';
  material: string;             // e.g. "Bituminous Concrete (BC)", "UNKNOWN"
  thickness_mm?: number;        // undefined = UNKNOWN (not measured)
  temperature_c?: number;       // undefined = not available
  moisture_pct?: number;        // undefined = not available
  damage_state: ConditionRating;
  disaster_effect?: string;     // e.g. "FLOOD: Saturation reduces CBR"
  damage_evidence?: string;     // e.g. "OBSERVED POTHOLE", "MODELLED MOISTURE EFFECT", "NO_LAYER_SPECIFIC_EVIDENCE"
  confidence: LayerDataConfidence;
  data_source: string;          // e.g. "IRC:37-2018 typical range" or "PMGSY survey" or "UNKNOWN"
}

/**
 * Full pavement cross-section model for one road / corridor.
 * Standard IRC:37-2018 Indian flexible pavement structure.
 */
export interface PavementLayerModel {
  road_id: string;
  road_name: string;
  corridor_id?: string | undefined;
  pavement_type: 'FLEXIBLE' | 'RIGID' | 'COMPOSITE' | 'UNKNOWN';
  layers: PavementLayer[];      // [SURFACE, BASE, SUBBASE, SUBGRADE]
  overall_confidence: LayerDataConfidence;
  mechanistic_engine_label: 'MECHANISTIC_EMPIRICAL_ENGINE';
  traffic_data_status: 'OBSERVED_TRAFFIC' | 'ESTIMATED_NETWORK_CRITICALITY' | 'TRAFFIC_DATA_UNAVAILABLE';
  disaster_overlay?: {
    hazard: string;
    damage_type: DamageEvidenceType;
    affected_layers: Array<'SURFACE' | 'BASE' | 'SUBBASE' | 'SUBGRADE'>;
    notes: string;
  } | undefined;
}

// ── Stage 8A: Road Corridor Aggregation ──────────────────────────────────────

/**
 * A logical road corridor = group of contiguous segments sharing the same
 * normalized road name + class + geometric continuity.
 *
 * Corridor rules:
 * - Segments must be geometrically contiguous (shared node or within proximity threshold)
 * - Road name must match (normalized)
 * - Road class must be compatible
 * - Disconnected groups of the same name = separate corridors (suffix _A, _B)
 */
export interface RoadCorridorSummary {
  corridor_id: string;                    // e.g. "HDG_Gandhi_Road_A"
  road_name: string;                      // Canonical display name
  road_class: string;                     // OSM highway class
  city_id: string;
  road_ids: string[];                     // All constituent canonical edge IDs
  total_length_m: number;
  segment_count: number;
  condition_summary: ConditionRating;     // Worst-case across observed segments
  pothole_summary?: PotholeRecord | undefined;
  disaster_summary?: string | undefined;
  priority_score: number;                 // 0–100
  freshness: FreshnessCategory;
  has_pothole_observation: boolean;       // TRUE only with CURRENT or RECENT evidence
  pothole_observation_stale: boolean;     // TRUE if only STALE pothole observation exists
  observation_age_days?: number | undefined;
  why_ranked?: string | undefined;
  geometry?: {
    type: 'LineString' | 'MultiLineString';
    coordinates: number[][] | number[][][];
  } | undefined;
  pothole_count?: number | undefined;
  observation_ids?: string[] | undefined;
  render_state?: 'PURPLE' | 'YELLOW' | 'GRAY' | undefined;
}

