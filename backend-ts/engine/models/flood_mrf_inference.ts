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
  numChains?: number | undefined;           // Number of parallel MCMC chains (default: 3)
  burnInIterations?: number | undefined;    // Burn-in iterations to discard (default: 150)
  sampleIterations?: number | undefined;    // Post-burn-in sampling iterations per chain (default: 350)
  weights?: MRFModelWeights | undefined;    // Hyperparameters
  baseline?: MRFBaseline | undefined;       // Baseline configuration (default: BASELINE_3_FULL_MODEL)
  seed?: number | undefined;                // Pseudo-random seed for deterministic repeatability
  posterior_version_id?: string | undefined;// Stage R8.9 posterior version ID
  previous_version_id?: string | undefined; // Stage R8.9 parent posterior version ID
  triggering_observation_id?: string | undefined; // Stage R8.9 triggering observation
  city_key?: string | undefined;            // City identifier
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

export interface MCMCParameterEstimate {
  parameter: 'w_elev' | 'w_flow' | 'w_int' | 'beta_spatial';
  prior_distribution: string;
  prior_mean: number;
  posterior_mean: number;
  posterior_variance: number;
  samples: number[];
  credible_interval_95: [number, number];
}

export interface MCMCParameterEstimationResult {
  chain_length: number;
  burn_in: number;
  acceptance_rate: number;
  estimates: Record<'w_elev' | 'w_flow' | 'w_int' | 'beta_spatial', MCMCParameterEstimate>;
  posterior_weights: MRFModelWeights;
  status: 'ESTIMATED_BY_MCMC' | 'INSUFFICIENT_OBSERVATIONS_PRIOR_PRESERVED';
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
  // Stage R8.9 Sequential Posterior Versioning & Lineage
  posterior_version_id?: string | undefined;
  previous_version_id?: string | undefined;
  version_timestamp?: string | undefined;
  triggering_observation_id?: string | undefined;
  active_constraints_map?: Map<string, FloodObservationConstraint> | undefined;
  update_status?: 'PUBLISHED' | 'NON_CONVERGED' | 'INITIAL' | undefined;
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
      city_key: options.city_key ?? 'custom',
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
      cell_results: cellResults,
      posterior_version_id: options.posterior_version_id ?? 'post_v0',
      previous_version_id: options.previous_version_id,
      version_timestamp: new Date().toISOString(),
      triggering_observation_id: options.triggering_observation_id,
      active_constraints_map: constraints,
      update_status: allConverged ? 'PUBLISHED' : 'NON_CONVERGED'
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

    // Copy previous constraints from currentInference.active_constraints_map if present, else synthesize from cell results
    if (currentInference.active_constraints_map) {
      for (const [cid, c] of currentInference.active_constraints_map.entries()) {
        updatedConstraints.set(cid, { ...c });
      }
    } else {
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

    const prevVer = currentInference.posterior_version_id || 'post_v0';
    const newVer = options.posterior_version_id || `post_${Date.now()}`;

    // 2. Execute sequential Bayesian inference with updated constraint
    const updatedInference = this.runInference(grid, updatedConstraints, {
      ...options,
      burnInIterations: options.burnInIterations ?? 100, // Faster relaxation
      sampleIterations: options.sampleIterations ?? 250,
      posterior_version_id: newVer,
      previous_version_id: prevVer,
      triggering_observation_id: newConstraint.observation_id,
      city_key: currentInference.city_key
    });

    return updatedInference;
  }

  /**
   * Estimates MRF model parameters via Markov Chain Monte Carlo (MCMC) using
   * pseudo-likelihood on observed lattice sites.
   *
   * Paper Section 3.1: Model parameter inference.
   * Resilio audits: Transparently demonstrates prior, proposal, posterior,
   * burn-in, acceptance tracking, and posterior estimates.
   */
  public static estimateMRFParametersMCMC(
    grid: FloodMRFGrid,
    constraints: Map<string, FloodObservationConstraint>,
    options: {
      numIterations?: number;
      burnIn?: number;
      proposalStd?: number;
      seed?: number;
    } = {}
  ): MCMCParameterEstimationResult {
    const numIterations = options.numIterations ?? 400;
    const burnIn = options.burnIn ?? 100;
    const proposalStd = options.proposalStd ?? 0.08;

    let rngState = options.seed ?? 42;
    const nextRandom = (): number => {
      rngState = (rngState * 1664525 + 1013904223) % 4294967296;
      return rngState / 4294967296;
    };
    const nextGaussian = (): number => {
      const u1 = Math.max(1e-7, nextRandom());
      const u2 = nextRandom();
      return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    };

    // Define priors: Normal priors truncated to physical positive support
    const priors = {
      w_elev: { mean: 1.0, std: 0.5, min: 0.1, max: 5.0, desc: 'Normal(1.0, 0.5^2) [0.1, 5.0]' },
      w_flow: { mean: 0.8, std: 0.5, min: 0.1, max: 5.0, desc: 'Normal(0.8, 0.5^2) [0.1, 5.0]' },
      w_int: { mean: 0.5, std: 0.5, min: 0.1, max: 5.0, desc: 'Normal(0.5, 0.5^2) [0.1, 5.0]' },
      beta_spatial: { mean: 1.2, std: 0.4, min: 0.2, max: 4.0, desc: 'Normal(1.2, 0.4^2) [0.2, 4.0]' }
    };

    const computeLogPrior = (w: MRFModelWeights): number => {
      if (w.w_elev < priors.w_elev.min || w.w_elev > priors.w_elev.max) return -Infinity;
      if (w.w_flow < priors.w_flow.min || w.w_flow > priors.w_flow.max) return -Infinity;
      if (w.w_int < priors.w_int.min || w.w_int > priors.w_int.max) return -Infinity;
      if (w.beta_spatial < priors.beta_spatial.min || w.beta_spatial > priors.beta_spatial.max) return -Infinity;

      const lpElev = -0.5 * Math.pow((w.w_elev - priors.w_elev.mean) / priors.w_elev.std, 2);
      const lpFlow = -0.5 * Math.pow((w.w_flow - priors.w_flow.mean) / priors.w_flow.std, 2);
      const lpInt = -0.5 * Math.pow((w.w_int - priors.w_int.mean) / priors.w_int.std, 2);
      const lpBeta = -0.5 * Math.pow((w.beta_spatial - priors.beta_spatial.mean) / priors.beta_spatial.std, 2);

      return lpElev + lpFlow + lpInt + lpBeta;
    };

    // If zero observations exist, preserve prior distribution
    if (constraints.size === 0) {
      return {
        chain_length: numIterations,
        burn_in: burnIn,
        acceptance_rate: 1.0,
        status: 'INSUFFICIENT_OBSERVATIONS_PRIOR_PRESERVED',
        posterior_weights: { ...FloodMRFEngine.DEFAULT_WEIGHTS },
        estimates: {
          w_elev: {
            parameter: 'w_elev',
            prior_distribution: priors.w_elev.desc,
            prior_mean: priors.w_elev.mean,
            posterior_mean: priors.w_elev.mean,
            posterior_variance: Math.pow(priors.w_elev.std, 2),
            samples: [priors.w_elev.mean],
            credible_interval_95: [0.2, 2.0]
          },
          w_flow: {
            parameter: 'w_flow',
            prior_distribution: priors.w_flow.desc,
            prior_mean: priors.w_flow.mean,
            posterior_mean: priors.w_flow.mean,
            posterior_variance: Math.pow(priors.w_flow.std, 2),
            samples: [priors.w_flow.mean],
            credible_interval_95: [0.1, 1.8]
          },
          w_int: {
            parameter: 'w_int',
            prior_distribution: priors.w_int.desc,
            prior_mean: priors.w_int.mean,
            posterior_mean: priors.w_int.mean,
            posterior_variance: Math.pow(priors.w_int.std, 2),
            samples: [priors.w_int.mean],
            credible_interval_95: [0.05, 1.5]
          },
          beta_spatial: {
            parameter: 'beta_spatial',
            prior_distribution: priors.beta_spatial.desc,
            prior_mean: priors.beta_spatial.mean,
            posterior_mean: priors.beta_spatial.mean,
            posterior_variance: Math.pow(priors.beta_spatial.std, 2),
            samples: [priors.beta_spatial.mean],
            credible_interval_95: [0.4, 2.0]
          }
        }
      };
    }

    // Build current state map initialized to observed values
    const currentState = new Map<string, 0 | 1>();
    for (const cell of grid.getAllCells()) {
      const c = constraints.get(cell.cell_id);
      currentState.set(cell.cell_id, c ? c.flooded_state : 0);
    }
    const extremes = FloodMRFEngine.computeGridExtremes(grid);

    // Compute log pseudo-likelihood given weights: sum_{k in Obs} ln P(y_k | neighbors, weights)
    const computeLogPseudoLikelihood = (w: MRFModelWeights): number => {
      let logPL = 0.0;
      for (const [cellId, constraint] of constraints.entries()) {
        const cell = grid.getCell(cellId);
        if (!cell) continue;

        const neighbors = grid.getNeighbors(cell.cell_id);
        const e1 = FloodMRFEngine.computeLocalEnergy(
          cell,
          1,
          neighbors,
          currentState,
          extremes,
          constraint,
          w,
          'BASELINE_3_FULL_MODEL'
        );
        const e0 = FloodMRFEngine.computeLocalEnergy(
          cell,
          0,
          neighbors,
          currentState,
          extremes,
          constraint,
          w,
          'BASELINE_3_FULL_MODEL'
        );

        // Local conditional probability: P(x_k = y_k | neighbors) = 1 / (1 + exp(E_actual - E_other))
        const actualState = constraint.flooded_state;
        const deltaE = actualState === 1 ? e1 - e0 : e0 - e1;
        const pObs = 1.0 / (1.0 + Math.exp(deltaE));
        logPL += Math.log(Math.max(1e-10, pObs));
      }
      return logPL;
    };

    // Current chain parameters
    let currentWeights: MRFModelWeights = { ...FloodMRFEngine.DEFAULT_WEIGHTS };
    let currentLogPosterior = computeLogPrior(currentWeights) + computeLogPseudoLikelihood(currentWeights);

    const samplesElev: number[] = [];
    const samplesFlow: number[] = [];
    const samplesInt: number[] = [];
    const samplesBeta: number[] = [];
    let accepted = 0;

    for (let iter = 0; iter < numIterations; iter++) {
      // Propose new parameter vector via Gaussian random walk
      const candWeights: MRFModelWeights = {
        ...currentWeights,
        w_elev: currentWeights.w_elev + nextGaussian() * proposalStd,
        w_flow: currentWeights.w_flow + nextGaussian() * proposalStd,
        w_int: currentWeights.w_int + nextGaussian() * proposalStd,
        beta_spatial: currentWeights.beta_spatial + nextGaussian() * proposalStd
      };

      const candLogPrior = computeLogPrior(candWeights);
      if (candLogPrior !== -Infinity) {
        const candLogPL = computeLogPseudoLikelihood(candWeights);
        const candLogPosterior = candLogPrior + candLogPL;
        const logAlpha = candLogPosterior - currentLogPosterior;

        if (logAlpha >= 0 || Math.log(nextRandom()) < logAlpha) {
          currentWeights = candWeights;
          currentLogPosterior = candLogPosterior;
          accepted++;
        }
      }

      if (iter >= burnIn) {
        samplesElev.push(currentWeights.w_elev);
        samplesFlow.push(currentWeights.w_flow);
        samplesInt.push(currentWeights.w_int);
        samplesBeta.push(currentWeights.beta_spatial);
      }
    }

    const computeStats = (samples: number[]) => {
      const n = samples.length;
      if (n === 0) return { mean: 0, variance: 0, ci: [0, 0] as [number, number] };
      const mean = samples.reduce((a, b) => a + b, 0) / n;
      const variance = samples.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / Math.max(1, n - 1);
      const sorted = [...samples].sort((a, b) => a - b);
      const ciLow = sorted[Math.floor(n * 0.025)] ?? sorted[0]!;
      const ciHigh = sorted[Math.floor(n * 0.975)] ?? sorted[n - 1]!;
      return { mean: Number(mean.toFixed(4)), variance: Number(variance.toFixed(5)), ci: [Number(ciLow.toFixed(4)), Number(ciHigh.toFixed(4))] as [number, number] };
    };

    const statsElev = computeStats(samplesElev);
    const statsFlow = computeStats(samplesFlow);
    const statsInt = computeStats(samplesInt);
    const statsBeta = computeStats(samplesBeta);

    return {
      chain_length: numIterations,
      burn_in: burnIn,
      acceptance_rate: Number((accepted / numIterations).toFixed(3)),
      status: 'ESTIMATED_BY_MCMC',
      posterior_weights: {
        w_elev: statsElev.mean,
        w_flow: statsFlow.mean,
        w_int: statsInt.mean,
        beta_spatial: statsBeta.mean,
        sigma_z: FloodMRFEngine.DEFAULT_WEIGHTS.sigma_z,
        temperature: 1.0
      },


      estimates: {
        w_elev: {
          parameter: 'w_elev',
          prior_distribution: priors.w_elev.desc,
          prior_mean: priors.w_elev.mean,
          posterior_mean: statsElev.mean,
          posterior_variance: statsElev.variance,
          samples: samplesElev,
          credible_interval_95: statsElev.ci
        },
        w_flow: {
          parameter: 'w_flow',
          prior_distribution: priors.w_flow.desc,
          prior_mean: priors.w_flow.mean,
          posterior_mean: statsFlow.mean,
          posterior_variance: statsFlow.variance,
          samples: samplesFlow,
          credible_interval_95: statsFlow.ci
        },
        w_int: {
          parameter: 'w_int',
          prior_distribution: priors.w_int.desc,
          prior_mean: priors.w_int.mean,
          posterior_mean: statsInt.mean,
          posterior_variance: statsInt.variance,
          samples: samplesInt,
          credible_interval_95: statsInt.ci
        },
        beta_spatial: {
          parameter: 'beta_spatial',
          prior_distribution: priors.beta_spatial.desc,
          prior_mean: priors.beta_spatial.mean,
          posterior_mean: statsBeta.mean,
          posterior_variance: statsBeta.variance,
          samples: samplesBeta,
          credible_interval_95: statsBeta.ci
        }
      }
    };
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

