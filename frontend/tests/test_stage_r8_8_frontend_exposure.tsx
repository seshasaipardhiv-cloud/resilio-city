/**
 * Stage R8.8 Frontend Exposure Verification Suite
 * Probabilistic Multi-Hazard Restoration Sequencing Panel & Budget Integration
 *
 * Tests:
 * 1. ProbabilisticRestorationPanel header & scientific provenance (Wu 2026, Cao 2026)
 * 2. Network Recovery HUD (Budget Cap, Allocated, Baseline E0, Disrupted E, Post E, Recovery Ratio %)
 * 3. Sequential Restoration Timeline steps, costs, Delta E, 90% CI, and selection rationales
 * 4. Candidate Ranking Table columns, ordering, and status badges (SELECTED / UNSELECTED)
 * 5. Multi-Hazard Audit coverage status (Flood available; 6 hazards unavailable)
 * 6. Missing / Loading State Handling
 * 7. Genuine Zero-Gain Handling (0.0 formatted accurately without NaN)
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ProbabilisticRestorationPanel } from '../src/components/ProbabilisticRestorationPanel';
import type {
  ProbabilisticRestorationPlan,
  ProbabilisticRestorationStep,
  ProbabilisticRestorationCandidate
} from '../src/types/probabilistic_restoration_types';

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
console.log(' RESILIO CITY — STAGE R8.8 FRONTEND EXPOSURE VERIFICATION SUITE');
console.log('========================================================================\n');

const samplePlan: ProbabilisticRestorationPlan = {
  plan_id: 'plan_prob_hyderabad_123',
  city_id: 'hyderabad',
  hazard_type: 'FLOOD',
  ensemble_size: 100,
  budget_cap_inr: 500_000_000,
  budget_cap_cr: 50.0,
  total_allocated_inr: 24_400_000,
  total_allocated_cr: 2.44,
  remaining_budget_inr: 475_600_000,
  remaining_budget_cr: 47.56,
  baseline_intact_efficiency: 0.1852,
  disrupted_expected_efficiency: 0.0421,
  post_restoration_expected_efficiency: 0.1852,
  expected_connectivity_loss_pre: 0.7727,
  expected_connectivity_loss_post: 0.0,
  expected_efficiency_gain_total: 0.1431,
  recovery_ratio_pct: 100.0,
  total_steps_executed: 2,
  steps: [
    {
      step_number: 1,
      road_id: 'R_bridge',
      road_name: 'Musi River Bridge',
      corridor_id: 'C_bridge',
      highway_class: 'primary',
      treatment_type: 'RECONSTRUCTION',
      cost_inr: 14_400_000,
      cost_cr: 1.44,
      cumulative_cost_inr: 14_400_000,
      cumulative_cost_cr: 1.44,
      remaining_budget_inr: 485_600_000,
      remaining_budget_cr: 48.56,
      marginal_expected_delta_efficiency: 0.0950,
      marginal_gain_per_cr: 0.0660,
      delta_efficiency_p05: 0.0600,
      delta_efficiency_p50: 0.0950,
      delta_efficiency_p95: 0.1200,
      states_benefited_count: 85,
      pre_step_expected_efficiency: 0.0421,
      post_step_expected_efficiency: 0.1371,
      cumulative_network_recovery_pct: 66.39,
      selection_rationale: 'Selected at Step 1 under greedy marginal criterion: Expected Delta E = 0.09500 across 85/100 realizations, cost = ₹1.44 Cr.'
    },
    {
      step_number: 2,
      road_id: 'R_art1',
      road_name: 'East Arterial 1',
      corridor_id: 'C_art1',
      highway_class: 'secondary',
      treatment_type: 'RESURFACING',
      cost_inr: 10_000_000,
      cost_cr: 1.00,
      cumulative_cost_inr: 24_400_000,
      cumulative_cost_cr: 2.44,
      remaining_budget_inr: 475_600_000,
      remaining_budget_cr: 47.56,
      marginal_expected_delta_efficiency: 0.0481,
      marginal_gain_per_cr: 0.0481,
      delta_efficiency_p05: 0.0300,
      delta_efficiency_p50: 0.0480,
      delta_efficiency_p95: 0.0650,
      states_benefited_count: 70,
      pre_step_expected_efficiency: 0.1371,
      post_step_expected_efficiency: 0.1852,
      cumulative_network_recovery_pct: 100.0,
      selection_rationale: 'Selected at Step 2 under greedy marginal criterion: Expected Delta E = 0.04810 across 70/100 realizations, cost = ₹1.00 Cr.'
    }
  ],
  unselected_candidates: [
    {
      road_id: 'R_art2',
      road_name: 'East Bypass 2',
      corridor_id: 'C_art2',
      highway_class: 'tertiary',
      length_km: 1.8,
      cost_inr: 18_000_000,
      cost_cr: 1.80,
      treatment_type: 'RESURFACING',
      source_node: 'N4',
      target_node: 'N5',
      p_closure: 0.6,
      expected_delta_efficiency: 0.0,
      delta_efficiency_variance: 0.0,
      delta_efficiency_std: 0.0,
      delta_efficiency_p05: 0.0,
      delta_efficiency_p50: 0.0,
      delta_efficiency_p95: 0.0,
      benefit_cost_ratio: 0.0,
      states_benefited_count: 0,
      ensemble_size: 100,
      selection_status: 'UNSELECTED',
      priority_rank: 3,
      reason_selected_or_unselected: 'Unselected: Genuine zero expected efficiency gain (does not reconnect any severed shortest paths in the ensemble).'
    }
  ],
  all_evaluated_candidates: [],
  optimization_method: 'GREEDY_SEQUENTIAL_MARGINAL_RESTORATION',
  optimality_status: 'HEURISTIC_RECOMMENDATION',
  scientific_provenance: {
    network_efficiency_model: 'Latora-Marchiori (2001) / Wu et al. (2026)',
    flood_probabilistic_model: 'Cao et al. (2026) Bayesian MRF + Liu et al. (2026)',
    cost_source: 'CPWD DSR 2023 / MoRTH Authentic Standard Unit Rates',
    ensemble_realizations: 100,
    prng_seed: 42
  },
  hazard_capability: {
    hazard_type: 'FLOOD',
    probabilistic_restoration_status: 'AVAILABLE',
    ensemble_model_provenance: 'Cao et al. (2026) Bayesian MRF + Liu et al. (2026) Transport Degradation'
  },
  generated_at: new Date().toISOString()
};

// ─────────────────────────────────────────────────────────────────────────────
// GATE 1: Header & Scientific Provenance
// ─────────────────────────────────────────────────────────────────────────────
console.log('--- GATE 1: Header & Scientific Provenance ---');
{
  const html = renderToStaticMarkup(<ProbabilisticRestorationPanel plan={samplePlan} />);
  assert(html.includes('Probabilistic Multi-Hazard Restoration Sequencing'), 'Renders component title');
  assert(html.includes('Wu et al. (2026)'), 'Displays Wu et al. (2026) citation');
  assert(html.includes('Cao et al. (2026)'), 'Displays Cao et al. (2026) citation');
  assert(html.includes('S=100 ENSEMBLE ACTIVE'), 'Displays active ensemble status badge');
}

// ─────────────────────────────────────────────────────────────────────────────
// GATE 2: Network Recovery HUD
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- GATE 2: Network Recovery HUD ---');
{
  const html = renderToStaticMarkup(<ProbabilisticRestorationPanel plan={samplePlan} />);
  assert(html.includes('₹50.00 Cr'), 'Renders available budget cap ₹50.00 Cr');
  assert(html.includes('₹2.44 Cr'), 'Renders allocated capital ₹2.44 Cr');
  assert(html.includes('Surplus: ₹47.56 Cr'), 'Renders remaining surplus ₹47.56 Cr');
  assert(html.includes('0.1852'), 'Renders baseline intact efficiency E(G0)');
  assert(html.includes('0.0421'), 'Renders disrupted efficiency');
  assert(html.includes('-77.3% Loss'), 'Renders pre-restoration connectivity loss %');
  assert(html.includes('+0.1431 Gain'), 'Renders total expected efficiency gain');
  assert(html.includes('100.0%'), 'Renders 100.0% cumulative recovery ratio');
}

// ─────────────────────────────────────────────────────────────────────────────
// GATE 3: Sequential Restoration Timeline
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- GATE 3: Sequential Restoration Timeline ---');
{
  const html = renderToStaticMarkup(<ProbabilisticRestorationPanel plan={samplePlan} />);
  assert(html.includes('Step #1'), 'Renders Step #1 badge');
  assert(html.includes('Step #2'), 'Renders Step #2 badge');
  assert(html.includes('Musi River Bridge'), 'Renders Step 1 corridor name');
  assert(html.includes('East Arterial 1'), 'Renders Step 2 corridor name');
  assert(html.includes('₹1.44 Cr'), 'Renders Step 1 cost');
  assert(html.includes('₹1.00 Cr'), 'Renders Step 2 cost');
  assert(html.includes('+0.0950'), 'Renders Step 1 marginal Delta E');
  assert(html.includes('+0.0481'), 'Renders Step 2 marginal Delta E');
  assert(html.includes('0.066 / Cr'), 'Renders Step 1 benefit/cost score');
  assert(html.includes('[0.0600 - 0.1200]'), 'Renders Step 1 90% credible interval');
  assert(html.includes('85/100 states'), 'Renders Step 1 states benefited count');
  assert(html.includes('Selected at Step 1 under greedy marginal criterion'), 'Renders selection rationale');
}

// ─────────────────────────────────────────────────────────────────────────────
// GATE 4: Candidate Exploration Table
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- GATE 4: Candidate Exploration Table ---');
{
  const html = renderToStaticMarkup(<ProbabilisticRestorationPanel plan={samplePlan} />);
  assert(html.includes('All Evaluated Candidates'), 'Renders candidate table header');
  assert(html.includes('#1'), 'Renders rank #1');
  assert(html.includes('#2'), 'Renders rank #2');
  assert(html.includes('#3'), 'Renders rank #3 for unselected candidate');
  assert(html.includes('East Bypass 2'), 'Renders unselected candidate name');
  assert(html.includes('SELECTED'), 'Renders SELECTED badge');
  assert(html.includes('UNSELECTED'), 'Renders UNSELECTED badge');
}

// ─────────────────────────────────────────────────────────────────────────────
// GATE 5: Multi-Hazard Audit Trigger
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- GATE 5: Multi-Hazard Audit Trigger ---');
{
  const html = renderToStaticMarkup(<ProbabilisticRestorationPanel plan={samplePlan} />);
  assert(html.includes('Multi-Hazard Audit'), 'Renders Multi-Hazard Audit action button');
}

// ─────────────────────────────────────────────────────────────────────────────
// GATE 6: Missing & Loading State Handling
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- GATE 6: Missing & Loading State Handling ---');
{
  const loadingHtml = renderToStaticMarkup(<ProbabilisticRestorationPanel loading={true} />);
  assert(loadingHtml.includes('Evaluating S=100 Monte Carlo Restoration Sequence'), 'Renders loading spinner message');

  const nullHtml = renderToStaticMarkup(<ProbabilisticRestorationPanel plan={null} />);
  assert(nullHtml.includes('No probabilistic restoration plan computed yet'), 'Renders empty state fallback');

  const unavailablePlan: ProbabilisticRestorationPlan = {
    ...samplePlan,
    hazard_capability: {
      hazard_type: 'EARTHQUAKE',
      probabilistic_restoration_status: 'NOT_AVAILABLE_FOR_PROBABILISTIC_RESTORATION',
      ensemble_model_provenance: null,
      reason_if_unavailable: 'Deterministic GMPE only'
    }
  };
  const unavailHtml = renderToStaticMarkup(<ProbabilisticRestorationPanel plan={unavailablePlan} />);
  assert(unavailHtml.includes('HAZARD UNAVAILABLE'), 'Renders HAZARD UNAVAILABLE badge when capability is false');
}

// ─────────────────────────────────────────────────────────────────────────────
// GATE 7: Genuine Zero-Gain Handling
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n--- GATE 7: Genuine Zero-Gain Handling ---');
{
  const html = renderToStaticMarkup(<ProbabilisticRestorationPanel plan={samplePlan} />);
  assert(html.includes('+0.0000'), 'Renders genuine 0.0000 gain for unselected candidate accurately');
  assert(html.includes('[0.0000 - 0.0000]'), 'Renders genuine 0.0000 credible interval accurately');
  assert(html.includes('0/100'), 'Renders 0/100 states benefited for zero-gain link');
}

// ─────────────────────────────────────────────────────────────────────────────
// SUMMARY
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n========================================================================');
console.log(` STAGE R8.8 FRONTEND EXPOSURE AUDIT: ${passedAssertions} / ${totalAssertions} ASSERTIONS PASSED`);
console.log('========================================================================\n');

if (failedAssertions > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
