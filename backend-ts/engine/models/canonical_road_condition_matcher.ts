/**
 * Canonical Road Condition Geometric Matcher (Stage 8)
 * 
 * Matches external geo-referenced road condition observations to Resilio canonical road edges.
 * 
 * Matching Hierarchy & Criteria:
 * 1. Geometric Proximity: Minimum perpendicular distance from observation (lat, lon) to polyline segments.
 * 2. Road Hierarchy & Class Alignment (e.g. primary vs residential).
 * 3. Authoritative Road Name Verification via RoadNameResolver (provides bonus confidence, NEVER matches solely by name).
 * 
 * Confidence Tiers:
 * - EXACT_GEOMETRY_MATCH: Distance <= 10m AND (Road Name or Class matches) (Confidence 0.95 - 0.99)
 * - HIGH_CONFIDENCE_MATCH: Distance <= 15m (Confidence 0.85 - 0.94)
 * - PROBABLE_MATCH: Distance <= 35m (Confidence 0.65 - 0.84)
 * - UNMATCHED: Distance > 35m or no geometric intersection
 */

import { MatchConfidence } from './road_condition_types.js';
import { RoadNameResolver } from '../road_name_resolver.js';

export interface GeometricMatchResult {
  matched_road_id: string | null;
  matched_road_name: string | null;
  matched_road_class: string | null;
  match_confidence: MatchConfidence;
  distance_meters: number;
  confidence_score: number;
  is_matched: boolean;
  notes: string;
}

export class CanonicalRoadConditionMatcher {
  public static readonly EXACT_MATCH_MAX_DISTANCE_M = 10.0;
  public static readonly HIGH_CONFIDENCE_MAX_DISTANCE_M = 15.0;
  public static readonly PROBABLE_MATCH_MAX_DISTANCE_M = 35.0;

  /**
   * Match point coordinates to road network edges (convenience alias).
   */
  public static matchPointToRoadNetwork(
    obsLat: number,
    obsLon: number,
    candidateEdges: any[] = [],
    nodesMap: Record<string, { lat: number; lon: number }> = {},
    obsRoadName?: string,
    obsRoadClass?: string
  ): GeometricMatchResult {
    return this.matchObservationToCanonicalRoad(obsLat, obsLon, obsRoadName, obsRoadClass, candidateEdges, nodesMap);
  }

  /**
   * Match an observation location to a collection of canonical road edges.
   */
  public static matchObservationToCanonicalRoad(
    obsLat: number,
    obsLon: number,
    obsRoadName?: string,
    obsRoadClass?: string,
    candidateEdges: any[] = [],
    nodesMap: Record<string, { lat: number; lon: number }> = {}
  ): GeometricMatchResult {
    if (!candidateEdges || candidateEdges.length === 0) {
      return {
        matched_road_id: null,
        matched_road_name: null,
        matched_road_class: null,
        match_confidence: 'UNMATCHED',
        distance_meters: Infinity,
        confidence_score: 0.0,
        is_matched: false,
        notes: 'Candidate edge pool is empty.'
      };
    }

    let bestEdge: any = null;
    let minDistance = Infinity;
    const normalizedObsName = obsRoadName ? RoadNameResolver.normalizeName(obsRoadName) : '';

    // Fast bounding filter + segment distance check
    for (const edge of candidateEdges) {
      const coords = this.extractEdgeCoordinates(edge, nodesMap);
      if (!coords || coords.length < 2) continue;

      // Distance from point to polyline
      const dist = this.pointToPolylineDistanceMeters(obsLat, obsLon, coords);
      if (dist < minDistance) {
        minDistance = dist;
        bestEdge = edge;
      }
    }

    if (!bestEdge || minDistance > this.PROBABLE_MATCH_MAX_DISTANCE_M) {
      return {
        matched_road_id: null,
        matched_road_name: null,
        matched_road_class: null,
        match_confidence: 'UNMATCHED',
        distance_meters: Number(minDistance.toFixed(2)),
        confidence_score: 0.0,
        is_matched: false,
        notes: `Nearest road segment is ${minDistance.toFixed(1)}m away (> ${this.PROBABLE_MATCH_MAX_DISTANCE_M}m threshold).`
      };
    }

    // Name and class reinforcement
    const edgeName = bestEdge.name || bestEdge.road_name || 'Unnamed Road';
    const edgeNormName = RoadNameResolver.normalizeName(edgeName);
    const edgeClass = (bestEdge.highway || bestEdge.road_class || bestEdge.type || 'residential').toLowerCase();
    const obsClassNorm = (obsRoadClass || '').toLowerCase();

    const nameMatches = Boolean(normalizedObsName && edgeNormName && (
      edgeNormName === normalizedObsName ||
      edgeNormName.includes(normalizedObsName) ||
      normalizedObsName.includes(edgeNormName)
    ));

    const classMatches = Boolean(obsClassNorm && (
      edgeClass === obsClassNorm ||
      (edgeClass === 'trunk' && obsClassNorm === 'primary') ||
      (edgeClass === 'primary' && obsClassNorm === 'trunk')
    ));

    let matchConfidence: MatchConfidence = 'PROBABLE_MATCH';
    let confidenceScore = 0.70;

    if (minDistance <= this.EXACT_MATCH_MAX_DISTANCE_M && (nameMatches || classMatches)) {
      matchConfidence = 'EXACT_GEOMETRY_MATCH';
      confidenceScore = nameMatches ? 0.98 : 0.95;
    } else if (minDistance <= this.HIGH_CONFIDENCE_MAX_DISTANCE_M) {
      matchConfidence = 'HIGH_CONFIDENCE_MATCH';
      confidenceScore = nameMatches ? 0.94 : 0.88;
    } else {
      matchConfidence = 'PROBABLE_MATCH';
      confidenceScore = nameMatches ? 0.82 : 0.68;
    }

    return {
      matched_road_id: bestEdge.id,
      matched_road_name: edgeName,
      matched_road_class: edgeClass,
      match_confidence: matchConfidence,
      distance_meters: Number(minDistance.toFixed(2)),
      confidence_score: confidenceScore,
      is_matched: true,
      notes: `Matched to ${bestEdge.id} at ${minDistance.toFixed(1)}m (Name match: ${nameMatches}, Class match: ${classMatches}).`
    };
  }

  /**
   * Helper: Extract polyline coordinate sequence [[lat, lon], ...] from edge object or nodes map.
   */
  private static extractEdgeCoordinates(edge: any, nodesMap: Record<string, { lat: number; lon: number }>): Array<[number, number]> {
    if (edge.geometry && Array.isArray(edge.geometry.coordinates)) {
      return edge.geometry.coordinates.map((c: any) => [c[1], c[0]]); // [lat, lon]
    }
    if (edge.coordinates && Array.isArray(edge.coordinates)) {
      return edge.coordinates;
    }

    const u = nodesMap[edge.source || edge.u];
    const v = nodesMap[edge.target || edge.v];
    if (u && v && typeof u.lat === 'number' && typeof v.lat === 'number') {
      return [
        [u.lat, u.lon],
        [v.lat, v.lon]
      ];
    }

    if (typeof edge.lat === 'number' && typeof edge.lon === 'number') {
      return [
        [edge.lat, edge.lon],
        [edge.lat + 0.0001, edge.lon + 0.0001]
      ];
    }

    return [];
  }

  /**
   * Calculate minimum distance in meters from a point (lat, lon) to a polyline.
   */
  private static pointToPolylineDistanceMeters(pLat: number, pLon: number, polyline: Array<[number, number]>): number {
    let minMeters = Infinity;

    for (let i = 0; i < polyline.length - 1; i++) {
      const p1 = polyline[i];
      const p2 = polyline[i + 1];
      if (!p1 || !p2) continue;
      const dist = this.pointToSegmentDistanceMeters(pLat, pLon, p1[0], p1[1], p2[0], p2[1]);
      if (dist < minMeters) {
        minMeters = dist;
      }
    }

    return minMeters;
  }

  /**
   * Perpendicular distance in meters from point P to line segment AB (equirectangular projection).
   */
  private static pointToSegmentDistanceMeters(
    pLat: number, pLon: number,
    aLat: number, aLon: number,
    bLat: number, bLon: number
  ): number {
    const degToMetersLat = 111139.0;
    const meanLatRad = (pLat * Math.PI) / 180.0;
    const degToMetersLon = 111139.0 * Math.cos(meanLatRad);

    const px = (pLon - aLon) * degToMetersLon;
    const py = (pLat - aLat) * degToMetersLat;
    const bx = (bLon - aLon) * degToMetersLon;
    const by = (bLat - aLat) * degToMetersLat;

    const segmentLenSq = bx * bx + by * by;
    if (segmentLenSq === 0) {
      return Math.sqrt(px * px + py * py);
    }

    // Projection parameter t bounded in [0, 1]
    const t = Math.max(0, Math.min(1, (px * bx + py * by) / segmentLenSq));
    const projX = t * bx;
    const projY = t * by;

    const dx = px - projX;
    const dy = py - projY;
    return Math.sqrt(dx * dx + dy * dy);
  }
}
