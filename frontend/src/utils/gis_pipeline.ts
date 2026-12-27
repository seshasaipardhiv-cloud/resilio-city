import * as THREE from 'three';

// ── Strict Validation Helper (No NaN, no undefined, no Infinity) ─────────────────────────
export function isValidCoord(val: any): boolean {
  return val !== null && val !== undefined && typeof val === 'number' && !Number.isNaN(val) && Number.isFinite(val);
}

export interface ValidatedGraph {
  validRoads: any[];
  skippedCount: number;
  nodeCount: number;
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
  centerLat: number;
  centerLon: number;
  radiusKm: number;
  isValid: boolean;
  errorDetail?: string;
}

// ── STEP 2, 3, 4, 5: Validate Backend Response, Graph, and Every Road ───────────────────
export async function validateAndProcessGISGraph(
  features: any[],
  cityId: string,
  onProgress?: (processed: number, total: number, validCount: number) => void
): Promise<ValidatedGraph> {
  console.log(`[STAGE 4: JSON Parsing] Parsing GeoJSON structures for city: ${cityId}...`);
  if (!features || !Array.isArray(features) || features.length === 0) {
    const err = 'Backend validation error: edges/features array is empty or undefined.';
    console.error(`[STEP 2 Error] ${err}`);
    return {
      validRoads: [], skippedCount: 0, nodeCount: 0,
      minLat: 0, maxLat: 0, minLon: 0, maxLon: 0, centerLat: 0, centerLon: 0, radiusKm: 0,
      isValid: false, errorDetail: err,
    };
  }

  console.log('[STAGE 5: Road Graph] Graph structure assembled. Validating topology & coordinates...');

  const validRoads: any[] = [];
  const nodeSet = new Set<number>();
  let skippedCount = 0;
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  const totalFeatures = features.length;
  const CHUNK_SIZE = 15000;

  // Chunked cooperative processing with event-loop yielding for large networks
  for (let idx = 0; idx < totalFeatures; idx++) {
    const f = features[idx];
    const coords = f?.geometry?.coordinates;
    const roadId = f?.properties?.id ?? f?.properties?.osm_id ?? `road_${idx}`;

    // 1. Check existing coords
    if (!coords || !Array.isArray(coords) || coords.length < 2) {
      skippedCount++;
      continue;
    }

    const [src, tgt] = [coords[0], coords[coords.length - 1]];
    // 2. Check No NaN, no undefined, no Infinity
    if (!Array.isArray(src) || !Array.isArray(tgt) || src.length < 2 || tgt.length < 2 ||
        !isValidCoord(src[0]) || !isValidCoord(src[1]) || !isValidCoord(tgt[0]) || !isValidCoord(tgt[1])) {
      skippedCount++;
      continue;
    }

    let [lon1, lat1] = src;
    let [lon2, lat2] = tgt;

    // Detect inverted coordinate order (in India, lat is 6-38, lon is 68-98)
    if (lon1 >= 5 && lon1 <= 40 && lat1 >= 65 && lat1 <= 100) {
      const tmp = lon1; lon1 = lat1; lat1 = tmp;
    }
    if (lon2 >= 5 && lon2 <= 40 && lat2 >= 65 && lat2 <= 100) {
      const tmp = lon2; lon2 = lat2; lat2 = tmp;
    }

    // 3. Check duplicate coordinates (zero length geometry)
    if (lon1 === lon2 && lat1 === lat2 && coords.length === 2) {
      skippedCount++;
      continue;
    }

    // 4. Strict municipal containment: exclude roads tagged OUTSIDE municipal boundary
    if (f?.properties?.boundary_status === 'OUTSIDE') {
      continue;
    }

    // Validate every vertex, then supply the same coordinate order to bounds and WebGL.
    let swapped = false;
    const invalid = coords.some((pt:any) => {
      if (!Array.isArray(pt) || !isValidCoord(pt[0]) || !isValidCoord(pt[1])) return true;
      if (pt[0]>=5 && pt[0]<=40 && pt[1]>=65 && pt[1]<=100) {
        swapped = true;
        return false;
      }
      return Math.abs(pt[0])>180 || Math.abs(pt[1])>90;
    });
    if (invalid) { skippedCount++; continue; }
    validRoads.push(swapped ? {...f,geometry:{...f.geometry,coordinates:coords.map((pt:number[])=>
      pt[0]>=5 && pt[0]<=40 && pt[1]>=65 && pt[1]<=100 ? [pt[1],pt[0],...pt.slice(2)] : pt
    )}} : f);
    nodeSet.add(Math.round(lon1 * 100000) * 10000000 + Math.round(lat1 * 100000));
    nodeSet.add(Math.round(lon2 * 100000) * 10000000 + Math.round(lat2 * 100000));

    // Scan all vertices along the polyline to compute exact convex envelope
    for (const pt of coords) {
      if (Array.isArray(pt) && pt.length >= 2 && isValidCoord(pt[0]) && isValidCoord(pt[1])) {
        let pLon = pt[0], pLat = pt[1];
        if (pLon >= 5 && pLon <= 40 && pLat >= 65 && pLat <= 100) {
          const t = pLon; pLon = pLat; pLat = t;
        }
        if (pLat < minLat) minLat = pLat; if (pLat > maxLat) maxLat = pLat;
        if (pLon < minLon) minLon = pLon; if (pLon > maxLon) maxLon = pLon;
      }
    }

    // Yield execution to the browser thread to prevent UI freezing on massive datasets
    if (totalFeatures > 20000 && (idx + 1) % CHUNK_SIZE === 0) {
      if (onProgress) {
        onProgress(idx + 1, totalFeatures, validRoads.length);
      }
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  if (onProgress && totalFeatures > 20000) {
    onProgress(totalFeatures, totalFeatures, validRoads.length);
  }

  if (validRoads.length === 0 || nodeSet.size === 0) {
    const err = 'No valid roads remaining after geometry validation.';
    console.error(`[STEP 2 Error] ${err}`);
    return {
      validRoads: [], skippedCount, nodeCount: 0,
      minLat: 0, maxLat: 0, minLon: 0, maxLon: 0, centerLat: 0, centerLon: 0, radiusKm: 0,
      isValid: false, errorDetail: err,
    };
  }

  const centerLat = (minLat + maxLat) / 2;
  const centerLon = (minLon + maxLon) / 2;

  // Calculate bounding radius in km (approx using degree distances)
  const dLatKm = (maxLat - minLat) * 111.32;
  const dLonKm = (maxLon - minLon) * (111.32 * Math.cos(centerLat * (Math.PI / 180)));
  const radiusKm = Math.sqrt(dLatKm * dLatKm + dLonKm * dLonKm) / 2;

  // STEP 3: Print Validation logs
  console.log('====================================================');
  console.log('[STEP 3: GRAPH VALIDATION REPORT]');
  console.log(`  Number of Nodes:     ${nodeSet.size}`);
  console.log(`  Number of Roads:     ${validRoads.length}`);
  console.log(`  Bounding Box:        [${minLon.toFixed(5)}, ${minLat.toFixed(5)}] to [${maxLon.toFixed(5)}, ${maxLat.toFixed(5)}]`);
  console.log(`  Center Latitude:     ${centerLat.toFixed(6)}`);
  console.log(`  Center Longitude:    ${centerLon.toFixed(6)}`);
  console.log(`  Min Latitude:        ${minLat.toFixed(6)}, Max Latitude: ${maxLat.toFixed(6)}`);
  console.log(`  Min Longitude:       ${minLon.toFixed(6)}, Max Longitude: ${maxLon.toFixed(6)}`);
  console.log(`  City Radius (km):    ${radiusKm.toFixed(2)} km`);
  console.log('====================================================');

  return {
    validRoads,
    skippedCount,
    nodeCount: nodeSet.size,
    minLat, maxLat, minLon, maxLon,
    centerLat, centerLon,
    radiusKm,
    isValid: true
  };
}

// ── STEP 4 & 10: Compute City Bounds and fitBounds() ────────────────────────────────────
export interface CameraBounds {
  longitude: number;
  latitude: number;
  zoom: number;
  pitch: number;
  bearing: number;
  near: number;
  far: number;
}

export function fitBounds(minLon: number, minLat: number, maxLon: number, maxLat: number, width = 1280, height = 720): CameraBounds {
  let lon = (minLon + maxLon) / 2;
  let lat = (minLat + maxLat) / 2;

  // Warn if center coordinates are invalid
  if (lon === 0 && lat === 0) {
    console.warn('[Camera Viewport WARNING] Computed center was (0,0,0). Boundary geometry required.');
  }

  const lonDiff = Math.max(0.005, Math.abs(maxLon - minLon));

  // deck.gl projects the world to 512 pixels at zoom zero.
  const padding = 0.88;
  const zoomLon = Math.log2((Math.max(1,width) * padding * 360) / (lonDiff * 512));

  // For latitude in WebMercator: y = ln(tan(pi/4 + lat/2))
  const latRad1 = Math.max(-85, Math.min(85, minLat)) * Math.PI / 180;
  const latRad2 = Math.max(-85, Math.min(85, maxLat)) * Math.PI / 180;
  const y1 = Math.log(Math.tan(Math.PI / 4 + latRad1 / 2));
  const y2 = Math.log(Math.tan(Math.PI / 4 + latRad2 / 2));
  const yDiff = Math.max(0.0001, Math.abs(y2 - y1));
  const zoomLat = Math.log2((Math.max(1,height) * padding * 2 * Math.PI) / (yDiff * 512));

  lat=Math.atan(Math.sinh((y1+y2)/2))*180/Math.PI;
  const computedZoom = Math.max(0, Math.min(16.5, Math.floor(Math.min(zoomLon, zoomLat) * 10) / 10));

  console.log(`[Camera Viewport] Auto-Center: [${lon.toFixed(4)}, ${lat.toFixed(4)}] at zoom ${computedZoom} (LonZoom: ${zoomLon.toFixed(2)}, LatZoom: ${zoomLat.toFixed(2)})`);

  return {
    longitude: Math.round(lon * 10000) / 10000,
    latitude: Math.round(lat * 10000) / 10000,
    zoom: computedZoom,
    pitch: 0,
    bearing: 0,
    near: 0.1,
    far: 50000, // Wide clipping plane to prevent distance culling/blackouts
  };
}

/**
 * Normalizes bounding box representation from either [minLon, minLat, maxLon, maxLat]
 * or [minLat, minLon, maxLat, maxLon] into standard GeoJSON [minLon, minLat, maxLon, maxLat].
 */
export function normalizeBbox(bbox: any): [number, number, number, number] | null {
  if (!Array.isArray(bbox) || bbox.length < 4) return null;
  const [a, b, c, d] = bbox.map(Number);
  if (![a, b, c, d].every(n => typeof n === 'number' && Number.isFinite(n))) return null;

  // In India: Longitude ~68° to 98°, Latitude ~8° to 37°
  if (a >= 50 && b <= 45) {
    // Already [minLon, minLat, maxLon, maxLat]
    return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
  } else if (a <= 45 && b >= 50) {
    // Formatted as [minLat, minLon, maxLat, maxLon]
    return [Math.min(b, d), Math.min(a, c), Math.max(b, d), Math.max(a, c)];
  } else {
    // Fallback: order min/max
    return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
  }
}

/**
 * Universally extracts clean PathLayer paths from any municipal boundary representation.
 * Supports GeoJSON Feature, FeatureCollection, Polygon, MultiPolygon, nested arrays, and boundary metadata objects.
 * Enforces [longitude, latitude] coordinate order, closes rings, and rejects invalid vertices.
 */
export function extractBoundaryPaths(boundaryInput: any): Array<{ path: [number, number][] }> {
  if (!boundaryInput) return [];
  let geom = boundaryInput;
  if (geom.boundary_geometry) geom = geom.boundary_geometry;
  if (geom.geometry) geom = geom.geometry;

  const paths: Array<{ path: [number, number][] }> = [];

  const sanitizePoint = (pt: any): [number, number] | null => {
    if (!Array.isArray(pt) || pt.length < 2) return null;
    let [lon, lat] = pt;
    if (typeof lon !== 'number' || typeof lat !== 'number' || !Number.isFinite(lon) || !Number.isFinite(lat)) return null;
    // Detect swapped lat/lon (in India, lat is 6-38, lon is 68-98)
    if (lon >= 5 && lon <= 40 && lat >= 65 && lat <= 100) {
      const tmp = lon; lon = lat; lat = tmp;
    }
    if (Math.abs(lon) > 180 || Math.abs(lat) > 90) return null;
    return [lon, lat];
  };

  const processRing = (ring: any[]) => {
    if (!Array.isArray(ring) || ring.length < 3) return;
    const cleanRing: [number, number][] = [];
    for (const pt of ring) {
      const p = sanitizePoint(pt);
      if (p) cleanRing.push(p);
    }
    if (cleanRing.length >= 3) {
      // Ensure ring is closed
      const first = cleanRing[0]!;
      const last = cleanRing[cleanRing.length - 1]!;
      if (first[0] !== last[0] || first[1] !== last[1]) {
        cleanRing.push([first[0], first[1]]);
      }
      paths.push({ path: cleanRing });
    }
  };

  if (geom.type === 'FeatureCollection' && Array.isArray(geom.features)) {
    for (const feat of geom.features) {
      paths.push(...extractBoundaryPaths(feat));
    }
  } else if (geom.type === 'Feature' && geom.geometry) {
    paths.push(...extractBoundaryPaths(geom.geometry));
  } else if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
    for (const ring of geom.coordinates) processRing(ring);
  } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
    for (const poly of geom.coordinates) {
      if (Array.isArray(poly)) {
        for (const ring of poly) processRing(ring);
      }
    }
  } else if (Array.isArray(geom)) {
    if (geom.length > 0 && typeof geom[0]?.[0] === 'number') {
      processRing(geom);
    } else if (geom.length > 0 && Array.isArray(geom[0]) && typeof geom[0]?.[0]?.[0] === 'number') {
      for (const ring of geom) processRing(ring);
    } else if (geom.length > 0 && Array.isArray(geom[0]) && Array.isArray(geom[0]?.[0]) && typeof geom[0]?.[0]?.[0]?.[0] === 'number') {
      for (const poly of geom) {
        if (Array.isArray(poly)) {
          for (const ring of poly) processRing(ring);
        }
      }
    }
  }
  return paths;
}

/**
 * Fits the city viewport camera strictly from the authoritative municipal boundary extent.
 * Priority:
 *   1. Direct geometry vertices via extractBoundaryPaths (authoritative true envelope)
 *   2. boundaryMetadata.bbox
 *   3. fallbackBbox
 *   4. fallback to road network bounds ONLY if no municipal boundary exists.
 */
export function fitMunicipalBoundary(
  cityBoundary: any,
  width = typeof window !== 'undefined' ? window.innerWidth : 1280,
  height = typeof window !== 'undefined' ? window.innerHeight : 720
): CameraBounds | null {
  const paths = extractBoundaryPaths(cityBoundary);
  if (paths.length > 0) {
    let minLon = 180, maxLon = -180, minLat = 90, maxLat = -90;
    for (const p of paths) {
      for (const [lon, lat] of p.path) {
        if (lon < minLon) minLon = lon; if (lon > maxLon) maxLon = lon;
        if (lat < minLat) minLat = lat; if (lat > maxLat) maxLat = lat;
      }
    }
    if (minLon < maxLon && minLat < maxLat) {
      console.log(`[Camera Viewport] Fitting camera to authoritative municipal boundary envelope: [${minLon.toFixed(4)}, ${minLat.toFixed(4)}] to [${maxLon.toFixed(4)}, ${maxLat.toFixed(4)}]`);
      return fitBounds(minLon, minLat, maxLon, maxLat, width, height);
    }
  }

  // Fallback to bbox if coordinates array not yet populated
  const rawBbox = cityBoundary?.bbox || cityBoundary?.boundary_metadata?.bbox;
  const normBbox = normalizeBbox(rawBbox);
  if (normBbox) {
    return fitBounds(normBbox[0], normBbox[1], normBbox[2], normBbox[3], width, height);
  }

  // STAGE 9.3: EXPLICIT UNAVAILABLE STATE (Zero arbitrary city coordinate fallback)
  return null;
}

/**
 * Compatibility alias for fitMunicipalCamera -> delegates to fitMunicipalBoundary
 */
export function fitMunicipalCamera(
  boundaryMetadata: any,
  fallbackBbox: any,
  validatedRoads?: any,
  width = typeof window !== 'undefined' ? window.innerWidth : 1280,
  height = typeof window !== 'undefined' ? window.innerHeight : 720
): CameraBounds | null {
  if (boundaryMetadata) {
    const b = fitMunicipalBoundary(boundaryMetadata, width, height);
    if (b) return b;
  }
  const muniBbox = normalizeBbox(fallbackBbox);
  if (muniBbox) {
    return fitBounds(muniBbox[0], muniBbox[1], muniBbox[2], muniBbox[3], width, height);
  }
  // STAGE 9.3: EXPLICIT UNAVAILABLE STATE (Zero road-network fallback, boundary required)
  return null;
}

// ── STEP 9, 11, 14: Three.js Production Geometry Engine ───────────────────────────────
export class ThreeGISRendererEngine {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer | null = null;
  private currentMesh: THREE.LineSegments | null = null;
  private ambientLight: THREE.AmbientLight;
  private directionalLight: THREE.DirectionalLight;
  private isDisposed: boolean = false;

  constructor(containerWidth = 1280, containerHeight = 720) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030610);

    // Camera with safe clipping planes (STEP 10)
    this.camera = new THREE.PerspectiveCamera(60, containerWidth / containerHeight, 0.1, 50000);
    this.camera.position.set(0, 0, 1000);
    this.camera.lookAt(0, 0, 0);

    // Lighting (STEP 11)
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    this.directionalLight = new THREE.DirectionalLight(0x00ff9d, 1.2);
    this.directionalLight.position.set(500, 1000, 800);
    this.scene.add(this.ambientLight);
    this.scene.add(this.directionalLight);
    console.log('[STEP 11: Lighting Initialization] AmbientLight, DirectionalLight, and projection aspect ratio configured.');
  }

  public attachRenderer(canvas: HTMLCanvasElement) {
    if (!canvas) return;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    // Tone mapping (STEP 11)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    console.log('[STEP 11: Renderer Setup] WebGLRenderer tone mapping ACESFilmicToneMapping active.');
  }

  // STEP 9: Three.js Safety & STEP 14: Progressive Asynchronous Build
  public async buildRoadGeometryAsync(validRoads: any[], centerLon: number, centerLat: number): Promise<boolean> {
    if (this.isDisposed) return false;
    console.log('[STAGE 6: Three.js Geometry] Generating async BufferGeometry & LineSegments buffers...');
    
    // Safety check: Never create BufferGeometry with empty arrays or zero vertices
    if (!validRoads || validRoads.length === 0) {
      console.warn('[STEP 9 Three.js Safety] Zero vertices received! Skipping BufferGeometry & LineSegments creation to prevent shader crash.');
      return false;
    }

    // Dispose previous geometry before loading another city (STEP 9)
    this.disposePreviousGeometry();

    const positions: number[] = [];
    const colors: number[] = [];
    const color = new THREE.Color();

    // Fast synchronous single-pass BufferGeometry construction (<10ms)
    validRoads.forEach(f => {
      const coords = f.geometry.coordinates;
      if (coords && coords.length >= 2) {
        const [src, tgt] = coords;
        // Transform GPS coordinates to Three.js local space around city center
        const x1 = (src[0] - centerLon) * 111320 * Math.cos(centerLat * (Math.PI / 180));
        const y1 = (src[1] - centerLat) * 111320;
        const x2 = (tgt[0] - centerLon) * 111320 * Math.cos(centerLat * (Math.PI / 180));
        const y2 = (tgt[1] - centerLat) * 111320;

        if (isValidCoord(x1) && isValidCoord(y1) && isValidCoord(x2) && isValidCoord(y2)) {
          positions.push(x1, y1, 0, x2, y2, 0);
          const rci = f.properties?.rci ?? 70;
          if (rci >= 75) color.setHex(0x00ff9d);
          else if (rci >= 50) color.setHex(0xffd93d);
          else color.setHex(0xff3b6b);
          colors.push(color.r, color.g, color.b, color.r, color.g, color.b);
        }
      }
    });

    if (positions.length === 0) {
      console.warn('[STEP 9 Three.js Safety] Calculated position buffer is empty. Aborting geometry binding.');
      return false;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const material = new THREE.LineBasicMaterial({ vertexColors: true, linewidth: 1.5 });
    
    // Safety check: Never create LineSegments with zero vertices
    this.currentMesh = new THREE.LineSegments(geometry, material);
    this.scene.add(this.currentMesh);

    console.log(`[STEP 9: Three.js Safety Verification] BufferGeometry instantiated successfully with ${positions.length / 3} vertices.`);
    return true;
  }

  public handleResize(width: number, height: number) {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.renderer) {
      this.renderer.setSize(width, height);
    }
  }

  public render() {
    if (this.renderer && !this.isDisposed) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public disposePreviousGeometry() {
    if (this.currentMesh) {
      console.log('[STEP 9 Three.js Safety] Disposing previous BufferGeometry and Material before loading new city...');
      this.scene.remove(this.currentMesh);
      this.currentMesh.geometry.dispose();
      if (Array.isArray(this.currentMesh.material)) {
        this.currentMesh.material.forEach(m => m.dispose());
      } else {
        this.currentMesh.material.dispose();
      }
      this.currentMesh = null;
    }
  }

  public destroy() {
    this.isDisposed = true;
    this.disposePreviousGeometry();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  }
}
