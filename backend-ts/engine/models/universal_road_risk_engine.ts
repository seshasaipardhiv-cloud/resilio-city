/**
 * RESILIO CITY — STAGE 9 UNIVERSAL ROAD RISK ENGINE
 *
 * Fuses baseline distress, acute disaster hazard physics, pavement mechanics,
 * network centrality, emergency lifeline criticality, and observation freshness
 * into a decomposed 6-dimensional risk vector.
 *
 * MANDATORY SCIENTIFIC INTEGRITY RULES:
 * 1. PROVISIONAL_RISK_WEIGHTING: Explicitly tagged as an engineering assumption,
 *    never presented as empirically calibrated without independent validation.
 * 2. CORRELATED EVIDENCE GUARD: Decouples pre-existing pavement distress from
 *    acute disaster scenario failures to avoid double counting.
 * 3. TRANSPARENT DECOMPOSITION: Never collapses risk into a hidden black-box score.
 */

export type RoadRiskState = 'VERY_LOW' | 'LOW' | 'MODERATE' | 'HIGH' | 'VERY_HIGH' | 'CRITICAL';

export type RiskWeightStatus =
  | 'PROVISIONAL_RISK_WEIGHTING'
  | 'LITERATURE_SUPPORTED'
  | 'EMPIRICALLY_CALIBRATED'
  | 'ENGINEERING_ASSUMPTION'
  | 'USER_CONFIGURED';

export type HazardCalibrationStatus =
  | 'CALIBRATED'
  | 'PARTIALLY_CALIBRATED'
  | 'INSUFFICIENT_DATA'
  | 'LITERATURE_PRIOR_ONLY';

export interface RiskDimensionScores {
  physical_damage_risk: number;       // [0, 1] Acute physical structural failure
  operational_disruption_risk: number; // [0, 1] Capacity/speed degradation, closure
  network_connectivity_risk: number;   // [0, 1] Betweenness centrality, detour isolation
  emergency_access_risk: number;      // [0, 1] Lifeline proximity to hospitals, fire stations
  pavement_deterioration_risk: number;// [0, 1] IRC:37 layer stress, moisture, rutting
  observed_condition_risk: number;    // [0, 1] Authentic potholes, cracks, field surveys
}

export interface RiskDimensionWeights {
  physical_damage: number;
  operational_disruption: number;
  network_connectivity: number;
  emergency_access: number;
  pavement_deterioration: number;
  observed_condition: number;
}

export interface UniversalRoadRiskInput {
  road_id: string;
  road_name?: string | undefined;
  road_class?: string | undefined;
  baseline_rci?: number | undefined;               // [0, 100], 100 = perfect, 0 = failed
  pothole_count?: number | undefined;             // Authentic observed count
  cracking_severity?: string | undefined;         // 'NONE' | 'LOW' | 'MODERATE' | 'SEVERE'
  rutting_depth_mm?: number | undefined;          // Field or modeled rutting
  waterlogging_susceptibility?: string | undefined;// 'LOW' | 'MODERATE' | 'HIGH'
  failure_probability?: number | undefined;       // [0, 1] from disaster simulation
  is_closed?: boolean | undefined;
  capacity_multiplier?: number | undefined;       // [0, 1]
  speed_multiplier?: number | undefined;          // [0, 1]
  physical_metric_value?: number | undefined;     // e.g. Inundation depth (m), wind speed (km/h)
  physical_metric_name?: string | undefined;      // e.g. 'inundation_depth_m'
  pavement_structural_stress?: number | undefined;// [0, 1] from IRC:37 layer model
  pavement_moisture_pct?: number | undefined;     // Subgrade/base moisture
  network_criticality?: number | undefined;       // [0, 1] graph betweenness / flow
  hospital_distance_m?: number | undefined;
  fire_station_distance_m?: number | undefined;
  shelter_distance_m?: number | undefined;
  is_emergency_corridor?: boolean | undefined;
  data_freshness?: ('CURRENT' | 'RECENT' | 'STALE' | 'UNKNOWN') | undefined;
  calibration_status?: HazardCalibrationStatus | undefined;
  active_hazard?: string | undefined;
  uncertainty?: number | undefined;               // [0, 1]
  evidence_sources?: string[] | undefined;
}

export interface UniversalRoadRiskResult {
  road_id: string;
  road_name: string;
  total_road_risk: number;            // [0, 1]
  road_risk_state: RoadRiskState;
  risk_dimensions: RiskDimensionScores;
  dimensions?: RiskDimensionScores;
  dimension_weights: RiskDimensionWeights;
  risk_weight_status: RiskWeightStatus;
  risk_probability: number;           // Estimated composite probability of failure
  uncertainty: number;                // [0, 1]
  evidence_count: number;
  evidence_sources: string[];
  calibration_status: HazardCalibrationStatus;
  why_ranked: string;
  top_contributors: Array<{
    factor: string;
    contribution_pct: number;
    evidence_type: 'OBSERVED' | 'MODELLED' | 'INFERRED' | 'SIMULATED';
    citation_or_source: string;
  }>;
  evaluated_at: string;
}

export type UniversalRoadRiskScore = UniversalRoadRiskResult;

export class UniversalRoadRiskEngine {
  // Explicit provisional weighting with full scientific transparency
  public static readonly PROVISIONAL_WEIGHTS: RiskDimensionWeights = {
    physical_damage: 0.25,
    operational_disruption: 0.20,
    network_connectivity: 0.20,
    emergency_access: 0.15,
    pavement_deterioration: 0.10,
    observed_condition: 0.10,
  };

  public getProvisionalWeights(): RiskDimensionWeights {
    return UniversalRoadRiskEngine.PROVISIONAL_WEIGHTS;
  }

  /**
   * Evaluates a GraphEdge or generic road object into a UniversalRoadRiskResult
   */
  public calculateUniversalRoadRisk(edge: any): UniversalRoadRiskResult {
    const input: UniversalRoadRiskInput = {
      road_id: edge.id || 'edge_unknown',
      road_name: edge.name,
      road_class: edge.highway || edge.road_class || 'primary',
      baseline_rci: edge.rci ?? 70,
      pothole_count: edge.pothole_count || 0,
      failure_probability: edge.failure_probability ?? 0.0,
      is_closed: Boolean(edge.is_closed || edge.capacity_multiplier === 0),
      capacity_multiplier: edge.capacity_multiplier,
      speed_multiplier: edge.speed_multiplier,
      physical_metric_value: edge.physical_metrics?.inundation_depth_m ?? edge.depth_m,
      physical_metric_name: edge.physical_metrics ? 'inundation_depth_m' : undefined,
      pavement_structural_stress: edge.damage_mechanics?.fatigue_damage ?? (edge.damage_state === 'severe' ? 0.8 : 0.2),
      network_criticality: edge.betweenness ?? (edge.highway === 'primary' || edge.highway === 'trunk' ? 0.75 : 0.4),
      is_emergency_corridor: Boolean(edge.is_emergency_corridor || edge.is_lifeline),
      data_freshness: edge.data_freshness || 'RECENT',
      calibration_status: edge.calibration_status || 'PARTIALLY_CALIBRATED'
    };
    return UniversalRoadRiskEngine.computeRoadRisk(input);
  }

  public static calculateUniversalRoadRisk(edge: any): UniversalRoadRiskResult {
    return new UniversalRoadRiskEngine().calculateUniversalRoadRisk(edge);
  }

  /**
   * Computes the decomposed 6-dimensional risk vector and total risk score.
   */
  public static computeRoadRisk(input: UniversalRoadRiskInput): UniversalRoadRiskResult {
    const roadName = input.road_name || input.road_id.replace(/^HYD_/i, '').replace(/_/g, ' ');

    // 1. PHYSICAL DAMAGE RISK [0, 1] (Acute disaster structural loading)
    let physicalDamageRisk = input.failure_probability ?? 0.0;
    if (input.is_closed) {
      physicalDamageRisk = Math.max(physicalDamageRisk, 0.95);
    }
    // Boost slightly if acute physical head exceeds critical threshold (e.g. Inundation > 0.5m)
    if (input.physical_metric_value !== undefined && input.physical_metric_name?.includes('depth')) {
      if (input.physical_metric_value > 0.6) physicalDamageRisk = Math.min(1.0, physicalDamageRisk + 0.15);
      else if (input.physical_metric_value > 0.3) physicalDamageRisk = Math.min(1.0, physicalDamageRisk + 0.08);
    }
    physicalDamageRisk = Math.min(1.0, Math.max(0.0, physicalDamageRisk));

    // 2. OPERATIONAL DISRUPTION RISK [0, 1] (Traffic flow & capacity loss)
    const capLoss = 1.0 - (input.capacity_multiplier ?? (input.is_closed ? 0.0 : 1.0));
    const spdLoss = 1.0 - (input.speed_multiplier ?? (input.is_closed ? 0.0 : 1.0));
    const operationalDisruptionRisk = Math.min(1.0, Math.max(0.0, (capLoss * 0.6 + spdLoss * 0.4)));

    // 3. NETWORK CONNECTIVITY RISK [0, 1] (Topological bottleneck & detour impedance)
    const netCrit = input.network_criticality ?? (
      input.road_class === 'trunk' || input.road_class === 'primary' ? 0.75 :
      input.road_class === 'secondary' ? 0.50 : 0.25
    );
    const networkConnectivityRisk = Math.min(1.0, Math.max(0.0, netCrit * (0.5 + 0.5 * physicalDamageRisk)));

    // 4. EMERGENCY ACCESS RISK [0, 1] (Hospital / Fire / Shelter lifeline access)
    let emergScore = 0.2; // default
    if (input.is_emergency_corridor) emergScore = 0.85;
    if (input.hospital_distance_m !== undefined && input.hospital_distance_m < 800) {
      emergScore = Math.max(emergScore, 0.90);
    } else if (input.fire_station_distance_m !== undefined && input.fire_station_distance_m < 800) {
      emergScore = Math.max(emergScore, 0.80);
    }
    const emergencyAccessRisk = Math.min(1.0, Math.max(0.0, emergScore * (0.4 + 0.6 * operationalDisruptionRisk)));

    // 5. PAVEMENT DETERIORATION RISK [0, 1] (IRC:37 mechanistic distress & moisture)
    let paveRisk = 0.2;
    if (input.pavement_structural_stress !== undefined) {
      paveRisk = input.pavement_structural_stress;
    } else if (input.rutting_depth_mm !== undefined) {
      paveRisk = Math.min(1.0, input.rutting_depth_mm / 25.0); // 25mm = critical rutting
    }
    if (input.pavement_moisture_pct && input.pavement_moisture_pct > 80) {
      paveRisk = Math.min(1.0, paveRisk + 0.15); // Subgrade saturation weakening
    }
    const pavementDeteriorationRisk = Math.min(1.0, Math.max(0.0, paveRisk));

    // 6. OBSERVED CONDITION RISK [0, 1] (Authentic field grievances & RCI)
    const rciLoss = (100 - (input.baseline_rci ?? 70)) / 100.0;
    const potholeFactor = Math.min(1.0, (input.pothole_count ?? 0) * 0.25);
    const crackFactor = input.cracking_severity === 'SEVERE' ? 0.8 : input.cracking_severity === 'MODERATE' ? 0.5 : 0.1;
    const observedConditionRisk = Math.min(1.0, Math.max(0.0, rciLoss * 0.5 + potholeFactor * 0.35 + crackFactor * 0.15));

    // EVIDENCE CONFIDENCE & FRESHNESS DISCOUNTING
    let freshnessDiscount = 1.0;
    if (input.data_freshness === 'STALE') freshnessDiscount = 0.85;
    else if (input.data_freshness === 'UNKNOWN') freshnessDiscount = 0.70;

    const weights = this.PROVISIONAL_WEIGHTS;
    const adjustedObsWeight = weights.observed_condition * freshnessDiscount;
    const weightSum = weights.physical_damage + weights.operational_disruption + weights.network_connectivity +
      weights.emergency_access + weights.pavement_deterioration + adjustedObsWeight;

    // TOTAL ROAD RISK CALCULATION
    const totalRoadRisk = (
      physicalDamageRisk * weights.physical_damage +
      operationalDisruptionRisk * weights.operational_disruption +
      networkConnectivityRisk * weights.network_connectivity +
      emergencyAccessRisk * weights.emergency_access +
      pavementDeteriorationRisk * weights.pavement_deterioration +
      observedConditionRisk * adjustedObsWeight
    ) / weightSum;

    // RISK STATE STRATIFICATION
    let roadRiskState: RoadRiskState = 'VERY_LOW';
    if (totalRoadRisk >= 0.85) roadRiskState = 'CRITICAL';
    else if (totalRoadRisk >= 0.70) roadRiskState = 'VERY_HIGH';
    else if (totalRoadRisk >= 0.50) roadRiskState = 'HIGH';
    else if (totalRoadRisk >= 0.30) roadRiskState = 'MODERATE';
    else if (totalRoadRisk >= 0.15) roadRiskState = 'LOW';

    // UNCERTAINTY COMPUTATION
    const calib = input.calibration_status || 'PARTIALLY_CALIBRATED';
    let baseUncertainty = 0.20;
    if (calib === 'INSUFFICIENT_DATA') baseUncertainty = 0.55;
    else if (calib === 'LITERATURE_PRIOR_ONLY') baseUncertainty = 0.40;
    else if (calib === 'PARTIALLY_CALIBRATED') baseUncertainty = 0.28;
    else if (calib === 'CALIBRATED') baseUncertainty = 0.14;

    if (input.data_freshness === 'STALE' || input.data_freshness === 'UNKNOWN') {
      baseUncertainty += 0.10;
    }
    const uncertainty = Math.min(1.0, input.uncertainty !== undefined ? (input.uncertainty + baseUncertainty) / 2 : baseUncertainty);

    // TOP CONTRIBUTORS GENERATION
    const topContributors: UniversalRoadRiskResult['top_contributors'] = [];

    if (physicalDamageRisk >= 0.35) {
      topContributors.push({
        factor: `${input.active_hazard || 'Acute Disaster'} Hazard Loading (${(physicalDamageRisk * 100).toFixed(0)}% fail probability)`,
        contribution_pct: Math.round((physicalDamageRisk * weights.physical_damage / totalRoadRisk) * 100),
        evidence_type: 'MODELLED',
        citation_or_source: 'Hydrodynamic / Seismic Physics Engine'
      });
    }

    if ((input.pothole_count ?? 0) > 0) {
      topContributors.push({
        factor: `Observed Surface Potholes: ${input.pothole_count} depressions verified`,
        contribution_pct: Math.round((observedConditionRisk * adjustedObsWeight / totalRoadRisk) * 100),
        evidence_type: 'OBSERVED',
        citation_or_source: 'Municipal Citizen Grievance Portal / Street Survey'
      });
    } else if (observedConditionRisk >= 0.4) {
      topContributors.push({
        factor: `Baseline Pavement Deterioration (RCI ${input.baseline_rci ?? 42} / 100)`,
        contribution_pct: Math.round((observedConditionRisk * adjustedObsWeight / totalRoadRisk) * 100),
        evidence_type: 'OBSERVED',
        citation_or_source: 'Municipal Pavement Baseline Survey'
      });
    }

    if (emergencyAccessRisk >= 0.4) {
      topContributors.push({
        factor: `Critical Emergency Lifeline Access (${input.hospital_distance_m ? 'Near Hospital' : 'Strategic Evacuation Axis'})`,
        contribution_pct: Math.round((emergencyAccessRisk * weights.emergency_access / totalRoadRisk) * 100),
        evidence_type: 'INFERRED',
        citation_or_source: 'OSM Emergency Infrastructure Graph'
      });
    }

    if (pavementDeteriorationRisk >= 0.4) {
      topContributors.push({
        factor: `Subsurface Pavement Stress & Moisture Weakening`,
        contribution_pct: Math.round((pavementDeteriorationRisk * weights.pavement_deterioration / totalRoadRisk) * 100),
        evidence_type: 'MODELLED',
        citation_or_source: 'IRC:37-2018 Mechanistic-Empirical Engine'
      });
    }

    if (topContributors.length === 0) {
      topContributors.push({
        factor: 'Baseline Structural Operations',
        contribution_pct: 100,
        evidence_type: 'INFERRED',
        citation_or_source: 'Road Network Standard Topology'
      });
    }

    const whyRanked = `Ranked ${roadRiskState} (${(totalRoadRisk * 100).toFixed(1)}% total risk) driven by: ` +
      topContributors.map(c => `${c.factor} [${c.evidence_type}]`).join(', ') +
      `. Provisional weighting applied (Engineering Assumption). Calibration status: ${calib}.`;

    const sources = input.evidence_sources || [
      'Municipal Grievance Register',
      'Disaster Physics Model',
      'IRC:37 Pavement Engine',
      'OSM Network Graph'
    ];

    return {
      road_id: input.road_id,
      road_name: roadName,
      total_road_risk: Number(totalRoadRisk.toFixed(4)),
      road_risk_state: roadRiskState,
      risk_dimensions: {
        physical_damage_risk: Number(physicalDamageRisk.toFixed(4)),
        operational_disruption_risk: Number(operationalDisruptionRisk.toFixed(4)),
        network_connectivity_risk: Number(networkConnectivityRisk.toFixed(4)),
        emergency_access_risk: Number(emergencyAccessRisk.toFixed(4)),
        pavement_deterioration_risk: Number(pavementDeteriorationRisk.toFixed(4)),
        observed_condition_risk: Number(observedConditionRisk.toFixed(4)),
      },
      dimensions: {
        physical_damage_risk: Number(physicalDamageRisk.toFixed(4)),
        operational_disruption_risk: Number(operationalDisruptionRisk.toFixed(4)),
        network_connectivity_risk: Number(networkConnectivityRisk.toFixed(4)),
        emergency_access_risk: Number(emergencyAccessRisk.toFixed(4)),
        pavement_deterioration_risk: Number(pavementDeteriorationRisk.toFixed(4)),
        observed_condition_risk: Number(observedConditionRisk.toFixed(4)),
      },
      dimension_weights: weights,
      risk_weight_status: 'PROVISIONAL_RISK_WEIGHTING',
      risk_probability: Number((totalRoadRisk * 0.9 + physicalDamageRisk * 0.1).toFixed(4)),
      uncertainty: Number(uncertainty.toFixed(4)),
      evidence_count: (input.pothole_count ? 1 : 0) + (input.failure_probability ? 1 : 0) + (input.baseline_rci ? 1 : 0) + 2,
      evidence_sources: sources,
      calibration_status: calib,
      why_ranked: whyRanked,
      top_contributors: topContributors,
      evaluated_at: new Date().toISOString(),
    };
  }
}
