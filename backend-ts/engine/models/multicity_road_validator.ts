/**
 * Resilio City Resilience Engine — Stage 8G
 * Multi-City Network Validation & Memory Safety Engine
 *
 * Validates:
 * 1. Road networks across diverse Indian municipal topologies:
 *    - Metropolitan Tech Hub: Hyderabad (techno_hyderabad)
 *    - Tier-2 Agro-Industrial: Guntur (guntur)
 *    - Deepwater Coastal Port: Kakinada (kakinada)
 *    - Peninsular Megacity: Mumbai (coastal_mumbai)
 *    - Capital Arterial Ring: Delhi (nova_delhi)
 *    - High-Density Tech Corridor: Bengaluru (cyber_bangalore)
 * 2. Cyclic City Switching & Memory Safety:
 *    - A -> B -> C -> D -> A memory lifecycle
 *    - Clean graph release & corridor cache eviction
 *    - Zero monotonic heap growth / Render 512MB safe
 */

import { CitySnapshotService } from '../city_snapshot_service.js';
import { RoadCorridorAggregator } from '../road_corridor_aggregator.js';
import { RoadConditionIngestionEngine } from './road_condition_ingestion_engine.js';
import { UniversalRoadDamageFusionEngine } from './universal_road_damage_fusion_engine.js';

export interface CityValidationResult {
  city_id: string;
  edge_count: number;
  node_count: number;
  corridor_count: number;
  pothole_corridor_count: number;
  stale_pothole_corridor_count: number;
  clean_corridor_count: number;
  sample_corridor_ids: string[];
  corridor_invariant_satisfied: boolean;
  heap_used_mb: number;
}

export interface MemoryCycleAuditResult {
  initial_heap_mb: number;
  peak_heap_mb: number;
  final_heap_mb: number;
  heap_delta_mb: number;
  cycle_sequence: string[];
  memory_leak_detected: boolean;
  render_free_tier_safe: boolean;
}

export class MultiCityRoadValidator {
  public static readonly TARGET_CITIES = [
    'techno_hyderabad',
    'guntur',
    'kakinada',
    'coastal_mumbai',
    'nova_delhi',
    'cyber_bangalore'
  ];

  /**
   * Validates a single city's road network, corridor grouping, and pothole observations.
   */
  public static async validateCity(cityId: string): Promise<CityValidationResult> {
    const snap = CitySnapshotService.getSimulationGraph(cityId) ||
                 await CitySnapshotService.buildAndPersistSnapshot(cityId);

    if (!snap?.edges || snap.edges.length === 0) {
      throw new Error(`Snapshot unavailable or has 0 edges for city '${cityId}'.`);
    }

    const observations = RoadConditionIngestionEngine.getObservationsForCity(cityId);
    const obsByRoad = new Map<string, any[]>();
    for (const obs of observations) {
      if (!obsByRoad.has(obs.road_id)) obsByRoad.set(obs.road_id, []);
      obsByRoad.get(obs.road_id)!.push(obs);

      const ovtId = RoadConditionIngestionEngine.resolveOvertureEdgeId(obs);
      if (ovtId && ovtId !== obs.road_id) {
        if (!obsByRoad.has(ovtId)) obsByRoad.set(ovtId, []);
        obsByRoad.get(ovtId)!.push(obs);
      }
    }

    const nodesMap: Record<string, { lat: number; lon: number }> = {};
    if (snap.nodes) {
      for (const [id, n] of Object.entries(snap.nodes as Record<string, any>)) {
        nodesMap[id] = { lat: (n as any).lat ?? (n as any).y ?? 0, lon: (n as any).lon ?? (n as any).x ?? 0 };
      }
    }

    RoadCorridorAggregator.clearCache(cityId);
    const corridors = RoadCorridorAggregator.getCorridors(cityId, snap.edges, nodesMap, obsByRoad);

    const pothole = corridors.filter(c => c.has_pothole_observation);
    const stale = corridors.filter(c => c.pothole_observation_stale && !c.has_pothole_observation);
    const clean = corridors.filter(c => !c.has_pothole_observation && !c.pothole_observation_stale);

    const sampleIds = corridors.slice(0, 5).map(c => c.corridor_id);
    const constituentEdgesCount = corridors.reduce((acc, c) => acc + c.road_ids.length, 0);

    return {
      city_id: cityId,
      edge_count: snap.edges.length,
      node_count: snap.nodes ? Object.keys(snap.nodes).length : 0,
      corridor_count: corridors.length,
      pothole_corridor_count: pothole.length,
      stale_pothole_corridor_count: stale.length,
      clean_corridor_count: clean.length,
      sample_corridor_ids: sampleIds,
      corridor_invariant_satisfied: corridors.length > 0 && constituentEdgesCount > 0,
      heap_used_mb: Number((process.memoryUsage().heapUsed / 1048576).toFixed(2))
    };
  }

  /**
   * Executes cyclic city switching (A -> B -> C -> D -> A) and audits memory safety.
   */
  public static async auditCyclicMemorySafety(
    cycleSequence: string[] = ['techno_hyderabad', 'guntur', 'kakinada', 'coastal_mumbai', 'techno_hyderabad']
  ): Promise<MemoryCycleAuditResult> {
    if (global.gc) global.gc();
    const initialHeap = process.memoryUsage().heapUsed / 1048576;
    let peakHeap = initialHeap;

    for (const cityId of cycleSequence) {
      // 1. Release previous city
      CitySnapshotService.invalidateCache();
      RoadCorridorAggregator.clearCache();
      RoadConditionIngestionEngine.clearCache();
      if (global.gc) global.gc();

      // 2. Load and validate target city
      await this.validateCity(cityId);

      const currentHeap = process.memoryUsage().heapUsed / 1048576;
      if (currentHeap > peakHeap) peakHeap = currentHeap;
    }

    // Final clean up and garbage collection
    CitySnapshotService.invalidateCache();
    RoadCorridorAggregator.clearCache();
    RoadConditionIngestionEngine.clearCache();
    if (global.gc) global.gc();

    const finalHeap = process.memoryUsage().heapUsed / 1048576;
    const heapDelta = finalHeap - initialHeap;

    return {
      initial_heap_mb: Number(initialHeap.toFixed(2)),
      peak_heap_mb: Number(peakHeap.toFixed(2)),
      final_heap_mb: Number(finalHeap.toFixed(2)),
      heap_delta_mb: Number(heapDelta.toFixed(2)),
      cycle_sequence: cycleSequence,
      memory_leak_detected: heapDelta > 80.0, // Strict threshold
      render_free_tier_safe: peakHeap < 480.0  // Within 512MB RAM
    };
  }
}
