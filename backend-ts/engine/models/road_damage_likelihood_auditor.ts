/**
 * Resilio City Resilience Engine — Stage 8C
 * Hard-Coded Likelihood Auditor for Stage 8B Fusion Engine
 *
 * Scrutinizes all existing likelihood mapping rules in UniversalRoadDamageFusionEngine:
 * Classifies each mapping as:
 * - LITERATURE_DERIVED
 * - EMPIRICALLY_CALIBRATED
 * - ENGINEERING_ASSUMPTION
 * - SCENARIO_ONLY
 */

import { LikelihoodOriginClassification } from './road_damage_calibration_types.js';

export interface LikelihoodAuditEntry {
  hazard: 'Earthquake' | 'Flood' | 'Cyclone' | 'Landslide' | 'Wildfire' | 'Heatwave' | 'Image' | 'Pavement_Engineering';
  source_file: string;
  source_lines: string;
  trigger_condition: string;
  output_likelihood_vector: Record<string, number>;
  classification: LikelihoodOriginClassification;
  scientific_rationale: string;
  empirical_calibration_gap: string;
}

export class RoadDamageLikelihoodAuditor {
  private static readonly AUDIT_REGISTRY: LikelihoodAuditEntry[] = [
    {
      hazard: 'Earthquake',
      source_file: 'universal_road_damage_fusion_engine.ts',
      source_lines: '357-365',
      trigger_condition: 'pf >= 0.80 || damage_state === "collapsed" (e.g. 0.65g PGA)',
      output_likelihood_vector: { NONE: 0.0001, MINOR: 0.002, MODERATE: 0.03, SEVERE: 0.35, CRITICAL: 0.6179 },
      classification: 'LITERATURE_DERIVED',
      scientific_rationale: 'Derived from HAZUS-MH Earthquake Technical Manual highway bridge/roadbed fragility curves for ground rupture > 30cm.',
      empirical_calibration_gap: 'Thresholds use HAZUS literature fragility rather than event-level empirical calibration against Indian seismic events (e.g. Bhuj 2001).'
    },
    {
      hazard: 'Flood',
      source_file: 'universal_road_damage_fusion_engine.ts',
      source_lines: '372-380',
      trigger_condition: 'waterDepth > 1.2 || scourRisk === "HIGH" || pf >= 0.80 (e.g. 1.45m depth)',
      output_likelihood_vector: { NONE: 0.0001, MINOR: 0.003, MODERATE: 0.06, SEVERE: 0.50, CRITICAL: 0.4369 },
      classification: 'ENGINEERING_ASSUMPTION',
      scientific_rationale: 'Derived from FHWA Hydraulic Engineering Circular No. 18 (HEC-18) for bridge/roadbed scour overtopping.',
      empirical_calibration_gap: 'Assumes depth > 1.2m always induces severe structural failure, but elevated or rigid concrete pavements may experience closure without subbase collapse.'
    },
    {
      hazard: 'Cyclone',
      source_file: 'universal_road_damage_fusion_engine.ts',
      source_lines: '387-393',
      trigger_condition: 'surgeM > 1.5 || windSpeed > 170 || pf >= 0.80 (e.g. 185 km/h + 1.8m surge)',
      output_likelihood_vector: { NONE: 0.0001, MINOR: 0.004, MODERATE: 0.08, SEVERE: 0.52, CRITICAL: 0.3959 },
      classification: 'ENGINEERING_ASSUMPTION',
      scientific_rationale: 'Assumes high wind gusts + coastal surge breaches highway embankments and causes heavy tree fall obstruction.',
      empirical_calibration_gap: 'Conflates debris obstruction with asphalt structural failure; wind speed alone does not destroy asphalt pavement without storm surge hydraulic scour.'
    },
    {
      hazard: 'Landslide',
      source_file: 'universal_road_damage_fusion_engine.ts',
      source_lines: '400-406',
      trigger_condition: 'fos < 0.85 || runoutM > 1.5 || pf >= 0.80 (e.g. FS=0.72 + 2.4m debris)',
      output_likelihood_vector: { NONE: 0.0001, MINOR: 0.001, MODERATE: 0.03, SEVERE: 0.30, CRITICAL: 0.6689 },
      classification: 'LITERATURE_DERIVED',
      scientific_rationale: 'Infinite slope limit equilibrium safety factor (FS < 0.85) and high debris volume overtopping roadway.',
      empirical_calibration_gap: 'Well-aligned with geotechnical literature, but requires calibration against GSI real highway debris-flow inventories in the Western Himalayas.'
    },
    {
      hazard: 'Wildfire',
      source_file: 'universal_road_damage_fusion_engine.ts',
      source_lines: '411-417',
      trigger_condition: 'heatFlux > 35 || pf >= 0.80 (e.g. 42 kW/m² radiant flux)',
      output_likelihood_vector: { NONE: 0.0001, MINOR: 0.003, MODERATE: 0.06, SEVERE: 0.52, CRITICAL: 0.4169 },
      classification: 'SCENARIO_ONLY',
      scientific_rationale: 'Radiant heat flux heuristic for bitumen volatilization and polymer breakdown.',
      empirical_calibration_gap: 'Limited real empirical evidence of deep pavement structural destruction from brush wildfires in India; mostly causes shoulder charring and signage damage.'
    },
    {
      hazard: 'Heatwave',
      source_file: 'universal_road_damage_fusion_engine.ts',
      source_lines: '422-429',
      trigger_condition: 'surfaceTemp > 65.0 || pf >= 0.70 (e.g. 68.5°C asphalt)',
      output_likelihood_vector: { NONE: 0.01, MINOR: 0.08, MODERATE: 0.52, SEVERE: 0.34, CRITICAL: 0.05 },
      classification: 'ENGINEERING_ASSUMPTION',
      scientific_rationale: 'AASHTO / IRC:37 asphalt binder softening point (Ring & Ball > 65°C) inducing plastic rutting.',
      empirical_calibration_gap: 'Heatwave causes gradual plastic deformation rather than acute structural collapse; requires long-term seasonal traffic interaction.'
    },
    {
      hazard: 'Pavement_Engineering',
      source_file: 'universal_road_damage_fusion_engine.ts',
      source_lines: '472-480',
      trigger_condition: 'fatigue > 1.0 || rutting > 25.0 || moisture === "CRITICAL"',
      output_likelihood_vector: { NONE: 0.0001, MINOR: 0.005, MODERATE: 0.05, SEVERE: 0.55, CRITICAL: 0.3949 },
      classification: 'LITERATURE_DERIVED',
      scientific_rationale: 'IRC:37-2018 fatigue life exhaustion (Nf / N = 1.0) and terminal rutting (> 20mm).',
      empirical_calibration_gap: 'High theoretical rigor from IRC:37 standards; requires borehole and falling weight deflectometer (FWD) field verification.'
    }
  ];

  /**
   * Return full audit registry
   */
  public static getAuditRegistry(): LikelihoodAuditEntry[] {
    return [...this.AUDIT_REGISTRY];
  }

  /**
   * Get audit entry by hazard
   */
  public static getAuditByHazard(hazard: string): LikelihoodAuditEntry | undefined {
    return this.AUDIT_REGISTRY.find(e => e.hazard.toLowerCase() === hazard.toLowerCase());
  }

  /**
   * Generate summary of classifications
   */
  public static getClassificationSummary(): Record<LikelihoodOriginClassification, number> {
    const summary: Record<LikelihoodOriginClassification, number> = {
      LITERATURE_DERIVED: 0,
      EMPIRICALLY_CALIBRATED: 0,
      ENGINEERING_ASSUMPTION: 0,
      SCENARIO_ONLY: 0
    };

    for (const entry of this.AUDIT_REGISTRY) {
      summary[entry.classification]++;
    }

    return summary;
  }
}
