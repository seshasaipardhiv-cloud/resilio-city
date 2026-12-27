import { API } from './api';

export interface RouteNameLookup {
  configured?: boolean;
  googleConfigured?: boolean;
  source?: 'google_maps' | 'public_nominatim';
  routes?: string[];
  place_id?: string | null;
  formatted_address?: string | null;
  error?: string;
}

export type GoogleRouteLookup = RouteNameLookup;

let cachedStatus: { configured: boolean; googleConfigured: boolean } | null = null;
const sessionRoutes = new Map<string, RouteNameLookup>();

export async function getRouteLookupStatus(
  signal?: AbortSignal,
): Promise<{ configured: boolean; googleConfigured: boolean }> {
  if (cachedStatus !== null) return cachedStatus;
  try {
    const res = await fetch(`${API}/api/map-route-name/status`, {
      cache: 'no-store',
      signal: signal ?? AbortSignal.timeout(5000),
    });
    if (!res.ok) return { configured: false, googleConfigured: false };
    const data = await res.json();
    cachedStatus = {
      configured: Boolean(data?.configured),
      googleConfigured: Boolean(data?.googleConfigured),
    };
    return cachedStatus;
  } catch {
    return { configured: false, googleConfigured: false };
  }
}

export async function isGoogleRouteLookupConfigured(signal?: AbortSignal): Promise<boolean> {
  return (await getRouteLookupStatus(signal)).configured;
}

export async function deriveRouteName(
  lat: number,
  lon: number,
  signal?: AbortSignal,
): Promise<RouteNameLookup> {
  const key = `${lat.toFixed(5)},${lon.toFixed(5)}`;
  const hit = sessionRoutes.get(key);
  if (hit && !hit.error) return hit;

  try {
    const res = await fetch(`${API}/api/map-route-name?lat=${lat}&lon=${lon}`, {
      cache: 'no-store',
      signal: signal ?? AbortSignal.timeout(10000),
    });
    const data: RouteNameLookup = await res.json();
    if (!data.error && !Array.isArray(data.routes)) {
      return { error: 'Unexpected response from route name service.' };
    }
    if (!data.error && Array.isArray(data.routes) && data.routes.length > 0) {
      sessionRoutes.set(key, data);
    }
    return data;
  } catch {
    return { error: 'Official road name lookup unavailable.' };
  }
}

export const deriveGoogleRouteName = deriveRouteName;
