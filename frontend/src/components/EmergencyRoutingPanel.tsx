import React, { useState, useEffect } from 'react';
import type { EmergencyRouteResult, EmergencyRouteType, EmergencyConnectivitySummary } from '../types/stage9_types';

interface EmergencyFacility {
  id: string;
  name: string;
  type: string;
  nodeId: string;
  lat: number;
  lon: number;
  capacity?: number;
  status: string;
}

interface EmergencyRoutingPanelProps {
  cityId: string;
  backendUrl?: string;
  onRouteSelect?: (route: EmergencyRouteResult) => void;
  onClose?: () => void;
}

export const EmergencyRoutingPanel: React.FC<EmergencyRoutingPanelProps> = ({
  cityId,
  backendUrl = 'http://localhost:3000',
  onRouteSelect,
  onClose
}) => {
  const [facilities, setFacilities] = useState<EmergencyFacility[]>([]);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>('');
  const [activeCriteria, setActiveCriteria] = useState<EmergencyRouteType>('BALANCED_ROUTE');
  const [routes, setRoutes] = useState<{
    fastestRoute?: EmergencyRouteResult;
    lowestModeledRiskRoute?: EmergencyRouteResult;
    balancedRoute?: EmergencyRouteResult;
  } | null>(null);
  const [connectivitySummary, setConnectivitySummary] = useState<EmergencyConnectivitySummary | null>(null);
  const [simulatedClosure, setSimulatedClosure] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  type RouteRuntimeStatus = 'ROUTE_LOADING' | 'ROUTE_FULL' | 'ROUTE_DEGRADED' | 'ROUTE_UNAVAILABLE';
  const [routeRuntimeStatus, setRouteRuntimeStatus] = useState<RouteRuntimeStatus>('ROUTE_LOADING');
  const [unavailableReason, setUnavailableReason] = useState<{
    reason: string;
    rssMb?: number;
    thresholdMb?: number;
  } | null>(null);

  // Load facilities and routes
  const fetchRoutes = async (facId?: string, simulateClosed: boolean = false) => {
    setLoading(true);
    setError(null);
    setRouteRuntimeStatus('ROUTE_LOADING');
    setUnavailableReason(null);

    const payload: any = {
      facility_id: facId || selectedFacilityId
    };

    if (simulateClosed) {
      payload.closed_roads = ['ovt_559994dc-c325-40a1-87e5-5c90c7517ea5', 'HYD_PVNR_01'];
    }

    try {
      const res = await fetch(`${backendUrl}/api/cities/${cityId}/emergency-routes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        if (res.status === 503) {
          const errBody = await res.json().catch(() => null);
          setRouteRuntimeStatus('ROUTE_UNAVAILABLE');
          setUnavailableReason({
            reason: errBody?.reason || 'Computational capacity / memory protection threshold exceeded',
            rssMb: errBody?.current_rss_mb,
            thresholdMb: errBody?.threshold_mb
          });
          setError(errBody?.reason || `HTTP 503: Routing unavailable`);
          setRoutes(null);
          setConnectivitySummary(null);
          setLoading(false);
          return;
        }
        throw new Error(`HTTP ${res.status} fetching emergency routes`);
      }

      const data = await res.json();
      if (data.status === 'ROUTE_UNAVAILABLE' || data.routing_algorithm === 'NOT_AVAILABLE') {
        setRouteRuntimeStatus('ROUTE_UNAVAILABLE');
        setUnavailableReason({
          reason: data.reason || 'Graph routing unavailable',
          rssMb: data.current_rss_mb,
          thresholdMb: data.threshold_mb
        });
        setRoutes(null);
        setConnectivitySummary(null);
      } else {
        if (data.available_facilities && data.available_facilities.length > 0) {
          setFacilities(data.available_facilities);
          if (!selectedFacilityId && data.target_facility) {
            setSelectedFacilityId(data.target_facility.id);
          }
        }
        setRoutes(data.routes);
        setConnectivitySummary(data.connectivity_summary);
        setRouteRuntimeStatus(data.status === 'ROUTE_DEGRADED' ? 'ROUTE_DEGRADED' : 'ROUTE_FULL');

        const currentRoute =
          activeCriteria === 'FASTEST_ROUTE'
            ? data.routes?.fastestRoute
            : activeCriteria === 'LOWEST_MODELED_RISK_ROUTE'
            ? data.routes?.lowestModeledRiskRoute
            : data.routes?.balancedRoute;
        if (currentRoute && onRouteSelect) {
          onRouteSelect(currentRoute);
        }
      }
      setLoading(false);
    } catch (err: any) {
      setRouteRuntimeStatus('ROUTE_UNAVAILABLE');
      setError(err.message || 'Error fetching emergency routes');
      setUnavailableReason({
        reason: err.message || 'Network or server error encountered during graph traversal'
      });
      setRoutes(null);
      setConnectivitySummary(null);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoutes(undefined, simulatedClosure);
  }, [cityId]);

  const handleFacilityChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    setSelectedFacilityId(id);
    fetchRoutes(id, simulatedClosure);
  };

  const handleClosureToggle = () => {
    const nextState = !simulatedClosure;
    setSimulatedClosure(nextState);
    fetchRoutes(selectedFacilityId, nextState);
  };

  const currentRoute =
    activeCriteria === 'FASTEST_ROUTE'
      ? routes?.fastestRoute
      : activeCriteria === 'LOWEST_MODELED_RISK_ROUTE'
      ? routes?.lowestModeledRiskRoute
      : routes?.balancedRoute;

  const selectedFacility = facilities.find((f) => f.id === selectedFacilityId);

  return (
    <div
      id="emergency-routing-panel"
      style={{
        position: 'fixed',
        top: 64,
        right: 20,
        width: 440,
        maxHeight: 'calc(100vh - 84px)',
        backgroundColor: 'rgba(6, 14, 28, 0.95)',
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
        border: '1px solid rgba(0, 212, 255, 0.3)',
        borderRadius: 18,
        boxShadow: '0 0 50px rgba(0, 0, 0, 0.75), 0 0 20px rgba(0, 212, 255, 0.15)',
        color: '#dceeff',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 2000,
        overflow: 'hidden',
        fontFamily: "'Inter', sans-serif"
      }}
    >
      {/* Top Accent Line */}
      <div
        style={{
          height: 3,
          width: '100%',
          background: 'linear-gradient(90deg, #f43f5e 0%, #f59e0b 50%, #06b6d4 100%)'
        }}
      />

      {/* Header */}
      <div
        style={{
          padding: '14px 18px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 18 }}>🚑</span>
            <h3 style={{ fontSize: 14, fontWeight: 900, color: '#ffffff', letterSpacing: '0.04em' }}>
              EMERGENCY ROUTING HUD
            </h3>
            <span
              style={{
                fontSize: 9,
                fontWeight: 800,
                color: routeRuntimeStatus === 'ROUTE_UNAVAILABLE' ? '#f43f5e' : '#38bdf8',
                backgroundColor: routeRuntimeStatus === 'ROUTE_UNAVAILABLE' ? 'rgba(244, 63, 94, 0.15)' : 'rgba(6, 182, 212, 0.15)',
                border: routeRuntimeStatus === 'ROUTE_UNAVAILABLE' ? '1px solid rgba(244, 63, 94, 0.4)' : '1px solid rgba(6, 182, 212, 0.4)',
                padding: '2px 6px',
                borderRadius: 4
              }}
            >
              {routeRuntimeStatus === 'ROUTE_UNAVAILABLE' ? 'SOLVER OFFLINE' : 'TOPOLOGICAL EOC'}
            </span>
          </div>
          <p style={{ fontSize: 11, color: 'rgba(160, 200, 230, 0.65)', marginTop: 3 }}>
            {routeRuntimeStatus === 'ROUTE_FULL' && 'Grounded Dijkstra network pathfinding • Zero straight-line approximations'}
            {routeRuntimeStatus === 'ROUTE_DEGRADED' && 'Topological pathfinding degraded • Cache or provisional topology'}
            {routeRuntimeStatus === 'ROUTE_LOADING' && 'Evaluating topological Dijkstra pathfinding...'}
            {routeRuntimeStatus === 'ROUTE_UNAVAILABLE' && 'Routing computation unavailable • Real-time topological solver offline'}
          </p>
        </div>

        {onClose && (
          <button
            onClick={onClose}
            title="Close Emergency HUD"
            style={{
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              color: 'rgba(220, 238, 255, 0.7)',
              width: 28,
              height: 28,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              fontSize: 14,
              transition: 'all 0.2s'
            }}
          >
            ✕
          </button>
        )}
      </div>

      {/* Scrollable Content */}
      <div
        style={{
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          overflowY: 'auto'
        }}
      >
        {/* Destination Facility Selector */}
        <div
          style={{
            backgroundColor: 'rgba(10, 20, 38, 0.75)',
            border: '1px solid rgba(0, 212, 255, 0.2)',
            borderRadius: 12,
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 8
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#dceeff', display: 'flex', alignItems: 'center', gap: 6 }}>
              <span>🏥</span> Target Hospital / Emergency Facility:
            </label>
            {selectedFacility && (
              <span
                style={{
                  fontSize: 10,
                  fontFamily: "'JetBrains Mono', monospace",
                  padding: '2px 8px',
                  borderRadius: 12,
                  backgroundColor: 'rgba(255, 255, 255, 0.06)',
                  color: '#38bdf8',
                  border: '1px solid rgba(0, 212, 255, 0.3)'
                }}
              >
                {selectedFacility.type}
              </span>
            )}
          </div>
          <select
            value={selectedFacilityId}
            onChange={handleFacilityChange}
            style={{
              width: '100%',
              backgroundColor: '#050a14',
              border: '1px solid rgba(0, 212, 255, 0.3)',
              borderRadius: 8,
              padding: '8px 10px',
              fontSize: 12,
              color: '#ffffff',
              outline: 'none',
              cursor: 'pointer'
            }}
          >
            {facilities.map((fac) => (
              <option key={fac.id} value={fac.id} style={{ background: '#081020', color: '#fff' }}>
                {fac.name} • {fac.type} {fac.capacity ? `(${fac.capacity} beds)` : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Route Criteria Selector */}
        <div>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: 'rgba(220, 238, 255, 0.8)', marginBottom: 6 }}>
            Path Optimization Objective:
          </label>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 8,
              padding: 6,
              backgroundColor: 'rgba(10, 20, 38, 0.75)',
              borderRadius: 12,
              border: '1px solid rgba(255, 255, 255, 0.08)'
            }}
          >
            <button
              id="btn-route-fastest"
              disabled={routeRuntimeStatus === 'ROUTE_UNAVAILABLE'}
              onClick={() => {
                setActiveCriteria('FASTEST_ROUTE');
                if (routes?.fastestRoute && onRouteSelect) onRouteSelect(routes.fastestRoute);
              }}
              style={{
                padding: '8px 6px',
                borderRadius: 8,
                fontWeight: 800,
                textAlign: 'center',
                cursor: routeRuntimeStatus === 'ROUTE_UNAVAILABLE' ? 'not-allowed' : 'pointer',
                opacity: routeRuntimeStatus === 'ROUTE_UNAVAILABLE' ? 0.45 : 1,
                transition: 'all 0.2s',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
                background:
                  activeCriteria === 'FASTEST_ROUTE'
                    ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.3) 0%, rgba(234, 88, 12, 0.3) 100%)'
                    : 'transparent',
                border:
                  activeCriteria === 'FASTEST_ROUTE'
                    ? '1px solid rgba(245, 158, 11, 0.8)'
                    : '1px solid transparent',
                color: activeCriteria === 'FASTEST_ROUTE' ? '#fde68a' : 'rgba(160, 200, 230, 0.65)'
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 900 }}>⚡ FASTEST</span>
              <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", opacity: 0.8 }}>Min Travel Time</span>
            </button>

            <button
              id="btn-route-lowest-risk"
              disabled={routeRuntimeStatus === 'ROUTE_UNAVAILABLE'}
              onClick={() => {
                setActiveCriteria('LOWEST_MODELED_RISK_ROUTE');
                if (routes?.lowestModeledRiskRoute && onRouteSelect) onRouteSelect(routes.lowestModeledRiskRoute);
              }}
              style={{
                padding: '8px 6px',
                borderRadius: 8,
                fontWeight: 800,
                textAlign: 'center',
                cursor: routeRuntimeStatus === 'ROUTE_UNAVAILABLE' ? 'not-allowed' : 'pointer',
                opacity: routeRuntimeStatus === 'ROUTE_UNAVAILABLE' ? 0.45 : 1,
                transition: 'all 0.2s',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
                background:
                  activeCriteria === 'LOWEST_MODELED_RISK_ROUTE'
                    ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.3) 0%, rgba(13, 148, 136, 0.3) 100%)'
                    : 'transparent',
                border:
                  activeCriteria === 'LOWEST_MODELED_RISK_ROUTE'
                    ? '1px solid rgba(16, 185, 129, 0.8)'
                    : '1px solid transparent',
                color: activeCriteria === 'LOWEST_MODELED_RISK_ROUTE' ? '#a7f3d0' : 'rgba(160, 200, 230, 0.65)'
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 900 }}>🛡️ LOW RISK</span>
              <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", opacity: 0.8 }}>Hazard Avoidance</span>
            </button>

            <button
              id="btn-route-balanced"
              disabled={routeRuntimeStatus === 'ROUTE_UNAVAILABLE'}
              onClick={() => {
                setActiveCriteria('BALANCED_ROUTE');
                if (routes?.balancedRoute && onRouteSelect) onRouteSelect(routes.balancedRoute);
              }}
              style={{
                padding: '8px 6px',
                borderRadius: 8,
                fontWeight: 800,
                textAlign: 'center',
                cursor: routeRuntimeStatus === 'ROUTE_UNAVAILABLE' ? 'not-allowed' : 'pointer',
                opacity: routeRuntimeStatus === 'ROUTE_UNAVAILABLE' ? 0.45 : 1,
                transition: 'all 0.2s',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
                background:
                  activeCriteria === 'BALANCED_ROUTE'
                    ? 'linear-gradient(135deg, rgba(6, 182, 212, 0.3) 0%, rgba(37, 99, 235, 0.3) 100%)'
                    : 'transparent',
                border:
                  activeCriteria === 'BALANCED_ROUTE'
                    ? '1px solid rgba(6, 182, 212, 0.8)'
                    : '1px solid transparent',
                color: activeCriteria === 'BALANCED_ROUTE' ? '#bae6fd' : 'rgba(160, 200, 230, 0.65)'
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 900 }}>⚖️ BALANCED</span>
              <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", opacity: 0.8 }}>Time + Risk</span>
            </button>
          </div>
        </div>

        {/* Road Closure Simulation Toggle */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 12,
            borderRadius: 12,
            border: simulatedClosure
              ? '1px solid rgba(244, 63, 94, 0.6)'
              : '1px solid rgba(255, 255, 255, 0.08)',
            backgroundColor: simulatedClosure
              ? 'rgba(244, 63, 94, 0.12)'
              : 'rgba(10, 20, 38, 0.6)',
            boxShadow: simulatedClosure ? '0 0 20px rgba(244, 63, 94, 0.2)' : 'none',
            transition: 'all 0.2s'
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 14 }}>{simulatedClosure ? '🚨' : '🚧'}</span>
              <span style={{ fontWeight: 800, fontSize: 12, color: '#ffffff' }}>
                Simulate Critical Corridor Failure
              </span>
            </div>
            <p style={{ fontSize: 10, color: 'rgba(160, 200, 230, 0.6)', marginTop: 2 }}>
              Forces real-time topological detour calculation
            </p>
          </div>
          <button
            id="btn-toggle-closure-sim"
            onClick={handleClosureToggle}
            style={{
              padding: '6px 14px',
              borderRadius: 8,
              fontSize: 11,
              fontWeight: 900,
              letterSpacing: '0.04em',
              cursor: 'pointer',
              transition: 'all 0.2s',
              background: simulatedClosure
                ? 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)'
                : 'rgba(255, 255, 255, 0.08)',
              border: simulatedClosure
                ? '1px solid rgba(244, 63, 94, 0.8)'
                : '1px solid rgba(255, 255, 255, 0.15)',
              color: '#ffffff',
              boxShadow: simulatedClosure ? '0 0 15px rgba(244, 63, 94, 0.4)' : 'none'
            }}
          >
            {simulatedClosure ? 'DETOUR ACTIVE' : 'TEST DETOUR'}
          </button>
        </div>

        {/* Loading Indicator */}
        {loading && (
          <div
            style={{
              padding: '24px 0',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              fontSize: 11,
              color: '#38bdf8',
              fontFamily: "'JetBrains Mono', monospace"
            }}
          >
            <span>⚡ Evaluating multi-criteria Dijkstra topology paths...</span>
          </div>
        )}

        {/* Structured Route Unavailable Card */}
        {routeRuntimeStatus === 'ROUTE_UNAVAILABLE' && (
          <div
            id="emergency-routing-unavailable-card"
            style={{
              padding: 16,
              backgroundColor: 'rgba(244, 63, 94, 0.1)',
              border: '1px solid rgba(244, 63, 94, 0.4)',
              borderRadius: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 10
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#f87171' }}>
              <span style={{ fontSize: 18 }}>🚨</span>
              <strong style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                EMERGENCY ROUTE UNAVAILABLE (TOPOLOGICAL COMPUTATION OFFLINE)
              </strong>
            </div>

            <div style={{ fontSize: 11, color: '#fca5a5', lineHeight: 1.5 }}>
              <p style={{ margin: '0 0 6px 0' }}>
                <strong>Reason:</strong> {unavailableReason?.reason || error || 'Topological solver capacity threshold reached.'}
              </p>
              {unavailableReason?.rssMb && unavailableReason?.thresholdMb && (
                <p style={{ margin: '0 0 6px 0', fontFamily: "'JetBrains Mono', monospace", fontSize: 10 }}>
                  Current Memory RSS: <strong>{unavailableReason.rssMb} MB</strong> / Threshold: <strong>{unavailableReason.thresholdMb} MB</strong>
                </p>
              )}
              <p style={{ margin: 0, color: 'rgba(254, 202, 202, 0.8)', fontSize: 10.5 }}>
                Topological graph Dijkstra calculation halted to preserve municipal server stability. <strong>Zero straight-line approximations are rendered.</strong> Dispatch teams must consult verified local emergency maps until service resumes.
              </p>
            </div>

            <button
              id="btn-retry-route-calc"
              onClick={() => fetchRoutes(selectedFacilityId, simulatedClosure)}
              style={{
                alignSelf: 'flex-start',
                padding: '6px 14px',
                borderRadius: 6,
                backgroundColor: 'rgba(244, 63, 94, 0.2)',
                border: '1px solid rgba(244, 63, 94, 0.5)',
                color: '#ffffff',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              🔄 Retry Path Calculation
            </button>
          </div>
        )}

        {/* Active Route Telemetry HUD */}
        {currentRoute && !loading && (
          <div
            style={{
              backgroundColor: 'rgba(10, 20, 38, 0.85)',
              border: '1px solid rgba(0, 212, 255, 0.25)',
              borderRadius: 14,
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 12
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 900,
                  padding: '3px 8px',
                  borderRadius: 6,
                  backgroundColor: 'rgba(6, 182, 212, 0.15)',
                  color: '#38bdf8',
                  border: '1px solid rgba(6, 182, 212, 0.4)',
                  fontFamily: "'JetBrains Mono', monospace"
                }}
              >
                {currentRoute.routeType}
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontFamily: "'JetBrains Mono', monospace",
                  fontWeight: 800,
                  color: '#34d399',
                  backgroundColor: 'rgba(16, 185, 129, 0.15)',
                  padding: '2px 8px',
                  borderRadius: 12,
                  border: '1px solid rgba(16, 185, 129, 0.4)'
                }}
              >
                ● {currentRoute.isViable ? 'VIABLE TOPOLOGICAL PATH' : 'BLOCKED'}
              </span>
            </div>

            {/* Metrics HUD 4-Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              <div
                style={{
                  padding: 8,
                  backgroundColor: 'rgba(5, 10, 20, 0.8)',
                  borderRadius: 8,
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  textAlign: 'center'
                }}
              >
                <span style={{ display: 'block', fontSize: 9, color: 'rgba(160, 200, 230, 0.6)', textTransform: 'uppercase' }}>
                  Est. Time
                </span>
                <strong style={{ fontSize: 15, fontWeight: 900, color: '#ffffff', fontFamily: "'JetBrains Mono', monospace" }}>
                  {currentRoute.estimatedDurationMinutes}
                  <span style={{ fontSize: 10, fontWeight: 400, color: 'rgba(160, 200, 230, 0.6)' }}>m</span>
                </strong>
              </div>

              <div
                style={{
                  padding: 8,
                  backgroundColor: 'rgba(5, 10, 20, 0.8)',
                  borderRadius: 8,
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  textAlign: 'center'
                }}
              >
                <span style={{ display: 'block', fontSize: 9, color: 'rgba(160, 200, 230, 0.6)', textTransform: 'uppercase' }}>
                  Distance
                </span>
                <strong style={{ fontSize: 15, fontWeight: 900, color: '#ffffff', fontFamily: "'JetBrains Mono', monospace" }}>
                  {currentRoute.totalDistanceKm}
                  <span style={{ fontSize: 10, fontWeight: 400, color: 'rgba(160, 200, 230, 0.6)' }}>km</span>
                </strong>
              </div>

              <div
                style={{
                  padding: 8,
                  backgroundColor: 'rgba(5, 10, 20, 0.8)',
                  borderRadius: 8,
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  textAlign: 'center'
                }}
              >
                <span style={{ display: 'block', fontSize: 9, color: 'rgba(160, 200, 230, 0.6)', textTransform: 'uppercase' }}>
                  Mean Risk
                </span>
                <strong style={{ fontSize: 15, fontWeight: 900, color: '#fbbf24', fontFamily: "'JetBrains Mono', monospace" }}>
                  {(currentRoute.averageSegmentRisk ?? (currentRoute as any).averageRisk ?? 0).toFixed(2)}
                </strong>
              </div>

              <div
                style={{
                  padding: 8,
                  backgroundColor: 'rgba(5, 10, 20, 0.8)',
                  borderRadius: 8,
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  textAlign: 'center'
                }}
              >
                <span style={{ display: 'block', fontSize: 9, color: 'rgba(160, 200, 230, 0.6)', textTransform: 'uppercase' }}>
                  Potholes
                </span>
                <strong style={{ fontSize: 15, fontWeight: 900, color: '#c084fc', fontFamily: "'JetBrains Mono', monospace" }}>
                  {currentRoute.potholeCountOnRoute ?? 0}
                </strong>
              </div>
            </div>

            {/* Why This Route Explanation */}
            <div
              style={{
                padding: 10,
                backgroundColor: 'rgba(5, 10, 20, 0.8)',
                borderRadius: 10,
                border: '1px solid rgba(0, 212, 255, 0.2)',
                fontSize: 11
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#38bdf8', fontWeight: 800, marginBottom: 4 }}>
                <span>💡</span>
                <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Topological Rationale:
                </span>
              </div>
              <p style={{ color: 'rgba(220, 238, 255, 0.85)', fontSize: 11, fontStyle: 'italic', lineHeight: 1.5, margin: 0, paddingLeft: 6, borderLeft: '2px solid rgba(6, 182, 212, 0.5)' }}>
                "{currentRoute.whyThisRoute || 'Optimal topological Dijkstra path computed across municipal road graph.'}"
              </p>
            </div>

            {/* Segments count & details */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 10,
                color: 'rgba(160, 200, 230, 0.6)',
                paddingTop: 8,
                borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                fontFamily: "'JetBrains Mono', monospace"
              }}
            >
              <span>Segments: <strong style={{ color: '#fff' }}>{currentRoute.segments?.length ?? currentRoute.roadSegmentCount ?? 0}</strong></span>
              <span>
                Damaged: <strong style={{ color: (currentRoute.damagedSegmentsCount ?? 0) > 0 ? '#f43f5e' : '#fff' }}>{currentRoute.damagedSegmentsCount ?? 0}</strong>
              </span>
              <span>Algorithm: <strong style={{ color: '#38bdf8' }}>{currentRoute.routing_algorithm || 'DIJKSTRA'}</strong></span>
              <span>Graph: <strong style={{ color: currentRoute.actual_graph ? '#34d399' : '#f59e0b' }}>{currentRoute.actual_graph ? 'VERIFIED' : 'PROVISIONAL'}</strong></span>
            </div>
          </div>
        )}

        {/* Emergency Connectivity Summary */}
        {connectivitySummary && (
          <div
            style={{
              padding: 12,
              backgroundColor: 'rgba(10, 20, 38, 0.6)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: 12,
              fontSize: 11,
              display: 'flex',
              flexDirection: 'column',
              gap: 8
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#dceeff', fontWeight: 800 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>⏱️</span> Golden 15-Minute Window Reachability:
              </span>
              <span style={{ color: '#34d399', fontFamily: "'JetBrains Mono', monospace", fontWeight: 900, fontSize: 13 }}>
                {((connectivitySummary.emergencyReachabilityRatio ?? 0) * 100).toFixed(0)}%
              </span>
            </div>

            {/* Progress track */}
            <div style={{ width: '100%', height: 6, backgroundColor: '#050a14', borderRadius: 6, overflow: 'hidden', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
              <div
                style={{
                  height: '100%',
                  background: 'linear-gradient(90deg, #06b6d4 0%, #10b981 100%)',
                  width: `${Math.min(100, connectivitySummary.emergencyReachabilityRatio * 100)}%`,
                  transition: 'width 0.4s'
                }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 10, color: 'rgba(160, 200, 230, 0.6)' }}>
              <div>
                <span>Avg Transit: </span>
                <strong style={{ color: '#fff', fontFamily: "'JetBrains Mono', monospace" }}>
                  {connectivitySummary.averageResponseTimeMinutes}m
                </strong>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span>Disaster Delay: </span>
                <strong style={{ color: '#f59e0b', fontFamily: "'JetBrains Mono', monospace" }}>
                  +{connectivitySummary.responseTimeDelayPercent}%
                </strong>
              </div>
            </div>
          </div>
        )}

        {/* Terminology Notice */}
        <p style={{ fontSize: 9.5, color: 'rgba(160, 200, 230, 0.45)', fontStyle: 'italic', textAlign: 'center', margin: 0 }}>
          {routeRuntimeStatus === 'ROUTE_UNAVAILABLE'
            ? 'Topological Dijkstra service currently offline. No approximate or synthetic paths rendered.'
            : 'Topological Assurance: Routes optimize modeled Dijkstra transit costs. "Safest" is never claimed without an empirically validated risk model.'}
        </p>
      </div>
    </div>
  );
};

export default EmergencyRoutingPanel;
