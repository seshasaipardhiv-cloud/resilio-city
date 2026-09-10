/**
 * STAGE 4A — Universal Graph-Based Landslide Susceptibility Test Suite
 * 
 * Scientific Reference:
 * Pawar et al., 2026: "Spatially Explicit and Temporally Validated Graph Convolutional
 * Network Framework for Landslide Susceptibility Mapping in Basaltic Terrain."
 * 
 * Verified Invariants:
 * 1. Data Audit Report: complete, honest status for all 11 terrain/trigger features.
 * 2. Aspect is completely REMOVED from the feature vector (no invalid road-bearing proxy).
 * 3. Distance to roads is completely REMOVED (0 discrimination on road graphs).
 * 4. Annual rainfall is demoted to a coarse scenario covariate, NOT a spatial node feature.
 * 5. Terrain graph edges represent spatial proximity (haversine <= 250m), NOT road topology.
 * 6. Prior baseline monotonicity: higher slope monotonically increases susceptibility probability.
 * 7. Susceptibility 5-class thresholds strictly partition the [0, 1] probability range.
 * 8. GCNSusceptibilityModel is guarded: constructor throws without verified real labels.
 * 9. Calibration status is strictly MODEL_REQUIRES_CALIBRATION on all outputs when uncalibrated.
 * 10. No fabricated comparator accuracy claims (no AUROC/AUPRC claims without labels).
 * 11. RoadImpact contract: damage_state, failure_probability, navigability, provenance all present.
 * 12. Zero city-specific code: identical physics on steep vs flat terrain, 0 hardcoded city checks.
 * 13. Regression: Earthquake simulation continues to function properly.
 * 14. Regression: Flood simulation continues to function properly.
 * 15. Regression: Cyclone simulation continues to function properly.
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  LandslideDataAudit,
  LandslideFeatureExtractor,
  LandslideTerrainGraph,
  SusceptibilityClassifier,
  PriorScoreBaseline,
  GCNSusceptibilityModel,
  LandslideCalibrationManager,
  UniversalLandslideModel,
  TerrainNodeFeatures
} from './engine/models/universal_landslide_model.js';
import { SimulationWorkerPool } from './engine/simulation_worker_pool.js';
import { GraphEdge, GraphNode, EnvironmentalTelemetry } from './engine/types.js';

async function runStage4aTestSuite() {
  console.log('================================================================');
  console.log(' STAGE 4A: UNIVERSAL GRAPH-BASED LANDSLIDE SUSCEPTIBILITY SUITE  ');
  console.log(' Scientific Basis: Pawar et al. (2026) Prior Baseline & Guarded GCN');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    total++;
    if (!condition) {
      console.error(`❌ FAIL [Test ${total}]: ${testName}${detail ? ` (${detail})` : ''}`);
      throw new Error(`Assertion failed: ${testName} - ${detail || ''}`);
    }
    passed++;
    console.log(`✅ PASS [Test ${total}]: ${testName}${detail ? ` (${detail})` : ''}`);
  }

  // ---------------------------------------------------------------------------
  // TEST 1: Data Audit Report
  // ---------------------------------------------------------------------------
  console.log('--- TEST 1: Data Audit Report ---');
  const auditReport = LandslideDataAudit.report();
  assert(Array.isArray(auditReport) && auditReport.length === 11, 'Data audit contains all 11 audited features');

  const auditMap = new Map(auditReport.map(item => [item.feature, item]));
  assert(auditMap.get('DEM / Elevation')?.status === 'AVAILABLE', 'DEM / Elevation status is AVAILABLE');
  assert(auditMap.get('Slope (degrees)')?.status === 'DERIVED', 'Slope status is DERIVED');
  assert(auditMap.get('Aspect (degrees)')?.status === 'MISSING', 'Aspect status is MISSING');
  assert(auditMap.get('Aspect (degrees)')?.decision.includes('REMOVED') === true, 'Aspect decision explicitly notes REMOVED');
  assert(auditMap.get('Relative Relief')?.status === 'DERIVED', 'Relative Relief status is DERIVED');
  assert(auditMap.get('Annual Rainfall')?.status === 'COARSE_SCENARIO_COVARIATE', 'Annual Rainfall is COARSE_SCENARIO_COVARIATE');
  assert(auditMap.get('NDVI')?.status === 'AVAILABLE', 'NDVI status is AVAILABLE');
  assert(auditMap.get('Land Cover')?.status === 'MISSING', 'Land Cover status is MISSING');
  assert(auditMap.get('Lithology')?.status === 'MISSING', 'Lithology status is MISSING');
  assert(auditMap.get('Soil Type / Cohesion')?.status === 'MISSING', 'Soil Type status is MISSING');
  assert(auditMap.get('Distance to Roads')?.status === 'NOT_DISCRIMINATIVE_REMOVED', 'Distance to Roads is NOT_DISCRIMINATIVE_REMOVED');
  assert(auditMap.get('Historical Labels')?.status === 'MISSING', 'Historical Labels is MISSING');

  // ---------------------------------------------------------------------------
  // TEST 2: Aspect REMOVED from Feature Vector
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 2: Aspect REMOVED from Feature Vector ---');
  const testNodeU: GraphNode = { id: 'u1', lat: 17.3850, lon: 78.4860, type: 'intersection', elevation_m: 600 };
  const testNodeV: GraphNode = { id: 'v1', lat: 17.3860, lon: 78.4870, type: 'intersection', elevation_m: 540 };
  const testEdge: GraphEdge = {
    id: 'edge_test_4a',
    source: 'u1',
    target: 'v1',
    type: 'road_segment',
    road_name: 'Hillslope Highway',
    highway_class: 'primary',
    surface: 'asphalt',
    length_meters: 150,
    lanes: 2,
    speed_limit_kmh: 50,
    current_speed_kmh: 50,
    travel_time_seconds: 11,
    traffic_volume_vph: 500,
    rci: 85,
    failure_probability: 0.04,
    flood_vulnerability: 0.1
  };

  const edgeFeatures = LandslideFeatureExtractor.extractFromEdge(testEdge, testNodeU, testNodeV, 0.35);
  const nodeFeatures = LandslideFeatureExtractor.extractFromNode(testNodeU, [testNodeV], 0.35);

  assert(!('aspect' in edgeFeatures), 'Aspect field NOT present in edge terrain features');
  assert(!('aspect_deg' in edgeFeatures), 'Aspect_deg field NOT present in edge terrain features');
  assert(!('aspect' in nodeFeatures), 'Aspect field NOT present in node terrain features');
  assert(!('aspect' in edgeFeatures.feature_provenance), 'Aspect NOT in feature provenance');

  // ---------------------------------------------------------------------------
  // TEST 3: Distance-to-Road REMOVED from Feature Vector
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 3: Distance-to-Road REMOVED from Feature Vector ---');
  assert(!('distance_to_road' in edgeFeatures), 'distance_to_road NOT present in edge features');
  assert(!('distance_to_roads' in edgeFeatures), 'distance_to_roads NOT present in edge features');
  assert(!('distance_to_road' in nodeFeatures), 'distance_to_road NOT present in node features');
  assert(!('distance_to_road' in edgeFeatures.feature_provenance), 'distance_to_road NOT in feature provenance');

  // ---------------------------------------------------------------------------
  // TEST 4: Rainfall is Scenario Covariate, NOT Node Feature
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 4: Rainfall is Scenario Covariate ---');
  assert(!('rainfall' in edgeFeatures), 'rainfall NOT present in spatial node features');
  assert(!('annual_rainfall' in edgeFeatures), 'annual_rainfall NOT present in spatial node features');

  const baselineLowRain = PriorScoreBaseline.evaluate(edgeFeatures, {
    normalizedIntensity: 0.5,
    rainfall_trigger_intensity: 0.1
  });
  const baselineHighRain = PriorScoreBaseline.evaluate(edgeFeatures, {
    normalizedIntensity: 0.5,
    rainfall_trigger_intensity: 0.9
  });
  assert(
    baselineHighRain.susceptibility_probability > baselineLowRain.susceptibility_probability,
    'Rainfall trigger intensity modulates susceptibility score as scenario covariate',
    `Low rain prob: ${baselineLowRain.susceptibility_probability} vs High rain prob: ${baselineHighRain.susceptibility_probability}`
  );

  // ---------------------------------------------------------------------------
  // TEST 5: Terrain Graph != Road Topology
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 5: Terrain Graph Spatial Proximity vs Road Topology ---');
  const nA: GraphNode = { id: 'nA', lat: 17.38500, lon: 78.48600, type: 'intersection', elevation_m: 520 };
  const nB: GraphNode = { id: 'nB', lat: 17.38550, lon: 78.48650, type: 'intersection', elevation_m: 535 }; // ~78m
  const nC: GraphNode = { id: 'nC', lat: 17.38600, lon: 78.48700, type: 'intersection', elevation_m: 550 }; // ~155m from nA
  const nD: GraphNode = { id: 'nD', lat: 17.45000, lon: 78.55000, type: 'intersection', elevation_m: 510 }; // ~9.7km

  const terrainGraph = LandslideTerrainGraph.buildFromNodes([nA, nB, nC, nD], 250);
  assert(terrainGraph.graphType === 'SPATIAL_PROXIMITY_TERRAIN_GRAPH', 'Graph identified as spatial proximity graph');
  const adjA = terrainGraph.adj.get('nA') || [];
  const adjD = terrainGraph.adj.get('nD') || [];

  assert(adjA.includes('nB') && adjA.includes('nC'), 'nA connects to nB and nC within 250m proximity');
  assert(adjD.length === 0, 'nD (>9km away) has 0 proximity edges in terrain graph');

  // ---------------------------------------------------------------------------
  // TEST 6: Prior Baseline Monotonicity with Slope
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 6: Prior Baseline Monotonicity with Slope ---');
  const slopes = [5, 15, 30, 45];
  const probs: number[] = [];
  for (const s of slopes) {
    const f: TerrainNodeFeatures = {
      node_id: `node_slope_${s}`,
      slope_deg: s,
      relative_relief_m: 25.0,
      ndvi: 0.3,
      feature_provenance: { slope_deg: 'DERIVED_FROM_SRTM_POINT' }
    };
    const res = PriorScoreBaseline.evaluate(f, { normalizedIntensity: 0.6 });
    probs.push(res.susceptibility_probability);
  }
  assert(
    probs[0]! < probs[1]! && probs[1]! < probs[2]! && probs[2]! < probs[3]!,
    'Susceptibility probability is strictly monotonic with slope angle',
    `Probabilities: ${probs.join(' < ')}`
  );

  // ---------------------------------------------------------------------------
  // TEST 7: Susceptibility Class Thresholds
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 7: 5-Class Susceptibility Thresholds ---');
  assert(SusceptibilityClassifier.classify(0.85) === 'VERY_HIGH', '0.85 classifies as VERY_HIGH');
  assert(SusceptibilityClassifier.classify(0.65) === 'HIGH', '0.65 classifies as HIGH');
  assert(SusceptibilityClassifier.classify(0.45) === 'MODERATE', '0.45 classifies as MODERATE');
  assert(SusceptibilityClassifier.classify(0.25) === 'LOW', '0.25 classifies as LOW');
  assert(SusceptibilityClassifier.classify(0.05) === 'VERY_LOW', '0.05 classifies as VERY_LOW');

  // ---------------------------------------------------------------------------
  // TEST 8: GCN Blocked Without Labels
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 8: GCN Blocked Without Labels ---');
  assert(GCNSusceptibilityModel.canInstantiate(undefined) === false, 'canInstantiate(undefined) returns false');
  assert(GCNSusceptibilityModel.canInstantiate('') === false, 'canInstantiate("") returns false');
  assert(GCNSusceptibilityModel.canInstantiate('non_existent_inventory.csv') === false, 'canInstantiate on missing file returns false');

  let gcnBlocked = false;
  try {
    new GCNSusceptibilityModel(undefined);
  } catch (err: any) {
    gcnBlocked = true;
    assert(
      err.message.includes('requires verified real training labels'),
      'GCNSusceptibilityModel constructor throws honest requirement error',
      err.message
    );
  }
  assert(gcnBlocked, 'GCNSusceptibilityModel cannot be instantiated without verified labels');

  // ---------------------------------------------------------------------------
  // TEST 9: Calibration Status Asserted
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 9: Calibration Status is MODEL_REQUIRES_CALIBRATION ---');
  const uModel = new UniversalLandslideModel();
  const intensity = uModel.generateHazardIntensity(
    { normalizedIntensity: 0.6 },
    { lat: 17.3850, lon: 78.4860 },
    { edge: testEdge, uNode: testNodeU, vNode: testNodeV, cityNdvi: 0.3 }
  );
  assert(
    intensity.calibration_status === 'MODEL_REQUIRES_CALIBRATION',
    'Hazard intensity reports calibration_status = MODEL_REQUIRES_CALIBRATION'
  );
  assert(
    intensity.model_path === 'PRIOR_SCORE_BASELINE',
    'Hazard intensity reports model_path = PRIOR_SCORE_BASELINE'
  );

  // ---------------------------------------------------------------------------
  // TEST 10: No Comparator Accuracy Claims Without Labels
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 10: No Fabricated Comparator Accuracy Claims ---');
  const calibManagerResult = LandslideCalibrationManager.ingest(undefined);
  assert(calibManagerResult.status === 'MODEL_REQUIRES_CALIBRATION', 'Calibration manager status is MODEL_REQUIRES_CALIBRATION');
  assert(calibManagerResult.canTrain === false, 'Calibration manager canTrain is false without labels');
  assert(calibManagerResult.report === null, 'No model comparison report produced when labels are missing');

  const exposure = uModel.calculateExposure(testEdge, testNodeU, testNodeV);
  const roadImpact = uModel.evaluateRoadImpact(exposure, intensity, { normalizedIntensity: 0.6 });
  const provStr = JSON.stringify(roadImpact.provenance);
  assert(!provStr.includes('0.989'), 'Pawar et al. Deccan basalt AUROC (0.989) is NOT claimed as local metric');
  assert(roadImpact.provenance.validationStatus === 'MODEL_REQUIRES_CALIBRATION', 'Provenance validationStatus matches calibration requirement');

  // ---------------------------------------------------------------------------
  // TEST 11: RoadImpact Contract Completeness
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 11: RoadImpact Contract Completeness ---');
  assert(typeof roadImpact.failureProbability === 'number', 'failureProbability is number');
  assert(typeof roadImpact.damageProbability === 'number', 'damageProbability is number');
  assert(typeof roadImpact.structuralFailureProbability === 'number', 'structuralFailureProbability is number');
  assert(['none', 'minor', 'moderate', 'severe', 'failed', 'collapsed'].includes(roadImpact.damageState), 'Valid damageState');
  assert(['INTACT', 'DEGRADED', 'STRUCTURAL_FAILURE'].includes(roadImpact.structuralState), 'Valid structuralState');
  assert(['PASSABLE', 'CAUTION_NAVIGABLE', 'IMPASSABLE'].includes(roadImpact.navigability), 'Valid navigability');
  assert(typeof roadImpact.capacityMultiplier === 'number' && roadImpact.capacityMultiplier >= 0 && roadImpact.capacityMultiplier <= 1, 'Valid capacityMultiplier');
  assert(typeof roadImpact.speedMultiplier === 'number' && roadImpact.speedMultiplier >= 0 && roadImpact.speedMultiplier <= 1, 'Valid speedMultiplier');
  assert(typeof roadImpact.closureProbability === 'number', 'closureProbability is number');
  assert(typeof roadImpact.isClosed === 'boolean', 'isClosed is boolean');
  assert(typeof roadImpact.rciDrop === 'number' && roadImpact.rciDrop >= 0, 'Valid rciDrop');
  assert(typeof roadImpact.newRci === 'number' && roadImpact.newRci >= 5 && roadImpact.newRci <= 100, 'Valid newRci');
  assert(typeof roadImpact.confidence === 'number' && roadImpact.confidence <= 0.5, 'Epistemic confidence bounded for uncalibrated prior');
  assert(roadImpact.provenance !== undefined && roadImpact.provenance.modelId === 'universal_landslide_pawar_prior_2026', 'Full provenance attached');

  // ---------------------------------------------------------------------------
  // TEST 12: Zero City-Specific Code
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 12: Zero City-Specific Code & Elevation-Driven Physics ---');
  // Steep mountain edge (elev diff 120m over 100m, slope ~50°)
  const mtnU: GraphNode = { id: 'mtnU', lat: 31.1048, lon: 77.1734, type: 'intersection', elevation_m: 2200 };
  const mtnV: GraphNode = { id: 'mtnV', lat: 31.1055, lon: 77.1740, type: 'intersection', elevation_m: 2080 };
  const mtnEdge: GraphEdge = { ...testEdge, id: 'mtn_edge', source: 'mtnU', target: 'mtnV', length_meters: 100 };

  // Flat plains edge (elev diff 1m over 150m, slope ~0.38°)
  const plainU: GraphNode = { id: 'plnU', lat: 16.3067, lon: 80.4365, type: 'intersection', elevation_m: 30 };
  const plainV: GraphNode = { id: 'plnV', lat: 16.3075, lon: 80.4375, type: 'intersection', elevation_m: 29 };
  const plainEdge: GraphEdge = { ...testEdge, id: 'plain_edge', source: 'plnU', target: 'plnV', length_meters: 150 };

  const mtnExp = uModel.calculateExposure(mtnEdge, mtnU, mtnV);
  const mtnInt = uModel.generateHazardIntensity({ normalizedIntensity: 0.7 }, { lat: 31.1048, lon: 77.1734 }, { edge: mtnEdge, uNode: mtnU, vNode: mtnV, cityNdvi: 0.3 });
  const mtnImp = uModel.evaluateRoadImpact(mtnExp, mtnInt, { normalizedIntensity: 0.7 });

  const plainExp = uModel.calculateExposure(plainEdge, plainU, plainV);
  const plainInt = uModel.generateHazardIntensity({ normalizedIntensity: 0.7 }, { lat: 16.3067, lon: 80.4365 }, { edge: plainEdge, uNode: plainU, vNode: plainV, cityNdvi: 0.3 });
  const plainImp = uModel.evaluateRoadImpact(plainExp, plainInt, { normalizedIntensity: 0.7 });

  assert(
    mtnImp.failureProbability > plainImp.failureProbability,
    'Mountain road has significantly higher failure probability than plains road under identical normalized intensity',
    `Mountain fail prob: ${mtnImp.failureProbability} vs Plains fail prob: ${plainImp.failureProbability}`
  );
  assert(
    mtnInt.susceptibility_probability > plainInt.susceptibility_probability,
    'Mountain road has higher susceptibility probability than plains road',
    `Mountain: ${mtnInt.susceptibility_probability} (${mtnInt.susceptibility_class}) vs Plains: ${plainInt.susceptibility_probability} (${plainInt.susceptibility_class})`
  );

  // Check engine directory for prohibited hardcoded city conditionals
  const engineDir = path.join(process.cwd(), 'engine');
  const engineFiles = fs.readdirSync(engineDir).filter(f => f.endsWith('.ts'));
  const prohibitedCityRegexes = [
    /if\s*\([^)]*city\s*===\s*['"][^'"]+['"]/i,
    /if\s*\([^)]*cityName\s*===\s*['"][^'"]+['"]/i,
    /['"]shimla['"]\s*===/i,
    /['"]guntur['"]\s*===/i,
    /['"]kakinada['"]\s*===/i
  ];
  let hardcodedCityFound = false;
  let offendingCode = '';
  for (const f of engineFiles) {
    const code = fs.readFileSync(path.join(engineDir, f), 'utf8');
    for (const rx of prohibitedCityRegexes) {
      const m = code.match(rx);
      if (m) {
        hardcodedCityFound = true;
        offendingCode = `${f}: ${m[0]}`;
        break;
      }
    }
  }
  assert(!hardcodedCityFound, 'Engine contains zero hardcoded city conditionals', offendingCode);

  // ---------------------------------------------------------------------------
  // TEST 13: Regression — Earthquake Simulation (Worker Pool)
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 13: Regression — Earthquake Simulation via Worker Pool ---');
  const nodesMap: Record<string, GraphNode> = {
    u1: testNodeU,
    v1: testNodeV,
    mtnU,
    mtnV,
    plnU: plainU,
    plnV: plainV
  };
  const testEdges: GraphEdge[] = [testEdge, mtnEdge, plainEdge];
  const telemetry: EnvironmentalTelemetry = {
    temperature_celsius: 28,
    humidity_percent: 65,
    wind_speed_kmh: 12,
    rainfall_mm: 10,
    ndvi_index: 0.35
  };

  const eqBatchResult = await SimulationWorkerPool.processBatchPhaseA(
    0,
    testEdges,
    nodesMap,
    'earthquake',
    0.75,
    telemetry,
    null,
    {
      epicenter: { lat: 17.3850, lon: 78.4860, depth_km: 10.0, source_assumption: 'SEISMIC_TEST' },
      seismicZone: 'IV',
      simulationMode: 'deterministic'
    }
  );

  assert(
    eqBatchResult.simulatedEdges.length === 3 && eqBatchResult.updates.length === 3,
    'Earthquake simulation processed all edges and returned updates'
  );
  const eqAffectedCount = eqBatchResult.updates.filter(u => u.is_affected).length;
  assert(
    eqAffectedCount >= 1,
    'Earthquake simulation correctly marked affected roads',
    `Affected count: ${eqAffectedCount}`
  );
  assert(
    eqBatchResult.updates[0]?.hazard_specific_metrics?.pga_g !== undefined,
    'Earthquake simulation attached PGA ground motion metrics'
  );

  // ---------------------------------------------------------------------------
  // TEST 14: Regression — Flood Simulation (Worker Pool)
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 14: Regression — Flood Simulation via Worker Pool ---');
  const floodBatchResult = await SimulationWorkerPool.processBatchPhaseA(
    0,
    testEdges,
    nodesMap,
    'flood',
    0.80,
    telemetry,
    null,
    {
      rainfall_mm: 150,
      simulationMode: 'deterministic'
    }
  );

  assert(
    floodBatchResult.simulatedEdges.length === 3 && floodBatchResult.updates.length === 3,
    'Flood simulation processed all edges and returned updates'
  );
  assert(
    floodBatchResult.batchStats.arterialsFlooded >= 0,
    'Flood simulation calculated arterial flooding metrics'
  );

  // ---------------------------------------------------------------------------
  // TEST 15: Regression — Cyclone Simulation (Worker Pool) & Landslide Integration
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 15: Regression — Cyclone & Landslide Worker Pool Integration ---');
  const cycloneBatchResult = await SimulationWorkerPool.processBatchPhaseA(
    0,
    testEdges,
    nodesMap,
    'cyclone',
    0.85,
    telemetry,
    null,
    {
      epicenter: { lat: 17.3850, lon: 78.4860, source_assumption: 'CYCLONE_TEST' },
      simulationMode: 'deterministic'
    }
  );

  assert(
    cycloneBatchResult.simulatedEdges.length === 3 && cycloneBatchResult.updates.length === 3,
    'Cyclone simulation processed all edges and returned updates'
  );
  assert(
    cycloneBatchResult.updates[0]?.hazard_specific_metrics?.peak_gust_kmh !== undefined ||
    cycloneBatchResult.updates[0]?.damage_type !== undefined,
    'Cyclone simulation attached wind hazard metrics'
  );

  // Also test landslide through the worker pool directly!
  const landslideBatchResult = await SimulationWorkerPool.processBatchPhaseA(
    0,
    testEdges,
    nodesMap,
    'landslide',
    0.70,
    telemetry,
    null,
    {
      simulationMode: 'deterministic'
    }
  );

  assert(
    landslideBatchResult.simulatedEdges.length === 3 && landslideBatchResult.updates.length === 3,
    'Landslide simulation through worker pool processed all edges and returned updates'
  );
  const mtnUpdate = landslideBatchResult.updates.find(u => u.id === 'mtn_edge');
  const plnUpdate = landslideBatchResult.updates.find(u => u.id === 'plain_edge');

  assert(
    (mtnUpdate?.hazard_specific_metrics?.susceptibility_probability ?? 0) >
    (plnUpdate?.hazard_specific_metrics?.susceptibility_probability ?? 0),
    'Landslide simulation in worker pool correctly evaluates steeper mountain edge higher than plains edge',
    `Mtn prob: ${mtnUpdate?.hazard_specific_metrics?.susceptibility_probability} vs Pln prob: ${plnUpdate?.hazard_specific_metrics?.susceptibility_probability}`
  );
  assert(
    mtnUpdate?.hazard_specific_metrics?.calibration_status === 'MODEL_REQUIRES_CALIBRATION',
    'Worker pool landslide metrics strictly report calibration_status = MODEL_REQUIRES_CALIBRATION'
  );
  assert(
    mtnUpdate?.hazard_specific_metrics?.model_path === 'PRIOR_SCORE_BASELINE',
    'Worker pool landslide metrics strictly report model_path = PRIOR_SCORE_BASELINE'
  );

  // ---------------------------------------------------------------------------
  // SUMMARY
  // ---------------------------------------------------------------------------
  console.log('\n================================================================');
  console.log(` RESULTS: ${passed} / ${total} TESTS PASSED (${((passed / total) * 100).toFixed(1)}%)`);
  console.log('================================================================\n');

  if (passed === total) {
    console.log('>>> ALL 15 STAGE 4A REQUIREMENTS VERIFIED & SCIENTIFICALLY SOUND! <<<\n');
    process.exit(0);
  } else {
    console.error('>>> SOME STAGE 4A TESTS FAILED! <<<\n');
    process.exit(1);
  }
}

runStage4aTestSuite().catch(err => {
  console.error('Unhandled error during Stage 4A test suite execution:', err);
  process.exit(1);
});
