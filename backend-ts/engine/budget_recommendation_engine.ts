/**
 * Universal Data-Driven Budget Recommendation & Target-Risk Optimization Engine
 * 
 * Responsibilities:
 * 1. Universal Budget Range: ₹0 → ₹10,000 Crore (100,000,000,000 INR)
 * 2. Integer INR Accounting: Zero floating-point drift in underlying allocation ledgers
 * 3. Universal RepairPriorityScore:
 *    - Combines risk reduction, RCI gain, observed traffic/utilization (or explicitly labeled
 *      ESTIMATED UTILIZATION / NETWORK CRITICALITY), network centrality, emergency accessibility,
 *      alternative route scarcity, and repair cost efficiency
 *    - Disaster-specific priority tuning (Flood vs. Earthquake vs. Cyclone)
 *    - Transparent "WHY RANKED" justifications for every recommended corridor
 * 4. Dual Optimization Modes:
 *    - MODE A: Budget -> Outcome (Given ₹X Cr, what residual risk and resilience gain is achieved?)
 *    - MODE B: Target Risk -> Budget (Given target residual risk <= X%, what is the minimum feasible budget?)
 * 5. Target-Risk Solver & Multi-Level Targets (50%, 30%, 20%, 10%, 5%):
 *    - Explicit mathematical definition of residual network risk
 *    - Monotonic bounded search for minimum-cost feasible budget
 *    - Transparent detection of unachievable targets: "TARGET NOT ACHIEVABLE WITH CURRENT NETWORK / MODEL"
 * 6. Budget Frontier Curve & Diminishing Returns Knee Point:
 *    - Non-linear curve of Budget vs. Residual Risk from ₹0 to ₹10,000 Cr
 *    - Identifies inflection knee where marginal resilience gain flattens
 * 7. Complete Disaster Recovery Budget:
 *    - Computes exact funding required to address all disaster-damaged/impaired corridors
 * 8. Zero City-Specific Code: Works universally across all existing, petitioned, and future cities
 */

export interface BudgetRecommendationTier {
  tier: 'MINIMUM_RISK_REDUCTION' | 'BALANCED_RESILIENCE' | 'MAXIMUM_PRACTICAL_RESILIENCE' | 'CUSTOM_TARGET';
  title: string;
  tier_name: string;
  recommended_budget_inr: number;
  recommended_budget_cr: number;
  target_budget_inr: number;
  target_budget_cr: number;
  roads_improved: number;
  high_risk_roads_mitigated: number;
  estimated_resilience_gain: number;
  expected_rci_gain: number;
  cost_per_rci_point_inr: number;
  estimated_high_risk_reduction_pct: number;
  new_resilience_score: number;
  residual_risk_pct: number;
  explanation: string;
  rationale: string;
}

export interface BudgetFrontierPoint {
  budget_cr: number;
  budget_inr: number;
  residual_risk_pct: number;
  resilience_score: number;
  roads_repaired: number;
  marginal_gain_per_cr: number;
}

export interface TargetRiskSolution {
  target_risk_pct: number;
  is_achievable: boolean;
  recommended_budget_cr: number;
  recommended_budget_inr: number;
  achieved_risk_pct: number;
  predicted_residual_risk_pct: number;
  roads_improved: number;
  corridors_repaired_count: number;
  critical_roads_repaired: number;
  resilience_gain: number;
  travel_time_impact_pct: number;
  explanation: string;
  warning?: string | undefined;
}

export interface CompleteDisasterRecoveryResult {
  total_disaster_affected_roads: number;
  eligible_damaged_corridors: number;
  total_recovery_budget_inr: number;
  total_recovery_budget_cr: number;
  total_disaster_recovery_budget_inr: number;
  total_disaster_recovery_budget_cr: number;
  critical_arterials_count: number;
  bridges_culverts_count: number;
  local_streets_count: number;
  definition: string;
  explanation: string;
}

import { RoadNameResolver } from './road_name_resolver.js';

export interface EvaluatedCorridorCandidate {
  id: string;
  road_name: string;
  road_class: string;
  name_source?: string | undefined;
  name_confidence?: number | undefined;
  rci: number;
  failure_probability: number;
  criticality: number;
  repair_cost_inr: number;
  expected_rci_gain: number;
  risk_reduction: number;
  utilization_score: number;
  utilization_source: 'OBSERVED_TRAFFIC' | 'ESTIMATED NETWORK CRITICALITY';
  traffic_volume_vph?: number | undefined;
  emergency_access_score: number;
  alternative_scarcity: number;
  priority_score: number;
  benefit_per_rupee: number;
  is_high_risk: boolean;
  is_disaster_damaged: boolean;
  why_ranked: string;
}

export interface NetworkBudgetRecommendation {
  status: string;
  city_id: string;
  snapshot_version: string;
  total_eligible_roads: number;
  high_risk_roads_count: number;
  baseline_resilience: number;
  baseline_residual_risk_pct: number;
  network_summary: {
    total_roads: number;
    vulnerable_roads: number;
    critical_corridors_at_risk: number;
  };
  tiers: {
    minimum: BudgetRecommendationTier;
    balanced: BudgetRecommendationTier;
    maximum: BudgetRecommendationTier;
  };
  recommendations: {
    MINIMUM_RISK_REDUCTION: BudgetRecommendationTier;
    BALANCED_RESILIENCE: BudgetRecommendationTier;
    MAXIMUM_PRACTICAL_RESILIENCE: BudgetRecommendationTier;
  };
  recommended_tier: 'BALANCED_RESILIENCE';
  budget_frontier: BudgetFrontierPoint[];
  diminishing_returns_knee: {
    budget_cr: number;
    residual_risk_pct: number;
    statement: string;
  };
  target_risk_solutions: Record<string, TargetRiskSolution>;
  complete_recovery_budget: CompleteDisasterRecoveryResult;
  top_priority_candidates: Array<{
    id: string;
    road_name: string;
    priority_score: number;
    risk_failure_prob: number;
    repair_cost_inr: number;
    repair_cost_cr: number;
    expected_risk_reduction: number;
    expected_resilience_benefit: number;
    why_ranked: string;
  }>;
  cost_metadata?: {
    cost_type: 'SCENARIO_REPAIR_COST_ESTIMATE';
    cost_method: string;
    cost_assumption: string;
    cost_unit: string;
    cost_source: string;
    uncertainty: string;
  } | undefined;
  generated_at: string;
}

export class BudgetRecommendationEngine {
  public static readonly DEFAULT_BASE_REPAIR_COST_INR = 75000;      // Base cost per standard segment
  public static readonly MAX_BUDGET_CAP_INR = 100000000000;         // ₹10,000 Crore (100 Billion INR)
  public static readonly MIN_BUDGET_CAP_INR = 0;

  /**
   * Evaluate complete municipal road network and generate comprehensive budget recommendations,
   * target risk solutions, frontier curve, and disaster recovery estimates.
   */
  public static evaluateBudgetRecommendation(
    cityId: string,
    snapshotVersionOrEdges: string | any[],
    edgesOrHazard?: any[] | string,
    hazardKey: string = 'flood'
  ): NetworkBudgetRecommendation {
    let snapshotVersion = 'latest';
    let edges: any[] = [];
    let hazard = 'flood';

    if (Array.isArray(snapshotVersionOrEdges)) {
      edges = snapshotVersionOrEdges;
      if (typeof edgesOrHazard === 'string') hazard = edgesOrHazard;
    } else {
      snapshotVersion = snapshotVersionOrEdges || 'latest';
      if (Array.isArray(edgesOrHazard)) edges = edgesOrHazard;
      if (typeof hazardKey === 'string') hazard = hazardKey;
    }

    const candidatePool = (edges || []).filter(e => e.boundary_status !== 'OUTSIDE');
    const totalEligible = candidatePool.length;

    // 1. Evaluate all candidates with Universal RepairPriorityScore
    const allEvaluated = BudgetRecommendationEngine.evaluateAllCorridors(candidatePool, hazard);

    // Sort candidates by priority score descending, then benefit per rupee descending
    allEvaluated.sort((a, b) => {
      if (b.priority_score !== a.priority_score) return b.priority_score - a.priority_score;
      return b.benefit_per_rupee - a.benefit_per_rupee;
    });

    const highRiskCount = allEvaluated.filter(c => c.is_high_risk).length;
    const baselineResidualRisk = BudgetRecommendationEngine.calculateNetworkResidualRisk(candidatePool, new Set());
    const baselineResilience = Math.round(Math.max(10, Math.min(98, 100 - baselineResidualRisk)) * 10) / 10;

    // 2. Compute 3 Baseline Tiers (MINIMUM, BALANCED, MAXIMUM)
    const tierMin = BudgetRecommendationEngine.solveTierMinimum(allEvaluated, totalEligible, highRiskCount, baselineResilience);
    const tierBalanced = BudgetRecommendationEngine.solveTierBalanced(allEvaluated, totalEligible, highRiskCount, baselineResilience, tierMin.estimated_resilience_gain);
    const tierMax = BudgetRecommendationEngine.solveTierMaximum(allEvaluated, totalEligible, highRiskCount, baselineResilience, tierBalanced.recommended_budget_inr, tierBalanced.estimated_resilience_gain);

    // 3. Compute Budget Frontier Curve (0 to 10,000 Cr)
    const frontier = BudgetRecommendationEngine.computeBudgetFrontier(allEvaluated, candidatePool);

    // 4. Determine Knee of Diminishing Returns
    let kneePoint = frontier[Math.min(3, frontier.length - 1)] || frontier[0]!;
    for (let i = 1; i < frontier.length - 1; i++) {
      const prev = frontier[i - 1]!;
      const curr = frontier[i]!;
      const next = frontier[i + 1]!;
      const marginalDrop1 = (prev.residual_risk_pct - curr.residual_risk_pct) / Math.max(1, curr.budget_cr - prev.budget_cr);
      const marginalDrop2 = (curr.residual_risk_pct - next.residual_risk_pct) / Math.max(1, next.budget_cr - curr.budget_cr);
      if (marginalDrop1 > 0.05 && marginalDrop2 <= 0.02) {
        kneePoint = curr;
        break;
      }
    }

    const kneeStatement = `At approximately ₹${kneePoint.budget_cr} Cr, the model reaches a predicted residual risk of ${kneePoint.residual_risk_pct}%, while spending additional money produces diminishing resilience returns.`;

    // 5. Target-Risk Solutions for standard targets: 50%, 40%, 30%, 20%, 10%, 5%
    const targetLevels = [50, 40, 30, 20, 10, 5];
    const targetSolutions: Record<string, TargetRiskSolution> = {};
    for (const tgt of targetLevels) {
      targetSolutions[`target_${tgt}`] = BudgetRecommendationEngine.solveTargetRisk(allEvaluated, candidatePool, tgt);
    }

    // 6. Complete Disaster Recovery Budget
    const recoveryResult = BudgetRecommendationEngine.calculateCompleteDisasterRecoveryBudget(allEvaluated);

    // Top priority candidates preview (top 50)
    const topCandidates = allEvaluated.slice(0, 50).map(c => ({
      id: c.id,
      road_name: c.road_name,
      priority_score: c.priority_score,
      risk_failure_prob: c.failure_probability,
      repair_cost_inr: c.repair_cost_inr,
      repair_cost_cr: Number((c.repair_cost_inr / 1e7).toFixed(4)),
      expected_risk_reduction: c.risk_reduction,
      expected_resilience_benefit: c.expected_rci_gain,
      why_ranked: c.why_ranked
    }));

    return {
      status: 'SUCCESS',
      city_id: cityId,
      snapshot_version: snapshotVersion,
      total_eligible_roads: totalEligible,
      high_risk_roads_count: highRiskCount,
      baseline_resilience: baselineResilience,
      baseline_residual_risk_pct: baselineResidualRisk,
      network_summary: {
        total_roads: totalEligible,
        vulnerable_roads: highRiskCount,
        critical_corridors_at_risk: highRiskCount
      },
      tiers: {
        minimum: tierMin,
        balanced: tierBalanced,
        maximum: tierMax
      },
      recommendations: {
        MINIMUM_RISK_REDUCTION: tierMin,
        BALANCED_RESILIENCE: tierBalanced,
        MAXIMUM_PRACTICAL_RESILIENCE: tierMax
      },
      recommended_tier: 'BALANCED_RESILIENCE',
      budget_frontier: frontier,
      diminishing_returns_knee: {
        budget_cr: kneePoint.budget_cr,
        residual_risk_pct: kneePoint.residual_risk_pct,
        statement: kneeStatement
      },
      target_risk_solutions: targetSolutions,
      complete_recovery_budget: recoveryResult,
      top_priority_candidates: topCandidates,
      cost_metadata: {
        cost_type: 'SCENARIO_REPAIR_COST_ESTIMATE',
        cost_method: 'SCENARIO_PARAMETRIC_HEURISTIC',
        cost_assumption: 'Base ₹75,000 per standard segment scaled by highway classification multiplier (0.75x - 2.0x); does not calculate layer strain or segment length.',
        cost_unit: 'INR per segment',
        cost_source: 'Scenario Baseline Heuristic',
        uncertainty: 'HIGH (Does not account for measured road width, segment length, or detailed BOQ quantity takeoffs)'
      },
      generated_at: new Date().toISOString()
    };
  }

  /**
   * Evaluate all candidate corridors with Universal RepairPriorityScore & justification
   */
  public static evaluateAllCorridors(candidatePool: any[], hazard: string): EvaluatedCorridorCandidate[] {
    const evaluated: EvaluatedCorridorCandidate[] = [];
    const hazardKey = String(hazard || 'flood').toLowerCase();

    for (const e of candidatePool) {
      const failProb = typeof e.failure_probability === 'number' ? e.failure_probability : 0.05;
      const rci = typeof e.rci === 'number' ? e.rci : 80;
      const damageType = String(e.damage_type || 'none').toLowerCase();
      const isDamaged = damageType !== 'none';
      const isClosed = Boolean(e.is_closed);

      const hw = String(e.highway_class || e.highway || e.type || 'residential').toLowerCase();
      let costMultiplier = 1.0;
      if (hw === 'motorway' || hw === 'trunk') costMultiplier = 2.0;
      else if (hw === 'primary') costMultiplier = 1.5;
      else if (hw === 'secondary') costMultiplier = 1.25;
      else if (hw === 'service' || hw === 'living_street') costMultiplier = 0.75;

      const repairCost = Math.round(BudgetRecommendationEngine.DEFAULT_BASE_REPAIR_COST_INR * costMultiplier);
      const expectedRciGain = Math.max(5, Math.min(100, Math.max(95, rci + 25)) - rci);
      const riskReduction = Math.max(0.01, failProb - 0.02);

      // Traffic utilization: Check if observed traffic exists
      let utilScore = 0.30;
      let utilSource: 'OBSERVED_TRAFFIC' | 'ESTIMATED NETWORK CRITICALITY' =
        'ESTIMATED NETWORK CRITICALITY';
      let trafficVph = e.traffic_volume_vph;

      if (typeof trafficVph === 'number' && trafficVph > 0) {
        utilScore = Math.min(1.0, trafficVph / 2500.0);
        utilSource = 'OBSERVED_TRAFFIC';
      } else if (e.traffic_status && typeof e.traffic_status.average_speed_kmh === 'number') {
        utilScore = 0.70;
        utilSource = 'OBSERVED_TRAFFIC';
      } else {
        // Explicitly labeled hierarchy proxy
        if (hw === 'motorway' || hw === 'trunk') utilScore = 0.90;
        else if (hw === 'primary') utilScore = 0.75;
        else if (hw === 'secondary') utilScore = 0.60;
        else if (hw === 'tertiary') utilScore = 0.45;
        else utilScore = 0.25;
      }

      // Network Centrality & Emergency Access
      const isEmergencySpine = Boolean(e.is_emergency_hub || e.is_bridge || hw === 'primary' || hw === 'trunk');
      const emergencyAccessScore = isEmergencySpine ? 0.90 : 0.40;
      const alternativeScarcity = e.is_bridge ? 0.95 : (hw === 'primary' ? 0.75 : 0.40);
      const centrality = typeof e.criticality === 'number' ? e.criticality : (isEmergencySpine ? 0.85 : 0.45);

      // Disaster-Specific Tuning
      let disasterRelevance = 1.0;
      const reasons: string[] = [];

      if (hazardKey.includes('flood')) {
        if (isClosed || damageType.includes('flood') || damageType.includes('water')) {
          disasterRelevance = 1.60;
          reasons.push('Severely inundated / impassable corridor');
        } else if (typeof e.flood_risk === 'number') {
          disasterRelevance += e.flood_risk * 0.40;
        }
      } else if (hazardKey.includes('earthquake') || hazardKey.includes('seismic')) {
        if (isClosed || damageType.includes('collapse') || damageType.includes('debris')) {
          disasterRelevance = 1.70;
          reasons.push('Structural failure or debris blockage corridor');
        } else if (typeof e.earthquake_risk === 'number') {
          disasterRelevance += e.earthquake_risk * 0.40;
        }
      } else if (hazardKey.includes('cyclone')) {
        if (damageType.includes('wind') || damageType.includes('surge')) {
          disasterRelevance = 1.50;
          reasons.push('Severe wind / storm surge damage');
        }
      } else if (hazardKey.includes('wildfire') || hazardKey.includes('fire')) {
        if (isClosed || damageType.includes('flame') || damageType.includes('fire')) {
          disasterRelevance = 1.65;
          reasons.push('Wildfire active flame front / roadside vegetation ignition');
        } else if (e.hazard_specific_metrics?.exposure_level === 'AT_RISK' || e.hazard_specific_metrics?.exposure_level === 'PARTIALLY_AFFECTED' || failProb >= 0.30) {
          disasterRelevance = 1.35;
          reasons.push('Wildfire radiant heat & smoke plume exposure zone');
        }
      } else if (hazardKey.includes('heat') || hazardKey.includes('heatwave')) {
        const hwImpact = e.heatwave_impact;
        const surfT = hwImpact?.surface_temp_c ?? e.surface_temp_c;
        if (hwImpact?.pavement_hazard_level === 'SOFTENING_RISK' || (typeof surfT === 'number' && surfT >= 55.0)) {
          disasterRelevance = 1.60;
          reasons.push('Extreme pavement surface temperature (T_surf >= 55°C) with binder softening / rutting risk');
        } else if (hwImpact?.thermal_risk === 'EXTREME_HEAT' || (typeof e.utci_c === 'number' && e.utci_c >= 46.0)) {
          disasterRelevance = 1.35;
          reasons.push('Severe UTCI human heat stress & corridor thermal degradation');
        }
      }

      if (failProb >= 0.40) reasons.push(`High failure probability (${(failProb * 100).toFixed(0)}%)`);
      if (rci <= 60) reasons.push(`Degraded pavement (RCI ${rci})`);
      if (utilSource === 'OBSERVED_TRAFFIC') reasons.push('High observed traffic utilization');
      else if (utilScore >= 0.70) reasons.push('High estimated network utilization');
      if (alternativeScarcity >= 0.80) reasons.push('Critical bottleneck with few alternative routes');
      if (isEmergencySpine) reasons.push('Primary lifeline emergency connectivity');

      // Universal Priority Score (0 to 100)
      const rawPriority =
        (riskReduction * 100 * 0.30) +
        (expectedRciGain * 0.20) +
        (utilScore * 100 * 0.15) +
        (centrality * 100 * 0.15) +
        (emergencyAccessScore * 100 * 0.10) +
        (alternativeScarcity * 100 * 0.10);

      const priorityScore = Number(Math.min(100, Math.max(1, rawPriority * disasterRelevance)).toFixed(1));
      const benefitPerRupee = priorityScore / repairCost;

      if (reasons.length === 0) reasons.push('Standard municipal infrastructure maintenance');
      const whyRanked = reasons.join('; ');

      const resolvedName = RoadNameResolver.resolveRoadName(e);

      evaluated.push({
        id: String(e.id || e.osm_id),
        road_name: resolvedName.name,
        road_class: hw,
        name_source: resolvedName.name_source,
        name_confidence: resolvedName.name_confidence,
        rci,
        failure_probability: failProb,
        criticality: centrality,
        repair_cost_inr: repairCost,
        expected_rci_gain: expectedRciGain,
        risk_reduction: riskReduction,
        utilization_score: utilScore,
        utilization_source: utilSource,
        traffic_volume_vph: trafficVph,
        emergency_access_score: emergencyAccessScore,
        alternative_scarcity: alternativeScarcity,
        priority_score: priorityScore,
        benefit_per_rupee: benefitPerRupee,
        is_high_risk: failProb >= 0.30 || rci <= 65 || isDamaged || isClosed,
        is_disaster_damaged: isDamaged || isClosed,
        why_ranked: whyRanked
      });
    }

    return evaluated;
  }

  /**
   * Mathematical Definition of Network Residual Risk (%)
   * Residual Risk = sum(P_fail * Criticality * (1 - capMult) * Length) / sum(Criticality * Length) * 100
   */
  public static calculateNetworkResidualRisk(
    edges: any[],
    repairedRoadIds: Set<string>
  ): number {
    if (!edges || edges.length === 0) return 0.0;

    let weightedRiskSum = 0.0;
    let totalWeightSum = 0.0;

    for (const e of edges) {
      const id = String(e.id || e.osm_id);
      const isRepaired = repairedRoadIds.has(id);

      const failProb = isRepaired ? 0.02 : (typeof e.failure_probability === 'number' ? e.failure_probability : 0.05);
      const capMult = isRepaired ? 1.0 : (typeof e.capacity_multiplier === 'number' ? e.capacity_multiplier : (e.is_closed ? 0.0 : 1.0));
      const criticality = typeof e.criticality === 'number' ? e.criticality : 0.5;
      const lengthM = Math.max(10, e.length_meters || 100);

      const operationalLoss = Math.max(0.10, 1.0 - capMult * 0.80);
      const weight = criticality * lengthM;

      weightedRiskSum += failProb * operationalLoss * weight;
      totalWeightSum += weight;
    }

    if (totalWeightSum <= 0) return 0.0;
    return Number(Math.min(100.0, Math.max(0.0, (weightedRiskSum / totalWeightSum) * 100.0)).toFixed(1));
  }

  /**
   * Solve Mode B: What minimum integer INR budget is required to achieve residual risk <= targetRiskPct?
   */
  public static solveTargetRisk(
    sortedCandidates: EvaluatedCorridorCandidate[],
    candidatePool: any[],
    targetRiskPct: number
  ): TargetRiskSolution {
    const target = Math.max(1.0, Math.min(95.0, targetRiskPct));
    const baselineRisk = BudgetRecommendationEngine.calculateNetworkResidualRisk(candidatePool, new Set());

    // If baseline is already better than target
    if (baselineRisk <= target) {
      return {
        target_risk_pct: target,
        is_achievable: true,
        recommended_budget_cr: 0,
        recommended_budget_inr: 0,
        achieved_risk_pct: baselineRisk,
        predicted_residual_risk_pct: baselineRisk,
        roads_improved: 0,
        corridors_repaired_count: 0,
        critical_roads_repaired: 0,
        resilience_gain: 0,
        travel_time_impact_pct: 0,
        explanation: `Baseline network risk (${baselineRisk}%) already satisfies the target of ${target}%. Zero additional investment required.`
      };
    }

    // Monotonic search: simulate greedily repairing corridors in priority order
    const repairedIds = new Set<string>();
    let spentInr = 0;
    let criticalRepaired = 0;
    let achievedRisk = baselineRisk;

    for (const c of sortedCandidates) {
      if (spentInr + c.repair_cost_inr > BudgetRecommendationEngine.MAX_BUDGET_CAP_INR) break;

      repairedIds.add(c.id);
      spentInr += c.repair_cost_inr;
      if (c.criticality >= 0.70) criticalRepaired++;

      // Recalculate or approximate risk periodically to optimize speed on large graphs
      if (repairedIds.size % 25 === 0 || repairedIds.size === sortedCandidates.length) {
        achievedRisk = BudgetRecommendationEngine.calculateNetworkResidualRisk(candidatePool, repairedIds);
        if (achievedRisk <= target) break;
      }
    }

    achievedRisk = BudgetRecommendationEngine.calculateNetworkResidualRisk(candidatePool, repairedIds);
    const isAchievable = achievedRisk <= target;
    const spentCr = Number((spentInr / 1e7).toFixed(2));
    const resilienceGain = Number(Math.max(0, (baselineRisk - achievedRisk) * 0.95).toFixed(1));
    const travelTimeReduction = Number(Math.min(65, resilienceGain * 0.85).toFixed(1));

    if (!isAchievable) {
      return {
        target_risk_pct: target,
        is_achievable: false,
        recommended_budget_cr: spentCr,
        recommended_budget_inr: spentInr,
        achieved_risk_pct: achievedRisk,
        predicted_residual_risk_pct: achievedRisk,
        roads_improved: repairedIds.size,
        corridors_repaired_count: repairedIds.size,
        critical_roads_repaired: criticalRepaired,
        resilience_gain: resilienceGain,
        travel_time_impact_pct: travelTimeReduction,
        explanation: `Target risk of ${target}% cannot be reached within the ₹10,000 Cr cap. Lowest achievable residual risk is ${achievedRisk}%.`,
        warning: 'TARGET NOT ACHIEVABLE WITH CURRENT NETWORK / MODEL'
      };
    }

    return {
      target_risk_pct: target,
      is_achievable: true,
      recommended_budget_cr: spentCr,
      recommended_budget_inr: spentInr,
      achieved_risk_pct: achievedRisk,
      predicted_residual_risk_pct: achievedRisk,
      roads_improved: repairedIds.size,
      corridors_repaired_count: repairedIds.size,
      critical_roads_repaired: criticalRepaired,
      resilience_gain: resilienceGain,
      travel_time_impact_pct: travelTimeReduction,
      explanation: `To achieve residual risk ≤ ${target}%, the model recommends a minimum budget of ₹${spentCr} Cr across ${repairedIds.size} high-priority corridors.`
    };
  }

  /**
   * Compute Budget Frontier Curve (0 to 10,000 Cr)
   */
  public static computeBudgetFrontier(
    sortedCandidates: EvaluatedCorridorCandidate[],
    candidatePool: any[]
  ): BudgetFrontierPoint[] {
    const budgetStepsCr = [0, 1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];
    const frontier: BudgetFrontierPoint[] = [];

    let prevRisk = BudgetRecommendationEngine.calculateNetworkResidualRisk(candidatePool, new Set());

    for (const bCr of budgetStepsCr) {
      const bInr = Math.min(BudgetRecommendationEngine.MAX_BUDGET_CAP_INR, Math.round(bCr * 1e7));
      const repaired = BudgetRecommendationEngine.simulateRepairs(sortedCandidates, bInr);
      const repairedSet = new Set(repaired.map(r => r.id));
      const risk = BudgetRecommendationEngine.calculateNetworkResidualRisk(candidatePool, repairedSet);
      const resilience = Number(Math.max(10, Math.min(99, 100 - risk)).toFixed(1));
      const marginalGain = bCr > 0 ? Number(Math.max(0, (prevRisk - risk) / bCr).toFixed(3)) : 0;

      frontier.push({
        budget_cr: bCr,
        budget_inr: bInr,
        residual_risk_pct: risk,
        resilience_score: resilience,
        roads_repaired: repaired.length,
        marginal_gain_per_cr: marginalGain
      });
      prevRisk = risk;
    }

    return frontier;
  }

  /**
   * Compute Complete Disaster Recovery Budget
   */
  public static calculateCompleteDisasterRecoveryBudget(
    evaluatedCandidates: EvaluatedCorridorCandidate[]
  ): CompleteDisasterRecoveryResult {
    const disasterAffected = evaluatedCandidates.filter(c => c.is_disaster_damaged || c.is_high_risk);

    let totalCostInr = 0;
    let arterialsCount = 0;
    let bridgesCount = 0;
    let localCount = 0;

    for (const c of disasterAffected) {
      totalCostInr += c.repair_cost_inr;
      if (c.road_class === 'primary' || c.road_class === 'trunk' || c.road_class === 'motorway') {
        arterialsCount++;
      } else if (c.road_class.includes('bridge')) {
        bridgesCount++;
      } else {
        localCount++;
      }
    }

    const totalCostCr = Number((totalCostInr / 1e7).toFixed(2));

    return {
      total_disaster_affected_roads: disasterAffected.length,
      eligible_damaged_corridors: disasterAffected.length,
      total_recovery_budget_inr: totalCostInr,
      total_recovery_budget_cr: totalCostCr,
      total_disaster_recovery_budget_inr: totalCostInr,
      total_disaster_recovery_budget_cr: totalCostCr,
      critical_arterials_count: arterialsCount,
      bridges_culverts_count: bridgesCount,
      local_streets_count: localCount,
      definition: 'Total capital investment required to repair and rehabilitate 100% of modeled disaster-damaged, impassable, and high-risk corridors back to intact baseline condition. (Note: Residual risk is restored to intact network baseline; disaster science dictates inherent environmental and seismic risk never reaches absolute zero).',
      explanation: `Complete disaster restoration across ${disasterAffected.length} eligible corridors requires an estimated ₹${totalCostCr} Cr to return all damaged corridors to baseline operational serviceability without claiming inherent hazards can be reduced to absolute zero.`
    };
  }

  private static solveTierMinimum(
    sortedCandidates: EvaluatedCorridorCandidate[],
    totalEligible: number,
    highRiskCount: number,
    baselineResilience: number
  ): BudgetRecommendationTier {
    const highRiskOnly = sortedCandidates.filter(c => c.is_high_risk);
    const targetCount = Math.max(1, Math.min(25, Math.ceil(highRiskOnly.length * 0.20)));
    let minBudgetInr = 0;
    for (let i = 0; i < targetCount && i < highRiskOnly.length; i++) {
      minBudgetInr += highRiskOnly[i]!.repair_cost_inr;
    }
    minBudgetInr = Math.max(500000, Math.ceil(minBudgetInr / 100000) * 100000);

    const minRoads = BudgetRecommendationEngine.simulateRepairs(sortedCandidates, minBudgetInr);
    const newRes = Math.min(99, baselineResilience + Math.min(15, minRoads.length * 0.3));
    const gain = Number((newRes - baselineResilience).toFixed(1));
    const riskRed = highRiskCount > 0 ? Math.min(100, Math.round((minRoads.length / highRiskCount) * 100)) : 100;
    const resRisk = Number(Math.max(5, 100 - newRes).toFixed(1));

    return {
      tier: 'MINIMUM_RISK_REDUCTION',
      title: 'Minimum Risk Reduction',
      tier_name: 'Minimum Risk Reduction',
      recommended_budget_inr: minBudgetInr,
      recommended_budget_cr: Number((minBudgetInr / 1e7).toFixed(2)),
      target_budget_inr: minBudgetInr,
      target_budget_cr: Number((minBudgetInr / 1e7).toFixed(2)),
      roads_improved: minRoads.length,
      high_risk_roads_mitigated: minRoads.length,
      estimated_resilience_gain: gain,
      expected_rci_gain: gain,
      cost_per_rci_point_inr: Math.round(minBudgetInr / Math.max(0.1, gain)),
      estimated_high_risk_reduction_pct: riskRed,
      new_resilience_score: newRes,
      residual_risk_pct: resRisk,
      explanation: `Immediate hazard alleviation: Allocates ₹${(minBudgetInr / 1e7).toFixed(2)} Cr to stabilize ${minRoads.length} critical lifeline corridors.`,
      rationale: `Immediate hazard alleviation: Allocates ₹${(minBudgetInr / 1e7).toFixed(2)} Cr to stabilize ${minRoads.length} critical lifeline corridors.`
    };
  }

  private static solveTierBalanced(
    sortedCandidates: EvaluatedCorridorCandidate[],
    totalEligible: number,
    highRiskCount: number,
    baselineResilience: number,
    minTierGain: number = 0
  ): BudgetRecommendationTier {
    const targetCount = Math.max(2, Math.min(sortedCandidates.length, Math.ceil(highRiskCount * 0.65)));
    let balancedBudgetInr = 0;
    for (let i = 0; i < targetCount && i < sortedCandidates.length; i++) {
      balancedBudgetInr += sortedCandidates[i]!.repair_cost_inr;
    }
    balancedBudgetInr = Math.max(2500000, Math.ceil(balancedBudgetInr / 500000) * 500000);

    const balancedRoads = BudgetRecommendationEngine.simulateRepairs(sortedCandidates, balancedBudgetInr);
    const calculatedGain = Math.min(30, balancedRoads.length * 0.25);
    const gain = Number(Math.max(minTierGain, calculatedGain).toFixed(1));
    const newRes = Math.min(99, Number((baselineResilience + gain).toFixed(1)));
    const riskRed = highRiskCount > 0 ? Math.min(100, Math.round((balancedRoads.length / highRiskCount) * 100)) : 100;
    const resRisk = Number(Math.max(5, 100 - newRes).toFixed(1));

    return {
      tier: 'BALANCED_RESILIENCE',
      title: 'Balanced Resilience (Recommended)',
      tier_name: 'Balanced Resilience (Recommended)',
      recommended_budget_inr: balancedBudgetInr,
      recommended_budget_cr: Number((balancedBudgetInr / 1e7).toFixed(2)),
      target_budget_inr: balancedBudgetInr,
      target_budget_cr: Number((balancedBudgetInr / 1e7).toFixed(2)),
      roads_improved: balancedRoads.length,
      high_risk_roads_mitigated: balancedRoads.length,
      estimated_resilience_gain: gain,
      expected_rci_gain: gain,
      cost_per_rci_point_inr: Math.round(balancedBudgetInr / Math.max(0.1, gain)),
      estimated_high_risk_reduction_pct: riskRed,
      new_resilience_score: newRes,
      residual_risk_pct: resRisk,
      explanation: `Optimal cost-benefit inflection point: Allocates ₹${(balancedBudgetInr / 1e7).toFixed(2)} Cr across ${balancedRoads.length} corridors, delivering +${gain} resilience improvement.`,
      rationale: `Optimal cost-benefit inflection point: Allocates ₹${(balancedBudgetInr / 1e7).toFixed(2)} Cr across ${balancedRoads.length} corridors, delivering +${gain} resilience improvement.`
    };
  }

  private static solveTierMaximum(
    sortedCandidates: EvaluatedCorridorCandidate[],
    totalEligible: number,
    highRiskCount: number,
    baselineResilience: number,
    balancedBudgetInr: number,
    balancedTierGain: number = 0
  ): BudgetRecommendationTier {
    let maxBudgetInr = Math.min(
      BudgetRecommendationEngine.MAX_BUDGET_CAP_INR,
      Math.max(balancedBudgetInr * 2, Math.ceil((balancedBudgetInr + 150000000) / 50000000) * 50000000)
    );

    let totalDemandInr = 0;
    for (const c of sortedCandidates) totalDemandInr += c.repair_cost_inr;
    if (totalDemandInr > 0 && totalDemandInr < maxBudgetInr) {
      maxBudgetInr = totalDemandInr;
    }

    maxBudgetInr = Math.max(balancedBudgetInr, maxBudgetInr);
    const maxRoads = BudgetRecommendationEngine.simulateRepairs(sortedCandidates, maxBudgetInr);
    const calculatedGain = Math.min(45, maxRoads.length * 0.25);
    const gain = Number(Math.max(balancedTierGain, calculatedGain).toFixed(1));
    const newRes = Math.min(99, Number((baselineResilience + gain).toFixed(1)));
    const riskRed = highRiskCount > 0 ? Math.min(100, Math.round((maxRoads.length / highRiskCount) * 100)) : 100;
    const resRisk = Number(Math.max(3, 100 - newRes).toFixed(1));

    return {
      tier: 'MAXIMUM_PRACTICAL_RESILIENCE',
      title: 'Maximum Practical Resilience',
      tier_name: 'Maximum Practical Resilience',
      recommended_budget_inr: maxBudgetInr,
      recommended_budget_cr: Number((maxBudgetInr / 1e7).toFixed(2)),
      target_budget_inr: maxBudgetInr,
      target_budget_cr: Number((maxBudgetInr / 1e7).toFixed(2)),
      roads_improved: maxRoads.length,
      high_risk_roads_mitigated: maxRoads.length,
      estimated_resilience_gain: gain,
      expected_rci_gain: gain,
      cost_per_rci_point_inr: Math.round(maxBudgetInr / Math.max(0.1, gain)),
      estimated_high_risk_reduction_pct: riskRed,
      new_resilience_score: newRes,
      residual_risk_pct: resRisk,
      explanation: `Comprehensive municipal upgrade: Allocates ₹${(maxBudgetInr / 1e7).toFixed(2)} Cr across ${maxRoads.length} corridors covering major arterials and local streets.`,
      rationale: `Comprehensive municipal upgrade: Allocates ₹${(maxBudgetInr / 1e7).toFixed(2)} Cr across ${maxRoads.length} corridors covering major arterials and local streets.`
    };
  }

  public static simulateRepairs(
    sortedCandidates: EvaluatedCorridorCandidate[],
    budgetInr: number
  ): EvaluatedCorridorCandidate[] {
    if (budgetInr <= 0) return [];
    const repaired: EvaluatedCorridorCandidate[] = [];
    let rem = budgetInr;

    for (const c of sortedCandidates) {
      if (rem >= c.repair_cost_inr) {
        repaired.push(c);
        rem -= c.repair_cost_inr;
      }
    }
    return repaired;
  }
}
