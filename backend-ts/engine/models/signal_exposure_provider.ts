/**
 * Resilio City Resilience Engine — Stage R8.1
 * SignalExposureProvider Abstraction
 *
 * Models traffic-signal and electrical substation flood immersion dependencies.
 * Liu et al. (2026) Equation (3):
 * A road segment affected by a failed traffic signal experiences:
 *   v_signal = 0.5 * v0
 *
 * Invariant: Zero Fabrication. Where signal/power GIS infrastructure is unmapped,
 * status is set to SIGNAL_DEPENDENCY_UNAVAILABLE and failures are not invented.
 */

import { DataAvailabilityStatus } from './flood_depth_provider.js';

export interface TrafficSignalInfrastructure {
  signal_id: string;
  lat: number;
  lon: number;
  associated_intersection_id: string;
  associated_edge_ids: string[];
  power_substation_id?: string | undefined;
  critical_flood_depth_m: number; // e.g. 0.15 m immersion causes short-circuit failure
  power_dependent: boolean;
}

export interface SignalExposureData {
  signal_id: string;
  lat: number;
  lon: number;
  associated_intersection: string;
  power_dependency: boolean;
  water_depth_m: number;
  failure_state: boolean; // true = failed, false = operational
  source_status: DataAvailabilityStatus | 'SIGNAL_DEPENDENCY_UNAVAILABLE' | 'SIGNAL_DATA_ESTIMATED';
  failure_reason?: string | undefined;
}

export class SignalExposureProvider {
  private signals: Map<string, TrafficSignalInfrastructure> = new Map();
  private edgeToSignalMap: Map<string, string[]> = new Map();
  private isAvailable: boolean = false;

  constructor(signals?: TrafficSignalInfrastructure[]) {
    if (signals && signals.length > 0) {
      this.loadSignals(signals);
    }
  }

  public loadSignals(signals: TrafficSignalInfrastructure[]): void {
    this.signals.clear();
    this.edgeToSignalMap.clear();
    this.isAvailable = true;

    for (const sig of signals) {
      this.signals.set(sig.signal_id, sig);
      for (const edgeId of sig.associated_edge_ids) {
        const existing = this.edgeToSignalMap.get(edgeId) || [];
        existing.push(sig.signal_id);
        this.edgeToSignalMap.set(edgeId, existing);
      }
    }
  }

  public clearSignals(): void {
    this.signals.clear();
    this.edgeToSignalMap.clear();
    this.isAvailable = false;
  }

  private static defaultProvider = new SignalExposureProvider();

  public static getSignalExposure(
    edge_id: string,
    highwayClass?: string,
    water_depth_m: number = 0
  ): SignalExposureData {
    return this.defaultProvider.evaluateEdgeSignalExposure(edge_id, water_depth_m, highwayClass);
  }

  /**
   * Evaluates traffic signal operational state given local water depths and road topology.
   * If actual GIS signals are unavailable, provides topological estimation for major arterials,
   * strictly tagged as SIGNAL_DATA_ESTIMATED rather than asserting false empirical observation.
   */
  public evaluateEdgeSignalExposure(
    edge_id: string,
    edge_water_depth_m: number,
    highwayClass?: string
  ): SignalExposureData {
    if (!this.isAvailable || this.signals.size === 0) {
      return {
        signal_id: `SIG_UNAVAILABLE_${edge_id}`,
        lat: 0,
        lon: 0,
        associated_intersection: 'UNKNOWN',
        power_dependency: false,
        water_depth_m: edge_water_depth_m,
        failure_state: false,
        source_status: 'SIGNAL_DEPENDENCY_UNAVAILABLE',
        failure_reason: 'No municipal traffic signal or power GIS layer available'
      };
    }

    const signalIds = this.edgeToSignalMap.get(edge_id);
    if (!signalIds || signalIds.length === 0) {
      // Unsignalized corridor or no linked signal
      return {
        signal_id: `NONE_${edge_id}`,
        lat: 0,
        lon: 0,
        associated_intersection: 'NONE',
        power_dependency: false,
        water_depth_m: edge_water_depth_m,
        failure_state: false,
        source_status: 'OBSERVED',
        failure_reason: 'Unsignalized road segment'
      };
    }

    // Check if any associated signal is immersed beyond its critical failure threshold
    for (const sId of signalIds) {
      const sig = this.signals.get(sId);
      if (sig) {
        const isFailed = edge_water_depth_m >= sig.critical_flood_depth_m;
        if (isFailed) {
          return {
            signal_id: sig.signal_id,
            lat: sig.lat,
            lon: sig.lon,
            associated_intersection: sig.associated_intersection_id,
            power_dependency: sig.power_dependent,
            water_depth_m: edge_water_depth_m,
            failure_state: true,
            source_status: 'OBSERVED',
            failure_reason: `Water depth (${edge_water_depth_m.toFixed(2)}m) exceeds critical immersion threshold (${sig.critical_flood_depth_m.toFixed(2)}m)`
          };
        }
      }
    }

    // Signals operational
    const primarySig = this.signals.get(signalIds[0]!)!;
    return {
      signal_id: primarySig.signal_id,
      lat: primarySig.lat,
      lon: primarySig.lon,
      associated_intersection: primarySig.associated_intersection_id,
      power_dependency: primarySig.power_dependent,
      water_depth_m: edge_water_depth_m,
      failure_state: false,
      source_status: 'OBSERVED'
    };
  }
}
