/**
 * Resilio City Resilience Engine - Stage R8.7
 * Probabilistic Flood-State -> Road Impact Integration Engine
 *
 * Scientific Basis:
 * Cao et al. (2026) - Advanced Engineering Informatics 72, 104432.
 * Liu et al. (2026) - Int. J. Disaster Risk Reduction 134, 106024.
 * Wu et al. (2026) - Reliability Engineering & System Safety 274, 112459.
 *
 * SCIENTIFIC PROBLEM (R8.7 Gap):
 *   MRF Output:          P(flooded) in [0.0, 1.0]  (Cao et al. 2026)
 *   Liu Transport Input: continuous water_depth_m   (Liu et al. 2026)
 *
 * FORBIDDEN:
 *   water_depth_m <- P(flooded) * constant   <- fabricates depth from probability
 *   P_closed <- P(flooded) directly           <- conflates flood state with closure
 *
 * ALLOWED (R8.7):
 *   Draw S=100 samples: x_i ~ Bernoulli(P(flooded))
 *   x_i = 0: ROAD_OPEN    -> v_eff = v0, nominal capacity
 *   x_i = 1: ROAD_IMPAIRED -> apply Liu Eq.1 (visibility) + Eq.3 (signal), NOT Eq.2 (depth)
 *   P(closed) = fraction where v_eff <= closure_threshold (from rainfall/signal only)
 *
 * DATA SOURCE VOCABULARY:
 *   OBSERVED_DEPTH                  - gauged/satellite depth in meters
 *   HYDRAULIC_DEPTH                 - HEC-RAS/HEC-HMS model output
 *   MRF_INFERRED_FLOOD_STATE        - P(flooded) from Cao et al. (2026) MRF
 *   MODELLED_PROBABILISTIC_CLOSURE  - P(closed) from Bernoulli ensemble
 *   MODELLED_TRANSPORT_ENSEMBLE     - S-sample ensemble of Liu transport metrics
 *   MODELLED_CONNECTIVITY_ENSEMBLE  - S-sample ensemble of Wu connectivity loss
 */

import { Liu2026FloodTransportEngine } from './liu_2026_flood_transport_engine.js';

export type FloodDataPathway =
  | 'OBSERVED_DEPTH'
  | 'HYDRAULIC_DEPTH'
  | 'MRF_INFERRED_FLOOD_STATE'
  | 'UNAVAILABLE';

export type ProbabilisticRoadState =
  | 'ROAD_OPEN'
  | 'ROAD_IMPAIRED'
  | 'ROAD_CLOSED';

export interface ProbabilisticFloodInput {
  road_id: string;
  p_flooded: number;
  pathway: FloodDataPathway;
  v0_kmh: number;
  lanes: number;
  length_km: number;
  rainfall_rate_mm_hr: number;
  has_signal: boolean;
  signal_failure_prob: number;
  mrf_r_hat?: number | undefined;
  ensemble_size?: number | undefined;
  seed?: number | undefined;
}

export interface ProbabilisticFloodRoadResult {
  road_id: string;
  pathway: FloodDataPathway;
  p_closure_modelled: number;
  expected_capacity_loss: number;
  expected_speed_reduction: number;
  closure_probability_variance: number;
  capacity_loss_p05: number;
  capacity_loss_p95: number;
  n_dry_samples: number;
  n_impaired_samples: number;
  n_closed_samples: number;
  ensemble_size: number;
  dominant_state: ProbabilisticRoadState;
  expected_v_eff_kmh: number;
  expected_capacity_vph: number;
  input_p_flooded: number;
  mrf_r_hat: number | undefined;
  impact_derivation: 'MODELLED_PROBABILISTIC_CLOSURE' | 'OBSERVED_DEPTH_LIU' | 'UNAVAILABLE_NO_IMPACT';
  data_source_labels: string[];
}

export interface ProbabilisticConnectivityResult {
  ensemble_size: number;
  expected_connectivity_loss: number;
  connectivity_loss_std: number;
  connectivity_loss_p05: number;
  connectivity_loss_p95: number;
  expected_impassable_count: number;
  p_any_impassable: number;
  high_risk_road_ids: string[];
  derivation: 'MODELLED_CONNECTIVITY_ENSEMBLE';
}

function makeMulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 15), z | 1) >>> 0;
    z ^= (z + Math.imul(z ^ (z >>> 7), z | 61)) >>> 0;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

function hashRoadId(id: string): number {
  let h = 5381;
  for (let i = 0; i < id.length; i++) {
    h = ((h << 5) + h + id.charCodeAt(i)) >>> 0;
  }
  return h;
}

export class ProbabilisticFloodImpactEngine {
  public static readonly CLOSURE_SPEED_THRESHOLD_KMH = 5.0;
  public static readonly DEFAULT_ENSEMBLE_SIZE = 100;

  public static evaluateRoadProbabilisticImpact(
    input: ProbabilisticFloodInput
  ): ProbabilisticFloodRoadResult {
    if (input.pathway === 'OBSERVED_DEPTH' || input.pathway === 'HYDRAULIC_DEPTH') {
      return ProbabilisticFloodImpactEngine._buildDepthPathwayResult(input);
    }
    if (input.pathway === 'UNAVAILABLE') {
      return ProbabilisticFloodImpactEngine._buildUnavailableResult(input);
    }
    return ProbabilisticFloodImpactEngine._runBernoulliEnsemble(input);
  }

  private static _runBernoulliEnsemble(
    input: ProbabilisticFloodInput
  ): ProbabilisticFloodRoadResult {
    const S = Math.max(10, input.ensemble_size ?? ProbabilisticFloodImpactEngine.DEFAULT_ENSEMBLE_SIZE);
    const baseSeed = (input.seed ?? 42) ^ hashRoadId(input.road_id);
    const rng = makeMulberry32(baseSeed >>> 0);
    const v0 = Math.max(5.0, input.v0_kmh);
    const lanes = Math.max(1, input.lanes);
    const p_flooded = Math.max(0.0, Math.min(1.0, input.p_flooded));
    const p_signal_fail = Math.max(0.0, Math.min(1.0, input.signal_failure_prob));
    const rainfall_rate = Math.max(0.0, input.rainfall_rate_mm_hr);
    const nominalCap = Liu2026FloodTransportEngine.computeTimeVaryingCapacity(
      v0, v0, 18.0, 28.0, lanes
    );
    let n_dry = 0;
    let n_impaired = 0;
    let n_closed = 0;
    let sum_capacity_loss = 0.0;
    let sum_speed_reduction = 0.0;
    let sum_v_eff = 0.0;
    let sum_capacity_vph = 0.0;
    const capacity_losses: number[] = [];

    for (let s = 0; s < S; s++) {
      const x_i = rng() < p_flooded ? 1 : 0;
      let v_eff_s: number;
      let cap_s: number;

      if (x_i === 0) {
        const v_vis_s = Liu2026FloodTransportEngine.computeRainfallVisibilitySpeed(v0, rainfall_rate);
        v_eff_s = v_vis_s;
        cap_s = Liu2026FloodTransportEngine.computeTimeVaryingCapacity(v0, v_eff_s, 18.0, 28.0, lanes);
        n_dry++;
      } else {
        const v_vis_s = Liu2026FloodTransportEngine.computeRainfallVisibilitySpeed(v0, rainfall_rate);
        const sig_failed_s = (input.has_signal && rng() < p_signal_fail);
        const v_sig_s = Liu2026FloodTransportEngine.computeSignalSpeed(v0, sig_failed_s);
        v_eff_s = Liu2026FloodTransportEngine.computeCombinedOperatingSpeed(v_vis_s, v0, v_sig_s);
        cap_s = Liu2026FloodTransportEngine.computeTimeVaryingCapacity(v0, v_eff_s, 18.0, 28.0, lanes);
        const is_closed_s = v_eff_s <= ProbabilisticFloodImpactEngine.CLOSURE_SPEED_THRESHOLD_KMH;
        if (is_closed_s) {
          n_closed++;
          cap_s = 0.0;
          v_eff_s = 0.0;
        } else {
          n_impaired++;
        }
      }

      const cap_loss_s = nominalCap > 0 ? Math.max(0.0, Math.min(1.0, 1.0 - cap_s / nominalCap)) : 0.0;
      const speed_red_s = Math.max(0.0, Math.min(1.0, 1.0 - v_eff_s / v0));
      sum_capacity_loss += cap_loss_s;
      sum_speed_reduction += speed_red_s;
      sum_v_eff += v_eff_s;
      sum_capacity_vph += cap_s;
      capacity_losses.push(cap_loss_s);
    }

    const p_closure = n_closed / S;
    const expected_cap_loss = sum_capacity_loss / S;
    const expected_speed_red = sum_speed_reduction / S;
    const expected_v_eff = sum_v_eff / S;
    const expected_cap_vph = sum_capacity_vph / S;
    const closure_var = p_closure * (1.0 - p_closure);
    const sorted_losses = [...capacity_losses].sort((a, b) => a - b);
    const p05_idx = Math.floor(0.05 * S);
    const p95_idx = Math.min(S - 1, Math.floor(0.95 * S));
    const p05 = sorted_losses[p05_idx] ?? 0.0;
    const p95 = sorted_losses[p95_idx] ?? 0.0;

    let dominant: ProbabilisticRoadState = 'ROAD_OPEN';
    if (n_closed >= n_dry && n_closed >= n_impaired) {
      dominant = 'ROAD_CLOSED';
    } else if (n_impaired > n_dry) {
      dominant = 'ROAD_IMPAIRED';
    }

    return {
      road_id: input.road_id,
      pathway: 'MRF_INFERRED_FLOOD_STATE',
      p_closure_modelled: Number(p_closure.toFixed(4)),
      expected_capacity_loss: Number(expected_cap_loss.toFixed(4)),
      expected_speed_reduction: Number(expected_speed_red.toFixed(4)),
      closure_probability_variance: Number(closure_var.toFixed(6)),
      capacity_loss_p05: Number(p05.toFixed(4)),
      capacity_loss_p95: Number(p95.toFixed(4)),
      n_dry_samples: n_dry,
      n_impaired_samples: n_impaired,
      n_closed_samples: n_closed,
      ensemble_size: S,
      dominant_state: dominant,
      expected_v_eff_kmh: Number(expected_v_eff.toFixed(2)),
      expected_capacity_vph: Number(expected_cap_vph.toFixed(1)),
      input_p_flooded: Number(p_flooded.toFixed(4)),
      mrf_r_hat: input.mrf_r_hat,
      impact_derivation: 'MODELLED_PROBABILISTIC_CLOSURE',
      data_source_labels: [
        'MRF_INFERRED_FLOOD_STATE',
        'MODELLED_PROBABILISTIC_CLOSURE',
        'MODELLED_TRANSPORT_ENSEMBLE'
      ]
    };
  }

  private static _buildDepthPathwayResult(input: ProbabilisticFloodInput): ProbabilisticFloodRoadResult {
    return {
      road_id: input.road_id,
      pathway: input.pathway,
      p_closure_modelled: 0.0,
      expected_capacity_loss: 0.0,
      expected_speed_reduction: 0.0,
      closure_probability_variance: 0.0,
      capacity_loss_p05: 0.0,
      capacity_loss_p95: 0.0,
      n_dry_samples: 0,
      n_impaired_samples: 0,
      n_closed_samples: 0,
      ensemble_size: 0,
      dominant_state: 'ROAD_OPEN',
      expected_v_eff_kmh: input.v0_kmh,
      expected_capacity_vph: Liu2026FloodTransportEngine.computeTimeVaryingCapacity(
        input.v0_kmh, input.v0_kmh, 18.0, 28.0, input.lanes
      ),
      input_p_flooded: input.p_flooded,
      mrf_r_hat: input.mrf_r_hat,
      impact_derivation: 'OBSERVED_DEPTH_LIU',
      data_source_labels: [input.pathway]
    };
  }

  private static _buildUnavailableResult(input: ProbabilisticFloodInput): ProbabilisticFloodRoadResult {
    return {
      road_id: input.road_id,
      pathway: 'UNAVAILABLE',
      p_closure_modelled: 0.0,
      expected_capacity_loss: 0.0,
      expected_speed_reduction: 0.0,
      closure_probability_variance: 0.0,
      capacity_loss_p05: 0.0,
      capacity_loss_p95: 0.0,
      n_dry_samples: 0,
      n_impaired_samples: 0,
      n_closed_samples: 0,
      ensemble_size: 0,
      dominant_state: 'ROAD_OPEN',
      expected_v_eff_kmh: input.v0_kmh,
      expected_capacity_vph: Liu2026FloodTransportEngine.computeTimeVaryingCapacity(
        input.v0_kmh, input.v0_kmh, 18.0, 28.0, input.lanes
      ),
      input_p_flooded: 0.0,
      mrf_r_hat: undefined,
      impact_derivation: 'UNAVAILABLE_NO_IMPACT',
      data_source_labels: ['UNAVAILABLE']
    };
  }

  public static evaluateNetworkConnectivityEnsemble(
    roads: ProbabilisticFloodRoadResult[],
    totalNetworkEdges: number,
    ensembleSize: number = ProbabilisticFloodImpactEngine.DEFAULT_ENSEMBLE_SIZE,
    seed: number = 42
  ): ProbabilisticConnectivityResult {
    const S = Math.max(10, ensembleSize);
    const mrf_roads = roads.filter(r => r.pathway === 'MRF_INFERRED_FLOOD_STATE');
    const N_mrf = mrf_roads.length;

    if (N_mrf === 0) {
      return {
        ensemble_size: S,
        expected_connectivity_loss: 0.0,
        connectivity_loss_std: 0.0,
        connectivity_loss_p05: 0.0,
        connectivity_loss_p95: 0.0,
        expected_impassable_count: 0.0,
        p_any_impassable: 0.0,
        high_risk_road_ids: [],
        derivation: 'MODELLED_CONNECTIVITY_ENSEMBLE'
      };
    }

    const road_close_counts = new Array<number>(N_mrf).fill(0);
    const connectivity_losses: number[] = [];
    const impassable_counts: number[] = [];
    let any_impassable_realizations = 0;

    for (let s = 0; s < S; s++) {
      let n_closed_this_realization = 0;
      for (let r = 0; r < N_mrf; r++) {
        const road = mrf_roads[r]!;
        const r_rng = makeMulberry32(((seed ^ hashRoadId(road.road_id)) + s * 1000003) >>> 0);
        const draw = r_rng();
        const is_closed = draw < road.p_closure_modelled;
        if (is_closed) {
          n_closed_this_realization++;
          road_close_counts[r]!++;
        }
      }
      const c_loss = totalNetworkEdges > 0
        ? Math.min(1.0, n_closed_this_realization / totalNetworkEdges)
        : 0.0;
      connectivity_losses.push(c_loss);
      impassable_counts.push(n_closed_this_realization);
      if (n_closed_this_realization > 0) any_impassable_realizations++;
    }

    const mean_c_loss = connectivity_losses.reduce((a, b) => a + b, 0) / S;
    const mean_impassable = impassable_counts.reduce((a, b) => a + b, 0) / S;
    const p_any = any_impassable_realizations / S;
    const variance_c = connectivity_losses.reduce((acc, v) => acc + (v - mean_c_loss) ** 2, 0) / S;
    const std_c = Math.sqrt(variance_c);
    const sorted_c = [...connectivity_losses].sort((a, b) => a - b);
    const p05_c = sorted_c[Math.floor(0.05 * S)] ?? 0.0;
    const p95_c = sorted_c[Math.min(S - 1, Math.floor(0.95 * S))] ?? 0.0;
    const high_risk = mrf_roads
      .filter((_, idx) => (road_close_counts[idx]! / S) >= 0.50)
      .map(r => r.road_id);

    return {
      ensemble_size: S,
      expected_connectivity_loss: Number(mean_c_loss.toFixed(6)),
      connectivity_loss_std: Number(std_c.toFixed(6)),
      connectivity_loss_p05: Number(p05_c.toFixed(6)),
      connectivity_loss_p95: Number(p95_c.toFixed(6)),
      expected_impassable_count: Number(mean_impassable.toFixed(2)),
      p_any_impassable: Number(p_any.toFixed(4)),
      high_risk_road_ids: high_risk,
      derivation: 'MODELLED_CONNECTIVITY_ENSEMBLE'
    };
  }

  public static validateScientificInvariants(
    results: ProbabilisticFloodRoadResult[]
  ): string[] {
    const violations: string[] = [];
    for (const r of results) {
      if (r.pathway === 'MRF_INFERRED_FLOOD_STATE' && r.impact_derivation !== 'MODELLED_PROBABILISTIC_CLOSURE') {
        violations.push(`Road ${r.road_id}: MRF pathway must produce MODELLED_PROBABILISTIC_CLOSURE, got ${r.impact_derivation}`);
      }
      if ((r.pathway === 'OBSERVED_DEPTH' || r.pathway === 'HYDRAULIC_DEPTH') && r.impact_derivation === 'MODELLED_PROBABILISTIC_CLOSURE') {
        violations.push(`Road ${r.road_id}: Depth pathway must NOT produce MODELLED_PROBABILISTIC_CLOSURE`);
      }
      if (r.p_closure_modelled < 0.0 || r.p_closure_modelled > 1.0) {
        violations.push(`Road ${r.road_id}: p_closure_modelled = ${r.p_closure_modelled} out of [0,1]`);
      }
      if (r.expected_capacity_loss < 0.0 || r.expected_capacity_loss > 1.0) {
        violations.push(`Road ${r.road_id}: expected_capacity_loss = ${r.expected_capacity_loss} out of [0,1]`);
      }
      if (r.pathway === 'MRF_INFERRED_FLOOD_STATE') {
        if (!r.data_source_labels.includes('MRF_INFERRED_FLOOD_STATE')) {
          violations.push(`Road ${r.road_id}: data_source_labels missing MRF_INFERRED_FLOOD_STATE`);
        }
        if (!r.data_source_labels.includes('MODELLED_PROBABILISTIC_CLOSURE')) {
          violations.push(`Road ${r.road_id}: data_source_labels missing MODELLED_PROBABILISTIC_CLOSURE`);
        }
      }
      if (r.pathway === 'MRF_INFERRED_FLOOD_STATE' && r.ensemble_size > 0) {
        const total = r.n_dry_samples + r.n_impaired_samples + r.n_closed_samples;
        if (total !== r.ensemble_size) {
          violations.push(`Road ${r.road_id}: sample counts sum to ${total}, expected ${r.ensemble_size}`);
        }
      }
      // Invariant 7: p05 <= p95 (percentile monotonicity).
      // Note: p05 <= mean <= p95 does NOT hold for bimodal distributions
      // (dry cluster at low cap_loss + impaired cluster at higher cap_loss),
      // which is physically expected when p_flooded is low (mostly dry samples).
      if (r.pathway === 'MRF_INFERRED_FLOOD_STATE' && r.ensemble_size > 0) {
        if (r.capacity_loss_p05 > r.capacity_loss_p95 + 1e-6) {
          violations.push(`Road ${r.road_id}: p05 (${r.capacity_loss_p05}) > p95 (${r.capacity_loss_p95}) - percentile inversion`);
        }
      }
    }
    return violations;
  }

  public static verifyPFloodedNeqPClosed(results: ProbabilisticFloodRoadResult[]): {
    all_separated: boolean;
    n_equal: number;
    examples: Array<{ road_id: string; p_flooded: number; p_closure: number }>;
  } {
    const mrf_results = results.filter(r => r.pathway === 'MRF_INFERRED_FLOOD_STATE');
    const equal_pairs = mrf_results.filter(r =>
      Math.abs(r.input_p_flooded - r.p_closure_modelled) < 1e-4
    );
    return {
      all_separated: equal_pairs.length === 0,
      n_equal: equal_pairs.length,
      examples: equal_pairs.slice(0, 3).map(r => ({
        road_id: r.road_id,
        p_flooded: r.input_p_flooded,
        p_closure: r.p_closure_modelled
      }))
    };
  }
}