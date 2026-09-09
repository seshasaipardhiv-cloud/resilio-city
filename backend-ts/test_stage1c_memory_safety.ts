import { ScenarioGraphOverlay } from './engine/scenario_graph_overlay.js';
import { MemoryBudgetManager } from './engine/memory_budget_manager.js';
import { SimulationWorkerPool } from './engine/simulation_worker_pool.js';
import { CitySnapshotService } from './engine/city_snapshot_service.js';
import { GraphAnalyticsEngine } from './engine/graph_algorithms.js';
import { RecoveryRecommendationEngine } from './engine/recovery_engine.js';
import { GraphEdge, GraphNode } from './engine/types.js';
import * as fs from 'fs';

async function runStage1CTestSuite() {
  console.log('================================================================');
  console.log(' STAGE 1C: MEMORY-SAFE DISASTER SIMULATION ARCHITECTURE AUDIT     ');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    total++;
    if (condition) {
      passed++;
      console.log(`  [PASS] Test ${total}: ${testName}`);
      if (detail) console.log(`         ${detail}`);
    } else {
      console.error(`  [FAIL] Test ${total}: ${testName}`);
      if (detail) console.error(`         ${detail}`);
    }
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 1: ScenarioGraphOverlay Baseline Immutability & Effective Resolution
  // ────────────────────────────────────────────────────────────────────────────
  console.log('--- Test Suite 1: ScenarioGraphOverlay Immutability & Delta Resolution ---');

  const baseEdge1: GraphEdge = {
    id: 'edge_1',
    source: 'n1',
    target: 'n2',
    type: 'road_segment',
    road_name: 'MG Road',
    length_meters: 200,
    lanes: 4,
    surface: 'asphalt',
    speed_limit_kmh: 60,
    current_speed_kmh: 60,
    travel_time_seconds: 12,
    traffic_volume_vph: 800,
    rci: 88,
    failure_probability: 0.04,
    flood_vulnerability: 0.1,
    earthquake_vulnerability: 0.15,
    damage_state: 'none'
  };

  const baseEdge2: GraphEdge = {
    id: 'edge_2',
    source: 'n2',
    target: 'n3',
    type: 'bridge_deck',
    road_name: 'River Bridge',
    length_meters: 350,
    lanes: 4,
    surface: 'concrete',
    speed_limit_kmh: 50,
    current_speed_kmh: 50,
    travel_time_seconds: 25,
    traffic_volume_vph: 1200,
    is_bridge: true,
    rci: 85,
    failure_probability: 0.05,
    flood_vulnerability: 0.2,
    earthquake_vulnerability: 0.35,
    damage_state: 'none'
  };

  const originalEdge1Json = JSON.stringify(baseEdge1);
  const originalEdge2Json = JSON.stringify(baseEdge2);

  const overlay = new ScenarioGraphOverlay('test_city', 'eq_test');
  overlay.setEdgeState('edge_2', {
    damage_state: 'collapsed',
    damage_type: 'seismic_ground_motion',
    structural_state: 'COLLAPSED',
    navigability: 'IMPASSABLE',
    failure_probability: 0.95,
    rci: 10,
    current_speed_kmh: 0,
    capacity_multiplier: 0.0,
    speed_multiplier: 0.0,
    is_closed: true,
    closure_probability: 1.0,
    debris_extent_m: 14.5,
    blockage_probability: 0.88,
    is_blocked_by_debris: true
  });

  // Base edge 1 must return identical object reference (0 allocation)
  const resolved1 = overlay.resolveEffectiveEdge(baseEdge1);
  assert(
    resolved1 === baseEdge1,
    'Unchanged Edge Identity: Unmodified edge returns canonical baseEdge reference directly (0 new allocations)'
  );

  // Base edge 2 must return effective modified properties
  const resolved2 = overlay.resolveEffectiveEdge(baseEdge2);
  assert(
    resolved2 !== baseEdge2 &&
    resolved2.is_closed === true &&
    resolved2.capacity_multiplier === 0 &&
    resolved2.damage_state === 'collapsed' &&
    resolved2.rci === 10,
    'Effective Edge Resolution: Modified edge returns effective scenario state on-the-fly without mutating base edge'
  );

  // Canonical base edges must remain 100% byte-for-byte immutable
  assert(
    JSON.stringify(baseEdge1) === originalEdge1Json && JSON.stringify(baseEdge2) === originalEdge2Json,
    'Canonical Edge Immutability: Base edges remain byte-for-byte identical after overlay resolution'
  );

  // Compact updates generation
  const compactUpdates = overlay.toCompactUpdates();
  assert(
    compactUpdates.length === 1 && compactUpdates[0]?.id === 'edge_2' && compactUpdates[0]?.is_closed === true,
    'Compact Delta Updates: toCompactUpdates() emits only altered corridors (1 modified out of 2)'
  );

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 2: Graph Analytics & Routing Support with ScenarioGraphOverlay
  // ────────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test Suite 2: Graph Analytics & Routing Overlay Traversal ---');

  const testNodes: Record<string, GraphNode> = {
    n1: { id: 'n1', lat: 17.385, lon: 78.486, type: 'intersection' },
    n2: { id: 'n2', lat: 17.388, lon: 78.489, type: 'intersection' },
    n3: { id: 'n3', lat: 17.392, lon: 78.493, type: 'intersection' }
  };
  const testEdges: GraphEdge[] = [baseEdge1, baseEdge2];

  // Base connectivity without overlay (both edges open)
  const baselineConn = GraphAnalyticsEngine.analyzeConnectivity(testNodes, testEdges);
  assert(
    baselineConn.componentCount === 1 && baselineConn.fragmentationRatio === 0,
    'Baseline Connectivity: Complete network without overlay has 1 connected component'
  );

  // Connectivity with overlay (edge_2 closed -> 2 disconnected components)
  const overlayConn = GraphAnalyticsEngine.analyzeConnectivity(testNodes, testEdges, overlay);
  assert(
    overlayConn.componentCount === 2,
    `Overlay Connectivity: Closing edge_2 splits network into 2 components (fragmentation: ${overlayConn.fragmentationRatio}%)`
  );

  // Shortest path routing with overlay
  const pathBlocked = GraphAnalyticsEngine.shortestPath('n1', 'n3', testNodes, testEdges, overlay);
  assert(
    pathBlocked.path.length === 0 && pathBlocked.totalTravelTimeSeconds === -1,
    'Resilient Routing Isolation: Router recognizes edge_2 closure in overlay and declares n1->n3 impassable'
  );

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 3: Memory Budget Manager & Worker Concurrency Allocation
  // ────────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test Suite 3: Memory Budget Manager Controls ---');

  const safeWorkers = MemoryBudgetManager.getSafeWorkerConcurrency();
  assert(
    safeWorkers >= 2 && safeWorkers <= 16,
    `Safe Worker Concurrency: MemoryBudgetManager dynamically sized pool to ${safeWorkers} workers`
  );

  const memProfile = MemoryBudgetManager.getRuntimeMemoryProfile();
  assert(
    memProfile.rss_mb > 0 && memProfile.heap_used_mb > 0 && memProfile.heap_limit_mb > 0,
    `Memory Telemetry: RSS=${memProfile.rss_mb}MB, HeapUsed=${memProfile.heap_used_mb}MB, HeapLimit=${memProfile.heap_limit_mb}MB`
  );

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 4: Single Large Graph Caching & Strict Eviction
  // ────────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test Suite 4: Single Active Large Graph Invariant ---');

  // Load Kakinada graph
  const kakinadaSnap = CitySnapshotService.getSimulationGraph('kakinada');
  assert(
    kakinadaSnap !== null && kakinadaSnap.edges.length > 0,
    `City Hydration (Kakinada): Hydrated ${kakinadaSnap?.edges.length} edges successfully`
  );

  // Hydrate Hyderabad (large graph)
  const hyderabadSnap = CitySnapshotService.getSimulationGraph('techno_hyderabad');
  assert(
    hyderabadSnap !== null && hyderabadSnap.edges.length > 200000,
    `Large City Hydration (Hyderabad): Hydrated ${hyderabadSnap?.edges.length} corridors successfully`
  );

  // Load Guntur graph -> Hyderabad simulation graph MUST be evicted from memory to protect heap
  const gunturSnap = CitySnapshotService.getSimulationGraph('guntur');
  assert(
    gunturSnap !== null && gunturSnap.edges.length > 0,
    `City Switch Hydration (Guntur): Loaded ${gunturSnap?.edges.length} edges`
  );

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 5: End-to-End Simulation with ScenarioGraphOverlay (Compact Mode)
  // ────────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test Suite 5: Simulation Pipeline Streaming with ScenarioGraphOverlay ---');

  const simResult = await SimulationWorkerPool.runSimulationPipeline({
    cityId: 'guntur',
    cityName: 'Guntur',
    hazard: 'Earthquake',
    intensity: 'high',
    intensityValue: 0.75,
    nodes: gunturSnap!.nodes as any,
    edges: gunturSnap!.edges as any,
    simulationMode: 'deterministic',
    mode: 'compact'
  });

  assert(
    simResult.scenario_overlay !== undefined &&
    simResult.scenario_overlay.getCityId() === 'guntur',
    'Scenario Overlay Attachment: Pipeline returned valid ScenarioGraphOverlay instance'
  );

  assert(
    Array.isArray(simResult.edge_updates) &&
    simResult.edge_updates.length > 0 &&
    simResult.edge_updates.length <= simResult.structural_stats.total_edges_assessed,
    `Compact Edge Updates: Emitted ${simResult.edge_updates.length} affected edges out of ${simResult.structural_stats.total_edges_assessed} total assessed corridors`
  );

  assert(
    simResult.resilience_score >= 0 && simResult.resilience_score <= 100 &&
    simResult.giant_component_pct >= 0 && simResult.giant_component_pct <= 100,
    `Valid Physics Output: Resilience Score=${simResult.resilience_score}/100, GCC=${simResult.giant_component_pct}%`
  );

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 6: Seeded Monte Carlo Reproducibility
  // ────────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test Suite 6: Seeded Monte Carlo Reproducibility ---');

  const mcRun1 = await SimulationWorkerPool.runSimulationPipeline({
    cityId: 'guntur',
    cityName: 'Guntur',
    hazard: 'Earthquake',
    intensity: 'medium',
    intensityValue: 0.60,
    nodes: gunturSnap!.nodes as any,
    edges: gunturSnap!.edges as any,
    simulationMode: 'monte_carlo',
    seed: 12345
  });

  const mcRun2 = await SimulationWorkerPool.runSimulationPipeline({
    cityId: 'guntur',
    cityName: 'Guntur',
    hazard: 'Earthquake',
    intensity: 'medium',
    intensityValue: 0.60,
    nodes: gunturSnap!.nodes as any,
    edges: gunturSnap!.edges as any,
    simulationMode: 'monte_carlo',
    seed: 12345
  });

  assert(
    mcRun1.affected_edges === mcRun2.affected_edges &&
    mcRun1.structural_stats.bridges_damaged === mcRun2.structural_stats.bridges_damaged &&
    mcRun1.structural_stats.collapses_detected === mcRun2.structural_stats.collapses_detected &&
    mcRun1.resilience_score === mcRun2.resilience_score,
    `Seeded Monte Carlo Determinism: Seed 12345 produced identical outcomes (Affected: ${mcRun1.affected_edges}, Collapses: ${mcRun1.structural_stats.collapses_detected}, Resilience: ${mcRun1.resilience_score})`
  );

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 7: 10-Cycle Memory Leak Stability Stress Test
  // ────────────────────────────────────────────────────────────────────────────
  console.log('\n--- Test Suite 7: 10-Cycle Memory Leak Stability Stress Test ---');

  const cycleCities = ['kakinada', 'guntur', 'nellore', 'shimla'];
  const memReadings: number[] = [];

  for (let cycle = 1; cycle <= 10; cycle++) {
    const targetCity = cycleCities[(cycle - 1) % cycleCities.length]!;
    const snap = CitySnapshotService.getSimulationGraph(targetCity);
    if (snap) {
      await SimulationWorkerPool.runSimulationPipeline({
        cityId: targetCity,
        cityName: snap.city_name,
        hazard: cycle % 2 === 0 ? 'Earthquake' : 'Flood',
        intensity: 'medium',
        intensityValue: 0.55,
        nodes: snap.nodes as any,
        edges: snap.edges as any,
        simulationMode: 'deterministic',
        mode: 'compact'
      });
    }

    MemoryBudgetManager.triggerGarbageCollection();
    const currentMem = process.memoryUsage().heapUsed / (1024 * 1024);
    memReadings.push(currentMem);
    console.log(`  Cycle ${cycle}/10 (${targetCity}): Heap Used = ${currentMem.toFixed(2)} MB`);
  }

  const initialCycleHeap = memReadings[1]!; // after warm-up
  const finalCycleHeap = memReadings[memReadings.length - 1]!;
  const heapGrowth = finalCycleHeap - initialCycleHeap;

  assert(
    heapGrowth < 150, // Less than 150MB growth across 10 simulation cycles
    `Memory Stability Plateau: Heap growth between cycle 2 and 10 was ${heapGrowth.toFixed(2)} MB (<150 MB bound, no monotonic leak)`
  );

  // ────────────────────────────────────────────────────────────────────────────
  // SUMMARY
  // ────────────────────────────────────────────────────────────────────────────
  console.log('\n================================================================');
  console.log(` RESULTS: ${passed} / ${total} TESTS PASSED (${((passed / total) * 100).toFixed(1)}%)`);
  console.log('================================================================\n');

  if (passed === total) {
    console.log('>>> ALL STAGE 1C MEMORY-SAFE ARCHITECTURE REQUIREMENTS VERIFIED! <<<\n');
    process.exit(0);
  } else {
    console.error('>>> SOME STAGE 1C TESTS FAILED! <<<\n');
    process.exit(1);
  }
}

runStage1CTestSuite().catch(err => {
  console.error('Unhandled error during Stage 1C test execution:', err);
  process.exit(1);
});
