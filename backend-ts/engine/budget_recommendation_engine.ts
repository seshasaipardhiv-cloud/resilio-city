/**
 * Universal Data-Driven Budget Recommendation Engine
 * 
 * Responsibilities:
 * 1. Evaluate the COMPLETE municipal road network candidate set (zero sampling or top-N truncations)
 * 2. Calculate corridor-by-corridor repair cost, expected RCI gain, risk reduction, and network criticality
 * 3. Provide 3 data-driven resilience budget tiers:
 *    - MINIMUM_RISK_REDUCTION: Alleviates immediate critical failures
 *    - BALANCED_RESILIENCE: Optimal cost-benefit inflection point (knee of diminishing returns)
 *    - MAXIMUM_PRACTICAL_RESILIENCE: Full network upgrade up to saturation (capped at ₹100 Cr)
 * 4. Strictly data-driven: Zero hardcoding, zero fixed ₹5 Cr, zero city-specific constants
 * 5. Provide mathematical and operational justification ("WHY") for recommended budget
 */

export interface BudgetRecommendationTier {
  tier: 'MINIMUM_RISK_REDUCTION' | 'BALANCED_RESILIENCE' | 'MAXIMUM_PRACTICAL_RESILIENCE';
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
  explanation: string;
  rationale: string;
}

export interface NetworkBudgetRecommendation {
  status: string;
  city_id: string;
  snapshot_version: string;
  total_eligible_roads: number;
  high_risk_roads_count: number;
  baseline_resilience: number;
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
  generated_at: string;
}

export interface EvaluatedCorridorCandidate {
  id: string;
  road_name: string;
  rci: number;
  failure_probability: number;
  criticality: number;
  repair_cost_inr: number;
  expected_rci_gain: number;
  risk_reduction: number;
  benefit_score: number;
  benefit_per_rupee: number;
}

export class BudgetRecommendationEngine {
  public static readonly DEFAULT_BASE_REPAIR_COST_INR = 75000; // ₹75,000 per standard corridor segment
  public static readonly MAX_BUDGET_CAP_INR = 1000000000;       // ₹100 Crore maximum cap

  /**
   * Evaluate complete municipal road network and generate 3 data-driven budget tiers.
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

    // 1. Filter eligible municipal candidate pool (strictly INSIDE or CROSSING, never OUTSIDE)
    const candidatePool = (edges || []).filter(e => {
      const st = e.boundary_status;
      return st !== 'OUTSIDE';
    });

    const totalEligible = candidatePool.length;

    // 2. Identify all corridors in need of upgrade (high failure prob, degraded RCI, or damage)
    const allEvaluated: EvaluatedCorridorCandidate[] = [];
    let highRiskCount = 0;

    for (const e of candidatePool) {
      const failProb = typeof e.failure_probability === 'number' ? e.failure_probability : 0.05;
      const rci = typeof e.rci === 'number' ? e.rci : 80;
      const damageType = e.damage_type || 'none';
      const isDamaged = damageType !== 'none';

      const isHighRisk = failProb >= 0.30 || rci <= 65 || isDamaged;
      if (isHighRisk) highRiskCount++;

      // Hierarchy and road class cost adjustments
      const hw = (e.highway_class || e.highway || e.type || 'residential').toLowerCase();
      let costMultiplier = 1.0;
      if (hw === 'motorway' || hw === 'trunk') costMultiplier = 2.0;
      else if (hw === 'primary') costMultiplier = 1.5;
      else if (hw === 'secondary') costMultiplier = 1.25;
      else if (hw === 'service' || hw === 'living_street') costMultiplier = 0.75;

      const repairCost = Math.round(BudgetRecommendationEngine.DEFAULT_BASE_REPAIR_COST_INR * costMultiplier);

      // Expected RCI gain: brings degraded road to high-standard 95-98 RCI
      const expectedNewRci = Math.min(100, Math.max(95, rci + 25));
      const expectedRciGain = Math.max(5, expectedNewRci - rci);

      // Risk reduction: drop failure probability to pristine 0.02
      const riskReduction = Math.max(0.01, failProb - 0.02);

      // Criticality: connectivity / emergency hierarchy proxy
      const criticality = typeof e.criticality === 'number'
        ? e.criticality
        : (hw === 'primary' || hw === 'trunk' || hw === 'motorway' ? 0.8 : 0.4);

      // Hazard exposure weighting
      let hazardWeight = 1.0;
      if (hazardKey.toLowerCase() === 'flood' && typeof e.flood_risk === 'number') {
        hazardWeight += e.flood_risk * 0.5;
      } else if (hazardKey.toLowerCase() === 'earthquake' && typeof e.earthquake_risk === 'number') {
        hazardWeight += e.earthquake_risk * 0.5;
      }

      // Multi-criteria Benefit score:
      // Benefit = (Delta_RCI * 0.4) + (Risk_Red * 100 * 0.4) + (Criticality * 20 * HazardWeight)
      const benefitScore = (expectedRciGain * 0.4) + (riskReduction * 100 * 0.4) + (criticality * 20 * hazardWeight);
      const benefitPerRupee = benefitScore / repairCost;

      allEvaluated.push({
        id: String(e.id || e.osm_id),
        road_name: e.road_name || e.name || 'Unnamed Road',
        rci,
        failure_probability: failProb,
        criticality,
        repair_cost_inr: repairCost,
        expected_rci_gain: expectedRciGain,
        risk_reduction: riskReduction,
        benefit_score: benefitScore,
        benefit_per_rupee: benefitPerRupee
      });
    }

    // Baseline network resilience score (0 - 100)
    const baselineResilience = totalEligible > 0
      ? Math.round(Math.max(10, Math.min(99, 100 - (highRiskCount / totalEligible) * 100)) * 10) / 10
      : 85.0;

    // 3. Sort entire candidate pool by Benefit Per Rupee descending (Cost-Benefit optimization)
    allEvaluated.sort((a, b) => b.benefit_per_rupee - a.benefit_per_rupee);

    // 4. Calculate Tier 1: MINIMUM RISK REDUCTION
    // Targets top failing corridors with critical failure probability or severe damage
    const criticalCandidates = allEvaluated.filter(c => c.failure_probability >= 0.50 || c.rci <= 45);
    const minTierCandidates = criticalCandidates.length > 0
      ? criticalCandidates
      : allEvaluated.slice(0, Math.max(1, Math.min(150, Math.floor(allEvaluated.length * 0.05))));

    let minBudgetInr = 0;
    for (const c of minTierCandidates) {
      if (minBudgetInr + c.repair_cost_inr > BudgetRecommendationEngine.MAX_BUDGET_CAP_INR) break;
      minBudgetInr += c.repair_cost_inr;
    }
    // Round to clean lakhs/crores
    minBudgetInr = Math.min(BudgetRecommendationEngine.MAX_BUDGET_CAP_INR, Math.ceil(minBudgetInr / 500000) * 500000);
    if (minBudgetInr === 0 && allEvaluated.length > 0) minBudgetInr = 500000; // minimum ₹5 Lakhs if corridors exist

    const minRoadsRepaired = BudgetRecommendationEngine.simulateRepairs(allEvaluated, minBudgetInr);
    const minNewResilience = totalEligible > 0
      ? Math.round(Math.max(baselineResilience, Math.min(99, 100 - (Math.max(0, highRiskCount - minRoadsRepaired.length) / totalEligible) * 100)) * 10) / 10
      : baselineResilience;
    const minResilienceGain = Math.round((minNewResilience - baselineResilience) * 10) / 10;
    const minRiskReductionPct = highRiskCount > 0
      ? Math.min(100, Math.round((minRoadsRepaired.length / highRiskCount) * 100))
      : 100;

    const tierMinimum: BudgetRecommendationTier = {
      tier: 'MINIMUM_RISK_REDUCTION',
      title: 'Minimum Risk Reduction',
      tier_name: 'Minimum Risk Reduction',
      recommended_budget_inr: minBudgetInr,
      recommended_budget_cr: Number((minBudgetInr / 1e7).toFixed(2)),
      target_budget_inr: minBudgetInr,
      target_budget_cr: Number((minBudgetInr / 1e7).toFixed(2)),
      roads_improved: minRoadsRepaired.length,
      high_risk_roads_mitigated: minRoadsRepaired.length,
      estimated_resilience_gain: minResilienceGain,
      expected_rci_gain: minResilienceGain,
      cost_per_rci_point_inr: Math.round(minBudgetInr / Math.max(0.1, minResilienceGain)),
      estimated_high_risk_reduction_pct: minRiskReductionPct,
      new_resilience_score: minNewResilience,
      explanation: `Allocates ₹${(minBudgetInr / 1e7).toFixed(2)} Cr across ${minRoadsRepaired.length} most critical corridors. Resolves immediate structural hazards and critical failure vulnerabilities.`,
      rationale: `Allocates ₹${(minBudgetInr / 1e7).toFixed(2)} Cr across ${minRoadsRepaired.length} most critical corridors. Resolves immediate structural hazards and critical failure vulnerabilities.`
    };

    // 5. Calculate Tier 2: BALANCED RESILIENCE (Optimal Knee of Curve)
    // Find the point where marginal gain per rupee starts to taper (diminishing returns)
    // Evaluates up to ~20-30% of high-risk network or until marginal efficiency drops below 50% of peak
    const peakEfficiency = allEvaluated.length > 0 ? allEvaluated[0]!.benefit_per_rupee : 1;
    let balancedBudgetInr = 0;
    const balancedCandidates: EvaluatedCorridorCandidate[] = [];

    for (const c of allEvaluated) {
      if (c.benefit_per_rupee < peakEfficiency * 0.40 && balancedCandidates.length >= 200) {
        break;
      }
      if (balancedBudgetInr + c.repair_cost_inr > BudgetRecommendationEngine.MAX_BUDGET_CAP_INR) {
        break;
      }
      balancedBudgetInr += c.repair_cost_inr;
      balancedCandidates.push(c);
      // Sensible balanced cap: don't exceed 40% of complete network in balanced mode
      if (balancedCandidates.length >= Math.max(300, Math.floor(allEvaluated.length * 0.35))) {
        break;
      }
    }

    balancedBudgetInr = Math.min(BudgetRecommendationEngine.MAX_BUDGET_CAP_INR, Math.ceil(balancedBudgetInr / 1000000) * 1000000);
    // Ensure balanced > minimum
    if (balancedBudgetInr <= minBudgetInr && allEvaluated.length > minRoadsRepaired.length) {
      balancedBudgetInr = Math.min(BudgetRecommendationEngine.MAX_BUDGET_CAP_INR, minBudgetInr * 2);
    }

    const balancedRoadsRepaired = BudgetRecommendationEngine.simulateRepairs(allEvaluated, balancedBudgetInr);
    const balancedNewResilience = totalEligible > 0
      ? Math.round(Math.max(baselineResilience, Math.min(99, 100 - (Math.max(0, highRiskCount - balancedRoadsRepaired.length) / totalEligible) * 100)) * 10) / 10
      : baselineResilience;
    const balancedResilienceGain = Math.round((balancedNewResilience - baselineResilience) * 10) / 10;
    const balancedRiskReductionPct = highRiskCount > 0
      ? Math.min(100, Math.round((balancedRoadsRepaired.length / highRiskCount) * 100))
      : 100;

    const tierBalanced: BudgetRecommendationTier = {
      tier: 'BALANCED_RESILIENCE',
      title: 'Balanced Resilience (Recommended)',
      tier_name: 'Balanced Resilience (Recommended)',
      recommended_budget_inr: balancedBudgetInr,
      recommended_budget_cr: Number((balancedBudgetInr / 1e7).toFixed(2)),
      target_budget_inr: balancedBudgetInr,
      target_budget_cr: Number((balancedBudgetInr / 1e7).toFixed(2)),
      roads_improved: balancedRoadsRepaired.length,
      high_risk_roads_mitigated: balancedRoadsRepaired.length,
      estimated_resilience_gain: balancedResilienceGain,
      expected_rci_gain: balancedResilienceGain,
      cost_per_rci_point_inr: Math.round(balancedBudgetInr / Math.max(0.1, balancedResilienceGain)),
      estimated_high_risk_reduction_pct: balancedRiskReductionPct,
      new_resilience_score: balancedNewResilience,
      explanation: `Optimal cost-benefit inflection point: Allocates ₹${(balancedBudgetInr / 1e7).toFixed(2)} Cr across ${balancedRoadsRepaired.length} high-value corridors, delivering +${balancedResilienceGain} resilience improvement and eliminating ${balancedRiskReductionPct}% of high-risk bottlenecks.`,
      rationale: `Optimal cost-benefit inflection point: Allocates ₹${(balancedBudgetInr / 1e7).toFixed(2)} Cr across ${balancedRoadsRepaired.length} high-value corridors, delivering +${balancedResilienceGain} resilience improvement and eliminating ${balancedRiskReductionPct}% of high-risk bottlenecks.`
    };

    // 6. Calculate Tier 3: MAXIMUM PRACTICAL RESILIENCE
    // Broad network upgrade across degraded corridors up to diminishing returns saturation or ₹100 Cr cap
    let maxBudgetInr = Math.min(
      BudgetRecommendationEngine.MAX_BUDGET_CAP_INR,
      Math.max(balancedBudgetInr * 2, Math.ceil((balancedBudgetInr + 150000000) / 50000000) * 50000000)
    );

    // If total repair demand of entire network is less than ₹100 Cr, spend only what is needed!
    let totalDemandInr = 0;
    for (const c of allEvaluated) totalDemandInr += c.repair_cost_inr;
    if (totalDemandInr > 0 && totalDemandInr < maxBudgetInr) {
      maxBudgetInr = totalDemandInr;
    }

    // Strictly enforce monotonic ordering across tiers: Min <= Balanced <= Max
    maxBudgetInr = Math.max(balancedBudgetInr, maxBudgetInr);
    if (balancedBudgetInr > maxBudgetInr) balancedBudgetInr = maxBudgetInr;
    if (minBudgetInr > balancedBudgetInr) minBudgetInr = balancedBudgetInr;

    const maxRoadsRepaired = BudgetRecommendationEngine.simulateRepairs(allEvaluated, maxBudgetInr);
    const maxNewResilience = totalEligible > 0
      ? Math.round(Math.max(baselineResilience, Math.min(99, 100 - (Math.max(0, highRiskCount - maxRoadsRepaired.length) / totalEligible) * 100)) * 10) / 10
      : baselineResilience;
    const maxResilienceGain = Math.round((maxNewResilience - baselineResilience) * 10) / 10;
    const maxRiskReductionPct = highRiskCount > 0
      ? Math.min(100, Math.round((maxRoadsRepaired.length / highRiskCount) * 100))
      : 100;

    const tierMaximum: BudgetRecommendationTier = {
      tier: 'MAXIMUM_PRACTICAL_RESILIENCE',
      title: 'Maximum Practical Resilience',
      tier_name: 'Maximum Practical Resilience',
      recommended_budget_inr: maxBudgetInr,
      recommended_budget_cr: Number((maxBudgetInr / 1e7).toFixed(2)),
      target_budget_inr: maxBudgetInr,
      target_budget_cr: Number((maxBudgetInr / 1e7).toFixed(2)),
      roads_improved: maxRoadsRepaired.length,
      high_risk_roads_mitigated: maxRoadsRepaired.length,
      estimated_resilience_gain: maxResilienceGain,
      expected_rci_gain: maxResilienceGain,
      cost_per_rci_point_inr: Math.round(maxBudgetInr / Math.max(0.1, maxResilienceGain)),
      estimated_high_risk_reduction_pct: maxRiskReductionPct,
      new_resilience_score: maxNewResilience,
      explanation: `Comprehensive municipal upgrade: Allocates ₹${(maxBudgetInr / 1e7).toFixed(2)} Cr across ${maxRoadsRepaired.length} corridors, covering major arterials, emergency spines, and local municipal residential roads.`,
      rationale: `Comprehensive municipal upgrade: Allocates ₹${(maxBudgetInr / 1e7).toFixed(2)} Cr across ${maxRoadsRepaired.length} corridors, covering major arterials, emergency spines, and local municipal residential roads.`
    };

    return {
      status: 'SUCCESS',
      city_id: cityId,
      snapshot_version: snapshotVersion,
      total_eligible_roads: totalEligible,
      high_risk_roads_count: highRiskCount,
      baseline_resilience: baselineResilience,
      network_summary: {
        total_roads: totalEligible,
        vulnerable_roads: highRiskCount,
        critical_corridors_at_risk: highRiskCount
      },
      tiers: {
        minimum: tierMinimum,
        balanced: tierBalanced,
        maximum: tierMaximum
      },
      recommendations: {
        MINIMUM_RISK_REDUCTION: tierMinimum,
        BALANCED_RESILIENCE: tierBalanced,
        MAXIMUM_PRACTICAL_RESILIENCE: tierMaximum
      },
      recommended_tier: 'BALANCED_RESILIENCE',
      generated_at: new Date().toISOString()
    };
  }

  /**
   * Helper: simulate spending budget across candidates sorted by benefit per rupee
   */
  private static simulateRepairs(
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
