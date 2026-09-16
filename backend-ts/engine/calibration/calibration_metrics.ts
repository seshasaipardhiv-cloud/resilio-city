/**
 * Resilio City Resilience Platform — Stage R1
 * Calibration Metrics, Reliability Curves & Baseline Engine (Parts 13, 14, 15)
 *
 * Implements:
 * - Binary & Multiclass Brier Score
 * - Expected Calibration Error (ECE) & Maximum Calibration Error (MCE)
 * - Reliability Diagrams (10 bins)
 * - AUROC & AUCPR
 * - Bootstrap 95% Confidence Intervals (200 cluster/item resamples)
 * - Baseline Comparisons: Constant Prevalence & Raw Prior Score
 * - Brier Skill Score (BSS)
 */

export interface ReliabilityBin {
  bin_index: number;
  lower_bound: number;
  upper_bound: number;
  bin_center: number;
  sample_count: number;
  mean_confidence: number;
  empirical_accuracy: number;
  calibration_gap: number;
}

export const SOFTWARE_WARNING_THRESHOLD = 10;

export interface CalibrationEvaluationReport {
  sample_count: number;
  brier_score: number;
  brier_skill_score_vs_prevalence: number;
  brier_skill_score_vs_raw_prior: number;
  ece: number; // Expected Calibration Error (0..1)
  mce: number; // Maximum Calibration Error (0..1)
  auroc: number | null;
  auroc_interpretability?: 'INTERPRETABLE' | 'NOT_INTERPRETABLE' | undefined;
  single_class_holdout?: boolean | undefined;
  small_holdout_warning?: boolean | undefined;
  small_holdout_message?: string | undefined;
  aucpr: number;
  aucpr_interpretability_note?: string | undefined;
  ci_status?: 'STABLE' | 'CI_UNSTABLE' | undefined;
  reliability_curve: ReliabilityBin[];
  confidence_intervals_95: {
    brier_score: [number, number];
    ece: [number, number];
    auroc: [number | null, number | null];
  };
  baselines: {
    prevalence_rate: number;
    prevalence_brier_score: number;
    raw_prior_brier_score: number;
  };
  metric_interpretability_audit?: {
    auroc: { value: number | null; interpretable: boolean; warning?: string | undefined };
    aucpr: { value: number; interpretable: boolean; warning?: string | undefined };
    brier: { value: number; interpretable: boolean; warning?: string | undefined };
    f1: { value: number | null; interpretable: boolean; warning?: string | undefined };
    precision: { value: number | null; interpretable: boolean; warning?: string | undefined };
    recall: { value: number | null; interpretable: boolean; warning?: string | undefined };
  };
  decision: 'CALIBRATION_IMPROVES_OVER_BASELINES' | 'CALIBRATION_COMPARABLE' | 'CALIBRATION_DEGRADES';
}

/**
 * Computes binary Brier score: 1/N * sum((p - y)^2)
 */
export function computeBrierScore(predictions: number[], labels: number[]): number {
  if (predictions.length === 0 || predictions.length !== labels.length) return 0;
  let sum = 0;
  for (let i = 0; i < predictions.length; i++) {
    const diff = (predictions[i] ?? 0) - (labels[i] ?? 0);
    sum += diff * diff;
  }
  return sum / predictions.length;
}

/**
 * Computes multi-class Brier score: 1/N * sum_i sum_k (p_ik - y_ik)^2
 */
export function computeMulticlassBrierScore(predictions: number[][], labels: number[][]): number {
  if (predictions.length === 0 || predictions.length !== labels.length) return 0;
  let sum = 0;
  for (let i = 0; i < predictions.length; i++) {
    const pVec = predictions[i] ?? [];
    const yVec = labels[i] ?? [];
    for (let k = 0; k < pVec.length; k++) {
      const diff = (pVec[k] ?? 0) - (yVec[k] ?? 0);
      sum += diff * diff;
    }
  }
  return sum / predictions.length;
}

/**
 * Computes 10-bin Reliability Curve, ECE, and MCE.
 */
export function computeReliabilityCurve(
  predictions: number[],
  labels: number[],
  numBins = 10
): { bins: ReliabilityBin[]; ece: number; mce: number } {
  const n = predictions.length;
  if (n === 0) {
    return { bins: [], ece: 0, mce: 0 };
  }

  const binStep = 1.0 / numBins;
  const bins: ReliabilityBin[] = [];
  let weightedEceSum = 0;
  let maxGap = 0;

  for (let b = 0; b < numBins; b++) {
    const lower = b * binStep;
    const upper = (b + 1) * binStep;

    let count = 0;
    let confSum = 0;
    let labelSum = 0;

    for (let i = 0; i < n; i++) {
      const p = predictions[i] ?? 0;
      const inBin = b === numBins - 1 ? p >= lower && p <= upper : p >= lower && p < upper;
      if (inBin) {
        count++;
        confSum += p;
        labelSum += (labels[i] ?? 0);
      }
    }

    const meanConf = count > 0 ? confSum / count : (lower + upper) / 2;
    const empAcc = count > 0 ? labelSum / count : 0;
    const gap = count > 0 ? Math.abs(empAcc - meanConf) : 0;

    if (count > 0) {
      weightedEceSum += (count / n) * gap;
      if (gap > maxGap) {
        maxGap = gap;
      }
    }

    bins.push({
      bin_index: b,
      lower_bound: lower,
      upper_bound: upper,
      bin_center: (lower + upper) / 2,
      sample_count: count,
      mean_confidence: meanConf,
      empirical_accuracy: empAcc,
      calibration_gap: gap
    });
  }

  return {
    bins,
    ece: weightedEceSum,
    mce: maxGap
  };
}

/**
 * Computes Area Under Receiver Operating Characteristic (AUROC).
 * Returns null if the dataset is single-class (all positive or all negative).
 */
export function computeAUROC(predictions: number[], labels: number[]): number | null {
  if (predictions.length === 0) return null;

  const pairs = predictions.map((p, i) => ({ p, y: (labels[i] ?? 0) > 0.5 ? 1 : 0 }));
  const posCount = pairs.filter(d => d.y === 1).length;
  const negCount = pairs.length - posCount;

  if (posCount === 0 || negCount === 0) {
    return null; // Mathematically undefined when one class is absent
  }

  pairs.sort((a, b) => b.p - a.p);

  let truePositives = 0;
  let falsePositives = 0;
  let prevFpr = 0;
  let prevTpr = 0;
  let auroc = 0;

  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i]!;
    if (pair.y === 1) truePositives++;
    else falsePositives++;

    const tpr = truePositives / posCount;
    const fpr = falsePositives / negCount;

    auroc += (fpr - prevFpr) * (tpr + prevTpr) / 2;
    prevFpr = fpr;
    prevTpr = tpr;
  }

  return Math.max(0, Math.min(1, auroc));
}

/**
 * Computes Area Under Precision-Recall Curve (AUCPR).
 */
export function computeAUCPR(predictions: number[], labels: number[]): number {
  if (predictions.length === 0) return 0;

  const pairs = predictions.map((p, i) => ({ p, y: (labels[i] ?? 0) > 0.5 ? 1 : 0 }));
  const posCount = pairs.filter(d => d.y === 1).length;
  if (posCount === 0) return 0;

  pairs.sort((a, b) => b.p - a.p);

  let truePositives = 0;
  let falsePositives = 0;
  let prevRecall = 0;
  let aucpr = 0;

  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i]!;
    if (pair.y === 1) truePositives++;
    else falsePositives++;

    const recall = truePositives / posCount;
    const precision = truePositives / (truePositives + falsePositives);

    aucpr += (recall - prevRecall) * precision;
    prevRecall = recall;
  }

  return Math.max(0, Math.min(1, aucpr));
}

/**
 * Full Evaluation Suite comparing Calibrated Model against Baselines with Bootstrap 95% CIs.
 */
export function evaluateCalibration(
  calibratedProbs: number[],
  rawPriorScores: number[],
  labels: number[],
  options: { bootstrapIterations?: number; seed?: number } = {}
): CalibrationEvaluationReport {
  const n = calibratedProbs.length;
  const brierScore = computeBrierScore(calibratedProbs, labels);
  const rawPriorBrier = computeBrierScore(rawPriorScores, labels);

  const posCount = labels.filter(y => y > 0.5).length;
  const negCount = n - posCount;
  const singleClassHoldout = (posCount === 0 || negCount === 0);

  const prevalence = n > 0 ? posCount / n : 0;
  const prevalencePredictions = new Array(n).fill(prevalence);
  const prevBrier = computeBrierScore(prevalencePredictions, labels);

  const bssVsPrev = prevBrier > 0 ? 1.0 - brierScore / prevBrier : 0;
  const bssVsRaw = rawPriorBrier > 0 ? 1.0 - brierScore / rawPriorBrier : 0;

  const { bins, ece, mce } = computeReliabilityCurve(calibratedProbs, labels, 10);
  const auroc = singleClassHoldout ? null : computeAUROC(calibratedProbs, labels);
  const aucpr = computeAUCPR(calibratedProbs, labels);

  const B = options.bootstrapIterations ?? 200;
  const brierSamples: number[] = [];
  const eceSamples: number[] = [];
  const aurocSamples: (number | null)[] = [];

  let s = options.seed ?? 42;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };

  for (let b = 0; b < B; b++) {
    const resampCal: number[] = [];
    const resampLabels: number[] = [];
    for (let i = 0; i < n; i++) {
      const idx = Math.floor(rnd() * n);
      resampCal.push(calibratedProbs[idx] ?? 0);
      resampLabels.push(labels[idx] ?? 0);
    }
    brierSamples.push(computeBrierScore(resampCal, resampLabels));
    const rCurve = computeReliabilityCurve(resampCal, resampLabels, 5);
    eceSamples.push(rCurve.ece);
    aurocSamples.push(computeAUROC(resampCal, resampLabels));
  }

  const getPercentile = (arr: number[], q: number): number => {
    const sorted = [...arr].sort((a, b) => a - b);
    if (sorted.length === 0) return 0;
    const pos = (sorted.length - 1) * q;
    const base = Math.floor(pos);
    const rest = pos - base;
    const valBase = sorted[base] ?? 0;
    const valNext = sorted[base + 1];
    if (valNext !== undefined) {
      return valBase + rest * (valNext - valBase);
    }
    return valBase;
  };

  const validAurocs = aurocSamples.filter((v): v is number => v !== null);
  const brierLow = getPercentile(brierSamples, 0.025);
  const brierHigh = getPercentile(brierSamples, 0.975);
  const isSmallHoldout = n < SOFTWARE_WARNING_THRESHOLD;
  const ciStatus: 'STABLE' | 'CI_UNSTABLE' = (isSmallHoldout || (brierHigh - brierLow) > 0.35) ? 'CI_UNSTABLE' : 'STABLE';

  // Compute binary classification metrics at threshold 0.5
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (let i = 0; i < n; i++) {
    const yTrue = (labels[i] ?? 0) > 0.5 ? 1 : 0;
    const yPred = (calibratedProbs[i] ?? 0) >= 0.5 ? 1 : 0;
    if (yTrue === 1 && yPred === 1) tp++;
    else if (yTrue === 0 && yPred === 1) fp++;
    else if (yTrue === 0 && yPred === 0) tn++;
    else if (yTrue === 1 && yPred === 0) fn++;
  }
  const precVal = (tp + fp) > 0 ? tp / (tp + fp) : (singleClassHoldout ? null : 0);
  const recVal = (tp + fn) > 0 ? tp / (tp + fn) : (singleClassHoldout ? null : 0);
  const f1Val = (precVal !== null && recVal !== null && (precVal + recVal) > 0) ? (2 * precVal * recVal) / (precVal + recVal) : (singleClassHoldout ? null : 0);

  const interpretabilityAudit = {
    auroc: {
      value: auroc,
      interpretable: !singleClassHoldout,
      warning: singleClassHoldout ? 'Single-class holdout: AUROC mathematically undefined (null).' : undefined
    },
    aucpr: {
      value: aucpr,
      interpretable: !singleClassHoldout,
      warning: singleClassHoldout ? 'Single-class holdout: AUCPR baseline equals prevalence (1.0), not informative for class discrimination.' : undefined
    },
    brier: {
      value: brierScore,
      interpretable: true,
      warning: singleClassHoldout ? 'Holdout is single-class; compare against constant prevalence baseline rather than 50/50 prior.' : undefined
    },
    f1: {
      value: f1Val,
      interpretable: !singleClassHoldout,
      warning: singleClassHoldout ? 'Single-class holdout: F1 score cannot measure trade-off with negative class.' : undefined
    },
    precision: {
      value: precVal,
      interpretable: !singleClassHoldout,
      warning: singleClassHoldout ? 'Single-class holdout: False positives undefined when negative class absent.' : undefined
    },
    recall: {
      value: recVal,
      interpretable: !singleClassHoldout,
      warning: singleClassHoldout ? 'Single-class holdout: Negative class absent.' : undefined
    }
  };

  let decision: 'CALIBRATION_IMPROVES_OVER_BASELINES' | 'CALIBRATION_COMPARABLE' | 'CALIBRATION_DEGRADES' = 'CALIBRATION_COMPARABLE';
  if (brierScore < rawPriorBrier && brierScore < prevBrier) {
    decision = 'CALIBRATION_IMPROVES_OVER_BASELINES';
  } else if (brierScore > rawPriorBrier * 1.1) {
    decision = 'CALIBRATION_DEGRADES';
  }

  return {
    sample_count: n,
    brier_score: brierScore,
    brier_skill_score_vs_prevalence: bssVsPrev,
    brier_skill_score_vs_raw_prior: bssVsRaw,
    ece,
    mce,
    auroc,
    auroc_interpretability: singleClassHoldout ? 'NOT_INTERPRETABLE' : 'INTERPRETABLE',
    single_class_holdout: singleClassHoldout,
    small_holdout_warning: isSmallHoldout,
    small_holdout_message: isSmallHoldout ? `SMALL_HOLDOUT_WARNING: Sample size N=${n} < ${SOFTWARE_WARNING_THRESHOLD} (Software warning threshold); holdout metrics have high variance.` : undefined,
    aucpr,
    aucpr_interpretability_note: singleClassHoldout ? 'Single-class positive holdout detected; AUCPR is not informative for discrimination between classes.' : undefined,
    ci_status: ciStatus,
    reliability_curve: bins,
    confidence_intervals_95: {
      brier_score: [brierLow, brierHigh],
      ece: [getPercentile(eceSamples, 0.025), getPercentile(eceSamples, 0.975)],
      auroc: validAurocs.length > 0 ? [getPercentile(validAurocs, 0.025), getPercentile(validAurocs, 0.975)] : [null, null]
    },
    baselines: {
      prevalence_rate: prevalence,
      prevalence_brier_score: prevBrier,
      raw_prior_brier_score: rawPriorBrier
    },
    metric_interpretability_audit: interpretabilityAudit,
    decision
  };
}
