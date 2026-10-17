/**
 * City-Specific Road Search Index Engine
 * 
 * Responsibilities:
 * 1. Build and maintain city-isolated search indexes keyed strictly by (city_id, snapshot_version)
 * 2. Strict isolation: Never mix roads from multiple cities in one index
 * 3. Strict containment: OUTSIDE roads are strictly omitted from the index
 * 4. Fast sub-millisecond query evaluation with exact, prefix, substring, and fuzzy matching
 * 5. Instant memory cleanup on city switch via disposeIndex(cityId)
 */

import { RoadNameResolver } from './road_name_resolver.js';
import { RoadConditionIngestionEngine } from './models/road_condition_ingestion_engine.js';
import { RoadConditionIndexEngine } from './models/road_condition_index_engine.js';
import { ConditionRating } from './models/road_condition_types.js';

export interface IndexedRoadItem {
  road_id: string;
  road_name: string;
  normalized_name: string;
  road_class: string;
  rci: number;
  risk_level: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  failure_probability: number;
  boundary_status: 'INSIDE' | 'CROSSING';
  centroid: [number, number];       // [lon, lat]
  bbox: [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]
  is_named: boolean;
  name_source?: string | undefined;
  name_confidence?: number | undefined;
  lanes?: number | undefined;
  speed_limit_kmh?: number | undefined;
  city_id: string;
  current_condition?: ConditionRating | undefined;
  condition_score?: number | undefined;
  condition_source?: string | undefined;
  condition_timestamp?: string | undefined;
  potholes_count?: number | undefined;
  condition_keywords?: string[] | undefined;
}

export interface RoadSearchResult {
  road_id: string;
  road_name: string;
  road_class: string;
  rci: number;
  risk_level: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  failure_probability: number;
  boundary_status: 'INSIDE' | 'CROSSING';
  centroid: [number, number];
  bbox: [number, number, number, number];
  city_id: string;
  match_type: 'EXACT' | 'PREFIX' | 'WORD' | 'SUBSTRING' | 'FUZZY';
  score: number;
  name_source?: string | undefined;
  name_confidence?: number | undefined;
  current_condition?: ConditionRating | undefined;
  condition_score?: number | undefined;
  condition_source?: string | undefined;
  condition_timestamp?: string | undefined;
  potholes_count?: number | undefined;
}

export interface RoadSuggestion {
  road_name: string;
  normalized_name: string;
  road_class: string;
  road_ids: string[];
  segment_count: number;
  match_type: 'EXACT' | 'PREFIX' | 'TOKEN_START' | 'TOKEN' | 'FUZZY';
  score: number;
  name_source?: string | undefined;
  name_confidence?: number | undefined;
}

export class CityRoadSearchIndex {
  // Global cache of city search indexes: keyed by `${cityId}__${version}`
  private static readonly indexCache = new Map<string, CityRoadSearchIndex>();

  public readonly cityId: string;
  public readonly snapshotVersion: string;
  public readonly createdAt: number;
  private readonly items: IndexedRoadItem[] = [];
  private readonly idMap = new Map<string, IndexedRoadItem>();
  private readonly normalizedMap = new Map<string, IndexedRoadItem[]>();
  private readonly queryCache = new Map<string, RoadSearchResult[]>();
  private readonly suggestionsMap = new Map<string, {
    road_name: string;
    normalized_name: string;
    road_class: string;
    road_ids: string[];
    name_source?: string | undefined;
    name_confidence?: number | undefined;
  }>();
  private readonly suggestionsCache = new Map<string, RoadSuggestion[]>();

  constructor(cityId: string, snapshotVersion: string) {
    this.cityId = cityId;
    this.snapshotVersion = snapshotVersion;
    this.createdAt = Date.now();
  }

  /**
   * Acquire or build a city-specific search index.
   */
  public static getOrBuildIndex(
    cityId: string,
    snapshotVersion: string,
    edges: any[],
    nodes: Record<string, any> = {}
  ): CityRoadSearchIndex {
    const key = `${cityId}__${snapshotVersion || 'latest'}`;
    const existing = CityRoadSearchIndex.indexCache.get(key);
    if (existing) {
      return existing;
    }

    // Bounded memory protection: keep at most 2 active road search indices in heap
    while (CityRoadSearchIndex.indexCache.size >= 2) {
      const oldestKey = CityRoadSearchIndex.indexCache.keys().next().value;
      if (oldestKey) {
        const idx = CityRoadSearchIndex.indexCache.get(oldestKey);
        if (idx) {
          idx.items.length = 0;
          idx.idMap.clear();
          idx.normalizedMap.clear();
          idx.queryCache.clear();
          idx.suggestionsMap.clear();
          idx.suggestionsCache.clear();
        }
        CityRoadSearchIndex.indexCache.delete(oldestKey);
      } else break;
    }

    const index = new CityRoadSearchIndex(cityId, snapshotVersion);
    index.buildFromEdges(edges, nodes);
    CityRoadSearchIndex.indexCache.set(key, index);
    return index;
  }

  /**
   * Dispose index for a specific city when switching away.
   */
  public static disposeIndex(cityId: string): void {
    for (const key of Array.from(CityRoadSearchIndex.indexCache.keys())) {
      if (key.startsWith(`${cityId}__`)) {
        const idx = CityRoadSearchIndex.indexCache.get(key);
        if (idx) {
          idx.items.length = 0;
          idx.idMap.clear();
          idx.normalizedMap.clear();
          idx.queryCache.clear();
          idx.suggestionsMap.clear();
          idx.suggestionsCache.clear();
        }
        CityRoadSearchIndex.indexCache.delete(key);
        console.log(`[CityRoadSearchIndex] Disposed road search index and live suggestions for '${cityId}'.`);
      }
    }
  }

  /**
   * Clear all indexed cities from memory
   */
  public static clearAll(): void {
    CityRoadSearchIndex.indexCache.clear();
  }

  /**
   * Static search helper looking up cached index by cityId and snapshotVersion
   */
  public static search(
    cityId: string,
    snapshotVersion: string,
    query: string,
    limit: number = 20
  ): RoadSearchResult[] {
    const key = `${cityId}__${snapshotVersion || 'latest'}`;
    const index = CityRoadSearchIndex.indexCache.get(key);
    if (!index) return [];
    return index.search(query, limit);
  }

  /**
   * Static autocomplete suggestion helper looking up cached index by cityId and snapshotVersion
   */
  public static getSuggestions(
    cityId: string,
    snapshotVersion: string,
    query: string,
    limit: number = 8
  ): RoadSuggestion[] {
    const key = `${cityId}__${snapshotVersion || 'latest'}`;
    const index = CityRoadSearchIndex.indexCache.get(key);
    if (!index) return [];
    return index.getSuggestions(query, limit);
  }

  /**
   * Build index from graph edges
   */
  public buildFromEdges(edges: any[], nodes: Record<string, any> = {}): void {
    this.items.length = 0;
    this.idMap.clear();
    this.normalizedMap.clear();
    this.queryCache.clear();
    this.suggestionsMap.clear();
    this.suggestionsCache.clear();

    if (!edges || !Array.isArray(edges)) return;

    // Load authentic road condition observations for this city if available
    const obsMap = new Map<string, any[]>();
    try {
      const obsList = RoadConditionIngestionEngine.getObservationsForCity(this.cityId);
      for (const o of obsList) {
        if (!obsMap.has(o.road_id)) obsMap.set(o.road_id, []);
        obsMap.get(o.road_id)!.push(o);
      }
    } catch {
      // Fallback if not available
    }

    for (const edge of edges) {
      // 1. Strict containment filter: OUTSIDE roads are NEVER indexed
      const bStatus = edge.boundary_status;
      if (bStatus === 'OUTSIDE') continue;

      const boundaryStatus: 'INSIDE' | 'CROSSING' = bStatus === 'CROSSING_BOUNDARY' || bStatus === 'CROSSING'
        ? 'CROSSING'
        : 'INSIDE';

      // 2. Resolve authoritative road name
      const resolved = RoadNameResolver.resolveRoadName(edge.tags || edge);
      const roadName = resolved.name;
      const normName = resolved.normalized_name;

      // 3. Compute centroid and bounding box
      const coords: [number, number][] = [];
      const s = nodes[edge.source];
      const t = nodes[edge.target];
      if (s && typeof s.lon === 'number' && typeof s.lat === 'number') coords.push([s.lon, s.lat]);
      if (t && typeof t.lon === 'number' && typeof t.lat === 'number') coords.push([t.lon, t.lat]);

      if (edge.polyline && Array.isArray(edge.polyline)) {
        for (const p of edge.polyline) {
          if (Array.isArray(p) && p.length >= 2 && typeof p[0] === 'number' && typeof p[1] === 'number') {
            coords.push([p[0], p[1]]);
          }
        }
      }

      let minLon = 180, minLat = 90, maxLon = -180, maxLat = -90;
      let sumLon = 0, sumLat = 0;
      for (const [lon, lat] of coords) {
        if (lon < minLon) minLon = lon;
        if (lon > maxLon) maxLon = lon;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        sumLon += lon;
        sumLat += lat;
      }

      const count = coords.length;
      const centroid: [number, number] = count > 0
        ? [Number((sumLon / count).toFixed(6)), Number((sumLat / count).toFixed(6))]
        : [0, 0];
      const bbox: [number, number, number, number] = count > 0
        ? [minLon, minLat, maxLon, maxLat]
        : [0, 0, 0, 0];

      // 4. Derive risk level
      const failProb = typeof edge.failure_probability === 'number' ? edge.failure_probability : 0.05;
      const rci = typeof edge.rci === 'number' ? edge.rci : 75;
      let riskLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' = 'LOW';
      if (failProb >= 0.70 || rci <= 40) riskLevel = 'CRITICAL';
      else if (failProb >= 0.40 || rci <= 60) riskLevel = 'HIGH';
      else if (failProb >= 0.15 || rci <= 75) riskLevel = 'MODERATE';

      const roadClass = (edge.highway_class || edge.highway || edge.type || 'residential').toLowerCase();
      const id = String(edge.id || edge.osm_id || `edge_${this.items.length + 1}`);

      // 5. Condition Integration
      const roadObs = obsMap.get(id) || [];
      const cond = roadObs.length > 0
        ? RoadConditionIndexEngine.aggregateRoadObservations(id, roadName, roadClass, roadObs)
        : null;

      const currentCondition = cond ? cond.current_condition_rating : 'UNKNOWN';
      const condKeywords: string[] = [];
      if (cond && cond.current_condition_rating !== 'UNKNOWN') {
        condKeywords.push(cond.current_condition_rating.toLowerCase());
        if (cond.potholes_detected > 0) condKeywords.push('pothole', 'potholes', 'crater');
        if (cond.cracking && cond.cracking !== 'NONE' && cond.cracking !== 'COMPONENT_UNAVAILABLE') condKeywords.push('crack', 'cracking');
        if (cond.rutting && cond.rutting !== 'NONE' && cond.rutting !== 'COMPONENT_UNAVAILABLE') condKeywords.push('rut', 'rutting');
        if (cond.waterlogging && cond.waterlogging !== 'NONE' && cond.waterlogging !== 'COMPONENT_UNAVAILABLE') condKeywords.push('waterlogging', 'waterlogged');
        if (cond.surface_failure && cond.surface_failure !== 'NONE' && cond.surface_failure !== 'COMPONENT_UNAVAILABLE') condKeywords.push('failure', 'damaged');
      }

      const item: IndexedRoadItem = {
        road_id: id,
        road_name: roadName,
        normalized_name: normName,
        road_class: roadClass,
        rci: Math.round(rci),
        risk_level: riskLevel,
        failure_probability: Number(failProb.toFixed(3)),
        boundary_status: boundaryStatus,
        centroid,
        bbox,
        is_named: resolved.is_named,
        name_source: resolved.name_source,
        name_confidence: resolved.name_confidence,
        lanes: edge.lanes,
        speed_limit_kmh: edge.speed_limit_kmh,
        city_id: this.cityId,
        current_condition: currentCondition,
        condition_score: cond?.condition_score,
        condition_source: cond?.primary_source,
        condition_timestamp: cond?.latest_observation_time,
        potholes_count: cond?.potholes_detected,
        condition_keywords: condKeywords
      };

      this.items.push(item);
      this.idMap.set(item.road_id, item);

      if (!this.normalizedMap.has(normName)) {
        this.normalizedMap.set(normName, []);
      }
      this.normalizedMap.get(normName)!.push(item);

      // 5. Populate distinct named road suggestions (strictly omit unnamed roads)
      if (resolved.is_named && roadName !== 'Unnamed Road' && normName) {
        const existingSug = this.suggestionsMap.get(normName);
        if (existingSug) {
          if (!existingSug.road_ids.includes(id)) {
            existingSug.road_ids.push(id);
          }
          if (CityRoadSearchIndex.getClassWeight(roadClass) > CityRoadSearchIndex.getClassWeight(existingSug.road_class)) {
            existingSug.road_class = roadClass;
          }
        } else {
          this.suggestionsMap.set(normName, {
            road_name: roadName,
            normalized_name: normName,
            road_class: roadClass,
            road_ids: [id],
            name_source: resolved.name_source,
            name_confidence: resolved.name_confidence
          });
        }
      }
    }
  }

  /**
   * Search index with query string
   */
  public search(query: string, limit: number = 20): RoadSearchResult[] {
    if (!query) return [];
    const normQ = RoadNameResolver.normalizeName(query);
    if (!normQ) return [];

    const cacheKey = `${normQ}__${limit}`;
    const cached = this.queryCache.get(cacheKey);
    if (cached) return cached;

    const results: RoadSearchResult[] = [];
    const seenIds = new Set<string>();

    const qWords = normQ.split(' ').filter(w => w.length > 0);

    for (const item of this.items) {
      if (seenIds.has(item.road_id)) continue;
      const target = item.normalized_name;
      if (!target) continue;

      let matchType: RoadSearchResult['match_type'] | null = null;
      let score = 0;

      // 0. Direct Road ID match
      const normId = item.road_id.toLowerCase();
      if (normId === normQ) {
        matchType = 'EXACT';
        score = 950;
      } else if (normQ.length >= 3 && normId.includes(normQ)) {
        matchType = 'SUBSTRING';
        score = 750;
      }
      // 1. Exact Name Match
      else if (target === normQ) {
        matchType = 'EXACT';
        score = 1000;
      }
      // 2. Prefix Match
      else if (target.startsWith(normQ)) {
        matchType = 'PREFIX';
        score = 800 - (target.length - normQ.length);
      }
      // 3. Word Prefix / All Words Match
      else if (qWords.every(qw => target.includes(qw))) {
        const isWordStart = target.split(' ').some(tw => tw.startsWith(normQ));
        matchType = isWordStart ? 'PREFIX' : 'WORD';
        score = isWordStart ? 600 : 400;
      }
      // 4. Substring Match
      else if (target.includes(normQ)) {
        matchType = 'SUBSTRING';
        score = 300;
      }
      // 4b. Road Condition Keyword Match (e.g. "pothole", "poor", "critical", "cracking")
      else if (item.condition_keywords && item.condition_keywords.some(kw =>
        normQ.includes(kw) || kw.includes(normQ)
      )) {
        matchType = 'WORD';
        score = 650;
      }
      // 5. Fuzzy Match (Only when needed and candidates are close in length)
      else if (normQ.length >= 3 && results.length < limit * 2) {
        const maxTol = normQ.length >= 7 ? 2 : 1;
        const lenDiff = Math.abs(normQ.length - target.length);
        if (lenDiff <= maxTol) {
          const fullDist = CityRoadSearchIndex.levenshtein(normQ, target);
          if (fullDist <= maxTol) {
            matchType = 'FUZZY';
            score = 200 - fullDist * 50;
          }
        } else if (qWords.length > 0 && target.length <= 40) {
          const targetWords = target.split(' ');
          const allWordsFuzzy = qWords.every(qw =>
            targetWords.some(tw => tw.startsWith(qw) || (qw.length >= 4 && Math.abs(qw.length - tw.length) <= 1 && CityRoadSearchIndex.levenshtein(qw, tw) <= 1))
          );
          if (allWordsFuzzy) {
            matchType = 'FUZZY';
            score = 180;
          }
        }
      }

      if (matchType) {
        // Boost named roads over "Unnamed Road"
        if (item.is_named) score += 50;

        seenIds.add(item.road_id);
        results.push({
          road_id: item.road_id,
          road_name: item.road_name,
          road_class: item.road_class,
          rci: item.rci,
          risk_level: item.risk_level,
          failure_probability: item.failure_probability,
          boundary_status: item.boundary_status,
          centroid: item.centroid,
          bbox: item.bbox,
          city_id: item.city_id,
          match_type: matchType,
          score,
          name_source: item.name_source,
          name_confidence: item.name_confidence,
          current_condition: item.current_condition,
          condition_score: item.condition_score,
          condition_source: item.condition_source,
          condition_timestamp: item.condition_timestamp,
          potholes_count: item.potholes_count
        });
      }
    }

    // Sort by score descending, then by RCI ascending (higher risk first)
    results.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.rci - b.rci;
    });

    const finalResults = results.slice(0, Math.max(1, Math.min(limit, 50)));
    this.queryCache.set(cacheKey, finalResults);
    return finalResults;
  }

  public get totalIndexed(): number {
    return this.items.length;
  }

  public get namedCount(): number {
    let count = 0;
    for (const it of this.items) {
      if (it.is_named) count++;
    }
    return count;
  }

  /**
   * Look up indexed road by exact road ID (O(1))
   */
  public getRoadById(roadId: string): IndexedRoadItem | undefined {
    return this.idMap.get(roadId);
  }

  /**
   * Fast Levenshtein distance implementation
   */
  private static levenshtein(a: string, b: string): number {
    if (a === b) return 0;
    if (a.length === 0) return b.length;
    if (b.length === 0) return a.length;

    const matrix: number[][] = [];
    for (let i = 0; i <= b.length; i++) matrix[i] = [i];
    for (let j = 0; j <= a.length; j++) matrix[0]![j] = j;

    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i]![j] = matrix[i - 1]![j - 1]!;
        } else {
          matrix[i]![j] = Math.min(
            matrix[i - 1]![j - 1]! + 1, // substitution
            matrix[i]![j - 1]! + 1,     // insertion
            matrix[i - 1]![j]! + 1      // deletion
          );
        }
      }
    }
    return matrix[b.length]![a.length]!;
  }

  /**
   * Helper to rank road hierarchy classes
   */
  public static getClassWeight(c: string): number {
    const cl = String(c || '').toLowerCase();
    if (cl.includes('motorway')) return 7;
    if (cl.includes('trunk')) return 6;
    if (cl.includes('primary')) return 5;
    if (cl.includes('secondary')) return 4;
    if (cl.includes('tertiary')) return 3;
    if (cl.includes('residential')) return 2;
    return 1;
  }

  /**
   * Universal Live Autocomplete Suggestions (Stage 1D)
   *
   * Provides Google-like typing assistance:
   * 1. Exact match (1000)
   * 2. Prefix match (800 - lenDiff * 2) -> "Dwaraka" ranks above "Reddy" for "D"
   * 3. Token-start match (600 - lenDiff * 2) -> "MG Road" ranks above "Road MG Junction" for "MG"
   * 4. Token match (400 - lenDiff)
   * 5. Bounded fuzzy match (200 - dist * 40)
   *
   * Excludes "Unnamed Road" and collapses multi-segment corridors into single suggestions with road_ids array.
   */
  public getSuggestions(query: string, limit: number = 8): RoadSuggestion[] {
    if (!query) return [];
    const trimmed = query.trim();
    if (!trimmed) return [];
    const normQ = RoadNameResolver.normalizeName(trimmed);
    if (!normQ) return [];

    const cacheKey = `${normQ}__${limit}`;
    const cached = this.suggestionsCache.get(cacheKey);
    if (cached) return cached;

    const suggestions: RoadSuggestion[] = [];
    const qWords = normQ.split(' ').filter(w => w.length > 0);

    for (const item of this.suggestionsMap.values()) {
      const target = item.normalized_name;
      if (!target) continue;

      let matchType: RoadSuggestion['match_type'] | null = null;
      let score = 0;

      // 1. Exact Match
      if (target === normQ) {
        matchType = 'EXACT';
        score = 1000;
      }
      // 2. Prefix Match (target begins with query string)
      else if (target.startsWith(normQ)) {
        matchType = 'PREFIX';
        score = 800 - Math.min(150, (target.length - normQ.length) * 2);
      }
      // 3. Token-Start Match (any word in target begins with query string, e.g. "MG" in "MG Road" or "Ring" in "Outer Ring Road")
      else if (target.split(' ').some(tw => tw.startsWith(normQ))) {
        matchType = 'TOKEN_START';
        score = 600 - Math.min(150, (target.length - normQ.length) * 2);
      }
      // 4. All Words / Token Match
      else if (qWords.length > 1 ? qWords.every(qw => target.includes(qw)) : target.includes(normQ)) {
        matchType = 'TOKEN';
        score = 400 - Math.min(150, target.length - normQ.length);
      }
      // 5. Bounded Fuzzy Match (Only for queries >= 3 chars and length difference <= maxTol)
      else if (normQ.length >= 3) {
        const maxTol = normQ.length >= 6 ? 2 : 1;
        if (Math.abs(normQ.length - target.length) <= maxTol) {
          const dist = CityRoadSearchIndex.levenshtein(normQ, target);
          if (dist <= maxTol) {
            matchType = 'FUZZY';
            score = 200 - dist * 40;
          }
        }
      }

      if (matchType) {
        suggestions.push({
          road_name: item.road_name,
          normalized_name: item.normalized_name,
          road_class: item.road_class,
          road_ids: item.road_ids,
          segment_count: item.road_ids.length,
          match_type: matchType,
          score,
          name_source: item.name_source,
          name_confidence: item.name_confidence
        });
      }
    }

    // Sort by score descending, then by segment_count descending, then alphabetical
    suggestions.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.segment_count !== a.segment_count) return b.segment_count - a.segment_count;
      return a.road_name.localeCompare(b.road_name);
    });

    const finalSuggestions = suggestions.slice(0, Math.max(1, Math.min(limit, 20)));
    this.suggestionsCache.set(cacheKey, finalSuggestions);
    return finalSuggestions;
  }
}
