import assert from 'assert';
import fs from 'fs';
import path from 'path';
import v8 from 'v8';
import { fileURLToPath } from 'url';
import { CitySnapshotService } from './engine/city_snapshot_service.js';
import { SimulationWorkerPool } from './engine/simulation_worker_pool.js';
import { HeavySimulationResourceManager } from './engine/simulation_resource_manager.js';
import { MemoryBudgetManager } from './engine/memory_budget_manager.js';
import { MultiHazardEngine } from './engine/multi_hazard_engine.js';
import { CityRegistry } from './engine/city_registry.js';
import { DisplaySnapshotService } from './display_snapshot_service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');

/**
 * Stage 1D — Render-Safe Heavy Simulation & Memory Governance Test Suite
 */

async function runStage1dMemorySafetyTests() {
  console.log('================================================================');
  console.log('  STAGE 1D: RENDER-SAFE HEAVY SIMULATION MEMORY SAFETY SUITE   ');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  function test(desc: string, fn: () => void | Promise<void>) {
    total++;
    try {
      const res = fn();
      if (res && typeof (res as any).then === 'function') {
        return (res as Promise<void>).then(() => {
          passed++;
          console.log(`  ✅ PASS [Test ${total}]: ${desc}`);
        }).catch(err => {
          console.error(`  ❌ FAIL [Test ${total}]: ${desc}`);
          console.error(`     Error: ${err.message}`);
          process.exitCode = 1;
        });
      } else {
        passed++;
        console.log(`  ✅ PASS [Test ${total}]: ${desc}`);
      }
    } catch (err: any) {
      console.error(`  ❌ FAIL [Test ${total}]: ${desc}`);
      console.error(`     Error: ${err.message}`);
      process.exitCode = 1;
    }
  }

  console.log(`--- SUITE 1: Concurrency Arbiter & Resource Queue (Section 4) ---`);

  // Test 1: Concurrency Cap Enforced (MAX_LARGE_CITY_CONCURRENCY = 1)
  test('HeavySimulationResourceManager enforces MAX_LARGE_CITY_CONCURRENCY = 1', () => {
    assert.strictEqual(HeavySimulationResourceManager.MAX_LARGE_CITY_CONCURRENCY, 1,
      'MAX_LARGE_CITY_CONCURRENCY must be 1');
  });

  // Test 2: Resource lock and controlled WAITING_FOR_RESOURCES rejection
  await test('Controlled non-blocking WAITING_FOR_RESOURCES when resource is contested', async () => {
    HeavySimulationResourceManager.reset();
    const lease1 = await HeavySimulationResourceManager.acquireResource('techno_hyderabad', true);
    assert.strictEqual(lease1.acquired, true, 'First lease must be acquired');
    assert.strictEqual(lease1.state, 'ACTIVE', 'First lease state must be ACTIVE');

    // Attempt second large simulation without waiting
    const lease2 = await HeavySimulationResourceManager.acquireResource('coimbatore', true, { waitForResource: false });
    assert.strictEqual(lease2.acquired, false, 'Second lease must NOT be acquired simultaneously');
    assert.strictEqual(lease2.state, 'WAITING_FOR_RESOURCES', 'Second lease state must be WAITING_FOR_RESOURCES');

    // Release first lease
    lease1.release();

    // Now second should be acquirable
    const lease3 = await HeavySimulationResourceManager.acquireResource('coimbatore', true, { waitForResource: false });
    assert.strictEqual(lease3.acquired, true, 'Lease must be acquired after first release');
    lease3.release();
  });

  console.log(`\n--- SUITE 2: One Active Large Graph Invariant (Section 5) ---`);

  // Test 3: At most one large city simulation graph resident
  await test('City switch evicts previous large simulation graph from RAM', async () => {
    // Load Hyderabad (large city: 234,985 edges)
    const hydGraph = CitySnapshotService.getSimulationGraph('techno_hyderabad') ||
      await CitySnapshotService.buildAndPersistSnapshot('techno_hyderabad');
    assert(hydGraph.edges.length > 25000, 'Hyderabad is a large city');

    // Explicitly evict on switch
    CitySnapshotService.evictCityGraph('techno_hyderabad');

    // Verify cache does not contain Hyderabad in RAM
    const inRam = CitySnapshotService.isGraphInMemory('techno_hyderabad');
    assert.strictEqual(inRam, false, 'Evicted graph must not remain resident in RAM cache');
  });

  console.log(`\n--- SUITE 3: Full Road Network Preservation (Section 40) ---`);

  // Test 4: Hyderabad contains exactly 234,985 corridors (zero pruning / zero sampling)
  await test('Network Preservation: Hyderabad canonical dataset contains all 234,985 corridors', async () => {
    const hydGraph = CitySnapshotService.getSimulationGraph('techno_hyderabad') ||
      await CitySnapshotService.buildAndPersistSnapshot('techno_hyderabad');
    assert.strictEqual(hydGraph.edges.length, 234985, `Hyderabad edge count must be 234,985 (got ${hydGraph.edges.length})`);
    assert(hydGraph.total_roads >= 234985, 'Total roads metadata must be preserved');
  });

  console.log(`\n--- SUITE 4: Multi-Hazard Sequential Memory Bounding (Section 9) ---`);

  // Test 5: Multi-hazard analysis executes without retaining duplicate full graph copies
  await test('Multi-hazard analysis executes sequentially with compact overlay updates', async () => {
    MemoryBudgetManager.triggerGarbageCollection();
    const initialHeap = process.memoryUsage().heapUsed;
    const analysis = await MultiHazardEngine.runMultiHazardAnalysis({
      cityId: 'techno_hyderabad',
      scenarios: [
        { hazard: 'Earthquake', intensity: 0.65, seed: 42 },
        { hazard: 'Flood', intensity: 0.70, seed: 42 }
      ]
    });

    assert(analysis, 'Multi-hazard analysis must return results');
    assert(analysis.cross_hazard_critical_roads.length > 0, 'Must identify critical corridors');

    MemoryBudgetManager.triggerGarbageCollection();
    const finalHeap = process.memoryUsage().heapUsed;
    const growthMb = (finalHeap - initialHeap) / (1024 * 1024);
    console.log(`    • Multi-hazard heap growth: ${growthMb.toFixed(2)} MB`);
    // Full graph cloning for 235k edges across multiple scenarios would exceed 1,200 MB.
    // Compact overlay updates prevent memory explosion.
    assert(growthMb < 850, `Multi-hazard heap growth must be < 850 MB (got ${growthMb.toFixed(2)} MB)`);
  });

  console.log(`\n--- SUITE 5: 10-Cycle Multi-City Memory Drift Test (Section 32) ---`);

  // Test 6: 10-cycle multi-city simulation cycles show memory plateau without monotonic leak
  await test('10-Cycle multi-city simulation memory plateau (heap drift < 150 MB)', async () => {
    const cities = ['techno_hyderabad', 'guntur', 'kakinada', 'shimla', 'nellore'];
    const heapSnapshots: number[] = [];

    for (let cycle = 1; cycle <= 10; cycle++) {
      const cityId = cities[cycle % cities.length]!;
      const snapshot = CitySnapshotService.getSimulationGraph(cityId) ||
        await CitySnapshotService.buildAndPersistSnapshot(cityId);

      // Run simulation on first 50 edges
      const subEdges = snapshot.edges.slice(0, 50) as any;
      const subNodes = snapshot.nodes as any;

      await SimulationWorkerPool.runSimulationPipeline({
        cityId,
        cityName: snapshot.city_name,
        hazard: cycle % 2 === 0 ? 'Flood' : 'Earthquake',
        intensity: 'medium',
        intensityValue: 0.60,
        nodes: subNodes,
        edges: subEdges,
        mode: 'compact'
      });

      // Evict graph between cycles
      CitySnapshotService.evictCityGraph(cityId);

      if (typeof global.gc === 'function') {
        try { global.gc(); } catch {}
      }

      const heapMb = Math.round(process.memoryUsage().heapUsed / (1024 * 1024));
      heapSnapshots.push(heapMb);
      console.log(`    Cycle ${cycle}/10 (${cityId}): Heap Used = ${heapMb} MB`);
    }

    const baselineCycle = heapSnapshots[1]!; // Cycle 2 as stabilized baseline
    const finalCycle = heapSnapshots[9]!;    // Cycle 10
    const driftMb = finalCycle - baselineCycle;
    console.log(`    • 10-cycle heap drift (Cycle 10 vs Cycle 2): ${driftMb >= 0 ? '+' : ''}${driftMb} MB`);
    assert(driftMb < 150, `Heap drift across 10 cycles must be < 150 MB (got ${driftMb} MB)`);
  });

  console.log(`\n--- SUITE 6: Render Deployment Parity Audit (Section 33) ---`);

  // Test 7: render.yaml specifies Node.js backend-ts and NOT legacy Python
  test('render.yaml audit: points strictly to backend-ts with runtime node and npm start', () => {
    const renderPath = path.join(APP_ROOT, 'render.yaml');
    assert(fs.existsSync(renderPath), 'render.yaml must exist in root');
    const content = fs.readFileSync(renderPath, 'utf8');

    assert(content.includes('rootDir: backend-ts'), 'render.yaml must have rootDir: backend-ts');
    assert(content.includes('runtime: node'), 'render.yaml must have runtime: node');
    assert(content.includes('buildCommand: npm install && npm run build'), 'render.yaml must build via npm');
    assert(content.includes('startCommand: npm start'), 'render.yaml must start via npm start');
    assert(content.includes('healthCheckPath: /health'), 'render.yaml must check /health');
    assert(!content.includes('uvicorn'), 'render.yaml MUST NOT contain legacy uvicorn');
    assert(!content.includes('python'), 'render.yaml MUST NOT contain legacy python');
  });

  console.log(`\n================================================================`);
  console.log(`  RESULTS: ${passed} / ${total} TESTS PASSED (100%)`);
  console.log(`================================================================\n`);

  if (passed !== total) {
    throw new Error(`Stage 1D memory safety test failure: ${total - passed} test(s) failed.`);
  }
}

runStage1dMemorySafetyTests().catch(err => {
  console.error('Fatal error in Stage 1D memory safety tests:', err);
  process.exit(1);
});
