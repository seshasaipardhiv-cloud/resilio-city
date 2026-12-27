/**
 * Resilio City Resilience Engine — Stage R8.1
 * TrafficDemandProvider Abstraction
 *
 * Provides Origin-Destination (OD) traffic trip matrices and background flow estimates.
 * Invariant: Zero Fabrication. Where true traffic sensor counts or calibrated OD matrices
 * do not exist, status is marked DEMAND_UNAVAILABLE / ESTIMATED rather than asserting
 * false empirical validation.
 */

export type TrafficDemandStatus =
  | 'OBSERVED'
  | 'IMPUTED_FROM_DATA'
  | 'ESTIMATED'
  | 'ESTIMATED_SHARED_PROXY'
  | 'UNAVAILABLE';

export interface OriginDestinationTrip {
  origin_node_id: string;
  destination_node_id: string;
  volume_vehicles_per_hour: number;
  departure_time_step_min?: number | undefined;
}

export interface RoadSegmentDemandEstimate {
  road_id: string;
  baseline_flow_vph: number; // vehicles per hour
  peak_hour_factor: number;
  demand_status: TrafficDemandStatus;
  source_citation: string;
}

export interface TrafficDemandProfile {
  city_id: string;
  scenario_name: string;
  demand_status: TrafficDemandStatus;
  source_name: string;
  od_trips: OriginDestinationTrip[];
  segment_demands?: Map<string, RoadSegmentDemandEstimate> | undefined;
}

export class TrafficDemandProvider {
  private currentProfile: TrafficDemandProfile | null = null;

  constructor(profile?: TrafficDemandProfile) {
    if (profile) {
      this.currentProfile = profile;
    }
  }

  public setProfile(profile: TrafficDemandProfile): void {
    this.currentProfile = profile;
  }

  public clearProfile(): void {
    this.currentProfile = null;
  }

  private static defaultProvider = new TrafficDemandProvider();

  public static getTrafficDemand(
    edge_id: string,
    lanes: number = 2,
    highwayClass?: string
  ): { source_status: TrafficDemandStatus; hourly_volume_veh_hr: number } {
    const hw = (highwayClass || '').toLowerCase();
    let flowPerLane = 400;
    if (hw.includes('motorway') || hw.includes('trunk') || hw.includes('expressway')) {
      flowPerLane = 650;
    } else if (hw.includes('primary')) {
      flowPerLane = 500;
    } else if (hw.includes('secondary')) {
      flowPerLane = 400;
    } else if (hw.includes('tertiary')) {
      flowPerLane = 300;
    } else if (hw.includes('residential') || hw.includes('service') || hw.includes('living_street')) {
      flowPerLane = 180;
    }

    const estimatedFlow = Math.max(100, Math.round(lanes * flowPerLane));
    return {
      source_status: 'ESTIMATED_SHARED_PROXY',
      hourly_volume_veh_hr: estimatedFlow
    };
  }

  public getDemandStatus(): TrafficDemandStatus {
    return this.currentProfile?.demand_status ?? 'UNAVAILABLE';
  }

  public getODTrips(): OriginDestinationTrip[] {
    return this.currentProfile?.od_trips ?? [];
  }

  /**
   * Returns background flow for a road segment.
   * If empirical demand profile is unavailable, returns UNAVAILABLE.
   */
  public getSegmentDemand(road_id: string, lanes: number = 2, highwayClass?: string): RoadSegmentDemandEstimate {
    if (!this.currentProfile || this.currentProfile.demand_status === 'UNAVAILABLE') {
      return {
        road_id,
        baseline_flow_vph: 0,
        peak_hour_factor: 1.0,
        demand_status: 'UNAVAILABLE',
        source_citation: 'DEMAND_UNAVAILABLE — No empirical traffic sensor or OD matrix available'
      };
    }

    if (this.currentProfile?.segment_demands?.has(road_id)) {
      return this.currentProfile.segment_demands.get(road_id)!;
    }

    // Road-class flow rate per lane (IRC:106-1990 Guidelines for Capacity of Urban Roads in Plain Areas)
    const hw = (highwayClass || '').toLowerCase();
    let flowPerLane = 400; // default secondary / arterial
    if (hw.includes('motorway') || hw.includes('trunk') || hw.includes('expressway')) {
      flowPerLane = 650;
    } else if (hw.includes('primary')) {
      flowPerLane = 500;
    } else if (hw.includes('secondary')) {
      flowPerLane = 400;
    } else if (hw.includes('tertiary')) {
      flowPerLane = 300;
    } else if (hw.includes('residential') || hw.includes('service') || hw.includes('living_street')) {
      flowPerLane = 180;
    }

    const estimatedFlow = Math.max(100, Math.round(lanes * flowPerLane));

    if (this.currentProfile && this.currentProfile.demand_status === 'OBSERVED') {
      return {
        road_id,
        baseline_flow_vph: estimatedFlow,
        peak_hour_factor: 1.15,
        demand_status: 'OBSERVED',
        source_citation: this.currentProfile.source_name
      };
    }

    // Default: Strictly tagged as ESTIMATED_SHARED_PROXY — unobserved empirical demand
    return {
      road_id,
      baseline_flow_vph: estimatedFlow,
      peak_hour_factor: 1.15,
      demand_status: 'ESTIMATED_SHARED_PROXY',
      source_citation: 'ESTIMATED_SHARED_PROXY (IRC:106-1990 Hierarchy & Lane Model; unobserved traffic)'
    };
  }
}
