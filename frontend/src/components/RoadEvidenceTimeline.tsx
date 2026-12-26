import React, { useState, useEffect } from 'react';
import type { CorridorTimeSeriesResult, TimelineEvent, ObservationFreshness, MetadataClass } from '../types/stage9_types';

interface RoadEvidenceTimelineProps {
  corridorId: string;
  roadName: string;
  cityId: string;
  backendUrl?: string;
  onClose?: () => void;
}

export const RoadEvidenceTimeline: React.FC<RoadEvidenceTimelineProps> = ({
  corridorId,
  roadName,
  cityId,
  backendUrl = 'http://localhost:3000',
  onClose
}) => {
  const [timelineData, setTimelineData] = useState<CorridorTimeSeriesResult | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<'ALL' | MetadataClass>('ALL');

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    fetch(`${backendUrl}/api/cities/${cityId}/road-timeline/${corridorId}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching corridor timeline`);
        return res.json();
      })
      .then((data: CorridorTimeSeriesResult) => {
        if (isMounted) {
          setTimelineData(data);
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
  }, [corridorId, cityId, backendUrl]);

  const getFreshnessBadge = (freshness: ObservationFreshness) => {
    switch (freshness) {
      case 'CURRENT':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-emerald-900/80 text-emerald-300 border border-emerald-500/40">CURRENT (&le;30d)</span>;
      case 'RECENT':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-blue-900/80 text-blue-300 border border-blue-500/40">RECENT (31-180d)</span>;
      case 'STALE':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-amber-900/80 text-amber-300 border border-amber-500/40">STALE (&gt;180d)</span>;
      default:
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-slate-800 text-slate-400 border border-slate-600/40">UNKNOWN FRESHNESS</span>;
    }
  };

  const getMetadataBadge = (metaClass: MetadataClass) => {
    switch (metaClass) {
      case 'OBSERVED':
        return <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-emerald-950 text-emerald-400 border border-emerald-500/50">OBSERVED</span>;
      case 'MODELLED':
        return <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-purple-950 text-purple-400 border border-purple-500/50">MODELLED</span>;
      case 'INFERRED':
        return <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-sky-950 text-sky-400 border border-sky-500/50">INFERRED</span>;
      case 'SIMULATED':
        return <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-amber-950 text-amber-400 border border-amber-500/50">SIMULATED</span>;
    }
  };

  const filteredEvents = timelineData?.events.filter((evt) => {
    if (activeFilter === 'ALL') return true;
    return evt.metadata_class === activeFilter;
  }) || [];

  return (
    <div id="road-evidence-timeline-panel" className="bg-slate-900/95 border border-slate-700/80 rounded-xl p-5 shadow-2xl backdrop-blur-md text-slate-100 max-w-2xl w-full">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-700/60 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse"></span>
              Corridor Evidence Timeline &amp; Freshness
            </h3>
            {timelineData && getFreshnessBadge(timelineData.current_freshness)}
          </div>
          <p className="text-xs text-slate-400 mt-0.5 font-mono">
            {roadName} &bull; <span className="text-cyan-400">{corridorId}</span>
          </p>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
            title="Close Timeline"
          >
            ✕
          </button>
        )}
      </div>

      {loading && (
        <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
          <div className="w-6 h-6 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-xs font-mono">Assembling verifiable temporal records...</span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-950/60 border border-red-500/50 rounded-lg text-red-300 text-xs">
          <strong>Failed to load timeline:</strong> {error}
        </div>
      )}

      {timelineData && !loading && (
        <div className="space-y-4">
          {/* Freshness & Validity Window Bar */}
          <div className="bg-slate-800/60 border border-slate-700/50 rounded-lg p-3 text-xs flex items-center justify-between">
            <div>
              <span className="text-slate-400">Validity Horizon:</span>{' '}
              <span className="font-semibold text-slate-200">{timelineData.data_validity_window_days} days</span>
            </div>
            <div>
              <span className="text-slate-400">Days Elapsed:</span>{' '}
              <span className="font-semibold text-cyan-300">{timelineData.days_since_last_observation} days</span>
            </div>
            <div>
              <span className="text-slate-400">Recorded Events:</span>{' '}
              <span className="font-semibold text-white">{timelineData.events.length}</span>
            </div>
          </div>

          {/* Filter Chips */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-400 text-[11px] mr-1">Filter Provenance:</span>
            {(['ALL', 'OBSERVED', 'MODELLED', 'INFERRED', 'SIMULATED'] as const).map((tag) => (
              <button
                key={tag}
                onClick={() => setActiveFilter(tag)}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                  activeFilter === tag
                    ? 'bg-cyan-600 text-white shadow'
                    : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 hover:bg-slate-700'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          {/* Timeline Stream */}
          <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-700 max-h-64 overflow-y-auto pr-1">
            {filteredEvents.length === 0 ? (
              <div className="py-6 text-center text-slate-400 text-xs">
                No events matching filter "{activeFilter}".
              </div>
            ) : (
              filteredEvents.map((evt, idx) => (
                <div key={evt.id || idx} className="relative group">
                  {/* Timeline Dot */}
                  <div
                    className={`absolute -left-[21px] top-1.5 w-3 h-3 rounded-full border-2 bg-slate-900 ${
                      evt.metadata_class === 'OBSERVED'
                        ? 'border-emerald-400'
                        : evt.metadata_class === 'SIMULATED'
                        ? 'border-amber-400'
                        : evt.metadata_class === 'MODELLED'
                        ? 'border-purple-400'
                        : 'border-sky-400'
                    }`}
                  ></div>

                  {/* Event Card */}
                  <div className="bg-slate-800/80 border border-slate-700/60 rounded-lg p-2.5 hover:border-slate-600 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-200">{evt.event_type.replace(/_/g, ' ')}</span>
                      <div className="flex items-center gap-1.5">
                        {getMetadataBadge(evt.metadata_class)}
                        <span className="text-[11px] font-mono text-slate-400">{evt.date}</span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-300 mt-1">{evt.value_description}</p>

                    <div className="flex items-center justify-between text-[10px] text-slate-400 mt-2 pt-1.5 border-t border-slate-700/40">
                      <span className="truncate max-w-[280px]">Source: {evt.source}</span>
                      <span className="text-slate-400">Confidence: <strong className="text-slate-300">{evt.confidence}</strong></span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Forecasting Scientific Integrity Gate */}
          <div className="mt-4 pt-3 border-t border-slate-700/60">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <span>🔮</span> Physical Deterioration Forecast
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                  timelineData.forecast_status === 'AVAILABLE'
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/40'
                    : 'bg-amber-950 text-amber-400 border border-amber-500/40'
                }`}
              >
                {timelineData.forecast_status === 'AVAILABLE' ? 'ELIGIBLE' : 'INSUFFICIENT_HISTORY'}
              </span>
            </div>

            {timelineData.forecast_status === 'INSUFFICIENT_HISTORY' ? (
              <div className="mt-2 p-2.5 bg-amber-950/40 border border-amber-500/30 rounded-lg text-[11px] text-amber-300/90 leading-relaxed">
                <strong>Scientific Integrity Guard:</strong> {timelineData.forecast_ineligibility_reason || 'Multi-year trajectory forecast requires at least 2 historical municipal surveys spanning &ge; 180 days. Zero fabricated future numbers are generated without empirical history.'}
              </div>
            ) : (
              <div className="mt-2 space-y-1.5">
                {timelineData.forecasts?.map((fc, i) => (
                  <div key={i} className="flex items-center justify-between p-2 bg-slate-800/80 rounded border border-slate-700/50 text-xs">
                    <span className="font-semibold text-slate-200">Year {fc.target_year} Projected:</span>
                    <span className="font-mono text-cyan-300 font-bold">RCI {fc.rci_projected}</span>
                    <span className="text-[10px] text-slate-400">95% CI: [{fc.rci_lower_bound} - {fc.rci_upper_bound}]</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
export default RoadEvidenceTimeline;
