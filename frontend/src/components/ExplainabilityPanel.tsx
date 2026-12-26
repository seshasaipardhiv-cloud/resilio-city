import React, { useState, useEffect } from 'react';

export interface StructuredExplanationData {
  result: string;
  why: string;
  evidence: {
    road_observations_count: number;
    hazard_scenario_type: string;
    network_criticality: number | null;
    features: Array<{
      feature: string;
      value: number | string | boolean;
      unit: string;
      contribution_pct: number;
      threshold?: number;
    }>;
  };
  model: {
    model_id: string;
    model_version: string;
    routing_model_version?: string;
  };
  assumptions: string[];
  uncertainty: 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH';
  limitations: string[];
}

export interface ExplainabilityApiResponse {
  city_id: string;
  explanation_id: string;
  evidence_record: any;
  structured_explanation: StructuredExplanationData;
}

interface ExplainabilityPanelProps {
  roadId: string;
  roadName?: string;
  cityId: string;
  backendUrl?: string;
  scenarioId?: string;
  hazard?: string;
  onClose?: () => void;
}

export const ExplainabilityPanel: React.FC<ExplainabilityPanelProps> = ({
  roadId,
  roadName,
  cityId,
  backendUrl = 'http://localhost:3000',
  scenarioId = 'scenario_monsoon_peak_2026',
  hazard = 'Flood',
  onClose
}) => {
  const [data, setData] = useState<ExplainabilityApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    const url = `${backendUrl}/api/cities/${cityId}/explanations/${encodeURIComponent(roadId)}?scenario_id=${encodeURIComponent(scenarioId)}&hazard=${encodeURIComponent(hazard)}`;

    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching explanation`);
        return res.json();
      })
      .then((resData: ExplainabilityApiResponse) => {
        if (isMounted) {
          setData(resData);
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
  }, [roadId, cityId, scenarioId, hazard, backendUrl]);

  const getUncertaintyBadge = (u: StructuredExplanationData['uncertainty']) => {
    switch (u) {
      case 'LOW':
        return <span className="px-2 py-0.5 text-xs font-bold rounded bg-emerald-950 text-emerald-300 border border-emerald-500/50">LOW UNCERTAINTY</span>;
      case 'MEDIUM':
        return <span className="px-2 py-0.5 text-xs font-bold rounded bg-blue-950 text-blue-300 border border-blue-500/50">MEDIUM UNCERTAINTY</span>;
      case 'HIGH':
        return <span className="px-2 py-0.5 text-xs font-bold rounded bg-amber-950 text-amber-300 border border-amber-500/50">HIGH UNCERTAINTY</span>;
      case 'VERY_HIGH':
        return <span className="px-2 py-0.5 text-xs font-bold rounded bg-red-950 text-red-300 border border-red-500/50">VERY HIGH UNCERTAINTY</span>;
    }
  };

  const exp = data?.structured_explanation;

  return (
    <div
      id="explainability-panel"
      data-testid="explainability-panel"
      className="bg-slate-900/95 border border-slate-700/90 rounded-2xl p-5 shadow-2xl backdrop-blur-xl text-slate-100 max-w-2xl w-full flex flex-col max-h-[85vh] transition-all"
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-700/60 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <span className="text-purple-400">🔍</span>
              Scientific Input-Traceable Explainability
            </h3>
            {exp && getUncertaintyBadge(exp.uncertainty)}
          </div>
          <p className="text-xs text-slate-400 mt-0.5 font-mono">
            {roadName || roadId} &bull; Segment ID: <span className="text-cyan-400">{roadId}</span>
          </p>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white text-sm p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
          >
            ✕
          </button>
        )}
      </div>

      {loading && (
        <div className="py-16 flex flex-col items-center justify-center text-slate-400 gap-2">
          <div className="w-7 h-7 border-2 border-purple-400 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-xs font-mono">Decomposing mathematical inputs &amp; decision rules...</span>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-950/70 border border-red-500/40 rounded-xl text-red-300 text-xs">
          <strong>Explainability Retrieval Error:</strong> {error}
        </div>
      )}

      {exp && !loading && !error && (
        <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 text-xs">
          {/* 1. RESULT */}
          <div className="p-3 bg-slate-800/80 border border-slate-700/60 rounded-xl">
            <div className="text-[10px] uppercase font-black tracking-wider text-cyan-400 mb-1">
              1. Result
            </div>
            <div className="text-sm font-bold text-slate-100">
              {exp.result}
            </div>
          </div>

          {/* 2. WHY (Causal-gated) */}
          <div className="p-3 bg-slate-800/80 border border-slate-700/60 rounded-xl">
            <div className="text-[10px] uppercase font-black tracking-wider text-purple-400 mb-1">
              2. Why (Decision Rule Trace)
            </div>
            <p className="text-slate-200 leading-relaxed">
              {exp.why}
            </p>
          </div>

          {/* 3. EVIDENCE (Quantitative Feature Table) */}
          <div className="p-3 bg-slate-800/80 border border-slate-700/60 rounded-xl">
            <div className="text-[10px] uppercase font-black tracking-wider text-emerald-400 mb-2 flex items-center justify-between">
              <span>3. Input Evidence &amp; Values</span>
              <span className="text-slate-400 normal-case font-mono text-[10px]">
                Field Obs: {exp.evidence.road_observations_count} | Criticality: {exp.evidence.network_criticality !== null ? exp.evidence.network_criticality.toFixed(2) : 'N/A'}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead>
                  <tr className="border-b border-slate-700 text-slate-400">
                    <th className="pb-1 font-semibold">Input Feature</th>
                    <th className="pb-1 font-semibold">Measured / Modelled</th>
                    <th className="pb-1 font-semibold">Unit</th>
                    <th className="pb-1 font-semibold">Weight</th>
                    <th className="pb-1 font-semibold">Instability Threshold</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-750">
                  {exp.evidence.features.map((f, i) => (
                    <tr key={i} className="hover:bg-slate-700/30">
                      <td className="py-1.5 font-mono text-cyan-300">{f.feature}</td>
                      <td className="py-1.5 font-bold text-slate-100">{String(f.value)}</td>
                      <td className="py-1.5 text-slate-400">{f.unit || '-'}</td>
                      <td className="py-1.5 font-mono text-emerald-400">{f.contribution_pct}%</td>
                      <td className="py-1.5 text-amber-400 font-mono">{f.threshold !== undefined ? f.threshold : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. MODEL */}
          <div className="p-3 bg-slate-800/80 border border-slate-700/60 rounded-xl">
            <div className="text-[10px] uppercase font-black tracking-wider text-blue-400 mb-1">
              4. Model Provenance &amp; Version
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
              <div>
                <span className="text-slate-400">Hazard/Damage Engine:</span>{' '}
                <span className="text-blue-300 font-bold">{exp.model.model_id}</span> ({exp.model.model_version})
              </div>
              <div>
                <span className="text-slate-400">Routing Path Engine:</span>{' '}
                <span className="text-blue-300 font-bold">{exp.model.routing_model_version || 'Dijkstra-v2.1'}</span>
              </div>
            </div>
          </div>

          {/* 5. ASSUMPTIONS */}
          <div className="p-3 bg-slate-800/80 border border-slate-700/60 rounded-xl">
            <div className="text-[10px] uppercase font-black tracking-wider text-amber-400 mb-1">
              5. Explicit Assumptions
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-slate-300 text-[11px]">
              {exp.assumptions.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </div>

          {/* 6. UNCERTAINTY */}
          <div className="p-3 bg-slate-800/80 border border-slate-700/60 rounded-xl flex items-center justify-between">
            <div>
              <div className="text-[10px] uppercase font-black tracking-wider text-purple-400">
                6. Epistemic Uncertainty Rating
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Reflects observation scarcity, parameter sensitivity, and spatial variation.
              </p>
            </div>
            <div>{getUncertaintyBadge(exp.uncertainty)}</div>
          </div>

          {/* 7. LIMITATIONS ("I don't know" policy) */}
          <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-xl">
            <div className="text-[10px] uppercase font-black tracking-wider text-rose-400 mb-1 flex items-center gap-1.5">
              <span>⚠️</span>
              <span>7. Scientific Limitations &amp; Unobserved Boundaries</span>
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-rose-200 text-[11px]">
              {exp.limitations.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="pt-3 border-t border-slate-700/60 mt-3 text-[11px] text-slate-400 flex items-center justify-between">
        <span>Grounded in IRC:37-2018 &amp; HAZUS-MH Fragility Formulations</span>
        <span className="font-mono text-purple-400 text-[10px]">Zero AI Template Prose</span>
      </div>
    </div>
  );
};

export default ExplainabilityPanel;
