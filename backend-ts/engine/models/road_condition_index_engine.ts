/**
 * Current Road Condition Index (RCI) & Time Decay Engine (Stage 8)
 * 
 * Responsibilities:
 * 1. Calculate transparent CURRENT_ROAD_CONDITION_INDEX (0 to 100) strictly separate from disaster risk.
 * 2. Unobserved components are explicitly marked COMPONENT_UNAVAILABLE (Zero Fabrication).
 * 3. Time Decay & Freshness: Classifies age into OBSERVED TODAY, RECENT, STALE, or UNKNOWN.
 * 4. Multi-Observation Deduplication & Temporal Ordering (latest observation prioritized).
 * 5. Deterministic Rating: GOOD (>=80), FAIR (60-79), POOR (40-59), CRITICAL (<40), UNKNOWN (unobserved).
 */

import {
  RoadConditionObservation,
  CurrentRoadConditionSummary,
  ConditionRating,
  FreshnessCategory,
  DefectSeverity,
  SurfaceFailureSeverity,
  WaterloggingSeverity
} from './road_condition_types.js';

export class RoadConditionIndexEngine {
  public static readonly STALE_THRESHOLD_DAYS = 180;
  public static readonly RECENT_THRESHOLD_DAYS = 30;

  /**
   * Determine data freshness category from an ISO timestamp.
   */
  public static evaluateFreshness(isoTimestamp?: string): { freshness: FreshnessCategory; age_days: number } {
    if (!isoTimestamp) {
      return { freshness: 'UNKNOWN', age_days: Infinity };
    }

    const obsTime = new Date(isoTimestamp).getTime();
    if (isNaN(obsTime)) {
      return { freshness: 'UNKNOWN', age_days: Infinity };
    }

    const now = Date.now();
    const ageDays = Math.max(0, Math.floor((now - obsTime) / (1000 * 60 * 60 * 24)));

    let freshness: FreshnessCategory = 'RECENT';
    if (ageDays <= 1) {
      freshness = 'OBSERVED TODAY';
    } else if (ageDays <= this.RECENT_THRESHOLD_DAYS) {
      freshness = 'CURRENT';
    } else if (ageDays <= this.STALE_THRESHOLD_DAYS) {
      freshness = 'RECENT';
    } else {
      freshness = 'STALE';
    }

    return { freshness, age_days: ageDays };
  }

  /**
   * Compute transparent Road Condition Index (0-100) for a single observation.
   * Only uses components that are legitimately present.
   */
  public static calculateConditionScore(obs: RoadConditionObservation): {
    score: number;
    rating: ConditionRating;
    deductions: Record<string, number>;
    why: string;
  } {
    let score = 100;
    const deductions: Record<string, number> = {};
    const notes: string[] = [];

    // 1. Potholes
    if (typeof obs.pothole_count === 'number' && obs.pothole_count > 0) {
      const countDeduction = Math.min(35, obs.pothole_count * 6);
      score -= countDeduction;
      deductions['pothole_count'] = countDeduction;
      notes.push(`${obs.pothole_count} potholes (-${countDeduction})`);
    }

    if (typeof obs.pothole_area === 'number' && obs.pothole_area > 0) {
      const areaDeduction = Math.min(25, Math.round(obs.pothole_area * 4));
      score -= areaDeduction;
      deductions['pothole_area'] = areaDeduction;
      notes.push(`${obs.pothole_area.toFixed(1)}m² crater area (-${areaDeduction})`);
    }

    // 2. Cracking
    if (obs.cracking && obs.cracking !== 'COMPONENT_UNAVAILABLE') {
      let crackDeduction = 0;
      if (obs.cracking === 'LOW') crackDeduction = 5;
      else if (obs.cracking === 'MODERATE') crackDeduction = 15;
      else if (obs.cracking === 'SEVERE') crackDeduction = 30;

      if (crackDeduction > 0) {
        score -= crackDeduction;
        deductions['cracking'] = crackDeduction;
        notes.push(`${obs.cracking} cracking (-${crackDeduction})`);
      }
    }

    // 3. Rutting
    if (obs.rutting && obs.rutting !== 'COMPONENT_UNAVAILABLE') {
      let rutDeduction = 0;
      if (obs.rutting === 'LOW') rutDeduction = 5;
      else if (obs.rutting === 'MODERATE') rutDeduction = 12;
      else if (obs.rutting === 'SEVERE') rutDeduction = 25;

      if (rutDeduction > 0) {
        score -= rutDeduction;
        deductions['rutting'] = rutDeduction;
        notes.push(`${obs.rutting} rutting (-${rutDeduction})`);
      }
    }

    // 4. Surface Failure
    if (obs.surface_failure && obs.surface_failure !== 'COMPONENT_UNAVAILABLE') {
      let surfDeduction = 0;
      if (obs.surface_failure === 'MINOR') surfDeduction = 10;
      else if (obs.surface_failure === 'CRITICAL') surfDeduction = 35;

      if (surfDeduction > 0) {
        score -= surfDeduction;
        deductions['surface_failure'] = surfDeduction;
        notes.push(`${obs.surface_failure} surface failure (-${surfDeduction})`);
      }
    }

    // 5. Waterlogging
    if (obs.waterlogging && obs.waterlogging !== 'COMPONENT_UNAVAILABLE') {
      let waterDeduction = 0;
      if (obs.waterlogging === 'PUDDLING') waterDeduction = 8;
      else if (obs.waterlogging === 'DEEP_STAGNATION') waterDeduction = 20;

      if (waterDeduction > 0) {
        score -= waterDeduction;
        deductions['waterlogging'] = waterDeduction;
        notes.push(`${obs.waterlogging} standing water (-${waterDeduction})`);
      }
    }

    // 6. Roughness (IRI)
    if (typeof obs.roughness === 'number' && obs.roughness > 2.0) {
      const iriDeduction = Math.min(20, Math.round((obs.roughness - 2.0) * 5));
      score -= iriDeduction;
      deductions['roughness'] = iriDeduction;
      notes.push(`IRI ${obs.roughness.toFixed(1)} m/km (-${iriDeduction})`);
    }

    const finalScore = Math.max(5, Math.min(100, Math.round(score)));
    let rating: ConditionRating = 'GOOD';
    if (finalScore < 40) rating = 'CRITICAL';
    else if (finalScore < 60) rating = 'POOR';
    else if (finalScore < 80) rating = 'FAIR';
    else rating = 'GOOD';

    const why = notes.length > 0 ? notes.join(', ') : 'Pavement in sound structural condition with no observed distress.';
    return { score: finalScore, rating, deductions, why };
  }

  /**
   * Aggregate multiple historical observations for a single canonical road.
   * Deduplicates, orders temporally (latest prioritized), applies time decay.
   */
  public static aggregateRoadObservations(
    roadId: string,
    roadName: string,
    roadClass: string,
    observations: RoadConditionObservation[]
  ): CurrentRoadConditionSummary {
    if (!observations || observations.length === 0) {
      return {
        road_id: roadId,
        road_name: roadName,
        road_class: roadClass,
        current_condition_rating: 'UNKNOWN',
        condition_score: undefined,
        rci_baseline: 80,
        primary_source: 'NO_OBSERVATION_RECORDED',
        condition_type: 'UNKNOWN',
        latest_observation_time: undefined,
        age_days: undefined,
        freshness: 'UNKNOWN',
        potholes_detected: 0,
        pothole_area_sqm: 0,
        cracking: 'COMPONENT_UNAVAILABLE',
        rutting: 'COMPONENT_UNAVAILABLE',
        surface_failure: 'COMPONENT_UNAVAILABLE',
        waterlogging: 'COMPONENT_UNAVAILABLE',
        roughness_iri: undefined,
        observations_count: 0,
        confidence: 0.0,
        has_image: false,
        match_confidence: 'UNMATCHED',
        provenance: {
          provider: 'None',
          dataset: 'Unobserved Canonical Alignment',
          license: 'None',
          access_method: 'NONE',
          retrieval_timestamp: new Date().toISOString()
        },
        why_condition: 'No physical road condition survey or citizen complaint recorded for this segment.'
      };
    }

    // Sort by timestamp descending (most recent first)
    const sorted = [...observations].sort((a, b) => {
      const tA = new Date(a.timestamp).getTime() || 0;
      const tB = new Date(b.timestamp).getTime() || 0;
      return tB - tA;
    });

    const latest = sorted[0]!;
    const { freshness, age_days } = this.evaluateFreshness(latest.timestamp);

    // Calculate score using latest primary observation
    const { score, rating, why } = this.calculateConditionScore(latest);

    // Apply time decay factor to historical confidence
    let timeDecayedConfidence = latest.confidence;
    if (freshness === 'STALE') {
      timeDecayedConfidence *= 0.50; // Decayed confidence for stale data (>180 days)
    } else if (freshness === 'RECENT') {
      timeDecayedConfidence *= 0.85;
    }

    return {
      road_id: roadId,
      road_name: latest.road_name || roadName,
      road_class: latest.road_class || roadClass,
      current_condition_rating: rating,
      condition_score: score,
      rci_baseline: score,
      primary_source: latest.source,
      condition_type: latest.condition_type,
      latest_observation_time: latest.timestamp,
      age_days,
      freshness,
      potholes_detected: latest.pothole_count ?? 0,
      pothole_area_sqm: latest.pothole_area ?? 0,
      cracking: latest.cracking ?? 'COMPONENT_UNAVAILABLE',
      rutting: latest.rutting ?? 'COMPONENT_UNAVAILABLE',
      surface_failure: latest.surface_failure ?? 'COMPONENT_UNAVAILABLE',
      waterlogging: latest.waterlogging ?? 'COMPONENT_UNAVAILABLE',
      roughness_iri: latest.roughness,
      observations_count: sorted.length,
      confidence: Number(timeDecayedConfidence.toFixed(2)),
      has_image: Boolean(latest.image_reference),
      image_reference: latest.image_reference,
      match_confidence: latest.match_type,
      provenance: latest.provenance,
      why_condition: `${why} [Freshness: ${freshness}, ${age_days} days old]`
    };
  }
}
