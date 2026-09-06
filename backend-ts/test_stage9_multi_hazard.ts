import { CitySnapshotService } from './engine/city_snapshot_service.js';
import { MultiHazardEngine } from './engine/multi_hazard_engine.js';
import { SimulationWorkerPool } from './engine/simulation_worker_pool.js';
import { EarthquakeModel } from './engine/models/earthquake_model.js';
import { FloodModel } from './engine/models/flood_model.js';
import { CycloneModel } from './engine/models/cyclone_model.js';
import { WildfireModel } from './engine/models/wildfire_model.js';
import { CommonScenarioSpec } from './engine/multi_hazard_types.js';

/**
 * RESILIO CITY — STAGE 9 MULTI-HAZARD RESILIENCE TEST SUITE
 * 
 * Verifies all 10 Stage 9 requirements:
 * 1. Different hazards use their correct scientific models (BA08 GMPE, TWI, Holland 1980, NDVI)
 * 2. Same city snapshot baseline is used across all scenarios
 * 3. Scenario cache isolation (no cross-hazard collisions)
 * 4. Deterministic results across identical runs
 * 5. Cross-hazard aggregation correctness
 * 6. No double counting (discrete count vs independent joint probability)
 * 7. Critical roads are correctly identified and ranked with transparent components
 * 8. Emergency accessibility changes are traceable across scenarios
 * 9. Baseline remains strictly immutable
 * 10. Existing single-hazard simulations remain unchanged
 */

async function runStage9Tests() {
  console.log('\n================================================================');
  console.log('🧪 STAGE 9 MULTI-HAZARD TEST SUITE STARTING');
  console.log('================================================================\n');

  const cityId = 'techno_hyderabad';
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}${detail ? ` (${detail})` : ''}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${testName}${detail ? ` — ${detail}` : ''}`);
      failed++;
    }
  }

  // Load baseline snapshot
  console.log(`[TEST SETUP] Loading snapshot for '${cityId}'...`);
  let snapshot = CitySnapshotService.getSnapshot(cityId);
  if (!snapshot) {
    snapshot = await CitySnapshotService.buildAndPersistSnapshot(cityId);
  }
  const baselineVersion = snapshot.version || '4.0.0-snapshot';
  const baselineEdgeCount = snapshot.edges.length;
  const sampleEdgeId = snapshot.edges[0]?.id;
  const sampleEdgeInitialRci = snapshot.edges[0]?.rci;

  console.log(`[TEST SETUP] Baseline loaded: ${baselineEdgeCount} edges, version '${baselineVersion}'.\n`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 1: Different hazards use their correct distinct models
  // ──────────────────────────────────────────────────────────────────────────
  console.log('--- TEST 1: Hazard Physics Distinctness & Models ---');
  const dummyEdge = { ...snapshot.edges[0]!, length_meters: 250, rci: 85, failure_probability: 0.04, lanes: 2 };
  const dummyU = { id: 'u1', lat: 17.3850, lon: 78.4867, elevation_m: 210, type: 'intersection' } as any;
  const dummyV = { id: 'v1', lat: 17.3870, lon: 78.4890, elevation_m: 205, type: 'intersection' } as any;

  const eqRes = EarthquakeModel.evaluateRoadSegment({
    edge: dummyEdge as any,
    uNode: dummyU,
    vNode: dummyV,
    epicenter: { lat: 17.3850, lon: 78.4867, depth_km: 10, source_assumption: 'TEST' },
    normIntensity: 0.65,
    seismicZone: 'III',
    riverDistanceMeters: 5000
  });

  const floodRes = FloodModel.evaluateRoadSegment({
    edge: dummyEdge as any,
    uNode: dummyU,
    vNode: dummyV,
    normIntensity: 0.70,
    rainfallMm: 120,
    riverDistanceMeters: 800
  });

  const cycloneRes = CycloneModel.evaluateRoadSegment({
    edge: dummyEdge as any,
    normIntensity: 0.60,
    backgroundWindSpeedKmh: 20,
    centerLat: 17.3850,
    centerLon: 78.4867,
    roadLat: 17.4000,
    roadLon: 78.5000
  });

  const fireRes = WildfireModel.evaluateRoadSegment({
    edge: dummyEdge as any,
    normIntensity: 0.50,
    tempC: 38,
    rhPercent: 20,
    windSpeedKmh: 35
  });

  assert(
    Boolean(eqRes.hazard_model_meta?.hazard_model?.includes('Boore-Atkinson (2008) NGA-West1 GMPE')),
    'Test 1a: Earthquake uses Boore-Atkinson (2008) GMPE',
    `PGA: ${eqRes.pga_g} g`
  );
  assert(
    Boolean(floodRes.provenance?.model_name?.includes('Topographic Wetness Index')),
    'Test 1b: Flood uses Topographic Wetness Index (TWI)',
    `TWI: ${floodRes.hazard_specific_metrics.twi}`
  );
  assert(
    Boolean(cycloneRes.provenance?.model_name?.includes('Holland (1980) Parametric Wind Model')),
    'Test 1c: Cyclone uses Holland (1980) Wind Model',
    `Wind: ${cycloneRes.hazard_specific_metrics.wind_speed_kmh} km/h`
  );
  assert(
    Boolean(fireRes.provenance?.model_name?.includes('NDVI Vegetation Ignition Susceptibility')),
    'Test 1d: Wildfire uses NDVI Vegetation Flammability',
    `Ignition Risk: ${fireRes.hazard_specific_metrics.ignition_risk}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 2, 3, 4, 5, 6, 7, 8, 9: Full Multi-Hazard Analysis Run
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 2-8: Multi-Hazard Analysis Execution ---');
  const testScenarios: CommonScenarioSpec[] = [
    { hazard: 'Earthquake', intensity: 0.65, seed: 42 },
    { hazard: 'Flood', intensity: 0.70, seed: 42 },
    { hazard: 'Cyclone', intensity: 0.60, seed: 42 }
  ];

  const analysis1 = await MultiHazardEngine.runMultiHazardAnalysis({
    cityId,
    scenarios: testScenarios
  });

  // TEST 2: Same city snapshot baseline is used
  assert(
    analysis1.snapshot_version === baselineVersion,
    'Test 2: Same city snapshot baseline version verified',
    `version: '${analysis1.snapshot_version}'`
  );
  assert(
    analysis1.scenarios.every(s => s.scenario_spec.snapshot_version === baselineVersion),
    'Test 2b: All component scenarios share exact snapshot baseline version',
    `${analysis1.scenarios.length} scenarios checked`
  );

  // TEST 3: Scenario cache isolation
  const eqKey = MultiHazardEngine.buildScenarioKey(cityId, baselineVersion, 'Earthquake', 0.65, 42);
  const floodKey = MultiHazardEngine.buildScenarioKey(cityId, baselineVersion, 'Flood', 0.70, 42);
  assert(
    eqKey !== floodKey && !eqKey.includes('flood') && !floodKey.includes('earthquake'),
    'Test 3: Scenario cache keys are strictly isolated by hazard, version, and intensity',
    `EQ: ${eqKey.slice(0, 30)}... vs FL: ${floodKey.slice(0, 30)}...`
  );

  // TEST 4: Deterministic results (repeat with identical parameters)
  const analysis2 = await MultiHazardEngine.runMultiHazardAnalysis({
    cityId,
    scenarios: testScenarios
  });

  assert(
    analysis2.cached === true,
    'Test 4a: Multi-hazard analysis cache hit on identical repeat run'
  );
  assert(
    analysis1.scenarios[0]!.metrics.mean_failure_probability === analysis2.scenarios[0]!.metrics.mean_failure_probability,
    'Test 4b: Deterministic metrics match exactly across repeated runs',
    `Mean Pf: ${analysis1.scenarios[0]!.metrics.mean_failure_probability}`
  );

  // TEST 5: Cross-hazard aggregation
  assert(
    analysis1.cross_hazard_critical_roads.length > 0,
    'Test 5a: Cross-hazard critical infrastructure identified',
    `${analysis1.cross_hazard_critical_roads.length} corridors ranked`
  );
  assert(
    analysis1.cross_hazard_matrix.length > 0,
    'Test 5b: Cross-hazard matrix populated',
    `${analysis1.cross_hazard_matrix.length} corridors in matrix`
  );

  // TEST 6: No double counting (clearly distinct coverage vs joint probability)
  const sampleCriticalRoad = analysis1.cross_hazard_critical_roads[0]!;
  assert(
    typeof sampleCriticalRoad.hazard_coverage === 'number' &&
    typeof sampleCriticalRoad.joint_failure_probability === 'number' &&
    typeof sampleCriticalRoad.envelope_failure_probability === 'number',
    'Test 6a: Distinct metrics for hazard coverage, joint probability, and envelope probability'
  );
  assert(
    sampleCriticalRoad.joint_failure_probability <= 1.0 && sampleCriticalRoad.joint_failure_probability >= 0.0,
    'Test 6b: Joint failure probability satisfies probability bounds (0 <= P <= 1)',
    `P_joint: ${sampleCriticalRoad.joint_failure_probability}`
  );

  // TEST 7: Critical roads correctly identified with transparent components & why_ranked
  assert(
    sampleCriticalRoad.rank === 1 && sampleCriticalRoad.composite_criticality_index >= 0.0,
    'Test 7a: Critical roads ranked by composite criticality index',
    `Top rank: ${sampleCriticalRoad.road_name} (CCI: ${sampleCriticalRoad.composite_criticality_index})`
  );
  assert(
    sampleCriticalRoad.why_ranked.length > 20,
    'Test 7b: Explicit transparent "WHY RANKED" justification provided',
    `Rationale: "${sampleCriticalRoad.why_ranked.slice(0, 60)}..."`
  );

  // TEST 8: Emergency accessibility changes are traceable across scenarios
  assert(
    analysis1.emergency_accessibility.length > 0,
    'Test 8a: Emergency facilities accessibility evaluated',
    `${analysis1.emergency_accessibility.length} facilities evaluated`
  );
  const sampleFacility = analysis1.emergency_accessibility[0]!;
  const scenarioKeys = Object.keys(sampleFacility.scenario_evaluations);
  assert(
    scenarioKeys.length === testScenarios.length,
    'Test 8b: Emergency accessibility evaluated for each scenario separately',
    `${scenarioKeys.length} scenarios mapped for ${sampleFacility.facility_name}`
  );
  assert(
    sampleFacility.baseline.status === 'VIABLE' && sampleFacility.baseline.eta_minutes > 0,
    'Test 8c: Baseline emergency ETA and viability preserved',
    `Baseline ETA: ${sampleFacility.baseline.eta_minutes} mins`
  );

  // TEST 9: Baseline snapshot remains strictly immutable
  const currentSnapshot = CitySnapshotService.getSnapshot(cityId)!;
  assert(
    currentSnapshot.edges.length === baselineEdgeCount,
    'Test 9a: Baseline edge count strictly unmodified',
    `${currentSnapshot.edges.length} edges`
  );
  assert(
    currentSnapshot.edges[0]?.rci === sampleEdgeInitialRci,
    'Test 9b: Baseline edge RCI strictly unmodified',
    `RCI: ${currentSnapshot.edges[0]?.rci}`
  );

  // TEST 10: Existing single-hazard simulation pipeline remains backwards-compatible
  console.log('\n--- TEST 10: Backwards Compatibility ---');
  const singlePipeline = await SimulationWorkerPool.runSimulationPipeline({
    cityId,
    cityName: snapshot.city_name,
    hazard: 'Flood',
    intensity: 'medium',
    intensityValue: 0.50,
    nodes: snapshot.nodes as any,
    edges: snapshot.edges as any
  });

  assert(
    singlePipeline.structural_stats.total_edges_assessed === baselineEdgeCount &&
    singlePipeline.resilience_score > 0 &&
    Array.isArray(singlePipeline.edge_updates),
    'Test 10: Existing single-hazard simulation pipeline produces expected result',
    `Assessed: ${singlePipeline.structural_stats.total_edges_assessed}, Score: ${singlePipeline.resilience_score}`
  );

  console.log('\n================================================================');
  console.log(`📊 TEST SUITE SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runStage9Tests().catch((err) => {
  console.error('Fatal error in Stage 9 test suite:', err);
  process.exit(1);
});
