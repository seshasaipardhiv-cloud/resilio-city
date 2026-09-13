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
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Load facilities and initial routes
  const fetchRoutes = (facId?: string, simulateClosed: boolean = false) => {
    setLoading(true);
    setError(null);

    const payload: any = {
      facility_id: facId || selectedFacilityId
    };

    if (simulateClosed) {
      // Simulate closure of high-volume primary corridor
      payload.closed_roads = ['ovt_559994dc-c325-40a1-87e5-5c90c7517ea5', 'HYD_PVNR_01'];
    }

    fetch(`${backendUrl}/api/cities/${cityId}/emergency-routes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching emergency routes`);
        return res.json();
      })
      .then((data) => {
        if (data.available_facilities && data.available_facilities.length > 0) {
          setFacilities(data.available_facilities);
          if (!selectedFacilityId && data.target_facility) {
            setSelectedFacilityId(data.target_facility.id);
          }
        }
        setRoutes(data.routes);
        setConnectivitySummary(data.connectivity_summary);
        setLoading(false);

        // Notify parent of selected route
        const currentRoute =
          activeCriteria === 'FASTEST_ROUTE'
            ? data.routes?.fastestRoute
            : activeCriteria === 'LOWEST_MODELED_RISK_ROUTE'
            ? data.routes?.lowestModeledRiskRoute
            : data.routes?.balancedRoute;
        if (currentRoute && onRouteSelect) {
          onRouteSelect(currentRoute);
        }
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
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
    const nextVal = !simulatedClosure;
    setSimulatedClosure(nextVal);
    fetchRoutes(selectedFacilityId, nextVal);
  };

  const currentRoute =
    activeCriteria === 'FASTEST_ROUTE'
      ? routes?.fastestRoute
      : activeCriteria === 'LOWEST_MODELED_RISK_ROUTE'
      ? routes?.lowestModeledRiskRoute
      : routes?.balancedRoute;

  return (
    <div
      id="emergency-routing-panel"
      className="bg-slate-900/95 border border-slate-700/80 rounded-xl p-5 shadow-2xl backdrop-blur-md text-slate-100 max-w-lg w-full"
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-700/60 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-red-400 text-base">🚨</span>
            <h3 className="text-base font-bold text-slate-100">Multi-Criteria Emergency Routing</h3>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Grounded topological pathfinding &bull; <span className="text-cyan-400">Zero straight lines</span>
          </p>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
          >
            ✕
          </button>
        )}
      </div>

      {/* Facility Selector */}
      <div className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">
            Destination Emergency Facility:
          </label>
          <select
            value={selectedFacilityId}
            onChange={handleFacilityChange}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400 font-medium"
          >
            {facilities.map((fac) => (
              <option key={fac.id} value={fac.id}>
                {fac.name} ({fac.type})
              </option>
            ))}
          </select>
        </div>

        {/* Route Criteria Tabs */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
            Optimization Objective:
          </label>
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-800/80 rounded-lg border border-slate-700/60 text-xs">
            <button
              id="btn-route-fastest"
              onClick={() => {
                setActiveCriteria('FASTEST_ROUTE');
                if (routes?.fastestRoute && onRouteSelect) onRouteSelect(routes.fastestRoute);
              }}
              className={`py-1.5 px-2 rounded font-semibold text-center transition-all ${
                activeCriteria === 'FASTEST_ROUTE'
                  ? 'bg-amber-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              FASTEST
            </button>
            <button
              id="btn-route-lowest-risk"
              onClick={() => {
                setActiveCriteria('LOWEST_MODELED_RISK_ROUTE');
                if (routes?.lowestModeledRiskRoute && onRouteSelect) onRouteSelect(routes.lowestModeledRiskRoute);
              }}
              className={`py-1.5 px-2 rounded font-semibold text-center transition-all ${
                activeCriteria === 'LOWEST_MODELED_RISK_ROUTE'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              LOWEST RISK
            </button>
            <button
              id="btn-route-balanced"
              onClick={() => {
                setActiveCriteria('BALANCED_ROUTE');
                if (routes?.balancedRoute && onRouteSelect) onRouteSelect(routes.balancedRoute);
              }}
              className={`py-1.5 px-2 rounded font-semibold text-center transition-all ${
                activeCriteria === 'BALANCED_ROUTE'
                  ? 'bg-cyan-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              BALANCED
            </button>
          </div>
        </div>

        {/* Road Closure Simulation Toggle */}
        <div className="flex items-center justify-between p-2.5 bg-slate-800/60 border border-slate-700/50 rounded-lg text-xs">
          <div>
            <span className="font-semibold text-slate-200">Simulate Road Failure / Closure</span>
            <p className="text-[11px] text-slate-400">Forces real-time topological detour calculation</p>
          </div>
          <button
            id="btn-toggle-closure-sim"
            onClick={handleClosureToggle}
            className={`px-3 py-1 rounded text-xs font-bold transition-all ${
              simulatedClosure
                ? 'bg-red-600 text-white shadow-lg'
                : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
            }`}
          >
            {simulatedClosure ? 'CLOSURE ACTIVE' : 'SIMULATE'}
          </button>
        </div>

        {loading && (
          <div className="py-6 flex items-center justify-center text-xs text-slate-400 gap-2 font-mono">
            <div className="w-4 h-4 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
            Computing multi-criteria Dijkstra paths...
          </div>
        )}

        {error && (
          <div className="p-2.5 bg-red-950/60 border border-red-500/50 rounded-lg text-red-300 text-xs">
            {error}
          </div>
        )}

        {/* Active Route Summary Card */}
        {currentRoute && !loading && (
          <div className="bg-slate-800/90 border border-slate-700/80 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-500/40">
                {currentRoute.routeType}
              </span>
              <span className="text-xs font-mono text-emerald-400 font-bold">
                {currentRoute.isViable ? '✓ VIABLE TOPOLOGICAL PATH' : '✗ BLOCKED'}
              </span>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="p-2 bg-slate-900/60 rounded border border-slate-700/40">
                <span className="block text-[10px] text-slate-400 uppercase">Est. Time</span>
                <strong className="text-sm font-bold text-slate-100">{currentRoute.estimatedDurationMinutes}m</strong>
              </div>
              <div className="p-2 bg-slate-900/60 rounded border border-slate-700/40">
                <span className="block text-[10px] text-slate-400 uppercase">Distance</span>
                <strong className="text-sm font-bold text-slate-100">{currentRoute.totalDistanceKm} km</strong>
              </div>
              <div className="p-2 bg-slate-900/60 rounded border border-slate-700/40">
                <span className="block text-[10px] text-slate-400 uppercase">Corridor Risk</span>
                <strong className="text-sm font-bold text-amber-400">{currentRoute.averageSegmentRisk.toFixed(2)}</strong>
              </div>
              <div className="p-2 bg-slate-900/60 rounded border border-slate-700/40">
                <span className="block text-[10px] text-slate-400 uppercase">Potholes</span>
                <strong className="text-sm font-bold text-purple-400">{currentRoute.potholeCountOnRoute}</strong>
              </div>
            </div>

            {/* Why This Route Explanation */}
            <div className="p-2.5 bg-slate-900/80 rounded-lg border border-slate-700/50 text-xs">
              <strong className="text-cyan-400 block mb-0.5">Why this route:</strong>
              <p className="text-slate-300 text-[11px] leading-relaxed">{currentRoute.whyThisRoute}</p>
            </div>

            {/* Segments count & Nodes summary */}
            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-700/40">
              <span>Road Segments: <strong className="text-slate-200">{currentRoute.segments.length}</strong></span>
              <span>Damaged Links: <strong className="text-red-400">{currentRoute.damagedSegmentsCount}</strong></span>
              <span>Weighting: <strong className="text-amber-400">PROVISIONAL</strong></span>
            </div>
          </div>
        )}

        {/* Emergency Connectivity Summary */}
        {connectivitySummary && (
          <div className="p-3 bg-slate-800/50 border border-slate-700/40 rounded-lg text-xs space-y-1">
            <div className="flex items-center justify-between text-slate-300 font-semibold">
              <span>Emergency Golden Window (15m):</span>
              <span className="text-emerald-400 font-mono font-bold">
                {(connectivitySummary.emergencyReachabilityRatio * 100).toFixed(0)}% nodes
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-400 text-[11px]">
              <span>Avg Emergency Response:</span>
              <span className="font-mono text-slate-200">{connectivitySummary.averageResponseTimeMinutes} mins</span>
            </div>
            <div className="flex items-center justify-between text-slate-400 text-[11px]">
              <span>Post-Disaster Response Delay:</span>
              <span className="font-mono text-amber-400">+{connectivitySummary.responseTimeDelayPercent}%</span>
            </div>
          </div>
        )}

        {/* Mandatory Terminology Notice */}
        <p className="text-[10px] text-slate-500 italic text-center">
          Terminology Note: Routes are designated FASTEST, LOWEST_MODELED_RISK, and BALANCED based on mathematical graph optimization. "Safest" is never claimed without an empirically validated risk model.
        </p>
      </div>
    </div>
  );
};
export default EmergencyRoutingPanel;
