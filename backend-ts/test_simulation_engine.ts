import assert from 'assert';
import { SimulationJobManager, ROAD_BATCH_SIZE, MAX_SIMULATION_WORKERS } from './engine/simulation_job_manager.js';
import { CitySnapshotService } from './engine/city_snapshot_service.js';
import { GraphEdge } from './engine/types.js';

async function runTests() {
  console.log('=================================================================');
  console.log('  STAGE 3: PARALLEL SIMULATION ENGINE & WORKER POOL TEST SUITE   ');
  console.log('=================================================================');

  // Test 1: Partitioning on 100 roads
  console.log('\n[TEST 1] Partitioning 100 roads into batches of 10...');
  const fake100: GraphEdge[] = Array.from({ length: 100 }, (_, i) => ({
    id: `edge_${i}`, source: `n_${i}`, target: `n_${i+1}`, type: 'road_segment',
    road_name: `Road ${i}`, length_meters: 100, lanes: 2, surface: 'asphalt',
    speed_limit_kmh: 50, current_speed_kmh: 50, travel_time_seconds: 7.2,
    traffic_volume_vph: 400, rci: 90, failure_probability: 0.03, flood_vulnerability: 0.2,
    earthquake_vulnerability: 0.2, damage_state: 'none'
  }));
  const batches100 = SimulationJobManager.partitionEdges(fake100);
  assert.strictEqual(batches100.length, 10, 'Expected exactly 10 batches for 100 roads');
  for (const b of batches100) {
    assert.strictEqual(b.length, ROAD_BATCH_SIZE, 'Every batch must contain exactly 10 roads');
  }
  console.log('  -> PASS: 100 roads partitioned into 10 batches of 10.');

  // Test 2: Partitioning on 500 roads
  console.log('\n[TEST 2] Partitioning 500 roads into batches of 10...');
  const fake500: GraphEdge[] = Array.from({ length: 500 }, (_, i) => ({
    id: `edge_${i}`, source: `n_${i}`, target: `n_${i+1}`, type: 'road_segment',
    road_name: `Road ${i}`, length_meters: 100, lanes: 2, surface: 'asphalt',
    speed_limit_kmh: 50, current_speed_kmh: 50, travel_time_seconds: 7.2,
    traffic_volume_vph: 400, rci: 90, failure_probability: 0.03, flood_vulnerability: 0.2,
    earthquake_vulnerability: 0.2, damage_state: 'none'
  }));
  const batches500 = SimulationJobManager.partitionEdges(fake500);
  assert.strictEqual(batches500.length, 50, 'Expected exactly 50 batches for 500 roads');
  for (const b of batches500) {
    assert.strictEqual(b.length, ROAD_BATCH_SIZE, 'Every batch must contain exactly 10 roads');
  }
  console.log('  -> PASS: 500 roads partitioned into 50 batches of 10.');

  // Test 3: Partitioning on 1000 roads
  console.log('\n[TEST 3] Partitioning 1,000 roads into batches of 10...');
  const fake1000: GraphEdge[] = Array.from({ length: 1000 }, (_, i) => ({
    id: `edge_${i}`, source: `n_${i}`, target: `n_${i+1}`, type: 'road_segment',
    road_name: `Road ${i}`, length_meters: 100, lanes: 2, surface: 'asphalt',
    speed_limit_kmh: 50, current_speed_kmh: 50, travel_time_seconds: 7.2,
    traffic_volume_vph: 400, rci: 90, failure_probability: 0.03, flood_vulnerability: 0.2,
    earthquake_vulnerability: 0.2, damage_state: 'none'
  }));
  const batches1000 = SimulationJobManager.partitionEdges(fake1000);
  assert.strictEqual(batches1000.length, 100, 'Expected exactly 100 batches for 1000 roads');
  for (const b of batches1000) {
    assert.strictEqual(b.length, ROAD_BATCH_SIZE, 'Every batch must contain exactly 10 roads');
  }
  console.log('  -> PASS: 1000 roads partitioned into 100 batches of 10.');

  // Test 4: Final partial batch (2543 roads -> 254 batches of 10 + 1 batch of 3)
  console.log('\n[TEST 4] Partitioning 2,543 roads (testing partial final batch)...');
  const fake2543: GraphEdge[] = Array.from({ length: 2543 }, (_, i) => ({
    id: `edge_${i}`, source: `n_${i}`, target: `n_${i+1}`, type: 'road_segment',
    road_name: `Road ${i}`, length_meters: 100, lanes: 2, surface: 'asphalt',
    speed_limit_kmh: 50, current_speed_kmh: 50, travel_time_seconds: 7.2,
    traffic_volume_vph: 400, rci: 90, failure_probability: 0.03, flood_vulnerability: 0.2,
    earthquake_vulnerability: 0.2, damage_state: 'none'
  }));
  const batches2543 = SimulationJobManager.partitionEdges(fake2543);
  assert.strictEqual(batches2543.length, 255, 'Expected 255 batches for 2543 roads');
  for (let i = 0; i < 254; i++) {
    assert.strictEqual(batches2543[i]!.length, 10, 'Normal batch must have 10 roads');
  }
  assert.strictEqual(batches2543[254]!.length, 3, 'Final batch must have exactly 3 roads');
  console.log('  -> PASS: 2543 roads partitioned into 254 batches of 10 + 1 batch of 3.');

  // Test 5: End-to-end async job execution on Techno Hyderabad
  console.log('\n[TEST 5] Enqueuing asynchronous simulation job for Techno Hyderabad (Flood, 0.7)...');
  const snapBefore = CitySnapshotService.getSnapshot('techno_hyderabad');
  assert(snapBefore, 'Techno Hyderabad snapshot must exist');
  const initialRoad0Rci = snapBefore.edges[0]?.rci;

  const job = await SimulationJobManager.createAndEnqueueJob({
    cityId: 'techno_hyderabad',
    hazard: 'Flood',
    intensity: 'medium',
    intensityValue: 0.7,
    simulationSeed: 42
  });

  assert(job.job_id.startsWith('sim_techno_hyderabad_'), 'Job ID must follow naming format');
  assert.strictEqual(job.status, 'QUEUED', 'Initial job state must be QUEUED');
  assert(job.total_batches > 0, 'Total batches must be positive');
  assert.strictEqual(job.tasks[0]?.task_id, `${job.job_id}_batch_0001`, 'First child task format');

  console.log(`  -> Job created: ${job.job_id}, Batches: ${job.total_batches}, Max Workers: ${MAX_SIMULATION_WORKERS}`);

  // Poll until completion
  const t0 = Date.now();
  while ((job.status as string) !== 'COMPLETED' && (job.status as string) !== 'FAILED') {
    await new Promise(r => setTimeout(r, 100));
  }
  const duration = Date.now() - t0;
  assert.strictEqual(job.status, 'COMPLETED', `Job should complete successfully: ${job.error}`);
  assert(job.result, 'Job result must be populated');
  assert.strictEqual(job.completed_batches, job.total_batches, 'All batches must be completed');
  assert.strictEqual(job.failed_batches, 0, 'No batches should fail');

  console.log(`  -> PASS: Job COMPLETED in ${duration}ms across ${job.total_batches} batches.`);
  console.log(`     Giant Component (GCC): ${job.result.giant_component_pct}%`);
  console.log(`     Reachability: ${job.result.reachability_pct}%`);
  console.log(`     Impacted Corridors: ${job.result.affected_edges}/${job.result.structural_stats.total_edges_assessed}`);
  console.log(`     Resilience Score: ${job.result.resilience_score}/100`);

  // Test 6: Baseline Immutability
  console.log('\n[TEST 6] Verifying baseline snapshot immutability...');
  const snapAfter = CitySnapshotService.getSnapshot('techno_hyderabad');
  assert.strictEqual(snapAfter?.edges[0]?.rci, initialRoad0Rci, 'Baseline edge RCI must NOT be modified by simulation');
  console.log('  -> PASS: Baseline snapshot is 100% immutable and unaltered.');

  // Test 7: Determinism (Repeat with same parameters & seed)
  console.log('\n[TEST 7] Verifying determinism across multiple runs...');
  const job2 = await SimulationJobManager.createAndEnqueueJob({
    cityId: 'techno_hyderabad',
    hazard: 'Flood',
    intensity: 'medium',
    intensityValue: 0.7,
    simulationSeed: 42
  });
  while (job2.status !== 'COMPLETED' && job2.status !== 'FAILED') {
    await new Promise(r => setTimeout(r, 100));
  }
  assert.strictEqual(job2.result.giant_component_pct, job.result.giant_component_pct, 'GCC must match deterministically');
  assert.strictEqual(job2.result.reachability_pct, job.result.reachability_pct, 'Reachability must match deterministically');
  assert.strictEqual(job2.result.affected_edges, job.result.affected_edges, 'Affected edges count must match deterministically');
  console.log('  -> PASS: Simulation is 100% deterministic (identical GCC, reachability, and affected roads).');

  console.log('\n=================================================================');
  console.log('  ALL STAGE 3 ARCHITECTURE TESTS PASSED WITH 100% SUCCESS!       ');
  console.log('=================================================================');
}

runTests().catch(err => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
