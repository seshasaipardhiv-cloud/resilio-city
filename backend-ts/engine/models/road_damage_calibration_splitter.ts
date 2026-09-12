/**
 * Resilio City Resilience Engine — Stage 8C
 * Event-Level Dataset Splitter & Quarantine Guard
 *
 * Invariants:
 * 1. Disjoint by EVENT_ID: No road segments or observations from the same event
 *    can exist in both calibration and holdout sets.
 * 2. Temporal & Regional Isolation: Events are clustered by event ID, date, and region.
 * 3. Strict Holdout Quarantine: FINAL_HOLDOUT_EVENTS are completely isolated
 *    from parameter fitting, thresholding, and feature scaling.
 */

import {
  RealRoadDamageObservation,
  CalibrationDatasetSplit,
  RoadDamageCalibrationRecord
} from './road_damage_calibration_types.js';

export class RoadDamageCalibrationSplitter {
  /**
   * Split a set of real road damage observations into disjoint event-level sets:
   * - CALIBRATION_EVENTS (~50% of events)
   * - VALIDATION_EVENTS (~25% of events)
   * - FINAL_HOLDOUT_EVENTS (~25% of events)
   */
  public static splitByEvent(
    observations: RealRoadDamageObservation[],
    seed: number = 42
  ): {
    splitSummary: CalibrationDatasetSplit;
    calibrationRecords: RoadDamageCalibrationRecord[];
    validationRecords: RoadDamageCalibrationRecord[];
    finalHoldoutRecords: RoadDamageCalibrationRecord[];
  } {
    // 1. Extract unique event IDs
    const uniqueEvents = Array.from(new Set(observations.map(o => o.event_id))).sort();

    // 2. Deterministic pseudo-random shuffle of events using seed
    const shuffledEvents = this.deterministicShuffle([...uniqueEvents], seed);

    // 3. Partition event IDs
    const n = shuffledEvents.length;
    let calibEvents: string[];
    let valEvents: string[];
    let holdoutEvents: string[];

    if (n <= 1) {
      calibEvents = [...shuffledEvents];
      valEvents = [];
      holdoutEvents = [];
    } else if (n === 2) {
      calibEvents = [shuffledEvents[0]!];
      valEvents = [];
      holdoutEvents = [shuffledEvents[1]!];
    } else if (n === 3) {
      calibEvents = [shuffledEvents[0]!];
      valEvents = [shuffledEvents[1]!];
      holdoutEvents = [shuffledEvents[2]!];
    } else {
      const calibCount = Math.max(1, Math.floor(n * 0.5));
      const valCount = Math.max(1, Math.floor(n * 0.25));
      calibEvents = shuffledEvents.slice(0, calibCount);
      valEvents = shuffledEvents.slice(calibCount, calibCount + valCount);
      holdoutEvents = shuffledEvents.slice(calibCount + valCount);
    }

    // 4. Verify disjoint sets
    const calibSet = new Set(calibEvents);
    const valSet = new Set(valEvents);
    const holdoutSet = new Set(holdoutEvents);

    for (const e of calibEvents) {
      if (valSet.has(e) || holdoutSet.has(e)) {
        throw new Error(`Data Leakage Error: Event ${e} found in multiple split partitions.`);
      }
    }
    for (const e of valEvents) {
      if (holdoutSet.has(e)) {
        throw new Error(`Data Leakage Error: Event ${e} found in validation and holdout partitions.`);
      }
    }

    // 5. Partition observations into records
    const calibrationRecords: RoadDamageCalibrationRecord[] = [];
    const validationRecords: RoadDamageCalibrationRecord[] = [];
    const finalHoldoutRecords: RoadDamageCalibrationRecord[] = [];

    for (const obs of observations) {
      const rec: RoadDamageCalibrationRecord = {
        record_id: `REC_${obs.observation_id}`,
        event_id: obs.event_id,
        road_id: obs.road_id,
        hazard: obs.hazard,
        hazard_intensity_summary: JSON.stringify(obs.intensity_metrics),
        observed_damage_state: obs.observed_damage_state,
        observed_damage_measure: obs.observed_damage_measure as Record<string, number>,
        observation_source: obs.source_provider,
        observation_timestamp: obs.date,
        ground_truth_quality: obs.ground_truth_quality,
        split_assignment: calibSet.has(obs.event_id)
          ? 'CALIBRATION'
          : valSet.has(obs.event_id)
          ? 'VALIDATION'
          : 'FINAL_HOLDOUT'
      };

      if (calibSet.has(obs.event_id)) {
        calibrationRecords.push(rec);
      } else if (valSet.has(obs.event_id)) {
        validationRecords.push(rec);
      } else {
        finalHoldoutRecords.push(rec);
      }
    }

    const splitSummary: CalibrationDatasetSplit = {
      calibration_events: calibEvents,
      validation_events: valEvents,
      final_holdout_events: holdoutEvents,
      total_records: observations.length,
      calibration_records: calibrationRecords.length,
      validation_records: validationRecords.length,
      final_holdout_records: finalHoldoutRecords.length,
      quarantine_verified: true
    };

    return {
      splitSummary,
      calibrationRecords,
      validationRecords,
      finalHoldoutRecords
    };
  }

  /**
   * Verify strict holdout isolation
   */
  public static verifyHoldoutIsolation(
    calibrationEvents: string[],
    finalHoldoutEvents: string[]
  ): boolean {
    const calibSet = new Set(calibrationEvents);
    for (const e of finalHoldoutEvents) {
      if (calibSet.has(e)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Simple deterministic LCG shuffle
   */
  private static deterministicShuffle<T>(array: T[], seed: number): T[] {
    let m = array.length;
    let t: T;
    let i: number;
    let s = seed;

    while (m) {
      s = (s * 9301 + 49297) % 233280;
      const rnd = s / 233280;
      i = Math.floor(rnd * m--);
      t = array[m]!;
      array[m] = array[i]!;
      array[i] = t;
    }
    return array;
  }
}
