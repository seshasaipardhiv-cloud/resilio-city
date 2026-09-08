/**
 * RESILIO CITY — Client-Side Memory Cache for City Datasets
 * 
 * Provides instantaneous navigation between Landing, Admin, and MapView
 * without repeatedly downloading identical GeoJSON payloads over the wire.
 * Preserves baseline immutability and supports cache invalidation.
 */

import type { ValidatedGraph } from './gis_pipeline';

export interface CachedCityEntry {
  cityId: string;
  cityName: string;
  snapshotVersion: string;
  boundaryHash?: string;
  geoData: any;
  validated: ValidatedGraph;
  analysis: any;
  emergencyServices: any[];
  geography: any;
  boundary: any;
  boundaryMetadata?: any;
  source?: string;
  viewport?: {
    longitude: number;
    latitude: number;
    zoom: number;
    pitch: number;
    bearing: number;
    bbox?: [number, number, number, number];
  };
  timestamp: number;
}

const CITY_CACHE = new Map<string, CachedCityEntry>();
const CACHE_TTL_MS = 60 * 60 * 1000; // 60 minutes TTL

export function makeCacheKey(cityId: string, version?: string, boundaryHash?: string): string {
  const v = version || 'v1';
  const b = boundaryHash || 'none';
  return `${cityId}__${v}__${b}`;
}

export function getCachedCity(cityId: string, version?: string, boundaryHash?: string): CachedCityEntry | null {
  // Check exact tripartite key first: city_id + snapshot_version + boundary_hash (Section 14)
  if (version && boundaryHash) {
    const tripartiteKey = makeCacheKey(cityId, version, boundaryHash);
    const entry = CITY_CACHE.get(tripartiteKey);
    if (entry) {
      if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
        CITY_CACHE.delete(tripartiteKey);
        return null;
      }
      return entry;
    }
  }

  // Fallback check
  for (const [key, entry] of CITY_CACHE.entries()) {
    if (entry.cityId === cityId) {
      if (version && entry.snapshotVersion && entry.snapshotVersion !== version) continue;
      if (boundaryHash && entry.boundaryHash && entry.boundaryHash !== boundaryHash) continue;
      if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
        CITY_CACHE.delete(key);
        continue;
      }
      return entry;
    }
  }

  return null;
}

export function setCachedCity(
  cityId: string,
  cityName: string,
  geoData: any,
  validated: ValidatedGraph,
  analysis: any,
  emergencyServices: any[],
  geography?: any,
  boundary?: any,
  snapshotVersion: string = '4.0.0-snapshot',
  boundaryMetadata?: any,
  viewport?: any,
  source?: string,
  boundaryHash?: string
): void {
  const resolvedBoundaryHash = boundaryHash || boundaryMetadata?.sha256 || boundaryMetadata?.boundary_hash || 'none';
  const entry: CachedCityEntry = {
    cityId,
    cityName,
    snapshotVersion,
    boundaryHash: resolvedBoundaryHash,
    geoData,
    validated,
    analysis,
    emergencyServices: emergencyServices || [],
    geography: geography || null,
    boundary: boundary || null,
    boundaryMetadata: boundaryMetadata || null,
    source: source || (cityId === 'techno_hyderabad' ? 'Overture Transportation' : 'OSM Overpass'),
    viewport: viewport || null,
    timestamp: Date.now()
  };

  const exactKey = makeCacheKey(cityId, snapshotVersion, resolvedBoundaryHash);
  CITY_CACHE.set(exactKey, entry);
  CITY_CACHE.set(cityId, entry);
}

export function invalidateCityCache(cityId?: string): void {
  if (cityId) {
    for (const key of Array.from(CITY_CACHE.keys())) {
      if (key === cityId || key.startsWith(`${cityId}_`)) {
        CITY_CACHE.delete(key);
      }
    }
  } else {
    CITY_CACHE.clear();
  }
}

export function getAllCachedCities(): Array<{ cityId: string; cityName: string; snapshotVersion: string; roads: number }> {
  const seen = new Set<string>();
  const list: Array<{ cityId: string; cityName: string; snapshotVersion: string; roads: number }> = [];
  for (const [key, entry] of CITY_CACHE.entries()) {
    if (!seen.has(entry.cityId)) {
      seen.add(entry.cityId);
      list.push({
        cityId: entry.cityId,
        cityName: entry.cityName,
        snapshotVersion: entry.snapshotVersion,
        roads: entry.validated?.validRoads?.length || 0
      });
    }
  }
  return list;
}

