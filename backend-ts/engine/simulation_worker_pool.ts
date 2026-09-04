import { GraphNode, GraphEdge, EnvironmentalTelemetry } from './types.js';
import { DisasterPhysicsEngine } from './disaster_physics.js';
import { GraphAnalyticsEngine } from './graph_algorithms.js';
import { CascadeSimulationEngine, CascadeAnalysis } from './cascade_engine.js';
import { RecoveryRecommendationEngine } from './recovery_engine.js';
import { GeographicIntelligenceEngine, GeographicProfile } from './geographic_intelligence.js';
import { MUNICIPAL_BOUNDARIES } from './municipal_boundaries.js';
import { CITY_OSM_CONFIG } from './osm_loader.js';

export const ROAD_BATCH_SIZE = 10;
export const MAX_SIMULATION_WORKERS = Math.max(2, Math.min(16, Number(process.env.MAX_SIMULATION_WORKERS) || 6));

export interface SimulatedEdgeUpdate {
  id: string;
  failure_probability: number;
  damage_type: string;
  damage_state: 'none' | 'flooded' | 'subsided' | 'collapsed' | 'obstructed';
  rci: number;
  current_speed_kmh?: number;
  is_affected: boolean;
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
    totalRciDrop: number;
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
    average_network_rci_drop: number;
  };
  geo_intelligence: any;
  cascade_analysis: CascadeAnalysis;
  edge_updates: Array<{ id: string; failure_probability: number; damage_type: string; rci: number; damage_state: string }>;
  summary: string;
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
    targetSet: Set<string> | null
  ): Promise<BatchProcessingResult> {
    const pgaGroundMotion = Math.round((normIntensity * 0.65 + 0.05) * 100) / 100;
    const affectedRoadIds: string[] = [];
    const simulatedEdges: GraphEdge[] = [];
    const updates: SimulatedEdgeUpdate[] = [];

    const stats = {
      bridgesDamaged: 0,
      arterialsFlooded: 0,
      collapsesDetected: 0,
      totalRciDrop: 0
    };

    for (const edge of batchEdges) {
      // If target roads specified and edge not in target set, keep pristine
      if (targetSet && !targetSet.has(edge.id) && !(edge.road_name && targetSet.has(edge.road_name))) {
        simulatedEdges.push({ ...edge });
        updates.push({
          id: edge.id,
          failure_probability: edge.failure_probability || 0.04,
          damage_type: 'none',
          damage_state: 'none',
          rci: edge.rci || 85,
          current_speed_kmh: edge.speed_limit_kmh,
          is_affected: false
        });
        continue;
      }

      const u = nodes[edge.source];
      const v = nodes[edge.target];
      const latU = u?.lat || 28.6139;
      const lonU = u?.lon || 77.2090;
      const elevationU = u?.elevation_m !== undefined ? u.elevation_m : 210;
      const elevationV = v?.elevation_m !== undefined ? v.elevation_m : 210;
      const meanElevation = (elevationU + elevationV) / 2.0;

      const riverCheck = DisasterPhysicsEngine.calculateRiverProximityMeters(latU, lonU);
      const isBridge = Boolean(edge.is_bridge || edge.type === 'bridge_deck' || edge.type === 'flyover');

      let hazardTriggered = false;
      let damageState: 'none' | 'flooded' | 'subsided' | 'collapsed' | 'obstructed' = 'none';
      let damageType = 'none';
      let currentSpeed = edge.speed_limit_kmh || 50;

      // 1. Hydrological Hazards (Flood, Cyclone, Storm Rain)
      if (hazardKey.includes('flood') || hazardKey.includes('rain') || hazardKey.includes('water')) {
        const riverBonus = riverCheck.minDistanceMeters < 3500 ? (1.0 - (riverCheck.minDistanceMeters / 3500)) * 0.35 : 0.0;
        const terrainDepressionIndex = Math.max(0.0, Math.min(1.0, (300 - meanElevation) / 180));
        const vulnerabilityScore = normIntensity * 0.70 + riverBonus * 0.20 + terrainDepressionIndex * 0.15 - (edge.lanes >= 4 ? 0.08 : 0.0);

        if (vulnerabilityScore >= 0.42 + (1.0 - normIntensity) * 0.35 && !isBridge) {
          hazardTriggered = true;
          damageState = 'flooded';
          damageType = 'water_intrusion';
          stats.arterialsFlooded++;
          currentSpeed = Math.max(5, Math.round((edge.speed_limit_kmh || 50) * 0.2));
        }
      }
      // 2. Seismic Hazards (Earthquake, Ground Motion)
      else if (hazardKey.includes('earthquake') || hazardKey.includes('seismic')) {
        const roadAgeYears = Math.max(1, 2026 - (edge.construction_year || 2012));
        const fatigueDegradation = Math.min(0.25, roadAgeYears * 0.01);
        const bridgeAmplification = isBridge ? 0.25 : 0.0;
        const vulnerabilityScore = normIntensity * 0.70 + fatigueDegradation * 0.20 + bridgeAmplification + (pgaGroundMotion * 0.1);

        if (vulnerabilityScore >= 0.40 + (1.0 - normIntensity) * 0.35) {
          hazardTriggered = true;
          damageState = isBridge ? 'collapsed' : 'subsided';
          damageType = isBridge ? 'structural_collapse' : 'cracking';
          if (isBridge) stats.bridgesDamaged++;
          if (damageState === 'collapsed') stats.collapsesDetected++;
          currentSpeed = 5;
        }
      }
      // 3. Cyclone / High Winds
      else if (hazardKey.includes('cyclone') || hazardKey.includes('wind') || hazardKey.includes('storm')) {
        const windVulnerability = normIntensity * 0.8 + (isBridge ? 0.2 : 0.0);
        if (windVulnerability >= 0.50 + (1.0 - normIntensity) * 0.3) {
          hazardTriggered = true;
          damageState = isBridge ? 'collapsed' : 'obstructed';
          damageType = 'wind_shear';
          if (isBridge) stats.bridgesDamaged++;
          currentSpeed = 10;
        }
      }
      // 4. Landslide / Slope Hazards
      else if (hazardKey.includes('landslide')) {
        const slopePct = Math.abs(elevationU - elevationV) / Math.max(15, edge.length_meters || 100) * 100;
        const vulnerabilityScore = normIntensity * 0.75 + (slopePct / 30.0) * 0.25;
        if (vulnerabilityScore >= 0.45 + (1.0 - normIntensity) * 0.35) {
          hazardTriggered = true;
          damageState = 'obstructed';
          damageType = 'debris_flow';
          currentSpeed = 5;
        }
      }
      // 5. Heatwave / Wildfire
      else {
        const vulnerabilityScore = normIntensity * 0.75;
        if (vulnerabilityScore >= 0.48 + (1.0 - normIntensity) * 0.3) {
          hazardTriggered = true;
          damageState = 'obstructed';
          damageType = 'thermal_rutting';
          currentSpeed = 15;
        }
      }

      let newRci = edge.rci || 85;
      let newFailProb = edge.failure_probability || 0.04;

      if (hazardTriggered) {
        affectedRoadIds.push(edge.id);
        const rciDrop = Math.round(newRci * (0.35 + 0.4 * normIntensity));
        newRci = Math.max(5, newRci - rciDrop);
        newFailProb = Math.min(0.99, Number((0.45 + normIntensity * 0.54).toFixed(2)));
        stats.totalRciDrop += rciDrop;
      } else {
        newFailProb = Math.min(0.08, newFailProb);
        newRci = Math.max(82, newRci);
      }

      const simulatedEdge: GraphEdge = {
        ...edge,
        rci: newRci,
        failure_probability: newFailProb,
        damage_state: damageState,
        current_speed_kmh: currentSpeed,
      };
      simulatedEdges.push(simulatedEdge);

      updates.push({
        id: edge.id,
        failure_probability: newFailProb,
        damage_type: damageType,
        damage_state: damageState,
        rci: newRci,
        current_speed_kmh: currentSpeed,
        is_affected: hazardTriggered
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
  }): Promise<SimulationPipelineResult> {
    const pipelineStartTime = Date.now();
    const { cityId, cityName, hazard, intensity, intensityValue, nodes, edges, targetRoadIds } = params;
    const hazardKey = String(hazard).toLowerCase().replace(/\s+/g, '');
    const normIntensity = intensityValue > 1.0 ? intensityValue / 10.0 : intensityValue;

    const envTelemetry: EnvironmentalTelemetry = params.telemetry || {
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

    // Evaluate hazard applicability first
    const geoIntelligence = DisasterPhysicsEngine.assessHazardApplicability(cityId, hazardKey);
    if (!geoIntelligence.applicable) {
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
          average_network_rci_drop: 0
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

    const targetSet = Array.isArray(targetRoadIds) && targetRoadIds.length > 0 ? new Set(targetRoadIds) : null;

    // ──────────────────────────────────────────────────────────────────────────
    // PHASE A: Partition Roads into Batches of EXACTLY 10 & Process in Worker Pool
    // ──────────────────────────────────────────────────────────────────────────
    const phaseAStart = Date.now();
    const batches = SimulationWorkerPool.partitionRoads(edges);
    const totalBatches = batches.length;
    const batchResults: BatchProcessingResult[] = new Array(totalBatches);

    console.log(`[SimulationWorkerPool] Starting Phase A: Partitioned ${edges.length} roads into ${totalBatches} batches (batch size: ${ROAD_BATCH_SIZE}). Concurrency: ${MAX_SIMULATION_WORKERS} workers.`);

    // Work queue with concurrency limit MAX_SIMULATION_WORKERS
    let nextBatchIdx = 0;
    const workerPromises: Promise<void>[] = [];

    for (let workerId = 0; workerId < Math.min(MAX_SIMULATION_WORKERS, totalBatches); workerId++) {
      workerPromises.push((async () => {
        while (nextBatchIdx < totalBatches) {
          const currentIdx = nextBatchIdx++;
          const batchEdges = batches[currentIdx]!;
          const res = await SimulationWorkerPool.processBatchPhaseA(
            currentIdx,
            batchEdges,
            nodes,
            hazardKey,
            normIntensity,
            envTelemetry,
            targetSet
          );
          batchResults[currentIdx] = res;
        }
      })());
    }

    await Promise.all(workerPromises);
    const phaseATime = Date.now() - phaseAStart;
    console.log(`[SimulationWorkerPool] Phase A complete in ${phaseATime}ms across ${totalBatches} batches.`);

    // ──────────────────────────────────────────────────────────────────────────
    // PHASE B: Deterministic Result Merge (Preserve Original Road Order)
    // ──────────────────────────────────────────────────────────────────────────
    const phaseBStart = Date.now();
    const simulatedEdges: GraphEdge[] = [];
    const edgeUpdates: Array<{ id: string; failure_probability: number; damage_type: string; rci: number; damage_state: string }> = [];
    const allAffectedRoadIds: string[] = [];

    let totalBridgesDamaged = 0;
    let totalArterialsFlooded = 0;
    let totalCollapsesDetected = 0;
    let sumRciDrop = 0;

    for (let i = 0; i < totalBatches; i++) {
      const res = batchResults[i]!;
      simulatedEdges.push(...res.simulatedEdges);
      for (const upd of res.updates) {
        edgeUpdates.push({
          id: upd.id,
          failure_probability: upd.failure_probability,
          damage_type: upd.damage_type,
          rci: upd.rci,
          damage_state: upd.damage_state
        });
      }
      allAffectedRoadIds.push(...res.affectedRoadIds);
      totalBridgesDamaged += res.batchStats.bridgesDamaged;
      totalArterialsFlooded += res.batchStats.arterialsFlooded;
      totalCollapsesDetected += res.batchStats.collapsesDetected;
      sumRciDrop += res.batchStats.totalRciDrop;
    }

    const affectedEdgesCount = allAffectedRoadIds.length;
    const avgRciDrop = affectedEdgesCount > 0 ? Math.round(sumRciDrop / affectedEdgesCount) : 0;
    const phaseBTime = Date.now() - phaseBStart;

    // ──────────────────────────────────────────────────────────────────────────
    // PHASE C: Graph-Level Cascade & Connectivity Analysis
    // ──────────────────────────────────────────────────────────────────────────
    const phaseCStart = Date.now();
    const connectivity = GraphAnalyticsEngine.analyzeConnectivity(nodes, simulatedEdges);

    const totalNodes = Math.max(1, Object.keys(nodes).length);
    const totalEdges = Math.max(1, edges.length);
    const pctLost = Math.round(((affectedEdgesCount / totalEdges) * 100) * 10) / 10;
    const affectedNodes = Math.round(totalNodes * (affectedEdgesCount / totalEdges) * 0.85);

    const gcc = Math.max(5, Math.min(100, Math.round(100 - connectivity.fragmentationRatio)));
    const reach = Math.max(5, Math.min(100, Math.round(100 - pctLost * 1.4)));

    // Multi-tier cascade analysis
    let cityGeoProfile: GeographicProfile | null = null;
    const muni = (MUNICIPAL_BOUNDARIES as any)[cityId] || (CITY_OSM_CONFIG as any)[cityId];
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
    const recoveryPlan = RecoveryRecommendationEngine.generateRecoveryPlan(nodes, simulatedEdges, allAffectedRoadIds);
    const recoveryTime = Math.round(recoveryPlan.summary.estimated_completion_days * 24);

    const simEntry = {
      hazard: String(hazard),
      intensity: intensityValue,
      gcc,
      reach,
      ts: Date.now()
    };

    const phaseDTime = Date.now() - phaseDStart;
    const totalPipelineTime = Date.now() - pipelineStartTime;

    const summary = `${hazard} (${intensity} / ${(normIntensity * 100).toFixed(0)}%) on ${cityName}: Simulation Worker Pool processed ${totalBatches} batches (batch size: ${ROAD_BATCH_SIZE}) in ${totalPipelineTime}ms. Impacted ${affectedEdgesCount}/${totalEdges} corridors (${pctLost}% capacity drop). Giant Component: ${gcc}%. Resilience: ${resScore}/100. Recovery: ~${recoveryTime}h. Est. Budget: ₹${(recoveryPlan.summary.total_estimated_cost_inr / 1e7).toFixed(2)} Cr.`;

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
        average_network_rci_drop: avgRciDrop
      },
      geo_intelligence: geoIntelligence,
      cascade_analysis: cascadeAnalysis,
      edge_updates: edgeUpdates,
      summary,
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
