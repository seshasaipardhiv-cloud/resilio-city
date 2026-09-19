/**
 * Stage R8.7 Frontend Exposure Verification Suite
 *
 * Tests:
 * 1. R8.7 Metrics Rendering (EnsembleUncertaintyBreakdown & RoadConditionModal)
 * 2. Correct Formatting of p05 / p95 (90% Credible Interval)
 * 3. Correct Ensemble Counts & Distribution Bar (S = 100)
 * 4. Correct Provenance Label & Scientific Classification
 * 5. Correct MCMC Convergence Display (Gelman-Rubin R-hat < 1.10)
 * 6. Correct Network Connectivity Loss Display (ProbabilisticConnectivityHUD)
 * 7. Missing-Data State Handling ("Probabilistic impact data unavailable for this simulation")
 * 8. Zero-Value Handling Without Treating Missing Values As Zero
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  EnsembleUncertaintyBreakdown,
  RoadConditionModal
} from '../src/components/RoadConditionModal';
import { ProbabilisticConnectivityHUD } from '../src/components/ProbabilisticConnectivityHUD';
import {
  ProbabilisticRoadMetrics,
  ProbabilisticConnectivityMetrics
} from '../src/types/probabilistic_impact_types';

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
console.log(' RESILIO CITY — STAGE R8.7 FRONTEND EXPOSURE VERIFICATION SUITE');
console.log('========================================================================\n');

// ─────────────────────────────────────────────────────────────────────────────
// GATE 1: R8.7 Road Metrics Rendering
// ─────────────────────────────────────────────────────────────────────────────
console.log('--- GATE 1: R8.7 Road Metrics Rendering ---');

const sampleRoadMetrics: ProbabilisticRoadMetrics = {
  expected_capacity_loss: 0.372,
  capacity_loss_p05: 0.210,
  capacity_loss_p95: 0.528,
  n_dry_samples: 45,
  n_impaired_samples: 55,
  n_closed_samples: 0,
  ensemble_size: 100,
  dominant_state: 'ROAD_IMPAIRED',
  p_closure_modelled: 0.0,
  expected_speed_reduction: 0.185,
  impact_derivation: 'MODELLED_PROBABILISTIC_CLOSURE',
  data_source_labels: ['MRF_INFERRED_FLOOD_STATE', 'MODELLED_PROBABILISTIC_CLOSURE'],
  flood_probability: 0.55,
  posterior_flood_state: 1,
  mrf_invoked: true,
  mrf_r_hat: 1.0032,
  depth_status: 'DEPTH_UNAVAILABLE_INUNDATION_PROBABILITY_AVAILABLE'
};

const htmlGate1 = renderToStaticMarkup(
  <EnsembleUncertaintyBreakdown metrics={sampleRoadMetrics} />
);

assert(
  htmlGate1.includes('data-testid="ensemble-uncertainty-breakdown"'),
  'Renders EnsembleUncertaintyBreakdown container element'
);
assert(
  htmlGate1.includes('37.2%'),
  'Renders expected capacity loss 37.2% derived from backend metric'
);
assert(
  htmlGate1.includes('data-testid="expected-capacity-loss"'),
  'Contains expected capacity loss testid hook'
);

// Test standalone RoadConditionModal container
const htmlModal = renderToStaticMarkup(
  <RoadConditionModal
    road={{
      id: 'road_hyderabad_corridor_1',
      road_name: 'PV Narasimha Rao Expressway',
      hazard_specific_metrics: sampleRoadMetrics
    }}
    onClose={() => {}}
  />
);

assert(
  htmlModal.includes('data-testid="road-condition-modal-container"'),
  'RoadConditionModal renders outer modal container'
);
assert(
  htmlModal.includes('PV Narasimha Rao Expressway'),
  'RoadConditionModal displays authentic corridor name'
);
assert(
  htmlModal.includes('data-testid="ensemble-uncertainty-breakdown"'),
  'RoadConditionModal embeds EnsembleUncertaintyBreakdown'
);

// ─────────────────────────────────────────────────────────────────────────────
// GATE 2: Correct Formatting of p05 / p95 (90% Credible Interval)
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- GATE 2: Correct Formatting of p05 / p95 ---');

assert(
  htmlGate1.includes('21.0% – 52.8%'),
  'Formats 90% credible interval as "21.0% – 52.8%"'
);
assert(
  htmlGate1.includes('p₀₅: 21.0%') && htmlGate1.includes('p₉₅: 52.8%'),
  'Displays individual p05 and p95 subscript percentile annotations'
);
assert(
  htmlGate1.includes('data-testid="credible-interval-p05-p95"'),
  'Contains credible interval testid hook'
);

// ─────────────────────────────────────────────────────────────────────────────
// GATE 3: Correct Ensemble Counts & Realization Distribution (S = 100)
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- GATE 3: Correct Ensemble Counts & Realization Distribution ---');

assert(
  htmlGate1.includes('100 Monte Carlo realizations'),
  'States "100 Monte Carlo realizations" clearly'
);
assert(
  htmlGate1.includes('data-testid="count-dry"') && htmlGate1.includes('45'),
  'Renders dry realization count (45)'
);
assert(
  htmlGate1.includes('data-testid="count-impaired"') && htmlGate1.includes('55'),
  'Renders impaired realization count (55)'
);
assert(
  htmlGate1.includes('data-testid="count-closed"') && htmlGate1.includes('0'),
  'Renders closed realization count (0)'
);
assert(
  htmlGate1.includes('data-testid="bar-dry"') && htmlGate1.includes('width:45%'),
  'Renders horizontal distribution bar with 45% dry width'
);
assert(
  htmlGate1.includes('data-testid="bar-impaired"') && htmlGate1.includes('width:55%'),
  'Renders horizontal distribution bar with 55% impaired width'
);

// ─────────────────────────────────────────────────────────────────────────────
// GATE 4: Correct Provenance Label & Scientific Classification
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- GATE 4: Correct Provenance Label & Scientific Classification ---');

assert(
  htmlGate1.includes('MODELLED_PROBABILISTIC_CLOSURE'),
  'Displays backend provenance classification MODELLED_PROBABILISTIC_CLOSURE'
);
assert(
  htmlGate1.includes('Values represent stochastic model predictions'),
  'Displays explicit scientific distinction warning for modelled values'
);

// Test observed provenance
const observedRoadMetrics: ProbabilisticRoadMetrics = {
  ...sampleRoadMetrics,
  impact_derivation: 'OBSERVED_DEPTH_LIU',
  data_source_labels: ['OBSERVED_DEPTH', 'OBSERVED_DEPTH_LIU']
};
const htmlObserved = renderToStaticMarkup(
  <EnsembleUncertaintyBreakdown metrics={observedRoadMetrics} />
);

assert(
  htmlObserved.includes('OBSERVED_DEPTH_LIU'),
  'Displays OBSERVED_DEPTH_LIU provenance for observed depth'
);
assert(
  htmlObserved.includes('Values derived from verified physical observation points'),
  'Displays observed ground evidence distinction for observed road'
);

// ─────────────────────────────────────────────────────────────────────────────
// GATE 5: Correct MCMC Convergence Display
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- GATE 5: Correct MCMC Convergence Display ---');

assert(
  htmlGate1.includes('data-testid="mcmc-convergence-section"'),
  'Renders MCMC convergence diagnostic section'
);
assert(
  htmlGate1.includes('R̂ = 1.0032'),
  'Displays actual backend Gelman-Rubin R-hat value (1.0032)'
);
assert(
  htmlGate1.includes('R̂ &lt; 1.10') || htmlGate1.includes('R̂ < 1.10'),
  'Displays verified stationary convergence threshold R̂ < 1.10'
);
assert(
  htmlGate1.includes('✓ CONVERGED'),
  'Displays CONVERGED badge when R-hat < 1.10'
);

// ─────────────────────────────────────────────────────────────────────────────
// GATE 6: Correct Network Connectivity Loss Display (ProbabilisticConnectivityHUD)
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- GATE 6: Network Probabilistic Connectivity Loss Display ---');

const sampleConnectivity: ProbabilisticConnectivityMetrics = {
  ensemble_size: 100,
  expected_connectivity_loss: 0.143,
  connectivity_loss_std: 0.024,
  connectivity_loss_p05: 0.098,
  connectivity_loss_p95: 0.185,
  expected_impassable_count: 3.2,
  p_any_impassable: 0.72,
  high_risk_roads_count: 4,
  derivation: 'MODELLED_CONNECTIVITY_ENSEMBLE',
  data_source_labels: ['MODELLED_CONNECTIVITY_ENSEMBLE', 'MRF_INFERRED_FLOOD_STATE']
};

const htmlHUD = renderToStaticMarkup(
  <ProbabilisticConnectivityHUD
    connectivity={sampleConnectivity}
    hazardName="Urban Monsoon Flood"
    onClose={() => {}}
  />
);

assert(
  htmlHUD.includes('data-testid="probabilistic-connectivity-hud"'),
  'Renders ProbabilisticConnectivityHUD container'
);
assert(
  htmlHUD.includes('data-testid="expected-connectivity-loss"') && htmlHUD.includes('14.3%'),
  'Displays Expected Connectivity Loss E[C_loss] as 14.3%'
);
assert(
  htmlHUD.includes('data-testid="connectivity-loss-band"') && htmlHUD.includes('9.8% – 18.5%'),
  'Displays 90% confidence band as "9.8% – 18.5%"'
);
assert(
  htmlHUD.includes('MODELLED_CONNECTIVITY_ENSEMBLE'),
  'Exposes backend network derivation badge MODELLED_CONNECTIVITY_ENSEMBLE'
);
assert(
  htmlHUD.includes('100 Bernoulli graph realizations'),
  'States realization count for global graph states'
);
assert(
  htmlHUD.includes('Urban Monsoon Flood'),
  'Reflects simulated hazard name in HUD header'
);

// ─────────────────────────────────────────────────────────────────────────────
// GATE 7: Missing-Data State Handling
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- GATE 7: Missing-Data State Handling ---');

const htmlMissingRoad = renderToStaticMarkup(
  <EnsembleUncertaintyBreakdown metrics={null} />
);
assert(
  htmlMissingRoad.includes('data-testid="ensemble-uncertainty-unavailable"'),
  'Road breakdown renders unavailable testid container when metrics is null'
);
assert(
  htmlMissingRoad.includes('Probabilistic impact data unavailable for this simulation.'),
  'Displays exact required missing message for road metrics'
);

const htmlMissingHUD = renderToStaticMarkup(
  <ProbabilisticConnectivityHUD connectivity={null} />
);
assert(
  htmlMissingHUD.includes('data-testid="probabilistic-connectivity-unavailable"'),
  'HUD renders unavailable testid container when connectivity is null'
);
assert(
  htmlMissingHUD.includes('Probabilistic impact data unavailable for this simulation.'),
  'Displays exact required missing message for network connectivity'
);

// ─────────────────────────────────────────────────────────────────────────────
// GATE 8: Zero-Value Handling Without Treating Missing Values As Zero
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- GATE 8: Zero-Value Handling Without Treating Missing Values As Zero ---');

const zeroRoadMetrics: ProbabilisticRoadMetrics = {
  expected_capacity_loss: 0.0,
  capacity_loss_p05: 0.0,
  capacity_loss_p95: 0.0,
  n_dry_samples: 100,
  n_impaired_samples: 0,
  n_closed_samples: 0,
  ensemble_size: 100,
  dominant_state: 'ROAD_OPEN',
  p_closure_modelled: 0.0,
  expected_speed_reduction: 0.0,
  impact_derivation: 'MODELLED_PROBABILISTIC_CLOSURE',
  data_source_labels: ['MODELLED_PROBABILISTIC_CLOSURE'],
  flood_probability: 0.0,
  posterior_flood_state: 0,
  mrf_invoked: true,
  mrf_r_hat: 1.000,
  depth_status: 'DEPTH_UNAVAILABLE_INUNDATION_PROBABILITY_AVAILABLE'
};

const htmlZeroRoad = renderToStaticMarkup(
  <EnsembleUncertaintyBreakdown metrics={zeroRoadMetrics} />
);

assert(
  !htmlZeroRoad.includes('Probabilistic impact data unavailable'),
  'Genuine 0.0 capacity loss is NOT treated as unavailable'
);
assert(
  htmlZeroRoad.includes('data-testid="expected-capacity-loss"') && htmlZeroRoad.includes('0.0%'),
  'Renders genuine 0.0% expected capacity loss accurately'
);
assert(
  htmlZeroRoad.includes('0.0% – 0.0%'),
  'Renders genuine 0.0% – 0.0% credible interval accurately'
);
assert(
  htmlZeroRoad.includes('data-testid="count-dry"') && htmlZeroRoad.includes('100'),
  'Renders 100 dry realizations for zero-risk road'
);

const zeroConnectivity: ProbabilisticConnectivityMetrics = {
  ensemble_size: 100,
  expected_connectivity_loss: 0.0,
  connectivity_loss_std: 0.0,
  connectivity_loss_p05: 0.0,
  connectivity_loss_p95: 0.0,
  expected_impassable_count: 0.0,
  p_any_impassable: 0.0,
  high_risk_roads_count: 0,
  derivation: 'MODELLED_CONNECTIVITY_ENSEMBLE',
  data_source_labels: ['MODELLED_CONNECTIVITY_ENSEMBLE']
};

const htmlZeroHUD = renderToStaticMarkup(
  <ProbabilisticConnectivityHUD connectivity={zeroConnectivity} />
);

assert(
  !htmlZeroHUD.includes('Probabilistic impact data unavailable'),
  'Genuine 0.0 connectivity loss is NOT treated as unavailable'
);
assert(
  htmlZeroHUD.includes('data-testid="expected-connectivity-loss"') && htmlZeroHUD.includes('0.0%'),
  'Renders genuine 0.0% expected network connectivity loss accurately'
);
assert(
  htmlZeroHUD.includes('0.0% – 0.0%'),
  'Renders genuine 0.0% – 0.0% network confidence band accurately'
);

// ─────────────────────────────────────────────────────────────────────────────
// FINAL AUDIT SUMMARY
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n========================================================================');
console.log(` STAGE R8.7 FRONTEND EXPOSURE AUDIT: ${passedAssertions} / ${totalAssertions} ASSERTIONS PASSED`);
console.log('========================================================================\n');

if (failedAssertions > 0) {
  console.error(`AUDIT FAILED: ${failedAssertions} assertions failed.`);
  process.exit(1);
} else {
  console.log('AUDIT PASSED: 100% of Stage R8.7 frontend exposure assertions passed cleanly.');
  process.exit(0);
}
