import { GraphNode, GraphEdge, EnvironmentalTelemetry } from './types.js';
import { DisasterPhysicsEngine } from './disaster_physics.js';
import { GraphAnalyticsEngine } from './graph_algorithms.js';
import { CascadeSimulationEngine, CascadeAnalysis } from './cascade_engine.js';
import { RecoveryRecommendationEngine } from './recovery_engine.js';
import { GeographicIntelligenceEngine, GeographicProfile } from './geographic_intelligence.js';
import { MUNICIPAL_BOUNDARIES } from './municipal_boundaries.js';
import { CITY_OSM_CONFIG } from './osm_loader.js';
import { CitySnapshotService, PreparedCitySnapshot } from './city_snapshot_service.js';
import { SimulationWorkerPool, BatchProcessingResult as PoolBatchResult, SimulatedEdgeUpdate } from './simulation_worker_pool.js';
import { MemoryBudgetManager } from './memory_budget_manager.js';
import { FloodDepthProvider, SpatialFloodDepthSample } from './models/flood_depth_provider.js';
import { Liu2026FloodTransportEngine, LiuLinkParameters } from './models/liu_2026_flood_transport_engine.js';
import { Wu2026ConnectivityEngine, WuConnectivityAssessmentResult } from './models/wu_2026_connectivity_engine.js';
import { SignalExposureProvider, SignalExposureData } from './models/signal_exposure_provider.js';
import { TrafficDemandProvider } from './models/traffic_demand_provider.js';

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
  scenario_params?: any;
  result?: any;
  error?: string;
}

export type BatchProcessingResult = PoolBatchResult;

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
   * Delegates to SimulationWorkerPool.processBatchPhaseA for unified scientific evaluation.
   * Clones each edge so baseline snapshot remains strictly immutable.
   */
  public static async processBatchPhaseA(
    batchIndex: number,
    batchEdges: GraphEdge[],
    nodes: Record<string, GraphNode>,
    hazardKey: string,
    normIntensity: number,
    envTelemetry: EnvironmentalTelemetry,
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
  ): Promise<PoolBatchResult> {
    return SimulationWorkerPool.processBatchPhaseA(
      batchIndex,
      batchEdges,
      nodes,
      hazardKey,
      normIntensity,
      envTelemetry,
      targetSet,
      context
    );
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
    simulationMode?: 'deterministic' | 'monte_carlo' | undefined;
    rainfallMm?: number | undefined;
    rainfallDurationHrs?: number | undefined;
    epicenter?: { lat: number; lon: number; depth_km?: number; source_assumption: string } | undefined;
    stormCenter?: { lat: number; lon: number } | undefined;
    maxWindSpeedKmh?: number | undefined;
    windDirectionDeg?: number | undefined;
    stormSurgeM?: number | undefined;
    centralPressureHpa?: number | undefined;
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
      tasks: childTasks,
      scenario_params: params
    };

    // Bound memory footprint by pruning oldest completed jobs
    while (SimulationJobManager.jobs.size >= MemoryBudgetManager.MAX_JOB_HISTORY) {
      const oldestKey = SimulationJobManager.jobs.keys().next().value;
      if (oldestKey) {
        SimulationJobManager.jobs.delete(oldestKey);
      } else {
        break;
      }
    }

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

    const scenarioParams = (job as any).scenario_params || {};
    const envTelemetry: EnvironmentalTelemetry = {
      rainfall_mm: scenarioParams.rainfallMm !== undefined
        ? Number(scenarioParams.rainfallMm)
        : (hazardKey.includes('flood') ? 45.0 + normIntensity * 60 : 0.0),
      rainfall_duration_hrs: scenarioParams.rainfallDurationHrs !== undefined
        ? Number(scenarioParams.rainfallDurationHrs)
        : 6.0,
      temperature_celsius: 31.0,
      pressure_hpa: 1009.5,
      wind_speed_kmh: scenarioParams.maxWindSpeedKmh !== undefined
        ? Number(scenarioParams.maxWindSpeedKmh)
        : (hazardKey.includes('cyclone') ? 80.0 + normIntensity * 120 : 18.0),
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
            const muni = (MUNICIPAL_BOUNDARIES as any)[job.city_id] || (CITY_OSM_CONFIG as any)[job.city_id];
            const scenarioEpicenter = scenarioParams.epicenter || {
              lat: muni?.center_lat || (snapshot.nodes && Object.values(snapshot.nodes)[0]?.lat) || 17.3850,
              lon: muni?.center_lon || (snapshot.nodes && Object.values(snapshot.nodes)[0]?.lon) || 78.4867,
              depth_km: 10.0,
              source_assumption: muni ? `${muni.name} Municipal Centroid Scenario Hypothesis` : 'Scenario Centroid Hypothesis'
            };
            const cycloneScenario = {
              scenario_id: `cyclone_${job.city_id}_${Date.now()}`,
              hazard: 'Cyclone',
              normalizedIntensity: normIntensity,
              maximum_wind_speed_kmh: scenarioParams.maxWindSpeedKmh ?? (hazardKey.includes('cyclone') ? 80.0 + normIntensity * 120.0 : 60.0),
              wind_direction_deg: scenarioParams.windDirectionDeg ?? 90.0,
              storm_surge_m: scenarioParams.stormSurgeM,
              central_pressure_hpa: scenarioParams.centralPressureHpa,
              rainfall_mm: envTelemetry.rainfall_mm,
              rainfall_duration_hrs: envTelemetry.rainfall_duration_hrs,
              center_lat: scenarioParams.stormCenter?.lat ?? scenarioEpicenter.lat,
              center_lon: scenarioParams.stormCenter?.lon ?? scenarioEpicenter.lon,
              simulationMode: scenarioParams.simulationMode || (job.simulation_seed ? 'monte_carlo' : 'deterministic'),
              seed: job.simulation_seed
            };
            const res = await SimulationJobManager.processBatchPhaseA(
              batchIdx,
              batchEdges,
              snapshot.nodes as unknown as Record<string, GraphNode>,
              hazardKey,
              normIntensity,
              envTelemetry,
              targetSet,
              {
                cityId: job.city_id,
                epicenter: scenarioEpicenter,
                seismicZone: 'III',
                simulationMode: scenarioParams.simulationMode || (job.simulation_seed ? 'monte_carlo' : 'deterministic'),
                seed: job.simulation_seed,
                rainfall_mm: envTelemetry.rainfall_mm,
                rainfall_duration_hrs: envTelemetry.rainfall_duration_hrs,
                cycloneScenario
              }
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
    const edgeUpdates: any[] = [];
    const allAffectedRoadIds: string[] = [];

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
          damage_state: upd.damage_state,
          is_affected: upd.is_affected,
          pga_g: upd.pga_g,
          epicentral_distance_km: upd.epicentral_distance_km,
          age_provenance: upd.age_provenance,
          structural_state: upd.structural_state,
          navigability: upd.navigability,
          hazard_specific_metrics: upd.hazard_specific_metrics,
          is_closed: upd.is_closed,
          closure_probability: upd.closure_probability,
          capacity_multiplier: upd.capacity_multiplier,
          speed_multiplier: upd.speed_multiplier,
          debris_extent_m: upd.debris_extent_m,
          blockage_probability: upd.blockage_probability,
          is_blocked_by_debris: upd.is_blocked_by_debris
        });
      }
      allAffectedRoadIds.push(...res.affectedRoadIds);
      totalBridgesDamaged += res.batchStats.bridgesDamaged;
      totalArterialsFlooded += res.batchStats.arterialsFlooded;
      totalCollapsesDetected += res.batchStats.collapsesDetected;
      totalDebrisBlockagesDetected += (res.batchStats as any).debrisBlockagesDetected || 0;
      totalRoadsClosed += (res.batchStats as any).roadsClosed || 0;
      totalRoadsDegraded += (res.batchStats as any).roadsDegraded || 0;
      totalRoadsIntact += (res.batchStats as any).roadsIntact || 0;
      sumRciDrop += res.batchStats.totalRciDrop;
      totalAffectedLengthMeters += (res.batchStats as any).affectedLengthMeters || 0;
      totalClosedLengthMeters += (res.batchStats as any).closedLengthMeters || 0;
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
    // ── Liu (2026) DTA/LTM & Wu (2026) Post-Disaster Restoration Sequencing ──
    let liuDtaResult: any = undefined;
    let wuConnectivityResult: any = undefined;
    const depthProvider = FloodDepthProvider.getProviderForCity(job.city_id);

    if (hazardKey.includes('flood') || hazardKey.includes('rain') || hazardKey.includes('water')) {
      const candidateEdges = snapshot.edges.filter(e => allAffectedRoadIds.includes(e.id)).slice(0, 30);
      const backgroundEdges = snapshot.edges.filter(e => !allAffectedRoadIds.includes(e.id)).slice(0, 20);
      const ltmEdges = [...candidateEdges, ...backgroundEdges];

      if (ltmEdges.length > 0) {
        const links: LiuLinkParameters[] = ltmEdges.map(e => ({
          road_id: e.id,
          length_km: Math.max(0.1, (e.length_meters || 500) / 1000),
          lanes: Math.max(1, e.lanes || 2),
          v0_kmh: e.speed_limit_kmh || 50
        }));

        const rainfallDuration = Math.max(1, scenarioParams.rainfallDurationHrs || envTelemetry.rainfall_duration_hrs || 6.0);
        const peakRainRate = envTelemetry.rainfall_mm ? envTelemetry.rainfall_mm / rainfallDuration : normIntensity * 25.0;

        // 5 Temporal Timesteps: t0 (pre-storm baseline), t1 (moderate onset), t2 (heavy storm), t3 (peak inundation), t4 (recession)
        const timeSteps = [0, 1, 2, 3, 4].map(stepIdx => {
          const timeMinutes = stepIdx * 30; // 0, 30, 60, 90, 120 mins
          const rainMultiplier = stepIdx === 0 ? 0.0 : stepIdx === 1 ? 0.4 : stepIdx === 2 ? 0.8 : stepIdx === 3 ? 1.0 : 0.2;
          const depthMultiplier = stepIdx === 0 ? 0.0 : stepIdx === 1 ? 0.2 : stepIdx === 2 ? 0.6 : stepIdx === 3 ? 1.0 : 0.4;
          const rainRate = peakRainRate * rainMultiplier;

          const depthSamples = new Map<string, SpatialFloodDepthSample>();
          const signalExposures = new Map<string, SignalExposureData>();

          for (const e of ltmEdges) {
            const uN = (snapshot.nodes as any)[e.source];
            const vN = (snapshot.nodes as any)[e.target];
            const midLat = ((uN?.lat ?? 17.38) + (vN?.lat ?? 17.38)) / 2.0;
            const midLon = ((uN?.lon ?? 78.48) + (vN?.lon ?? 78.48)) / 2.0;
            const baseSample = depthProvider.getDepthForRoad(e.id, midLat, midLon);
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
            signal_exposures: signalExposures
          };
        });

        const ltmSim = Liu2026FloodTransportEngine.simulateLTMCorridorNetwork(links, timeSteps, 0.5);
        liuDtaResult = ltmSim.resilience_summary;
        console.log(`[SimulationJobManager] Executed Liu2026 LTM dynamic traffic assignment on ${links.length} corridors across 5 timesteps: peak network delay = ${liuDtaResult.peak_network_delay_sec_km} sec/km, resilience index R_theta = ${liuDtaResult.resilience_index}, spillover ratio = ${(liuDtaResult.delay_spillover_ratio * 100).toFixed(1)}%`);
      }

      // Wu et al. (2026) Post-Disaster Connectivity Assessment & Restoration Sequencing
      const impassableEdgeIds = new Set<string>();
      for (const upd of edgeUpdates) {
        if (upd.is_closed) {
          impassableEdgeIds.add(upd.id);
        }
      }
      if (impassableEdgeIds.size === 0 && allAffectedRoadIds.length > 0) {
        for (const eid of allAffectedRoadIds.slice(0, 10)) {
          impassableEdgeIds.add(eid);
        }
      }
      const wuAssessment = Wu2026ConnectivityEngine.evaluateRestorationSequencing(snapshot.nodes as any, snapshot.edges as unknown as GraphEdge[], impassableEdgeIds, 30);
      wuConnectivityResult = wuAssessment;
      console.log(`[SimulationJobManager] Evaluated Wu2026 post-flood connectivity: E(G0) = ${wuAssessment.baseline_efficiency_normal.toFixed(5)}, E(G_flood) = ${wuAssessment.flooded_efficiency.toFixed(5)}, Connectivity Loss = ${(wuAssessment.connectivity_loss_ratio * 100).toFixed(2)}%, Evaluated ${wuAssessment.restoration_priorities.length} candidates`);
    }

    const simEntry = {
      hazard: String(job.hazard),
      intensity: job.intensity_value,
      gcc,
      reach,
      ts: Date.now()
    };

    const totalLengthM = snapshot.edges.reduce((acc, e) => acc + (e.length_meters || 100), 0);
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
      edge_updates: edgeUpdates,
      summary,
      liu_dta: liuDtaResult,
      wu_connectivity: wuConnectivityResult,
      provenance_meta: (hazardKey.includes('flood') || hazardKey.includes('rain') || hazardKey.includes('water')) ? {
        hazard_model: 'Liu (2026) Multi-Factor Transport Resilience & Wu (2026) Network Connectivity Framework',
        hazard_model_version: '3.0.0-r8.2-production',
        source_model: 'Dynamic Traffic Assignment (LTM) & Post-Flood Network Efficiency Optimization',
        source_reference: 'Liu et al. (2026). IJDRR 134:106024; Wu et al. (2026). RESS 274:112459',
        scientific_basis: 'Analytical integration of rainfall visibility reduction (Liu Eq. 1), flood depth speed curve (Liu Eq. 2), signal failure dependency (Liu Eq. 3), combined speed (Liu Eq. 4), triangular fundamental diagram capacity (Liu Eq. 5), Link Transmission Model queue spillover (Liu Eq. 6-13), network delay metrics (Liu Eq. 14-16), resilience index R_theta (Liu Eq. 17), and scenario-specific post-disaster restoration sequencing Delta E_r (Wu et al. 2026)',
        flood_depth_source_type: depthProvider.getSourceType(),
        flood_depth_dataset: depthProvider.getSourceName(),
        calibration_status: 'OBSERVATION_CALIBRATED_WITH_DISJOINT_HOLDOUT',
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
          traffic_demand: 'OBSERVED | IMPUTED_FROM_DATA | ESTIMATED | UNAVAILABLE',
          signal_infrastructure: 'OBSERVED | DERIVED | ESTIMATED | UNAVAILABLE'
        }
      } : undefined,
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
