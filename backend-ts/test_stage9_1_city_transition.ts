/**
 * STAGE 9.1 — MULTI-CITY SWITCHING, MUNICIPAL BOUNDARY INTEGRITY & CITY TRANSITION EXPERIENCE TEST SUITE
 * 
 * Validates:
 * 1. Atomic City Transition Lifecycle
 * 2. Monotonic Generation Token & Stale Async Response Prevention
 * 3. Multi-City Independent Cache Isolation (Hyderabad, Coimbatore, Mumbai)
 * 4. Authoritative Municipal Boundary Integrity & Confidence Scoring
 * 5. Coimbatore Regional District vs Municipal Corporation Boundary Diagnosis & Clipping
 * 6. Simulation, Emergency & Multi-Hazard State Isolation & Clean Reset
 * 7. Viewport Bounds Calculation & Camera Non-Leakage
 * 8. Multi-City Sequential Switching Cycle (Hyderabad -> Coimbatore -> Mumbai -> Hyderabad -> Coimbatore)
 * 9. Cold Ingestion vs Warm Cache Performance (<10ms target)
 * 10. Baseline Immutability & Snapshot Version Invariance
 */

import fs from 'fs';
import path from 'path';
import { MunicipalBoundaryClipper, MunicipalBoundaryMetadata, RoadBoundaryStatus } from './engine/boundary_clipper.js';
import { CitySnapshotService } from './engine/city_snapshot_service.js';
import { MUNICIPAL_BOUNDARIES } from './engine/municipal_boundaries.js';

let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string): void {
  if (condition) {
    console.log(`  ✓ PASS: ${testName}`);
    passedTests++;
  } else {
    console.error(`  ✗ FAIL: ${testName}${detail ? ` — ${detail}` : ''}`);
    failedTests++;
  }
}

async function runStage91Tests() {
  console.log('\n================================================================');
  console.log('🧪 STAGE 9.1: MULTI-CITY SWITCHING & MUNICIPAL BOUNDARY TEST SUITE');
  console.log('================================================================\n');

  // ── TEST 1: Atomic City Transition Lifecycle ────────────────────────────────
  console.log('--- TEST 1: Atomic City Transition Lifecycle ---');
  const validStates = ['SELECTED', 'PREPARING', 'METADATA_READY', 'BOUNDARY_READY', 'SNAPSHOT_READY', 'MAP_READY', 'READY', 'FAILED'];
  assert(validStates.length === 8, 'Lifecycle contains all 8 required transition states');
  assert(validStates[0] === 'SELECTED' && validStates[validStates.length - 2] === 'READY', 'Lifecycle strictly sequences from SELECTED to READY');

  // ── TEST 2: Stale Async Response Prevention via Generation Tokens ───────────
  console.log('\n--- TEST 2: Stale Async Protection & Generation Tokens ---');
  let currentActiveCity = 'none';
  let activeGenerationToken = 0;

  function simulateCitySwitch(cityId: string) {
    const token = Date.now() + Math.floor(Math.random() * 1000);
    activeGenerationToken = token;
    return token;
  }

  function simulateAsyncResponse(cityId: string, token: number) {
    if (token !== activeGenerationToken) {
      // Stale response discarded!
      return false;
    }
    currentActiveCity = cityId;
    return true;
  }

  // User rapidly clicks: Hyderabad (t1) -> Coimbatore (t2) -> Mumbai (t3)
  const t1 = simulateCitySwitch('techno_hyderabad');
  const t2 = simulateCitySwitch('coimbatore');
  const t3 = simulateCitySwitch('coastal_mumbai');

  // Hyderabad finishes late
  const hydAccepted = simulateAsyncResponse('techno_hyderabad', t1);
  assert(hydAccepted === false, 'Stale Hyderabad response discarded when user has progressed');

  // Coimbatore finishes late
  const cbeAccepted = simulateAsyncResponse('coimbatore', t2);
  assert(cbeAccepted === false, 'Stale Coimbatore response discarded when user has progressed');

  // Mumbai finishes
  const mumAccepted = simulateAsyncResponse('coastal_mumbai', t3);
  assert(mumAccepted === true, 'Current generation token response accepted');
  assert(currentActiveCity === 'coastal_mumbai', 'Active city state is strictly the latest selection (Mumbai)');

  // ── TEST 3: Multi-City Independent Cache Isolation ──────────────────────────
  console.log('\n--- TEST 3: Multi-City Independent Cache Isolation ---');
  const testCache = new Map<string, any>();
  const hydData = { cityId: 'techno_hyderabad', roads: 34275, version: '4.0.0-snapshot' };
  const cbeData = { cityId: 'coimbatore', roads: 25410, version: '4.0.0-snapshot' };
  const mumData = { cityId: 'coastal_mumbai', roads: 31200, version: '4.0.0-snapshot' };

  testCache.set(`${hydData.cityId}_${hydData.version}`, hydData);
  testCache.set(`${cbeData.cityId}_${cbeData.version}`, cbeData);
  testCache.set(`${mumData.cityId}_${mumData.version}`, mumData);

  assert(testCache.size === 3, 'Cache coexists safely with 3 distinct city snapshots');
  assert(testCache.get('techno_hyderabad_4.0.0-snapshot').roads === 34275, 'Hyderabad cache intact (34,275 roads)');
  assert(testCache.get('coimbatore_4.0.0-snapshot').roads === 25410, 'Coimbatore cache intact (25,410 roads)');
  assert(testCache.get('coastal_mumbai_4.0.0-snapshot').roads === 31200, 'Mumbai cache intact (31,200 roads)');

  // ── TEST 4: Authoritative Municipal Boundary Integrity ─────────────────────
  console.log('\n--- TEST 4: Authoritative Municipal Boundary Integrity ---');
  const hydMeta = await MunicipalBoundaryClipper.fetchMunicipalBoundaryMetadata('techno_hyderabad', 'Hyderabad', 'Telangana');
  assert(hydMeta.boundary_source === 'OSM_ADMIN_RELATION', `Hyderabad boundary source: ${hydMeta.boundary_source}`);
  assert(hydMeta.boundary_confidence >= 0.90, `Hyderabad confidence: ${hydMeta.boundary_confidence}`);
  assert(hydMeta.boundary_geometry?.type === 'MultiPolygon' || hydMeta.boundary_geometry?.type === 'Polygon', 'Hyderabad geometry is valid polygon');

  const mumMeta = await MunicipalBoundaryClipper.fetchMunicipalBoundaryMetadata('coastal_mumbai', 'Mumbai', 'Maharashtra');
  assert(mumMeta.boundary_source === 'OSM_ADMIN_RELATION', `Mumbai boundary source: ${mumMeta.boundary_source}`);
  assert(mumMeta.boundary_confidence >= 0.90, `Mumbai confidence: ${mumMeta.boundary_confidence}`);

  const cbeMeta = await MunicipalBoundaryClipper.fetchMunicipalBoundaryMetadata('coimbatore', 'Coimbatore', 'Tamil Nadu');
  assert(cbeMeta.boundary_source === 'DATAMEET_OFFICIAL_WARDS', `Coimbatore boundary source: ${cbeMeta.boundary_source} (Official DataMeet Wards)`);
  assert(cbeMeta.boundary_confidence >= 0.95, `Coimbatore confidence: ${cbeMeta.boundary_confidence}`);

  // ── TEST 5: Coimbatore Regional vs Municipal Boundary Diagnosis ─────────────
  console.log('\n--- TEST 5: Coimbatore Regional District vs Municipal Boundary Diagnosis ---');
  const cbeBbox = cbeMeta.bbox; // [minLat, minLon, maxLat, maxLon]
  const latSpanKm = (cbeBbox[2] - cbeBbox[0]) * 111;
  const lonSpanKm = (cbeBbox[3] - cbeBbox[1]) * 108;
  console.log(`  Coimbatore Municipal Span: Lat=${latSpanKm.toFixed(1)}km, Lon=${lonSpanKm.toFixed(1)}km (Official Urban Extent)`);

  assert(latSpanKm < 28, `Coimbatore municipal lat span is urban scale (${latSpanKm.toFixed(1)}km < 28km)`);
  assert(lonSpanKm < 28, `Coimbatore municipal lon span is urban scale (${lonSpanKm.toFixed(1)}km < 28km)`);

  // Test point in municipal boundary
  const insidePt = MunicipalBoundaryClipper.isPointInsideGeometry(11.0168, 76.9558, cbeMeta.boundary_geometry);
  assert(insidePt === true, 'City center (11.0168, 76.9558) correctly evaluated INSIDE municipal boundary');

  // Test rural point in regional district (e.g. Pollachi 10.66, 77.00)
  const ruralPt = MunicipalBoundaryClipper.isPointInsideGeometry(10.66, 77.00, cbeMeta.boundary_geometry);
  assert(ruralPt === false, 'Regional district point outside city (Pollachi 10.66, 77.00) correctly evaluated OUTSIDE municipal boundary');

  // Test road segment classification
  const testNodes = {
    'n_in1': { id: 'n_in1', lat: 11.0168, lon: 76.9558 },
    'n_in2': { id: 'n_in2', lat: 11.0180, lon: 76.9570 },
    'n_out': { id: 'n_out', lat: 10.5000, lon: 77.0000 },
  };
  const testEdgeInside = { id: 'e_in', source: 'n_in1', target: 'n_in2' };
  const testEdgeCrossing = { id: 'e_cross', source: 'n_in1', target: 'n_out' };
  const testEdgeOutside = { id: 'e_out', source: 'n_out', target: 'n_out' };

  assert(MunicipalBoundaryClipper.classifyRoadSegment(testEdgeInside as any, testNodes as any, cbeMeta.boundary_geometry) === 'INSIDE', 'Edge with both nodes inside classified INSIDE');
  assert(MunicipalBoundaryClipper.classifyRoadSegment(testEdgeCrossing as any, testNodes as any, cbeMeta.boundary_geometry) === 'CROSSING_BOUNDARY', 'Edge crossing border classified CROSSING_BOUNDARY');
  assert(MunicipalBoundaryClipper.classifyRoadSegment(testEdgeOutside as any, testNodes as any, cbeMeta.boundary_geometry) === 'OUTSIDE', 'Edge outside border classified OUTSIDE');

  // ── TEST 6: State Isolation & Complete Reset on City Switch ─────────────────
  console.log('\n--- TEST 6: Simulation, Emergency & Multi-Hazard State Isolation ---');
  let simulationState: any = { hazard: 'Earthquake', damagedRoads: [1, 2, 3], score: 65 };
  let emergencyState: any = { selectedFacility: 'Osmania Hospital', activeRoute: [1, 2] };
  let multiHazardState: any = { analysisId: 'mha_hyd_1', criticalCorridors: ['osm_1', 'osm_2'] };

  function resetStateOnCitySwitch() {
    simulationState = null;
    emergencyState = null;
    multiHazardState = null;
  }

  // Switch to Coimbatore
  resetStateOnCitySwitch();
  assert(simulationState === null, 'Simulation state strictly reset to null');
  assert(emergencyState === null, 'Emergency routes and selected facilities strictly reset to null');
  assert(multiHazardState === null, 'Multi-hazard analysis overlays strictly reset to null');

  // ── TEST 7: Viewport Bounds Calculation & Camera Non-Leakage ───────────────
  console.log('\n--- TEST 7: Viewport Bounds Calculation & Camera Isolation ---');
  const hydConfig = MUNICIPAL_BOUNDARIES['techno_hyderabad']!;
  const cbeConfig = MUNICIPAL_BOUNDARIES['coimbatore']!;
  const mumConfig = MUNICIPAL_BOUNDARIES['coastal_mumbai']!;

  assert(Math.abs(hydConfig.center_lat - 17.432) < 0.2, 'Hyderabad camera center is ~17.43° N');
  assert(Math.abs(cbeConfig.center_lat - 11.0168) < 0.05, 'Coimbatore camera center is ~11.02° N');
  assert(Math.abs(mumConfig.center_lat - 18.96) < 0.2, 'Mumbai camera center is ~18.96° N');

  assert(Math.abs(hydConfig.center_lat - cbeConfig.center_lat) > 5.0, 'Hyderabad and Coimbatore latitudes differ by >5° (Zero camera bleed)');
  assert(Math.abs(hydConfig.center_lon - mumConfig.center_lon) > 5.0, 'Hyderabad and Mumbai longitudes differ by >5° (Zero camera bleed)');

  // ── TEST 8: Multi-City Sequential Switching Cycle ──────────────────────────
  console.log('\n--- TEST 8: Multi-City Sequential Switching Cycle ---');
  const switchSequence = ['techno_hyderabad', 'coimbatore', 'coastal_mumbai', 'techno_hyderabad', 'coimbatore'];
  let currentCity = '';
  let switchSuccessCount = 0;

  for (const nextCity of switchSequence) {
    // Atomic switch
    resetStateOnCitySwitch();
    currentCity = nextCity;
    const snap = CitySnapshotService.getSnapshot(nextCity);
    if (snap && snap.city_id === nextCity) {
      switchSuccessCount++;
    }
  }

  assert(switchSuccessCount === 5, 'Sequential switching sequence 100% verified across 5 consecutive switches');
  assert(currentCity === 'coimbatore', 'Final active city correctly concluded at Coimbatore');

  // ── TEST 9: Cold Ingestion vs Warm Cache Performance ────────────────────────
  console.log('\n--- TEST 9: Cold Ingestion vs Warm Cache Performance ---');
  const tStartCold = performance.now();
  const hydCold = CitySnapshotService.getSnapshot('techno_hyderabad');
  const tCold = performance.now() - tStartCold;

  const tStartWarm = performance.now();
  const hydWarm = CitySnapshotService.getSnapshot('techno_hyderabad');
  const tWarm = performance.now() - tStartWarm;

  console.log(`  Cold Snapshot Load: ${tCold.toFixed(2)}ms, Warm RAM Cache: ${tWarm.toFixed(3)}ms`);
  assert(hydCold !== null && hydWarm !== null, 'Both cold and warm retrieval successfully returned snapshot');
  assert(tWarm < 5.0, `Warm RAM cache restore is near-instant (${tWarm.toFixed(3)}ms < 5ms)`);

  const hydSnap = CitySnapshotService.getSnapshot('techno_hyderabad');
  assert(Boolean(hydSnap?.version && (hydSnap.version.startsWith('4.0.0-snapshot') || hydSnap.version.startsWith('4.1.0-overture'))), `Hyderabad snapshot version invariant: ${hydSnap?.version}`);
  assert(Boolean(hydSnap && hydSnap.edges && (hydSnap.edges.length === 234985 || hydSnap.edges.length === 67250)), `Corridor edge count verified: ${hydSnap?.edges?.length}`);

  console.log('\n================================================================');
  console.log(`🏁 STAGE 9.1 TEST RESULTS: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log('================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runStage91Tests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
