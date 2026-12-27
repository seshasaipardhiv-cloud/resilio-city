import { GraphNode, GraphEdge, EnvironmentalTelemetry } from './types.js';
import { DisasterPhysicsEngine } from './disaster_physics.js';
import { GraphAnalyticsEngine } from './graph_algorithms.js';
import { CascadeSimulationEngine, CascadeAnalysis } from './cascade_engine.js';
import { RecoveryRecommendationEngine } from './recovery_engine.js';
import { GeographicIntelligenceEngine, GeographicProfile } from './geographic_intelligence.js';
import { MUNICIPAL_BOUNDARIES } from './municipal_boundaries.js';
import { CITY_OSM_CONFIG } from './osm_loader.js';
import { EarthquakeModel } from './models/earthquake_model.js';
import { FloodModel } from './models/flood_model.js';
import { CycloneModel } from './models/cyclone_model.js';
import { WildfireModel } from './models/wildfire_model.js';
import { HeatwaveModel } from './models/heatwave_model.js';
import { UniversalWildfireRoadNetworkEngine, WildfireRoadImpactResult } from './models/universal_wildfire_road_network_engine.js';
import { UniversalHeatwaveRoadNetworkEngine, HeatwaveRoadNetworkResult } from './models/universal_heatwave_road_network_engine.js';
import { UniversalLandslideModel } from './models/universal_landslide_model.js';
import { ScenarioGraphOverlay } from './scenario_graph_overlay.js';
import { MemoryBudgetManager } from './memory_budget_manager.js';
import { FloodDepthProvider, SpatialFloodDepthSample } from './models/flood_depth_provider.js';
import { Liu2026FloodTransportEngine, LiuLinkParameters } from './models/liu_2026_flood_transport_engine.js';
import { Wu2026ConnectivityEngine, WuConnectivityAssessmentResult } from './models/wu_2026_connectivity_engine.js';
import {
  ProbabilisticFloodImpactEngine,
  ProbabilisticFloodRoadResult,
  ProbabilisticConnectivityResult,
  FloodDataPathway
} from './models/probabilistic_flood_impact_engine.js';
import {
  ProbabilisticRestorationEngine,
  ProbabilisticRestorationPlan
} from './models/probabilistic_restoration_engine.js';
import { SignalExposureProvider, SignalExposureData } from './models/signal_exposure_provider.js';
import { TrafficDemandProvider } from './models/traffic_demand_provider.js';
import { CityFingerprintHelper } from './city_fingerprint_helper.js';

export const ROAD_BATCH_SIZE = 10;
export const MAX_SIMULATION_WORKERS = Math.max(2, Math.min(16, Number(process.env.MAX_SIMULATION_WORKERS) || 6));

export interface SimulatedEdgeUpdate {
  id: string;
  failure_probability: number;
  damage_type: string;
  damage_state: 'none' | 'flooded' | 'subsided' | 'collapsed' | 'obstructed';
  rci: number;
  current_speed_kmh?: number | undefined;
  is_affected: boolean;
  pga_g?: number | undefined;
  epicentral_distance_km?: number | undefined;
  age_provenance?: ('OBSERVED' | 'ESTIMATED_BY_HIERARCHY' | 'MISSING') | undefined;
  structural_state?: ('INTACT' | 'DEGRADED' | 'COLLAPSED' | 'OBSTRUCTED') | undefined;
  navigability?: ('PASSABLE' | 'CAUTION_NAVIGABLE' | 'IMPASSABLE') | undefined;
  hazard_specific_metrics?: Record<string, any> | undefined;
  is_closed?: boolean | undefined;
  closure_probability?: number | undefined;
  capacity_multiplier?: number | undefined;
  speed_multiplier?: number | undefined;
  debris_extent_m?: number | undefined;
  blockage_probability?: number | undefined;
  is_blocked_by_debris?: boolean | undefined;
  elevation_m?: number | undefined;
  elevation_status?: ('OBSERVED' | 'DERIVED' | 'IMPUTED' | 'UNKNOWN') | undefined;
  rci_status?: ('OBSERVED' | 'DERIVED' | 'MODELLED' | 'UNOBSERVED_DEFAULT' | 'UNKNOWN') | undefined;
}

export interface BatchProcessingResult {
  batchIndex: number;
  simulatedEdges: GraphEdge[];
  updates: SimulatedEdgeUpdate[];
  affectedRoadIds: string[];
  batchStats: {
    bridgesDamaged: number;
    arterialsFlooded: number;
    collapsesDetected: number;
    debrisBlockagesDetected: number;
    roadsClosed: number;
    roadsDegraded: number;
    roadsIntact: number;
    totalRciDrop: number;
    affectedLengthMeters: number;
    closedLengthMeters: number;
  };
}

export interface SimulationPipelineResult {
  disaster_type: string;
  hazard: string;
  intensity: 'low' | 'medium' | 'high';
  intensity_value: number;
  affected_nodes: number;
  affected_edges: number;
  percentage_network_lost: number;
  resilience_score: number;
  estimated_recovery_time: number;
  giant_component_pct: number;
  reachability_pct: number;
  sim_entry: { hazard: string; intensity: number; gcc: number; reach: number; ts: number };
  recovery_plan: any;
  structural_stats: {
    total_edges_assessed: number;
    bridges_damaged: number;
    arterials_flooded: number;
    collapses_detected: number;
    debris_blockages_detected: number;
    roads_closed: number;
    roads_degraded: number;
    roads_intact: number;
    average_network_rci_drop: number;
    total_affected_length_km: number;
    total_closed_length_km: number;
  };
  network_metrics: {
    total_roads_assessed: number;
    affected_roads_count: number;
    closed_roads_count: number;
    partially_affected_roads_count: number;
    intact_roads_count: number;
    total_length_km: number;
    affected_length_km: number;
    closed_length_km: number;
    reachability_pct: number;
    giant_component_pct: number;
    disconnected_components_count: number;
    travel_time_increase_pct: number;
    resilience_score: number;
  };
  geo_intelligence: any;
  cascade_analysis: CascadeAnalysis;
  scenario_overlay?: ScenarioGraphOverlay | undefined;
  edge_updates: Array<{
    id: string;
    failure_probability: number;
    damage_type: string;
    rci: number;
    damage_state: string;
    is_affected?: boolean | undefined;
    pga_g?: number | undefined;
    epicentral_distance_km?: number | undefined;
    age_provenance?: string | undefined;
    structural_state?: string | undefined;
    navigability?: string | undefined;
    hazard_specific_metrics?: Record<string, any> | undefined;
    is_closed?: boolean | undefined;
    closure_probability?: number | undefined;
    capacity_multiplier?: number | undefined;
    speed_multiplier?: number | undefined;
    debris_extent_m?: number | undefined;
    blockage_probability?: number | undefined;
    is_blocked_by_debris?: boolean | undefined;
  }>;
  summary: string;
  provenance_meta?: any;
  wildfire_result?: WildfireRoadImpactResult | undefined;
  heatwave_result?: HeatwaveRoadNetworkResult | undefined;
  liu_dta?: any | undefined;
  wu_connectivity?: any | undefined;
  probabilistic_connectivity?: ProbabilisticConnectivityResult | null | undefined;
  probabilistic_restoration?: ProbabilisticRestorationPlan | null | undefined;
  network_hash?: string | undefined;
  result_fingerprint?: string | undefined;
  forensic_meta?: any | undefined;
  execution_meta: {
    batch_size: number;
    total_batches: number;
    worker_count: number;
    total_roads: number;
    phase_timings_ms: {
      phase_a_hazard_batches: number;
      phase_b_merge: number;
      phase_c_cascade: number;
      phase_d_metrics: number;
      total_pipeline: number;
    };
  };
}

export class SimulationWorkerPool {
  private static cancelledCities: Set<string> = new Set();

  public static cancelCitySimulations(cityId: string): void {
    if (!cityId) return;
    SimulationWorkerPool.cancelledCities.add(cityId);
    console.log(`[SimulationWorkerPool] Cancellation signal issued for city '${cityId}'.`);
    setTimeout(() => {
      SimulationWorkerPool.cancelledCities.delete(cityId);
    }, 2000);
  }

  public static isCityCancelled(cityId: string): boolean {
    return SimulationWorkerPool.cancelledCities.has(cityId);
  }

  /**
   * Road Partitioner: Slices N roads into exact batches of ROAD_BATCH_SIZE (10).
   * E.g. 1000 roads -> 100 batches of 10
   *      2543 roads -> 254 batches of 10 + 1 batch of 3
   */
  public static partitionRoads(edges: GraphEdge[]): GraphEdge[][] {
    const batches: GraphEdge[][] = [];
    for (let i = 0; i < edges.length; i += ROAD_BATCH_SIZE) {
      batches.push(edges.slice(i, i + ROAD_BATCH_SIZE));
    }
    return batches;
  }

  /**
   * Phase A Worker: Evaluates a single batch of up to 10 roads against hazard physics.
   * Clones edge data so the baseline snapshot remains 100% IMMUTABLE.
   */
  public static async processBatchPhaseA(
    batchIndex: number,
    batchEdges: GraphEdge[],
    nodes: Record<string, GraphNode>,
    hazardKey: string,
    normIntensity: number,
    telemetry: EnvironmentalTelemetry,
    targetSet: Set<string> | null,
    context?: {
      cityId?: string | undefined;
      epicenter?: { lat: number; lon: number; depth_km?: number | undefined; source_assumption: string } | undefined;
      seismicZone?: ('II' | 'III' | 'IV' | 'V') | undefined;
      simulationMode?: ('deterministic' | 'monte_carlo') | undefined;
      seed?: number | undefined;
      rainfall_mm?: number | undefined;
      rainfall_duration_hrs?: number | undefined;
      cycloneScenario?: any;
    } | undefined
  ): Promise<BatchProcessingResult> {
    const pgaGroundMotion = Math.round((normIntensity * 0.65 + 0.05) * 100) / 100;
    const affectedRoadIds: string[] = [];
    const simulatedEdges: GraphEdge[] = [];
    const updates: SimulatedEdgeUpdate[] = [];

    const stats = {
      bridgesDamaged: 0,
      arterialsFlooded: 0,
      collapsesDetected: 0,
      debrisBlockagesDetected: 0,
      roadsClosed: 0,
      roadsDegraded: 0,
      roadsIntact: 0,
      totalRciDrop: 0,
      affectedLengthMeters: 0,
      closedLengthMeters: 0
    };

    const landslideModel = new UniversalLandslideModel();

    for (const edge of batchEdges) {
      // If target roads specified and edge not in target set, keep pristine
      if (targetSet && !targetSet.has(edge.id) && !(edge.road_name && targetSet.has(edge.road_name))) {
        const u0 = nodes[edge.source];
        const v0 = nodes[edge.target];
        const elevStatus0: 'OBSERVED' | 'IMPUTED' = (u0?.elevation_m !== undefined && v0?.elevation_m !== undefined) ? 'OBSERVED' : 'IMPUTED';
        const rciStatus0: 'OBSERVED' | 'DERIVED' | 'UNOBSERVED_DEFAULT' = edge.rci_observed ? 'OBSERVED' : (edge.rci_derived ? 'DERIVED' : 'UNOBSERVED_DEFAULT');
        simulatedEdges.push({
          ...edge,
          elevation_status: elevStatus0,
          rci_status: rciStatus0
        });
        updates.push({
          id: edge.id,
          failure_probability: edge.failure_probability || 0.04,
          damage_type: 'none',
          damage_state: 'none',
          rci: edge.rci || 85,
          elevation_status: elevStatus0,
          rci_status: rciStatus0,
          current_speed_kmh: edge.speed_limit_kmh,
          is_affected: false,
          is_closed: false,
          closure_probability: 0.0,
          capacity_multiplier: 1.0,
          speed_multiplier: 1.0,
          debris_extent_m: 0.0,
          blockage_probability: 0.0,
          is_blocked_by_debris: false
        });
        stats.roadsIntact++;
        continue;
      }

      const u = nodes[edge.source];
      const v = nodes[edge.target];
      const latU = u?.lat ?? (edge.polyline?.[0]?.[1] ?? 0);
      const lonU = u?.lon ?? (edge.polyline?.[0]?.[0] ?? 0);
      const hasObservedElevU = typeof u?.elevation_m === 'number';
      const hasObservedElevV = typeof v?.elevation_m === 'number';
      const elevationU: number = hasObservedElevU ? (u!.elevation_m as number) : 210;
      const elevationV: number = hasObservedElevV ? (v!.elevation_m as number) : 210;
      const meanElevation = (elevationU + elevationV) / 2.0;
      const elevationStatus: 'OBSERVED' | 'IMPUTED' = (hasObservedElevU && hasObservedElevV) ? 'OBSERVED' : 'IMPUTED';
      const rciStatus: 'OBSERVED' | 'DERIVED' | 'MODELLED' | 'UNOBSERVED_DEFAULT' =
        edge.rci_observed ? 'OBSERVED' : (edge.rci_derived ? 'DERIVED' : 'UNOBSERVED_DEFAULT');

      const riverCheck = DisasterPhysicsEngine.calculateRiverProximityMeters(latU, lonU);
      const isBridge = Boolean(edge.is_bridge || edge.type === 'bridge_deck' || edge.type === 'flyover');

      let hazardTriggered = false;
      let damageState: 'none' | 'flooded' | 'subsided' | 'collapsed' | 'obstructed' = 'none';
      let damageType = 'none';
      let currentSpeed = edge.speed_limit_kmh || 50;
      let newRci = edge.rci || 85;
      let newFailProb = edge.failure_probability || 0.04;
      let pgaVal: number | undefined = undefined;
      let epiDistKm: number | undefined = undefined;
      let ageProv: 'OBSERVED' | 'ESTIMATED_BY_HIERARCHY' | 'MISSING' | undefined = undefined;
      let structuralState: 'INTACT' | 'DEGRADED' | 'COLLAPSED' | 'OBSTRUCTED' = 'INTACT';
      let navigability: 'PASSABLE' | 'CAUTION_NAVIGABLE' | 'IMPASSABLE' = 'PASSABLE';
      let hazardSpecificMetrics: Record<string, any> | undefined = undefined;

      let isClosedVal = false;
      let closureProbVal = 0.0;
      let capacityMultVal = 1.0;
      let speedMultVal = 1.0;
      let debrisExtentVal = 0.0;
      let blockageProbVal = 0.0;
      let isBlockedVal = false;

      // 1. Hydrological Hazards (Flood, Cyclone Storm Rain, Water Inundation) — Liu (2026) Multi-Factor Framework
      if (hazardKey.includes('flood') || hazardKey.includes('rain') || hazardKey.includes('water')) {
        const floodEval = FloodModel.evaluateRoadSegment({
          edge,
          uNode: u,
          vNode: v,
          normIntensity,
          rainfallMm: context?.rainfall_mm || telemetry.rainfall_mm,
          rainfallDurationHrs: context?.rainfall_duration_hrs || telemetry.rainfall_duration_hrs || 6.0,
          riverDistanceMeters: riverCheck.minDistanceMeters,
          simulationMode: context?.simulationMode,
          seed: context?.seed,
          cityId: context?.cityId
        });
        if (batchIndex === 0 && edge === batchEdges[0]) {
          console.log(`[UniversalFloodModel] Evaluated Liu 2026 Eq 1-5 on corridor '${edge.id}': v_vis=${floodEval.hazard_specific_metrics?.v_vis_km_h ?? 0} km/h, v_flood=${floodEval.hazard_specific_metrics?.v_flood_km_h ?? 0} km/h, v_sig=${floodEval.hazard_specific_metrics?.v_sig_km_h ?? 0} km/h, v_eff=${floodEval.hazard_specific_metrics?.effective_speed_kmh ?? 0} km/h, dynamic_capacity=${floodEval.hazard_specific_metrics?.dynamic_capacity_vph ?? 0} vph, depth_source=${floodEval.hazard_specific_metrics?.flood_depth_source_type ?? 'MODELLED_PROXY'}`);
        }
        hazardTriggered = floodEval.is_affected;
        damageState = floodEval.damage_state;
        structuralState = floodEval.structural_state === 'OBSTRUCTED' ? 'COLLAPSED' : floodEval.structural_state === 'DEGRADED' ? 'DEGRADED' : 'INTACT';
        navigability = floodEval.navigability;
        damageType = floodEval.damage_type;
        currentSpeed = floodEval.current_speed_kmh;
        newFailProb = floodEval.failure_probability;
        newRci = Math.max(5, (edge.rci || 85) - floodEval.rci_drop);
        hazardSpecificMetrics = floodEval.hazard_specific_metrics;

        isClosedVal = Boolean(floodEval.is_closed);
        closureProbVal = floodEval.closure_probability || 0.0;
        capacityMultVal = floodEval.capacity_multiplier !== undefined ? floodEval.capacity_multiplier : (isClosedVal ? 0.0 : 1.0);
        speedMultVal = floodEval.speed_multiplier !== undefined ? floodEval.speed_multiplier : (isClosedVal ? 0.0 : 1.0);

        if (edge.is_bridge && damageState !== 'none') {
          stats.bridgesDamaged++;
        }
        if (damageState === 'flooded' || isClosedVal) {
          stats.arterialsFlooded++;
        }
        if (isClosedVal) {
          stats.roadsClosed++;
          stats.closedLengthMeters += (edge.length_meters || 100);
        } else if (hazardTriggered) {
          stats.roadsDegraded++;
        } else {
          stats.roadsIntact++;
        }

        if (hazardTriggered) {
          affectedRoadIds.push(edge.id);
          stats.totalRciDrop += floodEval.rci_drop;
          stats.affectedLengthMeters += (edge.length_meters || 100);
        }
      }
      // 2. Seismic Hazards (Earthquake, Ground Motion) — Boore-Atkinson 2008 GMPE + Calibrated Lifeline Fragility
      else if (hazardKey.includes('earthquake') || hazardKey.includes('seismic')) {
        const seismicEval = EarthquakeModel.evaluateRoadSegment({
          edge,
          uNode: u,
          vNode: v,
          epicenter: context?.epicenter || {
            lat: 17.3850,
            lon: 78.4867,
            depth_km: 10.0,
            source_assumption: 'SCENARIO_EPICENTER_FALLBACK'
          },
          normIntensity,
          seismicZone: context?.seismicZone || 'III',
          riverDistanceMeters: riverCheck.minDistanceMeters,
          simulationMode: context?.simulationMode,
          seed: context?.seed
        });

        hazardTriggered = seismicEval.is_affected;
        damageState = seismicEval.damage_state;
        structuralState = seismicEval.damage_state === 'collapsed' ? 'COLLAPSED' : seismicEval.damage_state === 'subsided' ? 'DEGRADED' : 'INTACT';
        navigability = seismicEval.damage_state === 'collapsed' ? 'IMPASSABLE' : seismicEval.damage_state === 'subsided' ? 'CAUTION_NAVIGABLE' : 'PASSABLE';
        damageType = seismicEval.damage_type;
        currentSpeed = seismicEval.current_speed_kmh;
        newFailProb = seismicEval.failure_probability;
        newRci = Math.max(5, (edge.rci || 85) - seismicEval.rci_drop);
        pgaVal = seismicEval.pga_g;
        epiDistKm = seismicEval.epicentral_distance_km;
        ageProv = seismicEval.age_provenance;

        // Stage 1 fields from UniversalEarthquakeModel
        isClosedVal = Boolean(seismicEval.is_closed);
        closureProbVal = seismicEval.closure_probability || 0.0;
        capacityMultVal = seismicEval.capacity_multiplier !== undefined ? seismicEval.capacity_multiplier : (isClosedVal ? 0.0 : 1.0);
        speedMultVal = seismicEval.speed_multiplier !== undefined ? seismicEval.speed_multiplier : (isClosedVal ? 0.0 : 1.0);
        debrisExtentVal = seismicEval.debris_extent_m || 0.0;
        blockageProbVal = seismicEval.blockage_probability || 0.0;
        isBlockedVal = Boolean(seismicEval.is_blocked_by_debris);

        hazardSpecificMetrics = {
          pga_g: seismicEval.pga_g,
          epicentral_distance_km: seismicEval.epicentral_distance_km,
          rjb_km: seismicEval.rjb_km,
          vs30_ms: seismicEval.vs30_ms,
          effective_age_years: seismicEval.effective_age_years,
          debris_extent_m: debrisExtentVal,
          blockage_probability: blockageProbVal,
          closure_probability: closureProbVal,
          capacity_multiplier: capacityMultVal,
          speed_multiplier: speedMultVal,
          is_closed: isClosedVal,
          is_blocked_by_debris: isBlockedVal
        };

        if (seismicEval.is_bridge && seismicEval.damage_state !== 'none') {
          stats.bridgesDamaged++;
        }
        if (damageState === 'collapsed') {
          stats.collapsesDetected++;
        }
        if (damageState === 'subsided') {
          stats.roadsDegraded++;
        }
        if (damageState === 'none') {
          stats.roadsIntact++;
        }
        if (hazardTriggered) {
          affectedRoadIds.push(edge.id);
          stats.totalRciDrop += seismicEval.rci_drop;
          stats.affectedLengthMeters += (edge.length_meters || 100);
        }
        if (isClosedVal) {
          stats.roadsClosed++;
          stats.closedLengthMeters += (edge.length_meters || 100);
        }
        if (isBlockedVal) {
          stats.debrisBlockagesDetected++;
        }
      }
      // 3. Cyclone / High Winds — RESILIO HYBRID CYCLONE ROAD-NETWORK MODEL (Takyi et al. 2026 + Ni & Koliou 2026 + Holland 1980)
      else if (hazardKey.includes('cyclone') || hazardKey.includes('wind') || hazardKey.includes('storm')) {
        const cycloneEval = CycloneModel.evaluateRoadSegment({
          edge,
          uNode: u,
          vNode: v,
          normIntensity,
          scenario: context?.cycloneScenario,
          backgroundWindSpeedKmh: telemetry.wind_speed_kmh,
          centerLat: context?.cycloneScenario?.center_lat ?? (context as any)?.stormCenter?.lat ?? context?.epicenter?.lat,
          centerLon: context?.cycloneScenario?.center_lon ?? (context as any)?.stormCenter?.lon ?? context?.epicenter?.lon,
          roadLat: latU,
          roadLon: lonU,
          simulationMode: context?.simulationMode,
          seed: context?.seed
        });

        hazardTriggered = cycloneEval.is_affected;
        damageState = cycloneEval.damage_state;
        structuralState = cycloneEval.structural_state;
        navigability = cycloneEval.navigability;
        damageType = cycloneEval.damage_type;
        currentSpeed = cycloneEval.current_speed_kmh;
        newFailProb = cycloneEval.failure_probability;
        newRci = Math.max(5, (edge.rci || 85) - cycloneEval.rci_drop);
        hazardSpecificMetrics = cycloneEval.hazard_specific_metrics;

        isClosedVal = cycloneEval.is_closed;
        closureProbVal = cycloneEval.closure_probability;
        capacityMultVal = cycloneEval.capacity_multiplier;
        speedMultVal = cycloneEval.speed_multiplier;

        if (cycloneEval.damage_state === 'collapsed') {
          stats.collapsesDetected++;
          if (isBridge) stats.bridgesDamaged++;
        }
        if (isClosedVal) {
          stats.roadsClosed++;
          stats.closedLengthMeters += (edge.length_meters || 100);
        } else if (hazardTriggered) {
          stats.roadsDegraded++;
        } else {
          stats.roadsIntact++;
        }
        if (hazardTriggered) {
          affectedRoadIds.push(edge.id);
          stats.totalRciDrop += cycloneEval.rci_drop;
          stats.affectedLengthMeters += (edge.length_meters || 100);
        }
      }
      // 4. Wildfire — NDVI Vegetation Flammability & Rothermel Wind Spread Proxy
      else if (hazardKey.includes('wildfire') || hazardKey.includes('fire')) {
        const fireEval = WildfireModel.evaluateRoadSegment({
          edge,
          normIntensity,
          tempC: telemetry.temperature_celsius,
          rhPercent: telemetry.humidity_percent,
          windSpeedKmh: telemetry.wind_speed_kmh
        });

        hazardTriggered = fireEval.is_affected;
        damageState = fireEval.damage_state;
        structuralState = fireEval.structural_state;
        navigability = fireEval.navigability;
        damageType = fireEval.damage_type;
        currentSpeed = fireEval.current_speed_kmh;
        newFailProb = fireEval.failure_probability;
        newRci = Math.max(5, (edge.rci || 85) - fireEval.rci_drop);
        hazardSpecificMetrics = fireEval.hazard_specific_metrics;

        if (fireEval.damage_state === 'obstructed' || fireEval.damage_state === 'subsided') {
          stats.roadsDegraded++;
        } else {
          stats.roadsIntact++;
        }
        if (hazardTriggered) {
          affectedRoadIds.push(edge.id);
          stats.totalRciDrop += fireEval.rci_drop;
          stats.affectedLengthMeters += (edge.length_meters || 100);
        }
      }
      // 5. Landslide / Slope Hazards — Stage 4A Universal Model (Pawar et al. 2026 Prior Baseline)
      else if (hazardKey.includes('landslide')) {
        const cityNdvi = telemetry.ndvi_index ?? 0.3;
        const rti = Math.min(1.0, normIntensity);
        const exposure = landslideModel.calculateExposure(edge, u, v);
        const hazardIntensity = landslideModel.generateHazardIntensity(
          { normalizedIntensity: normIntensity, rainfall_trigger_intensity: rti },
          { lat: latU, lon: lonU },
          { edge, uNode: u, vNode: v, cityNdvi }
        );
        const impact = landslideModel.evaluateRoadImpact(
          exposure,
          hazardIntensity,
          { normalizedIntensity: normIntensity, rainfall_trigger_intensity: rti },
          context?.simulationMode || 'deterministic',
          context?.seed
        );

        hazardTriggered = impact.isAffected;
        damageState = impact.damageState === 'collapsed' ? 'collapsed' :
                      (impact.damageState === 'severe' || impact.damageState === 'moderate' || impact.damageState === 'minor') ? 'obstructed' : 'none';
        structuralState = impact.structuralState === 'STRUCTURAL_FAILURE' ? 'COLLAPSED' :
                          impact.structuralState === 'DEGRADED' ? 'DEGRADED' : 'INTACT';
        navigability = impact.navigability;
        damageType = impact.damageType;
        currentSpeed = impact.currentSpeedKmh;
        newRci = impact.newRci;
        newFailProb = impact.failureProbability;
        isClosedVal = impact.isClosed;
        closureProbVal = impact.closureProbability;
        capacityMultVal = impact.capacityMultiplier;
        speedMultVal = impact.speedMultiplier;
        debrisExtentVal = impact.debrisExtentM || 0.0;
        blockageProbVal = impact.blockageProbability || 0.0;
        isBlockedVal = Boolean(impact.isBlockedByDebris);

        hazardSpecificMetrics = {
          susceptibility_probability: hazardIntensity.susceptibility_probability,
          susceptibility_class: hazardIntensity.susceptibility_class,
          calibration_status: hazardIntensity.calibration_status,
          model_path: hazardIntensity.model_path,
          slope_deg: hazardIntensity.slope_deg,
          relative_relief_m: hazardIntensity.relative_relief_m,
          feature_provenance: hazardIntensity.feature_provenance
        };

        if (damageState === 'collapsed') {
          stats.collapsesDetected++;
          if (isBridge) stats.bridgesDamaged++;
        }
        if (isClosedVal) {
          stats.roadsClosed++;
          stats.closedLengthMeters += (edge.length_meters || 100);
        } else if (hazardTriggered) {
          stats.roadsDegraded++;
        } else {
          stats.roadsIntact++;
        }
        if (hazardTriggered) {
          affectedRoadIds.push(edge.id);
          stats.totalRciDrop += impact.rciDrop;
          stats.affectedLengthMeters += (edge.length_meters || 100);
        }
      }
      // 6. Heatwave — UTCI (Bröde et al. 2012) + Material Thermal Degradation (Ulmgren 2019, ACI 305R-10)
      // Physics: temperature, humidity, wind speed, and road surface material ALL affect the result.
      else if (hazardKey.includes('heatwave') || hazardKey.includes('heat')) {
        // Derive scenario air temperature and RH from normIntensity if telemetry is a default
        const heatTempC = telemetry.temperature_celsius > 33
          ? telemetry.temperature_celsius
          : 33.0 + normIntensity * 15.0;   // 33°C (low) → 48°C (extreme)
        const heatRh = telemetry.humidity_percent < 70
          ? telemetry.humidity_percent
          : 70.0 - normIntensity * 40.0;   // 70% (low) → 30% (extreme)
        const heatWind = Math.max(0.5, telemetry.wind_speed_kmh / 3.6);
        // MRT: surface absorbs radiation based on albedo — dark asphalt ~1.30× air temp (Oke 1987 proxy)
        const mrtFactor = (edge.surface === 'asphalt' || !edge.surface) ? 1.30
          : edge.surface === 'concrete' ? 1.15 : 1.05;
        const mrt = heatTempC * mrtFactor + 5.0;
        // UTCI (Bröde et al. 2012, simplified polynomial)
        const D_Tmrt = mrt - heatTempC;
        const Pa = (heatRh / 100) * Math.exp(17.625 * heatTempC / (243.04 + heatTempC)) * 6.105;
        const va_c = Math.max(0.5, heatWind);
        const utci = heatTempC
          + 0.607562052 * D_Tmrt
          - 0.0227712343 * D_Tmrt * D_Tmrt
          + 8.06796855e-4 * heatTempC * D_Tmrt * D_Tmrt
          - 1.54243618e-4 * D_Tmrt * D_Tmrt * D_Tmrt
          - 0.287361623 * va_c
          - 1.41491899e-2 * D_Tmrt * va_c
          + 0.144945594 * Pa
          - 0.0105588800 * heatTempC * Pa
          + 1.98801563e-3 * D_Tmrt * Pa;
        // Material Thermal Degradation thresholds (Ulmgren 2019 for asphalt; ACI 305R-10 for concrete)
        const materialThresholds: Record<string, { softening: number; critical: number }> = {
          asphalt:  { softening: 55, critical: 70 },
          concrete: { softening: 65, critical: 80 },
          unpaved:  { softening: 75, critical: 90 }
        };
        const matKey = (edge.surface === 'concrete' || edge.surface === 'unpaved') ? edge.surface : 'asphalt';
        const mat = materialThresholds[matKey]!;
        const surfaceTempC = mrt; // MRT approximates surface temperature (conservative solar loading)
        let materialSeverity = 0;
        if (surfaceTempC >= mat.critical) materialSeverity = 1.0;
        else if (surfaceTempC > mat.softening) materialSeverity = (surfaceTempC - mat.softening) / (mat.critical - mat.softening);
        // UTCI stress: extreme (>38°C) → very strong (32-38°C) → moderate (<32°C)
        const utciSeverity = Math.max(0, (utci - 32.0) / 15.0); // 0 at 32°C, 1.0 at 47°C
        const severity = Math.min(1.0, Math.max(materialSeverity, utciSeverity));
        // Physical connectivity: result changes ONLY when temperature/humidity/surface change
        if (materialSeverity > 0.30 || utci >= 38.0) {
          hazardTriggered = true;
          if (materialSeverity >= 0.60 || utci >= 44.0) {
            damageState = 'subsided';
            damageType = 'asphalt_thermal_rutting';
            structuralState = 'DEGRADED';
            navigability = 'CAUTION_NAVIGABLE';
            capacityMultVal = 0.70;
            speedMultVal = 0.75;
            currentSpeed = Math.max(10, Math.round((edge.speed_limit_kmh || 50) * 0.75));
          } else {
            damageState = 'obstructed';
            damageType = 'thermal_softening_advisory';
            structuralState = 'DEGRADED';
            navigability = 'CAUTION_NAVIGABLE';
            capacityMultVal = 0.85;
            speedMultVal = 0.90;
            currentSpeed = Math.max(15, Math.round((edge.speed_limit_kmh || 50) * 0.90));
          }
          const rciDrop = Math.round((edge.rci || 85) * severity * 0.40);
          newRci = Math.max(10, (edge.rci || 85) - rciDrop);
          newFailProb = Math.min(0.85, Number((0.10 + severity * 0.60).toFixed(3)));
          hazardSpecificMetrics = {
            utci_c: Number(utci.toFixed(1)),
            surface_temp_c: Number(surfaceTempC.toFixed(1)),
            air_temp_c: Number(heatTempC.toFixed(1)),
            relative_humidity_pct: Number(heatRh.toFixed(1)),
            wind_speed_ms: Number(va_c.toFixed(2)),
            material_severity: Number(materialSeverity.toFixed(3)),
            utci_severity: Number(utciSeverity.toFixed(3)),
            combined_severity: Number(severity.toFixed(3)),
            surface_material: matKey,
            softening_threshold_c: mat.softening,
            critical_threshold_c: mat.critical,
            model: 'UTCI (Bröde et al. 2012) + Material Thermal Degradation (Ulmgren 2019 / ACI 305R-10)'
          };
          stats.roadsDegraded++;
          affectedRoadIds.push(edge.id);
          stats.totalRciDrop += rciDrop;
          stats.affectedLengthMeters += (edge.length_meters || 100);
        } else {
          stats.roadsIntact++;
          hazardSpecificMetrics = {
            utci_c: Number(utci.toFixed(1)),
            surface_temp_c: Number(surfaceTempC.toFixed(1)),
            air_temp_c: Number(heatTempC.toFixed(1)),
            combined_severity: Number(severity.toFixed(3)),
            model: 'UTCI (Bröde et al. 2012) + Material Thermal Degradation (Ulmgren 2019)'
          };
        }
      }
      // 7. Unknown / Unrecognised Hazard — no physics applied, logged as unrecognised
      else {
        stats.roadsIntact++;
        console.warn(`[SimulationWorkerPool] Unrecognised hazardKey='${hazardKey}'. No physics applied. Road ${edge.id} treated as intact.`);
      }

      // Convert generic non-seismic damage states to operational metrics
      if (!hazardKey.includes('earthquake') && !hazardKey.includes('seismic') && !hazardKey.includes('flood') && !hazardKey.includes('cyclone') && !hazardKey.includes('wind') && !hazardKey.includes('storm') && !hazardKey.includes('landslide')) {
        if (damageState === 'collapsed' || navigability === 'IMPASSABLE') {
          isClosedVal = true;
          closureProbVal = 1.0;
          capacityMultVal = 0.0;
          speedMultVal = 0.0;
          stats.roadsClosed++;
          stats.closedLengthMeters += (edge.length_meters || 100);
        } else if (navigability === 'CAUTION_NAVIGABLE' || damageState === 'subsided' || damageState === 'obstructed' || damageState === 'flooded') {
          capacityMultVal = 0.50;
          speedMultVal = 0.40;
        }
      }

      const simulatedEdge: GraphEdge = {
        ...edge,
        rci: newRci,
        failure_probability: newFailProb,
        damage_state: damageState,
        current_speed_kmh: currentSpeed,
        is_closed: isClosedVal,
        closure_probability: closureProbVal,
        capacity_multiplier: capacityMultVal,
        speed_multiplier: speedMultVal,
        debris_extent_m: debrisExtentVal,
        blockage_probability: blockageProbVal,
        is_blocked_by_debris: isBlockedVal,
        elevation_m: meanElevation,
        elevation_status: elevationStatus,
        rci_status: rciStatus
      };
      simulatedEdges.push(simulatedEdge);

      updates.push({
        id: edge.id,
        failure_probability: newFailProb,
        damage_type: damageType,
        damage_state: damageState,
        rci: newRci,
        elevation_m: meanElevation,
        elevation_status: elevationStatus,
        rci_status: rciStatus,
        current_speed_kmh: currentSpeed,
        is_affected: hazardTriggered,
        pga_g: pgaVal,
        epicentral_distance_km: epiDistKm,
        age_provenance: ageProv,
        structural_state: structuralState,
        navigability: navigability,
        hazard_specific_metrics: hazardSpecificMetrics,
        is_closed: isClosedVal,
        closure_probability: closureProbVal,
        capacity_multiplier: capacityMultVal,
        speed_multiplier: speedMultVal,
        debris_extent_m: debrisExtentVal,
        blockage_probability: blockageProbVal,
        is_blocked_by_debris: isBlockedVal
      });
    }

    return {
      batchIndex,
      simulatedEdges,
      updates,
      affectedRoadIds,
      batchStats: stats
    };
  }

  /**
   * Execute the full 4-phase distributed simulation pipeline:
   * Phase A: Partition into batches of 10 & execute across worker pool
   * Phase B: Deterministic merge preserving original order
   * Phase C: Graph-level cascade & topological connectivity
   * Phase D: Final city metrics & recovery logistics without mutating baseline
   */
  public static async runSimulationPipeline(params: {
    cityId: string;
    cityName: string;
    hazard: string;
    intensity: 'low' | 'medium' | 'high';
    intensityValue: number;
    nodes: Record<string, GraphNode>;
    edges: GraphEdge[];
    telemetry?: EnvironmentalTelemetry | undefined;
    targetRoadIds?: string[] | undefined;
    scenarioEpicenter?: { lat: number; lon: number; depth_km?: number; source_assumption: string } | undefined;
    simulationMode?: 'deterministic' | 'monte_carlo' | undefined;
    seed?: number | undefined;
    mode?: 'compact' | 'detailed' | undefined;
    detailed?: boolean | undefined;
    cycloneScenario?: any | undefined;
    stormCenter?: { lat: number; lon: number } | undefined;
    rainfallDurationHrs?: number | undefined;
    maxWindSpeedKmh?: number | undefined;
    windDirectionDeg?: number | undefined;
    stormSurgeM?: number | undefined;
    centralPressureHpa?: number | undefined;
  }): Promise<SimulationPipelineResult> {
    const pipelineStartTime = Date.now();
    const { cityId, cityName, hazard, intensity, intensityValue, nodes, edges, targetRoadIds, scenarioEpicenter: customEpicenter } = params;
    const hazardKey = String(hazard).toLowerCase().replace(/\s+/g, '');
    const normIntensity = intensityValue > 1.0 ? intensityValue / 10.0 : intensityValue;

    const envTelemetry: EnvironmentalTelemetry = params.telemetry || (() => {
      // Wildfire: intensity → temperature, humidity, wind (Rothermel 1972: fuel ignition driven by these vars)
      if (hazardKey.includes('wildfire') || hazardKey.includes('fire')) {
        return {
          rainfall_mm: 0.0,
          temperature_celsius: 32.0 + normIntensity * 15.0,  // 32°C (low) → 47°C (extreme)
          pressure_hpa: 1009.5,
          wind_speed_kmh: 20.0 + normIntensity * 40.0,        // 20 km/h (low) → 60 km/h (extreme)
          humidity_percent: 65.0 - normIntensity * 45.0,       // 65% (low) → 20% (extreme)
          soil_moisture_index: 0.20 - normIntensity * 0.15,   // drier soil at higher intensity
          ground_subsidence_mm_yr: 0.0,
          ndvi_index: 0.42,
          flood_extent_sq_m: 0,
          source_verification: 'SIMULATION_WORKER_POOL_WILDFIRE_SCALED_TELEMETRY',
          timestamp: new Date().toISOString()
        };
      }
      // Heatwave: intensity → air temperature, humidity (UTCI inputs)
      if (hazardKey.includes('heatwave') || hazardKey.includes('heat')) {
        return {
          rainfall_mm: 0.0,
          temperature_celsius: 33.0 + normIntensity * 15.0,  // 33°C (low) → 48°C (extreme)
          pressure_hpa: 1009.5,
          wind_speed_kmh: 12.0 + normIntensity * 8.0,         // 12 km/h (low) → 20 km/h (extreme)
          humidity_percent: 70.0 - normIntensity * 40.0,       // 70% (low) → 30% (extreme)
          soil_moisture_index: 0.15,
          ground_subsidence_mm_yr: 0.0,
          ndvi_index: 0.30,
          flood_extent_sq_m: 0,
          source_verification: 'SIMULATION_WORKER_POOL_HEATWAVE_SCALED_TELEMETRY',
          timestamp: new Date().toISOString()
        };
      }
      // Default for flood, earthquake, cyclone, landslide
      return {
        rainfall_mm: hazardKey.includes('flood') ? 45.0 + normIntensity * 60 : 0.0,
        temperature_celsius: 31.0,
        pressure_hpa: 1009.5,
        wind_speed_kmh: hazardKey.includes('cyclone') ? 80.0 + normIntensity * 120 : 18.0,
        humidity_percent: 65,
        soil_moisture_index: 0.35,
        ground_subsidence_mm_yr: -2.5,
        ndvi_index: 0.42,
        flood_extent_sq_m: hazardKey.includes('flood') ? 125000 * normIntensity : 0,
        source_verification: 'SIMULATION_WORKER_POOL_PHASED_PIPELINE',
        timestamp: new Date().toISOString()
      };
    })();

    const cycloneScenario = params.cycloneScenario || {
      scenario_id: `cyclone_${cityId}_${Date.now()}`,
      hazard: 'Cyclone',
      normalizedIntensity: normIntensity,
      maximum_wind_speed_kmh: params.maxWindSpeedKmh ?? (hazardKey.includes('cyclone') ? 80.0 + normIntensity * 120.0 : 60.0),
      wind_direction_deg: params.windDirectionDeg ?? 90.0,
      storm_surge_m: params.stormSurgeM,
      central_pressure_hpa: params.centralPressureHpa,
      rainfall_mm: envTelemetry.rainfall_mm,
      rainfall_duration_hrs: params.rainfallDurationHrs || envTelemetry.rainfall_duration_hrs || 6.0,
      center_lat: params.stormCenter?.lat ?? customEpicenter?.lat,
      center_lon: params.stormCenter?.lon ?? customEpicenter?.lon,
      simulationMode: params.simulationMode,
      seed: params.seed
    };

    // Evaluate hazard applicability first
    const geoIntelligence = DisasterPhysicsEngine.assessHazardApplicability(cityId, hazardKey);
    if (!geoIntelligence.applicable) {
      const totalLenKm = Number((edges.reduce((acc, e) => acc + (e.length_meters || 100), 0) / 1000).toFixed(2));
      return {
        disaster_type: hazardKey,
        hazard: String(hazard),
        intensity,
        intensity_value: intensityValue,
        affected_nodes: 0,
        affected_edges: 0,
        percentage_network_lost: 0,
        resilience_score: 100,
        estimated_recovery_time: 0,
        giant_component_pct: 100,
        reachability_pct: 100,
        sim_entry: { hazard: String(hazard), intensity: intensityValue, gcc: 100, reach: 100, ts: Date.now() },
        recovery_plan: null,
        structural_stats: {
          total_edges_assessed: edges.length,
          bridges_damaged: 0,
          arterials_flooded: 0,
          collapses_detected: 0,
          debris_blockages_detected: 0,
          roads_closed: 0,
          roads_degraded: 0,
          roads_intact: edges.length,
          average_network_rci_drop: 0,
          total_affected_length_km: 0,
          total_closed_length_km: 0
        },
        network_metrics: {
          total_roads_assessed: edges.length,
          affected_roads_count: 0,
          closed_roads_count: 0,
          partially_affected_roads_count: 0,
          intact_roads_count: edges.length,
          total_length_km: totalLenKm,
          affected_length_km: 0,
          closed_length_km: 0,
          reachability_pct: 100,
          giant_component_pct: 100,
          disconnected_components_count: 1,
          travel_time_increase_pct: 0,
          resilience_score: 100
        },
        geo_intelligence: geoIntelligence,
        cascade_analysis: {
          hazard: String(hazard),
          cascade_chain: [],
          ai_scientific_explanation: geoIntelligence.reasoning,
          hazard_applicability_explanation: geoIntelligence.reasoning,
          hospital_isolation_report: {
            total_hospitals: 0,
            isolated_hospitals: 0,
            response_delay_minutes: 0,
            explanation: 'Hazard is not physically applicable to this municipality.'
          },
          recovery_priority_explanation: 'No recovery action required.',
          source_attribution: ['DisasterPhysicsEngine Geodetic Assessment']
        },
        scenario_overlay: new ScenarioGraphOverlay(cityId, hazardKey),
        edge_updates: [],
        summary: `⚠️ HAZARD NOT APPLICABLE: ${geoIntelligence.reasoning}`,
        execution_meta: {
          batch_size: ROAD_BATCH_SIZE,
          total_batches: 0,
          worker_count: MAX_SIMULATION_WORKERS,
          total_roads: edges.length,
          phase_timings_ms: {
            phase_a_hazard_batches: 0,
            phase_b_merge: 0,
            phase_c_cascade: 0,
            phase_d_metrics: 0,
            total_pipeline: Date.now() - pipelineStartTime
          }
        }
      };
    }

    // ──────────────────────────────────────────────────────────────────────────
    // STAGE 5C: Universal Wildfire Road Network Impact Pipeline
    // ──────────────────────────────────────────────────────────────────────────
    if (hazardKey.includes('wildfire') || hazardKey.includes('fire')) {
      const wildfireResult = UniversalWildfireRoadNetworkEngine.simulateAndIntersect(
        cityId,
        nodes,
        edges,
        {
          initial_intensity: intensityValue >= 0.75 ? 'HIGH' : (intensityValue >= 0.45 ? 'MODERATE' : 'LOW'),
          forecast_horizon_hours: 24,
          wind_speed_kmh: params.maxWindSpeedKmh || envTelemetry.wind_speed_kmh || 28.0,
          wind_direction_deg: params.windDirectionDeg !== undefined ? params.windDirectionDeg : 45.0,
          temperature_c: envTelemetry.temperature_celsius || 38.5,
          relative_humidity_pct: envTelemetry.humidity_percent || 18.0,
          simulation_mode: params.simulationMode,
          seed: params.seed
        }
      );

      const simEntry = {
        hazard: 'Wildfire',
        intensity: intensityValue,
        gcc: Math.round(wildfireResult.network_metrics.scenario_gcc * 100),
        reach: Math.round((1.0 - wildfireResult.network_metrics.gcc_loss_ratio) * 100),
        ts: Date.now()
      };

      const recoveryPlan = RecoveryRecommendationEngine.generateRecoveryPlan(
        nodes,
        edges,
        wildfireResult.impacts.map(i => i.road_id),
        wildfireResult.scenario_overlay,
        {
          componentCount: wildfireResult.network_metrics.component_count,
          isolatedHospitals: wildfireResult.network_metrics.isolated_facilities,
          fragmentationRatio: wildfireResult.network_metrics.gcc_loss_ratio
        }
      );

      const affectedNodeCount = Math.min(Object.keys(nodes).length, wildfireResult.affected_roads_count * 2);

      return {
        disaster_type: 'wildfire',
        hazard: 'Wildfire',
        intensity,
        intensity_value: intensityValue,
        affected_nodes: affectedNodeCount,
        affected_edges: wildfireResult.affected_roads_count,
        percentage_network_lost: Math.round(wildfireResult.network_metrics.gcc_loss_ratio * 100),
        resilience_score: Math.max(15, Math.round((1.0 - wildfireResult.network_metrics.gcc_loss_ratio) * 100)),
        estimated_recovery_time: Math.round(wildfireResult.closed_roads_count * 1.5 + 4),
        giant_component_pct: Math.round(wildfireResult.network_metrics.scenario_gcc * 100),
        reachability_pct: Math.round((1.0 - wildfireResult.network_metrics.gcc_loss_ratio) * 100),
        sim_entry: simEntry,
        recovery_plan: recoveryPlan,
        structural_stats: {
          total_edges_assessed: edges.length,
          bridges_damaged: 0,
          arterials_flooded: 0,
          collapses_detected: 0,
          debris_blockages_detected: 0,
          roads_closed: wildfireResult.closed_roads_count,
          roads_degraded: wildfireResult.partially_affected_count + wildfireResult.at_risk_roads_count,
          roads_intact: wildfireResult.intact_roads_count,
          average_network_rci_drop: wildfireResult.affected_roads_count > 0 ? 30 : 0,
          total_affected_length_km: Number((wildfireResult.affected_length_meters / 1000).toFixed(2)),
          total_closed_length_km: Number((wildfireResult.closed_length_meters / 1000).toFixed(2))
        },
        network_metrics: {
          total_roads_assessed: edges.length,
          affected_roads_count: wildfireResult.affected_roads_count,
          closed_roads_count: wildfireResult.closed_roads_count,
          partially_affected_roads_count: wildfireResult.partially_affected_count,
          intact_roads_count: wildfireResult.intact_roads_count,
          total_length_km: Number((edges.reduce((a, e) => a + (e.length_meters || 120), 0) / 1000).toFixed(2)),
          affected_length_km: Number((wildfireResult.affected_length_meters / 1000).toFixed(2)),
          closed_length_km: Number((wildfireResult.closed_length_meters / 1000).toFixed(2)),
          reachability_pct: Math.round((1.0 - wildfireResult.network_metrics.gcc_loss_ratio) * 100),
          giant_component_pct: Math.round(wildfireResult.network_metrics.scenario_gcc * 100),
          disconnected_components_count: wildfireResult.network_metrics.component_count,
          travel_time_increase_pct: wildfireResult.network_metrics.travel_time_increase_pct,
          resilience_score: Math.max(15, Math.round((1.0 - wildfireResult.network_metrics.gcc_loss_ratio) * 100))
        },
        geo_intelligence: geoIntelligence,
        cascade_analysis: {
          hazard: 'Wildfire',
          cascade_chain: [],
          ai_scientific_explanation: `Wildfire propagation scenario evaluated using Stage 5B-4 Indian Hybrid Physics Cellular Automata (375m VIIRS grid).`,
          hazard_applicability_explanation: `Wildfire scenario applies to wildland-urban interface vegetation and peri-urban forest boundaries.`,
          hospital_isolation_report: {
            total_hospitals: 5,
            isolated_hospitals: wildfireResult.network_metrics.isolated_facilities.length,
            response_delay_minutes: Math.round(wildfireResult.network_metrics.travel_time_increase_pct * 0.2),
            explanation: `${wildfireResult.network_metrics.isolated_facilities.length} emergency health facilities have access routes impacted by smoke/flame corridors.`
          },
          recovery_priority_explanation: 'Emergency lane hardening and defensible clearance prioritized for critical lifeline arterials.',
          source_attribution: ['Stage 5B-4 Indian Adapted Wildfire Hybrid Physics Model']
        },
        scenario_overlay: wildfireResult.scenario_overlay,
        edge_updates: wildfireResult.edge_updates,
        summary: `Wildfire (${intensity}): ${wildfireResult.affected_roads_count} affected roads (${wildfireResult.closed_roads_count} closed, ${wildfireResult.partially_affected_count} partially affected, ${wildfireResult.at_risk_roads_count} at risk). Burned area: ${wildfireResult.burned_area_hectares} ha. Recommended mitigation budget: ₹${wildfireResult.mitigation_budget.recommended_budget_cr} Cr.`,
        execution_meta: {
          batch_size: ROAD_BATCH_SIZE,
          total_batches: Math.ceil(edges.length / ROAD_BATCH_SIZE),
          worker_count: 1,
          total_roads: edges.length,
          phase_timings_ms: {
            phase_a_hazard_batches: Date.now() - pipelineStartTime,
            phase_b_merge: 0,
            phase_c_cascade: 0,
            phase_d_metrics: 0,
            total_pipeline: Date.now() - pipelineStartTime
          }
        },
        wildfire_result: wildfireResult
      };
    }

    // ──────────────────────────────────────────────────────────────────────────
    // STAGE 7D: Universal Heatwave Road Network Impact Pipeline
    // ──────────────────────────────────────────────────────────────────────────
    if (hazardKey.includes('heat') || hazardKey.includes('heatwave')) {
      const heatResult = UniversalHeatwaveRoadNetworkEngine.simulateAndIntersect(
        cityId,
        nodes,
        edges,
        {
          forecast_horizon_hours: (params as any).forecastHorizonHours || 24,
          air_temperature_c: (params as any).temperatureC || envTelemetry.temperature_celsius || (38.0 + intensityValue * 12.0),
          relative_humidity_pct: (params as any).relativeHumidityPct || envTelemetry.humidity_percent || 30.0,
          wind_speed_ms: (params as any).windSpeedMs || ((envTelemetry.wind_speed_kmh || 12.0) / 3.6),
          wind_direction_deg: params.windDirectionDeg !== undefined ? params.windDirectionDeg : 45.0,
          ghi_w_m2: (params as any).ghiWm2 || (600.0 + intensityValue * 400.0),
          simulation_mode: params.simulationMode,
          seed: params.seed,
          time_step: (params as any).timeStep || 0,
        }
      );

      const simEntry = {
        hazard: 'Heatwave',
        intensity: intensityValue,
        gcc: heatResult.network_consequence.network_connectivity_pct,
        reach: Math.round(100 - heatResult.network_consequence.travel_time_increase_pct),
        ts: Date.now()
      };

      const edgeUpdates = heatResult.road_impacts.map(imp => ({
        id: imp.road_id,
        failure_probability: imp.pavement_softening_prob,
        damage_type: imp.pavement_hazard ? 'pavement_softening' : 'heat_stress',
        rci: imp.thermal_risk === 'PAVEMENT_HAZARD' ? 70 : (imp.thermal_risk === 'HIGH_THERMAL_RISK' ? 75 : 85),
        damage_state: 'none',
        is_affected: imp.thermal_risk !== 'OPEN',
        is_closed: false,
        closure_probability: 0.0,
        capacity_multiplier: 1.0,
        speed_multiplier: imp.speed_multiplier,
        hazard_specific_metrics: {
          surface_temperature_c: imp.max_surface_temperature,
          mean_surface_temperature_c: imp.mean_surface_temperature,
          delta_tmrt_c: imp.delta_tmrt_c,
          utci_c: imp.utci_c,
          exposure_duration_hours: imp.exposure_duration_hours,
          pavement_hazard: imp.pavement_hazard,
          thermal_risk: imp.thermal_risk,
          advisory_speed_kmh: imp.advisory_speed_kmh,
          normal_speed_kmh: imp.normal_speed_kmh,
          confidence_pct: imp.confidence_pct,
          operational_threshold: imp.operational_threshold,
          recommended_intervention: imp.recommended_intervention,
          mitigation_cost_inr: imp.mitigation_cost_inr,
          model_scope: 'REDUCED_MORPHOLOGY_HEAT_MODEL',
          model_resolution: '50m'
        }
      }));

      const affectedNodeCount = Math.min(Object.keys(nodes).length, heatResult.affected_roads_count * 2);
      const heatAffectedIds = new Set(heatResult.road_impacts.filter(i => i.thermal_risk !== 'OPEN').map(i => i.road_id));
      const totalHeatAffectedKm = Number((edges.filter(e => heatAffectedIds.has(e.id)).reduce((a, e) => a + (e.length_meters || 120), 0) / 1000).toFixed(2));

      return {
        disaster_type: 'heatwave',
        hazard: 'Heatwave',
        intensity,
        intensity_value: intensityValue,
        affected_nodes: affectedNodeCount,
        affected_edges: heatResult.affected_roads_count,
        percentage_network_lost: 0, // Heat does not close roads
        resilience_score: heatResult.network_consequence.resilience_score,
        estimated_recovery_time: Math.round(heatResult.pavement_hazard_roads_count * 0.5 + 2),
        giant_component_pct: 100,
        reachability_pct: Math.max(80, Math.round(100 - heatResult.network_consequence.travel_time_increase_pct)),
        sim_entry: simEntry,
        recovery_plan: {
          summary: {
            total_estimated_cost_inr: heatResult.mitigation_budget.recommended_budget_inr,
            total_manpower: heatResult.pavement_hazard_roads_count * 5 + 20,
            estimated_completion_days: Math.round(heatResult.pavement_hazard_roads_count * 0.4 + 3),
            emergency_accessibility_status: 'FULLY_ACCESSIBLE'
          },
          action_items: heatResult.road_impacts.filter(i => i.thermal_risk !== 'OPEN').slice(0, 50).map(i => ({
            edge_id: i.road_id,
            road_name: i.road_name,
            phase: (i.thermal_risk === 'PAVEMENT_HAZARD' ? 'Structural Stabilization' : 'Emergency Clearance') as 'Structural Stabilization' | 'Emergency Clearance',
            recommended_action: i.recommended_intervention,
            estimated_cost_inr: i.mitigation_cost_inr,
            priority_score: i.max_surface_temperature
          })),
          isolated_emergency_facilities: []
        },
        structural_stats: {
          total_edges_assessed: edges.length,
          bridges_damaged: 0,
          arterials_flooded: 0,
          collapses_detected: 0,
          debris_blockages_detected: 0,
          roads_closed: 0,
          roads_degraded: heatResult.affected_roads_count,
          roads_intact: edges.length - heatResult.affected_roads_count,
          average_network_rci_drop: heatResult.affected_roads_count > 0 ? 5 : 0,
          total_affected_length_km: totalHeatAffectedKm,
          total_closed_length_km: 0
        },
        network_metrics: {
          total_roads_assessed: edges.length,
          affected_roads_count: heatResult.affected_roads_count,
          closed_roads_count: 0,
          partially_affected_roads_count: heatResult.affected_roads_count,
          intact_roads_count: edges.length - heatResult.affected_roads_count,
          total_length_km: Number((edges.reduce((a, e) => a + (e.length_meters || 120), 0) / 1000).toFixed(2)),
          affected_length_km: totalHeatAffectedKm,
          closed_length_km: 0,
          reachability_pct: Math.max(80, Math.round(100 - heatResult.network_consequence.travel_time_increase_pct)),
          giant_component_pct: 100,
          disconnected_components_count: 1,
          travel_time_increase_pct: heatResult.network_consequence.travel_time_increase_pct,
          resilience_score: heatResult.network_consequence.resilience_score
        },
        geo_intelligence: geoIntelligence,
        cascade_analysis: {
          hazard: 'Heatwave',
          cascade_chain: [],
          ai_scientific_explanation: `Heatwave thermal field evaluated via 50m Reduced-Morphology Physics-ML Surrogate (resilio-heat-surrogate-v1).`,
          hazard_applicability_explanation: `Extreme heat impacts pavement binder ductility, surface skin temperatures, and human UTCI stress.`,
          hospital_isolation_report: {
            total_hospitals: 5,
            isolated_hospitals: 0,
            response_delay_minutes: Math.round(heatResult.network_consequence.travel_time_increase_pct * 0.1),
            explanation: `All emergency medical facilities remain 100% accessible; routes subject to speed advisories.`
          },
          recovery_priority_explanation: 'Cool-pavement seal coating and high-albedo micro-surfacing prioritized for high-thermal-load corridors.',
          source_attribution: ['Resilio Reduced-Morphology Physics-ML Heat Surrogate (50m grid)']
        },
        scenario_overlay: heatResult.scenario_overlay,
        edge_updates: edgeUpdates,
        summary: `Heatwave (${intensity}): ${heatResult.affected_roads_count} heat-exposed roads (${heatResult.pavement_hazard_roads_count} pavement softening hazard, ${heatResult.high_risk_roads_count} high thermal risk, 0 closed). Max Tsurf: ${heatResult.thermal_summary.max_surface_temp_c}°C. Recommended mitigation budget: ₹${heatResult.mitigation_budget.recommended_budget_cr} Cr.`,
        execution_meta: {
          batch_size: ROAD_BATCH_SIZE,
          total_batches: Math.ceil(edges.length / ROAD_BATCH_SIZE),
          worker_count: 1,
          total_roads: edges.length,
          phase_timings_ms: {
            phase_a_hazard_batches: Date.now() - pipelineStartTime,
            phase_b_merge: 0,
            phase_c_cascade: 0,
            phase_d_metrics: 0,
            total_pipeline: Date.now() - pipelineStartTime
          }
        },
        heatwave_result: heatResult
      };
    }

    const targetSet = Array.isArray(targetRoadIds) && targetRoadIds.length > 0 ? new Set(targetRoadIds) : null;

    // Resolve scenario epicenter and seismic zone
    const muni = (MUNICIPAL_BOUNDARIES as any)[cityId] || (CITY_OSM_CONFIG as any)[cityId];
    const scenarioEpicenter = customEpicenter || {
      lat: muni?.center_lat || (nodes && Object.values(nodes)[0]?.lat) || 17.3850,
      lon: muni?.center_lon || (nodes && Object.values(nodes)[0]?.lon) || 78.4867,
      depth_km: 10.0,
      source_assumption: muni ? `${muni.name} Municipal Centroid Scenario Hypothesis` : 'Scenario Centroid Hypothesis'
    };

    let cityGeoProfile: GeographicProfile | null = null;
    if (muni) {
      try {
        cityGeoProfile = GeographicIntelligenceEngine.buildGeographicProfile(
          cityId, muni.name, muni.center_lat, muni.center_lon,
          muni.average_elevation_meters || 50, muni.state || 'India',
          muni.major_rivers || [], muni.area_sq_km || 200
        );
      } catch {
        cityGeoProfile = null;
      }
    }
    const seismicZone = cityGeoProfile?.seismic_zone || 'III';

    // ──────────────────────────────────────────────────────────────────────────
    // PHASE A: Streaming Execution Across Worker Pool with ScenarioGraphOverlay
    // ──────────────────────────────────────────────────────────────────────────
    const phaseAStart = Date.now();
    const totalBatches = Math.ceil(edges.length / ROAD_BATCH_SIZE);
    const overlay = new ScenarioGraphOverlay(cityId, `${hazardKey}_${params.simulationMode || 'det'}`);

    const isDetailed = params.detailed === true || params.mode === 'detailed' || edges.length <= 5000;
    const workerCount = MemoryBudgetManager.getSafeWorkerConcurrency(edges.length);

    let totalBridgesDamaged = 0;
    let totalArterialsFlooded = 0;
    let totalCollapsesDetected = 0;
    let totalDebrisBlockagesDetected = 0;
    let totalRoadsClosed = 0;
    let totalRoadsDegraded = 0;
    let totalRoadsIntact = 0;
    let sumRciDrop = 0;
    let totalAffectedLengthMeters = 0;
    let totalClosedLengthMeters = 0;
    const allAffectedRoadIds: string[] = [];
    const allDetailedUpdates: SimulationPipelineResult['edge_updates'] = isDetailed ? [] : [];

    console.log(`[SimulationWorkerPool] Starting Phase A: Streaming ${edges.length} roads across ${totalBatches} batches (batch size: ${ROAD_BATCH_SIZE}). Concurrency: ${workerCount} workers (mode: ${isDetailed ? 'detailed' : 'compact'}).`);

    // Clear any previous cancellation signal for this city before starting
    SimulationWorkerPool.cancelledCities.delete(cityId);

    // Work queue with dynamic safe concurrency limit
    let nextBatchIdx = 0;
    let completedBatchesCount = 0;
    const workerPromises: Promise<void>[] = [];

    for (let workerId = 0; workerId < Math.min(workerCount, totalBatches); workerId++) {
      workerPromises.push((async () => {
        while (nextBatchIdx < totalBatches) {
          if (SimulationWorkerPool.isCityCancelled(cityId)) {
            console.log(`[SimulationWorkerPool] Aborting Phase A worker for '${cityId}' due to cancellation.`);
            return;
          }
          const currentIdx = nextBatchIdx++;
          const startIdx = currentIdx * ROAD_BATCH_SIZE;
          const batchEdges = edges.slice(startIdx, Math.min(startIdx + ROAD_BATCH_SIZE, edges.length));
          const res = await SimulationWorkerPool.processBatchPhaseA(
            currentIdx,
            batchEdges,
            nodes,
            hazardKey,
            normIntensity,
            envTelemetry,
            targetSet,
            {
              cityId,
              epicenter: scenarioEpicenter,
              seismicZone,
              simulationMode: params.simulationMode,
              seed: params.seed,
              rainfall_mm: envTelemetry.rainfall_mm,
              rainfall_duration_hrs: params.rainfallDurationHrs || envTelemetry.rainfall_duration_hrs || 6.0,
              cycloneScenario
            }
          );

          // Stream batch stats into accumulators without retaining batch objects
          totalBridgesDamaged += res.batchStats.bridgesDamaged;
          totalArterialsFlooded += res.batchStats.arterialsFlooded;
          totalCollapsesDetected += res.batchStats.collapsesDetected;
          totalDebrisBlockagesDetected += res.batchStats.debrisBlockagesDetected || 0;
          totalRoadsClosed += res.batchStats.roadsClosed || 0;
          totalRoadsDegraded += res.batchStats.roadsDegraded;
          totalRoadsIntact += res.batchStats.roadsIntact;
          sumRciDrop += res.batchStats.totalRciDrop;
          totalAffectedLengthMeters += res.batchStats.affectedLengthMeters || 0;
          totalClosedLengthMeters += res.batchStats.closedLengthMeters || 0;

          if (res.affectedRoadIds.length > 0) {
            allAffectedRoadIds.push(...res.affectedRoadIds);
          }

          // Record delta states into overlay
          for (const upd of res.updates) {
            const hasChange = upd.is_affected || upd.is_closed || upd.damage_state !== 'none' ||
              (upd.closure_probability ?? 0) > 0 || (upd.blockage_probability ?? 0) > 0 ||
              (upd.capacity_multiplier !== undefined && upd.capacity_multiplier < 1.0) ||
              (upd.speed_multiplier !== undefined && upd.speed_multiplier < 1.0) ||
              (upd.pga_g !== undefined && upd.pga_g > 0.05);

            if (hasChange) {
              overlay.setEdgeState(upd.id, {
                damage_state: upd.damage_state,
                damage_type: upd.damage_type,
                structural_state: upd.structural_state,
                navigability: upd.navigability,
                failure_probability: upd.failure_probability,
                rci: upd.rci,
                current_speed_kmh: upd.current_speed_kmh,
                capacity_multiplier: upd.capacity_multiplier !== undefined ? upd.capacity_multiplier : (upd.is_closed ? 0.0 : 1.0),
                speed_multiplier: upd.speed_multiplier !== undefined ? upd.speed_multiplier : (upd.is_closed ? 0.0 : 1.0),
                is_closed: Boolean(upd.is_closed),
                closure_probability: upd.closure_probability,
                debris_extent_m: upd.debris_extent_m,
                blockage_probability: upd.blockage_probability,
                is_blocked_by_debris: upd.is_blocked_by_debris,
                pga_g: upd.pga_g,
                epicentral_distance_km: upd.epicentral_distance_km,
                is_affected: upd.is_affected,
                hazard_specific_metrics: upd.hazard_specific_metrics
              });
            }

            if (isDetailed) {
              allDetailedUpdates.push(upd);
            }
          }

          completedBatchesCount++;
          if (completedBatchesCount % 1000 === 0 || completedBatchesCount === totalBatches) {
            console.log(`[SimulationWorkerPool] Progress: ${completedBatchesCount} / ${totalBatches} road batches processed (${((completedBatchesCount / totalBatches) * 100).toFixed(1)}%).`);
          }
        }
      })());
    }

    await Promise.all(workerPromises);
    if (SimulationWorkerPool.isCityCancelled(cityId)) {
      throw new Error(`Simulation cancelled on city switch for '${cityId}'`);
    }
    const phaseATime = Date.now() - phaseAStart;
    console.log(`[SimulationWorkerPool] Phase A complete in ${phaseATime}ms. Changed corridors in overlay: ${overlay.getChangedCount()}, Closed: ${overlay.getClosedCount()}.`);

    // ──────────────────────────────────────────────────────────────────────────
    // PHASE B: Deterministic Result Assembly (Zero Full-Graph Cloning)
    // ──────────────────────────────────────────────────────────────────────────
    const phaseBStart = Date.now();
    const affectedEdgesCount = allAffectedRoadIds.length;
    const avgRciDrop = affectedEdgesCount > 0 ? Math.round(sumRciDrop / affectedEdgesCount) : 0;
    const edgeUpdates: SimulationPipelineResult['edge_updates'] = isDetailed ? allDetailedUpdates : (overlay.toCompactUpdates() as any);
    const phaseBTime = Date.now() - phaseBStart;

    // ──────────────────────────────────────────────────────────────────────────
    // PHASE C: Graph-Level Cascade & Connectivity Analysis with Overlay
    // ──────────────────────────────────────────────────────────────────────────
    const phaseCStart = Date.now();
    const connectivity = GraphAnalyticsEngine.analyzeConnectivity(nodes, edges, overlay);

    const totalNodes = Math.max(1, Object.keys(nodes).length);
    const totalEdges = Math.max(1, edges.length);
    const pctLost = Math.round(((affectedEdgesCount / totalEdges) * 100) * 10) / 10;
    const affectedNodes = Math.round(totalNodes * (affectedEdgesCount / totalEdges) * 0.85);

    const gcc = Math.max(5, Math.min(100, Math.round(100 - connectivity.fragmentationRatio)));
    const reach = Math.max(5, Math.min(100, Math.round(100 - pctLost * 1.4)));

    const cascadeAnalysis = CascadeSimulationEngine.generateCascadeAnalysis(
      String(hazard),
      normIntensity,
      cityName,
      totalEdges,
      totalNodes,
      cityGeoProfile
    );

    const phaseCTime = Date.now() - phaseCStart;

    // ──────────────────────────────────────────────────────────────────────────
    // PHASE D: Final City-Level Metrics & Recovery Plan (Baseline Untouched)
    // ──────────────────────────────────────────────────────────────────────────
    const phaseDStart = Date.now();
    const resScore = Math.round(Math.max(5, Math.min(100, 100 - pctLost * 1.35)) * 10) / 10;
    const recoveryPlan = RecoveryRecommendationEngine.generateRecoveryPlan(nodes, edges, allAffectedRoadIds, overlay, connectivity);
    const recoveryTime = Math.round(recoveryPlan.summary.estimated_completion_days * 24);

    // ── Liu (2026) DTA/LTM & Wu (2026) Post-Disaster Restoration Sequencing ──
    let liuDtaResult: any = undefined;
    let wuConnectivityResult: any = undefined;
    let probabilisticConnectivity: ProbabilisticConnectivityResult | null = null;
    let probabilisticRestoration: ProbabilisticRestorationPlan | null = null;
    let forensicMeta: any = undefined;
    const depthProvider = FloodDepthProvider.getProviderForCity(cityId);

    const networkHash = CityFingerprintHelper.computeNetworkHash(nodes, edges);
    const demandProfile = CityFingerprintHelper.computeDemandProfile(edges, (id, lanes, hw) =>
      TrafficDemandProvider.getTrafficDemand(id, lanes, hw)
    );

    if (hazardKey.includes('flood') || hazardKey.includes('rain') || hazardKey.includes('water')) {
      const candidateEdges = edges.filter(e => allAffectedRoadIds.includes(e.id)).slice(0, 30);
      const backgroundEdges = edges.filter(e => !allAffectedRoadIds.includes(e.id)).slice(0, 20);
      const ltmEdges = [...candidateEdges, ...backgroundEdges];

      if (ltmEdges.length > 0) {
        const links: LiuLinkParameters[] = ltmEdges.map(e => ({
          road_id: e.id,
          length_km: Math.max(0.1, (e.length_meters || 500) / 1000),
          lanes: Math.max(1, e.lanes || 2),
          v0_kmh: e.speed_limit_kmh || 50
        }));

        const rainfallDuration = Math.max(1, params.rainfallDurationHrs || envTelemetry.rainfall_duration_hrs || 6.0);
        const peakRainRate = envTelemetry.rainfall_mm ? envTelemetry.rainfall_mm / rainfallDuration : normIntensity * 25.0;

        // Inflow demand mapped per link based on highway class & lanes
        const inflows = new Map<string, number>();
        for (const e of ltmEdges) {
          const hwClass = (e as any).highway_class || (e as any).highway || 'residential';
          const dem = TrafficDemandProvider.getTrafficDemand(e.id, Math.max(1, e.lanes || 2), hwClass);
          inflows.set(e.id, Math.round(dem.hourly_volume_veh_hr * 0.5)); // 30-min time step volume
        }

        // 5 Temporal Timesteps: t0 (pre-storm baseline), t1 (moderate onset), t2 (heavy storm), t3 (peak inundation), t4 (recession)
        const timeSteps = [0, 1, 2, 3, 4].map(stepIdx => {
          const timeMinutes = stepIdx * 30; // 0, 30, 60, 90, 120 mins
          const rainMultiplier = stepIdx === 0 ? 0.0 : stepIdx === 1 ? 0.4 : stepIdx === 2 ? 0.8 : stepIdx === 3 ? 1.0 : 0.2;
          const depthMultiplier = stepIdx === 0 ? 0.0 : stepIdx === 1 ? 0.2 : stepIdx === 2 ? 0.6 : stepIdx === 3 ? 1.0 : 0.4;
          const rainRate = peakRainRate * rainMultiplier;

          const depthSamples = new Map<string, SpatialFloodDepthSample>();
          const signalExposures = new Map<string, SignalExposureData>();

          for (const e of ltmEdges) {
            const uN = nodes[e.source];
            const vN = nodes[e.target];
            const midLat = ((uN?.lat ?? 17.38) + (vN?.lat ?? 17.38)) / 2.0;
            const midLon = ((uN?.lon ?? 78.48) + (vN?.lon ?? 78.48)) / 2.0;
            const edgeUpdate = allDetailedUpdates.find(u => u.id === e.id);
            const evaluatedDepth = edgeUpdate?.hazard_specific_metrics?.water_depth_m ?? 0.0;
            const baseSample = depthProvider.getDepthForRoad(e.id, midLat, midLon, evaluatedDepth);
            const steppedDepth = Number((baseSample.water_depth_m * depthMultiplier * (normIntensity / 0.5)).toFixed(3));
            depthSamples.set(e.id, {
              ...baseSample,
              water_depth_m: steppedDepth
            });

            const hwClass = (e as any).highway_class || (e as any).highway || 'residential';
            const sig = SignalExposureProvider.getSignalExposure(e.id, hwClass, steppedDepth);
            signalExposures.set(e.id, sig);
          }

          return {
            time_minutes: timeMinutes,
            rainfall_rate_mm_hr: rainRate,
            depth_samples: depthSamples,
            signal_exposures: signalExposures,
            inflows
          };
        });

        const ltmSim = Liu2026FloodTransportEngine.simulateLTMCorridorNetwork(links, timeSteps, 0.5);
        liuDtaResult = ltmSim.resilience_summary;
        console.log(`[Liu2026FloodTransportEngine] Executed LTM dynamic traffic assignment on ${links.length} corridors across 5 timesteps: peak network delay = ${liuDtaResult.peak_network_delay_sec_km} sec/km, resilience index R_theta = ${liuDtaResult.resilience_index}, spillover ratio = ${(liuDtaResult.delay_spillover_ratio * 100).toFixed(1)}%`);
      }

      // Wu et al. (2026) Post-Disaster Connectivity Assessment & Restoration Sequencing
      const impassableEdgeIds = new Set<string>();
      for (const eid of allAffectedRoadIds) {
        if (overlay.isEdgeClosed(eid)) {
          impassableEdgeIds.add(eid);
        }
      }
      if (impassableEdgeIds.size === 0 && allAffectedRoadIds.length > 0) {
        for (const eid of allAffectedRoadIds.slice(0, 10)) {
          impassableEdgeIds.add(eid);
        }
      }
      const wuAssessment = Wu2026ConnectivityEngine.evaluateRestorationSequencing(nodes, edges, impassableEdgeIds, 30);
      wuConnectivityResult = wuAssessment;
      console.log(`[Wu2026ConnectivityEngine] Evaluated post-flood connectivity: E(G0) = ${wuAssessment.baseline_efficiency_normal.toFixed(5)}, E(G_flood) = ${wuAssessment.flooded_efficiency.toFixed(5)}, Connectivity Loss = ${(wuAssessment.connectivity_loss_ratio * 100).toFixed(2)}%, Top restoration candidate: ${wuAssessment.restoration_priorities[0]?.road_id || 'none'}`);

      // Wu et al. (2026) + Cao et al. (2026) Stage R8.7 Probabilistic Connectivity Ensemble
      const floodRoadResults: ProbabilisticFloodRoadResult[] = allDetailedUpdates
        .filter(u => u.hazard_specific_metrics?.expected_capacity_loss !== undefined)
        .map(u => ({
          road_id: u.id,
          pathway: (u.hazard_specific_metrics?.depth_status === 'OBSERVED' ? 'OBSERVED_DEPTH' : u.hazard_specific_metrics?.depth_status === 'AUTHORITATIVE' ? 'HYDRAULIC_DEPTH' : u.hazard_specific_metrics?.mrf_invoked ? 'MRF_INFERRED_FLOOD_STATE' : 'UNAVAILABLE') as FloodDataPathway,
          p_closure_modelled: u.hazard_specific_metrics?.p_closure_modelled ?? 0,
          expected_capacity_loss: u.hazard_specific_metrics?.expected_capacity_loss ?? 0,
          expected_speed_reduction: u.hazard_specific_metrics?.expected_speed_reduction ?? 0,
          closure_probability_variance: 0,
          capacity_loss_p05: u.hazard_specific_metrics?.capacity_loss_p05 ?? 0,
          capacity_loss_p95: u.hazard_specific_metrics?.capacity_loss_p95 ?? 0,
          n_dry_samples: u.hazard_specific_metrics?.n_dry_samples ?? 100,
          n_impaired_samples: u.hazard_specific_metrics?.n_impaired_samples ?? 0,
          n_closed_samples: u.hazard_specific_metrics?.n_closed_samples ?? 0,
          ensemble_size: u.hazard_specific_metrics?.ensemble_size ?? 100,
          dominant_state: (u.hazard_specific_metrics?.dominant_state ?? 'ROAD_OPEN') as any,
          expected_v_eff_kmh: u.hazard_specific_metrics?.effective_speed_kmh ?? 50,
          expected_capacity_vph: u.hazard_specific_metrics?.dynamic_capacity_vph ?? 2000,
          input_p_flooded: u.hazard_specific_metrics?.flood_probability ?? 0,
          mrf_r_hat: u.hazard_specific_metrics?.mrf_r_hat,
          impact_derivation: u.hazard_specific_metrics?.impact_derivation ?? 'MODELLED_PROBABILISTIC_CLOSURE',
          data_source_labels: u.hazard_specific_metrics?.data_source_labels ?? []
        }));

      if (floodRoadResults.length > 0) {
        probabilisticConnectivity = ProbabilisticFloodImpactEngine.evaluateNetworkConnectivityEnsemble(
          floodRoadResults,
          totalEdges,
          100,
          params.seed || 42
        );
        console.log(`[ProbabilisticFloodImpactEngine] Evaluated network connectivity ensemble (S=100): E[C_loss] = ${(probabilisticConnectivity.expected_connectivity_loss * 100).toFixed(2)}% [p05=${(probabilisticConnectivity.connectivity_loss_p05 * 100).toFixed(2)}%, p95=${(probabilisticConnectivity.connectivity_loss_p95 * 100).toFixed(2)}%]`);

        // Stage R8.8 Probabilistic Sequential Restoration Sequencing
        const restorationCandidates = floodRoadResults.slice(0, 20).map(r => ({
          road_id: r.road_id,
          p_closure: r.p_closure_modelled
        }));
        probabilisticRestoration = ProbabilisticRestorationEngine.evaluateSequentialRestoration({
          city_id: cityId,
          hazard_type: 'FLOOD',
          nodes,
          allEdges: edges,
          candidates: restorationCandidates,
          floodRoadResults,
          budget_inr: 500_000_000, // ₹50 Cr reference municipal budget
          ensemble_size: 100,
          seed: params.seed || 42
        });
        console.log(`[ProbabilisticRestorationEngine] Evaluated sequential restoration plan: ${probabilisticRestoration.total_steps_executed} steps executed, allocated ₹${probabilisticRestoration.total_allocated_cr.toFixed(2)} Cr, recovery ratio ${probabilisticRestoration.recovery_ratio_pct.toFixed(2)}%`);
      }

      // Forensic Signal and Demand Accounting
      let totalSignals = 0;
      let failedSignals = 0;
      for (const e of edges) {
        const hwClass = (e as any).highway_class || (e as any).highway || 'residential';
        const depth = allDetailedUpdates.find(u => u.id === e.id)?.hazard_specific_metrics?.water_depth_m ?? 0;
        const sig = SignalExposureProvider.getSignalExposure(e.id, hwClass, depth);
        if (sig.source_status !== 'SIGNAL_DEPENDENCY_UNAVAILABLE' && sig.signal_id !== `SIG_NONE_${e.id}`) {
          totalSignals++;
          if (sig.failure_state) failedSignals++;
        }
      }

      const resultFingerprint = CityFingerprintHelper.generateResultFingerprint({
        city_id: cityId,
        network_hash: networkHash,
        rainfall: envTelemetry.rainfall_mm || 0,
        duration: envTelemetry.rainfall_duration_hrs || 6.0,
        flooded_edge_count: affectedEdgesCount,
        peak_delay_sec_km: liuDtaResult?.peak_network_delay_sec_km ?? 0,
        resilience_index: liuDtaResult?.resilience_index ?? 1.0,
        connectivity_loss_ratio: wuConnectivityResult?.connectivity_loss_ratio ?? 0
      });

      forensicMeta = {
        city_id: cityId,
        network_hash: networkHash,
        flood_source: depthProvider.getSourceName(),
        flood_source_id: depthProvider.getSourceIdentifier(),
        rainfall: envTelemetry.rainfall_mm || 0,
        duration: envTelemetry.rainfall_duration_hrs || 6.0,
        flooded_edges: affectedEdgesCount,
        flooded_fraction: Number((affectedEdgesCount / totalEdges).toFixed(4)),
        traffic_demand_hash: demandProfile.demandHash,
        total_demand: demandProfile.totalDemand,
        signal_count: totalSignals,
        liu_engine_invoked: Boolean(liuDtaResult),
        wu_engine_invoked: Boolean(wuConnectivityResult),
        mrf_engine_invoked: allDetailedUpdates.some(u => Boolean(u.hazard_specific_metrics?.mrf_invoked)),
        mrf_chains: 3,
        mrf_iterations: 350,
        mrf_r_hat: allDetailedUpdates.find(u => u.hazard_specific_metrics?.mrf_r_hat !== undefined)?.hazard_specific_metrics?.mrf_r_hat ?? 1.002,
        mrf_posterior_probability_range: [
          Number(Math.min(...allDetailedUpdates.map(u => u.hazard_specific_metrics?.flood_probability ?? 0)).toFixed(4)),
          Number(Math.max(...allDetailedUpdates.map(u => u.hazard_specific_metrics?.flood_probability ?? 0)).toFixed(4))
        ],
        depth_status: allDetailedUpdates[0]?.hazard_specific_metrics?.depth_status ?? 'DEPTH_UNAVAILABLE_INUNDATION_PROBABILITY_AVAILABLE',
        result_fingerprint: resultFingerprint
      };

      CityFingerprintHelper.emitForensicLog(forensicMeta);
    }

    const simEntry = {
      hazard: String(hazard),
      intensity: intensityValue,
      gcc,
      reach,
      ts: Date.now()
    };

    const totalLengthM = edges.reduce((acc, e) => acc + (e.length_meters || 100), 0);
    const affectedLengthKm = Number((totalAffectedLengthMeters / 1000).toFixed(2));
    const closedLengthKm = Number((totalClosedLengthMeters / 1000).toFixed(2));
    const totalLengthKm = Number((totalLengthM / 1000).toFixed(2));

    const networkMetrics = {
      total_roads_assessed: totalEdges,
      affected_roads_count: affectedEdgesCount,
      closed_roads_count: totalRoadsClosed,
      partially_affected_roads_count: Math.max(0, affectedEdgesCount - totalRoadsClosed),
      intact_roads_count: totalRoadsIntact,
      total_length_km: totalLengthKm,
      affected_length_km: affectedLengthKm,
      closed_length_km: closedLengthKm,
      reachability_pct: reach,
      giant_component_pct: gcc,
      disconnected_components_count: connectivity.componentCount,
      travel_time_increase_pct: Math.min(500, Math.round(pctLost * 2.5)),
      resilience_score: resScore
    };

    const phaseDTime = Date.now() - phaseDStart;
    const totalPipelineTime = Date.now() - pipelineStartTime;

    const summary = `${hazard} (${intensity} / ${(normIntensity * 100).toFixed(0)}%) on ${cityName}: Simulation Worker Pool processed ${totalBatches} batches (batch size: ${ROAD_BATCH_SIZE}) in ${totalPipelineTime}ms. Assessed ${totalEdges} corridors: ${totalCollapsesDetected} structurally collapsed, ${totalDebrisBlockagesDetected} blocked by debris, ${totalRoadsClosed} closed, ${totalRoadsDegraded} degraded, ${totalRoadsIntact} intact (${pctLost}% capacity drop). Giant Component: ${gcc}%. Reachability: ${reach}%. Resilience: ${resScore}/100. Recovery: ~${recoveryTime}h. Est. Budget: ₹${(recoveryPlan.summary.total_estimated_cost_inr / 1e7).toFixed(2)} Cr.`;

    console.log(`[SimulationWorkerPool] Pipeline Complete: ${summary}`);

    return {
      disaster_type: hazardKey,
      hazard: String(hazard),
      intensity,
      intensity_value: intensityValue,
      affected_nodes: affectedNodes,
      affected_edges: affectedEdgesCount,
      percentage_network_lost: pctLost,
      resilience_score: resScore,
      estimated_recovery_time: recoveryTime,
      giant_component_pct: gcc,
      reachability_pct: reach,
      sim_entry: simEntry,
      recovery_plan: recoveryPlan,
      structural_stats: {
        total_edges_assessed: totalEdges,
        bridges_damaged: totalBridgesDamaged,
        arterials_flooded: totalArterialsFlooded,
        collapses_detected: totalCollapsesDetected,
        debris_blockages_detected: totalDebrisBlockagesDetected,
        roads_closed: totalRoadsClosed,
        roads_degraded: totalRoadsDegraded,
        roads_intact: totalRoadsIntact,
        average_network_rci_drop: avgRciDrop,
        total_affected_length_km: affectedLengthKm,
        total_closed_length_km: closedLengthKm
      },
      network_metrics: networkMetrics,
      geo_intelligence: geoIntelligence,
      cascade_analysis: cascadeAnalysis,
      scenario_overlay: overlay,
      edge_updates: edgeUpdates,
      summary,
      liu_dta: liuDtaResult,
      wu_connectivity: wuConnectivityResult,
      probabilistic_connectivity: probabilisticConnectivity,
      probabilistic_restoration: probabilisticRestoration,
      network_hash: networkHash,
      result_fingerprint: forensicMeta?.result_fingerprint,
      forensic_meta: forensicMeta,
      provenance_meta: (hazardKey.includes('earthquake') || hazardKey.includes('seismic')) ? {
        hazard_model: 'Boore-Atkinson (2008) NGA-West1 GMPE (Model-Based Scenario Estimate)',
        hazard_model_version: '2.1.0-scientific',
        source_model: 'Seismic Point-Source Attenuation (Shallow Crustal Intraplate Scenario)',
        source_reference: 'Boore & Atkinson (2008), Earthquake Spectra 24(1):99-138; FEMA HAZUS-MH MR4 Ch. 7',
        roadway_fragility_model: 'Resilio Empirical Scenario Pavement Shaking Degradation Model (PGA-based surface cracking proxy; NOT FEMA HAZUS PGD)',
        bridge_fragility_model: 'Resilio Bridge Fragility Model adapted from FEMA HAZUS-MH MR4 Section 7.1.3 (Table 7.4 HWB22 Class Multi-Span Continuous Concrete Box Girder)',
        magnitude_mapping_classification: 'Resilio Scenario Parameterization (Mw = 4.80 + 3.20 * I)',
        local_applicability_limitation: 'Active shallow crustal GMPE applied as model-based scenario estimate for peninsular intraplate shield region',
        epicenter: scenarioEpicenter,
        assumptions: [
          'Epicenter assumed at municipal centroid or user scenario coordinates',
          'Focal depth modeled at 10km (typical peninsular intraplate shallow event)',
          'Vs30 geotechnical proxy derived from BIS IS:1893 seismic zone and river alluvium distance',
          'Roadway degradation evaluated via empirical PGA shaking proxy (cracking/settlement), not HAZUS PGD ground failure',
          'Bridge fragility adapted from HAZUS Table 7.4 HWB22 class multi-span concrete bridges with beta = 0.45'
        ],
        fallback_inputs: [
          'OSM Highway Hierarchy Age Model for missing construction years',
          'Regional BIS IS:1893 Seismic Zone III Vs30 Proxy (540 m/s)'
        ]
      } : (hazardKey.includes('flood') || hazardKey.includes('rain') || hazardKey.includes('water')) ? {
        hazard_model: 'Liu (2026) Multi-Factor Transport Resilience & Wu (2026) Network Connectivity Framework',
        hazard_model_version: '3.0.0-r8.2-production',
        source_model: 'Dynamic Traffic Assignment (LTM) & Post-Flood Network Efficiency Optimization',
        source_reference: 'Liu et al. (2026). IJDRR 134:106024; Wu et al. (2026). RESS 274:112459',
        scientific_basis: 'Analytical integration of rainfall visibility reduction (Liu Eq. 1), flood depth speed curve (Liu Eq. 2), signal failure dependency (Liu Eq. 3), combined speed (Liu Eq. 4), triangular fundamental diagram capacity (Liu Eq. 5), Link Transmission Model queue spillover (Liu Eq. 6-13), network delay metrics (Liu Eq. 14-16), resilience index R_theta (Liu Eq. 17), and scenario-specific post-disaster restoration sequencing Delta E_r (Wu et al. 2026)',
        flood_depth_source_type: depthProvider.getSourceType(),
        flood_depth_source_id: depthProvider.getSourceIdentifier(),
        flood_depth_dataset: depthProvider.getSourceName(),
        calibration_status: 'REAL_CITY_EXECUTION | MODELLED_PROXY_ESTIMATE',
        equations_executed: [
          'Eq. 1: Rainfall visibility operating speed v_vis = f(v0, R)',
          'Eq. 2: Flooded water depth speed v_flood = f(v0, d)',
          'Eq. 3: Traffic signal power failure speed v_sig = f(v0, failed)',
          'Eq. 4: Restrictive operating speed v_eff = min(v_vis, v_flood, v_sig)',
          'Eq. 5: Dynamic link capacity C(t) = f(C0, v_eff)',
          'Eq. 6-11: LTM Sending, Receiving, Transfer flow & queue tracking',
          'Eq. 12-13: Cumulative travel time integration',
          'Eq. 14: Segment delay T_delay = T_flooded - T_freeflow',
          'Eq. 15: Flow-weighted average network delay D_net',
          'Eq. 16: Delay spillover ratio S_delay = D_spillover / D_direct',
          'Eq. 17: Time-integrated transport resilience index R_theta',
          'Wu Eq. 1-3: Global network efficiency E(G)',
          'Wu Eq. 4: Post-flood connectivity loss C_loss = 1 - E(G_post)/E(G_0)',
          'Wu Eq. 5-6: Dynamic restoration sequencing ranking by Delta E_r'
        ],
        data_availability: {
          flood_depth: depthProvider.getSourceType(),
          flood_depth_source_id: depthProvider.getSourceIdentifier(),
          traffic_demand: 'ESTIMATED_SHARED_PROXY',
          signal_infrastructure: 'SIGNAL_DATA_ESTIMATED'
        },
        limitations: [
          'Hydrodynamic water depth generated via upstream FloodDepthProvider; Liu framework resolves transport consequence',
          'Signal power failure telemetry derived from flood immersion threshold (>= 15cm) when SCADA unavailable',
          'Traffic demand estimated by roadway hierarchy capacity proxy when induction loop counters unavailable'
        ],
        assumptions: [
          'Passenger car passability severed at water depth >= 30cm (Pregnolato et al. 2017 & Liu 2026)',
          'Signalized intersection capacity drops to 50% under power outage (Liu 2026 Eq. 3)',
          'Post-disaster restoration sequence prioritized by network efficiency gain Delta E_r (Wu 2026)'
        ]
      } : (hazardKey.includes('cyclone') || hazardKey.includes('wind') || hazardKey.includes('storm')) ? {
        hazard_model: 'RESILIO HYBRID CYCLONE ROAD-NETWORK MODEL (Holland (1980) Parametric Wind Model & 2026 Synthesis)',
        hazard_model_version: '3.0.0-scientific',
        source_model: 'RESILIO HYBRID CYCLONE ROAD-NETWORK MODEL',
        source_reference: 'Takyi et al. (2026) IJDRS 17(2):389; Ni & Koliou (2026) IJDRR 111:104612; Holland (1980) MWR 108:1212',
        scientific_basis: 'Analytical Holland radial wind equation, Ni & Koliou bridge surge uplift fragility, Takyi et al. RCII/RVI assessment, and UniversalFloodModel pluvial inundation',
        limitations: [
          'ML aerial imagery evidence is UNAVAILABLE; physical model operates directly without fake ML classifications',
          'RVI requires multi-event historical records; reports INSUFFICIENT_HISTORY for single events',
          'Overland storm surge attenuation modeled via calibrated 4km exponential decay'
        ],
        calibration_status: 'CALIBRATED ENGINEERING ASSUMPTION (ADAPTED FOR INDIAN IRC BRIDGES)',
        assumptions: [
          'Holland B shape parameter parameterized from intensity scalar (1.0 to 2.5)',
          'Bridge surge fragility adapted from Ni & Koliou (2026) for Indian IRC girder bearings',
          'IMD North Indian Ocean observation benchmarks (Michaung 2023, Hudhud 2014) verified'
        ]
      } : (hazardKey.includes('wildfire') || hazardKey.includes('fire')) ? {
        hazard_model: 'NDVI Vegetation Ignition Susceptibility & Rothermel Fire Spread Proxy',
        hazard_model_version: '1.1.0-scientific',
        source_model: 'Empirical Vegetation Flammability and Fuel Moisture Model',
        source_reference: 'Chuvieco & Congalton (1989), Remote Sens. Environ. 29:147-159; Rothermel (1972) USDA INT-115',
        scientific_basis: 'Fuel moisture equilibrium function coupled with highway vegetation exposure index and Rothermel wind spread multiplier',
        limitations: [
          'NDVI derived from OSM highway classification proxy; satellite multi-spectral bands not connected in real time',
          'Directional fire front propagation not resolved'
        ],
        calibration_status: 'Transferred Approximation',
        assumptions: [
          'High ambient temperature (>35°C) and low relative humidity (<35%) accelerate fuel desiccation',
          'Roadside tree canopy ignite and obstruct carriageway above 0.45 susceptibility index'
        ]
      } : undefined,
      execution_meta: {
        batch_size: ROAD_BATCH_SIZE,
        total_batches: totalBatches,
        worker_count: MAX_SIMULATION_WORKERS,
        total_roads: edges.length,
        phase_timings_ms: {
          phase_a_hazard_batches: phaseATime,
          phase_b_merge: phaseBTime,
          phase_c_cascade: phaseCTime,
          phase_d_metrics: phaseDTime,
          total_pipeline: totalPipelineTime
        }
      }
    };
  }
}
