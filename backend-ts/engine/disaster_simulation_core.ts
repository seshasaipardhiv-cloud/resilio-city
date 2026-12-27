/**
 * Universal Disaster Simulation Core Framework
 * 
 * Strict Architectural Separation of the 5 Core Concepts:
 * 1. Physical Hazard Intensity: What physical force reaches the asset? (e.g. PGA, flood depth, wind speed)
 * 2. Exposure: What physical infrastructure/surroundings are exposed? (geometry, width, building canyon, bridges)
 * 3. Vulnerability / Fragility: How likely is damage at that intensity? (fragility curves)
 * 4. Damage State: What happened physically? (intact, minor, moderate, severe, collapsed, debris obstruction)
 * 5. Network Consequence: What happens to transportation? (capacity reduction, speed loss, closure, rerouting)
 * 
 * Invariants:
 * - 100% Generic: Zero city-specific code, zero city name conditionals
 * - Canonical Graph Immutability: Simulation executes on reversible ScenarioGraph; baseline remains untouched
 * - Dual Mode: Deterministic expected-value mode + Seeded Monte Carlo probabilistic mode
 * - Full Uncertainty & Provenance tracking: Clear model identifiers, literature citations, and calibration parameters
 */

import { GraphEdge, GraphNode } from './types.js';

export type SimulationMode = 'deterministic' | 'monte_carlo';

export type DamageState = 'none' | 'minor' | 'moderate' | 'severe' | 'failed' | 'collapsed';

export type StructuralState = 'INTACT' | 'DEGRADED' | 'STRUCTURAL_FAILURE';

export type NavigabilityState = 'PASSABLE' | 'CAUTION_NAVIGABLE' | 'IMPASSABLE';

/**
 * Concept B: EXPOSURE
 * Defines the physical and surrounding characteristics of the infrastructure asset.
 */
export interface RoadExposure {
  roadId: string;
  highwayClass: string;
  lengthMeters: number;
  lanes: number;
  widthMeters: number;
  surface: string;
  isBridge: boolean;
  isTunnel: boolean;
  constructionYear?: number | undefined;
  effectiveAgeYears: number;
  ageProvenance: 'OBSERVED' | 'ESTIMATED_BY_HIERARCHY' | 'MISSING';
  
  // Surrounding built environment & geotechnical exposure
  adjacentBuildingDensity: number; // 0.0 (rural/open) to 1.0 (dense urban core)
  adjacentBuildingHeightMeanM: number; // Estimated or observed average building height in meters
  adjacentBuildingType: 'masonry' | 'concrete_frame' | 'mixed' | 'low_rise';
  streetClearanceWidthM: number; // Total right-of-way width between building facades
  slopePct: number;
  vs30Ms: number;
  vs30Provenance: 'OBSERVED_GEOTECHNICAL' | 'REGIONAL_PROXY_ESTIMATED' | 'DEFAULT_CRATON';
  coordinates: {
    lat: number;
    lon: number;
  };
}

/**
 * Concept A: PHYSICAL HAZARD INTENSITY
 * Generic interface for hazard intensity at a specific geodetic coordinate.
 */
export interface PhysicalHazardIntensity {
  hazardType: string;
  normalizedIntensity: number; // 0.0 to 1.0
  primaryIntensityValue: number; // e.g., PGA in g, flood depth in meters, wind speed in m/s
  unit: string;
  epicentralDistanceKm?: number | undefined;
  secondaryParameters?: Record<string, any> | undefined;
}

/**
 * Standardized Scientific Provenance & Uncertainty Metadata
 */
export interface SimulationProvenance {
  modelId: string;
  model_name?: string | undefined;
  modelVersion: string;
  hazardModel: string;
  fragilityModel: string;
  debrisModel?: string | undefined;
  sourceReference: string;
  assumptions: string[];
  calibrationParameters: Record<string, any>;
  confidencePct: number;
  confidenceIntervalPct: [number, number]; // e.g. [-25, +25]
  validationStatus: string;
  simulationMode: SimulationMode;
  seed?: number | undefined;
  timestamp: string;
}

/**
 * Standardized Unified Road Impact Representation
 * Integrates Concepts C (Fragility), D (Damage State), and E (Network Consequence).
 */
export interface RoadImpact {
  roadId: string;
  hazardType: string;
  hazardIntensity: number; // Primary physical metric (e.g. PGA in g)
  exposure: RoadExposure;
  
  // Concept C: Vulnerability / Fragility
  failureProbability: number; // Overall probability of failure / functional impairment
  damageProbability: number; // P(Damage >= Moderate)
  structuralFailureProbability: number; // P(Structural Failure / Collapse)
  
  // Concept D: Damage State
  damageState: DamageState;
  structuralState: StructuralState;
  damageType: string; // e.g., 'structural_collapse', 'pavement_cracking', 'building_debris_blockage'
  
  // Debris & Blockage Mechanism (2026 Post-Earthquake Research Model)
  debrisProbability?: number | undefined; // P(Debris Generation from Adjacent Structures)
  debrisExtentM?: number | undefined; // Physical width/extent of debris runout across street
  blockageProbability?: number | undefined; // P(Road Blockage from Debris)
  isBlockedByDebris?: boolean | undefined;
  
  // Concept E: Network / Operational Consequence
  capacityMultiplier: number; // 0.0 to 1.0
  speedMultiplier: number; // 0.0 to 1.0
  currentSpeedKmh: number;
  closureProbability: number; // Combined probability of complete road closure (structural OR debris)
  isClosed: boolean; // Final operational closure state (deterministic or sampled)
  navigability: NavigabilityState;
  
  // Resilio Digital Twin Score Updates
  rciDrop: number;
  newRci: number;
  isAffected: boolean;
  
  confidence: number;
  modelId: string;
  modelVersion: string;
  provenance: SimulationProvenance;
}

/**
 * Concept E: Global Network Resilience Metrics
 */
export interface NetworkResilienceMetrics {
  totalRoadsAssessed: number;
  affectedRoadsCount: number;
  closedRoadsCount: number;
  partiallyAffectedRoadsCount: number;
  intactRoadsCount: number;
  
  totalLengthMeters: number;
  totalAffectedLengthMeters: number;
  totalClosedLengthMeters: number;
  
  reachabilityPct: number; // % of origin-destination pairs reachable
  giantComponentPct: number; // % of network in Giant Connected Component
  disconnectedComponentsCount: number;
  
  travelTimeIncreasePct: number; // Average trip delay factor
  emergencyAccessibilityPct: number; // % of critical facilities reachable
  networkResilienceScore: number; // 0 to 100 overall resilience index
}

/**
 * Reversible Scenario Network State
 * Ensures the canonical city graph remains 100% immutable.
 */
export interface ScenarioNetworkState {
  scenarioId: string;
  cityId: string;
  citySnapshotVersion: string;
  hazardType: string;
  intensity: number;
  simulationMode: SimulationMode;
  seed: number;
  
  // Cloned and modified edges for this scenario
  scenarioEdges: GraphEdge[];
  edgeImpacts: Map<string, RoadImpact>;
  closedRoadIds: Set<string>;
  
  metrics: NetworkResilienceMetrics;
  provenance: SimulationProvenance;
  executedAt: string;
}

/**
 * Common Simulation Contract
 * Every hazard model implements this interface to produce standardized road impacts.
 */
export interface DisasterSimulationModel<TScenario, THazardIntensity extends PhysicalHazardIntensity> {
  hazardType: string;
  modelId: string;
  modelVersion: string;
  
  /**
   * Concept A: Generate Physical Hazard Intensity at a geographic location
   */
  generateHazardIntensity(
    scenario: TScenario,
    location: { lat: number; lon: number },
    context?: any
  ): THazardIntensity;
  
  /**
   * Concept B: Calculate Asset Exposure from road edge and surrounding context
   */
  calculateExposure(
    edge: GraphEdge,
    uNode?: GraphNode | undefined,
    vNode?: GraphNode | undefined,
    context?: any
  ): RoadExposure;
  
  /**
   * Concepts C, D, E: Evaluate Fragility, Damage State, and Transportation Consequence
   */
  evaluateRoadImpact(
    exposure: RoadExposure,
    intensity: THazardIntensity,
    scenario: TScenario,
    mode?: SimulationMode,
    seed?: number
  ): RoadImpact;
}
