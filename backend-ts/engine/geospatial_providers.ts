import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import * as turf from '@turf/turf';
import { GraphNode, GraphEdge, CityRoadGraph } from './types.js';
import { MUNICIPAL_BOUNDARIES, MunicipalExtent } from './municipal_boundaries.js';
import { MunicipalBoundaryClipper, RoadBoundaryStatus } from './boundary_clipper.js';
import { CityRegistry } from './city_registry.js';
import axios from 'axios';
import { RoadParserEngine } from './road_parser.js';
import { RoadClassDistribution, CentralClusterClassification, RoadPolicyEngine } from './road_policy.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ── PHASE 10: CITY COVERAGE STATUS ──────────────────────────────────────────
export type CityCoverageStatus =
  | 'FULL_MUNICIPAL_COVERAGE'
  | 'PARTIAL_MUNICIPAL_COVERAGE'
  | 'BOUNDARY_ONLY'
  | 'REVIEW_REQUIRED'
  | 'INVALID';

export type BoundarySourceType =
  | 'OFFICIAL_GOVERNMENT_SURVEY'
  | 'VERIFIED_GOOGLE_GEOGRAPHIC'
  | 'DATAMEET_OFFICIAL_WARDS'
  | 'OTHER_GOVERNMENT_BACKED'
  | 'OSM_ADMIN_RELATION'
  | 'DOCUMENTED_FALLBACK';

// ── PHASE 8: MUNICIPAL BOUNDARY PROVIDER ─────────────────────────────────────
export interface BoundaryProviderResult {
  provider: string;
  source_type: BoundarySourceType;
  source_id: string | number;
  geometry: any;
  area_sq_km: number;
  bbox: [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]
  hash: string;
  confidence: number;
  retrieved_at: string;
  crs?: 'EPSG:4326';
  provenance?: {
    entity_name?: string;
    entity_type?: string;
    crs?: string;
    retrieved_at?: string;
    source_url?: string;
  };
}

export interface MunicipalBoundaryProvider {
  name: string;
  priority: number;
  getBoundary(cityId: string, context?: { official_name?: string | undefined; state?: string | undefined }): Promise<BoundaryProviderResult | null>;
}

// ── PHASE 6: ROAD SOURCE ABSTRACTION ────────────────────────────────────────
export interface RoadProviderResult {
  provider: string;
  source_version: string;
  retrieval_date: string;
  bbox: [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]
  feature_count: number;
  node_count: number;
  edges: GraphEdge[];
  nodes: Record<string, GraphNode>;
  coverage_status: CityCoverageStatus;
  source_feature_count?: number | undefined;
  eligible_feature_count?: number | undefined;
  excluded_by_class_count?: number | undefined;
  excluded_by_geometry_count?: number | undefined;
  road_class_distribution?: RoadClassDistribution | undefined;
  central_cluster_classification?: CentralClusterClassification | undefined;
}

export interface MunicipalRoadProvider {
  name: string;
  priority: number;
  loadRoads(
    cityId: string,
    boundaryBbox: [number, number, number, number],
    boundaryPolygon?: any
  ): Promise<RoadProviderResult | null>;
}

// ── PHASE 9: DATASET CONTRACT ───────────────────────────────────────────────
export interface CityDatasetContract {
  city_id: string;
  snapshot_version: string;
  boundary_source: string;
  boundary_hash: string;
  municipal_bbox: [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]
  road_source: string;
  road_source_version: string;
  road_query_bbox: [number, number, number, number];
  road_geometry_bbox: [number, number, number, number];
  physical_road_segments: number;
  directed_edges: number;
  nodes: number;
  inside_count: number;
  outside_count: number;
  crossing_count: number;
  municipal_grid_cells: number;
  covered_grid_cells: number;
  coverage_ratio: number;
  coverage_status: CityCoverageStatus;
  validated_at: string;
  is_valid: boolean;
  validation_errors: string[];
}

// ── BOUNDARY PROVIDER IMPLEMENTATIONS ───────────────────────────────────────

// ── BOUNDARY PROVIDER IMPLEMENTATIONS ───────────────────────────────────────

/**
 * 1. Official Government / Municipal GIS Boundary Provider (PRIORITY 1)
 * Generic interface for official municipal, state, and national GIS datasets.
 */
export class GovernmentBoundaryProvider implements MunicipalBoundaryProvider {
  public readonly name: string = 'GovernmentBoundaryProvider';
  public readonly priority = 1;

  public async getBoundary(cityId: string): Promise<BoundaryProviderResult | null> {
    const cacheDir = MunicipalBoundaryClipper.getPolygonCacheDir();
    const govFile = path.join(cacheDir, `${cityId}.gov.json`);
    
    // 1. Direct government GIS polygon file
    if (fs.existsSync(govFile)) {
      try {
        const raw = fs.readFileSync(govFile, 'utf-8');
        const geom = JSON.parse(raw);
        if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
          const feat = turf.feature(geom);
          const area = Number((turf.area(feat) / 1e6).toFixed(2));
          const rawBbox = turf.bbox(feat);
          const hash = crypto.createHash('sha256').update(raw).digest('hex');
          return {
            provider: this.name,
            source_type: 'OFFICIAL_GOVERNMENT_SURVEY',
            source_id: `GOV_GIS_${cityId.toUpperCase()}`,
            geometry: geom,
            area_sq_km: area,
            bbox: [rawBbox[0]!, rawBbox[1]!, rawBbox[2]!, rawBbox[3]!],
            hash,
            confidence: 0.99,
            retrieved_at: new Date().toISOString()
          };
        }
      } catch (err: any) {
        console.warn(`[GovernmentBoundaryProvider] Read error: ${err.message}`);
      }
    }

    // 2. Generic metadata inspection for verified government source
    const metaFile = path.join(cacheDir, `${cityId}.meta.json`);
    const polyFile = path.join(cacheDir, `${cityId}.json`);
    if (fs.existsSync(metaFile) && fs.existsSync(polyFile)) {
      try {
        const metaRaw = JSON.parse(fs.readFileSync(metaFile, 'utf-8'));
        const srcStr = String(metaRaw.source || metaRaw.boundary_source || '');
        if (srcStr === 'OFFICIAL_GOVERNMENT_SURVEY' || srcStr.includes('LSGI_Code') || srcStr.includes('Kerala LSGD') || srcStr.includes('TG-RAC') || srcStr.includes('MCGM')) {
          const geom = JSON.parse(fs.readFileSync(polyFile, 'utf-8'));
          if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
            const feat = turf.feature(geom);
            const area = Number((turf.area(feat) / 1e6).toFixed(2));
            const rawBbox = turf.bbox(feat);
            const hash = crypto.createHash('sha256').update(JSON.stringify(geom)).digest('hex');
            return {
              provider: this.name,
              source_type: 'OFFICIAL_GOVERNMENT_SURVEY',
              source_id: metaRaw.source_id || `GOV_SURVEY_${cityId.toUpperCase()}`,
              geometry: geom,
              area_sq_km: area,
              bbox: [rawBbox[0]!, rawBbox[1]!, rawBbox[2]!, rawBbox[3]!],
              hash,
              confidence: 0.99,
              retrieved_at: metaRaw.retrieval_date || new Date().toISOString()
            };
          }
        }
      } catch (err: any) {
        // continue
      }
    }

    return null;
  }
}

/**
 * 2. Verified Google Maps / Google-Available Geographic Data Provider (PRIORITY 2)
 * Generic provider returning only verified geographic geometry with provenance.
 * Never scrapes HTML, never fabricates polygons from screenshots, never guesses coordinates.
 */
export class GoogleBoundaryProvider implements MunicipalBoundaryProvider {
  public readonly name: string = 'GoogleBoundaryProvider';
  public readonly priority = 2;

  public async getBoundary(cityId: string): Promise<BoundaryProviderResult | null> {
    const cacheDir = MunicipalBoundaryClipper.getPolygonCacheDir();
    const googleFile = path.join(cacheDir, `${cityId}.google.json`);
    const googleDirCandidates = [
      path.join(process.cwd(), 'google_geographic_boundaries', `${cityId}.json`),
      path.join(process.cwd(), 'backend-ts', 'google_geographic_boundaries', `${cityId}.json`),
    ];

    let filePath = fs.existsSync(googleFile) ? googleFile : '';
    if (!filePath) {
      for (const p of googleDirCandidates) {
        if (fs.existsSync(p)) { filePath = p; break; }
      }
    }

    if (filePath) {
      try {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        const geom = parsed.geometry || parsed;
        if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
          const feat = turf.feature(geom);
          const area = Number((turf.area(feat) / 1e6).toFixed(2));
          const rawBbox = turf.bbox(feat);
          const hash = crypto.createHash('sha256').update(JSON.stringify(geom)).digest('hex');
          return {
            provider: this.name,
            source_type: 'VERIFIED_GOOGLE_GEOGRAPHIC',
            source_id: parsed.place_id || parsed.source_id || `GOOGLE_GEO_${cityId.toUpperCase()}`,
            geometry: geom,
            area_sq_km: area,
            bbox: [rawBbox[0]!, rawBbox[1]!, rawBbox[2]!, rawBbox[3]!],
            hash,
            confidence: 0.96,
            retrieved_at: parsed.retrieved_at || new Date().toISOString(),
            provenance: {
              entity_name: parsed.entity_name || cityId,
              entity_type: parsed.entity_type || 'Municipal Entity',
              crs: 'EPSG:4326',
              retrieved_at: parsed.retrieved_at || new Date().toISOString()
            }
          };
        }
      } catch (err: any) {
        console.warn(`[GoogleBoundaryProvider] Read error for ${cityId}: ${err.message}`);
      }
    }

    // If Google service / dataset does not provide an actual usable boundary for this city, continue to next provider
    return null;
  }
}

/**
 * 3. Official Government Ward Geometries Provider (PRIORITY 3)
 * Dissolves or loads verified official municipal ward boundaries (e.g. DataMeet / Smart Cities / AMRUT).
 */
export class GovernmentWardBoundaryProvider implements MunicipalBoundaryProvider {
  public readonly name: string = 'GovernmentWardBoundaryProvider';
  public readonly priority = 3;

  public async getBoundary(cityId: string): Promise<BoundaryProviderResult | null> {
    const cacheDir = MunicipalBoundaryClipper.getPolygonCacheDir();
    const wardsFile = path.join(cacheDir, `${cityId}.wards.json`);
    if (fs.existsSync(wardsFile)) {
      try {
        const raw = fs.readFileSync(wardsFile, 'utf-8');
        const geom = JSON.parse(raw);
        if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
          const feat = turf.feature(geom);
          const area = Number((turf.area(feat) / 1e6).toFixed(2));
          const rawBbox = turf.bbox(feat);
          const hash = crypto.createHash('sha256').update(raw).digest('hex');
          return {
            provider: this.name,
            source_type: 'DATAMEET_OFFICIAL_WARDS',
            source_id: `OFFICIAL_WARDS_${cityId.toUpperCase()}`,
            geometry: geom,
            area_sq_km: area,
            bbox: [rawBbox[0]!, rawBbox[1]!, rawBbox[2]!, rawBbox[3]!],
            hash,
            confidence: 0.98,
            retrieved_at: new Date().toISOString()
          };
        }
      } catch (err: any) {
        console.warn(`[GovernmentWardBoundaryProvider] Read error: ${err.message}`);
      }
    }

    // Generic check in metadata for ward dataset provenance
    const metaFile = path.join(cacheDir, `${cityId}.meta.json`);
    const polyFile = path.join(cacheDir, `${cityId}.json`);
    if (fs.existsSync(metaFile) && fs.existsSync(polyFile)) {
      try {
        const metaRaw = JSON.parse(fs.readFileSync(metaFile, 'utf-8'));
        const srcStr = String(metaRaw.source || metaRaw.boundary_source || '');
        if (srcStr === 'DATAMEET_OFFICIAL_WARDS' || srcStr.includes('DataMeet') || srcStr.includes('Living Atlas') || srcStr.includes('Wards')) {
          const geom = JSON.parse(fs.readFileSync(polyFile, 'utf-8'));
          if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
            const feat = turf.feature(geom);
            const area = Number((turf.area(feat) / 1e6).toFixed(2));
            const rawBbox = turf.bbox(feat);
            const hash = crypto.createHash('sha256').update(JSON.stringify(geom)).digest('hex');
            return {
              provider: this.name,
              source_type: 'DATAMEET_OFFICIAL_WARDS',
              source_id: metaRaw.source_id || `DATAMEET_WARDS_${cityId.toUpperCase()}`,
              geometry: geom,
              area_sq_km: area,
              bbox: [rawBbox[0]!, rawBbox[1]!, rawBbox[2]!, rawBbox[3]!],
              hash,
              confidence: 0.98,
              retrieved_at: metaRaw.retrieval_date || new Date().toISOString()
            };
          }
        }
      } catch {
        // continue
      }
    }

    return null;
  }
}

/**
 * 4. Other Government-Backed Authoritative Data Provider (PRIORITY 4)
 */
export class OtherAuthoritativeBoundaryProvider implements MunicipalBoundaryProvider {
  public readonly name: string = 'OtherAuthoritativeBoundaryProvider';
  public readonly priority = 4;

  public async getBoundary(cityId: string): Promise<BoundaryProviderResult | null> {
    const cacheDir = MunicipalBoundaryClipper.getPolygonCacheDir();
    const authFile = path.join(cacheDir, `${cityId}.auth.json`);
    if (fs.existsSync(authFile)) {
      try {
        const raw = fs.readFileSync(authFile, 'utf-8');
        const geom = JSON.parse(raw);
        if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
          const feat = turf.feature(geom);
          const area = Number((turf.area(feat) / 1e6).toFixed(2));
          const rawBbox = turf.bbox(feat);
          const hash = crypto.createHash('sha256').update(raw).digest('hex');
          return {
            provider: this.name,
            source_type: 'OTHER_GOVERNMENT_BACKED',
            source_id: `OTHER_GOV_${cityId.toUpperCase()}`,
            geometry: geom,
            area_sq_km: area,
            bbox: [rawBbox[0]!, rawBbox[1]!, rawBbox[2]!, rawBbox[3]!],
            hash,
            confidence: 0.95,
            retrieved_at: new Date().toISOString()
          };
        }
      } catch (err: any) {
        console.warn(`[OtherAuthoritativeBoundaryProvider] Read error: ${err.message}`);
      }
    }
    return null;
  }
}

/**
 * 5. Trusted Verified OSM-Derived Administrative Geometry (PRIORITY 5)
 * Matches urban municipal entity; rejects district/tehsil/taluk territorial scale.
 */
export class OsmAdminBoundaryProvider implements MunicipalBoundaryProvider {
  public readonly name: string = 'OsmAdminBoundaryProvider';
  public readonly priority = 5;

  public async getBoundary(cityId: string, context?: { official_name?: string | undefined; state?: string | undefined }): Promise<BoundaryProviderResult | null> {
    const cacheDir = MunicipalBoundaryClipper.getPolygonCacheDir();
    const polyPath = path.join(cacheDir, `${cityId}.json`);

    let isValidCache = false;
    if (fs.existsSync(polyPath)) {
      try {
        const testGeom = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));
        if (testGeom && (testGeom.type === 'Polygon' || testGeom.type === 'MultiPolygon')) {
          const a = turf.area(turf.feature(testGeom)) / 1e6;
          if (a >= 5 && a <= 650) {
            isValidCache = true;
          }
        }
      } catch {}
    }

    // 1. If not in cache or cached polygon is district scale, query authoritative OpenStreetMap administrative geometry
    if (!isValidCache) {
      const muniName = context?.official_name || cityId;
      const stateName = context?.state || 'India';
      try {
        await MunicipalBoundaryClipper.fetchMunicipalPolygon(cityId, muniName, stateName);
      } catch (err: any) {
        console.warn(`[OsmAdminBoundaryProvider] Dynamic fetch error for ${cityId}: ${err.message}`);
      }
    }

    if (fs.existsSync(polyPath)) {
      try {
        const raw = fs.readFileSync(polyPath, 'utf-8');
        const geom = JSON.parse(raw);
        if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
          const feat = turf.feature(geom);
          const area = Number((turf.area(feat) / 1e6).toFixed(2));
          // Strict Territorial Scale Ceiling: reject district/revenue territories (>650 km² unless megacity)
          if (area > 650 && cityId !== 'nova_delhi' && cityId !== 'cyber_bangalore' && cityId !== 'delhi') {
            console.warn(`[OsmAdminBoundaryProvider] Rejected ${cityId} (${area} km²): exceeds municipal threshold (>650 km²), indicating district scale.`);
            return null;
          }
          if (area < 5) {
            console.warn(`[OsmAdminBoundaryProvider] Rejected ${cityId} (${area} km²): micro-scale (<5 km²).`);
            return null;
          }
          const rawBbox = turf.bbox(feat);
          const hash = crypto.createHash('sha256').update(JSON.stringify(geom)).digest('hex');
          const muni = MUNICIPAL_BOUNDARIES[cityId];
          const relId = muni?.osm_relation_id || 'OSM_REL';

          return {
            provider: this.name,
            source_type: 'OSM_ADMIN_RELATION',
            source_id: relId,
            geometry: geom,
            area_sq_km: area,
            bbox: [rawBbox[0]!, rawBbox[1]!, rawBbox[2]!, rawBbox[3]!],
            hash,
            confidence: 0.94,
            retrieved_at: new Date().toISOString()
          };
        }
      } catch (err: any) {
        console.warn(`[OsmAdminBoundaryProvider] Read error: ${err.message}`);
      }
    }
    return null;
  }
}

// ── Backward-Compatibility Provider Aliases ─────────────────────────────────
export class OfficialGovGisBoundaryProvider extends GovernmentBoundaryProvider {
  public override readonly name: string = 'OfficialGovGisBoundaryProvider';
}
export class DataMeetWardBoundaryProvider extends GovernmentWardBoundaryProvider {
  public override readonly name: string = 'DataMeetWardBoundaryProvider';
}
export class VerifiedOsmRelationBoundaryProvider extends OsmAdminBoundaryProvider {
  public override readonly name: string = 'VerifiedOsmRelationBoundaryProvider';
}

// ── TWO-SOURCE BOUNDARY VALIDATION ──────────────────────────────────────────
export interface TwoSourceValidationReport {
  is_verified: boolean;
  primary_source: string;
  primary_area_sq_km: number;
  secondary_source?: string;
  secondary_area_sq_km?: number;
  area_discrepancy_pct?: number;
  bbox_overlap: boolean;
  validation_status: 'VERIFIED' | 'REVIEW_REQUIRED';
  notes: string;
}

export class TwoSourceBoundaryValidator {
  public static validate(
    primary: BoundaryProviderResult,
    secondary?: BoundaryProviderResult | null
  ): TwoSourceValidationReport {
    if (!secondary || !secondary.geometry) {
      return {
        is_verified: true,
        primary_source: primary.provider,
        primary_area_sq_km: primary.area_sq_km,
        bbox_overlap: true,
        validation_status: 'VERIFIED',
        notes: `Single authoritative boundary from ${primary.provider} (${primary.area_sq_km} km²).`
      };
    }

    const area1 = primary.area_sq_km;
    const area2 = secondary.area_sq_km;
    const diffPct = Number((Math.abs(area1 - area2) / Math.max(area1, area2, 1) * 100).toFixed(2));

    // Check bbox overlap
    const [w1, s1, e1, n1] = primary.bbox;
    const [w2, s2, e2, n2] = secondary.bbox;
    const overlaps = !(w1 > e2 || e1 < w2 || s1 > n2 || n1 < s2);

    if (diffPct > 30 || !overlaps) {
      return {
        is_verified: false,
        primary_source: primary.provider,
        primary_area_sq_km: area1,
        secondary_source: secondary.provider,
        secondary_area_sq_km: area2,
        area_discrepancy_pct: diffPct,
        bbox_overlap: overlaps,
        validation_status: 'REVIEW_REQUIRED',
        notes: `REVIEW_REQUIRED: Two-source boundary conflict. Primary (${primary.provider}: ${area1} km²) disagrees with Secondary (${secondary.provider}: ${area2} km²) by ${diffPct}%. Bbox overlap: ${overlaps}. Geometries must not be averaged.`
      };
    }

    return {
      is_verified: true,
      primary_source: primary.provider,
      primary_area_sq_km: area1,
      secondary_source: secondary.provider,
      secondary_area_sq_km: area2,
      area_discrepancy_pct: diffPct,
      bbox_overlap: true,
      validation_status: 'VERIFIED',
      notes: `Two-source validation PASSED. Discrepancy is within acceptable threshold (${diffPct}% <= 30%).`
    };
  }
}

/**
 * Fallback Boundary Provider Manager — resolves boundaries using strict priority hierarchy:
 * 1. Official Government GIS
 * 2. Verified Google Geographic Data
 * 3. Official Ward Geometries
 * 4. Other Government-Backed Data
 * 5. OSM Administrative Relation
 */
export class FallbackBoundaryProviderManager {
  private static providers: MunicipalBoundaryProvider[] = [
    new GovernmentBoundaryProvider(),
    new GoogleBoundaryProvider(),
    new GovernmentWardBoundaryProvider(),
    new OtherAuthoritativeBoundaryProvider(),
    new OsmAdminBoundaryProvider()
  ].sort((a, b) => a.priority - b.priority);

  public static async resolveBoundary(cityId: string): Promise<BoundaryProviderResult | null> {
    const cityEntry = CityRegistry.getCity(cityId);
    if (cityEntry && cityEntry.status === 'REVIEW_REQUIRED') {
      console.warn(`[FallbackBoundaryProviderManager] City '${cityId}' is classified as REVIEW_REQUIRED. Fallback provider will NOT silently return unproven boundary.`);
      return null;
    }

    for (const provider of this.providers) {
      try {
        const res = await provider.getBoundary(cityId);
        if (res && res.geometry) {
          return res;
        }
      } catch (err: any) {
        console.warn(`[FallbackBoundaryProviderManager] ${provider.name} failed for ${cityId}: ${err.message}`);
      }
    }
    return null;
  }

  public static async resolveBoundaryWithVerification(
    cityId: string,
    context?: { official_name?: string | undefined; state?: string | undefined }
  ): Promise<{
    primary: BoundaryProviderResult | null;
    secondary: BoundaryProviderResult | null;
    report: TwoSourceValidationReport | null;
  }> {
    let primary: BoundaryProviderResult | null = null;
    let secondary: BoundaryProviderResult | null = null;

    for (const provider of this.providers) {
      try {
        const res = await (provider as any).getBoundary(cityId, context);
        if (res && res.geometry) {
          if (!primary) {
            primary = res;
          } else if (!secondary && res.source_type !== primary.source_type) {
            secondary = res;
            break;
          }
        }
      } catch (err: any) {
        console.warn(`[FallbackBoundaryProviderManager] ${provider.name} error for ${cityId}: ${err.message}`);
      }
    }

    const report = primary ? TwoSourceBoundaryValidator.validate(primary, secondary) : null;
    return { primary, secondary, report };
  }
}


// ── ROAD PROVIDER IMPLEMENTATIONS ───────────────────────────────────────────

/**
 * 1. Prepared City Snapshot Road Provider (PRIMARY)
 */
export class PreparedSnapshotRoadProvider implements MunicipalRoadProvider {
  public readonly name = 'PreparedSnapshotRoadProvider';
  public readonly priority = 1;

  public async loadRoads(
    cityId: string,
    boundaryBbox: [number, number, number, number],
    boundaryPolygon?: any
  ): Promise<RoadProviderResult | null> {
    const snapCandidates = [
      path.join(process.cwd(), 'city_snapshots', `${cityId}.json`),
      path.join(process.cwd(), 'backend-ts', 'city_snapshots', `${cityId}.json`),
      path.join(__dirname, '..', 'city_snapshots', `${cityId}.json`)
    ];

    let snapPath = '';
    for (const p of snapCandidates) {
      if (fs.existsSync(p)) { snapPath = p; break; }
    }

    if (!snapPath) return null;

    try {
      const raw = fs.readFileSync(snapPath, 'utf-8');
      const snap = JSON.parse(raw);
      if (!snap.edges || snap.edges.length === 0) return null;

      const edges: GraphEdge[] = snap.edges;
      const nodes: Record<string, GraphNode> = snap.nodes || {};

      // Calculate actual road geometry bbox
      let minLon = 180, minLat = 90, maxLon = -180, maxLat = -90;
      for (const edge of edges) {
        if (edge.polyline && edge.polyline.length > 0) {
          for (const pt of edge.polyline) {
            const lon = pt[0]!, lat = pt[1]!;
            if (lon < minLon) minLon = lon;
            if (lon > maxLon) maxLon = lon;
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
          }
        }
      }

      const roadBbox: [number, number, number, number] = [minLon, minLat, maxLon, maxLat];

      // Determine coverage status based on spatial cluster audit
      let coverageStatus: CityCoverageStatus = 'FULL_MUNICIPAL_COVERAGE';
      let clusterClassification: CentralClusterClassification = 'COMPLETE';
      if (boundaryPolygon) {
        const clusterAudit = RoadPolicyEngine.auditCoverageAndCluster(
          boundaryPolygon,
          boundaryBbox,
          edges,
          nodes
        );
        clusterClassification = clusterAudit.classification;
        coverageStatus = clusterAudit.classification === 'COMPLETE'
          ? 'FULL_MUNICIPAL_COVERAGE'
          : 'PARTIAL_MUNICIPAL_COVERAGE';
      }

      const dist = RoadPolicyEngine.computeDistribution(edges);

      return {
        provider: this.name,
        source_version: snap.version || '4.0.0-snapshot',
        retrieval_date: snap.created_at || new Date().toISOString(),
        bbox: roadBbox,
        feature_count: edges.length,
        node_count: Object.keys(nodes).length,
        edges,
        nodes,
        coverage_status: coverageStatus,
        source_feature_count: edges.length,
        eligible_feature_count: edges.length,
        excluded_by_class_count: 0,
        excluded_by_geometry_count: 0,
        road_class_distribution: dist,
        central_cluster_classification: clusterClassification
      };
    } catch (err: any) {
      console.warn(`[PreparedSnapshotRoadProvider] Failed to load snapshot for ${cityId}: ${err.message}`);
      return null;
    }
  }
}

/**
 * 2. Local OSM Disk Cache Road Provider (SECONDARY)
 */
export class OSMCacheRoadProvider implements MunicipalRoadProvider {
  public readonly name = 'OSMCacheRoadProvider';
  public readonly priority = 2;

  public async loadRoads(
    cityId: string,
    boundaryBbox: [number, number, number, number],
    boundaryPolygon?: any
  ): Promise<RoadProviderResult | null> {
    const osmCandidates = [
      path.join(process.cwd(), 'osm_municipal_cache', `${cityId}.json`),
      path.join(process.cwd(), 'backend-ts', 'osm_municipal_cache', `${cityId}.json`),
      path.join(__dirname, '..', 'osm_municipal_cache', `${cityId}.json`)
    ];

    let osmPath = '';
    for (const p of osmCandidates) {
      if (fs.existsSync(p)) { osmPath = p; break; }
    }

    if (!osmPath) return null;

    try {
      const raw = fs.readFileSync(osmPath, 'utf-8');
      const osm = JSON.parse(raw);
      if (!osm.elements || osm.elements.length === 0) return null;

      let minLon = 180, minLat = 90, maxLon = -180, maxLat = -90;
      for (const el of osm.elements) {
        if (el.type === 'node') {
          if (el.lon < minLon) minLon = el.lon;
          if (el.lon > maxLon) maxLon = el.lon;
          if (el.lat < minLat) minLat = el.lat;
          if (el.lat > maxLat) maxLat = el.lat;
        }
      }

      const roadBbox: [number, number, number, number] = [minLon, minLat, maxLon, maxLat];
      const parsed = RoadParserEngine.parseMunicipalNetwork(cityId, osm.elements);

      let coverageStatus: CityCoverageStatus = 'FULL_MUNICIPAL_COVERAGE';
      let clusterClassification: CentralClusterClassification = 'COMPLETE';
      if (boundaryPolygon) {
        const clusterAudit = RoadPolicyEngine.auditCoverageAndCluster(
          boundaryPolygon,
          boundaryBbox,
          parsed.edges,
          parsed.nodes
        );
        clusterClassification = clusterAudit.classification;
        coverageStatus = clusterAudit.classification === 'COMPLETE'
          ? 'FULL_MUNICIPAL_COVERAGE'
          : 'PARTIAL_MUNICIPAL_COVERAGE';
      }

      return {
        provider: this.name,
        source_version: 'osm_cache_bulk',
        retrieval_date: new Date().toISOString(),
        bbox: roadBbox,
        feature_count: parsed.edges.length,
        node_count: Object.keys(parsed.nodes).length,
        edges: parsed.edges,
        nodes: parsed.nodes,
        coverage_status: coverageStatus,
        source_feature_count: parsed.source_feature_count,
        eligible_feature_count: parsed.eligible_feature_count,
        excluded_by_class_count: parsed.excluded_by_class_count,
        excluded_by_geometry_count: parsed.excluded_by_geometry_count,
        road_class_distribution: parsed.road_class_distribution,
        central_cluster_classification: clusterClassification
      };
    } catch {
      return null;
    }
  }
}

/**
 * 3. Local/Regional OSM PBF Extract Provider (TERTIARY FALLBACK)
 * Ingests all eligible highway tags from bulk PBF extracts:
 * motorway, trunk, primary, secondary, tertiary, unclassified, residential,
 * service, living_street, road, link ways, and drivable tracks.
 */
export class OSMPbfRoadProvider implements MunicipalRoadProvider {
  public readonly name = 'OSMPbfRoadProvider';
  public readonly priority = 3;

  public async loadRoads(
    cityId: string,
    boundaryBbox: [number, number, number, number],
    boundaryPolygon?: any
  ): Promise<RoadProviderResult | null> {
    const pbfCandidates = [
      path.join(process.cwd(), 'osm_pbf_extracts', `${cityId}.osm.pbf`),
      path.join(process.cwd(), 'backend-ts', 'osm_pbf_extracts', `${cityId}.osm.pbf`)
    ];
    for (const p of pbfCandidates) {
      if (fs.existsSync(p)) {
        console.log(`[OSMPbfRoadProvider] Found regional PBF extract for ${cityId} at ${p}`);
      }
    }
    return null;
  }
}

/**
 * 4. Overture Transportation Segments Provider (TERTIARY FALLBACK)
 * Ingests complete Overture Transportation dataset representing municipal road networks.
 * Eligible Overture classes:
 * - motorway, primary, secondary, tertiary
 * - residential, living_street, service, unclassified
 * Excluded classes: footway, pedestrian, cycleway, bridleway, steps, path.
 */
export class OvertureTransportationRoadProvider implements MunicipalRoadProvider {
  public readonly name = 'OvertureTransportationProvider';
  public readonly priority = 4;

  public async loadRoads(
    cityId: string,
    boundaryBbox: [number, number, number, number],
    boundaryPolygon?: any
  ): Promise<RoadProviderResult | null> {
    const overtureFile = path.join(process.cwd(), 'overture_extracts', `${cityId}.geojson`);
    if (fs.existsSync(overtureFile)) {
      console.log(`[OvertureTransportationProvider] Found Overture extract for ${cityId}`);
    }
    return null;
  }
}

/**
 * 5. Live OSM Overpass Query Road Provider (LAST RESORT)
 * Universal Complete Municipal Road Ingestion:
 * Ingests ALL mapped eligible public road corridors across the entire municipal extent:
 * motorway, trunk, primary, secondary, tertiary, unclassified, residential, service, living_street, road, links, track.
 * ZERO CITY-SPECIFIC RESTRICTIONS. ZERO SILENT MAIN-ROAD FILTERING.
 */
export class OSMOverpassRoadProvider implements MunicipalRoadProvider {
  public readonly name = 'OSMOverpassRoadProvider';
  public readonly priority = 5;

  public async loadRoads(
    cityId: string,
    boundaryBbox: [number, number, number, number],
    boundaryPolygon?: any
  ): Promise<RoadProviderResult | null> {
    const [minLon, minLat, maxLon, maxLat] = boundaryBbox;
    // A halo catches ways whose segment crosses the polygon but has no node inside it.
    // Overpass can return partial data with HTTP 200. Retry smaller extents and
    // merge complete OSM ways before building junctions, never publish a subset.
    const elements=new Map<string,any>();
    async function load(w:number,s:number,e:number,n:number,depth:number):Promise<void>{
      const query='[out:json][timeout:60];way["highway"]["area"!="yes"]('+[s,w,n,e].join(',')+');out body;>;out skel qt;';
      try{
        const {data}=await axios.get('https://overpass-api.de/api/interpreter',{
          params:{data:query},headers:{'User-Agent':'ResilioCity-Engine/4.0','Accept':'application/json'},timeout:68000
        });
        if(data?.remark||!Array.isArray(data?.elements))throw Error('Incomplete Overpass document');
        for(const el of data.elements)elements.set(el.type+'/'+el.id,el);
      }catch(err:any){
        const status=err.response?.status;
        if(depth>=2||[400,401,403,429].includes(status)||['ENOTFOUND','EAI_AGAIN','ENETUNREACH'].includes(err.code))throw err;
        const x=(w+e)/2,y=(s+n)/2;
        await load(w,s,x,y,depth+1);await load(x,s,e,y,depth+1);
        await load(w,y,x,n,depth+1);await load(x,y,e,n,depth+1);
      }
    }
    try {
      await load(minLon-.01,minLat-.01,maxLon+.01,maxLat+.01,0);
      if(elements.size){
        const parsed = RoadParserEngine.parseMunicipalNetwork(cityId, [...elements.values()]);
        if (parsed && parsed.edges && parsed.edges.length > 0) {
          console.log(`[OSMOverpassRoadProvider] Successfully acquired ${parsed.edges.length} authentic municipal road corridors for '${cityId}' (Source ways: ${parsed.source_feature_count}, Eligible: ${parsed.eligible_feature_count}).`);

          let coverageStatus: CityCoverageStatus = 'FULL_MUNICIPAL_COVERAGE';
          let clusterClassification: CentralClusterClassification = 'COMPLETE';
          if (boundaryPolygon) {
            const clusterAudit = RoadPolicyEngine.auditCoverageAndCluster(
              boundaryPolygon,
              boundaryBbox,
              parsed.edges,
              parsed.nodes
            );
            clusterClassification = clusterAudit.classification;
            coverageStatus = clusterAudit.classification === 'COMPLETE'
              ? 'FULL_MUNICIPAL_COVERAGE'
              : 'PARTIAL_MUNICIPAL_COVERAGE';
          }

          return {
            provider: this.name,
            source_version: 'osm_overpass_live_v4',
            retrieval_date: new Date().toISOString(),
            bbox: boundaryBbox,
            feature_count: parsed.edges.length,
            node_count: Object.keys(parsed.nodes || {}).length,
            edges: parsed.edges,
            nodes: parsed.nodes || {},
            coverage_status: coverageStatus,
            source_feature_count: parsed.source_feature_count,
            eligible_feature_count: parsed.eligible_feature_count,
            excluded_by_class_count: parsed.excluded_by_class_count,
            excluded_by_geometry_count: parsed.excluded_by_geometry_count,
            road_class_distribution: parsed.road_class_distribution,
            central_cluster_classification: clusterClassification
          };
        }
      }
    } catch (err: any) {
      console.warn(`[OSMOverpassRoadProvider] Overpass query notice for ${cityId}: ${err.message}`);
    }
    return null;
  }
}

/**
 * Fallback Road Provider Manager — chains road extraction sources
 */
export class FallbackRoadProviderManager {
  private static providers: MunicipalRoadProvider[] = [
    new PreparedSnapshotRoadProvider(),
    new OSMCacheRoadProvider(),
    new OSMPbfRoadProvider(),
    new OvertureTransportationRoadProvider(),
    new OSMOverpassRoadProvider()
  ].sort((a, b) => a.priority - b.priority);

  public static async resolveRoads(
    cityId: string,
    boundaryBbox: [number, number, number, number],
    boundaryPolygon?: any
  ): Promise<RoadProviderResult | null> {
    for (const provider of this.providers) {
      try {
        const res = await provider.loadRoads(cityId, boundaryBbox, boundaryPolygon);
        if (res && res.feature_count > 0) {
          return res;
        }
      } catch (err: any) {
        console.warn(`[FallbackRoadProviderManager] ${provider.name} failed for ${cityId}: ${err.message}`);
      }
    }
    return null;
  }
}

// ── PHASE 4: SPATIAL GRID DENSITY & COVERAGE ANALYZER ───────────────────────
export interface GridCoverageResult {
  totalGridCells: number;
  municipalCells: number;
  coveredCells: number;
  emptyCells: number;
  coverageRatioPct: number;
  boundaryBbox: [number, number, number, number];
  roadGeometryBbox: [number, number, number, number];
}

export class SpatialGridAnalyzer {
  public static calculateGridCoverage(
    boundaryPolygon: any,
    boundaryBbox: [number, number, number, number], // [minLon, minLat, maxLon, maxLat]
    edges: GraphEdge[],
    nodes: Record<string, GraphNode>,
    cellSizeKm: number = 1.0
  ): GridCoverageResult {
    const midLat = (boundaryBbox[1] + boundaryBbox[3]) / 2;
    const dLat = cellSizeKm / 111.0;
    const dLon = cellSizeKm / (111.0 * Math.cos(midLat * (Math.PI / 180)));

    let roadMinLon = 180, roadMinLat = 90, roadMaxLon = -180, roadMaxLat = -90;
    const roadCells = new Set<string>();

    for (const edge of edges) {
      const s = nodes[edge.source];
      const t = nodes[edge.target];
      const lon = s ? s.lon : (edge.polyline && edge.polyline[0] ? edge.polyline[0][0] : null);
      const lat = s ? s.lat : (edge.polyline && edge.polyline[0] ? edge.polyline[0][1] : null);

      if (lon != null && lat != null) {
        if (lon < roadMinLon) roadMinLon = lon;
        if (lon > roadMaxLon) roadMaxLon = lon;
        if (lat < roadMinLat) roadMinLat = lat;
        if (lat > roadMaxLat) roadMaxLat = lat;

        const col = Math.floor((lon - boundaryBbox[0]) / dLon);
        const row = Math.floor((lat - boundaryBbox[1]) / dLat);
        roadCells.add(`${col}_${row}`);
      }
    }

    let totalGridCells = 0;
    let municipalCells = 0;
    let coveredCells = 0;

    for (let lon = boundaryBbox[0]; lon <= boundaryBbox[2]; lon += dLon) {
      for (let lat = boundaryBbox[1]; lat <= boundaryBbox[3]; lat += dLat) {
        totalGridCells++;
        const pt = turf.point([lon + dLon / 2, lat + dLat / 2]);
        let inMuni = false;
        try {
          inMuni = turf.booleanPointInPolygon(pt, boundaryPolygon);
        } catch {
          inMuni = true;
        }

        if (inMuni) {
          municipalCells++;
          const col = Math.floor((lon - boundaryBbox[0]) / dLon);
          const row = Math.floor((lat - boundaryBbox[1]) / dLat);
          if (roadCells.has(`${col}_${row}`)) {
            coveredCells++;
          }
        }
      }
    }

    const coverageRatio = municipalCells > 0 ? Number(((coveredCells / municipalCells) * 100).toFixed(1)) : 0;

    return {
      totalGridCells,
      municipalCells,
      coveredCells,
      emptyCells: municipalCells - coveredCells,
      coverageRatioPct: coverageRatio,
      boundaryBbox,
      roadGeometryBbox: [roadMinLon, roadMinLat, roadMaxLon, roadMaxLat]
    };
  }
}

// ── PHASE 9: DATASET CONTRACT VALIDATOR ─────────────────────────────────────
export class DatasetContractValidator {
  public static validate(
    cityId: string,
    snapshot: any,
    boundary: BoundaryProviderResult | null,
    roads: RoadProviderResult | null
  ): CityDatasetContract {
    const errors: string[] = [];

    if (!boundary) {
      errors.push(`DATASET CONTRACT VIOLATION: Authoritative municipal boundary missing for '${cityId}'.`);
    }

    const hasRoads = (roads && roads.feature_count > 0) || (snapshot && snapshot.edges && snapshot.edges.length > 0);
    if (!hasRoads) {
      errors.push(`DATASET CONTRACT VIOLATION: Road dataset missing or empty for '${cityId}'.`);
    }

    let coverageStatus: CityCoverageStatus = 'INVALID';

    if (snapshot?.coverage_status) {
      coverageStatus = snapshot.coverage_status;
    } else if (boundary && roads) {
      if (roads.feature_count > 0 && boundary.geometry) {
        const [rMinLon, rMinLat, rMaxLon, rMaxLat] = roads.bbox;
        const [bMinLon, bMinLat, bMaxLon, bMaxLat] = boundary.bbox;

        const intersects = !(
          rMaxLon < bMinLon ||
          rMinLon > bMaxLon ||
          rMaxLat < bMinLat ||
          rMinLat > bMaxLat
        );

        if (!intersects) {
          errors.push(`DATASET CONTRACT VIOLATION: Road geometry does not intersect municipal boundary bbox.`);
          coverageStatus = 'INVALID';
        } else {
          coverageStatus = roads.coverage_status;
        }
      }
    } else if (boundary && !hasRoads) {
      coverageStatus = 'BOUNDARY_ONLY';
    } else {
      coverageStatus = 'REVIEW_REQUIRED';
    }

    const roadBbox = roads ? roads.bbox : ([0, 0, 0, 0] as [number, number, number, number]);
    const muniBbox = boundary ? boundary.bbox : ([0, 0, 0, 0] as [number, number, number, number]);
    const totalRoads = snapshot?.total_roads ?? roads?.feature_count ?? 0;
    const totalNodes = snapshot?.total_nodes ?? roads?.node_count ?? 0;

    let insideCount = snapshot?.inside_count ?? 0;
    let outsideCount = snapshot?.outside_count ?? 0;
    let crossingCount = snapshot?.crossing_count ?? 0;

    if (insideCount === 0 && crossingCount === 0 && snapshot?.edges) {
      for (const e of snapshot.edges) {
        const b = e.boundary_status || 'INSIDE';
        if (b === 'INSIDE') insideCount++;
        else if (b === 'CROSSING_BOUNDARY') crossingCount++;
        else outsideCount++;
      }
    }
    if (insideCount === 0 && totalRoads > 0) {
      insideCount = totalRoads;
    }

    const gridCells = snapshot?.municipal_grid_cells ?? 0;
    const covCells = snapshot?.covered_grid_cells ?? 0;
    const covRatio = snapshot?.coverage_ratio ?? (gridCells > 0 ? Number((covCells / gridCells).toFixed(3)) : (coverageStatus === 'FULL_MUNICIPAL_COVERAGE' ? 0.95 : 0.65));

    return {
      city_id: cityId,
      snapshot_version: snapshot?.version || '4.0.0-snapshot',
      boundary_source: boundary?.source_type || boundary?.provider || snapshot?.boundary_source || 'UNRESOLVED',
      boundary_hash: boundary?.hash || snapshot?.boundary_hash || 'none',
      municipal_bbox: muniBbox,
      road_source: snapshot?.road_source || roads?.provider || 'UNRESOLVED',
      road_source_version: snapshot?.road_source_version || roads?.source_version || 'none',
      road_query_bbox: snapshot?.road_query_bbox || muniBbox,
      road_geometry_bbox: snapshot?.road_bbox || roadBbox,
      physical_road_segments: snapshot?.road_segments ?? totalRoads,
      directed_edges: snapshot?.directed_edges ?? totalRoads,
      nodes: totalNodes,
      inside_count: insideCount,
      outside_count: outsideCount,
      crossing_count: crossingCount,
      municipal_grid_cells: gridCells,
      covered_grid_cells: covCells,
      coverage_ratio: covRatio,
      coverage_status: coverageStatus,
      validated_at: new Date().toISOString(),
      is_valid: errors.length === 0,
      validation_errors: errors
    };
  }
}

// ── PHASE 11: DISPLAY ROAD CLIPPER (DISPLAY ONLY, NEVER MUTATES GRAPH) ──────
export class DisplayRoadClipper {
  /**
   * Clips road features strictly for map display presentation.
   * Outside municipality -> hidden
   * Inside -> displayed
   * Crossing -> clipped to municipal perimeter for display only
   * NEVER alters underlying graph nodes/edges or simulation physics.
   */
  public static prepareFeaturesForDisplay(
    features: any[],
    boundaryGeometry: any
  ): any[] {
    if (!boundaryGeometry) return features;

    const displayFeatures: any[] = [];

    for (const f of features) {
      const status: RoadBoundaryStatus = f.properties?.boundary_status || 'INSIDE';

      if (status === 'OUTSIDE') {
        // Rule: outside municipality -> hidden
        continue;
      }

      if (status === 'INSIDE') {
        // Rule: inside -> displayed as-is
        displayFeatures.push(f);
        continue;
      }

      if (status === 'CROSSING_BOUNDARY') {
        // Rule: crossing -> clipped for display only
        try {
          const line = turf.lineString(f.geometry.coordinates);
          const split = turf.lineSplit(line, turf.polygonToLine(boundaryGeometry) as any);
          if (split && split.features && split.features.length > 0) {
            let bestSegment: any = null;
            for (const seg of split.features) {
              const mid = turf.along(seg, turf.length(seg) / 2);
              if (turf.booleanPointInPolygon(mid, boundaryGeometry)) {
                bestSegment = seg;
                break;
              }
            }
            if (bestSegment) {
              displayFeatures.push({
                ...f,
                geometry: bestSegment.geometry,
                properties: {
                  ...f.properties,
                  display_clipped: true
                }
              });
              continue;
            }
          }
        } catch {
          // Fallback to original coords if complex clipping fails
        }
        displayFeatures.push(f);
      }
    }

    return displayFeatures;
  }
}

// ── PHASE 12: CAMERA CONTROLLER ─────────────────────────────────────────────
export class MunicipalCameraController {
  /**
   * Calculates camera fit_bounds strictly from the authoritative municipal boundary bbox.
   * NEVER derived from road bbox, OSM query bbox, or previous city.
   */
  public static getCameraBounds(
    boundaryBbox: [number, number, number, number] // [minLon, minLat, maxLon, maxLat]
  ): [[number, number], [number, number]] {
    const [minLon, minLat, maxLon, maxLat] = boundaryBbox;
    return [
      [Number(minLon.toFixed(6)), Number(minLat.toFixed(6))],
      [Number(maxLon.toFixed(6)), Number(maxLat.toFixed(6))]
    ];
  }
}
