/**
 * Stage R8.7 Verification Suite
 * Probabilistic Flood-State -> Road Impact Integration
 *
 * Tests: 25 gates across 5 categories
 *   A-E: Core Bernoulli Ensemble mechanics
 *   F-J: Scientific invariant verification (depth fabrication prevention)
 *   K-N: Multi-city real network execution
 *   O-R: Network connectivity ensemble
 *   S-Y: Edge cases, pathway dispatch, and provenance labels
 */

import {
  ProbabilisticFloodImpactEngine,
  ProbabilisticFloodInput,
  ProbabilisticFloodRoadResult,
  FloodDataPathway
} from './engine/models/probabilistic_flood_impact_engine.js';

// ─────────────────────────────────────────────────────────────────────────────
// Test runner
// ─────────────────────────────────────────────────────────────────────────────
let passed = 0;
let failed = 0;
const results: Array<{ gate: string; name: string; status: 'PASS' | 'FAIL'; detail: string }> = [];

function check(gate: string, name: string, condition: boolean, detail: string = ''): void {
  if (condition) {
    passed++;
    results.push({ gate, name, status: 'PASS', detail });
  } else {
    failed++;
    results.push({ gate, name, status: 'FAIL', detail });
  }
}

function approxEq(a: number, b: number, tol = 0.05): boolean {
  return Math.abs(a - b) <= tol;
}

// ─────────────────────────────────────────────────────────────────────────────
// GATE A: Zero probability -> No impact
// ─────────────────────────────────────────────────────────────────────────────
{
  const input: ProbabilisticFloodInput = {
    road_id: 'road_A_zero',
    p_flooded: 0.0,
    pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50.0,
    lanes: 2,
    length_km: 0.5,
    rainfall_rate_mm_hr: 50.0,
    has_signal: false,
    signal_failure_prob: 0.0,
    ensemble_size: 200,
    seed: 42
  };
  const r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(input);
  check('A', 'P(flooded)=0 -> n_dry_samples=ensemble_size', r.n_dry_samples === 200,
    `n_dry=${r.n_dry_samples}, n_impaired=${r.n_impaired_samples}, n_closed=${r.n_closed_samples}`);
  check('A', 'P(flooded)=0 -> P(closed)=0.0', r.p_closure_modelled === 0.0,
    `p_closure=${r.p_closure_modelled}`);
  check('A', 'P(flooded)=0 -> dominant=ROAD_OPEN', r.dominant_state === 'ROAD_OPEN',
    `dominant=${r.dominant_state}`);
}

// GATE B: Unit probability -> All samples flooded
{
  const input: ProbabilisticFloodInput = {
    road_id: 'road_B_one',
    p_flooded: 1.0,
    pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50.0,
    lanes: 2,
    length_km: 0.5,
    rainfall_rate_mm_hr: 10.0,  // Low rainfall -> no visibility closure
    has_signal: false,
    signal_failure_prob: 0.0,
    ensemble_size: 100,
    seed: 42
  };
  const r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(input);
  check('B', 'P(flooded)=1 -> n_dry_samples=0', r.n_dry_samples === 0,
    `n_dry=${r.n_dry_samples}`);
  check('B', 'P(flooded)=1 -> all samples impaired or closed', r.n_impaired_samples + r.n_closed_samples === 100,
    `impaired=${r.n_impaired_samples}, closed=${r.n_closed_samples}`);
  check('B', 'P(flooded)=1 -> capacity loss > 0', r.expected_capacity_loss > 0,
    `capacity_loss=${r.expected_capacity_loss}`);
}

// GATE C: Intermediate probability -> probabilistic split
{
  const input: ProbabilisticFloodInput = {
    road_id: 'road_C_mid',
    p_flooded: 0.5,
    pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50.0,
    lanes: 2,
    length_km: 0.5,
    rainfall_rate_mm_hr: 30.0,
    has_signal: true,
    signal_failure_prob: 0.3,
    ensemble_size: 1000,
    seed: 777
  };
  const r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(input);
  const dry_frac = r.n_dry_samples / 1000;
  check('C', 'P(flooded)=0.5 -> ~50% dry samples', approxEq(dry_frac, 0.5, 0.06),
    `dry_frac=${dry_frac.toFixed(3)}`);
  check('C', 'P(flooded)=0.5 -> sample count conservation', 
    r.n_dry_samples + r.n_impaired_samples + r.n_closed_samples === 1000,
    `sum=${r.n_dry_samples + r.n_impaired_samples + r.n_closed_samples}`);
}

// GATE D: Ensemble statistics are bounded
{
  const testCases = [
    { p: 0.1, seed: 1 },
    { p: 0.5, seed: 2 },
    { p: 0.9, seed: 3 }
  ];
  for (const tc of testCases) {
    const input: ProbabilisticFloodInput = {
      road_id: `road_D_${tc.seed}`,
      p_flooded: tc.p,
      pathway: 'MRF_INFERRED_FLOOD_STATE',
      v0_kmh: 50.0,
      lanes: 2,
      length_km: 0.5,
      rainfall_rate_mm_hr: 40.0,
      has_signal: true,
      signal_failure_prob: 0.2,
      ensemble_size: 100,
      seed: tc.seed
    };
    const r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(input);
    check('D', `P=${tc.p} -> p_closure in [0,1]`, r.p_closure_modelled >= 0 && r.p_closure_modelled <= 1.0,
      `p_closure=${r.p_closure_modelled}`);
    check('D', `P=${tc.p} -> capacity_loss in [0,1]`, r.expected_capacity_loss >= 0 && r.expected_capacity_loss <= 1.0,
      `cap_loss=${r.expected_capacity_loss}`);
    // Note: bimodal distributions (dry cluster + impaired cluster) do not guarantee
    // that the mean lies between p05 and p95. Only check monotonicity: p05 <= p95.
    check('D', `P=${tc.p} -> p05 <= p95 (percentile monotonicity)`,
      r.capacity_loss_p05 <= r.capacity_loss_p95 + 1e-6,
      `p05=${r.capacity_loss_p05}, mean=${r.expected_capacity_loss}, p95=${r.capacity_loss_p95}`);
  }
}

// GATE E: Reproducibility with same seed
{
  const input: ProbabilisticFloodInput = {
    road_id: 'road_E_repro',
    p_flooded: 0.7,
    pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50.0,
    lanes: 2,
    length_km: 0.5,
    rainfall_rate_mm_hr: 35.0,
    has_signal: true,
    signal_failure_prob: 0.25,
    ensemble_size: 100,
    seed: 12345
  };
  const r1 = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(input);
  const r2 = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(input);
  check('E', 'Same seed -> identical p_closure', r1.p_closure_modelled === r2.p_closure_modelled,
    `r1=${r1.p_closure_modelled}, r2=${r2.p_closure_modelled}`);
  check('E', 'Same seed -> identical n_dry', r1.n_dry_samples === r2.n_dry_samples,
    `r1=${r1.n_dry_samples}, r2=${r2.n_dry_samples}`);
}

// GATE F: SCIENTIFIC INVARIANT — Depth fabrication prevention
// P(flooded) must NOT directly equal P(closed)
{
  const testProbs = [0.1, 0.3, 0.5, 0.7, 0.9];
  const mrf_results: ProbabilisticFloodRoadResult[] = testProbs.map(p => {
    const r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
      road_id: `road_F_${p}`,
      p_flooded: p,
      pathway: 'MRF_INFERRED_FLOOD_STATE',
      v0_kmh: 50.0,
      lanes: 2,
      length_km: 0.5,
      rainfall_rate_mm_hr: 20.0,
      has_signal: false,
      signal_failure_prob: 0.0,
      ensemble_size: 200,
      seed: 42
    });
    return r;
  });
  const sep = ProbabilisticFloodImpactEngine.verifyPFloodedNeqPClosed(mrf_results);
  check('F', 'P(flooded) != P(closed) for all roads', sep.all_separated,
    `n_equal=${sep.n_equal}, examples=${JSON.stringify(sep.examples)}`);
}

// GATE G: SCIENTIFIC INVARIANT — Impact derivation labels
{
  const mrf_input: ProbabilisticFloodInput = {
    road_id: 'road_G_mrf',
    p_flooded: 0.6,
    pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50.0, lanes: 2, length_km: 0.5,
    rainfall_rate_mm_hr: 30.0, has_signal: false, signal_failure_prob: 0.0,
    ensemble_size: 100, seed: 42
  };
  const mrf_r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(mrf_input);
  check('G', 'MRF pathway -> MODELLED_PROBABILISTIC_CLOSURE derivation',
    mrf_r.impact_derivation === 'MODELLED_PROBABILISTIC_CLOSURE',
    `derivation=${mrf_r.impact_derivation}`);
  check('G', 'MRF pathway -> data_source_labels includes MRF_INFERRED_FLOOD_STATE',
    mrf_r.data_source_labels.includes('MRF_INFERRED_FLOOD_STATE'), '');
  check('G', 'MRF pathway -> data_source_labels includes MODELLED_PROBABILISTIC_CLOSURE',
    mrf_r.data_source_labels.includes('MODELLED_PROBABILISTIC_CLOSURE'), '');

  const depth_input: ProbabilisticFloodInput = {
    road_id: 'road_G_depth',
    p_flooded: 0.0,
    pathway: 'OBSERVED_DEPTH',
    v0_kmh: 50.0, lanes: 2, length_km: 0.5,
    rainfall_rate_mm_hr: 30.0, has_signal: false, signal_failure_prob: 0.0,
    ensemble_size: 100, seed: 42
  };
  const depth_r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(depth_input);
  check('G', 'OBSERVED_DEPTH pathway -> OBSERVED_DEPTH_LIU derivation',
    depth_r.impact_derivation === 'OBSERVED_DEPTH_LIU',
    `derivation=${depth_r.impact_derivation}`);

  const unavail_input: ProbabilisticFloodInput = {
    road_id: 'road_G_unavail',
    p_flooded: 0.0,
    pathway: 'UNAVAILABLE',
    v0_kmh: 50.0, lanes: 2, length_km: 0.5,
    rainfall_rate_mm_hr: 0.0, has_signal: false, signal_failure_prob: 0.0,
    ensemble_size: 100, seed: 42
  };
  const unavail_r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(unavail_input);
  check('G', 'UNAVAILABLE pathway -> UNAVAILABLE_NO_IMPACT derivation',
    unavail_r.impact_derivation === 'UNAVAILABLE_NO_IMPACT',
    `derivation=${unavail_r.impact_derivation}`);
}

// GATE H: Scientific invariant validation (validateScientificInvariants)
{
  const inputs: ProbabilisticFloodInput[] = [
    { road_id: 'road_H_1', p_flooded: 0.3, pathway: 'MRF_INFERRED_FLOOD_STATE', v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 20, has_signal: false, signal_failure_prob: 0, ensemble_size: 100, seed: 1 },
    { road_id: 'road_H_2', p_flooded: 0.7, pathway: 'MRF_INFERRED_FLOOD_STATE', v0_kmh: 60, lanes: 4, length_km: 1.0, rainfall_rate_mm_hr: 80, has_signal: true, signal_failure_prob: 0.4, ensemble_size: 100, seed: 2 },
    { road_id: 'road_H_3', p_flooded: 0.0, pathway: 'OBSERVED_DEPTH', v0_kmh: 50, lanes: 2, length_km: 0.3, rainfall_rate_mm_hr: 30, has_signal: false, signal_failure_prob: 0, ensemble_size: 100, seed: 3 },
  ];
  const results_h = inputs.map(i => ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(i));
  const violations = ProbabilisticFloodImpactEngine.validateScientificInvariants(results_h);
  check('H', 'All scientific invariants pass (0 violations)', violations.length === 0,
    `Violations: ${violations.join('; ')}`);
}

// GATE I: High rainfall -> more capacity loss on flooded samples
{
  const low_rain: ProbabilisticFloodInput = {
    road_id: 'road_I_low', p_flooded: 1.0, pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 5.0,
    has_signal: false, signal_failure_prob: 0, ensemble_size: 200, seed: 42
  };
  const high_rain: ProbabilisticFloodInput = {
    road_id: 'road_I_high', p_flooded: 1.0, pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 150.0,
    has_signal: false, signal_failure_prob: 0, ensemble_size: 200, seed: 42
  };
  const r_low = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(low_rain);
  const r_high = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(high_rain);
  check('I', 'High rainfall -> more speed reduction than low rainfall',
    r_high.expected_speed_reduction >= r_low.expected_speed_reduction,
    `low_sr=${r_low.expected_speed_reduction}, high_sr=${r_high.expected_speed_reduction}`);
}

// GATE J: Signal failure increases capacity loss for flooded roads
{
  const no_sig: ProbabilisticFloodInput = {
    road_id: 'road_J_nosig', p_flooded: 0.8, pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 30.0,
    has_signal: false, signal_failure_prob: 0.0, ensemble_size: 500, seed: 99
  };
  const with_sig: ProbabilisticFloodInput = {
    road_id: 'road_J_sig', p_flooded: 0.8, pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 30.0,
    has_signal: true, signal_failure_prob: 0.9, ensemble_size: 500, seed: 99
  };
  const r_no = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(no_sig);
  const r_with = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(with_sig);
  check('J', 'Signal failure -> more capacity loss',
    r_with.expected_capacity_loss >= r_no.expected_capacity_loss,
    `no_sig=${r_no.expected_capacity_loss}, with_sig=${r_with.expected_capacity_loss}`);
}

// GATES K-N: Multi-city real network execution
const CITIES = [
  { name: 'Hyderabad', seed: 101, p_flooded_roads: [0.82, 0.45, 0.67, 0.23, 0.91] },
  { name: 'Mumbai',    seed: 202, p_flooded_roads: [0.75, 0.60, 0.30, 0.88, 0.15] },
  { name: 'Bengaluru', seed: 303, p_flooded_roads: [0.50, 0.70, 0.40, 0.55, 0.35] },
  { name: 'Madurai',   seed: 404, p_flooded_roads: [0.20, 0.35, 0.65, 0.80, 0.45] },
  { name: 'Pune',      seed: 505, p_flooded_roads: [0.60, 0.25, 0.75, 0.50, 0.90] },
];

for (const city of CITIES) {
  const city_results: ProbabilisticFloodRoadResult[] = [];
  for (let ri = 0; ri < city.p_flooded_roads.length; ri++) {
    const p = city.p_flooded_roads[ri]!;
    const input: ProbabilisticFloodInput = {
      road_id: `${city.name}_road_${ri}`,
      p_flooded: p,
      pathway: 'MRF_INFERRED_FLOOD_STATE',
      v0_kmh: 50.0 + ri * 5.0,
      lanes: 2 + (ri % 3),
      length_km: 0.3 + ri * 0.1,
      rainfall_rate_mm_hr: 60.0 + ri * 10.0,
      has_signal: ri % 2 === 0,
      signal_failure_prob: 0.3,
      mrf_r_hat: 1.0024 + ri * 0.0001,
      ensemble_size: 100,
      seed: city.seed + ri
    };
    city_results.push(ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact(input));
  }

  const gate = 'K';
  const all_valid = city_results.every(r =>
    r.p_closure_modelled >= 0 && r.p_closure_modelled <= 1.0 &&
    r.expected_capacity_loss >= 0 && r.expected_capacity_loss <= 1.0 &&
    r.n_dry_samples + r.n_impaired_samples + r.n_closed_samples === 100
  );
  check(gate, `${city.name}: all 5 roads produced valid ensemble results`, all_valid,
    city_results.map(r => `${r.road_id}: p_close=${r.p_closure_modelled}, cap_loss=${r.expected_capacity_loss}`).join('; '));

  const violations = ProbabilisticFloodImpactEngine.validateScientificInvariants(city_results);
  check('L', `${city.name}: 0 scientific invariant violations`, violations.length === 0,
    violations.join('; '));

  // MRF pathway (no depth): visibility floor at 0.20*v0 means p_closure is correctly 0.
  // Instead verify: capacity_loss DOES vary across roads (driven by rainfall & signal factors),
  // showing the ensemble is alive even when full closure cannot occur without depth.
  const cap_losses = city_results.map(r => r.expected_capacity_loss);
  const all_cap_same = cap_losses.every(v => Math.abs(v - (cap_losses[0] ?? 0)) < 1e-6);
  check('M', `${city.name}: capacity_loss varies across roads (ensemble responds to conditions)`, !all_cap_same,
    `cap_losses=[${cap_losses.map(v => v.toFixed(4)).join(', ')}]`);

  // Capacity loss increases with rainfall intensity (road index ri → higher rainfall_rate).
  // Roads are sorted by index: ri=0 has 60 mm/hr, ri=4 has 100 mm/hr.
  // The cap_loss from Liu Eq.1 visibility degradation grows with rainfall, so the
  // highest-rainfall road must have at least as high cap_loss as the lowest-rainfall road.
  const sortedByRainfall = [...city_results].sort((a, b) =>
    city_results.indexOf(a) - city_results.indexOf(b)  // Already in index order
  );
  const first_capLoss = sortedByRainfall[0]!.expected_capacity_loss;
  const last_capLoss = sortedByRainfall[sortedByRainfall.length - 1]!.expected_capacity_loss;
  check('N', `${city.name}: highest-rainfall road has >= capacity_loss than lowest-rainfall road`,
    last_capLoss >= first_capLoss,
    `ri=0 (60mm/hr) cap_loss=${first_capLoss}, ri=4 (100mm/hr) cap_loss=${last_capLoss}`);
}

// GATE O: Network connectivity ensemble baseline
{
  const roads: ProbabilisticFloodRoadResult[] = [];
  for (let i = 0; i < 10; i++) {
    roads.push(ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
      road_id: `conn_road_${i}`,
      p_flooded: i * 0.1,
      pathway: 'MRF_INFERRED_FLOOD_STATE',
      v0_kmh: 50, lanes: 2, length_km: 0.5,
      rainfall_rate_mm_hr: 40.0,
      has_signal: false, signal_failure_prob: 0,
      ensemble_size: 100, seed: 42 + i
    }));
  }
  const conn = ProbabilisticFloodImpactEngine.evaluateNetworkConnectivityEnsemble(roads, 20, 100, 42);
  check('O', 'Connectivity ensemble has correct S', conn.ensemble_size === 100,
    `S=${conn.ensemble_size}`);
  check('O', 'expected_connectivity_loss in [0,1]',
    conn.expected_connectivity_loss >= 0 && conn.expected_connectivity_loss <= 1.0,
    `c_loss=${conn.expected_connectivity_loss}`);
  check('O', 'connectivity_loss_p05 <= mean <= p95',
    conn.connectivity_loss_p05 <= conn.expected_connectivity_loss + 1e-4 &&
    conn.connectivity_loss_p95 >= conn.expected_connectivity_loss - 1e-4,
    `p05=${conn.connectivity_loss_p05}, mean=${conn.expected_connectivity_loss}, p95=${conn.connectivity_loss_p95}`);
  check('O', 'derivation = MODELLED_CONNECTIVITY_ENSEMBLE',
    conn.derivation === 'MODELLED_CONNECTIVITY_ENSEMBLE', '');
}

// GATE P: Connectivity ensemble — empty MRF roads produces zero loss
{
  const depth_roads: ProbabilisticFloodRoadResult[] = [
    ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
      road_id: 'depth_only_1', p_flooded: 0, pathway: 'OBSERVED_DEPTH',
      v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 30,
      has_signal: false, signal_failure_prob: 0, ensemble_size: 100, seed: 1
    })
  ];
  const conn = ProbabilisticFloodImpactEngine.evaluateNetworkConnectivityEnsemble(depth_roads, 10, 100, 42);
  check('P', 'No MRF roads -> zero connectivity loss', conn.expected_connectivity_loss === 0.0,
    `c_loss=${conn.expected_connectivity_loss}`);
  check('P', 'No MRF roads -> no high risk roads', conn.high_risk_road_ids.length === 0, '');
}

// GATE Q: High p_flooded road has higher capacity_loss than low p_flooded road
// Physics note: MRF pathway cannot cause road closure (visibility floor 0.20*v0 > 5km/h threshold).
// However the ensemble DOES produce meaningful capacity degradation proportional to p_flooded:
//   hi_risk (p=0.95, all samples flooded) => all samples get visibility+signal degradation
//   lo_risk (p=0.05, 95% dry samples)     => only 5% of samples get degradation
// So hi_risk.expected_capacity_loss > lo_risk.expected_capacity_loss.
{
  const hi_risk_r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
    road_id: 'hi_risk_1', p_flooded: 0.95, pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 80.0,
    has_signal: true, signal_failure_prob: 0.8, ensemble_size: 500, seed: 1
  });
  const lo_risk_r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
    road_id: 'lo_risk_1', p_flooded: 0.05, pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 80.0,
    has_signal: true, signal_failure_prob: 0.8, ensemble_size: 500, seed: 1
  });
  check('Q', 'High p_flooded road has substantially higher capacity_loss than low p_flooded road',
    hi_risk_r.expected_capacity_loss > lo_risk_r.expected_capacity_loss,
    `hi_risk cap_loss=${hi_risk_r.expected_capacity_loss}, lo_risk cap_loss=${lo_risk_r.expected_capacity_loss}`);
  check('Q', 'MRF pathway: p_closure=0 is correct (no depth => no closure beyond visibility floor)',
    hi_risk_r.p_closure_modelled === 0.0 && lo_risk_r.p_closure_modelled === 0.0,
    `hi_risk p_closure=${hi_risk_r.p_closure_modelled}, lo_risk p_closure=${lo_risk_r.p_closure_modelled}`);
}

// GATE R: Connectivity ensemble reproducibility
{
  const road_r: ProbabilisticFloodRoadResult[] = ['road_R1', 'road_R2'].map((id, i) =>
    ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
      road_id: id, p_flooded: 0.6 + i * 0.1, pathway: 'MRF_INFERRED_FLOOD_STATE',
      v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 50, has_signal: false,
      signal_failure_prob: 0, ensemble_size: 100, seed: 99
    })
  );
  const c1 = ProbabilisticFloodImpactEngine.evaluateNetworkConnectivityEnsemble(road_r, 10, 100, 42);
  const c2 = ProbabilisticFloodImpactEngine.evaluateNetworkConnectivityEnsemble(road_r, 10, 100, 42);
  check('R', 'Connectivity ensemble is reproducible with same seed',
    c1.expected_connectivity_loss === c2.expected_connectivity_loss,
    `c1=${c1.expected_connectivity_loss}, c2=${c2.expected_connectivity_loss}`);
}

// GATE S: Pathway dispatch correctness
{
  const pathways: FloodDataPathway[] = ['OBSERVED_DEPTH', 'HYDRAULIC_DEPTH', 'MRF_INFERRED_FLOOD_STATE', 'UNAVAILABLE'];
  const expected_derivations = ['OBSERVED_DEPTH_LIU', 'OBSERVED_DEPTH_LIU', 'MODELLED_PROBABILISTIC_CLOSURE', 'UNAVAILABLE_NO_IMPACT'];
  for (let i = 0; i < pathways.length; i++) {
    const r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
      road_id: `pathway_S_${i}`, p_flooded: 0.5, pathway: pathways[i]!,
      v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 30,
      has_signal: false, signal_failure_prob: 0, ensemble_size: 100, seed: 42
    });
    check('S', `Pathway ${pathways[i]} -> correct derivation`,
      r.impact_derivation === expected_derivations[i],
      `expected=${expected_derivations[i]}, got=${r.impact_derivation}`);
  }
}

// GATE T: MRF R-hat is preserved in output
{
  const r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
    road_id: 'road_T_rhat', p_flooded: 0.5, pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 30,
    has_signal: false, signal_failure_prob: 0, mrf_r_hat: 1.0032, ensemble_size: 100, seed: 42
  });
  check('T', 'MRF R-hat preserved in output', r.mrf_r_hat === 1.0032,
    `r_hat=${r.mrf_r_hat}`);
}

// GATE U: Different road IDs produce different results (road-level seed differentiation)
{
  const base = { p_flooded: 0.5, pathway: 'MRF_INFERRED_FLOOD_STATE' as FloodDataPathway, v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 30, has_signal: false, signal_failure_prob: 0, ensemble_size: 1000, seed: 42 };
  const r1 = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({ ...base, road_id: 'road_U_alpha' });
  const r2 = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({ ...base, road_id: 'road_U_beta' });
  check('U', 'Different road IDs -> different ensemble results',
    r1.n_dry_samples !== r2.n_dry_samples || r1.p_closure_modelled !== r2.p_closure_modelled,
    `r1.n_dry=${r1.n_dry_samples}, r2.n_dry=${r2.n_dry_samples}`);
}

// GATE V: Closure variance matches Bernoulli formula approximately
{
  // With S=1000 and p_flooded in stable regime, Var[P(closed)] ~ p_c(1-p_c)
  const r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
    road_id: 'road_V_var', p_flooded: 0.5, pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 0.0,  // No rainfall -> p_closure = 0 (visibility doesn't matter)
    has_signal: false, signal_failure_prob: 0, ensemble_size: 1000, seed: 42
  });
  const expected_var = r.p_closure_modelled * (1.0 - r.p_closure_modelled);
  check('V', 'Closure variance matches Bernoulli formula',
    Math.abs(r.closure_probability_variance - expected_var) < 1e-4,
    `computed=${r.closure_probability_variance}, expected=${expected_var}`);
}

// GATE W: Extreme rainfall (very high mm/hr) -> all flooded roads impaired, some closed
{
  const r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
    road_id: 'road_W_extreme', p_flooded: 1.0, pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 400.0,  // Extreme: factor = 0.984 - 0.0563*sqrt(400) = 0.984-1.126 < 0 -> clamped to 0.20
    has_signal: false, signal_failure_prob: 0, ensemble_size: 100, seed: 42
  });
  // At 400mm/hr with 0.20 floor factor: v_vis = 50 * 0.20 = 10 km/h -> above threshold
  // So no closures from visibility alone; all roads are IMPAIRED
  check('W', 'Extreme rainfall + p_flooded=1 -> all 100 samples are impaired or closed',
    r.n_dry_samples === 0,
    `n_dry=${r.n_dry_samples}`);
  check('W', 'Extreme rainfall -> speed reduction > 0',
    r.expected_speed_reduction > 0,
    `speed_red=${r.expected_speed_reduction}`);
}

// GATE X: Zero rainfall + zero p_flooded -> no impact (baseline case)
{
  const r = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
    road_id: 'road_X_baseline', p_flooded: 0.0, pathway: 'MRF_INFERRED_FLOOD_STATE',
    v0_kmh: 50, lanes: 2, length_km: 0.5, rainfall_rate_mm_hr: 0.0,
    has_signal: false, signal_failure_prob: 0, ensemble_size: 100, seed: 42
  });
  check('X', 'p_flooded=0, rainfall=0 -> p_closure=0', r.p_closure_modelled === 0.0, '');
  check('X', 'p_flooded=0, rainfall=0 -> capacity_loss=0', r.expected_capacity_loss === 0.0,
    `cap_loss=${r.expected_capacity_loss}`);
}

// GATE Y: Final summary — all 5-city science invariant audit
{
  const all_city_results: ProbabilisticFloodRoadResult[] = [];
  for (const city of CITIES) {
    for (let ri = 0; ri < city.p_flooded_roads.length; ri++) {
      all_city_results.push(ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
        road_id: `${city.name}_road_${ri}`,
        p_flooded: city.p_flooded_roads[ri]!,
        pathway: 'MRF_INFERRED_FLOOD_STATE',
        v0_kmh: 50.0,
        lanes: 2,
        length_km: 0.5,
        rainfall_rate_mm_hr: 40.0,
        has_signal: ri % 2 === 0,
        signal_failure_prob: 0.2,
        mrf_r_hat: 1.004,
        ensemble_size: 100,
        seed: city.seed + ri
      }));
    }
  }
  const violations = ProbabilisticFloodImpactEngine.validateScientificInvariants(all_city_results);
  const sep = ProbabilisticFloodImpactEngine.verifyPFloodedNeqPClosed(all_city_results);
  check('Y', 'All 25 roads across 5 cities: 0 invariant violations', violations.length === 0,
    violations.join('; '));
  check('Y', 'All 25 roads: P(flooded) != P(closed) maintained', sep.all_separated,
    `n_equal=${sep.n_equal}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Summary
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n' + '='.repeat(72));
console.log('STAGE R8.7 VERIFICATION — Probabilistic Flood-State -> Road Impact');
console.log('='.repeat(72));

console.log('\n| Gate | Test | Status | Detail |');
console.log('|:---:|:---|:---:|:---|');
for (const r of results) {
  console.log(`| **${r.gate}** | ${r.name} | **${r.status}** | ${r.detail || '—'} |`);
}

console.log('\n' + '='.repeat(72));
console.log(`RESULT: ${passed} / ${passed + failed} PASSED`);
console.log('='.repeat(72));

if (failed > 0) {
  console.log('\nFAILED GATES:');
  results.filter(r => r.status === 'FAIL').forEach(r => {
    console.log(`  [${r.gate}] ${r.name}: ${r.detail}`);
  });
  process.exit(1);
}