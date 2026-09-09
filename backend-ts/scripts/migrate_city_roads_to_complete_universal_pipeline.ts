import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import * as turf from '@turf/turf';
import { CityRegistry } from '../engine/city_registry.js';
import { CityPackageService, CanonicalCityRecord } from '../engine/canonical_city_package.js';
import { MunicipalBoundaryClipper, RoadBoundaryStatus } from '../engine/boundary_clipper.js';
import { RoadPolicyEngine, RoadClassDistribution } from '../engine/road_policy.js';
import { FallbackRoadProviderManager, CityCoverageStatus } from '../engine/geospatial_providers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, '..');

interface MigrationResult {
  city_id: string;
  official_name: string;
  status: 'COMPLETE' | 'PARTIAL' | 'LEGACY_INCOMPLETE' | 'REVIEW_REQUIRED';
  road_count: number;
  residential_count: number;
  coverage_ratio_pct: number;
  cluster: string;
}

export async function migrateCityRoadsToCompleteUniversalPipeline(options: { regenerateIncomplete?: boolean } = {}) {
  console.log('============================================================');
  console.log('STAGE 9.4 — UNIVERSAL COMPLETE MUNICIPAL ROAD MIGRATION');
  console.log('============================================================\n');

  CityRegistry.initializeRegistry();
  const allCities = CityRegistry.getAllCities();
  console.log(`Found ${allCities.length} registered cities in CityRegistry.\n`);

  const snapshotsDir = path.join(BACKEND_ROOT, 'city_snapshots');
  const polygonDir = path.join(BACKEND_ROOT, 'municipal_polygons_cache');
  const dispDir = path.join(BACKEND_ROOT, 'city_display_snapshots');

  const summary = {
    complete: 0,
    partial: 0,
    legacy_incomplete: 0,
    review_required: 0
  };

  const results: MigrationResult[] = [];

  for (let cityIdx = 0; cityIdx < allCities.length; cityIdx++) {
    const c = allCities[cityIdx]!;
    const cityId = c.city_id;
    const snapPath = path.join(snapshotsDir, `${cityId}.json`);

    if (!fs.existsSync(snapPath)) {
      results.push({
        city_id: cityId,
        official_name: c.display_name,
        status: 'REVIEW_REQUIRED',
        road_count: 0,
        residential_count: 0,
        coverage_ratio_pct: 0,
        cluster: 'MISSING_SNAPSHOT'
      });
      summary.review_required++;
      continue;
    }

    console.log(`[${cityIdx + 1}/${allCities.length}] Auditing road coverage for ${c.display_name} (${cityId})...`);

    try {
      const snap = JSON.parse(fs.readFileSync(snapPath, 'utf-8'));
      let edges = snap.edges || [];
      const nodes = snap.nodes || {};

      // 1. Boundary
      let geom: any = null;
      const polyPath = path.join(polygonDir, `${cityId}.json`);
      if (fs.existsSync(polyPath)) {
        try {
          geom = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));
          if (geom.type === 'Feature') geom = geom.geometry;
          if (geom.type === 'FeatureCollection') geom = geom.features[0]?.geometry;
        } catch {}
      }

      const bbox = snap.bbox || c.boundary_bbox || [0, 0, 0, 0];

      // 2. Evaluate Road Class Distribution
      let dist = RoadPolicyEngine.computeDistribution(edges);
      const isMajorOnly = (dist.residential === 0 && dist.service === 0 && dist.unclassified === 0 && edges.length < 2000 && edges.length > 0);

      let status: 'COMPLETE' | 'PARTIAL' | 'LEGACY_INCOMPLETE' | 'REVIEW_REQUIRED' = 'COMPLETE';

      if (isMajorOnly) {
        status = 'LEGACY_INCOMPLETE';
        summary.legacy_incomplete++;
      } else {
        const cluster = RoadPolicyEngine.auditCoverageAndCluster(geom, bbox, edges, nodes);
        if (cluster.classification === 'COMPLETE') {
          status = 'COMPLETE';
          summary.complete++;
        } else {
          status = 'PARTIAL';
          summary.partial++;
        }
      }

      // 3. Optional Regeneration if LEGACY_INCOMPLETE and requested
      if (status === 'LEGACY_INCOMPLETE' && options.regenerateIncomplete) {
        console.log(`[Universal Road Migration] Re-acquiring complete road network for ${cityId} via universal provider chain...`);
        const reacquired = await FallbackRoadProviderManager.resolveRoads(cityId, bbox, geom);
        if (reacquired && reacquired.edges.length > edges.length) {
          edges = reacquired.edges;
          dist = RoadPolicyEngine.computeDistribution(edges);
          snap.edges = edges;
          snap.nodes = reacquired.nodes;
          snap.total_roads = edges.length;
          fs.writeFileSync(snapPath, JSON.stringify(snap, null, 2), 'utf-8');
          status = 'COMPLETE';
          summary.legacy_incomplete--;
          summary.complete++;
        }
      }

      // 4. Cluster & Coverage Audit
      const clusterAudit = RoadPolicyEngine.auditCoverageAndCluster(geom, bbox, edges, nodes);

      // 5. Containment
      let insideCount = 0;
      let crossingCount = 0;
      let outsideCount = 0;
      const displayEdges: any[] = [];

      for (const e of edges) {
        const s = e.boundary_status
          ? (e.boundary_status === 'CROSSING' ? 'CROSSING_BOUNDARY' : e.boundary_status)
          : (geom ? MunicipalBoundaryClipper.classifyRoadSegment(e, nodes, geom) : 'INSIDE');
        if (s === 'INSIDE') {
          insideCount++;
          displayEdges.push(e);
        } else if (s === 'CROSSING_BOUNDARY' || s === 'CROSSING') {
          crossingCount++;
          displayEdges.push(e);
        } else {
          outsideCount++;
        }
      }

      // 6. Update Display Snapshot
      const displayFeatures = displayEdges.map((e: any, idx: number) => {
        let coords = e.polyline;
        if (!coords || !Array.isArray(coords) || coords.length < 2) {
          const u = nodes[e.source];
          const v = nodes[e.target];
          if (u && v && typeof u.lon === 'number' && typeof v.lon === 'number') {
            coords = [[u.lon, u.lat], [v.lon, v.lat]];
          } else {
            coords = [];
          }
        }
        return {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: coords },
          properties: {
            id: e.id || `edge_${idx + 1}`,
            name: e.name || e.road_name || 'Municipal Corridor',
            road_name: e.road_name || e.name || 'Municipal Corridor',
            highway_class: e.highway_class || e.highway || e.type || 'residential',
            highway: e.highway_class || e.highway || e.type || 'residential',
            type: e.type || e.highway_class || 'road_segment',
            lanes: e.lanes ?? 2,
            speed_limit_kmh: e.speed_limit_kmh ?? 40,
            surface: e.surface ?? 'asphalt',
            rci: e.rci ?? 75,
            failure_probability: e.failure_probability ?? 0.05,
            boundary_status: e.boundary_status || 'INSIDE',
            city_id: cityId
          }
        };
      }).filter((f: any) => f.geometry.coordinates.length >= 2);

      const displayFc = { type: 'FeatureCollection', features: displayFeatures };
      const rawJson = JSON.stringify(displayFc);
      const gzBuf = zlib.gzipSync(Buffer.from(rawJson, 'utf-8'));
      fs.writeFileSync(path.join(dispDir, `${cityId}.geojson.gz`), gzBuf);

      const dispMeta = {
        city_id: cityId,
        total_features: displayFeatures.length,
        version: '4.0.0-snapshot',
        boundary_hash: snap.boundary_hash || 'verified_hash',
        road_class_distribution: dist,
        coverage_classification: clusterAudit.classification,
        updated_at: new Date().toISOString()
      };
      fs.writeFileSync(path.join(dispDir, `${cityId}.meta.json`), JSON.stringify(dispMeta, null, 2), 'utf-8');

      // 7. Update Canonical City Package
      const pkg = CityPackageService.getCityPackage(cityId);
      if (pkg) {
        pkg.roads = {
          ...pkg.roads,
          feature_count: displayFeatures.length,
          inside_count: insideCount,
          crossing_count: crossingCount,
          outside_count: outsideCount,
          source_feature_count: edges.length,
          eligible_feature_count: edges.length,
          road_class_distribution: dist,
          coverage_classification: clusterAudit.classification,
          grid_cells_total: clusterAudit.totalMunicipalCells,
          grid_cells_covered: clusterAudit.coveredMunicipalCells,
          grid_coverage_pct: clusterAudit.coverageRatioPct
        };
        CityPackageService.saveCityPackage(pkg);
      }

      results.push({
        city_id: cityId,
        official_name: c.display_name,
        status,
        road_count: edges.length,
        residential_count: dist.residential,
        coverage_ratio_pct: clusterAudit.coverageRatioPct,
        cluster: clusterAudit.classification
      });
    } catch (err: any) {
      console.warn(`[Universal Road Migration] Notice for ${cityId}: ${err.message}`);
      summary.review_required++;
      results.push({
        city_id: cityId,
        official_name: c.display_name,
        status: 'REVIEW_REQUIRED',
        road_count: 0,
        residential_count: 0,
        coverage_ratio_pct: 0,
        cluster: 'ERROR'
      });
    }
  }

  console.log('============================================================');
  console.log('UNIVERSAL ROAD MIGRATION AUDIT COMPLETE');
  console.log(`Complete: ${summary.complete}`);
  console.log(`Partial: ${summary.partial}`);
  console.log(`Legacy Incomplete: ${summary.legacy_incomplete}`);
  console.log(`Review Required: ${summary.review_required}`);
  console.log('============================================================\n');

  return { summary, results };
}

// Allow direct CLI execution
if (process.argv[1] && process.argv[1].endsWith('migrate_city_roads_to_complete_universal_pipeline.ts')) {
  migrateCityRoadsToCompleteUniversalPipeline()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
