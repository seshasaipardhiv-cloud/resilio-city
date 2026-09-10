import { CitySnapshotService } from './engine/city_snapshot_service.js';
import { RoadNameResolver } from './engine/road_name_resolver.js';

async function testOptimize(cid: string) {
  const snap = CitySnapshotService.getSimulationGraph(cid) || await CitySnapshotService.buildAndPersistSnapshot(cid);
  if (!snap || !snap.edges) return;

  const edges = snap.edges;
  const candidates = edges.filter((e: any) =>
    (e.failure_probability || 0) > 0.08 || (e.rci || 85) < 82 || (e.damage_type && e.damage_type !== 'none')
  );
  console.log(`\n=== City: ${cid} ===`);
  console.log(`Total edges: ${edges.length}, Candidates: ${candidates.length}`);

  const top10 = candidates.slice(0, 10);
  for (let i = 0; i < top10.length; i++) {
    const r = top10[i] as any;
    const resolved = RoadNameResolver.resolveRoadName(r.tags || r);
    console.log(`[${i}] ID: ${r.id}, road_name in edge: "${r.road_name}", name in edge: "${r.name}", resolved: "${resolved.name}", source: ${resolved.name_source}`);
  }
}

async function main() {
  await testOptimize('guntur');
  await testOptimize('kakinada');
  await testOptimize('techno_hyderabad');
}

main().catch(console.error);
