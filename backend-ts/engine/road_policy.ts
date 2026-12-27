import * as turf from '@turf/turf';
import { GraphEdge, GraphNode } from './types.js';

/**
 * Universal Municipal Road Ingestion Policy Engine (Stage 9.4)
 * Authoritative specification of eligible vs excluded road classes,
 * central-cluster detection, coverage grid metrics, and road class distribution.
 * ZERO CITY-SPECIFIC HARDCODING. ZERO MAIN-ROAD-ONLY RESTRICTIONS.
 */

export const ELIGIBLE_HIGHWAY_CLASSES = new Set([
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'unclassified',
  'residential',
  'service',
  'living_street',
  'road',
  'motorway_link',
  'trunk_link',
  'primary_link',
  'secondary_link',
  'tertiary_link',
  'track' // Included when public / vehicular access is permitted
]);

export const EXCLUDED_HIGHWAY_CLASSES = new Set([
  'footway',
  'path',
  'steps',
  'cycleway',
  'bridleway',
  'corridor',
  'pedestrian',
  'construction',
  'proposed',
  'raceway',
  'escape',
  'abandoned',
  'busway'
]);

export const EXCLUDED_ACCESS_CONDITIONS = new Set([
  'private',
  'no'
]);

export type CentralClusterClassification = 'COMPLETE' | 'PARTIAL' | 'TRUNCATED' | 'CENTRAL_ONLY';

export interface RoadClassDistribution {
  motorway: number;
  trunk: number;
  primary: number;
  secondary: number;
  tertiary: number;
  unclassified: number;
  residential: number;
  service: number;
  living_street: number;
  track: number;
  links: number;
  other_eligible: number;
}

export interface CentralClusterAuditResult {
  classification: CentralClusterClassification;
  coverageRatioPct: number;
  municipalCentroid: [number, number];
  roadCentroid: [number, number];
  distanceCentroidKm: number;
  municipalBbox: [number, number, number, number];
  roadBbox: [number, number, number, number];
  bboxSpanRatio: number;
  totalMunicipalCells: number;
  coveredMunicipalCells: number;
  details: string;
}

export class RoadPolicyEngine {
  /**
   * Determine whether an OSM way is an eligible public vehicular/drivable road
   */
  public static isEligibleWay(tags: Record<string, string>): {
    eligible: boolean;
    reason?: string;
    highwayClass?: string;
  } {
    if (!tags || !tags.highway) {
      return { eligible: false, reason: 'MISSING_HIGHWAY_TAG' };
    }

    if (tags.area==='yes') return {eligible:false,reason:'EXCLUDED_AREA'};
    const hw = tags.highway.toLowerCase().trim();

    // 1. Explicitly excluded non-vehicular/pedestrian infrastructure
    if (EXCLUDED_HIGHWAY_CLASSES.has(hw)) {
      return { eligible: false, reason: `EXCLUDED_HIGHWAY_CLASS_${hw.toUpperCase()}` };
    }

    // 2. Access control exclusions (e.g. private gated roads without public easement)
    if (tags.access && EXCLUDED_ACCESS_CONDITIONS.has(tags.access.toLowerCase().trim())) {
      // Exclude only if not marked as public utility or emergency
      if (!['yes','designated'].includes(tags.emergency || '')) {
        return { eligible: false, reason: 'EXCLUDED_ACCESS_RESTRICTED' };
      }
    }

    // 3. Track policy: eligible if passable or public access
    if (hw === 'track') {
      const tracktype = tags.tracktype || '';
      const surface = tags.surface || '';
      const access = tags.access || '';
      // Allow grade1, grade2, paved, or public access tracks
      const isDrivable = tracktype === 'grade1' || tracktype === 'grade2' ||
                         surface === 'paved' || surface === 'asphalt' ||
                         surface === 'gravel' || surface === 'concrete' ||
                         access === 'yes' || access === 'permissive';
      if (!isDrivable && tracktype && tracktype !== 'grade1' && tracktype !== 'grade2') {
        return { eligible: false, reason: 'EXCLUDED_IMPASSABLE_TRACK' };
      }
    }

    // 4. Check against universal eligible classes
    if (ELIGIBLE_HIGHWAY_CLASSES.has(hw)) {
      return { eligible: true, highwayClass: hw };
    }

    // Fallback for compound or link classes
    if (hw.endsWith('_link') && ELIGIBLE_HIGHWAY_CLASSES.has(hw.replace('_link', ''))) {
      return { eligible: true, highwayClass: hw };
    }

    return { eligible: false, reason: `UNRECOGNIZED_HIGHWAY_CLASS_${hw}` };
  }

  /**
   * Compute normalized road class distribution across an array of graph edges
   */
  public static computeDistribution(edges: any[]): RoadClassDistribution {
    const dist: RoadClassDistribution = {
      motorway: 0,
      trunk: 0,
      primary: 0,
      secondary: 0,
      tertiary: 0,
      unclassified: 0,
      residential: 0,
      service: 0,
      living_street: 0,
      track: 0,
      links: 0,
      other_eligible: 0
    };

    for (const edge of edges) {
      const hw = (edge.highway_class || edge.highway || edge.type || '').toLowerCase();
      if (hw.endsWith('_link')) {
        dist.links++;
      } else if (hw === 'motorway') {
        dist.motorway++;
      } else if (hw === 'trunk') {
        dist.trunk++;
      } else if (hw === 'primary') {
        dist.primary++;
      } else if (hw === 'secondary') {
        dist.secondary++;
      } else if (hw === 'tertiary') {
        dist.tertiary++;
      } else if (hw === 'unclassified') {
        dist.unclassified++;
      } else if (hw === 'residential') {
        dist.residential++;
      } else if (hw === 'service') {
        dist.service++;
      } else if (hw === 'living_street') {
        dist.living_street++;
      } else if (hw === 'track') {
        dist.track++;
      } else if (hw.includes('primary') || hw.includes('secondary') || hw.includes('residential')) {
        dist.residential++;
      } else {
        dist.other_eligible++;
      }
    }

    return dist;
  }

  /**
   * Universal Bounding Box Normalizer
   * Accepts both [minLon, minLat, maxLon, maxLat] and [minLat, minLon, maxLat, maxLon]
   * and returns canonical GeoJSON [minLon, minLat, maxLon, maxLat].
   */
  public static normalizeBbox(bbox: [number, number, number, number] | number[]): [number, number, number, number] {
    if (!bbox || bbox.length < 4) return [0, 0, 0, 0];
    const [c0, c1, c2, c3] = bbox;
    // In India / generic coordinates:
    // If c0 > c1 (lon > lat for India where lon 68-98 > lat 8-37),
    // it is already [minLon, minLat, maxLon, maxLat]
    if (c0 > c1) {
      return [
        Math.min(c0, c2),
        Math.min(c1, c3),
        Math.max(c0, c2),
        Math.max(c1, c3)
      ];
    } else {
      // It is [minLat, minLon, maxLat, maxLon]
      return [
        Math.min(c1, c3),
        Math.min(c0, c2),
        Math.max(c1, c3),
        Math.max(c0, c2)
      ];
    }
  }

  /**
   * Perform spatial cluster and coverage audit:
   * Detects whether road network is COMPLETE across municipal polygon,
   * TRUNCATED, PARTIAL, or CENTRAL_ONLY.
   */
  public static auditCoverageAndCluster(
    boundaryPolygon: any,
    boundaryBbox: [number, number, number, number],
    edges: any[],
    nodes: Record<string, any>,
    cellSizeKm: number = 1.0
  ): CentralClusterAuditResult {
    const normMuniBbox = RoadPolicyEngine.normalizeBbox(boundaryBbox);
    const [bMinLon, bMinLat, bMaxLon, bMaxLat] = normMuniBbox;
    const muniWidth = Math.max(0.001, bMaxLon - bMinLon);
    const muniHeight = Math.max(0.001, bMaxLat - bMinLat);

    let rMinLon = 180, rMinLat = 90, rMaxLon = -180, rMaxLat = -90;
    let sumLon = 0, sumLat = 0, pointCount = 0;

    const midLat = Math.max(-85, Math.min(85, (bMinLat + bMaxLat) / 2));
    
    // Cap grid dimensions to at most ~30x30 cells for rapid, safe evaluation
    let effCellSizeKm = cellSizeKm;
    const spanLonKm = muniWidth * 111.0 * Math.max(0.1, Math.cos(midLat * (Math.PI / 180)));
    const spanLatKm = muniHeight * 111.0;
    const maxDimensionKm = Math.max(spanLonKm, spanLatKm);
    if (maxDimensionKm / effCellSizeKm > 30) {
      effCellSizeKm = maxDimensionKm / 30;
    }

    const dLat = Math.max(0.001, effCellSizeKm / 111.0);
    const dLon = Math.max(0.001, Math.abs(effCellSizeKm / (111.0 * Math.cos(midLat * (Math.PI / 180)))));
    const coveredCells = new Set<string>();

    for (const edge of edges) {
      const s = nodes[edge.source];
      const t = nodes[edge.target];
      const coords: [number, number][] = [];

      if (s && typeof s.lon === 'number' && typeof s.lat === 'number') {
        coords.push([s.lon, s.lat]);
      }
      if (t && typeof t.lon === 'number' && typeof t.lat === 'number') {
        coords.push([t.lon, t.lat]);
      }
      if (edge.polyline && Array.isArray(edge.polyline)) {
        for (const p of edge.polyline) {
          if (Array.isArray(p) && p.length >= 2 && typeof p[0] === 'number' && typeof p[1] === 'number') {
            coords.push([p[0], p[1]]);
          }
        }
      }

      for (const [lon, lat] of coords) {
        if (lon < rMinLon) rMinLon = lon;
        if (lon > rMaxLon) rMaxLon = lon;
        if (lat < rMinLat) rMinLat = lat;
        if (lat > rMaxLat) rMaxLat = lat;

        sumLon += lon;
        sumLat += lat;
        pointCount++;

        const col = Math.floor((lon - bMinLon) / dLon);
        const row = Math.floor((lat - bMinLat) / dLat);
        coveredCells.add(`${col}_${row}`);
      }
    }

    const roadBbox: [number, number, number, number] = pointCount > 0
      ? [rMinLon, rMinLat, rMaxLon, rMaxLat]
      : [bMinLon, bMinLat, bMinLon, bMinLat];

    const roadWidth = Math.max(0, roadBbox[2] - roadBbox[0]);
    const roadHeight = Math.max(0, roadBbox[3] - roadBbox[1]);
    const bboxSpanRatio = Math.min(1.0, (roadWidth * roadHeight) / (muniWidth * muniHeight));

    // Calculate municipal cells
    let municipalCells = 0;
    let coveredMuniCells = 0;

    for (let lon = bMinLon; lon <= bMaxLon; lon += dLon) {
      for (let lat = bMinLat; lat <= bMaxLat; lat += dLat) {
        const pt = turf.point([lon + dLon / 2, lat + dLat / 2]);
        let inMuni = false;
        try {
          inMuni = boundaryPolygon ? turf.booleanPointInPolygon(pt, boundaryPolygon) : true;
        } catch {
          inMuni = true;
        }

        if (inMuni) {
          municipalCells++;
          const col = Math.floor((lon - bMinLon) / dLon);
          const row = Math.floor((lat - bMinLat) / dLat);
          if (coveredCells.has(`${col}_${row}`)) {
            coveredMuniCells++;
          }
        }
      }
    }

    const coverageRatioPct = municipalCells > 0
      ? Number(((coveredMuniCells / municipalCells) * 100).toFixed(1))
      : 0;

    // Centroids
    const muniCentroidLon = (bMinLon + bMaxLon) / 2;
    const muniCentroidLat = (bMinLat + bMaxLat) / 2;
    const roadCentroidLon = pointCount > 0 ? sumLon / pointCount : muniCentroidLon;
    const roadCentroidLat = pointCount > 0 ? sumLat / pointCount : muniCentroidLat;

    const centroidDistKm = turf.distance(
      turf.point([muniCentroidLon, muniCentroidLat]),
      turf.point([roadCentroidLon, roadCentroidLat]),
      { units: 'kilometers' }
    );

    let classification: CentralClusterClassification = 'COMPLETE';
    let details = 'Road network provides comprehensive coverage across municipal boundary.';

    if (edges.length === 0) {
      classification = 'TRUNCATED';
      details = 'No road corridors found.';
    } else if (bboxSpanRatio < 0.25 && coverageRatioPct < 30) {
      classification = 'CENTRAL_ONLY';
      details = `Roads are concentrated in a tight central cluster (${(bboxSpanRatio * 100).toFixed(1)}% bbox span, ${coverageRatioPct}% cell coverage).`;
    } else if (coverageRatioPct < 40 || bboxSpanRatio < 0.40) {
      classification = 'TRUNCATED';
      details = `Road network is truncated relative to municipal boundary (${coverageRatioPct}% cell coverage).`;
    } else if (coverageRatioPct < 70) {
      classification = 'PARTIAL';
      details = `Road network provides partial coverage (${coverageRatioPct}% municipal cells covered). Natural unmapped terrain (water/hills) may exist.`;
    } else {
      classification = 'COMPLETE';
      details = `Full municipal coverage confirmed (${coverageRatioPct}% municipal cells covered).`;
    }

    return {
      classification,
      coverageRatioPct,
      municipalCentroid: [muniCentroidLon, muniCentroidLat],
      roadCentroid: [roadCentroidLon, roadCentroidLat],
      distanceCentroidKm: Number(centroidDistKm.toFixed(2)),
      municipalBbox: boundaryBbox,
      roadBbox,
      bboxSpanRatio: Number(bboxSpanRatio.toFixed(3)),
      totalMunicipalCells: municipalCells,
      coveredMunicipalCells: coveredMuniCells,
      details
    };
  }

  /**
   * Audit road bounding box against municipal bounding box
   */
  public static auditBbox(
    boundaryBbox: [number, number, number, number],
    roadBbox: [number, number, number, number]
  ): { valid: boolean; issues: string[] } {
    const issues: string[] = [];
    const [bMinLon, bMinLat, bMaxLon, bMaxLat] = RoadPolicyEngine.normalizeBbox(boundaryBbox);
    const [rMinLon, rMinLat, rMaxLon, rMaxLat] = RoadPolicyEngine.normalizeBbox(roadBbox);

    // Check latitude/longitude ranges
    if (rMinLon < -180 || rMaxLon > 180 || rMinLat < -90 || rMaxLat > 90) {
      issues.push(`Road bbox out of geodetic bounds: [${roadBbox.join(', ')}]`);
    }

    // Check intersection
    const noOverlap = (rMaxLon < bMinLon || rMinLon > bMaxLon || rMaxLat < bMinLat || rMinLat > bMaxLat);
    if (noOverlap) {
      issues.push(`Road geometry completely disconnected from municipal boundary.`);
    }

    return {
      valid: issues.length === 0,
      issues
    };
  }
}
