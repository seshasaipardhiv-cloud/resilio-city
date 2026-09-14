/**
 * Resilio City Resilience Platform — Stage R1
 * Calibration Algorithms (Part 4)
 *
 * Mathematically rigorous calibration methods:
 * 1. Platt Scaling (Logistic Calibration) via Newton-Raphson with Platt's smoothing.
 * 2. Isotonic Regression via Pair-Adjacent Violators Algorithm (PAVA) with piecewise linear interpolation.
 * 3. Beta-Binomial Bayesian Updating with exact Beta prior-posterior conjugation.
 */

export interface CalibrationDataPoint {
  score: number; // Raw model prediction in [0, 1]
  label: number; // Binary ground truth 0 or 1
  weight?: number;
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. PLATT SCALING (LOGISTIC CALIBRATION)
// ═════════════════════════════════════════════════════════════════════════════

export interface PlattModel {
  method: 'PLATT_SCALING';
  A: number; // Slope
  B: number; // Intercept
  iterations: number;
  converged: boolean;
  log_likelihood: number;
  n_samples: number;
}

/**
 * Fits Platt Scaling: P(Y=1 | s) = 1 / (1 + exp(-(A*s + B)))
 * Uses Newton-Raphson on log-likelihood with Platt's target smoothing to prevent infinite log-odds.
 */
export function fitPlattScaling(
  data: CalibrationDataPoint[],
  maxIter = 100,
  tol = 1e-6
): PlattModel {
  const n = data.length;
  if (n === 0) {
    return {
      method: 'PLATT_SCALING',
      A: 1.0,
      B: 0.0,
      iterations: 0,
      converged: false,
      log_likelihood: 0,
      n_samples: 0
    };
  }

  // Count positives and negatives
  let nPos = 0;
  let nNeg = 0;
  for (const p of data) {
    if (p.label > 0.5) nPos++;
    else nNeg++;
  }

  // Platt's smoothed target values (Platt 1999)
  const tPos = (nPos + 1.0) / (nPos + 2.0);
  const tNeg = 1.0 / (nNeg + 2.0);

  const targets = data.map(p => (p.label > 0.5 ? tPos : tNeg));

  const computeLoss = (a: number, b: number): number => {
    let loss = 0;
    for (let i = 0; i < n; i++) {
      const s = data[i]!.score;
      const t = targets[i]!;
      const z = Math.max(-40, Math.min(40, a * s + b));
      const p = 1.0 / (1.0 + Math.exp(-z));
      loss += -(t * Math.log(Math.max(1e-15, p)) + (1.0 - t) * Math.log(Math.max(1e-15, 1.0 - p)));
    }
    return loss;
  };

  // Initial parameters: A = 1.0 (positive slope), B = logit(prior)
  let A = 1.0;
  let B = Math.log((nPos + 1.0) / (nNeg + 1.0));

  let converged = false;
  let iter = 0;

  for (iter = 0; iter < maxIter; iter++) {
    const currentLoss = computeLoss(A, B);
    let gradA = 0.0;
    let gradB = 0.0;
    let hessAA = 0.0;
    let hessAB = 0.0;
    let hessBB = 0.0;

    for (let i = 0; i < n; i++) {
      const s = data[i]!.score;
      const t = targets[i]!;
      const z = Math.max(-40, Math.min(40, A * s + B));
      const p = 1.0 / (1.0 + Math.exp(-z));
      const w = Math.max(1e-6, p * (1.0 - p));
      const diff = p - t;

      gradA += diff * s;
      gradB += diff;

      hessAA += w * s * s;
      hessAB += w * s;
      hessBB += w;
    }

    // L2 regularization on Hessian to avoid singularity
    const lambda = 0.1;
    hessAA += lambda;
    hessBB += lambda;

    const det = hessAA * hessBB - hessAB * hessAB;
    if (Math.abs(det) < 1e-12) {
      break;
    }

    // Solve 2x2 system: delta = - H^-1 * grad
    const rawDeltaA = -(hessBB * gradA - hessAB * gradB) / det;
    const rawDeltaB = -(-hessAB * gradA + hessAA * gradB) / det;

    // Backtracking line search
    let stepSize = 1.0;
    let accepted = false;
    let bestA = A;
    let bestB = B;

    while (stepSize >= 1e-4) {
      const candA = Math.max(0.01, Math.min(25.0, A + stepSize * rawDeltaA));
      const candB = Math.max(-25.0, Math.min(25.0, B + stepSize * rawDeltaB));
      const candLoss = computeLoss(candA, candB);

      if (candLoss < currentLoss) {
        bestA = candA;
        bestB = candB;
        accepted = true;
        break;
      }
      stepSize *= 0.5;
    }

    if (!accepted) {
      converged = true;
      break;
    }

    const stepNorm = Math.sqrt((bestA - A) ** 2 + (bestB - B) ** 2);
    A = bestA;
    B = bestB;

    if (stepNorm < tol) {
      converged = true;
      break;
    }
  }

  // Final log likelihood on un-smoothed labels
  let finalLL = 0.0;
  for (let i = 0; i < n; i++) {
    const s = data[i]!.score;
    const y = data[i]!.label > 0.5 ? 1 : 0;
    const z = Math.max(-40, Math.min(40, A * s + B));
    const p = 1.0 / (1.0 + Math.exp(-z));
    finalLL += y === 1 ? Math.log(Math.max(1e-15, p)) : Math.log(Math.max(1e-15, 1.0 - p));
  }

  return {
    method: 'PLATT_SCALING',
    A,
    B,
    iterations: iter + 1,
    converged,
    log_likelihood: finalLL,
    n_samples: n
  };
}

/**
 * Predict calibrated probability using Platt Model.
 */
export function predictPlatt(model: PlattModel, score: number): number {
  const z = model.A * score + model.B;
  const clampedZ = Math.max(-50, Math.min(50, z));
  const p = 1.0 / (1.0 + Math.exp(-clampedZ));
  return Math.max(0.0, Math.min(1.0, p));
}

// ═════════════════════════════════════════════════════════════════════════════
// 2. ISOTONIC REGRESSION (PAVA)
// ═════════════════════════════════════════════════════════════════════════════

export interface IsotonicKnot {
  x: number; // Raw score knot
  y: number; // Monotonic calibrated probability knot
  weight: number;
}

export interface IsotonicModel {
  method: 'ISOTONIC_REGRESSION';
  knots: IsotonicKnot[];
  n_samples: number;
}

/**
 * Fits Isotonic Regression using Pair-Adjacent Violators Algorithm (PAVA).
 */
export function fitIsotonicRegression(data: CalibrationDataPoint[]): IsotonicModel {
  if (data.length === 0) {
    return {
      method: 'ISOTONIC_REGRESSION',
      knots: [{ x: 0, y: 0, weight: 1 }, { x: 1, y: 1, weight: 1 }],
      n_samples: 0
    };
  }

  // Sort by raw score ascending
  const sorted = [...data].sort((a, b) => a.score - b.score);

  interface Block {
    x: number;
    y: number;
    weight: number;
    sumY: number;
  }

  const blocks: Block[] = sorted.map(d => ({
    x: d.score,
    y: d.label,
    weight: d.weight ?? 1.0,
    sumY: d.label * (d.weight ?? 1.0)
  }));

  // PAVA: Merge adjacent violators
  let i = 0;
  while (i < blocks.length - 1) {
    if (blocks[i]!.y > blocks[i + 1]!.y) {
      // Violator detected! Pool blocks[i] and blocks[i + 1]
      const bCurrent = blocks[i]!;
      const bNext = blocks[i + 1]!;
      const totalWeight = bCurrent.weight + bNext.weight;
      const totalSumY = bCurrent.sumY + bNext.sumY;
      const avgY = totalSumY / totalWeight;

      blocks[i] = {
        x: (bCurrent.x * bCurrent.weight + bNext.x * bNext.weight) / totalWeight,
        y: avgY,
        weight: totalWeight,
        sumY: totalSumY
      };
      blocks.splice(i + 1, 1);

      // Check backwards to see if pool violates earlier monotonic condition
      while (i > 0 && blocks[i - 1]!.y > blocks[i]!.y) {
        const bPrev = blocks[i - 1]!;
        const bNow = blocks[i]!;
        const prevWeight = bPrev.weight + bNow.weight;
        const prevSumY = bPrev.sumY + bNow.sumY;
        const prevAvgY = prevSumY / prevWeight;

        blocks[i - 1] = {
          x: (bPrev.x * bPrev.weight + bNow.x * bNow.weight) / prevWeight,
          y: prevAvgY,
          weight: prevWeight,
          sumY: prevSumY
        };
        blocks.splice(i, 1);
        i--;
      }
    } else {
      i++;
    }
  }

  const knots: IsotonicKnot[] = blocks.map(b => ({
    x: Math.max(0, Math.min(1, b.x)),
    y: Math.max(0, Math.min(1, b.y)),
    weight: b.weight
  }));

  return {
    method: 'ISOTONIC_REGRESSION',
    knots,
    n_samples: data.length
  };
}

/**
 * Predict calibrated probability using piecewise linear interpolation on Isotonic knots.
 */
export function predictIsotonic(model: IsotonicModel, score: number): number {
  const { knots } = model;
  if (knots.length === 0) return score;
  const firstKnot = knots[0]!;
  const lastKnot = knots[knots.length - 1]!;
  if (score <= firstKnot.x) return firstKnot.y;
  if (score >= lastKnot.x) return lastKnot.y;

  // Binary search for interval
  let low = 0;
  let high = knots.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const knotMid = knots[mid]!;
    if (knotMid.x <= score) {
      const knotNext = knots[mid + 1];
      if (mid === knots.length - 1 || (knotNext && knotNext.x > score)) {
        const x0 = knotMid.x;
        const x1 = (knotNext ?? knotMid).x;
        const y0 = knotMid.y;
        const y1 = (knotNext ?? knotMid).y;
        if (Math.abs(x1 - x0) < 1e-12) return y0;
        const t = (score - x0) / (x1 - x0);
        return Math.max(0, Math.min(1, y0 + t * (y1 - y0)));
      }
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return firstKnot.y;
}

// ═════════════════════════════════════════════════════════════════════════════
// 3. BAYESIAN BETA-BINOMIAL CONJUGATION
// ═════════════════════════════════════════════════════════════════════════════

export interface BetaBinomialModel {
  method: 'BETA_BINOMIAL';
  prior_alpha: number;
  prior_beta: number;
  posterior_alpha: number;
  posterior_beta: number;
  n_positives: number;
  n_total: number;
  calibrated_mean: number;
  credible_interval_95: [number, number];
}

/**
 * Fits Beta-Binomial conjugate updating for discrete failure / damage occurrences.
 */
export function fitBetaBinomial(
  successCount: number,
  totalCount: number,
  priorAlpha = 1.0,
  priorBeta = 1.0
): BetaBinomialModel {
  const postAlpha = priorAlpha + successCount;
  const postBeta = priorBeta + (totalCount - successCount);
  const mean = postAlpha / (postAlpha + postBeta);

  // Normal approximation to Beta distribution 95% CI
  const variance = (postAlpha * postBeta) / ((postAlpha + postBeta) ** 2 * (postAlpha + postBeta + 1));
  const std = Math.sqrt(variance);
  const lower = Math.max(0, mean - 1.96 * std);
  const upper = Math.min(1, mean + 1.96 * std);

  return {
    method: 'BETA_BINOMIAL',
    prior_alpha: priorAlpha,
    prior_beta: priorBeta,
    posterior_alpha: postAlpha,
    posterior_beta: postBeta,
    n_positives: successCount,
    n_total: totalCount,
    calibrated_mean: mean,
    credible_interval_95: [lower, upper]
  };
}
