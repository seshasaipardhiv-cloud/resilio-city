import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import * as turf from '@turf/turf';
import { CityRegistry, CityRegistryEntry, BoundarySourceType, ValidationStatus } from './city_registry.js';
import { MunicipalBoundaryClipper } from './boundary_clipper.js';
import { CitySnapshotService, PreparedCitySnapshot } from './city_snapshot_service.js';
import {
  FallbackBoundaryProviderManager,
  FallbackRoadProviderManager,
  SpatialGridAnalyzer,
  DatasetContractValidator,
  CityCoverageStatus,
  CityDatasetContract,
  RoadProviderResult
} from './geospatial_providers.js';

export interface FutureCityDefinition {
  city_id: string;
  display_name: string;
  country?: string;
  state: string;
  municipality_name: string;
  municipality_type?: string;
  admin_level?: number | string;
  expected_area_sq_km?: number;
  boundary_geojson?: any;
  osm_relation_id?: number | string;
  center?: [number, number];
  theme?: string;
  emoji?: string;
  subtitle?: string;
}

export interface CityRegistrationResult {
  success: boolean;
  city_id: string;
  status: 'READY' | 'REJECTED';
  registry_entry?: CityRegistryEntry;
  reason?: string;
  validation_diagnostics?: {
    admin_level_valid: boolean;
    area_sanity_check: boolean;
    geometry_valid: boolean;
    calculated_area_sq_km: number;
    expected_area_sq_km?: number;
    area_difference_pct?: number;
    boundary_hash?: string;
  };
}

export class FutureCityPipeline {
  /**
   * Universal, reusable pipeline for onboarding any existing or future city.
   * Enforces authoritative boundary validation, administrative level checks,
   * area sanity verification, and provenance caching.
   */
  public static async prepareCity(def: FutureCityDefinition): Promise<CityRegistrationResult> {
    const rawId = String(def.city_id || '').trim();
    if (!rawId) {
      return { success: false, city_id: '', status: 'REJECTED', reason: 'CITY REGISTRATION REJECTED: Missing city_id' };
    }

    const cityId = CityRegistry.normalizeCityId(rawId);
    console.log(`[FutureCityPipeline] Processing municipal registration for '${def.display_name}' (${cityId})...`);

    // 1. Validate Administrative Entity Scope
    const muniName = def.municipality_name || def.display_name;
    const muniType = def.municipality_type || 'Municipal Corporation';
    const stateName = def.state || 'India';
    const expectedArea = def.expected_area_sq_km || 200;

    // Check for invalid scope keywords (District, Tehsil, State, etc. unless explicitly intended)
    const lowerName = muniName.toLowerCase();
    if (lowerName.includes('district') && !lowerName.includes('sub-corporation') && !lowerName.includes('island city')) {
      return {
        success: false,
        city_id: cityId,
        status: 'REJECTED',
        reason: `CITY REGISTRATION REJECTED: Boundary specifies a district level entity ('${muniName}'). Resilio City requires Municipal Corporation / Urban Local Body administrative borders.`
      };
    }
    if (lowerName.includes('tehsil') || lowerName.includes('taluk') || lowerName.includes('subdistrict')) {
      return {
        success: false,
        city_id: cityId,
        status: 'REJECTED',
        reason: `CITY REGISTRATION REJECTED: Entity represents a rural/revenue Tehsil subdistrict ('${muniName}'), not an Urban Municipal Corporation.`
      };
    }

    // 2. Authoritative Boundary Resolution Hierarchy
    let geom: any = def.boundary_geojson || null;
    let boundarySource: BoundarySourceType = 'DOCUMENTED_FALLBACK';
    let boundarySourceId: string | number = def.osm_relation_id || 'CUSTOM_SOURCE';
    let confidence = 0.85;

    // Hierarchy Level 1: Authoritative Government / Municipal Ward dataset
    if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
      boundarySource = 'OFFICIAL_GOVERNMENT_SURVEY';
      confidence = 0.98;
    } else {
      // Hierarchy Level 2 & 3: Check cached polygon or query boundary clipper
      const fetchedMeta = await MunicipalBoundaryClipper.fetchMunicipalBoundaryMetadata(cityId, muniName, stateName);
      if (fetchedMeta && fetchedMeta.boundary_geometry) {
        geom = fetchedMeta.boundary_geometry;
        boundarySource = (fetchedMeta.boundary_source as BoundarySourceType) || 'OSM_ADMIN_RELATION';
        boundarySourceId = def.osm_relation_id || fetchedMeta.city_id;
        confidence = fetchedMeta.boundary_confidence || 0.90;
      }
    }

    if (!geom || (geom.type !== 'Polygon' && geom.type !== 'MultiPolygon')) {
      return {
        success: false,
        city_id: cityId,
        status: 'REJECTED',
        reason: `CITY REGISTRATION REJECTED: No valid polygonal geometry discovered for '${muniName}'. Bounding box approximations are strictly prohibited.`
      };
    }

    // 3. Geometric Validation & Area Sanity Check
    let feature: any;
    let calcArea = 0;
    let bboxRaw: number[] = [0, 0, 0, 0];

    try {
      feature = turf.feature(geom);
      calcArea = Number((turf.area(feature) / 1e6).toFixed(2));
      bboxRaw = turf.bbox(feature);
    } catch (err: any) {
      return {
        success: false,
        city_id: cityId,
        status: 'REJECTED',
        reason: `CITY REGISTRATION REJECTED: Invalid GeoJSON geometry structure (${err.message})`
      };
    }

    const b0 = bboxRaw[0] ?? 0;
    const b1 = bboxRaw[1] ?? 0;
    const b2 = bboxRaw[2] ?? 0;
    const b3 = bboxRaw[3] ?? 0;
    const bbox: [number, number, number, number] = [
      Number(b0.toFixed(5)),
      Number(b1.toFixed(5)),
      Number(b2.toFixed(5)),
      Number(b3.toFixed(5)),
    ];

    const areaDiffPct = expectedArea > 0 ? Number((((calcArea - expectedArea) / expectedArea) * 100).toFixed(2)) : 0;

    // Absolute Municipal Corporation Scale Guard:
    // Reject any boundary > 750 km² (unless Delhi NCT) as regional district/revenue boundary
    const isSpecialMegaMetro = ['delhi', 'nova_delhi'].includes(cityId);
    if (calcArea > (isSpecialMegaMetro ? 1500 : 750)) {
      return {
        success: false,
        city_id: cityId,
        status: 'REJECTED',
        reason: `CITY REGISTRATION REJECTED: Entity area of ${calcArea} km² exceeds maximum municipal corporation threshold (750 km²). This indicates a regional Revenue District, Taluk, or County, NOT an Urban Local Body.`,
        validation_diagnostics: {
          admin_level_valid: false,
          area_sanity_check: false,
          geometry_valid: true,
          calculated_area_sq_km: calcArea,
          expected_area_sq_km: expectedArea,
          area_difference_pct: areaDiffPct,
        }
      };
    }

    // Reject if calculated area deviates wildly from expected area (> +400% indicates full regional district/tehsil)
    if (expectedArea > 0 && calcArea > expectedArea * 5) {
      return {
        success: false,
        city_id: cityId,
        status: 'REJECTED',
        reason: `CITY REGISTRATION REJECTED: Severe area mismatch. Calculated area is ${calcArea} km², exceeding expected municipal area of ${expectedArea} km² by ${areaDiffPct}%. Likely represents a revenue district or division.`,
        validation_diagnostics: {
          admin_level_valid: false,
          area_sanity_check: false,
          geometry_valid: true,
          calculated_area_sq_km: calcArea,
          expected_area_sq_km: expectedArea,
          area_difference_pct: areaDiffPct,
        }
      };
    }

    // Determine validation status
    let status: ValidationStatus = 'VERIFIED';
    if (Math.abs(areaDiffPct) > 50) {
      status = 'REVIEW_REQUIRED';
    } else if (confidence < 0.90) {
      status = 'ACCEPTABLE';
    }

    // 4. Boundary Hash & Persistence
    const boundaryHash = crypto.createHash('sha256').update(JSON.stringify(geom)).digest('hex');
    const polyDir = MunicipalBoundaryClipper.getPolygonCacheDir();
    const cachePath = path.join(polyDir, `${cityId}.json`);

    try {
      fs.writeFileSync(cachePath, JSON.stringify(geom, null, 2), 'utf-8');
      console.log(`[FutureCityPipeline] Persisted verified boundary to disk cache: ${cachePath} (Hash: ${boundaryHash.slice(0, 12)}...)`);
    } catch (err: any) {
      console.warn(`[FutureCityPipeline] Cache save warning: ${err.message}`);
    }

    // 5. Municipal Center Calculation
    const centerLon = (bbox[0] + bbox[2]) / 2;
    const centerLat = (bbox[1] + bbox[3]) / 2;

    const entry: CityRegistryEntry = {
      city_id: cityId,
      display_name: def.display_name,
      country: def.country || 'India',
      state: stateName,
      municipality_name: muniName,
      municipality_type: muniType,
      admin_level: def.admin_level || 'Municipal Corporation ULB',
      center: def.center || [centerLon, centerLat],
      boundary_source: boundarySource,
      boundary_source_id: boundarySourceId,
      boundary_version: '2026.09-v1',
      boundary_geometry: geom,
      boundary_area: calcArea,
      boundary_bbox: bbox,
      snapshot_id: `${cityId}-snap`,
      snapshot_version: '4.0.0-snapshot',
      boundary_confidence: confidence,
      status,
      coverage_status: 'BOUNDARY_ONLY',
      validation_notes: `Validated via FutureCityPipeline. Area: ${calcArea} km² (Ref: ${expectedArea} km², Diff: ${areaDiffPct}%). Boundary Hash: ${boundaryHash.slice(0, 16)}...`,
      theme: def.theme || '#4fc3f7',
      emoji: def.emoji || '🏙️',
      subtitle: def.subtitle || `${stateName} Municipal Grid`,
    };

    CityRegistry.registerCity(entry);

    console.log(`[FutureCityPipeline] Registration COMPLETE: '${def.display_name}' status: ${status} (Area: ${calcArea} km², Confidence: ${(confidence * 100).toFixed(0)}%).`);

    return {
      success: true,
      city_id: cityId,
      status: 'READY',
      registry_entry: entry,
      validation_diagnostics: {
        admin_level_valid: true,
        area_sanity_check: true,
        geometry_valid: true,
        calculated_area_sq_km: calcArea,
        expected_area_sq_km: expectedArea,
        area_difference_pct: areaDiffPct,
        boundary_hash: boundaryHash,
      }
    };
  }

  /**
   * Universal, reusable provisioning workflow for municipal road data.
   * Enforces: Valid Boundary -> Full Road Source -> Spatial Validation -> City Snapshot -> Map/Simulation.
   */
  public static async prepareMunicipalRoadSnapshot(rawCityId: string): Promise<{
    success: boolean;
    city_id: string;
    coverage_status: CityCoverageStatus;
    snapshot?: PreparedCitySnapshot;
    contract?: CityDatasetContract;
    error?: string;
  }> {
    // 1. Resolve canonical city ID
    const cityId = CityRegistry.normalizeCityId(rawCityId);
    console.log(`[FutureCityPipeline] Universal Road Provisioning initiated for '${cityId}'...`);

    // 2. Load authoritative boundary
    const boundary = await FallbackBoundaryProviderManager.resolveBoundary(cityId);
    const cityEntry = CityRegistry.getCity(cityId);

    if (!boundary || !boundary.geometry) {
      console.warn(`[FutureCityPipeline] Boundary unverified for '${cityId}'. Cannot provision roads without polygon.`);
      return {
        success: false,
        city_id: cityId,
        coverage_status: 'REVIEW_REQUIRED',
        error: `Boundary unverified for ${cityId}. Road acquisition requires an authoritative municipal polygon.`
      };
    }

    // 3. Calculate municipal bbox
    const municipalBbox = boundary.bbox; // [minLon, minLat, maxLon, maxLat]

    // 4. Choose best road provider & 5. Acquire full source
    const roadRes = await FallbackRoadProviderManager.resolveRoads(cityId, municipalBbox, boundary.geometry);

    if (roadRes && roadRes.feature_count > 0 && roadRes.edges && roadRes.edges.length > 0) {
      // Use the acquired network, not a second fetch or an older graph.
      const {CityProvisioningPipeline}=await import('./city_provisioning_pipeline.js');
      const outcome=await CityProvisioningPipeline.provisionCity({
        city_id:cityId,official_name:cityEntry?.display_name??cityId,
        state:cityEntry?.state??'India',boundary_geojson:boundary.geometry,
        road_network:{edges:roadRes.edges,nodes:roadRes.nodes,source:roadRes.provider}
      });
      const snap=outcome.success?CitySnapshotService.getSimulationGraph(cityId):null;
      if(!snap)return {success:false,city_id:cityId,coverage_status:'REVIEW_REQUIRED',error:outcome.reason??'Network not ready'};
      const gridRes=SpatialGridAnalyzer.calculateGridCoverage(boundary.geometry,municipalBbox,snap.edges as any,snap.nodes as any);
      const coverageStatus:CityCoverageStatus=outcome.road_report?.spatial_coverage_status==='COMPLETE'?'FULL_MUNICIPAL_COVERAGE':'PARTIAL_MUNICIPAL_COVERAGE';
      snap.coverage_status=coverageStatus;
      snap.municipal_grid_cells=gridRes.municipalCells;
      snap.covered_grid_cells=gridRes.coveredCells;
      snap.coverage_ratio=gridRes.coverageRatioPct/100;
      snap.road_query_bbox=municipalBbox;
      snap.road_geometry_bbox=gridRes.roadGeometryBbox;
      // 9. Validate dataset contract
      const contract = DatasetContractValidator.validate(cityId, snap, boundary, roadRes);

      // 10. Cache & persist
      CitySnapshotService.saveSnapshot(snap);

      // 11. Return coverage status
      console.log(`[FutureCityPipeline] Road provisioning for '${cityId}' COMPLETE. Status: ${coverageStatus} (${gridRes.coverageRatioPct}% grid coverage).`);
      return {
        success: true,
        city_id: cityId,
        coverage_status: coverageStatus,
        snapshot: snap,
        contract
      };
    }

    // Fallback: If no prepared snapshot roads existed, build via CityDataFusionEngine
    try {
      const snap = await CitySnapshotService.buildAndPersistSnapshot(cityId, cityEntry?.display_name);
      const contract = DatasetContractValidator.validate(cityId, snap, boundary, null);
      return {
        success: true,
        city_id: cityId,
        coverage_status: snap.coverage_status || 'FULL_MUNICIPAL_COVERAGE',
        snapshot: snap,
        contract
      };
    } catch (err: any) {
      return {
        success: false,
        city_id: cityId,
        coverage_status: 'REVIEW_REQUIRED',
        error: err.message
      };
    }
  }
}

export async function prepareMunicipalRoadSnapshot(city_id: string) {
  return FutureCityPipeline.prepareMunicipalRoadSnapshot(city_id);
}
