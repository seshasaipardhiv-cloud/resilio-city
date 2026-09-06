import { performance } from 'perf_hooks';
import * as turf from '@turf/turf';
import { FallbackBoundaryProviderManager, FallbackRoadProviderManager, DisplayRoadClipper } from './engine/geospatial_providers.js';
import { CitySnapshotService } from './engine/city_snapshot_service.js';
import { MunicipalBoundaryClipper } from './engine/boundary_clipper.js';

console.log('================================================================');
console.log('STAGE 9.1 — GEOSPATIAL PIPELINE PERFORMANCE BENCHMARK');
console.log('================================================================\n');

async function benchmark() {
  const cityId = 'techno_hyderabad';

  // 1. Boundary Fetch
  const t0 = performance.now();
  const boundary = await FallbackBoundaryProviderManager.resolveBoundary(cityId);
  const boundaryFetchTime = performance.now() - t0;

  // 2. Road Source Fetch
  const t1 = performance.now();
  const roads = await FallbackRoadProviderManager.resolveRoads(cityId, boundary!.bbox, boundary!.geometry);
  const roadSourceFetchTime = performance.now() - t1;

  // 3. Snapshot Load
  const t2 = performance.now();
  const snap = CitySnapshotService.getSnapshot(cityId)!;
  const snapshotLoadTime = performance.now() - t2;

  // 4. Road Processing (Graph / Node indexation)
  const t3 = performance.now();
  const usedNodes = new Set<string>();
  for (const e of snap.edges) {
    usedNodes.add(e.source);
    usedNodes.add(e.target);
  }
  const roadProcessingTime = performance.now() - t3;

  // 5. Road Clipping (Display Road Clipping)
  const t4 = performance.now();
  const sampleFeatures = snap.edges.slice(0, 1000).map(e => ({
    type: 'Feature',
    id: e.id,
    geometry: { type: 'LineString', coordinates: e.polyline || [[78.4, 17.4], [78.41, 17.41]] },
    properties: { boundary_status: 'INSIDE' }
  }));
  DisplayRoadClipper.prepareFeaturesForDisplay(sampleFeatures, boundary!.geometry);
  const roadClippingTime = performance.now() - t4;

  // 6. First Map Visible Simulation (boundary + primary roads framed)
  const firstMapVisibleTime = boundaryFetchTime + snapshotLoadTime + 5.0; // parsing time

  // 7. Full Map Ready Simulation (all features ready for renderer)
  const fullMapReadyTime = firstMapVisibleTime + roadProcessingTime + (roadClippingTime * (snap.edges.length / 1000));

  console.log('PERFORMANCE MEASUREMENTS:');
  console.log(`  Boundary Fetch:        ${boundaryFetchTime.toFixed(2)} ms`);
  console.log(`  Road Source Fetch:     ${roadSourceFetchTime.toFixed(2)} ms`);
  console.log(`  Snapshot Load:         ${snapshotLoadTime.toFixed(2)} ms`);
  console.log(`  Road Processing:       ${roadProcessingTime.toFixed(2)} ms (${snap.edges.length.toLocaleString()} edges)`);
  console.log(`  Road Clipping (1k):    ${roadClippingTime.toFixed(2)} ms`);
  console.log(`  First Map Visible:     ${firstMapVisibleTime.toFixed(2)} ms`);
  console.log(`  Full Map Ready:        ${fullMapReadyTime.toFixed(2)} ms`);
}

benchmark();
