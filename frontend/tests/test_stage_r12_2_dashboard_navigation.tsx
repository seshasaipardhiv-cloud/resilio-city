import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import assert from 'assert';
import { ValidationDashboard } from '../src/components/ValidationDashboard';
import type {
  HistoricalDisasterEvent,
  ValidationObservation,
  ProbabilityCalibrationReport,
  BacktestExecutionResult,
  CityValidationMatrixRow,
  AdaptationValidationReport,
  DataCoverageSummary,
  ValidationEvidenceRegistry,
  NetworkValidationCoverage,
  ValidationCoverageScorecard,
  ValidationRunHistory
} from '../src/types/validation_types';

console.log('========================================================================');
console.log(' RESILIO CITY — STAGE R12.2 FRONTEND VERIFICATION SUITE');
console.log('========================================================================\n');

let passCount = 0;
let totalCount = 0;

function test(name: string, fn: () => void) {
  totalCount++;
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passCount++;
  } catch (err: any) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    ${err.message}`);
  }
}

// Mock Data
const mockEvents: HistoricalDisasterEvent[] = [
  {
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    event_name: '2020 Hyderabad Extreme Cloudburst Deluge',
    disaster_type: 'FLOOD',
    hazard_type: 'Flood',
    city_id: 'techno_hyderabad',
    city_name: 'Hyderabad (Tech Corridor / GHMC)',
    event_date: '2020-10-14',
    start_time_iso: '2020-10-13T18:00:00Z',
    end_time_iso: '2020-10-15T12:00:00Z',
    peak_intensity_value: 324.5,
    intensity_unit: 'mm/24hr',
    return_period_estimate_years: 100,
    governing_sources: [{
      authority: 'IMD Begumpet',
      document_title: 'Hyderabad Deluge Report',
      publication_date: '2020-11-01',
      source_url: 'https://imdpune.gov.in/hyderabad2020',
      license: 'Government Open Data License - India (GODL)',
      provenance_class: 'OBSERVED',
      verified_by_signoff: 'Chief Meteorologist'
    }],
    spatial_bounding_box: { min_lat: 17.3, min_lon: 78.3, max_lat: 17.5, max_lon: 78.6 },
    affected_infrastructure_sectors: ['TRANSPORT', 'POWER', 'STORMWATER'],
    total_observations_recorded: 5,
    quarantined_holdout_count: 2
  }
];

const mockObservations: ValidationObservation[] = [
  {
    observation_id: 'OBS_HYD_2020_001',
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    timestamp: '2020-10-14T02:00:00Z',
    location: {
      city_id: 'techno_hyderabad',
      city_name: 'Hyderabad',
      lat: 17.4399,
      lon: 78.4983,
      road_name: 'Rasoolpura Junction Underpass'
    },
    variable: 'WATER_DEPTH',
    measurement: {
      value: 1.45,
      unit: 'meters',
      qualitative_label: 'IMPASSABLE'
    },
    value_numeric: 1.45,
    value_qualitative: 'IMPASSABLE',
    unit: 'meters',
    source: 'GHMC Disaster Management Cell',
    source_provider: 'GHMC Disaster Management Cell',
    source_document: 'GHMC-MON-2020',
    source_url: 'https://ghmc.gov.in',
    ground_truth_quality: 'PRIMARY_OFFICIAL',
    quality_status: 'PRIMARY_OFFICIAL' as any,
    provenance_classification: 'OBSERVED',
    provenance_class: 'OBSERVED' as any,
    temporal_isolation_cutoff_time: '2020-10-14T00:00:00Z',
    verification_methodology: 'STAFF_GAUGE_TELEMETRY',
    collection_method: 'STAFF_GAUGE_TELEMETRY',
    license: 'Government Open Data License - India (GODL)'
  } as any
];

const mockMatrix: CityValidationMatrixRow[] = [
  {
    city_id: 'techno_hyderabad',
    city_name: 'Hyderabad (Tech Corridor / GHMC)',
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    event_name: 'October 2020 Cloudburst',
    flood_validation_status: 'VALIDATED',
    flood_sample_size: 14,
    road_validation_status: 'VALIDATED',
    road_sample_size: 6,
    network_validation_status: 'INSUFFICIENT',
    network_sensor_count: 0,
    cascade_validation_status: 'VALIDATED_CHRONOLOGY',
    adaptation_validation_status: 'PARTIALLY_VALIDATED',
    flood_validation_availability: 'AVAILABLE',
    road_validation_availability: 'AVAILABLE',
    network_validation_availability: 'INSUFFICIENT_OBSERVATIONAL_DATA',
    compound_validation_availability: 'PARTIAL',
    adaptation_validation_availability: 'PARTIAL',
    last_validation_run_timestamp: '2026-09-20T12:00:00Z',
    data_lineage_hash: 'abc1234'
  },
  {
    city_id: 'mumbai',
    city_name: 'Mumbai (Mithi River Basin / MCGM)',
    event_id: 'EV_IND_FLOOD_2005_MUMBAI',
    event_name: 'July 2005 Cloudburst',
    flood_validation_status: 'VALIDATED',
    flood_sample_size: 18,
    road_validation_status: 'VALIDATED',
    road_sample_size: 12,
    network_validation_status: 'INSUFFICIENT',
    network_sensor_count: 0,
    cascade_validation_status: 'VALIDATED_CHRONOLOGY',
    adaptation_validation_status: 'PARTIALLY_VALIDATED',
    flood_validation_availability: 'AVAILABLE',
    road_validation_availability: 'AVAILABLE',
    network_validation_availability: 'INSUFFICIENT_OBSERVATIONAL_DATA',
    compound_validation_availability: 'PARTIAL',
    adaptation_validation_availability: 'PARTIAL',
    last_validation_run_timestamp: '2026-09-20T12:00:00Z',
    data_lineage_hash: 'def5678'
  }
];

const mockHistory: ValidationRunHistory = {
  runs: [
    {
      validation_run_id: 'RUN_R11_BASELINE',
      model_version: '4.2.0-R11',
      dataset_version: 'IND-DISASTER-EVIDENCE-v1.4',
      source_registry_version: '2026.R11.1',
      git_commit: '42226b9a8f1',
      event_ids: ['EV_IND_FLOOD_2020_HYDERABAD'],
      parameter_version: '1.0.0',
      flood_engine_version: '4.4.0-R12.2',
      flood_parameter_version: '2.1.0-R12.2',
      flood_literature_registry_version: '1.6.0-R12.2',
      timestamp: '2026-09-18T10:00:00Z'
    }
  ],
  active_run_id: 'RUN_R11_BASELINE',
  total_recorded_runs: 1
};

// ── TEST SUITE 1: CITY SYNCHRONIZATION BAR ──
console.log('--- TEST SUITE 1: City Synchronization Bar & Context Controls ---');

test('1.1 City Synchronization Bar renders with required ID and test attributes', () => {
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      activeCityId="techno_hyderabad"
      initialEvents={mockEvents}
      initialObservations={mockObservations}
      initialCityMatrix={mockMatrix}
      initialHistory={mockHistory}
    />
  );

  assert(html.includes('id="city-sync-bar"'), 'City sync bar rendered with id="city-sync-bar"');
  assert(html.includes('data-testid="city-sync-bar"'), 'data-testid="city-sync-bar" present');
  assert(html.includes('id="dashboard-city-selector"'), 'City selector dropdown rendered with id="dashboard-city-selector"');
  assert(html.includes('id="sync-status-indicator"'), 'Sync status indicator rendered with id="sync-status-indicator"');
  assert(html.includes('SYNCHRONIZED'), 'Sync status displays SYNCHRONIZED');
});

test('1.2 City Synchronization Bar displays R12.2 flood version metadata badges', () => {
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      activeCityId="techno_hyderabad"
      initialEvents={mockEvents}
      initialObservations={mockObservations}
      initialCityMatrix={mockMatrix}
      initialHistory={mockHistory}
    />
  );

  assert(html.includes('v4.4.0-R12.2'), 'Flood Engine v4.4.0-R12.2 badge rendered');
  assert(html.includes('v2.1.0-R12.2'), 'Flood Params v2.1.0-R12.2 badge rendered');
  assert(html.includes('IMD/CWC Authenticated'), 'IMD/CWC Authenticated IDF badge rendered');
});

// ── TEST SUITE 2: 9-PILLAR HORIZONTAL SCROLLING NAVIGATION BAR ──
console.log('\n--- TEST SUITE 2: 9-Pillar Horizontal Scrolling Navigation Bar ---');

test('2.1 Horizontal scrolling navigation renders all 9 resilience pillars with exact IDs', () => {
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialEvents={mockEvents}
      initialObservations={mockObservations}
      initialCityMatrix={mockMatrix}
      initialHistory={mockHistory}
    />
  );

  // Scroll controls
  assert(html.includes('id="btn-scroll-tabs-left"'), 'Left scroll button present');
  assert(html.includes('id="btn-scroll-tabs-right"'), 'Right scroll button present');
  assert(html.includes('nav-tabs-scroll-container'), 'Scroll container present');

  // 9 Resilience Pillars
  assert(html.includes('id="tab-btn-inventory"'), 'Pillar 1: Overview button (tab-btn-inventory)');
  assert(html.includes('id="tab-btn-calibration"'), 'Pillar 2: Flood button (tab-btn-calibration)');
  assert(html.includes('id="tab-btn-spatial-roads"'), 'Pillar 3: Network button (tab-btn-spatial-roads)');
  assert(html.includes('id="tab-btn-backtest"'), 'Pillar 4: Restoration button (tab-btn-backtest)');
  assert(html.includes('id="tab-btn-cascade"'), 'Pillar 5: Cascade button (tab-btn-cascade)');
  assert(html.includes('id="tab-btn-adaptation-matrix"'), 'Pillar 6: Adaptation button (tab-btn-adaptation-matrix)');
  assert(html.includes('id="tab-btn-registry"'), 'Pillar 7: Evidence button (tab-btn-registry)');
  assert(html.includes('id="tab-btn-scorecard"'), 'Pillar 8: Scorecard button (tab-btn-scorecard)');
  assert(html.includes('id="tab-btn-history"'), 'Pillar 9: Versions button (tab-btn-history)');
});

// ── TEST SUITE 3: CASCADE RESILIENCE DEDICATED VALIDATION VIEW ──
console.log('\n--- TEST SUITE 3: Cascade Resilience Dedicated Validation View ---');

test('3.1 Cascade tab renders comprehensive scientific status card when active', () => {
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialTab="cascade"
      initialEvents={mockEvents}
      initialObservations={mockObservations}
      initialCityMatrix={mockMatrix}
      initialHistory={mockHistory}
    />
  );

  assert(html.includes('id="tab-view-cascade"'), 'Cascade view rendered with id="tab-view-cascade"');
  assert(html.includes('Inter-Infrastructure Cascade Resilience'), 'Cascade header rendered');
  assert(html.includes('0.5927'), 'Percolation threshold φc=0.5927 rendered');
  assert(html.includes('0.85'), 'Cascade damping factor γ=0.85 rendered');
  assert(html.includes('4 Hops'), 'Max propagation depth limit (4 Hops) rendered');
  assert(html.includes('Inter-Sector Dependent Coupling Matrix'), 'Coupling matrix rendered');
  assert(html.includes('Power Substation Trip'), 'Power coupling entry rendered');
  assert(html.includes('CONCORDANT'), 'Concordance status rendered');
});

// ── TEST SUITE 4: RUN HISTORY & VERSIONING ENVELOPE ──
console.log('\n--- TEST SUITE 4: Run History & Versioning Envelope ---');

test('4.1 Versions tab displays R12.2 flood version metadata in run envelopes', () => {
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      initialTab="history"
      initialEvents={mockEvents}
      initialObservations={mockObservations}
      initialCityMatrix={mockMatrix}
      initialHistory={mockHistory}
    />
  );

  assert(html.includes('Flood Engine:'), 'Flood Engine label rendered');
  assert(html.includes('4.4.0-R12.2'), 'Flood Engine version 4.4.0-R12.2 rendered in card');
  assert(html.includes('Flood Params:'), 'Flood Params label rendered');
  assert(html.includes('2.1.0-R12.2'), 'Flood Parameter version 2.1.0-R12.2 rendered in card');
  assert(html.includes('Literature:'), 'Literature label rendered');
  assert(html.includes('1.6.0-R12.2'), 'Literature Registry version 1.6.0-R12.2 rendered in card');
});

// ── TEST SUITE 5: ACTIVE CITY CONTEXT HIGHLIGHT IN MATRIX ──
console.log('\n--- TEST SUITE 5: Active City Context Highlight ---');

test('5.1 City Matrix highlights the selected active city context', () => {
  const html = renderToStaticMarkup(
    <ValidationDashboard
      isOpen={true}
      onClose={() => {}}
      activeCityId="techno_hyderabad"
      initialTab="adaptation_matrix"
      initialEvents={mockEvents}
      initialObservations={mockObservations}
      initialCityMatrix={mockMatrix}
      initialHistory={mockHistory}
    />
  );

  assert(html.includes('ACTIVE CONTEXT'), 'Active city row has ACTIVE CONTEXT badge');
  assert(html.includes('Hyderabad'), 'Hyderabad row present');
  assert(html.includes('Mumbai'), 'Mumbai row present');
});

// ── FINAL SUMMARY ──
console.log('\n========================================================================');
console.log(` SUMMARY: ${passCount} / ${totalCount} tests passed (${totalCount - passCount} failed)`);
console.log('========================================================================');

if (passCount === totalCount) {
  console.log('\n🎉 ALL R12.2 FRONTEND NAVIGATION TESTS PASSED CLEANLY.\n');
  process.exit(0);
} else {
  console.error('\n❌ SOME TESTS FAILED.\n');
  process.exit(1);
}
