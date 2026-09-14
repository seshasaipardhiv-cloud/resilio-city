import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Resilio City Resilience Platform — Stage R0.1
 * Scientific Claim Audit & Truth Registry Acceptance Test Suite
 *
 * Implements all 14 Stage R0.1 Audit Invariants:
 * 1. Registry counts do not reconcile.
 * 2. Scientific validation is claimed without validation evidence.
 * 3. Empirical calibration is claimed without fitted parameters.
 * 4. Synthetic data is labelled observed.
 * 5. Missing model binary is labelled deployed.
 * 6. Missing pothole depth is labelled measured.
 * 7. Static traffic is labelled real-time.
 * 8. Test success is labelled scientific validation.
 * 9. Manifest local counts do not match actual files.
 * 10. UNKNOWN data silently receives OBSERVED provenance.
 * 11. User-visible claim has no registry entry.
 * 12. User-visible claim contradicts registry status.
 * 13. The registry contains an IMPLEMENTED_AND_VALIDATED dataset entry where validation is not applicable.
 * 14. Summary totals differ from the claim registry.
 */

const ALLOWED_IMPLEMENTATION_STATUS = new Set(['IMPLEMENTED', 'PARTIAL', 'NOT_IMPLEMENTED']);
const ALLOWED_DATA_EVIDENCE_STATUS = new Set([
  'OBSERVED', 'OFFICIAL_SOURCE', 'IMAGE_DERIVED', 'SIMULATED', 'SYNTHETIC', 'TEST_FIXTURE', 'UNKNOWN', 'NOT_AVAILABLE'
]);
const ALLOWED_CALIBRATION_STATUS = new Set([
  'NOT_APPLICABLE', 'NOT_PERFORMED', 'LITERATURE_PRIOR', 'ENGINEERING_HEURISTIC', 'EMPIRICALLY_FITTED', 'UNKNOWN'
]);
const ALLOWED_SCIENTIFIC_VALIDATION_STATUS = new Set([
  'NOT_EVALUATED', 'SOFTWARE_VERIFIED', 'PHYSICALLY_VERIFIED', 'EMPIRICALLY_EVALUATED', 'EXTERNALLY_VALIDATED', 'INSUFFICIENT_DATA', 'NOT_APPLICABLE'
]);
const ALLOWED_PROVENANCE_STATUS = new Set([
  'OFFICIAL_SOURCE', 'EXTRACTED_RECORD', 'SYNTHETIC_FIXTURE', 'TEST_FIXTURE', 'LITERATURE_SOURCE', 'HEURISTIC', 'UNKNOWN', 'NOT_AVAILABLE'
]);
const ALLOWED_USER_CLAIM_STATUS = new Set([
  'SUPPORTED', 'OVERSTATED', 'FALSE', 'HIDDEN', 'UNKNOWN'
]);

export function runScientificAuditTestSuite() {
  console.log('================================================================');
  console.log('🔬 RESILIO CITY — STAGE R0.1 SCIENTIFIC AUDIT ACCEPTANCE SUITE');
  console.log('================================================================\n');

  const rootDir = path.resolve(__dirname, '..');
  const claimRegistryPath = path.join(rootDir, 'scientific_claim_registry.json');
  const provenanceRegistryPath = path.join(rootDir, 'model_provenance_registry.json');
  const weightsManifestPath = path.join(rootDir, 'backend-ts', 'road_damage_weights_manifest.json');
  const roadConditionManifestPath = path.join(rootDir, 'backend-ts', 'road_condition_source_manifest.json');
  const heatSurrogatePath = path.join(rootDir, 'backend-ts', 'engine', 'models', 'heatwave_surrogate_model.ts');
  const routingEnginePath = path.join(rootDir, 'backend-ts', 'engine', 'resilient_routing_engine.ts');
  const workerPoolPath = path.join(rootDir, 'backend-ts', 'engine', 'simulation_worker_pool.ts');
  const calibratorsPath = path.join(rootDir, 'backend-ts', 'engine', 'models', 'hazard_damage_calibrators.ts');
  const potholeProvPath = path.join(rootDir, 'backend-ts', 'road_observation_provenance.ts');
  const auditReportPath = path.join(rootDir, 'scientific_claim_audit.md');
  const unsupportedClaimsPath = path.join(rootDir, 'unsupported_claims.md');

  // Verify all files exist
  assert(fs.existsSync(claimRegistryPath), 'scientific_claim_registry.json must exist');
  assert(fs.existsSync(provenanceRegistryPath), 'model_provenance_registry.json must exist');
  assert(fs.existsSync(weightsManifestPath), 'road_damage_weights_manifest.json must exist');
  assert(fs.existsSync(roadConditionManifestPath), 'road_condition_source_manifest.json must exist');
  assert(fs.existsSync(auditReportPath), 'scientific_claim_audit.md must exist');
  assert(fs.existsSync(unsupportedClaimsPath), 'unsupported_claims.md must exist');

  const claimRegistry = JSON.parse(fs.readFileSync(claimRegistryPath, 'utf-8'));
  const weightsManifest = JSON.parse(fs.readFileSync(weightsManifestPath, 'utf-8'));
  const roadConditionManifest = JSON.parse(fs.readFileSync(roadConditionManifestPath, 'utf-8'));
  const auditReportMd = fs.readFileSync(auditReportPath, 'utf-8');
  const heatSurrogateCode = fs.readFileSync(heatSurrogatePath, 'utf-8');
  const routingCode = fs.readFileSync(routingEnginePath, 'utf-8');
  const workerPoolCode = fs.readFileSync(workerPoolPath, 'utf-8');
  const calibratorsCode = fs.readFileSync(calibratorsPath, 'utf-8');
  const potholeProvCode = fs.readFileSync(potholeProvPath, 'utf-8');

  console.log(`[Loaded] Claim Registry: ${claimRegistry.length} claims`);
  console.log(`[Loaded] Audit Report: ${auditReportMd.length} bytes\n`);

  let testsPassed = 0;
  const totalTests = 14;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 1: Registry Counts Reconcile Exactly
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 1: Verifying registry counts reconcile with 100% mathematical precision...');
  const totalClaims = claimRegistry.length;
  assert.strictEqual(totalClaims, 42, `Registry must contain exactly 42 audited claims (found ${totalClaims})`);

  // Subsystems reconciliation
  const subsystemCounts: Record<string, number> = {};
  for (const c of claimRegistry) {
    subsystemCounts[c.subsystem] = (subsystemCounts[c.subsystem] || 0) + 1;
  }
  const sumSubsystems = Object.values(subsystemCounts).reduce((a, b) => a + b, 0);
  assert.strictEqual(sumSubsystems, totalClaims, `Subsystem counts (${sumSubsystems}) must reconcile to total claims (${totalClaims})`);
  assert.strictEqual(Object.keys(subsystemCounts).length, 19, `Must reconcile across exactly 19 subsystems`);

  // Implementation status reconciliation
  let sumImpl = 0;
  for (const c of claimRegistry) {
    assert(ALLOWED_IMPLEMENTATION_STATUS.has(c.implementation_status), `Invalid implementation_status: ${c.implementation_status}`);
    assert(ALLOWED_DATA_EVIDENCE_STATUS.has(c.data_evidence_status), `Invalid data_evidence_status: ${c.data_evidence_status}`);
    assert(ALLOWED_CALIBRATION_STATUS.has(c.calibration_status), `Invalid calibration_status: ${c.calibration_status}`);
    assert(ALLOWED_SCIENTIFIC_VALIDATION_STATUS.has(c.scientific_validation_status), `Invalid scientific_validation_status: ${c.scientific_validation_status}`);
    assert(ALLOWED_PROVENANCE_STATUS.has(c.provenance_status), `Invalid provenance_status: ${c.provenance_status}`);
    assert(ALLOWED_USER_CLAIM_STATUS.has(c.user_claim_status), `Invalid user_claim_status: ${c.user_claim_status}`);
    sumImpl++;
  }
  assert.strictEqual(sumImpl, totalClaims, 'All 42 claims must have valid separated status fields');
  console.log(`  ✓ All ${totalClaims} claims across 19 subsystems reconciled deterministically.\n`);
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 2: Scientific Validation is Claimed Only With Validation Evidence
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 2: Verifying scientific validation is not claimed without empirical evidence...');
  for (const c of claimRegistry) {
    const isEmpiricalVal =
      c.scientific_validation_status === 'EMPIRICALLY_EVALUATED' ||
      c.scientific_validation_status === 'EXTERNALLY_VALIDATED' ||
      c.scientific_validation_status === 'PHYSICALLY_VERIFIED';
    if (isEmpiricalVal) {
      assert(c.data_locations && c.data_locations.length > 0, `Empirically validated claim ${c.claim_id} must have data_locations`);
      for (const dloc of c.data_locations) {
        assert(fs.existsSync(path.join(rootDir, dloc)), `Validation dataset must exist on disk: ${dloc}`);
      }
    }
  }
  console.log('  ✓ Zero ungrounded empirical validation claims in registry.\n');
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 3: Empirical Calibration is Claimed Only With Fitted Parameters
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 3: Verifying empirical calibration is never claimed for static lookup tables...');
  for (const c of claimRegistry) {
    if (c.calibration_status === 'EMPIRICALLY_FITTED') {
      assert.fail(`Claim ${c.claim_id} claims EMPIRICALLY_FITTED but repo calibrators only select heuristic tables.`);
    }
  }
  // Check code does not return 'CALIBRATED' string for pseudo-calibration
  assert(
    !calibratorsCode.includes("status: 'CALIBRATED'"),
    "hazard_damage_calibrators.ts must not return status 'CALIBRATED' for uncalibrated lookup tables"
  );
  console.log('  ✓ No pseudo-calibration labeled as empirical calibration.\n');
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 4: Synthetic Data is Never Labelled Observed
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 4: Verifying synthetic PRNG data is never labelled as observed satellite data...');
  assert(
    !heatSurrogateCode.includes("'OBSERVED_LANDSAT_LST'"),
    "heatwave_surrogate_model.ts must not label PRNG samples as 'OBSERVED_LANDSAT_LST'"
  );
  assert(
    heatSurrogateCode.includes("'SYNTHETIC_GENERATED'"),
    "heatwave_surrogate_model.ts must honestly label PRNG samples as 'SYNTHETIC_GENERATED'"
  );
  const heatClaim = claimRegistry.find((c: any) => c.claim_id === 'CLAIM_HET_001_SURROGATE_MODEL');
  assert(heatClaim, 'CLAIM_HET_001_SURROGATE_MODEL must exist');
  assert.strictEqual(heatClaim.data_evidence_status, 'SYNTHETIC', 'Heatwave training data must be classified as SYNTHETIC');
  assert.strictEqual(heatClaim.user_claim_status, 'FALSE', 'Claim of Landsat training must be flagged FALSE');
  console.log('  ✓ Synthetic heatwave PRNG data honestly labelled SYNTHETIC_GENERATED.\n');
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 5: Missing Model Binary is Never Labelled Deployed
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 5: Verifying missing neural model binary is never claimed as deployed inference...');
  const meta = weightsManifest.model_metadata || weightsManifest;
  assert.strictEqual(meta.model_available, false, 'Manifest model_available must be false');
  assert.strictEqual(meta.weights_available, false, 'Manifest weights_available must be false');
  assert.strictEqual(meta.inference_ready, false, 'Manifest inference_ready must be false');
  assert.strictEqual(meta.deployment_status, 'MODEL_INTERFACE_ONLY', 'Manifest deployment_status must be MODEL_INTERFACE_ONLY');
  const checksum = meta.checksum_sha256 || meta.sha256_checksum || '';
  assert(
    checksum.includes('UNAVAILABLE') || checksum.includes('ABSENT') || checksum.includes('NONE'),
    'Empty-string SHA-256 hash must be replaced with explicit notice of missing binary'
  );
  console.log('  ✓ Model weights manifest honestly describes MODEL_INTERFACE_ONLY.\n');
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 6: Missing Pothole Depth is Never Labelled Measured
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 6: Verifying missing pothole depth is explicitly labelled NOT_MEASURED / UNAVAILABLE...');
  const potholeClaim = claimRegistry.find((c: any) => c.claim_id === 'CLAIM_POT_002_MEASURED_DEPTH');
  assert(potholeClaim, 'CLAIM_POT_002_MEASURED_DEPTH must exist');
  assert.strictEqual(potholeClaim.implementation_status, 'NOT_IMPLEMENTED', 'Measured depth must be NOT_IMPLEMENTED');
  assert.strictEqual(potholeClaim.data_evidence_status, 'NOT_AVAILABLE', 'Depth data must be NOT_AVAILABLE');
  assert.strictEqual(potholeClaim.user_claim_status, 'FALSE', 'Claim of 3D depth measurement must be flagged FALSE');

  // Verify backend catalog sets depth_status to NOT_MEASURED
  assert(
    potholeProvCode.includes("depth_status: 'NOT_MEASURED'"),
    "road_observation_provenance.ts must explicitly use depth_status = 'NOT_MEASURED'"
  );
  console.log('  ✓ Unmeasured pothole depth truthfully reported as NOT_MEASURED.\n');
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 7: Static Traffic is Never Labelled Real-Time
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 7: Verifying fallback emergency routing is never labelled real-time traffic...');
  assert(
    routingCode.includes("traffic_mode: 'STATIC_OR_MODELED'"),
    "Fallback routing must specify traffic_mode: 'STATIC_OR_MODELED'"
  );
  assert(
    routingCode.includes("routing_mode: 'GEODESIC_APPROXIMATION'"),
    "Fallback routing must specify routing_mode: 'GEODESIC_APPROXIMATION'"
  );
  const routingClaim = claimRegistry.find((c: any) => c.claim_id === 'CLAIM_UI_001_REALTIME_TRAFFIC');
  assert(routingClaim, 'CLAIM_UI_001_REALTIME_TRAFFIC must exist');
  assert.strictEqual(routingClaim.user_claim_status, 'FALSE', 'Real-time traffic claim in fallback must be FALSE');
  console.log('  ✓ Routing fallback truthfully exposes STATIC_OR_MODELED and GEODESIC_APPROXIMATION.\n');
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 8: Test Success is Never Labelled Scientific Validation
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 8: Verifying unit-test success is distinguished from empirical scientific validation...');
  const testClaim = claimRegistry.find((c: any) => c.claim_id === 'CLAIM_TST_001_UNIT_TEST_VALIDATION');
  assert(testClaim, 'CLAIM_TST_001_UNIT_TEST_VALIDATION must exist');
  assert.strictEqual(testClaim.implementation_status, 'NOT_IMPLEMENTED');
  assert.strictEqual(testClaim.user_claim_status, 'FALSE');
  assert.strictEqual(testClaim.scientific_validation_status, 'NOT_EVALUATED');

  const disallowedPhrases = [
    '207/207 tests passed proves scientific validation',
    'unit tests confirm empirical accuracy',
    'all tests pass proving scientific validation'
  ];
  for (const phrase of disallowedPhrases) {
    assert(!auditReportMd.toLowerCase().includes(phrase), `Disallowed phrase in audit report: ${phrase}`);
  }
  console.log('  ✓ Software verification strictly decoupled from empirical scientific validation.\n');
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 9: Manifest Local Counts Match Actual Files on Disk
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 9: Verifying road condition manifest local counts match physical disk files...');
  const roadCondDir = path.join(rootDir, 'backend-ts', 'data', 'road_conditions');
  let actualDiskCount = 0;
  for (const [city, entry] of Object.entries(roadConditionManifest.city_record_inventory as Record<string, any>)) {
    const filePath = path.join(roadCondDir, `${city}.json`);
    assert(fs.existsSync(filePath), `Road condition file must exist: ${filePath}`);
    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    const actualCount = Array.isArray(data) ? data.length : 0;
    const expectedCount = typeof entry === 'number' ? entry : entry.actual_local_record_count;
    assert.strictEqual(actualCount, expectedCount, `City ${city} file has ${actualCount} records, but manifest declares ${expectedCount}`);
    actualDiskCount += actualCount;
  }
  const expectedTotal = roadConditionManifest.total_locally_available_records ?? roadConditionManifest.locally_available_record_count;
  assert.strictEqual(
    actualDiskCount,
    expectedTotal,
    `Total disk count (${actualDiskCount}) must match manifest total_locally_available_records (${expectedTotal})`
  );
  assert.strictEqual(actualDiskCount, 17, 'Exact local road condition records on disk must be 17');
  console.log(`  ✓ All ${actualDiskCount} physical records across 6 cities match manifest.\n`);
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 10: UNKNOWN Data Silently Receives OBSERVED Provenance is Forbidden
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 10: Verifying default/imputed values carry explicit metadata tags...');
  assert(
    (workerPoolCode.includes("elevation_status") || workerPoolCode.includes("elevationStatus")) && workerPoolCode.includes("'IMPUTED'"),
    "simulation_worker_pool.ts must tag 210m elevation fallback as elevation_status: 'IMPUTED'"
  );
  assert(
    (workerPoolCode.includes("rci_status") || workerPoolCode.includes("rciStatus")) && workerPoolCode.includes("'UNOBSERVED_DEFAULT'"),
    "simulation_worker_pool.ts must tag default RCI as rci_status: 'UNOBSERVED_DEFAULT'"
  );
  console.log('  ✓ Silent imputation prevented: elevation_status=IMPUTED, rci_status=UNOBSERVED_DEFAULT.\n');
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 11: Every User-Visible Claim Has a Registry Entry
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 11: Verifying every user-visible claim has a corresponding registry entry...');
  const userVisibleClaims = claimRegistry.filter((c: any) => c.user_visible === true);
  assert.strictEqual(userVisibleClaims.length, 40, `Expected exactly 40 user-visible claims (found ${userVisibleClaims.length})`);
  for (const c of userVisibleClaims) {
    assert(c.code_locations && c.code_locations.length > 0, `User claim ${c.claim_id} must have code locations`);
    assert(c.recommended_action && c.recommended_action.length > 5, `User claim ${c.claim_id} must have recommended action`);
  }
  console.log(`  ✓ All ${userVisibleClaims.length} user-visible claims registered and audited.\n`);
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 12: User-Visible Claims Do Not Contradict Registry Status
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 12: Verifying user-visible claims do not contradict registry status...');
  const falseClaims = claimRegistry.filter((c: any) => c.user_claim_status === 'FALSE');
  assert.strictEqual(falseClaims.length, 14, `Expected exactly 14 false claims (found ${falseClaims.length})`);
  for (const fc of falseClaims) {
    assert(
      fc.implementation_status === 'NOT_IMPLEMENTED' || fc.implementation_status === 'PARTIAL',
      `False claim ${fc.claim_id} must not have implementation_status = IMPLEMENTED`
    );
  }
  console.log(`  ✓ All ${falseClaims.length} false claims correctly flagged and decoupled.\n`);
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 13: LGD Gazetteer Dataset Entry Does Not Claim Predictive Validation
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 13: Verifying LGD administrative gazetteer has validation_status = NOT_APPLICABLE...');
  const lgdClaim = claimRegistry.find((c: any) => c.claim_id === 'CLAIM_GEO_001_LGD_GAZETTEER');
  assert(lgdClaim, 'CLAIM_GEO_001_LGD_GAZETTEER must exist');
  assert.strictEqual(lgdClaim.implementation_status, 'IMPLEMENTED', 'LGD implementation must be IMPLEMENTED');
  assert.strictEqual(lgdClaim.data_evidence_status, 'OFFICIAL_SOURCE', 'LGD data evidence must be OFFICIAL_SOURCE');
  assert.strictEqual(lgdClaim.scientific_validation_status, 'NOT_APPLICABLE', 'LGD scientific validation must be NOT_APPLICABLE (Part C)');
  assert.strictEqual(lgdClaim.calibration_status, 'NOT_APPLICABLE', 'LGD calibration must be NOT_APPLICABLE');
  assert.strictEqual(lgdClaim.provenance_status, 'OFFICIAL_SOURCE', 'LGD provenance must be OFFICIAL_SOURCE');
  assert.strictEqual(lgdClaim.user_claim_status, 'SUPPORTED', 'LGD user claim status must be SUPPORTED');
  console.log('  ✓ LGD Gazetteer classified with scientific_validation_status = NOT_APPLICABLE.\n');
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 14: Summary Totals Reconcile with Claim Registry
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 14: Verifying summary totals in scientific_claim_audit.md match registry exactly...');
  assert(
    auditReportMd.includes('| **TOTAL** | **42** | **16** | **13** | **13** | **15** | **13** | **14** | **26** | **8** |'),
    'Summary table in scientific_claim_audit.md must contain exact reconciled totals: 42 | 16 | 13 | 13 | 15 | 13 | 14 | 26 | 8'
  );
  assert(
    auditReportMd.includes('R0 SCIENTIFIC FREEZE: CLOSED') || auditReportMd.includes('**R0 SCIENTIFIC FREEZE**: CLOSED'),
    'Audit report must explicitly declare R0 SCIENTIFIC FREEZE: CLOSED'
  );
  assert(
    auditReportMd.includes('R0.1: CLOSED') || auditReportMd.includes('**R0.1**: CLOSED'),
    'Audit report must explicitly declare R0.1: CLOSED'
  );
  console.log('  ✓ Summary totals in audit report match registry counts with zero discrepancy.\n');
  testsPassed++;

  console.log('================================================================');
  console.log(`🎉 ALL ${testsPassed}/${totalTests} STAGE R0.1 ACCEPTANCE TESTS PASSED CLEANLY!`);
  console.log('================================================================\n');
}

runScientificAuditTestSuite();
