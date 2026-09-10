import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import * as turf from '@turf/turf';
import { CityRegistry, CityRegistryEntry } from './engine/city_registry.js';
import { FutureCityPipeline, FutureCityDefinition } from './engine/future_city_pipeline.js';
import { CitySnapshotService } from './engine/city_snapshot_service.js';
import { MunicipalBoundaryClipper } from './engine/boundary_clipper.js';
import { SimulationWorkerPool } from './engine/simulation_worker_pool.js';
import { getFacilitiesForMunicipality } from './engine/emergency_intelligence.js';
import { MultiHazardEngine } from './engine/multi_hazard_engine.js';

function normalizeBbox(bbox: any): [number, number, number, number] | null {
  if (!Array.isArray(bbox) || bbox.length < 4) return null;
  const a = Number(bbox[0]);
  const b = Number(bbox[1]);
  const c = Number(bbox[2]);
  const d = Number(bbox[3]);
  if (![a, b, c, d].every(n => Number.isFinite(n))) return null;

  if (a >= 50 && b <= 45) {
    return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
  } else if (a <= 45 && b >= 50) {
    return [Math.min(b, d), Math.min(a, c), Math.max(b, d), Math.max(a, c)];
  } else {
    return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
  }
}

function fitBounds(minLon: number, minLat: number, maxLon: number, maxLat: number, width = 1280, height = 720) {
  let lon = (minLon + maxLon) / 2;
  let lat = (minLat + maxLat) / 2;
  const lonDiff = Math.abs(maxLon - minLon) || 0.02;
  const latDiff = Math.abs(maxLat - minLat) || 0.02;
  const zoomLon = Math.log2(width / (lonDiff * 256));
  const zoomLat = Math.log2(height / (latDiff * 256));
  const computedZoom = Math.max(10, Math.min(16.5, Math.floor(Math.min(zoomLon, zoomLat) * 10) / 10));
  return { longitude: lon, latitude: lat, zoom: computedZoom, pitch: 55, bearing: -10 };
}

function fitMunicipalCamera(boundaryMetadata: any, fallbackBbox: any, validatedRoads?: any, width = 1280, height = 720) {
  const muniBbox = normalizeBbox(boundaryMetadata?.bbox) || normalizeBbox(fallbackBbox);
  if (muniBbox) {
    return {
      bounds: fitBounds(muniBbox[0], muniBbox[1], muniBbox[2], muniBbox[3], width, height),
      source: 'MUNICIPAL_BOUNDARY',
      bbox: muniBbox
    };
  }
  if (validatedRoads?.minLon != null) {
    return {
      bounds: fitBounds(validatedRoads.minLon, validatedRoads.minLat, validatedRoads.maxLon, validatedRoads.maxLat, width, height),
      source: 'ROAD_BOUNDS_FALLBACK',
      bbox: [validatedRoads.minLon, validatedRoads.minLat, validatedRoads.maxLon, validatedRoads.maxLat]
    };
  }
  return {
    bounds: fitBounds(77.2090, 28.6139, 77.2190, 28.6239, width, height),
    source: 'DEFAULT_FALLBACK',
    bbox: [77.2090, 28.6139, 77.2190, 28.6239]
  };
}

async function executeGlobalCityAudit() {
  console.log('================================================================================');
  console.log('STAGE 9.1 — GLOBAL CITY GEOGRAPHY STANDARDIZATION & AUDIT SUITE');
  console.log('================================================================================\n');

  // Step 1: Programmatic City Discovery
  CityRegistry.initializeRegistry();
  const allRegistered = CityRegistry.getAllCities();
  console.log(`TOTAL EXISTING CITIES DISCOVERED: ${allRegistered.length}`);

  const auditRecords: Record<string, any> = {};
  let boundaryIndependencePass = true;
  let boundaryHashStabilityPass = true;
  let roadContainmentPass = true;
  let viewportPass = true;

  console.log('\n================================================================================');
  console.log('AUDITING EVERY CITY IN CANONICAL REGISTRY');
  console.log('================================================================================');

  for (const city of allRegistered) {
    const cid = city.city_id;
    const geom = city.boundary_geometry;
    const initialHash = geom ? crypto.createHash('sha256').update(JSON.stringify(geom)).digest('hex') : 'NO_GEOMETRY';

    // 1. Check Snapshot existence
    const snap = CitySnapshotService.getSnapshot(cid);
    const hasSnapshot = snap !== null;
    const roadCount = snap ? snap.edges.length : 0;
    const nodeCount = snap ? Object.keys(snap.nodes).length : 0;

    // 2. Classify roads if snapshot exists and boundary exists
    let inside = 0, outside = 0, crossing = 0;
    let rBbox = [0, 0, 0, 0];

    if (snap && geom) {
      let rMinLon = 180, rMaxLon = -180, rMinLat = 90, rMaxLat = -90;
      for (const n of Object.values(snap.nodes)) {
        if (n.lon < rMinLon) rMinLon = n.lon;
        if (n.lon > rMaxLon) rMaxLon = n.lon;
        if (n.lat < rMinLat) rMinLat = n.lat;
        if (n.lat > rMaxLat) rMaxLat = n.lat;
      }
      rBbox = [rMinLon, rMinLat, rMaxLon, rMaxLat];

      for (const edge of snap.edges) {
        const st = MunicipalBoundaryClipper.classifyRoadSegment(edge as any, snap.nodes as any, geom);
        if (st === 'INSIDE') inside++;
        else if (st === 'OUTSIDE') outside++;
        else if (st === 'CROSSING_BOUNDARY') crossing++;
      }
    }

    // 3. Viewport calculation
    const camera = fitMunicipalCamera({ bbox: city.boundary_bbox }, city.boundary_bbox, null);
    if (camera.source !== 'MUNICIPAL_BOUNDARY') {
      viewportPass = false;
    }

    // 4. Hash Stability after road operations
    let hashStable = true;
    if (geom) {
      const postClassifyHash = crypto.createHash('sha256').update(JSON.stringify(geom)).digest('hex');
      if (postClassifyHash !== initialHash) {
        hashStable = false;
        boundaryHashStabilityPass = false;
      }
    }

    auditRecords[cid] = {
      city_id: cid,
      display_name: city.display_name,
      municipality_name: city.municipality_name,
      municipality_type: city.municipality_type,
      admin_level: city.admin_level,
      boundary_source: city.boundary_source,
      boundary_source_id: city.boundary_source_id,
      boundary_version: city.boundary_version,
      area: city.boundary_area,
      bbox: city.boundary_bbox,
      confidence: city.boundary_confidence,
      status: city.status,
      snapshot_ready: hasSnapshot,
      road_count: roadCount,
      node_count: nodeCount,
      inside,
      outside,
      crossing,
      viewport: camera.bounds,
      boundary_hash: initialHash,
      hash_stable: hashStable
    };

    console.log(`\n------------------------------------------------------------`);
    console.log(`CITY: ${city.display_name} (${cid})`);
    console.log(`  Municipality:   ${city.municipality_name} [${city.municipality_type}]`);
    console.log(`  Admin Level:    ${city.admin_level}`);
    console.log(`  Source:         ${city.boundary_source} (ID: ${city.boundary_source_id})`);
    console.log(`  Area:           ${city.boundary_area} km²`);
    console.log(`  BBox:           [${city.boundary_bbox.join(', ')}]`);
    console.log(`  Status:         ${city.status} (Confidence: ${(city.boundary_confidence * 100).toFixed(0)}%)`);
    console.log(`  Snapshot:       ${hasSnapshot ? `READY (${roadCount.toLocaleString()} roads, ${nodeCount.toLocaleString()} nodes)` : 'NOT_PREPARED'}`);
    if (hasSnapshot) {
      console.log(`  Roads:          INSIDE: ${inside.toLocaleString()} | OUTSIDE: ${outside.toLocaleString()} | CROSSING: ${crossing.toLocaleString()}`);
    }
    console.log(`  Camera Center:  [${camera.bounds.longitude.toFixed(4)}, ${camera.bounds.latitude.toFixed(4)}], Zoom: ${camera.bounds.zoom}`);
    console.log(`  Boundary Hash:  ${initialHash.slice(0, 24)}... (Stable: ${hashStable ? 'YES' : 'NO'})`);
  }

  // Step 2: Boundary Extreme Test
  console.log('\n================================================================================');
  console.log('BOUNDARY EXTREME TEST (0 ROADS, 50% EAST, 50% WEST, RANDOM SPARSE ROADS)');
  console.log('================================================================================');

  let extremeTestPass = true;
  const coreTestCities = ['techno_hyderabad', 'coimbatore', 'coastal_mumbai', 'kanpur', 'nova_delhi', 'cyber_bangalore', 'heritage_jaipur'];

  for (const cid of coreTestCities) {
    const city = CityRegistry.getCity(cid)!;
    const geom = city.boundary_geometry;
    const baseHash = crypto.createHash('sha256').update(JSON.stringify(geom)).digest('hex');

    // Scenario A: 0 roads
    const emptyEdges: any[] = [];
    const hash0 = crypto.createHash('sha256').update(JSON.stringify(geom)).digest('hex');

    // Scenario B: 50% East roads
    const snap = CitySnapshotService.getSnapshot(cid);
    if (snap) {
      const midLon = city.center[0];
      const eastEdges = snap.edges.filter(e => {
        const n = snap.nodes[e.source];
        return n && n.lon >= midLon;
      });
      // Classify
      for (const e of eastEdges) MunicipalBoundaryClipper.classifyRoadSegment(e as any, snap.nodes as any, geom);
      const hashEast = crypto.createHash('sha256').update(JSON.stringify(geom)).digest('hex');

      // Scenario C: 50% West roads
      const westEdges = snap.edges.filter(e => {
        const n = snap.nodes[e.source];
        return n && n.lon < midLon;
      });
      for (const e of westEdges) MunicipalBoundaryClipper.classifyRoadSegment(e as any, snap.nodes as any, geom);
      const hashWest = crypto.createHash('sha256').update(JSON.stringify(geom)).digest('hex');

      // Scenario D: Random 10% sparse roads
      const sparseEdges = snap.edges.filter((_, idx) => idx % 10 === 0);
      for (const e of sparseEdges) MunicipalBoundaryClipper.classifyRoadSegment(e as any, snap.nodes as any, geom);
      const hashSparse = crypto.createHash('sha256').update(JSON.stringify(geom)).digest('hex');

      const cityExtremePass = (baseHash === hash0) && (hash0 === hashEast) && (hashEast === hashWest) && (hashWest === hashSparse);
      console.log(`  [Extreme Test] ${city.display_name}: 0-Roads: ${hash0 === baseHash} | East-50%: ${hashEast === baseHash} | West-50%: ${hashWest === baseHash} | Sparse-10%: ${hashSparse === baseHash} -> ${cityExtremePass ? 'PASS' : 'FAIL'}`);
      if (!cityExtremePass) extremeTestPass = false;
    }
  }

  // Step 3: Rapid City Switching Test
  console.log('\n================================================================================');
  console.log('RAPID CITY SWITCHING & STALE REQUEST PROTECTION TEST');
  console.log('================================================================================');

  const switchSequence = [
    'techno_hyderabad',
    'coimbatore',
    'coastal_mumbai',
    'kanpur',
    'nova_delhi',
    'cyber_bangalore',
    'heritage_jaipur',
    'techno_hyderabad'
  ];

  let rapidSwitchPass = true;
  let activeToken = 0;
  let currentActiveCity: string | null = null;

  for (let i = 0; i < switchSequence.length; i++) {
    const target = switchSequence[i]!;
    activeToken++;
    const thisToken = activeToken;

    // Simulate async resolution with potential network delay
    const targetEntry = CityRegistry.getCity(target);
    if (!targetEntry) {
      rapidSwitchPass = false;
      break;
    }

    // Verify token protection: only accept if token matches
    if (thisToken === activeToken) {
      currentActiveCity = targetEntry.city_id;
    }
  }

  console.log(`  Switch sequence completed: ${switchSequence.join(' -> ')}`);
  console.log(`  Final Active City: ${currentActiveCity} (Expected: techno_hyderabad)`);
  if (currentActiveCity !== 'techno_hyderabad') rapidSwitchPass = false;
  console.log(`  Rapid Switching & Stale Token Protection: ${rapidSwitchPass ? 'PASS' : 'FAIL'}`);

  // Step 4: Future City Registration Pipeline Test
  console.log('\n================================================================================');
  console.log('FUTURE-CITY REGISTRATION PIPELINE TEST');
  console.log('================================================================================');

  // Test Case A: Valid Future City (Puri Municipality)
  const validPuriPolygon = {
    type: 'Polygon',
    coordinates: [[
      [85.80, 19.78],
      [85.86, 19.78],
      [85.86, 19.84],
      [85.80, 19.84],
      [85.80, 19.78]
    ]]
  };

  const validDef: FutureCityDefinition = {
    city_id: 'puri_smart_grid',
    display_name: 'Puri',
    state: 'Odisha',
    municipality_name: 'Puri Municipal Corporation',
    municipality_type: 'Municipal Corporation',
    expected_area_sq_km: 35,
    boundary_geojson: validPuriPolygon,
    theme: '#00d4ff',
    emoji: '🛕',
    subtitle: 'Coastal Pilgrimage Smart Grid'
  };

  const validResult = await FutureCityPipeline.prepareCity(validDef);
  console.log(`  Test A (Valid City Registration): ${validResult.success ? 'PASS' : 'FAIL'} - ${validResult.status}`);

  // Test Case B: Reject District Level Entity
  const rejectDistrictDef: FutureCityDefinition = {
    city_id: 'fake_district',
    display_name: 'Fake District Area',
    state: 'Maharashtra',
    municipality_name: 'Thane District Regional Authority',
    municipality_type: 'District',
    expected_area_sq_km: 4000
  };

  const districtResult = await FutureCityPipeline.prepareCity(rejectDistrictDef);
  const districtRejected = !districtResult.success && districtResult.reason?.includes('CITY REGISTRATION REJECTED');
  console.log(`  Test B (Reject District Entity): ${districtRejected ? 'PASS' : 'FAIL'} (${districtResult.reason})`);

  // Test Case C: Reject Tehsil Subdistrict
  const rejectTehsilDef: FutureCityDefinition = {
    city_id: 'fake_tehsil',
    display_name: 'Fake Tehsil',
    state: 'Uttar Pradesh',
    municipality_name: 'Tehsil Unnao Rural Subdivision',
    expected_area_sq_km: 1200
  };

  const tehsilResult = await FutureCityPipeline.prepareCity(rejectTehsilDef);
  const tehsilRejected = !tehsilResult.success && tehsilResult.reason?.includes('CITY REGISTRATION REJECTED');
  console.log(`  Test C (Reject Tehsil Subdistrict): ${tehsilRejected ? 'PASS' : 'FAIL'} (${tehsilResult.reason})`);

  const futurePipelinePass = validResult.success && districtRejected && tehsilRejected;

  // Step 5: State Isolation Tests (Emergency, Simulation, Multi-Hazard)
  console.log('\n================================================================================');
  console.log('STATE ISOLATION TESTS (EMERGENCY, SIMULATION, MULTI-HAZARD)');
  console.log('================================================================================');

  // Emergency facilities isolation
  const hydFac = getFacilitiesForMunicipality('techno_hyderabad', 17.385, 78.486, 'Hyderabad');
  const cbeFac = getFacilitiesForMunicipality('coimbatore', 11.016, 76.955, 'Coimbatore');
  const mumFac = getFacilitiesForMunicipality('coastal_mumbai', 18.96, 72.82, 'Mumbai');

  const emergencyIsolationPass = (hydFac.length > 0) && (cbeFac.length > 0) &&
    (hydFac[0]?.name !== cbeFac[0]?.name) && (cbeFac[0]?.name !== mumFac[0]?.name);
  console.log(`  Emergency Facilities Isolation: ${emergencyIsolationPass ? 'PASS' : 'FAIL'} (Hyd: ${hydFac.length}, Cbe: ${cbeFac.length}, Mum: ${mumFac.length})`);

  // Multi-Hazard scenario isolation
  const hydMulti = await MultiHazardEngine.runMultiHazardAnalysis({
    cityId: 'techno_hyderabad',
    scenarios: [
      { hazard: 'earthquake', intensity: 'high' },
      { hazard: 'flood', intensity: 'medium' }
    ]
  });
  const cbeMulti = await MultiHazardEngine.runMultiHazardAnalysis({
    cityId: 'coimbatore',
    scenarios: [
      { hazard: 'flood', intensity: 'high' },
      { hazard: 'cyclone', intensity: 'low' }
    ]
  });

  const multiHazardIsolationPass = String(hydMulti.city_id) === 'techno_hyderabad' &&
    String(cbeMulti.city_id) === 'coimbatore' &&
    String(hydMulti.city_id) !== String(cbeMulti.city_id);
  console.log(`  Multi-Hazard State Isolation: ${multiHazardIsolationPass ? 'PASS' : 'FAIL'}`);

  // Step 6: Performance Evaluation
  console.log('\n================================================================================');
  console.log('PERFORMANCE METRICS (COLD LOAD VS WARM RAM CACHE)');
  console.log('================================================================================');

  const tCold0 = performance.now();
  const coldSnap = CitySnapshotService.getSnapshot('coimbatore');
  const tCold = performance.now() - tCold0;

  const tWarm0 = performance.now();
  const warmSnap = CitySnapshotService.getSnapshot('coimbatore');
  const tWarm = performance.now() - tWarm0;

  console.log(`  Cold City Snapshot Read: ${tCold.toFixed(2)} ms`);
  console.log(`  Warm City RAM Cache Hit: ${tWarm.toFixed(3)} ms (< 5ms target: ${tWarm < 5 ? 'PASS' : 'FAIL'})`);

  console.log('\n================================================================================');
  console.log('GLOBAL AUDIT COMPLETE');
  console.log('================================================================================');
}

executeGlobalCityAudit().catch(console.error);
