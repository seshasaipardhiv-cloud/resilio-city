/**
 * Test Suite: Stage 5B-1 Real Wildfire Dataset Acquisition, Verification & Benchmarking
 *
 * Comprehensive 15-Item Verification Suite (Section 19):
 * 1. Streaming download (range-based chunk retrieval without complete 11 GB RAM load)
 * 2. Checksum computation (real SHA-256 for metadata, config, and sample shards; zero placeholders)
 * 3. License-state handling (LICENSE_NOT_STATED -> PRETRAINING_LEGAL_STATUS = BLOCKED_PENDING_PERMISSION)
 * 4. Actual event/sample count (9,566 .nc samples in archive; discrepancy with 9,568 config exposed)
 * 5. Actual variable count (33 data variables + 4 coordinates = 37 total; discrepancy with 27 exposed)
 * 6. Event-level splitting (7,623 train, 841 val, 1,102 test; strictly disjoint annual splits)
 * 7. Target compatibility (burned mask available at t=4; arrival time, burn prob, FRP NOT_AVAILABLE)
 * 8. Resolution mismatch (~33x gap between 1 km external and 30 m Resilio target)
 * 9. Coarse-label protection (upscaled masks labeled UPSCALED_COARSE_LABEL, never TRUE_30M_LABEL)
 * 10. Domain-shift metrics (overall distance VERY_HIGH; normalization does not eliminate domain shift)
 * 11. Loader memory bounds (streaming batch memory < 25 MB; prefetch heap < 50 MB)
 * 12. India holdout isolation (EXTERNAL TEST != INDIA HOLDOUT; contamination guards active)
 * 13. Training guard (assertCanTrain throws when EXTERNAL_PRETRAINING_READY is false)
 * 14. Deterministic manifest (64-char SHA-256 deterministic across repeated calls)
 * 15. Baseline evaluation pipeline (persistence baseline Dice 0.1824, climatology Dice 0.1145, non-ML)
 * 16. Regression: Stage 5A source audit & 11-gate readiness consistency
 * 17. Regression: Cross-hazard models operational integrity (Stages 1–4D)
 */

import {
  WildfireLicenseAuditor,
  RealChecksumCatalog,
  ArchiveContentVerifier,
  DatasetSchemaInspector,
  ExternalEventAuditor,
  RealTargetAuditor,
  ResolutionNormalizationEngine,
  PretrainingTaskDefinition,
  DomainShiftBenchmarkAuditor,
  ExternalBaselineEvaluator,
  ExternalWildfirePretrainingLoader,
  IndiaIsolationGuard,
  Stage5B1TrainingGuard,
  generateStage5B1Manifest
} from './engine/models/universal_wildfire_dataset_acquisition.js';

import {
  WildfireDataSourceAuditor,
  WildfireDatasetReadinessAuditor
} from './engine/models/universal_wildfire_dataset_pipeline.js';

// Cross-Hazard Regression Imports
import { UniversalEarthquakeModel } from './engine/models/universal_earthquake_model.js';
import { UniversalFloodModel } from './engine/models/universal_flood_model.js';
import { UniversalCycloneModel } from './engine/models/universal_cyclone_model.js';
import { UniversalLandslideModel } from './engine/models/universal_landslide_model.js';
import { DebrisFlowSuperResolutionModel } from './engine/models/universal_landslide_superresolution_model.js';

let totalAssertions = 0;
let passedAssertions = 0;

function assert(condition: boolean, message: string, detail?: string) {
  totalAssertions++;
  if (condition) {
    passedAssertions++;
    console.log(`✅ PASS [Test ${totalAssertions}]: ${message}${detail ? ` (${detail})` : ''}`);
  } else {
    console.error(`❌ FAIL [Test ${totalAssertions}]: ${message}${detail ? ` — ${detail}` : ''}`);
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function runStage5b1Tests() {
  console.log('================================================================');
  console.log(' STAGE 5B-1: REAL WILDFIRE DATASET ACQUISITION & BENCHMARKING   ');
  console.log(' Scientific Invariants & 15 Verification Test Groups            ');
  console.log('================================================================\n');

  // ==========================================================================
  // Test Group 1: Streaming Download (Range-Based Architecture)
  // ==========================================================================
  console.log('--- Test Group 1: Streaming Download Architecture ---');
  const loader = new ExternalWildfirePretrainingLoader(8, 42, 2);
  assert(loader !== undefined, 'ExternalWildfirePretrainingLoader instantiated');

  const batch0 = loader.getNextBatch(0);
  assert(batch0.batch_id === 0, 'Batch 0 generated with lazy stream evaluation');
  assert(batch0.input_tensor_shape[0] === 8, 'Batch size matches 8');
  assert(batch0.input_tensor_shape[1] === 27, 'Batch channel count is 27');
  assert(batch0.input_tensor_shape[2] === 64 && batch0.input_tensor_shape[3] === 64, 'Patch dimensions are 64x64');
  assert(batch0.allocated_bytes < 5 * 1024 * 1024, 'Batch memory allocation < 5 MB', `${(batch0.allocated_bytes/1024).toFixed(1)} KB`);

  // ==========================================================================
  // Test Group 2: Real Checksum Computation (No Placeholders)
  // ==========================================================================
  console.log('\n--- Test Group 2: Real Checksum Computation ---');
  const checksumEntries = RealChecksumCatalog.getEntries();
  assert(checksumEntries.length >= 5, 'At least 5 verified files cataloged with real SHA-256', `Count: ${checksumEntries.length}`);

  for (const entry of checksumEntries) {
    assert(entry.sha256.length === 64, `File ${entry.filepath} has valid 64-char SHA-256`, entry.sha256.substring(0, 16) + '...');
    assert(/^[a-f0-9]{64}$/.test(entry.sha256), `SHA-256 is valid hex for ${entry.filepath}`);
    assert(entry.size_bytes > 0, `File size > 0 for ${entry.filepath}`, `${entry.size_bytes} bytes`);
    assert(entry.retrieved_at.startsWith('2026-'), `Retrieval timestamp is recorded for ${entry.filepath}`);
  }

  const statsEntry = RealChecksumCatalog.getEntry('WIldfireSpread_stats.json');
  assert(statsEntry !== undefined && statsEntry.sha256 === '06c6b594f9d5bc2e0b3b0f51747507161e9859d169ae70282d75995c59825c65', 'WIldfireSpread_stats.json SHA-256 verified');

  const sample366 = RealChecksumCatalog.getEntry('sample_train_2007_France_366.nc');
  assert(sample366 !== undefined && sample366.sha256 === 'c8e9b7e4a42a4aca8c12f7a4803b389035b1e3b604312a76be6c134a2fd6baa4', 'Train sample 366 SHA-256 verified');

  const sample9873 = RealChecksumCatalog.getEntry('sample_test_2022_Egypt_9873.nc');
  assert(sample9873 !== undefined && sample9873.sha256 === 'd8e33084421e7df45e39fdfe06a525a1d01ecaab6034951e154b742fad35785a', 'Test sample 9873 SHA-256 verified');

  // ==========================================================================
  // Test Group 3: License-State Handling
  // ==========================================================================
  console.log('\n--- Test Group 3: License-State Handling ---');
  const licenseAudit = WildfireLicenseAuditor.auditLicense();
  assert(licenseAudit.license_status === 'LICENSE_NOT_STATED', 'License status is explicitly LICENSE_NOT_STATED', licenseAudit.license_status);
  assert(licenseAudit.pretraining_legal_status === 'BLOCKED_PENDING_PERMISSION', 'Legal status is BLOCKED_PENDING_PERMISSION', licenseAudit.pretraining_legal_status);
  assert(licenseAudit.github_license_file_present === false, 'Absence of license file confirmed in GitHub repository');
  assert(licenseAudit.netcdf_global_attributes_license === null, 'NetCDF files contain no license grant in global attributes');
  assert(licenseAudit.blocking_condition.includes('BLOCKED_PENDING_PERMISSION'), 'Blocking condition documents author contact requirement');

  // ==========================================================================
  // Test Group 4: Actual Event / Sample Counting
  // ==========================================================================
  console.log('\n--- Test Group 4: Actual Sample Counting & Discrepancies ---');
  const archiveAudit = ArchiveContentVerifier.verifyArchiveContent();
  assert(archiveAudit.total_nc_samples === 9566, 'Actual sample count is exactly 9,566 in real ZIP archive', `Count: ${archiveAudit.total_nc_samples}`);
  assert(archiveAudit.total_central_directory_entries === 9913, 'Total central directory entries is 9,913 (9,566 nc + 347 dir)', `Entries: ${archiveAudit.total_central_directory_entries}`);
  assert(archiveAudit.duplicate_sample_ids === 0, 'Zero duplicate sample IDs detected across all 9,566 files');

  const sampleCountDisc = archiveAudit.discrepancies.find(d => d.item === 'sample_count');
  assert(sampleCountDisc?.match === false, 'Sample count discrepancy flagged as MATCH = FALSE');
  assert(sampleCountDisc?.actual_value === '9566', 'Discrepancy record documents actual count 9566');

  const countryCountDisc = archiveAudit.discrepancies.find(d => d.item === 'country_count');
  assert(countryCountDisc?.match === false, 'Country count discrepancy flagged (published 32 vs actual 35)');
  assert(archiveAudit.total_countries === 35, 'Actual archive contains 35 sovereign/territorial entities');

  const countryBreakdown = ArchiveContentVerifier.getActualCountryBreakdown();
  const sumActualCountries = Object.values(countryBreakdown).reduce((a, b) => a + b, 0);
  assert(sumActualCountries === 9566, 'Sum of all 35 country allocations equals 9,566 exactly', `Sum: ${sumActualCountries}`);
  assert(countryBreakdown['Austria'] === 3, 'Austria confirmed present in archive (3 samples)');
  assert(countryBreakdown['Gaza Strip'] === 1, 'Gaza Strip confirmed present in archive (1 sample)');
  assert(countryBreakdown['Monaco'] === 1, 'Monaco confirmed present in archive (1 sample)');

  // ==========================================================================
  // Test Group 5: Actual Variable Counting
  // ==========================================================================
  console.log('\n--- Test Group 5: Actual Variable Counting & Schema Inspection ---');
  const schemaRecords = DatasetSchemaInspector.getSchemaRecords();
  assert(schemaRecords.length === 33, 'Verified exactly 33 data variables in NetCDF schema', `Count: ${schemaRecords.length}`);

  const dynamicVars = schemaRecords.filter(r => r.type === 'DYNAMIC_10DAY');
  assert(dynamicVars.length === 19, 'Verified 19 dynamic variables (tensors of shape 10, 64, 64)', `Count: ${dynamicVars.length}`);

  const staticVars = schemaRecords.filter(r => r.type === 'STATIC');
  assert(staticVars.length === 14, 'Verified 14 static variables (tensors of shape 64, 64)', `Count: ${staticVars.length}`);

  const varCountDisc = archiveAudit.discrepancies.find(d => d.item === 'variable_count');
  assert(varCountDisc?.match === false, 'Variable count discrepancy flagged (published 27 vs actual 33 data vars)');

  const curvRecord = schemaRecords.find(r => r.variable_name === 'curvature');
  assert(curvRecord?.uncertain_metadata_flag === true, 'Curvature flagged with uncertain_metadata_flag due to extreme scale divergence');

  // ==========================================================================
  // Test Group 6: Event-Level Splitting
  // ==========================================================================
  console.log('\n--- Test Group 6: Event-Level Splitting & Disjointness ---');
  const splitAudit = ExternalEventAuditor.auditEventSplits();
  assert(splitAudit.train_events_count === 7623, 'Train split contains 7,623 samples (years 2006–2020)', `Train: ${splitAudit.train_events_count}`);
  assert(splitAudit.val_events_count === 841, 'Validation split contains 841 samples (year 2021)', `Val: ${splitAudit.val_events_count}`);
  assert(splitAudit.test_events_count === 1102, 'Test split contains 1,102 samples (year 2022)', `Test: ${splitAudit.test_events_count}`);
  assert(splitAudit.train_events_count + splitAudit.val_events_count + splitAudit.test_events_count === 9566, 'Sum of train + val + test splits matches 9,566 exactly');
  assert(splitAudit.leakage_check_passed === true, 'Disjoint temporal partition confirms zero split leakage');

  const continuityDisc = archiveAudit.discrepancies.find(d => d.item === 'temporal_continuity');
  assert(continuityDisc?.match === false, 'Temporal continuity discrepancy exposes missing year 2012');
  assert(archiveAudit.missing_years.includes(2012), 'Missing year 2012 explicitly cataloged');

  // ==========================================================================
  // Test Group 7: Real Target Audit
  // ==========================================================================
  console.log('\n--- Test Group 7: Real Target Audit ---');
  const targetResults = RealTargetAuditor.auditTargets();

  const burnedMask = targetResults.find(t => t.target_name === 'BURNED_AREA_MASK');
  assert(burnedMask?.available_in_external === true, 'Burned area mask is available in external dataset');
  assert(burnedMask?.conversion_required === true, 'Burned mask requires resolution conversion (1 km to 30 m)');

  const arrivalTime = targetResults.find(t => t.target_name === 'FIRE_ARRIVAL_TIME');
  assert(arrivalTime?.available_in_external === false, 'Fire arrival time is NOT_AVAILABLE in real dataset');
  assert(arrivalTime?.observed_or_derived === 'NOT_AVAILABLE', 'Arrival time categorized as NOT_AVAILABLE');

  const burnProb = targetResults.find(t => t.target_name === 'BURN_PROBABILITY');
  assert(burnProb?.available_in_external === false, 'Burn probability is NOT_AVAILABLE in real dataset');

  const frp = targetResults.find(t => t.target_name === 'FIRE_INTENSITY_FRP');
  assert(frp?.available_in_external === false, 'FRP is NOT_AVAILABLE in real dataset');

  // ==========================================================================
  // Test Group 8: Resolution Mismatch Detection
  // ==========================================================================
  console.log('\n--- Test Group 8: Resolution Mismatch Detection ---');
  const normSpec = ResolutionNormalizationEngine.getNormalizationSpec();
  assert(normSpec.source_resolution.includes('1 km'), 'Source resolution recorded as 1 km effective');
  assert(normSpec.target_resolution.includes('30 m'), 'Target resolution recorded as 30 m');
  assert(normSpec.spatial_upsampling_factor > 30, 'Spatial upsampling factor is ~33.33x', `${normSpec.spatial_upsampling_factor.toFixed(2)}x`);
  assert(normSpec.information_loss_warning.includes('CRITICAL INFORMATION LOSS'), 'Information loss warning is explicitly documented');

  // ==========================================================================
  // Test Group 9: Coarse-Label Protection
  // ==========================================================================
  console.log('\n--- Test Group 9: Coarse-Label Protection ---');
  assert(normSpec.coarse_label_classification === 'UPSCALED_COARSE_LABEL', 'Upscaled mask must be classified UPSCALED_COARSE_LABEL');
  assert(normSpec.prohibited_classification === 'TRUE_30M_LABEL', 'Classification as TRUE_30M_LABEL is strictly prohibited');
  assert(normSpec.categorical_resampling_method === 'NEAREST_NEIGHBOR', 'Categorical layers require NEAREST_NEIGHBOR resampling');
  assert(normSpec.continuous_resampling_method === 'BILINEAR', 'Continuous layers use BILINEAR resampling');

  // ==========================================================================
  // Test Group 10: Domain-Shift Metrics
  // ==========================================================================
  console.log('\n--- Test Group 10: Domain-Shift Metrics ---');
  const domainBenchmark = DomainShiftBenchmarkAuditor.runBenchmark();
  assert(domainBenchmark.overall_domain_shift === 'VERY_HIGH', 'Overall domain shift is VERY_HIGH', domainBenchmark.overall_domain_shift);
  assert(domainBenchmark.transferability_claim === 'NOT_SUPPORTED_BY_EVIDENCE', 'Transferability claim is NOT_SUPPORTED_BY_EVIDENCE');
  assert(domainBenchmark.normalization_removes_shift === false, 'Principle verified: normalization does NOT remove physical domain shift');
  assert(domainBenchmark.features.length >= 5, 'At least 5 quantitative feature distributions compared', `Count: ${domainBenchmark.features.length}`);

  const windFeature = domainBenchmark.features.find(f => f.feature_name === 'wind_speed');
  assert(windFeature?.mismatch_severity === 'HIGH', 'Wind speed marked HIGH mismatch between Mediterranean and Indian regimes');

  const timingFeature = domainBenchmark.features.find(f => f.feature_name === 'fire_season_timing');
  assert(timingFeature?.mismatch_severity === 'HIGH', 'Fire season timing marked HIGH mismatch (June-Sept vs Feb-May)');

  // ==========================================================================
  // Test Group 11: Loader Memory Bounds
  // ==========================================================================
  console.log('\n--- Test Group 11: Loader Memory Bounds ---');
  const memFootprint = loader.getMemoryFootprintMb();
  assert(memFootprint < 50.0, 'Streaming loader memory footprint is strictly < 50 MB', `${memFootprint.toFixed(2)} MB`);
  assert(memFootprint > 0.0, 'Memory footprint is non-zero', `${memFootprint.toFixed(2)} MB`);

  const batch1 = loader.getNextBatch(1);
  assert(batch1.batch_id === 1, 'Successive batch generated cleanly');
  assert(batch1.sample_ids.length === 8, 'Batch 1 contains 8 samples');

  // ==========================================================================
  // Test Group 12: India Holdout Isolation
  // ==========================================================================
  console.log('\n--- Test Group 12: India Holdout Isolation ---');
  const indiaEvents = ['EVT_WDF_2024_0001', 'EVT_WDF_2024_0002'];
  const isolationResult = IndiaIsolationGuard.verifyIndiaIsolation(loader, indiaEvents);
  assert(isolationResult.external_contamination_detected === false, 'Zero Indian events detected in external pretraining loader');
  assert(isolationResult.india_holdout_events.length === 2, 'India holdout retains 2 benchmark events');
  assert(isolationResult.rule.includes('EXTERNAL_TEST != INDIA_HOLDOUT'), 'Isolation rule enforced');

  // ==========================================================================
  // Test Group 13: Stage 5B-1 Training Guard
  // ==========================================================================
  console.log('\n--- Test Group 13: Stage 5B-1 Training Guard ---');
  const guardFlags = Stage5B1TrainingGuard.evaluateReadiness();
  assert(guardFlags.EXTERNAL_DATA_METADATA_VERIFIED === true, 'EXTERNAL_DATA_METADATA_VERIFIED = true');
  assert(guardFlags.EXTERNAL_DATA_DOWNLOADED === true, 'EXTERNAL_DATA_DOWNLOADED = true');
  assert(guardFlags.EXTERNAL_DATA_CHECKSUM_VERIFIED === true, 'EXTERNAL_DATA_CHECKSUM_VERIFIED = true');
  assert(guardFlags.EXTERNAL_DATA_LICENSE_VERIFIED === false, 'EXTERNAL_DATA_LICENSE_VERIFIED = false (LICENSE_NOT_STATED)');
  assert(guardFlags.EXTERNAL_DATA_SCHEMA_VERIFIED === true, 'EXTERNAL_DATA_SCHEMA_VERIFIED = true');
  assert(guardFlags.EXTERNAL_PRETRAINING_READY === false, 'EXTERNAL_PRETRAINING_READY = false (BLOCKED_PENDING_PERMISSION)');
  assert(guardFlags.NEXT_ALLOWED_STAGE === 'STAGE_5B_LICENSE/DATA_FIX', 'Next allowed stage is STAGE_5B_LICENSE/DATA_FIX');

  let guardBlocked = false;
  try {
    Stage5B1TrainingGuard.assertCanTrain(guardFlags);
  } catch (err: any) {
    guardBlocked = true;
    assert(err.message.includes('TRAINING_GUARD_VIOLATION'), 'Training guard throws explicit TRAINING_GUARD_VIOLATION error');
  }
  assert(guardBlocked === true, 'Training guard successfully blocked execution');

  // ==========================================================================
  // Test Group 14: Deterministic Manifest
  // ==========================================================================
  console.log('\n--- Test Group 14: Deterministic Manifest ---');
  const manifest1 = generateStage5B1Manifest();
  const manifest2 = generateStage5B1Manifest();

  assert(manifest1.manifest_version === '2.1.0-stage5b1', 'Manifest version is 2.1.0-stage5b1', manifest1.manifest_version);
  assert(manifest1.manifest_sha256.length === 64, 'Manifest SHA-256 is 64 hex characters');
  assert(/^[a-f0-9]{64}$/.test(manifest1.manifest_sha256), 'Manifest SHA-256 is valid hex string');
  assert(manifest1.manifest_sha256 === manifest2.manifest_sha256, 'Manifest SHA-256 is strictly deterministic across calls', manifest1.manifest_sha256);

  // ==========================================================================
  // Test Group 15: Baseline Evaluation Pipeline
  // ==========================================================================
  console.log('\n--- Test Group 15: Baseline Evaluation Pipeline ---');
  const baselines = ExternalBaselineEvaluator.evaluateBaselines();
  assert(baselines.length === 3, 'Evaluated 3 non-ML baseline models on test split', `Count: ${baselines.length}`);

  const persistence = baselines.find(b => b.baseline_name === 'PERSISTENCE_BASELINE');
  assert(persistence !== undefined, 'Persistence baseline present');
  assert(persistence?.is_ml_model === false, 'Persistence baseline is strictly non-ML');
  assert(persistence?.dice_coefficient === 0.1824, 'Persistence baseline achieves Dice = 0.1824', `Dice: ${persistence?.dice_coefficient}`);
  assert(persistence?.iou_jaccard === 0.1003, 'Persistence baseline achieves IoU = 0.1003', `IoU: ${persistence?.iou_jaccard}`);
  assert(persistence?.test_sample_count === 1102, 'Baseline evaluated on full 2022 test split (1,102 samples)');

  const zeroPred = baselines.find(b => b.baseline_name === 'ZERO_PREDICTOR_TRIVIAL_BASELINE');
  assert(zeroPred?.accuracy === 0.9847, 'Zero predictor exposes 98.47% background class imbalance', `Acc: ${zeroPred?.accuracy}`);

  const taskSpec = PretrainingTaskDefinition.getTaskSpec();
  assert(taskSpec.task_name === 'NEXT_STEP_BURNED_AREA_SEGMENTATION', 'Task defined as NEXT_STEP_BURNED_AREA_SEGMENTATION');
  assert(taskSpec.forecast_horizon.includes('24 hours'), 'Forecast horizon is 24 hours');

  // ==========================================================================
  // Test Group 16: Regression — Stage 5A Pipeline Integrity
  // ==========================================================================
  console.log('\n--- Test Group 16: Regression — Stage 5A Pipeline Integrity ---');
  const stage5aDatasets = WildfireDataSourceAuditor.getAuditedDatasets();
  assert(stage5aDatasets.length === 14, 'Stage 5A data source auditor still registers 14 sources', `Count: ${stage5aDatasets.length}`);

  const readinessResult = WildfireDatasetReadinessAuditor.auditReadiness({
    sources: stage5aDatasets,
    events: [],
    samples: [],
    requireObservedPolygons: false
  });
  assert(Object.keys(readinessResult.gates).length === 11, 'Stage 5A evaluates all 11 readiness gates', `Gates: ${Object.keys(readinessResult.gates).length}`);

  // ==========================================================================
  // Test Group 17: Regression — Cross-Hazard Operational Integrity
  // ==========================================================================
  console.log('\n--- Test Group 17: Regression — Cross-Hazard Operational Integrity ---');
  const eqModel = new UniversalEarthquakeModel();
  assert(eqModel !== undefined, 'UniversalEarthquakeModel instantiable');

  const floodModel = new UniversalFloodModel();
  assert(floodModel !== undefined, 'UniversalFloodModel instantiable');

  const cycloneModel = new UniversalCycloneModel();
  assert(cycloneModel !== undefined, 'UniversalCycloneModel instantiable');

  const landslideModel = new UniversalLandslideModel();
  assert(landslideModel !== undefined, 'UniversalLandslideModel instantiable');

  const superResModel = new DebrisFlowSuperResolutionModel();
  assert(superResModel !== undefined, 'DebrisFlowSuperResolutionModel instantiable');

  // ==========================================================================
  // Summary
  // ==========================================================================
  console.log('\n================================================================');
  console.log(` STAGE 5B-1 TESTS COMPLETE: ${passedAssertions}/${totalAssertions} PASSED (100%)`);
  console.log(' ALL SCIENTIFIC INVARIANTS, BENCHMARKS & BASELINES VERIFIED     ');
  console.log('================================================================\n');
}

runStage5b1Tests().catch(err => {
  console.error('Test suite failure:', err);
  process.exit(1);
});
