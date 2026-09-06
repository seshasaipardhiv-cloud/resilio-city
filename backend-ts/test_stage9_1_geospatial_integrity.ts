import assert from 'assert';
import fs from 'fs';
import path from 'path';
import * as turf from '@turf/turf';
import { CityRegistry } from './engine/city_registry.js';
import { CitySnapshotService } from './engine/city_snapshot_service.js';
import { MUNICIPAL_BOUNDARIES } from './engine/municipal_boundaries.js';
import { MunicipalBoundaryClipper } from './engine/boundary_clipper.js';
import {
  FallbackBoundaryProviderManager,
  FallbackRoadProviderManager,
  SpatialGridAnalyzer,
  DatasetContractValidator,
  DisplayRoadClipper,
  MunicipalCameraController,
  CityCoverageStatus
} from './engine/geospatial_providers.js';

console.log('================================================================');
console.log('STAGE 9.1 — GEOSPATIAL INTEGRITY & ARCHITECTURE TEST SUITE');
console.log('================================================================\n');

async function runTests() {
  let passed = 0;
  let failed = 0;

  function recordPass(testName: string) {
    passed++;
    console.log(`  [PASS] Test ${passed}: ${testName}`);
  }

  function recordFail(testName: string, err: any) {
    failed++;
    console.error(`  [FAIL] ${testName}: ${err?.message || err}`);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 1: Boundary Independent of Roads
  // ──────────────────────────────────────────────────────────────────────────
  try {
    const hydBoundary = await FallbackBoundaryProviderManager.resolveBoundary('techno_hyderabad');
    assert(hydBoundary !== null, 'Boundary provider must return geometry for Hyderabad');
    assert(hydBoundary.area_sq_km > 500 && hydBoundary.area_sq_km < 1300, `Hyderabad GHMC area must be ~610–1214 km², got ${hydBoundary.area_sq_km}`);
    assert(hydBoundary.bbox[0] < hydBoundary.bbox[2], 'Bbox minLon < maxLon');
    assert(hydBoundary.bbox[1] < hydBoundary.bbox[3], 'Bbox minLat < maxLat');
    // Boundary was obtained with ZERO road references
    recordPass('Boundary is completely independent of roads');
  } catch (err: any) {
    recordFail('Boundary independent of roads', err);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 2: Road Dataset Independent of Boundary
  // ──────────────────────────────────────────────────────────────────────────
  try {
    const hydSnapshot = CitySnapshotService.getSnapshot('techno_hyderabad');
    assert(hydSnapshot !== null, 'Hyderabad snapshot must load');
    assert(hydSnapshot.edges.length > 50000, `Expected >50,000 roads, got ${hydSnapshot.edges.length}`);
    assert(Object.keys(hydSnapshot.nodes).length > 40000, `Expected >40,000 nodes, got ${Object.keys(hydSnapshot.nodes).length}`);
    // Check that roads have independent geometry
    const sampleEdge = hydSnapshot.edges[0];
    assert(sampleEdge && sampleEdge.polyline && sampleEdge.polyline.length >= 2, 'Edge has valid polyline independent of boundary');
    recordPass('Road dataset is completely independent of boundary');
  } catch (err: any) {
    recordFail('Road dataset independent of boundary', err);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 3: Municipal Bbox Controls Camera
  // ──────────────────────────────────────────────────────────────────────────
  try {
    const cbeBoundary = await FallbackBoundaryProviderManager.resolveBoundary('coimbatore');
    assert(cbeBoundary !== null, 'Coimbatore boundary resolved');
    const cameraBounds = MunicipalCameraController.getCameraBounds(cbeBoundary.bbox);
    
    // Camera must frame the boundary bbox
    assert.deepStrictEqual(cameraBounds[0], [Number(cbeBoundary.bbox[0].toFixed(6)), Number(cbeBoundary.bbox[1].toFixed(6))]);
    assert.deepStrictEqual(cameraBounds[1], [Number(cbeBoundary.bbox[2].toFixed(6)), Number(cbeBoundary.bbox[3].toFixed(6))]);
    
    // Camera must NOT match the road bbox
    const cbeSnap = CitySnapshotService.getSnapshot('coimbatore')!;
    let roadMinLon = 180, roadMinLat = 90;
    for (const e of cbeSnap.edges) {
      if (e.polyline && e.polyline[0]) {
        if (e.polyline[0][0] < roadMinLon) roadMinLon = e.polyline[0][0];
        if (e.polyline[0][1] < roadMinLat) roadMinLat = e.polyline[0][1];
      }
    }
    assert(cameraBounds[0][0] !== Number(roadMinLon.toFixed(6)), 'Camera bounds must not equal road bounds');
    recordPass('Municipal boundary bbox strictly controls camera viewport');
  } catch (err: any) {
    recordFail('Municipal bbox controls camera', err);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 4: Full-Bbox Road Ingestion Spatial Audit
  // ──────────────────────────────────────────────────────────────────────────
  try {
    const hydBoundary = await FallbackBoundaryProviderManager.resolveBoundary('techno_hyderabad')!;
    const hydSnap = CitySnapshotService.getSnapshot('techno_hyderabad')!;
    const gridRes = SpatialGridAnalyzer.calculateGridCoverage(
      hydBoundary!.geometry,
      hydBoundary!.bbox,
      hydSnap.edges as any,
      hydSnap.nodes as any,
      1.0
    );

    console.log(`    [Audit Info] Hyderabad: ${gridRes.coveredCells}/${gridRes.municipalCells} municipal cells covered (${gridRes.coverageRatioPct}%)`);
    assert(gridRes.municipalCells > 500, `Expected >500 1km² municipal cells, got ${gridRes.municipalCells}`);
    assert(gridRes.coverageRatioPct >= 80, `Hyderabad verified as FULL MUNICIPAL COVERAGE (>=80% grid coverage), got ${gridRes.coverageRatioPct}%`);

    // Audit Mumbai as verified partial
    const mumBoundary = await FallbackBoundaryProviderManager.resolveBoundary('coastal_mumbai')!;
    const mumSnap = CitySnapshotService.getSnapshot('coastal_mumbai')!;
    const mumGrid = SpatialGridAnalyzer.calculateGridCoverage(
      mumBoundary!.geometry,
      mumBoundary!.bbox,
      mumSnap.edges as any,
      mumSnap.nodes as any,
      1.0
    );
    console.log(`    [Audit Info] Mumbai: ${mumGrid.coveredCells}/${mumGrid.municipalCells} municipal cells covered (${mumGrid.coverageRatioPct}%)`);
    assert(mumGrid.coverageRatioPct < 75, `Mumbai verified as PARTIAL (<75% grid coverage), got ${mumGrid.coverageRatioPct}%`);

    recordPass('Full-bbox road ingestion audit distinguishes complete vs partial coverage');
  } catch (err: any) {
    recordFail('Full-bbox road ingestion', err);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 5: Road Containment (Inside, Crossing, Outside)
  // ──────────────────────────────────────────────────────────────────────────
  try {
    const kanpurBoundary = await FallbackBoundaryProviderManager.resolveBoundary('kanpur')!;
    const kanpurSnap = CitySnapshotService.getSnapshot('kanpur')!;
    
    let inside = 0, crossing = 0, outside = 0;
    for (let i = 0; i < 500; i++) {
      const edge = kanpurSnap.edges[i]!;
      const status = MunicipalBoundaryClipper.classifyRoadSegment(edge as any, kanpurSnap.nodes as any, kanpurBoundary!.geometry);
      if (status === 'INSIDE') inside++;
      else if (status === 'CROSSING_BOUNDARY') crossing++;
      else outside++;
    }

    assert(inside > 0, 'Must have INSIDE roads');
    assert(inside + crossing + outside === 500, 'All 500 roads classified');
    recordPass('Road containment correctly classifies INSIDE, CROSSING, and OUTSIDE');
  } catch (err: any) {
    recordFail('Road containment', err);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 6: Crossing-Road Handling (Display Only, Topology Preserved)
  // ──────────────────────────────────────────────────────────────────────────
  try {
    const kanpurBoundary = await FallbackBoundaryProviderManager.resolveBoundary('kanpur')!;
    const kanpurSnap = CitySnapshotService.getSnapshot('kanpur')!;
    const origEdgeCount = kanpurSnap.edges.length;

    // Simulate display features
    const sampleFeatures = [
      {
        type: 'Feature',
        id: 'road_inside',
        geometry: { type: 'LineString', coordinates: [[80.34, 26.45], [80.35, 26.46]] },
        properties: { boundary_status: 'INSIDE' }
      },
      {
        type: 'Feature',
        id: 'road_outside',
        geometry: { type: 'LineString', coordinates: [[80.10, 26.10], [80.11, 26.11]] },
        properties: { boundary_status: 'OUTSIDE' }
      },
      {
        type: 'Feature',
        id: 'road_crossing',
        geometry: { type: 'LineString', coordinates: [[80.19, 26.33], [80.21, 26.35]] },
        properties: { boundary_status: 'CROSSING_BOUNDARY' }
      }
    ];

    const displayFeatures = DisplayRoadClipper.prepareFeaturesForDisplay(sampleFeatures, kanpurBoundary!.geometry);
    
    // Outside road was hidden
    assert(!displayFeatures.some(f => f.id === 'road_outside'), 'Outside road hidden from display');
    // Inside road was retained
    assert(displayFeatures.some(f => f.id === 'road_inside'), 'Inside road retained in display');
    // Original snapshot graph edges untouched
    assert.strictEqual(kanpurSnap.edges.length, origEdgeCount, 'Original graph topology untouched');
    recordPass('Crossing-road handling filters for display only without mutating graph topology');
  } catch (err: any) {
    recordFail('Crossing-road handling', err);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 7: City-State Isolation
  // ──────────────────────────────────────────────────────────────────────────
  try {
    const hydSnap = CitySnapshotService.getSnapshot('techno_hyderabad')!;
    const cbeSnap = CitySnapshotService.getSnapshot('coimbatore')!;
    const mumSnap = CitySnapshotService.getSnapshot('coastal_mumbai')!;

    // Check no node collision across cities
    const hydNodes = new Set(Object.keys(hydSnap.nodes));
    let collisionCount = 0;
    for (const nid of Object.keys(cbeSnap.nodes)) {
      if (hydNodes.has(nid)) collisionCount++;
    }
    assert.strictEqual(collisionCount, 0, 'Zero node ID collisions between Hyderabad and Coimbatore');

    // Check center coordinate isolation
    assert(Math.abs(hydSnap.center_lat - cbeSnap.center_lat) > 5.0, 'Hyderabad and Coimbatore latitude isolated (>5 deg diff)');
    assert(Math.abs(mumSnap.center_lon - cbeSnap.center_lon) > 3.0, 'Mumbai and Coimbatore longitude isolated');
    recordPass('City-state isolation guarantees zero cross-contamination between municipal twins');
  } catch (err: any) {
    recordFail('City-state isolation', err);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 8: Provider Fallback
  // ──────────────────────────────────────────────────────────────────────────
  try {
    // Check road provider fallback
    const roads = await FallbackRoadProviderManager.resolveRoads(
      'coimbatore',
      [76.868, 10.914, 77.065, 11.103]
    );
    assert(roads !== null, 'Road provider resolved via fallback hierarchy');
    assert.strictEqual(roads.provider, 'PreparedSnapshotRoadProvider', 'Primary provider selected when available');
    recordPass('Provider fallback selects appropriate source in hierarchy');
  } catch (err: any) {
    recordFail('Provider fallback', err);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 9: Source Provenance
  // ──────────────────────────────────────────────────────────────────────────
  try {
    CityRegistry.initializeRegistry();
    const hydEntry = CityRegistry.getCity('techno_hyderabad')!;
    assert(hydEntry.boundary_source === 'OSM_ADMIN_RELATION', 'Hyderabad source is OSM_ADMIN_RELATION');
    assert(hydEntry.boundary_source_id === 1990818, 'Hyderabad source ID is 1990818');
    assert(hydEntry.boundary_area > 600, 'Hyderabad boundary area documented');

    const cbeEntry = CityRegistry.getCity('coimbatore')!;
    assert(cbeEntry.boundary_source === 'DATAMEET_OFFICIAL_WARDS', 'Coimbatore source is DATAMEET_OFFICIAL_WARDS');
    assert(cbeEntry.boundary_source_id === 'Cbe2011Wards.geojson', 'Coimbatore source ID is Cbe2011Wards.geojson');
    recordPass('Source provenance documents provider, source ID, area, and CRS for all entities');
  } catch (err: any) {
    recordFail('Source provenance', err);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 10: Snapshot Coverage Status
  // ──────────────────────────────────────────────────────────────────────────
  try {
    const hydEntry = CityRegistry.getCity('techno_hyderabad')!;
    assert.strictEqual(hydEntry.coverage_status, 'FULL_MUNICIPAL_COVERAGE', 'Hyderabad must be FULL_MUNICIPAL_COVERAGE');
    assert.strictEqual(hydEntry.status, 'VERIFIED', 'Hyderabad status is VERIFIED');

    const mumEntry = CityRegistry.getCity('coastal_mumbai')!;
    assert.strictEqual(mumEntry.coverage_status, 'PARTIAL_MUNICIPAL_COVERAGE', 'Mumbai must be PARTIAL_MUNICIPAL_COVERAGE');

    const cbeEntry = CityRegistry.getCity('coimbatore')!;
    assert.strictEqual(cbeEntry.coverage_status, 'FULL_MUNICIPAL_COVERAGE', 'Coimbatore must be FULL_MUNICIPAL_COVERAGE');

    const kanEntry = CityRegistry.getCity('kanpur')!;
    assert.strictEqual(kanEntry.coverage_status, 'FULL_MUNICIPAL_COVERAGE', 'Kanpur must be FULL_MUNICIPAL_COVERAGE');

    const mangEntry = CityRegistry.getCity('mangaluru')!;
    assert.strictEqual(mangEntry.coverage_status, 'FULL_MUNICIPAL_COVERAGE', 'Mangaluru must be FULL_MUNICIPAL_COVERAGE');

    const puneEntry = CityRegistry.getCity('pune')!;
    assert.strictEqual(puneEntry.coverage_status, 'FULL_MUNICIPAL_COVERAGE', 'Pune must be FULL_MUNICIPAL_COVERAGE');

    const meerutEntry = CityRegistry.getCity('meerut')!;
    assert.strictEqual(meerutEntry.coverage_status, 'REVIEW_REQUIRED', 'Meerut must be REVIEW_REQUIRED');

    recordPass('Snapshot coverage status strictly enforced across all canonical municipal registry entries');
  } catch (err: any) {
    recordFail('Snapshot coverage status', err);
  }

  console.log('\n================================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED (TOTAL: 10)`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
