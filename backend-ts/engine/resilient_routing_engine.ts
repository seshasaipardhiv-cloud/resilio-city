import axios from 'axios';
import { haversineKm, getFacilitiesForMunicipality, GoogleMapsEmergencyFacility } from './emergency_intelligence.js';
import { GraphEdge, GraphNode } from './types.js';

/**
 * RESILIO CITY — STAGE 8 RESILIENT EMERGENCY ROUTING & GREEN CORRIDOR ENGINE
 *
 * Core Concept:
 * "Which emergency facility can still be reached through a viable route
 *  after simulated infrastructure failures?"
 *
 * Preserves 3 distinct states:
 * 1. LIVE GOOGLE ROUTE
 * 2. CACHED GOOGLE ROUTE
 * 3. RESILIO MODELED FALLBACK
 *
 * Zero fabrication: Modeled routes are NEVER labeled as Google.
 * When geometry is unavailable, matching confidence is explicitly UNCERTAIN.
 */

// ── Types & Interfaces ────────────────────────────────────────────────────────

export type RouteViabilityStatus = 'VIABLE' | 'CAUTION' | 'BLOCKED' | 'MATCHING_UNCERTAIN';

export type MatchingConfidence = 'HIGH' | 'MEDIUM' | 'UNCERTAIN';

export interface RouteProviderResponse {
  source: string;
  is_live: boolean;
  is_cached: boolean;
  is_fallback: boolean;
  distanceMeters: number;
  durationSeconds: number;
  staticDurationSeconds: number;
  trafficState: 'NORMAL_TRAFFIC' | 'MODERATE_TRAFFIC' | 'HEAVY_TRAFFIC' | 'Modeled Flow';
  traffic_mode?: 'LIVE_TRAFFIC' | 'STATIC_OR_MODELED' | undefined;
  routing_mode?: 'ROAD_NETWORK_ROUTING' | 'GEODESIC_APPROXIMATION' | undefined;
  polyline?: string | undefined;
  decodedCoordinates?: [number, number][] | undefined; // [lat, lon][]
  cachedAt?: string | null | undefined;
}

export interface RouteProvider {
  name: string;
  getRoute(
    originLat: number,
    originLon: number,
    destLat: number,
    destLon: number,
    facility: GoogleMapsEmergencyFacility,
    options?: { apiKey?: string | undefined; liveTrafficCongestion?: number | undefined }
  ): Promise<RouteProviderResponse | null>;
}

export interface RoadIntersectionResult {
  intersectedEdgeIds: string[];
  blockedEdgeIds: string[];
  cautionEdgeIds: string[];
  viableEdgeIds: string[];
  matchingConfidence: MatchingConfidence;
  details: Array<{
    edgeId: string;
    roadName?: string | undefined;
    status: 'VIABLE' | 'CAUTION' | 'BLOCKED';
    failureProbability: number;
    damageState: string;
    damageType: string;
  }>;
}

export interface ResilientCandidateRoute {
  facilityId: string;
  facilityName: string;
  facilityType: string;
  category: string;
  traumaLevel: string;
  ownership: string;
  phone?: string | undefined;
  ambulances: number;
  bedCapacity: string;
  greenChannelReady: boolean;
  routeStatus: RouteViabilityStatus;
  matchingConfidence: MatchingConfidence;
  source: string;
  is_live: boolean;
  is_cached: boolean;
  is_fallback: boolean;
  traffic_mode: 'LIVE_TRAFFIC' | 'STATIC_OR_MODELED';
  routing_mode: 'ROAD_NETWORK_ROUTING' | 'GEODESIC_APPROXIMATION';
  distanceKm: string;
  rawDistanceKm: number;
  estimatedDuration: string;
  durationSeconds: number;
  speedKmh: number;
  trafficState: string;
  blockedSegmentsCount: number;
  cautionSegmentsCount: number;
  totalIntersectedSegments: number;
  blockedSegmentIds: string[];
  cautionSegmentIds: string[];
  polyline?: string | undefined;
  decodedCoordinates?: [number, number][] | undefined; // [lat, lon][]
  cachedAt?: string | null | undefined;
  rejectionReason?: string | undefined;
}

export interface ResilientRoutingAnalysisResult {
  cityId: string;
  snapshotVersion: string;
  scenarioId: string;
  hazard?: string | undefined;
  intensity?: number | undefined;
  origin: {
    roadId?: string | undefined;
    roadName?: string | undefined;
    lat: number;
    lon: number;
  };
  totalCandidatesEvaluated: number;
  viableCount: number;
  cautionCount: number;
  blockedCount: number;
  uncertainCount: number;
  selectedRoute: ResilientCandidateRoute | null;
  corridorStatus: RouteViabilityStatus | 'NO_VIABLE_ROUTE';
  routes: ResilientCandidateRoute[];
  summary: string;
  scenarioCacheHit: boolean;
  timestamp: number;
}

// ── Google Polyline Decoder ──────────────────────────────────────────────────

/**
 * Decodes a Google encoded polyline string into an array of [lat, lon] coordinates.
 */
export function decodePolyline(encoded: string): [number, number][] {
  if (!encoded || typeof encoded !== 'string') return [];
  const points: [number, number][] = [];
  let index = 0, len = encoded.length;
  let lat = 0, lng = 0;

  while (index < len) {
    let b: number, shift = 0, result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = ((result & 1) !== 0 ? ~(result >> 1) : (result >> 1));
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = ((result & 1) !== 0 ? ~(result >> 1) : (result >> 1));
    lng += dlng;

    points.push([lat / 1e5, lng / 1e5]);
  }

  return points;
}

// ── Route Provider Implementations ───────────────────────────────────────────

const inMemoryRouteCache = new Map<string, {
  data: RouteProviderResponse;
  geometryCachedAt: number;
  trafficCachedAt: number;
}>();

const GEOMETRY_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const TRAFFIC_CACHE_TTL_MS = 90 * 1000;        // 90 seconds

function getRouteKey(originLat: number, originLon: number, destLat: number, destLon: number): string {
  return `${originLat.toFixed(5)},${originLon.toFixed(5)}->${destLat.toFixed(5)},${destLon.toFixed(5)}`;
}

/**
 * 1. Live Google Routes API v2 Provider
 */
export class GoogleLiveRouteProvider implements RouteProvider {
  name = 'Google Routes API (Live)';

  async getRoute(
    originLat: number,
    originLon: number,
    destLat: number,
    destLon: number,
    facility: GoogleMapsEmergencyFacility,
    options?: { apiKey?: string | undefined; liveTrafficCongestion?: number | undefined }
  ): Promise<RouteProviderResponse | null> {
    const apiKey = options?.apiKey?.trim();
    if (!apiKey || apiKey === 'EXPLICIT_LIVE_API_KEY_REQUIRED') {
      return null;
    }

    try {
      const url = 'https://routes.googleapis.com/directions/v2:computeRoutes';
      const body = {
        origin: { location: { latLng: { latitude: originLat, longitude: originLon } } },
        destination: { location: { latLng: { latitude: destLat, longitude: destLon } } },
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE_OPTIMAL',
        computeAlternativeRoutes: false,
        routeModifiers: { avoidTolls: false, avoidHighways: false, avoidFerries: true },
        languageCode: 'en-US',
        units: 'METRIC',
        internalUsageAttributionIds: ['gmp_git_agentskills_v1']
      };

      const headers = {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'routes.duration,routes.staticDuration,routes.distanceMeters,routes.polyline.encodedPolyline',
        'X-Goog-Maps-Solution-ID': 'gmp_git_agentskills_v1'
      };

      const resp = await axios.post(url, body, { headers, timeout: 3500 });
      const route = resp.data?.routes?.[0];
      if (!route) return null;

      const distanceMeters = Number(route.distanceMeters || 0);
      const parseSec = (s?: string): number => {
        if (!s) return 0;
        return parseInt(s.replace('s', ''), 10) || 0;
      };
      const durationSeconds = parseSec(route.duration);
      const staticDurationSeconds = parseSec(route.staticDuration) || durationSeconds;

      let trafficState: 'NORMAL_TRAFFIC' | 'MODERATE_TRAFFIC' | 'HEAVY_TRAFFIC' | 'Modeled Flow' = 'NORMAL_TRAFFIC';
      if (staticDurationSeconds > 0) {
        const ratio = durationSeconds / staticDurationSeconds;
        if (ratio >= 1.3) trafficState = 'HEAVY_TRAFFIC';
        else if (ratio >= 1.1) trafficState = 'MODERATE_TRAFFIC';
      }

      const polyline = route.polyline?.encodedPolyline;
      const decodedCoordinates = polyline ? decodePolyline(polyline) : undefined;

      const result: RouteProviderResponse = {
        source: 'Google Routes API (Live)',
        is_live: true,
        is_cached: false,
        is_fallback: false,
        traffic_mode: 'LIVE_TRAFFIC',
        routing_mode: 'ROAD_NETWORK_ROUTING',
        distanceMeters,
        durationSeconds,
        staticDurationSeconds,
        trafficState,
        polyline: polyline ?? undefined,
        decodedCoordinates,
        cachedAt: null
      };

      // Store in memory cache
      const key = getRouteKey(originLat, originLon, destLat, destLon);
      const now = Date.now();
      inMemoryRouteCache.set(key, {
        data: result,
        geometryCachedAt: now,
        trafficCachedAt: now
      });

      return result;
    } catch (err: any) {
      console.warn(`[LiveGoogleRoute] API call failed: ${err.message}. Falling back.`);
      return null;
    }
  }
}

/**
 * 2. Cached Google Route Provider
 */
export class CachedRouteProvider implements RouteProvider {
  name = 'Google Routes API (Cached)';

  async getRoute(
    originLat: number,
    originLon: number,
    destLat: number,
    destLon: number,
    facility?: GoogleMapsEmergencyFacility | undefined
  ): Promise<RouteProviderResponse | null> {
    const key = getRouteKey(originLat, originLon, destLat, destLon);
    const cached = inMemoryRouteCache.get(key);

    if (!cached) return null;

    // Check if geometry cache is valid
    const isGeometryValid = Date.now() - cached.geometryCachedAt < GEOMETRY_CACHE_TTL_MS;
    if (!isGeometryValid) return null;

    return {
      ...cached.data,
      source: 'Google Routes API (Cached)',
      is_live: false,
      is_cached: true,
      is_fallback: false,
      cachedAt: new Date(cached.trafficCachedAt).toISOString()
    };
  }
}

/**
 * 3. Transparent Resilio Modeled Fallback Provider
 * Explicitly labeled. Never pretends to be Google.
 */
export class ResilioFallbackRouteProvider implements RouteProvider {
  name = 'Resilio Modeled Fallback (Haversine × 1.28)';

  async getRoute(
    originLat: number,
    originLon: number,
    destLat: number,
    destLon: number,
    facility: GoogleMapsEmergencyFacility,
    options?: { liveTrafficCongestion?: number | undefined }
  ): Promise<RouteProviderResponse> {
    const rawKm = haversineKm(originLat, originLon, destLat, destLon);
    const urbanRouteKm = Math.max(0.6, rawKm * 1.28);
    const cong = Math.max(1.0, options?.liveTrafficCongestion || 1.15);

    const effectiveSpeed = facility.green_channel_ready
      ? Math.max(45, facility.speed_kmh / Math.sqrt(cong))
      : Math.max(35, facility.speed_kmh / cong);

    const travelSeconds = Math.round((urbanRouteKm / effectiveSpeed) * 3600) + 75;

    return {
      source: 'Resilio Modeled Fallback (Haversine × 1.28)',
      is_live: false,
      is_cached: false,
      is_fallback: true,
      traffic_mode: 'STATIC_OR_MODELED',
      routing_mode: 'GEODESIC_APPROXIMATION',
      distanceMeters: Math.round(urbanRouteKm * 1000),
      durationSeconds: travelSeconds,
      staticDurationSeconds: Math.round((urbanRouteKm / facility.speed_kmh) * 3600),
      trafficState: 'Modeled Flow',
      polyline: undefined,           // NEVER invent a fake polyline
      decodedCoordinates: undefined, // Geometry explicitly unavailable
      cachedAt: null
    };
  }
}

/**
 * Composite Route Provider coordinating live -> cached -> fallback
 */
export class CompositeEmergencyRouteProvider {
  private liveProvider = new GoogleLiveRouteProvider();
  private cachedProvider = new CachedRouteProvider();
  private fallbackProvider = new ResilioFallbackRouteProvider();

  async resolveRoute(
    originLat: number,
    originLon: number,
    destLat: number,
    destLon: number,
    facility: GoogleMapsEmergencyFacility,
    options?: { apiKey?: string | undefined; liveTrafficCongestion?: number | undefined }
  ): Promise<RouteProviderResponse> {
    // 1. Try Live Google Routes API
    if (options?.apiKey && options.apiKey !== 'EXPLICIT_LIVE_API_KEY_REQUIRED' && options.apiKey.trim().length > 0) {
      const live = await this.liveProvider.getRoute(originLat, originLon, destLat, destLon, facility, options);
      if (live) return live;
    }

    // 2. Try Valid Cached Google Route
    const cached = await this.cachedProvider.getRoute(originLat, originLon, destLat, destLon);
    if (cached) return cached;

    // 3. Fallback to Resilio Modeled Corridor
    return await this.fallbackProvider.getRoute(originLat, originLon, destLat, destLon, facility, options);
  }

  // Method to manually seed cache (useful for testing and deterministic replays)
  seedCache(
    originLat: number, originLon: number, destLat: number, destLon: number,
    response: RouteProviderResponse
  ) {
    const key = getRouteKey(originLat, originLon, destLat, destLon);
    const now = Date.now();
    inMemoryRouteCache.set(key, {
      data: response,
      geometryCachedAt: now,
      trafficCachedAt: now
    });
  }

  clearCache() {
    inMemoryRouteCache.clear();
  }
}

// ── Route to Road Network Graph Matching ─────────────────────────────────────

/**
 * Determines point-to-segment distance in kilometers
 */
function distancePointToSegmentKm(
  px: number, py: number,
  x1: number, y1: number,
  x2: number, y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) {
    return haversineKm(px, py, x1, y1);
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return haversineKm(px, py, projX, projY);
}

/**
 * Matches route coordinates against the city road graph and identifies
 * which roads intersect the route and their disaster impact state.
 */
export function matchRouteToRoadGraph(
  coordinates: [number, number][] | undefined,
  nodes: Record<string, GraphNode>,
  edges: GraphEdge[],
  failedRoadIds: Set<string>,
  edgeUpdatesMap: Map<string, { failure_probability: number; damage_state: string; damage_type: string }>
): RoadIntersectionResult {
  // If geometry is unavailable (fallback mode), return UNCERTAIN confidence
  if (!coordinates || coordinates.length < 2) {
    return {
      intersectedEdgeIds: [],
      blockedEdgeIds: [],
      cautionEdgeIds: [],
      viableEdgeIds: [],
      matchingConfidence: 'UNCERTAIN',
      details: []
    };
  }

  // Compute polyline bounding box
  let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
  for (const [lat, lon] of coordinates) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  }
  const buffer = 0.003; // ~300m buffer
  minLat -= buffer; maxLat += buffer;
  minLon -= buffer; maxLon += buffer;

  const intersectedEdgeIds: string[] = [];
  const blockedEdgeIds: string[] = [];
  const cautionEdgeIds: string[] = [];
  const viableEdgeIds: string[] = [];
  const details: RoadIntersectionResult['details'] = [];

  const matchedSet = new Set<string>();

  // Filter edges within bounding box and test spatial proximity
  for (const edge of edges) {
    const src = nodes[edge.source];
    const tgt = nodes[edge.target];
    if (!src || !tgt) continue;

    // Fast bounding box reject
    const eMinLat = Math.min(src.lat, tgt.lat);
    const eMaxLat = Math.max(src.lat, tgt.lat);
    const eMinLon = Math.min(src.lon, tgt.lon);
    const eMaxLon = Math.max(src.lon, tgt.lon);
    if (eMaxLat < minLat || eMinLat > maxLat || eMaxLon < minLon || eMinLon > maxLon) {
      continue;
    }

    const midLat = (src.lat + tgt.lat) / 2;
    const midLon = (src.lon + tgt.lon) / 2;

    // Check distance between road midpoint and route polyline
    let minDistanceKm = Infinity;
    for (let i = 0; i < coordinates.length - 1; i++) {
      const p1 = coordinates[i]!;
      const p2 = coordinates[i + 1]!;
      const d = distancePointToSegmentKm(midLat, midLon, p1[0], p1[1], p2[0], p2[1]);
      if (d < minDistanceKm) {
        minDistanceKm = d;
        if (minDistanceKm < 0.035) break; // Traversed within 35 meters
      }
    }

    if (minDistanceKm <= 0.045) { // Within 45m corridor
      const edgeId = edge.id;
      if (matchedSet.has(edgeId)) continue;
      matchedSet.add(edgeId);
      intersectedEdgeIds.push(edgeId);

      const update = edgeUpdatesMap.get(edgeId);
      const failProb = update ? update.failure_probability : (edge.failure_probability || 0);
      const dmgState = update ? update.damage_state : (edge.damage_state || 'none');
      const dmgType = update ? update.damage_type : ((edge as any).damage_type || 'none');

      const isExplicitlyFailed = failedRoadIds.has(edgeId);
      const isImpassable = dmgState === 'collapsed' || dmgState === 'flooded' || failProb >= 0.7 || isExplicitlyFailed;
      const isCaution = !isImpassable && (dmgState !== 'none' || failProb >= 0.3);
      const roadName = edge.road_name || (edge as any).name || undefined;

      if (isImpassable) {
        blockedEdgeIds.push(edgeId);
        details.push({
          edgeId,
          roadName,
          status: 'BLOCKED',
          failureProbability: failProb,
          damageState: dmgState,
          damageType: dmgType
        });
      } else if (isCaution) {
        cautionEdgeIds.push(edgeId);
        details.push({
          edgeId,
          roadName,
          status: 'CAUTION',
          failureProbability: failProb,
          damageState: dmgState,
          damageType: dmgType
        });
      } else {
        viableEdgeIds.push(edgeId);
        details.push({
          edgeId,
          roadName,
          status: 'VIABLE',
          failureProbability: failProb,
          damageState: dmgState,
          damageType: dmgType
        });
      }
    }
  }

  const matchingConfidence: MatchingConfidence = intersectedEdgeIds.length >= 3 ? 'HIGH' : (intersectedEdgeIds.length > 0 ? 'MEDIUM' : 'UNCERTAIN');

  return {
    intersectedEdgeIds,
    blockedEdgeIds,
    cautionEdgeIds,
    viableEdgeIds,
    matchingConfidence,
    details
  };
}

// ── Route Viability Classification & Ranking ─────────────────────────────────

export function classifyRouteViability(
  matchingResult: RoadIntersectionResult,
  isFallback: boolean
): RouteViabilityStatus {
  if (isFallback || matchingResult.matchingConfidence === 'UNCERTAIN') {
    return 'MATCHING_UNCERTAIN';
  }
  if (matchingResult.blockedEdgeIds.length > 0) {
    return 'BLOCKED';
  }
  if (matchingResult.cautionEdgeIds.length > 0) {
    return 'CAUTION';
  }
  return 'VIABLE';
}

/**
 * Multi-route ranking per Stage 8 specification:
 * 1. Viability tier: VIABLE > CAUTION > MATCHING_UNCERTAIN > BLOCKED
 * 2. Travel duration (fastest ETA)
 * 3. Route distance (shortest path)
 * 4. Fewest affected / caution segments
 * 5. Facility trauma capacity
 */
export function rankResilientRoutes(routes: ResilientCandidateRoute[]): ResilientCandidateRoute[] {
  const viabilityScore: Record<RouteViabilityStatus, number> = {
    VIABLE: 4,
    CAUTION: 3,
    MATCHING_UNCERTAIN: 2,
    BLOCKED: 1
  };

  return [...routes].sort((a, b) => {
    // 1. Viability Tier (Blocked never chosen over viable/caution)
    const vDiff = viabilityScore[b.routeStatus] - viabilityScore[a.routeStatus];
    if (vDiff !== 0) return vDiff;

    // 2. Travel Duration
    if (a.durationSeconds !== b.durationSeconds) {
      return a.durationSeconds - b.durationSeconds;
    }

    // 3. Route Distance
    if (a.rawDistanceKm !== b.rawDistanceKm) {
      return a.rawDistanceKm - b.rawDistanceKm;
    }

    // 4. Affected Segment Exposure
    if (a.cautionSegmentsCount !== b.cautionSegmentsCount) {
      return a.cautionSegmentsCount - b.cautionSegmentsCount;
    }

    // 5. Green channel / trauma level preference
    if (a.greenChannelReady !== b.greenChannelReady) {
      return a.greenChannelReady ? -1 : 1;
    }

    return 0;
  });
}

// ── Scenario-Aware Caching ───────────────────────────────────────────────────

const scenarioRouteCache = new Map<string, ResilientRoutingAnalysisResult>();

export function getScenarioCacheKey(
  cityId: string,
  snapshotVersion: string,
  scenarioId: string,
  originKey: string
): string {
  return `${cityId}:${snapshotVersion}:${scenarioId}:${originKey}`;
}

export function clearScenarioRouteCache() {
  scenarioRouteCache.clear();
}

// ── Main Resilient Emergency Routing Engine ──────────────────────────────────

export const MAX_EMERGENCY_ROUTE_CANDIDATES = 3;

export async function analyzeResilientEmergencyRoutes(params: {
  cityId: string;
  snapshotVersion: string;
  scenarioId: string;
  originLat: number;
  originLon: number;
  roadId?: string | undefined;
  roadName?: string | undefined;
  hazard?: string | undefined;
  intensity?: number | undefined;
  nodes: Record<string, GraphNode>;
  edges: GraphEdge[];
  failedRoadIds?: string[] | undefined;
  edgeUpdates?: Array<{ id: string; failure_probability: number; damage_state: string; damage_type: string }> | undefined;
  maxCandidates?: number | undefined;
  apiKey?: string | undefined;
  liveTrafficCongestion?: number | undefined;
  compositeProvider?: CompositeEmergencyRouteProvider | undefined;
}): Promise<ResilientRoutingAnalysisResult> {
  const {
    cityId,
    snapshotVersion,
    scenarioId,
    originLat,
    originLon,
    roadId,
    roadName,
    hazard = 'Simulation Scenario',
    intensity = 0.5,
    nodes,
    edges,
    failedRoadIds = [],
    edgeUpdates = [],
    maxCandidates = MAX_EMERGENCY_ROUTE_CANDIDATES,
    apiKey,
    liveTrafficCongestion = 1.15
  } = params;

  const originKey = `${originLat.toFixed(4)},${originLon.toFixed(4)}`;
  const cacheKey = getScenarioCacheKey(cityId, snapshotVersion, scenarioId, originKey);
  const cached = scenarioRouteCache.get(cacheKey);
  if (cached) {
    return { ...cached, scenarioCacheHit: true };
  }

  const provider = params.compositeProvider || new CompositeEmergencyRouteProvider();

  // Index failed roads and edge updates
  const failedSet = new Set<string>(failedRoadIds);
  const updatesMap = new Map<string, { failure_probability: number; damage_state: string; damage_type: string }>();
  for (const upd of edgeUpdates) {
    updatesMap.set(upd.id, upd);
    if (upd.damage_state === 'collapsed' || upd.damage_state === 'flooded' || upd.failure_probability >= 0.7) {
      failedSet.add(upd.id);
    }
  }

  // Retrieve candidate facilities
  const allFacilities = getFacilitiesForMunicipality(cityId, originLat, originLon, cityId);
  const candidateFacilities = allFacilities.slice(0, Math.max(1, maxCandidates));

  const routeEvaluations = await Promise.all(
    candidateFacilities.map(async (fac): Promise<ResilientCandidateRoute> => {
      const routeData = await provider.resolveRoute(originLat, originLon, fac.lat, fac.lon, fac, {
        apiKey,
        liveTrafficCongestion
      });

      // Intersect route with road graph
      const intersection = matchRouteToRoadGraph(
        routeData.decodedCoordinates,
        nodes,
        edges,
        failedSet,
        updatesMap
      );

      const routeStatus = classifyRouteViability(intersection, routeData.is_fallback);
      const urbanKm = routeData.distanceMeters / 1000;
      const effectiveSpeed = Math.round((urbanKm / (routeData.durationSeconds / 3600))) || 50;

      const mins = Math.floor(routeData.durationSeconds / 60);
      const secs = routeData.durationSeconds % 60;
      const etaStr = mins > 0 ? `${mins}m ${secs.toString().padStart(2, '0')}s` : `${secs}s`;

      let rejectionReason: string | undefined;
      if (routeStatus === 'BLOCKED') {
        rejectionReason = `Corridor contains ${intersection.blockedEdgeIds.length} impassable/collapsed road segment(s).`;
      } else if (routeStatus === 'CAUTION') {
        rejectionReason = `Corridor contains ${intersection.cautionEdgeIds.length} degraded/hazardous segment(s). Proceed with caution.`;
      }

      return {
        facilityId: fac.id,
        facilityName: fac.name,
        facilityType: fac.type,
        category: fac.category,
        traumaLevel: fac.trauma_level || 'Rapid Response Unit',
        ownership: fac.ownership,
        phone: fac.phone,
        ambulances: fac.ambulances || 8,
        bedCapacity: fac.bed_capacity ? `${fac.bed_capacity} Beds` : '150 Beds',
        greenChannelReady: Boolean(fac.green_channel_ready),
        routeStatus,
        matchingConfidence: intersection.matchingConfidence,
        source: routeData.source,
        is_live: routeData.is_live,
        is_cached: routeData.is_cached,
        is_fallback: routeData.is_fallback,
        traffic_mode: routeData.traffic_mode ?? (routeData.is_live ? 'LIVE_TRAFFIC' : 'STATIC_OR_MODELED'),
        routing_mode: routeData.routing_mode ?? (routeData.is_fallback ? 'GEODESIC_APPROXIMATION' : 'ROAD_NETWORK_ROUTING'),
        distanceKm: `${urbanKm.toFixed(2)} km`,
        rawDistanceKm: urbanKm,
        estimatedDuration: etaStr,
        durationSeconds: routeData.durationSeconds,
        speedKmh: effectiveSpeed,
        trafficState: routeData.trafficState,
        blockedSegmentsCount: intersection.blockedEdgeIds.length,
        cautionSegmentsCount: intersection.cautionEdgeIds.length,
        totalIntersectedSegments: intersection.intersectedEdgeIds.length,
        blockedSegmentIds: intersection.blockedEdgeIds,
        cautionSegmentIds: intersection.cautionEdgeIds,
        polyline: routeData.polyline,
        decodedCoordinates: routeData.decodedCoordinates,
        cachedAt: routeData.cachedAt,
        rejectionReason
      };
    })
  );

  // Rank routes by resilience
  const rankedRoutes = rankResilientRoutes(routeEvaluations);

  let selectedRoute: ResilientCandidateRoute | null = null;
  // A blocked route is never selected if a viable, caution, or uncertain route exists
  const bestCandidate = rankedRoutes[0] || null;
  if (bestCandidate && bestCandidate.routeStatus !== 'BLOCKED') {
    selectedRoute = bestCandidate;
  } else if (bestCandidate && bestCandidate.routeStatus === 'BLOCKED') {
    // Check if ALL are blocked
    const nonBlocked = rankedRoutes.filter(r => r.routeStatus !== 'BLOCKED');
    if (nonBlocked.length > 0) {
      selectedRoute = nonBlocked[0]!;
    } else {
      selectedRoute = null; // No viable route exists
    }
  }

  const viableCount = rankedRoutes.filter(r => r.routeStatus === 'VIABLE').length;
  const cautionCount = rankedRoutes.filter(r => r.routeStatus === 'CAUTION').length;
  const blockedCount = rankedRoutes.filter(r => r.routeStatus === 'BLOCKED').length;
  const uncertainCount = rankedRoutes.filter(r => r.routeStatus === 'MATCHING_UNCERTAIN').length;

  const corridorStatus: RouteViabilityStatus | 'NO_VIABLE_ROUTE' = selectedRoute
    ? selectedRoute.routeStatus
    : 'NO_VIABLE_ROUTE';

  const summary = selectedRoute
    ? `Resilient route to ${selectedRoute.facilityName} selected (${selectedRoute.routeStatus}, ETA: ${selectedRoute.estimatedDuration}, distance: ${selectedRoute.distanceKm}). Evaluated ${rankedRoutes.length} candidates (${viableCount} viable, ${cautionCount} caution, ${blockedCount} blocked, ${uncertainCount} uncertain). Source: ${selectedRoute.source}.`
    : `CRITICAL ALERT: All ${rankedRoutes.length} evaluated emergency routes are BLOCKED by disaster infrastructure failures. Zero viable corridors found. Immediate civil engineering clearance required.`;

  const analysisResult: ResilientRoutingAnalysisResult = {
    cityId,
    snapshotVersion,
    scenarioId,
    hazard,
    intensity,
    origin: {
      roadId,
      roadName,
      lat: originLat,
      lon: originLon
    },
    totalCandidatesEvaluated: rankedRoutes.length,
    viableCount,
    cautionCount,
    blockedCount,
    uncertainCount,
    selectedRoute,
    corridorStatus,
    routes: rankedRoutes,
    summary,
    scenarioCacheHit: false,
    timestamp: Date.now()
  };

  scenarioRouteCache.set(cacheKey, analysisResult);
  return analysisResult;
}
