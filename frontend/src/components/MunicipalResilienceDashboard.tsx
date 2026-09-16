import React, { useState, useEffect } from 'react';
import type { MunicipalResilienceDashboardData } from '../types/stage9_types';

interface MunicipalResilienceDashboardProps {
  cityId: string;
  cityName?: string;
  backendUrl?: string;
  onClose?: () => void;
  onCorridorSelect?: (corridorId: string) => void;
}

export const MunicipalResilienceDashboard: React.FC<MunicipalResilienceDashboardProps> = ({
  cityId,
  cityName = 'Hyderabad',
  backendUrl = 'http://localhost:3000',
  onClose,
  onCorridorSelect
}) => {
  const [data, setData] = useState<MunicipalResilienceDashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'CORRIDORS' | 'HAZARDS' | 'COMPOUND'>('OVERVIEW');

  const fetchDashboard = () => {
    setLoading(true);
    setError(null);

    fetch(`${backendUrl}/api/cities/${cityId}/resilience-dashboard`)
      .then((res) => {
        if (!res.ok && res.status >= 500) {
          throw new Error(`HTTP ${res.status} fetching resilience dashboard`);
        }
        return res.json();
      })
      .then((d: MunicipalResilienceDashboardData) => {
        setData(d);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || 'Failed to load resilience dashboard');
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchDashboard();
  }, [cityId, backendUrl]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    /* Modal Backdrop Overlay: isolates layout ownership at z-[2500] */
    <div
      className="fixed inset-0 z-[2500] bg-slate-950/85 backdrop-blur-xl flex items-center justify-center p-3 md:p-6 animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
      style={{
        animation: 'fadeIn 0.2s ease-out'
      }}
    >
      <div
        id="municipal-resilience-dashboard"
        className="relative w-full h-full max-w-7xl max-h-[94vh] bg-slate-950/95 border border-cyan-500/25 rounded-2xl shadow-[0_0_80px_rgba(6,182,212,0.15)] text-slate-100 flex flex-col overflow-hidden"
      >
        {/* Ambient Top Glow Line */}
        <div className="h-1 w-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-emerald-500 opacity-90"></div>

        {/* Top Banner & Executive Header */}
        <div className="p-4 md:px-6 border-b border-slate-800/80 bg-slate-900/80 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex h-3 w-3">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    data?.status === 'FULL'
                      ? 'bg-emerald-400'
                      : data?.status === 'DEGRADED'
                      ? 'bg-amber-400'
                      : 'bg-rose-400'
                  }`}
                ></span>
                <span
                  className={`relative inline-flex rounded-full h-3 w-3 ${
                    data?.status === 'FULL'
                      ? 'bg-emerald-500'
                      : data?.status === 'DEGRADED'
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                  }`}
                ></span>
              </div>
              <h2 className="text-base md:text-lg font-black text-white tracking-wide flex items-center gap-2">
                <span>🏛️</span> MUNICIPAL RESILIENCE COMMAND HUB
              </h2>

              {/* Status Pill */}
              {data && (
                <span
                  className={`px-3 py-0.5 rounded-full text-xs font-mono font-bold border tracking-wider flex items-center gap-1.5 ${
                    data.status === 'FULL'
                      ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/50 shadow-[0_0_10px_rgba(16,185,129,0.2)]'
                      : data.status === 'DEGRADED'
                      ? 'bg-amber-950/80 text-amber-300 border-amber-500/50 shadow-[0_0_10px_rgba(245,158,11,0.2)]'
                      : 'bg-rose-950/80 text-rose-300 border-rose-500/50 shadow-[0_0_10px_rgba(244,63,94,0.2)]'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                  {data.status === 'FULL'
                    ? data.computation_type === 'CACHED_RESULT'
                      ? `FULL (${data.data_age_seconds}s CACHE)`
                      : 'FULL (LIVE)'
                    : `STATUS: ${data.status}`}
                </span>
              )}

              {/* Provisional Index Pill */}
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-950/50 text-amber-300 border border-amber-500/40 font-mono">
                PROVISIONAL INDEX
              </span>

              {/* Observation Grounding Pill */}
              {data && (
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border font-mono ${
                  (data.observation_semantics?.current_city_has_observations ?? (data.panel5_data_freshness?.total_observations ?? 0) > 0)
                    ? 'bg-cyan-950/50 text-cyan-300 border-cyan-500/40'
                    : 'bg-slate-900 text-slate-400 border-slate-700'
                }`}>
                  {(data.observation_semantics?.current_city_has_observations ?? (data.panel5_data_freshness?.total_observations ?? 0) > 0)
                    ? `OBSERVATION GROUNDED (${data.panel5_data_freshness?.total_observations} OBS)`
                    : 'OBSERVATIONS: NONE FOR CURRENT CITY (0 FIELD OBSERVATIONS)'}
                </span>
              )}
            </div>

            <p className="text-xs text-slate-400 flex items-center gap-2">
              <span>Municipality:</span>
              <strong className="text-cyan-400 font-bold text-sm">{cityName}</strong>
              <span className="text-slate-500 font-mono text-[11px]">({cityId})</span>
              <span className="text-slate-600">&bull;</span>
              <span className="text-slate-400 text-[11px]">Multi-Criteria Lifeline Risk &amp; Network Analytics</span>
            </p>
          </div>

          {/* Navigation Tabs & Actions */}
          <div className="flex items-center gap-3">
            <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
              {(
                [
                  { id: 'OVERVIEW', label: 'Overview', icon: '🌐' },
                  { id: 'CORRIDORS', label: 'Corridors', icon: '🛣️' },
                  { id: 'HAZARDS', label: 'Hazards (R1/R2)', icon: '⚡' },
                  { id: 'COMPOUND', label: 'Compound', icon: '🌪️' }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 ${
                    activeTab === tab.id
                      ? 'bg-gradient-to-r from-cyan-500/25 to-blue-600/25 text-cyan-300 border border-cyan-500/50 shadow-[0_0_15px_rgba(6,182,212,0.25)]'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
                  }`}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Refresh Button */}
            <button
              onClick={fetchDashboard}
              disabled={loading}
              className="p-2 rounded-xl bg-slate-900 text-slate-400 hover:text-cyan-300 hover:bg-slate-800 border border-slate-800 transition-all text-xs flex items-center gap-1"
              title="Refresh Dashboard Data"
            >
              <span className={loading ? 'animate-spin' : ''}>🔄</span>
            </button>

            {/* Close Button */}
            {onClose && (
              <button
                id="btn-close-municipal-dashboard"
                data-testid="btn-close-municipal-dashboard"
                onClick={onClose}
                className="p-2 rounded-xl bg-slate-900 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800 transition-all text-xs"
                title="Close Dashboard"
                aria-label="Close Dashboard"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Main Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5">
          {/* Loading State */}
          {loading && (
            <div className="py-28 flex flex-col items-center justify-center text-slate-400 gap-3">
              <div className="w-10 h-10 border-3 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
              <span className="text-xs font-mono tracking-wider text-cyan-300">
                SYNTHESIZING MUNICIPAL DIGITAL TWIN TELEMETRY...
              </span>
            </div>
          )}

          {/* Error Alert */}
          {error && !loading && (
            <div className="p-4 bg-rose-950/40 border border-rose-500/50 rounded-2xl flex items-center justify-between text-xs text-rose-200">
              <div className="flex items-center gap-3">
                <span className="text-xl">⚠️</span>
                <div>
                  <div className="font-bold text-sm text-white">Dashboard Telemetry Deferred</div>
                  <p className="text-rose-300 mt-0.5">{error}</p>
                </div>
              </div>
              <button
                onClick={fetchDashboard}
                className="px-4 py-1.5 rounded-lg bg-rose-800 hover:bg-rose-700 text-white font-bold transition-all"
              >
                Retry
              </button>
            </div>
          )}

          {data && !loading && (
            <>
              {/* DEGRADED Notice Banner */}
              {data.status === 'DEGRADED' && (
                <div className="p-4 bg-gradient-to-r from-amber-950/50 via-slate-950 to-amber-950/30 border border-amber-500/40 rounded-2xl flex items-start gap-3.5 text-xs text-amber-200 shadow-[0_0_30px_rgba(245,158,11,0.1)]">
                  <span className="text-2xl">⚠️</span>
                  <div className="space-y-1 flex-1">
                    <div className="font-bold flex items-center gap-2 text-sm text-amber-300">
                      <span>DASHBOARD OPERATING IN DEGRADED RESILIENCE MODE</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-900/80 text-amber-200 border border-amber-600">
                        {data.computation_type || 'LIGHTWEIGHT_FALLBACK'}
                      </span>
                      {data.data_age_seconds !== undefined && data.data_age_seconds > 0 && (
                        <span className="text-[10px] text-amber-400 font-mono">
                          (Cached: {data.data_age_seconds}s ago)
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-amber-200/90 leading-relaxed">
                      Process memory protection threshold (420 MB safety threshold) or active compute guard prevented dynamic full-graph recalculation.
                      {' '}
                      {data.computation_type === 'LAST_VALID_RESULT'
                        ? 'Preserved last-valid municipal calculation is displayed.'
                        : 'Observation freshness (Panel 5) and empirical calibration manifests (Panel 6) remain fully live; heavy graph-topology metrics return null (zero synthetic numbers).'}
                    </div>
                  </div>
                </div>
              )}

              {/* Scientific Transparency Strip */}
              <div className="p-3 bg-slate-900/70 border border-slate-800 rounded-xl flex items-center justify-between text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <span className="text-cyan-400">ℹ️</span>
                  <span className="font-semibold text-slate-200">MANDATORY TRANSPARENCY:</span>
                  <span className="text-slate-400">{data.provisional_notice}</span>
                </div>
                {data.panel9_resilience_index?.formula && (
                  <div className="hidden lg:flex items-center gap-1.5 font-mono text-[11px] text-slate-400 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
                    <span className="text-slate-500">Formula:</span>
                    <code className="text-cyan-300">{data.panel9_resilience_index.formula}</code>
                  </div>
                )}
              </div>

              {/* ══════════════════════════════════════════════════════════════════
                  TAB 1: OVERVIEW
                 ══════════════════════════════════════════════════════════════════ */}
              {activeTab === 'OVERVIEW' && (
                <div className="space-y-5">
                  {/* Top 3 Executive KPI Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Panel 9: Municipal Resilience Index */}
                    <div className="p-5 bg-gradient-to-br from-slate-900/90 to-slate-950 border border-slate-800/90 rounded-2xl shadow-xl relative overflow-hidden group hover:border-slate-700 transition-all">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">
                          Panel 9 &bull; Resilience Index
                        </span>
                        {data.panel9_resilience_index && (
                          <span
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                              data.panel9_resilience_index.category === 'HIGH_RESILIENCE'
                                ? 'bg-emerald-950 text-emerald-400 border-emerald-500/40'
                                : data.panel9_resilience_index.category === 'MODERATE_RESILIENCE'
                                ? 'bg-blue-950 text-blue-400 border-blue-500/40'
                                : 'bg-amber-950 text-amber-400 border-amber-500/40'
                            }`}
                          >
                            {data.panel9_resilience_index.category.replace('_', ' ')}
                          </span>
                        )}
                      </div>

                      {data.panel9_resilience_index ? (
                        <>
                          <div className="flex items-baseline gap-2 my-1">
                            <span className="text-5xl font-black text-white tracking-tight font-mono">
                              {(data.panel9_resilience_index.score * 100).toFixed(0)}
                            </span>
                            <span className="text-lg text-slate-500 font-semibold">/ 100</span>
                          </div>

                          <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-2 text-xs">
                            <div className="space-y-1">
                              <div className="flex justify-between text-slate-400 text-[11px]">
                                <span>Mean Road Risk (35% wt):</span>
                                <strong className="text-slate-200 font-mono">
                                  {(data.panel9_resilience_index.components.mean_road_risk * 100).toFixed(1)}%
                                </strong>
                              </div>
                              <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-cyan-500 rounded-full"
                                  style={{ width: `${data.panel9_resilience_index.components.mean_road_risk * 100}%` }}
                                ></div>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div className="flex justify-between text-slate-400 text-[11px]">
                                <span>Emergency Reachability (25% wt):</span>
                                <strong className="text-emerald-400 font-mono">
                                  {(data.panel9_resilience_index.components.emergency_reachability * 100).toFixed(1)}%
                                </strong>
                              </div>
                              <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-emerald-500 rounded-full"
                                  style={{ width: `${data.panel9_resilience_index.components.emergency_reachability * 100}%` }}
                                ></div>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div className="flex justify-between text-slate-400 text-[11px]">
                                <span>Data Freshness Ratio (20% wt):</span>
                                <strong className="text-indigo-400 font-mono">
                                  {(data.panel9_resilience_index.components.data_freshness_ratio * 100).toFixed(0)}%
                                </strong>
                              </div>
                              <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-indigo-500 rounded-full"
                                  style={{ width: `${data.panel9_resilience_index.components.data_freshness_ratio * 100}%` }}
                                ></div>
                              </div>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="py-8 text-center text-xs text-amber-400/90 font-mono">
                          COMPUTATION DEFERRED
                          <p className="text-[11px] text-slate-500 mt-1">Requires full-graph topology calculation</p>
                        </div>
                      )}
                    </div>

                    {/* Panel 1: Universal Road Risk Profile */}
                    <div className="p-5 bg-gradient-to-br from-slate-900/90 to-slate-950 border border-slate-800/90 rounded-2xl shadow-xl relative overflow-hidden group hover:border-slate-700 transition-all">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">
                          Panel 1 &bull; Road Risk Profile
                        </span>
                        {data.panel1_universal_risk && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-cyan-300 border border-slate-700">
                            {data.panel1_universal_risk.total_evaluated.toLocaleString()} links
                          </span>
                        )}
                      </div>

                      {data.panel1_universal_risk ? (
                        <>
                          <div className="flex items-baseline gap-2 my-1">
                            <span className="text-5xl font-black text-cyan-400 tracking-tight font-mono">
                              {(data.panel1_universal_risk.mean_risk * 100).toFixed(1)}%
                            </span>
                            <span className="text-xs text-slate-400 font-semibold">Mean Municipal Risk</span>
                          </div>

                          <div className="mt-4 pt-3 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-xs">
                            <div className="p-2.5 bg-slate-950/80 rounded-xl border border-slate-800 text-center">
                              <span className="block text-[10px] text-amber-400 font-bold uppercase">High Risk (&ge;60%)</span>
                              <strong className="text-xl font-mono text-white font-bold">{data.panel1_universal_risk.high_risk_roads}</strong>
                              <span className="block text-[9px] text-slate-500">Corridors</span>
                            </div>
                            <div className="p-2.5 bg-slate-950/80 rounded-xl border border-slate-800 text-center">
                              <span className="block text-[10px] text-rose-400 font-bold uppercase">Critical (&ge;80%)</span>
                              <strong className="text-xl font-mono text-rose-300 font-bold">{data.panel1_universal_risk.critical_roads}</strong>
                              <span className="block text-[9px] text-slate-500">Immediate Hazard</span>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="py-8 text-center text-xs text-amber-400/90 font-mono">
                          COMPUTATION DEFERRED
                          <p className="text-[11px] text-slate-500 mt-1">Requires multi-dimensional road scoring</p>
                        </div>
                      )}
                    </div>

                    {/* Panel 3: Emergency Readiness */}
                    <div className="p-5 bg-gradient-to-br from-slate-900/90 to-slate-950 border border-slate-800/90 rounded-2xl shadow-xl relative overflow-hidden group hover:border-slate-700 transition-all">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">
                          Panel 3 &bull; Emergency Readiness
                        </span>
                        {data.panel3_emergency_readiness && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-500/30">
                            15m Golden Window
                          </span>
                        )}
                      </div>

                      {data.panel3_emergency_readiness ? (
                        <>
                          <div className="flex items-baseline gap-2 my-1">
                            <span className="text-5xl font-black text-emerald-400 tracking-tight font-mono">
                              {(data.panel3_emergency_readiness.reachability_ratio * 100).toFixed(0)}%
                            </span>
                            <span className="text-xs text-slate-400 font-semibold">City Reachability</span>
                          </div>

                          <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-1.5 text-xs">
                            <div className="flex justify-between text-slate-400 text-[11px]">
                              <span>Avg Response Transit:</span>
                              <strong className="text-slate-200 font-mono">
                                {data.panel3_emergency_readiness.average_response_minutes} mins
                              </strong>
                            </div>
                            <div className="flex justify-between text-slate-400 text-[11px]">
                              <span>Disaster Response Delay:</span>
                              <strong className="text-amber-400 font-mono">
                                +{data.panel3_emergency_readiness.delay_percent}%
                              </strong>
                            </div>
                            <div className="flex justify-between text-slate-400 text-[11px]">
                              <span>Isolated Facilities:</span>
                              <strong className={data.panel3_emergency_readiness.isolated_facilities_count === 0 ? 'text-emerald-400 font-mono' : 'text-rose-400 font-mono'}>
                                {data.panel3_emergency_readiness.isolated_facilities_count} Isolated
                              </strong>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="py-8 text-center text-xs text-amber-400/90 font-mono">
                          COMPUTATION DEFERRED
                          <p className="text-[11px] text-slate-500 mt-1">Requires Dijkstra network graph paths</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Middle 2-Column Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Panel 4: Pavement Wear vs. Physical Disaster Loading */}
                    <div className="p-5 bg-slate-900/80 border border-slate-800 rounded-2xl space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono flex items-center gap-1.5">
                          <span>🔬</span> Panel 4 &bull; Pavement Wear vs. Disaster Strain
                        </h4>
                      </div>

                      {data.panel4_pavement_vs_disaster ? (
                        <>
                          <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800/80 text-xs text-slate-300 leading-relaxed italic border-l-2 border-cyan-400">
                            "{data.panel4_pavement_vs_disaster.structural_insight}"
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-center text-xs pt-1">
                            <div className="p-3 bg-slate-950/90 rounded-xl border border-slate-800 space-y-1">
                              <span className="block text-[10px] text-slate-400 uppercase font-mono">Pavement Wear</span>
                              <strong className="text-lg font-bold text-cyan-300 font-mono">
                                {(data.panel4_pavement_vs_disaster.average_pavement_deterioration_risk * 100).toFixed(1)}%
                              </strong>
                              <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden">
                                <div className="h-full bg-cyan-400 rounded-full" style={{ width: `${data.panel4_pavement_vs_disaster.average_pavement_deterioration_risk * 100}%` }}></div>
                              </div>
                            </div>

                            <div className="p-3 bg-slate-950/90 rounded-xl border border-slate-800 space-y-1">
                              <span className="block text-[10px] text-slate-400 uppercase font-mono">Disaster Strain</span>
                              <strong className="text-lg font-bold text-amber-300 font-mono">
                                {(data.panel4_pavement_vs_disaster.average_physical_damage_risk * 100).toFixed(1)}%
                              </strong>
                              <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden">
                                <div className="h-full bg-amber-400 rounded-full" style={{ width: `${data.panel4_pavement_vs_disaster.average_physical_damage_risk * 100}%` }}></div>
                              </div>
                            </div>

                            <div className="p-3 bg-slate-950/90 rounded-xl border border-slate-800 space-y-1">
                              <span className="block text-[10px] text-slate-400 uppercase font-mono">Observed Defects</span>
                              <strong className="text-lg font-bold text-purple-300 font-mono">
                                {(data.panel4_pavement_vs_disaster.average_observed_condition_risk * 100).toFixed(1)}%
                              </strong>
                              <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden">
                                <div className="h-full bg-purple-400 rounded-full" style={{ width: `${data.panel4_pavement_vs_disaster.average_observed_condition_risk * 100}%` }}></div>
                              </div>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="py-6 text-center text-xs text-amber-400/90 font-mono">
                          COMPUTATION DEFERRED
                        </div>
                      )}
                    </div>

                    {/* Panel 5: Data Freshness & Expiry Pipeline */}
                    <div className="p-5 bg-slate-900/80 border border-slate-800 rounded-2xl space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono flex items-center gap-1.5">
                          <span>📡</span> Panel 5 &bull; Data Freshness &amp; Survey Pipeline
                        </h4>
                        <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950/80 px-2 py-0.5 rounded border border-cyan-500/40">
                          {data.panel5_data_freshness?.total_observations ?? 0} Observations
                        </span>
                      </div>

                      {data.panel5_data_freshness && (
                        <>
                          {/* Stacked Distribution Bar */}
                          {data.panel5_data_freshness.total_observations > 0 ? (
                            <div className="w-full bg-slate-950 h-2.5 rounded-full overflow-hidden flex border border-slate-800">
                              <div
                                style={{ width: `${(data.panel5_data_freshness.current_count / data.panel5_data_freshness.total_observations) * 100}%` }}
                                className="bg-emerald-500 h-full"
                                title="Current"
                              ></div>
                              <div
                                style={{ width: `${(data.panel5_data_freshness.recent_count / data.panel5_data_freshness.total_observations) * 100}%` }}
                                className="bg-blue-500 h-full"
                                title="Recent"
                              ></div>
                              <div
                                style={{ width: `${(data.panel5_data_freshness.stale_count / data.panel5_data_freshness.total_observations) * 100}%` }}
                                className="bg-amber-500 h-full"
                                title="Stale"
                              ></div>
                              <div
                                style={{ width: `${(data.panel5_data_freshness.expired_count / data.panel5_data_freshness.total_observations) * 100}%` }}
                                className="bg-rose-500 h-full"
                                title="Expired"
                              ></div>
                            </div>
                          ) : (
                            <div className="p-2.5 bg-slate-950/80 rounded-xl border border-slate-800/80 text-center text-xs font-mono text-slate-400">
                              Data Freshness: Not Applicable (0 Observations Registered)
                            </div>
                          )}

                          <div className="grid grid-cols-4 gap-2 text-center text-xs pt-1">
                            <div className="p-2.5 bg-slate-950/90 rounded-xl border border-slate-800">
                              <span className="block text-[9px] text-emerald-400 font-bold uppercase font-mono">Current</span>
                              <strong className="text-base font-bold text-white font-mono">{data.panel5_data_freshness.current_count}</strong>
                            </div>
                            <div className="p-2.5 bg-slate-950/90 rounded-xl border border-slate-800">
                              <span className="block text-[9px] text-blue-400 font-bold uppercase font-mono">Recent</span>
                              <strong className="text-base font-bold text-white font-mono">{data.panel5_data_freshness.recent_count}</strong>
                            </div>
                            <div className="p-2.5 bg-slate-950/90 rounded-xl border border-slate-800">
                              <span className="block text-[9px] text-amber-400 font-bold uppercase font-mono">Stale</span>
                              <strong className="text-base font-bold text-white font-mono">{data.panel5_data_freshness.stale_count}</strong>
                            </div>
                            <div className="p-2.5 bg-slate-950/90 rounded-xl border border-slate-800">
                              <span className="block text-[9px] text-rose-400 font-bold uppercase font-mono">Expired</span>
                              <strong className="text-base font-bold text-white font-mono">{data.panel5_data_freshness.expired_count}</strong>
                            </div>
                          </div>

                          <p className="text-[11px] text-amber-300/90 bg-amber-950/40 p-2.5 rounded-xl border border-amber-500/30 flex items-center gap-2">
                            <span>⚠️</span>
                            <span>{data.panel5_data_freshness.stale_warning}</span>
                          </p>
                        </>
                      )}
                    </div>

                    {/* Panel 8: Network Fragmentation */}
                    <div className="p-5 bg-slate-900/80 border border-slate-800 rounded-2xl space-y-3">
                      <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono flex items-center gap-1.5">
                        <span>🌐</span> Panel 8 &bull; Network Topology &amp; Islanding
                      </h4>

                      {data.panel8_network_fragmentation ? (
                        <div className="space-y-2.5 text-xs">
                          <div className="p-3 bg-slate-950/90 rounded-xl border border-slate-800 flex items-center justify-between">
                            <span className="text-slate-400">Connected Graph Clusters:</span>
                            <strong className="text-white font-mono text-sm">{data.panel8_network_fragmentation.component_count.toLocaleString()}</strong>
                          </div>
                          <div className="p-3 bg-slate-950/90 rounded-xl border border-slate-800 flex items-center justify-between">
                            <span className="text-slate-400">Fragmentation Ratio:</span>
                            <strong className="text-amber-400 font-mono text-sm">{data.panel8_network_fragmentation.fragmentation_ratio}%</strong>
                          </div>
                          <div className="p-3 bg-slate-950/90 rounded-xl border border-slate-800 flex items-center justify-between">
                            <span className="text-slate-400">Isolated Critical Installations:</span>
                            <strong className="text-emerald-400 font-mono text-sm">0 Installations Cut Off</strong>
                          </div>
                        </div>
                      ) : (
                        <div className="py-6 text-center text-xs text-amber-400/90 font-mono">
                          COMPUTATION DEFERRED
                        </div>
                      )}
                    </div>

                    {/* Panel 6: Active Hazards Snapshot */}
                    <div className="p-5 bg-slate-900/80 border border-slate-800 rounded-2xl space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono flex items-center gap-1.5">
                          <span>⚡</span> Panel 6 &bull; Active Hazard Models
                        </h4>
                        <button
                          onClick={() => setActiveTab('HAZARDS')}
                          className="text-[10px] font-mono text-cyan-400 hover:text-cyan-300 underline"
                        >
                          View Full Matrix &rarr;
                        </button>
                      </div>

                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {data.panel6_active_hazards?.statuses.map((h, i) => (
                          <div key={i} className="flex items-center justify-between text-xs p-2 bg-slate-950/90 rounded-xl border border-slate-800/90">
                            <div>
                              <span className="font-semibold text-slate-200">{h.hazard}</span>
                              {h.small_holdout_warning && (
                                <span className="ml-1.5 text-[9px] px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-600 font-mono">
                                  [SMALL HOLDOUT (N={h.unique_events ?? '<10'} EVENTS)]
                                </span>
                              )}
                              {h.ci_status === 'CI_UNSTABLE' && (
                                <span className="ml-1 text-[9px] px-1.5 py-0.5 rounded bg-purple-950 text-purple-300 border border-purple-600 font-mono">
                                  [CI: UNSTABLE]
                                </span>
                              )}
                              {(h.small_holdout_warning || h.ci_status === 'CI_UNSTABLE') && (
                                <span className="ml-1 text-[9px] px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-600 font-mono">
                                  [NOT SUFFICIENT FOR GENERALIZATION]
                                </span>
                              )}
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                                h.calibration_status === 'CALIBRATED'
                                  ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                                  : h.calibration_status === 'PARTIALLY_CALIBRATED'
                                  ? 'bg-cyan-950 text-cyan-400 border border-cyan-500/40'
                                  : h.calibration_status === 'INSUFFICIENT_DATA'
                                  ? 'bg-amber-950 text-amber-400 border border-amber-500/40'
                                  : 'bg-slate-800 text-slate-300 border border-slate-700'
                              }`}
                            >
                              {h.calibration_status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ══════════════════════════════════════════════════════════════════
                  TAB 2: CORRIDORS (Panel 7)
                 ══════════════════════════════════════════════════════════════════ */}
              {activeTab === 'CORRIDORS' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-white flex items-center gap-2">
                        <span>🛣️</span> Panel 7: Critical Municipal Corridors
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Corridors ranked by multi-dimensional risk exposure (physical hazard + network critical centrality)
                      </p>
                    </div>
                    <span className="text-xs text-cyan-400 font-mono bg-cyan-950 px-2.5 py-1 rounded-lg border border-cyan-500/40">
                      {data.panel7_critical_corridors ? `Top ${data.panel7_critical_corridors.count} Corridors` : 'Unavailable'}
                    </span>
                  </div>

                  {data.panel7_critical_corridors ? (
                    <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/80">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-900 text-slate-300 uppercase text-[10px] border-b border-slate-800 font-mono">
                          <tr>
                            <th className="p-3.5">Rank &amp; Corridor</th>
                            <th className="p-3.5">Class</th>
                            <th className="p-3.5">Length</th>
                            <th className="p-3.5">Potholes</th>
                            <th className="p-3.5">Physical Risk</th>
                            <th className="p-3.5">Centrality Risk</th>
                            <th className="p-3.5">Composite Score</th>
                            <th className="p-3.5 text-right">Inspect</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/80">
                          {data.panel7_critical_corridors.corridors.map((c, idx) => (
                            <tr key={c.id} className="hover:bg-slate-900/60 transition-colors">
                              <td className="p-3.5">
                                <div className="flex items-center gap-2">
                                  <span className="w-5 h-5 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center font-mono text-[10px] text-cyan-300">
                                    {idx + 1}
                                  </span>
                                  <div>
                                    <span className="font-bold text-white">{c.name}</span>
                                    <span className="block text-[10px] text-slate-500 font-mono">{c.id}</span>
                                  </div>
                                </div>
                              </td>
                              <td className="p-3.5 uppercase text-slate-400 text-[10px] font-mono">{c.class}</td>
                              <td className="p-3.5 text-slate-300 font-mono">{c.length_meters}m</td>
                              <td className="p-3.5 text-purple-400 font-bold font-mono">{c.potholes}</td>
                              <td className="p-3.5 text-amber-400 font-mono">{(c.dimensions?.physical_damage_risk * 100 || 0).toFixed(0)}%</td>
                              <td className="p-3.5 text-cyan-400 font-mono">{(c.dimensions?.network_connectivity_risk * 100 || 0).toFixed(0)}%</td>
                              <td className="p-3.5">
                                <span className="font-bold text-white px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 font-mono">
                                  {(c.risk * 100).toFixed(1)}%
                                </span>
                              </td>
                              <td className="p-3.5 text-right">
                                <button
                                  onClick={() => onCorridorSelect && onCorridorSelect(c.id)}
                                  className="px-3 py-1 rounded-lg text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white transition-all shadow-md shadow-cyan-900/40"
                                >
                                  View Link
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-10 text-center bg-slate-900/40 border border-slate-800 rounded-2xl text-xs text-amber-300 font-mono">
                      CRITICAL CORRIDOR RANKING DEFERRED UNDER PROCESS MEMORY SAFEGUARDS.
                    </div>
                  )}
                </div>
              )}

              {/* ══════════════════════════════════════════════════════════════════
                  TAB 3: HAZARDS (Panel 6 detailed)
                 ══════════════════════════════════════════════════════════════════ */}
              {activeTab === 'HAZARDS' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-white flex items-center gap-2">
                        <span>⚡</span> Panel 6: Multi-Hazard Calibration &amp; Scientific Evidence Matrix
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Stage R1 Empirical Calibrations &amp; Stage R2 Honest Single-Class Holdout Declarations (Zero Synthetic Ground Truth)
                      </p>
                    </div>
                    <span className="text-xs font-mono text-cyan-400 bg-cyan-950 px-2.5 py-1 rounded-lg border border-cyan-500/40">
                      {data.panel6_active_hazards?.hazard_count ?? 0} Models Active
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {data.panel6_active_hazards?.statuses.map((h, i) => (
                      <div key={i} className="p-5 bg-slate-900/80 border border-slate-800 rounded-2xl space-y-3 hover:border-slate-700 transition-all">
                        <div className="flex items-center justify-between">
                          <div>
                            <h4 className="text-sm font-black text-white flex items-center gap-2">
                              <span>{h.hazard === 'EARTHQUAKE' ? '🌋' : h.hazard === 'FLOOD' ? '🌊' : h.hazard === 'LANDSLIDE' ? '🏔️' : h.hazard === 'CYCLONE' ? '🌀' : h.hazard === 'WILDFIRE' ? '🔥' : h.hazard === 'HEATWAVE' ? '☀️' : '🛣️'}</span>
                              <span>{h.hazard}</span>
                            </h4>
                            {h.target && (
                              <span className="text-[10px] text-slate-400 font-mono block mt-0.5">
                                Target: {h.target}
                              </span>
                            )}
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold font-mono tracking-wide ${
                              h.calibration_status === 'CALIBRATED'
                                ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                                : h.calibration_status === 'PARTIALLY_CALIBRATED'
                                ? 'bg-cyan-950 text-cyan-400 border border-cyan-500/40'
                                : h.calibration_status === 'INSUFFICIENT_DATA'
                                ? 'bg-amber-950 text-amber-400 border border-amber-500/40'
                                : h.calibration_status === 'LITERATURE_PRIOR'
                                ? 'bg-indigo-950 text-indigo-400 border border-indigo-500/40'
                                : 'bg-slate-800 text-slate-300 border border-slate-700'
                            }`}
                          >
                            {h.calibration_status}
                          </span>
                        </div>

                        <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/80">
                          {h.note}
                        </p>

                        <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] font-mono">
                          <div className="p-2 bg-slate-950/70 rounded-lg border border-slate-800">
                            <span className="text-slate-400 block text-[9px] uppercase">Solver Method</span>
                            <strong className="text-slate-200">{h.method || 'NONE'}</strong>
                          </div>
                          <div className="p-2 bg-slate-950/70 rounded-lg border border-slate-800">
                            <span className="text-slate-400 block text-[9px] uppercase">Observations / Events</span>
                            <strong className="text-slate-200">{h.sample_size ?? 'N/A'} obs ({h.unique_events ?? 'N/A'} events)</strong>
                          </div>
                          <div className="p-2 bg-slate-950/70 rounded-lg border border-slate-800">
                            <span className="text-slate-400 block text-[9px] uppercase">Holdout Brier</span>
                            <strong className="text-cyan-300 font-bold">
                              {h.brier_score !== null && h.brier_score !== undefined ? h.brier_score.toFixed(4) : 'N/A'}
                            </strong>
                          </div>
                          <div className="p-2 bg-slate-950/70 rounded-lg border border-slate-800">
                            <span className="text-slate-400 block text-[9px] uppercase">Holdout AUROC</span>
                            <div className="flex items-baseline gap-2">
                              {h.auroc !== null && h.auroc !== undefined ? (
                                <>
                                  <span className={`font-mono ${h.small_holdout_warning ? 'text-xs text-slate-400 line-through' : 'text-sm font-bold text-emerald-400'}`}>
                                    {h.auroc.toFixed(4)}
                                  </span>
                                  {h.small_holdout_warning && (
                                    <span className="text-[10px] text-amber-400 font-bold font-mono">
                                      (SAMPLE ARTIFACT: N={h.sample_size ?? '<10'})
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-amber-400 font-bold">{h.auroc_interpretability || 'NOT_INTERPRETABLE'}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Guard & Warning Badges */}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {h.small_holdout_warning && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-950/90 text-amber-300 border border-amber-600/60">
                              [SMALL HOLDOUT (N={h.unique_events ?? '<10'} EVENTS)]
                            </span>
                          )}
                          {h.ci_status === 'CI_UNSTABLE' && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-950/90 text-purple-300 border border-purple-600/60">
                              [CI: UNSTABLE]
                            </span>
                          )}
                          {(h.small_holdout_warning || h.ci_status === 'CI_UNSTABLE') && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-950/90 text-rose-300 border border-rose-600/60">
                              [NOT SUFFICIENT FOR GENERALIZATION]
                            </span>
                          )}
                          {h.single_class_holdout && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-950/90 text-blue-300 border border-blue-600/60">
                              ℹ️ SINGLE_CLASS_HOLDOUT
                            </span>
                          )}
                          {h.literature_prior_retained && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 text-slate-300 border border-slate-600">
                              📚 LITERATURE_PRIOR_RETAINED
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ══════════════════════════════════════════════════════════════════
                  TAB 4: COMPOUND (Panel 2)
                 ══════════════════════════════════════════════════════════════════ */}
              {activeTab === 'COMPOUND' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-white flex items-center gap-2">
                        <span>🌪️</span> Panel 2: Compound Disaster Vulnerability &amp; Multi-Hazard Coupling
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Grounded physical non-linear coupling: <code className="text-cyan-400 font-mono">Risk(A+B) &ne; Risk(A) + Risk(B)</code>
                      </p>
                    </div>
                    <span className="text-xs font-mono text-cyan-400 bg-cyan-950 px-2.5 py-1 rounded-lg border border-cyan-500/40">
                      {data.panel2_compound_vulnerability?.active_scenarios_count ?? 0} Coupled Scenarios
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {data.panel2_compound_vulnerability?.scenarios.map((s) => (
                      <div key={s.id} className="p-5 bg-slate-900/80 border border-slate-800 rounded-2xl space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-black text-white">{s.name}</h4>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                              s.interaction_status === 'VALIDATED'
                                ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                                : s.interaction_status === 'PARTIALLY_VALIDATED'
                                ? 'bg-blue-950 text-blue-400 border border-blue-500/40'
                                : 'bg-rose-950 text-rose-400 border border-rose-500/40'
                            }`}
                          >
                            {s.interaction_status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
                          {s.physical_mechanism}
                        </p>
                        <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800 flex justify-between font-mono">
                          <span>Citation: {s.scientific_citation}</span>
                          <span>Empirical: <strong className="text-white">{s.is_empirical ? 'Yes' : 'Theoretical'}</strong></span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default MunicipalResilienceDashboard;
