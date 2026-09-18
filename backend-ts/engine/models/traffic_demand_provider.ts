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
    const seg = this.defaultProvider.getSegmentDemand(edge_id, lanes);
    return {
      source_status: seg.demand_status,
      hourly_volume_veh_hr: seg.baseline_flow_vph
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
   * If demand profile is unavailable, returns flow = 0 and status = UNAVAILABLE.
   */
  public getSegmentDemand(road_id: string, lanes: number = 2): RoadSegmentDemandEstimate {
    if (!this.currentProfile || this.currentProfile.demand_status === 'UNAVAILABLE') {
      return {
        road_id,
        baseline_flow_vph: 0,
        peak_hour_factor: 1.0,
        demand_status: 'UNAVAILABLE',
        source_citation: 'DEMAND_UNAVAILABLE — No empirical traffic sensor or OD matrix available'
      };
    }

    if (this.currentProfile.segment_demands?.has(road_id)) {
      return this.currentProfile.segment_demands.get(road_id)!;
    }

    // If ESTIMATED profile is active, estimate proportional to road lane geometry
    if (this.currentProfile.demand_status === 'ESTIMATED') {
      const estimatedFlow = lanes * 450; // 450 veh/hr/lane typical moderate urban load
      return {
        road_id,
        baseline_flow_vph: estimatedFlow,
        peak_hour_factor: 1.15,
        demand_status: 'ESTIMATED',
        source_citation: `${this.currentProfile.source_name} (Estimated by lane geometry; unobserved live traffic)`
      };
    }

    return {
      road_id,
      baseline_flow_vph: 0,
      peak_hour_factor: 1.0,
      demand_status: this.currentProfile.demand_status,
      source_citation: this.currentProfile.source_name
    };
  }
}
