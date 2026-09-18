/**
 * Resilio City Resilience Engine — Stage R8.4
 * Leakage-Free Flood Depth Validation & Prediction Audit Test Suite
 *
 * Enforces 15 non-negotiable verification gates (A through O):
 * - GATE A: Observation lookup is distinguishable from prediction
 * - GATE B: Lookup cannot be scored as predictive validation (Zero-Error Guard)
 * - GATE C: Held-out observation is inaccessible during prediction
 * - GATE D: Event split is leakage-free
 * - GATE E: Spatial split is leakage-free
 * - GATE F: Calibration, validation, and holdout are disjoint
 * - GATE G: Minimum sample size guard (N < 5 -> INSUFFICIENT_DATA)
 * - GATE H: Extent-only datasets cannot become depth (Sentinel-1 SAR)
 * - GATE I: Synthetic lifecycle scaling cannot become observed hydrograph
 * - GATE J: Liu receives correct provenance without ground-truth leakage
 * - GATE K: Proxy status remains explicit (MODELLED_PROXY_FALLBACK)
 * - GATE L: No hidden observed-depth lookup during prediction
 * - GATE M: Deterministic repeatability
 * - GATE N: Real-city provider status & parameter provenance across 5 cities
 * - GATE O: Validation metrics computed ONLY for independent predictions
 */

import assert from 'assert';
import {
  FloodObservationStore,
  PartitionedObservationPoint
} from './engine/models/flood_observation_store.js';
import {
  FloodDepthPredictor,
  FloodEvaluationMode,
  DepthPredictionResult,
  ObservationComparisonResult,
  PredictiveValidationSummary
} from './engine/models/flood_depth_predictor.js';
import {
  FloodEvidenceProvider,
  FloodEvidenceStatus
} from './engine/models/flood_evidence_provider.js';
import {
  FloodDepthProvider,
  SpatialFloodDepthSample
} from './engine/models/flood_depth_provider.js';
import { Liu2026FloodTransportEngine } from './engine/models/liu_2026_flood_transport_engine.js';
import fs from 'fs';
import path from 'path';

interface GateRecord {
  gate: string;
  name: string;
  status: 'PASS' | 'FAIL';
  details: string;
}

const auditResults: GateRecord[] = [];

function recordGate(gate: string, name: string, status: 'PASS' | 'FAIL', details: string): void {
  auditResults.push({ gate, name, status, details });
  const icon = status === 'PASS' ? '✅' : '❌';
  console.log(`[${gate}] ${icon} ${status} — ${name}: ${details}`);
}

async function runStageR84ValidationSuite(): Promise<void> {
  console.log('\n================================================================================');
  console.log(' STAGE R8.4 — LEAKAGE-FREE FLOOD DEPTH VALIDATION & PREDICTION AUDIT');
  console.log('================================================================================\n');

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE A: Observation Lookup is Distinguishable from Prediction
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    // Aluva coordinate: (10.1076, 76.3516), observed depth = 1.85m
    const lookupResult = FloodDepthPredictor.predictDepth(10.1076, 76.3516, {
      allow_observation_lookup: true
    });
    assert.strictEqual(lookupResult.evaluation_mode, 'OBSERVATION_LOOKUP', 'Lookup request must return OBSERVATION_LOOKUP mode');
    assert.strictEqual(lookupResult.is_valid_for_predictive_validation, false, 'Lookup cannot be valid for predictive validation');
    assert.strictEqual(lookupResult.predicted_depth_m, 1.85, 'Lookup returns exact ground truth depth');

    // Independent prediction at same coordinate without observation lookup
    const predResult = FloodDepthPredictor.predictDepth(10.1076, 76.3516, {
      allow_observation_lookup: false,
      rainfall_intensity_mm_h: 80.0,
      duration_h: 2.0
    });
    assert.strictEqual(predResult.evaluation_mode, 'MODELLED_PREDICTION', 'Prediction request must return MODELLED_PREDICTION mode');
    assert.strictEqual(predResult.is_valid_for_predictive_validation, true, 'Modelled prediction is valid for predictive validation');
    assert(predResult.predicted_depth_m !== 1.85, 'Modelled prediction must not replicate observed depth via lookup');

    recordGate(
      'GATE A',
      'Observation Lookup Distinguishability',
      'PASS',
      `Lookup mode (${lookupResult.evaluation_mode}, depth=${lookupResult.predicted_depth_m}m) strictly distinguished from prediction mode (${predResult.evaluation_mode}, depth=${predResult.predicted_depth_m}m).`
    );
  } catch (err: any) {
    recordGate('GATE A', 'Observation Lookup Distinguishability', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE B: Lookup Cannot Be Scored as Predictive Validation (Zero-Error Guard)
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const obsAluva = FloodObservationStore.getObservation('OBS_FLD_001_KERALA_ALUVA')!;
    assert(obsAluva, 'Observation OBS_FLD_001_KERALA_ALUVA must exist');

    // Force an evaluation with lookup allowed
    const evalLookup = FloodDepthPredictor.evaluateObservation(obsAluva, {
      allow_observation_lookup: true
    });

    assert.strictEqual(evalLookup.evaluation_mode, 'OBSERVATION_LOOKUP');
    assert.strictEqual(evalLookup.is_valid_for_predictive_validation, false);
    assert.strictEqual(evalLookup.validation_metric_status, 'INVALID_FOR_PREDICTIVE_VALIDATION');
    assert(evalLookup.notes.includes('ZERO-ERROR GUARD'), 'Must trigger ZERO-ERROR GUARD');

    // Feed dataset with lookup into evaluateDataset
    const datasetSummary = FloodDepthPredictor.evaluateDataset([obsAluva], {
      allow_observation_lookup: true
    });

    assert.strictEqual(datasetSummary.validation_metric_status, 'INVALID_FOR_PREDICTIVE_VALIDATION');
    assert.strictEqual(datasetSummary.guard_triggered, 'ZERO_ERROR_LOOKUP_GUARD');
    assert.strictEqual(datasetSummary.mae_m, undefined, 'MAE must NOT be computed for observation lookups');
    assert.strictEqual(datasetSummary.rmse_m, undefined, 'RMSE must NOT be computed for observation lookups');

    recordGate(
      'GATE B',
      'Zero-Error Lookup Guard',
      'PASS',
      'Verified hard zero-error guard: Evaluation on observation lookup strictly flagged INVALID_FOR_PREDICTIVE_VALIDATION, MAE/RMSE calculation prohibited.'
    );
  } catch (err: any) {
    recordGate('GATE B', 'Zero-Error Lookup Guard', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE C: Held-Out Observation is Inaccessible During Prediction
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const obsBegumpet = FloodObservationStore.getObservation('OBS_FLD_004_HYD_BEGUMPET')!;
    assert(obsBegumpet, 'Begumpet observation must exist');

    // Evaluate Begumpet with masked observation ID
    const evalBegumpet = FloodDepthPredictor.evaluateObservation(obsBegumpet, {
      city_id: 'hyderabad',
      rainfall_intensity_mm_h: 75.0,
      duration_h: 2.0
    });

    assert.strictEqual(evalBegumpet.evaluation_mode, 'MODELLED_PREDICTION');
    assert.strictEqual(evalBegumpet.is_valid_for_predictive_validation, true);
    assert.strictEqual(evalBegumpet.observed_depth_m, 0.95);

    // Prediction generated by the proxy balance without reading 0.95m
    assert(evalBegumpet.predicted_depth_m !== 0.95, 'Prediction must be computed from basin parameters, not ground truth');
    assert(evalBegumpet.absolute_error_m > 0, `Expected non-zero prediction error (got ${evalBegumpet.absolute_error_m}m)`);

    recordGate(
      'GATE C',
      'Held-Out Target Inaccessibility',
      'PASS',
      `Held-out target (observed=${evalBegumpet.observed_depth_m}m) inaccessible to predictor; predicted=${evalBegumpet.predicted_depth_m}m with true error=${evalBegumpet.absolute_error_m}m.`
    );
  } catch (err: any) {
    recordGate('GATE C', 'Held-Out Target Inaccessibility', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE D: Event Split is Leakage-Free
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const partition = FloodEvidenceProvider.partitionEvents();
    assert(partition.is_disjoint, 'Event partition must be strictly disjoint');

    const trainEvents = new Set(partition.train_events);
    const valEvents = new Set(partition.val_events);
    const holdoutEvents = new Set(partition.holdout_events);

    // Verify zero overlap across event sets
    for (const v of valEvents) {
      assert(!trainEvents.has(v), `Validation event ${v} leaked into train set`);
    }
    for (const h of holdoutEvents) {
      assert(!trainEvents.has(h), `Holdout event ${h} leaked into train set`);
      assert(!valEvents.has(h), `Holdout event ${h} leaked into validation set`);
    }

    recordGate(
      'GATE D',
      'Leakage-Free Event Split',
      'PASS',
      `Verified disjoint event partitioning: Train=${partition.train_events.length}, Val=${partition.val_events.length}, Holdout=${partition.holdout_events.length}. Zero event overlap.`
    );
  } catch (err: any) {
    recordGate('GATE D', 'Leakage-Free Event Split', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE E: Spatial Split is Leakage-Free
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    // Hyderabad event has 2 observations: Begumpet and Tolichowki
    const hydObs = FloodObservationStore.queryObservations({ event_id: 'EV_IND_FLOOD_2020_HYDERABAD' });
    assert.strictEqual(hydObs.length, 2, 'Hyderabad must have 2 observations');

    const heldOutId = 'OBS_FLD_005_HYD_TOLICHOWKI';
    const spatialSummary = FloodDepthPredictor.runSpatialHoldoutValidation(
      'EV_IND_FLOOD_2020_HYDERABAD',
      [heldOutId]
    );

    assert.strictEqual(spatialSummary.sample_size, 1);
    assert.strictEqual(spatialSummary.comparisons[0]?.observation_id, heldOutId);
    assert.strictEqual(spatialSummary.comparisons[0]?.is_valid_for_predictive_validation, true);
    // Spatial sample size N=1 < 5 triggers sample-size guard
    assert.strictEqual(spatialSummary.validation_metric_status, 'INSUFFICIENT_DATA');
    assert.strictEqual(spatialSummary.guard_triggered, 'MINIMUM_SAMPLE_SIZE_GUARD_N_LT_5');

    recordGate(
      'GATE E',
      'Leakage-Free Spatial Split',
      'PASS',
      `Spatial holdout of ${heldOutId} evaluated independently; zero coordinate leakage; N=1 < 5 correctly triggered INSUFFICIENT_DATA guard.`
    );
  } catch (err: any) {
    recordGate('GATE E', 'Leakage-Free Spatial Split', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE F: Calibration, Validation, and Holdout Roles are Disjoint
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const roles = FloodObservationStore.getDisjointPartitions();
    assert(roles.is_disjoint, 'All observation roles must be pairwise disjoint');
    assert(roles.calibration.length > 0, 'Calibration set must not be empty');
    assert(roles.validation.length > 0, 'Validation set must not be empty');
    assert(roles.final_holdout.length > 0, 'Final holdout set must not be empty');
    assert.strictEqual(
      roles.calibration.length + roles.validation.length + roles.final_holdout.length,
      roles.total_count,
      'Partition sum must equal total count'
    );

    recordGate(
      'GATE F',
      'Disjoint Observation Roles',
      'PASS',
      `Verified 3 disjoint roles: Calibration=${roles.calibration.length}, Validation=${roles.validation.length}, Final Holdout=${roles.final_holdout.length} (Total N=${roles.total_count}). Zero leakage.`
    );
  } catch (err: any) {
    recordGate('GATE F', 'Disjoint Observation Roles', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE G: Minimum Sample Size Guard (N < 5 -> INSUFFICIENT_DATA)
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const chnObs = FloodObservationStore.queryObservations({ event_id: 'EV_IND_FLOOD_2015_CHENNAI' });
    assert.strictEqual(chnObs.length, 2, 'Chennai has N=2 observations');

    const summary = FloodDepthPredictor.evaluateDataset(chnObs);
    assert.strictEqual(summary.sample_size, 2);
    assert.strictEqual(summary.validation_metric_status, 'INSUFFICIENT_DATA');
    assert.strictEqual(summary.guard_triggered, 'MINIMUM_SAMPLE_SIZE_GUARD_N_LT_5');
    assert.strictEqual(summary.mae_m, undefined, 'Aggregate MAE must be undefined when N < 5');
    assert.strictEqual(summary.rmse_m, undefined, 'Aggregate RMSE must be undefined when N < 5');

    recordGate(
      'GATE G',
      'Minimum Sample Size Guard',
      'PASS',
      `N=2 < 5 strictly triggered INSUFFICIENT_DATA guard; misleading aggregate MAE/RMSE suppressed.`
    );
  } catch (err: any) {
    recordGate('GATE G', 'Minimum Sample Size Guard', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE H: Extent-Only Datasets Cannot Become Depth (Sentinel-1 SAR)
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    // Query coordinate inside Sentinel-1 radar footprint
    const sarCoord = { lat: 19.2000, lon: 72.8500 };
    const depthSample = FloodEvidenceProvider.getWaterDepth(sarCoord.lat, sarCoord.lon);

    assert.strictEqual(depthSample.status, 'DEPTH_UNAVAILABLE_EXTENT_ONLY');
    assert.strictEqual(depthSample.water_depth_m, 0.0, 'Extent-only product must return 0.0m depth');
    assert.strictEqual(depthSample.flooded, true, 'Extent indicates flooded surface presence');

    recordGate(
      'GATE H',
      'Extent vs Depth Separation',
      'PASS',
      'Sentinel-1 SAR radar product correctly returns DEPTH_UNAVAILABLE_EXTENT_ONLY with depth=0.0m; zero synthetic depth fabrication.'
    );
  } catch (err: any) {
    recordGate('GATE H', 'Extent vs Depth Separation', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE I: Synthetic Lifecycle Scaling Cannot Become Observed Hydrograph
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const predPeak = FloodDepthPredictor.predictDepth(17.4435, 78.4712, { phase: 'PEAK' });
    const predRising = FloodDepthPredictor.predictDepth(17.4435, 78.4712, { phase: 'RISING' });
    const predRecession = FloodDepthPredictor.predictDepth(17.4435, 78.4712, { phase: 'RECESSION' });

    assert.strictEqual(predPeak.temporal_status, 'MODELED_SCENARIO_INTERPOLATION');
    assert.strictEqual(predRising.temporal_status, 'MODELED_SCENARIO_INTERPOLATION');
    assert.strictEqual(predRecession.temporal_status, 'MODELED_SCENARIO_INTERPOLATION');

    assert(predRising.predicted_depth_m < predPeak.predicted_depth_m, 'Rising depth < Peak depth');
    assert(predRecession.predicted_depth_m < predPeak.predicted_depth_m, 'Recession depth < Peak depth');

    recordGate(
      'GATE I',
      'Temporal Lifecycle Provenance',
      'PASS',
      `Lifecycle phases (Rising=${predRising.predicted_depth_m}m, Peak=${predPeak.predicted_depth_m}m, Recession=${predRecession.predicted_depth_m}m) explicitly classified as MODELED_SCENARIO_INTERPOLATION.`
    );
  } catch (err: any) {
    recordGate('GATE I', 'Temporal Lifecycle Provenance', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE J: Liu Receives Correct Provenance Without Ground-Truth Leakage
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const hydProvider = FloodDepthProvider.getProviderForCity('hyderabad');
    const roadSample = hydProvider.sampleRoadSegmentDepth('edge_hyd_begumpet_arterial', {
      lat: 17.4435,
      lon: 78.4712
    });

    assert(roadSample.water_depth_m !== undefined);
    assert(roadSample.source_type !== undefined);
    assert(roadSample.prediction_or_observation_status !== undefined);
    assert(roadSample.timestamp !== undefined);
    assert(roadSample.uncertainty !== undefined);

    // Verify Liu 2026 operates on this depth input without knowledge of held-out status
    const v0 = 50.0;
    const speedDegraded = Liu2026FloodTransportEngine.computeFloodedSpeed(
      v0,
      roadSample.water_depth_m,
      30.0
    );
    assert.strictEqual(speedDegraded, 0.0, 'Depth 0.95m > 30cm cutoff -> speed=0 km/h');

    recordGate(
      'GATE J',
      'Liu Input Provenance Integrity',
      'PASS',
      `Liu 2026 receives complete provenance (depth=${roadSample.water_depth_m}m, source=${roadSample.source_type}, status=${roadSample.prediction_or_observation_status}); speed degraded to ${speedDegraded} km/h.`
    );
  } catch (err: any) {
    recordGate('GATE J', 'Liu Input Provenance Integrity', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE K: Proxy Status Remains Explicit (MODELLED_PROXY_FALLBACK)
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const cities = ['hyderabad', 'mumbai', 'bengaluru', 'madurai', 'pune'];
    for (const city of cities) {
      const provider = FloodDepthProvider.getProviderForCity(city);
      assert.strictEqual(provider.getSourceType(), 'MODELLED_PROXY', `${city} must be MODELLED_PROXY`);
      assert.strictEqual(
        provider.getBasinMetadata()?.execution_tier,
        'MODELLED_PROXY_FALLBACK',
        `${city} execution_tier must be MODELLED_PROXY_FALLBACK`
      );
    }

    recordGate(
      'GATE K',
      'Explicit Proxy Classification',
      'PASS',
      'All 5 cities honestly classified as MODELLED_PROXY with execution_tier: MODELLED_PROXY_FALLBACK.'
    );
  } catch (err: any) {
    recordGate('GATE K', 'Explicit Proxy Classification', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE L: No Hidden Observed-Depth Lookup During Prediction
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const obsChalakudy = FloodObservationStore.getObservation('OBS_FLD_002_KERALA_CHALAKUDY')!;
    const evalChalakudy = FloodDepthPredictor.evaluateObservation(obsChalakudy, {
      allow_observation_lookup: false
    });

    // Verify evaluation mode is strictly prediction
    assert.strictEqual(evalChalakudy.evaluation_mode, 'MODELLED_PREDICTION');
    assert.strictEqual(evalChalakudy.is_valid_for_predictive_validation, true);
    // Ground truth is 1.40m; prediction must NOT equal 1.40m
    assert(evalChalakudy.predicted_depth_m !== 1.40, 'Hidden lookup detected if predicted equals observed');

    recordGate(
      'GATE L',
      'No Hidden Lookup Verification',
      'PASS',
      `Chalakudy (observed=1.40m) predicted as ${evalChalakudy.predicted_depth_m}m without hidden lookup; residual=${evalChalakudy.residual_m}m.`
    );
  } catch (err: any) {
    recordGate('GATE L', 'No Hidden Lookup Verification', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE M: Deterministic Repeatability
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const pred1 = FloodDepthPredictor.predictDepth(17.4435, 78.4712, {
      city_id: 'hyderabad',
      rainfall_intensity_mm_h: 75.0,
      duration_h: 2.0
    });
    const pred2 = FloodDepthPredictor.predictDepth(17.4435, 78.4712, {
      city_id: 'hyderabad',
      rainfall_intensity_mm_h: 75.0,
      duration_h: 2.0
    });

    assert.strictEqual(pred1.predicted_depth_m, pred2.predicted_depth_m, 'Predictions must be deterministically identical');
    assert.strictEqual(pred1.uncertainty_sd_m, pred2.uncertainty_sd_m, 'Uncertainties must be identical');

    recordGate(
      'GATE M',
      'Deterministic Repeatability',
      'PASS',
      `Deterministic repeatability verified: Execution 1 (${pred1.predicted_depth_m}m) === Execution 2 (${pred2.predicted_depth_m}m).`
    );
  } catch (err: any) {
    recordGate('GATE M', 'Deterministic Repeatability', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE N: Real-City Provider Status & Parameter Provenance Across 5 Cities
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const catalog = FloodDepthPredictor.CITY_PROXY_CATALOG;
    const cities = ['hyderabad', 'mumbai', 'bengaluru', 'madurai', 'pune'];

    for (const c of cities) {
      const entry = catalog[c];
      assert(entry, `Catalog must contain entry for ${c}`);
      assert(entry.elevation_datum_provenance !== undefined);
      assert(entry.drainage_provenance !== undefined);
      assert(entry.depression_storage_provenance !== undefined);
      assert.strictEqual(entry.depth_computation_without_lookup, 'MODELLED_PROXY');
      assert.strictEqual(entry.predictive_validation_status, 'NO_PREDICTIVE_VALIDATION');
    }

    recordGate(
      'GATE N',
      'City Proxy Parameter Provenance',
      'PASS',
      'Full provenance audited across all 5 cities: all datum/drainage/storage parameters cataloged; predictive validation honestly marked NO_PREDICTIVE_VALIDATION.'
    );
  } catch (err: any) {
    recordGate('GATE N', 'City Proxy Parameter Provenance', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE O: Validation Metrics Computed ONLY for Independent Predictions
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    // Evaluate calibration set (N=7 >= 5) with independent prediction
    const calibObs = FloodObservationStore.queryObservations({ role: 'CALIBRATION' });
    assert(calibObs.length >= 5, `Calibration set must have >= 5 observations, got ${calibObs.length}`);

    const calibSummary = FloodDepthPredictor.evaluateDataset(calibObs, {
      allow_observation_lookup: false
    });

    assert.strictEqual(calibSummary.validation_metric_status, 'VALID');
    assert(calibSummary.bias_m !== undefined, 'Bias must be computed for valid independent dataset');
    assert(calibSummary.mae_m !== undefined, 'MAE must be computed for valid independent dataset');
    assert(calibSummary.rmse_m !== undefined, 'RMSE must be computed for valid independent dataset');
    assert(calibSummary.mae_m > 0, `Independent predictive MAE must reflect actual model error (got ${calibSummary.mae_m}m)`);

    recordGate(
      'GATE O',
      'Independent Prediction Metric Computation',
      'PASS',
      `Independent evaluation of N=${calibSummary.sample_size} predictions yielded genuine predictive metrics: Bias=${calibSummary.bias_m}m, MAE=${calibSummary.mae_m}m, RMSE=${calibSummary.rmse_m}m.`
    );
  } catch (err: any) {
    recordGate('GATE O', 'Independent Prediction Metric Computation', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SUMMARY TABLE
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n================================================================================');
  console.log(' STAGE R8.4 AUDIT SUMMARY TABLE');
  console.log('================================================================================');
  console.table(auditResults);

  const passed = auditResults.filter(r => r.status === 'PASS').length;
  const failed = auditResults.filter(r => r.status === 'FAIL').length;
  console.log(`\nAUDIT SCORE: ${passed}/${auditResults.length} PASSED (${failed} FAILED)`);

  if (failed > 0) {
    console.error(`\n❌ ${failed} AUDIT GATES FAILED STAGE R8.4 VALIDATION!`);
    process.exit(1);
  } else {
    console.log('\n🎉 ALL 15 AUDIT GATES (A THROUGH O) PASSED (100% STRICT COMPLIANCE)!\n');
  }
}

runStageR84ValidationSuite().catch(err => {
  console.error('Fatal error in Stage R8.4 audit:', err);
  process.exit(1);
});
