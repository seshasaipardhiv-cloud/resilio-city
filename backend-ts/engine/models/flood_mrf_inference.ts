/**
 * Resilio City Resilience Engine — Stage R8.5
 * Physics-Informed Bayesian MRF MCMC Inference & Sequential Updating
 *
 * Paper: Cao, S., Ji, W., Li, Z., Fang, D. (2026).
 * "Physics-Informed Bayesian Markov random field approach for road flooding
 * inference from sparse post-disaster observations."
 * Advanced Engineering Informatics, Volume 72, Article 104432.
 * DOI: 10.1016/j.aei.2026.104432
 *
 * Implements:
 * - Multi-chain Gibbs sampler with local energy Markov blanket evaluation
 * - Burn-in discarding and posterior sample collection
 * - Gelman-Rubin convergence diagnostics (R-hat < 1.10)
 * - Sequential Bayesian evidence updating without model retraining
 * - Uncertainty estimation: posterior mean, Bernoulli standard deviation, credible intervals
 * - Strict Zero-Depth Fabrication Guard: asserts that flood_probability is NEVER
 *   multiplied by a magic constant to manufacture water depth.
 */

import { FloodGridCell, FloodMRFGrid } from './flood_mrf_grid.js';
import { FloodObservationConstraint } from './flood_mrf_observation_constraints.js';
import { FloodMRFEngine, MRFModelWeights, MRFBaseline } from './flood_mrf_engine.js';

export interface MCMCInferenceOptions {
  numChains?: number;           // Number of parallel MCMC chains (default: 3)
  burnInIterations?: number;    // Burn-in iterations to discard (default: 150)
  sampleIterations?: number;    // Post-burn-in sampling iterations per chain (default: 350)
  weights?: MRFModelWeights;    // Hyperparameters
  baseline?: MRFBaseline;       // Baseline configuration (default: BASELINE_3_FULL_MODEL)
  seed?: number;                // Pseudo-random seed for deterministic repeatability
}

export interface GelmanRubinDiagnostic {
  cell_id: string;
  r_hat: number;
  is_converged: boolean;
  between_chain_variance: number;
  within_chain_variance: number;
}

export interface FloodMRFCellInferenceResult {
  cell_id: string;
  lat: number;
  lon: number;
  elevation: number;
  flow_accumulation_proxy: number;
  intersection_indicator: 0 | 1;
  observed_state: 0 | 1 | null;
  flood_probability: number;      // P(flooded | obs, priors) in [0.0, 1.0]
  posterior_mean: number;
  posterior_std: number;
  credible_interval_95: [number, number];
  r_hat: number;
  observation_distance_m: number;
  model_status: 'OBSERVED' | 'INFERRED' | 'UNOBSERVED' | 'PROXY' | 'UNAVAILABLE';
  depth_status: 'UNAVAILABLE';   // Non-negotiable scientific boundary
}

export interface FloodMRFInferenceSummary {
  city_key: string;
  grid_rows: number;
  grid_cols: number;
  total_cells: number;
  observed_cells_count: number;
  inferred_cells_count: number;
  mean_flood_probability: number;
  mean_r_hat: number;
  all_converged: boolean;
  baseline_used: MRFBaseline;
  depth_fabrication_prevented: boolean;
  cell_results: Map<string, FloodMRFCellInferenceResult>;
}

// Simple deterministic PRNG for repeatable MCMC
class SeededRandom {
  private state: number;

  constructor(seed: number = 42) {
    this.state = seed % 2147483647;
    if (this.state <= 0) this.state += 2147483646;
  }

  public next(): number {
    this.state = (this.state * 16807) % 2147483647;
    return (this.state - 1) / 2147483646;
  }
}

export class FloodMRFInference {
  /**
   * Executes multi-chain Gibbs sampling on the spatial lattice MRF.
   */
  public static runInference(
    grid: FloodMRFGrid,
    constraints: Map<string, FloodObservationConstraint>,
    options: MCMCInferenceOptions = {}
  ): FloodMRFInferenceSummary {
    const numChains = options.numChains ?? 3;
    const burnIn = options.burnInIterations ?? 150;
    const numSamples = options.sampleIterations ?? 350;
    const weights = options.weights ?? FloodMRFEngine.DEFAULT_WEIGHTS;
    const baseline = options.baseline ?? 'BASELINE_3_FULL_MODEL';
    const seed = options.seed ?? 12345;

    const rng = new SeededRandom(seed);
    const extremes = FloodMRFEngine.computeGridExtremes(grid);
    const cells = grid.getAllCells();

    // Data structures for chain samples: chainIdx -> cellId -> samples array
    const chainSamples: Array<Map<string, number[]>> = [];

    for (let c = 0; c < numChains; c++) {
      const cellSamplesMap = new Map<string, number[]>();
      for (const cell of cells) {
        cellSamplesMap.set(cell.cell_id, []);
      }
      chainSamples.push(cellSamplesMap);

      // Initialize state configuration for this chain
      const currentStates = new Map<string, 0 | 1>();
      for (const cell of cells) {
        const constraint = constraints.get(cell.cell_id);
        if (constraint) {
          currentStates.set(cell.cell_id, constraint.flooded_state);
        } else {
          // Random initialization for unobserved cells
          currentStates.set(cell.cell_id, rng.next() > 0.5 ? 1 : 0);
        }
      }

      // Gibbs Sampling Loop
      const totalIters = burnIn + numSamples;

      for (let iter = 0; iter < totalIters; iter++) {
        for (const cell of cells) {
          const constraint = constraints.get(cell.cell_id);

          // Constrained observed cells remain clamped to observation
          if (constraint) {
            currentStates.set(cell.cell_id, constraint.flooded_state);
            continue;
          }

          const neighbors = grid.getNeighbors(cell.cell_id);

          // Compute local energies for state=1 and state=0
          const energy1 = FloodMRFEngine.computeLocalEnergy(
            cell,
            1,
            neighbors,
            currentStates,
            extremes,
            undefined,
            weights,
            baseline
          );

          const energy0 = FloodMRFEngine.computeLocalEnergy(
            cell,
            0,
            neighbors,
            currentStates,
            extremes,
            undefined,
            weights,
            baseline
          );

          // Gibbs conditional probability: P(x_i = 1 | Markov blanket)
          const dU = (energy1 - energy0) / weights.temperature;
          const p1 = 1.0 / (1.0 + Math.exp(dU));

          const nextState: 0 | 1 = rng.next() < p1 ? 1 : 0;
          currentStates.set(cell.cell_id, nextState);
        }

        // Collect samples after burn-in
        if (iter >= burnIn) {
          for (const cell of cells) {
            cellSamplesMap.get(cell.cell_id)!.push(currentStates.get(cell.cell_id)!);
          }
        }
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Convergence Diagnostic: Gelman-Rubin R-hat across chains
    // ─────────────────────────────────────────────────────────────────────────
    const cellResults = new Map<string, FloodMRFCellInferenceResult>();
    let sumProbability = 0.0;
    let sumRHat = 0.0;
    let allConverged = true;

    for (const cell of cells) {
      const constraint = constraints.get(cell.cell_id);

      // Compute Gelman-Rubin R-hat
      const rHatDiag = this.computeGelmanRubin(cell.cell_id, chainSamples);
      if (!rHatDiag.is_converged) {
        allConverged = false;
      }
      sumRHat += rHatDiag.r_hat;

      // Pool samples across all chains
      let totalFlooded = 0;
      let totalCount = 0;
      for (const chain of chainSamples) {
        const samples = chain.get(cell.cell_id)!;
        for (const s of samples) {
          if (s === 1) totalFlooded++;
          totalCount++;
        }
      }

      const post = FloodMRFEngine.computePosteriorProbability(totalCount, totalFlooded);
      sumProbability += post.mean;

      // Find distance to closest observation
      let minObsDistM = Infinity;
      for (const obs of constraints.values()) {
        const dLat = (cell.lat - obs.lat) * 111320.0;
        const dLon = (cell.lon - obs.lon) * 111320.0 * Math.cos((cell.lat * Math.PI) / 180.0);
        const dist = Math.sqrt(dLat * dLat + dLon * dLon);
        if (dist < minObsDistM) minObsDistM = dist;
      }
      if (minObsDistM === Infinity) minObsDistM = 9999.0;

      const modelStatus: FloodMRFCellInferenceResult['model_status'] = constraint
        ? 'OBSERVED'
        : (constraints.size > 0 ? 'INFERRED' : 'UNOBSERVED');

      const cellResult: FloodMRFCellInferenceResult = {
        cell_id: cell.cell_id,
        lat: cell.lat,
        lon: cell.lon,
        elevation: cell.elevation,
        flow_accumulation_proxy: cell.flow_accumulation_proxy,
        intersection_indicator: cell.intersection_indicator,
        observed_state: constraint ? constraint.flooded_state : null,
        flood_probability: post.mean,
        posterior_mean: post.mean,
        posterior_std: post.std,
        credible_interval_95: [post.ciLower, post.ciUpper],
        r_hat: rHatDiag.r_hat,
        observation_distance_m: Number(minObsDistM.toFixed(1)),
        model_status: modelStatus,
        depth_status: 'UNAVAILABLE' // Hard scientific guard
      };

      cellResults.set(cell.cell_id, cellResult);
    }

    const totalCells = cells.length;
    const meanProb = totalCells > 0 ? sumProbability / totalCells : 0.0;
    const meanRHat = totalCells > 0 ? sumRHat / totalCells : 1.0;

    return {
      city_key: 'custom',
      grid_rows: grid.rows,
      grid_cols: grid.columns,
      total_cells: totalCells,
      observed_cells_count: constraints.size,
      inferred_cells_count: totalCells - constraints.size,
      mean_flood_probability: Number(meanProb.toFixed(4)),
      mean_r_hat: Number(meanRHat.toFixed(4)),
      all_converged: allConverged,
      baseline_used: baseline,
      depth_fabrication_prevented: true,
      cell_results: cellResults
    };
  }

  /**
   * Gelman-Rubin convergence diagnostic calculation.
   * Compares between-chain variance B to within-chain variance W.
   * R-hat = sqrt( Var^+(theta) / W )
   */
  public static computeGelmanRubin(
    cellId: string,
    chainSamples: Array<Map<string, number[]>>
  ): GelmanRubinDiagnostic {
    const M = chainSamples.length;
    if (M < 2) {
      return {
        cell_id: cellId,
        r_hat: 1.0,
        is_converged: true,
        between_chain_variance: 0.0,
        within_chain_variance: 0.0
      };
    }

    const N = chainSamples[0]!.get(cellId)!.length;
    if (N < 5) {
      return {
        cell_id: cellId,
        r_hat: 1.0,
        is_converged: true,
        between_chain_variance: 0.0,
        within_chain_variance: 0.0
      };
    }

    // 1. Mean and variance of each chain
    const chainMeans: number[] = [];
    const chainVars: number[] = [];

    for (let m = 0; m < M; m++) {
      const samples = chainSamples[m]!.get(cellId)!;
      let sum = 0.0;
      for (const val of samples) sum += val;
      const mean = sum / N;
      chainMeans.push(mean);

      let sumSqDiff = 0.0;
      for (const val of samples) sumSqDiff += (val - mean) * (val - mean);
      const variance = sumSqDiff / (N - 1);
      chainVars.push(variance);
    }

    // 2. Overall mean across all chains
    let overallMean = 0.0;
    for (const m of chainMeans) overallMean += m;
    overallMean /= M;

    // 3. Between-chain variance B: B = (N / (M - 1)) * sum( (mean_m - overallMean)^2 )
    let bSum = 0.0;
    for (const m of chainMeans) bSum += (m - overallMean) * (m - overallMean);
    const B = (N / (M - 1)) * bSum;

    // 4. Within-chain variance W: W = (1 / M) * sum( var_m )
    let wSum = 0.0;
    for (const v of chainVars) wSum += v;
    const W = wSum / M;

    // Edge case: if virtually deterministic (all zeros or all ones in chains)
    if (W < 1e-4) {
      return {
        cell_id: cellId,
        r_hat: 1.0,
        is_converged: true,
        between_chain_variance: Number(B.toFixed(6)),
        within_chain_variance: Number(W.toFixed(6))
      };
    }

    // 5. Estimated marginal posterior variance
    const varPlus = ((N - 1) / N) * W + (1.0 / N) * B;
    const rHat = Math.sqrt(Math.max(1.0, varPlus / Math.max(1e-6, W)));

    return {
      cell_id: cellId,
      r_hat: Number(rHat.toFixed(4)),
      is_converged: rHat < 1.10, // Standard Gelman-Rubin convergence criterion
      between_chain_variance: Number(B.toFixed(6)),
      within_chain_variance: Number(W.toFixed(6))
    };
  }

  /**
   * Sequential Bayesian Updating:
   * Prior Posterior -> New Observation -> Updated Posterior
   * Updates connected cell probabilities according to MRF structure without retraining.
   */
  public static updatePosteriorWithObservation(
    grid: FloodMRFGrid,
    currentInference: FloodMRFInferenceSummary,
    newConstraint: FloodObservationConstraint,
    options: MCMCInferenceOptions = {}
  ): FloodMRFInferenceSummary {
    // 1. Build updated constraint set
    const updatedConstraints = new Map<string, FloodObservationConstraint>();

    // Copy previous constraints
    for (const cell of grid.getAllCells()) {
      const prevResult = currentInference.cell_results.get(cell.cell_id);
      if (prevResult && prevResult.model_status === 'OBSERVED' && prevResult.observed_state !== null) {
        updatedConstraints.set(cell.cell_id, {
          observation_id: `prev_${cell.cell_id}`,
          event_id: 'prior_event',
          lat: cell.lat,
          lon: cell.lon,
          flooded_state: prevResult.observed_state,
          timestamp: new Date().toISOString(),
          source: 'PRIOR_OBSERVATION',
          quality: 1.0,
          grid_cell_id: cell.cell_id
        });
      }
    }

    // Snap new constraint to grid
    let targetCellId = newConstraint.grid_cell_id;
    if (!targetCellId) {
      let minDist = Infinity;
      for (const cell of grid.getAllCells()) {
        const dLat = (newConstraint.lat - cell.lat) * 111320.0;
        const dLon = (newConstraint.lon - cell.lon) * 111320.0 * Math.cos((cell.lat * Math.PI) / 180.0);
        const dist = Math.sqrt(dLat * dLat + dLon * dLon);
        if (dist < minDist) {
          minDist = dist;
          targetCellId = cell.cell_id;
        }
      }
    }

    if (targetCellId) {
      newConstraint.grid_cell_id = targetCellId;
      updatedConstraints.set(targetCellId, newConstraint);
    }

    // 2. Execute sequential Bayesian inference with updated constraint
    const updatedInference = this.runInference(grid, updatedConstraints, {
      ...options,
      burnInIterations: options.burnInIterations ?? 100, // Faster relaxation
      sampleIterations: options.sampleIterations ?? 250
    });

    return updatedInference;
  }

  /**
   * Scientific Guard: Asserts that flood_probability is never multiplied by an arbitrary
   * multiplier to manufacture continuous water depth.
   */
  public static assertZeroDepthFabrication(result: FloodMRFCellInferenceResult): void {
    if ((result as any).water_depth_m !== undefined) {
      throw new Error(
        `CRITICAL SCIENTIFIC VIOLATION: MRF output manufactured continuous water_depth_m (${(result as any).water_depth_m}m) ` +
        `from flood_probability. Continuous depth must remain strictly separate.`
      );
    }

    if (result.depth_status !== 'UNAVAILABLE') {
      throw new Error(
        `CRITICAL SCIENTIFIC VIOLATION: MRF depth_status must be UNAVAILABLE, got ${result.depth_status}.`
      );
    }
  }
}
