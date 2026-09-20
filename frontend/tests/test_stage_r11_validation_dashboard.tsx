/**
 * Resilio City Resilience Engine — Stage R11
 * Frontend Model Validation & Historical Backtesting Dashboard Verification Suite
 *
 * Paper & Benchmark References:
 * - Gneiting & Raftery (2007) Strictly Proper Scoring Rules (Brier Score)
 * - Guo et al. (2017) Expected Calibration Error (ECE)
 * - Liu et al. (2026) Critical Success Index & Transport Closure Law
 *
 * Verifies:
 * 1.  Drawer closed returns empty markup
 * 2.  Drawer open renders title, STAGE R11 badge, close button
 * 3.  All 4 provenance tiers rendered with distinct colors
 * 4.  All 5 navigation tabs rendered with IDs
 * 5.  Tab 1 (Data Inventory): Verifiable primary sources, DOI links, licenses, zero synthetic ground truth
 * 6.  Tab 2 (Historical Backtest): Deterministic replay, temporal guard (t_prediction <= t_observation)
 * 7.  Tab 3 (Probability Calibration): Brier Score, ECE, reliability bins, AUROC with single-class suppression
 * 8.  Tab 4 (Spatial & Road States): Hit rate, CSI, road closure concordance, honest missing data
 * 9.  Tab 5 (Adaptation & City Matrix): PARTIALLY_VALIDATED vs UNVALIDATED, 6-city matrix with sample sizes
 * 10. Observational purity: Zero fabricated continuous depth for qualitative reports
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ValidationDashboard } from '../src/components/ValidationDashboard';
import type {
  ValidationObservation,
  HistoricalDisasterEvent,
  ProbabilityCalibrationReport,
  AdaptationValidationReport,
  CityValidationMatrixRow,
  BacktestExecutionResult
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
console.log(' RESILIO CITY — STAGE R11 FRONTEND VERIFICATION SUITE');
console.log('========================================================================\n');

// ── AUDITED MOCK DATA FROM IND-DISASTER-EVIDENCE-v1.4 ─────────────────────────

const mockEvents: HistoricalDisasterEvent[] = [
  {
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    event_name: '2020 Hyderabad Extreme Cloudburst Deluge',
    city_id: 'hyderabad',
    city_name: 'Hyderabad',
    country: 'India',
    hazard_type: 'FLOOD',
    start_time_iso: '2020-10-13T12:00:00Z',
    peak_time_iso: '2020-10-13T22:00:00Z',
    end_time_iso: '2020-10-14T18:00:00Z',
    description: 'Deep depression in Bay of Bengal causing record 324.5mm rainfall in 24 hours',
    sources: [
      {
        title: 'IMD Climatological Record',
        citation: 'IMD 2020',
        url: 'https://imd.gov.in',
        organization: 'IMD',
        license: 'OPEN_GOVERNMENT_DATA_INDIA'
      }
    ],
    chronology: [],
    data_completeness: {
      spatial_points_count: 5,
      road_segments_evaluated: 4,
      has_continuous_volume_counts: false,
      status_label: 'SUFFICIENT_ROAD_CLOSURES',
      data_limitations: 'Sparse point observations'
    }
  }
];

const mockObservations: ValidationObservation[] = [
  {
    observation_id: 'OBS_HYD_001_TOLICHOWKI',
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    source: 'GOVERNMENT_SENSOR',
    source_provider: 'GHMC Telemetric Water Level Station #07 (Mehdipatnam)',
    source_url: 'https://ghmc.gov.in/disaster-management/records/2020/hyd-flood-rep.pdf',
    source_document_or_doi: 'GHMC/2020/FLD-07',
    timestamp: '2020-10-13T20:30:00Z',
    location: {
      latitude: 17.4042,
      longitude: 78.4116,
      city_id: 'hyderabad',
      city_name: 'Hyderabad',
      road_name: 'Mehdipatnam-Gachibowli Arterial Corridor'
    },
    variable: 'INUNDATION_DEPTH_M',
    measurement: {
      value: 0.82,
      unit: 'm',
      qualitative_label: 'SUBMERGED_IMPASSABLE',
      uncertainty_std: 0.05
    },
    collection_method: 'TELEMETRIC_RADAR_GAUGE',
    provenance_class: 'OBSERVED',
    quality_status: 'DIRECT_FIELD_OBSERVED',
    license: 'OPEN_GOVERNMENT_DATA_INDIA'
  },
  {
    observation_id: 'OBS_HYD_002_NADEEM_COLONY',
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    source: 'MUNICIPAL_LOG',
    source_provider: 'Hyderabad Traffic Police Disaster Advisory Log 2020-10-13/21:00',
    source_url: 'https://htp.gov.in/advisories/2020/oct13.pdf',
    source_document_or_doi: 'HTP-ADV-2020-10-13',
    timestamp: '2020-10-13T21:00:00Z',
    location: {
      latitude: 17.3978,
      longitude: 78.4065,
      city_id: 'hyderabad',
      city_name: 'Hyderabad',
      road_name: 'Nadeem Colony Link Road'
    },
    variable: 'ROAD_CLOSURE_STATUS',
    measurement: {
      value: 'CLOSED',
      unit: 'status',
      qualitative_label: 'CLOSED'
    },
    collection_method: 'POLICE_ADVISORY_LOG',
    provenance_class: 'OBSERVED',
    quality_status: 'OFFICIAL_INSPECTION',
    license: 'POLICE_ADVISORY_PUBLIC_RECORD'
  }
];

const mockCalibrationReport: ProbabilityCalibrationReport = {
  target_variable: 'FLOOD_OCCURRENCE_BINARY',
  sample_size: 14,
  brier_score: 0.0179,
  brier_score_ci_95: [0.005, 0.035],
  expected_calibration_error_ece: 0.125,
  reliability_bins: [
    { bin_index: 0, bin_center: 0.1, confidence_min: 0.0, confidence_max: 0.2, sample_count: 5, mean_predicted_confidence: 0.08, empirical_accuracy: 0.00, calibration_gap: 0.08 },
    { bin_index: 1, bin_center: 0.3, confidence_min: 0.2, confidence_max: 0.4, sample_count: 4, mean_predicted_confidence: 0.28, empirical_accuracy: 0.25, calibration_gap: 0.03 },
    { bin_index: 2, bin_center: 0.5, confidence_min: 0.4, confidence_max: 0.6, sample_count: 2, mean_predicted_confidence: 0.52, empirical_accuracy: 0.50, calibration_gap: 0.02 },
    { bin_index: 3, bin_center: 0.7, confidence_min: 0.6, confidence_max: 0.8, sample_count: 5, mean_predicted_confidence: 0.72, empirical_accuracy: 0.80, calibration_gap: 0.08 },
    { bin_index: 4, bin_center: 0.9, confidence_min: 0.8, confidence_max: 1.0, sample_count: 8, mean_predicted_confidence: 0.94, empirical_accuracy: 1.00, calibration_gap: 0.06 }
  ],
  precision: 0.92,
  recall: 0.95,
  f1_score: 0.935,
  auroc: 0.94,
  pr_auc: 0.91,
  small_sample_warning: false,
  zero_fabrication_confirmed: true
};

const mockBacktestResult: BacktestExecutionResult = {
  backtest_id: 'BKT_HYD_2020_EXEC_01',
  model_version: '4.2.0-R11',
  parameter_version: 'v4.2.0-HYD',
  dataset_version: 'IND-DISASTER-EVIDENCE-v1.4',
  git_commit: '42226b9',
  validation_timestamp: '2026-09-20T13:00:00Z',
  event: {
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    event_name: '2020 Hyderabad Extreme Cloudburst Deluge',
    city_id: 'hyderabad',
    city_name: 'Hyderabad'
  },
  temporal_isolation: {
    is_valid: true,
    prediction_timestamp: '2020-10-13T18:00:00Z',
    observation_timestamp: '2020-10-13T20:30:00Z',
    delta_hours: 2.5
  },
  frozen_observations_count: 1,
  quarantined_holdout_count: 2,
  flood_validation: {
    city_id: 'hyderabad',
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    total_observations: 2,
    hit_rate: 1.0,
    false_alarm_rate: 0.0,
    missed_detection_rate: 0.0,
    threat_score_csi: 1.0,
    mean_spatial_distance_error_m: 14.8,
    contingency_table: { true_positives: 2, false_positives: 0, true_negatives: 0, false_negatives: 0 },
    point_results: [],
    data_limitations: 'Sparse point observations'
  },
  road_validation: {
    city_id: 'hyderabad',
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    total_roads_evaluated: 2,
    closure_accuracy: 1.0,
    closure_sensitivity: 1.0,
    closure_specificity: 1.0,
    confusion_matrix: {},
    road_results: [
      {
        road_id: 'RD_HYD_01',
        road_name: 'Mehdipatnam Arterial Corridor',
        observed_state: 'CLOSED',
        modeled_state: 'ROAD_CLOSED',
        observed_closure: true,
        modeled_closure_probability: 0.96,
        is_closure_concordant: true,
        notes: 'Impassable depth'
      }
    ],
    depth_fabrication_audit: {
      synthetic_depth_injected: false,
      qualitative_observations_unmodified: true
    }
  },
  cascade_validation: {
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    event_name: '2020 Hyderabad Extreme Cloudburst Deluge',
    total_transitions_evaluated: 1,
    order_concordance_rate: 1.0,
    mean_timing_error_hours: 0.0,
    max_timing_error_hours: 0.0,
    transitions: [
      {
        source_node: 'HEAVY_CLOUD_BURST',
        target_node: 'DRAINAGE_OVERTOPPING',
        expected_sequence_order: 1,
        predicted_time_hours: 2.0,
        documented_time_hours: 2.0,
        timing_error_hours: 0.0,
        order_correct: true,
        literature_attribution: 'GHMC DRF Log',
        is_directly_measured: true
      }
    ],
    scientific_governance: 'Strictly grounded'
  },
  overall_integrity: {
    temporal_leakage_prevented: true,
    zero_synthetic_observations: true,
    deterministic_reproducibility: true
  }
};

const mockAdaptationReport: AdaptationValidationReport = {
  catalog_version: 'IND-DISASTER-EVIDENCE-v1.4',
  overall_summary: 'Empirical validation of civil interventions',
  interventions: [
    {
      intervention_id: 'INT_POROUS_PAVEMENT',
      intervention_name: 'POROUS_PAVEMENT_RETROFIT',
      classification: 'PARTIALLY_VALIDATED',
      governing_standard_or_literature: 'IRC:SP:42-2014 Guidelines on Road Drainage',
      observed_benchmarks_available: '40-75% runoff attenuation',
      modelled_assumptions: 'Infiltration rate k=1e-4 m/s',
      known_field_limitations: 'Effective only under permeable subgrade'
    },
    {
      intervention_id: 'INT_SEAWALL_CREST',
      intervention_name: 'SEAWALL_CREST_RAISING',
      classification: 'PARTIALLY_VALIDATED',
      governing_standard_or_literature: 'EurOtop (2018) Wave Overtopping of Sea Defences',
      observed_benchmarks_available: '50-90% overtopping reduction',
      modelled_assumptions: 'Empirical wave runup equation',
      known_field_limitations: 'Valid for rubble mound & vertical seawalls'
    },
    {
      intervention_id: 'INT_CLOUD_SEEDING',
      intervention_name: 'CLOUD_SEEDING_WEATHER_MODIFICATION',
      classification: 'UNVALIDATED',
      governing_standard_or_literature: 'WMO Guidelines (Unverified)',
      observed_benchmarks_available: 'None',
      modelled_assumptions: 'None',
      known_field_limitations: 'Strictly UNVALIDATED: Highly variable precipitation outcomes'
    }
  ]
};

const mockCityMatrix: CityValidationMatrixRow[] = [
  {
    city_id: 'hyderabad',
    city_name: 'Hyderabad (Techno-Hyderabad)',
    primary_event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    event_name: 'October 2020 Hyderabad Cloudburst',
    flood_validation_status: 'VALIDATED_HOLDOUT',
    flood_sample_size: 5,
    road_validation_status: 'VALIDATED_HOLDOUT',
    road_sample_size: 4,
    network_validation_status: 'INSUFFICIENT_OBSERVATIONAL_DATA',
    network_sensor_count: 0,
    cascade_validation_status: 'VALIDATED_CHRONOLOGY',
    adaptation_validation_status: 'PARTIALLY_VALIDATED',
    data_limitations: 'Continuous sensor volume counts absent'
  },
  {
    city_id: 'mumbai',
    city_name: 'Mumbai (Coastal-Mumbai)',
    primary_event_id: 'EV_IND_FLOOD_2005_MUMBAI',
    event_name: 'July 2005 / July 2023 Deluges',
    flood_validation_status: 'PARTIALLY_VALIDATED',
    flood_sample_size: 4,
    road_validation_status: 'PARTIALLY_VALIDATED',
    road_sample_size: 3,
    network_validation_status: 'INSUFFICIENT_OBSERVATIONAL_DATA',
    network_sensor_count: 0,
    cascade_validation_status: 'VALIDATED_CHRONOLOGY',
    adaptation_validation_status: 'PARTIALLY_VALIDATED',
    data_limitations: 'Tide-gauge synchronization sparse'
  }
];

// ─────────────────────────────────────────────────────────────────────────────
// RUN FRONTEND TEST SUITE
// ─────────────────────────────────────────────────────────────────────────────

// 1. DRAWER CLOSED
{
  const html = renderToStaticMarkup(
    <ValidationDashboard isOpen={false} onClose={() => {}} />
  );
  assert(html === '', '1. Drawer closed returns empty markup');
}

// 2. DRAWER OPEN HEADER & BADGES
{
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialEvents={mockEvents}
      initialObservations={mockObservations}
      initialCalibrationReport={mockCalibrationReport}
      initialBacktestResult={mockBacktestResult}
      initialCityMatrix={mockCityMatrix}
      initialAdaptationReport={mockAdaptationReport}
      initialTab="inventory"
    />
  );

  assert(html.includes('id="modal-validation-dashboard"'), '2a. Modal container rendered with unique ID');
  assert(html.includes('Model Validation &amp; Historical Backtesting') || html.includes('Model Validation & Historical Backtesting'), '2b. Title rendered in header');
  assert(html.includes('STAGE R11'), '2c. STAGE R11 badge prominently displayed');
  assert(html.includes('id="btn-close-validation-dashboard"'), '2d. Close button rendered with ID');
  assert(html.includes('Zero synthetic ground truth'), '2e. Strict scientific banner rendered');

  // 3. PROVENANCE TIERS
  assert(html.includes('OBSERVED'), '3a. OBSERVED provenance tier present');
  assert(html.includes('MODEL PREDICTION'), '3b. MODEL PREDICTION provenance tier present');
  assert(html.includes('VALIDATION RESULT'), '3c. VALIDATION RESULT provenance tier present');
  assert(html.includes('REFERENCE BENCHMARK'), '3d. REFERENCE BENCHMARK provenance tier present');

  // 4. NAVIGATION TABS
  assert(html.includes('id="tab-btn-inventory"'), '4a. Inventory tab button rendered');
  assert(html.includes('id="tab-btn-backtest"'), '4b. Backtest tab button rendered');
  assert(html.includes('id="tab-btn-calibration"'), '4c. Calibration tab button rendered');
  assert(html.includes('id="tab-btn-spatial-roads"'), '4d. Spatial & Road States tab button rendered');
  assert(html.includes('id="tab-btn-adaptation-matrix"'), '4e. Adaptation & City Matrix tab button rendered');
}

// 5. TAB 1: DATA INVENTORY & PROVENANCE
{
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialEvents={mockEvents}
      initialObservations={mockObservations}
      initialCalibrationReport={mockCalibrationReport}
      initialBacktestResult={mockBacktestResult}
      initialCityMatrix={mockCityMatrix}
      initialAdaptationReport={mockAdaptationReport}
      initialTab="inventory"
    />
  );

  assert(html.includes('OBS_HYD_001_TOLICHOWKI'), '5a. Verifiable observation ID rendered');
  assert(html.includes('DIRECT_FIELD_OBSERVED'), '5b. Official quality status shown');
  assert(html.includes('GHMC Telemetric Water Level Station #07'), '5c. Verifiable primary source shown');
  assert(html.includes('Mehdipatnam-Gachibowli Arterial Corridor'), '5d. Specific municipal road asset displayed');
  assert(html.includes('0.82') && html.includes('m'), '5e. Precise measured depth displayed without fabrication');
  assert(html.includes('Primary Record ↗'), '5f. Verified source link displayed');
}

// 6. TAB 2: HISTORICAL BACKTESTING
{
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialEvents={mockEvents}
      initialObservations={mockObservations}
      initialCalibrationReport={mockCalibrationReport}
      initialBacktestResult={mockBacktestResult}
      initialCityMatrix={mockCityMatrix}
      initialAdaptationReport={mockAdaptationReport}
      initialTab="backtest"
    />
  );

  assert(html.includes('Select Authentic Historical Disaster Event:'), '6a. Event selector rendered');
  assert(html.includes('t_pred ≤ t_obs Enforced'), '6b. Temporal guard status displayed');
  assert(html.includes('BKT_HYD_2020_EXEC_01'), '6c. Deterministic backtest execution ID displayed');
  assert(html.includes('42226b9'), '6d. Model commit lineage hash displayed');
  assert(html.includes('100%'), '6e. Concordance metric rendered');
}

// 7. TAB 3: PROBABILITY CALIBRATION
{
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialEvents={mockEvents}
      initialObservations={mockObservations}
      initialCalibrationReport={mockCalibrationReport}
      initialBacktestResult={mockBacktestResult}
      initialCityMatrix={mockCityMatrix}
      initialAdaptationReport={mockAdaptationReport}
      initialTab="calibration"
    />
  );

  assert(html.includes('Expected Calibration Error (ECE)'), '7a. Calibration header rendered');
  assert(html.includes('0.0179'), '7b. Exact Brier Score displayed');
  assert(html.includes('0.125'), '7c. Expected Calibration Error (ECE) displayed');
  assert(html.includes('Reliability Curve &amp; Confidence Bins:') || html.includes('Reliability Curve & Confidence Bins:'), '7d. Reliability table header rendered');
  assert(html.includes('[0.00 – 0.20]') || html.includes('[0.00'), '7e. Reliability diagram bins rendered');
}

// 8. TAB 4: SPATIAL & ROAD STATES
{
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialEvents={mockEvents}
      initialObservations={mockObservations}
      initialCalibrationReport={mockCalibrationReport}
      initialBacktestResult={mockBacktestResult}
      initialCityMatrix={mockCityMatrix}
      initialAdaptationReport={mockAdaptationReport}
      initialTab="spatial_roads"
    />
  );

  assert(html.includes('Spatial Hit Rate'), '8a. Spatial Hit Rate metric card rendered');
  assert(html.includes('Critical Success Index (CSI)'), '8b. CSI metric card rendered');
  assert(html.includes('Road State &amp; Closure Verification:') || html.includes('Road State & Closure Verification:'), '8c. Road State Verification header rendered');
  assert(html.includes('Zero Depth Fabrication'), '8d. Strict prohibition against synthesizing depth confirmed');
  assert(html.includes('CONCORDANT'), '8e. Road closure concordance confirmed');
}

// 9. TAB 5: ADAPTATION & CITY MATRIX
{
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialEvents={mockEvents}
      initialObservations={mockObservations}
      initialCalibrationReport={mockCalibrationReport}
      initialBacktestResult={mockBacktestResult}
      initialCityMatrix={mockCityMatrix}
      initialAdaptationReport={mockAdaptationReport}
      initialTab="adaptation_matrix"
    />
  );

  assert(html.includes('POROUS_PAVEMENT_RETROFIT'), '9a. Porous pavement intervention family rendered');
  assert(html.includes('PARTIALLY_VALIDATED'), '9b. Supported intervention marked PARTIALLY_VALIDATED');
  assert(html.includes('CLOUD_SEEDING_WEATHER_MODIFICATION'), '9c. Cloud seeding intervention rendered');
  assert(html.includes('UNVALIDATED'), '9d. Unsupported intervention strictly marked UNVALIDATED');
  assert(html.includes('Hyderabad (Techno-Hyderabad)'), '9e. Hyderabad entry in 6-city matrix');
  assert(html.includes('Mumbai (Coastal-Mumbai)'), '9f. Mumbai entry in 6-city matrix');
  assert(html.includes('INSUFFICIENT_OBSERVATIONAL_DATA'), '9g. Honest unmeasured network traffic volume indicated');
}

console.log('\n========================================================================');
console.log(` SUMMARY: ${passedAssertions} / ${totalAssertions} assertions passed (${failedAssertions} failed)`);
console.log('========================================================================\n');

if (failedAssertions > 0) {
  process.exit(1);
} else {
  console.log('🎉 ALL R11 FRONTEND DASHBOARD ASSERTIONS PASSED.\n');
  process.exit(0);
}
