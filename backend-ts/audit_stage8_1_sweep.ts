import fs from 'fs';
import { CitySnapshotService } from './engine/city_snapshot_service.js';
import { SimulationWorkerPool } from './engine/simulation_worker_pool.js';
import { EarthquakeModel } from './engine/models/earthquake_model.js';

interface EdgeUpdate {
  id: string;
  failure_probability: number;
  damage_state?: string;
  structural_state?: string;
  pga_g?: number;
  epicentral_distance_km?: number;
  rci: number;
}

interface StatsResult {
  intensity: number;
  total_roads: number;
  intact: number;
  degraded: number;
  collapsed: number;
  disconnected: number;
  gcc_pct: number;
  reachability_pct: number;
  resilience_score: number;
  fp_mean: number;
  fp_median: number;
  fp_p90: number;
  buckets: {
    '0': number;
    '(0, 0.1)': number;
    '[0.1, 0.3)': number;
    '[0.3, 0.5)': number;
    '[0.5, 0.7)': number;
    '[0.7, 0.9)': number;
    '>= 0.9': number;
  };
  distance_bands: Record<string, {
    count: number;
    min_dist_km: number;
    max_dist_km: number;
    median_dist_km: number;
    mean_pga_g: number;
    intact: number;
    degraded: number;
    collapsed: number;
  }>;
}

function computeQuantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base]! + rest * (sorted[base + 1]! - sorted[base]!);
  }
  return sorted[base]!;
}

async function runSweep() {
  const snap = CitySnapshotService.getSnapshot('techno_hyderabad');
  if (!snap) {
    throw new Error('Could not load techno_hyderabad snapshot');
  }

  const nodes = snap.nodes;
  const edges = snap.edges;
  console.log(`[Sweep] Loaded ${edges.length} edges and ${Object.keys(nodes).length} nodes.`);

  const intensities = [0.20, 0.40, 0.50, 0.60, 0.65, 0.70, 0.80];
  const allResults: StatsResult[] = [];

  for (const intensity of intensities) {
    console.log(`\n============================================================`);
    console.log(`RUNNING SIMULATION: Earthquake @ Intensity ${intensity.toFixed(2)}`);
    console.log(`============================================================`);

    const t0 = Date.now();
    const result = await SimulationWorkerPool.runSimulationPipeline({
      cityId: snap.city_id,
      cityName: snap.city_name,
      hazard: 'Earthquake',
      intensity: intensity <= 0.35 ? 'low' : intensity <= 0.65 ? 'medium' : 'high',
      intensityValue: intensity,
      nodes: nodes as any,
      edges: edges as any
    });
    const dt = Date.now() - t0;
    console.log(`Simulation completed in ${dt}ms`);

    const updates: EdgeUpdate[] = result.edge_updates as any[];
    const totalRoads = updates.length;

    let intactCount = 0;
    let degradedCount = 0;
    let collapsedCount = 0;
    const fps: number[] = [];

    const buckets = {
      '0': 0,
      '(0, 0.1)': 0,
      '[0.1, 0.3)': 0,
      '[0.3, 0.5)': 0,
      '[0.5, 0.7)': 0,
      '[0.7, 0.9)': 0,
      '>= 0.9': 0
    };

    // Pre-index edge nodes for distances and PGAs
    const edgeMap = new Map(edges.map(e => [e.id, e]));

    // Distance band collectors
    const bands: Record<string, {
      distances: number[];
      pgas: number[];
      intact: number;
      degraded: number;
      collapsed: number;
    }> = {
      '0-5km':  { distances: [], pgas: [], intact: 0, degraded: 0, collapsed: 0 },
      '5-10km': { distances: [], pgas: [], intact: 0, degraded: 0, collapsed: 0 },
      '10-20km':{ distances: [], pgas: [], intact: 0, degraded: 0, collapsed: 0 },
      '20+km':  { distances: [], pgas: [], intact: 0, degraded: 0, collapsed: 0 }
    };

    const epiLat = 17.3850;
    const epiLon = 78.4867;

    for (const u of updates) {
      const ds = u.damage_state || 'none';
      if (ds === 'collapsed') collapsedCount++;
      else if (ds === 'subsided') degradedCount++;
      else intactCount++;

      const fp = typeof u.failure_probability === 'number' ? u.failure_probability : 0.04;
      fps.push(fp);

      if (fp === 0) buckets['0']++;
      else if (fp < 0.10) buckets['(0, 0.1)']++;
      else if (fp < 0.30) buckets['[0.1, 0.3)']++;
      else if (fp < 0.50) buckets['[0.3, 0.5)']++;
      else if (fp < 0.70) buckets['[0.5, 0.7)']++;
      else if (fp < 0.90) buckets['[0.7, 0.9)']++;
      else buckets['>= 0.9']++;

      // Compute distance for distance band analysis
      const originalEdge = edgeMap.get(u.id);
      if (originalEdge) {
        const uN = nodes[originalEdge.source];
        const vN = nodes[originalEdge.target];
        const lat = uN ? (vN ? (uN.lat + vN.lat) / 2 : uN.lat) : epiLat;
        const lon = uN ? (vN ? (uN.lon + vN.lon) / 2 : uN.lon) : epiLon;
        const distKm = EarthquakeModel.haversineDistanceKm(lat, lon, epiLat, epiLon);
        const pga = u.pga_g ?? 0.02;

        let bandKey = '20+km';
        if (distKm < 5) bandKey = '0-5km';
        else if (distKm < 10) bandKey = '5-10km';
        else if (distKm < 20) bandKey = '10-20km';

        const b = bands[bandKey]!;
        b.distances.push(distKm);
        b.pgas.push(pga);
        if (ds === 'collapsed') b.collapsed++;
        else if (ds === 'subsided') b.degraded++;
        else b.intact++;
      }
    }

    fps.sort((a, b) => a - b);
    const sumFp = fps.reduce((acc, v) => acc + v, 0);
    const meanFp = sumFp / fps.length;
    const medianFp = computeQuantile(fps, 0.5);
    const p90Fp = computeQuantile(fps, 0.9);

    const distBandResults: Record<string, any> = {};
    for (const [k, b] of Object.entries(bands)) {
      b.distances.sort((a, b) => a - b);
      const minD = b.distances.length > 0 ? b.distances[0]! : 0;
      const maxD = b.distances.length > 0 ? b.distances[b.distances.length - 1]! : 0;
      const medD = b.distances.length > 0 ? computeQuantile(b.distances, 0.5) : 0;
      const meanPga = b.pgas.length > 0 ? b.pgas.reduce((a, v) => a + v, 0) / b.pgas.length : 0;

      distBandResults[k] = {
        count: b.distances.length,
        min_dist_km: Number(minD.toFixed(2)),
        max_dist_km: Number(maxD.toFixed(2)),
        median_dist_km: Number(medD.toFixed(2)),
        mean_pga_g: Number(meanPga.toFixed(3)),
        intact: b.intact,
        degraded: b.degraded,
        collapsed: b.collapsed
      };
    }

    const statRes: StatsResult = {
      intensity,
      total_roads: totalRoads,
      intact: intactCount,
      degraded: degradedCount,
      collapsed: collapsedCount,
      disconnected: collapsedCount, // Impassable/severed
      gcc_pct: result.giant_component_pct,
      reachability_pct: result.reachability_pct,
      resilience_score: result.resilience_score,
      fp_mean: Number(meanFp.toFixed(3)),
      fp_median: Number(medianFp.toFixed(3)),
      fp_p90: Number(p90Fp.toFixed(3)),
      buckets,
      distance_bands: distBandResults
    };

    allResults.push(statRes);

    console.log(`Intensity ${intensity}: Intact=${intactCount}, Degraded=${degradedCount}, Collapsed=${collapsedCount}, GCC=${result.giant_component_pct}%, Reach=${result.reachability_pct}%, Resil=${result.resilience_score}`);
    console.log(`  FP Mean=${statRes.fp_mean}, Median=${statRes.fp_median}, P90=${statRes.fp_p90}`);
    console.log(`  Buckets:`, JSON.stringify(buckets));
    console.log(`  Bands:`, JSON.stringify(distBandResults, null, 2));
  }

  fs.writeFileSync('audit_results_stage8_1.json', JSON.stringify(allResults, null, 2));
  console.log('\nSaved all results to audit_results_stage8_1.json');
}

runSweep().catch(console.error);
