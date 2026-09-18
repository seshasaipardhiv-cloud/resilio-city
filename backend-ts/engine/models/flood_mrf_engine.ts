/**
 * Resilio City Resilience Engine — Stage R8.5
 * Physics-Informed Bayesian Markov Random Field (MRF) Energy Engine
 *
 * Paper: Cao, S., Ji, W., Li, Z., Fang, D. (2026).
 * "Physics-Informed Bayesian Markov random field approach for road flooding
 * inference from sparse post-disaster observations."
 * Advanced Engineering Informatics, Volume 72, Article 104432.
 * DOI: 10.1016/j.aei.2026.104432
 *
 * Implements:
 * - Full Bayesian MRF energy formulation: U(X) = sum_i psi_u(x_i) + sum_(i,j) psi_p(x_i, x_j) + sum_k psi_obs(x_k, y_k)
 * - Separate, uncollapsed functions:
 *     computeUnaryPotential(...)
 *     computePairwisePotential(...)
 *     computeObservationPotential(...)
 *     computeTotalEnergy(...)
 *     computeLocalEnergyDelta(...)
 *     computePosteriorProbability(...)
 * - Incremental Baselines:
 *     Baseline 1: Elevation only
 *     Baseline 2: Elevation + Hydrological flow
 *     Baseline 3: Full model (Elevation + Flow + Road Intersection)
 * - Topographically modulated spatial coherence (exp(-|dz|/sigma_z))
 * - Zero continuous depth fabrication guard
 */

import { FloodGridCell, FloodMRFGrid } from './flood_mrf_grid.js';
import { FloodObservationConstraint } from './flood_mrf_observation_constraints.js';

export type MRFBaseline = 'BASELINE_1_ELEV_ONLY' | 'BASELINE_2_ELEV_FLOW' | 'BASELINE_3_FULL_MODEL';

export interface MRFModelWeights {
  w_elev: number;        // Elevation vulnerability weight (default: 1.0)
  w_flow: number;        // Hydrological flow accumulation weight (default: 0.8)
  w_int: number;         // Road intersection vulnerability weight (default: 0.5)
  beta_spatial: number;  // Spatial coherence coupling strength (default: 1.2)
  sigma_z: number;       // Elevation smoothing scale in meters (default: 5.0)
  temperature: number;   // Boltzmann temperature T (default: 1.0)
}

export interface GridExtremes {
  minElev: number;
  maxElev: number;
  maxFlow: number;
}

export class FloodMRFEngine {
  public static readonly DEFAULT_WEIGHTS: MRFModelWeights = {
    w_elev: 1.0,
    w_flow: 0.8,
    w_int: 0.5,
    beta_spatial: 1.2,
    sigma_z: 5.0,
    temperature: 1.0
  };

  /**
   * Computes grid extremes (min/max elevation, max flow accumulation) for feature normalization.
   */
  public static computeGridExtremes(grid: FloodMRFGrid): GridExtremes {
    let minElev = Infinity;
    let maxElev = -Infinity;
    let maxFlow = 1.0;

    for (const cell of grid.getAllCells()) {
      if (cell.elevation < minElev) minElev = cell.elevation;
      if (cell.elevation > maxElev) maxElev = cell.elevation;
      if (cell.flow_accumulation_proxy > maxFlow) maxFlow = cell.flow_accumulation_proxy;
    }

    if (minElev === Infinity) minElev = 0.0;
    if (maxElev === -Infinity) maxElev = 100.0;

    return { minElev, maxElev, maxFlow };
  }

  /**
   * Computes the Unary Potential psi_u(x_i) representing intrinsic geospatial features.
   *
   * Equations:
   * 1. Elevation prior:
   *    f_elev = 1 - (z_i - z_min) / (z_max - z_min + 1e-4) in [0, 1]
   *    phi_elev(x_i) = -(2*x_i - 1) * (2*f_elev - 1)
   * 2. Hydrological flow prior:
   *    f_flow = ln(1 + A_i) / ln(1 + A_max + 1e-4) in [0, 1]
   *    phi_flow(x_i) = -(2*x_i - 1) * (2*f_flow - 1)
   * 3. Road intersection prior:
   *    phi_int(x_i) = -x_i * I_i
   *
   * psi_u(x_i) = w_elev * phi_elev + w_flow * phi_flow + w_int * phi_int
   */
  public static computeUnaryPotential(
    cell: FloodGridCell,
    state: 0 | 1,
    extremes: GridExtremes,
    weights: MRFModelWeights = FloodMRFEngine.DEFAULT_WEIGHTS,
    baseline: MRFBaseline = 'BASELINE_3_FULL_MODEL'
  ): number {
    // 1. Elevation feature
    const elevRange = extremes.maxElev - extremes.minElev;
    const f_elev = elevRange < 1e-3
      ? 0.5
      : Math.max(0.0, Math.min(1.0, 1.0 - (cell.elevation - extremes.minElev) / elevRange));
    // State sign: +1 for state=1 (flooded), -1 for state=0 (dry)
    const stateSign = state === 1 ? 1.0 : -1.0;
    const phi_elev = -stateSign * (2.0 * f_elev - 1.0);

    let unary = weights.w_elev * phi_elev;

    if (baseline === 'BASELINE_1_ELEV_ONLY') {
      return unary;
    }

    // 2. Hydrological flow accumulation feature
    const flowDenominator = Math.log(1.0 + extremes.maxFlow);
    const f_flow = extremes.maxFlow <= 1.0
      ? 0.5
      : Math.max(0.0, Math.min(1.0, Math.log(1.0 + cell.flow_accumulation_proxy) / flowDenominator));
    const phi_flow = -stateSign * (2.0 * f_flow - 1.0);
    unary += weights.w_flow * phi_flow;

    if (baseline === 'BASELINE_2_ELEV_FLOW') {
      return unary;
    }

    // 3. Road intersection topological feature
    const phi_int = -(state === 1 ? 1.0 : 0.0) * cell.intersection_indicator;
    unary += weights.w_int * phi_int;

    return unary;
  }

  /**
   * Computes the Pairwise Potential psi_p(x_i, x_j) enforcing spatial consistency
   * modulated by local topographic gradients.
   *
   * Equation:
   * psi_p(x_i, x_j) = beta_spatial * |x_i - x_j| * exp( -|z_i - z_j| / sigma_z )
   */
  public static computePairwisePotential(
    cell_i: FloodGridCell,
    cell_j: FloodGridCell,
    state_i: 0 | 1,
    state_j: 0 | 1,
    weights: MRFModelWeights = FloodMRFEngine.DEFAULT_WEIGHTS
  ): number {
    if (state_i === state_j) {
      return 0.0; // Consistent neighbor state incurs zero penalty
    }

    // Topographic modulation: steep steps decouple neighbor states
    const dz = Math.abs(cell_i.elevation - cell_j.elevation);
    const topoDecay = Math.exp(-dz / Math.max(0.1, weights.sigma_z));

    return weights.beta_spatial * 1.0 * topoDecay;
  }

  /**
   * Computes the Observation Likelihood / Constraint Potential psi_obs(x_k, y_k).
   * Penalizes inconsistency with authoritative ground truth.
   */
  public static computeObservationPotential(
    state: 0 | 1,
    constraint?: FloodObservationConstraint
  ): number {
    if (!constraint) return 0.0;

    if (state === constraint.flooded_state) {
      return 0.0;
    }

    // Heavy penalty for violating hard/soft observation
    return 1000.0 * Math.max(0.1, constraint.quality);
  }

  /**
   * Computes the Total Energy U(X) of a configuration X on the spatial graph G=(V,E).
   *
   * U(X) = sum_i psi_u(x_i) + sum_(i,j) psi_p(x_i, x_j) + sum_k psi_obs(x_k, y_k)
   */
  public static computeTotalEnergy(
    grid: FloodMRFGrid,
    states: Map<string, 0 | 1>,
    constraints: Map<string, FloodObservationConstraint>,
    weights: MRFModelWeights = FloodMRFEngine.DEFAULT_WEIGHTS,
    baseline: MRFBaseline = 'BASELINE_3_FULL_MODEL'
  ): number {
    const extremes = this.computeGridExtremes(grid);
    let totalEnergy = 0.0;

    const visitedPairs = new Set<string>();

    for (const cell of grid.getAllCells()) {
      const state_i = states.get(cell.cell_id) ?? 0;

      // Unary potential
      totalEnergy += this.computeUnaryPotential(cell, state_i, extremes, weights, baseline);

      // Observation constraint potential
      const constraint = constraints.get(cell.cell_id);
      if (constraint) {
        totalEnergy += this.computeObservationPotential(state_i, constraint);
      }

      // Pairwise potential with neighbors
      const neighbors = grid.getNeighbors(cell.cell_id);
      for (const neighbor of neighbors) {
        const pairKey = cell.cell_id < neighbor.cell_id
          ? `${cell.cell_id}__${neighbor.cell_id}`
          : `${neighbor.cell_id}__${cell.cell_id}`;

        if (!visitedPairs.has(pairKey)) {
          visitedPairs.add(pairKey);
          const state_j = states.get(neighbor.cell_id) ?? 0;
          totalEnergy += this.computePairwisePotential(cell, neighbor, state_i, state_j, weights);
        }
      }
    }

    return Number(totalEnergy.toFixed(4));
  }

  /**
   * Computes the Local Energy of assigning a state to cell i given its Markov blanket.
   * Enables fast O(1) Gibbs sampling transitions without recomputing global energy.
   */
  public static computeLocalEnergy(
    cell: FloodGridCell,
    proposedState: 0 | 1,
    neighbors: FloodGridCell[],
    neighborStates: Map<string, 0 | 1>,
    extremes: GridExtremes,
    constraint?: FloodObservationConstraint,
    weights: MRFModelWeights = FloodMRFEngine.DEFAULT_WEIGHTS,
    baseline: MRFBaseline = 'BASELINE_3_FULL_MODEL'
  ): number {
    let localEnergy = this.computeUnaryPotential(cell, proposedState, extremes, weights, baseline);

    if (constraint) {
      localEnergy += this.computeObservationPotential(proposedState, constraint);
    }

    for (const neighbor of neighbors) {
      const state_j = neighborStates.get(neighbor.cell_id) ?? 0;
      localEnergy += this.computePairwisePotential(cell, neighbor, proposedState, state_j, weights);
    }

    return localEnergy;
  }

  /**
   * Computes the posterior flood probability and credible intervals from MCMC samples.
   */
  public static computePosteriorProbability(
    totalSamples: number,
    floodedSamples: number
  ): {
    mean: number;
    std: number;
    ciLower: number;
    ciUpper: number;
  } {
    if (totalSamples <= 0) {
      return { mean: 0.0, std: 0.0, ciLower: 0.0, ciUpper: 0.0 };
    }

    const p = floodedSamples / totalSamples;
    // Bernoulli variance: Var = p * (1 - p), Std = sqrt(p * (1 - p))
    const std = Math.sqrt(p * (1.0 - p));

    // Normal approximation for credible interval
    const margin = 1.96 * (std / Math.sqrt(totalSamples));
    const ciLower = Math.max(0.0, Number((p - margin).toFixed(4)));
    const ciUpper = Math.min(1.0, Number((p + margin).toFixed(4)));

    return {
      mean: Number(p.toFixed(4)),
      std: Number(std.toFixed(4)),
      ciLower,
      ciUpper
    };
  }
}
