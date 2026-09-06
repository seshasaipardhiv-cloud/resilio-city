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

function makeCacheKey(cityId: string, version?: string): string {
  return version ? `${cityId}_${version}` : cityId;
}

export function getCachedCity(cityId: string, version?: string): CachedCityEntry | null {
  // Check exact key first
  const exactKey = makeCacheKey(cityId, version);
  let entry = CITY_CACHE.get(exactKey);

  // If not found and version was provided, fallback to cityId key
  if (!entry && version) {
    entry = CITY_CACHE.get(cityId);
  }

  if (!entry) return null;

  // Enforce version invariance — do not serve mismatched snapshot versions from cache
  if (version && entry.snapshotVersion && entry.snapshotVersion !== version) {
    CITY_CACHE.delete(exactKey);
    CITY_CACHE.delete(cityId);
    return null;
  }

  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    CITY_CACHE.delete(exactKey);
    CITY_CACHE.delete(cityId);
    return null;
  }
  return entry;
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
  source?: string
): void {
  const entry: CachedCityEntry = {
    cityId,
    cityName,
    snapshotVersion,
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

  CITY_CACHE.set(cityId, entry);
  CITY_CACHE.set(`${cityId}_${snapshotVersion}`, entry);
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

