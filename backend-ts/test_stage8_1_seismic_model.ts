import { EarthquakeModel } from './engine/models/earthquake_model.js';
import { SimulationWorkerPool } from './engine/simulation_worker_pool.js';
import { GraphEdge, GraphNode } from './engine/types.js';
import { analyzeResilientEmergencyRoutes, CompositeEmergencyRouteProvider, clearScenarioRouteCache } from './engine/resilient_routing_engine.js';

async function runStage8_1Tests() {
  console.log('================================================================');
  console.log(' STAGE 8.1: SEISMIC MODEL SCIENTIFIC CORRECTION TEST SUITE      ');
  console.log('================================================================\n');

  let passed = 0;
  const total = 12;

  const epicenter = {
    lat: 17.3850,
    lon: 78.4867,
    depth_km: 10.0,
    source_assumption: 'HYDERABAD_CENTROID_TEST_HYPOTHESIS'
  };

  // Build a test corridor graph with near roads and far roads
  // Epicenter: [17.3850, 78.4867]
  // Node Near 1: [17.3860, 78.4870] (~0.12 km from epicenter)
  // Node Near 2: [17.3870, 78.4880] (~0.25 km from epicenter)
  // Node Mid 1:  [17.4320, 78.4110] (~9.6 km from epicenter)
  // Node Mid 2:  [17.4360, 78.4150] (~10.0 km from epicenter)
  // Node Far 1:  [17.5500, 78.3500] (~23.4 km from epicenter)
  // Node Far 2:  [17.5550, 78.3550] (~24.0 km from epicenter)

  const testNodes: Record<string, GraphNode> = {
    n_near1: { id: 'n_near1', lat: 17.3860, lon: 78.4870, type: 'intersection' },
    n_near2: { id: 'n_near2', lat: 17.3870, lon: 78.4880, type: 'intersection' },
    n_mid1:  { id: 'n_mid1',  lat: 17.4320, lon: 78.4110, type: 'intersection' },
    n_mid2:  { id: 'n_mid2',  lat: 17.4360, lon: 78.4150, type: 'intersection' },
    n_far1:  { id: 'n_far1',  lat: 17.5500, lon: 78.3500, type: 'intersection' },
    n_far2:  { id: 'n_far2',  lat: 17.5550, lon: 78.3550, type: 'intersection' },
  };

  const testEdges: GraphEdge[] = [
    {
      id: 'road_near_bridge',
      source: 'n_near1',
      target: 'n_near2',
      type: 'bridge_deck',
      highway_class: 'primary',
      road_name: 'Near Musi Flyover Bridge',
      length_meters: 250,
      lanes: 4,
      surface: 'concrete',
      speed_limit_kmh: 50,
      current_speed_kmh: 50,
      travel_time_seconds: 18,
      traffic_volume_vph: 800,
      is_bridge: true,
      construction_year: 2005, // Observed construction year
      rci: 85,
      failure_probability: 0.04,
      flood_vulnerability: 0.1,
      earthquake_vulnerability: 0.2,
      damage_state: 'none'
    },
    {
      id: 'road_near_asphalt',
      source: 'n_near1',
      target: 'n_near2',
      type: 'road_segment',
      highway_class: 'primary',
      road_name: 'Near Epicenter Surface Arterial',
      length_meters: 300,
      lanes: 4,
      surface: 'asphalt',
      speed_limit_kmh: 50,
      current_speed_kmh: 50,
      travel_time_seconds: 22,
      traffic_volume_vph: 1200,
      is_bridge: false,
      construction_year: undefined, // Missing construction year
      rci: 88,
      failure_probability: 0.04,
      flood_vulnerability: 0.1,
      earthquake_vulnerability: 0.1,
      damage_state: 'none'
    },
    {
      id: 'road_mid_arterial',
      source: 'n_mid1',
      target: 'n_mid2',
      type: 'road_segment',
      highway_class: 'secondary',
      road_name: 'Mid-Distance Banjara Arterial',
      length_meters: 800,
      lanes: 4,
      surface: 'asphalt',
      speed_limit_kmh: 50,
      current_speed_kmh: 50,
      travel_time_seconds: 58,
      traffic_volume_vph: 950,
      is_bridge: false,
      construction_year: undefined, // Missing construction year
      rci: 84,
      failure_probability: 0.04,
      flood_vulnerability: 0.1,
      earthquake_vulnerability: 0.1,
      damage_state: 'none'
    },
    {
      id: 'road_far_arterial',
      source: 'n_far1',
      target: 'n_far2',
      type: 'road_segment',
      highway_class: 'residential',
      road_name: 'Far Perimeter Road (24km)',
      length_meters: 1200,
      lanes: 2,
      surface: 'asphalt',
      speed_limit_kmh: 40,
      current_speed_kmh: 40,
      travel_time_seconds: 108,
      traffic_volume_vph: 300,
      is_bridge: false,
      construction_year: undefined, // Missing construction year
      rci: 80,
      failure_probability: 0.04,
      flood_vulnerability: 0.1,
      earthquake_vulnerability: 0.1,
      damage_state: 'none'
    }
  ];

  const baselineSnapshot = JSON.stringify({ nodes: testNodes, edges: testEdges });

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 1: Same road + same scenario = deterministic
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 1: Determinism (Same road + same scenario = exact match)');
  const res1A = EarthquakeModel.evaluateRoadSegment({
    edge: testEdges[0]!,
    uNode: testNodes['n_near1'],
    vNode: testNodes['n_near2'],
    epicenter,
    normIntensity: 0.65
  });
  const res1B = EarthquakeModel.evaluateRoadSegment({
    edge: testEdges[0]!,
    uNode: testNodes['n_near1'],
    vNode: testNodes['n_near2'],
    epicenter,
    normIntensity: 0.65
  });

  if (
    res1A.pga_g === res1B.pga_g &&
    res1A.failure_probability === res1B.failure_probability &&
    res1A.damage_state === res1B.damage_state
  ) {
    console.log(`  [PASS] Deterministic evaluation confirmed: PGA = ${res1A.pga_g}g, Pf = ${res1A.failure_probability}\n`);
    passed++;
  } else {
    console.error('  [FAIL] Determinism mismatch between consecutive runs.');
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 2: Near vs far road can have different hazard values
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 2: Spatial Variation (Near vs far road receive different hazard values)');
  const evalNear = EarthquakeModel.evaluateRoadSegment({
    edge: testEdges[1]!, // near (~0.18km)
    uNode: testNodes['n_near1'],
    vNode: testNodes['n_near2'],
    epicenter,
    normIntensity: 0.65
  });
  const evalFar = EarthquakeModel.evaluateRoadSegment({
    edge: testEdges[3]!, // far (~23.7km)
    uNode: testNodes['n_far1'],
    vNode: testNodes['n_far2'],
    epicenter,
    normIntensity: 0.65
  });

  if (evalNear.pga_g > evalFar.pga_g && evalNear.failure_probability > evalFar.failure_probability) {
    console.log(`  [PASS] Near (R=${evalNear.epicentral_distance_km}km): PGA=${evalNear.pga_g}g, Pf=${evalNear.failure_probability}`);
    console.log(`         Far  (R=${evalFar.epicentral_distance_km}km): PGA=${evalFar.pga_g}g, Pf=${evalFar.failure_probability}`);
    console.log(`  Spatial attenuation gradient: Delta_PGA = ${(evalNear.pga_g - evalFar.pga_g).toFixed(3)}g\n`);
    passed++;
  } else {
    console.error(`  [FAIL] Near and Far roads did not show expected spatial attenuation: Near=${evalNear.pga_g}g, Far=${evalFar.pga_g}g`);
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 3: Increasing intensity changes the hazard field monotonically
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 3: Monotonicity with Intensity (PGA and Pf increase with intensity)');
  const intensities = [0.20, 0.40, 0.60, 0.80];
  const pgaSeries: number[] = [];
  const pfSeries: number[] = [];

  for (const intVal of intensities) {
    const res = EarthquakeModel.evaluateRoadSegment({
      edge: testEdges[1]!,
      uNode: testNodes['n_near1'],
      vNode: testNodes['n_near2'],
      epicenter,
      normIntensity: intVal
    });
    pgaSeries.push(res.pga_g);
    pfSeries.push(res.failure_probability);
  }

  const pgaStrictlyAscending = pgaSeries.every((val, idx) => idx === 0 || val > pgaSeries[idx - 1]!);
  const pfNonDecreasing = pfSeries.every((val, idx) => idx === 0 || val >= pfSeries[idx - 1]!);

  if (pgaStrictlyAscending && pfNonDecreasing) {
    console.log(`  [PASS] Intensities [${intensities.join(', ')}] -> PGAs [${pgaSeries.join(', ')}]g -> Pfs [${pfSeries.join(', ')}]\n`);
    passed++;
  } else {
    console.error('  [FAIL] PGA or Pf did not increase monotonically with intensity.');
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 4: Missing construction year does not appear as observed data
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 4: Road Age Provenance (Distinguishes OBSERVED vs ESTIMATED_BY_HIERARCHY)');
  const ageObserved = EarthquakeModel.resolveRoadAge(testEdges[0]!); // has 2005
  const ageMissing = EarthquakeModel.resolveRoadAge(testEdges[1]!);  // undefined

  if (ageObserved.ageProvenance === 'OBSERVED' && ageMissing.ageProvenance === 'ESTIMATED_BY_HIERARCHY') {
    console.log(`  [PASS] Observed road tagged: ${ageObserved.ageProvenance} (${ageObserved.assumedYear})`);
    console.log(`         Missing road tagged:  ${ageMissing.ageProvenance} (modeled: ${ageMissing.assumedYear})\n`);
    passed++;
  } else {
    console.error(`  [FAIL] Age provenance incorrect: observed=${ageObserved.ageProvenance}, missing=${ageMissing.ageProvenance}`);
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 5: Degraded != structurally collapsed
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 5: Damage State Decoupling (DEGRADED / subsided vs STRUCTURAL_FAILURE / collapsed)');
  // Under intensity 0.65:
  // Near bridge should collapse (P_collapse >= 0.48 on vulnerable bridge)
  // Near asphalt road should be degraded/subsided (pavement cracking, Pf in [0.15, 0.65])
  const bridgeEval = EarthquakeModel.evaluateRoadSegment({
    edge: testEdges[0]!, // near bridge
    uNode: testNodes['n_near1'],
    vNode: testNodes['n_near2'],
    epicenter,
    normIntensity: 0.65
  });
  const asphaltEval = EarthquakeModel.evaluateRoadSegment({
    edge: testEdges[1]!, // near asphalt road
    uNode: testNodes['n_near1'],
    vNode: testNodes['n_near2'],
    epicenter,
    normIntensity: 0.65
  });

  if (
    bridgeEval.damage_state === 'collapsed' &&
    bridgeEval.structural_state === 'STRUCTURAL_FAILURE' &&
    asphaltEval.damage_state === 'subsided' &&
    asphaltEval.structural_state === 'DEGRADED' &&
    asphaltEval.current_speed_kmh > 5
  ) {
    console.log(`  [PASS] Bridge:  damage_state='${bridgeEval.damage_state}', structural_state='${bridgeEval.structural_state}', speed=${bridgeEval.current_speed_kmh}km/h (impassable)`);
    console.log(`         Roadway: damage_state='${asphaltEval.damage_state}', structural_state='${asphaltEval.structural_state}', speed=${asphaltEval.current_speed_kmh}km/h (navigable with caution)\n`);
    passed++;
  } else {
    console.error('  [FAIL] Damage states not decoupled correctly:', {
      bridge: bridgeEval.damage_state,
      roadway: asphaltEval.damage_state
    });
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 6: Failure probability is not universally identical
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 6: Non-Uniform Failure Probability (Variance > 0 across roads)');
  const pipeRes = await SimulationWorkerPool.runSimulationPipeline({
    cityId: 'techno_hyderabad',
    cityName: 'Hyderabad',
    hazard: 'Earthquake',
    intensity: 'medium',
    intensityValue: 0.65,
    nodes: testNodes,
    edges: testEdges,
    scenarioEpicenter: epicenter
  });

  const pfValues = pipeRes.edge_updates.map(u => u.failure_probability);
  const uniquePfs = new Set(pfValues);

  if (uniquePfs.size > 1) {
    console.log(`  [PASS] Edge failure probabilities vary across network: [${pfValues.join(', ')}] (Unique values: ${uniquePfs.size})\n`);
    passed++;
  } else {
    console.error(`  [FAIL] All failure probabilities were identical: ${Array.from(uniquePfs)}`);
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 7: Baseline graph remains unchanged (Immutable snapshot)
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 7: Baseline Immutability (Input edges and nodes remain 100% pristine)');
  const currentSnapshot = JSON.stringify({ nodes: testNodes, edges: testEdges });

  if (baselineSnapshot === currentSnapshot) {
    console.log('  [PASS] Baseline snapshot checksum matches initial state byte-for-byte.\n');
    passed++;
  } else {
    console.error('  [FAIL] Baseline graph was mutated during simulation!');
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 8: Routing receives actual failed-road IDs (collapsed only, not degraded)
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 8: Resilient Routing Isolation (Router receives only collapsed bridges/P_f >= 0.70)');
  const failedIds = pipeRes.edge_updates
    .filter(u => u.damage_state === 'collapsed' || u.damage_state === 'flooded' || u.failure_probability >= 0.70)
    .map(u => u.id);

  // Near bridge should be failed; near asphalt road is degraded (Pf < 0.70) and must NOT be in failedIds
  if (failedIds.includes('road_near_bridge') && !failedIds.includes('road_near_asphalt')) {
    console.log(`  [PASS] Failed road set for route engine: [${failedIds.join(', ')}]`);
    console.log('         Degraded road "road_near_asphalt" correctly omitted from blocker set.\n');
    passed++;
  } else {
    console.error('  [FAIL] Failed road set incorrectly populated:', failedIds);
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 9: Scenario metadata records model version and source
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 9: Scientific Provenance Metadata (Scenario retains model version and provenance)');
  const meta = pipeRes.provenance_meta;

  if (
    meta &&
    meta.hazard_model_version === '2.1.0-scientific' &&
    meta.hazard_model.includes('Boore-Atkinson') &&
    meta.epicenter.lat === epicenter.lat &&
    meta.epicenter.lon === epicenter.lon
  ) {
    console.log(`  [PASS] Provenance verified: ${meta.hazard_model} (v${meta.hazard_model_version})`);
    console.log(`         Epicenter coordinates: (${meta.epicenter.lat}, ${meta.epicenter.lon})`);
    console.log(`         Source reference: ${meta.source_reference}\n`);
    passed++;
  } else {
    console.error('  [FAIL] Provenance metadata missing or malformed:', meta);
  }
  // ────────────────────────────────────────────────────────────────────────────
  // TEST 10: Choice B — Roadway PGA Cracking vs HAZUS Bridge Formulation
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 10: Hazard Formulation Distinction (Roadway PGA Cracking vs Bridge HAZUS Formulation)');
  const resMeta = evalNear.hazard_model_meta;
  if (
    resMeta.roadway_fragility_model.includes('NOT FEMA HAZUS PGD') &&
    resMeta.bridge_fragility_model.includes('HAZUS-MH MR4 Section 7.1.3')
  ) {
    console.log(`  [PASS] Roadway model: ${resMeta.roadway_fragility_model}`);
    console.log(`         Bridge model:  ${resMeta.bridge_fragility_model}\n`);
    passed++;
  } else {
    console.error('  [FAIL] Fragility formulations not appropriately distinguished:', resMeta);
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 11: Vs30 Geotechnical Provenance (Observed vs Regional Proxy)
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 11: Vs30 Geotechnical Provenance (REGIONAL_PROXY_ESTIMATED vs OBSERVED_GEOTECHNICAL)');
  const edgeWithVs30: GraphEdge = {
    ...testEdges[0]!,
    id: 'edge_with_borehole',
    vs30: 480
  } as any;

  const vs30Proxy = EarthquakeModel.estimateVs30({ edge: testEdges[0]!, surface: 'asphalt', seismicZone: 'III' });
  const vs30Observed = EarthquakeModel.estimateVs30({ edge: edgeWithVs30, surface: 'asphalt', seismicZone: 'III' });

  if (
    vs30Proxy.vs30Provenance === 'REGIONAL_PROXY_ESTIMATED' &&
    vs30Observed.vs30Provenance === 'OBSERVED_GEOTECHNICAL' &&
    vs30Observed.vs30 === 480
  ) {
    console.log(`  [PASS] Unmeasured edge tagged: ${vs30Proxy.vs30Provenance} (${vs30Proxy.vs30} m/s)`);
    console.log(`         Borehole edge tagged:   ${vs30Observed.vs30Provenance} (${vs30Observed.vs30} m/s)\n`);
    passed++;
  } else {
    console.error('  [FAIL] Vs30 provenance classification incorrect:', { vs30Proxy, vs30Observed });
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 12: Magnitude Mapping Scenario Parameterization & Intraplate Limitation
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 12: Magnitude Mapping Scenario Parameterization & Local Applicability');
  if (
    resMeta.magnitude_mapping_classification.includes('Resilio Scenario Parameterization') &&
    resMeta.local_applicability_limitation.includes('peninsular intraplate shield region')
  ) {
    console.log(`  [PASS] Magnitude mapping:     ${resMeta.magnitude_mapping_classification}`);
    console.log(`         Applicability boundary: ${resMeta.local_applicability_limitation}\n`);
    passed++;
  } else {
    console.error('  [FAIL] Scenario parameterization or local applicability metadata missing:', resMeta);
  }

  console.log('================================================================');
  console.log(`  STAGE 8.1 TEST RESULTS: ${passed}/${total} PASSED              `);
  console.log('================================================================');

  if (passed !== total) {
    process.exit(1);
  }
}

runStage8_1Tests().catch((err) => {
  console.error('Test run failed with unhandled error:', err);
  process.exit(1);
});
