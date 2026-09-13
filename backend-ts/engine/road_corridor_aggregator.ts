/**
 * Road Corridor Aggregator (Stage 8A)
 *
 * Groups contiguous, class-compatible road segments sharing the same normalized
 * road name into logical road corridors.
 *
 * Corridor formation rules:
 * 1. Road name must match (normalized — case/punctuation insensitive)
 * 2. Road class must be compatible (primary↔trunk allowed; motorway↔residential NOT allowed)
 * 3. Geometry must be contiguous: segments share a node OR their endpoints are within
 *    CONTINUITY_THRESHOLD_M (50m) of each other
 * 4. Disconnected groups of the same name → separate corridors with suffix _A, _B, _C
 *
 * Memory safety:
 * - Processes edges in streaming batches (BATCH_SIZE = 5000)
 * - Does NOT load road imagery or condition scores — purely topological
 * - Corridor cache is per city, cleared on city switch
 *
 * Scientific integrity:
 * - "Gandhi Road" is ONE corridor ONLY when geometry proves continuity
 * - Corridor ID encodes city prefix + normalized name + instance letter
 * - Underlying road_ids[] are preserved for exact geometry rendering
 */

import { RoadCorridorSummary, ConditionRating, FreshnessCategory, PotholeRecord } from './models/road_condition_types.js';
import { RoadNameResolver } from './road_name_resolver.js';

const CONTINUITY_THRESHOLD_M = 50.0; // max gap between segment endpoints to be considered contiguous
const COMPATIBLE_CLASS_MAP: Record<string, string[]> = {
  motorway:     ['motorway', 'motorway_link'],
  trunk:        ['trunk', 'trunk_link', 'primary', 'primary_link'],
  primary:      ['primary', 'primary_link', 'trunk', 'trunk_link'],
  secondary:    ['secondary', 'secondary_link'],
  tertiary:     ['tertiary', 'tertiary_link'],
  residential:  ['residential', 'living_street', 'unclassified'],
  unclassified: ['unclassified', 'residential'],
  living_street:['living_street', 'residential'],
  service:      ['service'],
  footway:      ['footway', 'path', 'pedestrian'],
  cycleway:     ['cycleway'],
  path:         ['path', 'footway'],
};

interface EdgeNode {
  id: string;
  name: string;
  highway: string;
  sourceLat: number;
  sourceLon: number;
  targetLat: number;
  targetLon: number;
  length_m?: number;
  geometry?: number[][];
}

// Per-city corridor cache
const corridorCache = new Map<string, RoadCorridorSummary[]>();

export class RoadCorridorAggregator {
  public static readonly BATCH_SIZE = 5000;

  /**
   * Clear city corridor cache (call on city switch).
   */
  public static clearCache(cityId?: string): void {
    if (cityId) {
      corridorCache.delete(cityId);
    } else {
      corridorCache.clear();
    }
  }

  /**
   * Get or compute corridors for a city. Results are cached after first computation.
   */
  public static getCorridors(
    cityId: string,
    edges: any[],
    nodesMap: Record<string, { lat: number; lon: number }> = {},
    observationsByRoadId: Map<string, any[]> = new Map()
  ): RoadCorridorSummary[] {
    if (corridorCache.has(cityId)) {
      return corridorCache.get(cityId)!;
    }
    const result = this.computeCorridors(cityId, edges, nodesMap, observationsByRoadId);
    corridorCache.set(cityId, result);
    return result;
  }

  /**
   * Main corridor computation. Processes edges in batches for memory safety.
   */
  private static computeCorridors(
    cityId: string,
    edges: any[],
    nodesMap: Record<string, { lat: number; lon: number }>,
    observationsByRoadId: Map<string, any[]>
  ): RoadCorridorSummary[] {
    // Step 1: Extract normalised edge records in batches
    const edgeNodes: EdgeNode[] = [];
    for (let i = 0; i < edges.length; i += this.BATCH_SIZE) {
      const batch = edges.slice(i, i + this.BATCH_SIZE);
      for (const e of batch) {
        const rawName = e.name || e.road_name || e.properties?.name || '';
        const highway = (e.highway || e.road_class || e.type || e.properties?.highway || 'unclassified').toLowerCase();
        if (!rawName || rawName.trim() === '' || highway === 'footway' || highway === 'path' || highway === 'cycleway') {
          continue; // Skip unnamed and non-road edges
        }
        const coords = this.extractEndpoints(e, nodesMap);
        if (!coords) continue;
        const geomCoords: number[][] = (e.geometry && Array.isArray(e.geometry.coordinates) && e.geometry.coordinates.length >= 2)
          ? e.geometry.coordinates
          : [[coords.sourceLon, coords.sourceLat], [coords.targetLon, coords.targetLat]];
        edgeNodes.push({
          id: e.id || String(i),
          name: rawName,
          highway,
          sourceLat: coords.sourceLat,
          sourceLon: coords.sourceLon,
          targetLat: coords.targetLat,
          targetLon: coords.targetLon,
          length_m: e.length || e.length_m || this.haversineM(coords.sourceLat, coords.sourceLon, coords.targetLat, coords.targetLon),
          geometry: geomCoords,
        });
      }
    }

    // Step 2: Group by normalized name + compatible class → Union-Find
    const normNameIndex = new Map<string, EdgeNode[]>();
    for (const en of edgeNodes) {
      const normName = RoadNameResolver.normalizeName(en.name);
      const key = `${normName}::${this.classCanon(en.highway)}`;
      if (!normNameIndex.has(key)) normNameIndex.set(key, []);
      normNameIndex.get(key)!.push(en);
    }

    // Step 3: Within each name-class group, form connected components via Union-Find
    const corridors: RoadCorridorSummary[] = [];
    const cityPrefix = this.cityPrefix(cityId);

    for (const [nameKey, group] of normNameIndex.entries()) {
      const components = this.findConnectedComponents(group);
      const namePart = (nameKey.split('::')[0]) as string;
      const displayName = group[0]?.name ?? namePart;

      components.forEach((component, idx) => {
        const suffix = components.length > 1 ? `_${String.fromCharCode(65 + idx)}` : '';
        const corridorId = `${cityPrefix}_${this.slugify(namePart)}${suffix}`;

        const roadIds = component.map(e => e.id);
        const totalLength = component.reduce((acc, e) => acc + (e.length_m ?? 0), 0);
        const highwayClass: string = component[0]?.highway ?? 'unclassified';

        // Gather observations for this corridor
        const allObsMap = new Map<string, any>();
        for (const e of component) {
          const obs = observationsByRoadId.get(e.id) || [];
          for (const o of obs) allObsMap.set(o.observation_id || o.road_id, o);
        }
        if (observationsByRoadId.has(corridorId)) {
          for (const o of observationsByRoadId.get(corridorId)!) allObsMap.set(o.observation_id || o.road_id, o);
        }
        const normCorridor = RoadNameResolver.normalizeName(displayName);
        if (observationsByRoadId.has(normCorridor)) {
          for (const o of observationsByRoadId.get(normCorridor)!) allObsMap.set(o.observation_id || o.road_id, o);
        }
        const allObs = Array.from(allObsMap.values());

        const potholeObs = allObs.filter(o => (o.pothole_count ?? 0) > 0);
        const now = Date.now();
        const freshPotholeObs = potholeObs.filter(o => {
          const ageDays = (now - new Date(o.timestamp).getTime()) / 86400000;
          return ageDays <= 180;
        });
        const stalePotholeObs = potholeObs.filter(o => {
          const ageDays = (now - new Date(o.timestamp).getTime()) / 86400000;
          return ageDays > 180;
        });

        const hasPotholeObservation = freshPotholeObs.length > 0;
        const potholeObservationStale = !hasPotholeObservation && stalePotholeObs.length > 0;

        let potholeSummary: PotholeRecord | undefined;
        if (potholeObs.length > 0) {
          const latest = potholeObs.sort((a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
          )[0];
          const totalCount = potholeObs.reduce((s, o) => s + (o.pothole_count ?? 0), 0);
          const totalArea = potholeObs.reduce((s, o) => s + (o.pothole_area ?? 0), 0);
          const ageDays = (now - new Date(latest.timestamp).getTime()) / 86400000;

          potholeSummary = {
            count: totalCount,
            area_sqm: Number(totalArea.toFixed(2)),
            maximum_depth_mm: undefined,  // UNKNOWN — no field measurement available
            severity: this.classifyPotholeSeverity(totalCount, totalArea),
            evidence_type: latest.condition_type === 'IMAGE_DERIVED_CONDITION'
              ? 'ENGINEERING_INFERENCE' : 'OBSERVED_DAMAGE',
            source: latest.source,
            timestamp: latest.timestamp,
            confidence: latest.confidence ?? 0.8,
          };

          const componentGeoms: number[][][] = component
            .map(e => e.geometry)
            .filter((g): g is number[][] => Array.isArray(g) && g.length >= 2);

          const ageDisplay = Math.round(ageDays);
          const conditionSummary = this.worstConditionAcrossObs(allObs);
          const freshness = this.freshnessFromObs(allObs);
          const obsIds = allObs.map(o => o.observation_id || o.id || o.road_id).filter(Boolean);
          const renderState: 'PURPLE' | 'YELLOW' | 'GRAY' = hasPotholeObservation ? 'PURPLE' : (potholeObservationStale ? 'YELLOW' : 'GRAY');

          corridors.push({
            corridor_id: corridorId,
            road_name: displayName,
            road_class: highwayClass,
            city_id: cityId,
            road_ids: roadIds,
            total_length_m: Number(totalLength.toFixed(1)),
            segment_count: component.length,
            condition_summary: conditionSummary,
            pothole_summary: potholeSummary,
            priority_score: this.computePriorityScore(conditionSummary, hasPotholeObservation, potholeObservationStale),
            freshness,
            has_pothole_observation: hasPotholeObservation,
            pothole_observation_stale: potholeObservationStale,
            observation_age_days: ageDisplay,
            geometry: {
              type: 'MultiLineString',
              coordinates: componentGeoms
            },
            pothole_count: totalCount,
            observation_ids: obsIds,
            render_state: renderState
          });
        } else {
          // No pothole observations for this corridor
          const componentGeoms: number[][][] = component
            .map(e => e.geometry)
            .filter((g): g is number[][] => Array.isArray(g) && g.length >= 2);
          const conditionSummary = this.worstConditionAcrossObs(allObs);
          const freshness = this.freshnessFromObs(allObs);
          corridors.push({
            corridor_id: corridorId,
            road_name: displayName,
            road_class: highwayClass,
            city_id: cityId,
            road_ids: roadIds,
            total_length_m: Number(totalLength.toFixed(1)),
            segment_count: component.length,
            condition_summary: conditionSummary,
            priority_score: this.computePriorityScore(conditionSummary, false, false),
            freshness,
            has_pothole_observation: false,
            pothole_observation_stale: false,
            geometry: {
              type: 'MultiLineString',
              coordinates: componentGeoms
            },
            pothole_count: 0,
            observation_ids: allObs.map(o => o.observation_id || o.id || o.road_id).filter(Boolean),
            render_state: 'GRAY'
          });
        }
      });
    }

    // Sort by priority descending
    corridors.sort((a, b) => b.priority_score - a.priority_score);
    return corridors;
  }

  // ── Connectivity: Union-Find ─────────────────────────────────────────────────

  private static findConnectedComponents(edges: EdgeNode[]): EdgeNode[][] {
    if (edges.length === 0) return [];

    const parent: number[] = edges.map((_, i) => i);

    const find = (x: number): number => {
      const px = parent[x];
      if (px !== undefined && px !== x) parent[x] = find(px);
      return parent[x] ?? x;
    };
    const union = (a: number, b: number): void => {
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    };

    // Union edges that share endpoints within CONTINUITY_THRESHOLD_M
    if (edges.length <= 40) {
      for (let i = 0; i < edges.length; i++) {
        for (let j = i + 1; j < edges.length; j++) {
          const ei = edges[i];
          const ej = edges[j];
          if (ei && ej && this.areContiguous(ei, ej)) {
            union(i, j);
          }
        }
      }
    } else {
      const GRID = 0.0006; // ~65m cell size
      const grid = new Map<string, number[]>();
      const addEndpoint = (lat: number, lon: number, idx: number) => {
        const gx = Math.floor(lat / GRID);
        const gy = Math.floor(lon / GRID);
        const key = `${gx}_${gy}`;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key)!.push(idx);
      };

      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        if (!e) continue;
        addEndpoint(e.sourceLat, e.sourceLon, i);
        addEndpoint(e.targetLat, e.targetLon, i);
      }

      const checkedPairs = new Set<string>();
      for (let i = 0; i < edges.length; i++) {
        const ei = edges[i];
        if (!ei) continue;
        const pts: [number, number][] = [[ei.sourceLat, ei.sourceLon], [ei.targetLat, ei.targetLon]];
        for (const [plat, plon] of pts) {
          const gx = Math.floor(plat / GRID);
          const gy = Math.floor(plon / GRID);
          for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
              const cellKey = `${gx + dx}_${gy + dy}`;
              const candidateIndices = grid.get(cellKey);
              if (!candidateIndices) continue;
              for (const j of candidateIndices) {
                if (i >= j) continue;
                const pairKey = `${i}_${j}`;
                if (checkedPairs.has(pairKey)) continue;
                checkedPairs.add(pairKey);
                const ej = edges[j];
                if (ej && this.areContiguous(ei, ej)) {
                  union(i, j);
                }
              }
            }
          }
        }
      }
    }

    // Group by root
    const groups = new Map<number, EdgeNode[]>();
    for (let i = 0; i < edges.length; i++) {
      const root = find(i);
      if (!groups.has(root)) groups.set(root, []);
      const edge = edges[i];
      if (edge) groups.get(root)!.push(edge);
    }

    return Array.from(groups.values());
  }

  /**
   * Two edges are contiguous if they share a node endpoint OR their endpoints
   * are within CONTINUITY_THRESHOLD_M.
   */
  private static areContiguous(a: EdgeNode, b: EdgeNode): boolean {
    return (
      this.haversineM(a.sourceLat, a.sourceLon, b.sourceLat, b.sourceLon) <= CONTINUITY_THRESHOLD_M ||
      this.haversineM(a.sourceLat, a.sourceLon, b.targetLat, b.targetLon) <= CONTINUITY_THRESHOLD_M ||
      this.haversineM(a.targetLat, a.targetLon, b.sourceLat, b.sourceLon) <= CONTINUITY_THRESHOLD_M ||
      this.haversineM(a.targetLat, a.targetLon, b.targetLat, b.targetLon) <= CONTINUITY_THRESHOLD_M
    );
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────

  private static extractEndpoints(
    edge: any,
    nodesMap: Record<string, { lat: number; lon: number }>
  ): { sourceLat: number; sourceLon: number; targetLat: number; targetLon: number } | null {
    // Try geometry coordinates
    if (edge.geometry?.coordinates?.length >= 2) {
      const coords = edge.geometry.coordinates;
      const first = coords[0];
      const last = coords[coords.length - 1];
      if (Array.isArray(first) && Array.isArray(last)) {
        return { sourceLat: first[1], sourceLon: first[0], targetLat: last[1], targetLon: last[0] };
      }
    }
    // Try source/target node lookup
    const u = nodesMap[edge.source || edge.u];
    const v = nodesMap[edge.target || edge.v];
    if (u && v && typeof u.lat === 'number') {
      return { sourceLat: u.lat, sourceLon: u.lon, targetLat: v.lat, targetLon: v.lon };
    }
    // Fallback to edge lat/lon or direct endpoints
    if (typeof edge.sourceLat === 'number' && typeof edge.targetLat === 'number') {
      return { sourceLat: edge.sourceLat, sourceLon: edge.sourceLon, targetLat: edge.targetLat, targetLon: edge.targetLon };
    }
    if (typeof edge.lat === 'number') {
      return { sourceLat: edge.lat, sourceLon: edge.lon, targetLat: edge.lat + 0.0001, targetLon: edge.lon + 0.0001 };
    }
    return null;
  }

  private static haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  private static classCanon(highway: string): string {
    for (const [canon, compat] of Object.entries(COMPATIBLE_CLASS_MAP)) {
      if (compat.includes(highway)) return canon;
    }
    return highway;
  }

  private static cityPrefix(cityId: string): string {
    const map: Record<string, string> = {
      techno_hyderabad: 'HYD',
      cyber_bangalore:  'BLR',
      nova_delhi:       'DEL',
      coastal_mumbai:   'MUM',
      guntur:           'GNT',
      kakinada:         'KKD',
    };
    return map[cityId] ?? cityId.toUpperCase().slice(0, 3);
  }

  private static slugify(name: string): string {
    return name.replace(/[^a-z0-9]/gi, '_').replace(/__+/g, '_').slice(0, 40);
  }

  /**
   * IRC:37-2018 pothole severity thresholds.
   * LOW: area < 0.1 m² OR count ≤ 1
   * MODERATE: 0.1–0.5 m² OR count 2–4
   * HIGH: > 0.5 m² OR count ≥ 5
   */
  public static classifyPotholeSeverity(count: number, areaSqm: number): import('./models/road_condition_types.js').PotholeSeverity {
    if (areaSqm > 0.5 || count >= 5) return 'HIGH';
    if (areaSqm >= 0.1 || count >= 2) return 'MODERATE';
    return 'LOW';
  }

  private static worstConditionAcrossObs(obs: any[]): ConditionRating {
    if (obs.length === 0) return 'UNKNOWN';
    const scores = obs
      .filter(o => typeof o.condition_score === 'number')
      .map(o => o.condition_score as number);
    if (scores.length === 0) return 'UNKNOWN';
    const worst = Math.min(...scores);
    if (worst <= 30) return 'CRITICAL';
    if (worst <= 50) return 'POOR';
    if (worst <= 70) return 'FAIR';
    return 'GOOD';
  }

  private static freshnessFromObs(obs: any[]): FreshnessCategory {
    if (obs.length === 0) return 'UNKNOWN';
    const now = Date.now();
    const minAgeDays = Math.min(
      ...obs.map(o => (now - new Date(o.timestamp).getTime()) / 86400000)
    );
    if (minAgeDays < 1) return 'OBSERVED TODAY';
    if (minAgeDays <= 7) return 'CURRENT';
    if (minAgeDays <= 180) return 'RECENT';
    return 'STALE';
  }

  private static computePriorityScore(
    condition: ConditionRating,
    hasFreshPothole: boolean,
    hasStale: boolean
  ): number {
    let base = 0;
    if (condition === 'CRITICAL') base = 90;
    else if (condition === 'POOR') base = 65;
    else if (condition === 'FAIR') base = 35;
    else if (condition === 'GOOD') base = 10;
    else base = 5; // UNKNOWN
    if (hasFreshPothole) base += 8;
    if (hasStale) base += 2;
    return Math.min(100, base);
  }
}
