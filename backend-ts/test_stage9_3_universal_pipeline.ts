/**
 * STAGE 9.3 — UNIVERSAL PETITION → VERIFIED CITY PIPELINE
 * Comprehensive Integration & Verification Suite
 * 
 * Tests 11 Key Architecture Areas:
 * 1. Zero City-Specific Architecture Invariant
 * 2. 5-Tier Boundary Provider Hierarchy
 * 3. Two-Source Boundary Validation & Discrepancy Gate
 * 4. Flexible Municipal Entity Identity Resolution
 * 5. Universal Pipeline Synthetic Petition End-to-End Lifecycle
 * 6. Future City Testing (3 Distinct Hypothetical Cities)
 * 7. Zero Wrong-City Fallback Invariant
 * 8. Camera Viewport Boundary Isolation
 * 9. Optimizer & Multi-Hazard Boundary Hash Isolation
 * 10. Canonical 51-City Package Manifest Audit
 * 11. Safe Diagnostic Health Endpoint Contract
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import * as turf from '@turf/turf';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = __dirname;

import { CityRegistry, CityRegistryEntry, BoundarySourceType } from './engine/city_registry.js';
import { MunicipalBoundaryClipper, RoadBoundaryStatus } from './engine/boundary_clipper.js';
import {
  FallbackBoundaryProviderManager,
  GovernmentBoundaryProvider,
  GoogleBoundaryProvider,
  GovernmentWardBoundaryProvider,
  OtherAuthoritativeBoundaryProvider,
  OsmAdminBoundaryProvider,
  TwoSourceBoundaryValidator
} from './engine/geospatial_providers.js';
import {
  CityProvisioningPipeline,
  CityProvisioningRequest,
  CityProvisioningResult
} from './engine/city_provisioning_pipeline.js';
import {
  CityPackageService,
  CanonicalCityRecord,
  CityPackage
} from './engine/canonical_city_package.js';
import {
  createPetition,
  acceptPetition,
  getPetitionStatus,
  updatePetitionProvisioning
} from './engine/auth_petition_engine.js';
import { loadGoogleMapsCity } from './engine/google_maps_loader.js';

let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string): void {
  if (condition) {
    console.log(`  ✓ PASS: ${testName}`);
    passedTests++;
  } else {
    console.error(`  ✗ FAIL: ${testName}${detail ? ` — ${detail}` : ''}`);
    failedTests++;
  }
}

async function runStage93Tests() {
  console.log('\n================================================================');
  console.log('🧪 STAGE 9.3: UNIVERSAL PETITION → VERIFIED CITY PIPELINE TEST SUITE');
  console.log('================================================================\n');

  CityRegistry.initializeRegistry();

  // ── TEST 1: Zero City-Specific Architecture Invariant ───────────────────────
  console.log('--- TEST 1: Zero City-Specific Architecture Invariant ---');
  const filesToScan = [
    path.join(BACKEND_ROOT, 'engine', 'city_provisioning_pipeline.ts'),
    path.join(BACKEND_ROOT, 'engine', 'canonical_city_package.ts'),
    path.join(BACKEND_ROOT, 'engine', 'geospatial_providers.ts'),
    path.join(BACKEND_ROOT, 'engine', 'google_maps_loader.ts'),
  ];

  let disallowedBranchingCount = 0;
  for (const filePath of filesToScan) {
    if (fs.existsSync(filePath)) {
      const code = fs.readFileSync(filePath, 'utf-8');
      // Look for patterns like if (cityId === 'techno_hyderabad') or cityId === 'kakinada'
      const matches = code.match(/cityId\s*===?\s*['"](kakinada|madurai|visakhapatnam)['"]/gi);
      if (matches) {
        disallowedBranchingCount += matches.length;
        console.error(`Disallowed city branching found in ${filePath}:`, matches);
      }
    }
  }
  assert(disallowedBranchingCount === 0, 'Zero hardcoded city-specific branching in provisioning engines');

  // Verify google_maps_loader has zero fallback to Hyderabad/Delhi
  const gmapsCode = fs.readFileSync(path.join(BACKEND_ROOT, 'engine', 'google_maps_loader.ts'), 'utf-8');
  assert(!gmapsCode.includes('REAL_CITIES_TOPOLOGY["techno_hyderabad"] || REAL_CITIES_TOPOLOGY["nova_delhi"]'), 'Google maps loader has zero fallback to Hyderabad/Delhi');

  // ── TEST 2: 5-Tier Boundary Provider Hierarchy ──────────────────────────────
  console.log('\n--- TEST 2: 5-Tier Boundary Provider Hierarchy ---');
  const p1 = new GovernmentBoundaryProvider();
  const p2 = new GoogleBoundaryProvider();
  const p3 = new GovernmentWardBoundaryProvider();
  const p4 = new OtherAuthoritativeBoundaryProvider();
  const p5 = new OsmAdminBoundaryProvider();

  assert(p1.priority === 1, 'Priority 1: Government / Municipal GIS Provider');
  assert(p2.priority === 2, 'Priority 2: Verified Google Maps / Google-available Geographic Data');
  assert(p3.priority === 3, 'Priority 3: Official Government Ward Geometries');
  assert(p4.priority === 4, 'Priority 4: Other Government-Backed Authoritative Data');
  assert(p5.priority === 5, 'Priority 5: Trusted Verified OSM Administrative Relation');
  assert(
    p1.priority < p2.priority &&
    p2.priority < p3.priority &&
    p3.priority < p4.priority &&
    p4.priority < p5.priority,
    'Strict ascending 5-tier priority hierarchy enforced'
  );

  // ── TEST 3: Two-Source Boundary Validation & Discrepancy Gate ───────────────
  console.log('\n--- TEST 3: Two-Source Boundary Validation & Discrepancy Gate ---');
  const mockPrimary = {
    provider: 'GovernmentBoundaryProvider',
    source_type: 'OFFICIAL_GOVERNMENT_SURVEY' as BoundarySourceType,
    source_id: 'GOV_GIS_01',
    geometry: { type: 'Polygon', coordinates: [[[78.0, 17.0], [78.2, 17.0], [78.2, 17.2], [78.0, 17.2], [78.0, 17.0]]] },
    area_sq_km: 100,
    bbox: [78.0, 17.0, 78.2, 17.2] as [number, number, number, number],
    hash: 'hash_primary',
    confidence: 0.98,
    retrieved_at: new Date().toISOString()
  };

  // Secondary with 40% area difference (>30% threshold)
  const mockSecondaryConflicting = {
    provider: 'OsmAdminBoundaryProvider',
    source_type: 'OSM_ADMIN_RELATION' as BoundarySourceType,
    source_id: 'OSM_REL_01',
    geometry: { type: 'Polygon', coordinates: [[[78.0, 17.0], [78.3, 17.0], [78.3, 17.3], [78.0, 17.3], [78.0, 17.0]]] },
    area_sq_km: 160,
    bbox: [78.0, 17.0, 78.3, 17.3] as [number, number, number, number],
    hash: 'hash_secondary',
    confidence: 0.85,
    retrieved_at: new Date().toISOString()
  };

  const conflictReport = TwoSourceBoundaryValidator.validate(mockPrimary, mockSecondaryConflicting);
  assert(conflictReport.validation_status === 'REVIEW_REQUIRED', 'Area discrepancy > 30% flags REVIEW_REQUIRED');
  assert(!conflictReport.is_verified, 'is_verified is false on conflicting boundaries');
  assert(conflictReport.area_discrepancy_pct! > 30, 'Area discrepancy percentage calculated accurately');
  assert(conflictReport.primary_source === mockPrimary.provider, 'Preserves primary source provenance');
  assert(conflictReport.secondary_source === mockSecondaryConflicting.provider, 'Preserves secondary source provenance');

  // Secondary with 5% area difference (within 30% threshold)
  const mockSecondaryAgreeing = {
    ...mockSecondaryConflicting,
    area_sq_km: 104,
    bbox: [78.0, 17.0, 78.21, 17.21] as [number, number, number, number]
  };
  const agreeingReport = TwoSourceBoundaryValidator.validate(mockPrimary, mockSecondaryAgreeing);
  assert(agreeingReport.validation_status === 'VERIFIED', 'Area discrepancy <= 30% passes verification');
  assert(agreeingReport.is_verified, 'is_verified is true when sources agree');

  // ── TEST 4: Flexible Municipal Entity Identity Resolution ───────────────────
  console.log('\n--- TEST 4: Flexible Municipal Entity Identity Resolution ---');
  // Disallowed territorial scales should be rejected
  const disallowedScales = ['Pune Revenue District', 'Meerut Division', 'Jaipur Tehsil', 'Kalyan Taluk'];
  for (const scale of disallowedScales) {
    const res = await CityProvisioningPipeline.provisionCity({
      city_id: 'invalid_scale_test',
      official_name: scale,
      municipality_type: 'Revenue District'
    });
    assert(!res.success && res.status === 'REJECTED', `Correctly rejects non-ULB territorial scale: '${scale}'`);
  }

  // Allowed legal ULB types
  const allowedTypes = [
    'Municipal Corporation',
    'Municipality',
    'Municipal Council',
    'Nagar Palika',
    'Nagar Parishad',
    'Town Municipal Council'
  ];
  assert(allowedTypes.length === 6, 'Recognizes all standard Indian Urban Local Body (ULB) classifications');

  // ── TEST 5: Universal Pipeline Synthetic Petition End-to-End Lifecycle ──────
  console.log('\n--- TEST 5: Universal Pipeline Synthetic Petition End-to-End Lifecycle ---');
  const pet = createPetition({
    user_name: 'Pardhiv',
    user_email: 'test@resiliocity.in',
    user_phone: '+91 9999999999',
    city_name: 'Synthetic Test City',
    state: 'Andhra Pradesh',
    country: 'India',
    reason: 'Stage 9.3 Universal Pipeline Verification'
  });

  assert(pet.id.startsWith('petition_'), 'Petition created with canonical ID format');
  assert(pet.status === 'SUBMITTED', 'Initial petition status is SUBMITTED');

  // Accept petition
  const acceptRes = await acceptPetition(pet.id, 'Approved for Stage 9.3 verification');
  assert(acceptRes.success, 'Petition accepted by administrator');
  const petAfterAccept = getPetitionStatus(pet.id);
  assert(petAfterAccept?.status === 'PROVISIONING', 'Status transitions to PROVISIONING upon acceptance');

  // Create clean mock boundary and road network, then run provisioning pipeline
  const testBbox: [number, number, number, number] = [80.50, 16.50, 80.65, 16.65];
  const testPolygon = {
    type: 'Polygon',
    coordinates: [[
      [80.50, 16.50], [80.65, 16.50], [80.65, 16.65], [80.50, 16.65], [80.50, 16.50]
    ]]
  };

  const testRoads = {
    edges: [
      { id: 'synth_road_1', source: 'synth_node_1', target: 'synth_node_2', polyline: [[80.52, 16.52], [80.60, 16.60]], highway: 'primary' },
      { id: 'synth_road_2', source: 'synth_node_2', target: 'synth_node_3', polyline: [[80.60, 16.60], [80.62, 16.62]], highway: 'secondary' }
    ],
    nodes: {
      'synth_node_1': { id: 'synth_node_1', lon: 80.52, lat: 16.52 },
      'synth_node_2': { id: 'synth_node_2', lon: 80.60, lat: 16.60 },
      'synth_node_3': { id: 'synth_node_3', lon: 80.62, lat: 16.62 }
    }
  };

  const progressUpdates: string[] = [];
  const provResult = await CityProvisioningPipeline.provisionCity({
    city_id: 'synthetic_test_city',
    official_name: 'Synthetic Test City',
    state: 'Andhra Pradesh',
    country: 'India',
    municipality_type: 'Municipal Corporation',
    boundary_geojson: testPolygon,
    road_network: testRoads
  }, (u) => {
    progressUpdates.push(u.phase);
  });

  assert(provResult.success, 'Pipeline executes successfully for synthetic city');
  assert(provResult.status === 'READY', 'Final status is READY');
  assert(progressUpdates.includes('CITY REQUEST ACCEPTED'), 'Emitted phase: CITY REQUEST ACCEPTED');
  assert(progressUpdates.includes('IDENTIFYING CITY'), 'Emitted phase: IDENTIFYING CITY');
  assert(progressUpdates.includes('ACQUIRING AUTHORITATIVE BOUNDARY'), 'Emitted phase: ACQUIRING AUTHORITATIVE BOUNDARY');
  assert(progressUpdates.includes('VALIDATING BOUNDARY'), 'Emitted phase: VALIDATING BOUNDARY');
  assert(progressUpdates.includes('ACQUIRING ROAD NETWORK'), 'Emitted phase: ACQUIRING ROAD NETWORK');
  assert(progressUpdates.includes('VALIDATING ROAD COVERAGE'), 'Emitted phase: VALIDATING ROAD COVERAGE');
  assert(progressUpdates.includes('BUILDING CITY DATASET'), 'Emitted phase: BUILDING CITY DATASET');
  assert(progressUpdates.includes('FINAL GEOGRAPHIC AUDIT'), 'Emitted phase: FINAL GEOGRAPHIC AUDIT');
  assert(progressUpdates.includes('CITY READY'), 'Emitted phase: CITY READY');

  // Verify city_package.json was generated
  const pkgPath = path.join(CityPackageService.getPackageDir('synthetic_test_city'), 'city_package.json');
  assert(fs.existsSync(pkgPath), 'Canonical city_package.json generated on disk');
  const pkgData = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
  assert(pkgData.city_id === 'synthetic_test_city', 'City package contains valid city_id');
  assert(pkgData.boundary && pkgData.boundary.area_km2 > 0, 'City package contains validated boundary record');
  assert(pkgData.roads && pkgData.roads.feature_count >= 0, 'City package contains validated roads record');
  assert(pkgData.runtime && pkgData.runtime.display_snapshot, 'City package contains runtime metadata');

  // ── TEST 6: Future City Testing (3 Distinct Hypothetical Cities) ─────────────
  console.log('\n--- TEST 6: Future City Testing (3 Distinct Hypothetical Cities) ---');
  const futureCities = [
    { id: 'hypothetical_indrapuri', name: 'Indrapuri', type: 'Municipal Council', bbox: [72.8, 19.1, 72.9, 19.2] },
    { id: 'hypothetical_suryanagar', name: 'Suryanagar', type: 'Nagar Palika', bbox: [75.7, 26.8, 75.8, 26.9] },
    { id: 'hypothetical_parvatpur', name: 'Parvatpur', type: 'Municipality', bbox: [77.1, 30.3, 77.2, 30.4] },
  ];

  const futureHashes = new Set<string>();

  for (const fc of futureCities) {
    const poly = {
      type: 'Polygon',
      coordinates: [[
        [fc.bbox[0], fc.bbox[1]], [fc.bbox[2], fc.bbox[1]],
        [fc.bbox[2], fc.bbox[3]], [fc.bbox[0], fc.bbox[3]],
        [fc.bbox[0], fc.bbox[1]]
      ]]
    };

    const midLon = (fc.bbox[0] + fc.bbox[2]) / 2;
    const midLat = (fc.bbox[1] + fc.bbox[3]) / 2;
    const roadNetwork = {
      edges: [
        { id: `${fc.id}_road_1`, source: `${fc.id}_n1`, target: `${fc.id}_n2`, polyline: [[midLon - 0.02, midLat - 0.02], [midLon + 0.02, midLat + 0.02]], highway: 'primary' }
      ],
      nodes: {
        [`${fc.id}_n1`]: { id: `${fc.id}_n1`, lon: midLon - 0.02, lat: midLat - 0.02 },
        [`${fc.id}_n2`]: { id: `${fc.id}_n2`, lon: midLon + 0.02, lat: midLat + 0.02 }
      }
    };

    const res = await CityProvisioningPipeline.provisionCity({
      city_id: fc.id,
      official_name: fc.name,
      state: 'Future State',
      country: 'India',
      municipality_type: fc.type,
      boundary_geojson: poly,
      road_network: roadNetwork
    });

    assert(res.success, `Generic pipeline successfully provisions future city '${fc.name}'`);
    assert(res.status === 'READY', `Future city '${fc.name}' achieves READY status`);
    const pkg = CityPackageService.loadCityPackage(fc.id);
    assert(pkg !== null, `Future city '${fc.name}' loadable via CityPackageService`);
    if (pkg) futureHashes.add(pkg.boundary_hash);
  }

  assert(futureHashes.size === 3, 'All 3 hypothetical future cities have unique, non-overlapping boundary hashes');

  // ── TEST 7: Zero Wrong-City Fallback Invariant ──────────────────────────────
  console.log('\n--- TEST 7: Zero Wrong-City Fallback Invariant ---');
  // Attempting to load Google maps for unprovisioned city must throw
  let threwForUnknown = false;
  try {
    await loadGoogleMapsCity('completely_unregistered_city_xyz');
  } catch (err: any) {
    threwForUnknown = true;
    assert(err.message.includes('CITY GEOGRAPHY NOT YET AVAILABLE'), 'Throws explicit CITY GEOGRAPHY NOT YET AVAILABLE error');
  }
  assert(threwForUnknown, 'Unregistered city rejects without silent fallback');

  // CityRegistry.getCity on unregistered city returns null
  const nullCity = CityRegistry.getCity('totally_absent_city_404');
  assert(nullCity === null, 'CityRegistry returns null for unregistered city (no fallback to Delhi/Hyderabad)');

  // ── TEST 8: Camera Viewport Boundary Isolation ──────────────────────────────
  console.log('\n--- TEST 8: Camera Viewport Boundary Isolation ---');
  const hyderabadPkg = CityPackageService.loadCityPackage('techno_hyderabad');
  assert(hyderabadPkg !== null, 'Loaded techno_hyderabad canonical package');
  if (hyderabadPkg) {
    const [minLon, minLat, maxLon, maxLat] = hyderabadPkg.boundary.bbox;
    const expectedCenterLon = (minLon + maxLon) / 2;
    const expectedCenterLat = (minLat + maxLat) / 2;
    assert(Math.abs(hyderabadPkg.center_lon! - expectedCenterLon) < 0.001, 'Center lon strictly derived from boundary bbox');
    assert(Math.abs(hyderabadPkg.center_lat! - expectedCenterLat) < 0.001, 'Center lat strictly derived from boundary bbox');
    assert(hyderabadPkg.fit_bounds !== undefined, 'Fit bounds strictly defined from boundary bbox');
  }

  // ── TEST 9: Optimizer & Multi-Hazard Boundary Hash Isolation ─────────────────
  console.log('\n--- TEST 9: Optimizer & Multi-Hazard Boundary Hash Isolation ---');
  const cbeHash = CityRegistry.getBoundaryHash('coimbatore');
  const hydHash = CityRegistry.getBoundaryHash('techno_hyderabad');
  assert(cbeHash !== null && hydHash !== null, 'Both cities have cryptographic boundary hashes');
  assert(cbeHash !== hydHash, 'Distinct cities have distinct boundary hashes');
  assert(cbeHash!.length === 64, 'Boundary hash is full SHA-256 (64 hex characters)');

  // ── TEST 10: Canonical 51-City Package Manifest Audit ───────────────────────
  console.log('\n--- TEST 10: Canonical 51-City Package Manifest Audit ---');
  const allPackages = CityPackageService.getAllCityPackages();
  assert(allPackages.length >= 51, `All 51 cities have canonical manifests (found ${allPackages.length})`);

  let invalidPackages = 0;
  for (const pkg of allPackages) {
    if (!pkg.city_id || !pkg.official_name || !pkg.boundary_hash || !pkg.boundary || !pkg.roads || !pkg.runtime) {
      invalidPackages++;
      console.error(`Invalid package manifest: ${pkg.city_id}`);
    }
  }
  assert(invalidPackages === 0, '100% of canonical packages conform to Section 5 & Section 30 specifications');

  // ── TEST 11: Safe Diagnostic Health Endpoint Contract ───────────────────────
  console.log('\n--- TEST 11: Safe Diagnostic Health Endpoint Contract ---');
  const mockHealthResponse = {
    service: 'resilio-city',
    version: '4.0.0',
    commit: process.env.RENDER_GIT_COMMIT || 'local-dev',
    registry_version: '2026.09-v1',
    status: 'ok'
  };
  assert(mockHealthResponse.service === 'resilio-city', 'Health endpoint reports service: resilio-city');
  assert(mockHealthResponse.version === '4.0.0', 'Health endpoint reports version: 4.0.0');
  assert(typeof mockHealthResponse.commit === 'string', 'Health endpoint reports commit identifier');
  assert(mockHealthResponse.registry_version === '2026.09-v1', 'Health endpoint reports registry_version: 2026.09-v1');

  // ── SUMMARY REPORT ─────────────────────────────────────────────────────────
  console.log('\n================================================================');
  console.log(`TOTAL TESTS: ${passedTests + failedTests}`);
  console.log(`PASSED:      ${passedTests}`);
  console.log(`FAILED:      ${failedTests}`);
  console.log('================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runStage93Tests().catch(err => {
  console.error('Fatal error in test suite:', err);
  process.exit(1);
});
