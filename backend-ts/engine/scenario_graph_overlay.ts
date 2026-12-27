import { GraphEdge } from './types.js';

/**
 * Stage 1C: Scenario Edge State
 * Represents only the operational/physical delta applied to a road corridor by a hazard.
 */
export interface ScenarioEdgeState {
  damage_state: string;
  damage_type?: string | undefined;
  structural_state?: string | undefined;
  navigability?: string | undefined;
  failure_probability: number;
  rci: number;
  current_speed_kmh?: number | undefined;
  capacity_multiplier: number;
  speed_multiplier: number;
  is_closed: boolean;
  closure_probability?: number | undefined;
  debris_extent_m?: number | undefined;
  blockage_probability?: number | undefined;
  is_blocked_by_debris?: boolean | undefined;
  pga_g?: number | undefined;
  epicentral_distance_km?: number | undefined;
  is_affected?: boolean | undefined;
  hazard_specific_metrics?: Record<string, any> | undefined;
}

/**
 * Stage 1C: Scenario Graph Overlay
 * 
 * CORE ALGORITHMIC INVARIANT:
 * The canonical CityGraph (235,000 corridors) remains 100% IMMUTABLE.
 * Instead of deep-cloning the entire graph per simulation, the ScenarioGraphOverlay
 * stores only the sparse set of modified edges in a dense Map.
 * 
 * Downstream consumers (routing, accessibility, map rendering) resolve effective
 * edge properties on-the-fly via `resolveEffectiveEdge`.
 */
export class ScenarioGraphOverlay {
  private readonly cityId: string;
  private readonly scenarioId: string;
  private readonly changedEdges: Map<string, ScenarioEdgeState> = new Map();
  private readonly closedEdgeIds: Set<string> = new Set();
  private readonly createdAt: number = Date.now();

  constructor(cityId: string, scenarioId: string = 'scenario_default') {
    this.cityId = cityId;
    this.scenarioId = scenarioId;
  }

  public getCityId(): string {
    return this.cityId;
  }

  public getScenarioId(): string {
    return this.scenarioId;
  }

  public setEdgeState(edgeId: string, state: ScenarioEdgeState): void {
    this.changedEdges.set(edgeId, state);
    if (state.is_closed || state.capacity_multiplier === 0) {
      this.closedEdgeIds.add(edgeId);
    } else {
      this.closedEdgeIds.delete(edgeId);
    }
  }

  public getEdgeState(edgeId: string): ScenarioEdgeState | undefined {
    return this.changedEdges.get(edgeId);
  }

  public has(edgeId: string): boolean {
    return this.changedEdges.has(edgeId);
  }

  public isEdgeClosed(edgeId: string): boolean {
    return this.closedEdgeIds.has(edgeId);
  }

  public getChangedCount(): number {
    return this.changedEdges.size;
  }

  public getClosedCount(): number {
    return this.closedEdgeIds.size;
  }

  public getClosedEdgeIds(): string[] {
    return Array.from(this.closedEdgeIds);
  }

  public getChangedEdgeIds(): string[] {
    return Array.from(this.changedEdges.keys());
  }

  /**
   * Resolves effective edge properties for algorithmic consumption without modifying the base edge.
   * If the edge was unchanged by the hazard, returns baseEdge directly (0 allocation).
   */
  public resolveEffectiveEdge(baseEdge: GraphEdge): GraphEdge {
    const delta = this.changedEdges.get(baseEdge.id);
    if (!delta) {
      return baseEdge;
    }

    const effective: GraphEdge = {
      ...baseEdge,
      failure_probability: delta.failure_probability,
      damage_state: delta.damage_state as any,
      damage_type: delta.damage_type,
      rci: delta.rci,
      current_speed_kmh: delta.current_speed_kmh !== undefined ? delta.current_speed_kmh : baseEdge.speed_limit_kmh,
      capacity_multiplier: delta.capacity_multiplier,
      speed_multiplier: delta.speed_multiplier,
      is_closed: delta.is_closed,
      closure_probability: delta.closure_probability,
      debris_extent_m: delta.debris_extent_m,
      blockage_probability: delta.blockage_probability,
      is_blocked_by_debris: delta.is_blocked_by_debris
    };

    if (delta.hazard_specific_metrics || delta.pga_g !== undefined) {
      (effective as any).pga_g = delta.pga_g;
      (effective as any).epicentral_distance_km = delta.epicentral_distance_km;
      (effective as any).is_affected = delta.is_affected;
      (effective as any).structural_state = delta.structural_state;
      (effective as any).navigability = delta.navigability;
      (effective as any).hazard_specific_metrics = delta.hazard_specific_metrics;
    }

    return effective;
  }

  /**
   * Generates compact updates array for client payload and map visualization.
   * Emits ONLY the corridors that were altered by the hazard scenario.
   */
  public toCompactUpdates(): Array<{ id: string } & ScenarioEdgeState> {
    const updates: Array<{ id: string } & ScenarioEdgeState> = [];
    for (const [id, state] of this.changedEdges.entries()) {
      updates.push({ id, ...state });
    }
    return updates;
  }

  /**
   * Estimated memory size of this overlay in bytes.
   */
  public getMemoryUsageEstimate(): number {
    // Map overhead (~64 bytes per entry) + object overhead (~128 bytes)
    return this.changedEdges.size * 192;
  }

  public clear(): void {
    this.changedEdges.clear();
    this.closedEdgeIds.clear();
  }
}
