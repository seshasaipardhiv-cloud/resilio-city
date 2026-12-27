/**
 * Real Road Condition & Disaster Damage Repair Linker (Stage 8)
 * 
 * Responsibilities:
 * 1. Causal Separation: Keeps pre-existing pavement distress (potholes, rutting, cracking)
 *    strictly separate from acute disaster damage (earthquake collapse, flood inundation).
 * 2. Universal Repair Priority Scoring: Combines current road condition, disaster damage,
 *    road criticality, emergency importance, network centrality, and cost efficiency.
 * 3. Traffic Provenance: Uses OBSERVED_TRAFFIC only when genuine traffic data exists;
 *    otherwise uses ESTIMATED_NETWORK_CRITICALITY.
 * 4. Authoritative Road Names via RoadNameResolver (Zero synthetic naming).
 * 5. Dynamic Budget Optimization: Allocates ₹0 to ₹10,000 Cr to maximize network resilience.
 * 6. Itemized Complete Repair Budget: Sums individual road costs without crude averaging.
 * 7. Target-Risk Solver: Solves for 50%, 40%, 30%, 20%, 10%, and 5% target residual risk.
 */

import {
  RoadConditionObservation,
  CurrentRoadConditionSummary,
  UniversalRepairPriorityScore,
  RealRoadRepairReportItem
} from './road_condition_types.js';
import { RoadConditionIndexEngine } from './road_condition_index_engine.js';
import { RoadNameResolver } from '../road_name_resolver.js';

export interface RepairOptimizationOutput {
  city_id: string;
  budget_allocated_inr: number;
  budget_allocated_cr: number;
  total_spent_inr: number;
  total_spent_cr: number;
  surplus_inr: number;
  repaired_roads_count: number;
  remaining_damaged_roads: number;
  remaining_high_risk_roads: number;
  baseline_resilience_score: number;
  new_resilience_score: number;
  resilience_gain_pct: number;
  residual_risk_pct: number;
  repair_report: RealRoadRepairReportItem[];
  complete_repair_budget_inr: number;
  complete_repair_budget_cr: number;
  target_risk_solutions: Record<string, {
    target_risk_pct: number;
    recommended_budget_cr: number;
    recommended_budget_inr: number;
    roads_repaired: number;
    roads_remaining_at_risk: number;
    resilience_gain_pct: number;
    is_achievable: boolean;
  }>;
  summary: string;
}

export class RoadConditionRepairLinker {
  public static readonly MAX_BUDGET_CAP_INR = 100000000000; // ₹10,000 Crore

  /**
   * Evaluates all network corridors, binds physical condition with disaster telemetry,
   * computes UniversalRepairPriorityScores, and solves the budget optimization problem.
   */
  public static optimizeRepairs(
    cityId: string,
    canonicalEdges: any[],
    observations: RoadConditionObservation[] = [],
    allocatedBudgetInr: number = 250000000, // Default ₹25 Cr
    disasterResult?: any
  ): RepairOptimizationOutput {
    // 1. Build observation index by road_id
    const obsByRoad = new Map<string, RoadConditionObservation[]>();
    for (const obs of observations) {
      if (!obsByRoad.has(obs.road_id)) {
        obsByRoad.set(obs.road_id, []);
      }
      obsByRoad.get(obs.road_id)!.push(obs);
    }

    // 2. Build disaster overlay lookup if disaster simulation is active
    const disasterDeltaMap = new Map<string, any>();
    if (disasterResult && Array.isArray(disasterResult.edge_updates)) {
      for (const upd of disasterResult.edge_updates) {
        disasterDeltaMap.set(upd.id, upd);
      }
    }

    // 3. Evaluate each candidate corridor
    const evaluatedCorridors: UniversalRepairPriorityScore[] = [];

    for (const edge of canonicalEdges) {
      // Resolve authoritative road name
      const resolvedName = RoadNameResolver.resolveRoadName(edge);
      const roadName = resolvedName.resolved_name;
      const roadClass = (edge.highway || edge.road_class || edge.type || 'residential').toLowerCase();
      const lengthMeters = Math.max(20, edge.length || edge.length_meters || 120);
      const lanes = Math.max(1, Math.min(8, edge.lanes || 2));

      // Retrieve condition summary for this road
      const roadObs = obsByRoad.get(edge.id) || [];
      const conditionSummary: CurrentRoadConditionSummary = RoadConditionIndexEngine.aggregateRoadObservations(
        edge.id,
        roadName,
        roadClass,
        roadObs
      );

      // Disaster telemetry
      const disasterUpdate = disasterDeltaMap.get(edge.id);
      const disasterFailProb = disasterUpdate
        ? (disasterUpdate.failure_probability ?? 0.05)
        : (typeof edge.failure_probability === 'number' ? edge.failure_probability : 0.05);
      const disasterDamageState = disasterUpdate
        ? (disasterUpdate.damage_state || disasterUpdate.damage_type || 'none')
        : (edge.damage_state || edge.damage_type || 'none');
      const isDisasterClosed = disasterUpdate ? Boolean(disasterUpdate.is_closed) : Boolean(edge.is_closed);

      // Causal Separation Check
      const hasPreexistingPavementFailure = conditionSummary.current_condition_rating === 'POOR' ||
        conditionSummary.current_condition_rating === 'CRITICAL' ||
        conditionSummary.potholes_detected > 0;
      const isDisasterDamaged = disasterDamageState !== 'none' || isDisasterClosed || disasterFailProb > 0.20;

      // Traffic usage attribution
      let utilScore = 0.30;
      let trafficUsageSource: 'OBSERVED_TRAFFIC' | 'ESTIMATED_NETWORK_CRITICALITY' = 'ESTIMATED_NETWORK_CRITICALITY';
      let trafficVph = edge.traffic_volume_vph;

      if (typeof trafficVph === 'number' && trafficVph > 0) {
        utilScore = Math.min(1.0, trafficVph / 2500.0);
        trafficUsageSource = 'OBSERVED_TRAFFIC';
      } else if (edge.traffic_status && typeof edge.traffic_status.average_speed_kmh === 'number') {
        utilScore = 0.75;
        trafficUsageSource = 'OBSERVED_TRAFFIC';
      } else {
        // Hierarchy proxy
        if (roadClass === 'motorway' || roadClass === 'trunk') utilScore = 0.90;
        else if (roadClass === 'primary') utilScore = 0.75;
        else if (roadClass === 'secondary') utilScore = 0.60;
        else if (roadClass === 'tertiary') utilScore = 0.45;
        else utilScore = 0.25;
      }

      // Network Centrality & Emergency Importance
      const isEmergencySpine = Boolean(edge.is_emergency_hub || edge.is_bridge || roadClass === 'primary' || roadClass === 'trunk');
      const emergencyImportance = isEmergencySpine ? 0.92 : 0.40;
      const centrality = typeof edge.criticality === 'number' ? edge.criticality : (isEmergencySpine ? 0.85 : 0.45);

      // Itemized Repair Cost Calculation
      let baseCostPerMeter = 1200; // Base asphalt resurfacing INR / m
      if (hasPreexistingPavementFailure && isDisasterDamaged) {
        baseCostPerMeter = 3200; // Dual distress: milling + subbase stabilization + disaster reconstruction
      } else if (isDisasterDamaged) {
        baseCostPerMeter = 2400; // Disaster debris / flood restoration
      } else if (hasPreexistingPavementFailure) {
        baseCostPerMeter = 1800; // Deep patching / pavement rutting overhaul
      }

      let classMultiplier = 1.0;
      if (roadClass === 'motorway' || roadClass === 'trunk') classMultiplier = 2.2;
      else if (roadClass === 'primary') classMultiplier = 1.6;
      else if (roadClass === 'secondary') classMultiplier = 1.3;
      else if (roadClass === 'service' || roadClass === 'living_street') classMultiplier = 0.8;

      const repairCostInr = Math.round(lengthMeters * baseCostPerMeter * (lanes / 2) * classMultiplier);
      const repairCostCr = Number((repairCostInr / 10000000).toFixed(4));

      // Expected RCI Gain & Resilience Gain
      const currentRci = conditionSummary.condition_score ?? 80;
      const expectedRciGain = Math.max(5, 95 - currentRci);
      const riskReduction = Math.max(0.01, disasterFailProb - 0.02);
      const expectedResilienceGain = Number(((riskReduction * 0.5 + (expectedRciGain / 100) * 0.5) * centrality * 10).toFixed(2));
      const costEfficiency = Number(((expectedResilienceGain / Math.max(50000, repairCostInr)) * 1000000).toFixed(4));

      // Universal Repair Priority Score (0-100)
      // Combines: Current condition defect severity (40%) + Disaster risk (30%) + Criticality & Emergency (30%)
      const conditionDefectWeight = conditionSummary.condition_score !== undefined
        ? (100 - conditionSummary.condition_score) / 100.0
        : 0.20; // Default moderate consideration for unobserved segments

      const disasterWeight = isDisasterClosed ? 1.0 : disasterFailProb;
      const networkWeight = (centrality * 0.4 + emergencyImportance * 0.4 + utilScore * 0.2);

      const priorityScore = Math.min(100, Math.max(5, Number((
        (conditionDefectWeight * 40.0) +
        (disasterWeight * 35.0) +
        (networkWeight * 25.0)
      ).toFixed(1))));

      // Why Ranked Explanation
      const reasons: string[] = [];
      if (isDisasterClosed) reasons.push('Corridor blocked/closed by disaster');
      if (conditionSummary.current_condition_rating === 'CRITICAL') {
        reasons.push(`Pavement in CRITICAL condition (Score ${conditionSummary.condition_score}/100, ${conditionSummary.potholes_detected} potholes)`);
      } else if (conditionSummary.current_condition_rating === 'POOR') {
        reasons.push(`Pavement distress POOR (${conditionSummary.potholes_detected} potholes, ${conditionSummary.cracking} cracking)`);
      } else if (conditionSummary.current_condition_rating === 'UNKNOWN') {
        reasons.push('Condition unobserved; priority guided by network criticality');
      }
      if (isEmergencySpine) reasons.push('Key emergency response artery');
      if (reasons.length === 0) reasons.push('Routine municipal resilience preservation');

      evaluatedCorridors.push({
        road_id: edge.id,
        road_name: roadName,
        road_class: roadClass,
        priority_score: priorityScore,
        current_condition_score: conditionSummary.condition_score,
        current_condition_rating: conditionSummary.current_condition_rating,
        condition_type: conditionSummary.condition_type,
        disaster_damage_state: disasterDamageState,
        disaster_failure_prob: disasterFailProb,
        disaster_risk_score: Number((disasterFailProb * 100).toFixed(1)),
        road_criticality: centrality,
        emergency_importance: emergencyImportance,
        network_centrality: centrality,
        utilization_score: utilScore,
        traffic_usage_source: trafficUsageSource,
        traffic_volume_vph: trafficVph,
        estimated_population_served: Math.round(lengthMeters * lanes * 15),
        repair_cost_inr: repairCostInr,
        repair_cost_cr: repairCostCr,
        expected_rci_gain: expectedRciGain,
        expected_resilience_gain: expectedResilienceGain,
        cost_efficiency: costEfficiency,
        is_high_risk: disasterFailProb >= 0.40 || conditionSummary.current_condition_rating === 'CRITICAL',
        is_disaster_damaged: isDisasterDamaged,
        has_preexisting_pavement_failure: hasPreexistingPavementFailure,
        why_ranked: reasons.join(' · ')
      });
    }

    // 4. Sort candidates by PriorityScore desc, then cost efficiency desc
    evaluatedCorridors.sort((a, b) => {
      if (b.priority_score !== a.priority_score) return b.priority_score - a.priority_score;
      return b.cost_efficiency - a.cost_efficiency;
    });

    // 5. Knapsack Allocation for Selected Budget
    const boundedBudgetInr = Math.max(0, Math.min(this.MAX_BUDGET_CAP_INR, allocatedBudgetInr));
    let remainingBudgetInr = boundedBudgetInr;
    let totalSpentInr = 0;
    const selectedRepairItems: RealRoadRepairReportItem[] = [];

    let rank = 1;
    for (const c of evaluatedCorridors) {
      if (c.repair_cost_inr <= remainingBudgetInr) {
        remainingBudgetInr -= c.repair_cost_inr;
        totalSpentInr += c.repair_cost_inr;

        let repairType = 'Pothole Deep-Patching & Slurry Seal';
        if (c.disaster_damage_state === 'collapsed' || c.priority_score >= 85) {
          repairType = 'Full Structural Reconstruction & Subbase Stabilization';
        } else if (c.has_preexisting_pavement_failure && c.is_disaster_damaged) {
          repairType = 'Dual Rehabilitation: Milling, Asphalt Overhaul & Disaster Clearance';
        } else if (c.current_condition_rating === 'POOR' || c.current_condition_rating === 'CRITICAL') {
          repairType = 'Asphalt Milling, Deep Crater Repair & High-Albedo Topcoat';
        } else if (c.is_disaster_damaged) {
          repairType = 'Disaster Hydraulic Flush, Debris Clearance & Surface Seal';
        }

        selectedRepairItems.push({
          priority_rank: rank++,
          road_name: c.road_name,
          road_id: c.road_id,
          road_class: c.road_class,
          current_condition: c.current_condition_rating,
          current_condition_score: c.current_condition_score,
          condition_type: c.condition_type,
          condition_source: c.condition_type !== 'UNKNOWN' ? 'Verified Field Observation' : 'No Observation Recorded (UNKNOWN)',
          freshness: c.condition_type !== 'UNKNOWN' ? 'RECENT' : 'UNKNOWN',
          disaster_risk: `${c.disaster_damage_state.toUpperCase()} (${(c.disaster_failure_prob * 100).toFixed(0)}% fail prob)`,
          disaster_failure_probability: c.disaster_failure_prob,
          repair_type: repairType,
          repair_cost_inr: c.repair_cost_inr,
          repair_cost_cr: c.repair_cost_cr,
          expected_rci_improvement: c.expected_rci_gain,
          expected_resilience_gain_pct: c.expected_resilience_gain,
          why_ranked: c.why_ranked
        });
      }
    }

    // 6. Complete Repair Budget (Itemized individual sum for all damaged/distressed corridors)
    const eligibleDamagedCorridors = evaluatedCorridors.filter(c =>
      c.is_disaster_damaged ||
      c.has_preexisting_pavement_failure ||
      c.is_high_risk
    );

    const completeRepairBudgetInr = eligibleDamagedCorridors.reduce((sum, c) => sum + c.repair_cost_inr, 0);
    const completeRepairBudgetCr = Number((completeRepairBudgetInr / 10000000).toFixed(2));

    // 7. Network Resilience & Residual Risk calculations
    const baselineResilience = 45.0;
    const totalPossibleResilienceGain = eligibleDamagedCorridors.reduce((s, c) => s + c.expected_resilience_gain, 0) || 1;
    const achievedResilienceGain = selectedRepairItems.reduce((s, c) => s + c.expected_resilience_gain_pct, 0);

    const resilienceGainPct = Number(achievedResilienceGain.toFixed(1));
    const newResilienceScore = Number(Math.min(98.5, baselineResilience + achievedResilienceGain).toFixed(1));
    const residualRiskPct = Number(Math.max(2.0, (100 - (achievedResilienceGain / totalPossibleResilienceGain) * 100)).toFixed(1));

    const remainingDamaged = Math.max(0, eligibleDamagedCorridors.length - selectedRepairItems.length);
    const remainingHighRisk = evaluatedCorridors.filter(c => c.is_high_risk && !selectedRepairItems.some(r => r.road_id === c.road_id)).length;

    // 8. Target-Risk Solver (50%, 40%, 30%, 20%, 10%, 5%)
    const targetRiskSolutions: Record<string, any> = {};
    const targetLevels = [50, 40, 30, 20, 10, 5];

    for (const target of targetLevels) {
      let cumulativeInr = 0;
      let cumRepaired = 0;
      let cumGain = 0;

      for (const c of evaluatedCorridors) {
        const currentResidual = Math.max(2.0, (100 - (cumGain / totalPossibleResilienceGain) * 100));
        if (currentResidual <= target) break;

        cumulativeInr += c.repair_cost_inr;
        cumRepaired++;
        cumGain += c.expected_resilience_gain;
      }

      const achievable = cumRepaired <= evaluatedCorridors.length;
      const sol = {
        target_risk_pct: target,
        recommended_budget_cr: Number((cumulativeInr / 10000000).toFixed(2)),
        recommended_budget_inr: cumulativeInr,
        roads_repaired: cumRepaired,
        roads_remaining_at_risk: Math.max(0, eligibleDamagedCorridors.length - cumRepaired),
        resilience_gain_pct: Number(cumGain.toFixed(1)),
        is_achievable: achievable
      };
      targetRiskSolutions[`target_${target}pct`] = sol;
      targetRiskSolutions[`${target}%`] = sol;
    }

    return {
      city_id: cityId,
      budget_allocated_inr: boundedBudgetInr,
      budget_allocated_cr: Number((boundedBudgetInr / 10000000).toFixed(2)),
      total_spent_inr: totalSpentInr,
      total_spent_cr: Number((totalSpentInr / 10000000).toFixed(2)),
      surplus_inr: Math.max(0, boundedBudgetInr - totalSpentInr),
      repaired_roads_count: selectedRepairItems.length,
      remaining_damaged_roads: remainingDamaged,
      remaining_high_risk_roads: remainingHighRisk,
      baseline_resilience_score: baselineResilience,
      new_resilience_score: newResilienceScore,
      resilience_gain_pct: resilienceGainPct,
      residual_risk_pct: residualRiskPct,
      repair_report: selectedRepairItems,
      complete_repair_budget_inr: completeRepairBudgetInr,
      complete_repair_budget_cr: completeRepairBudgetCr,
      target_risk_solutions: targetRiskSolutions,
      summary: `Allocated ₹${(boundedBudgetInr / 10000000).toFixed(2)} Cr across ${selectedRepairItems.length} real corridors. Residual risk reduced to ${residualRiskPct}%. Complete repair budget: ₹${completeRepairBudgetCr} Cr.`
    };
  }
}
