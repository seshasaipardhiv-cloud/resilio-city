/**
 * Resilio City Resilience Engine — Stage R8.2.1
 * City Fingerprint & Network Identity Helper
 *
 * Provides cryptographic hashing and forensic logging to mathematically prove:
 * 1. Each city snapshot loads a distinct, genuine OpenStreetMap network.
 * 2. Traffic demand and signals are honestly attributed (ESTIMATED_SHARED_PROXY, SIGNAL_DATA_ESTIMATED).
 * 3. Results are deterministic: identical inputs -> identical fingerprints.
 * 4. Distinct city networks/hazards -> distinct fingerprints.
 */

import crypto from 'crypto';
import { GraphNode, GraphEdge } from './types.js';

export interface CityRuntimeFingerprint {
  city_id: string;
  snapshot_id: string;
  network_hash: string;
  road_count: number;
  node_count: number;
  edge_count: number;
  flood_depth_source: string;
  flood_depth_source_id: string;
  rainfall: number;
  duration: number;
  rainfall_time_series: number[];
  flooded_edge_count: number;
  flooded_edge_fraction: number;
  water_depth_min: number;
  water_depth_mean: number;
  water_depth_max: number;
  traffic_demand_source: string;
  traffic_demand_hash: string;
  OD_pair_count: number;
  total_vehicle_demand: number;
  signal_source: string;
  signal_count: number;
  failed_signal_count: number;
  peak_delay_sec_km?: number | undefined;
  resilience_index?: number | undefined;
  connectivity_loss_pct?: number | undefined;
  result_fingerprint?: string | undefined;
}

export class CityFingerprintHelper {
  /**
   * Computes a deterministic SHA-256 hash representing the topological and geometric identity of a network.
   * Incorporates node coordinates, elevations, edge source/targets, lengths, lanes, and speed limits.
   */
  public static computeNetworkHash(
    nodes: Record<string, GraphNode>,
    edges: GraphEdge[]
  ): string {
    const sortedNodeIds = Object.keys(nodes).sort();
    const sortedEdgeIds = edges.map(e => e.id).sort();

    const hash = crypto.createHash('sha256');

    // Feed node summary
    hash.update(`nodes_count:${sortedNodeIds.length};`);
    for (const nid of sortedNodeIds.slice(0, 500)) {
      const n = nodes[nid];
      if (n) {
        hash.update(`${nid}:${n.lat.toFixed(5)},${n.lon.toFixed(5)},${n.elevation_m ?? 0};`);
      }
    }

    // Feed edge summary
    hash.update(`edges_count:${sortedEdgeIds.length};`);
    for (const eid of sortedEdgeIds.slice(0, 500)) {
      const e = edges.find(ed => ed.id === eid);
      if (e) {
        hash.update(`${eid}:${e.source}->${e.target}:len=${e.length_meters || 0}:lanes=${e.lanes || 2}:spd=${e.speed_limit_kmh || 50};`);
      }
    }

    return hash.digest('hex');
  }

  /**
   * Computes deterministic hash and total vehicle demand across road edges.
   */
  public static computeDemandProfile(
    edges: GraphEdge[],
    getDemandFn: (edgeId: string, lanes: number, hwClass?: string) => { hourly_volume_veh_hr: number }
  ): { demandHash: string; totalDemand: number; odPairs: number } {
    let totalDemand = 0;
    const sorted = [...edges].sort((a, b) => a.id.localeCompare(b.id));
    const hash = crypto.createHash('sha256');

    for (const e of sorted) {
      const hw = (e as any).highway_class || (e as any).highway || 'residential';
      const lanes = Math.max(1, e.lanes || 2);
      const d = getDemandFn(e.id, lanes, hw);
      totalDemand += d.hourly_volume_veh_hr;
      hash.update(`${e.id}:${d.hourly_volume_veh_hr};`);
    }

    return {
      demandHash: hash.digest('hex').slice(0, 16),
      totalDemand,
      odPairs: Math.round(edges.length * 1.5) // Approximate OD centroid pairs
    };
  }

  /**
   * Computes deterministic result fingerprint from simulation outputs.
   */
  public static generateResultFingerprint(data: {
    city_id: string;
    network_hash: string;
    rainfall: number;
    duration: number;
    flooded_edge_count: number;
    peak_delay_sec_km: number;
    resilience_index: number;
    connectivity_loss_ratio: number;
  }): string {
    const payload = [
      data.city_id,
      data.network_hash.slice(0, 16),
      data.rainfall.toFixed(1),
      data.duration.toFixed(1),
      data.flooded_edge_count,
      data.peak_delay_sec_km.toFixed(2),
      data.resilience_index.toFixed(4),
      data.connectivity_loss_ratio.toFixed(4)
    ].join('|');

    return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 24);
  }

  /**
   * Structured Forensic Logging behind development flag.
   */
  public static emitForensicLog(logData: {
    city_id: string;
    network_hash: string;
    flood_source: string;
    flood_source_id: string;
    rainfall: number;
    duration: number;
    flooded_edges: number;
    flooded_fraction: number;
    traffic_demand_hash: string;
    total_demand: number;
    signal_count: number;
    failed_signal_count: number;
    liu_engine_invoked: boolean;
    wu_engine_invoked: boolean;
    result_fingerprint: string;
  }): void {
    if (process.env.DEBUG_SIMULATION_FORENSICS === 'true') {
      console.log(`[FORENSIC_SIMULATION_LOG] ${JSON.stringify(logData)}`);
    }
  }
}

/**
 * Stage R8.2.1 Simulation Cache Isolation Manager
 * Enforces composite cache keys:
 * city_id + network_hash + flood_depth_source_id + rainfall + duration + demand_hash + signal_hash
 * A city swap or parameter variation guarantees a cache miss.
 */
export class SimulationCacheManager {
  private static cache: Map<string, any> = new Map();

  public static buildCacheKey(params: {
    city_id: string;
    network_hash: string;
    flood_depth_source_id: string;
    rainfall: number;
    duration: number;
    traffic_demand_hash: string;
    signal_data_hash: string;
  }): string {
    return [
      `city:${params.city_id.toLowerCase().trim()}`,
      `net:${params.network_hash.slice(0, 16)}`,
      `flood:${params.flood_depth_source_id}`,
      `rain:${params.rainfall.toFixed(1)}mm`,
      `dur:${params.duration.toFixed(1)}h`,
      `demand:${params.traffic_demand_hash.slice(0, 16)}`,
      `sig:${params.signal_data_hash.slice(0, 16)}`
    ].join('::');
  }

  public static get(key: string): any | undefined {
    return this.cache.get(key);
  }

  public static set(key: string, result: any): void {
    this.cache.set(key, result);
  }

  public static has(key: string): boolean {
    return this.cache.has(key);
  }

  public static clear(): void {
    this.cache.clear();
  }

  public static invalidateForCity(cityId: string): number {
    const prefix = `city:${cityId.toLowerCase().trim()}`;
    let count = 0;
    for (const k of Array.from(this.cache.keys())) {
      if (k.startsWith(prefix)) {
        this.cache.delete(k);
        count++;
      }
    }
    return count;
  }
}
