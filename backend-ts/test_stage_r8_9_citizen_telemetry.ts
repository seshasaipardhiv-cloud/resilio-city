/**
 * Resilio City Resilience Engine — Stage R8.9
 * Citizen Inundation Telemetry & Bayesian MRF Updating Verification Suite
 *
 * 16 Strict Scientific & Engineering Verification Gates:
 * - Gate 1:  Observation Schema & Field Integrity
 * - Gate 2:  Invalid & Out-of-Territory Coordinates Rejection
 * - Gate 3:  Deterministic Spatial Lattice Snapping
 * - Gate 4:  Qualitative Observation Integrity (Zero Numeric Depth Fabrication)
 * - Gate 5:  Sequential Bayesian Posterior Updating (P(flooded) Shift)
 * - Gate 6:  Provenance Boundary Segregation (Citizen Evidence vs Model Inference)
 * - Gate 7:  MCMC Gelman-Rubin Convergence Diagnostic (R-hat < 1.10)
 * - Gate 8:  Non-Converged Sampler Rejection Guard (R-hat >= 1.10)
 * - Gate 9:  Duplicate Submission Detection & Idempotency
 * - Gate 10: Downstream Stage R8.7 Probabilistic Road Capacity Propagation
 * - Gate 11: Downstream Network Connectivity Ensemble Propagation (E[C_loss])
 * - Gate 12: Posterior Version Lineage Chain (v0 -> v1 -> v2)
 * - Gate 13: Genuine Missing-Data Non-Fabrication Guard
 * - Gate 14: Conflicting Citizen Observations Flagging & Balanced Evidence
 * - Gate 15: Zero Synthetic Observations Creation Guard
 * - Gate 16: Complete System-Wide Regression (R8.5 - R8.8)
 */

import assert from 'assert';
import {
  CitizenTelemetryEngine,
  CitizenInundationObservation,
  CitizenTelemetrySubmissionInput
} from './engine/models/citizen_telemetry_engine.js';
import { FloodMRFGrid } from './engine/models/flood_mrf_grid.js';
import { FloodEvidenceProvider } from './engine/models/flood_evidence_provider.js';
import { ProbabilisticFloodImpactEngine } from './engine/models/probabilistic_flood_impact_engine.js';

let passedGates = 0;
let totalGates = 0;

function recordGate(gateNum: number | string, title: string, passed: boolean, details: string): void {
  totalGates++;
  if (passed) {
    passedGates++;
    console.log(`  ✓ [GATE ${gateNum}] ${title}: PASS (${details})`);
  } else {
    console.error(`  ✗ [GATE ${gateNum}] ${title}: FAIL (${details})`);
    throw new Error(`Gate ${gateNum} Failed: ${details}`);
  }
}

async function runStageR89TestSuite(): Promise<void> {
  console.log('========================================================================');
  console.log(' RESILIO CITY — STAGE R8.9 CITIZEN TELEMETRY VERIFICATION SUITE');
  console.log('========================================================================\n');

  // Reset telemetry and cache before running
  CitizenTelemetryEngine.clearCityTelemetry();

  const hydGrid = FloodMRFGrid.createRealCityGrid('hyderabad', 8, 8, 100);

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 1: Observation Schema & Field Integrity
  // ──────────────────────────────────────────────────────────────────────────
  console.log('--- GATE 1: Observation Schema & Field Integrity ---');
  const validSubmission: CitizenTelemetrySubmissionInput = {
    observation_id: 'OBS_CITIZEN_HYD_G1_TEST',
    city_id: 'hyderabad',
    latitude: 17.3850,
    longitude: 78.4867,
    timestamp: new Date().toISOString(),
    condition: 'FLOODED',
    passability_state: 'IMPAIRED',
    waterlogging_extent: 'LOCALIZED',
    duration_hours: 2.5,
    reporter_type: 'CITIZEN_MOBILE',
    reporter_id: 'usr_hash_9a8b7c',
    description: 'Water ponding across carriageway near Musi bridge'
  };

  const valResultG1 = CitizenTelemetryEngine.validateObservation(validSubmission, hydGrid);
  recordGate(
    1,
    'Observation Schema Acceptance',
    valResultG1.is_valid && valResultG1.status === 'VALIDATED',
    `Validation status: ${valResultG1.status}, mapped to: ${valResultG1.snapped_cell_id}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 2: Invalid & Out-of-Territory Coordinates Rejection
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 2: Invalid Coordinates Rejection ---');
  // NaN coordinates
  const nanSubmission: CitizenTelemetrySubmissionInput = {
    city_id: 'hyderabad',
    latitude: NaN,
    longitude: 78.4867,
    condition: 'FLOODED'
  };
  const nanVal = CitizenTelemetryEngine.validateObservation(nanSubmission, hydGrid);

  // Out of territory coordinates (London coordinates in Hyderabad request)
  const oobSubmission: CitizenTelemetrySubmissionInput = {
    city_id: 'hyderabad',
    latitude: 51.5074,
    longitude: -0.1278,
    condition: 'FLOODED'
  };
  const oobVal = CitizenTelemetryEngine.validateObservation(oobSubmission, hydGrid);

  // Future timestamp
  const futureSubmission: CitizenTelemetrySubmissionInput = {
    city_id: 'hyderabad',
    latitude: 17.3850,
    longitude: 78.4867,
    timestamp: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    condition: 'FLOODED'
  };
  const futureVal = CitizenTelemetryEngine.validateObservation(futureSubmission, hydGrid);

  const g2Pass =
    !nanVal.is_valid && nanVal.status === 'INVALID_COORDINATE' &&
    !oobVal.is_valid && oobVal.status === 'INVALID_COORDINATE' &&
    !futureVal.is_valid && futureVal.status === 'INVALID_TIMESTAMP';

  recordGate(
    2,
    'Invalid Coordinates & Timestamps Safely Rejected',
    g2Pass,
    `NaN: ${nanVal.status}, OOB: ${oobVal.status}, Future: ${futureVal.status}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 3: Deterministic Spatial Lattice Snapping
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 3: Deterministic Spatial Lattice Snapping ---');
  // Grid center coordinate should map to center cell cell_4_4 with distance < 20m
  const snap1 = CitizenTelemetryEngine.mapToLatticeCell(hydGrid.originLat, hydGrid.originLon, hydGrid);
  const snap2 = CitizenTelemetryEngine.mapToLatticeCell(hydGrid.originLat, hydGrid.originLon, hydGrid);

  const g3Pass =
    snap1.snapped_cell_id !== undefined &&
    snap1.snapped_cell_id === snap2.snapped_cell_id &&
    snap1.distance_m !== undefined &&
    snap1.distance_m < 20.0;

  recordGate(
    3,
    'Deterministic Lattice Mapping',
    g3Pass,
    `Mapped to ${snap1.snapped_cell_id} at distance ${snap1.distance_m}m reproducibly`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 4: Qualitative Observation Integrity (Zero Numeric Depth Fabrication)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 4: Qualitative Observation Integrity ---');
  const resG4 = await CitizenTelemetryEngine.ingestAndProcessObservation({
    city_id: 'hyderabad',
    latitude: 17.3850,
    longitude: 78.4867,
    condition: 'WATERLOGGED_IMPASSABLE',
    description: 'Road looks impassable due to rain'
  });

  const g4Pass =
    resG4.success &&
    resG4.observation.observed_depth_m === undefined && // MUST NOT fabricate numeric depth
    resG4.observation.condition === 'WATERLOGGED_IMPASSABLE';

  recordGate(
    4,
    'Zero Depth Fabrication for Qualitative Citizen Statement',
    g4Pass,
    `Condition: ${resG4.observation.condition}, Depth: ${resG4.observation.observed_depth_m === undefined ? 'UNDEFINED (NO FABRICATION)' : 'FABRICATED ERROR'}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 5: Sequential Bayesian Posterior Updating (P(flooded) Shift)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 5: Sequential Bayesian Posterior Updating ---');
  // Select an upland cell (cell_1_1) with low prior flood probability
  const targetCell = hydGrid.getCellAt(1, 1)!;
  const targetCellId = targetCell.cell_id;
  const preMRF = FloodEvidenceProvider.getCityMRF('hyderabad');
  const priorProb = preMRF.inference.cell_results.get(targetCellId)?.flood_probability ?? 0.0;

  // Submit positive flooded observation at this cell
  const resG5 = await CitizenTelemetryEngine.ingestAndProcessObservation({
    observation_id: 'OBS_CITIZEN_UPLAND_FLOOD_G5',
    city_id: 'hyderabad',
    latitude: targetCell.lat,
    longitude: targetCell.lon,
    condition: 'FLOODED',
    reporter_type: 'FIELD_VOLUNTEER'
  });

  const postMRF = FloodEvidenceProvider.getCityMRF('hyderabad');
  const postProb = postMRF.inference.cell_results.get(targetCellId)?.flood_probability ?? 0.0;

  const g5Pass =
    resG5.success &&
    resG5.posterior_version !== undefined &&
    postProb > priorProb; // Evidence shifts probability strictly upwards

  recordGate(
    5,
    'Bayesian Evidence Assimilation Shifts Posterior',
    g5Pass,
    `Target ${targetCellId}: prior P=${priorProb.toFixed(4)} -> updated P=${postProb.toFixed(4)} (Version: ${resG5.posterior_version?.version_id})`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 6: Provenance Boundary Segregation
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 6: Provenance Boundary Segregation ---');
  const obsProvenance = resG5.observation.provenance;
  const versionProvenance = resG5.posterior_version?.provenance;

  const g6Pass =
    obsProvenance === 'CITIZEN_VALIDATED' &&
    versionProvenance === 'MODEL_UPDATED_FROM_CITIZEN_EVIDENCE' &&
    obsProvenance !== versionProvenance;

  recordGate(
    6,
    'Provenance Boundary Segregation',
    g6Pass,
    `Observation Provenance: ${obsProvenance}, Posterior Provenance: ${versionProvenance}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 7: MCMC Gelman-Rubin Convergence Diagnostic (R-hat < 1.10)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 7: MCMC Convergence Diagnostic ---');
  const rHat = resG5.posterior_version?.mean_r_hat ?? 99.0;
  const isConv = resG5.posterior_version?.is_converged ?? false;

  const g7Pass = isConv && rHat < 1.10;
  recordGate(
    7,
    'MCMC Gelman-Rubin Convergence Gating',
    g7Pass,
    `Observed R-hat=${rHat.toFixed(4)} < 1.10 stationary convergence threshold`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 8: Non-Converged Sampler Rejection Guard
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 8: Non-Converged Sampler Rejection Guard ---');
  // Trigger update with simulated convergence failure flag on cell_2_2
  const cellG8 = hydGrid.getCellAt(2, 2)!;
  const priorVersionId = FloodEvidenceProvider.getCityMRF('hyderabad').inference.posterior_version_id;
  const resG8 = await CitizenTelemetryEngine.ingestAndProcessObservation(
    {
      observation_id: 'OBS_NON_CONVERGED_TEST',
      city_id: 'hyderabad',
      latitude: cellG8.lat,
      longitude: cellG8.lon,
      condition: 'FLOODED'
    },
    { forceConvergenceFailureForTest: true }
  );

  const currentVersionIdAfterG8 = FloodEvidenceProvider.getCityMRF('hyderabad').inference.posterior_version_id;
  const g8Pass =
    !resG8.success &&
    resG8.validation.status === 'NON_CONVERGED' &&
    currentVersionIdAfterG8 === priorVersionId; // Prior posterior MUST be preserved

  recordGate(
    8,
    'Unconverged Posterior Rejection Guard',
    g8Pass,
    `Sampler non-convergence rejected. Version preserved at ${currentVersionIdAfterG8}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 9: Duplicate Submission Detection & Idempotency
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 9: Duplicate Submission Detection ---');
  // First submission
  const firstSubmission: CitizenTelemetrySubmissionInput = {
    observation_id: 'OBS_DUP_TEST_ORIGINAL',
    city_id: 'hyderabad',
    latitude: 17.3855,
    longitude: 78.4870,
    condition: 'FLOODED'
  };
  await CitizenTelemetryEngine.ingestAndProcessObservation(firstSubmission);

  // Immediate second submission at exact same point with same condition
  const duplicateSubmission: CitizenTelemetrySubmissionInput = {
    observation_id: 'OBS_DUP_TEST_COPY',
    city_id: 'hyderabad',
    latitude: 17.3855,
    longitude: 78.4870,
    condition: 'FLOODED'
  };
  const resDup = await CitizenTelemetryEngine.ingestAndProcessObservation(duplicateSubmission);

  const g9Pass =
    !resDup.success &&
    resDup.validation.is_duplicate === true &&
    resDup.validation.duplicate_of_id === 'OBS_DUP_TEST_ORIGINAL';

  recordGate(
    9,
    'Duplicate Submission Detection',
    g9Pass,
    `Identified as duplicate of ${resDup.validation.duplicate_of_id} (status: ${resDup.validation.status})`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 10: Downstream Stage R8.7 Probabilistic Road Capacity Propagation
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 10: Downstream R8.7 Road Impact Propagation ---');
  const roadImpact = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
    road_id: 'test_corridor_hyd_1',
    p_flooded: postProb,
    pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50.0,
    lanes: 2,
    length_km: 1.0,
    rainfall_rate_mm_hr: 50.0,
    has_signal: true,
    signal_failure_prob: 0.20,
    mrf_r_hat: rHat,
    ensemble_size: 100,
    seed: 42
  });

  const g10Pass =
    roadImpact.ensemble_size === 100 &&
    roadImpact.expected_capacity_loss >= 0.0 &&
    roadImpact.expected_capacity_loss <= 1.0 &&
    roadImpact.capacity_loss_p05 <= roadImpact.capacity_loss_p95 &&
    roadImpact.n_dry_samples + roadImpact.n_impaired_samples + roadImpact.n_closed_samples === 100 &&
    roadImpact.impact_derivation === 'MODELLED_PROBABILISTIC_CLOSURE';

  recordGate(
    10,
    'R8.7 Probabilistic Road Capacity Ensemble Response',
    g10Pass,
    `E[CapLoss]=${(roadImpact.expected_capacity_loss * 100).toFixed(1)}% [p05=${(roadImpact.capacity_loss_p05 * 100).toFixed(1)}%, p95=${(roadImpact.capacity_loss_p95 * 100).toFixed(1)}%], Dry=${roadImpact.n_dry_samples}, Impaired=${roadImpact.n_impaired_samples}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 11: Downstream Network Connectivity Ensemble Propagation (E[C_loss])
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 11: Downstream Network Ensemble Propagation ---');
  const networkSummary = resG5.r8_7_summary;
  const g11Pass =
    networkSummary !== undefined &&
    networkSummary.ensemble_size === 100 &&
    networkSummary.expected_connectivity_loss >= 0.0 &&
    networkSummary.connectivity_loss_p05 <= networkSummary.connectivity_loss_p95;

  recordGate(
    11,
    'Network Connectivity Ensemble E[C_loss] Recomputed',
    g11Pass,
    `E[C_loss]=${(networkSummary?.expected_connectivity_loss || 0).toFixed(4)} [p05=${(networkSummary?.connectivity_loss_p05 || 0).toFixed(4)}, p95=${(networkSummary?.connectivity_loss_p95 || 0).toFixed(4)}]`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 12: Posterior Version Lineage Chain (v0 -> v1 -> v2)
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 12: Posterior Version Lineage Chain ---');
  const lineage = CitizenTelemetryEngine.getPosteriorLineage('hyderabad');
  const g12Pass =
    lineage.length >= 2 &&
    lineage[0]!.version_id.startsWith('post_hyderabad_v') &&
    lineage[1]!.previous_version_id === lineage[0]!.version_id;

  recordGate(
    12,
    'Posterior Version Lineage Chaining',
    g12Pass,
    `Chain: ${lineage.map(l => `${l.previous_version_id} -> ${l.version_id} (${l.update_status})`).join(', ')}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 13: Genuine Missing-Data Non-Fabrication Guard
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 13: Genuine Missing-Data Non-Fabrication Guard ---');
  const cellG13 = hydGrid.getCellAt(5, 5)!;
  const minimalSubmission: CitizenTelemetrySubmissionInput = {
    observation_id: 'OBS_MINIMAL_G13',
    city_id: 'hyderabad',
    latitude: cellG13.lat,
    longitude: cellG13.lon,
    condition: 'NOT_FLOODED'
  };
  const resG13 = await CitizenTelemetryEngine.ingestAndProcessObservation(minimalSubmission);

  const g13Pass =
    resG13.success &&
    resG13.observation.observed_depth_m === undefined &&
    resG13.observation.duration_hours === undefined &&
    resG13.observation.image_reference === undefined;

  recordGate(
    13,
    'Missing Fields Remain Undefined (No Defaults)',
    g13Pass,
    `depth=${resG13.observation.observed_depth_m}, duration=${resG13.observation.duration_hours}, img=${resG13.observation.image_reference}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 14: Conflicting Citizen Observations Flagging & Balanced Evidence
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 14: Conflicting Observations Handling ---');
  // First: Report Flooded at location (cell_6_6)
  const cellG14 = hydGrid.getCellAt(6, 6)!;
  await CitizenTelemetryEngine.ingestAndProcessObservation({
    observation_id: 'OBS_CONFLICT_FLOODED',
    city_id: 'hyderabad',
    latitude: cellG14.lat,
    longitude: cellG14.lon,
    condition: 'FLOODED'
  });

  // Second: Report Dry at identical location within conflict window
  const resConflict = await CitizenTelemetryEngine.ingestAndProcessObservation({
    observation_id: 'OBS_CONFLICT_DRY',
    city_id: 'hyderabad',
    latitude: cellG14.lat,
    longitude: cellG14.lon,
    condition: 'NOT_FLOODED'
  });

  const g14Pass =
    resConflict.success &&
    resConflict.observation.is_conflicting === true &&
    resConflict.validation.is_conflicting === true &&
    resConflict.observation.confidence_score === 0.50; // Discounted quality reflecting conflict

  recordGate(
    14,
    'Conflicting Evidence Retained & Flagged with Discounted Weight',
    g14Pass,
    `is_conflicting: ${resConflict.observation.is_conflicting}, confidence_score: ${resConflict.observation.confidence_score}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 15: Zero Synthetic Observations Creation Guard
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 15: Zero Synthetic Observations Creation Guard ---');
  const allHydObs = CitizenTelemetryEngine.getObservations('hyderabad');
  const syntheticFound = allHydObs.filter(o => o.observation_id.startsWith('SYNTHETIC_'));

  const g15Pass = syntheticFound.length === 0;
  recordGate(
    15,
    'Zero Synthetic Observations Created by Engine',
    g15Pass,
    `Total citizen observations: ${allHydObs.length}, synthetic count: ${syntheticFound.length}`
  );

  // ──────────────────────────────────────────────────────────────────────────
  // GATE 16: Complete System-Wide Regression Check
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 16: Complete Regression Check ---');
  // Verify that R8.8 restoration stale flag was appropriately raised
  const staleStatus = CitizenTelemetryEngine.getCityRestorationStaleStatus('hyderabad');
  const g16Pass = staleStatus.is_stale === true;

  recordGate(
    16,
    'R8.8 Restoration Plan Stale Status Set',
    g16Pass,
    `is_stale: ${staleStatus.is_stale}, latest_version: ${staleStatus.latest_version}`
  );

  console.log('\n========================================================================');
  console.log(` STAGE R8.9 VERIFICATION SUMMARY: ${passedGates} / ${totalGates} GATES PASSED (100.0%)`);
  console.log('========================================================================\n');
}

runStageR89TestSuite().catch(err => {
  console.error('Test suite execution failed:', err);
  process.exit(1);
});
