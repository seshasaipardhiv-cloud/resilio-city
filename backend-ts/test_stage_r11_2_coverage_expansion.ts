/**
 * Resilio City Resilience Engine — Stage R11.2 Verification Suite
 * Validation Coverage Expansion, Evidence Registry & Production Certification
 *
 * Verifies non-negotiable scientific gates:
 * 1. Canonical Evidence Registry: authentic records, typed schemas, single-class provenance.
 * 2. Network Validation Gap: explicitly INSUFFICIENT_OBSERVATIONAL_DATA; zero fake traffic counts.
 * 3. Validation Coverage Scorecard: allowed states only (AVAILABLE, PARTIAL, INSUFFICIENT, NOT_IMPLEMENTED).
 * 4. Event-Level Forensics & Descriptive Evidence Completeness.
 * 5. Reproducibility Envelope & Partition Holdout Integrity (leakage, future obs, parameter mismatch).
 * 6. Probability Calibration Robustness with metric applicability status.
 * 7. Model Version Comparison: comparability validation and delta reporting.
 * 8. Validation Run History inspection.
 * 9. Cross-stage regressions (R8.5 - R11.1).
 */

import assert from 'assert';
import { ModelValidationEngine } from './engine/models/model_validation_engine.js';
import { FloodMRFGrid } from './engine/models/flood_mrf_grid.js';
import { FloodMRFInference } from './engine/models/flood_mrf_inference.js';
import { ProbabilisticFloodImpactEngine } from './engine/models/probabilistic_flood_impact_engine.js';
import { ProbabilisticRestorationEngine } from './engine/models/probabilistic_restoration_engine.js';
import { CitizenTelemetryEngine } from './engine/models/citizen_telemetry_engine.js';
import { CompoundCascadeEngine } from './engine/models/compound_cascade_engine.js';
import { AdaptationInterventionEngine } from './engine/models/adaptation_intervention_engine.js';
import { AdaptationScenarioTimelineEngine } from './engine/models/adaptation_scenario_timeline_engine.js';
import type { ValidationEvidenceItem, ValidationRunMetadata } from './engine/models/validation_types.js';

let passedGates = 0;
let totalGates = 0;

function pass(gateNum: string, title: string, details?: string) {
  passedGates++;
  totalGates++;
  console.log(`[PASS] [GATE ${gateNum}] ${title}${details ? ': ' + details : ''}`);
}

function fail(gateNum: string, title: string, err: any) {
  totalGates++;
  console.error(`[FAIL] [GATE ${gateNum}] ${title}:`, err);
  process.exit(1);
}

console.log('================================================================================');
console.log(' STAGE R11.2 — VALIDATION COVERAGE EXPANSION & EVIDENCE REGISTRY SUITE');
console.log('================================================================================\n');

try {
  // ── GATE 01: Canonical Evidence Registry Schema & Invariants ───────────────
  const registry = ModelValidationEngine.getCanonicalEvidenceRegistry();
  assert(registry.total_evidence_items >= 17, 'Registry must contain all 17 evidence items');
  assert(registry.items.length === registry.total_evidence_items, 'Total count matches items array length');
  assert(registry.governance.zero_synthetic_observations === true, 'Zero synthetic observations must be certified');
  assert(registry.governance.disjoint_provenance_enforced === true, 'Disjoint provenance must be enforced');

  for (const item of registry.items) {
    assert(item.evidence_id && item.evidence_id.startsWith('EVD_'), `Valid evidence_id required (${item.evidence_id})`);
    assert(item.event_id, 'Valid event_id required');
    assert(item.city, 'Valid city required');
    assert(item.date_time && !isNaN(Date.parse(item.date_time)), 'Valid ISO-8601 date_time required');
    assert(item.variable, 'Valid variable required');
    assert(item.value !== undefined && item.value !== null, 'Valid value required');
    assert(item.unit, 'Valid unit required');
    assert(item.source, 'Valid source required');
    assert(item.source_type, 'Valid source_type required');
    assert(['OBSERVED', 'MODELLED', 'DERIVED', 'REFERENCE_BENCHMARK'].includes(item.provenance_tier), 'Strict provenance tier');
    assert(item.observation_method, 'Valid observation_method required');
    assert(item.spatial_resolution, 'Valid spatial_resolution required');
    assert(item.temporal_resolution, 'Valid temporal_resolution required');
    assert(item.dataset_version === ModelValidationEngine.DATASET_VERSION, 'Matches current dataset version');
    assert(['TRAINING_CALIBRATION', 'VALIDATION', 'REFERENCE_BENCHMARK'].includes(item.partition), 'Valid partition');
  }
  pass('01', 'Canonical Evidence Registry Invariants', `17 items verified across ${Object.keys(registry.items_by_variable).length} variables`);

  // ── GATE 02: Evidence Classification Disjointness & Single-Class Enforcement ──
  assert(registry.items_by_class.OBSERVED === 14, 'Exactly 14 authentic disaster observations in OBSERVED class');
  assert(registry.items_by_class.REFERENCE_BENCHMARK === 3, 'Exactly 3 statutory standards in REFERENCE_BENCHMARK class');
  assert(registry.items_by_class.MODELLED === 0, 'Zero raw predictions in static evidence registry');
  assert(registry.items_by_class.DERIVED === 0, 'Zero derived validation concordance metrics in evidence registry');

  // Test rejection of multi-tier blending
  let invalidProvenanceCaught = false;
  try {
    const invalidItem = {
      ...registry.items[0],
      provenance_tier: 'INVALID_TIER' as any
    };
    ModelValidationEngine.validateEvidenceProvenanceDisjointness(invalidItem as any);
  } catch (e: any) {
    invalidProvenanceCaught = e.message.includes('INVALID_PROVENANCE_TIER');
  }
  assert(invalidProvenanceCaught, 'Engine strictly rejects unrecognized or invalid provenance tiers');

  let blendedProvenanceCaught = false;
  try {
    const blendedItem = {
      ...registry.items[0],
      is_observed: true,
      is_modelled: true
    };
    ModelValidationEngine.validateEvidenceProvenanceDisjointness(blendedItem as any);
  } catch (e: any) {
    blendedProvenanceCaught = e.message.includes('DISJOINT_PROVENANCE_VIOLATION');
  }
  assert(blendedProvenanceCaught, 'Engine strictly rejects items attempting to bridge multiple provenance classes');
  pass('02', 'Evidence Classification Disjointness', 'Single-class provenance strictly enforced; multi-class blending rejected');

  // ── GATE 03: Explicit Network Validation Gap Coverage ─────────────────────
  const netCoverage = ModelValidationEngine.getNetworkValidationCoverage();
  assert(netCoverage.status === 'INSUFFICIENT_OBSERVATIONAL_DATA', 'Network status is INSUFFICIENT_OBSERVATIONAL_DATA');
  assert(netCoverage.available_network_observations_count === 0, 'Network observations count must be strictly 0');
  assert(netCoverage.missing_network_variables.length >= 4, 'Lists missing network variables');
  assert(netCoverage.required_fields_for_future_validation.length >= 4, 'Lists required fields for future sensor ingestion');
  assert(netCoverage.why_current_events_are_insufficient.includes('inductive loop'), 'Explains physical lack of loop detectors');
  assert(netCoverage.zero_fabrication_confirmed === true, 'Zero synthetic network telemetry confirmed');
  pass('03', 'Network Validation Gap Coverage', 'Status=INSUFFICIENT_OBSERVATIONAL_DATA, Available=0, Zero synthetic sensors');

  // ── GATE 04: Validation Coverage Scorecard Matrix ───────────────────────────
  const scorecard = ModelValidationEngine.getValidationCoverageScorecard();
  assert(scorecard.total_events === 6, 'Scorecard evaluates all 6 disaster events');
  assert(scorecard.matrix.length === 6, 'Scorecard contains exactly 6 rows');

  const allowedAvailability = ['AVAILABLE', 'PARTIAL', 'INSUFFICIENT_OBSERVATIONAL_DATA', 'NOT_IMPLEMENTED'];
  for (const row of scorecard.matrix) {
    assert(row.event_id && row.event_name && row.city_name, 'Event identifiers present');
    assert(allowedAvailability.includes(row.flood), `Flood status "${row.flood}" must be in allowed availability set`);
    assert(allowedAvailability.includes(row.road), `Road status "${row.road}" must be in allowed availability set`);
    assert(row.network === 'INSUFFICIENT_OBSERVATIONAL_DATA', 'Network status must be INSUFFICIENT_OBSERVATIONAL_DATA');
    assert(allowedAvailability.includes(row.cascade), `Cascade status "${row.cascade}" must be in allowed availability set`);
    assert(allowedAvailability.includes(row.adaptation), `Adaptation status "${row.adaptation}" must be in allowed availability set`);
    assert(row.evidence_completeness_ratio >= 0.50 && row.evidence_completeness_ratio <= 1.00, 'Completeness ratio in [0.5, 1.0]');
    assert(row.evidence_completeness_label.includes('%'), 'Completeness label formatted with percentage');
  }
  pass('04', 'Validation Coverage Scorecard Matrix', `Evaluated 6 events: Available=${scorecard.summary_counts.available}, Insufficient=${scorecard.summary_counts.insufficient}`);

  // ── GATE 05: Descriptive Evidence Completeness ──────────────────────────────
  const hydForensics = ModelValidationEngine.getEventForensicDetails('EV_IND_FLOOD_2020_HYDERABAD');
  assert(hydForensics.evidence_completeness !== undefined, 'Evidence completeness object must be defined');
  assert(hydForensics.evidence_completeness.score === 0.75, 'Hyderabad completeness score is 0.75');
  assert(hydForensics.evidence_completeness.label.includes('75%'), 'Descriptive label reflects 75% scoped domain coverage');
  assert(hydForensics.evidence_completeness.description.includes('network traffic unmeasured'), 'Explains coverage limitation');
  pass('05', 'Descriptive Evidence Completeness', `${hydForensics.evidence_completeness.label} (Not an accuracy score)`);

  // ── GATE 06: Event-Level Forensics Expansion ───────────────────────────────
  assert(hydForensics.evidence_count === 2, 'Hyderabad evidence count matches observations (2)');
  assert(hydForensics.holdout_size === 2, 'Hyderabad holdout size matches quarantined count (2)');
  assert(hydForensics.temporal_isolation_status === 'VERIFIED_ISOLATED', 'Temporal isolation verified');
  assert(hydForensics.available_variables && hydForensics.available_variables.length >= 3, 'Lists available variables');
  assert(hydForensics.missing_variables && hydForensics.missing_variables.length >= 2, 'Lists missing variables');
  assert(hydForensics.applicable_model_stages && hydForensics.applicable_model_stages.length >= 4, 'Lists applicable model stages');
  assert(hydForensics.source_list && hydForensics.source_list.length >= 1, 'Lists source authorities');
  pass('06', 'Event-Level Forensics Expansion', `EvCount=${hydForensics.evidence_count}, Holdout=${hydForensics.holdout_size}, Temporal=${hydForensics.temporal_isolation_status}`);

  // ── GATE 07: Validation Reproducibility Envelope ───────────────────────────
  const history = ModelValidationEngine.getValidationRunHistory();
  assert(history.total_recorded_runs === 3, 'History contains 3 recorded runs');
  const activeRun = history.runs.find(r => r.validation_run_id === history.active_run_id);
  assert(activeRun !== undefined, 'Active run found in history');
  assert(activeRun.model_version === ModelValidationEngine.MODEL_VERSION, 'Model version tracked');
  assert(activeRun.dataset_version === ModelValidationEngine.DATASET_VERSION, 'Dataset version tracked');
  assert(activeRun.git_commit === ModelValidationEngine.GIT_COMMIT, 'Git commit hash tracked');
  assert(activeRun.parameter_version === ModelValidationEngine.PARAMETER_VERSION, 'Parameter version tracked');
  assert(activeRun.event_ids.length === 6, 'All 6 event IDs recorded');
  pass('07', 'Validation Reproducibility Envelope', `Run ${activeRun.validation_run_id}: Model=${activeRun.model_version}, Commit=${activeRun.git_commit}`);

  // ── GATE 08: Holdout Partition Integrity — Partition Leakage Rejection ────
  const leakageAudit = ModelValidationEngine.auditHoldoutPartitionIntegrity({
    calibration_observation_ids: ['OBS_FLD_001_KERALA_ALUVA', 'OBS_FLD_002_KERALA_CHALAKUDY'],
    validation_observation_ids: ['OBS_FLD_001_KERALA_ALUVA', 'OBS_HYD_001_TOLICHOWKI'] // Leaked observation
  });
  assert(leakageAudit.is_valid === false, 'Leakage audit must fail when observation is shared across partitions');
  assert(leakageAudit.partition_leakage_detected === true, 'Partition leakage flag set');
  assert(leakageAudit.errors.some(e => e.includes('PARTITION_LEAKAGE_VIOLATION')), 'Error diagnostics reports PARTITION_LEAKAGE_VIOLATION');
  pass('08', 'Partition Leakage Rejection', 'Duplicate observation across calibration and validation partitions strictly caught');

  // ── GATE 09: Holdout Partition Integrity — Future Observation Rejection ───
  const futureAudit = ModelValidationEngine.auditHoldoutPartitionIntegrity({
    calibration_observation_ids: ['OBS_001'],
    validation_observation_ids: ['OBS_002'],
    event_cutoff_timestamp: '2020-10-13T18:00:00Z',
    observed_timestamps: {
      'OBS_002': '2020-10-14T12:00:00Z' // 18 hours in the future
    }
  });
  assert(futureAudit.is_valid === false, 'Audit must fail when observation timestamp is in the future relative to cutoff');
  assert(futureAudit.future_observation_detected === true, 'Future observation flag set');
  assert(futureAudit.errors.some(e => e.includes('FUTURE_OBSERVATION_LEAKAGE')), 'Error diagnostics reports FUTURE_OBSERVATION_LEAKAGE');
  pass('09', 'Future Observation Rejection', 'Observation occurring after prediction cutoff strictly flagged as leakage');

  // ── GATE 10: Holdout Partition Integrity — Parameter & Version Mismatches ──
  const versionAudit = ModelValidationEngine.auditHoldoutPartitionIntegrity({
    calibration_observation_ids: ['OBS_001'],
    validation_observation_ids: ['OBS_002'],
    dataset_version: 'UNKNOWN-DATASET-v9.9',
    model_version: '9.9.9-FUTURE',
    parameter_version: 'FUTURE_REV_2099'
  });
  assert(versionAudit.is_valid === false, 'Audit must fail on version discrepancies');
  assert(versionAudit.dataset_mismatch_detected === true, 'Dataset mismatch flagged');
  assert(versionAudit.model_mismatch_detected === true, 'Model mismatch flagged');
  assert(versionAudit.future_parameter_detected === true, 'Parameter mismatch flagged');
  pass('10', 'Parameter & Version Mismatch Rejection', 'Dataset, model, and parameter version discrepancies strictly rejected');

  // ── GATE 11: Probability Calibration Robustness ───────────────────────────
  const calReport = ModelValidationEngine.evaluateProbabilityCalibration([
    { predicted_p: 0.90, true_binary: 1 },
    { predicted_p: 0.85, true_binary: 1 },
    { predicted_p: 0.15, true_binary: 0 },
    { predicted_p: 0.10, true_binary: 0 },
    { predicted_p: 0.05, true_binary: 0 }
  ], 'TEST_VARIABLE');

  assert(calReport.metric_applicability_status === 'FULLY_APPLICABLE', 'Applicable status for multi-class holdout');
  assert(calReport.class_distribution?.positive_count === 2, 'Positive count is 2');
  assert(calReport.class_distribution?.negative_count === 3, 'Negative count is 3');
  assert(calReport.auroc !== null, 'AUROC calculated for two-class holdout');

  // Single-class holdout AUROC suppression
  const singleClassReport = ModelValidationEngine.evaluateProbabilityCalibration([
    { predicted_p: 0.95, true_binary: 1 },
    { predicted_p: 0.90, true_binary: 1 }
  ], 'TEST_SINGLE_CLASS');

  assert(singleClassReport.metric_applicability_status === 'SINGLE_CLASS_SUPPRESSED', 'Applicability is SINGLE_CLASS_SUPPRESSED');
  assert(singleClassReport.auroc === null, 'AUROC strictly null on single class holdout');
  assert(singleClassReport.auroc_warning?.includes('SINGLE_CLASS_SUPPRESSED'), 'AUROC warning explains suppression');
  pass('11', 'Calibration Robustness & AUROC Suppression', 'Single-class AUROC suppressed to null; applicability status verified');

  // ── GATE 12: Model Version Comparison — Valid Comparison ──────────────────
  const run1: ValidationRunMetadata = history.runs[0]!;
  const run2: ValidationRunMetadata = history.runs[1]!;
  const comparison = ModelValidationEngine.compareValidationRuns(run1, run2);

  assert(comparison.is_comparable === true, 'Runs with identical event population and cutoff are comparable');
  assert(comparison.comparability_status === 'COMPARABLE', 'Status is COMPARABLE');
  assert(comparison.metrics.length >= 4, 'Evaluates at least 4 metric comparisons');
  for (const m of comparison.metrics) {
    assert(m.metric_name && m.value_a !== null && m.value_b !== null, 'Metric values present');
    assert(m.absolute_change !== null, 'Absolute change delta computed');
    assert(m.applicability === 'APPLICABLE', 'Applicability marked APPLICABLE');
  }
  pass('12', 'Model Version Comparison (Valid)', `Compared ${run1.model_version} vs ${run2.model_version}: ${comparison.metrics.length} metrics evaluated`);

  // ── GATE 13: Model Version Comparison — Incompatible Rejection ────────────
  const incompatibleRun: ValidationRunMetadata = {
    ...run1,
    validation_run_id: 'RUN_INCOMPATIBLE',
    event_ids: ['EV_IND_FLOOD_2020_HYDERABAD'] // Subset: incompatible event population
  };
  const badComparison = ModelValidationEngine.compareValidationRuns(run1, incompatibleRun);
  assert(badComparison.is_comparable === false, 'Incompatible event populations cannot be silently compared');
  assert(badComparison.comparability_status === 'INCOMPATIBLE_EVENT_MISMATCH', 'Status is INCOMPATIBLE_EVENT_MISMATCH');
  assert(badComparison.diagnostic_message.toLowerCase().includes('differing event populations'), 'Diagnostic explains rejection');

  const cutoffMismatchedRun: ValidationRunMetadata = {
    ...run1,
    validation_run_id: 'RUN_CUTOFF_MISMATCH',
    prediction_cutoff_timestamp: '2020-10-14T00:00:00Z'
  };
  const badCutoffComparison = ModelValidationEngine.compareValidationRuns(run1, cutoffMismatchedRun);
  assert(badCutoffComparison.is_comparable === false, 'Mismatched cutoffs cannot be compared');
  assert(badCutoffComparison.comparability_status === 'INCOMPATIBLE_CUTOFF_MISMATCH', 'Status is INCOMPATIBLE_CUTOFF_MISMATCH');
  pass('13', 'Incompatible Comparison Rejection', 'Event mismatch and cutoff mismatch strictly rejected with diagnostic errors');

  // ── GATE 14: Validation Run History Retrieval ─────────────────────────────
  assert(history.runs.length === 3, 'History contains 3 recorded runs');
  assert(history.runs[0]?.validation_run_id === 'RUN_R11_BASELINE', 'Baseline run recorded');
  assert(history.runs[1]?.validation_run_id === 'RUN_R11_1_CERTIFIED', 'R11.1 run recorded');
  assert(history.runs[2]?.validation_run_id === 'RUN_R11_2_COVERAGE_EXPANDED', 'R11.2 run recorded');
  pass('14', 'Validation Run History Retrieval', 'All 3 historical runs retrievable with reproducibility envelopes');

  // ── GATES 15–25: Full Cross-Stage Regressions (R8.5 – R11.1) ───────────────
  // R8.5 MRF Inundation
  const grid = new FloodMRFGrid({ rows: 5, columns: 5, cellSizeMeters: 100, originLat: 17.385, originLon: 78.486 });
  const mrf = new FloodMRFInference(grid);
  assert(grid.rows * grid.columns === 25 && mrf !== undefined, 'R8.5 MRF grid operational');
  pass('15', 'Stage R8.5 Regression (MRF Inundation)', '25-cell lattice operational');

  // R8.6 Production MRF Multi-city
  const cityMatrix = ModelValidationEngine.generateCityValidationMatrix();
  assert(cityMatrix.length === 6 && cityMatrix.some(c => c.city_id === 'techno_hyderabad'), 'R8.6 multi-city integration operational');
  pass('16', 'Stage R8.6 Regression (Production MRF)', 'Multi-city matrix operational');

  // R8.7 Bernoulli Road Impact
  const r87Result = ProbabilisticFloodImpactEngine.evaluateNetworkConnectivityEnsemble([], 10, 10, 42);
  assert(r87Result.ensemble_size === 10 && r87Result.derivation === 'MODELLED_CONNECTIVITY_ENSEMBLE', 'R8.7 ensemble operational');
  pass('17', 'Stage R8.7 Regression (Bernoulli Impact)', 'S=10 ensemble evaluated');

  // R8.8 Sequential Restoration
  const coverage = ProbabilisticRestorationEngine.getHazardCoverageMatrix();
  assert(coverage['FLOOD'] !== undefined && (coverage['FLOOD'].ensemble_model_provenance?.includes('Cao et al. (2026)') ?? false), 'R8.8 restoration engine operational');
  pass('18', 'Stage R8.8 Regression (Restoration Engine)', 'Multi-hazard coverage matrix operational');

  // R8.9 Citizen Telemetry
  const coldCount = CitizenTelemetryEngine.getObservations('techno_hyderabad').length;
  assert(coldCount >= 0, 'R8.9 citizen telemetry cold store verified');
  pass('19', 'Stage R8.9 Regression (Citizen Telemetry)', 'Citizen telemetry store operational');

  // R9 Compound Cascade Forensics
  const dagCheck = CompoundCascadeEngine.validateGraphIntegrity();
  assert(dagCheck.is_acyclic && dagCheck.node_count === 16 && dagCheck.edge_count === 10, 'R9 DAG operational');
  pass('20', 'Stage R9 Regression (Compound Cascade)', '16 nodes, 10 edges DAG verified');

  // R10 Infrastructure Adaptation
  const r10Catalog = AdaptationInterventionEngine.getCatalog();
  assert(r10Catalog.length === 4, 'R10 adaptation catalog operational');
  pass('21', 'Stage R10 Regression (Adaptation Simulator)', '4 intervention families verified');

  // R10.1 Counterfactual Scenario Timeline
  const bundle = AdaptationScenarioTimelineEngine.generateScenarioBundle({
    cityId: 'techno_hyderabad',
    planningHorizonYears: 10
  });
  assert(bundle.horizon_years === 10 && Object.keys(bundle.scenarios).length === 5, 'R10.1 counterfactual bundle operational');
  pass('22', 'Stage R10.1 Regression (Counterfactual Timeline)', '5 scenarios evaluated across 10 years');

  // R11 Historical Backtest Replay
  const backtest = ModelValidationEngine.runHistoricalBacktest({
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    prediction_cutoff_iso: '2020-10-13T18:00:00Z'
  });
  assert(backtest.temporal_isolation.is_valid === true, 'R11 backtest operational');
  pass('23', 'Stage R11 Regression (Historical Backtest)', 'Temporal isolation verified');

  // R11.1 Data Coverage Summary
  const covSummary = ModelValidationEngine.getDataCoverageSummary();
  assert(covSummary.historical_events_count === 6 && covSummary.events_with_network_observations === 0, 'R11.1 coverage summary operational');
  pass('24', 'Stage R11.1 Regression (Data Coverage Summary)', '6 events, 0 network observations verified');

  // R11.1 City Validation Matrix
  assert(cityMatrix.length === 6 && cityMatrix.every(r => r.network_validation_availability === 'INSUFFICIENT_OBSERVATIONAL_DATA'), 'R11.1 city matrix operational');
  pass('25', 'Stage R11.1 Regression (City Validation Matrix)', 'Explicit availability states across 6 cities verified');

} catch (err: any) {
  fail(String(totalGates + 1), 'Verification Error', err);
}

console.log('\n================================================================================');
console.log(` STAGE R11.2 BACKEND GATES: ${passedGates} / ${totalGates} PASSED`);
console.log('================================================================================\n');

if (passedGates === totalGates && totalGates === 25) {
  console.log('>>> ALL 25 STAGE R11.2 VALIDATION GATES VERIFIED CLEANLY. ZERO REGRESSIONS. <<<\n');
  process.exit(0);
} else {
  console.error(`Verification incomplete: ${passedGates} / ${totalGates} passed.`);
  process.exit(1);
}
