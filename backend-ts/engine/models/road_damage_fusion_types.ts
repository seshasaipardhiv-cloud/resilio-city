/**
 * 2026 Evidence-Conditioned Road Damage Fusion Types & Schemas (Stage 8B)
 *
 * Strict Scientific & Engineering Invariants:
 * 1. Evidence Taxonomy: Distinguishes OBSERVED, IMAGE_DERIVED, DISASTER_MODELLED,
 *    ENGINEERING_MODELLED, INFERRED, and SCENARIO. Never merged invisibly.
 * 2. Probabilistic Discrete Damage States: NONE, MINOR, MODERATE, SEVERE, CRITICAL.
 * 3. Never claim percentage of physical damage without physical definition:
 *    Always display discrete state + P_DAMAGE_STATE (probability).
 * 4. Model detection confidence != physical damage severity.
 * 5. Causal separation: Pre-existing distress is explicitly partitioned from disaster contribution.
 */

import { ConditionRating, FreshnessCategory } from './road_condition_types.js';

export type DamageEvidenceTaxonomy =
  | 'OBSERVED'              // Field complaint, physical OSM survey, citizen report
  | 'IMAGE_DERIVED'         // Computer vision segmentation / bounding box detection
  | 'DISASTER_MODELLED'     // Hydrodynamic, seismic fragility, fire-spread physics output
  | 'ENGINEERING_MODELLED'  // Mechanistic-empirical IRC:37 structural response
  | 'INFERRED'              // Multi-evidence Bayesian fused posterior
  | 'SCENARIO';             // Hypothetical scenario evaluation threshold

export type FusedDamageState = 'NONE' | 'MINOR' | 'MODERATE' | 'SEVERE' | 'CRITICAL';

export type RoadDamageClass =
  | 'POTHOLE'
  | 'CRACK'
  | 'RUTTING'
  | 'SURFACE_BREAK'
  | 'DEBRIS'
  | 'FLOOD_DAMAGE'
  | 'EROSION'
  | 'OTHER_VISIBLE_DAMAGE';

export interface CurrentConditionEvidence {
  road_id: string;
  road_name: string;
  road_class: string;
  pothole_count: number;
  pothole_area_sqm: number;
  cracking: string;
  rutting: string | number;
  waterlogging: string;
  roughness_iri?: number | undefined;
  condition_rating: ConditionRating;
  condition_score?: number | undefined;
  freshness: FreshnessCategory;
  source: string;
  timestamp: string;
  taxonomy: 'OBSERVED';
}

export interface ImageDamageEvidence {
  image_id: string;
  image_url?: string | undefined;
  timestamp: string;
  latitude: number;
  longitude: number;
  heading?: number | undefined;
  source_dataset: string;
  damage_classes: RoadDamageClass[];
  model_probability: number;              // Classifier conditional probability
  detection_confidence: number;           // Object detection confidence
  segmentation_iou_estimate?: number | undefined; // Mask IoU where supported
  image_quality: number;                  // 0.0 - 1.0 blur/exposure quality
  gps_quality: number;                    // 0.0 - 1.0 spatial match quality
  taxonomy: 'IMAGE_DERIVED';
}

export interface DisasterDamageEvidence {
  hazard: string;                         // 'Earthquake' | 'Flood' | 'Cyclone' | 'Landslide' | 'Wildfire' | 'Heatwave'
  intensity_value: string | number;
  failure_probability: number;            // 0.0 - 1.0 from physical fragility / threshold
  damage_state: string;                   // 'collapsed' | 'flooded' | 'blocked' | 'intact' etc.
  damage_type: string;
  physical_metrics: Record<string, number | string | boolean>; // PGA, water_depth_m, radiant_heat, etc.
  taxonomy: 'DISASTER_MODELLED';
}

export interface PavementEngineeringEvidence {
  pavement_type: string;                  // 'FLEXIBLE' | 'RIGID' | 'COMPOSITE' | 'UNKNOWN'
  layers_analyzed: string[];              // ['SURFACE', 'BASE', 'SUBBASE', 'SUBGRADE']
  fatigue_damage: number | null;
  rutting_damage_mm: number | null;
  moisture_damage: ConditionRating;
  subgrade_cbr?: number | undefined;
  taxonomy: 'ENGINEERING_MODELLED';
}

export interface DamageStateItem {
  probability: number;                    // Posterior P(S_k | E) [0.0 - 1.0], sum = 1.0
  confidence: number;                     // 0.0 - 1.0 certainty in this state
  evidence_sources: string[];
  why_ranked: string;
  uncertainty: number;
}

export interface CausalAttribution {
  existing_condition_contribution: number; // Fraction attributed to pre-existing decay [0-1]
  disaster_contribution: number;           // Fraction attributed to acute hazard [0-1]
  total_observed_damage: number;           // Fraction directly observed [0-1]
  modelled_consequence: number;            // Inferred structural trajectory [0-1]
  is_causally_isolated: boolean;           // True if pre-existing and disaster factors cleanly decoupled
  narrative: string;                       // Plain-English scientific explanation
}

export interface RoadDamageFusionResult {
  road_id: string;
  corridor_id: string;
  road_name: string;
  road_class: string;
  fused_damage_state: FusedDamageState;    // Maximum-a-posteriori state
  fused_state_probability: number;        // P_DAMAGE_STATE (0.00 - 1.00)
  damage_states: Record<FusedDamageState, DamageStateItem>;
  overall_uncertainty: number;            // Normalized entropy [0.0 - 1.0]
  causal_attribution: CausalAttribution;
  baseline_condition: CurrentConditionEvidence;
  disaster_evidence?: DisasterDamageEvidence | undefined;
  image_evidence?: ImageDamageEvidence | undefined;
  engineering_evidence?: PavementEngineeringEvidence | undefined;
  correlated_evidence_discount_applied: boolean; // True if anti-double-counting guard fired
  fusion_method: 'BAYESIAN_EVIDENCE_FUSION';
  evaluated_at: string;
}

export interface CorridorDamageFusionSummary {
  corridor_id: string;
  corridor_name: string;
  road_class: string;
  city_id: string;
  segment_count: number;
  total_length_m: number;
  worst_segment_damage_state: FusedDamageState;
  worst_segment_id: string;
  worst_segment_probability: number;
  average_state_probability: number;
  pothole_segment_count: number;
  disaster_affected_segment_count: number;
  constituent_road_ids: string[];
  segment_results: RoadDamageFusionResult[];
  repair_priority_score: number;
}

export interface EvidenceConditionedRepairItem {
  priority_rank: number;
  corridor_id: string;
  road_id: string;
  road_name: string;
  fused_damage_state: FusedDamageState;
  damage_probability: number;
  priority_score: number;                 // 0 - 100
  estimated_cost_inr: number;
  recommended_action: string;
  expected_resilience_gain_pct: number;
  why_ranked: string;
  confidence: number;
}
