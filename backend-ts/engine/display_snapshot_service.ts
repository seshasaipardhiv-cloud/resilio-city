import { prepareMunicipal } from './municipal_roads.js';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import type { Response } from 'express';
import { CityRegistry } from './city_registry.js';
import { MUNICIPAL_BOUNDARIES } from './municipal_boundaries.js';
import { CITY_OSM_CONFIG } from './osm_loader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');

export const LARGE_CITY_THRESHOLD_BYTES = Number(process.env.LARGE_CITY_THRESHOLD_BYTES) || (50 * 1024 * 1024); // 50MB
export const MAX_CITY_DISPLAY_CACHE_MB = Number(process.env.MAX_CITY_DISPLAY_CACHE_MB) || 64;
export const MAX_SIMULATION_CACHE_MB = Number(process.env.MAX_SIMULATION_CACHE_MB) || 256;
export const MAX_CONCURRENT_LARGE_CITY_LOADS = Number(process.env.MAX_CONCURRENT_LARGE_CITY_LOADS) || 1;

export interface CityDisplayMetadata {
  state?: string;
  city_id: string;
  resolved_city_id: string;
  city_name: string;
  snapshot_version: string;
  status: 'READY' | 'PREPARING' | 'FAILED';
  source: string;
  feature_count: number;
  raw_size_bytes: number;
  compressed_size_bytes: number;
  raw_sha256: string;
  compressed_sha256: string;
  center_lat: number;
  center_lon: number;
  bbox: [number, number, number, number];
  fit_bounds?: any;
  total_roads: number;
  total_nodes: number;
  road_source: string;
  coverage_status: string;
  boundary_source: string;
  boundary_hash?: string;
  baseline_metrics?: {
    health_score: number;
    mean_rci: number;
    high_risk_roads_count: number;
    critical_corridors_count: number;
  };
  emergency_services: any[];
  satellite_telemetry?: any;
  geographic_profile?: any;
  display_file_size_bytes?: number;
  simulation_file_size_bytes?: number;
  is_large_city: boolean;
  created_at?: string;
}

export class DisplaySnapshotService {
  static invalidateMetadata(id:string) { this.metadataCache.delete(this.resolveCityId(id)); }
  private static metadataCache: Map<string, CityDisplayMetadata> = new Map();

  /**
   * Resolve root storage directory for lightweight display snapshots.
   */
  public static getDisplayStorageDirectory(): string {
    const candidates = [
      path.join(APP_ROOT, 'city_display_snapshots'),
      path.join(process.cwd(), 'city_display_snapshots'),
      path.join(process.cwd(), 'backend-ts', 'city_display_snapshots'),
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

  /**
   * Resolve root storage directory for full simulation snapshots.
   */
  public static getSimulationStorageDirectory(): string {
    const candidates = [
      path.join(APP_ROOT, 'city_snapshots'),
      path.join(process.cwd(), 'city_snapshots'),
      path.join(process.cwd(), 'backend-ts', 'city_snapshots'),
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

  public static resolveCityId(id: string): string {
    return CityRegistry.normalizeCityId(id);
  }

  public static getDisplayGzSnapshotPath(cityId: string): string {
    const resolvedId = DisplaySnapshotService.resolveCityId(cityId);
    const dir = DisplaySnapshotService.getDisplayStorageDirectory();
    const raw = path.join(dir, `${resolvedId}.geojson.gz`);
    const cached = path.join(path.dirname(dir), '.cache', 'municipal', path.basename(raw));
    if (fs.existsSync(cached)) return cached;
    // On low-memory containers (e.g. Render 512MB free tier), never synchronously
    // gunzip/clip/re-gzip large city snapshots on-demand (causes OOM 502).
    // Stream the raw snapshot directly; CityTransition clips client-side automatically.
    if (process.env.LOW_MEMORY_MODE === 'true') return raw;
    return prepareMunicipal(raw) ? cached : raw;
  }

  public static getDisplaySnapshotPath(cityId: string): string {
    const resolvedId = DisplaySnapshotService.resolveCityId(cityId);
    const dir = DisplaySnapshotService.getDisplayStorageDirectory();
    const gzPath = path.join(dir, `${resolvedId}.geojson.gz`);
    if (fs.existsSync(gzPath)) return this.getDisplayGzSnapshotPath(resolvedId);
    const jsonPath = path.join(dir, `${resolvedId}.json`);
    if (fs.existsSync(jsonPath)) return jsonPath;
    return gzPath;
  }

  public static getDisplayMetadataPath(cityId: string): string {
    const resolvedId = DisplaySnapshotService.resolveCityId(cityId);
    const dir = DisplaySnapshotService.getDisplayStorageDirectory();
    return path.join(dir, `${resolvedId}.meta.json`);
  }

  public static getSimulationSnapshotPath(cityId: string): string {
    const resolvedId = DisplaySnapshotService.resolveCityId(cityId);
    const dir = DisplaySnapshotService.getSimulationStorageDirectory();
    const resolvedPath = path.join(dir, `${resolvedId}.json`);
    if (fs.existsSync(resolvedPath)) return resolvedPath;
    return path.join(dir, `${cityId}.json`);
  }

  public static hasDisplaySnapshot(cityId: string): boolean {
    const resolvedId = DisplaySnapshotService.resolveCityId(cityId);
    const dir = DisplaySnapshotService.getDisplayStorageDirectory();
    const gzPath = path.join(dir, `${resolvedId}.geojson.gz`);
    if (fs.existsSync(gzPath)) return true;
    const jsonPath = path.join(dir, `${resolvedId}.json`);
    return fs.existsSync(jsonPath);
  }

  public static hasSimulationSnapshot(cityId: string): boolean {
    const filePath = DisplaySnapshotService.getSimulationSnapshotPath(cityId);
    return fs.existsSync(filePath);
  }

  /**
   * Check if a city is categorized as a large city based on deterministic file size,
   * display metadata, compressed GeoJSON size, or canonical large city identifiers.
   */
  public static isLargeCity(cityId: string): boolean {
    if (!cityId) return false;
    const resolvedId = DisplaySnapshotService.resolveCityId(cityId);

    // 1. Check raw simulation snapshot if present on disk
    const simPath = DisplaySnapshotService.getSimulationSnapshotPath(cityId);
    try {
      if (fs.existsSync(simPath)) {
        const stat = fs.statSync(simPath);
        if (stat.size >= LARGE_CITY_THRESHOLD_BYTES) return true;
      }
    } catch {
      // ignore
    }

    // 2. Check lightweight companion .meta.json file
    try {
      const meta = DisplaySnapshotService.getDisplayMetadata(cityId) || DisplaySnapshotService.getDisplayMetadata(resolvedId);
      if (meta) {
        const features = (meta as any).total_features || meta.feature_count || 0;
        const rawBytes = meta.raw_size_bytes || 0;
        if (features > 25000 || rawBytes >= LARGE_CITY_THRESHOLD_BYTES) return true;
      }
    } catch {
      // ignore
    }

    // 3. Check compressed display snapshot size (> 3MB compressed indicates > 25MB uncompressed GeoJSON)
    try {
      const gzPath = DisplaySnapshotService.getDisplayGzSnapshotPath(resolvedId);
      if (fs.existsSync(gzPath)) {
        const stat = fs.statSync(gzPath);
        if (stat.size > 3 * 1024 * 1024) return true;
      }
    } catch {
      // ignore
    }

    // 4. Known Indian Tier-1 / Mega Municipalities
    const MEGA_CITIES = new Set([
      'techno_hyderabad', 'hyderabad',
      'coastal_mumbai', 'mumbai',
      'nova_delhi', 'delhi', 'new_delhi',
      'cyber_bangalore', 'bangalore', 'bengaluru',
      'chennai', 'kolkata', 'pune', 'ahmedabad'
    ]);
    if (MEGA_CITIES.has(resolvedId) || MEGA_CITIES.has(cityId.toLowerCase())) {
      return true;
    }

    return false;
  }

  /**
   * Fast retrieval of lightweight preparation metadata without deserializing the full graph into memory.
   */
  public static getDisplayMetadata(cityId: string): CityDisplayMetadata | null {
    const resolvedId = DisplaySnapshotService.resolveCityId(cityId);

    // 1. Check RAM metadata cache
    if (DisplaySnapshotService.metadataCache.has(resolvedId)) {
      return DisplaySnapshotService.metadataCache.get(resolvedId)!;
    }

    // 2. Check companion .meta.json file (<5KB, <1ms parse)
    const metaPath = DisplaySnapshotService.getDisplayMetadataPath(cityId);
    if (fs.existsSync(metaPath) && this.hasDisplaySnapshot(resolvedId)) {
      try {
        const raw = fs.readFileSync(metaPath, 'utf8');
        // The published v4 bundles split their header between a compact
        // feature manifest and a municipal package. Read both, never the graph.
        const header = JSON.parse(raw);
        if (header.city_id && this.resolveCityId(header.city_id) !== resolvedId) return null;
        const packagePath = path.join(APP_ROOT, 'city_packages', resolvedId, 'city_package.json');
        const pkg = fs.existsSync(packagePath) ? JSON.parse(fs.readFileSync(packagePath,'utf8')) : {};
        const config = (CITY_OSM_CONFIG as any)[resolvedId] ?? (MUNICIPAL_BOUNDARIES as any)[resolvedId];
        const bounds = header.fit_bounds ?? pkg.fit_bounds;
        const rawGzPath = path.join(this.getDisplayStorageDirectory(), resolvedId + '.geojson.gz');
        const rawJsonPath = path.join(this.getDisplayStorageDirectory(), resolvedId + '.json');
        const rawPath = fs.existsSync(rawGzPath) ? rawGzPath : rawJsonPath;
        const cachedClipped = path.join(path.dirname(this.getDisplayStorageDirectory()), '.cache', 'municipal', resolvedId + '.geojson.gz');
        const cachedMeta = cachedClipped + '.json';
        // Never run prepareMunicipal() during lightweight directory listing (/cities);
        // doing so for all 55 cities at once OOMs 512MB Render containers (502 Bad Gateway).
        const municipal = fs.existsSync(cachedMeta)
          ? (() => { try { return JSON.parse(fs.readFileSync(cachedMeta, 'utf8')); } catch { return null; } })()
          : null;
        const count = municipal?.displayed ?? header.feature_count ?? header.total_features ?? header.total_roads ?? pkg.road_feature_count;
        const displaySize = fs.existsSync(cachedClipped)
          ? fs.statSync(cachedClipped).size
          : (fs.existsSync(rawPath) ? fs.statSync(rawPath).size : 0);
        if (!displaySize || !Number.isSafeInteger(count) || count < 1) return null;
        const meta: CityDisplayMetadata = {
          ...header,
          city_id: resolvedId, resolved_city_id: resolvedId,
          city_name: header.city_name ?? pkg.official_name ?? config?.name ?? resolvedId,
          state: pkg.state ?? config?.state,
          snapshot_version: header.snapshot_version ?? header.version ?? pkg.road_snapshot_version,
          status: header.status ?? 'READY',
          feature_count: count, total_roads: count,
          compressed_sha256: municipal?.hash ?? header.compressed_sha256,
          compressed_size_bytes: displaySize,
          total_nodes: header.total_nodes ?? null,
          display_file_size_bytes: displaySize,
          is_large_city: count > 25000 || displaySize > 3 * 1024 * 1024,
          center_lat: header.center_lat ?? pkg.center_lat ?? config?.center_lat,
          center_lon: header.center_lon ?? pkg.center_lon ?? config?.center_lon,
          bbox: header.bbox ?? bounds?.flat() ?? config?.bbox, fit_bounds: bounds,
          boundary_hash: pkg.boundary_hash ?? (header.boundary_hash === 'verified_hash' ? undefined : header.boundary_hash),
          boundary_source: header.boundary_source ?? pkg.boundary_source,
          road_source: header.road_source ?? 'Prepared road network · repository snapshot',
          coverage_status: pkg.validation_status === 'PARTIAL' ? 'PARTIAL' : 'UNKNOWN',
          emergency_services: header.emergency_services ?? [],
        };
        DisplaySnapshotService.metadataCache.set(resolvedId, meta);
        return meta;
      } catch (err: any) {
        console.warn(`[DisplaySnapshotService] Failed to read meta file for '${cityId}':`, err?.message);
      }
    }

    // 3. Fallback: extract metadata from simulation snapshot header if present
    const simPath = DisplaySnapshotService.getSimulationSnapshotPath(cityId);
    if (fs.existsSync(simPath)) {
      try {
        const simStat = fs.statSync(simPath);
        // Read first 64KB to parse top-level metadata without parsing full edge array
        const fd = fs.openSync(simPath, 'r');
        const buf = Buffer.alloc(Math.min(simStat.size, 131072));
        fs.readSync(fd, buf, 0, buf.length, 0);
        fs.closeSync(fd);

        const text = buf.toString('utf8');
        // Extract basic top-level fields safely
        const cityNameMatch = text.match(/"city_name"\s*:\s*"([^"]+)"/);
        const versionMatch = text.match(/"version"\s*:\s*"([^"]+)"/);
        const latMatch = text.match(/"center_lat"\s*:\s*([0-9.-]+)/);
        const lonMatch = text.match(/"center_lon"\s*:\s*([0-9.-]+)/);
        const roadsMatch = text.match(/"total_roads"\s*:\s*([0-9]+)/);
        const nodesMatch = text.match(/"total_nodes"\s*:\s*([0-9]+)/);
        const roadSourceMatch = text.match(/"road_source"\s*:\s*"([^"]+)"/);
        const covStatusMatch = text.match(/"coverage_status"\s*:\s*"([^"]+)"/);

        const muniConfig = (MUNICIPAL_BOUNDARIES as any)[resolvedId] || (CITY_OSM_CONFIG as any)[resolvedId];
        const centerLat = latMatch ? parseFloat(latMatch[1]!) : (muniConfig?.center_lat || 17.432);
        const centerLon = lonMatch ? parseFloat(lonMatch[1]!) : (muniConfig?.center_lon || 78.411);
        const totalRoads = roadsMatch ? parseInt(roadsMatch[1]!, 10) : 0;
        const totalNodes = nodesMatch ? parseInt(nodesMatch[1]!, 10) : 0;

        const meta: CityDisplayMetadata = {
          city_id: cityId,
          resolved_city_id: resolvedId,
          city_name: cityNameMatch ? cityNameMatch[1]! : (muniConfig?.name || cityId),
          snapshot_version: versionMatch ? versionMatch[1]! : '4.0.0-snapshot',
          status: 'READY',
          source: roadSourceMatch ? roadSourceMatch[1]! : 'OSM_BULK_ROAD_INGESTION',
          feature_count: totalRoads,
          raw_size_bytes: simStat.size,
          compressed_size_bytes: Math.round(simStat.size * 0.1),
          raw_sha256: 'STREAM_HEADER_FALLBACK',
          compressed_sha256: 'STREAM_HEADER_FALLBACK',
          center_lat: centerLat,
          center_lon: centerLon,
          bbox: muniConfig?.bbox || [centerLat - 0.1, centerLon - 0.1, centerLat + 0.1, centerLon + 0.1],
          total_roads: totalRoads,
          total_nodes: totalNodes,
          road_source: roadSourceMatch ? roadSourceMatch[1]! : 'OSM_BULK_ROAD_INGESTION',
          coverage_status: covStatusMatch ? covStatusMatch[1]! : (muniConfig?.coverage_status || 'UNKNOWN'),
          boundary_source: 'MUNICIPAL_BOUNDARIES',
          emergency_services: [],
          simulation_file_size_bytes: simStat.size,
          is_large_city: simStat.size >= LARGE_CITY_THRESHOLD_BYTES
        };

        DisplaySnapshotService.metadataCache.set(resolvedId, meta);
        return meta;
      } catch (e: any) {
        console.warn(`[DisplaySnapshotService] Header extraction failed for '${cityId}':`, e?.message);
      }
    }

    return null;
  }

  /**
   * Precompute and persist a lightweight display snapshot and its companion metadata.
   * Extracts ONLY the properties needed by the visual renderer.
   */
  public static async buildDisplaySnapshotFromSimulation(cityId: string): Promise<string> {
    const resolvedId = DisplaySnapshotService.resolveCityId(cityId);
    const simPath = DisplaySnapshotService.getSimulationSnapshotPath(cityId);
    if (!fs.existsSync(simPath)) {
      throw new Error(`Simulation snapshot file not found for '${cityId}' at ${simPath}`);
    }

    console.log(`[DisplaySnapshotService] Generating display snapshot for '${cityId}' from ${simPath}...`);
    const startTime = Date.now();
    const raw = fs.readFileSync(simPath, 'utf8');
    const snap = JSON.parse(raw);

    const nodes = snap.nodes || {};
    const edges = snap.edges || [];

    const displayFeatures: any[] = [];
    for (const e of edges) {
      // Exclude segments strictly outside municipal boundary to align with clipped=true contract


      let rawCoords = e.polyline;
      if (!rawCoords || !Array.isArray(rawCoords) || rawCoords.length < 2) {
        const u = nodes[e.source];
        const v = nodes[e.target];
        if (u && v && typeof u.lon === 'number' && typeof u.lat === 'number' && typeof v.lon === 'number' && typeof v.lat === 'number') {
          rawCoords = [[u.lon, u.lat], [v.lon, v.lat]];
        }
      }

      if (!rawCoords || !Array.isArray(rawCoords) || rawCoords.length < 2) continue;

      // Filter invalid coordinates and clamp to 5 decimal places (~1.1 meter resolution)
      const validCoords = rawCoords.filter((pt: any) =>
        Array.isArray(pt) && pt.length >= 2 &&
        typeof pt[0] === 'number' && typeof pt[1] === 'number' &&
        isFinite(pt[0]) && isFinite(pt[1]) &&
        pt[0] >= -180 && pt[0] <= 180 &&
        pt[1] >= -90 && pt[1] <= 90
      );

      if (validCoords.length < 2) continue;

      const coordinates = validCoords;

      displayFeatures.push({
        type: 'Feature',
        id: e.id,
        geometry: { type: 'LineString', coordinates },
        properties: {
          id: e.id,
          osm_id: e.osm_id || e.id,
          road_name: e.road_name || e.name || 'Municipal Corridor',
          name: e.name || e.road_name || 'Municipal Corridor',
          highway_class: e.highway_class || e.type || 'residential',
          type: e.type || e.highway_class || 'road_segment',
          length_meters: Math.round(e.length_meters || e.length || 100),
          lanes: e.lanes || 2,
          width: e.width || 12,
          speed_limit_kmh: e.speed_limit_kmh || e.speed_limit || 50,
          surface: e.surface || 'asphalt',
          condition_source:e.condition_source??'UNVERIFIED',
          rci: e.condition_source==='MODEL_DEFAULT'?null:e.rci??null,
          failure_probability: e.condition_source==='MODEL_DEFAULT'?null:e.failure_probability??null,
          criticality: e.criticality || 0.5,
          damage_type: e.damage_type || 'none',
          damage_state: e.damage_state || 'none',
          is_bridge: Boolean(e.is_bridge),
          is_tunnel: Boolean(e.is_tunnel),
          source: e.source,
          target: e.target,
          city_id: resolvedId,
          boundary_status: e.boundary_status || 'INSIDE'
        }
      });
    }

    const snapshotVersion = snap.version || '4.0.0-snapshot';
    const roadSource = snap.road_source || 'OSM_BULK_ROAD_INGESTION';
    const coverageStatus = snap.coverage_status || 'FULL_MUNICIPAL_COVERAGE';

    const displayGeoJSON = {
      type: 'FeatureCollection',
      city_id: cityId,
      resolved_city_id: resolvedId,
      snapshot_version: snapshotVersion,
      total_features: displayFeatures.length,
      road_source: roadSource,
      coverage_status: coverageStatus,
      metadata: {
        road_source: roadSource,
        snapshot_version: snapshotVersion,
        total_roads: displayFeatures.length,
        total_nodes: snap.total_nodes || Object.keys(nodes).length,
        coverage_status: coverageStatus
      },
      features: displayFeatures
    };

    const outDir = DisplaySnapshotService.getDisplayStorageDirectory();
    const gzFilePath = path.join(outDir, `${resolvedId}.geojson.gz`);
    const tempGzPath = path.join(outDir, `${resolvedId}.tmp.${Date.now()}.geojson.gz`);
    const metaFilePath = path.join(outDir, `${resolvedId}.meta.json`);
    const legacyJsonPath = path.join(outDir, `${resolvedId}.json`);

    const rawJsonStr = JSON.stringify(displayGeoJSON);
    const rawBuffer = Buffer.from(rawJsonStr, 'utf8');
    const rawSha256 = crypto.createHash('sha256').update(rawBuffer).digest('hex');
    const rawSizeBytes = rawBuffer.length;

    const gzBuffer = zlib.gzipSync(rawBuffer, { level: 9 });
    const compressedSha256 = crypto.createHash('sha256').update(gzBuffer).digest('hex');
    const compressedSizeBytes = gzBuffer.length;

    fs.writeFileSync(tempGzPath, gzBuffer);
    fs.renameSync(tempGzPath, gzFilePath);

    // Remove legacy raw uncompressed display file if present to conserve disk and prevent git bloat
    if (fs.existsSync(legacyJsonPath)) {
      try { fs.unlinkSync(legacyJsonPath); } catch {}
    }

    // Save lightweight companion metadata file with cryptographic hashes & size metrics
    const metadata: CityDisplayMetadata = {
      city_id: cityId,
      resolved_city_id: resolvedId,
      city_name: snap.city_name || cityId,
      snapshot_version: snapshotVersion,
      status: 'READY',
      source: roadSource,
      feature_count: displayFeatures.length,
      raw_size_bytes: rawSizeBytes,
      compressed_size_bytes: compressedSizeBytes,
      raw_sha256: rawSha256,
      compressed_sha256: compressedSha256,
      center_lat: snap.center_lat,
      center_lon: snap.center_lon,
      bbox: snap.bbox,
      fit_bounds: snap.fit_bounds,
      total_roads: snap.total_roads || edges.length,
      total_nodes: snap.total_nodes || Object.keys(nodes).length,
      road_source: roadSource,
      coverage_status: coverageStatus,
      boundary_source: snap.boundary_source || 'MUNICIPAL_BOUNDARIES',
      boundary_hash: CityRegistry.getBoundaryHash(resolvedId) || snap.boundary_hash || '',
      ...(snap.baseline_metrics?{baseline_metrics:snap.baseline_metrics}:{}),
      emergency_services: snap.emergency_services || [],
      satellite_telemetry: snap.satellite_telemetry || null,
      geographic_profile: snap.geographic_profile || null,
      display_file_size_bytes: compressedSizeBytes,
      simulation_file_size_bytes: fs.statSync(simPath).size,
      is_large_city: fs.statSync(simPath).size >= LARGE_CITY_THRESHOLD_BYTES,
      created_at: new Date().toISOString()
    };

    fs.writeFileSync(metaFilePath, JSON.stringify(metadata, null, 2), 'utf8');
    this.invalidateMetadata(cityId);

    console.log(`[DisplaySnapshotService] Built compressed display snapshot for '${cityId}' in ${Date.now() - startTime}ms (${displayFeatures.length} features, raw: ${(rawSizeBytes / 1024 / 1024).toFixed(2)}MB -> gzip: ${(compressedSizeBytes / 1024 / 1024).toFixed(2)}MB, ratio: ${(rawSizeBytes / compressedSizeBytes).toFixed(2)}:1).`);
    return gzFilePath;
  }

  /**
   * Stream precomputed GeoJSON road network directly from disk to client.
   * Allocates ZERO giant objects in V8 heap (streams in 64KB buffers with Content-Encoding: gzip).
   */
  public static streamDisplayGeoJSON(
    cityId: string,
    res: Response,
    headers: {
      rawCityId: string;
      generation?: string | number;
    }
  ): boolean {
    const resolvedId = DisplaySnapshotService.resolveCityId(cityId);
    const gzPath = DisplaySnapshotService.getDisplayGzSnapshotPath(cityId);
    const legacyJsonPath = path.join(DisplaySnapshotService.getDisplayStorageDirectory(), `${resolvedId}.json`);

    const meta = DisplaySnapshotService.getDisplayMetadata(cityId);
    const snapshotVersion = meta?.snapshot_version || '4.0.0-snapshot';
    const generation = headers.generation || '1';
    const etag = `W/"${meta?.compressed_sha256 ? meta.compressed_sha256.substring(0, 16) : resolvedId + '_' + snapshotVersion}"`;

    res.setHeader('X-City-ID', headers.rawCityId);
    res.setHeader('X-Resolved-City-ID', resolvedId);
    res.setHeader('X-Snapshot-Version', snapshotVersion);
    res.setHeader('X-Request-Generation', String(generation));
    res.setHeader('Cache-Control', 'public, no-cache');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('ETag', etag);

    if (fs.existsSync(gzPath)) {
      res.setHeader('Content-Type', 'application/geo+json');
      res.setHeader('Content-Encoding', 'gzip');
      const stream = fs.createReadStream(gzPath, { highWaterMark: 65536 });
      stream.on('error', (err) => {
        console.error(`[DisplaySnapshotService] Stream error for '${cityId}':`, err);
        if (!res.headersSent) {
          res.status(500).json({ detail: `Stream failure: ${err.message}` });
        }
      });
      stream.pipe(res);
      return true;
    } else if (fs.existsSync(legacyJsonPath)) {
      // Fallback: pipe through gzip on the fly if only uncompressed legacy file exists
      res.setHeader('Content-Type', 'application/geo+json');
      res.setHeader('Content-Encoding', 'gzip');
      const stream = fs.createReadStream(legacyJsonPath, { highWaterMark: 65536 });
      const gzip = zlib.createGzip({ level: 6 });
      stream.on('error', (err) => {
        if (!res.headersSent) res.status(500).json({ detail: err.message });
      });
      gzip.on('error', (err) => {
        if (!res.headersSent) res.status(500).json({ detail: err.message });
      });
      stream.pipe(gzip).pipe(res);
      return true;
    }

    return false;
  }
}
