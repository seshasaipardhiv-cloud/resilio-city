import { GraphNode, GraphEdge, EnvironmentalTelemetry } from './types.js';
import { DisasterPhysicsEngine } from './disaster_physics.js';
import { GraphAnalyticsEngine } from './graph_algorithms.js';
import { CascadeSimulationEngine, CascadeAnalysis } from './cascade_engine.js';
import { RecoveryRecommendationEngine } from './recovery_engine.js';
import { GeographicIntelligenceEngine, GeographicProfile } from './geographic_intelligence.js';
import { MUNICIPAL_BOUNDARIES } from './municipal_boundaries.js';
import { CITY_OSM_CONFIG } from './osm_loader.js';
import { CitySnapshotService, PreparedCitySnapshot } from './city_snapshot_service.js';

export const ROAD_BATCH_SIZE = 10;
export const MAX_SIMULATION_WORKERS = Math.max(2, Math.min(16, Number(process.env.MAX_SIMULATION_WORKERS) || 8));
export const MAX_BATCH_RETRIES = 3;

export type ParentJobStatus = 'QUEUED' | 'PROCESSING' | 'AGGREGATING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
export type ChildTaskStatus = 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'RETRYING' | 'FAILED' | 'CANCELLED';

export interface ChildSimulationTask {
  task_id: string;
  job_id: string;
  batch_index: number;
  road_ids: string[];
  status: ChildTaskStatus;
  retry_count: number;
  error?: string;
  start_time?: number;
  completion_time?: number;
}

export interface SimulationJob {
  job_id: string;
  city_id: string;
  city_name: string;
  city_snapshot_version: string;
  model_version: string;
  hazard: string;
  intensity: 'low' | 'medium' | 'high';
  intensity_value: number;
  simulation_seed: number;
  status: ParentJobStatus;
  total_batches: number;
  completed_batches: number;
  failed_batches: number;
  retry_count: number;
  active_workers: number;
  start_time: number;
  completion_time?: number;
  tasks: ChildSimulationTask[];
  result?: any;
  error?: string;
}

export interface BatchProcessingResult {
  batchIndex: number;
  simulatedEdges: GraphEdge[];
  updates: Array<{
    id: string;
    failure_probability: number;
    damage_type: string;
    damage_state: 'none' | 'flooded' | 'subsided' | 'collapsed' | 'obstructed';
    rci: number;
    current_speed_kmh?: number;
    is_affected: boolean;
  }>;
  affectedRoadIds: string[];
  batchStats: {
    bridgesDamaged: number;
    arterialsFlooded: number;
    collapsesDetected: number;
    totalRciDrop: number;
  };
}

export class SimulationJobManager {
  private static jobs: Map<string, SimulationJob> = new Map();
  private static jobCounter = 1;

  public static getJob(jobId: string): SimulationJob | undefined {
    return SimulationJobManager.jobs.get(jobId);
  }

  public static getAllJobs(): SimulationJob[] {
    return Array.from(SimulationJobManager.jobs.values());
  }

  public static cancelJobsForCity(cityId: string): number {
    let cancelled = 0;
    const resolved = CitySnapshotService.resolveCityId(cityId);
    for (const job of SimulationJobManager.jobs.values()) {
      if ((job.city_id === cityId || job.city_id === resolved) && (job.status === 'QUEUED' || job.status === 'PROCESSING' || job.status === 'AGGREGATING')) {
        job.status = 'CANCELLED';
        job.completion_time = Date.now();
        job.error = `Simulation cancelled on city switch away from '${cityId}'`;
        for (const task of job.tasks) {
          if (task.status === 'QUEUED' || task.status === 'PROCESSING' || task.status === 'RETRYING') {
            task.status = 'CANCELLED';
          }
        }
        cancelled++;
      }
    }
    if (cancelled > 0) {
      console.log(`[SimulationJobManager] Cancelled ${cancelled} running/queued simulation job(s) for city '${cityId}'.`);
    }
    return cancelled;
  }

  public static cancelAllJobs(): number {
    let cancelled = 0;
    for (const job of SimulationJobManager.jobs.values()) {
      if (job.status === 'QUEUED' || job.status === 'PROCESSING' || job.status === 'AGGREGATING') {
        job.status = 'CANCELLED';
        job.completion_time = Date.now();
        job.error = `Simulation cancelled during reset.`;
        for (const task of job.tasks) {
          if (task.status === 'QUEUED' || task.status === 'PROCESSING' || task.status === 'RETRYING') {
            task.status = 'CANCELLED';
          }
        }
        cancelled++;
      }
    }
    return cancelled;
  }

  /**
   * Partitions edges into 10-road batches.
   * Baseline road objects are never mutated.
   */
  public static partitionEdges(edges: GraphEdge[]): GraphEdge[][] {
    const batches: GraphEdge[][] = [];
    for (let i = 0; i < edges.length; i += ROAD_BATCH_SIZE) {
      batches.push(edges.slice(i, i + ROAD_BATCH_SIZE));
    }
    return batches;
  }

  /**
   * Evaluates hazard physics for a single 10-road batch.
   * Clones each edge so baseline snapshot remains strictly immutable.
   */
  public static processBatchPhaseA(
    batchIndex: number,
    batchEdges: GraphEdge[],
    nodes: Record<string, GraphNode>,
    hazardKey: string,
    normIntensity: number,
    envTelemetry: EnvironmentalTelemetry,
    targetSet: Set<string> | null
  ): BatchProcessingResult {
    const pgaGroundMotion = Math.round((normIntensity * 0.65 + 0.05) * 100) / 100;
    const affectedRoadIds: string[] = [];
    const simulatedEdges: GraphEdge[] = [];
    const updates: BatchProcessingResult['updates'] = [];

    const stats = {
      bridgesDamaged: 0,
      arterialsFlooded: 0,
      collapsesDetected: 0,
      totalRciDrop: 0
    };

    for (const edge of batchEdges) {
      const edgeId = edge.id;
      const roadName = edge.road_name || (edge as any).name || '';

      if (targetSet && !targetSet.has(edgeId) && !targetSet.has(roadName)) {
        simulatedEdges.push({ ...edge });
        updates.push({
          id: edgeId,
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
      const latU = u?.lat ?? (edge.polyline?.[0]?.[1] ?? 0);
      const lonU = u?.lon ?? (edge.polyline?.[0]?.[0] ?? 0);
      const elevationU = u?.elevation_m !== undefined ? u.elevation_m : 210;
      const elevationV = v?.elevation_m !== undefined ? v.elevation_m : 210;
      const meanElevation = (elevationU + elevationV) / 2.0;

      const riverCheck = DisasterPhysicsEngine.calculateRiverProximityMeters(latU, lonU);
      const isBridge = Boolean(edge.is_bridge || edge.type === 'bridge_deck' || edge.type === 'flyover');

      let hazardTriggered = false;
      let damageState: 'none' | 'flooded' | 'subsided' | 'collapsed' | 'obstructed' = 'none';
      let damageType = 'none';
      let currentSpeed = edge.speed_limit_kmh || 50;

      // 1. Hydrological Hazards (Flood, Rain, Water)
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
      // 4. Landslide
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
   * Creates an asynchronous simulation parent job and enqueues 10-road child tasks.
   * Returns immediately with { job_id, status: 'QUEUED' }.
   */
  public static async createAndEnqueueJob(params: {
    cityId: string;
    hazard: string;
    intensity: 'low' | 'medium' | 'high';
    intensityValue: number;
    targetRoadIds?: string[] | undefined;
    simulationSeed?: number | undefined;
  }): Promise<SimulationJob> {
    const { cityId, hazard, intensity, intensityValue, targetRoadIds } = params;
    const seed = params.simulationSeed || 42;

    // Load prepared city snapshot (read-only baseline, memory bounded)
    let snapshot = CitySnapshotService.getSimulationGraph(cityId);
    if (!snapshot) {
      snapshot = await CitySnapshotService.buildAndPersistSnapshot(cityId);
    }

    const padSeq = String(SimulationJobManager.jobCounter++).padStart(4, '0');
    const jobId = `sim_${cityId}_${Date.now()}_${padSeq}`;

    const edges = snapshot.edges as unknown as GraphEdge[];
    const edgeBatches = SimulationJobManager.partitionEdges(edges);
    const totalBatches = edgeBatches.length;

    const childTasks: ChildSimulationTask[] = edgeBatches.map((batch, idx) => ({
      task_id: `${jobId}_batch_${String(idx + 1).padStart(4, '0')}`,
      job_id: jobId,
      batch_index: idx,
      road_ids: batch.map(e => e.id),
      status: 'QUEUED',
      retry_count: 0
    }));

    const job: SimulationJob = {
      job_id: jobId,
      city_id: cityId,
      city_name: snapshot.city_name,
      city_snapshot_version: snapshot.version || '4.0.0-snapshot',
      model_version: 'v3.0-goated-parallel',
      hazard,
      intensity,
      intensity_value: intensityValue,
      simulation_seed: seed,
      status: 'QUEUED',
      total_batches: totalBatches,
      completed_batches: 0,
      failed_batches: 0,
      retry_count: 0,
      active_workers: 0,
      start_time: Date.now(),
      tasks: childTasks
    };

    SimulationJobManager.jobs.set(jobId, job);

    // Trigger asynchronous queue processor (non-blocking)
    setImmediate(() => {
      SimulationJobManager.processJobQueue(job, edgeBatches, snapshot!, targetRoadIds);
    });

    return job;
  }

  /**
   * Reusable Worker Pool queue processor.
   * Concurrently processes 10-road batches up to MAX_SIMULATION_WORKERS limit.
   */
  private static async processJobQueue(
    job: SimulationJob,
    batches: GraphEdge[][],
    snapshot: PreparedCitySnapshot,
    targetRoadIds?: string[]
  ): Promise<void> {
    const pipelineStartTime = Date.now();
    job.status = 'PROCESSING';
    const totalBatches = batches.length;
    const batchResults: BatchProcessingResult[] = new Array(totalBatches);

    const hazardKey = String(job.hazard).toLowerCase().replace(/\s+/g, '');
    const normIntensity = job.intensity_value > 1.0 ? job.intensity_value / 10.0 : job.intensity_value;
    const targetSet = Array.isArray(targetRoadIds) && targetRoadIds.length > 0 ? new Set(targetRoadIds) : null;

    const envTelemetry: EnvironmentalTelemetry = {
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
    const geoIntelligence = DisasterPhysicsEngine.assessHazardApplicability(job.city_id, hazardKey);
    if (!geoIntelligence.applicable) {
      job.status = 'COMPLETED';
      job.completion_time = Date.now();
      job.result = {
        disaster_type: hazardKey,
        hazard: job.hazard,
        intensity: job.intensity,
        intensity_value: job.intensity_value,
        affected_nodes: 0,
        affected_edges: 0,
        percentage_network_lost: 0,
        resilience_score: 100,
        estimated_recovery_time: 0,
        giant_component_pct: 100,
        reachability_pct: 100,
        sim_entry: { hazard: job.hazard, intensity: job.intensity_value, gcc: 100, reach: 100, ts: Date.now() },
        recovery_plan: null,
        structural_stats: {
          total_edges_assessed: snapshot.edges.length,
          bridges_damaged: 0,
          arterials_flooded: 0,
          collapses_detected: 0,
          average_network_rci_drop: 0
        },
        geo_intelligence: geoIntelligence,
        cascade_analysis: {
          hazard: job.hazard,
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
          total_roads: snapshot.edges.length,
          phase_timings_ms: {
            phase_a_hazard_batches: 0,
            phase_b_merge: 0,
            phase_c_cascade: 0,
            phase_d_metrics: 0,
            total_pipeline: Date.now() - pipelineStartTime
          }
        }
      };
      return;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // PHASE A: Parallel Worker Pool (exact 10-road batches with retries)
    // ──────────────────────────────────────────────────────────────────────────
    const phaseAStart = Date.now();
    let nextBatchIdx = 0;
    const workerCount = Math.min(MAX_SIMULATION_WORKERS, totalBatches);
    job.active_workers = workerCount;

    const workerLoop = async (workerId: number) => {
      while (nextBatchIdx < totalBatches) {
        if ((job.status as string) === 'CANCELLED') {
          return;
        }
        const batchIdx = nextBatchIdx++;
        const childTask = job.tasks[batchIdx]!;
        childTask.status = 'PROCESSING';
        childTask.start_time = Date.now();

        let attempts = 0;
        let success = false;

        while (attempts <= MAX_BATCH_RETRIES && !success) {
          try {
            const batchEdges = batches[batchIdx]!;
            const res = SimulationJobManager.processBatchPhaseA(
              batchIdx,
              batchEdges,
              snapshot.nodes as unknown as Record<string, GraphNode>,
              hazardKey,
              normIntensity,
              envTelemetry,
              targetSet
            );
            batchResults[batchIdx] = res;
            childTask.status = 'COMPLETED';
            childTask.completion_time = Date.now();
            job.completed_batches++;
            success = true;
          } catch (err: any) {
            attempts++;
            childTask.retry_count++;
            job.retry_count++;
            if (attempts <= MAX_BATCH_RETRIES) {
              childTask.status = 'RETRYING';
            } else {
              childTask.status = 'FAILED';
              childTask.error = err?.message || String(err);
              job.failed_batches++;
              console.error(`[SimulationWorkerPool] Child task ${childTask.task_id} permanently failed:`, err);
            }
          }
        }
      }
    };

    const workers: Promise<void>[] = [];
    for (let i = 0; i < workerCount; i++) {
      workers.push(workerLoop(i));
    }
    await Promise.all(workers);

    if ((job.status as string) === 'CANCELLED') {
      job.active_workers = 0;
      return;
    }

    job.active_workers = 0;
    const phaseATime = Date.now() - phaseAStart;

    if (job.failed_batches > 0 && job.completed_batches === 0) {
      job.status = 'FAILED';
      job.error = `Simulation failed: ${job.failed_batches} batches permanently failed.`;
      job.completion_time = Date.now();
      return;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // PHASE B: Deterministic Result Merge (Preserve Original Road Order)
    // ──────────────────────────────────────────────────────────────────────────
    job.status = 'AGGREGATING';
    const phaseBStart = Date.now();

    const simulatedEdges: GraphEdge[] = [];
    const edgeUpdates: Array<{ id: string; failure_probability: number; damage_type: string; rci: number; damage_state: string }> = [];
    const allAffectedRoadIds: string[] = [];

    let totalBridgesDamaged = 0;
    let totalArterialsFlooded = 0;
    let totalCollapsesDetected = 0;
    let sumRciDrop = 0;

    for (let i = 0; i < totalBatches; i++) {
      const res = batchResults[i];
      if (!res) continue;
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
    const connectivity = GraphAnalyticsEngine.analyzeConnectivity(snapshot.nodes as unknown as Record<string, GraphNode>, simulatedEdges);

    const totalNodes = Math.max(1, Object.keys(snapshot.nodes).length);
    const totalEdges = Math.max(1, snapshot.edges.length);
    const pctLost = Math.round(((affectedEdgesCount / totalEdges) * 100) * 10) / 10;
    const affectedNodes = Math.round(totalNodes * (affectedEdgesCount / totalEdges) * 0.85);

    const gcc = Math.max(5, Math.min(100, Math.round(100 - connectivity.fragmentationRatio)));
    const reach = Math.max(5, Math.min(100, Math.round(100 - pctLost * 1.4)));

    let cityGeoProfile: GeographicProfile | null = null;
    const muni = (MUNICIPAL_BOUNDARIES as any)[job.city_id] || (CITY_OSM_CONFIG as any)[job.city_id];
    if (muni) {
      try {
        cityGeoProfile = GeographicIntelligenceEngine.buildGeographicProfile(
          job.city_id, muni.name, muni.center_lat, muni.center_lon,
          muni.average_elevation_meters || 50, muni.state || 'India',
          muni.major_rivers || [], muni.area_sq_km || 200
        );
      } catch {
        cityGeoProfile = null;
      }
    }

    const cascadeAnalysis = CascadeSimulationEngine.generateCascadeAnalysis(
      String(job.hazard),
      normIntensity,
      job.city_name,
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
    const recoveryPlan = RecoveryRecommendationEngine.generateRecoveryPlan(snapshot.nodes as unknown as Record<string, GraphNode>, simulatedEdges, allAffectedRoadIds);
    const recoveryTime = Math.round(recoveryPlan.summary.estimated_completion_days * 24);

    const simEntry = {
      hazard: String(job.hazard),
      intensity: job.intensity_value,
      gcc,
      reach,
      ts: Date.now()
    };

    const phaseDTime = Date.now() - phaseDStart;
    const totalPipelineTime = Date.now() - pipelineStartTime;

    const summary = `${job.hazard} (${job.intensity} / ${(normIntensity * 100).toFixed(0)}%) on ${job.city_name}: Simulation Worker Pool processed ${totalBatches} batches (batch size: ${ROAD_BATCH_SIZE}) across ${workerCount} workers in ${totalPipelineTime}ms. Impacted ${affectedEdgesCount}/${totalEdges} corridors (${pctLost}% capacity drop). Giant Component: ${gcc}%. Resilience: ${resScore}/100. Recovery: ~${recoveryTime}h. Est. Budget: ₹${(recoveryPlan.summary.total_estimated_cost_inr / 1e7).toFixed(2)} Cr.`;

    job.result = {
      job_id: job.job_id,
      city_id: job.city_id,
      city_name: job.city_name,
      disaster_type: hazardKey,
      hazard: String(job.hazard),
      intensity: job.intensity,
      intensity_value: job.intensity_value,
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
        worker_count: workerCount,
        total_roads: snapshot.edges.length,
        retry_count: job.retry_count,
        phase_timings_ms: {
          phase_a_hazard_batches: phaseATime,
          phase_b_merge: phaseBTime,
          phase_c_cascade: phaseCTime,
          phase_d_metrics: phaseDTime,
          total_pipeline: totalPipelineTime
        }
      }
    };

    job.status = 'COMPLETED';
    job.completion_time = Date.now();
    console.log(`[SimulationJobManager] Job ${job.job_id} COMPLETED successfully: ${summary}`);
  }
}
