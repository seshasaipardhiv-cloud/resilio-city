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

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    fetch(`${backendUrl}/api/cities/${cityId}/resilience-dashboard`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching resilience dashboard`);
        return res.json();
      })
      .then((d: MunicipalResilienceDashboardData) => {
        if (isMounted) {
          setData(d);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message);
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [cityId, backendUrl]);

  return (
    <div
      id="municipal-resilience-dashboard"
      className="fixed inset-4 z-50 bg-slate-950/95 border border-slate-700/80 rounded-2xl shadow-2xl backdrop-blur-xl text-slate-100 flex flex-col overflow-hidden"
    >
      {/* Top Banner & Header */}
      <div className="p-4 border-b border-slate-800 bg-slate-900/80 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <span className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse"></span>
            <h2 className="text-lg font-bold text-white tracking-wide">
              MUNICIPAL RESILIENCE &amp; ROAD DIGITAL TWIN DASHBOARD
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-900/60 text-amber-300 border border-amber-500/40">
              PROVISIONAL INDEX = TRUE
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Municipality: <strong className="text-cyan-400">{cityName}</strong> ({cityId}) &bull; Non-collapsed multi-criteria engineering assessment
          </p>
        </div>

        {/* Navigation Tabs & Close */}
        <div className="flex items-center gap-3">
          <div className="flex bg-slate-800 rounded-lg p-1 text-xs border border-slate-700">
            {(['OVERVIEW', 'CORRIDORS', 'HAZARDS', 'COMPOUND'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1 rounded font-semibold transition-all ${
                  activeTab === tab
                    ? 'bg-cyan-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Main Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {loading && (
          <div className="py-24 flex flex-col items-center justify-center text-slate-400 gap-3">
            <div className="w-8 h-8 border-3 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
            <span className="text-sm font-mono">Synthesizing 9 municipal digital twin panels...</span>
          </div>
        )}

        {error && (
          <div className="p-4 bg-red-950/70 border border-red-500/50 rounded-xl text-red-300 text-sm">
            <strong>Error loading dashboard:</strong> {error}
          </div>
        )}

        {data && !loading && (
          <>
            {/* Scientific Transparency Alert */}
            <div className="p-3 bg-amber-950/40 border border-amber-500/40 rounded-xl flex items-start gap-3 text-xs text-amber-200">
              <span className="text-base">⚠️</span>
              <div>
                <strong>MANDATORY SCIENTIFIC TRANSPARENCY:</strong> {data.provisional_notice}
                <div className="text-[11px] text-amber-300/80 mt-0.5">
                  Formula: <code className="bg-slate-900 px-1.5 py-0.5 rounded text-cyan-300 font-mono">{data.panel9_resilience_index.formula}</code>
                </div>
              </div>
            </div>

            {/* TAB: OVERVIEW */}
            {activeTab === 'OVERVIEW' && (
              <div className="space-y-6">
                {/* 3 Key Banner Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Panel 9: Municipal Resilience Index */}
                  <div className="p-4 bg-slate-900/90 border border-slate-700/80 rounded-xl shadow-lg relative overflow-hidden">
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                      Panel 9: Resilience Index
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl font-extrabold text-white">
                        {(data.panel9_resilience_index.score * 100).toFixed(0)}
                        <span className="text-lg text-slate-400 font-normal"> / 100</span>
                      </span>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded ${
                          data.panel9_resilience_index.category === 'HIGH_RESILIENCE'
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                            : data.panel9_resilience_index.category === 'MODERATE_RESILIENCE'
                            ? 'bg-blue-950 text-blue-400 border border-blue-500/40'
                            : 'bg-amber-950 text-amber-400 border border-amber-500/40'
                        }`}
                      >
                        {data.panel9_resilience_index.category}
                      </span>
                    </div>
                    <div className="mt-3 text-[11px] text-slate-400 space-y-1">
                      <div className="flex justify-between">
                        <span>Mean Road Risk:</span>
                        <strong className="text-slate-200">{(data.panel9_resilience_index.components.mean_road_risk * 100).toFixed(1)}%</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Emergency Reachability:</span>
                        <strong className="text-slate-200">{(data.panel9_resilience_index.components.emergency_reachability * 100).toFixed(1)}%</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Data Freshness Ratio:</span>
                        <strong className="text-slate-200">{(data.panel9_resilience_index.components.data_freshness_ratio * 100).toFixed(0)}%</strong>
                      </div>
                    </div>
                  </div>

                  {/* Panel 1: Universal Road Risk Profile */}
                  <div className="p-4 bg-slate-900/90 border border-slate-700/80 rounded-xl shadow-lg">
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                      Panel 1: Road Risk Profile
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl font-extrabold text-cyan-400">
                        {(data.panel1_universal_risk.mean_risk * 100).toFixed(1)}%
                      </span>
                      <span className="text-xs text-slate-400">Mean Municipal Risk</span>
                    </div>
                    <div className="mt-3 text-[11px] text-slate-400 space-y-1">
                      <div className="flex justify-between">
                        <span>Total Roads Evaluated:</span>
                        <strong className="text-slate-200">{data.panel1_universal_risk.total_evaluated.toLocaleString()}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>High Risk Corridors (&ge;60%):</span>
                        <strong className="text-amber-400">{data.panel1_universal_risk.high_risk_roads}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Critical Corridors (&ge;80%):</span>
                        <strong className="text-red-400">{data.panel1_universal_risk.critical_roads}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Panel 3: Emergency Route Readiness */}
                  <div className="p-4 bg-slate-900/90 border border-slate-700/80 rounded-xl shadow-lg">
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                      Panel 3: Emergency Readiness
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="text-4xl font-extrabold text-emerald-400">
                        {(data.panel3_emergency_readiness.reachability_ratio * 100).toFixed(0)}%
                      </span>
                      <span className="text-xs text-slate-400">15-min Golden Window</span>
                    </div>
                    <div className="mt-3 text-[11px] text-slate-400 space-y-1">
                      <div className="flex justify-between">
                        <span>Avg Response Time:</span>
                        <strong className="text-slate-200">{data.panel3_emergency_readiness.average_response_minutes} mins</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Disaster Response Delay:</span>
                        <strong className="text-amber-400">+{data.panel3_emergency_readiness.delay_percent}%</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Isolated Facilities:</span>
                        <strong className="text-emerald-400">{data.panel3_emergency_readiness.isolated_facilities_count}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Grid of Remaining Panels */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Panel 4: Pavement vs Disaster */}
                  <div className="p-4 bg-slate-900/80 border border-slate-700/60 rounded-xl space-y-2">
                    <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                      Panel 4: Pavement Wear vs. Physical Disaster Loading
                    </h4>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {data.panel4_pavement_vs_disaster.structural_insight}
                    </p>
                    <div className="grid grid-cols-3 gap-2 pt-2 text-center text-xs">
                      <div className="p-2 bg-slate-800/80 rounded">
                        <span className="block text-[10px] text-slate-400">Pavement Wear</span>
                        <strong className="text-cyan-300">{(data.panel4_pavement_vs_disaster.average_pavement_deterioration_risk * 100).toFixed(1)}%</strong>
                      </div>
                      <div className="p-2 bg-slate-800/80 rounded">
                        <span className="block text-[10px] text-slate-400">Physical Disaster</span>
                        <strong className="text-amber-300">{(data.panel4_pavement_vs_disaster.average_physical_damage_risk * 100).toFixed(1)}%</strong>
                      </div>
                      <div className="p-2 bg-slate-800/80 rounded">
                        <span className="block text-[10px] text-slate-400">Observed Defects</span>
                        <strong className="text-purple-300">{(data.panel4_pavement_vs_disaster.average_observed_condition_risk * 100).toFixed(1)}%</strong>
                      </div>
                    </div>
                  </div>

                  {/* Panel 5: Data Freshness & Expiry */}
                  <div className="p-4 bg-slate-900/80 border border-slate-700/60 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                        Panel 5: Data Freshness &amp; Automatic Expiry
                      </h4>
                      <span className="text-[10px] font-mono text-cyan-400">
                        {data.panel5_data_freshness.total_observations} Verified Records
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2 pt-1 text-center text-xs">
                      <div className="p-2 bg-slate-800/80 rounded">
                        <span className="block text-[10px] text-emerald-400 font-bold">CURRENT</span>
                        <strong className="text-slate-100">{data.panel5_data_freshness.current_count}</strong>
                      </div>
                      <div className="p-2 bg-slate-800/80 rounded">
                        <span className="block text-[10px] text-blue-400 font-bold">RECENT</span>
                        <strong className="text-slate-100">{data.panel5_data_freshness.recent_count}</strong>
                      </div>
                      <div className="p-2 bg-slate-800/80 rounded">
                        <span className="block text-[10px] text-amber-400 font-bold">STALE</span>
                        <strong className="text-slate-100">{data.panel5_data_freshness.stale_count}</strong>
                      </div>
                      <div className="p-2 bg-slate-800/80 rounded">
                        <span className="block text-[10px] text-red-400 font-bold">EXPIRED</span>
                        <strong className="text-slate-100">{data.panel5_data_freshness.expired_count}</strong>
                      </div>
                    </div>
                    <p className="text-[11px] text-amber-400/90 pt-1">
                      ⚠️ {data.panel5_data_freshness.stale_warning}
                    </p>
                  </div>

                  {/* Panel 8: Network Fragmentation */}
                  <div className="p-4 bg-slate-900/80 border border-slate-700/60 rounded-xl space-y-2">
                    <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                      Panel 8: Network Connectivity &amp; Fragmentation
                    </h4>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Connected Graph Components:</span>
                      <strong className="text-white font-mono">{data.panel8_network_fragmentation.component_count.toLocaleString()}</strong>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Network Fragmentation Ratio:</span>
                      <strong className="text-amber-400 font-mono">{data.panel8_network_fragmentation.fragmentation_ratio}%</strong>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Isolated Critical Installations:</span>
                      <strong className="text-emerald-400 font-mono">0 Isolated</strong>
                    </div>
                  </div>

                  {/* Panel 6: Active Hazards Summary */}
                  <div className="p-4 bg-slate-900/80 border border-slate-700/60 rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                        Panel 6: Active Hazards &amp; Calibration
                      </h4>
                      <span className="text-[10px] text-slate-400">{data.panel6_active_hazards.hazard_count} Hazards</span>
                    </div>
                    <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                      {data.panel6_active_hazards.statuses.map((h, i) => (
                        <div key={i} className="flex items-center justify-between text-[11px] p-1.5 bg-slate-800/60 rounded border border-slate-700/40">
                          <span className="font-semibold text-slate-200">{h.hazard}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              h.calibration_status === 'CALIBRATED'
                                ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                                : h.calibration_status === 'PARTIALLY_CALIBRATED'
                                ? 'bg-blue-950 text-blue-400 border border-blue-500/40'
                                : 'bg-red-950 text-red-400 border border-red-500/40'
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

            {/* TAB: CORRIDORS (Panel 7) */}
            {activeTab === 'CORRIDORS' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-200">
                    Panel 7: Top Critical Municipal Corridors (Ranked by Total Modeled Risk)
                  </h3>
                  <span className="text-xs text-slate-400 font-mono">Top {data.panel7_critical_corridors.count} Corridors</span>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-700/60">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-800 text-slate-300 uppercase text-[10px] border-b border-slate-700">
                      <tr>
                        <th className="p-3">Corridor</th>
                        <th className="p-3">Class</th>
                        <th className="p-3">Length</th>
                        <th className="p-3">Potholes</th>
                        <th className="p-3">Physical Risk</th>
                        <th className="p-3">Network Risk</th>
                        <th className="p-3">Total Risk</th>
                        <th className="p-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 bg-slate-900/60">
                      {data.panel7_critical_corridors.corridors.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-800/50 transition-colors">
                          <td className="p-3 font-semibold text-slate-200">
                            {c.name}
                            <span className="block text-[10px] text-slate-500 font-mono">{c.id}</span>
                          </td>
                          <td className="p-3 uppercase text-slate-400 text-[10px]">{c.class}</td>
                          <td className="p-3 text-slate-300">{c.length_meters} m</td>
                          <td className="p-3 text-purple-400 font-bold">{c.potholes}</td>
                          <td className="p-3 text-amber-400 font-mono">{(c.dimensions?.physical_damage_risk * 100 || 0).toFixed(0)}%</td>
                          <td className="p-3 text-cyan-400 font-mono">{(c.dimensions?.network_connectivity_risk * 100 || 0).toFixed(0)}%</td>
                          <td className="p-3">
                            <span className="font-bold text-white px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono">
                              {(c.risk * 100).toFixed(1)}%
                            </span>
                          </td>
                          <td className="p-3 text-right">
                            <button
                              onClick={() => onCorridorSelect && onCorridorSelect(c.id)}
                              className="px-2.5 py-1 rounded text-[11px] font-bold bg-cyan-600 hover:bg-cyan-500 text-white transition-colors"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: HAZARDS (Panel 6 detailed) */}
            {activeTab === 'HAZARDS' && (
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-200">
                  Panel 6: Multi-Hazard Calibration &amp; Evidence Grounding Matrix
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data.panel6_active_hazards.statuses.map((h, i) => (
                    <div key={i} className="p-4 bg-slate-900 border border-slate-700/80 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-slate-100">{h.hazard}</h4>
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-bold ${
                            h.calibration_status === 'CALIBRATED'
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                              : h.calibration_status === 'PARTIALLY_CALIBRATED'
                              ? 'bg-blue-950 text-blue-400 border border-blue-500/40'
                              : 'bg-red-950 text-red-400 border border-red-500/40'
                          }`}
                        >
                          {h.calibration_status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">{h.note}</p>
                      <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-800 flex justify-between">
                        <span>Confidence Level:</span>
                        <strong className="text-slate-200">{h.confidence}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB: COMPOUND (Panel 2) */}
            {activeTab === 'COMPOUND' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-200">
                      Panel 2: Compound Disaster Vulnerability &amp; Interaction Matrix
                    </h3>
                    <p className="text-xs text-slate-400">
                      Enforces <code className="text-cyan-400">Risk(A+B) &ne; Risk(A) + Risk(B)</code> &bull; Zero arbitrary multipliers
                    </p>
                  </div>
                  <span className="text-xs font-mono text-cyan-400">
                    {data.panel2_compound_vulnerability.active_scenarios_count} Grounded Scenarios
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data.panel2_compound_vulnerability.scenarios.map((s) => (
                    <div key={s.id} className="p-4 bg-slate-900 border border-slate-700/80 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-slate-200">{s.name}</h4>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            s.interaction_status === 'VALIDATED'
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                              : s.interaction_status === 'PARTIALLY_VALIDATED'
                              ? 'bg-blue-950 text-blue-400 border border-blue-500/40'
                              : 'bg-red-950 text-red-400 border border-red-500/40'
                          }`}
                        >
                          {s.interaction_status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{s.physical_mechanism}</p>
                      <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800 flex justify-between">
                        <span>Citation: {s.scientific_citation}</span>
                        <span>Empirical: <strong className="text-slate-200">{s.is_empirical ? 'Yes' : 'Theoretical'}</strong></span>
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
  );
};
export default MunicipalResilienceDashboard;
