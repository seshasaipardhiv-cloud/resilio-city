import React, { useState, useEffect } from 'react';

export type EmergencyServiceType = 'ALL' | 'HOSPITAL' | 'FIRE_STATION' | 'POLICE_HEADQUARTERS' | 'EMERGENCY_SHELTER';
export type OriginInputMode = 'MAP_CLICK' | 'SEARCHED_ADDRESS' | 'ROAD_SELECTION' | 'COORDINATE_PAIR';
export type RouteCriteria = 'FASTEST_ROUTE' | 'SAFEST_ROUTE' | 'BALANCED_ROUTE';

interface EmergencyFacility {
  id: string;
  name: string;
  type: 'HOSPITAL' | 'FIRE_STATION' | 'POLICE_HEADQUARTERS' | 'EMERGENCY_SHELTER';
  lat: number;
  lon: number;
  capacity?: number;
  status: 'OPERATIONAL' | 'DEGRADED' | 'ISOLATED' | 'OFFLINE';
  address?: string;
}

interface RouteSegment {
  edge_id: string;
  road_name: string;
  length_meters: number;
  free_flow_speed_kmh: number;
  hazard_speed_kmh: number;
  hazard_impact_status: 'CLEAR' | 'HAZARD_SLOWED' | 'IMPASSABLE' | 'DEBRIS';
  hazard_depth_or_intensity?: number;
}

interface RouteOption {
  route_id: string;
  criteria: RouteCriteria;
  label: string;
  distance_meters: number;
  distance_km: number;
  baseline_travel_time_seconds: number;
  hazard_travel_time_seconds: number;
  baseline_travel_time_minutes: number;
  hazard_travel_time_minutes: number;
  hazard_delay_minutes: number;
  path_edge_ids: string[];
  path_node_ids: string[];
  path_segments: RouteSegment[];
  speed_attribution: 'MODELLING_ASSUMPTION';
  traffic_status: 'NOT_AVAILABLE';
  distance_provenance: 'GRAPH_GROUNDED_DISTANCE';
  safety_score: number;
  passable: boolean;
}

interface SnappedOrigin {
  input_type: OriginInputMode;
  provided_lat?: number;
  provided_lon?: number;
  provided_address?: string;
  provided_road_id?: string;
  snapped_node_id: string;
  snapped_road_id: string;
  snapped_road_name: string;
  snapping_distance_meters: number;
  within_city_boundary: boolean;
  boundary_warning?: string;
}

interface EmergencyRoutingResponse {
  city_id: string;
  status: 'ROUTE_SUCCESS' | 'ROUTE_DEGRADED' | 'ROUTE_UNAVAILABLE' | 'FACILITY_DATA_UNAVAILABLE' | 'LOCATION_DATA_UNAVAILABLE';
  reason?: string;
  origin_details: SnappedOrigin;
  destination_facility: EmergencyFacility;
  available_routes: {
    FASTEST_ROUTE?: RouteOption;
    SAFEST_ROUTE?: RouteOption;
    BALANCED_ROUTE?: RouteOption;
  };
  recommended_route_criteria: RouteCriteria;
  computed_at: string;
}

interface EmergencyTimelineMilestone {
  milestone_id: string;
  stage_name: string;
  elapsed_minutes: number;
  timestamp: string;
  location_name: string;
  hazard_state_at_location: string;
  speed_kmh: number;
  status: 'COMPLETED' | 'IN_TRANSIT' | 'PROJECTED';
}

interface EmergencyRoutingPanelProps {
  cityId: string;
  backendUrl?: string;
  mapClickedCoordinate?: { lat: number; lon: number } | null;
  onRouteSelect?: (route: RouteOption) => void;
  onClose?: () => void;
  initialOriginMode?: OriginInputMode;
  initialRoadId?: string;
  initialRoadName?: string;
  isEmbedded?: boolean;
}

export const EmergencyRoutingPanel: React.FC<EmergencyRoutingPanelProps> = ({
  cityId,
  backendUrl = 'http://localhost:3000',
  mapClickedCoordinate,
  onRouteSelect,
  onClose,
  initialOriginMode,
  initialRoadId,
  initialRoadName,
  isEmbedded = false
}) => {
  // Origin states
  const [originMode, setOriginMode] = useState<OriginInputMode>(initialOriginMode || (initialRoadId ? 'ROAD_SELECTION' : 'MAP_CLICK'));
  const [customLat, setCustomLat] = useState<string>('17.385');
  const [customLon, setCustomLon] = useState<string>('78.486');
  const [searchAddress, setSearchAddress] = useState<string>('');
  const [selectedCorridorId, setSelectedCorridorId] = useState<string>(initialRoadId || '');

  // Facility states
  const [facilities, setFacilities] = useState<EmergencyFacility[]>([]);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>('');
  const [serviceTypeFilter, setServiceTypeFilter] = useState<EmergencyServiceType>('ALL');

  // Route result states
  const [activeTab, setActiveTab] = useState<'ROUTES' | 'ITINERARY' | 'TRIP_TIMELINE' | 'SERVICE_AREA'>('ROUTES');
  const [activeCriteria, setActiveCriteria] = useState<RouteCriteria>('FASTEST_ROUTE');
  const [routingResult, setRoutingResult] = useState<EmergencyRoutingResponse | null>(null);
  const [timelineMilestones, setTimelineMilestones] = useState<EmergencyTimelineMilestone[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [facilitiesLoading, setFacilitiesLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [timelineLoading, setTimelineLoading] = useState<boolean>(false);

  // Stage R5: Emergency Service Area Analysis state
  const [serviceAreaResult, setServiceAreaResult] = useState<any | null>(null);
  const [serviceAreaLoading, setServiceAreaLoading] = useState<boolean>(false);
  const [serviceAreaCutoff, setServiceAreaCutoff] = useState<number>(30);

  // Sync initialRoadId when prop changes
  useEffect(() => {
    if (initialRoadId) {
      setOriginMode('ROAD_SELECTION');
      setSelectedCorridorId(initialRoadId);
    }
  }, [initialRoadId]);

  // Sync map click coordinate into custom lat/lon
  useEffect(() => {
    if (mapClickedCoordinate) {
      setOriginMode('MAP_CLICK');
      setCustomLat(mapClickedCoordinate.lat.toFixed(5));
      setCustomLon(mapClickedCoordinate.lon.toFixed(5));
    }
  }, [mapClickedCoordinate]);

  // Load facilities for active city
  useEffect(() => {
    let isMounted = true;
    setFacilitiesLoading(true);
    setError(null);
    setRoutingResult(null);

    fetch(`${backendUrl}/api/cities/${cityId}/emergency-facilities`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching facilities`);
        return res.json();
      })
      .then((data) => {
        if (isMounted) {
          const facList: EmergencyFacility[] = data.facilities || [];
          setFacilities(facList);
          if (facList.length > 0) {
            setSelectedFacilityId(facList[0].id);
          } else {
            setSelectedFacilityId('');
          }
          setFacilitiesLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message);
          setFacilitiesLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [cityId, backendUrl]);

  // Compute emergency route
  const handleComputeRoute = async () => {
    setLoading(true);
    setError(null);

    const payload: any = {
      origin_type: originMode,
      destination_facility_id: selectedFacilityId || undefined,
      service_type: serviceTypeFilter !== 'ALL' ? serviceTypeFilter : undefined
    };

    if (originMode === 'MAP_CLICK' || originMode === 'COORDINATE_PAIR') {
      const lat = parseFloat(customLat);
      const lon = parseFloat(customLon);
      if (isNaN(lat) || isNaN(lon)) {
        setError('Please enter valid numerical latitude and longitude coordinates.');
        setLoading(false);
        return;
      }
      payload.origin_lat = lat;
      payload.origin_lon = lon;
    } else if (originMode === 'SEARCHED_ADDRESS') {
      if (!searchAddress.trim()) {
        setError('Please enter an address or landmark within the city.');
        setLoading(false);
        return;
      }
      payload.address = searchAddress.trim();
    } else if (originMode === 'ROAD_SELECTION') {
      if (!selectedCorridorId.trim()) {
        setError('Please select or specify a road corridor ID.');
        setLoading(false);
        return;
      }
      payload.road_id = selectedCorridorId.trim();
    }

    try {
      const res = await fetch(`${backendUrl}/api/cities/${cityId}/emergency-routing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data: EmergencyRoutingResponse = await res.json();
      if (!res.ok || data.status === 'ROUTE_UNAVAILABLE' || data.status === 'FACILITY_DATA_UNAVAILABLE') {
        setError(data.reason || `Routing solver returned status: ${data.status}`);
        setRoutingResult(data);
      } else {
        setRoutingResult(data);
        const bestRoute = data.available_routes?.[activeCriteria] || data.available_routes?.FASTEST_ROUTE;
        if (bestRoute && onRouteSelect) {
          onRouteSelect(bestRoute);
        }
      }
      setLoading(false);
    } catch (err: any) {
      setError(err.message || 'Failed to compute emergency route.');
      setLoading(false);
    }
  };

  // Fetch trip timeline
  const handleFetchTripTimeline = async () => {
    if (!routingResult || !currentRoute) return;
    setTimelineLoading(true);

    try {
      const res = await fetch(`${backendUrl}/api/cities/${cityId}/emergency-timeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          route_id: currentRoute.route_id,
          origin_details: routingResult.origin_details,
          destination_facility: routingResult.destination_facility,
          route_option: currentRoute
        })
      });

      const data = await res.json();
      setTimelineMilestones(data.milestones || []);
      setTimelineLoading(false);
    } catch {
      setTimelineLoading(false);
    }
  };

  // Stage R5: Fetch Emergency Service Area
  const handleFetchServiceArea = async (cutoff = serviceAreaCutoff) => {
    setServiceAreaLoading(true);
    try {
      const lat = originMode === 'COORDINATE_PAIR' ? customLat : (mapClickedCoordinate?.lat || 17.385);
      const lon = originMode === 'COORDINATE_PAIR' ? customLon : (mapClickedCoordinate?.lon || 78.486);
      const roadParam = originMode === 'ROAD_SELECTION' && selectedCorridorId ? `&road_id=${encodeURIComponent(selectedCorridorId)}` : '';
      const res = await fetch(`${backendUrl}/api/cities/${cityId}/emergency-area?lat=${lat}&lon=${lon}&cutoff_minutes=${cutoff}${roadParam}`);
      if (res.ok) {
        const data = await res.json();
        setServiceAreaResult(data);
      }
    } catch (e) {
      console.error('Failed to fetch emergency service area:', e);
    } finally {
      setServiceAreaLoading(false);
    }
  };

  const filteredFacilities = facilities.filter(
    (f) => serviceTypeFilter === 'ALL' || f.type === serviceTypeFilter
  );

  const currentRoute = routingResult?.available_routes?.[activeCriteria];

  return (
    <div
      id="r4-emergency-panel"
      data-testid="r4-emergency-panel"
      className="resilio-emergency-hud"
      style={{
        position: isEmbedded ? 'relative' : 'fixed',
        top: isEmbedded ? 'auto' : 64,
        right: isEmbedded ? 'auto' : 20,
        width: isEmbedded ? '100%' : 540,
        maxHeight: isEmbedded ? 'none' : 'calc(100vh - 84px)',
        backgroundColor: isEmbedded ? 'rgba(8, 15, 30, 0.75)' : 'rgba(8, 15, 30, 0.96)',
        backdropFilter: 'blur(28px)',
        WebkitBackdropFilter: 'blur(28px)',
        border: '1px solid rgba(244, 63, 94, 0.4)',
        borderRadius: isEmbedded ? 16 : 20,
        boxShadow: isEmbedded ? '0 0 30px rgba(0, 0, 0, 0.5)' : '0 0 60px rgba(0, 0, 0, 0.85), 0 0 25px rgba(244, 63, 94, 0.2)',
        color: '#e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        zIndex: isEmbedded ? 1 : 2100,
        overflow: 'hidden',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif"
      }}
    >
      {/* Top Accent Line */}
      <div
        style={{
          height: 3,
          width: '100%',
          background: 'linear-gradient(90deg, #f43f5e 0%, #f59e0b 50%, #38bdf8 100%)'
        }}
      />

      {/* Header */}
      <div
        style={{
          padding: '16px 20px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background: 'rgba(244, 63, 94, 0.15)',
              border: '1px solid rgba(244, 63, 94, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 16
            }}
          >
            🚑
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h3 style={{ fontSize: 14, fontWeight: 900, color: '#ffffff', letterSpacing: '0.03em', margin: 0 }}>
                LOCATION-SPECIFIC EMERGENCY ROUTING
              </h3>
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 800,
                  color: '#fda4af',
                  backgroundColor: 'rgba(244, 63, 94, 0.15)',
                  border: '1px solid rgba(244, 63, 94, 0.4)',
                  padding: '2px 6px',
                  borderRadius: 4
                }}
              >
                STAGE R4
              </span>
            </div>
            <p style={{ fontSize: 11, color: 'rgba(148, 163, 184, 0.85)', margin: '3px 0 0 0' }}>
              Multi-modal origin snapping • Graph Dijkstra • True edge distances
            </p>
          </div>
        </div>

        {onClose && (
          <button
            onClick={onClose}
            title="Close Emergency Routing"
            style={{
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              color: 'rgba(226, 232, 240, 0.8)',
              width: 30,
              height: 30,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              fontSize: 13,
              transition: 'all 0.2s'
            }}
          >
            ✕
          </button>
        )}
      </div>

      {/* Navigation Sub-Tabs */}
      <div
        style={{
          display: 'flex',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          backgroundColor: 'rgba(0, 0, 0, 0.2)'
        }}
      >
        <button
          onClick={() => setActiveTab('ROUTES')}
          style={{
            flex: 1,
            padding: '9px 0',
            fontSize: 11,
            fontWeight: 800,
            color: activeTab === 'ROUTES' ? '#fda4af' : 'rgba(148, 163, 184, 0.7)',
            borderBottom: activeTab === 'ROUTES' ? '2px solid #f43f5e' : 'none',
            background: 'transparent',
            borderTop: 'none',
            borderLeft: 'none',
            borderRight: 'none',
            cursor: 'pointer'
          }}
        >
          ROUTE DISPATCH
        </button>
        <button
          onClick={() => setActiveTab('ITINERARY')}
          disabled={!currentRoute}
          style={{
            flex: 1,
            padding: '9px 0',
            fontSize: 11,
            fontWeight: 800,
            color: activeTab === 'ITINERARY' ? '#fda4af' : 'rgba(148, 163, 184, 0.5)',
            borderBottom: activeTab === 'ITINERARY' ? '2px solid #f43f5e' : 'none',
            background: 'transparent',
            borderTop: 'none',
            borderLeft: 'none',
            borderRight: 'none',
            cursor: currentRoute ? 'pointer' : 'not-allowed'
          }}
        >
          ITINERARY ({currentRoute?.path_segments?.length || 0})
        </button>
        <button
          onClick={() => {
            setActiveTab('TRIP_TIMELINE');
            handleFetchTripTimeline();
          }}
          disabled={!currentRoute}
          style={{
            flex: 1,
            padding: '9px 0',
            fontSize: 11,
            fontWeight: 800,
            color: activeTab === 'TRIP_TIMELINE' ? '#fda4af' : 'rgba(148, 163, 184, 0.5)',
            borderBottom: activeTab === 'TRIP_TIMELINE' ? '2px solid #f43f5e' : 'none',
            background: 'transparent',
            borderTop: 'none',
            borderLeft: 'none',
            borderRight: 'none',
            cursor: currentRoute ? 'pointer' : 'not-allowed'
          }}
        >
          TRIP TIMELINE
        </button>
        <button
          onClick={() => {
            setActiveTab('SERVICE_AREA');
            handleFetchServiceArea();
          }}
          id="btn-tab-emergency-service-area"
          data-testid="btn-tab-emergency-service-area"
          style={{
            flex: 1,
            padding: '9px 0',
            fontSize: 11,
            fontWeight: 800,
            color: activeTab === 'SERVICE_AREA' ? '#fda4af' : 'rgba(148, 163, 184, 0.5)',
            borderBottom: activeTab === 'SERVICE_AREA' ? '2px solid #f43f5e' : 'none',
            background: 'transparent',
            borderTop: 'none',
            borderLeft: 'none',
            borderRight: 'none',
            cursor: 'pointer'
          }}
        >
          SERVICE AREA
        </button>
      </div>

      {/* Main Body */}
      <div style={{ padding: 18, overflowY: 'auto', flex: 1, maxHeight: 'calc(100vh - 210px)' }}>
        {activeTab === 'ROUTES' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* 1. Origin Selector */}
            <div style={{ padding: 12, borderRadius: 12, background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', marginBottom: 8 }}>
                1. INCIDENT ORIGIN SPECIFICATION
              </div>

              {/* Mode Buttons */}
              <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                {(['MAP_CLICK', 'SEARCHED_ADDRESS', 'ROAD_SELECTION', 'COORDINATE_PAIR'] as OriginInputMode[]).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => setOriginMode(mode)}
                    style={{
                      flex: 1,
                      padding: '6px 4px',
                      borderRadius: 6,
                      fontSize: 9,
                      fontWeight: 800,
                      background: originMode === mode ? 'rgba(244, 63, 94, 0.25)' : 'rgba(255, 255, 255, 0.04)',
                      border: originMode === mode ? '1px solid rgba(244, 63, 94, 0.6)' : '1px solid rgba(255, 255, 255, 0.08)',
                      color: originMode === mode ? '#ffffff' : '#94a3b8',
                      cursor: 'pointer'
                    }}
                  >
                    {mode.replace('_', ' ')}
                  </button>
                ))}
              </div>

              {/* Input Based on Mode */}
              {originMode === 'MAP_CLICK' && (
                <div style={{ fontSize: 11, color: '#cbd5e1' }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span>Map Click Target:</span>
                    <strong style={{ color: '#38bdf8' }}>{customLat}, {customLon}</strong>
                  </div>
                  <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 4 }}>
                    Tip: Click anywhere on the map to snap an emergency dispatch origin.
                  </div>
                </div>
              )}

              {originMode === 'SEARCHED_ADDRESS' && (
                <input
                  type="text"
                  placeholder="Enter landmark or street (e.g. Jubilee Hills Checkpost)..."
                  value={searchAddress}
                  onChange={(e) => setSearchAddress(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'rgba(15, 23, 42, 0.8)',
                    border: '1px solid rgba(244, 63, 94, 0.3)',
                    color: '#f8fafc',
                    fontSize: 11,
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              )}

              {originMode === 'ROAD_SELECTION' && (
                <input
                  type="text"
                  placeholder="Enter road or corridor ID (e.g. HYD_PVNR_01)..."
                  value={selectedCorridorId}
                  onChange={(e) => setSelectedCorridorId(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'rgba(15, 23, 42, 0.8)',
                    border: '1px solid rgba(244, 63, 94, 0.3)',
                    color: '#f8fafc',
                    fontSize: 11,
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              )}

              {originMode === 'COORDINATE_PAIR' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <label style={{ fontSize: 9, color: '#94a3b8' }}>LATITUDE</label>
                    <input
                      type="text"
                      value={customLat}
                      onChange={(e) => setCustomLat(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '6px 10px',
                        borderRadius: 6,
                        background: 'rgba(15, 23, 42, 0.8)',
                        border: '1px solid rgba(244, 63, 94, 0.3)',
                        color: '#f8fafc',
                        fontSize: 11,
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 9, color: '#94a3b8' }}>LONGITUDE</label>
                    <input
                      type="text"
                      value={customLon}
                      onChange={(e) => setCustomLon(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '6px 10px',
                        borderRadius: 6,
                        background: 'rgba(15, 23, 42, 0.8)',
                        border: '1px solid rgba(244, 63, 94, 0.3)',
                        color: '#f8fafc',
                        fontSize: 11,
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Origin Snapping Feedback */}
              {routingResult?.origin_details && (
                <div
                  id="origin-snapping-feedback-card"
                  data-testid="origin-snapping-feedback-card"
                  style={{
                    marginTop: 10,
                    padding: 10,
                    borderRadius: 8,
                    background: 'rgba(0, 0, 0, 0.4)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    fontSize: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255, 255, 255, 0.06)', paddingBottom: 4, marginBottom: 2 }}>
                    <span style={{ color: '#c084fc', fontWeight: 800, letterSpacing: '0.04em' }}>SELECTED ORIGIN</span>
                    <span style={{ color: '#38bdf8', fontWeight: 700, fontFamily: 'monospace' }}>
                      MODE: {routingResult.origin_details.input_type}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#94a3b8' }}>LATITUDE:</span>
                    <span style={{ color: '#ffffff', fontFamily: 'monospace', fontWeight: 700 }}>
                      {routingResult.origin_details.provided_lat != null ? routingResult.origin_details.provided_lat.toFixed(5) : 'Snapped from corridor'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#94a3b8' }}>LONGITUDE:</span>
                    <span style={{ color: '#ffffff', fontFamily: 'monospace', fontWeight: 700 }}>
                      {routingResult.origin_details.provided_lon != null ? routingResult.origin_details.provided_lon.toFixed(5) : 'Snapped from corridor'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#94a3b8' }}>MATCHED ROAD:</span>
                    <span style={{ color: '#38bdf8', fontWeight: 700 }}>
                      {routingResult.origin_details.snapped_road_name} ({routingResult.origin_details.snapped_road_id})
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#94a3b8' }}>SNAP DISTANCE:</span>
                    <span style={{ color: '#e2e8f0', fontWeight: 700 }}>&plusmn;{routingResult.origin_details.snapping_distance_meters.toFixed(1)}m</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#94a3b8' }}>DATA STATUS:</span>
                    <span style={{ color: routingResult.origin_details.within_city_boundary ? '#34d399' : '#f43f5e', fontWeight: 800 }}>
                      {routingResult.origin_details.within_city_boundary ? '✓ ISOLATED WITHIN CITY (STATIC SPEED)' : '⚠️ OUTSIDE CITY BOUNDARY'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Destination Facility Selector */}
            <div style={{ padding: 12, borderRadius: 12, background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8' }}>
                  2. EMERGENCY DESTINATION FACILITY
                </span>
                <select
                  value={serviceTypeFilter}
                  onChange={(e) => setServiceTypeFilter(e.target.value as EmergencyServiceType)}
                  style={{
                    padding: '3px 8px',
                    borderRadius: 6,
                    background: 'rgba(15, 23, 42, 0.9)',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                    color: '#cbd5e1',
                    fontSize: 10
                  }}
                >
                  <option value="ALL">All Services</option>
                  <option value="HOSPITAL">Hospitals</option>
                  <option value="FIRE_STATION">Fire Stations</option>
                  <option value="POLICE_HEADQUARTERS">Police HQ</option>
                  <option value="EMERGENCY_SHELTER">Shelters</option>
                </select>
              </div>

              {facilitiesLoading ? (
                <div style={{ fontSize: 11, color: '#94a3b8' }}>Loading authoritative facility catalog...</div>
              ) : filteredFacilities.length > 0 ? (
                <select
                  value={selectedFacilityId}
                  onChange={(e) => setSelectedFacilityId(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'rgba(15, 23, 42, 0.8)',
                    border: '1px solid rgba(244, 63, 94, 0.3)',
                    color: '#f8fafc',
                    fontSize: 11,
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                >
                  {filteredFacilities.map((fac) => (
                    <option key={fac.id} value={fac.id}>
                      {fac.name} ({fac.type}) — {fac.status}
                    </option>
                  ))}
                </select>
              ) : (
                <div
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: '#fda4af',
                    fontSize: 11
                  }}
                >
                  <strong>FACILITY_DATA_UNAVAILABLE:</strong> No authoritative municipal emergency facilities registered for this city. Straight-line fallback prohibited.
                </div>
              )}
            </div>

            {/* Compute Button */}
            <button
              onClick={handleComputeRoute}
              disabled={loading || facilitiesLoading || filteredFacilities.length === 0}
              style={{
                padding: '12px',
                borderRadius: 12,
                background: 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                color: '#ffffff',
                fontSize: 12,
                fontWeight: 900,
                cursor: loading || filteredFacilities.length === 0 ? 'not-allowed' : 'pointer',
                boxShadow: '0 0 20px rgba(244, 63, 94, 0.4)',
                transition: 'all 0.2s'
              }}
            >
              {loading ? 'Evaluating Topological Dijkstra Routing...' : '🚑 COMPUTE LOCATION-SPECIFIC ROUTE'}
            </button>

            {/* Error Message */}
            {error && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  color: '#fda4af',
                  fontSize: 11
                }}
              >
                {error}
              </div>
            )}

            {/* 3. Routing Results & Criteria Selector */}
            {routingResult?.available_routes && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {/* 3 Route Tabs */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                  {(['FASTEST_ROUTE', 'SAFEST_ROUTE', 'BALANCED_ROUTE'] as RouteCriteria[]).map((crit) => {
                    const opt = routingResult.available_routes[crit];
                    const isSelected = activeCriteria === crit;
                    return (
                      <button
                        key={crit}
                        disabled={!opt}
                        onClick={() => {
                          setActiveCriteria(crit);
                          if (opt && onRouteSelect) onRouteSelect(opt);
                        }}
                        style={{
                          padding: '10px 6px',
                          borderRadius: 10,
                          background: isSelected ? 'rgba(244, 63, 94, 0.25)' : 'rgba(255, 255, 255, 0.03)',
                          border: isSelected ? '1px solid rgba(244, 63, 94, 0.8)' : '1px solid rgba(255, 255, 255, 0.06)',
                          color: isSelected ? '#ffffff' : '#94a3b8',
                          cursor: opt ? 'pointer' : 'not-allowed',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 4
                        }}
                      >
                        <span style={{ fontSize: 9, fontWeight: 800 }}>{crit.replace('_ROUTE', '')}</span>
                        <span style={{ fontSize: 13, fontWeight: 900, color: isSelected ? '#38bdf8' : '#e2e8f0' }}>
                          {opt ? `${opt.hazard_travel_time_minutes.toFixed(1)}m` : 'N/A'}
                        </span>
                        <span style={{ fontSize: 9, color: '#64748b' }}>
                          {opt ? `${opt.distance_km.toFixed(2)}km` : '-'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Route Metrics */}
                {currentRoute && (
                  <div style={{ padding: 14, borderRadius: 14, background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 12, fontWeight: 900, color: '#ffffff' }}>{currentRoute.label}</span>
                      <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 4, background: 'rgba(16, 185, 129, 0.2)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.4)', fontWeight: 800 }}>
                        {currentRoute.distance_provenance}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 4 }}>
                      <div style={{ padding: 8, borderRadius: 8, background: 'rgba(0, 0, 0, 0.25)' }}>
                        <div style={{ fontSize: 9, color: '#94a3b8' }}>ROUTE DISTANCE</div>
                        <div style={{ fontSize: 15, fontWeight: 900, color: '#38bdf8', marginTop: 2 }}>
                          {currentRoute.distance_km.toFixed(2)} km
                        </div>
                        <div style={{ fontSize: 8, color: '#64748b', marginTop: 2 }}>&Sigma; edge.length_meters</div>
                      </div>

                      <div style={{ padding: 8, borderRadius: 8, background: 'rgba(0, 0, 0, 0.25)' }}>
                        <div style={{ fontSize: 9, color: '#94a3b8' }}>HAZARD ETA (DELAY)</div>
                        <div style={{ fontSize: 15, fontWeight: 900, color: '#fda4af', marginTop: 2 }}>
                          {currentRoute.hazard_travel_time_minutes.toFixed(1)} mins
                          <span style={{ fontSize: 11, color: '#f43f5e', marginLeft: 4 }}>
                            (+{currentRoute.hazard_delay_minutes.toFixed(1)}m)
                          </span>
                        </div>
                        <div style={{ fontSize: 8, color: '#64748b', marginTop: 2 }}>
                          Baseline: {currentRoute.baseline_travel_time_minutes.toFixed(1)} mins
                        </div>
                      </div>
                    </div>

                    <div style={{ fontSize: 10, color: '#94a3b8', display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Traversed Segments:</span>
                        <strong style={{ color: '#e2e8f0' }}>{currentRoute.path_segments?.length || currentRoute.path_edge_ids?.length} edges</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Road Speed Baseline:</span>
                        <strong style={{ color: '#c084fc' }}>{currentRoute.speed_attribution}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Real-Time Traffic:</span>
                        <strong style={{ color: '#fbbf24' }}>{currentRoute.traffic_status}</strong>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ITINERARY */}
        {activeTab === 'ITINERARY' && currentRoute && (
          <div>
            <h4 style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', letterSpacing: '0.04em', marginBottom: 10 }}>
              TURN-BY-TURN TOPOLOGICAL ITINERARY
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {currentRoute.path_segments?.map((seg, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    background: 'rgba(255, 255, 255, 0.02)',
                    border: '1px solid rgba(255, 255, 255, 0.05)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 11
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, color: '#ffffff' }}>
                      {idx + 1}. {seg.road_name}
                    </div>
                    <div style={{ fontSize: 9, color: '#94a3b8', marginTop: 2 }}>
                      Edge: {seg.edge_id} • {seg.length_meters.toFixed(1)}m
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 10, fontWeight: 800, color: seg.hazard_impact_status === 'CLEAR' ? '#34d399' : '#fda4af' }}>
                      {seg.hazard_impact_status}
                    </div>
                    <div style={{ fontSize: 9, color: '#64748b', marginTop: 2 }}>
                      {seg.hazard_speed_kmh.toFixed(0)} km/h (was {seg.free_flow_speed_kmh.toFixed(0)})
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: TRIP TIMELINE */}
        {activeTab === 'TRIP_TIMELINE' && (
          <div>
            <h4 style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', letterSpacing: '0.04em', marginBottom: 10 }}>
              TRIP-SPECIFIC CHRONOLOGICAL MILESTONES
            </h4>

            {timelineLoading ? (
              <div style={{ textAlign: 'center', padding: '30px 0', color: '#94a3b8' }}>
                <div>Generating trip-specific temporal sequence...</div>
              </div>
            ) : timelineMilestones.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, position: 'relative' }}>
                {timelineMilestones.map((milestone, idx) => (
                  <div
                    key={milestone.milestone_id || idx}
                    style={{
                      padding: '10px 14px',
                      borderRadius: 10,
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(244, 63, 94, 0.25)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 11
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 800, color: '#ffffff' }}>
                        {milestone.stage_name}
                      </div>
                      <div style={{ fontSize: 9, color: '#94a3b8', marginTop: 2 }}>
                        {milestone.location_name} • {milestone.hazard_state_at_location}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 12, fontWeight: 900, color: '#38bdf8' }}>
                        +{milestone.elapsed_minutes.toFixed(1)} mins
                      </div>
                      <div style={{ fontSize: 8, color: '#64748b', marginTop: 2 }}>
                        {milestone.timestamp}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '30px 0', color: '#64748b' }}>
                Click Trip Timeline above to compute chronological milestones.
              </div>
            )}
          </div>
        )}

        {/* TAB 4: EMERGENCY SERVICE AREA */}
        {activeTab === 'SERVICE_AREA' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Header & Controls */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h4 style={{ fontSize: 12, fontWeight: 800, color: '#ffffff', margin: 0 }}>
                  GRAPH TRAVEL-TIME SERVICE AREA (ISOCHRONE)
                </h4>
                <p style={{ fontSize: 10, color: '#94a3b8', margin: '2px 0 0 0' }}>
                  Isochrone reachability from selected origin over active municipal road graph
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 10, color: '#94a3b8' }}>Cutoff:</span>
                {[15, 30, 45].map((mins) => (
                  <button
                    key={mins}
                    onClick={() => {
                      setServiceAreaCutoff(mins);
                      handleFetchServiceArea(mins);
                    }}
                    style={{
                      padding: '4px 8px',
                      borderRadius: 6,
                      fontSize: 10,
                      fontWeight: 800,
                      backgroundColor: serviceAreaCutoff === mins ? 'rgba(244, 63, 94, 0.25)' : 'rgba(255, 255, 255, 0.05)',
                      border: serviceAreaCutoff === mins ? '1px solid #f43f5e' : '1px solid rgba(255, 255, 255, 0.1)',
                      color: serviceAreaCutoff === mins ? '#fda4af' : '#94a3b8',
                      cursor: 'pointer'
                    }}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>

            {/* Attribution Badges */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 9, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.3)' }}>
                SPEED: STATIC_SPEED
              </span>
              <span style={{ fontSize: 9, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: 'rgba(239, 68, 68, 0.15)', color: '#fda4af', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
                LIVE TRAFFIC: NOT_AVAILABLE
              </span>
              <span style={{ fontSize: 9, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: 'rgba(234, 179, 8, 0.15)', color: '#fde047', border: '1px solid rgba(234, 179, 8, 0.3)' }}>
                DISPATCH ETA: MODELLED
              </span>
              <span style={{ fontSize: 9, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: 'rgba(148, 163, 184, 0.15)', color: '#cbd5e1', border: '1px solid rgba(148, 163, 184, 0.3)' }}>
                DISPATCH STATUS: NOT_AVAILABLE
              </span>
            </div>

            {serviceAreaLoading ? (
              <div style={{ textAlign: 'center', padding: '30px 0', color: '#94a3b8' }}>
                Evaluating Graph Travel-Time Isochrones across all Facilities...
              </div>
            ) : serviceAreaResult ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Summary counts */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                  <div style={{ padding: 10, borderRadius: 8, background: 'rgba(0, 0, 0, 0.3)', border: '1px solid rgba(255, 255, 255, 0.06)', textAlign: 'center' }}>
                    <div style={{ fontSize: 9, color: '#94a3b8' }}>REACHABLE</div>
                    <div style={{ fontSize: 16, fontWeight: 900, color: '#4ade80' }}>{serviceAreaResult.reachable_count}</div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 8, background: 'rgba(0, 0, 0, 0.3)', border: '1px solid rgba(255, 255, 255, 0.06)', textAlign: 'center' }}>
                    <div style={{ fontSize: 9, color: '#94a3b8' }}>HOSPITALS</div>
                    <div style={{ fontSize: 16, fontWeight: 900, color: '#38bdf8' }}>{serviceAreaResult.reachable_hospitals?.length || 0}</div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 8, background: 'rgba(0, 0, 0, 0.3)', border: '1px solid rgba(255, 255, 255, 0.06)', textAlign: 'center' }}>
                    <div style={{ fontSize: 9, color: '#94a3b8' }}>FIRE STATIONS</div>
                    <div style={{ fontSize: 16, fontWeight: 900, color: '#fbbf24' }}>{serviceAreaResult.reachable_fire_stations?.length || 0}</div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 8, background: 'rgba(0, 0, 0, 0.3)', border: '1px solid rgba(255, 255, 255, 0.06)', textAlign: 'center' }}>
                    <div style={{ fontSize: 9, color: '#94a3b8' }}>UNREACHABLE</div>
                    <div style={{ fontSize: 16, fontWeight: 900, color: '#f87171' }}>{serviceAreaResult.unreachable_count}</div>
                  </div>
                </div>

                {/* Reachable Facilities list */}
                <div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#4ade80', marginBottom: 6 }}>
                    ACCESSIBLE FACILITIES (WITHIN {serviceAreaCutoff} MIN)
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {[
                      ...(serviceAreaResult.reachable_hospitals || []),
                      ...(serviceAreaResult.reachable_fire_stations || []),
                      ...(serviceAreaResult.reachable_police_stations || [])
                    ].map((fac: any) => (
                      <div
                        key={fac.facility_id}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 8,
                          background: 'rgba(255, 255, 255, 0.02)',
                          border: '1px solid rgba(255, 255, 255, 0.06)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: 11
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 800, color: '#ffffff' }}>
                            {fac.name}
                          </div>
                          <div style={{ fontSize: 9, color: '#94a3b8', marginTop: 2 }}>
                            {fac.facility_type} • {fac.graph_distance_km} km (Graph Distance)
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 12, fontWeight: 900, color: '#38bdf8' }}>
                            {fac.scenario_eta_minutes.toFixed(1)}m ETA
                          </div>
                          <div style={{ fontSize: 9, color: fac.hazard_delay_minutes > 0 ? '#fbbf24' : '#34d399', marginTop: 2 }}>
                            {fac.hazard_delay_minutes > 0 ? `+${fac.hazard_delay_minutes.toFixed(1)}m delay` : 'Baseline speed'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Unreachable Facilities list */}
                {serviceAreaResult.unreachable_facilities?.length > 0 && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#f87171', marginBottom: 6 }}>
                      UNREACHABLE FACILITIES
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {serviceAreaResult.unreachable_facilities.map((fac: any) => (
                        <div
                          key={fac.facility_id}
                          style={{
                            padding: '8px 12px',
                            borderRadius: 8,
                            background: 'rgba(239, 68, 68, 0.04)',
                            border: '1px solid rgba(239, 68, 68, 0.15)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            fontSize: 11
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 700, color: '#fda4af' }}>
                              {fac.name} ({fac.facility_type})
                            </div>
                            <div style={{ fontSize: 9, color: '#fca5a5', marginTop: 2 }}>
                              {fac.route_failure_reason}
                            </div>
                          </div>
                          <span style={{ fontSize: 9, fontWeight: 800, padding: '2px 6px', borderRadius: 4, background: 'rgba(239, 68, 68, 0.2)', color: '#f87171' }}>
                            IMPASSABLE
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '30px 0', color: '#64748b' }}>
                Select an origin and click Compute or Service Area to calculate reachable facilities.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div
        style={{
          padding: '12px 20px',
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          backgroundColor: 'rgba(0, 0, 0, 0.3)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 10,
          color: 'rgba(148, 163, 184, 0.7)'
        }}
      >
        <span>Topological Network Routing v4.0</span>
        <span style={{ color: '#38bdf8', fontWeight: 700 }}>● GRAPH GROUNDED</span>
      </div>
    </div>
  );
};
