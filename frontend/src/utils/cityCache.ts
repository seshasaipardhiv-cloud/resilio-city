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
  geoData: any;
  validated: ValidatedGraph;
  analysis: any;
  emergencyServices: any[];
  geography: any;
  boundary: any;
  timestamp: number;
}

const CITY_CACHE = new Map<string, CachedCityEntry>();
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes TTL

export function getCachedCity(cityId: string): CachedCityEntry | null {
  const entry = CITY_CACHE.get(cityId);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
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
  boundary?: any
): void {
  CITY_CACHE.set(cityId, {
    cityId,
    cityName,
    geoData,
    validated,
    analysis,
    emergencyServices: emergencyServices || [],
    geography: geography || null,
    boundary: boundary || null,
    timestamp: Date.now()
  });
}

export function invalidateCityCache(cityId?: string): void {
  if (cityId) {
    CITY_CACHE.delete(cityId);
  } else {
    CITY_CACHE.clear();
  }
}
