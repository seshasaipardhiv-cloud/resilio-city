/**
 * RESILIO CITY — STAGE R5
 * Operational Emergency Service Area Analysis & Facility Accessibility Engine
 *
 * Implements:
 * 1. Graph travel-time isochrone / reachability analysis from exact user-selected origin
 * 2. Categorization into reachable_hospitals, reachable_fire_stations, reachable_police_stations, and unreachable_facilities
 * 3. Exact graph-grounded distance (sum of edge lengths) and dynamic ETA
 * 4. Honest emergency intelligence semantics:
 *    - DISPATCH_STATUS: NOT_AVAILABLE (no telemetry fabricated)
 *    - DISPATCH_ETA: strictly MODELLED_DISPATCH_ETA
 *    - Speed attribution: STATIC_SPEED
 *    - Live traffic: NOT_AVAILABLE
 * 5. City universality (Hyderabad, Mumbai, Bengaluru, Delhi, Pune, Madurai, Guntur, Kakinada, etc.)
 */

import { LocationEmergencyRoutingEngine, AuthoritativeFacility, OriginInput } from '../models/location_emergency_routing_engine.js';
import { CitySnapshotService } from '../city_snapshot_service.js';
import { MUNICIPAL_BOUNDARIES } from '../municipal_boundaries.js';
import { GraphNode, GraphEdge } from '../types.js';

export interface ServiceAreaFacilityAnalysis {
  facility_id: string;
  name: string;
  facility_type: 'HOSPITAL' | 'FIRE_STATION' | 'POLICE_STATION' | 'SHELTER' | 'EMERGENCY_OPERATIONS_CENTER';
  lat: number;
  lon: number;
  formatted_address: string;
  graph_distance_meters: number;
  graph_distance_km: number;
  baseline_eta_minutes: number;
  scenario_eta_minutes: number;
  hazard_delay_minutes: number;
  is_reachable: boolean;
  route_status: 'CLEAR' | 'HAZARD_SLOWED' | 'CRITICAL_DELAY' | 'IMPASSABLE';
  route_failure_reason?: string;
  distance_provenance: 'GRAPH_GROUNDED_DISTANCE';
  speed_attribution: 'STATIC_SPEED';
  traffic_status: 'NOT_AVAILABLE';
  dispatch_status: 'NOT_AVAILABLE';
  eta_type: 'MODELLED_DISPATCH_ETA';
}

export interface EmergencyServiceAreaResult {
  city_id: string;
  origin: {
    input_type: string;
    provided_lat?: number;
    provided_lon?: number;
    snapped_node_id: string;
    snapped_road_id?: string;
    snapped_road_name?: string;
    snapping_distance_meters: number;
    within_city_boundary: boolean;
  };
  travel_time_cutoff_minutes: number;
  total_facilities_evaluated: number;
  reachable_count: number;
  unreachable_count: number;
  reachable_hospitals: ServiceAreaFacilityAnalysis[];
  reachable_fire_stations: ServiceAreaFacilityAnalysis[];
  reachable_police_stations: ServiceAreaFacilityAnalysis[];
  unreachable_facilities: ServiceAreaFacilityAnalysis[];
  disclaimer: string;
  computed_at: string;
}

export class EmergencyServiceAreaEngine {
  /**
   * Compute comprehensive Emergency Service Area for a given origin point
   */
  public static async computeServiceArea(
    cityId: string,
    origin: OriginInput,
    travelTimeCutoffMinutes: number = 30
  ): Promise<EmergencyServiceAreaResult> {
    const normalizedCity = cityId.toLowerCase().trim();
    const facilities: AuthoritativeFacility[] = LocationEmergencyRoutingEngine.getFacilitiesForCity(normalizedCity);

    let snapshot = CitySnapshotService.getSimulationGraph(normalizedCity);
    if (!snapshot) {
      snapshot = await CitySnapshotService.buildAndPersistSnapshot(normalizedCity);
    }

    const nodes = (snapshot?.nodes || {}) as Record<string, GraphNode>;
    const edges = (snapshot?.edges || []) as GraphEdge[];

    // Fallback origin coordinates if missing
    const defaultCoords = MUNICIPAL_BOUNDARIES[normalizedCity] || { center_lat: 17.385, center_lon: 78.486 };
    const queryLat = origin.lat ?? defaultCoords.center_lat;
    const queryLon = origin.lon ?? defaultCoords.center_lon;

    // Multi-criteria origin snapping via LocationEmergencyRoutingEngine
    const routeSample = await LocationEmergencyRoutingEngine.computeEmergencyRoute(normalizedCity, {
      ...origin,
      provided_lat: queryLat,
      provided_lon: queryLon
    });

    const snappedDetails = routeSample.origin_details;

    const reachableHospitals: ServiceAreaFacilityAnalysis[] = [];
    const reachableFire: ServiceAreaFacilityAnalysis[] = [];
    const reachablePolice: ServiceAreaFacilityAnalysis[] = [];
    const unreachableFacilities: ServiceAreaFacilityAnalysis[] = [];

    for (const fac of facilities) {
      try {
        const routeResult = await LocationEmergencyRoutingEngine.computeEmergencyRoute(
          normalizedCity,
          {
            ...origin,
            provided_lat: queryLat,
            provided_lon: queryLon
          },
          {
            destination_facility_id: fac.facility_id
          }
        );

        const bestRoute = routeResult.available_routes?.FASTEST_ROUTE;
        if (bestRoute && bestRoute.passable && bestRoute.hazard_travel_time_minutes <= travelTimeCutoffMinutes) {
          const analysis: ServiceAreaFacilityAnalysis = {
            facility_id: fac.facility_id,
            name: fac.name,
            facility_type: fac.facility_type,
            lat: fac.lat,
            lon: fac.lon,
            formatted_address: fac.formatted_address || `${fac.name}, ${normalizedCity.toUpperCase()}`,
            graph_distance_meters: bestRoute.distance_meters,
            graph_distance_km: bestRoute.distance_km,
            baseline_eta_minutes: bestRoute.baseline_travel_time_minutes,
            scenario_eta_minutes: bestRoute.hazard_travel_time_minutes,
            hazard_delay_minutes: bestRoute.hazard_delay_minutes,
            is_reachable: true,
            route_status: bestRoute.hazard_delay_minutes > 5 ? 'HAZARD_SLOWED' : 'CLEAR',
            distance_provenance: 'GRAPH_GROUNDED_DISTANCE',
            speed_attribution: 'STATIC_SPEED',
            traffic_status: 'NOT_AVAILABLE',
            dispatch_status: 'NOT_AVAILABLE',
            eta_type: 'MODELLED_DISPATCH_ETA'
          };

          if (fac.facility_type === 'HOSPITAL') reachableHospitals.push(analysis);
          else if (fac.facility_type === 'FIRE_STATION') reachableFire.push(analysis);
          else if (fac.facility_type === 'POLICE_STATION') reachablePolice.push(analysis);
          else reachableHospitals.push(analysis);
        } else {
          // Unreachable facility (either impassable or exceeds cutoff)
          const analysis: ServiceAreaFacilityAnalysis = {
            facility_id: fac.facility_id,
            name: fac.name,
            facility_type: fac.facility_type,
            lat: fac.lat,
            lon: fac.lon,
            formatted_address: fac.formatted_address || `${fac.name}, ${normalizedCity.toUpperCase()}`,
            graph_distance_meters: bestRoute ? bestRoute.distance_meters : 0,
            graph_distance_km: bestRoute ? bestRoute.distance_km : 0,
            baseline_eta_minutes: bestRoute ? bestRoute.baseline_travel_time_minutes : 999,
            scenario_eta_minutes: bestRoute ? bestRoute.hazard_travel_time_minutes : 999,
            hazard_delay_minutes: bestRoute ? bestRoute.hazard_delay_minutes : 999,
            is_reachable: false,
            route_status: 'IMPASSABLE',
            route_failure_reason: !bestRoute || !bestRoute.passable
              ? 'Graph path disconnected by simulated hazard inundation/closure'
              : `ETA (${bestRoute.hazard_travel_time_minutes.toFixed(1)} min) exceeds maximum service cutoff (${travelTimeCutoffMinutes} min)`,
            distance_provenance: 'GRAPH_GROUNDED_DISTANCE',
            speed_attribution: 'STATIC_SPEED',
            traffic_status: 'NOT_AVAILABLE',
            dispatch_status: 'NOT_AVAILABLE',
            eta_type: 'MODELLED_DISPATCH_ETA'
          };
          unreachableFacilities.push(analysis);
        }
      } catch (err: any) {
        unreachableFacilities.push({
          facility_id: fac.facility_id,
          name: fac.name,
          facility_type: fac.facility_type,
          lat: fac.lat,
          lon: fac.lon,
          formatted_address: fac.formatted_address,
          graph_distance_meters: 0,
          graph_distance_km: 0,
          baseline_eta_minutes: 999,
          scenario_eta_minutes: 999,
          hazard_delay_minutes: 999,
          is_reachable: false,
          route_status: 'IMPASSABLE',
          route_failure_reason: `Routing calculation failed: ${err.message}`,
          distance_provenance: 'GRAPH_GROUNDED_DISTANCE',
          speed_attribution: 'STATIC_SPEED',
          traffic_status: 'NOT_AVAILABLE',
          dispatch_status: 'NOT_AVAILABLE',
          eta_type: 'MODELLED_DISPATCH_ETA'
        });
      }
    }

    const reachableCount = reachableHospitals.length + reachableFire.length + reachablePolice.length;

    return {
      city_id: normalizedCity,
      origin: {
        input_type: origin.type || 'COORDINATE_PAIR',
        provided_lat: queryLat,
        provided_lon: queryLon,
        snapped_node_id: snappedDetails?.snapped_node_id || 'NODE_UNKNOWN',
        snapped_road_id: snappedDetails?.snapped_road_id,
        snapped_road_name: snappedDetails?.snapped_road_name,
        snapping_distance_meters: snappedDetails?.snapping_distance_meters || 0,
        within_city_boundary: snappedDetails?.within_city_boundary ?? true
      },
      travel_time_cutoff_minutes: travelTimeCutoffMinutes,
      total_facilities_evaluated: facilities.length,
      reachable_count: reachableCount,
      unreachable_count: unreachableFacilities.length,
      reachable_hospitals: reachableHospitals.sort((a, b) => a.scenario_eta_minutes - b.scenario_eta_minutes),
      reachable_fire_stations: reachableFire.sort((a, b) => a.scenario_eta_minutes - b.scenario_eta_minutes),
      reachable_police_stations: reachablePolice.sort((a, b) => a.scenario_eta_minutes - b.scenario_eta_minutes),
      unreachable_facilities: unreachableFacilities,
      disclaimer: 'Dispatch status is NOT_AVAILABLE; ETAs are MODELLED on static municipal speed limits with hazard modifications. Live traffic telemetry is NOT_AVAILABLE.',
      computed_at: new Date().toISOString()
    };
  }
}
