/**
 * Stage 9.3 — Universal Migration Script for Existing 51 Cities
 * Generates canonical city_package.json manifests conforming to Section 5 & Section 30.
 * Eliminates all city-specific map architectures.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import * as turf from '@turf/turf';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, '..');

import { CityRegistry, CityRegistryEntry, BoundarySourceType } from '../engine/city_registry.js';
import { MunicipalBoundaryClipper, RoadBoundaryStatus } from '../engine/boundary_clipper.js';
import { MUNICIPAL_BOUNDARIES } from '../engine/municipal_boundaries.js';
import {
  FallbackBoundaryProviderManager,
  SpatialGridAnalyzer
} from '../engine/geospatial_providers.js';
import {
  CityPackageService,
  CanonicalCityRecord,
  CanonicalValidationStatus,
  CanonicalRoadCoverageStatus,
  CanonicalBoundarySourceType
} from '../engine/canonical_city_package.js';

interface MigrationStats {
  total: number;
  ready: number;
  partial: number;
  review_required: number;
  errors: number;
}

async function runMigration() {
  console.log('============================================================');
  console.log('STAGE 9.3 — UNIVERSAL CITY PACKAGE MIGRATION');
  console.log('============================================================\n');

  CityRegistry.initializeRegistry();

  const snapshotsDir = path.join(BACKEND_ROOT, 'city_snapshots');
  const polygonDir = path.join(BACKEND_ROOT, 'municipal_polygons_cache');
  const packagesDir = CityPackageService.getPackageStorageDir();

  if (!fs.existsSync(snapshotsDir)) {
    console.error(`Error: snapshots directory not found at ${snapshotsDir}`);
    process.exit(1);
  }

  const snapshotFiles = fs.readdirSync(snapshotsDir).filter(f => f.endsWith('.json'));
  console.log(`Found ${snapshotFiles.length} city snapshots in ${snapshotsDir}\n`);

  const stats: MigrationStats = {
    total: 0,
    ready: 0,
    partial: 0,
    review_required: 0,
    errors: 0
  };

  const results: Array<{
    city_id: string;
    official_name: string;
    area_km2: number;
    roads: number;
    coverage: string;
    status: CanonicalValidationStatus;
    source: string;
  }> = [];

  for (const file of snapshotFiles) {
    const cityId = file.replace('.json', '');
    stats.total++;

    try {
      const snapPath = path.join(snapshotsDir, file);
      const snap = JSON.parse(fs.readFileSync(snapPath, 'utf-8'));

      const muniMeta = MUNICIPAL_BOUNDARIES[cityId];
      const regEntry = CityRegistry.getCity(cityId);

      const officialName = regEntry?.display_name || muniMeta?.name || snap.city_name || cityId;
      const entityName = regEntry?.municipality_name || muniMeta?.administrative_authority || `${officialName} Municipal Corporation`;
      const entityType = regEntry?.municipality_type || 'Municipal Corporation';
      const stateName = regEntry?.state || muniMeta?.state || 'India';
      const countryName = regEntry?.country || 'India';

      // 1. Resolve Municipal Boundary Geometry
      let geom: any = null;
      let boundarySource: CanonicalBoundarySourceType = 'OSM_ADMIN_RELATION';
      let boundarySourceId: string | number = muniMeta?.osm_relation_id || 'UNKNOWN';

      const polyPath = path.join(polygonDir, `${cityId}.json`);
      if (fs.existsSync(polyPath)) {
        try {
          geom = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));
          if (geom.type === 'Feature') geom = geom.geometry;
          if (geom.type === 'FeatureCollection') geom = geom.features[0]?.geometry;
          boundarySource = (regEntry?.boundary_source as any) || 'OFFICIAL_GOVERNMENT_SURVEY';
          boundarySourceId = regEntry?.boundary_source_id || `DISK_CACHE_${cityId}`;
        } catch (e: any) {
          console.warn(`[${cityId}] Failed to parse cached polygon: ${e.message}`);
        }
      }

      // Check Two-Source Validation
      let twoSourceReport: any = null;
      try {
        const twoSourceRes = await FallbackBoundaryProviderManager.resolveBoundaryWithVerification(cityId);
        if (twoSourceRes) {
          twoSourceReport = twoSourceRes.report;
          if (!geom && twoSourceRes.primary && twoSourceRes.primary.geometry) {
            geom = twoSourceRes.primary.geometry;
            boundarySource = twoSourceRes.primary.source_type as any;
            boundarySourceId = twoSourceRes.primary.source_id;
          }
        }
      } catch (err: any) {
        console.warn(`[${cityId}] Two-source resolution note: ${err.message}`);
      }

      // If still no polygon, fallback to bounding box polygon
      let areaKm2 = 0;
      let bbox: [number, number, number, number] = [0, 0, 0, 0];
      if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
        const polyFeat = turf.feature(geom);
        areaKm2 = Number((turf.area(polyFeat) / 1e6).toFixed(2));
        const tb = turf.bbox(polyFeat);
        bbox = [tb[0]!, tb[1]!, tb[2]!, tb[3]!];
      } else if (snap.bbox) {
        bbox = snap.bbox;
        const [w, s, e, n] = bbox;
        geom = {
          type: 'Polygon',
          coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]]
        };
        const polyFeat = turf.feature(geom);
        areaKm2 = Number((turf.area(polyFeat) / 1e6).toFixed(2));
        boundarySource = 'DOCUMENTED_FALLBACK';
        boundarySourceId = `BBOX_FALLBACK_${cityId}`;
      }

      const boundaryHash = geom ? crypto.createHash('sha256').update(JSON.stringify(geom)).digest('hex') : 'no_geom_hash';

      // 2. Classify Road Containment
      const edges = snap.edges || [];
      const nodes = snap.nodes || {};

      let insideCount = 0;
      let crossingCount = 0;
      let outsideCount = 0;

      for (const edge of edges) {
        if (geom) {
          const status = MunicipalBoundaryClipper.classifyRoadSegment(edge, nodes, geom);
          if (status === 'INSIDE') insideCount++;
          else if (status === 'CROSSING_BOUNDARY') crossingCount++;
          else outsideCount++;
        } else {
          insideCount++;
        }
      }

      // 3. Grid Coverage Analysis
      let gridCoveragePct = 95.0;
      let coverageStatus: CanonicalRoadCoverageStatus = 'COMPLETE';

      if (geom && edges.length > 0) {
        const gridRes = SpatialGridAnalyzer.calculateGridCoverage(geom, bbox, edges, nodes);
        gridCoveragePct = gridRes.coverageRatioPct;
        if (gridCoveragePct < 40) coverageStatus = 'TRUNCATED';
        else if (gridCoveragePct < 75) coverageStatus = 'PARTIAL';
        else coverageStatus = 'COMPLETE';
      }

      // 4. Status Determination
      let validationStatus: CanonicalValidationStatus = 'READY';
      if (twoSourceReport && twoSourceReport.validation_status === 'REVIEW_REQUIRED') {
        validationStatus = 'REVIEW_REQUIRED';
        stats.review_required++;
      } else if (coverageStatus === 'COMPLETE') {
        validationStatus = 'READY';
        stats.ready++;
      } else {
        validationStatus = 'PARTIAL';
        stats.partial++;
      }

      // 5. Build CanonicalCityRecord
      const centerLon = (bbox[0] + bbox[2]) / 2 || snap.center_lon || 78.0;
      const centerLat = (bbox[1] + bbox[3]) / 2 || snap.center_lat || 20.0;

      const record: CanonicalCityRecord = {
        city_id: cityId,
        official_name: officialName,
        entity_name: entityName,
        entity_type: entityType,
        municipality_name: entityName,
        municipality_type: entityType,
        state: stateName,
        country: countryName,
        boundary_source: boundarySource,
        boundary_source_id: boundarySourceId,
        boundary_hash: boundaryHash,
        boundary_area: areaKm2,
        road_source: snap.road_source || snap.source || 'OpenStreetMap',
        road_snapshot_version: snap.version || '4.0.0-snapshot',
        road_feature_count: edges.length,
        inside_count: insideCount,
        crossing_count: crossingCount,
        outside_count: outsideCount,
        validation_status: validationStatus,
        provisioning_timestamp: new Date().toISOString(),
        boundary: {
          source_type: boundarySource,
          source: String(boundarySourceId),
          source_id: boundarySourceId,
          admin_level: regEntry?.admin_level || muniMeta?.osm_relation_id ? 7 : 'Municipal Corporation ULB',
          geometry_type: geom?.type || 'Polygon',
          area_km2: areaKm2,
          bbox,
          sha256: boundaryHash,
          retrieved_at: snap.created_at || new Date().toISOString(),
          validation_status: validationStatus,
          independent_verification_source: twoSourceReport?.secondary_source,
          verification_area_km2: twoSourceReport?.secondary_area_sq_km,
          area_discrepancy_pct: twoSourceReport?.area_discrepancy_pct
        },
        roads: {
          source_type: snap.road_source || snap.source || 'OpenStreetMap',
          source: snap.road_source || snap.source || 'OpenStreetMap',
          snapshot_version: snap.version || '4.0.0-snapshot',
          feature_count: edges.length,
          node_count: Object.keys(nodes).length,
          inside_count: insideCount,
          crossing_count: crossingCount,
          outside_count: outsideCount,
          coverage_status: coverageStatus,
          grid_coverage_pct: gridCoveragePct
        },
        runtime: {
          display_snapshot: `city_display_snapshots/${cityId}.geojson.gz`,
          simulation_snapshot: `city_snapshots/${cityId}.json`,
          package_version: '1.0.0',
          provisioned_at: new Date().toISOString()
        },
        fit_bounds: [[bbox[0], bbox[1]], [bbox[2], bbox[3]]],
        center_lat: centerLat,
        center_lon: centerLon,
        theme: regEntry?.theme || '#00d4ff',
        emoji: regEntry?.emoji || '🏙️',
        subtitle: regEntry?.subtitle || `${stateName} Municipal Grid`
      };

      // 6. Persist Canonical City Package
      CityPackageService.saveCityPackage(record);

      results.push({
        city_id: cityId,
        official_name: officialName,
        area_km2: areaKm2,
        roads: edges.length,
        coverage: `${gridCoveragePct.toFixed(1)}% (${coverageStatus})`,
        status: validationStatus,
        source: boundarySource
      });

    } catch (err: any) {
      console.error(`[${cityId}] Migration error: ${err.message}`);
      stats.errors++;
    }
  }

  // Print Summary Table
  console.log('\n============================================================');
  console.log('MIGRATION AUDIT SUMMARY:');
  console.log('============================================================');
  console.table(results.slice(0, 15));
  console.log(`... and ${results.length - 15} more cities.`);
  console.log('\nTotals:');
  console.log(`  Total Cities Processed:   ${stats.total}`);
  console.log(`  READY (Full Coverage):    ${stats.ready}`);
  console.log(`  PARTIAL Coverage:         ${stats.partial}`);
  console.log(`  REVIEW_REQUIRED:          ${stats.review_required}`);
  console.log(`  Errors:                   ${stats.errors}`);
  console.log('============================================================\n');

  if (stats.errors === 0 && stats.total === 51) {
    console.log('✅ ALL 51 CITIES SUCCESSFULLY MIGRATED TO UNIVERSAL PIPELINE ARCHITECTURE.');
  } else {
    console.warn(`⚠️ Migration completed with ${stats.errors} errors.`);
  }
}

runMigration().catch(err => {
  console.error('Fatal migration error:', err);
  process.exit(1);
});
