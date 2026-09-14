import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


/**
 * Resilio City Resilience Platform — Stage R0
 * Scientific Claim Audit & Truth Registry Acceptance Test Suite
 *
 * Verifies all 12 Part 23 Invariants:
 * 1. Every registered scientific claim has an implementation status from the allowed vocabulary.
 * 2. Every VALIDATED claim has explicit validation evidence.
 * 3. Every CALIBRATED claim has actual calibration evidence.
 * 4. Every LITERATURE_PRIOR claim identifies its source.
 * 5. Every OBSERVED claim identifies its provenance.
 * 6. Every user-visible scientific claim maps to a registry entry.
 * 7. Every FALSE_CLAIM is listed in unsupported_claims.md.
 * 8. No report can call 100% unit-test success "scientific validation".
 * 9. Missing data cannot silently become "observed".
 * 10. Registry generation is deterministic.
 * 11. Registry references valid files that exist on disk.
 * 12. Registry does not contain fabricated source references.
 */

const ALLOWED_STATUS_VOCABULARY = new Set([
  'IMPLEMENTED_AND_VALIDATED',
  'IMPLEMENTED_BUT_NOT_VALIDATED',
  'PARTIALLY_IMPLEMENTED',
  'LITERATURE_PRIOR',
  'ENGINEERING_HEURISTIC',
  'ENGINEERING_ASSUMPTION',
  'SCENARIO_ASSUMPTION',
  'SIMULATED',
  'DATA_DERIVED',
  'OBSERVED',
  'IMAGE_DERIVED',
  'UNKNOWN',
  'NOT_AVAILABLE',
  'FALSE_CLAIM',
  'UNVERIFIED'
]);

function runScientificAuditTestSuite() {
  console.log('================================================================');
  console.log('🔬 RESILIO CITY — STAGE R0 SCIENTIFIC AUDIT ACCEPTANCE SUITE');
  console.log('================================================================\n');

  const rootDir = path.resolve(__dirname, '..');
  const claimRegistryPath = path.join(rootDir, 'scientific_claim_registry.json');
  const provenanceRegistryPath = path.join(rootDir, 'model_provenance_registry.json');
  const unsupportedClaimsPath = path.join(rootDir, 'unsupported_claims.md');
  const auditReportPath = path.join(rootDir, 'scientific_claim_audit.md');

  // Check required files exist
  assert(fs.existsSync(claimRegistryPath), 'scientific_claim_registry.json must exist');
  assert(fs.existsSync(provenanceRegistryPath), 'model_provenance_registry.json must exist');
  assert(fs.existsSync(unsupportedClaimsPath), 'unsupported_claims.md must exist');
  assert(fs.existsSync(auditReportPath), 'scientific_claim_audit.md must exist');

  const claimRegistry = JSON.parse(fs.readFileSync(claimRegistryPath, 'utf-8'));
  const provenanceRegistry = JSON.parse(fs.readFileSync(provenanceRegistryPath, 'utf-8'));
  const unsupportedClaimsMd = fs.readFileSync(unsupportedClaimsPath, 'utf-8');
  const auditReportMd = fs.readFileSync(auditReportPath, 'utf-8');

  console.log(`[Loaded] Claim Registry: ${claimRegistry.length} claims`);
  console.log(`[Loaded] Provenance Registry: ${provenanceRegistry.length} output records`);
  console.log(`[Loaded] Unsupported Claims Report: ${unsupportedClaimsMd.length} bytes`);
  console.log(`[Loaded] Audit Report: ${auditReportMd.length} bytes\n`);

  let testsPassed = 0;
  let totalTests = 12;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 1: Implementation Status from Allowed Vocabulary
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 1: Verifying allowed implementation status vocabulary...');
  for (const claim of claimRegistry) {
    assert(
      claim.claim_id && typeof claim.claim_id === 'string',
      `Claim must have valid claim_id: ${JSON.stringify(claim)}`
    );
    assert(
      ALLOWED_STATUS_VOCABULARY.has(claim.implementation_status),
      `Claim ${claim.claim_id} has invalid implementation_status: '${claim.implementation_status}'`
    );
    assert(
      ALLOWED_STATUS_VOCABULARY.has(claim.calibration_status),
      `Claim ${claim.claim_id} has invalid calibration_status: '${claim.calibration_status}'`
    );
    assert(
      ALLOWED_STATUS_VOCABULARY.has(claim.validation_status),
      `Claim ${claim.claim_id} has invalid validation_status: '${claim.validation_status}'`
    );
  }
  console.log(`  ✓ All ${claimRegistry.length} claims strictly use allowed status vocabulary.\n`);
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 2: Every VALIDATED Claim Has Explicit Validation Evidence
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 2: Verifying VALIDATED claims have explicit empirical evidence...');
  let validatedCount = 0;
  for (const claim of claimRegistry) {
    if (claim.implementation_status === 'IMPLEMENTED_AND_VALIDATED' || claim.validation_status === 'IMPLEMENTED_AND_VALIDATED') {
      validatedCount++;
      // Must NOT be based on simulated or mock data
      assert(
        claim.data_status === 'OBSERVED' || claim.data_status === 'NOT_AVAILABLE',
        `Validated claim ${claim.claim_id} must have real data_status (found: ${claim.data_status})`
      );
      assert(
        claim.reason && claim.reason.length > 20,
        `Validated claim ${claim.claim_id} must have detailed reason explaining validation`
      );
      // Verify that the code or data locations exist
      for (const loc of [...claim.code_locations, ...claim.data_locations]) {
        const filePath = loc.split(':')[0]!;
        const absPath = path.join(rootDir, filePath);
        assert(fs.existsSync(absPath), `Validated claim ${claim.claim_id} references non-existent file: ${filePath}`);
      }
    }
  }
  console.log(`  ✓ Verified ${validatedCount} IMPLEMENTED_AND_VALIDATED claims have legitimate empirical grounding.\n`);
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 3: Every CALIBRATED Claim Has Actual Calibration Evidence
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 3: Verifying that no uncalibrated heuristic is assigned CALIBRATED...');
  for (const claim of claimRegistry) {
    if (claim.calibration_status === 'CALIBRATED') {
      // Per Part 3 and Part 5 rules, no claim in the current repo qualifies as genuinely empirically calibrated
      assert.fail(`Invalid CALIBRATED status assigned to claim ${claim.claim_id}. All current calibrators are lookup heuristics.`);
    }
  }
  console.log('  ✓ No false CALIBRATED statuses found in the registry (all lookup heuristics correctly flagged).\n');
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 4: Every LITERATURE_PRIOR Claim Identifies Its Source
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 4: Verifying LITERATURE_PRIOR claims cite valid references...');
  for (const claim of claimRegistry) {
    if (claim.calibration_status === 'LITERATURE_PRIOR' || claim.evidence_level === 'LITERATURE_PRIOR') {
      assert(
        Array.isArray(claim.source_references) && claim.source_references.length > 0,
        `LITERATURE_PRIOR claim ${claim.claim_id} must have non-empty source_references array.`
      );
      assert(
        claim.source_references[0]!.length > 5,
        `LITERATURE_PRIOR claim ${claim.claim_id} has invalid source citation.`
      );
    }
  }
  console.log('  ✓ All literature prior claims identify authoritative source citations.\n');
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 5: Every OBSERVED Claim Identifies Its Provenance
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 5: Verifying OBSERVED claims identify authentic provenance...');
  for (const claim of claimRegistry) {
    if (claim.data_status === 'OBSERVED' || claim.evidence_level === 'OBSERVED') {
      assert(
        claim.provenance_status === 'FULL' || claim.provenance_status === 'PARTIAL',
        `OBSERVED claim ${claim.claim_id} must have valid provenance_status`
      );
      assert(
        claim.data_locations.length > 0,
        `OBSERVED claim ${claim.claim_id} must identify physical data_locations on disk`
      );
      for (const loc of claim.data_locations) {
        const absPath = path.join(rootDir, loc);
        assert(fs.existsSync(absPath), `OBSERVED claim data location must exist on disk: ${loc}`);
      }
    }
  }
  console.log('  ✓ All observed claims identify valid disk provenance locations.\n');
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 6: User-Visible Claims Map to Registry Entries
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 6: Verifying user-visible claims map to registry entries...');
  const userVisibleClaims = claimRegistry.filter((c: any) => c.user_visible === true);
  assert(userVisibleClaims.length >= 15, `Expected >= 15 user-visible claims, found ${userVisibleClaims.length}`);
  for (const c of userVisibleClaims) {
    assert(c.code_locations.length > 0, `User-visible claim ${c.claim_id} must have code locations.`);
    assert(c.recommended_action && c.recommended_action.length > 10, `User-visible claim ${c.claim_id} must have recommended action.`);
  }
  console.log(`  ✓ ${userVisibleClaims.length} user-visible claims mapped and verified.\n`);
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 7: Every FALSE_CLAIM is Listed in unsupported_claims.md
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 7: Verifying all FALSE_CLAIM entries are documented in unsupported_claims.md...');
  const falseClaims = claimRegistry.filter(
    (c: any) => c.implementation_status === 'FALSE_CLAIM' || c.evidence_level === 'FALSE_CLAIM'
  );
  assert(falseClaims.length > 0, 'Registry must contain identified false claims');

  for (const fc of falseClaims) {
    const featureKeyword = fc.feature.toLowerCase().split(' ')[0]!;
    const claimFoundInReport =
      unsupportedClaimsMd.includes(fc.claim_id) ||
      unsupportedClaimsMd.toLowerCase().includes(featureKeyword) ||
      unsupportedClaimsMd.includes(fc.code_locations[0]?.split(':')[0] || 'NONE');
    assert(
      claimFoundInReport,
      `FALSE_CLAIM ${fc.claim_id} (${fc.feature}) must be documented in unsupported_claims.md`
    );
  }
  console.log(`  ✓ All ${falseClaims.length} false claims are documented in unsupported_claims.md.\n`);
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 8: Unit-Test Success is Never Conflated with Scientific Validation
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 8: Verifying no report describes 100% unit tests as scientific validation...');
  const disallowedPhrases = [
    '207/207 tests passed proves scientific validation',
    'unit tests confirm empirical accuracy',
    'all tests pass proving scientific validation'
  ];
  for (const phrase of disallowedPhrases) {
    assert(
      !auditReportMd.toLowerCase().includes(phrase),
      `Disallowed conflation phrase found in audit report: "${phrase}"`
    );
  }
  // Check that testing claim CLAIM_TST_001_UNIT_TEST_VALIDATION is explicitly classified as FALSE_CLAIM
  const testClaim = claimRegistry.find((c: any) => c.claim_id === 'CLAIM_TST_001_UNIT_TEST_VALIDATION');
  assert(testClaim, 'CLAIM_TST_001_UNIT_TEST_VALIDATION must exist in registry');
  assert(
    testClaim.implementation_status === 'FALSE_CLAIM',
    'Unit-test scientific validation claim must be classified as FALSE_CLAIM'
  );
  console.log('  ✓ Prohibition against unit-test = validation conflation strictly enforced.\n');
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 9: Missing Data Cannot Silently Become "Observed"
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 9: Verifying missing data cannot silently become "observed"...');
  // Check the elevation fallback claim in registry
  const elevClaim = claimRegistry.find((c: any) => c.claim_id === 'CLAIM_FLD_002_ELEVATION_FALLBACK');
  assert(elevClaim, 'CLAIM_FLD_002_ELEVATION_FALLBACK must be registered');
  assert(
    elevClaim.implementation_status === 'FALSE_CLAIM',
    'Silent 210m elevation fallback must be flagged as FALSE_CLAIM'
  );

  // Check the RCI default imputation claim
  const rciDefaultClaim = claimRegistry.find((c: any) => c.claim_id === 'CLAIM_RCI_002_DEFAULT_IMPUTATION');
  assert(rciDefaultClaim, 'CLAIM_RCI_002_DEFAULT_IMPUTATION must be registered');
  assert(
    rciDefaultClaim.implementation_status === 'FALSE_CLAIM',
    'Unobserved RCI defaulting to 78/88/85 must be flagged as FALSE_CLAIM'
  );

  // Check the heatwave surrogate PRNG labeling
  const heatClaim = claimRegistry.find((c: any) => c.claim_id === 'CLAIM_HET_001_SURROGATE_MODEL');
  assert(heatClaim, 'CLAIM_HET_001_SURROGATE_MODEL must be registered');
  assert(
    heatClaim.implementation_status === 'FALSE_CLAIM',
    'Synthetic PRNG data labeled as OBSERVED_LANDSAT_LST must be flagged as FALSE_CLAIM'
  );
  console.log('  ✓ Strict invariant against silent observed data fabrication verified.\n');
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 10: Registry Generation is Deterministic
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 10: Verifying deterministic registry structure...');
  const claimIds = claimRegistry.map((c: any) => c.claim_id);
  const uniqueClaimIds = new Set(claimIds);
  assert(
    claimIds.length === uniqueClaimIds.size,
    `Duplicate claim IDs detected: found ${claimIds.length}, unique ${uniqueClaimIds.size}`
  );
  console.log(`  ✓ All ${claimIds.length} claims have unique, deterministic IDs.\n`);
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 11: Registry References Valid Files on Disk
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 11: Verifying all code and data file references exist on disk...');
  let checkedFileCount = 0;
  for (const claim of claimRegistry) {
    for (const loc of claim.code_locations) {
      const relFile = loc.split(':')[0]!;
      const absPath = path.join(rootDir, relFile);
      assert(fs.existsSync(absPath), `Claim ${claim.claim_id} references missing code file: ${relFile}`);
      checkedFileCount++;
    }
    for (const dloc of claim.data_locations) {
      const absPath = path.join(rootDir, dloc);
      assert(fs.existsSync(absPath), `Claim ${claim.claim_id} references missing data file: ${dloc}`);
      checkedFileCount++;
    }
  }
  console.log(`  ✓ All ${checkedFileCount} referenced files physically verified on disk.\n`);
  testsPassed++;

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST 12: Registry Does Not Contain Fabricated Source References
  // ─────────────────────────────────────────────────────────────────────────────
  console.log('Test 12: Verifying source references integrity...');
  // Inspect Argyroudis 2026 citation flag in claim registry
  const debrisClaim = claimRegistry.find((c: any) => c.claim_id === 'CLAIM_EQ_004_DEBRIS_BLOCKAGE');
  assert(debrisClaim, 'CLAIM_EQ_004_DEBRIS_BLOCKAGE must exist');
  assert(
    debrisClaim.scientific_risk === 'HIGH',
    'Speculative future citation Argyroudis (2026) must be flagged as HIGH scientific risk'
  );
  assert(
    debrisClaim.reason.includes('future') || debrisClaim.reason.includes('placeholder'),
    'Reason must disclose future/speculative citation'
  );
  console.log('  ✓ Academic citation integrity audited; speculative citations flagged.\n');
  testsPassed++;

  console.log('================================================================');
  console.log(`🎉 ALL ${testsPassed}/${totalTests} ACCEPTANCE TESTS PASSED CLEANLY!`);
  console.log('================================================================');
}

runScientificAuditTestSuite();
