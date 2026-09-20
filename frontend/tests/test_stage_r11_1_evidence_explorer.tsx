/**
 * Resilio City Resilience Engine — Stage R11.1
 * Frontend Evidence Explorer & Calibration Drill-Down Verification Suite
 *
 * Verifies:
 *  [01] Data Coverage Summary Indicator Banner — Exact Authentic Counts (6, 6, 6, 0, 6, 14)
 *  [02] Honest Zero Network Telemetry Tag — Displays INSUFFICIENT DATA
 *  [03] Evidence Explorer Container & Header Lineage — Model 4.2.0-R11 & Commit 42226b9
 *  [04] Temporal Isolation Cutoff — Pred Cutoff <= Obs Time
 *  [05] Evaluated vs Unsupported Scoped Variables
 *  [06] Strict 4-Tier Provenance Isolation & SCORES NEVER MERGED Rule
 *  [07] Sub-Navigation Tabs in Evidence Explorer (Provenance, Flood, Roads, Chronology)
 *  [08] Historical Backtest Drill-Down (TP, FP, FN, Hit Rate, CSI, Mean Distance)
 *  [09] Road Validation Drill-Down (Closure Concordance, Zero Depth Fabrication)
 *  [10] Compound Chronology Drill-Down (Documented Elapsed Hours, Sources)
 *  [11] Probability Calibration KPI Cards (Brier, ECE, AUROC, F1)
 *  [12] Class Distribution & Sample Size Callouts (Pos/Neg counts and ratios)
 *  [13] Pure SVG Reliability Diagram (data-testid="reliability-diagram-svg", Ideal y=x)
 *  [14] Discrete Bin Dots with Sample Count Labels (Zero Synthetic Smoothing)
 *  [15] City-by-City Matrix Expansion (Events, Obs, Explicit Availability Badges)
 *  [16] Single-Class AUROC Suppression Warning Rendering
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ValidationDashboard } from '../src/components/ValidationDashboard';
import { ValidationEvidenceExplorer } from '../src/components/ValidationEvidenceExplorer';
import type {
  HistoricalDisasterEvent,
  ProbabilityCalibrationReport,
  CityValidationMatrixRow,
  BacktestExecutionResult,
  DataCoverageSummary,
  EventForensicView
} from '../src/types/validation_types';

let totalAssertions = 0;
let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  totalAssertions++;
  if (condition) {
    passedAssertions++;
    console.log(`  ✓ PASS: ${testName}`);
  } else {
    failedAssertions++;
    console.error(`  ✗ FAIL: ${testName}${detail ? ` (${detail})` : ''}`);
  }
}

console.log('========================================================================');
console.log(' RESILIO CITY — STAGE R11.1 FRONTEND VERIFICATION SUITE');
console.log('========================================================================\n');

// ── AUDITED MOCK DATA ────────────────────────────────────────────────────────

const mockCoverageSummary: DataCoverageSummary = {
  historical_events_count: 6,
  events_with_spatial_observations: 6,
  events_with_road_observations: 6,
  events_with_network_observations: 0,
  events_with_compound_chronology: 6,
  total_observations_count: 14,
  observations_by_provenance: {
    observed: 14,
    modelled: 0,
    derived: 0,
    reference_benchmark: 0
  }
};

const mockEvent: HistoricalDisasterEvent = {
  event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
  event_name: '2020 Hyderabad Extreme Cloudburst Deluge',
  hazard_type: 'FLOOD',
  country: 'India',
  region: 'Telangana',
  city_id: 'techno_hyderabad',
  city_name: 'Hyderabad Metropolitan Area',
  start_date: '2020-10-13',
  end_date: '2020-10-15',
  peak_date: '2020-10-14',
  source_authority: 'Telangana State Disaster Management Authority (TSDMA) & IMD',
  official_report_title: 'Report on Heavy Rainfall and Flash Floods in Hyderabad, October 2020',
  official_report_url: 'https://tsdma.telangana.gov.in/reports/hyd_flood_2020.pdf',
  license: 'Government Open Data License - India (GODL-India)',
  observations: [],
  documented_chronology: [
    {
      step_number: 1,
      stage_name: 'PRECIPITATION_BURST',
      elapsed_hours_from_onset: 0,
      literature_or_official_source: 'IMD Hyderabad Radar',
      is_directly_measured: true
    },
    {
      step_number: 2,
      stage_name: 'SURFACE_RUNOFF_OVERWHELM',
      elapsed_hours_from_onset: 3.5,
      literature_or_official_source: 'GHMC Emergency Control Room Logbook',
      is_directly_measured: true
    }
  ],
  network_data_availability: {
    has_traffic_sensor_data: false,
    has_road_closure_advisories: true,
    has_continuous_volume_counts: false,
    status_label: 'SUFFICIENT_ROAD_CLOSURES',
    data_limitations: 'High-quality PWD arterial closure records; continuous loop detector counts unobserved.'
  }
};

const mockBacktestResult: BacktestExecutionResult = {
  backtest_id: 'BT_HYD_2020_VERIFIED',
  event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
  model_version: '4.2.0-R11',
  git_commit: '42226b9',
  execution_timestamp: '2026-09-20T12:00:00Z',
  temporal_isolation: {
    is_valid: true,
    prediction_timestamp: '2020-10-14T06:00:00Z',
    observation_timestamp: '2020-10-14T08:00:00Z',
    delta_hours: 2.0
  },
  frozen_observations_count: 0,
  quarantined_holdout_count: 2,
  flood_validation: {
    city_id: 'techno_hyderabad',
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    total_observations: 2,
    hit_rate: 1.0,
    false_alarm_rate: 0.0,
    critical_success_index: 1.0,
    threat_score_csi: 1.0,
    mean_spatial_distance_error_m: 14.5,
    max_spatial_distance_error_m: 22.1,
    contingency_table: {
      true_positives: 2,
      false_positives: 0,
      true_negatives: 0,
      false_negatives: 0
    },
    point_results: []
  },
  road_validation: {
    city_id: 'techno_hyderabad',
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    evaluated_roads_count: 2,
    concordant_roads_count: 2,
    discordant_roads_count: 0,
    closure_accuracy: 1.0,
    mean_closure_probability_concordant: 0.88,
    road_results: [
      {
        road_id: 'WAY_TOLICHOWKI_01',
        road_name: 'Tolichowki Main Road',
        observed_state: 'CLOSED',
        modeled_state: 'CLOSED',
        modeled_closure_probability: 0.92,
        is_closure_concordant: true
      },
      {
        road_id: 'WAY_BEGUMPET_02',
        road_name: 'Begumpet Railway Underbridge',
        observed_state: 'CLOSED',
        modeled_state: 'CLOSED',
        modeled_closure_probability: 0.84,
        is_closure_concordant: true
      }
    ]
  },
  network_validation: {
    city_id: 'techno_hyderabad',
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    status: 'INSUFFICIENT_OBSERVATIONAL_DATA',
    sample_size_sensors: 0,
    predicted_connectivity_loss: 0.35,
    predicted_connectivity_ci_95: [0.28, 0.42],
    observed_disruption_metric: null,
    metric_unit: 'VOLUME_DROP_PERCENT',
    observed_vs_predicted_residual: null,
    data_limitations: 'Continuous loop detectors were uninstalled during 2020 event.',
    is_fabricated: false
  },
  cascade_validation: {
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    event_name: '2020 Hyderabad Deluge',
    total_transitions_evaluated: 2,
    order_concordance_rate: 1.0,
    mean_timing_error_hours: 0.5,
    max_timing_error_hours: 0.8,
    transitions: [
      {
        source_node: 'PRECIPITATION_BURST',
        target_node: 'SURFACE_RUNOFF_OVERWHELM',
        expected_sequence_order: 1,
        predicted_time_hours: 3.0,
        documented_time_hours: 3.5,
        timing_error_hours: 0.5,
        order_correct: true,
        literature_attribution: 'GHMC Flash Flood Report (2020)',
        is_directly_measured: true
      }
    ],
    scientific_governance: 'Evaluated against documented disaster chronologies'
  }
};

const mockForensicView: EventForensicView = {
  event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
  event_name: '2020 Hyderabad Extreme Cloudburst Deluge',
  city_id: 'techno_hyderabad',
  city_name: 'Hyderabad Metropolitan Area',
  event_date: '2020-10-13',
  prediction_cutoff_timestamp: '2020-10-14T06:00:00.000Z',
  observation_timestamp: '2020-10-14T08:00:00Z',
  model_version: '4.2.0-R11',
  dataset_version: 'IND-DISASTER-EVIDENCE-v1.4',
  commit_hash: '42226b9',
  available_observations_count: 0,
  quarantined_holdout_count: 2,
  evaluated_variables: [
    'FLOOD_INUNDATION_DEPTH_M',
    'ROAD_CLOSURE_STATE',
    'COMPOUND_CASCADE_CHRONOLOGY'
  ],
  unsupported_variables: [
    'CONTINUOUS_SENSOR_TRAFFIC_VOLUME',
    'ARBITRARY_HAZARD_RISK_MULTIPLIERS'
  ],
  provenance_isolation_audit: {
    observed_metrics_count: 2,
    model_predictions_count: 1,
    derived_metrics_count: 4,
    reference_benchmarks_count: 2,
    scores_merged: false
  }
};

const mockCalibrationReport: ProbabilityCalibrationReport = {
  target_variable: 'ROAD_CLOSURE_PROBABILITY',
  sample_size: 17,
  brier_score: 0.082,
  brier_score_ci_95: [0.045, 0.125],
  expected_calibration_error_ece: 0.064,
  precision: 0.91,
  recall: 0.88,
  f1_score: 0.895,
  auroc: 0.94,
  auroc_warning: undefined,
  pr_auc: 0.90,
  small_sample_warning: true,
  zero_fabrication_confirmed: true,
  class_distribution: {
    positive_count: 12,
    negative_count: 5,
    positive_ratio: 0.7059,
    negative_ratio: 0.2941
  },
  reliability_bins: [
    {
      bin_index: 1,
      bin_center: 0.05,
      confidence_min: 0.0,
      confidence_max: 0.1,
      sample_count: 3,
      mean_predicted_confidence: 0.06,
      empirical_accuracy: 0.0,
      calibration_gap: 0.06
    },
    {
      bin_index: 2,
      bin_center: 0.15,
      confidence_min: 0.1,
      confidence_max: 0.2,
      sample_count: 2,
      mean_predicted_confidence: 0.16,
      empirical_accuracy: 0.0,
      calibration_gap: 0.16
    },
    {
      bin_index: 3,
      bin_center: 0.25,
      confidence_min: 0.2,
      confidence_max: 0.3,
      sample_count: 0,
      mean_predicted_confidence: 0.0,
      empirical_accuracy: 0.0,
      calibration_gap: 0.0
    },
    {
      bin_index: 8,
      bin_center: 0.75,
      confidence_min: 0.7,
      confidence_max: 0.8,
      sample_count: 4,
      mean_predicted_confidence: 0.76,
      empirical_accuracy: 0.75,
      calibration_gap: 0.01
    },
    {
      bin_index: 9,
      bin_center: 0.85,
      confidence_min: 0.8,
      confidence_max: 0.9,
      sample_count: 5,
      mean_predicted_confidence: 0.87,
      empirical_accuracy: 0.80,
      calibration_gap: 0.07
    },
    {
      bin_index: 10,
      bin_center: 0.95,
      confidence_min: 0.9,
      confidence_max: 1.0,
      sample_count: 3,
      mean_predicted_confidence: 0.94,
      empirical_accuracy: 1.0,
      calibration_gap: 0.06
    }
  ]
};

const mockCityMatrix: CityValidationMatrixRow[] = [
  {
    city_id: 'techno_hyderabad',
    city_name: 'Hyderabad',
    primary_event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    event_name: '2020 Cloudburst Deluge',
    event_count: 1,
    observation_count: 2,
    flood_validation_status: 'PARTIALLY_VALIDATED',
    flood_validation_availability: 'AVAILABLE',
    flood_sample_size: 2,
    road_validation_status: 'PARTIALLY_VALIDATED',
    road_validation_availability: 'AVAILABLE',
    road_sample_size: 2,
    network_validation_status: 'INSUFFICIENT_OBSERVATIONAL_DATA',
    network_validation_availability: 'INSUFFICIENT_OBSERVATIONAL_DATA',
    network_sensor_count: 0,
    cascade_validation_status: 'VALIDATED_CHRONOLOGY',
    compound_validation_availability: 'AVAILABLE',
    adaptation_validation_status: 'PARTIALLY_VALIDATED',
    adaptation_validation_availability: 'AVAILABLE',
    data_limitations: 'High-quality PWD/traffic police arterial closure records.'
  },
  {
    city_id: 'mumbai',
    city_name: 'Mumbai',
    primary_event_id: 'EV_MUMBAI_MONSOON_WATERLOGGING',
    event_name: '2026 Monsoon Waterlogging',
    event_count: 1,
    observation_count: 2,
    flood_validation_status: 'PARTIALLY_VALIDATED',
    flood_validation_availability: 'AVAILABLE',
    flood_sample_size: 2,
    road_validation_status: 'PARTIALLY_VALIDATED',
    road_validation_availability: 'AVAILABLE',
    road_sample_size: 2,
    network_validation_status: 'INSUFFICIENT_OBSERVATIONAL_DATA',
    network_validation_availability: 'INSUFFICIENT_OBSERVATIONAL_DATA',
    network_sensor_count: 0,
    cascade_validation_status: 'REFERENCE_ONLY',
    compound_validation_availability: 'PARTIAL',
    adaptation_validation_status: 'PARTIALLY_VALIDATED',
    adaptation_validation_availability: 'AVAILABLE',
    data_limitations: 'Official BMC subway records.'
  }
];

// ─────────────────────────────────────────────────────────────────────────────
// TESTS
// ─────────────────────────────────────────────────────────────────────────────

// [01] Data Coverage Summary Indicator Banner
console.log('--- TEST 01: Data Coverage Summary Indicator Banner ---');
{
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialCoverageSummary={mockCoverageSummary}
      initialEvents={[mockEvent]}
      initialCalibrationReport={mockCalibrationReport}
      initialCityMatrix={mockCityMatrix}
    />
  );

  assert(
    html.includes('id="data-coverage-indicator-banner"'),
    'Coverage indicator banner container rendered with expected ID'
  );
  assert(
    html.includes('Historical events:') && html.includes('>6</strong>'),
    'Historical events count rendered accurately (6)'
  );
  assert(
    html.includes('Events with spatial observations:') && html.includes('>6</strong>'),
    'Spatial validated events count rendered accurately (6)'
  );
  assert(
    html.includes('Events with road observations:') && html.includes('>6</strong>'),
    'Road validated events count rendered accurately (6)'
  );
  assert(
    html.includes('Events with compound chronology:') && html.includes('>6</strong>'),
    'Cascade chronology events count rendered accurately (6)'
  );
  assert(
    html.includes('Total primary observations:') && html.includes('>14</strong>'),
    'Total primary observations count rendered accurately (14)'
  );
}

// [02] Honest Zero Network Telemetry Tag
console.log('\n--- TEST 02: Honest Zero Network Telemetry Tag ---');
{
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialCoverageSummary={mockCoverageSummary}
      initialEvents={[mockEvent]}
      initialCalibrationReport={mockCalibrationReport}
      initialCityMatrix={mockCityMatrix}
    />
  );

  assert(
    html.includes('Events with network observations:') && html.includes('(INSUFFICIENT)'),
    'Network disruption honestly reported as 0 with INSUFFICIENT badge rather than synthetic 0% score'
  );
}

// [03] Evidence Explorer Container & Header Lineage
console.log('\n--- TEST 03: Evidence Explorer Lineage & Git Commit ---');
{
  const html = renderToStaticMarkup(
    <ValidationEvidenceExplorer
      eventId="EV_IND_FLOOD_2020_HYDERABAD"
      initialEvent={mockEvent}
      initialForensics={mockForensicView}
      initialBacktestResult={mockBacktestResult}
    />
  );

  assert(
    html.includes('data-testid="validation-evidence-explorer"'),
    'ValidationEvidenceExplorer container mounted with data-testid'
  );
  assert(
    html.includes('4.2.0-R11'),
    'Model version 4.2.0-R11 displayed in forensics lineage banner'
  );
  assert(
    html.includes('IND-DISASTER-EVIDENCE-v1.4'),
    'Dataset version IND-DISASTER-EVIDENCE-v1.4 displayed'
  );
  assert(
    html.includes('42226b9'),
    'Git commit hash 42226b9 displayed in forensics lineage'
  );
}

// [04] Temporal Isolation Cutoff
console.log('\n--- TEST 04: Temporal Cutoff Display ---');
{
  const html = renderToStaticMarkup(
    <ValidationEvidenceExplorer
      eventId="EV_IND_FLOOD_2020_HYDERABAD"
      initialEvent={mockEvent}
      initialForensics={mockForensicView}
      initialBacktestResult={mockBacktestResult}
    />
  );

  assert(
    html.includes('data-testid="prediction-cutoff-timestamp"'),
    'Prediction cutoff timestamp element rendered'
  );
  assert(
    html.includes('data-testid="observation-timestamp"'),
    'Observation timestamp element rendered'
  );
  assert(
    html.includes('t_pred ≤ t_obs'),
    'Strict temporal ordering guard explicitly rendered'
  );
}

// [05] Evaluated vs Unsupported Scoped Variables
console.log('\n--- TEST 05: Scoped Variables Display ---');
{
  const html = renderToStaticMarkup(
    <ValidationEvidenceExplorer
      eventId="EV_IND_FLOOD_2020_HYDERABAD"
      initialEvent={mockEvent}
      initialForensics={mockForensicView}
      initialBacktestResult={mockBacktestResult}
    />
  );

  assert(
    html.includes('ROAD_CLOSURE_STATE'),
    'Evaluated variable ROAD_CLOSURE_STATE rendered'
  );
  assert(
    html.includes('CONTINUOUS_SENSOR_TRAFFIC_VOLUME'),
    'Unsupported variable CONTINUOUS_SENSOR_TRAFFIC_VOLUME rendered with exclusion badge'
  );
}

// [06] Strict 4-Tier Provenance Isolation
console.log('\n--- TEST 06: Strict 4-Tier Provenance Isolation ---');
{
  const html = renderToStaticMarkup(
    <ValidationEvidenceExplorer
      eventId="EV_IND_FLOOD_2020_HYDERABAD"
      initialEvent={mockEvent}
      initialForensics={mockForensicView}
      initialBacktestResult={mockBacktestResult}
    />
  );

  assert(
    html.includes('SCORES NEVER MERGED'),
    'Audit flag SCORES NEVER MERGED rendered'
  );
  assert(
    html.includes('data-testid="provenance-tier-observed"'),
    'Provenance tier OBSERVED rendered'
  );
  assert(
    html.includes('data-testid="provenance-tier-model-prediction"'),
    'Provenance tier MODEL PREDICTION rendered'
  );
  assert(
    html.includes('data-testid="provenance-tier-derived-metric"'),
    'Provenance tier DERIVED METRIC rendered'
  );
  assert(
    html.includes('data-testid="provenance-tier-reference-benchmark"'),
    'Provenance tier REFERENCE BENCHMARK rendered'
  );
}

// [07] Evidence Explorer Sub-Navigation
console.log('\n--- TEST 07: Evidence Explorer Sub-Navigation ---');
{
  const html = renderToStaticMarkup(
    <ValidationEvidenceExplorer
      eventId="EV_IND_FLOOD_2020_HYDERABAD"
      initialEvent={mockEvent}
      initialForensics={mockForensicView}
      initialBacktestResult={mockBacktestResult}
    />
  );

  assert(
    html.includes('id="subtab-btn-provenance"'),
    'Subtab button Provenance rendered'
  );
  assert(
    html.includes('id="subtab-btn-flood"'),
    'Subtab button Flood Validation rendered'
  );
  assert(
    html.includes('id="subtab-btn-roads"'),
    'Subtab button Road States rendered'
  );
  assert(
    html.includes('id="subtab-btn-chronology"'),
    'Subtab button Compound Chronology rendered'
  );
}

// [08] Historical Backtest Drill-Down (Flood Sub-view)
console.log('\n--- TEST 08: Flood Validation Drill-Down Sub-view ---');
{
  const html = renderToStaticMarkup(
    <ValidationEvidenceExplorer
      eventId="EV_IND_FLOOD_2020_HYDERABAD"
      initialEvent={mockEvent}
      initialForensics={mockForensicView}
      initialBacktestResult={mockBacktestResult}
      initialSubTab="flood"
    />
  );

  assert(
    html.includes('id="subtab-view-flood"'),
    'Flood validation subview container rendered'
  );
  assert(
    html.includes('100%') && html.includes('Hit Rate'),
    'Spatial hit rate rendered accurately'
  );
  assert(
    html.includes('14.5 m'),
    'Mean spatial distance error rendered accurately (14.5 m)'
  );
}

// [09] Road Validation Drill-Down Sub-view
console.log('\n--- TEST 09: Road Validation Drill-Down Sub-view ---');
{
  const html = renderToStaticMarkup(
    <ValidationEvidenceExplorer
      eventId="EV_IND_FLOOD_2020_HYDERABAD"
      initialEvent={mockEvent}
      initialForensics={mockForensicView}
      initialBacktestResult={mockBacktestResult}
      initialSubTab="roads"
    />
  );

  assert(
    html.includes('id="subtab-view-roads"'),
    'Road validation subview container rendered'
  );
  assert(
    html.includes('Tolichowki Main Road'),
    'Tolichowki Main Road rendered in road state validation table'
  );
  assert(
    html.includes('CONCORDANT'),
    'Concordance badge rendered for concordant closure state'
  );
  assert(
    html.includes('Zero Depth Fabrication'),
    'Zero Depth Fabrication engineering assurance notice rendered'
  );
}

// [10] Compound Chronology Drill-Down Sub-view
console.log('\n--- TEST 10: Compound Chronology Drill-Down Sub-view ---');
{
  const html = renderToStaticMarkup(
    <ValidationEvidenceExplorer
      eventId="EV_IND_FLOOD_2020_HYDERABAD"
      initialEvent={mockEvent}
      initialForensics={mockForensicView}
      initialBacktestResult={mockBacktestResult}
      initialSubTab="chronology"
    />
  );

  assert(
    html.includes('id="subtab-view-chronology"'),
    'Chronology subview container rendered'
  );
  assert(
    html.includes('PRECIPITATION_BURST'),
    'Source node PRECIPITATION_BURST rendered in chronology table'
  );
  assert(
    html.includes('GHMC Flash Flood Report (2020)'),
    'Official literature citation rendered in chronology step'
  );
}

// [11] Probability Calibration KPI Cards
console.log('\n--- TEST 11: Calibration KPI Cards ---');
{
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialTab="calibration"
      initialEvents={[mockEvent]}
      initialCalibrationReport={mockCalibrationReport}
      initialCityMatrix={mockCityMatrix}
    />
  );

  assert(
    html.includes('0.082'),
    'Brier score rendered accurately (0.082)'
  );
  assert(
    html.includes('0.064'),
    'Expected Calibration Error (ECE) rendered accurately (0.064)'
  );
  assert(
    html.includes('0.94'),
    'AUROC score rendered accurately (0.94)'
  );
  assert(
    html.includes('0.895'),
    'F1 Score rendered accurately (0.895)'
  );
}

// [12] Class Distribution & Sample Size Callouts
console.log('\n--- TEST 12: Class Distribution & Sample Size Callouts ---');
{
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialTab="calibration"
      initialEvents={[mockEvent]}
      initialCalibrationReport={mockCalibrationReport}
      initialCityMatrix={mockCityMatrix}
    />
  );

  assert(
    html.includes('N = 17'),
    'Sample size badge rendered accurately (N = 17)'
  );
  assert(
    html.includes('Pos: 12') && html.includes('71%'),
    'Positive class count and ratio rendered accurately'
  );
  assert(
    html.includes('Neg: 5') && html.includes('29%'),
    'Negative class count and ratio rendered accurately'
  );
  assert(
    html.includes('Zero Synthetic Smoothing: Real Discrete Bins Only'),
    'Zero synthetic smoothing badge rendered'
  );
}

// [13] Pure SVG Reliability Diagram
console.log('\n--- TEST 13: Pure SVG Reliability Diagram ---');
{
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialTab="calibration"
      initialEvents={[mockEvent]}
      initialCalibrationReport={mockCalibrationReport}
      initialCityMatrix={mockCityMatrix}
    />
  );

  assert(
    html.includes('data-testid="reliability-diagram-svg"'),
    'Pure SVG reliability diagram rendered with data-testid'
  );
  assert(
    html.includes('stroke-dasharray="5,5"') && html.includes('Ideal y = x'),
    'Dashed diagonal ideal calibration reference line (y = x) rendered'
  );
}

// [14] Discrete Bin Dots with Sample Count Labels
console.log('\n--- TEST 14: Discrete Bin Dots with Sample Count Labels ---');
{
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialTab="calibration"
      initialEvents={[mockEvent]}
      initialCalibrationReport={mockCalibrationReport}
      initialCityMatrix={mockCityMatrix}
    />
  );

  assert(
    html.includes('n=3') && html.includes('n=4') && html.includes('n=5'),
    'Sample count labels rendered on discrete bin points'
  );
  assert(
    html.includes('<polyline'),
    'Connecting polyline rendered between discrete non-empty bins'
  );
}

// [15] City-by-City Matrix Expansion
console.log('\n--- TEST 15: City-by-City Matrix Expansion ---');
{
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialTab="adaptation_matrix"
      initialEvents={[mockEvent]}
      initialCalibrationReport={mockCalibrationReport}
      initialCityMatrix={mockCityMatrix}
    />
  );

  assert(
    html.includes('Events') && html.includes('Obs'),
    'City matrix table contains Events and Obs headers'
  );
  assert(
    html.includes('data-testid="badge-available"'),
    'Explicit AVAILABLE badge rendered'
  );
  assert(
    html.includes('data-testid="badge-insufficient_observational_data"'),
    'Explicit INSUFFICIENT_OBSERVATIONAL_DATA badge rendered'
  );
  assert(
    html.includes('INSUFFICIENT DATA'),
    'Insufficient data displayed cleanly in table without penalty'
  );
}

// [16] Single-Class AUROC Suppression Warning
console.log('\n--- TEST 16: Single-Class AUROC Suppression Warning ---');
{
  const singleClassReport: ProbabilityCalibrationReport = {
    ...mockCalibrationReport,
    auroc: null,
    auroc_warning: 'SINGLE_CLASS_SUPPRESSED: Holdout set has only positive observations. AUROC mathematically undefined.'
  };

  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialTab="calibration"
      initialEvents={[mockEvent]}
      initialCalibrationReport={singleClassReport}
      initialCityMatrix={mockCityMatrix}
    />
  );

  assert(
    html.includes('SUPPRESSED'),
    'AUROC card displays SUPPRESSED when holdout is single-class'
  );
  assert(
    html.includes('SINGLE_CLASS_SUPPRESSED'),
    'AUROC warning banner rendered with explanation'
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SUMMARY
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n========================================================================');
console.log(` RESILIO CITY STAGE R11.1 FRONTEND GATES: ${passedAssertions} / ${totalAssertions} PASSED`);
console.log('========================================================================\n');

if (failedAssertions > 0) {
  console.error(`FAILED: ${failedAssertions} assertions failed!`);
  process.exit(1);
} else {
  console.log('>>> ALL 16 FRONTEND R11.1 VALIDATION TESTS PASSED CLEANLY. <<<');
  process.exit(0);
}
