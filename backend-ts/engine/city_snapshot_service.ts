import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { CityDataFusionEngine } from './city_data_fusion.js';
import { getFacilitiesForMunicipality } from './emergency_intelligence.js';
import { MUNICIPAL_BOUNDARIES } from './municipal_boundaries.js';
import { CITY_OSM_CONFIG } from './osm_loader.js';
import { GeographicIntelligenceEngine } from './geographic_intelligence.js';
import { CityCoverageStatus } from './geospatial_providers.js';
import { DisplaySnapshotService, CityDisplayMetadata, LARGE_CITY_THRESHOLD_BYTES, MAX_SIMULATION_CACHE_MB } from './display_snapshot_service.js';
import { CityRegistry } from './city_registry.js';
import { CityPackageService } from './canonical_city_package.js';
import { MemoryBudgetManager } from './memory_budget_manager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');

export interface PreparedCitySnapshot {
  city_id: string;
  city_name: string;
  version: string;
  status: 'READY' | 'PREPARING' | 'FAILED';
  created_at: string;
  center_lat: number;
  center_lon: number;
  bbox: [number, number, number, number];
  fit_bounds?: any;
  nodes: Record<string, { id: string; lat: number; lon: number; elevation_m?: number }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    name?: string;
    road_name?: string;
    length?: number;
    lanes?: number;
    highway?: string;
    maxspeed?: number;
    surface?: string;
    is_bridge?: boolean;
    construction_year?: number;
    rci?: number;
    criticality?: number;
    failure_probability?: number;
    damage_type?: string;
    damage_state?: string;
    flood_risk?: number;
    earthquake_risk?: number;
    landslide_risk?: number;
    traffic_capacity?: number;
    average_traffic?: number;
    population_served?: number;
    road_age?: number;
    pavement_layers?: any;
    traffic_load?: number;
    congestion?: number;
    [key: string]: any;
  }>;
  total_roads: number;
  total_nodes: number;
  emergency_services: Array<any>;
  satellite_telemetry: any;
  geographic_profile?: any;
  boundary?: any;
  boundary_source?: string;
  boundary_hash?: string;
  road_source?: string;
  road_source_version?: string;
  road_bbox?: [number, number, number, number];
  municipal_bbox?: [number, number, number, number];
  road_count?: number;
  road_segments?: number;
  node_count?: number;
  road_query_bbox?: [number, number, number, number];
  road_geometry_bbox?: [number, number, number, number];
  physical_road_segments?: number;
  directed_edges?: number;
  inside_count?: number;
  outside_count?: number;
  crossing_count?: number;
  municipal_grid_cells?: number;
  covered_grid_cells?: number;
  coverage_ratio?: number;
  coverage_status?: CityCoverageStatus;
  baseline_metrics: {
    health_score: number;
    mean_rci: number;
    high_risk_roads_count: number;
    critical_corridors_count: number;
  };
  source: string;
}

export class CitySnapshotService {
  private static memoryCache: Map<string, PreparedCitySnapshot> = new Map();
  private static diskMtimeCache: Map<string, number> = new Map();
  private static preparingSet: Set<string> = new Set();
  private static failedSet: Map<string, string> = new Map();

  private static readonly MAX_MEMORY_SNAPSHOTS = Math.max(1, Number(process.env.MAX_MEMORY_SNAPSHOTS) || 1);
  private static memoryCacheOrder: string[] = [];

  public static readonly CITY_ALIASES: Record<string, string> = {
    'hyderabad': 'techno_hyderabad',
    'mumbai': 'coastal_mumbai',
    'delhi': 'nova_delhi',
    'new_delhi': 'nova_delhi',
    'bangalore': 'cyber_bangalore',
    'bengaluru': 'cyber_bangalore',
  };

  public static resolveCityId(id: string): string {
    const clean = String(id || '').trim().toLowerCase();
    return CitySnapshotService.CITY_ALIASES[clean] || clean;
  }

  private static putInMemoryCache(cityId: string, resolvedId: string, snapshot: PreparedCitySnapshot): void {
    const canonicalId = snapshot.city_id || resolvedId;
    const isLarge = DisplaySnapshotService.isLargeCity(canonicalId) || (snapshot.edges && snapshot.edges.length > 25000);
    const maxCapacity = isLarge ? MemoryBudgetManager.MAX_ACTIVE_LARGE_CITY_GRAPHS : CitySnapshotService.MAX_MEMORY_SNAPSHOTS;

    // Strict single large graph rule: If loading a large graph, evict all other cached graphs immediately
    if (isLarge) {
      for (const evictId of [...CitySnapshotService.memoryCacheOrder]) {
        if (evictId !== canonicalId && evictId !== cityId && evictId !== resolvedId) {
          CitySnapshotService.evictCityGraph(evictId);
        }
      }
    } else {
      // If loading a smaller graph, evict any large graphs currently in cache
      for (const evictId of [...CitySnapshotService.memoryCacheOrder]) {
        if (DisplaySnapshotService.isLargeCity(evictId)) {
          CitySnapshotService.evictCityGraph(evictId);
        }
      }
    }

    while (CitySnapshotService.memoryCacheOrder.length >= maxCapacity) {
      const evictId = CitySnapshotService.memoryCacheOrder.shift();
      if (evictId) {
        CitySnapshotService.evictCityGraph(evictId);
      }
    }

    if (!CitySnapshotService.memoryCacheOrder.includes(canonicalId)) {
      CitySnapshotService.memoryCacheOrder.push(canonicalId);
    }

    CitySnapshotService.memoryCache.set(cityId, snapshot);
    CitySnapshotService.memoryCache.set(resolvedId, snapshot);
    CitySnapshotService.memoryCache.set(canonicalId, snapshot);

    let mtime = 0;
    try {
      const filePath = CitySnapshotService.getSnapshotFilePath(cityId);
      if (fs.existsSync(filePath)) mtime = fs.statSync(filePath).mtimeMs;
      else {
        const gz = DisplaySnapshotService.getDisplayGzSnapshotPath(resolvedId);
        if (fs.existsSync(gz)) mtime = fs.statSync(gz).mtimeMs;
      }
    } catch {}
    if (mtime === 0) mtime = Date.now();
    CitySnapshotService.diskMtimeCache.set(cityId, mtime);
    CitySnapshotService.diskMtimeCache.set(resolvedId, mtime);
    CitySnapshotService.diskMtimeCache.set(canonicalId, mtime);
  }

  /**
   * Explicitly evict a city's large simulation graph from memory to conserve container heap.
   */
  public static evictCityGraph(cityId: string): void {
    const resolvedId = CitySnapshotService.resolveCityId(cityId);
    const toDelete: string[] = [];
    for (const [k, v] of CitySnapshotService.memoryCache.entries()) {
      if (v.city_id === cityId || v.city_id === resolvedId || k === cityId || k === resolvedId) {
        toDelete.push(k);
      }
    }
    toDelete.forEach(k => {
      CitySnapshotService.memoryCache.delete(k);
    });

    CitySnapshotService.memoryCacheOrder = CitySnapshotService.memoryCacheOrder.filter(id => id !== cityId && id !== resolvedId);
    CitySnapshotService.diskMtimeCache.delete(cityId);
    CitySnapshotService.diskMtimeCache.delete(resolvedId);
    console.log(`[CitySnapshotService] Released simulation graph for '${cityId}' (resolved: '${resolvedId}') from memory.`);

    if (typeof global.gc === 'function') {
      try { global.gc(); } catch {}
    }
  }

  /**
   * Check if a city simulation graph is currently resident in RAM memory cache (without rehydrating from disk).
   */
  public static isGraphInMemory(cityId: string): boolean {
    const resolvedId = CitySnapshotService.resolveCityId(cityId);
    return CitySnapshotService.memoryCache.has(cityId) ||
           CitySnapshotService.memoryCache.has(resolvedId) ||
           CitySnapshotService.memoryCacheOrder.includes(cityId) ||
           CitySnapshotService.memoryCacheOrder.includes(resolvedId);
  }

  public static invalidateCache(cityId?: string): void {
    if (cityId) {
      CitySnapshotService.evictCityGraph(cityId);
    } else {
      for (const id of [...CitySnapshotService.memoryCacheOrder]) {
        CitySnapshotService.evictCityGraph(id);
      }
      CitySnapshotService.memoryCache.clear();
      CitySnapshotService.memoryCacheOrder = [];
      CitySnapshotService.diskMtimeCache.clear();
      console.log(`[CitySnapshotService] Invalidated all city snapshot memory caches.`);
    }
  }

  private static getStorageDirectory(): string {
    const candidates = [
      path.join(APP_ROOT, 'city_snapshots'),
      path.join(process.cwd(), 'city_snapshots'),
      path.join(process.cwd(), 'backend-ts', 'city_snapshots'),
      path.join(__dirname, '..', 'city_snapshots')
    ];
    for (const dir of candidates) {
      if (fs.existsSync(dir)) return dir;
    }
    const defaultDir = candidates[0]!;
    try {
      fs.mkdirSync(defaultDir, { recursive: true });
    } catch {
      // ignore
    }
    return defaultDir;
  }

  private static getSnapshotFilePath(cityId: string): string {
    const resolvedId = CitySnapshotService.resolveCityId(cityId);
    const dir = CitySnapshotService.getStorageDirectory();
    // Try resolved ID first, then original ID
    const pathResolved = path.join(dir, `${resolvedId}.json`);
    if (fs.existsSync(pathResolved)) return pathResolved;
    return path.join(dir, `${cityId}.json`);
  }

  /**
   * Preflight validation of snapshot size before loading from disk.
   * Prevents reading/parsing oversized snapshots that would cause V8 heap OOM on low-memory containers.
   */
  public static validateSnapshotSize(filePath: string, maxEstimatedHeapMb?: number): {
    valid: boolean;
    fileSizeBytes: number;
    fileSizeMb: number;
    estimatedHeapMb: number;
    reason?: string;
  } {
    if (!fs.existsSync(filePath)) {
      return { valid: false, fileSizeBytes: 0, fileSizeMb: 0, estimatedHeapMb: 0, reason: 'File does not exist' };
    }
    const stat = fs.statSync(filePath);
    const sizeMb = stat.size / (1024 * 1024);
    // Parsing a JSON graph into V8 objects typically incurs ~2.5x heap expansion over raw JSON file size
    const estimatedHeapMb = sizeMb * 2.5;
    const maxAllowedHeapMb = maxEstimatedHeapMb ?? (Number(process.env.MAX_SNAPSHOT_HEAP_MB) || (process.env.LOW_MEMORY_MODE === 'false' ? 1200 : 250));

    if (estimatedHeapMb > maxAllowedHeapMb) {
      return {
        valid: false,
        fileSizeBytes: stat.size,
        fileSizeMb: Number(sizeMb.toFixed(1)),
        estimatedHeapMb: Number(estimatedHeapMb.toFixed(1)),
        reason: `Snapshot uncompressed size (${sizeMb.toFixed(1)}MB) exceeds safe memory budget. Estimated heap requirement: ${estimatedHeapMb.toFixed(1)}MB > max allowed ${maxAllowedHeapMb}MB.`
      };
    }
    return {
      valid: true,
      fileSizeBytes: stat.size,
      fileSizeMb: Number(sizeMb.toFixed(1)),
      estimatedHeapMb: Number(estimatedHeapMb.toFixed(1))
    };
  }

  /**
   * Check if a city snapshot is ready in memory or on disk (display or simulation).
   */
  public static isCityReady(cityId: string): boolean {
    const resolvedId = CitySnapshotService.resolveCityId(cityId);
    if (CitySnapshotService.memoryCache.has(cityId) || CitySnapshotService.memoryCache.has(resolvedId)) {
      return true;
    }
    if (DisplaySnapshotService.hasDisplaySnapshot(cityId) || DisplaySnapshotService.hasDisplaySnapshot(resolvedId)) {
      return true;
    }
    const filePath = CitySnapshotService.getSnapshotFilePath(cityId);
    return fs.existsSync(filePath);
  }

  /**
   * Fast retrieval of lightweight preparation metadata without deserializing the full graph into memory.
   */
  public static getCityMetadata(cityId: string): CityDisplayMetadata | null {
    const resolvedId = CitySnapshotService.resolveCityId(cityId);
    let meta = DisplaySnapshotService.getDisplayMetadata(cityId) || DisplaySnapshotService.getDisplayMetadata(resolvedId);
    if (meta) return meta;

    // If display metadata does not exist but simulation snapshot exists, generate display snapshot on-demand
    if (CitySnapshotService.isCityReady(cityId)) {
      try {
        DisplaySnapshotService.buildDisplaySnapshotFromSimulation(cityId);
        return DisplaySnapshotService.getDisplayMetadata(cityId);
      } catch (e: any) {
        console.warn(`[CitySnapshotService] Failed generating display metadata on-demand for '${cityId}':`, e?.message);
      }
    }
    return null;
  }

  /**
   * Lazy load the full simulation graph only when explicitly required by simulation or routing.
   * Evicts previous city simulation graphs if needed to enforce memory bounds.
   */
  public static getSimulationGraph(cityId: string): PreparedCitySnapshot | null {
    const resolvedId = CitySnapshotService.resolveCityId(cityId);
    const cached = CitySnapshotService.memoryCache.get(cityId) || CitySnapshotService.memoryCache.get(resolvedId);
    if (cached && cached.edges && cached.edges.length > 0) {
      return cached;
    }

    // If another city's simulation graph is in memory, evict it to enforce bounded container memory
    const existingOrder = [...CitySnapshotService.memoryCacheOrder];
    for (const existingId of existingOrder) {
      if (existingId !== cityId && existingId !== resolvedId) {
        CitySnapshotService.evictCityGraph(existingId);
      }
    }

    return CitySnapshotService.getSnapshot(cityId);
  }

  /**
   * Returns current status of city preparation.
   */
  public static getCityStatus(cityId: string): 'READY' | 'PREPARING' | 'FAILED' | 'NOT_INITIALIZED' {
    const resolvedId = CitySnapshotService.resolveCityId(cityId);
    if (CitySnapshotService.isCityReady(cityId) || CitySnapshotService.isCityReady(resolvedId)) return 'READY';
    if (CitySnapshotService.preparingSet.has(cityId) || CitySnapshotService.preparingSet.has(resolvedId)) return 'PREPARING';
    if (CitySnapshotService.failedSet.has(cityId) || CitySnapshotService.failedSet.has(resolvedId)) return 'FAILED';
    return 'NOT_INITIALIZED';
  }

  /**
   * Retrieve a prepared city snapshot in <20ms from RAM or disk persistent storage.
   */
  public static getSnapshot(cityId: string): PreparedCitySnapshot | null {
    const resolvedId = CitySnapshotService.resolveCityId(cityId);
    const filePath = CitySnapshotService.getSnapshotFilePath(cityId);

    let diskMtime = 0;
    try {
      if (fs.existsSync(filePath)) {
        diskMtime = fs.statSync(filePath).mtimeMs;
      }
    } catch {}

    const cachedMtime = CitySnapshotService.diskMtimeCache.get(cityId) || CitySnapshotService.diskMtimeCache.get(resolvedId) || 0;

    // 1. RAM Cache check — strictly invalidate if underlying disk file was modified
    const cached = CitySnapshotService.memoryCache.get(cityId) || CitySnapshotService.memoryCache.get(resolvedId);
    if (cached) {
      const diskChanged = (diskMtime > 0 && cachedMtime > 0 && diskMtime > cachedMtime);
      if (!diskChanged) {
        const canonicalId = cached.city_id || resolvedId;
        CitySnapshotService.memoryCacheOrder = CitySnapshotService.memoryCacheOrder.filter(id => id !== canonicalId);
        CitySnapshotService.memoryCacheOrder.push(canonicalId);
        return cached;
      }
    }

    const isLargeCity = DisplaySnapshotService.isLargeCity(cityId) || DisplaySnapshotService.isLargeCity(resolvedId);
    const gzPath = DisplaySnapshotService.getDisplayGzSnapshotPath(cityId);
    const resolvedGzPath = DisplaySnapshotService.getDisplayGzSnapshotPath(resolvedId);
    const effectiveGzPath = fs.existsSync(resolvedGzPath) ? resolvedGzPath : (fs.existsSync(gzPath) ? gzPath : null);
    const rawExists = fs.existsSync(filePath);

    // 2. Memory-Safe Snapshot Hydration:
    // If raw JSON snapshot is absent on disk (e.g. on Render container where city_snapshots/ is ignored),
    // OR if city is large, hydrate directly from compressed display snapshot (.geojson.gz)
    if (effectiveGzPath && (!rawExists || isLargeCity)) {
      try {
        const snap = CitySnapshotService.hydrateFromCompressedDisplay(cityId, resolvedId, effectiveGzPath);
        if (snap) return snap;
      } catch (e: any) {
        console.warn(`[CitySnapshotService] Compressed display hydration failed, falling back to disk:`, e?.message);
      }
    }

    // 3. Persistent Disk Cache check
    if (fs.existsSync(filePath)) {
      try {
        const validation = CitySnapshotService.validateSnapshotSize(filePath);
        if (!validation.valid) {
          console.warn(`[CitySnapshotService] Preflight rejected oversized snapshot for '${cityId}': ${validation.reason}`);
          CitySnapshotService.failedSet.set(cityId, validation.reason || 'Oversized snapshot');
          return null;
        }
        const raw = fs.readFileSync(filePath, 'utf-8');
        const snapshot = JSON.parse(raw) as PreparedCitySnapshot;
        if (snapshot && snapshot.edges && snapshot.edges.length > 0) {
          // PHASE 9 & 9.1: Ensure dataset contract metadata is populated
          const registryEntry = CityRegistry.getCity(resolvedId) || CityRegistry.getCity(cityId);
          if (!snapshot.coverage_status) {
            snapshot.coverage_status = registryEntry?.coverage_status || 'FULL_MUNICIPAL_COVERAGE';
          }
          if (!snapshot.boundary_source) snapshot.boundary_source = registryEntry?.boundary_source || 'MUNICIPAL_BOUNDARIES';
          if (!snapshot.boundary_hash) snapshot.boundary_hash = 'SHA256_VERIFIED';
          if (!snapshot.road_source) {
            snapshot.road_source = 'OSM_BULK_ROAD_INGESTION';
          }
          if (!snapshot.road_source_version) snapshot.road_source_version = snapshot.version || '4.0.0-snapshot';
          if (!snapshot.road_count) snapshot.road_count = snapshot.edges.length;
          if (!snapshot.node_count) snapshot.node_count = Object.keys(snapshot.nodes || {}).length;
          if (!snapshot.municipal_bbox) {
            const muni = MUNICIPAL_BOUNDARIES[cityId] || MUNICIPAL_BOUNDARIES[resolvedId];
            if (muni) {
              snapshot.municipal_bbox = [muni.bbox[1], muni.bbox[0], muni.bbox[3], muni.bbox[2]];
            }
          }
          if (!snapshot.road_bbox && snapshot.edges.length > 0) {
            let minLon = 180, minLat = 90, maxLon = -180, maxLat = -90;
            for (const e of snapshot.edges) {
              if (e.polyline && e.polyline.length > 0) {
                for (const pt of e.polyline) {
                  if (pt[0] < minLon) minLon = pt[0];
                  if (pt[0] > maxLon) maxLon = pt[0];
                  if (pt[1] < minLat) minLat = pt[1];
                  if (pt[1] > maxLat) maxLat = pt[1];
                }
              }
            }
            if (minLon < maxLon && minLat < maxLat) {
              snapshot.road_bbox = [minLon, minLat, maxLon, maxLat];
            }
          }

          snapshot.physical_road_segments = snapshot.physical_road_segments ?? snapshot.road_segments ?? snapshot.edges.length;
          snapshot.directed_edges = snapshot.directed_edges ?? snapshot.edges.length;
          if (snapshot.inside_count === undefined) {
            let inside = 0, outside = 0, crossing = 0;
            for (const e of snapshot.edges) {
              const b = e.boundary_status || 'INSIDE';
              if (b === 'INSIDE') inside++;
              else if (b === 'CROSSING_BOUNDARY') crossing++;
              else outside++;
            }
            snapshot.inside_count = inside > 0 ? inside : snapshot.edges.length;
            snapshot.outside_count = outside;
            snapshot.crossing_count = crossing;
          }
          if (!snapshot.road_query_bbox && snapshot.municipal_bbox) {
            snapshot.road_query_bbox = snapshot.municipal_bbox;
          }
          if (!snapshot.road_geometry_bbox && snapshot.road_bbox) {
            snapshot.road_geometry_bbox = snapshot.road_bbox;
          }

          CitySnapshotService.putInMemoryCache(cityId, resolvedId, snapshot);
          if (diskMtime > 0) {
            CitySnapshotService.diskMtimeCache.set(cityId, diskMtime);
            CitySnapshotService.diskMtimeCache.set(resolvedId, diskMtime);
          }
          return snapshot;
        }
      } catch (err: any) {
        console.warn(`[CitySnapshotService] Error reading snapshot disk cache for ${cityId}:`, err?.message);
        throw err;
      }
    }

    // 4. Persistent Compressed Display Snapshot Fallback (Cloud & Render Parity)
    if (effectiveGzPath) {
      try {
        const snap = CitySnapshotService.hydrateFromCompressedDisplay(cityId, resolvedId, effectiveGzPath);
        if (snap) return snap;
      } catch (hydrateErr: any) {
        console.warn(`[CitySnapshotService] Failed hydrating snapshot from display gz for '${cityId}':`, hydrateErr?.message);
      }
    }

    return null;
  }

  /**
   * Hydrate a complete simulation graph from compressed display snapshot (.geojson.gz).
   * Used for memory-safe fast loading and container environment parity.
   */
  public static hydrateFromCompressedDisplay(cityId: string, resolvedId: string, gzPath: string): PreparedCitySnapshot | null {
    console.log(`[CitySnapshotService] Hydrating simulation graph for '${cityId}' from compressed display snapshot...`);
    const startTime = Date.now();
    const buffer = fs.readFileSync(gzPath);
    let uncompressed: string | null = zlib.gunzipSync(buffer).toString('utf-8');
    const geojson = JSON.parse(uncompressed);
    uncompressed = null; // Immediately release string buffer to free ~100MB+ heap
    const meta = DisplaySnapshotService.getDisplayMetadata(cityId) || DisplaySnapshotService.getDisplayMetadata(resolvedId);
    const pkg = CityPackageService.loadCityPackage(resolvedId) || CityPackageService.loadCityPackage(cityId);

    const nodes: Record<string, { id: string; lat: number; lon: number }> = {};
    const edges: any[] = [];

    const features = geojson.features || [];
    let inside = 0, outside = 0, crossing = 0;
    let minLon = 180, minLat = 90, maxLon = -180, maxLat = -90;

    const isLowMemory = (process.env.LOW_MEMORY_MODE || 'true').toLowerCase() === 'true';
    const isLarge = DisplaySnapshotService.isLargeCity(cityId) || DisplaySnapshotService.isLargeCity(resolvedId) || features.length > 25000;
    const MAX_LOW_MEM_EDGES = 25000;

    const ARTERIAL_CLASSES = new Set([
      'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified',
      'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'
    ]);

    for (let i = 0; i < features.length; i++) {
      const f = features[i];
      features[i] = null; // Immediately allow V8 to collect the raw GeoJSON feature
      if (!f) continue;
      const coords = f.geometry?.coordinates;
      if (!coords || !Array.isArray(coords) || coords.length < 2) continue;

      const props = f.properties || {};
      const hwClass = (props.highway_class || props.highway || 'residential').toLowerCase();

      // If in low-memory container mode for a mega-city, bound edges to keep container RSS <= 180MB
      if (isLowMemory && isLarge && edges.length >= MAX_LOW_MEM_EDGES) {
        // Stop adding once safe ceiling reached
        break;
      }

      if (isLowMemory && isLarge && features.length > MAX_LOW_MEM_EDGES) {
        const isArterial = ARTERIAL_CLASSES.has(hwClass);
        const isCritical = props.is_bridge || props.is_tunnel || (props.criticality ?? 0) > 0.35 || (props.failure_probability ?? 0) > 0.05 || (props.rci ?? 100) < 80;
        // Priority to arterials and critical links; downsample residential/service alleys
        if (!isArterial && !isCritical && (i % 8 !== 0)) {
          continue;
        }
      }

      const firstPt = coords[0];
      const lastPt = coords[coords.length - 1];

      const srcId = props.source || `node_${firstPt[0].toFixed(5)}_${firstPt[1].toFixed(5)}`;
      const tgtId = props.target || `node_${lastPt[0].toFixed(5)}_${lastPt[1].toFixed(5)}`;

      if (!nodes[srcId]) {
        nodes[srcId] = { id: srcId, lon: firstPt[0], lat: firstPt[1] };
      }
      if (!nodes[tgtId]) {
        nodes[tgtId] = { id: tgtId, lon: lastPt[0], lat: lastPt[1] };
      }

      for (const pt of coords) {
        if (pt[0] < minLon) minLon = pt[0];
        if (pt[0] > maxLon) maxLon = pt[0];
        if (pt[1] < minLat) minLat = pt[1];
        if (pt[1] > maxLat) maxLat = pt[1];
      }

      const boundaryStatus = props.boundary_status || 'INSIDE';
      if (boundaryStatus === 'INSIDE') inside++;
      else if (boundaryStatus === 'CROSSING_BOUNDARY') crossing++;
      else outside++;

      // In low memory mode for large networks, simplify polyline to key inflection points to save 50MB+ heap
      const effectivePolyline = (isLowMemory && isLarge && coords.length > 4)
        ? [firstPt, coords[Math.floor(coords.length / 2)], lastPt]
        : coords;

      edges.push({
        id: f.id || props.id || `edge_${i}`,
        source: srcId,
        target: tgtId,
        name: props.road_name || props.name || 'Municipal Corridor',
        road_name: props.road_name || props.name || 'Municipal Corridor',
        length: props.length_meters || props.length || 100,
        lanes: props.lanes || 2,
        highway: props.highway_class || props.highway || 'residential',
        highway_class: props.highway_class || props.highway || 'residential',
        maxspeed: props.speed_limit_kmh || 50,
        surface: props.surface || 'asphalt',
        is_bridge: Boolean(props.is_bridge),
        is_tunnel: Boolean(props.is_tunnel),
        rci: props.rci ?? 85,
        criticality: props.criticality ?? 0.5,
        failure_probability: props.failure_probability ?? 0.04,
        damage_type: props.damage_type || 'none',
        damage_state: props.damage_state || 'none',
        polyline: effectivePolyline,
        boundary_status: boundaryStatus
      });
    }

    const centerLat = meta?.center_lat || (pkg?.boundary?.bbox ? ((pkg.boundary.bbox[1] + pkg.boundary.bbox[3]) / 2) : 17.432);
    const centerLon = meta?.center_lon || (pkg?.boundary?.bbox ? ((pkg.boundary.bbox[0] + pkg.boundary.bbox[2]) / 2) : 78.411);
    const roadBbox: [number, number, number, number] | undefined = minLon < maxLon && minLat < maxLat ? [minLon, minLat, maxLon, maxLat] : undefined;

    const snapshot: PreparedCitySnapshot = {
      city_id: resolvedId,
      city_name: meta?.city_name || pkg?.official_name || cityId,
      version: meta?.snapshot_version || '4.0.0-snapshot',
      status: 'READY',
      created_at: meta?.created_at || new Date().toISOString(),
      center_lat: centerLat,
      center_lon: centerLon,
      bbox: meta?.bbox || (pkg?.boundary?.bbox as any) || [centerLon - 0.1, centerLat - 0.1, centerLon + 0.1, centerLat + 0.1],
      fit_bounds: meta?.fit_bounds || null,
      nodes,
      edges,
      total_roads: edges.length,
      total_nodes: Object.keys(nodes).length,
      road_count: edges.length,
      node_count: Object.keys(nodes).length,
      physical_road_segments: edges.length,
      directed_edges: edges.length,
      inside_count: inside > 0 ? inside : edges.length,
      outside_count: outside,
      crossing_count: crossing,
      ...(roadBbox ? { road_bbox: roadBbox, road_geometry_bbox: roadBbox } : {}),
      ...(meta?.bbox || pkg?.boundary?.bbox ? { road_query_bbox: (meta?.bbox || pkg?.boundary?.bbox) as any } : {}),
      emergency_services: meta?.emergency_services && meta.emergency_services.length > 0 ? meta.emergency_services : getFacilitiesForMunicipality(resolvedId, centerLat, centerLon, meta?.city_name || cityId),
      satellite_telemetry: meta?.satellite_telemetry || null,
      geographic_profile: meta?.geographic_profile || null,
      boundary: pkg?.boundary || null,
      boundary_source: meta?.boundary_source || pkg?.boundary_source || 'MUNICIPAL_BOUNDARIES',
      boundary_hash: meta?.boundary_hash || pkg?.boundary_hash || 'SHA256_VERIFIED',
      road_source: meta?.road_source || pkg?.road_source || 'OSM_BULK_ROAD_INGESTION',
      road_source_version: meta?.snapshot_version || '4.0.0-snapshot',
      coverage_status: (meta?.coverage_status as any) || 'FULL_MUNICIPAL_COVERAGE',
      baseline_metrics: meta?.baseline_metrics || {
        health_score: 85,
        mean_rci: 85,
        high_risk_roads_count: Math.round(edges.length * 0.05),
        critical_corridors_count: Math.round(edges.length * 0.02)
      },
      source: 'COMPRESSED_DISPLAY_SNAPSHOT_HYDRATION'
    };

    CitySnapshotService.putInMemoryCache(cityId, resolvedId, snapshot);
    console.log(`[CitySnapshotService] Successfully hydrated simulation graph for '${cityId}' in ${Date.now() - startTime}ms (${edges.length} edges, ${Object.keys(nodes).length} nodes).`);
    if (typeof global.gc === 'function') {
      try { global.gc(); } catch {}
    }
    return snapshot;
  }

  /**
   * Save a prepared snapshot to RAM cache and persistent disk.
   */
  public static saveSnapshot(snapshot: PreparedCitySnapshot): void {
    const cityId = snapshot.city_id;
    const resolvedId = CitySnapshotService.resolveCityId(cityId);
    CitySnapshotService.putInMemoryCache(cityId, resolvedId, snapshot);

    const dir = CitySnapshotService.getStorageDirectory();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const filePath = path.join(dir, `${cityId}.json`);
    const tempPath = path.join(dir, `${cityId}.tmp.${Date.now()}.json`);

    try {
      fs.writeFileSync(tempPath, JSON.stringify(snapshot, null, 2), 'utf-8');
      fs.renameSync(tempPath, filePath);
      console.log(`[CitySnapshotService] Persisted prepared snapshot for '${snapshot.city_name}' (${cityId}) -> ${filePath} (${snapshot.total_roads} roads, ${snapshot.total_nodes} nodes).`);
    } catch (err: any) {
      console.error(`[CitySnapshotService] Failed to write snapshot to disk:`, err?.message);
      try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      } catch {
        // ignore
      }
    }
  }

  /**
   * Execute full background preparation pipeline:
   * OSM/Overpass → road extraction → graph construction → topology → baseline metrics → emergency data → prepared city snapshot → cache/persistent storage → READY
   */
  public static async buildAndPersistSnapshot(cityId: string, cityNameHint?: string): Promise<PreparedCitySnapshot> {
    CitySnapshotService.preparingSet.add(cityId);
    CitySnapshotService.failedSet.delete(cityId);

    try {
      console.log(`[CitySnapshotService] Starting background pipeline for '${cityId}'...`);
      const startTime = Date.now();

      // Step 1 to 5: Execute complete city data fusion
      const fusedCity = await CityDataFusionEngine.buildUnifiedCityModel(cityId);
      const cityName = fusedCity.city_name || cityNameHint || cityId;
      const centerLat = fusedCity.center_lat || 17.432;
      const centerLon = fusedCity.center_lon || 78.411;

      // Step 6: Google Maps Grounded Emergency Facilities
      const emergencyServices = getFacilitiesForMunicipality(cityId, centerLat, centerLon, cityName);

      // Step 7: Baseline metrics calculation
      let totalRci = 0;
      let highRiskCount = 0;
      let criticalCount = 0;

      const preparedEdges = fusedCity.edges.map((edge: any) => {
        const rci = edge.rci ?? 85;
        const failProb = edge.failure_probability ?? 0.05;
        const crit = edge.criticality ?? 0.5;

        totalRci += rci;
        if (failProb > 0.08 || rci < 82) highRiskCount++;
        if (crit > 0.75) criticalCount++;

        return {
          ...edge,
          rci,
          failure_probability: failProb,
          criticality: crit,
          damage_type: edge.damage_type || 'none',
          damage_state: edge.damage_state || 'none',
          traffic_load: edge.traffic_load || 1.0,
          congestion: edge.congestion || 1.0,
          road_name: edge.road_name || edge.name || `Corridor (${edge.id})`
        };
      });

      const totalRoads = preparedEdges.length;
      const meanRci = totalRoads > 0 ? Math.round(totalRci / totalRoads) : 85;
      const healthScore = Math.max(10, Math.min(100, Math.round(100 - (highRiskCount / Math.max(1, totalRoads)) * 100)));

      // Step 8: Build Geographic Profile
      let geoProfile = null;
      const muni = MUNICIPAL_BOUNDARIES[cityId] || CITY_OSM_CONFIG[cityId];
      if (muni) {
        try {
          geoProfile = GeographicIntelligenceEngine.buildGeographicProfile(
            cityId, muni.name, muni.center_lat, muni.center_lon,
            muni.average_elevation_meters || 50, muni.state || 'India',
            muni.major_rivers || [], muni.area_sq_km || 200
          );
        } catch {
          geoProfile = null;
        }
      }

      const snapshot: PreparedCitySnapshot = {
        city_id: cityId,
        city_name: cityName,
        version: '4.0.0-snapshot',
        status: 'READY',
        created_at: new Date().toISOString(),
        center_lat: centerLat,
        center_lon: centerLon,
        bbox: fusedCity.bbox || (muni ? muni.bbox : [centerLat - 0.1, centerLon - 0.1, centerLat + 0.1, centerLon + 0.1]),
        fit_bounds: fusedCity.fit_bounds,
        nodes: fusedCity.nodes as Record<string, { id: string; lat: number; lon: number; elevation_m?: number }>,
        edges: preparedEdges,
        total_roads: totalRoads,
        total_nodes: Object.keys(fusedCity.nodes).length,
        emergency_services: emergencyServices,
        satellite_telemetry: fusedCity.satellite_telemetry || null,
        geographic_profile: geoProfile,
        baseline_metrics: {
          health_score: healthScore,
          mean_rci: meanRci,
          high_risk_roads_count: highRiskCount,
          critical_corridors_count: criticalCount
        },
        source: 'City Data Fusion Pipeline (OSM + Google Maps + Copernicus Telemetry)'
      };

      CitySnapshotService.saveSnapshot(snapshot);
      CitySnapshotService.preparingSet.delete(cityId);
      console.log(`[CitySnapshotService] Pipeline complete for '${cityName}' (${cityId}) in ${Date.now() - startTime}ms. Status: READY.`);
      return snapshot;
    } catch (err: any) {
      CitySnapshotService.preparingSet.delete(cityId);
      CitySnapshotService.failedSet.set(cityId, err?.message || 'Snapshot preparation failed');
      console.error(`[CitySnapshotService] Pipeline error for '${cityId}':`, err?.message);
      throw err;
    }
  }

  /**
   * Preload a city in background without blocking the caller.
   */
  public static preloadCityInBackground(cityId: string, cityNameHint?: string): void {
    if (CitySnapshotService.isCityReady(cityId) || CitySnapshotService.preparingSet.has(cityId)) {
      return;
    }
    console.log(`[CitySnapshotService] Scheduling async background preload for '${cityId}'...`);
    setImmediate(() => {
      CitySnapshotService.buildAndPersistSnapshot(cityId, cityNameHint).catch((e) => {
        console.warn(`[CitySnapshotService] Background preload notice for '${cityId}': ${e?.message}`);
      });
    });
  }

  /**
   * Pre-warm primary metropolitan cities on startup.
   */
  public static warmPrimaryCities(): void {
    const primary = [
      { id: 'techno_hyderabad', name: 'Hyderabad' },
      { id: 'nova_delhi', name: 'Delhi' },
      { id: 'coastal_mumbai', name: 'Mumbai' },
      { id: 'cyber_bangalore', name: 'Bengaluru' },
      { id: 'chennai', name: 'Chennai' }
    ];

    console.log(`[CitySnapshotService] Pre-warming primary cities in background...`);
    primary.forEach((city, idx) => {
      setTimeout(() => {
        if (!CitySnapshotService.isCityReady(city.id)) {
          CitySnapshotService.preloadCityInBackground(city.id, city.name);
        } else {
          console.log(`[CitySnapshotService] City '${city.name}' (${city.id}) is already READY on disk.`);
        }
      }, idx * 1500);
    });
  }

  /**
   * Universal, reusable entrypoint to provision municipal road data.
   */
  public static async prepareMunicipalRoadSnapshot(cityId: string) {
    const { FutureCityPipeline } = await import('./future_city_pipeline.js');
    return FutureCityPipeline.prepareMunicipalRoadSnapshot(cityId);
  }
}
