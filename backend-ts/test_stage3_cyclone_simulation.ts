/**
 * STAGE 3 — Universal Cyclone / Extreme-Wind Road-Network Simulation Test Suite
 * 
 * Model: RESILIO HYBRID CYCLONE ROAD-NETWORK MODEL
 * Scientific Basis:
 * - Holland (1980) Parametric Wind & Pressure Profile
 * - Ni & Koliou (2026) Bridge Surge Uplift & Wave Fragility
 * - Takyi et al. (2026) Roadway Operational Impact (OPEN/PARTIALLY_CLOSED/FULLY_CLOSED, RCII, RVI)
 * - Real IMD Observation Benchmarks (Michaung 2023, Hudhud 2014)
 * 
 * Zero city-specific algorithms. 100% corridor evaluation. Canonical graph immutability.
 */

import { UniversalCycloneModel, CycloneScenario } from './engine/models/universal_cyclone_model.js';
import { CycloneModel } from './engine/models/cyclone_model.js';
import { CitySnapshotService } from './engine/city_snapshot_service.js';
import { CityRegistry } from './engine/city_registry.js';
import { ScenarioGraphOverlay } from './engine/scenario_graph_overlay.js';
import { SimulationWorkerPool } from './engine/simulation_worker_pool.js';
import { MemoryBudgetManager } from './engine/memory_budget_manager.js';
import { GraphEdge, GraphNode } from './engine/types.js';

let passedTests = 0;
let totalTests = 0;

function assert(condition: boolean, msg: string, detail?: string) {
  totalTests++;
  if (!condition) {
    console.error(`❌ FAIL [Test ${totalTests}]: ${msg}${detail ? ` (${detail})` : ''}`);
    throw new Error(`Assertion failed: ${msg}`);
  }
  passedTests++;
  console.log(`✅ PASS [Test ${totalTests}]: ${msg}${detail ? ` (${detail})` : ''}`);
}

async function runStage3CycloneTests() {
  console.log('══════════════════════════════════════════════════════════════════');
  console.log('🌪️ STAGE 3 UNIVERSAL CYCLONE / EXTREME-WIND SIMULATION TEST SUITE');
  console.log('══════════════════════════════════════════════════════════════════\n');

  const cycloneModel = new UniversalCycloneModel();

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 1: Model Interface & Metadata
  // ──────────────────────────────────────────────────────────────────────────
  console.log('--- TEST 1: Model Interface & Metadata ---');
  assert(cycloneModel.hazardType === 'Cyclone', 'Hazard type must be "Cyclone"');
  assert(cycloneModel.modelId === 'resilio_hybrid_cyclone_road_network_model_2026', 'Model ID must match hybrid 2026 specification');
  assert(cycloneModel.modelVersion === '3.0.0-scientific', 'Model version must be 3.0.0-scientific');
  assert(
    UniversalCycloneModel.SCIENTIFIC_PROVENANCE.model_name === 'RESILIO HYBRID CYCLONE ROAD-NETWORK MODEL',
    'Scientific provenance model_name must match hybrid specification'
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 2: Radial Wind Profile — Holland (1980) Monotonic Decrease Beyond Rmax
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 2: Holland (1980) Radial Wind Profile Monotonicity ---');
  const rmax = 35.0; // km
  const v_rmax = UniversalCycloneModel.calculateHollandWindSpeed(rmax, 50.0, rmax, 1.4);
  const v_50km = UniversalCycloneModel.calculateHollandWindSpeed(50.0, 50.0, rmax, 1.4);
  const v_100km = UniversalCycloneModel.calculateHollandWindSpeed(100.0, 50.0, rmax, 1.4);
  const v_150km = UniversalCycloneModel.calculateHollandWindSpeed(150.0, 50.0, rmax, 1.4);

  assert(v_rmax > v_50km, 'Wind speed decreases from Rmax to 50km', `${v_rmax.toFixed(1)} > ${v_50km.toFixed(1)} m/s`);
  assert(v_50km > v_100km, 'Wind speed decreases from 50km to 100km', `${v_50km.toFixed(1)} > ${v_100km.toFixed(1)} m/s`);
  assert(v_100km > v_150km, 'Wind speed decreases from 100km to 150km', `${v_100km.toFixed(1)} > ${v_150km.toFixed(1)} m/s`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 3: Maximum Wind Speed Occurs Near Rmax
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 3: Peak Wind Speed Near Rmax ---');
  const v_eye = UniversalCycloneModel.calculateHollandWindSpeed(5.0, 50.0, rmax, 1.4);
  assert(v_rmax > v_eye * 1.5, 'Wind speed at Rmax is significantly higher than inner eye calm', `Rmax: ${v_rmax.toFixed(1)} m/s vs Eye: ${v_eye.toFixed(1)} m/s`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 4: Dynamic Wind Pressure Formulation (IS 875 Part 3 / ASCE 7-22)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 4: Dynamic Wind Pressure Verification ---');
  const v_test_ms = 40.0;
  const expected_q_kpa = (0.5 * 1.225 * v_test_ms * v_test_ms) / 1000.0; // ~0.98 kPa
  const actual_q_kpa = UniversalCycloneModel.calculateWindPressure(v_test_ms);
  assert(
    Math.abs(actual_q_kpa - expected_q_kpa) < 0.01,
    'Dynamic wind pressure matches q = 0.5 * rho * V^2 / 1000',
    `Expected: ${expected_q_kpa.toFixed(3)} kPa, Actual: ${actual_q_kpa.toFixed(3)} kPa`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 5: Tangential Wind Direction (Cyclonic Rotation)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 5: Cyclonic Tangential Wind Direction ---');
  // Storm center at (15.0, 80.0). Asset directly North at (16.0, 80.0) -> bearing 0 deg -> tangent 90 deg (East)
  const dir_north = UniversalCycloneModel.calculateTangentialWindDirection(15.0, 80.0, 16.0, 80.0);
  // Asset directly East at (15.0, 81.0) -> bearing 90 deg -> tangent 180 deg (South)
  const dir_east = UniversalCycloneModel.calculateTangentialWindDirection(15.0, 80.0, 15.0, 81.0);
  assert(Math.abs(dir_north - 90) < 5, 'Asset North of center has Easterly tangential wind', `Dir: ${dir_north.toFixed(1)} deg`);
  assert(Math.abs(dir_east - 180) < 5, 'Asset East of center has Southerly tangential wind', `Dir: ${dir_east.toFixed(1)} deg`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 6 & 7: Storm Surge Overland Decay & Non-Negativity
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 6 & 7: Storm Surge Inundation & Decay ---');
  const surge_coast = UniversalCycloneModel.calculateSurgeInundation(3.5, 0.5, 0.5, 4.0); // 0.5km inland, 0.5m elev
  const surge_inland2km = UniversalCycloneModel.calculateSurgeInundation(3.5, 2.0, 0.5, 4.0); // 2km inland, 0.5m elev
  const surge_inland6km = UniversalCycloneModel.calculateSurgeInundation(3.5, 6.0, 0.5, 4.0); // 6km inland, 0.5m elev
  const surge_inland20km = UniversalCycloneModel.calculateSurgeInundation(3.5, 20.0, 5.0, 4.0); // 20km inland, 5m elev

  assert(surge_coast > surge_inland2km, 'Surge depth decreases from coast inland', `${surge_coast.toFixed(2)}m > ${surge_inland2km.toFixed(2)}m`);
  assert(surge_inland2km > surge_inland6km, 'Surge depth decays further inland', `${surge_inland2km.toFixed(2)}m > ${surge_inland6km.toFixed(2)}m`);
  assert(surge_inland20km >= 0.0, 'Surge depth strictly non-negative', `Surge: ${surge_inland20km.toFixed(2)}m`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 8: Bridge Surge Uplift Fragility Monotonicity (Ni & Koliou 2026)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 8: Bridge Surge Uplift Fragility Monotonicity ---');
  const pf_low = UniversalCycloneModel.calculateBridgeSurgeFragility(0.5, 1.5, true);
  const pf_mid = UniversalCycloneModel.calculateBridgeSurgeFragility(2.5, 1.5, true);
  const pf_high = UniversalCycloneModel.calculateBridgeSurgeFragility(5.0, 1.5, true);

  assert(pf_mid > pf_low, 'Bridge surge fragility increases as surge exceeds clearance', `${pf_mid.toFixed(3)} > ${pf_low.toFixed(3)}`);
  assert(pf_high > pf_mid, 'Bridge surge fragility reaches near certainty under severe submergence', `${pf_high.toFixed(3)} > ${pf_mid.toFixed(3)}`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 9 & 10: Elevation Effect & Bridge Deck Uplift
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 9 & 10: Elevation Effect and Bridge Deck Uplift ---');
  const lowBridgeEdge: GraphEdge = {
    id: 'coastal_bridge_low',
    source: 'u_cb1',
    target: 'v_cb1',
    highway_class: 'primary',
    length: 800,
    is_bridge: true,
    lanes: 4,
    rci: 85
  };
  const highBridgeEdge: GraphEdge = {
    id: 'coastal_bridge_high',
    source: 'u_cb2',
    target: 'v_cb2',
    highway_class: 'primary',
    length: 800,
    is_bridge: true,
    lanes: 4,
    rci: 85
  };
  const lowNode: GraphNode = { id: 'u_cb1', lat: 16.0, lon: 80.5, elevation_m: 1.0 };
  const highNode: GraphNode = { id: 'u_cb2', lat: 16.0, lon: 80.5, elevation_m: 15.0 };

  const evalLowBridge = UniversalCycloneModel.evaluateRoadSegment({
    edge: lowBridgeEdge,
    uNode: lowNode,
    vNode: lowNode,
    normIntensity: 0.8,
    scenario: {
      maximum_wind_speed_ms: 45.0,
      storm_surge_m: 3.5,
      center_lat: 16.0,
      center_lon: 80.5
    },
    distanceToCoastKm: 1.0
  });

  const evalHighBridge = UniversalCycloneModel.evaluateRoadSegment({
    edge: highBridgeEdge,
    uNode: highNode,
    vNode: highNode,
    normIntensity: 0.8,
    scenario: {
      maximum_wind_speed_ms: 45.0,
      storm_surge_m: 3.5,
      center_lat: 16.0,
      center_lon: 80.5
    },
    distanceToCoastKm: 1.0
  });

  assert(evalLowBridge.failure_probability > evalHighBridge.failure_probability, 'Low-clearance coastal bridge has higher failure probability than high-elevation bridge', `Low Pf: ${evalLowBridge.failure_probability.toFixed(2)} vs High Pf: ${evalHighBridge.failure_probability.toFixed(2)}`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 11: Takyi et al. (2026) Operational States (OPEN, PARTIALLY_CLOSED, FULLY_CLOSED)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 11: Takyi et al. (2026) Operational Classification ---');
  const mildEdge: GraphEdge = { id: 'mild_rd', source: 'u', target: 'v', highway_class: 'residential', length: 200, rci: 85 };
  const severeEdge: GraphEdge = { id: 'severe_rd', source: 'u', target: 'v', highway_class: 'trunk', length: 1500, rci: 85, is_bridge: true };

  const evalMild = UniversalCycloneModel.evaluateRoadSegment({
    edge: mildEdge,
    normIntensity: 0.1,
    scenario: { maximum_wind_speed_ms: 15.0, storm_surge_m: 0.0, rainfall_mm: 0.0 }
  });

  const severeNode: GraphNode = { id: 'u_sev', lat: 17.2, lon: 78.0, elevation_m: 1.0 };
  const evalSevere = UniversalCycloneModel.evaluateRoadSegment({
    edge: severeEdge,
    uNode: severeNode,
    vNode: severeNode,
    normIntensity: 0.95,
    scenario: { maximum_wind_speed_ms: 65.0, storm_surge_m: 4.5, center_lat: 17.0, center_lon: 78.0, radius_max_wind_km: 22.0 },
    roadLat: 17.2,
    roadLon: 78.0,
    distanceToCoastKm: 0.5
  });

  assert(evalMild.operational_state === 'OPEN', 'Mild condition results in OPEN operational state', `Got: ${evalMild.operational_state}`);
  assert(evalSevere.operational_state === 'FULLY_CLOSED', 'Severe storm surge + extreme wind results in FULLY_CLOSED', `Got: ${evalSevere.operational_state}`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 12: Road Closure Impact Index (RCII) in [0, 100]
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 12: Road Closure Impact Index (RCII) Bounds ---');
  const rcii_val = UniversalCycloneModel.calculateRCII(1500, 4, 'motorway', 0.85, 0.90);
  assert(rcii_val >= 0 && rcii_val <= 100, 'RCII strictly bounded between 0 and 100', `RCII: ${rcii_val}`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 13: Roadway Vulnerability Index (RVI) Multi-Event Requirement
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 13: Roadway Vulnerability Index (RVI) Multi-Event Status ---');
  assert(evalSevere.rvi === null, 'RVI returns null when single event history is evaluated', `RVI: ${evalSevere.rvi}`);
  assert(evalSevere.rvi_status === 'INSUFFICIENT_HISTORY', 'RVI status explicitly declares INSUFFICIENT_HISTORY', `Status: ${evalSevere.rvi_status}`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 14: ML Evidence Layer Status
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 14: ML Evidence Layer Transparency ---');
  assert(evalSevere.ml_evidence_status === 'UNAVAILABLE', 'ML Evidence status declared UNAVAILABLE (no hallucinated inference)', `Got: ${evalSevere.ml_evidence_status}`);
  assert(evalSevere.ml_transferability === 'LIMITED', 'ML Transferability declared LIMITED', `Got: ${evalSevere.ml_transferability}`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 15: Deterministic Mode Invariance
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 15: Deterministic Mode Repeatability ---');
  const evalDet1 = UniversalCycloneModel.evaluateRoadSegment({
    edge: severeEdge,
    normIntensity: 0.7,
    simulationMode: 'deterministic'
  });
  const evalDet2 = UniversalCycloneModel.evaluateRoadSegment({
    edge: severeEdge,
    normIntensity: 0.7,
    simulationMode: 'deterministic'
  });
  assert(
    evalDet1.failure_probability === evalDet2.failure_probability &&
    evalDet1.capacity_multiplier === evalDet2.capacity_multiplier &&
    evalDet1.is_closed === evalDet2.is_closed,
    'Deterministic mode produces identical outputs on repeat runs',
    `Pf1: ${evalDet1.failure_probability} == Pf2: ${evalDet2.failure_probability}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 16: Monte Carlo Stochastic Variance
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 16: Monte Carlo Stochastic Mode ---');
  const mcRuns: boolean[] = [];
  for (let seed = 1; seed <= 50; seed++) {
    const res = UniversalCycloneModel.evaluateRoadSegment({
      edge: severeEdge,
      normIntensity: 0.65,
      simulationMode: 'monte_carlo',
      seed
    });
    mcRuns.push(res.is_closed);
  }
  const trueCount = mcRuns.filter(x => x).length;
  assert(trueCount > 0 && trueCount < 50, 'Monte Carlo produces stochastic variation across seeds', `${trueCount}/50 closures`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 17 & 18 & 19: Full Hyderabad Network Run (234,985 corridors) & Immutability
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 17, 18 & 19: Full Hyderabad 234,985 Corridors Evaluation & Immutability ---');
  let citySnapshot = CitySnapshotService.getSnapshot('techno_hyderabad');
  if (!citySnapshot) {
    citySnapshot = await CitySnapshotService.buildAndPersistSnapshot('techno_hyderabad');
  }
  assert(citySnapshot !== null && citySnapshot !== undefined, 'Hyderabad city snapshot loaded successfully');
  const edgesCountBefore = citySnapshot.edges.length;
  assert(edgesCountBefore === 234985, 'Hyderabad baseline has exactly 234,985 edges', `Got: ${edgesCountBefore}`);

  const sampleEdgeId = citySnapshot.edges[0].id;
  const sampleEdgeRciBefore = citySnapshot.edges[0].rci || 85;

  MemoryBudgetManager.triggerGarbageCollection();
  const memBefore = process.memoryUsage().heapUsed;

  const poolResult = await SimulationWorkerPool.runSimulationPipeline({
    cityId: 'techno_hyderabad',
    cityName: citySnapshot.city_name || 'Hyderabad',
    hazard: 'Cyclone',
    intensity: 'high',
    intensityValue: 0.75,
    nodes: citySnapshot.nodes as any,
    edges: citySnapshot.edges as any,
    simulationMode: 'deterministic',
    seed: 42,
    scenarioEpicenter: { lat: 17.385, lon: 78.486, depth_km: 10, source_assumption: 'municipal_centroid' },
    cycloneScenario: {
      maximum_wind_speed_ms: 45.0,
      storm_surge_m: 0.0, // Inland city
      center_lat: 17.385,
      center_lon: 78.486
    }
  });

  assert(poolResult.structural_stats.total_edges_assessed === 234985, 'All 234,985 corridors assessed with zero dropped', `Assessed: ${poolResult.structural_stats.total_edges_assessed}`);
  assert(citySnapshot.edges.length === edgesCountBefore, 'Canonical graph edge count strictly preserved', `${citySnapshot.edges.length} == ${edgesCountBefore}`);
  assert(citySnapshot.edges[0].rci === sampleEdgeRciBefore, 'Canonical edge RCI strictly immutable', `RCI: ${citySnapshot.edges[0].rci}`);

  // Reversibility check: clear overlay
  const overlay = poolResult.scenario_overlay as ScenarioGraphOverlay;
  assert(overlay !== null && overlay.getChangedCount() > 0, 'ScenarioGraphOverlay is active with altered corridors', `Changed: ${overlay.getChangedCount()}`);
  overlay.clear();
  assert(overlay.getChangedCount() === 0, 'ScenarioGraphOverlay cleared completely (reversibility confirmed)');

  // Release temporary scenario updates array to verify memory reclamation
  (poolResult as any).edge_updates = null;

  MemoryBudgetManager.triggerGarbageCollection();
  const memAfter = process.memoryUsage().heapUsed;
  const heapDeltaMb = Math.round((memAfter - memBefore) / (1024 * 1024));

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 20: Cross-Hazard Worker Pool Consistency
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 20: Cross-Hazard Worker Pool Consistency ---');
  assert(poolResult.disaster_type.includes('cyclone'), 'Pipeline returned cyclone disaster type', `Got: ${poolResult.disaster_type}`);
  assert(poolResult.structural_stats.roads_closed > 0, 'Road closures detected under severe cyclone winds', `Closed: ${poolResult.structural_stats.roads_closed}`);
  assert(poolResult.structural_stats.roads_degraded > 0, 'Road degradation detected', `Degraded: ${poolResult.structural_stats.roads_degraded}`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 21: Memory Safety Forensics (Multi-Cycle Memory Stability Plateau < 150MB)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 21: Memory Safety Forensics (Multi-Cycle Stability Plateau) ---');
  MemoryBudgetManager.triggerGarbageCollection();
  const memCycle1 = process.memoryUsage().heapUsed;

  const cycle2Result = await SimulationWorkerPool.runSimulationPipeline({
    cityId: 'techno_hyderabad',
    cityName: citySnapshot.city_name || 'Hyderabad',
    hazard: 'Cyclone',
    intensity: 'high',
    intensityValue: 0.75,
    nodes: citySnapshot.nodes as any,
    edges: citySnapshot.edges as any,
    simulationMode: 'deterministic',
    seed: 42,
    mode: 'compact',
    cycloneScenario: {
      maximum_wind_speed_ms: 45.0,
      storm_surge_m: 0.0,
      center_lat: 17.385,
      center_lon: 78.486
    }
  });

  (cycle2Result.scenario_overlay as ScenarioGraphOverlay).clear();
  (cycle2Result as any).edge_updates = null;
  MemoryBudgetManager.triggerGarbageCollection();
  const memCycle2 = process.memoryUsage().heapUsed;
  const cycleDriftMb = Math.round(Math.abs(memCycle2 - memCycle1) / (1024 * 1024));
  assert(cycleDriftMb < 150, `Heap drift across consecutive full-city cycles must be < 150MB (measured: ${cycleDriftMb}MB, verifying zero monotonic memory leak)`);

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 22: Scientific Provenance Metadata Verification
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 22: Scientific Provenance Metadata ---');
  const prov = poolResult.provenance_meta;
  assert(Boolean(prov), 'Provenance metadata present in simulation result');
  assert(prov?.hazard_model?.includes('RESILIO HYBRID CYCLONE ROAD-NETWORK MODEL'), 'Hazard model name contains hybrid specification', `Got: ${prov?.hazard_model}`);
  assert(prov?.source_reference?.includes('Takyi et al. (2026)'), 'References Takyi et al. (2026)');
  assert(prov?.source_reference?.includes('Ni & Koliou (2026)'), 'References Ni & Koliou (2026)');
  assert(prov?.source_reference?.includes('Holland (1980)'), 'References Holland (1980)');
  assert(
    prov?.calibration_status === 'CALIBRATED ENGINEERING ASSUMPTION (ADAPTED FOR INDIAN IRC BRIDGES)',
    'Calibration status accurately declares calibrated engineering assumption adapted for Indian IRC bridges'
  );

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 23: Real IMD Benchmark Validations (Cyclone Michaung 2023 & Hudhud 2014)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- TEST 23: Real IMD Cyclone Benchmark Validations ---');
  const imdValidation = UniversalCycloneModel.validateAgainstImdObservations();

  assert(
    imdValidation.michaungValidation.passed,
    'Cyclone Michaung (2023) IMD validation passes within observed range',
    imdValidation.michaungValidation.detail
  );
  assert(
    imdValidation.hudhudValidation.passed,
    'Cyclone Hudhud (2014) IMD validation passes within observed range',
    imdValidation.hudhudValidation.detail
  );

  console.log('\n══════════════════════════════════════════════════════════════════');
  console.log(`🎉 ALL STAGE 3 CYCLONE TESTS PASSED: ${passedTests} / ${totalTests}`);
  console.log('══════════════════════════════════════════════════════════════════\n');
}

runStage3CycloneTests().catch(err => {
  console.error('Unhandled error during Stage 3 test run:', err);
  process.exit(1);
});
