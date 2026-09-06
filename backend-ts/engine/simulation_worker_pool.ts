import { GraphNode, GraphEdge, EnvironmentalTelemetry } from './types.js';
import { DisasterPhysicsEngine } from './disaster_physics.js';
import { GraphAnalyticsEngine } from './graph_algorithms.js';
import { CascadeSimulationEngine, CascadeAnalysis } from './cascade_engine.js';
import { RecoveryRecommendationEngine } from './recovery_engine.js';
import { GeographicIntelligenceEngine, GeographicProfile } from './geographic_intelligence.js';
import { MUNICIPAL_BOUNDARIES } from './municipal_boundaries.js';
import { CITY_OSM_CONFIG } from './osm_loader.js';
import { EarthquakeModel } from './models/earthquake_model.js';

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
    roadsDegraded: number;
    roadsIntact: number;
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
    roads_degraded: number;
    roads_intact: number;
    average_network_rci_drop: number;
  };
  geo_intelligence: any;
  cascade_analysis: CascadeAnalysis;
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
  }>;
  summary: string;
  provenance_meta?: any;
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
    targetSet: Set<string> | null,
    context?: {
      epicenter?: { lat: number; lon: number; depth_km?: number; source_assumption: string };
      seismicZone?: 'II' | 'III' | 'IV' | 'V';
    }
  ): Promise<BatchProcessingResult> {
    const pgaGroundMotion = Math.round((normIntensity * 0.65 + 0.05) * 100) / 100;
    const affectedRoadIds: string[] = [];
    const simulatedEdges: GraphEdge[] = [];
    const updates: SimulatedEdgeUpdate[] = [];

    const stats = {
      bridgesDamaged: 0,
      arterialsFlooded: 0,
      collapsesDetected: 0,
      roadsDegraded: 0,
      roadsIntact: 0,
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
        stats.roadsIntact++;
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
      let newRci = edge.rci || 85;
      let newFailProb = edge.failure_probability || 0.04;
      let pgaVal: number | undefined = undefined;
      let epiDistKm: number | undefined = undefined;
      let ageProv: 'OBSERVED' | 'ESTIMATED_BY_HIERARCHY' | 'MISSING' | undefined = undefined;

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
      // 2. Seismic Hazards (Earthquake, Ground Motion) — Boore-Atkinson 2008 GMPE + HAZUS MR4
      else if (hazardKey.includes('earthquake') || hazardKey.includes('seismic')) {
        const seismicEval = EarthquakeModel.evaluateRoadSegment({
          edge,
          uNode: u,
          vNode: v,
          epicenter: context?.epicenter || {
            lat: latU,
            lon: lonU,
            depth_km: 10.0,
            source_assumption: 'ROAD_LOCAL_EPICENTER_FALLBACK'
          },
          normIntensity,
          seismicZone: context?.seismicZone || 'III',
          riverDistanceMeters: riverCheck.minDistanceMeters
        });

        hazardTriggered = seismicEval.is_affected;
        damageState = seismicEval.damage_state;
        damageType = seismicEval.damage_type;
        currentSpeed = seismicEval.current_speed_kmh;
        newFailProb = seismicEval.failure_probability;
        newRci = Math.max(5, (edge.rci || 85) - seismicEval.rci_drop);
        pgaVal = seismicEval.pga_g;
        epiDistKm = seismicEval.epicentral_distance_km;
        ageProv = seismicEval.age_provenance;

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

      // Fallback RCI and failure probability calculations for non-seismic hazards
      if (!hazardKey.includes('earthquake') && !hazardKey.includes('seismic')) {
        if (hazardTriggered) {
          affectedRoadIds.push(edge.id);
          const rciDrop = Math.round(newRci * (0.35 + 0.4 * normIntensity));
          newRci = Math.max(5, newRci - rciDrop);
          newFailProb = Math.min(0.99, Number((0.45 + normIntensity * 0.54).toFixed(2)));
          stats.totalRciDrop += rciDrop;
          if (damageState === 'subsided' || damageState === 'flooded' || damageState === 'obstructed') {
            stats.roadsDegraded++;
          }
        } else {
          newFailProb = Math.min(0.08, newFailProb);
          newRci = Math.max(82, newRci);
          stats.roadsIntact++;
        }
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
        is_affected: hazardTriggered,
        pga_g: pgaVal,
        epicentral_distance_km: epiDistKm,
        age_provenance: ageProv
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
  }): Promise<SimulationPipelineResult> {
    const pipelineStartTime = Date.now();
    const { cityId, cityName, hazard, intensity, intensityValue, nodes, edges, targetRoadIds, scenarioEpicenter: customEpicenter } = params;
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
          roads_degraded: 0,
          roads_intact: edges.length,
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
            targetSet,
            {
              epicenter: scenarioEpicenter,
              seismicZone
            }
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
    const edgeUpdates: Array<{
      id: string;
      failure_probability: number;
      damage_type: string;
      rci: number;
      damage_state: string;
      is_affected?: boolean | undefined;
      pga_g?: number | undefined;
      epicentral_distance_km?: number | undefined;
      age_provenance?: string | undefined;
    }> = [];
    const allAffectedRoadIds: string[] = [];

    let totalBridgesDamaged = 0;
    let totalArterialsFlooded = 0;
    let totalCollapsesDetected = 0;
    let totalRoadsDegraded = 0;
    let totalRoadsIntact = 0;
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
          damage_state: upd.damage_state,
          is_affected: upd.is_affected,
          pga_g: upd.pga_g,
          epicentral_distance_km: upd.epicentral_distance_km,
          age_provenance: upd.age_provenance
        });
      }
      allAffectedRoadIds.push(...res.affectedRoadIds);
      totalBridgesDamaged += res.batchStats.bridgesDamaged;
      totalArterialsFlooded += res.batchStats.arterialsFlooded;
      totalCollapsesDetected += res.batchStats.collapsesDetected;
      totalRoadsDegraded += res.batchStats.roadsDegraded;
      totalRoadsIntact += res.batchStats.roadsIntact;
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

    const summary = `${hazard} (${intensity} / ${(normIntensity * 100).toFixed(0)}%) on ${cityName}: Simulation Worker Pool processed ${totalBatches} batches (batch size: ${ROAD_BATCH_SIZE}) in ${totalPipelineTime}ms. Assessed ${totalEdges} corridors: ${totalCollapsesDetected} structurally collapsed, ${totalRoadsDegraded} degraded, ${totalRoadsIntact} intact (${pctLost}% capacity drop). Giant Component: ${gcc}%. Resilience: ${resScore}/100. Recovery: ~${recoveryTime}h. Est. Budget: ₹${(recoveryPlan.summary.total_estimated_cost_inr / 1e7).toFixed(2)} Cr.`;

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
        roads_degraded: totalRoadsDegraded,
        roads_intact: totalRoadsIntact,
        average_network_rci_drop: avgRciDrop
      },
      geo_intelligence: geoIntelligence,
      cascade_analysis: cascadeAnalysis,
      edge_updates: edgeUpdates,
      summary,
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
