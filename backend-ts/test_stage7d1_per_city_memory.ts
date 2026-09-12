/**
 * Isolated per-city memory test — loads ONE city at a time to measure real server RSS impact
 */
import * as fs from 'fs';
import * as path from 'path';
import { UniversalHeatwaveRoadNetworkEngine } from './engine/models/universal_heatwave_road_network_engine.js';

const BACKEND_ROOT = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '.');

function getRss(): number { return Math.round(process.memoryUsage().rss / 1024 / 1024 * 10) / 10; }
function getHeap(): number { return Math.round(process.memoryUsage().heapUsed / 1024 / 1024 * 10) / 10; }

function loadCity(cityId: string): { nodes: Record<string, any>; edges: any[] } | null {
  const snapPath = path.join(BACKEND_ROOT, 'city_snapshots', `${cityId}.json`);
  if (fs.existsSync(snapPath)) {
    const raw = JSON.parse(fs.readFileSync(snapPath, 'utf8'));
    return { nodes: raw.nodes || {}, edges: Array.isArray(raw.edges) ? raw.edges : [] };
  }
  return null;
}

const cities = [
  { id: 'kakinada',         size: 'SMALL',  expectedEdges: 7362 },
  { id: 'nova_delhi',       size: 'MEDIUM', expectedEdges: 32656 },
  { id: 'coastal_mumbai',   size: 'MEDIUM', expectedEdges: 13877 },
  { id: 'techno_hyderabad', size: 'LARGE',  expectedEdges: 234985 },
  { id: 'cyber_bangalore',  size: 'LARGE',  expectedEdges: 267745 },
];

console.log('================================================================');
console.log('PER-CITY ISOLATED MEMORY TEST (server-like single-city load)');
console.log('================================================================');
console.log(`Baseline RSS: ${getRss()}MB | Heap: ${getHeap()}MB`);

const results: any[] = [];

for (const c of cities) {
  const rssBefore = getRss();
  const heapBefore = getHeap();
  const t0 = Date.now();

  const graph = loadCity(c.id);
  if (!graph) { console.log(`  [SKIP] ${c.id}: no snapshot`); continue; }

  const rssAfterLoad = getRss();
  const loadMs = Date.now() - t0;

  const t1 = Date.now();
  const result = UniversalHeatwaveRoadNetworkEngine.simulateAndIntersect(
    c.id, graph.nodes, graph.edges,
    { air_temperature_c: 44.0, seed: 42, compact: true }
  );
  const simMs = Date.now() - t1;
  const rssAfterSim = getRss();
  const heapAfterSim = getHeap();

  const simIncrement = rssAfterSim - rssAfterLoad;
  const totalIncrement = rssAfterSim - rssBefore;

  console.log(`\n  ${c.id} (${c.size})`);
  console.log(`    edges: ${graph.edges.length.toLocaleString()}`);
  console.log(`    load: ${loadMs}ms (+${(rssAfterLoad - rssBefore).toFixed(1)}MB RSS)`);
  console.log(`    simulate: ${simMs}ms (+${simIncrement.toFixed(1)}MB RSS sim-only increment)`);
  console.log(`    grid: ${result.grid_stats.total_cells.toLocaleString()} cells, ${result.grid_stats.total_tiles} tiles`);
  console.log(`    roads exposed: ${result.affected_roads_count}, high-risk: ${result.high_risk_roads_count}`);
  console.log(`    RSS after sim: ${rssAfterSim}MB | Heap: ${heapAfterSim}MB`);
  console.log(`    Total increment (load+sim): ${totalIncrement.toFixed(1)}MB`);
  console.log(`    STATUS: ${result.status}`);

  results.push({
    city: c.id,
    size: c.size,
    edges: graph.edges.length,
    load_ms: loadMs,
    sim_ms: simMs,
    total_ms: loadMs + simMs,
    rss_before: rssBefore,
    rss_after_load: rssAfterLoad,
    rss_after_sim: rssAfterSim,
    sim_rss_increment_mb: simIncrement,
    total_rss_increment_mb: totalIncrement,
    heap_mb: heapAfterSim,
    grid_cells: result.grid_stats.total_cells,
    tiles: result.grid_stats.total_tiles,
    affected_roads: result.affected_roads_count,
    high_risk_roads: result.high_risk_roads_count,
    pavement_hazard_roads: result.pavement_hazard_roads_count,
    gcc_pct: result.network_consequence.network_connectivity_pct,
    actual_closed: result.network_consequence.actual_closed_corridors,
    rec_budget_cr: result.mitigation_budget.recommended_budget_cr,
    complete_budget_cr: result.mitigation_budget.complete_mitigation_budget_cr,
    status: result.status,
  });
}

console.log('\n================================================================');
console.log('SUMMARY: SIMULATION-ONLY RSS INCREMENT (no data loading)');
console.log('================================================================');
for (const r of results) {
  const simPass = r.sim_rss_increment_mb <= 150;
  console.log(`  ${r.city} (${r.size}): sim-only +${r.sim_rss_increment_mb.toFixed(1)}MB | total +${r.total_rss_increment_mb.toFixed(1)}MB | ${simPass ? 'OK' : 'HIGH'}`);
}

fs.writeFileSync(
  path.join(BACKEND_ROOT, 'stage7d1_per_city_memory.json'),
  JSON.stringify({ timestamp: new Date().toISOString(), results }, null, 2)
);
console.log('\nSaved to stage7d1_per_city_memory.json');
