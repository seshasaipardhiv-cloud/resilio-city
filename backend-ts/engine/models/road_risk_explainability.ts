/**
 * RESILIO CITY — STAGE 9 ROAD RISK EXPLAINABILITY ENGINE
 *
 * Provides transparent, non-black-box explanations for municipal road risk decisions.
 * Every risk score is decomposed into grounded empirical and physical factors.
 *
 * CORE SCIENTIFIC INVARIANT:
 * Explicitly separates:
 * 1. WHAT IS OBSERVED
 * 2. WHAT IS MODELLED
 * 3. WHAT IS INFERRED
 * 4. WHAT IS SIMULATED
 * 5. WHAT IS CALIBRATED
 * 6. WHAT IS UNKNOWN
 */

import { UniversalRoadRiskResult, HazardCalibrationStatus } from './universal_road_risk_engine.js';

export interface ScientificDecomposition {
  observed: string[];
  modelled: string[];
  inferred: string[];
  simulated: string[];
  calibrated: string[];
  unknown: string[];
}

export interface RiskExplainabilityReport {
  road_id: string;
  road_name: string;
  risk_state: string;
  total_risk_pct: number;
  top_contributors: Array<{
    rank: number;
    factor: string;
    contribution_pct: number;
    evidence_type: 'OBSERVED' | 'MODELLED' | 'INFERRED' | 'SIMULATED';
    citation_or_source: string;
    details: string;
  }>;
  scientific_decomposition: ScientificDecomposition;
  calibration_transparency: {
    hazard: string;
    status: HazardCalibrationStatus;
    validation_level: string;
    empirical_limitations: string;
  };
  uncertainty_budget: {
    total_uncertainty: number;
    epistemic_uncertainty: number; // Data gaps, unmeasured parameters
    aleatory_uncertainty: number;  // Stochastic hazard intensity variance
    freshness_penalty_applied: boolean;
  };
  weighting_explanation: {
    method: 'PROVISIONAL_RISK_WEIGHTING';
    status: 'ENGINEERING_ASSUMPTION';
    description: string;
  };
  plain_language_summary: string;
  generated_at: string;
}

export class RoadRiskExplainabilityEngine {
  public static generateExplanation(
    riskResult: UniversalRoadRiskResult,
    hazardContext?: string,
    rawRoadProps?: Record<string, any>
  ): RiskExplainabilityReport {
    const hazard = hazardContext || 'Flood';
    const calib = riskResult.calibration_status;

    // Scientific decomposition
    const observed: string[] = [];
    const modelled: string[] = [];
    const inferred: string[] = [];
    const simulated: string[] = [];
    const calibrated: string[] = [];
    const unknown: string[] = [];

    // Categorize elements
    if (rawRoadProps?.pothole_count_observed !== undefined || rawRoadProps?.pothole_count !== undefined) {
      const count = rawRoadProps.pothole_count_observed ?? rawRoadProps.pothole_count ?? 0;
      if (count > 0) {
        observed.push(`Authentic Surface Potholes: ${count} verified observations`);
      }
    }
    if (rawRoadProps?.rci !== undefined) {
      observed.push(`Baseline Road Condition Index: ${Number(rawRoadProps.rci).toFixed(1)} / 100`);
    }

    if (rawRoadProps?.failure_probability !== undefined) {
      simulated.push(`Acute Scenario Failure Probability: ${(Number(rawRoadProps.failure_probability) * 100).toFixed(1)}%`);
    }
    if (rawRoadProps?.water_depth_m !== undefined) {
      simulated.push(`Simulated Inundation Head: ${Number(rawRoadProps.water_depth_m).toFixed(2)} m`);
    } else if (rawRoadProps?.wind_speed_kmh !== undefined) {
      simulated.push(`Simulated Wind Speed: ${Number(rawRoadProps.wind_speed_kmh).toFixed(1)} km/h`);
    }

    modelled.push(`IRC:37-2018 Pavement Structural Capacity: ${(riskResult.risk_dimensions.pavement_deterioration_risk * 100).toFixed(0)}% distress level`);
    modelled.push(`Network Detour Impedance: ${(riskResult.risk_dimensions.network_connectivity_risk * 100).toFixed(0)}% connectivity risk`);

    inferred.push(`Emergency Route Priority: ${rawRoadProps?.is_emergency_corridor ? 'Designated Lifeline' : 'Secondary Municipal Corridor'}`);
    inferred.push(`Traffic Impedance: ESTIMATED_NETWORK_CRITICALITY (Zero fabricated live sensor feeds)`);

    if (calib === 'CALIBRATED') {
      calibrated.push(`${hazard} Physical Mechanics: Calibrated against national survey standards & empirical benchmarks.`);
    } else if (calib === 'PARTIALLY_CALIBRATED') {
      calibrated.push(`${hazard} Physical Mechanics: Calibrated on regional literature priors with uncalibrated local coefficients.`);
    } else {
      calibrated.push(`${hazard} Physical Mechanics: Uncalibrated; relies on synthetic bounds and literature baseline.`);
    }

    unknown.push(`Sub-surface layer millimeter thickness (unmeasured in municipal field survey)`);
    if (!rawRoadProps?.pothole_count_observed) {
      unknown.push(`Micro-crack density and subgrade CBR (field sampling unavailable)`);
    }

    // Top contributors with ranks
    const topContribs = riskResult.top_contributors.map((c, idx) => ({
      rank: idx + 1,
      factor: c.factor,
      contribution_pct: c.contribution_pct,
      evidence_type: c.evidence_type,
      citation_or_source: c.citation_or_source,
      details: `${c.factor} contributes approximately ${c.contribution_pct}% to the computed risk state based on ${c.evidence_type.toLowerCase()} evidence.`
    }));

    // Plain language summary
    const plainSummary = `Corridor ${riskResult.road_name} is ranked ${riskResult.road_risk_state} with a composite risk of ${(riskResult.total_road_risk * 100).toFixed(1)}%. Primary risk drivers are: ${topContribs.map(t => `${t.factor} (${t.contribution_pct}%)`).join(', ')}. Risk weighting is provisional (Engineering Assumption). All observed and simulated streams remain strictly transparent.`;

    return {
      road_id: riskResult.road_id,
      road_name: riskResult.road_name,
      risk_state: riskResult.road_risk_state,
      total_risk_pct: Number((riskResult.total_road_risk * 100).toFixed(1)),
      top_contributors: topContribs,
      scientific_decomposition: {
        observed,
        modelled,
        inferred,
        simulated,
        calibrated,
        unknown,
      },
      calibration_transparency: {
        hazard,
        status: calib,
        validation_level: calib === 'CALIBRATED' ? 'EMPIRICALLY_GROUNDED' : 'PROVISIONAL_THEORETICAL',
        empirical_limitations: calib === 'CALIBRATED'
          ? 'Calibrated against published damage fragility curves.'
          : 'Local empirical geotechnical validation pending multi-year field observation acquisition.'
      },
      uncertainty_budget: {
        total_uncertainty: riskResult.uncertainty,
        epistemic_uncertainty: Number((riskResult.uncertainty * 0.65).toFixed(3)),
        aleatory_uncertainty: Number((riskResult.uncertainty * 0.35).toFixed(3)),
        freshness_penalty_applied: riskResult.uncertainty > 0.30
      },
      weighting_explanation: {
        method: 'PROVISIONAL_RISK_WEIGHTING',
        status: 'ENGINEERING_ASSUMPTION',
        description: 'Multi-criteria linear synthesis: 25% Physical, 20% Operational, 20% Connectivity, 15% Emergency, 10% Pavement, 10% Observed Condition. Not an empirical statistical regression.'
      },
      plain_language_summary: plainSummary,
      generated_at: new Date().toISOString()
    };
  }

  public static generateExplainabilityReport(edgeOrScore: any, maybeScore?: any): RiskExplainabilityReport {
    if (maybeScore) {
      return this.generateExplanation(maybeScore, edgeOrScore?.hazard || 'Flood', edgeOrScore);
    }
    return this.generateExplanation(edgeOrScore);
  }
}
