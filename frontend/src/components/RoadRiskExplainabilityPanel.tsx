import React, { useState, useEffect } from 'react';
import type { RiskExplainabilityReport, ScientificDecomposition } from '../types/stage9_types';

interface RoadRiskExplainabilityPanelProps {
  roadId: string;
  roadName: string;
  cityId: string;
  backendUrl?: string;
  onClose?: () => void;
}

export const RoadRiskExplainabilityPanel: React.FC<RoadRiskExplainabilityPanelProps> = ({
  roadId,
  roadName,
  cityId,
  backendUrl = 'http://localhost:3000',
  onClose
}) => {
  const [report, setReport] = useState<RiskExplainabilityReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    fetch(`${backendUrl}/api/cities/${cityId}/risk-explainability/${roadId}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching explainability`);
        return res.json();
      })
      .then((data: RiskExplainabilityReport) => {
        if (isMounted) {
          setReport(data);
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
  }, [roadId, cityId, backendUrl]);

  return (
    <div id="road-risk-explainability-panel" className="bg-slate-900/95 border border-slate-700/80 rounded-xl p-5 shadow-2xl backdrop-blur-md text-slate-100 max-w-3xl w-full">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-700/60 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-400 animate-pulse"></span>
              Scientific Model Explainability &amp; Decomposition
            </h3>
            <span className="px-2 py-0.5 text-xs font-bold rounded bg-purple-900/80 text-purple-300 border border-purple-500/40">
              AUDITABLE
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5 font-mono">
            {roadName} &bull; <span className="text-cyan-400">{roadId}</span>
          </p>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white text-sm p-1 rounded hover:bg-slate-800 transition-colors"
          >
            ✕
          </button>
        )}
      </div>

      {loading && (
        <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
          <div className="w-6 h-6 border-2 border-purple-400 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-xs font-mono">Decomposing 6 risk dimensions &amp; provenance...</span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-950/60 border border-red-500/40 rounded-lg text-red-300 text-xs">
          <strong>Explainability Error:</strong> {error}
        </div>
      )}

      {report && !loading && (
        <div className="space-y-4 max-h-[540px] overflow-y-auto pr-1">
          {/* Summary & Weighting Honesty */}
          <div className="p-3 bg-slate-800/80 border border-slate-700/60 rounded-lg flex items-start justify-between gap-4">
            <div>
              <div className="text-xs font-bold text-slate-200">Total Assessed Risk: <span className="text-purple-400 font-mono">{report.total_risk_pct}%</span> ({report.risk_state})</div>
              <p className="text-xs text-slate-300 mt-1">{report.plain_language_summary}</p>
            </div>
            <div className="text-right flex-shrink-0">
              <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-amber-950 text-amber-300 border border-amber-500/40 block">
                {report.weighting_explanation.method}
              </span>
              <span className="text-[10px] text-slate-400 font-mono mt-0.5 block">
                Status: {report.weighting_explanation.status}
              </span>
            </div>
          </div>

          {/* Top Risk Contributors */}
          <div>
            <div className="text-xs font-bold text-slate-300 mb-2 flex items-center gap-1.5">
              <span>📊</span> Top Risk Contributors
            </div>
            <div className="space-y-2">
              {report.top_contributors.map((c) => (
                <div key={c.rank} className="p-2.5 bg-slate-800/70 border border-slate-700/50 rounded-lg">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-purple-950 text-purple-300 border border-purple-500/40 flex items-center justify-center font-bold text-[10px]">
                        #{c.rank}
                      </span>
                      <strong className="text-slate-200">{c.factor}</strong>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-cyan-300">{c.contribution_pct.toFixed(1)}%</span>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                        c.evidence_type === 'OBSERVED' ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/30' :
                        c.evidence_type === 'SIMULATED' ? 'bg-amber-950 text-amber-300 border border-amber-500/30' :
                        c.evidence_type === 'MODELLED' ? 'bg-purple-950 text-purple-300 border border-purple-500/30' :
                        'bg-sky-950 text-sky-300 border border-sky-500/30'
                      }`}>
                        {c.evidence_type}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 pl-7">{c.details}</p>
                  <div className="text-[10px] text-slate-500 mt-1 pl-7 font-mono">Source: {c.citation_or_source}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 6-Part Scientific Decomposition Grid */}
          <div>
            <div className="text-xs font-bold text-slate-300 mb-2 flex items-center gap-1.5">
              <span>🔬</span> 6-Part Scientific Epistemic Decomposition
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {/* OBSERVED */}
              <div className="p-2.5 bg-emerald-950/20 border border-emerald-500/30 rounded-lg">
                <div className="font-bold text-emerald-400 text-[11px] mb-1 flex items-center justify-between">
                  <span>1. OBSERVED</span>
                  <span className="text-[9px] text-emerald-300/70">Empirical Ground Truth</span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-[11px] text-emerald-200/80">
                  {report.scientific_decomposition.observed.map((item, idx) => (
                    <li key={idx} className="truncate">{item}</li>
                  ))}
                </ul>
              </div>

              {/* MODELLED */}
              <div className="p-2.5 bg-purple-950/20 border border-purple-500/30 rounded-lg">
                <div className="font-bold text-purple-400 text-[11px] mb-1 flex items-center justify-between">
                  <span>2. MODELLED</span>
                  <span className="text-[9px] text-purple-300/70">Physics / Network</span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-[11px] text-purple-200/80">
                  {report.scientific_decomposition.modelled.map((item, idx) => (
                    <li key={idx} className="truncate">{item}</li>
                  ))}
                </ul>
              </div>

              {/* INFERRED */}
              <div className="p-2.5 bg-sky-950/20 border border-sky-500/30 rounded-lg">
                <div className="font-bold text-sky-400 text-[11px] mb-1 flex items-center justify-between">
                  <span>3. INFERRED</span>
                  <span className="text-[9px] text-sky-300/70">Bayesian Priors</span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-[11px] text-sky-200/80">
                  {report.scientific_decomposition.inferred.map((item, idx) => (
                    <li key={idx} className="truncate">{item}</li>
                  ))}
                </ul>
              </div>

              {/* SIMULATED */}
              <div className="p-2.5 bg-amber-950/20 border border-amber-500/30 rounded-lg">
                <div className="font-bold text-amber-400 text-[11px] mb-1 flex items-center justify-between">
                  <span>4. SIMULATED</span>
                  <span className="text-[9px] text-amber-300/70">Scenario Runs</span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-[11px] text-amber-200/80">
                  {report.scientific_decomposition.simulated.map((item, idx) => (
                    <li key={idx} className="truncate">{item}</li>
                  ))}
                </ul>
              </div>

              {/* CALIBRATED */}
              <div className="p-2.5 bg-blue-950/20 border border-blue-500/30 rounded-lg">
                <div className="font-bold text-blue-400 text-[11px] mb-1 flex items-center justify-between">
                  <span>5. CALIBRATED</span>
                  <span className="text-[9px] text-blue-300/70">Empirical Bounds</span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-[11px] text-blue-200/80">
                  {report.scientific_decomposition.calibrated.map((item, idx) => (
                    <li key={idx} className="truncate">{item}</li>
                  ))}
                </ul>
              </div>

              {/* UNKNOWN */}
              <div className="p-2.5 bg-rose-950/20 border border-rose-500/30 rounded-lg">
                <div className="font-bold text-rose-400 text-[11px] mb-1 flex items-center justify-between">
                  <span>6. UNKNOWN</span>
                  <span className="text-[9px] text-rose-300/70">Epistemic Gaps</span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-[11px] text-rose-200/80">
                  {report.scientific_decomposition.unknown.map((item, idx) => (
                    <li key={idx} className="truncate">{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Uncertainty Budget */}
          <div className="p-3 bg-slate-800/80 border border-slate-700/60 rounded-lg">
            <div className="text-xs font-bold text-slate-300 mb-1 flex items-center justify-between">
              <span>⚖️ Uncertainty Budget</span>
              <span className="font-mono text-cyan-300 font-bold">{(report.uncertainty_budget.total_uncertainty * 100).toFixed(1)}%</span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-[11px] mt-2 text-slate-400">
              <div>
                <span>Epistemic Uncertainty (Data Gaps):</span>{' '}
                <strong className="text-slate-200 font-mono">{(report.uncertainty_budget.epistemic_uncertainty * 100).toFixed(1)}%</strong>
              </div>
              <div>
                <span>Aleatory Uncertainty (Stochastic):</span>{' '}
                <strong className="text-slate-200 font-mono">{(report.uncertainty_budget.aleatory_uncertainty * 100).toFixed(1)}%</strong>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RoadRiskExplainabilityPanel;
