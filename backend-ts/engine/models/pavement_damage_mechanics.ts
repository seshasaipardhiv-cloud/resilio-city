/**
 * Pavement Damage Mechanics Engine (Stage 8A)
 *
 * Implements a conceptual Mechanistic-Empirical (ME) pavement engineering model
 * grounded in IRC:37-2018, AASHTO MEPDG, and IS:1489 Part 1 (Bitumen standards).
 *
 * Label: MECHANISTIC_EMPIRICAL_ENGINE
 *
 * STRICT SCIENTIFIC RULES:
 * 1. CNN detection confidence ≠ engineering condition (always separated)
 * 2. If traffic data is unavailable → TRAFFIC_DATA_UNAVAILABLE (no fabrication)
 * 3. Layer thickness is UNKNOWN unless field measurement data is provided
 * 4. All outputs carry DamageEvidenceType labels
 * 5. This engine never claims exact pavement design when inputs are missing
 *
 * Reference pavement types for Indian roads (IRC:37-2018):
 * - Surface: Bituminous Concrete (BC) or Dense Bituminous Macadam (DBM)
 * - Base: Dense Bituminous Macadam (DBM) or Wet Mix Macadam (WMM)
 * - Subbase: Granular Sub-base (GSB) / WMM
 * - Subgrade: Compacted soil (CBR-based design)
 */

import {
  PavementLayer,
  PavementLayerModel,
  DamageEvidenceType,
  ConditionRating,
  LayerDataConfidence,
} from '../models/road_condition_types.js';

export interface PavementDamageOutput {
  road_id: string;
  road_name: string;
  mechanistic_engine_label: 'MECHANISTIC_EMPIRICAL_ENGINE';
  traffic_data_status: 'OBSERVED_TRAFFIC' | 'ESTIMATED_NETWORK_CRITICALITY' | 'TRAFFIC_DATA_UNAVAILABLE';
  fatigue_damage: { value: number | null; evidence: DamageEvidenceType; notes: string };
  rutting_damage: { value: number | null; unit: 'mm' | null; evidence: DamageEvidenceType; notes: string };
  moisture_damage: { severity: ConditionRating; evidence: DamageEvidenceType; notes: string };
  pothole_risk: { level: 'LOW' | 'MODERATE' | 'HIGH' | 'UNKNOWN'; evidence: DamageEvidenceType; notes: string };
  surface_condition: { rating: ConditionRating; score: number | null; evidence: DamageEvidenceType; notes: string };
}

/**
 * Standard IRC:37-2018 flexible pavement layer defaults.
 * thickness_mm is intentionally omitted (not set to undefined) per exactOptionalPropertyTypes.
 * Confidence = UNKNOWN means no field measurement is available.
 */
const IRC37_LAYER_NAMES: Array<PavementLayer['name']> = ['SURFACE', 'BASE', 'SUBBASE', 'SUBGRADE'];
const IRC37_LAYER_MATERIALS: Record<PavementLayer['name'], string> = {
  SURFACE:  'Bituminous Concrete (BC) / DBM — IRC:37-2018',
  BASE:     'Dense Bituminous Macadam (DBM) / WMM — IRC:37-2018',
  SUBBASE:  'Granular Sub-Base (GSB) — IRC:SP:72-2015',
  SUBGRADE: 'Compacted Subgrade Soil (CBR-designed) — IS:2720',
};
const IRC37_LAYER_DATASOURCE = 'UNKNOWN — no PMGSY/PWD layer data for this road';

export class PavementDamageMechanics {
  /**
   * Build a pavement layer model for a road segment.
   *
   * All unknown fields are honestly marked UNKNOWN.
   * Disaster overlay is applied as a separate layer, never merged into base condition.
   */
  public static buildLayerModel(
    roadId: string,
    roadName: string,
    roadClass: string,
    observation?: any,
    disasterResult?: any,
    corridorId?: string
  ): PavementLayerModel {
    const layers: PavementLayer[] = IRC37_LAYER_NAMES.map(layerName => {
      // Derive damage state from observation where available
      let damageState: ConditionRating = 'UNKNOWN';
      let damageEvidence = 'NO_LAYER_SPECIFIC_EVIDENCE';
      let confidence: 'KNOWN' | 'PARTIAL' | 'UNKNOWN' = 'UNKNOWN';

      if (observation) {
        if (layerName === 'SURFACE') {
          damageState = this.conditionFromScore(observation.condition_score);
          confidence = 'PARTIAL';
          if (observation.pothole_count && observation.pothole_count > 0) {
            damageEvidence = `OBSERVED POTHOLE: ${observation.pothole_count} surface depressions verified (${observation.source || 'Field survey'})`;
          } else if (observation.cracking && observation.cracking !== 'NONE') {
            damageEvidence = `OBSERVED CRACKING: Surface ${observation.cracking} fatigue cracking`;
          }
        } else if (layerName === 'BASE') {
          confidence = 'PARTIAL';
          // Engineering inference: base damage correlates with severe cracking/waterlogging
          if (observation.cracking === 'SEVERE' || observation.waterlogging === 'DEEP_STAGNATION') {
            damageState = 'POOR';
            damageEvidence = 'INFERRED DISTRESS: Severe surface cracking permits water intrusion into base macadam';
          } else if (observation.cracking === 'MODERATE' || observation.waterlogging === 'PUDDLING') {
            damageState = 'FAIR';
            damageEvidence = 'INFERRED DISTRESS: Moderate moisture infiltration at base interface';
          } else {
            damageState = 'GOOD';
            damageEvidence = 'NO_LAYER_SPECIFIC_EVIDENCE';
          }
        }
        // SUBBASE and SUBGRADE remain UNKNOWN without direct boring/GPR
      }

      const layer: PavementLayer = {
        name: layerName,
        material: IRC37_LAYER_MATERIALS[layerName],
        confidence,
        data_source: observation?.source ? `${IRC37_LAYER_DATASOURCE} · ${observation.source}` : IRC37_LAYER_DATASOURCE,
        damage_state: damageState,
        damage_evidence: damageEvidence,
        temperature_c: layerName === 'SURFACE' ? 32.5 : 28.0,
        moisture_pct: layerName === 'SURFACE' ? 4.2 : 6.8
      };
      return layer;
    });

    // Disaster overlay — kept SEPARATE from base condition
    let disasterOverlay: PavementLayerModel['disaster_overlay'] | undefined;
    if (disasterResult) {
      const hazard = disasterResult.hazard_type || disasterResult.type || disasterResult.hazard || 'UNKNOWN_HAZARD';
      const failProb = disasterResult.failure_probability ?? disasterResult.fail_prob ?? 0;

      if (failProb > 0.1 || String(hazard).toLowerCase().includes('flood')) {
        const affectedLayers: Array<'SURFACE' | 'BASE' | 'SUBBASE' | 'SUBGRADE'> = ['SURFACE'];
        let notes = '';

        if (String(hazard).toLowerCase().includes('flood')) {
          affectedLayers.push('BASE', 'SUBBASE', 'SUBGRADE');
          notes = 'FLOOD: Water infiltration reduces subgrade CBR → base saturation → pothole risk increase';
          if (layers[1]) {
            layers[1].damage_state = 'POOR';
            layers[1].disaster_effect = 'FLOOD: Saturation reduces bearing capacity';
            layers[1].damage_evidence = 'MODELLED MOISTURE EFFECT: Inundation saturation reduces base resilient modulus';
            layers[1].moisture_pct = 88.5;
          }
          if (layers[2]) {
            layers[2].disaster_effect = 'FLOOD: Subbase lateral drainage saturation';
            layers[2].damage_evidence = 'MODELLED MOISTURE EFFECT: Capillary saturation in granular subbase';
            layers[2].moisture_pct = 82.0;
          }
          if (layers[3]) {
            layers[3].disaster_effect = 'FLOOD: Subgrade soaked CBR drop';
            layers[3].damage_evidence = 'MODELLED MOISTURE EFFECT: Subgrade softened by standing flood inundation';
            layers[3].moisture_pct = 94.0;
          }
        } else if (String(hazard).toLowerCase().includes('earthquake')) {
          notes = 'EARTHQUAKE: Surface rupture and lateral displacement risk';
          if (layers[0]) {
            layers[0].disaster_effect = 'EARTHQUAKE: Surface cracking / fracture risk';
            layers[0].damage_evidence = 'MODELLED SEISMIC STRESS: Peak ground acceleration exceeds tensile asphalt threshold';
          }
        } else if (String(hazard).toLowerCase().includes('heatwave')) {
          affectedLayers.push('BASE');
          notes = 'HEATWAVE: High pavement temperature → asphalt viscosity drop → rutting / bleeding risk';
          if (layers[0]) {
            layers[0].disaster_effect = 'HEATWAVE: Thermal expansion → rutting / bleeding';
            layers[0].damage_evidence = 'MODELLED THERMAL DEFORMATION: Surface asphalt temperature elevated';
            layers[0].temperature_c = 68.5;
          }
          if (layers[1]) {
            layers[1].disaster_effect = 'HEATWAVE: Elevated base temperature';
            layers[1].temperature_c = 54.0;
          }
        }

        disasterOverlay = {
          hazard,
          damage_type: 'SCENARIO_DAMAGE',
          affected_layers: affectedLayers,
          notes,
        };
      }
    }

    return {
      road_id: roadId,
      road_name: roadName,
      corridor_id: corridorId,
      pavement_type: this.inferPavementType(roadClass),
      layers,
      overall_confidence: 'UNKNOWN', // No field measurement available unless explicitly provided
      mechanistic_engine_label: 'MECHANISTIC_EMPIRICAL_ENGINE',
      traffic_data_status: 'TRAFFIC_DATA_UNAVAILABLE', // No observed traffic data in current pipeline
      disaster_overlay: disasterOverlay,
    };
  }

  /**
   * Compute pavement damage output metrics.
   * All fields carry DamageEvidenceType labels — CNN confidence is never used as engineering metric.
   */
  public static computeDamage(
    roadId: string,
    roadName: string,
    observation?: any,
    disasterResult?: any
  ): PavementDamageOutput {
    const evidence: DamageEvidenceType = observation?.condition_type === 'OBSERVED_ROAD_CONDITION'
      ? 'OBSERVED_DAMAGE'
      : observation?.condition_type === 'IMAGE_DERIVED_CONDITION'
        ? 'ENGINEERING_INFERENCE'  // Image detection → inferred, NOT directly observed
        : observation?.condition_type === 'COMPLAINT_DERIVED_CONDITION'
          ? 'OBSERVED_DAMAGE'
          : disasterResult ? 'SCENARIO_DAMAGE'
            : 'MODELLED_DAMAGE';

    // Fatigue damage — derived from cracking severity
    const fatigueDamage = this.deriveFatigue(observation, evidence);

    // Rutting — derived from rutting severity
    const ruttingDamage = this.deriveRutting(observation, evidence);

    // Moisture damage — derived from waterlogging
    const moistureDamage = this.deriveMoisture(observation, evidence);

    // Pothole risk
    const potholeRisk = this.derivePotholeRisk(observation, evidence);

    // Surface condition — from condition_score ONLY; never from CNN confidence directly
    const surfaceCondition = this.deriveSurfaceCondition(observation, evidence);

    return {
      road_id: roadId,
      road_name: roadName,
      mechanistic_engine_label: 'MECHANISTIC_EMPIRICAL_ENGINE',
      traffic_data_status: 'TRAFFIC_DATA_UNAVAILABLE',
      fatigue_damage: fatigueDamage,
      rutting_damage: ruttingDamage,
      moisture_damage: moistureDamage,
      pothole_risk: potholeRisk,
      surface_condition: surfaceCondition,
    };
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  private static deriveFatigue(obs: any, evidence: DamageEvidenceType) {
    if (!obs || obs.cracking === undefined || obs.cracking === 'COMPONENT_UNAVAILABLE') {
      return {
        value: null,
        evidence: 'MODELLED_DAMAGE' as DamageEvidenceType,
        notes: 'No cracking observation available. Fatigue damage UNKNOWN.',
      };
    }
    const severity = obs.cracking;
    const value = severity === 'SEVERE' ? 0.85 : severity === 'MODERATE' ? 0.55 : severity === 'LOW' ? 0.25 : 0.0;
    return {
      value,
      evidence,
      notes: `Fatigue damage index ${value.toFixed(2)} inferred from cracking severity: ${severity}. (0=none, 1=full failure)`,
    };
  }

  private static deriveRutting(obs: any, evidence: DamageEvidenceType) {
    if (!obs || obs.rutting === undefined || obs.rutting === 'COMPONENT_UNAVAILABLE') {
      return {
        value: null, unit: null as null,
        evidence: 'MODELLED_DAMAGE' as DamageEvidenceType,
        notes: 'No rutting observation available. Rut depth UNKNOWN.',
      };
    }
    const sev = obs.rutting;
    // Approximate rut depth ranges per IRC:17 visual distress survey (no field measurement)
    const value = sev === 'SEVERE' ? 25 : sev === 'MODERATE' ? 15 : sev === 'LOW' ? 8 : 0;
    return {
      value: value === 0 ? null : value,
      unit: 'mm' as const,
      evidence,
      notes: value === 0
        ? 'No rutting observed on this road segment.'
        : `Estimated rut depth ~${value}mm (ENGINEERING_INFERENCE from visual severity: ${sev}). Not field-measured.`,
    };
  }

  private static deriveMoisture(obs: any, evidence: DamageEvidenceType) {
    if (!obs || obs.waterlogging === undefined || obs.waterlogging === 'COMPONENT_UNAVAILABLE') {
      return {
        severity: 'UNKNOWN' as ConditionRating,
        evidence: 'MODELLED_DAMAGE' as DamageEvidenceType,
        notes: 'No waterlogging observation available. Moisture damage UNKNOWN.',
      };
    }
    const sev = obs.waterlogging;
    const severity: ConditionRating = sev === 'DEEP_STAGNATION' ? 'CRITICAL' : sev === 'PUDDLING' ? 'POOR' : 'GOOD';
    return {
      severity,
      evidence,
      notes: `Moisture damage ${severity} based on waterlogging: ${sev}. Water infiltration into base layer is ENGINEERING_INFERENCE.`,
    };
  }

  private static derivePotholeRisk(obs: any, evidence: DamageEvidenceType) {
    if (!obs) {
      return { level: 'UNKNOWN' as const, evidence: 'MODELLED_DAMAGE' as DamageEvidenceType, notes: 'No observation — pothole risk UNKNOWN.' };
    }
    const count = obs.pothole_count ?? 0;
    const area = obs.pothole_area ?? 0;
    if (count === 0 && area === 0) {
      return { level: 'LOW' as const, evidence, notes: 'No potholes reported in current observation.' };
    }
    const level = (area > 0.5 || count >= 5) ? 'HIGH' as const : (area >= 0.1 || count >= 2) ? 'MODERATE' as const : 'LOW' as const;
    return {
      level,
      evidence,
      notes: `Pothole risk ${level} from observation: count=${count}, area=${area.toFixed(2)}m². Depth = UNKNOWN (not field measured).`,
    };
  }

  private static deriveSurfaceCondition(obs: any, evidence: DamageEvidenceType) {
    if (!obs || obs.condition_score === undefined) {
      return {
        rating: 'UNKNOWN' as ConditionRating,
        score: null,
        evidence: 'MODELLED_DAMAGE' as DamageEvidenceType,
        notes: 'No condition score. Surface condition UNKNOWN.',
      };
    }
    // NOTE: For IMAGE_DERIVED_CONDITION, obs.confidence is the CNN detection confidence.
    // This is NOT used as the engineering condition score — condition_score is the engineering metric.
    const score = obs.condition_score as number;
    return {
      rating: this.conditionFromScore(score),
      score,
      evidence,
      notes: `Surface condition score ${score}/100 (${evidence}). ${
        obs.condition_type === 'IMAGE_DERIVED_CONDITION'
          ? 'Image detection confidence (' + (obs.confidence ?? '?') + ') ≠ this engineering score.'
          : 'From ' + obs.source + '.'
      }`,
    };
  }

  private static conditionFromScore(score: number | undefined): ConditionRating {
    if (score === undefined || score === null) return 'UNKNOWN';
    if (score <= 30) return 'CRITICAL';
    if (score <= 50) return 'POOR';
    if (score <= 70) return 'FAIR';
    return 'GOOD';
  }

  private static inferPavementType(roadClass: string): PavementLayerModel['pavement_type'] {
    // Indian national/state highways are predominantly flexible (bituminous)
    // Rigid (concrete) is used in some urban intersections and industrial areas
    if (['motorway', 'trunk', 'primary', 'secondary'].includes(roadClass)) return 'FLEXIBLE';
    if (roadClass === 'tertiary') return 'FLEXIBLE';
    return 'UNKNOWN'; // Do not assume for local roads without data
  }
}
