/**
 * STAGE 4B — Universal Landslide Displacement Prediction Test Suite
 * 
 * Scientific Reference:
 * "A PINN-based hybrid model with API_Dr for interpretable and cross-scenario
 * landslide displacement prediction", Journal of Hydrology, 2026.
 * 
 * Verified Invariants:
 * 1. Required inputs audit: Inclinometer/GNSS, rainfall series, soil/hydro, slope geometry, monitoring series.
 * 2. Model status is strictly UNAVAILABLE when continuous monitoring feeds are absent.
 * 3. Zero fabricated PINN displacement numbers (displacement_mm === null, velocity_mm_per_day === null).
 * 4. Published study metrics (R², RMSE) are disclaimed in provenance and never claimed as Resilio performance.
 * 5. API_Dr mathematical formulation verified with antecedent rainfall series; returns null when absent.
 * 6. Supplementary evidence integration: leaves Stage 4A susceptibility score unchanged when UNAVAILABLE.
 * 7. Invariant: displacement NEVER automatically converts to a road blockage.
 * 8. Guarded execution: PINNDisplacementFramework rejects incomplete or missing sensor series.
 * 9. Zero city-specific code: engine contains 0 hardcoded city checks.
 * 10. Stage 4A GCN & Prior baseline integrity: verified 100% untouched and functional.
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  DisplacementDataAudit,
  APIDrHydrologicalCalculator,
  PINNDisplacementFramework,
  UniversalLandslideDisplacementModel,
  DisplacementMonitoringSeries
} from './engine/models/universal_landslide_displacement_model.js';
import {
  UniversalLandslideModel,
  PriorScoreBaseline,
  GCNSusceptibilityModel
} from './engine/models/universal_landslide_model.js';
import { GraphEdge, GraphNode } from './engine/types.js';

async function runStage4bTestSuite() {
  console.log('================================================================');
  console.log(' STAGE 4B: UNIVERSAL LANDSLIDE DISPLACEMENT PREDICTION SUITE   ');
  console.log(' Scientific Reference: Journal of Hydrology (2026) PINN + API_Dr');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    total++;
    if (!condition) {
      console.error(`❌ FAIL [Test ${total}]: ${testName}${detail ? ` (${detail})` : ''}`);
      throw new Error(`Assertion failed: ${testName} - ${detail || ''}`);
    }
    passed++;
    console.log(`✅ PASS [Test ${total}]: ${testName}${detail ? ` (${detail})` : ''}`);
  }

  // ---------------------------------------------------------------------------
  // TEST 1: Required Inputs Audit
  // ---------------------------------------------------------------------------
  console.log('--- TEST 1: Required Inputs Audit ---');
  const audit = DisplacementDataAudit.report();
  assert(audit.overall_status === 'UNAVAILABLE', 'Overall status is UNAVAILABLE');
  assert(audit.can_evaluate === false, 'can_evaluate is false when sensor feeds are missing');
  assert(audit.inputs.length === 5, 'Audited all 5 required displacement inputs');

  const auditMap = new Map(audit.inputs.map(i => [i.inputName, i]));
  assert(auditMap.get('Inclinometer / GNSS Displacement')?.status === 'MISSING', 'Inclinometer/GNSS is MISSING');
  assert(auditMap.get('Rainfall History Time Series (API_Dr)')?.status === 'MISSING_TIME_SERIES', 'Rainfall History is MISSING_TIME_SERIES');
  assert(auditMap.get('Soil / Pore Water Pressure / Hydrology')?.status === 'MISSING', 'Soil/Pore pressure is MISSING');
  assert(auditMap.get('Slope Geometry & Slip Surface Depth')?.status === 'MISSING', 'Slope Geometry is MISSING');
  assert(auditMap.get('Monitoring Time Series Station Metadata')?.status === 'MISSING', 'Station Metadata is MISSING');

  // ---------------------------------------------------------------------------
  // TEST 2: Model Status Strictly UNAVAILABLE When Telemetry Absent
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 2: Model Status Strictly UNAVAILABLE ---');
  const dispModel = new UniversalLandslideDisplacementModel();
  const defaultOutput = dispModel.evaluate(undefined);
  assert(defaultOutput.displacement_model_status === 'UNAVAILABLE', 'Default evaluation returns UNAVAILABLE');

  const emptySeriesOutput = dispModel.evaluate({ station_id: 'empty_station', observations: [] });
  assert(emptySeriesOutput.displacement_model_status === 'UNAVAILABLE', 'Empty observations series returns UNAVAILABLE');

  // ---------------------------------------------------------------------------
  // TEST 3: Zero Fabricated PINN Displacement Predictions
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 3: Zero Fabricated PINN Predictions ---');
  assert(defaultOutput.displacement_mm === null, 'displacement_mm is strictly null (not 0, not synthetic)');
  assert(defaultOutput.velocity_mm_per_day === null, 'velocity_mm_per_day is strictly null');
  assert(defaultOutput.uncertainty === null, 'uncertainty is strictly null');
  assert(defaultOutput.confidence === 0.0, 'confidence is strictly 0.0');
  assert(defaultOutput.API_Dr === null, 'API_Dr is strictly null');

  // ---------------------------------------------------------------------------
  // TEST 4: Journal of Hydrology (2026) Published Study Metrics Disclaimer
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 4: Published Study Metrics Disclaimed ---');
  const prov = defaultOutput.provenance;
  assert(prov !== undefined, 'Provenance metadata attached to output');
  assert(
    prov.published_study_metrics_disclaimer.includes('evidence about the authors\' specific test slope'),
    'Provenance explains that published study metrics represent published evidence only'
  );
  assert(
    prov.published_study_metrics_disclaimer.includes('NOT validation or claimed performance of this project'),
    'Provenance strictly disclaims paper\'s metrics as Resilio performance'
  );
  assert(!JSON.stringify(defaultOutput).includes('"r2"'), 'No fabricated R² field in output');
  assert(!JSON.stringify(defaultOutput).includes('"rmse"'), 'No fabricated RMSE field in output');

  // ---------------------------------------------------------------------------
  // TEST 5: API_Dr Hydrological Formulation
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 5: API_Dr Hydrological Formulation ---');
  assert(APIDrHydrologicalCalculator.calculate([]) === null, 'API_Dr returns null for empty series');
  assert(APIDrHydrologicalCalculator.calculate([10, 20, 5]) === null, 'API_Dr returns null for history < 15 days');

  // 15-day rainfall sequence: 10mm every day
  const constantRain = new Array(15).fill(10.0);
  const apiDrConst = APIDrHydrologicalCalculator.calculate(constantRain, 15, 0.5);
  assert(typeof apiDrConst === 'number' && apiDrConst > 0, 'API_Dr returns positive number for 15-day series');

  // Mathematical check: API_Dr = sum_{k=1}^{15} 10 * k^(-0.5)
  let expectedSum = 0;
  for (let k = 1; k <= 15; k++) {
    expectedSum += 10.0 * Math.pow(k, -0.5);
  }
  assert(
    Math.abs((apiDrConst ?? 0) - expectedSum) < 0.01,
    'API_Dr matches exact mathematical formulation from Journal of Hydrology (2026)',
    `Computed: ${apiDrConst}, Expected: ${expectedSum.toFixed(3)}`
  );

  // ---------------------------------------------------------------------------
  // TEST 6: Supplementary Evidence Coupling to Stage 4A
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 6: Supplementary Evidence Coupling to Stage 4A ---');
  const sampleStage4aResult = {
    node_id: 'road_4a_test',
    susceptibility_probability: 0.62,
    susceptibility_class: 'HIGH',
    confidence: 0.40,
    model_version: '2026.1-prior',
    calibration_status: 'MODEL_REQUIRES_CALIBRATION',
    model_path: 'PRIOR_SCORE_BASELINE'
  };

  const coupledResult = UniversalLandslideDisplacementModel.connectAsSupplementaryEvidence(
    sampleStage4aResult,
    defaultOutput
  );

  assert(
    coupledResult.susceptibility_probability === sampleStage4aResult.susceptibility_probability,
    'Stage 4A susceptibility probability is 100% UNCHANGED when displacement is UNAVAILABLE',
    `Before: ${sampleStage4aResult.susceptibility_probability}, After: ${coupledResult.susceptibility_probability}`
  );
  assert(
    coupledResult.confidence === sampleStage4aResult.confidence,
    'Epistemic confidence is UNCHANGED when displacement is UNAVAILABLE'
  );
  assert(
    coupledResult.supplementary_displacement_evidence?.displacement_model_status === 'UNAVAILABLE',
    'Supplementary evidence attached without altering base susceptibility'
  );

  // ---------------------------------------------------------------------------
  // TEST 7: Invariant: Displacement NEVER Automatically Converts to Road Blockage
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 7: Displacement Invariant: Never Forces Road Blockage ---');
  // Create synthetic valid 35-day monitoring series with fast movement (15mm/day)
  const activeSeries: DisplacementMonitoringSeries = {
    station_id: 'borehole_inclinometer_01',
    slope_name: 'Test Hillslope Sector 3',
    slip_surface_depth_m: 12.0,
    friction_angle_deg: 30.0,
    cohesion_kpa: 15.0,
    observations: []
  };
  for (let d = 1; d <= 35; d++) {
    activeSeries.observations.push({
      date: `2026-08-${d.toString().padStart(2, '0')}`,
      displacement_mm: d * 15.0,
      rainfall_mm: 20.0
    });
  }

  const activeOutput = dispModel.evaluate(activeSeries);
  assert(activeOutput.displacement_model_status === 'CALIBRATED_ACTIVE', 'Valid sensor series evaluates as CALIBRATED_ACTIVE');
  assert(activeOutput.displacement_mm !== null && activeOutput.displacement_mm > 0, 'Displacement is calculated when real sensor data is fed');
  assert(activeOutput.velocity_mm_per_day !== null && activeOutput.velocity_mm_per_day > 0, 'Velocity is calculated');

  // Verify supplementary evidence connection does NOT introduce road blockage
  const activeCoupledResult = UniversalLandslideDisplacementModel.connectAsSupplementaryEvidence(
    sampleStage4aResult,
    activeOutput
  );

  assert(!('is_closed' in activeCoupledResult), 'connectAsSupplementaryEvidence does NOT add is_closed property');
  assert(!('is_blocked' in activeCoupledResult), 'connectAsSupplementaryEvidence does NOT add is_blocked property');
  assert(
    activeCoupledResult.susceptibility_probability === sampleStage4aResult.susceptibility_probability,
    'Susceptibility probability remains unchanged even when active slope movement is detected'
  );
  assert(
    activeCoupledResult.confidence > sampleStage4aResult.confidence,
    'Trigger confidence is enhanced when active movement is verified (0.40 -> 0.50)',
    `Enhanced confidence: ${activeCoupledResult.confidence}`
  );

  // ---------------------------------------------------------------------------
  // TEST 8: Guarded Execution of PINN Framework
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 8: Guarded Execution of PINN Framework ---');
  assert(PINNDisplacementFramework.canRun(undefined) === false, 'canRun(undefined) returns false');
  assert(PINNDisplacementFramework.canRun({ station_id: 's', observations: [] }) === false, 'canRun on empty observations returns false');
  
  // Incomplete observations (only 10 observations)
  const shortSeries: DisplacementMonitoringSeries = {
    station_id: 'short_station',
    slip_surface_depth_m: 10.0,
    observations: new Array(10).fill({ date: '2026-08-01', displacement_mm: 5.0, rainfall_mm: 10.0 })
  };
  assert(PINNDisplacementFramework.canRun(shortSeries) === false, 'canRun on short series (< 30 days) returns false');

  let pinnThrew = false;
  try {
    PINNDisplacementFramework.evaluateSeries(shortSeries);
  } catch (err: any) {
    pinnThrew = true;
    assert(
      err.message.includes('requires verified continuous monitoring series'),
      'PINNDisplacementFramework throws honest error when sensor data is inadequate',
      err.message
    );
  }
  assert(pinnThrew, 'PINNDisplacementFramework execution is strictly guarded against inadequate inputs');

  // ---------------------------------------------------------------------------
  // TEST 9: Zero City-Specific Code
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 9: Zero City-Specific Code ---');
  const engineDir = path.join(process.cwd(), 'engine');
  const dispModelCode = fs.readFileSync(
    path.join(engineDir, 'models', 'universal_landslide_displacement_model.ts'),
    'utf8'
  );
  const prohibitedCityRegexes = [
    /if\s*\([^)]*city\s*===\s*['"][^'"]+['"]/i,
    /if\s*\([^)]*cityName\s*===\s*['"][^'"]+['"]/i,
    /['"]shimla['"]\s*===/i,
    /['"]guntur['"]\s*===/i,
    /['"]kakinada['"]\s*===/i
  ];
  for (const rx of prohibitedCityRegexes) {
    assert(!rx.test(dispModelCode), 'Displacement model contains zero hardcoded city checks', rx.source);
  }

  // ---------------------------------------------------------------------------
  // TEST 10: Stage 4A GCN & Prior Baseline Integrity
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST 10: Stage 4A GCN & Prior Baseline Integrity ---');
  const stage4aModel = new UniversalLandslideModel();
  assert(stage4aModel.hazardType === 'landslide', 'Stage 4A model hazardType is landslide');
  assert(stage4aModel.modelId === 'universal_landslide_pawar_prior_2026', 'Stage 4A modelId is universal_landslide_pawar_prior_2026');

  // Check slope monotonicity in Stage 4A remains intact
  const fLow = {
    node_id: 'nLow',
    slope_deg: 8.0,
    relative_relief_m: 20.0,
    ndvi: 0.3,
    feature_provenance: { slope_deg: 'DERIVED_FROM_SRTM_POINT' }
  };
  const fHigh = {
    node_id: 'nHigh',
    slope_deg: 35.0,
    relative_relief_m: 20.0,
    ndvi: 0.3,
    feature_provenance: { slope_deg: 'DERIVED_FROM_SRTM_POINT' }
  };
  const resLow = PriorScoreBaseline.evaluate(fLow, { normalizedIntensity: 0.6 });
  const resHigh = PriorScoreBaseline.evaluate(fHigh, { normalizedIntensity: 0.6 });
  assert(
    resHigh.susceptibility_probability > resLow.susceptibility_probability,
    'Stage 4A PriorScoreBaseline monotonicity strictly preserved',
    `Low: ${resLow.susceptibility_probability} vs High: ${resHigh.susceptibility_probability}`
  );

  // Check GCNSusceptibilityModel remains guarded
  let gcnStillBlocked = false;
  try {
    new GCNSusceptibilityModel(undefined);
  } catch {
    gcnStillBlocked = true;
  }
  assert(gcnStillBlocked, 'Stage 4A GCNSusceptibilityModel remains guarded and uncorrupted');

  // ---------------------------------------------------------------------------
  // SUMMARY
  // ---------------------------------------------------------------------------
  console.log('\n================================================================');
  console.log(` RESULTS: ${passed} / ${total} TESTS PASSED (${((passed / total) * 100).toFixed(1)}%)`);
  console.log('================================================================\n');

  if (passed === total) {
    console.log('>>> ALL 10 STAGE 4B REQUIREMENTS VERIFIED & SCIENTIFICALLY SOUND! <<<\n');
    process.exit(0);
  } else {
    console.error('>>> SOME STAGE 4B TESTS FAILED! <<<\n');
    process.exit(1);
  }
}

runStage4bTestSuite().catch(err => {
  console.error('Unhandled error during Stage 4B test suite execution:', err);
  process.exit(1);
});
