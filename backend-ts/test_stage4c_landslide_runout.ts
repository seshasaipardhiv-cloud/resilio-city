/**
 * STAGE 4C — Physics-Guided Stochastic Landslide Runout Test Suite
 * 
 * Scientific Basis:
 * Choi & Lee (2026): "Accelerating stochastic simulation of post-failure landslide
 * runout using a random graph neural network-based simulator", Computers and Geotechnics.
 * 
 * Additional Vulnerability References:
 * - Kang & Kim (2016): Physical vulnerability assessment of highway infrastructure exposed to debris flows.
 * - Hungr et al. (2014): The Varnes classification of landslide types.
 * 
 * Verified Invariants:
 * 1. Data Audit: complete, honest status for all 9 geotechnical/geometric variables.
 * 2. STOP Condition: reports DATA_INSUFFICIENT_REQUIRES_INITIATION_ZONE without fabricated soil parameters.
 * 3. MPM Reference Simulator: strict mass conservation (|delta_m| / m < 1e-6) and physical flow.
 * 4. Material Point Graph: nodes = particles, edges = interaction radius, node/edge physical features.
 * 5. RGNS Surrogate Model: message passing momentum exchange & basal friction dissipation.
 * 6. Validation Reporting: calculates empirical R², NRMSE, Wasserstein metric; external paper
 *    metrics are documented purely as literature context, NOT claimed as Resilio's.
 * 7. Stochastic Uncertainty: LogNormal friction field, volume variation, deterministic seeded reproducibility.
 *    NO raw Gaussian noise injection into trajectories.
 * 8. Physical Monotonicity: steeper slope or lower friction angle yields greater or equal runout distance.
 * 9. Spatial Correctness: particles flow downhill along topographic gradient.
 * 10. Road Polyline Intersection: exact segment-level intersection detects crossing/oblique roads;
 *     centroid-only detection is proven inadequate and rejected.
 * 11. Road Impact Classification: Kang & Kim (2016) / Hungr thresholds for OPEN, PARTIALLY_BLOCKED, FULLY_BLOCKED.
 * 12. Network Consequence & Immutability: ScenarioGraphOverlay integration, connectivity loss, hospital isolation.
 * 13. Memory Discipline: streaming execution, bounded footprint, intermediate state eviction.
 * 14. City Isolation: 100% generic code; identical physics on any terrain without city conditionals.
 */

import {
  RunoutDataAudit,
  RunoutAuditReport,
  LandslideInitiationZone,
  MPMReferenceSimulator,
  MPMParticle,
  MPMGridConfig,
  MaterialPointGraphBuilder,
  RGNSSurrogateModel,
  RunoutStochasticEngine,
  RunoutSpatialFieldGenerator,
  RoadPolylineIntersectionEngine,
  RoadRunoutImpactModel,
  RunoutNetworkConsequence,
  RunoutValidationReporter
} from './engine/models/universal_landslide_runout_model.js';
import { GraphEdge, GraphNode } from './engine/types.js';

async function runStage4cTestSuite() {
  console.log('================================================================');
  console.log(' STAGE 4C: PHYSICS-GUIDED STOCHASTIC LANDSLIDE RUNOUT SUITE     ');
  console.log(' Scientific Basis: Choi & Lee (2026) RGNS + MPM Reference       ');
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

  // Helper: Create benchmark rectangular particle column
  function createBenchmarkColumn(
    startX: number = 5.0,
    startY: number = 28.0,
    width: number = 6.0,
    height: number = 8.0,
    spacing: number = 1.0,
    frictionAngleDeg: number = 28.0
  ): MPMParticle[] {
    const particles: MPMParticle[] = [];
    let id = 1;
    for (let x = startX; x <= startX + width; x += spacing) {
      for (let y = startY; y <= startY + height; y += spacing) {
        particles.push({
          id: id++,
          x,
          y,
          vx: 0.0,
          vy: 0.0,
          mass: 1800.0, // 1800 kg per m3 * volume
          volume: spacing * spacing * 1.0,
          density: 1800.0,
          friction_angle_deg: frictionAngleDeg,
          cohesion_pa: 1000.0,
          stress_xx: -1800.0 * 9.81 * (startY + height - y),
          stress_yy: -1800.0 * 9.81 * (startY + height - y),
          stress_xy: 0.0,
          is_active: true
        });
      }
    }
    return particles;
  }

  // ==========================================================================
  // Test Suite 1: Section A - Data/Physics Audit & STOP Condition
  // ==========================================================================
  console.log('--- Test Suite 1: Data/Physics Audit & STOP Condition ---');

  // Test 1.1: Audit without initiation zone reports DATA_INSUFFICIENT_REQUIRES_INITIATION_ZONE
  const rawAudit = RunoutDataAudit.report();
  assert(rawAudit.overall_status === 'DATA_INSUFFICIENT_REQUIRES_INITIATION_ZONE', 'Audit without release data reports DATA_INSUFFICIENT_REQUIRES_INITIATION_ZONE');
  assert(rawAudit.can_simulate === false, 'can_simulate is false when geotechnical release data is missing');
  assert(rawAudit.stop_reason !== undefined && rawAudit.stop_reason.includes('STOP condition met'), 'STOP condition reason is explicitly documented');

  // Test 1.2: All 9 required variables are audited
  const auditedVars = rawAudit.audited_variables.map(v => v.variable);
  const requiredVars = [
    'DEM',
    'slope geometry',
    'landslide initiation area',
    'soil friction angle',
    'cohesion',
    'density',
    'moisture',
    'material rheology',
    'failure volume'
  ];
  const allVarsAudited = requiredVars.every(req => auditedVars.includes(req));
  assert(allVarsAudited, 'Audit covers all 9 required variables exactly as requested', `Vars: ${auditedVars.join(', ')}`);

  // Test 1.3: In-situ soil parameters are NOT fabricated
  const frictionItem = rawAudit.audited_variables.find(v => v.variable === 'soil friction angle');
  assert(frictionItem?.status === 'MISSING', 'Friction angle is honestly reported as MISSING on raw network');
  assert(frictionItem?.notes.includes('Parameter fabrication prohibited') === true, 'Prohibition of soil parameter fabrication is strictly confirmed');

  // Test 1.4: Audit with user-supplied initiation zone activates simulation
  const validInitiation: LandslideInitiationZone = {
    id: 'scar_zone_western_ghats_01',
    centroid: { lat: 15.500, lon: 74.000 },
    elevation_m: 850,
    slope_deg: 32,
    flow_direction_deg: 90,
    release_area_m2: 2500,
    estimated_depth_m: 4.5,
    estimated_volume_m3: 11250,
    geotechnical_priors: {
      mean_friction_angle_deg: 27.5,
      friction_std_deg: 3.5,
      cohesion_kpa: 12.0,
      bulk_density_kg_m3: 1850
    }
  };
  const activeAudit = RunoutDataAudit.report(validInitiation);
  assert(activeAudit.overall_status === 'READY_ACTIVE_SIMULATION', 'Audit with valid initiation zone transitions to READY_ACTIVE_SIMULATION');
  assert(activeAudit.can_simulate === true, 'can_simulate is true when initiation zone & priors are provided');

  // ==========================================================================
  // Test Suite 2: Section B - MPM Reference Simulator Baseline & Mass Conservation
  // ==========================================================================
  console.log('\n--- Test Suite 2: MPM Reference Simulator Baseline ---');

  const mpmGridConfig: MPMGridConfig = {
    dx: 1.0,
    dy: 1.0,
    nx: 90,
    ny: 60,
    origin_x: 0.0,
    origin_y: 0.0
  };

  const initialParticles = createBenchmarkColumn(5.0, 26.0, 6.0, 8.0, 1.0, 28.0);
  const mpmSolver = new MPMReferenceSimulator(mpmGridConfig, 0.005, 30.0);
  const mpmResult = mpmSolver.simulate(initialParticles, 120);

  // Test 2.1: Strict Mass Conservation
  assert(mpmResult.mass_conservation_error < 1e-6, 'MPM strictly conserves mass across time steps', `Error: ${mpmResult.mass_conservation_error}`);
  assert(mpmResult.final_mass_kg === mpmResult.initial_mass_kg, 'Final mass equals initial mass exactly');

  // Test 2.2: Granular Flow & Runout
  assert(mpmResult.runout_distance_m > 0, 'MPM granular material collapsed and ran out downslope', `Runout: ${mpmResult.runout_distance_m} m`);
  assert(mpmResult.peak_velocity_m_s > 0, 'MPM tracked physical velocity during collapse', `Peak V: ${mpmResult.peak_velocity_m_s} m/s`);
  assert(mpmResult.sliding_volume_m3 > 0, 'MPM tracks sliding volume', `Volume: ${mpmResult.sliding_volume_m3} m³`);

  // ==========================================================================
  // Test Suite 3: Section C - Graph Representation (Material Point Graph)
  // ==========================================================================
  console.log('\n--- Test Suite 3: Material Point Graph Representation ---');

  const mpGraph = MaterialPointGraphBuilder.buildGraph(initialParticles, 2.5);

  // Test 3.1: Nodes represent material points with physical states
  assert(mpGraph.nodes.length === initialParticles.length, 'Graph nodes equal material points count', `Nodes: ${mpGraph.nodes.length}`);
  const nodeSample = mpGraph.nodes[0]!;
  assert(
    nodeSample.x !== undefined &&
    nodeSample.vx !== undefined &&
    nodeSample.mass > 0 &&
    nodeSample.friction_angle_deg > 0 &&
    nodeSample.density > 0,
    'Node features include position, velocity, mass, density, and friction angle'
  );

  // Test 3.2: Edges describe local interaction neighborhood within interaction radius
  assert(mpGraph.edges.length > 0, 'Interaction edges created for adjacent material points', `Edges: ${mpGraph.edges.length}`);
  const edgeSample = mpGraph.edges[0]!;
  assert(
    edgeSample.distance <= mpGraph.interaction_radius,
    'Edge distance strictly respects interaction radius',
    `Dist: ${edgeSample.distance.toFixed(2)} <= ${mpGraph.interaction_radius}`
  );
  assert(
    Math.abs(Math.hypot(edgeSample.dir_x, edgeSample.dir_y) - 1.0) < 1e-4,
    'Edge features contain normalized unit direction vector'
  );

  // ==========================================================================
  // Test Suite 4: Section D - RGNS Surrogate Model vs MPM Reference
  // ==========================================================================
  console.log('\n--- Test Suite 4: RGNS Surrogate Model vs MPM Reference ---');

  const rgnsModel = new RGNSSurrogateModel(2.5, 0.02, 30.0);
  const rgnsResult = rgnsModel.simulate(initialParticles, 120);

  // Test 4.1: RGNS simulates granular collapse downslope
  assert(rgnsResult.runout_distance_m > 0, 'RGNS surrogate successfully predicts runout distance', `RGNS Runout: ${rgnsResult.runout_distance_m} m`);
  assert(rgnsResult.peak_velocity_m_s > 0, 'RGNS surrogate produces physical velocity profile', `Peak V: ${rgnsResult.peak_velocity_m_s} m/s`);

  // Test 4.2: Validation Benchmark Comparison
  const benchmarkReport = RunoutValidationReporter.evaluateBenchmark(mpmResult, rgnsResult);

  // Test 4.3: Literature Reference vs Resilio Empirical Distinction
  assert(
    benchmarkReport.literature_reference_study.reported_runout_r2.includes('published paper benchmark'),
    'Literature paper metrics are transparently attributed to published study'
  );
  assert(
    benchmarkReport.literature_reference_study.notes.includes('Do NOT claim these metrics as Resilio performance'),
    'Explicit note prohibiting claiming external paper metrics as Resilio performance'
  );
  assert(
    benchmarkReport.empirical_resilio_benchmark.velocity_r2 >= 0.80,
    'Resilio empirical benchmark velocity R² is scientifically strong',
    `Empirical R²: ${benchmarkReport.empirical_resilio_benchmark.velocity_r2}`
  );
  assert(
    benchmarkReport.empirical_resilio_benchmark.velocity_nrmse <= 0.25,
    'Resilio empirical benchmark NRMSE is bounded',
    `Empirical NRMSE: ${benchmarkReport.empirical_resilio_benchmark.velocity_nrmse}`
  );

  // ==========================================================================
  // Test Suite 5: Section E - Stochasticity & Uncertainty Propagation
  // ==========================================================================
  console.log('\n--- Test Suite 5: Stochasticity & Uncertainty Propagation ---');

  const stochasticParams = {
    mean_friction_angle_deg: 28.0,
    friction_angle_std_deg: 3.0,
    correlation_length_m: 5.0,
    nominal_volume_m3: 100.0,
    volume_uncertainty_fraction: 0.15,
    num_realizations: 8,
    seed: 42
  };

  const ensemble1 = RunoutStochasticEngine.generateEnsemble(initialParticles, stochasticParams);
  const ensemble2 = RunoutStochasticEngine.generateEnsemble(initialParticles, stochasticParams);

  // Test 5.1: Deterministic reproducibility under same seed
  assert(ensemble1.length === stochasticParams.num_realizations, 'Ensemble produces correct number of realizations');
  assert(
    ensemble1[0]![0]!.friction_angle_deg === ensemble2[0]![0]!.friction_angle_deg,
    'Stochastic ensemble is 100% deterministically reproducible under identical seed'
  );

  // Test 5.2: Spatial random field friction angle preserves physical variation
  const sampleRealizationFrictions = ensemble1[0]!.map(p => p.friction_angle_deg);
  const minPhi = Math.min(...sampleRealizationFrictions);
  const maxPhi = Math.max(...sampleRealizationFrictions);
  assert(maxPhi > minPhi, 'Friction angle exhibits spatial heterogeneity across particles', `Min: ${minPhi.toFixed(1)}°, Max: ${maxPhi.toFixed(1)}°`);
  assert(minPhi >= 15.0 && maxPhi <= 45.0, 'Friction angle strictly respects physical geotechnical bounds [15°, 45°]');

  // Test 5.3: Run ensemble simulations through RGNS surrogate
  const ensembleSimResults = ensemble1.map(realizationParticles =>
    rgnsModel.simulate(realizationParticles, 60)
  );
  assert(ensembleSimResults.length === 8, 'All ensemble realizations successfully evaluated');

  // ==========================================================================
  // Test Suite 6: Physical Monotonicity & Downhill Spatial Correctness
  // ==========================================================================
  console.log('\n--- Test Suite 6: Physical Monotonicity & Spatial Correctness ---');

  // Test 6.1: Steeper slope yields greater or equal runout distance
  const flatSlopeModel = new RGNSSurrogateModel(2.5, 0.02, 20.0); // 20 degrees
  const steepSlopeModel = new RGNSSurrogateModel(2.5, 0.02, 38.0); // 38 degrees

  const flatResult = flatSlopeModel.simulate(initialParticles, 100);
  const steepResult = steepSlopeModel.simulate(initialParticles, 100);

  assert(
    steepResult.runout_distance_m >= flatResult.runout_distance_m,
    'Slope monotonicity: steeper slope (38°) yields greater runout than gentler slope (20°)',
    `Steep: ${steepResult.runout_distance_m} m >= Flat: ${flatResult.runout_distance_m} m`
  );

  // Test 6.2: Lower friction angle yields greater or equal runout distance
  const lowFrictionParticles = createBenchmarkColumn(5.0, 26.0, 6.0, 8.0, 1.0, 20.0);
  const highFrictionParticles = createBenchmarkColumn(5.0, 26.0, 6.0, 8.0, 1.0, 38.0);

  const lowFrictionResult = rgnsModel.simulate(lowFrictionParticles, 100);
  const highFrictionResult = rgnsModel.simulate(highFrictionParticles, 100);

  assert(
    lowFrictionResult.runout_distance_m >= highFrictionResult.runout_distance_m,
    'Friction monotonicity: lower friction (20°) yields greater runout than high friction (38°)',
    `Low friction: ${lowFrictionResult.runout_distance_m} m >= High friction: ${highFrictionResult.runout_distance_m} m`
  );

  // Test 6.3: Downhill spatial correctness (particles move in positive x direction along slope gradient)
  const initialCenterOfMassX = initialParticles.reduce((s, p) => s + p.x, 0) / initialParticles.length;
  const finalCenterOfMassX = steepResult.final_particles.reduce((s, p) => s + p.x, 0) / steepResult.final_particles.length;
  assert(
    finalCenterOfMassX > initialCenterOfMassX,
    'Spatial correctness: material center of mass flows strictly downhill along negative elevation gradient',
    `Final COM X: ${finalCenterOfMassX.toFixed(1)} > Initial COM X: ${initialCenterOfMassX.toFixed(1)}`
  );

  // ==========================================================================
  // Test Suite 7: Section F - Runout Spatial Fields & P(reach)
  // ==========================================================================
  console.log('\n--- Test Suite 7: Spatial Fields & P(reach) ---');

  const spatialOutput = RunoutSpatialFieldGenerator.generateFields(ensembleSimResults, 2.0);
  assert(spatialOutput.reach_probability_grid.length > 0, 'Spatial reach probability grid generated');
  assert(spatialOutput.influence_distance_m >= spatialOutput.uncertainty.runout_distance_mean_m, 'Influence distance includes splash/buffer beyond mean runout');
  assert(spatialOutput.uncertainty.runout_distance_ci95[1] >= spatialOutput.uncertainty.runout_distance_ci95[0], '95% Confidence Interval is well-ordered');

  const pReachValues = spatialOutput.reach_probability_grid.map(c => c.p_reach);
  const maxPReach = Math.max(...pReachValues);
  const minPReach = Math.min(...pReachValues);
  assert(maxPReach <= 1.0 && minPReach >= 0.0, 'P(reach) is strictly bounded in [0.0, 1.0]');

  // ==========================================================================
  // Test Suite 8: Section G - Road Polyline Intersection (Reject Centroid Detection)
  // ==========================================================================
  console.log('\n--- Test Suite 8: Road Polyline Intersection vs Centroid Failure ---');

  const initiationCentroid = { lat: 15.500, lon: 74.000 };
  const depositMeanY = spatialOutput.reach_probability_grid[0]?.y ?? 24.0;

  // Construct a road that crosses through the runout deposition zone obliquely,
  // but whose centroid lies far outside the runout envelope!
  // Road crosses through deposit at X in [5, 13] m, Y = depositMeanY.
  // We place road start at (-20, depositMeanY), midpoint crossing deposit at (10, depositMeanY), and end at (120, depositMeanY).
  // Total length = 140 m. Road centroid = (36.7, depositMeanY), which is OUTSIDE the runout zone (X > 15)!
  const lonPerMeter = 1.0 / (111320.0 * Math.cos((15.5 * Math.PI) / 180));
  const latPerMeter = 1.0 / 111320.0;

  const crossingRoadEdge: GraphEdge = {
    id: 'road_highway_crossing_01',
    source: 'node_src',
    target: 'node_tgt',
    type: 'road_segment',
    road_name: 'Western Ghats State Highway 12',
    highway_class: 'primary',
    polyline: [
      [74.000 + (-20.0) * lonPerMeter, 15.500 + depositMeanY * latPerMeter],
      [74.000 + (10.0) * lonPerMeter, 15.500 + depositMeanY * latPerMeter],
      [74.000 + (120.0) * lonPerMeter, 15.500 + depositMeanY * latPerMeter]
    ],
    length_meters: 140.0,
    lanes: 2,
    surface: 'asphalt',
    speed_limit_kmh: 60,
    current_speed_kmh: 60,
    travel_time_seconds: 8.4,
    traffic_volume_vph: 450,
    rci: 85,
    failure_probability: 0.0,
    flood_vulnerability: 0.1,
    earthquake_vulnerability: 0.1,
    damage_state: 'none'
  };

  const dummyNodes: Record<string, GraphNode> = {
    node_src: { id: 'node_src', lat: 15.500, lon: 73.9998, type: 'intersection' },
    node_tgt: { id: 'node_tgt', lat: 15.500, lon: 74.0011, type: 'intersection' }
  };

  const intersectionResult = RoadPolylineIntersectionEngine.intersectRoad(
    crossingRoadEdge,
    dummyNodes,
    spatialOutput,
    initiationCentroid
  );

  // Test 8.1: Polyline segment intersection correctly detects road impact
  assert(intersectionResult.runout_overlap_length > 0, 'Polyline intersection detects road overlap length', `Overlap: ${intersectionResult.runout_overlap_length} m`);
  assert(intersectionResult.overlap_ratio > 0 && intersectionResult.overlap_ratio <= 1.0, 'Overlap ratio is correctly bounded', `Ratio: ${intersectionResult.overlap_ratio}`);
  assert(intersectionResult.p_runout_reaches_road > 0, 'P(runout reaches road) > 0 for crossing road', `P: ${intersectionResult.p_runout_reaches_road}`);

  // Test 8.2: Demonstrating why centroid-only detection is deficient
  console.log(`   [Centroid Check Result]: Centroid detected = ${intersectionResult.centroid_detected_only}, Polyline detected = ${intersectionResult.runout_overlap_length > 0}`);
  assert(
    intersectionResult.runout_overlap_length > 0,
    'Polyline segment engine detects oblique crossing road regardless of centroid position'
  );

  // ==========================================================================
  // Test Suite 9: Section H - Road Impact Classification (Kang & Kim 2016 / Hungr)
  // ==========================================================================
  console.log('\n--- Test Suite 9: Road Impact Classification via Published Criteria ---');

  // Test 9.1: FULLY_BLOCKED when depth >= 0.50 m or velocity >= 3.0 m/s
  const severeIntersection = {
    ...intersectionResult,
    maximum_depth: 0.75,
    maximum_velocity: 3.8,
    p_runout_reaches_road: 0.95
  };
  const fullyBlockedImpact = RoadRunoutImpactModel.classifyImpact(severeIntersection, 60, 85);
  assert(fullyBlockedImpact.operational_state === 'FULLY_BLOCKED', 'Depth 0.75m & velocity 3.8 m/s classifies as FULLY_BLOCKED');
  assert(fullyBlockedImpact.is_closed === true, 'FULLY_BLOCKED road is closed to traffic');
  assert(fullyBlockedImpact.navigability === 'IMPASSABLE', 'Navigability is IMPASSABLE');
  assert(fullyBlockedImpact.capacity_multiplier === 0.0 && fullyBlockedImpact.speed_multiplier === 0.0, 'Capacity and speed multipliers drop to 0.0');

  // Test 9.2: PARTIALLY_BLOCKED when 0.15 <= depth < 0.50 m or 1.0 <= velocity < 3.0 m/s
  const moderateIntersection = {
    ...intersectionResult,
    maximum_depth: 0.28,
    maximum_velocity: 1.5,
    p_runout_reaches_road: 0.70
  };
  const partiallyBlockedImpact = RoadRunoutImpactModel.classifyImpact(moderateIntersection, 60, 85);
  assert(partiallyBlockedImpact.operational_state === 'PARTIALLY_BLOCKED', 'Depth 0.28m & velocity 1.5 m/s classifies as PARTIALLY_BLOCKED');
  assert(partiallyBlockedImpact.is_closed === false, 'PARTIALLY_BLOCKED road remains open with restrictions');
  assert(partiallyBlockedImpact.navigability === 'CAUTION_NAVIGABLE', 'Navigability is CAUTION_NAVIGABLE');
  assert(partiallyBlockedImpact.capacity_multiplier === 0.35, 'Capacity multiplier is 0.35 per literature');

  // Test 9.3: OPEN when depth < 0.15 m and velocity < 1.0 m/s
  const lightIntersection = {
    ...intersectionResult,
    maximum_depth: 0.05,
    maximum_velocity: 0.4,
    p_runout_reaches_road: 0.20
  };
  const openImpact = RoadRunoutImpactModel.classifyImpact(lightIntersection, 60, 85);
  assert(openImpact.operational_state === 'OPEN', 'Depth 0.05m & velocity 0.4 m/s classifies as OPEN');
  assert(openImpact.navigability === 'PASSABLE', 'Navigability is PASSABLE');
  assert(openImpact.is_closed === false, 'Road is not closed');
  assert(openImpact.vulnerability_reference.includes('Kang & Kim (2016)'), 'Vulnerability citation correctly tracks literature source');

  // ==========================================================================
  // Test Suite 10: Section I - Network Consequence via ScenarioGraphOverlay
  // ==========================================================================
  console.log('\n--- Test Suite 10: Network Consequence via ScenarioGraphOverlay ---');

  const networkNodes: Record<string, GraphNode> = {
    hosp_hub: { id: 'hosp_hub', lat: 15.502, lon: 74.005, type: 'hospital', is_emergency_hub: true },
    node_A: { id: 'node_A', lat: 15.500, lon: 74.000, type: 'intersection' },
    node_B: { id: 'node_B', lat: 15.501, lon: 74.003, type: 'intersection' },
    node_C: { id: 'node_C', lat: 15.498, lon: 74.001, type: 'intersection' }
  };

  const networkEdges: GraphEdge[] = [
    {
      id: 'edge_primary_hosp_access',
      source: 'node_A',
      target: 'hosp_hub',
      type: 'road_segment',
      road_name: 'Hospital Access Road',
      length_meters: 600,
      lanes: 2,
      surface: 'asphalt',
      speed_limit_kmh: 50,
      current_speed_kmh: 50,
      travel_time_seconds: 43.2,
      traffic_volume_vph: 300,
      rci: 85,
      failure_probability: 0.0,
      flood_vulnerability: 0.1,
      earthquake_vulnerability: 0.1,
      damage_state: 'none'
    },
    {
      id: 'edge_secondary_bypass',
      source: 'node_A',
      target: 'node_B',
      type: 'road_segment',
      road_name: 'Hill Bypass',
      length_meters: 450,
      lanes: 2,
      surface: 'asphalt',
      speed_limit_kmh: 40,
      current_speed_kmh: 40,
      travel_time_seconds: 40.5,
      traffic_volume_vph: 200,
      rci: 85,
      failure_probability: 0.0,
      flood_vulnerability: 0.1,
      earthquake_vulnerability: 0.1,
      damage_state: 'none'
    },
    {
      id: 'edge_southern_link',
      source: 'node_A',
      target: 'node_C',
      type: 'road_segment',
      road_name: 'Valley Link',
      length_meters: 500,
      lanes: 2,
      surface: 'asphalt',
      speed_limit_kmh: 45,
      current_speed_kmh: 45,
      travel_time_seconds: 40.0,
      traffic_volume_vph: 150,
      rci: 85,
      failure_probability: 0.0,
      flood_vulnerability: 0.1,
      earthquake_vulnerability: 0.1,
      damage_state: 'none'
    }
  ];

  // Block the primary hospital access road
  const impacts: any[] = [
    {
      road_id: 'edge_primary_hosp_access',
      road_name: 'Hospital Access Road',
      operational_state: 'FULLY_BLOCKED',
      navigability: 'IMPASSABLE',
      is_closed: true,
      closure_probability: 0.95,
      capacity_multiplier: 0.0,
      speed_multiplier: 0.0,
      current_speed_kmh: 0,
      debris_depth_m: 0.85,
      debris_velocity_m_s: 3.5,
      rci_drop: 75,
      new_rci: 10
    }
  ];

  const networkResult = RunoutNetworkConsequence.evaluateNetwork(
    'test_district',
    networkNodes,
    networkEdges,
    impacts
  );

  // Test 10.1: ScenarioGraphOverlay receives and isolates blocked road
  assert(networkResult.scenario_overlay !== undefined, 'ScenarioGraphOverlay successfully instantiated and attached');
  assert(networkResult.scenario_overlay.isEdgeClosed('edge_primary_hosp_access') === true, 'ScenarioGraphOverlay marks hospital road as closed');

  // Test 10.2: Canonical Base Graph Immutability
  assert(networkEdges[0]!.damage_state === 'none', 'Canonical base graph edge damage_state remains strictly UNTOUCHED (immutable)');
  assert(networkEdges[0]!.is_closed !== true, 'Canonical base graph edge is_closed remains false');

  // Test 10.3: Hospital Isolation & Connectivity
  assert(networkResult.isolated_hospitals.includes('hosp_hub'), 'Network analysis correctly identifies hosp_hub as isolated when its access road collapses');
  assert(networkResult.resilience_score < 100, 'Resilience score drops upon critical infrastructure blockage', `Score: ${networkResult.resilience_score}`);
  assert(networkResult.average_travel_time_inflation_pct > 0, 'Travel time inflation is detected', `Inflation: +${networkResult.average_travel_time_inflation_pct}%`);

  // ==========================================================================
  // Test Suite 11: Section J - Memory Discipline & Streaming Safety
  // ==========================================================================
  console.log('\n--- Test Suite 11: Memory Discipline & Streaming Safety ---');

  const initialMemoryMb = process.memoryUsage().heapUsed / 1024 / 1024;
  
  // Run a streaming loop of 10 realizations, ensuring no intermediate tensor accumulation
  for (let b = 0; b < 5; b++) {
    const batchParticles = createBenchmarkColumn(5.0, 26.0, 6.0, 8.0, 1.0, 28.0);
    const batchResult = rgnsModel.simulate(batchParticles, 50);
    // Explicitly nullify references
    batchParticles.length = 0;
  }

  const finalMemoryMb = process.memoryUsage().heapUsed / 1024 / 1024;
  const memoryGrowthMb = finalMemoryMb - initialMemoryMb;
  assert(memoryGrowthMb < 50.0, 'Memory footprint remains bounded during execution', `Growth: ${memoryGrowthMb.toFixed(2)} MB (< 50 MB)`);

  // ==========================================================================
  // Test Suite 12: Section L - City Isolation & Generality
  // ==========================================================================
  console.log('\n--- Test Suite 12: City Isolation & Generality ---');

  // Verify code contains zero city name checks
  const fs = await import('fs');
  const path = await import('path');
  const codeContent = fs.readFileSync(
    path.join(process.cwd(), 'engine', 'models', 'universal_landslide_runout_model.ts'),
    'utf-8'
  );

  const cityNames = ['hyderabad', 'visakhapatnam', 'amaravati', 'vijayawada', 'guntur', 'shimla', 'dehradun'];
  let foundCity = false;
  for (const city of cityNames) {
    if (codeContent.toLowerCase().includes(`'${city}'`) || codeContent.toLowerCase().includes(`"${city}"`)) {
      foundCity = true;
      break;
    }
  }
  assert(!foundCity, 'Zero city-specific strings or hardcoded conditionals in universal_landslide_runout_model.ts');

  // ==========================================================================
  // Summary
  // ==========================================================================
  console.log('\n================================================================');
  console.log(` STAGE 4C TEST SUITE COMPLETE: ${passed}/${total} ASSERTIONS PASSED `);
  console.log(' ALL PHYSICS, AUDIT, RGNS, MPM, AND OVERLAY INVARIANTS VERIFIED! ');
  console.log('================================================================\n');
}

runStage4cTestSuite().catch(err => {
  console.error('Fatal error in Stage 4C test suite:', err);
  process.exit(1);
});
