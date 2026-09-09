/**
 * STAGE 2 — Universal Flood Disaster Simulation Test Suite
 * Scientific Validation: FlowsDT 2026 Aligned, Pregnolato 2017, Shand 2011,
 * Temporal Recession, Dual-Mode Execution, Multi-City Invariance, Memory Forensics.
 */

import { UniversalFloodModel } from './engine/models/universal_flood_model.js';
import { FloodModel } from './engine/models/flood_model.js';
import { CitySnapshotService } from './engine/city_snapshot_service.js';
import { CityRegistry } from './engine/city_registry.js';
import { ScenarioGraphOverlay } from './engine/scenario_graph_overlay.js';

let passedTests = 0;
let totalTests = 0;

function assert(condition: boolean, msg: string) {
  totalTests++;
  if (!condition) {
    console.error(`❌ FAIL [Test ${totalTests}]: ${msg}`);
    throw new Error(`Assertion failed: ${msg}`);
  }
  passedTests++;
  console.log(`✅ PASS [Test ${totalTests}]: ${msg}`);
}

async function runStage2FloodTests() {
  console.log('══════════════════════════════════════════════════════════════════');
  console.log('🌊 STAGE 2 UNIVERSAL FLOOD DISASTER SIMULATION TEST SUITE');
  console.log('══════════════════════════════════════════════════════════════════\n');

  // Test 1: Instantiation & Metadata
  console.log('--- TEST 1: Model Metadata & DisasterSimulationModel Compliance ---');
  const floodModel = new UniversalFloodModel();
  assert(floodModel.hazardType === 'Flood', 'Hazard type must be "Flood"');
  assert(floodModel.scientificProvenance.model_name.includes('FlowsDT 2026'), 'Model provenance must reference FlowsDT 2026');
  assert(floodModel.scientificProvenance.status === 'TRANSFERABILITY_LIMITED', 'Provenance status must declare TRANSFERABILITY_LIMITED');

  // Test 2: Multi-Point Polyline Exposure Sampling
  console.log('\n--- TEST 2: Multi-Point Polyline Exposure Sampling ---');
  const polylineEdge: any = {
    id: 'test_poly_road',
    source: 'u1',
    target: 'v1',
    highway_class: 'secondary',
    length: 1200,
    polyline: [
      [78.480, 17.380], // point 0
      [78.482, 17.382], // point 1
      [78.484, 17.384], // point 2
      [78.486, 17.386]  // point 3
    ]
  };
  const uNode: any = { id: 'u1', lat: 17.380, lon: 78.480, elevation_m: 220 };
  const vNode: any = { id: 'v1', lat: 17.386, lon: 78.486, elevation_m: 210 };
  const nodesMap = { u1: uNode, v1: vNode };

  const exposure = UniversalFloodModel.samplePolylineExposure(polylineEdge, nodesMap);
  assert(exposure.samplePoints.length >= 4, `Sampled at least 4 points along polyline (got ${exposure.samplePoints.length})`);
  assert(exposure.minElevationM <= 210.1 && exposure.maxElevationM >= 219.9, 'Elevation properly sampled from endpoints/geometry');

  // Test 3: Pregnolato (2017) Speed Reduction Curve (< 5cm: no reduction)
  console.log('\n--- TEST 3: Pregnolato (2017) Speed Degradation (< 5cm water) ---');
  const evalDry = floodModel.evaluateRoadSegment({
    edge: polylineEdge,
    uNode,
    vNode,
    normIntensity: 0.1,
    rainfallMm: 30, // Light rain -> low accumulation
    riverDistanceMeters: 5000,
    simulationMode: 'deterministic'
  });
  assert(evalDry.speed_multiplier >= 0.95, `Speed multiplier for negligible water is ~1.0 (got ${evalDry.speed_multiplier})`);
  assert(!evalDry.is_closed, 'Road must remain OPEN under negligible water depth');

  // Test 4: Pregnolato (2017) Speed Reduction (15-30cm moderate water)
  console.log('\n--- TEST 4: Pregnolato (2017) Speed Degradation (15-30cm water) ---');
  const testModerateEdge: any = {
    id: 'test_mod_road',
    highway_class: 'primary',
    length: 500,
    polyline: [[78.48, 17.38], [78.485, 17.385]]
  };
  const lowElevationUNode: any = { id: 'u_low', lat: 17.38, lon: 78.48, elevation_m: 195 };
  const lowElevationVNode: any = { id: 'v_low', lat: 17.385, lon: 78.485, elevation_m: 195 };
  const evalMod = floodModel.evaluateRoadSegment({
    edge: testModerateEdge,
    uNode: lowElevationUNode,
    vNode: lowElevationVNode,
    normIntensity: 0.65,
    rainfallMm: 160,
    riverDistanceMeters: 400,
    simulationMode: 'deterministic'
  });
  assert(evalMod.hazard_specific_metrics.water_depth_m > 0.05, `Water depth must exceed 5cm (got ${evalMod.hazard_specific_metrics.water_depth_m}m)`);
  assert(evalMod.speed_multiplier < 0.90, `Speed reduced under moderate water (multiplier ${evalMod.speed_multiplier})`);

  // Test 5: Complete Closure for Severe Water (>= 30-50cm)
  console.log('\n--- TEST 5: Complete Closure Under Severe Water Depth (>= 50cm) ---');
  const evalSevere = floodModel.evaluateRoadSegment({
    edge: testModerateEdge,
    uNode: lowElevationUNode,
    vNode: lowElevationVNode,
    normIntensity: 0.95,
    rainfallMm: 300,
    riverDistanceMeters: 50,
    simulationMode: 'deterministic'
  });
  assert(evalSevere.is_closed === true, 'Severe water depth must force road closure (is_closed === true)');
  assert(evalSevere.capacity_multiplier === 0.0, 'Capacity multiplier must drop to 0.0 when closed');
  assert(evalSevere.current_speed_kmh === 0, 'Current speed must be 0 km/h when closed');

  // Test 6: Shand et al. (2011) d * v Vehicle Instability Hazard Product
  console.log('\n--- TEST 6: Shand et al. (2011) d * v Vehicle Stability Limit ---');
  assert(typeof evalSevere.hazard_specific_metrics.hazard_product_dv === 'number', 'd*v hazard product must be calculated');
  assert(typeof evalSevere.hazard_specific_metrics.flow_velocity_ms === 'number', 'Flow velocity via Manning eq must be calculated');
  console.log(`  Water depth: ${evalSevere.hazard_specific_metrics.water_depth_m}m, Velocity: ${evalSevere.hazard_specific_metrics.flow_velocity_ms}m/s, d*v: ${evalSevere.hazard_specific_metrics.hazard_product_dv} m^2/s`);

  // Test 7: Separation of Operational Inundation Closure vs Permanent Structural Damage
  console.log('\n--- TEST 7: Operational Inundation Closure vs Structural Damage ---');
  // Water closes the road operationally, but asphalt does not collapse unless extreme washout occurs
  assert(evalSevere.closure_probability > 0.8, `Closure probability must be high (got ${evalSevere.closure_probability})`);
  assert(typeof evalSevere.hazard_specific_metrics.p_structural_damage === 'number', 'Physical damage probability is separated');
  assert(evalSevere.hazard_specific_metrics.p_structural_damage <= evalSevere.closure_probability, 'Physical structural damage is less than or equal to operational closure');

  // Test 8: Bridge Elevated Deck Attenuation
  console.log('\n--- TEST 8: Bridge Elevated Deck Hydraulic Behavior ---');
  const bridgeEdge: any = {
    id: 'test_bridge_road',
    highway_class: 'primary',
    is_bridge: true,
    length: 400,
    polyline: [[78.48, 17.38], [78.484, 17.384]]
  };
  const evalBridge = floodModel.evaluateRoadSegment({
    edge: bridgeEdge,
    uNode: lowElevationUNode,
    vNode: lowElevationVNode,
    normIntensity: 0.65,
    rainfallMm: 160,
    riverDistanceMeters: 200,
    simulationMode: 'deterministic'
  });
  // A bridge should be less prone to street-level pooling than a ground-level road
  assert(evalBridge.closure_probability <= evalMod.closure_probability, 'Bridge must have lower closure probability than ground street under identical rainfall');

  // Test 9: Tunnel Underpass Inundation Vulnerability
  console.log('\n--- TEST 9: Tunnel Underpass Inundation Trap Behavior ---');
  const tunnelEdge: any = {
    id: 'test_tunnel_road',
    highway_class: 'primary',
    is_tunnel: true,
    length: 300,
    polyline: [[78.48, 17.38], [78.483, 17.383]]
  };
  const evalTunnel = floodModel.evaluateRoadSegment({
    edge: tunnelEdge,
    uNode: lowElevationUNode,
    vNode: lowElevationVNode,
    normIntensity: 0.50,
    rainfallMm: 120,
    riverDistanceMeters: 800,
    simulationMode: 'deterministic'
  });
  assert(evalTunnel.is_closed === true, 'Underpass/tunnel must trap water and close at moderate inundation');

  // Test 10: Temporal Flood Recession Function
  console.log('\n--- TEST 10: Temporal Flood Recession Dynamics ---');
  const peakRecession = UniversalFloodModel.evaluateFloodTemporalRecession(evalSevere, 0);
  assert(peakRecession.recession_hours_post_peak === 0, 'Peak recession at t=0');
  assert(peakRecession.is_closed === evalSevere.is_closed, 'At t=0, status matches peak');

  const post12Hrs = UniversalFloodModel.evaluateFloodTemporalRecession(evalSevere, 12);
  assert(post12Hrs.water_depth_m < evalSevere.hazard_specific_metrics.water_depth_m, 'Water depth recedes after 12 hours');

  const post48Hrs = UniversalFloodModel.evaluateFloodTemporalRecession(evalSevere, 48);
  assert(post48Hrs.water_depth_m <= 0.08, `Water recedes to nominal levels after 48 hours (got ${post48Hrs.water_depth_m}m)`);
  assert(!post48Hrs.is_closed, 'Road reopens after full recession');
  assert(post48Hrs.current_speed_kmh > 0, 'Traffic speed recovers after recession');

  // Test 11: Monte Carlo Mulberry32 Seeded Determinism & Reproducibility
  console.log('\n--- TEST 11: Monte Carlo Mulberry32 Reproducibility ---');
  const mc1 = floodModel.evaluateRoadSegment({
    edge: testModerateEdge,
    uNode: lowElevationUNode,
    vNode: lowElevationVNode,
    normIntensity: 0.7,
    rainfallMm: 180,
    riverDistanceMeters: 500,
    simulationMode: 'monte_carlo',
    seed: 12345
  });

  const mc2 = floodModel.evaluateRoadSegment({
    edge: testModerateEdge,
    uNode: lowElevationUNode,
    vNode: lowElevationVNode,
    normIntensity: 0.7,
    rainfallMm: 180,
    riverDistanceMeters: 500,
    simulationMode: 'monte_carlo',
    seed: 12345
  });

  assert(mc1.is_closed === mc2.is_closed, 'Identical seed produces identical closure state');
  assert(mc1.current_speed_kmh === mc2.current_speed_kmh, 'Identical seed produces identical current speed');
  assert(mc1.damage_state === mc2.damage_state, 'Identical seed produces identical damage state');

  // Test 12: Backward Compatibility with FloodModel subclass
  console.log('\n--- TEST 12: Backward Compatibility with legacy FloodModel ---');
  const legacyEval = FloodModel.evaluateRoadSegment({
    edge: polylineEdge,
    uNode,
    vNode,
    normIntensity: 0.5,
    rainfallMm: 120
  });
  assert(typeof legacyEval.rci_drop === 'number', 'Legacy rci_drop property preserved');
  assert(typeof legacyEval.hazard_specific_metrics.twi === 'number', 'Legacy twi metric preserved');
  assert(typeof legacyEval.navigability === 'string', 'Legacy navigability preserved');

  // Test 13: Topographic Elevation Depression Sensitivity
  console.log('\n--- TEST 13: Topographic Elevation Sensitivity ---');
  const highUNode: any = { id: 'u_high', lat: 17.40, lon: 78.50, elevation_m: 540 };
  const highVNode: any = { id: 'v_high', lat: 17.41, lon: 78.51, elevation_m: 535 };
  const evalHighRidge = floodModel.evaluateRoadSegment({
    edge: testModerateEdge,
    uNode: highUNode,
    vNode: highVNode,
    normIntensity: 0.7,
    rainfallMm: 180,
    riverDistanceMeters: 1000,
    simulationMode: 'deterministic'
  });
  assert(evalHighRidge.hazard_specific_metrics.water_depth_m < evalMod.hazard_specific_metrics.water_depth_m,
    'High elevation ridgeline accumulates less water than valley depression');

  // Test 14: Multi-City Pipeline Invariance (Hyderabad, Kakinada, Guntur, Nellore, Shimla, Coimbatore)
  console.log('\n--- TEST 14: Multi-City Pipeline Invariance (Zero City-Specific Logic) ---');
  const testCities = ['techno_hyderabad', 'kakinada', 'guntur', 'nellore', 'shimla', 'coimbatore'];
  for (const cid of testCities) {
    const entry = CityRegistry.getCity(cid);
    assert(Boolean(entry), `City '${cid}' registered in CityRegistry`);
    let snapshot = CitySnapshotService.getSimulationGraph(cid);
    if (!snapshot) {
      snapshot = await CitySnapshotService.buildAndPersistSnapshot(cid);
    }
    assert(Boolean(snapshot && snapshot.edges.length > 0), `City '${cid}' snapshot loaded with ${snapshot?.edges.length} edges`);

    // Run UniversalFloodModel directly on first 10 edges of each city
    const sampleEdges = snapshot.edges.slice(0, 10);
    const floodScenario = {
      scenarioId: `sim_flood_${cid}`,
      hazardType: 'Flood' as const,
      cityId: cid,
      mode: 'deterministic' as const,
      rainfallMm: 175,
      durationHrs: 6,
      intensity: 0.75
    };

    const simRes = await floodModel.execute(floodScenario, sampleEdges, snapshot.nodes);
    assert(simRes.edgeUpdates.length === sampleEdges.length, `Simulated all ${sampleEdges.length} edges for ${cid}`);
    assert(typeof simRes.systemMetrics.closedCorridorsCount === 'number', `Computed closed corridors for ${cid}`);
    assert(typeof simRes.systemMetrics.meanSpeedReductionPct === 'number', `Computed mean speed reduction for ${cid}`);
    console.log(`  ✓ ${cid}: ${sampleEdges.length} edges evaluated, closed: ${simRes.systemMetrics.closedCorridorsCount}, avg speed drop: ${simRes.systemMetrics.meanSpeedReductionPct.toFixed(1)}%`);
  }

  // Test 15: Canonical Graph Immutability via ScenarioGraphOverlay
  console.log('\n--- TEST 15: Canonical Graph Immutability via ScenarioGraphOverlay ---');
  const hydSnapshot = CitySnapshotService.getSimulationGraph('techno_hyderabad')!;
  const origFirstEdge = { ...hydSnapshot.edges[0] };
  const origRci = origFirstEdge.rci;

  const overlay = new ScenarioGraphOverlay('techno_hyderabad', 'test_scenario');
  const testUpdate = {
    damage_state: 'severe',
    damage_type: 'water_inundation_closure',
    failure_probability: 0.99,
    rci: 10,
    is_closed: true,
    capacity_multiplier: 0.0,
    speed_multiplier: 0.0,
    closure_probability: 1.0,
    current_speed_kmh: 0
  };
  overlay.setEdgeState(origFirstEdge.id, testUpdate);

  const virtualEdge = overlay.resolveEffectiveEdge(origFirstEdge);
  assert(virtualEdge.is_closed === true, 'Virtual overlay reflects modified state');
  assert(virtualEdge.rci === 10, 'Virtual overlay reflects modified RCI');
  assert(hydSnapshot.edges[0].rci === origRci, 'Canonical edge RCI in snapshot remains 100% untouched');
  assert(hydSnapshot.edges[0].is_closed === undefined || hydSnapshot.edges[0].is_closed === false, 'Canonical edge closure remains 100% untouched');

  // Test 16: Multi-Cycle Memory Forensics (5 consecutive simulations)
  console.log('\n--- TEST 16: Multi-Cycle Simulation Memory Forensics ---');
  const memBefore = process.memoryUsage().heapUsed;
  const sampleCorridors = hydSnapshot.edges.slice(0, 100);

  for (let cycle = 1; cycle <= 5; cycle++) {
    const cycleScenario = {
      scenarioId: `mem_cycle_${cycle}`,
      hazardType: 'Flood' as const,
      cityId: 'techno_hyderabad',
      mode: 'deterministic' as const,
      rainfallMm: 150 + cycle * 20,
      durationHrs: 6,
      intensity: 0.5 + cycle * 0.1
    };
    const cRes = await floodModel.execute(cycleScenario, sampleCorridors, hydSnapshot.nodes);
    assert(cRes.edgeUpdates.length === 100, `Cycle ${cycle} successfully completed 100 corridors`);
  }

  if (global.gc) global.gc();
  const memAfter = process.memoryUsage().heapUsed;
  const growthMb = (memAfter - memBefore) / (1024 * 1024);
  console.log(`  Memory before: ${(memBefore / 1048576).toFixed(1)} MB, after: ${(memAfter / 1048576).toFixed(1)} MB, growth: ${growthMb.toFixed(2)} MB`);
  assert(growthMb < 35, `Memory growth across 5 simulation cycles must be < 35 MB (got ${growthMb.toFixed(2)} MB)`);

  // Test 17: FlowsDT 2026 Model Transferability Limited Provenance Contract
  console.log('\n--- TEST 17: FlowsDT 2026 Audit Provenance Contract ---');
  const scenarioFull = {
    scenarioId: 'sim_full_audit',
    hazardType: 'Flood' as const,
    cityId: 'kakinada',
    mode: 'deterministic' as const,
    rainfallMm: 200,
    durationHrs: 8,
    intensity: 0.8
  };
  const fullSim = await floodModel.execute(scenarioFull, hydSnapshot.edges.slice(0, 20), hydSnapshot.nodes);
  assert(fullSim.provenance.status === 'TRANSFERABILITY_LIMITED', 'Provenance status is TRANSFERABILITY_LIMITED');
  assert(fullSim.provenance.calibration_parameters.criticalDvLimit === 0.45, 'Calibration parameters include Shand 2011 criticalDvLimit 0.45');
  assert(fullSim.provenance.calibration_parameters.criticalDepthHeavyM === 0.50, 'Calibration parameters include criticalDepthHeavyM 0.50');

  console.log('\n══════════════════════════════════════════════════════════════════');
  console.log(`🎉 ALL ${passedTests}/${totalTests} STAGE 2 FLOOD SIMULATION TESTS PASSED!`);
  console.log('══════════════════════════════════════════════════════════════════\n');
}

runStage2FloodTests().catch(err => {
  console.error('\n❌ STAGE 2 FLOOD TEST RUNNER FAILED:', err);
  process.exit(1);
});
