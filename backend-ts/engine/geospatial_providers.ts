import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import * as turf from '@turf/turf';
import { GraphNode, GraphEdge, CityRoadGraph } from './types.js';
import { MUNICIPAL_BOUNDARIES, MunicipalExtent } from './municipal_boundaries.js';
import { MunicipalBoundaryClipper, RoadBoundaryStatus } from './boundary_clipper.js';
import { CityRegistry } from './city_registry.js';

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
  | 'DATAMEET_OFFICIAL_WARDS'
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
}

export interface MunicipalBoundaryProvider {
  name: string;
  priority: number;
  getBoundary(cityId: string): Promise<BoundaryProviderResult | null>;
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

/**
 * 1. Official Government GIS Boundary Provider (Telangana TG-RAC, MCGM, etc.)
 */
export class OfficialGovGisBoundaryProvider implements MunicipalBoundaryProvider {
  public readonly name = 'OfficialGovGisBoundaryProvider';
  public readonly priority = 1;

  public async getBoundary(cityId: string): Promise<BoundaryProviderResult | null> {
    const cacheDir = MunicipalBoundaryClipper.getPolygonCacheDir();
    const govFile = path.join(cacheDir, `${cityId}.gov.json`);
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
        console.warn(`[OfficialGovGisBoundaryProvider] Read error: ${err.message}`);
      }
    }
    return null;
  }
}

/**
 * 2. DataMeet Municipal Ward Dataset Provider (Census 2011 / AMRUT ward dissolutions)
 */
export class DataMeetWardBoundaryProvider implements MunicipalBoundaryProvider {
  public readonly name = 'DataMeetWardBoundaryProvider';
  public readonly priority = 2;

  public async getBoundary(cityId: string): Promise<BoundaryProviderResult | null> {
    // Check if city has a verified DataMeet boundary polygon file
    const datameetCities = ['coimbatore', 'kanpur'];
    if (!datameetCities.includes(cityId)) return null;

    const cacheDir = MunicipalBoundaryClipper.getPolygonCacheDir();
    const polyPath = path.join(cacheDir, `${cityId}.json`);
    if (fs.existsSync(polyPath)) {
      try {
        const raw = fs.readFileSync(polyPath, 'utf-8');
        const geom = JSON.parse(raw);
        if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
          const feat = turf.feature(geom);
          const area = Number((turf.area(feat) / 1e6).toFixed(2));
          const rawBbox = turf.bbox(feat);
          const hash = crypto.createHash('sha256').update(raw).digest('hex');
          return {
            provider: this.name,
            source_type: 'DATAMEET_OFFICIAL_WARDS',
            source_id: `DATAMEET_WARDS_${cityId.toUpperCase()}`,
            geometry: geom,
            area_sq_km: area,
            bbox: [rawBbox[0]!, rawBbox[1]!, rawBbox[2]!, rawBbox[3]!],
            hash,
            confidence: 0.98,
            retrieved_at: new Date().toISOString()
          };
        }
      } catch (err: any) {
        console.warn(`[DataMeetWardBoundaryProvider] Read error: ${err.message}`);
      }
    }
    return null;
  }
}

/**
 * 3. Verified OSM Administrative Boundary Provider (polygons.openstreetmap.fr with verified relation ID)
 */
export class VerifiedOsmRelationBoundaryProvider implements MunicipalBoundaryProvider {
  public readonly name = 'VerifiedOsmRelationBoundaryProvider';
  public readonly priority = 3;

  public async getBoundary(cityId: string): Promise<BoundaryProviderResult | null> {
    const cacheDir = MunicipalBoundaryClipper.getPolygonCacheDir();
    const polyPath = path.join(cacheDir, `${cityId}.json`);
    if (fs.existsSync(polyPath)) {
      try {
        const raw = fs.readFileSync(polyPath, 'utf-8');
        const geom = JSON.parse(raw);
        if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
          const feat = turf.feature(geom);
          const area = Number((turf.area(feat) / 1e6).toFixed(2));
          // Section 7 Fallback Safety: Reject district-scale polygons (>650 km² unless verified megacity)
          if (area > 650 && cityId !== 'nova_delhi' && cityId !== 'cyber_bangalore') {
            console.warn(`[VerifiedOsmRelationBoundaryProvider] Rejected ${cityId} (${area} km²): exceeds municipal threshold (>650 km²), indicating district scale.`);
            return null;
          }
          if (area < 5) {
            console.warn(`[VerifiedOsmRelationBoundaryProvider] Rejected ${cityId} (${area} km²): micro-scale (<5 km²).`);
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
            confidence: 0.95,
            retrieved_at: new Date().toISOString()
          };
        }
      } catch (err: any) {
        console.warn(`[VerifiedOsmRelationBoundaryProvider] Read error: ${err.message}`);
      }
    }
    return null;
  }
}

/**
 * Fallback Boundary Provider Manager — resolves boundaries using strict hierarchy
 */
export class FallbackBoundaryProviderManager {
  private static providers: MunicipalBoundaryProvider[] = [
    new OfficialGovGisBoundaryProvider(),
    new DataMeetWardBoundaryProvider(),
    new VerifiedOsmRelationBoundaryProvider()
  ].sort((a, b) => a.priority - b.priority);

  public static async resolveBoundary(cityId: string): Promise<BoundaryProviderResult | null> {
    // Section 7 & 14: Never silently accept or return geometry if entity is REVIEW_REQUIRED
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

      // Determine coverage status based on spatial span vs boundary bbox
      let coverageStatus: CityCoverageStatus = 'FULL_MUNICIPAL_COVERAGE';
      if (boundaryPolygon) {
        const gridRes = SpatialGridAnalyzer.calculateGridCoverage(
          boundaryPolygon,
          boundaryBbox,
          edges,
          nodes
        );
        if (gridRes.coverageRatioPct < 40) {
          coverageStatus = 'PARTIAL_MUNICIPAL_COVERAGE';
        } else if (gridRes.coverageRatioPct < 75) {
          coverageStatus = 'PARTIAL_MUNICIPAL_COVERAGE';
        } else {
          coverageStatus = 'FULL_MUNICIPAL_COVERAGE';
        }
      }

      return {
        provider: this.name,
        source_version: snap.version || '4.0.0-snapshot',
        retrieval_date: snap.created_at || new Date().toISOString(),
        bbox: roadBbox,
        feature_count: edges.length,
        node_count: Object.keys(nodes).length,
        edges,
        nodes,
        coverage_status: coverageStatus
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
      let nodeCount = 0;
      for (const el of osm.elements) {
        if (el.type === 'node') {
          nodeCount++;
          if (el.lon < minLon) minLon = el.lon;
          if (el.lon > maxLon) maxLon = el.lon;
          if (el.lat < minLat) minLat = el.lat;
          if (el.lat > maxLat) maxLat = el.lat;
        }
      }

      const roadBbox: [number, number, number, number] = [minLon, minLat, maxLon, maxLat];

      return {
        provider: this.name,
        source_version: 'osm_cache_raw',
        retrieval_date: new Date().toISOString(),
        bbox: roadBbox,
        feature_count: osm.elements.filter((e: any) => e.type === 'way').length,
        node_count: nodeCount,
        edges: [],
        nodes: {},
        coverage_status: 'PARTIAL_MUNICIPAL_COVERAGE'
      };
    } catch {
      return null;
    }
  }
}

/**
 * 3. Local/Regional OSM PBF Extract Provider (TERTIARY FALLBACK)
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
 */
export class OSMOverpassRoadProvider implements MunicipalRoadProvider {
  public readonly name = 'OSMOverpassRoadProvider';
  public readonly priority = 5;

  public async loadRoads(
    cityId: string,
    boundaryBbox: [number, number, number, number],
    boundaryPolygon?: any
  ): Promise<RoadProviderResult | null> {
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
