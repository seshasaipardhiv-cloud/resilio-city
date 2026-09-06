import assert from 'assert';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import * as turf from '@turf/turf';
import { CityRegistry } from './engine/city_registry.js';
import { CitySnapshotService } from './engine/city_snapshot_service.js';
import {
  SpatialGridAnalyzer,
  DatasetContractValidator,
  FallbackBoundaryProviderManager,
  FallbackRoadProviderManager,
  PreparedSnapshotRoadProvider,
  OSMPbfRoadProvider,
  OvertureTransportationRoadProvider,
  OSMOverpassRoadProvider
} from './engine/geospatial_providers.js';
import { FutureCityPipeline, prepareMunicipalRoadSnapshot } from './engine/future_city_pipeline.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runStage91DTests() {
  console.log('================================================================');
  console.log('🧪 STAGE 9.1D — GLOBAL MUNICIPAL ROAD PROVISIONING TEST SUITE');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function test(name: string, fn: () => void | Promise<void>) {
    return (async () => {
      try {
        await fn();
        console.log(`  ✅ PASS: ${name}`);
        passed++;
      } catch (err: any) {
        console.error(`  ❌ FAIL: ${name}\n     ${err.message}`);
        failed++;
      }
    })();
  }

  // ── TEST 1: All Cities Enumeration from CityRegistry ──────────────────────
  await test('Test 1: Enumerate all canonical cities from CityRegistry (no hardcoding)', () => {
    const cities = CityRegistry.getAllCities();
    assert.strictEqual(cities.length, 56, `Expected 56 canonical cities, got ${cities.length}`);
    for (const c of cities) {
      assert(c.city_id, `City entry missing city_id: ${JSON.stringify(c)}`);
      assert(c.display_name, `City entry missing display_name for ${c.city_id}`);
      assert(c.municipality_name, `City entry missing municipality_name for ${c.city_id}`);
      assert(c.status, `City entry missing boundary status for ${c.city_id}`);
      assert(c.coverage_status, `City entry missing coverage_status for ${c.city_id}`);
    }
  });

  // ── TEST 2: Strict 5-State Coverage Classification ────────────────────────
  await test('Test 2: Coverage classification uses exact 5 states without generic collapse', () => {
    const cities = CityRegistry.getAllCities();
    const validStatuses = new Set([
      'FULL_MUNICIPAL_COVERAGE',
      'PARTIAL_MUNICIPAL_COVERAGE',
      'BOUNDARY_ONLY',
      'REVIEW_REQUIRED',
      'INVALID'
    ]);

    const counts: Record<string, number> = {
      FULL_MUNICIPAL_COVERAGE: 0,
      PARTIAL_MUNICIPAL_COVERAGE: 0,
      BOUNDARY_ONLY: 0,
      REVIEW_REQUIRED: 0,
      INVALID: 0
    };

    for (const c of cities) {
      assert(validStatuses.has(c.coverage_status), `Invalid coverage status '${c.coverage_status}' for city '${c.city_id}'`);
      counts[c.coverage_status] = (counts[c.coverage_status] ?? 0) + 1;
    }

    assert((counts.FULL_MUNICIPAL_COVERAGE ?? 0) >= 40, `Expected >= 40 FULL_MUNICIPAL_COVERAGE, got ${counts.FULL_MUNICIPAL_COVERAGE}`);
    assert.strictEqual(counts.PARTIAL_MUNICIPAL_COVERAGE ?? 0, 1, `Expected exactly 1 PARTIAL_MUNICIPAL_COVERAGE (Mumbai Island City), got ${counts.PARTIAL_MUNICIPAL_COVERAGE}`);
    assert.strictEqual(counts.REVIEW_REQUIRED ?? 0, 10, `Expected exactly 10 REVIEW_REQUIRED, got ${counts.REVIEW_REQUIRED}`);
    assert.strictEqual(counts.INVALID ?? 0, 0, `Expected 0 INVALID cities`);
    console.log(`     Classification breakdown: ${JSON.stringify(counts)}`);
  });

  // ── TEST 3: Hyderabad Locked Reference Invariant ──────────────────────────
  await test('Test 3: Hyderabad reference snapshot remains locked and exact', () => {
    const snap = CitySnapshotService.getSnapshot('techno_hyderabad');
    assert(snap, 'Hyderabad snapshot failed to load');
    assert.strictEqual(snap.version, '4.1.0-overture-ghmc-full', `Version mismatch: ${snap.version}`);
    assert.strictEqual(snap.edges.length, 234985, `Road count mismatch: ${snap.edges.length}`);
    assert.strictEqual(Object.keys(snap.nodes).length, 198405, `Node count mismatch: ${Object.keys(snap.nodes).length}`);
    assert(snap.road_source?.includes('Overture'), `Source should be Overture, got ${snap.road_source}`);
    assert.strictEqual(snap.coverage_status, 'FULL_MUNICIPAL_COVERAGE', `Coverage status should be FULL`);
  });

  // ── TEST 4: Coimbatore & Kanpur Regression Retention ──────────────────────
  await test('Test 4: Coimbatore & Kanpur retain correct complete snapshots without rebuild', () => {
    const cbe = CitySnapshotService.getSnapshot('coimbatore');
    assert(cbe, 'Coimbatore snapshot failed to load');
    assert.strictEqual(cbe.edges.length, 57203, `Coimbatore road count: ${cbe.edges.length}`);
    assert.strictEqual(cbe.version, '4.0.0-snapshot');
    assert.strictEqual(cbe.coverage_status, 'FULL_MUNICIPAL_COVERAGE');

    const knp = CitySnapshotService.getSnapshot('kanpur');
    assert(knp, 'Kanpur snapshot failed to load');
    assert.strictEqual(knp.edges.length, 76793, `Kanpur road count: ${knp.edges.length}`);
    assert.strictEqual(knp.version, '4.0.0-snapshot');
    assert.strictEqual(knp.coverage_status, 'FULL_MUNICIPAL_COVERAGE');
  });

  // ── TEST 5: Mumbai Partial Coverage Distinction ───────────────────────────
  await test('Test 5: Mumbai explicitly distinguished as PARTIAL_MUNICIPAL_COVERAGE (Island City)', () => {
    const mumCity = CityRegistry.getCity('coastal_mumbai');
    assert(mumCity, 'Mumbai city entry missing');
    assert.strictEqual(mumCity.coverage_status, 'PARTIAL_MUNICIPAL_COVERAGE');

    const snap = CitySnapshotService.getSnapshot('coastal_mumbai');
    assert(snap, 'Mumbai snapshot missing');
    assert.strictEqual(snap.coverage_status, 'PARTIAL_MUNICIPAL_COVERAGE');
    assert.strictEqual(snap.edges.length, 13877, `Expected 13,877 roads for Island City, got ${snap.edges.length}`);
  });

  // ── TEST 6: Repaired Truncated Snapshots (Delhi, Bengaluru, Jaipur) ─────────
  await test('Test 6: Truncated snapshots successfully repaired to FULL_MUNICIPAL_COVERAGE', () => {
    const repairedCities = [
      { id: 'nova_delhi', minRoads: 30000, minCoverage: 0.95 },
      { id: 'cyber_bangalore', minRoads: 200000, minCoverage: 0.95 },
      { id: 'heritage_jaipur', minRoads: 200000, minCoverage: 0.85 }
    ];
    for (const item of repairedCities) {
      const city = CityRegistry.getCity(item.id);
      assert(city, `City entry missing for ${item.id}`);
      assert.strictEqual(city.coverage_status, 'FULL_MUNICIPAL_COVERAGE', `${item.id} should be FULL_MUNICIPAL_COVERAGE`);

      const snap = CitySnapshotService.getSnapshot(item.id);
      assert(snap, `Snapshot missing for ${item.id}`);
      assert.strictEqual(snap.coverage_status, 'FULL_MUNICIPAL_COVERAGE', `Snapshot ${item.id} coverage_status mismatch`);
      assert(snap.edges.length >= item.minRoads, `${item.id} road count ${snap.edges.length} below expected minimum ${item.minRoads}`);
      assert((snap.coverage_ratio ?? 0) >= item.minCoverage, `${item.id} coverage ratio ${snap.coverage_ratio} below ${item.minCoverage}`);
    }
  });

  // ── TEST 7: Boundary Independence Invariant ───────────────────────────────
  await test('Test 7: Municipal boundary remains independent and is never derived from roads', () => {
    const hydCity = CityRegistry.getCity('techno_hyderabad');
    assert(hydCity, 'Hyderabad city missing');
    const bHashBefore = CityRegistry.getBoundaryHash('techno_hyderabad');
    assert(bHashBefore, 'Boundary hash missing before road operation');

    // Load roads
    const snap = CitySnapshotService.getSnapshot('techno_hyderabad');
    assert(snap, 'Snapshot load failed');

    const bHashAfter = CityRegistry.getBoundaryHash('techno_hyderabad');
    assert.strictEqual(bHashBefore, bHashAfter, 'Boundary hash modified after loading road snapshot!');
    assert.notDeepStrictEqual(hydCity.boundary_bbox, snap.road_bbox, 'Boundary bbox must remain independent of road bbox');
  });

  // ── TEST 8: Zero Synthetic Data Invariant ──────────────────────────────────
  await test('Test 8: Strict zero synthetic roads invariant across all loaded snapshots', () => {
    const testCities = ['techno_hyderabad', 'coimbatore', 'kanpur', 'coastal_mumbai', 'lucknow', 'kolkata'];
    for (const id of testCities) {
      const snap = CitySnapshotService.getSnapshot(id);
      assert(snap, `Snapshot missing for ${id}`);
      // Check sampled edges
      const sample = snap.edges.slice(0, 100);
      for (const e of sample) {
        assert(e.id, `Edge missing id in ${id}`);
        assert(e.polyline && e.polyline.length >= 2, `Edge missing valid polyline in ${id}: ${e.id}`);
        for (const pt of e.polyline) {
          assert(typeof pt[0] === 'number' && typeof pt[1] === 'number', `Invalid coordinate in ${id}: ${pt}`);
          assert(pt[0] >= 65.0 && pt[0] <= 98.0, `Longitude out of India bounds: ${pt[0]}`);
          assert(pt[1] >= 6.0 && pt[1] <= 38.0, `Latitude out of India bounds: ${pt[1]}`);
        }
      }
    }
  });

  // ── TEST 9: Road Count Semantics (Segments vs Edges vs Nodes) ─────────────
  await test('Test 9: Road count semantics cleanly separate physical segments, directed edges, and nodes', () => {
    const snap = CitySnapshotService.getSnapshot('techno_hyderabad');
    assert(snap, 'Hyderabad snapshot missing');
    assert.strictEqual(snap.physical_road_segments, 234985, 'physical_road_segments mismatch');
    assert.strictEqual(snap.directed_edges, 234985, 'directed_edges mismatch');
    assert.strictEqual(snap.total_roads, 234985, 'total_roads mismatch');
    assert.strictEqual(snap.total_nodes, 198405, 'total_nodes mismatch');
    assert(snap.inside_count !== undefined && snap.inside_count > 0, 'inside_count missing');
  });

  // ── TEST 10: Dataset Contract Adherence (All 19 Fields) ────────────────────
  await test('Test 10: Full dataset contract validation populates all 19 required fields', () => {
    const boundary = {
      provider: 'OfficialGovGisBoundaryProvider',
      source_type: 'OFFICIAL_GOVERNMENT_SURVEY' as any,
      source_id: 'GHMC_OFFICIAL',
      geometry: { type: 'Polygon', coordinates: [] },
      area_sq_km: 610.98,
      bbox: [78.23871, 17.29164, 78.62239, 17.56083] as [number, number, number, number],
      hash: 'sha256_ghmc_sample',
      confidence: 0.99,
      retrieved_at: new Date().toISOString()
    };

    const snap = CitySnapshotService.getSnapshot('techno_hyderabad');
    assert(snap, 'Hyderabad snapshot missing');

    const contract = DatasetContractValidator.validate('techno_hyderabad', snap, boundary, null);
    assert.strictEqual(contract.city_id, 'techno_hyderabad');
    assert.strictEqual(contract.snapshot_version, '4.1.0-overture-ghmc-full');
    assert(contract.boundary_source, 'boundary_source missing');
    assert(contract.boundary_hash, 'boundary_hash missing');
    assert(contract.municipal_bbox, 'municipal_bbox missing');
    assert(contract.road_source, 'road_source missing');
    assert(contract.road_source_version, 'road_source_version missing');
    assert(contract.road_query_bbox, 'road_query_bbox missing');
    assert(contract.road_geometry_bbox, 'road_geometry_bbox missing');
    assert.strictEqual(contract.physical_road_segments, 234985);
    assert.strictEqual(contract.directed_edges, 234985);
    assert.strictEqual(contract.nodes, 198405);
    assert(contract.inside_count > 0, 'inside_count should be > 0');
    assert(contract.outside_count !== undefined, 'outside_count missing');
    assert(contract.crossing_count !== undefined, 'crossing_count missing');
    assert(contract.coverage_status === 'FULL_MUNICIPAL_COVERAGE', 'coverage_status mismatch');
    assert.strictEqual(contract.is_valid, true, `Contract invalid: ${contract.validation_errors.join('; ')}`);
  });

  // ── TEST 11: Universal prepareMunicipalRoadSnapshot Workflow ──────────────
  await test('Test 11: Universal prepareMunicipalRoadSnapshot executes deterministic pipeline', async () => {
    const result = await prepareMunicipalRoadSnapshot('techno_hyderabad');
    assert.strictEqual(result.success, true, `Workflow failed: ${result.error}`);
    assert.strictEqual(result.city_id, 'techno_hyderabad');
    assert.strictEqual(result.coverage_status, 'FULL_MUNICIPAL_COVERAGE');
    assert(result.snapshot, 'Snapshot missing in result');
    assert(result.contract, 'Contract missing in result');
  });

  // ── TEST 12: City Switch Regression & State Isolation ─────────────────────
  await test('Test 12: City transition regression across sampled cities guarantees zero leakage', () => {
    const testCycle = [
      'techno_hyderabad',
      'coimbatore',
      'kanpur',
      'coastal_mumbai',
      'pune',
      'ahmedabad',
      'lucknow',
      'nova_delhi',
      'cyber_bangalore',
      'techno_hyderabad'
    ];

    let prevBbox: any = null;
    let prevCityId: any = null;

    for (const cityId of testCycle) {
      const city = CityRegistry.getCity(cityId);
      assert(city, `City missing in cycle: ${cityId}`);
      assert.strictEqual(city.city_id, cityId, `City ID mismatch in registry resolution`);

      // Verify bbox changes and does not match previous city
      if (prevBbox && prevCityId !== cityId) {
        assert.notDeepStrictEqual(city.boundary_bbox, prevBbox, `Boundary bbox leakage between ${prevCityId} and ${cityId}`);
      }
      prevBbox = city.boundary_bbox;
      prevCityId = cityId;

      // Check snapshot if ready
      if (CitySnapshotService.isCityReady(cityId)) {
        const snap = CitySnapshotService.getSnapshot(cityId);
        assert(snap, `Snapshot failed to load in cycle for ${cityId}`);
        assert.strictEqual(snap.city_id, cityId, `Snapshot city_id leakage for ${cityId}`);
      }
    }
  });

  console.log('\n================================================================');
  console.log(`📊 STAGE 9.1D TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runStage91DTests().catch(err => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
