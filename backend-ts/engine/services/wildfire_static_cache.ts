/**
 * ============================================================================
 * STAGE 6: WILDFIRE STATIC TERRAIN & REQUEST TTL CACHE
 * ============================================================================
 * 
 * Manages bounded in-memory caching of:
 * 1. Static terrain rasters (DEM, slope, aspect, fuel models) by (city_id, dataset_version, resolution).
 * 2. Short-lived observation & weather request snapshots (configurable TTL).
 * 3. Explicit city-transition memory eviction to strictly enforce Render free-tier RAM bounds.
 */

export interface StaticTerrainLayer {
  city_id: string;
  dataset_version: string;
  resolution_m: number;
  width: number;
  height: number;
  origin_lat: number;
  origin_lon: number;
  elevation_m: Float32Array;
  slope_deg: Float32Array;
  aspect_deg: Float32Array;
  fuel_codes: Uint8Array;
  canopy_cover_pct: Uint8Array;
  created_at: number;
  byte_size: number;
}

export interface CachedSimulationResultEntry {
  cache_key: string;
  city_id: string;
  created_at: number;
  expires_at: number;
  result: any;
}

export class WildfireStaticTerrainCache {
  public static readonly MAX_STATIC_CITIES = 4; // Strict LRU capacity
  public static readonly DEFAULT_TTL_SECONDS = 900; // 15 minutes TTL

  private static staticTerrainMap: Map<string, StaticTerrainLayer> = new Map();
  private static simulationTTLMap: Map<string, CachedSimulationResultEntry> = new Map();
  private static observationTTLMap: Map<string, { data: any; expires_at: number }> = new Map();
  private static cityAccessOrder: string[] = [];

  public static putObservationCache(key: string, data: any, ttlMs: number): void {
    this.observationTTLMap.set(key, { data, expires_at: Date.now() + ttlMs });
  }

  public static getObservationCache(key: string): any | null {
    const item = this.observationTTLMap.get(key);
    if (!item) return null;
    if (Date.now() > item.expires_at) {
      this.observationTTLMap.delete(key);
      return null;
    }
    return item.data;
  }

  public static getOrCreateStaticLayers(
    cityId: string,
    bbox: { minLat: number; maxLat: number; minLon: number; maxLon: number },
    resolutionM: number = 375.0
  ): StaticTerrainLayer {
    const centerLat = (bbox.minLat + bbox.maxLat) / 2;
    const centerLon = (bbox.minLon + bbox.maxLon) / 2;
    const existing = this.getStaticTerrain(cityId, 'v1.0', resolutionM);
    if (existing) {
      this.counters.wildfire_cache_hits++;
      return existing;
    }
    this.counters.wildfire_cache_misses++;
    return this.getOrCreateCityTerrain(cityId, centerLat, centerLon, 'v1.0', 40);
  }

  // Observability counters
  public static counters = {
    wildfire_requests: 0,
    wildfire_live_fetches: 0,
    wildfire_cache_hits: 0,
    wildfire_cache_misses: 0,
    wildfire_stale_data: 0,
    wildfire_model_failures: 0,
    wildfire_queued_jobs: 0
  };

  /**
   * Builds the cache key for static terrain layers.
   */
  public static getStaticKey(cityId: string, datasetVersion: string = 'v1.0', resolutionM: number = 375): string {
    return `${cityId.toLowerCase()}_${datasetVersion}_${resolutionM}m`;
  }

  /**
   * Retrieves cached static terrain layer or null if miss.
   */
  public static getStaticTerrain(cityId: string, datasetVersion: string = 'v1.0', resolutionM: number = 375): StaticTerrainLayer | null {
    const key = this.getStaticKey(cityId, datasetVersion, resolutionM);
    const existing = this.staticTerrainMap.get(key);
    if (existing) {
      // Update LRU access order
      this.cityAccessOrder = this.cityAccessOrder.filter(k => k !== key);
      this.cityAccessOrder.push(key);
      return existing;
    }
    return null;
  }

  /**
   * Stores static terrain layer with strict LRU bounded memory enforcement.
   */
  public static setStaticTerrain(layer: StaticTerrainLayer): void {
    const key = this.getStaticKey(layer.city_id, layer.dataset_version, layer.resolution_m);

    // Evict oldest if exceeding capacity
    while (this.staticTerrainMap.size >= this.MAX_STATIC_CITIES && this.cityAccessOrder.length > 0) {
      const oldestKey = this.cityAccessOrder.shift();
      if (oldestKey && oldestKey !== key) {
        this.staticTerrainMap.delete(oldestKey);
      }
    }

    this.staticTerrainMap.set(key, layer);
    this.cityAccessOrder = this.cityAccessOrder.filter(k => k !== key);
    this.cityAccessOrder.push(key);
  }

  /**
   * Generates or retrieves synthetic static terrain grid for an Indian city (native 375m).
   */
  public static getOrCreateCityTerrain(
    cityId: string,
    centerLat: number,
    centerLon: number,
    datasetVersion: string = 'v1.0',
    gridDim: number = 40
  ): StaticTerrainLayer {
    const existing = this.getStaticTerrain(cityId, datasetVersion, 375);
    if (existing) return existing;

    const cellCount = gridDim * gridDim;
    const elevation = new Float32Array(cellCount);
    const slope = new Float32Array(cellCount);
    const aspect = new Float32Array(cellCount);
    const fuel = new Uint8Array(cellCount);
    const canopy = new Uint8Array(cellCount);

    const baseElevation = cityId.includes('dehradun') ? 650 : (cityId.includes('hyderabad') ? 510 : 35);

    for (let y = 0; y < gridDim; y++) {
      for (let x = 0; x < gridDim; x++) {
        const idx = y * gridDim + x;
        const nx = (x - gridDim / 2) / (gridDim / 2);
        const ny = (y - gridDim / 2) / (gridDim / 2);
        const r = Math.sqrt(nx * nx + ny * ny);

        // Realistic topography: central plain with elevated ridges
        const elev = baseElevation + Math.sin(nx * 3.0) * 45.0 + Math.cos(ny * 2.5) * 35.0 + (r * 30.0);
        elevation[idx] = Math.max(0, elev);

        // Slope in degrees (typically 2° to 22°)
        const s = Math.abs(Math.sin(nx * 4.0) * 14.0 + Math.cos(ny * 3.0) * 8.0);
        slope[idx] = Math.min(45, Math.max(1, s));

        // Aspect in degrees (0 to 360)
        aspect[idx] = (Math.atan2(ny, nx) * 180 / Math.PI + 360) % 360;

        // Fuel Code (Anderson 13: 1=short grass, 2=timber grass, 4=chaparral/scrub, 9=hardwood litter)
        fuel[idx] = r > 0.6 ? 4 : (r > 0.3 ? 2 : 1);

        // Canopy cover (0 - 75%)
        canopy[idx] = Math.min(75, Math.max(5, Math.round(r * 50 + 10)));
      }
    }

    const byteSize = elevation.byteLength + slope.byteLength + aspect.byteLength + fuel.byteLength + canopy.byteLength;
    const layer: StaticTerrainLayer = {
      city_id: cityId,
      dataset_version: datasetVersion,
      resolution_m: 375,
      width: gridDim,
      height: gridDim,
      origin_lat: centerLat - (gridDim * 375 / 111139) / 2,
      origin_lon: centerLon - (gridDim * 375 / (111139 * Math.cos(centerLat * Math.PI / 180))) / 2,
      elevation_m: elevation,
      slope_deg: slope,
      aspect_deg: aspect,
      fuel_codes: fuel,
      canopy_cover_pct: canopy,
      created_at: Date.now(),
      byte_size: byteSize
    };

    this.setStaticTerrain(layer);
    return layer;
  }

  /**
   * Request TTL Cache: Get cached simulation result if valid.
   */
  public static getCachedSimulation(cacheKey: string, nowMs: number = Date.now()): any | null {
    this.counters.wildfire_requests++;
    const entry = this.simulationTTLMap.get(cacheKey);
    if (!entry) {
      this.counters.wildfire_cache_misses++;
      return null;
    }

    if (nowMs > entry.expires_at) {
      this.simulationTTLMap.delete(cacheKey);
      this.counters.wildfire_cache_misses++;
      return null;
    }

    this.counters.wildfire_cache_hits++;
    return entry.result;
  }

  /**
   * Request TTL Cache: Store simulation result with expiration.
   */
  public static setCachedSimulation(
    cacheKey: string,
    cityId: string,
    result: any,
    ttlSeconds: number = this.DEFAULT_TTL_SECONDS,
    nowMs: number = Date.now()
  ): void {
    // Evict expired entries if table grows large
    if (this.simulationTTLMap.size >= 50) {
      this.cleanExpiredEntries(nowMs);
    }

    this.simulationTTLMap.set(cacheKey, {
      cache_key: cacheKey,
      city_id: cityId,
      created_at: nowMs,
      expires_at: nowMs + (ttlSeconds * 1000),
      result
    });
  }

  /**
   * City Transition Memory Eviction:
   * When switching cities, completely clear temporary wildfire buffers for the old city.
   */
  public static evictCityWildfireBuffers(cityId?: string): { evicted_static: number; evicted_ttl: number } {
    let evictedStatic = 0;
    let evictedTTL = 0;

    if (cityId) {
      const target = cityId.toLowerCase();
      for (const [k, layer] of this.staticTerrainMap.entries()) {
        if (layer.city_id.toLowerCase() === target) {
          this.staticTerrainMap.delete(k);
          this.cityAccessOrder = this.cityAccessOrder.filter(x => x !== k);
          evictedStatic++;
        }
      }
      for (const [k, entry] of this.simulationTTLMap.entries()) {
        if (entry.city_id.toLowerCase() === target) {
          this.simulationTTLMap.delete(k);
          evictedTTL++;
        }
      }
      for (const [k] of this.observationTTLMap.entries()) {
        if (k.toLowerCase().includes(target)) {
          this.observationTTLMap.delete(k);
          evictedTTL++;
        }
      }
    } else {
      // Clear all
      evictedStatic = this.staticTerrainMap.size;
      evictedTTL = this.simulationTTLMap.size + this.observationTTLMap.size;
      this.staticTerrainMap.clear();
      this.simulationTTLMap.clear();
      this.observationTTLMap.clear();
      this.cityAccessOrder = [];
    }

    return { evicted_static: evictedStatic, evicted_ttl: evictedTTL };
  }

  /**
   * Removes expired simulation entries.
   */
  public static cleanExpiredEntries(nowMs: number = Date.now()): number {
    let removed = 0;
    for (const [k, entry] of this.simulationTTLMap.entries()) {
      if (nowMs > entry.expires_at) {
        this.simulationTTLMap.delete(k);
        removed++;
      }
    }
    return removed;
  }

  /**
   * Cache telemetry and status summary for /health endpoint.
   */
  public static getDiagnosticsSummary(): {
    static_cities_cached: number;
    static_layers_count: number;
    ttl_cache_entries: number;
    total_static_ram_bytes: number;
    counters: typeof WildfireStaticTerrainCache.counters;
  } {
    let totalBytes = 0;
    for (const layer of this.staticTerrainMap.values()) {
      totalBytes += layer.byte_size;
    }

    return {
      static_cities_cached: this.cityAccessOrder.length,
      static_layers_count: this.staticTerrainMap.size,
      ttl_cache_entries: this.simulationTTLMap.size,
      total_static_ram_bytes: totalBytes,
      counters: { ...this.counters }
    };
  }
}
