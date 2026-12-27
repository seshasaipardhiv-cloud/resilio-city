import type { Request, Response } from 'express';

export interface DerivedRouteResult {
  routes: string[];
  placeId: string | null;
  formattedAddress: string | null;
}

export function extractGoogleRoutes(payload: any): DerivedRouteResult {
  const names = new Set<string>();
  let placeId: string | null = null;
  let formattedAddress: string | null = null;

  for (const row of payload?.results ?? []) {
    if (!placeId && typeof row?.place_id === 'string' && row.place_id) {
      placeId = row.place_id;
    }
    if (!formattedAddress && typeof row?.formatted_address === 'string' && row.formatted_address) {
      formattedAddress = row.formatted_address;
    }
    const components: any[] = Array.isArray(row?.address_components) ? row.address_components : [];
    for (const part of components) {
      if (part?.types?.includes('route') && typeof part.long_name === 'string' && part.long_name.trim()) {
        names.add(part.long_name.trim());
      }
    }
  }

  return { routes: [...names], placeId, formattedAddress };
}

export function extractNominatimRoutes(payload: any): DerivedRouteResult {
  const names = new Set<string>();
  const addr = payload?.address ?? {};
  for (const field of [addr.road, addr.pedestrian, addr.highway, addr.suburb, addr.neighbourhood]) {
    if (typeof field === 'string' && field.trim()) {
      names.add(field.trim());
      if (names.size >= 2) break;
    }
  }
  if (names.size === 0 && typeof payload?.name === 'string' && payload.name.trim()) {
    names.add(payload.name.trim());
  }
  return {
    routes: [...names],
    placeId: payload?.osm_id ? `osm_${payload.osm_type ?? 'way'}_${payload.osm_id}` : null,
    formattedAddress: typeof payload?.display_name === 'string' ? payload.display_name : null,
  };
}

export function routesAtPoint(payload: any): string[] {
  return extractGoogleRoutes(payload).routes;
}

function isLocalAllowed(req: Request): boolean {
  const addr = req.socket.remoteAddress ?? '';
  const origin = req.get('origin');
  const localAddr = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(addr);
  const localOrigin = !origin || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return localAddr && localOrigin;
}

export function googleRouteStatus(_req: Request, res: Response): void {
  res.set('Cache-Control', 'no-store');
  const googleConfigured = Boolean(process.env['GOOGLE_MAPS_API_KEY']?.trim());
  res.json({
    configured: true,
    googleConfigured,
    provider: googleConfigured ? 'google_maps' : 'public_nominatim',
    region: process.env['GOOGLE_MAPS_REGION'] || 'in',
  });
}

let lastGoogle = 0;
let lastNominatim = 0;

/**
 * Server-side route name derivation:
 * - Uses Google Maps Geocoding REST API when GOOGLE_MAPS_API_KEY is configured.
 * - Falls back automatically to free public OpenStreetMap Nominatim records (no key required)
 *   so official highway/street names resolve out of the box.
 */
export async function googleRoute(req: Request, res: Response): Promise<void> {
  res.set('Cache-Control', 'no-store');
  const { lat, lon } = req.query;
  if (
    typeof lat !== 'string' ||
    typeof lon !== 'string' ||
    !lat.trim() ||
    !lon.trim() ||
    !(Math.abs(Number(lat)) <= 90 && Math.abs(Number(lon)) <= 180)
  ) {
    res.status(400).json({ error: 'Invalid coordinates.', configured: false });
    return;
  }

  if (!isLocalAllowed(req)) {
    res.status(403).json({ error: 'Road lookup is available on localhost only.', configured: true });
    return;
  }

  const key = process.env['GOOGLE_MAPS_API_KEY']?.trim();
  const mode = String(req.query['provider'] || 'auto').toLowerCase();

  // 1. Google Maps path (only when key is configured and not forced to public)
  if (key && mode !== 'public') {
    if (Date.now() - lastGoogle < 300) {
      res.status(429).json({ error: 'Wait a moment and retry.', configured: true });
      return;
    }
    lastGoogle = Date.now();
    try {
      const region = (process.env['GOOGLE_MAPS_REGION'] || 'in').trim();
      const language = (process.env['GOOGLE_MAPS_LANGUAGE'] || 'en').trim();
      const params = new URLSearchParams({
        latlng: `${Number(lat)},${Number(lon)}`,
        result_type: 'route|street_address',
        language,
        region,
        key,
      });
      const reply = await fetch('https://maps.googleapis.com/maps/api/geocode/json?' + params, {
        signal: AbortSignal.timeout(8000),
      });
      const payload: any = await reply.json();
      if (!reply.ok || !['OK', 'ZERO_RESULTS'].includes(payload.status)) {
        throw Error(payload?.error_message || `Status ${payload?.status ?? reply.status}`);
      }
      const derived = extractGoogleRoutes(payload);
      res.json({
        configured: true,
        source: 'google_maps',
        routes: derived.routes,
        place_id: derived.placeId,
        formatted_address: derived.formattedAddress,
      });
      return;
    } catch {
      // Fall through to public Nominatim lookup below
    }
  }

  // 2. Keyless public / official highway & street record lookup (Nominatim / OSM India)
  if (Date.now() - lastNominatim < 1050) {
    res.status(429).json({ error: 'Wait a second before querying the next road name.', configured: true });
    return;
  }
  lastNominatim = Date.now();

  try {
    const params = new URLSearchParams({
      lat: String(Number(lat)),
      lon: String(Number(lon)),
      format: 'jsonv2',
      addressdetails: '1',
      zoom: '17',
      'accept-language': 'en',
    });
    const reply = await fetch('https://nominatim.openstreetmap.org/reverse?' + params, {
      headers: {
        'User-Agent': 'ResilioCity/4.0 (urban resilience simulator; localhost)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!reply.ok) {
      res.status(502).json({
        configured: true,
        source: 'public_nominatim',
        routes: [],
        error: 'Public road-name service is temporarily unavailable.',
      });
      return;
    }
    const payload: any = await reply.json();
    const derived = extractNominatimRoutes(payload);
    res.json({
      configured: true,
      source: 'public_nominatim',
      routes: derived.routes,
      place_id: derived.placeId,
      formatted_address: derived.formattedAddress,
    });
  } catch {
    res.status(502).json({
      configured: true,
      source: 'public_nominatim',
      routes: [],
      error: 'Could not reach public road-name service. Check internet connectivity.',
    });
  }
}
