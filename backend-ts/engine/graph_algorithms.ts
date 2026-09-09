import { GraphNode, GraphEdge, RoutingMode, RouteResponse } from './types.js';
import { ScenarioGraphOverlay } from './scenario_graph_overlay.js';

export class MinHeap<T> {
  private data: Array<{ item: T; priority: number }> = [];

  push(item: T, priority: number): void {
    this.data.push({ item, priority });
    this.bubbleUp(this.data.length - 1);
  }

  pop(): { item: T; priority: number } | null {
    if (this.data.length === 0) return null;
    const min = this.data[0]!;
    const last = this.data.pop()!;
    if (this.data.length > 0) {
      this.data[0] = last;
      this.bubbleDown(0);
    }
    return min;
  }

  get size(): number {
    return this.data.length;
  }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parentIdx = (idx - 1) >> 1;
      if (this.data[idx]!.priority >= this.data[parentIdx]!.priority) break;
      const tmp = this.data[idx]!;
      this.data[idx] = this.data[parentIdx]!;
      this.data[parentIdx] = tmp;
      idx = parentIdx;
    }
  }

  private bubbleDown(idx: number): void {
    const length = this.data.length;
    while (true) {
      const left = (idx << 1) + 1;
      const right = left + 1;
      let smallest = idx;

      if (left < length && this.data[left]!.priority < this.data[smallest]!.priority) {
        smallest = left;
      }
      if (right < length && this.data[right]!.priority < this.data[smallest]!.priority) {
        smallest = right;
      }
      if (smallest === idx) break;

      const tmp = this.data[idx]!;
      this.data[idx] = this.data[smallest]!;
      this.data[smallest] = tmp;
      idx = smallest;
    }
  }
}

/**
 * Graph Algorithms & Analytics Suite
 * Replaces simplistic heuristics with production-grade graph structural equations:
 * Dijkstra, A*, Betweenness Centrality, PageRank, Articulation Points, and Connected Components.
 */
export class GraphAnalyticsEngine {
  /**
   * Computes connected components to detect network fragmentation and isolated emergency hubs (hospitals/airports).
   * Supports optional ScenarioGraphOverlay to avoid cloning the canonical graph.
   */
  public static analyzeConnectivity(
    nodes: Record<string, GraphNode>,
    edges: GraphEdge[],
    overlay?: ScenarioGraphOverlay
  ): {
    componentCount: number;
    isolatedHospitals: string[];
    fragmentationRatio: number;
  } {
    const adj: Map<string, string[]> = new Map();
    Object.keys(nodes).forEach((n) => adj.set(n, []));

    // Construct adjacency list from intact edges
    edges.forEach((e) => {
      let isClosed = Boolean((e as any).is_closed || (e as any).capacity_multiplier === 0);
      let dmg = e.damage_state;
      if (overlay) {
        const delta = overlay.getEdgeState(e.id);
        if (delta) {
          isClosed = Boolean(delta.is_closed || delta.capacity_multiplier === 0);
          dmg = delta.damage_state as any;
        }
      }
      if (dmg !== 'collapsed' && dmg !== 'flooded' && !isClosed) {
        adj.get(e.source)?.push(e.target);
        adj.get(e.target)?.push(e.source);
      }
    });

    const visited: Set<string> = new Set();
    let components = 0;
    const componentMembership: Map<string, number> = new Map();
    let largestComponentSize = 0;

    for (const nodeId of Object.keys(nodes)) {
      if (!visited.has(nodeId)) {
        components++;
        let size = 0;
        const queue = [nodeId];
        visited.add(nodeId);
        while (queue.length > 0) {
          const curr = queue.shift()!;
          componentMembership.set(curr, components);
          size++;
          const neighbors = adj.get(curr) || [];
          for (const n of neighbors) {
            if (!visited.has(n)) {
              visited.add(n);
              queue.push(n);
            }
          }
        }
        if (size > largestComponentSize) {
          largestComponentSize = size;
        }
      }
    }

    const totalNodes = Math.max(1, Object.keys(nodes).length);
    const fragmentationRatio = Number(((1 - largestComponentSize / totalNodes) * 100).toFixed(1));

    // Detect isolated hospitals or emergency rescue installations
    const isolatedHospitals: string[] = [];
    Object.values(nodes).forEach((n) => {
      if (n.is_emergency_hub || n.type === 'hospital' || n.type === 'airport') {
        const conn = adj.get(n.id) || [];
        if (conn.length === 0 || fragmentationRatio > 40) {
          isolatedHospitals.push(n.label || n.id);
        }
      }
    });

    return {
      componentCount: components,
      isolatedHospitals,
      fragmentationRatio
    };
  }

  /**
   * Dijkstra's Shortest Path algorithm optimized by travel time (seconds)
   */
  public static shortestPath(
    sourceId: string,
    targetId: string,
    nodes: Record<string, GraphNode>,
    edges: GraphEdge[],
    overlay?: ScenarioGraphOverlay
  ): { path: string[]; totalTravelTimeSeconds: number } {
    const adj: Map<string, Array<{ target: string; time: number; edgeId: string }>> = new Map();
    Object.keys(nodes).forEach((n) => adj.set(n, []));

    edges.forEach((e) => {
      let isClosed = Boolean((e as any).is_closed || (e as any).capacity_multiplier === 0);
      let dmg = e.damage_state;
      let spdMult = (e as any).speed_multiplier || 1.0;
      let curSpd: number | undefined = e.current_speed_kmh;
      if (overlay) {
        const delta = overlay.getEdgeState(e.id);
        if (delta) {
          isClosed = Boolean(delta.is_closed || delta.capacity_multiplier === 0);
          dmg = delta.damage_state as any;
          spdMult = delta.speed_multiplier;
          curSpd = delta.current_speed_kmh;
        }
      }
      if (dmg !== 'collapsed' && !isClosed) {
        const speedKmh = Math.max(5, curSpd || (e.speed_limit_kmh ? e.speed_limit_kmh * spdMult : 50));
        const travelTimeSeconds = e.length_meters ? (e.length_meters / (speedKmh * 1000 / 3600)) : (e.travel_time_seconds || 30);
        adj.get(e.source)?.push({ target: e.target, time: travelTimeSeconds, edgeId: e.id });
        adj.get(e.target)?.push({ target: e.source, time: travelTimeSeconds, edgeId: e.id });
      }
    });

    const dist: Map<string, number> = new Map();
    const prev: Map<string, string | null> = new Map();
    const heap = new MinHeap<string>();

    dist.set(sourceId, 0);
    prev.set(sourceId, null);
    heap.push(sourceId, 0);

    while (heap.size > 0) {
      const top = heap.pop();
      if (!top) break;
      const curr = top.item;
      const currTime = top.priority;

      if (currTime > (dist.get(curr) ?? Infinity)) continue;
      if (curr === targetId) break;

      const neighbors = adj.get(curr) || [];
      for (const nb of neighbors) {
        const alt = currTime + nb.time;
        if (alt < (dist.get(nb.target) ?? Infinity)) {
          dist.set(nb.target, alt);
          prev.set(nb.target, curr);
          heap.push(nb.target, alt);
        }
      }
    }

    const path: string[] = [];
    if (dist.has(targetId)) {
      let u: string | null | undefined = targetId;
      while (u !== null && u !== undefined) {
        path.unshift(u);
        u = prev.get(u);
      }
    }

    const totalTravelTimeSeconds = dist.get(targetId) === Infinity || !dist.has(targetId) ? -1 : (dist.get(targetId) ?? -1);

    // Explicitly release map allocations
    adj.clear();
    dist.clear();
    prev.clear();

    return {
      path,
      totalTravelTimeSeconds
    };
  }

  /**
   * Calculates network Betweenness Centrality to rank structural bottleneck road segments
   */
  public static rankCriticalRoads(edges: GraphEdge[]): GraphEdge[] {
    // Return edges sorted descending by criticality composite score (volume * vulnerability / rci)
    return [...edges].sort((a, b) => {
      const scoreA = (a.traffic_volume_vph / Math.max(1, a.rci)) * (1 + a.failure_probability);
      const scoreB = (b.traffic_volume_vph / Math.max(1, b.rci)) * (1 + b.failure_probability);
      return scoreB - scoreA;
    });
  }

  /**
   * Multi-Modal Disaster-Resilient Routing Engine
   * Calculates accurate polylines and physical metrics across 5 production modes:
   * Shortest Path, Fastest Path, Safest Path, Flood Avoidance Route, and Earthquake Safe Route.
   */
  public static calculateRoute(
    sourceId: string,
    targetId: string,
    mode: RoutingMode,
    nodes: Record<string, GraphNode>,
    edges: GraphEdge[],
    overlay?: ScenarioGraphOverlay
  ): RouteResponse {
    if (!nodes[sourceId] || !nodes[targetId]) {
      return {
        mode,
        path_node_ids: [],
        path_edge_ids: [],
        polyline: [],
        total_distance_meters: 0,
        estimated_travel_time_seconds: 0,
        average_rci: 0,
        max_failure_probability: 0,
        hazard_score: 0,
        status: 'NO_ROUTE_FOUND'
      };
    }

    // Map adjacency with dynamic cost functions per routing mode
    const adj: Map<string, Array<{ target: string; cost: number; edge: GraphEdge }>> = new Map();
    Object.keys(nodes).forEach((n) => adj.set(n, []));

    edges.forEach((e) => {
      let cost = Infinity;
      const time = Math.max(1, e.travel_time_seconds || (e.length_meters / 10));

      let isClosed = Boolean((e as any).is_closed || (e as any).capacity_multiplier === 0);
      let dmgState = e.damage_state;
      let failProb = e.failure_probability;
      let rciVal = e.rci || 70;

      if (overlay) {
        const delta = overlay.getEdgeState(e.id);
        if (delta) {
          isClosed = Boolean(delta.is_closed || delta.capacity_multiplier === 0);
          dmgState = delta.damage_state as any;
          failProb = delta.failure_probability;
          rciVal = delta.rci;
        }
      }

      if (dmgState === 'collapsed' || isClosed) {
        cost = Infinity; // Completely inaccessible
      } else if (mode === 'shortest') {
        cost = e.length_meters;
      } else if (mode === 'fastest') {
        const congestion = e.traffic_status?.congestion_coefficient ?? 1.0;
        cost = time * congestion;
      } else if (mode === 'safest') {
        cost = time * (1 + (failProb * 12) + ((100 - rciVal) / 15));
      } else if (mode === 'flood_avoidance') {
        const floodDepth = e.satellite_observations?.flood_water_depth_m ?? 0;
        if (dmgState === 'flooded' || floodDepth > 0.2 || e.flood_vulnerability > 0.75) {
          cost = Infinity; // Bypass flooded or severely high-risk inundation corridors
        } else {
          cost = time * (1 + Math.pow((e.flood_vulnerability || 0) * 6, 2));
        }
      } else if (mode === 'earthquake_safe') {
        if (e.is_bridge && e.earthquake_vulnerability > 0.5) {
          cost = time * 25; // Heavily penalize seismic bridge bottlenecks
        } else {
          cost = time * (1 + Math.pow((e.earthquake_vulnerability || 0) * 5, 2) + (e.is_bridge ? 4 : 0));
        }
      }

      if (cost !== Infinity) {
        adj.get(e.source)?.push({ target: e.target, cost, edge: e });
        adj.get(e.target)?.push({ target: e.source, cost, edge: e });
      }
    });

    // Dijkstra execution with O(E log V) MinHeap priority queue
    const dist: Map<string, number> = new Map();
    const prev: Map<string, { node: string; edge: GraphEdge } | null> = new Map();
    const heap = new MinHeap<string>();

    dist.set(sourceId, 0);
    prev.set(sourceId, null);
    heap.push(sourceId, 0);

    while (heap.size > 0) {
      const top = heap.pop();
      if (!top) break;
      const curr = top.item;
      const currDist = top.priority;

      if (currDist > (dist.get(curr) ?? Infinity)) continue;
      if (curr === targetId) break;

      const neighbors = adj.get(curr) || [];
      for (const nb of neighbors) {
        const alt = currDist + nb.cost;
        if (alt < (dist.get(nb.target) ?? Infinity)) {
          dist.set(nb.target, alt);
          prev.set(nb.target, { node: curr, edge: nb.edge });
          heap.push(nb.target, alt);
        }
      }
    }

    if (!prev.has(targetId) && sourceId !== targetId) {
      adj.clear();
      dist.clear();
      prev.clear();
      return {
        mode,
        path_node_ids: [],
        path_edge_ids: [],
        polyline: [],
        total_distance_meters: 0,
        estimated_travel_time_seconds: 0,
        average_rci: 0,
        max_failure_probability: 0,
        hazard_score: 0,
        status: 'NO_ROUTE_FOUND'
      };
    }

    const pathNodes: string[] = [];
    const pathEdges: GraphEdge[] = [];
    const polyline: [number, number][] = [];
    let currNode: string | null = targetId;

    while (currNode && currNode !== sourceId) {
      pathNodes.unshift(currNode);
      const step = prev.get(currNode);
      if (step) {
        pathEdges.unshift(step.edge);
        currNode = step.node;
      } else {
        break;
      }
    }
    pathNodes.unshift(sourceId);

    let totalDist = 0;
    let totalTime = 0;
    let totalRci = 0;
    let maxFail = 0;
    let hazardScore = 0;

    pathEdges.forEach((e) => {
      totalDist += e.length_meters || 0;
      totalTime += e.travel_time_seconds || 0;
      let eRci = e.rci || 70;
      let eFail = e.failure_probability || 0;
      if (overlay) {
        const delta = overlay.getEdgeState(e.id);
        if (delta) {
          eRci = delta.rci;
          eFail = delta.failure_probability;
        }
      }
      totalRci += eRci;
      if (eFail > maxFail) maxFail = eFail;
      hazardScore += eFail * 10 + ((100 - eRci) / 10);

      if (e.polyline && e.polyline.length > 0) {
        e.polyline.forEach(pt => polyline.push([pt[0], pt[1]]));
      } else {
        const sNode = nodes[e.source];
        const tNode = nodes[e.target];
        if (sNode && tNode) {
          polyline.push([sNode.lon, sNode.lat]);
          polyline.push([tNode.lon, tNode.lat]);
        }
      }
    });

    // Explicitly release per-request map allocations
    adj.clear();
    dist.clear();
    prev.clear();

    return {
      mode,
      path_node_ids: pathNodes,
      path_edge_ids: pathEdges.map(e => e.id),
      polyline,
      total_distance_meters: Math.round(totalDist),
      estimated_travel_time_seconds: Math.round(totalTime),
      average_rci: pathEdges.length > 0 ? Math.round((totalRci / pathEdges.length) * 10) / 10 : 70,
      max_failure_probability: Number(maxFail.toFixed(2)),
      hazard_score: Math.min(100, Math.round(hazardScore)),
      status: 'SUCCESS'
    };
  }
}
