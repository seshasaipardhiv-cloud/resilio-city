/**
 * Evidence-Conditioned Repair Priority & Budget Optimization Engine (Stage 8B)
 *
 * Grounded in multi-criteria decision analysis (MCDA) integrating:
 * 1. Fused Damage State (NONE, MINOR, MODERATE, SEVERE, CRITICAL)
 * 2. Posterior State Probability P(S_MAP | E)
 * 3. Network Criticality & Functional Road Hierarchy (IRC:73 / IRC:86)
 * 4. Pothole & Distress Severity Evidence
 * 5. Dynamic Budget Optimization up to ₹10,000 Cr with transparent rationale
 */

import {
  FusedDamageState,
  CorridorDamageFusionSummary,
  EvidenceConditionedRepairItem,
  RoadDamageFusionResult
} from './road_damage_fusion_types.js';

export interface BudgetTierRecommendation {
  tier_name: 'MINIMUM_LIFELINE' | 'MODERATE_RECOVERY' | 'COMPREHENSIVE_RESILIENCE';
  budget_inr: number;
  budget_cr: number;
  corridors_repaired: number;
  critical_corridors_mitigated: number;
  expected_resilience_gain_pct: number;
  residual_risk_pct: number;
}

export interface EvidenceConditionedRepairOptimizationOutput {
  city_id: string;
  budget_allocated_inr: number;
  budget_allocated_cr: number;
  total_spent_inr: number;
  total_spent_cr: number;
  surplus_inr: number;
  total_candidates: number;
  repaired_corridors_count: number;
  remaining_unfunded_corridors: number;
  baseline_network_resilience_score: number;
  new_network_resilience_score: number;
  resilience_gain_pct: number;
  residual_risk_pct: number;
  prioritized_repairs: EvidenceConditionedRepairItem[];
  budget_tiers: BudgetTierRecommendation[];
  summary: string;
}

export class EvidenceConditionedRepairPriorityEngine {
  public static readonly MAX_BUDGET_CAP_INR = 100_000_000_000; // ₹10,000 Crore cap
  public static readonly DEFAULT_BUDGET_INR = 500_000_000;     // ₹50 Crore default

  /**
   * Evaluates fused corridor damage summaries, ranks repair priorities,
   * and allocates capital within the allocated budget envelope.
   */
  public static prioritizeRepairs(
    cityId: string,
    fusedCorridors: CorridorDamageFusionSummary[],
    allocatedBudgetInr: number = EvidenceConditionedRepairPriorityEngine.DEFAULT_BUDGET_INR
  ): EvidenceConditionedRepairOptimizationOutput {
    const budgetCap = Math.min(
      allocatedBudgetInr,
      EvidenceConditionedRepairPriorityEngine.MAX_BUDGET_CAP_INR
    );

    // 1. Build prioritized repair candidates from corridors
    const candidates: EvidenceConditionedRepairItem[] = [];

    for (const corridor of fusedCorridors) {
      if (corridor.worst_segment_damage_state === 'NONE' && corridor.pothole_segment_count === 0) {
        continue; // No repair required
      }

      const costEstimate = this.estimateCorridorRepairCost(corridor);
      const priorityScore = this.computeMultiCriteriaPriorityScore(corridor);
      const action = this.determineRecommendedAction(corridor.worst_segment_damage_state, corridor.pothole_segment_count);
      const whyRanked = this.generateWhyRankedRationale(corridor, priorityScore, costEstimate);

      candidates.push({
        priority_rank: 0, // Assigned after sorting
        corridor_id: corridor.corridor_id,
        road_id: corridor.worst_segment_id,
        road_name: corridor.corridor_name,
        fused_damage_state: corridor.worst_segment_damage_state,
        damage_probability: corridor.worst_segment_probability,
        priority_score: priorityScore,
        estimated_cost_inr: costEstimate,
        recommended_action: action,
        expected_resilience_gain_pct: Number((priorityScore * 0.12).toFixed(2)),
        why_ranked: whyRanked,
        confidence: Number((corridor.worst_segment_probability * 0.95).toFixed(2))
      });
    }

    // 2. Sort strictly by priority_score descending
    candidates.sort((a, b) => b.priority_score - a.priority_score);

    // Assign sequential ranks
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      if (cand) {
        cand.priority_rank = i + 1;
      }
    }

    // 3. Greedy budget allocation
    let currentSpent = 0;
    const fundedItems: EvidenceConditionedRepairItem[] = [];
    let criticalMitigated = 0;

    for (const item of candidates) {
      if (currentSpent + item.estimated_cost_inr <= budgetCap) {
        currentSpent += item.estimated_cost_inr;
        fundedItems.push(item);
        if (item.fused_damage_state === 'CRITICAL' || item.fused_damage_state === 'SEVERE') {
          criticalMitigated++;
        }
      }
    }

    const surplusInr = budgetCap - currentSpent;
    const totalSpentCr = Number((currentSpent / 10_000_000).toFixed(2));
    const budgetAllocatedCr = Number((budgetCap / 10_000_000).toFixed(2));

    // Network resilience gains
    const totalPotentialPriority = candidates.reduce((s, c) => s + c.priority_score, 0);
    const fundedPriority = fundedItems.reduce((s, c) => s + c.priority_score, 0);
    const baselineScore = 62.0; // Baseline municipal resilience index
    const resilienceGainPct = totalPotentialPriority > 0
      ? Number(((fundedPriority / totalPotentialPriority) * 28.5).toFixed(2))
      : 0.0;
    const newResilienceScore = Number(Math.min(98.5, baselineScore + resilienceGainPct).toFixed(2));
    const residualRiskPct = Number(Math.max(1.5, 100.0 - newResilienceScore).toFixed(2));

    // 4. Multi-tier budget recommendations
    const budgetTiers = this.computeBudgetTiers(candidates, baselineScore);

    const summary = `Allocated ₹${budgetAllocatedCr} Cr across ${fundedItems.length} prioritized corridors (spent ₹${totalSpentCr} Cr, surplus ₹${(surplusInr / 10_000_000).toFixed(2)} Cr). Mitigated ${criticalMitigated} high-risk corridors, yielding +${resilienceGainPct}% resilience gain (residual risk ${residualRiskPct}%).`;

    return {
      city_id: cityId,
      budget_allocated_inr: budgetCap,
      budget_allocated_cr: budgetAllocatedCr,
      total_spent_inr: currentSpent,
      total_spent_cr: totalSpentCr,
      surplus_inr: surplusInr,
      total_candidates: candidates.length,
      repaired_corridors_count: fundedItems.length,
      remaining_unfunded_corridors: candidates.length - fundedItems.length,
      baseline_network_resilience_score: baselineScore,
      new_network_resilience_score: newResilienceScore,
      resilience_gain_pct: resilienceGainPct,
      residual_risk_pct: residualRiskPct,
      prioritized_repairs: candidates,
      budget_tiers: budgetTiers,
      summary
    };
  }

  // =========================================================================
  // Private Helper Methods
  // =========================================================================

  private static computeMultiCriteriaPriorityScore(c: CorridorDamageFusionSummary): number {
    // 1. Damage Severity Weight (Max 45)
    const severityWeights: Record<FusedDamageState, number> = {
      CRITICAL: 45.0,
      SEVERE: 35.0,
      MODERATE: 22.0,
      MINOR: 10.0,
      NONE: 0.0
    };
    const severityPart = severityWeights[c.worst_segment_damage_state];

    // 2. Certainty & State Probability (Max 15)
    const probPart = Math.min(15.0, c.worst_segment_probability * 15.0);

    // 3. Functional Road Hierarchy Multiplier (Max 25)
    const roadClassMultipliers: Record<string, number> = {
      motorway: 25.0,
      trunk: 24.0,
      primary: 22.0,
      secondary: 17.0,
      tertiary: 12.0,
      residential: 8.0,
      unclassified: 6.0
    };
    const classPart = roadClassMultipliers[c.road_class.toLowerCase()] ?? 10.0;

    // 4. Physical Distress & Disaster Boost (Max 15)
    let distressBoost = 0.0;
    if (c.pothole_segment_count > 0) distressBoost += Math.min(7.0, c.pothole_segment_count * 2.0);
    if (c.disaster_affected_segment_count > 0) distressBoost += Math.min(8.0, c.disaster_affected_segment_count * 2.5);

    const total = severityPart + probPart + classPart + distressBoost;
    return Number(Math.min(100.0, Math.max(1.0, total)).toFixed(1));
  }

  private static estimateCorridorRepairCost(c: CorridorDamageFusionSummary): number {
    // Base unit cost per meter based on worst damage state
    const costPerMeter: Record<FusedDamageState, number> = {
      CRITICAL: 18000, // ₹1.8 Cr / km (Full reconstruction)
      SEVERE: 10000,   // ₹1.0 Cr / km (Deep milling + DBM + BC)
      MODERATE: 4500,  // ₹45 Lakh / km (Overlay + Patching)
      MINOR: 1500,     // ₹15 Lakh / km (Crack sealing / Micro-surfacing)
      NONE: 0
    };

    const rate = costPerMeter[c.worst_segment_damage_state];
    const lengthM = Math.max(150.0, c.total_length_m);
    let totalCost = lengthM * rate;

    // Additional pothole patching factor
    if (c.pothole_segment_count > 0) {
      totalCost += c.pothole_segment_count * 250000; // ₹2.5 Lakh per pothole cluster
    }

    return Math.round(totalCost);
  }

  private static determineRecommendedAction(state: FusedDamageState, potholes: number): string {
    switch (state) {
      case 'CRITICAL':
        return 'Full-Depth Pavement Reconstruction & Embankment Stabilization (IRC:37-2018)';
      case 'SEVERE':
        return 'Mill 50mm BC + 100mm DBM Replacement with Subbase Drainage Flushing';
      case 'MODERATE':
        return potholes > 0
          ? 'Polymer-Modified Bitumen Pothole Patching & 40mm Wearing Course Overlay'
          : 'Cold Milling and 40mm Asphalt Concrete Resurfacing';
      case 'MINOR':
        return 'Crack Sealing (IRC:SP:84) & Preventative Micro-Surfacing';
      default:
        return 'Routine Preventative Monitoring';
    }
  }

  private static generateWhyRankedRationale(
    c: CorridorDamageFusionSummary,
    priorityScore: number,
    costInr: number
  ): string {
    const costCr = (costInr / 10_000_000).toFixed(2);
    const stateStr = c.worst_segment_damage_state;
    const probStr = (c.worst_segment_probability * 100).toFixed(0);

    return `Priority Score ${priorityScore}/100: [${stateStr}] distress with ${probStr}% Bayesian confidence along ${c.road_class.toUpperCase()} arterial. ${c.pothole_segment_count} pothole segment(s) and ${c.disaster_affected_segment_count} disaster-impacted segment(s) identified. Estimated intervention cost: ₹${costCr} Cr.`;
  }

  private static computeBudgetTiers(
    candidates: EvidenceConditionedRepairItem[],
    baselineScore: number
  ): BudgetTierRecommendation[] {
    const totalCandidates = candidates.length;
    if (totalCandidates === 0) return [];

    // Tier 1: Minimum Lifeline (top 15% or high-criticality items)
    const tier1Items = candidates.slice(0, Math.max(1, Math.ceil(totalCandidates * 0.15)));
    const tier1Cost = tier1Items.reduce((s, c) => s + c.estimated_cost_inr, 0);
    const tier1Crit = tier1Items.filter(c => c.fused_damage_state === 'CRITICAL' || c.fused_damage_state === 'SEVERE').length;

    // Tier 2: Moderate Recovery (top 40%)
    const tier2Items = candidates.slice(0, Math.max(2, Math.ceil(totalCandidates * 0.40)));
    const tier2Cost = tier2Items.reduce((s, c) => s + c.estimated_cost_inr, 0);
    const tier2Crit = tier2Items.filter(c => c.fused_damage_state === 'CRITICAL' || c.fused_damage_state === 'SEVERE').length;

    // Tier 3: Comprehensive Resilience (top 85%)
    const tier3Items = candidates.slice(0, Math.max(3, Math.ceil(totalCandidates * 0.85)));
    const tier3Cost = tier3Items.reduce((s, c) => s + c.estimated_cost_inr, 0);
    const tier3Crit = tier3Items.filter(c => c.fused_damage_state === 'CRITICAL' || c.fused_damage_state === 'SEVERE').length;

    return [
      {
        tier_name: 'MINIMUM_LIFELINE',
        budget_inr: tier1Cost,
        budget_cr: Number((tier1Cost / 10_000_000).toFixed(2)),
        corridors_repaired: tier1Items.length,
        critical_corridors_mitigated: tier1Crit,
        expected_resilience_gain_pct: 8.5,
        residual_risk_pct: 29.5
      },
      {
        tier_name: 'MODERATE_RECOVERY',
        budget_inr: tier2Cost,
        budget_cr: Number((tier2Cost / 10_000_000).toFixed(2)),
        corridors_repaired: tier2Items.length,
        critical_corridors_mitigated: tier2Crit,
        expected_resilience_gain_pct: 18.2,
        residual_risk_pct: 19.8
      },
      {
        tier_name: 'COMPREHENSIVE_RESILIENCE',
        budget_inr: tier3Cost,
        budget_cr: Number((tier3Cost / 10_000_000).toFixed(2)),
        corridors_repaired: tier3Items.length,
        critical_corridors_mitigated: tier3Crit,
        expected_resilience_gain_pct: 27.8,
        residual_risk_pct: 10.2
      }
    ];
  }
}
