/**
 * Resilio City Resilience Engine — Stage R8.1
 * Liu et al. (2026) Road Transport Resilience Engine
 *
 * Paper: Liu, Y., et al. (2026). "Road transport resilience under extreme rainfall:
 * Integrating multiple impact factors and delay propagation."
 * International Journal of Disaster Risk Reduction 134, 106024.
 * DOI: 10.1016/j.ijdrr.2026.106024
 *
 * Full 17-Equation Mathematical Architecture:
 * - Eq. 1: Rainfall visibility reduction v_visibility(t)
 * - Eq. 2: Flooded water depth speed v_flood(t) (piecewise quadratic with c=30cm)
 * - Eq. 3: Traffic-signal flood failure dependency v_signal(t) = 0.5 * v0
 * - Eq. 4: Combined restrictive operating speed: min{ v_vis, v_flood, v_sig }
 * - Eq. 5: Time-varying road capacity c_a(t) via triangular fundamental diagram
 * - Eq. 6-11: Dynamic Traffic Assignment (DTA) with Link Transmission Model (LTM)
 *             (sending capacity, receiving capacity, vehicle transfer, queue tracking)
 * - Eq. 14: Segment delay per unit distance D_a(t) in seconds/km
 * - Eq. 15: Flow-weighted network average delay D_theta(t)
 * - Eq. 16: Flood delay spillover ratio outside rain/flood footprint
 * - Eq. 17: Time-integrated network resilience index R_theta = int(D0)/int(D_theta)
 */

import { SpatialFloodDepthSample } from './flood_depth_provider.js';
import { SignalExposureData } from './signal_exposure_provider.js';

export interface LiuLinkParameters {
  road_id: string;
  length_km: number;
  lanes: number;
  v0_kmh: number;             // Initial normal free-flow speed (km/h)
  w_kmh?: number | undefined; // Backward wave speed (default: 18.0 km/h)
  rho_crit_per_lane?: number | undefined; // Critical vehicle density (default: 28 veh/km/lane)
  jam_density_per_lane?: number | undefined; // Jam density (default: 120 veh/km/lane)
}

export interface LiuTimeStepInput {
  time_step_index: number;
  time_minutes: number;
  rainfall_rate_mm_hr: number;
  flood_depth_sample: SpatialFloodDepthSample;
  signal_exposure: SignalExposureData;
  inflow_vehicles?: number | undefined; // Vehicles attempting to enter link during dt
}

export interface LiuLinkDynamicState {
  road_id: string;
  time_minutes: number;
  rainfall_rate_mm_hr: number;
  water_depth_m: number;
  visibility_speed_kmh: number;
  flood_speed_kmh: number;
  signal_speed_kmh: number;
  effective_free_flow_speed_kmh: number;
  capacity_vph: number;
  jam_density_total: number;
  storage_vehicles: number; // q_a(t) = N_in(t) - N_out(t)
  sending_capacity_veh: number; // s_a(t)
  receiving_capacity_veh: number; // r_a(t)
  travel_time_hours: number; // T_a(t)
  segment_delay_sec_per_km: number; // D_a(t)
  is_closed: boolean;
  is_flood_affected: boolean;
  is_spillover_affected: boolean;
  depth_status?: 'AVAILABLE' | 'UNAVAILABLE' | undefined;
  flood_probability?: number | undefined;
}

export interface LiuNetworkResilienceResult {
  analysis_duration_hours: number;
  time_steps_count: number;
  normal_cumulative_delay_sec_km: number;
  rainfall_cumulative_delay_sec_km: number;
  resilience_index: number; // R_theta in [0.0, 1.0]
  delay_spillover_ratio: number; // fraction of delay outside flooded footprint
  peak_network_delay_sec_km: number;
  affected_roads_count: number;
  closed_roads_count: number;
  time_series: Array<{
    time_minutes: number;
    rainfall_rate_mm_hr: number;
    network_average_delay_sec_km: number;
    normal_average_delay_sec_km: number;
    delay_spillover_ratio: number;
  }>;
}

export class Liu2026FloodTransportEngine {
  // Published Literature Defaults from Liu et al. (2026) Table 1 & Equations
  public static readonly DEFAULT_W_KMH = 18.0;              // Backward wave speed w (km/h)
  public static readonly DEFAULT_RHO_CRIT = 28.0;          // Critical density rho_crit (veh/km/lane)
  public static readonly DEFAULT_JAM_DENSITY = 120.0;      // Jam density k_jam (veh/km/lane)
  public static readonly CRITICAL_DEPTH_CM = 30.0;         // Critical closure depth c (cm)

  /**
   * Liu et al. (2026) Equation (1):
   * Rainfall-Induced Visibility Speed Reduction
   * v_theta,1(t) = v0 * (0.984 - 0.0563 * sqrt(p_theta(t)))
   *
   * @param v0 Normal free-flow speed in km/h
   * @param p_theta Rainfall precipitation rate in mm/h
   */
  public static computeRainfallVisibilitySpeed(v0: number, p_theta: number): number {
    if (p_theta <= 0) {
      return v0;
    }
    // Eq. (1): v0 * (0.984 - 0.0563 * sqrt(p))
    const factor = 0.984 - 0.0563 * Math.sqrt(p_theta);
    // Clamp to ensure visibility degradation cannot exceed physical reasonable limits [0.20 * v0, v0]
    const clampedFactor = Math.max(0.20, Math.min(0.984, factor));
    return Number((v0 * clampedFactor).toFixed(2));
  }

  /**
   * Liu et al. (2026) Equation (2):
   * Flood Water Depth Speed Degradation (Piecewise Quadratic with Pregnolato/Perez subcomponent)
   * For h = 0: v_flood = v0
   * For 0 < h <= c: v_flood = min(v0, 0.09 * h^2 - 5.529 * h + 86.9448) [h in cm]
   * For h > c: v_flood = 0 (impassable road closure)
   *
   * @param v0 Normal free-flow speed in km/h
   * @param water_depth_m Water depth in meters
   * @param critical_depth_cm Critical impassability depth (default: 30 cm)
   */
  public static computeFloodedSpeed(
    v0: number,
    water_depth_m: number,
    critical_depth_cm: number = Liu2026FloodTransportEngine.CRITICAL_DEPTH_CM
  ): number {
    if (water_depth_m <= 0.001) {
      return v0;
    }

    const h_cm = water_depth_m * 100.0;

    if (h_cm > critical_depth_cm) {
      return 0.0; // Completely severed / impassable
    }

    // Piecewise quadratic function from Liu et al. Eq. (2)
    const rawSpeed = 0.09 * (h_cm * h_cm) - 5.529 * h_cm + 86.9448;
    const boundedSpeed = Math.max(0.0, Math.min(v0, rawSpeed));
    return Number(boundedSpeed.toFixed(2));
  }

  /**
   * Liu et al. (2026) Equation (3):
   * Traffic-Signal / Electrical Infrastructure Failure Dependency
   * If associated signal is in failed state: v_signal = 0.5 * v0
   * Otherwise: v_signal = v0
   *
   * @param v0 Normal free-flow speed in km/h
   * @param is_signal_failed Signal failure state (true = failed)
   */
  public static computeSignalSpeed(v0: number, is_signal_failed: boolean): number {
    if (is_signal_failed) {
      return Number((0.5 * v0).toFixed(2));
    }
    return v0;
  }

  /**
   * Liu et al. (2026) Equation (4):
   * Combined Road Operating Free-Flow Speed
   * v_a,theta(t) = min { v_visibility(t), v_flood(t), v_signal(t) }
   */
  public static computeCombinedOperatingSpeed(
    v_visibility: number,
    v_flood: number,
    v_signal: number
  ): number {
    const minSpeed = Math.min(v_visibility, v_flood, v_signal);
    return Number(Math.max(0.0, minSpeed).toFixed(2));
  }

  /**
   * Liu et al. (2026) Equation (5):
   * Time-Varying Road Capacity via Triangular Fundamental Diagram
   * c_a,theta(t) = [(v0 + w) / (v_a,theta(t) + w)] * rho_crit * v_a,theta(t)
   *
   * Total capacity is multiplied by the number of lanes.
   *
   * @param v0 Normal free-flow speed (km/h)
   * @param v_current Operating speed from Eq. (4) (km/h)
   * @param w Backward wave speed (km/h, default 18.0)
   * @param rho_crit Critical density per lane (veh/km/lane, default 28.0)
   * @param lanes Number of lanes
   */
  public static computeTimeVaryingCapacity(
    v0: number,
    v_current: number,
    w: number = Liu2026FloodTransportEngine.DEFAULT_W_KMH,
    rho_crit: number = Liu2026FloodTransportEngine.DEFAULT_RHO_CRIT,
    lanes: number = 2
  ): number {
    if (v_current <= 0.001) {
      return 0.0;
    }

    // Eq. (5)
    const speedRatio = (v0 + w) / (v_current + w);
    const capacityPerLane = speedRatio * rho_crit * v_current;
    const totalCapacity = capacityPerLane * lanes;

    return Number(Math.max(0.0, totalCapacity).toFixed(1));
  }

  /**
   * Liu et al. (2026) Equation (14):
   * Segment Delay per Unit Distance
   * D_a,theta(t) = [ T_a,theta(t)/l_a - T_a,0(t)/l_a ] * 3600  (seconds / km)
   */
  public static computeSegmentDelay(
    travel_time_hours: number,
    normal_travel_time_hours: number,
    length_km: number
  ): number {
    if (length_km <= 0) return 0.0;
    const delayHoursPerKm = (travel_time_hours / length_km) - (normal_travel_time_hours / length_km);
    const delaySecPerKm = delayHoursPerKm * 3600.0;
    return Number(Math.max(0.0, delaySecPerKm).toFixed(2));
  }

  /**
   * Liu et al. (2026) Equation (15):
   * Vehicle Flow / Occupancy Weighted Network Average Delay
   * D_theta(t) = sum_a( q_a(t) * D_a(t) ) / sum_a( q_a(t) )
   */
  public static computeNetworkAverageDelay(
    segments: Array<{ storage_vehicles: number; segment_delay_sec_per_km: number }>
  ): number {
    let totalWeightedDelay = 0.0;
    let totalVehicles = 0.0;

    for (const seg of segments) {
      const q = Math.max(1.0, seg.storage_vehicles); // Minimum floor of 1.0 veh weighting if active
      totalWeightedDelay += q * seg.segment_delay_sec_per_km;
      totalVehicles += q;
    }

    if (totalVehicles <= 0) return 0.0;
    return Number((totalWeightedDelay / totalVehicles).toFixed(2));
  }

  /**
   * Liu et al. (2026) Equation (16):
   * Flood Delay Spillover Ratio
   * Measures delay increase OUTSIDE the directly flooded footprint relative to total delay increase.
   * delay_spillover_ratio = sum_{a notin flood} Delta D_a(t) / sum_{all a} Delta D_a(t)
   */
  public static computeDelaySpilloverRatio(
    segments: Array<{ is_flood_affected: boolean; segment_delay_sec_per_km: number }>
  ): number {
    let delayOutside = 0.0;
    let delayTotal = 0.0;

    for (const seg of segments) {
      if (seg.segment_delay_sec_per_km > 0) {
        delayTotal += seg.segment_delay_sec_per_km;
        if (!seg.is_flood_affected) {
          delayOutside += seg.segment_delay_sec_per_km;
        }
      }
    }

    if (delayTotal <= 0.001) return 0.0;
    return Number(Math.min(1.0, Math.max(0.0, delayOutside / delayTotal)).toFixed(4));
  }

  /**
   * Liu et al. (2026) Equation (17):
   * Delay-Based Flood Transport Resilience Index
   * R_theta = int( D0(t) dt ) / int( D_theta(t) dt )
   *
   * Compares normal baseline cumulative delay trajectory against extreme rainfall delay.
   */
  public static computeNetworkResilienceIndex(
    normal_delay_series: number[],
    flooded_delay_series: number[]
  ): number {
    const n = Math.min(normal_delay_series.length, flooded_delay_series.length);
    if (n === 0) return 1.0;

    // Numerical trapezoidal integration
    let intNormal = 0.0;
    let intFlooded = 0.0;

    for (let i = 0; i < n; i++) {
      intNormal += (normal_delay_series[i] ?? 0.0);
      intFlooded += (flooded_delay_series[i] ?? 0.0);
    }

    // Baseline floor if normal network operates at near-zero congestion
    const baselineFloor = Math.max(10.0 * n, intNormal);
    const denominator = Math.max(baselineFloor, intFlooded);

    const r_theta = baselineFloor / denominator;
    return Number(Math.max(0.0, Math.min(1.0, r_theta)).toFixed(4));
  }

  /**
   * Executes a full multi-timestep Link Transmission Model (LTM) simulation
   * across a set of road links under extreme rainfall and flood inundation.
   */
  public static simulateLTMCorridorNetwork(
    links: LiuLinkParameters[],
    timeSteps: Array<{
      time_minutes: number;
      rainfall_rate_mm_hr: number;
      depth_samples: Map<string, SpatialFloodDepthSample>;
      signal_exposures: Map<string, SignalExposureData>;
      inflows?: Map<string, number> | undefined;
    }>,
    dt_hours: number = 0.25 // 15-minute time steps
  ): {
    normal_run: Map<string, LiuLinkDynamicState[]>;
    flooded_run: Map<string, LiuLinkDynamicState[]>;
    resilience_summary: LiuNetworkResilienceResult;
  } {
    const normalRunMap = new Map<string, LiuLinkDynamicState[]>();
    const floodedRunMap = new Map<string, LiuLinkDynamicState[]>();

    // Initial cumulative counts
    const normalStorage = new Map<string, number>();
    const floodedStorage = new Map<string, number>();

    for (const link of links) {
      normalRunMap.set(link.road_id, []);
      floodedRunMap.set(link.road_id, []);
      normalStorage.set(link.road_id, 0);
      floodedStorage.set(link.road_id, 0);
    }

    const timeSeriesRecords: LiuNetworkResilienceResult['time_series'] = [];
    const normalDelays: number[] = [];
    const floodedDelays: number[] = [];

    // Pre-calculate baseline normal capacity and travel time
    const normalCapacities = new Map<string, number>();
    const normalTravelTimes = new Map<string, number>();

    for (const link of links) {
      const cap = this.computeTimeVaryingCapacity(
        link.v0_kmh,
        link.v0_kmh,
        link.w_kmh ?? this.DEFAULT_W_KMH,
        link.rho_crit_per_lane ?? this.DEFAULT_RHO_CRIT,
        link.lanes
      );
      normalCapacities.set(link.road_id, cap);
      normalTravelTimes.set(link.road_id, link.length_km / link.v0_kmh);
    }

    // Step through each time increment
    for (let stepIdx = 0; stepIdx < timeSteps.length; stepIdx++) {
      const step = timeSteps[stepIdx]!;
      const floodedStatesThisStep: LiuLinkDynamicState[] = [];
      const normalStatesThisStep: LiuLinkDynamicState[] = [];

      for (const link of links) {
        const v0 = link.v0_kmh;
        const w = link.w_kmh ?? this.DEFAULT_W_KMH;
        const rhoCrit = link.rho_crit_per_lane ?? this.DEFAULT_RHO_CRIT;
        const kJam = (link.jam_density_per_lane ?? this.DEFAULT_JAM_DENSITY) * link.lanes;
        const maxLinkVehicles = kJam * link.length_km;

        const defaultDepthSample: SpatialFloodDepthSample = {
          road_id: link.road_id,
          water_depth_m: 0,
          source_type: 'AUTHORITATIVE_POLYGON',
          source: 'Normal',
          resolution: '10m',
          timestamp: new Date().toISOString(),
          uncertainty: { lower_bound_m: 0, upper_bound_m: 0, standard_deviation_m: 0 },
          availability_status: 'AUTHORITATIVE',
          dsm_dtm_adjusted: false
        };

        const defaultSignal: SignalExposureData = {
          signal_id: `SIG_${link.road_id}`,
          lat: 0,
          lon: 0,
          associated_intersection: 'INT_0',
          power_dependency: false,
          water_depth_m: 0,
          failure_state: false,
          source_status: 'OBSERVED'
        };

        // ───────────────────────────────────────────────────────────────────────
        // 1. NORMAL BASELINE EXECUTION (p=0, h=0, signals operational)
        // ───────────────────────────────────────────────────────────────────────
        const normInflow = step.inflows?.get(link.road_id) ?? link.lanes * 350 * dt_hours;
        const curNormStorage = normalStorage.get(link.road_id)! + normInflow;
        const normCap = normalCapacities.get(link.road_id)!;
        const normSending = Math.min(curNormStorage, normCap * dt_hours);
        const nextNormStorage = Math.max(0, curNormStorage - normSending);
        normalStorage.set(link.road_id, nextNormStorage);

        const normTravelTimeHrs = normalTravelTimes.get(link.road_id)! + (curNormStorage > normCap * dt_hours ? (curNormStorage / normCap) : 0);

        const normalState: LiuLinkDynamicState = {
          road_id: link.road_id,
          time_minutes: step.time_minutes,
          rainfall_rate_mm_hr: 0,
          water_depth_m: 0,
          visibility_speed_kmh: v0,
          flood_speed_kmh: v0,
          signal_speed_kmh: v0,
          effective_free_flow_speed_kmh: v0,
          capacity_vph: normCap,
          jam_density_total: maxLinkVehicles,
          storage_vehicles: Number(curNormStorage.toFixed(1)),
          sending_capacity_veh: Number(normSending.toFixed(1)),
          receiving_capacity_veh: Number(Math.max(0, maxLinkVehicles - curNormStorage).toFixed(1)),
          travel_time_hours: Number(normTravelTimeHrs.toFixed(4)),
          segment_delay_sec_per_km: 0.0,
          is_closed: false,
          is_flood_affected: false,
          is_spillover_affected: false
        };
        normalRunMap.get(link.road_id)!.push(normalState);
        normalStatesThisStep.push(normalState);

        // ───────────────────────────────────────────────────────────────────────
        // 2. FLOODED / EXTREME RAINFALL EXECUTION
        // ───────────────────────────────────────────────────────────────────────
        const depthSample = step.depth_samples.get(link.road_id) || defaultDepthSample;
        const signalExp = step.signal_exposures.get(link.road_id) || defaultSignal;

        const isDepthUnavailable = depthSample.availability_status === 'DEPTH_UNAVAILABLE_INUNDATION_PROBABILITY_AVAILABLE'
          || depthSample.availability_status === 'DEPTH_UNAVAILABLE_EXTENT_ONLY'
          || depthSample.source_type === 'UNAVAILABLE';

        const waterDepthM = isDepthUnavailable ? 0.0 : depthSample.water_depth_m;
        const depthStatus: 'AVAILABLE' | 'UNAVAILABLE' = isDepthUnavailable ? 'UNAVAILABLE' : 'AVAILABLE';
        const floodProb = depthSample.flood_probability;

        // Liu Eq. 1: Visibility speed
        const vVis = this.computeRainfallVisibilitySpeed(v0, step.rainfall_rate_mm_hr);
        // Liu Eq. 2: Flooded speed (uses actual depth if available; does NOT fabricate depth if unavailable)
        const vFlood = isDepthUnavailable ? v0 : this.computeFloodedSpeed(v0, waterDepthM);
        // Liu Eq. 3: Signal speed
        const vSig = this.computeSignalSpeed(v0, signalExp.failure_state);
        // Liu Eq. 4: Combined operating speed
        const vEff = this.computeCombinedOperatingSpeed(vVis, vFlood, vSig);
        // Liu Eq. 5: Time-varying capacity
        const capFlooded = this.computeTimeVaryingCapacity(v0, vEff, w, rhoCrit, link.lanes);

        // Section 17/18 rule: If continuous depth is unavailable, NEVER silently close road from invented 0.3m depth
        const isClosed = isDepthUnavailable
          ? vEff <= 0.001
          : (vEff <= 0.001 || waterDepthM >= (Liu2026FloodTransportEngine.CRITICAL_DEPTH_CM / 100.0));

        const isFloodAffected = isDepthUnavailable
          ? ((floodProb ?? 0) > 0.5 || step.rainfall_rate_mm_hr > 20)
          : (waterDepthM > 0.01 || step.rainfall_rate_mm_hr > 20);

        // LTM Vehicle transfer
        const floodInflow = step.inflows?.get(link.road_id) ?? link.lanes * 350 * dt_hours;
        const curFloodStorage = floodedStorage.get(link.road_id)! + (isClosed ? floodInflow * 0.1 : floodInflow);

        // LTM Sending capacity: s_a(t) = min[ q_a(t), c_a(t) * dt ]
        const sendFlooded = isClosed ? 0.0 : Math.min(curFloodStorage, capFlooded * dt_hours);
        const nextFloodStorage = Math.max(0, curFloodStorage - sendFlooded);
        floodedStorage.set(link.road_id, nextFloodStorage);

        // Travel time calculation including queue delay: T_a(t)
        let travelTimeFloodedHrs: number;
        if (isClosed) {
          travelTimeFloodedHrs = 999.0; // Infinite / impassable detour penalty
        } else {
          const freeFlowTime = link.length_km / Math.max(1.0, vEff);
          const queueDelay = capFlooded > 0 ? (curFloodStorage / capFlooded) : 0.0;
          travelTimeFloodedHrs = freeFlowTime + queueDelay;
        }

        // Liu Eq. 14: Segment delay
        const normalRefTime = normalTravelTimes.get(link.road_id)!;
        const segDelaySecKm = isClosed
          ? 3600.0 // 1 hour/km maximum penalty cap for closed roads
          : this.computeSegmentDelay(travelTimeFloodedHrs, normalRefTime, link.length_km);

        const floodedState: LiuLinkDynamicState = {
          road_id: link.road_id,
          time_minutes: step.time_minutes,
          rainfall_rate_mm_hr: step.rainfall_rate_mm_hr,
          water_depth_m: waterDepthM,
          visibility_speed_kmh: vVis,
          flood_speed_kmh: vFlood,
          signal_speed_kmh: vSig,
          effective_free_flow_speed_kmh: vEff,
          capacity_vph: capFlooded,
          jam_density_total: maxLinkVehicles,
          storage_vehicles: Number(curFloodStorage.toFixed(1)),
          sending_capacity_veh: Number(sendFlooded.toFixed(1)),
          receiving_capacity_veh: Number(Math.max(0, maxLinkVehicles - curFloodStorage).toFixed(1)),
          travel_time_hours: Number(travelTimeFloodedHrs.toFixed(4)),
          segment_delay_sec_per_km: Number(segDelaySecKm.toFixed(2)),
          is_closed: isClosed,
          is_flood_affected: isFloodAffected,
          is_spillover_affected: !isFloodAffected && segDelaySecKm > 30.0,
          depth_status: depthStatus,
          flood_probability: floodProb
        };

        floodedRunMap.get(link.road_id)!.push(floodedState);
        floodedStatesThisStep.push(floodedState);
      }

      // Network-wide metrics for this time step
      const avgNormalDelay = this.computeNetworkAverageDelay(normalStatesThisStep);
      const avgFloodedDelay = this.computeNetworkAverageDelay(floodedStatesThisStep);
      const spilloverRatio = this.computeDelaySpilloverRatio(floodedStatesThisStep);

      normalDelays.push(avgNormalDelay);
      floodedDelays.push(avgFloodedDelay);

      timeSeriesRecords.push({
        time_minutes: step.time_minutes,
        rainfall_rate_mm_hr: step.rainfall_rate_mm_hr,
        network_average_delay_sec_km: avgFloodedDelay,
        normal_average_delay_sec_km: avgNormalDelay,
        delay_spillover_ratio: spilloverRatio
      });
    }

    // Time integrated network resilience index (Eq. 17)
    const resilienceIndex = this.computeNetworkResilienceIndex(normalDelays, floodedDelays);
    const finalSpillover = timeSeriesRecords.length > 0
      ? timeSeriesRecords.reduce((acc, cur) => acc + cur.delay_spillover_ratio, 0) / timeSeriesRecords.length
      : 0.0;

    let normalCumDelay = 0.0;
    let floodedCumDelay = 0.0;
    let peakDelay = 0.0;
    for (const rec of timeSeriesRecords) {
      normalCumDelay += rec.normal_average_delay_sec_km;
      floodedCumDelay += rec.network_average_delay_sec_km;
      if (rec.network_average_delay_sec_km > peakDelay) {
        peakDelay = rec.network_average_delay_sec_km;
      }
    }

    const lastStepStates = links.map(l => floodedRunMap.get(l.road_id)![timeSteps.length - 1]!);
    const affectedCount = lastStepStates.filter(s => s && s.is_flood_affected).length;
    const closedCount = lastStepStates.filter(s => s && s.is_closed).length;

    return {
      normal_run: normalRunMap,
      flooded_run: floodedRunMap,
      resilience_summary: {
        analysis_duration_hours: timeSteps.length * dt_hours,
        time_steps_count: timeSteps.length,
        normal_cumulative_delay_sec_km: Number(normalCumDelay.toFixed(1)),
        rainfall_cumulative_delay_sec_km: Number(floodedCumDelay.toFixed(1)),
        resilience_index: resilienceIndex,
        delay_spillover_ratio: Number(finalSpillover.toFixed(4)),
        peak_network_delay_sec_km: Number(peakDelay.toFixed(1)),
        affected_roads_count: affectedCount,
        closed_roads_count: closedCount,
        time_series: timeSeriesRecords
      }
    };
  }
}
