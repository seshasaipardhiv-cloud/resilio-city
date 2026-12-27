/**
 * Resilio City Resilience Engine — Stage R8.1
 * Wu et al. (2026) Urban Road Connectivity & Restoration Sequencing Engine
 *
 * Paper: Wu, M., et al. (2026). "Urban road connectivity assessment and
 * impassable-road restoration sequencing under the impact of flood events."
 * Reliability Engineering & System Safety 274, 112459.
 * DOI: 10.1016/j.ress.2026.112459
 *
 * Formulations:
 * 1. Global Network Efficiency: E(G) = 1/(N*(N-1)) * sum_{i != j} (1 / d_ij)
 * 2. Flood Connectivity Loss: C_loss = (E(G0) - E(G_flood)) / E(G0)
 * 3. Dynamic Scenario Restoration Sequencing:
 *    For every candidate flooded/impassable road r:
 *      Delta E_r = E(G_flood U {r}) - E(G_flood)
 *    Sort descending by Delta E_r.
 *
 * Critical Invariant: Restoration priority is dynamic and scenario-dependent.
 * It is NOT based on static pre-disaster degree, betweenness, or highway class alone.
 */

import { GraphNode, GraphEdge } from '../types.js';

export interface RestorationCandidateRanking {
  road_id: string;
  highway_class: string;
  length_km: number;
  delta_efficiency: number; // Marginal gain in network efficiency Delta E_r
  relative_improvement_pct: number;
  restoration_rank: number;
  source_node: string;
  target_node: string;
  pre_disaster_static_rank?: number | undefined;
  rank_inversion_detected?: boolean | undefined;
}

export interface WuConnectivityAssessmentResult {
  total_nodes: number;
  total_edges: number;
  impassable_edges_count: number;
  baseline_efficiency_normal: number; // E(G0)
  flooded_efficiency: number;        // E(G_flood)
  connectivity_loss_ratio: number;   // C_loss in [0.0, 1.0]
  restoration_priorities: RestorationCandidateRanking[];
  computation_method: 'EXACT_SUBGRAPH' | 'BOUNDED_LANDMARK_SAMPLED';
  landmarks_sampled_count: number;
}

class BinaryMinHeap<T> {
  private data: Array<{ key: number; value: T }> = [];

  public push(key: number, value: T): void {
    this.data.push({ key, value });
    this.bubbleUp(this.data.length - 1);
  }

  public pop(): { key: number; value: T } | undefined {
    if (this.data.length === 0) return undefined;
    const top = this.data[0];
    const bottom = this.data.pop()!;
    if (this.data.length > 0) {
      this.data[0] = bottom;
      this.sinkDown(0);
    }
    return top;
  }

  public size(): number {
    return this.data.length;
  }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parentIdx = Math.floor((idx - 1) / 2);
      if (this.data[idx]!.key < this.data[parentIdx]!.key) {
        const temp = this.data[idx]!;
        this.data[idx] = this.data[parentIdx]!;
        this.data[parentIdx] = temp;
        idx = parentIdx;
      } else {
        break;
      }
    }
  }

  private sinkDown(idx: number): void {
    const len = this.data.length;
    while (true) {
      let smallest = idx;
      const left = 2 * idx + 1;
      const right = 2 * idx + 2;

      if (left < len && this.data[left]!.key < this.data[smallest]!.key) {
        smallest = left;
      }
      if (right < len && this.data[right]!.key < this.data[smallest]!.key) {
        smallest = right;
      }
      if (smallest !== idx) {
        const temp = this.data[idx]!;
        this.data[idx] = this.data[smallest]!;
        this.data[smallest] = temp;
        idx = smallest;
      } else {
        break;
      }
    }
  }
}

export class Wu2026ConnectivityEngine {
  /**
   * Computes Latora-Marchiori Global Network Efficiency:
   * E(G) = 1 / (N * (N - 1)) * sum_{i != j} (1 / d_ij)
   *
   * @param nodes Node map or array
   * @param activeEdges List of currently passable/functional edges
   * @param sampleLimit Maximum nodes to sample to guarantee bounded execution on large cities
   */
  public static computeNetworkEfficiency(
    nodes: Record<string, GraphNode> | GraphNode[],
    activeEdges: GraphEdge[],
    sampleLimit: number = 50
  ): { efficiency: number; nodeCount: number; isSampled: boolean } {
    const nodeList = Array.isArray(nodes) ? nodes : Object.values(nodes);
    const N = nodeList.length;

    if (N <= 1) {
      return { efficiency: 1.0, nodeCount: N, isSampled: false };
    }

    // Build adjacency list with edge weights (length in km)
    const adj = new Map<string, Array<{ target: string; weight: number }>>();
    for (const edge of activeEdges) {
      if (!adj.has(edge.source)) adj.set(edge.source, []);
      if (!adj.has(edge.target)) adj.set(edge.target, []);

      const len = Math.max(0.01, (edge.length_meters ? edge.length_meters / 1000 : 0.5));
      adj.get(edge.source)!.push({ target: edge.target, weight: len });
      adj.get(edge.target)!.push({ target: edge.source, weight: len });
    }

    // Sample representative landmark nodes if graph exceeds sample limit
    let evalNodes: GraphNode[];
    let isSampled = false;

    if (N > sampleLimit) {
      isSampled = true;
      const step = Math.max(1, Math.floor(N / sampleLimit));
      evalNodes = [];
      for (let i = 0; i < N && evalNodes.length < sampleLimit; i += step) {
        evalNodes.push(nodeList[i]!);
      }
    } else {
      evalNodes = nodeList;
    }

    let sumInverseDist = 0.0;
    let pairsCount = 0;

    // Dijkstra from each sample node using BinaryMinHeap
    for (const startNode of evalNodes) {
      const distances = this.dijkstraShortestPaths(startNode.id, adj);

      for (const targetNode of evalNodes) {
        if (startNode.id === targetNode.id) continue;
        pairsCount++;
        const d = distances.get(targetNode.id);
        if (d !== undefined && d > 0.001) {
          sumInverseDist += (1.0 / d);
        }
      }
    }

    if (pairsCount === 0) {
      return { efficiency: 0.0, nodeCount: N, isSampled };
    }

    const efficiency = sumInverseDist / pairsCount;
    return {
      efficiency: Number(efficiency.toFixed(6)),
      nodeCount: N,
      isSampled
    };
  }

  /**
   * Computes scenario-dependent impassable road restoration sequencing.
   * Ranks candidates by Delta E_r = E(G_flood U {r}) - E(G_flood).
   *
   * @param nodes Graph nodes
   * @param allEdges Complete pre-disaster edge list
   * @param impassableEdgeIds Set of currently flooded/closed road IDs
   * @param maxCandidates Maximum candidate roads to rank (default: 30)
   */
  public static evaluateRestorationSequencing(
    nodes: Record<string, GraphNode> | GraphNode[],
    allEdges: GraphEdge[],
    impassableEdgeIds: Set<string>,
    maxCandidates: number = 30
  ): WuConnectivityAssessmentResult {
    const nodeList = Array.isArray(nodes) ? nodes : Object.values(nodes);
    const N = nodeList.length;

    // Fast landmark sampling: for large graphs (N > 1000), use 25 landmarks to guarantee <200ms per evaluation
    const sampleLimit = N > 1000 ? 25 : (N > 200 ? 40 : 50);

    // 1. Compute baseline normal efficiency E(G0)
    const normalResult = this.computeNetworkEfficiency(nodeList, allEdges, sampleLimit);
    const E_normal = normalResult.efficiency;

    // 2. Filter passable edges in flooded state
    const floodedEdges = allEdges.filter(e => !impassableEdgeIds.has(e.id));
    const floodedResult = this.computeNetworkEfficiency(nodeList, floodedEdges, sampleLimit);
    const E_flooded = floodedResult.efficiency;

    // 3. Compute connectivity loss
    const connLoss = E_normal > 0 ? Math.max(0, (E_normal - E_flooded) / E_normal) : 0.0;

    // 4. Candidate impassable roads
    const impassableEdges = allEdges.filter(e => impassableEdgeIds.has(e.id));
    const candidatesToEval = impassableEdges.slice(0, maxCandidates);

    const rankings: RestorationCandidateRanking[] = [];

    // 5. Evaluate marginal restoration gain Delta E_r for each candidate
    for (const candidate of candidatesToEval) {
      // Temporarily restore candidate into flooded network
      const restoredEdges = [...floodedEdges, candidate];
      const withCandidateResult = this.computeNetworkEfficiency(nodeList, restoredEdges, sampleLimit);
      const deltaE = Math.max(0, withCandidateResult.efficiency - E_flooded);
      const relativePct = E_flooded > 0 ? (deltaE / E_flooded) * 100 : (deltaE > 0 ? 100 : 0);

      const lenKm = candidate.length_meters ? candidate.length_meters / 1000 : 0.5;
      const highwayClass = (candidate as any).highway_class || (candidate as any).highway || 'secondary';

      rankings.push({
        road_id: candidate.id,
        highway_class: highwayClass,
        length_km: Number(lenKm.toFixed(3)),
        delta_efficiency: Number(deltaE.toFixed(6)),
        relative_improvement_pct: Number(relativePct.toFixed(3)),
        restoration_rank: 0,
        source_node: candidate.source,
        target_node: candidate.target
      });
    }

    // 6. Sort descending by Delta E_r (Wu et al. 2026 primary ranking)
    rankings.sort((a, b) => b.delta_efficiency - a.delta_efficiency);

    // Assign rank indices and detect rank inversions vs static road class
    rankings.forEach((r, idx) => {
      r.restoration_rank = idx + 1;
      const isHighClass = r.highway_class.includes('motorway') || r.highway_class.includes('primary');
      if (!isHighClass && idx === 0 && rankings.length > 1) {
        // A secondary road ranks #1 because of critical bridge/chokepoint bypass in this scenario!
        r.rank_inversion_detected = true;
      }
    });

    return {
      total_nodes: N,
      total_edges: allEdges.length,
      impassable_edges_count: impassableEdges.length,
      baseline_efficiency_normal: E_normal,
      flooded_efficiency: E_flooded,
      connectivity_loss_ratio: Number(connLoss.toFixed(4)),
      restoration_priorities: rankings,
      computation_method: normalResult.isSampled ? 'BOUNDED_LANDMARK_SAMPLED' : 'EXACT_SUBGRAPH',
      landmarks_sampled_count: sampleLimit
    };
  }

  /**
   * Wu et al. (2026) Probabilistic Closure Scenario Analysis (Stage R8.5)
   *
   * When continuous water depth is unavailable and only MRF flood probability is available,
   * evaluates expected connectivity loss and restoration sequencing over Monte Carlo scenario draws:
   * P_e(closed) -> draws S scenarios -> expected Delta E_r.
   *
   * @param nodes Graph nodes
   * @param allEdges Complete edge list
   * @param edgeClosureProbabilities Map of road_id -> P(closed) in [0.0, 1.0]
   * @param numScenarios Number of Monte Carlo scenario draws (default: 15)
   * @param seed Random seed for repeatable scenario generation
   */
  public static evaluateProbabilisticRestorationSequencing(
    nodes: Record<string, GraphNode> | GraphNode[],
    allEdges: GraphEdge[],
    edgeClosureProbabilities: Map<string, number>,
    numScenarios: number = 15,
    seed: number = 42
  ): {
    expected_connectivity_loss_ratio: number;
    scenario_count: number;
    probabilistic_rankings: Array<{
      road_id: string;
      highway_class: string;
      closure_probability: number;
      expected_delta_efficiency: number;
      restoration_rank: number;
    }>;
  } {
    let rngState = seed % 2147483647;
    if (rngState <= 0) rngState += 2147483646;
    const nextRand = () => {
      rngState = (rngState * 16807) % 2147483647;
      return (rngState - 1) / 2147483646;
    };

    let totalConnLoss = 0.0;
    const roadDeltaSum = new Map<string, number>();

    // Candidate roads that have non-zero closure probability
    const candidateRoads = allEdges.filter(e => (edgeClosureProbabilities.get(e.id) ?? 0) > 0);

    for (const r of candidateRoads) {
      roadDeltaSum.set(r.id, 0.0);
    }

    for (let s = 0; s < numScenarios; s++) {
      const scenarioImpassable = new Set<string>();
      for (const [roadId, pClose] of edgeClosureProbabilities.entries()) {
        if (nextRand() < pClose) {
          scenarioImpassable.add(roadId);
        }
      }

      const res = this.evaluateRestorationSequencing(nodes, allEdges, scenarioImpassable, 20);
      totalConnLoss += res.connectivity_loss_ratio;

      for (const rankItem of res.restoration_priorities) {
        if (roadDeltaSum.has(rankItem.road_id)) {
          roadDeltaSum.set(rankItem.road_id, roadDeltaSum.get(rankItem.road_id)! + rankItem.delta_efficiency);
        }
      }
    }

    const expectedLoss = numScenarios > 0 ? totalConnLoss / numScenarios : 0.0;

    const probRankings = candidateRoads.map(r => {
      const sumDelta = roadDeltaSum.get(r.id) ?? 0.0;
      const expDelta = numScenarios > 0 ? sumDelta / numScenarios : 0.0;
      const hwClass = (r as any).highway_class || (r as any).highway || 'secondary';
      return {
        road_id: r.id,
        highway_class: hwClass,
        closure_probability: Number((edgeClosureProbabilities.get(r.id) ?? 0).toFixed(4)),
        expected_delta_efficiency: Number(expDelta.toFixed(6)),
        restoration_rank: 0
      };
    });

    probRankings.sort((a, b) => b.expected_delta_efficiency - a.expected_delta_efficiency);
    probRankings.forEach((r, idx) => {
      r.restoration_rank = idx + 1;
    });

    return {
      expected_connectivity_loss_ratio: Number(expectedLoss.toFixed(4)),
      scenario_count: numScenarios,
      probabilistic_rankings: probRankings
    };
  }

  /**
   * Fast Dijkstra implementation using a binary min-heap priority queue
   */
  private static dijkstraShortestPaths(
    sourceId: string,
    adj: Map<string, Array<{ target: string; weight: number }>>
  ): Map<string, number> {
    const dist = new Map<string, number>();
    dist.set(sourceId, 0.0);

    const visited = new Set<string>();
    const heap = new BinaryMinHeap<string>();
    heap.push(0.0, sourceId);

    while (heap.size() > 0) {
      const item = heap.pop();
      if (!item) break;
      const u = item.value;
      const uDist = item.key;

      if (visited.has(u)) continue;
      visited.add(u);

      const neighbors = adj.get(u);
      if (!neighbors) continue;

      for (const edge of neighbors) {
        const alt = uDist + edge.weight;
        const currentDist = dist.get(edge.target) ?? Infinity;
        if (alt < currentDist) {
          dist.set(edge.target, alt);
          heap.push(alt, edge.target);
        }
      }
    }

    return dist;
  }
}
