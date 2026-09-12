/**
 * Universal Road Damage Fusion Engine (Stage 8B)
 *
 * Implements the 2026 Evidence-Conditioned Multi-Source Road Damage Fusion Pipeline:
 * 1. Disaster Physics Likelihood (Earthquake, Flood, Cyclone, Landslide, Wildfire, Heatwave)
 * 2. Post-Disaster Image Segmentation Evidence (ResilioRoadSeg-MobileV4-8B, 8 classes)
 * 3. Pavement Condition & Mechanistic Deterioration Mechanics (IRC:37-2018 / MEPDG)
 *
 * Strict Scientific & Engineering Invariants:
 * - Bayesian discrete state estimation: NONE, MINOR, MODERATE, SEVERE, CRITICAL.
 * - Never claim percentage without physical definition; report discrete state + P_DAMAGE_STATE.
 * - Model detection confidence != physical damage severity.
 * - Correlated-evidence guard prevents double-counting co-located defects.
 * - Clean causal separation decouples pre-existing deterioration from acute disaster damage.
 * - Continuous corridor aggregation maintains REPORT_CORRIDOR_IDS === 3D_HIGHLIGHTED_CORRIDOR_IDS.
 */

import {
  FusedDamageState,
  RoadDamageClass,
  CurrentConditionEvidence,
  ImageDamageEvidence,
  DisasterDamageEvidence,
  PavementEngineeringEvidence,
  DamageStateItem,
  CausalAttribution,
  RoadDamageFusionResult,
  CorridorDamageFusionSummary
} from './road_damage_fusion_types.js';
import { RoadCorridorSummary } from './road_condition_types.js';

export interface RoadDamageFusionInput {
  road_id: string;
  corridor_id?: string;
  road_name?: string;
  road_class?: string;
  baseline_condition: CurrentConditionEvidence;
  disaster_evidence?: DisasterDamageEvidence | undefined;
  image_evidence?: ImageDamageEvidence | undefined;
  engineering_evidence?: PavementEngineeringEvidence | undefined;
}

export class UniversalRoadDamageFusionEngine {
  public static readonly DAMAGE_STATES: FusedDamageState[] = [
    'NONE',
    'MINOR',
    'MODERATE',
    'SEVERE',
    'CRITICAL'
  ];

  /**
   * Main fusion entrypoint for a single road segment.
   * Computes Bayesian posterior distribution across discrete damage states.
   */
  public static fuseRoadDamage(input: RoadDamageFusionInput): RoadDamageFusionResult {
    const states = UniversalRoadDamageFusionEngine.DAMAGE_STATES;

    // 1. Prior Distribution P(S_k) from Baseline Condition
    const prior = this.computeBaselinePrior(input.baseline_condition);

    // 2. Disaster Physics Likelihood L(E_phys | S_k)
    const physicsLikelihood = input.disaster_evidence
      ? this.computeDisasterPhysicsLikelihood(input.disaster_evidence)
      : this.getUniformLikelihood();

    // 3. Post-Disaster Image Segmentation Likelihood L(E_img | S_k)
    const imageLikelihood = input.image_evidence
      ? this.computeImageLikelihood(input.image_evidence)
      : this.getUniformLikelihood();

    // 4. Pavement Engineering Likelihood L(E_eng | S_k)
    const engineeringLikelihood = input.engineering_evidence
      ? this.computeEngineeringLikelihood(input.engineering_evidence)
      : this.getUniformLikelihood();

    // 5. Correlated Evidence Guard
    // If image and engineering/inspection capture the same localized defect at the same location,
    // discount likelihood exponents to avoid double-counting.
    let wImg = 1.0;
    let wEng = 1.0;
    let correlatedDiscountApplied = false;

    if (input.image_evidence && (input.engineering_evidence || input.baseline_condition.pothole_count > 0)) {
      const classes = input.image_evidence.damage_classes || [];
      const hasImageLocalizedDefect = classes.some(c =>
        c === 'POTHOLE' || c === 'CRACK' || c === 'RUTTING' || c === 'SURFACE_BREAK'
      );
      const hasBaselineLocalizedDefect = input.baseline_condition.pothole_count > 0 ||
        input.baseline_condition.cracking === 'MODERATE' || input.baseline_condition.cracking === 'SEVERE' ||
        input.baseline_condition.rutting === 'MODERATE' || input.baseline_condition.rutting === 'SEVERE';

      if (hasImageLocalizedDefect && hasBaselineLocalizedDefect) {
        correlatedDiscountApplied = true;
        // Anti-double-counting exponent weighting: wImg + wEng <= 1.0
        wImg = 0.50;
        wEng = 0.50;
      }
    }

    // 6. Bayesian Posterior Computation
    // Unnormalized posterior = P(S_k) * L(E_phys | S_k) * L(E_img | S_k)^wImg * L(E_eng | S_k)^wEng
    const unnormalizedPosterior: Record<FusedDamageState, number> = {
      NONE: 0,
      MINOR: 0,
      MODERATE: 0,
      SEVERE: 0,
      CRITICAL: 0
    };

    let totalWeight = 0.0;
    for (const s of states) {
      const p = prior[s];
      const lPhys = physicsLikelihood[s];
      const lImg = Math.pow(Math.max(1e-6, imageLikelihood[s]), wImg);
      const lEng = Math.pow(Math.max(1e-6, engineeringLikelihood[s]), wEng);

      const val = p * lPhys * lImg * lEng;
      unnormalizedPosterior[s] = val;
      totalWeight += val;
    }

    // Normalize posterior probabilities
    const posteriorProbs: Record<FusedDamageState, number> = {
      NONE: 0,
      MINOR: 0,
      MODERATE: 0,
      SEVERE: 0,
      CRITICAL: 0
    };

    if (totalWeight <= 0) totalWeight = 1.0;
    for (const s of states) {
      posteriorProbs[s] = Number((unnormalizedPosterior[s] / totalWeight).toFixed(4));
    }

    // Adjust rounding so sum is exactly 1.0
    const currentSum = Object.values(posteriorProbs).reduce((a, b) => a + b, 0);
    const diff = Number((1.0 - currentSum).toFixed(4));
    if (diff !== 0) {
      // Add diff to the highest probability state
      let maxKey: FusedDamageState = 'NONE';
      let maxP = -1;
      for (const s of states) {
        if (posteriorProbs[s] > maxP) {
          maxP = posteriorProbs[s];
          maxKey = s;
        }
      }
      posteriorProbs[maxKey] = Number((posteriorProbs[maxKey] + diff).toFixed(4));
    }

    // 7. Find MAP (Maximum-a-Posteriori) state
    let fusedState: FusedDamageState = 'NONE';
    let maxProb = -1;
    for (const s of states) {
      if (posteriorProbs[s] > maxProb) {
        maxProb = posteriorProbs[s];
        fusedState = s;
      }
    }

    // 8. Normalized Shannon Entropy (Uncertainty)
    // H(S) = -sum(P * ln(P)) / ln(5)
    let rawEntropy = 0.0;
    for (const s of states) {
      const p = posteriorProbs[s];
      if (p > 0.0001) {
        rawEntropy += -1.0 * p * Math.log(p);
      }
    }
    const maxEntropy = Math.log(5); // ln(5) = ~1.6094
    const normalizedUncertainty = Number(Math.min(1.0, Math.max(0.0, rawEntropy / maxEntropy)).toFixed(3));

    // 9. Causal Attribution & Decoupling
    const causalAttribution = this.computeCausalAttribution(
      input.baseline_condition,
      input.disaster_evidence,
      input.image_evidence,
      fusedState,
      maxProb
    );

    // 10. Construct DamageStateItem per state
    const damageStatesMap: Record<FusedDamageState, DamageStateItem> = {
      NONE: this.createDamageStateItem('NONE', posteriorProbs['NONE'], input),
      MINOR: this.createDamageStateItem('MINOR', posteriorProbs['MINOR'], input),
      MODERATE: this.createDamageStateItem('MODERATE', posteriorProbs['MODERATE'], input),
      SEVERE: this.createDamageStateItem('SEVERE', posteriorProbs['SEVERE'], input),
      CRITICAL: this.createDamageStateItem('CRITICAL', posteriorProbs['CRITICAL'], input)
    };

    return {
      road_id: input.road_id,
      corridor_id: input.corridor_id ?? `corridor_${input.road_id}`,
      road_name: input.road_name ?? input.baseline_condition.road_name,
      road_class: input.road_class ?? input.baseline_condition.road_class,
      fused_damage_state: fusedState,
      fused_state_probability: maxProb,
      damage_states: damageStatesMap,
      overall_uncertainty: normalizedUncertainty,
      causal_attribution: causalAttribution,
      baseline_condition: input.baseline_condition,
      disaster_evidence: input.disaster_evidence,
      image_evidence: input.image_evidence,
      engineering_evidence: input.engineering_evidence,
      correlated_evidence_discount_applied: correlatedDiscountApplied,
      fusion_method: 'BAYESIAN_EVIDENCE_FUSION',
      evaluated_at: new Date().toISOString()
    };
  }

  /**
   * Continuous Corridor Damage Fusion Aggregation.
   * Ensures REPORT_CORRIDOR_IDS === 3D_HIGHLIGHTED_CORRIDOR_IDS.
   */
  public static fuseCorridorDamage(
    corridor: RoadCorridorSummary,
    segmentResults: RoadDamageFusionResult[]
  ): CorridorDamageFusionSummary {
    const segmentCount = segmentResults.length;
    let worstState: FusedDamageState = 'NONE';
    let worstSegmentId = corridor.road_ids[0] || '';
    let worstProb = 0.0;
    let sumProb = 0.0;
    let potholeSegmentCount = 0;
    let disasterAffectedCount = 0;

    const stateRank: Record<FusedDamageState, number> = {
      NONE: 0,
      MINOR: 1,
      MODERATE: 2,
      SEVERE: 3,
      CRITICAL: 4
    };

    for (const res of segmentResults) {
      sumProb += res.fused_state_probability;
      if (res.baseline_condition.pothole_count > 0 || (res.image_evidence?.damage_classes.includes('POTHOLE'))) {
        potholeSegmentCount++;
      }
      if (res.disaster_evidence && res.disaster_evidence.failure_probability > 0.15) {
        disasterAffectedCount++;
      }

      const currentRank = stateRank[res.fused_damage_state];
      const worstRank = stateRank[worstState];
      if (currentRank > worstRank || (currentRank === worstRank && res.fused_state_probability > worstProb)) {
        worstState = res.fused_damage_state;
        worstSegmentId = res.road_id;
        worstProb = res.fused_state_probability;
      }
    }

    const avgProb = segmentCount > 0 ? Number((sumProb / segmentCount).toFixed(3)) : 0.0;

    // Corridor repair priority score [0 - 100]
    const severityBase = stateRank[worstState] * 20.0;
    const potholeFactor = Math.min(10.0, potholeSegmentCount * 2.5);
    const disasterFactor = Math.min(10.0, disasterAffectedCount * 2.0);
    const priorityScore = Math.min(100.0, Number((severityBase + potholeFactor + disasterFactor).toFixed(1)));

    return {
      corridor_id: corridor.corridor_id,
      corridor_name: corridor.road_name,
      road_class: corridor.road_class,
      city_id: corridor.city_id,
      segment_count: segmentCount,
      total_length_m: corridor.total_length_m,
      worst_segment_damage_state: worstState,
      worst_segment_id: worstSegmentId,
      worst_segment_probability: worstProb,
      average_state_probability: avgProb,
      pothole_segment_count: potholeSegmentCount,
      disaster_affected_segment_count: disasterAffectedCount,
      constituent_road_ids: [...corridor.road_ids],
      segment_results: segmentResults,
      repair_priority_score: priorityScore
    };
  }

  /**
   * Ablation Study: Evaluates single-source vs dual-source vs full fusion
   * to demonstrate uncertainty reduction and calibrated posterior progression.
   */
  public static evaluateAblation(input: RoadDamageFusionInput): Record<string, RoadDamageFusionResult> {
    // 1. Physics Only
    const physicsOnly = this.fuseRoadDamage({
      ...input,
      image_evidence: undefined,
      engineering_evidence: undefined
    });

    // 2. Image Only
    const imageOnly = this.fuseRoadDamage({
      ...input,
      disaster_evidence: undefined,
      engineering_evidence: undefined
    });

    // 3. Engineering Only
    const engineeringOnly = this.fuseRoadDamage({
      ...input,
      disaster_evidence: undefined,
      image_evidence: undefined
    });

    // 4. Physics + Image
    const physicsImage = this.fuseRoadDamage({
      ...input,
      engineering_evidence: undefined
    });

    // 5. Physics + Engineering
    const physicsEngineering = this.fuseRoadDamage({
      ...input,
      image_evidence: undefined
    });

    // 6. Full Fusion
    const fullFusion = this.fuseRoadDamage(input);

    return {
      PHYSICS_ONLY: physicsOnly,
      IMAGE_ONLY: imageOnly,
      ENGINEERING_ONLY: engineeringOnly,
      PHYSICS_PLUS_IMAGE: physicsImage,
      PHYSICS_PLUS_ENGINEERING: physicsEngineering,
      FULL_FUSION: fullFusion
    };
  }

  // =========================================================================
  // Private Likelihood & Prior Estimators
  // =========================================================================

  private static computeBaselinePrior(base: CurrentConditionEvidence): Record<FusedDamageState, number> {
    switch (base.condition_rating) {
      case 'GOOD':
        return { NONE: 0.45, MINOR: 0.30, MODERATE: 0.15, SEVERE: 0.06, CRITICAL: 0.04 };
      case 'FAIR':
        return { NONE: 0.25, MINOR: 0.35, MODERATE: 0.25, SEVERE: 0.10, CRITICAL: 0.05 };
      case 'POOR':
        return { NONE: 0.08, MINOR: 0.20, MODERATE: 0.40, SEVERE: 0.22, CRITICAL: 0.10 };
      case 'CRITICAL':
        return { NONE: 0.02, MINOR: 0.08, MODERATE: 0.25, SEVERE: 0.35, CRITICAL: 0.30 };
      default:
        // UNKNOWN: uninformative Dirichlet/uniform prior
        return { NONE: 0.20, MINOR: 0.20, MODERATE: 0.20, SEVERE: 0.20, CRITICAL: 0.20 };
    }
  }

  private static computeDisasterPhysicsLikelihood(disaster: DisasterDamageEvidence): Record<FusedDamageState, number> {
    const hazard = disaster.hazard.toLowerCase();
    const pf = Math.max(0.0, Math.min(1.0, disaster.failure_probability));

    if (hazard.includes('earthquake')) {
      if (pf >= 0.80 || disaster.damage_state === 'collapsed') {
        return { NONE: 0.0001, MINOR: 0.002, MODERATE: 0.03, SEVERE: 0.35, CRITICAL: 0.6179 };
      } else if (pf >= 0.50) {
        return { NONE: 0.005, MINOR: 0.04, MODERATE: 0.25, SEVERE: 0.50, CRITICAL: 0.205 };
      } else if (pf >= 0.20) {
        return { NONE: 0.05, MINOR: 0.35, MODERATE: 0.45, SEVERE: 0.12, CRITICAL: 0.03 };
      } else {
        return { NONE: 0.70, MINOR: 0.22, MODERATE: 0.06, SEVERE: 0.015, CRITICAL: 0.005 };
      }
    }

    if (hazard.includes('flood')) {
      const waterDepth = Number(disaster.physical_metrics['water_depth_m'] ?? 0.0);
      const scourRisk = String(disaster.physical_metrics['scour_risk'] ?? 'LOW').toUpperCase();

      if (waterDepth > 1.2 || scourRisk === 'HIGH' || pf >= 0.80) {
        return { NONE: 0.0001, MINOR: 0.003, MODERATE: 0.06, SEVERE: 0.50, CRITICAL: 0.4369 };
      } else if (waterDepth > 0.5 || pf >= 0.45) {
        return { NONE: 0.01, MINOR: 0.10, MODERATE: 0.45, SEVERE: 0.35, CRITICAL: 0.09 };
      } else if (waterDepth > 0.15 || pf >= 0.15) {
        return { NONE: 0.15, MINOR: 0.45, MODERATE: 0.30, SEVERE: 0.08, CRITICAL: 0.02 };
      } else {
        return { NONE: 0.65, MINOR: 0.25, MODERATE: 0.08, SEVERE: 0.015, CRITICAL: 0.005 };
      }
    }

    if (hazard.includes('cyclone')) {
      const windSpeed = Number(disaster.physical_metrics['wind_speed_kmh'] ?? 0.0);
      const surgeM = Number(disaster.physical_metrics['storm_surge_m'] ?? 0.0);

      if (surgeM > 1.5 || windSpeed > 170 || pf >= 0.80) {
        return { NONE: 0.0001, MINOR: 0.004, MODERATE: 0.08, SEVERE: 0.52, CRITICAL: 0.3959 };
      } else if (surgeM > 0.6 || windSpeed > 110 || pf >= 0.45) {
        return { NONE: 0.02, MINOR: 0.15, MODERATE: 0.45, SEVERE: 0.30, CRITICAL: 0.08 };
      } else {
        return { NONE: 0.65, MINOR: 0.25, MODERATE: 0.08, SEVERE: 0.015, CRITICAL: 0.005 };
      }
    }

    if (hazard.includes('landslide')) {
      const fos = Number(disaster.physical_metrics['factor_of_safety'] ?? 1.5);
      const runoutM = Number(disaster.physical_metrics['runout_thickness_m'] ?? 0.0);

      if (fos < 0.85 || runoutM > 1.5 || pf >= 0.80) {
        return { NONE: 0.0001, MINOR: 0.001, MODERATE: 0.03, SEVERE: 0.30, CRITICAL: 0.6689 };
      } else if (fos < 1.1 || runoutM > 0.4 || pf >= 0.45) {
        return { NONE: 0.01, MINOR: 0.08, MODERATE: 0.35, SEVERE: 0.42, CRITICAL: 0.14 };
      } else {
        return { NONE: 0.70, MINOR: 0.22, MODERATE: 0.06, SEVERE: 0.015, CRITICAL: 0.005 };
      }
    }

    if (hazard.includes('wildfire')) {
      const heatFlux = Number(disaster.physical_metrics['radiant_heat_flux_kw_m2'] ?? 0.0);
      if (heatFlux > 35 || pf >= 0.80) {
        return { NONE: 0.0001, MINOR: 0.003, MODERATE: 0.06, SEVERE: 0.52, CRITICAL: 0.4169 };
      } else if (heatFlux > 15 || pf >= 0.45) {
        return { NONE: 0.02, MINOR: 0.15, MODERATE: 0.45, SEVERE: 0.30, CRITICAL: 0.08 };
      } else {
        return { NONE: 0.65, MINOR: 0.25, MODERATE: 0.08, SEVERE: 0.015, CRITICAL: 0.005 };
      }
    }

    if (hazard.includes('heatwave')) {
      const surfaceTemp = Number(disaster.physical_metrics['surface_asphalt_temp_c'] ?? 45.0);
      if (surfaceTemp > 65.0 || pf >= 0.70) {
        return { NONE: 0.01, MINOR: 0.08, MODERATE: 0.52, SEVERE: 0.34, CRITICAL: 0.05 };
      } else if (surfaceTemp > 55.0 || pf >= 0.35) {
        return { NONE: 0.08, MINOR: 0.45, MODERATE: 0.38, SEVERE: 0.08, CRITICAL: 0.01 };
      } else {
        return { NONE: 0.70, MINOR: 0.22, MODERATE: 0.06, SEVERE: 0.015, CRITICAL: 0.005 };
      }
    }

    // Default fallback based on generic Pf
    if (pf >= 0.75) return { NONE: 0.01, MINOR: 0.05, MODERATE: 0.20, SEVERE: 0.45, CRITICAL: 0.29 };
    if (pf >= 0.40) return { NONE: 0.05, MINOR: 0.25, MODERATE: 0.45, SEVERE: 0.20, CRITICAL: 0.05 };
    return { NONE: 0.60, MINOR: 0.30, MODERATE: 0.08, SEVERE: 0.015, CRITICAL: 0.005 };
  }

  private static computeImageLikelihood(img: ImageDamageEvidence): Record<FusedDamageState, number> {
    const classes = img.damage_classes || [];
    const conf = img.detection_confidence ?? (img as any).confidence ?? 0.85;
    const quality = (img.image_quality ?? 0.9) * (img.gps_quality ?? 0.9);

    if (classes.length === 0) {
      return { NONE: 0.75, MINOR: 0.18, MODERATE: 0.05, SEVERE: 0.015, CRITICAL: 0.005 };
    }

    let isSevereWashout = classes.includes('FLOOD_DAMAGE') || classes.includes('EROSION');
    let isHeavyObstruction = classes.includes('DEBRIS');
    let isPavementFailure = classes.includes('POTHOLE') || classes.includes('SURFACE_BREAK') || classes.includes('RUTTING');
    let isCrackOnly = classes.every(c => c === 'CRACK');

    if (isSevereWashout) {
      return { NONE: 0.005, MINOR: 0.03, MODERATE: 0.18, SEVERE: 0.50, CRITICAL: 0.285 };
    }
    if (isHeavyObstruction) {
      return { NONE: 0.01, MINOR: 0.08, MODERATE: 0.48, SEVERE: 0.35, CRITICAL: 0.08 };
    }
    if (isPavementFailure) {
      return { NONE: 0.02, MINOR: 0.18, MODERATE: 0.52, SEVERE: 0.24, CRITICAL: 0.04 };
    }
    if (isCrackOnly) {
      return { NONE: 0.08, MINOR: 0.55, MODERATE: 0.30, SEVERE: 0.06, CRITICAL: 0.01 };
    }

    return { NONE: 0.05, MINOR: 0.35, MODERATE: 0.40, SEVERE: 0.16, CRITICAL: 0.04 };
  }

  private static computeEngineeringLikelihood(eng: PavementEngineeringEvidence): Record<FusedDamageState, number> {
    const fatigue = eng.fatigue_damage ?? 0.0;
    const rutting = eng.rutting_damage_mm ?? 0.0;
    const moisture = eng.moisture_damage;

    if (fatigue > 1.0 || rutting > 25.0 || moisture === 'CRITICAL') {
      return { NONE: 0.0001, MINOR: 0.005, MODERATE: 0.05, SEVERE: 0.55, CRITICAL: 0.3949 };
    }
    if (fatigue > 0.6 || rutting > 12.0 || moisture === 'POOR') {
      return { NONE: 0.03, MINOR: 0.18, MODERATE: 0.50, SEVERE: 0.24, CRITICAL: 0.05 };
    }
    if (fatigue > 0.2 || rutting > 5.0 || moisture === 'FAIR') {
      return { NONE: 0.15, MINOR: 0.45, MODERATE: 0.30, SEVERE: 0.08, CRITICAL: 0.02 };
    }

    return { NONE: 0.65, MINOR: 0.25, MODERATE: 0.08, SEVERE: 0.015, CRITICAL: 0.005 };
  }

  private static computeCausalAttribution(
    base: CurrentConditionEvidence,
    disaster: DisasterDamageEvidence | undefined,
    image: ImageDamageEvidence | undefined,
    fusedState: FusedDamageState,
    maxProb: number
  ): CausalAttribution {
    const baseConditionScores: Record<string, number> = {
      EXCELLENT: 0.05,
      GOOD: 0.15,
      FAIR: 0.35,
      POOR: 0.65,
      VERY_POOR: 0.85,
      UNKNOWN: 0.20
    };

    const baseWear = baseConditionScores[base.condition_rating] ?? 0.20;
    const disasterImpact = disaster ? Math.max(0.0, Math.min(1.0, disaster.failure_probability)) : 0.0;

    let baseContrib = 0.0;
    let disasterContrib = 0.0;

    if (disasterImpact > 0.05) {
      const sumTotal = baseWear + disasterImpact;
      baseContrib = Number((baseWear / sumTotal).toFixed(2));
      disasterContrib = Number((disasterImpact / sumTotal).toFixed(2));
    } else {
      baseContrib = 1.0;
      disasterContrib = 0.0;
    }

    // Direct visual / survey observation fraction
    let observedFraction = 0.0;
    if (image) observedFraction += 0.5;
    if (base.taxonomy === 'OBSERVED') observedFraction += 0.5;
    observedFraction = Math.min(1.0, observedFraction);

    const modelledFraction = Number((1.0 - observedFraction).toFixed(2));

    const failProb = disaster?.failure_probability ?? (disaster as any)?.hazard_intensity_score ?? 0.5;
    const narrative = disaster
      ? `Baseline distress was ${base.condition_rating} (${base.pothole_count} potholes, ${base.cracking} cracking), contributing ${Math.round(baseContrib * 100)}% of distress. Acute ${disaster.hazard} hazard (Pf=${failProb.toFixed(2)}) contributed ${Math.round(disasterContrib * 100)}%, producing fused state [${fusedState}] (P=${maxProb.toFixed(2)}).`
      : `Pavement assessed under non-disaster operational conditions. Baseline distress rating is ${base.condition_rating}, governing 100% of current distress state [${fusedState}] (P=${maxProb.toFixed(2)}).`;

    return {
      existing_condition_contribution: baseContrib,
      disaster_contribution: disasterContrib,
      total_observed_damage: observedFraction,
      modelled_consequence: modelledFraction,
      is_causally_isolated: true,
      narrative
    };
  }

  private static createDamageStateItem(
    state: FusedDamageState,
    prob: number,
    input: RoadDamageFusionInput
  ): DamageStateItem {
    const sources: string[] = ['BASELINE_CONDITION'];
    if (input.disaster_evidence) sources.push(`DISASTER_${input.disaster_evidence.hazard.toUpperCase()}`);
    if (input.image_evidence) sources.push(`IMAGE_SEGMENTATION_${input.image_evidence.source_dataset}`);
    if (input.engineering_evidence) sources.push('IRC37_ENGINEERING_MECHANICS');

    return {
      probability: prob,
      confidence: Number((prob * 0.95 + 0.05).toFixed(2)),
      evidence_sources: sources,
      why_ranked: `Bayesian posterior probability P(${state} | E) = ${(prob * 100).toFixed(1)}% synthesized across ${sources.length} evidence streams.`,
      uncertainty: Number((1.0 - prob).toFixed(2))
    };
  }

  private static getUniformLikelihood(): Record<FusedDamageState, number> {
    return { NONE: 0.20, MINOR: 0.20, MODERATE: 0.20, SEVERE: 0.20, CRITICAL: 0.20 };
  }
}
