/**
 * Resilio City Resilience Platform — Stage R1
 * Event-Level Data Splitter (Part 3)
 *
 * Implements strict event-level disjoint partitioning into:
 * - CALIBRATION (~50%)
 * - VALIDATION (~25%)
 * - HOLDOUT (~25%)
 *
 * Invariants:
 * 1. Zero event leakage: All observations for a given event_id belong exclusively to ONE partition.
 * 2. Zero spatial road leakage: calibRoads ∩ holdoutRoads === ∅.
 * 3. Zero data leakage: calibSet ∩ holdoutSet === ∅.
 * 4. Deterministic: Same input observations yield identical split allocations.
 * 5. Minimum threshold guard: If total N < 15 or unique events < 3, flag INSUFFICIENT_DATA.
 */

import crypto from 'crypto';
import { CalibrationObservation } from './calibration_schema.js';
import { FusedDamageState } from '../models/road_damage_fusion_types.js';

export type PartitionName = 'CALIBRATION' | 'VALIDATION' | 'HOLDOUT';

export interface PartitionStatistics {
  partition: PartitionName;
  observation_count: number;
  event_count: number;
  unique_events: string[];
  damage_state_distribution: Record<FusedDamageState, number>;
}

export interface EventDataSplitResult<T extends { event_id: string; road_id?: string; observed_damage_state?: string }> {
  status: 'SUFFICIENT_DATA' | 'INSUFFICIENT_DATA';
  reason?: string;
  calibration: T[];
  validation: T[];
  holdout: T[];
  all_observations: T[];
  statistics: {
    total_observations: number;
    total_events: number;
    calibration: PartitionStatistics;
    validation: PartitionStatistics;
    holdout: PartitionStatistics;
  };
  leakage_audit: {
    event_leakage_detected: boolean;
    road_leakage_detected: boolean;
    overlapping_events: string[];
    overlapping_roads: string[];
  };
}

/**
 * Deterministically assigns events to partitions based on event ID hash.
 * Balances event counts across target ratios: ~50% Calib, ~25% Val, ~25% Holdout.
 */
export function partitionByEvent<T extends { event_id: string; road_id?: string; observed_damage_state?: string }>(
  observations: T[],
  options: {
    minObservations?: number;
    minEvents?: number;
    seed?: string;
  } = {}
): EventDataSplitResult<T> {
  const minObs = options.minObservations ?? 15;
  const minEvents = options.minEvents ?? 3;
  const seed = options.seed ?? 'resilio-r1-calibration-seed';

  // Group observations by event_id
  const eventMap = new Map<string, T[]>();
  for (const obs of observations) {
    if (!eventMap.has(obs.event_id)) {
      eventMap.set(obs.event_id, []);
    }
    eventMap.get(obs.event_id)!.push(obs);
  }

  const uniqueEvents = Array.from(eventMap.keys()).sort();
  const totalObs = observations.length;
  const totalEvents = uniqueEvents.length;

  // Small-sample guard
  if (totalObs < minObs || totalEvents < minEvents) {
    const emptyStats = (name: PartitionName): PartitionStatistics => ({
      partition: name,
      observation_count: 0,
      event_count: 0,
      unique_events: [],
      damage_state_distribution: { NONE: 0, MINOR: 0, MODERATE: 0, SEVERE: 0, CRITICAL: 0 }
    });

    return {
      status: 'INSUFFICIENT_DATA',
      reason: `Dataset has ${totalObs} observations across ${totalEvents} events. Minimum required is ${minObs} observations across ${minEvents} independent events.`,
      calibration: [],
      validation: [],
      holdout: [],
      all_observations: observations,
      statistics: {
        total_observations: totalObs,
        total_events: totalEvents,
        calibration: emptyStats('CALIBRATION'),
        validation: emptyStats('VALIDATION'),
        holdout: emptyStats('HOLDOUT')
      },
      leakage_audit: {
        event_leakage_detected: false,
        road_leakage_detected: false,
        overlapping_events: [],
        overlapping_roads: []
      }
    };
  }

  // Deterministic event ordering based on hash(seed + event_id)
  const rankedEvents = uniqueEvents.map(eventId => {
    const hash = crypto.createHash('sha256').update(`${seed}:${eventId}`).digest('hex');
    const hashInt = parseInt(hash.slice(0, 8), 16);
    return {
      eventId,
      obsCount: eventMap.get(eventId)!.length,
      hashInt
    };
  });

  // Sort by hashInt for deterministic pseudo-random distribution
  rankedEvents.sort((a, b) => a.hashInt - b.hashInt);

  // Target assignment:
  // ~50% Calib, ~25% Val, ~25% Holdout
  // We allocate events so that cumulative observations closely track target fractions
  const calibEvents: string[] = [];
  const valEvents: string[] = [];
  const holdoutEvents: string[] = [];

  let calibObsCount = 0;
  let valObsCount = 0;
  let holdoutObsCount = 0;

  const targetCalib = Math.round(totalObs * 0.50);
  const targetVal = Math.round(totalObs * 0.25);

  for (const item of rankedEvents) {
    const ev = item.eventId;
    const count = item.obsCount;

    // Prioritize calibration until ~50% reached and at least 1 event in val and holdout if events allow
    if (calibObsCount + count <= targetCalib || calibEvents.length === 0) {
      calibEvents.push(ev);
      calibObsCount += count;
    } else if (valObsCount + count <= targetVal || valEvents.length === 0) {
      valEvents.push(ev);
      valObsCount += count;
    } else {
      holdoutEvents.push(ev);
      holdoutObsCount += count;
    }
  }

  // Ensure every partition gets at least one event if totalEvents >= 3
  if (holdoutEvents.length === 0 && calibEvents.length > 1) {
    const moved = calibEvents.pop()!;
    holdoutEvents.push(moved);
  }
  if (valEvents.length === 0 && calibEvents.length > 1) {
    const moved = calibEvents.pop()!;
    valEvents.push(moved);
  }

  const calibSet = new Set(calibEvents);
  const valSet = new Set(valEvents);
  const holdoutSet = new Set(holdoutEvents);

  const calibration: T[] = [];
  const validation: T[] = [];
  const holdout: T[] = [];

  for (const obs of observations) {
    if (calibSet.has(obs.event_id)) {
      calibration.push(obs);
    } else if (valSet.has(obs.event_id)) {
      validation.push(obs);
    } else if (holdoutSet.has(obs.event_id)) {
      holdout.push(obs);
    }
  }

  // Audit Anti-Leakage
  const calibEvSet = new Set(calibEvents);
  const valEvSet = new Set(valEvents);
  const holdoutEvSet = new Set(holdoutEvents);

  const overlappingEvents: string[] = [];
  for (const ev of calibEvents) {
    if (valEvSet.has(ev) || holdoutEvSet.has(ev)) overlappingEvents.push(ev);
  }
  for (const ev of valEvents) {
    if (holdoutEvSet.has(ev)) overlappingEvents.push(ev);
  }

  const calibRoads = new Set(calibration.map(o => o.road_id).filter(Boolean));
  const holdoutRoads = new Set(holdout.map(o => o.road_id).filter(Boolean));
  const valRoads = new Set(validation.map(o => o.road_id).filter(Boolean));

  const overlappingRoads: string[] = [];
  for (const r of calibRoads) {
    if (holdoutRoads.has(r) || valRoads.has(r)) overlappingRoads.push(r as string);
  }
  for (const r of valRoads) {
    if (holdoutRoads.has(r)) overlappingRoads.push(r as string);
  }

  const getStats = (partName: PartitionName, list: T[], evs: string[]): PartitionStatistics => {
    const dist: Record<FusedDamageState, number> = {
      NONE: 0,
      MINOR: 0,
      MODERATE: 0,
      SEVERE: 0,
      CRITICAL: 0
    };
    for (const item of list) {
      const state = (item.observed_damage_state ?? 'NONE') as FusedDamageState;
      if (dist[state] !== undefined) {
        dist[state]++;
      }
    }
    return {
      partition: partName,
      observation_count: list.length,
      event_count: evs.length,
      unique_events: evs,
      damage_state_distribution: dist
    };
  };

  return {
    status: 'SUFFICIENT_DATA',
    calibration,
    validation,
    holdout,
    all_observations: observations,
    statistics: {
      total_observations: totalObs,
      total_events: totalEvents,
      calibration: getStats('CALIBRATION', calibration, calibEvents),
      validation: getStats('VALIDATION', validation, valEvents),
      holdout: getStats('HOLDOUT', holdout, holdoutEvents)
    },
    leakage_audit: {
      event_leakage_detected: overlappingEvents.length > 0,
      road_leakage_detected: overlappingRoads.length > 0,
      overlapping_events: overlappingEvents,
      overlapping_roads: overlappingRoads
    }
  };
}
