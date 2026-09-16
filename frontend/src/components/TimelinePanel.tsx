import React, { useState, useEffect } from 'react';

export interface TimelineEventItem {
  event_id: string;
  scenario_id: string;
  city_id: string;
  road_id?: string;
  corridor_id?: string;
  event_type: string;
  hazard: string;
  timestamp: string;
  timestamp_status: 'OBSERVED' | 'EVENT_RECORDED' | 'MODELLED' | 'SCENARIO_TIME' | 'UNKNOWN';
  source: string;
  evidence_status: string;
  description: string;
  model_id: string;
  model_version: string;
  confidence: number;
  uncertainty: 'LOW' | 'MEDIUM' | 'HIGH';
  dependencies: string[];
  temporal_inconsistency_flag?: boolean;
  temporal_inconsistency_details?: string;
  explanation_id?: string;
}

export interface TimelineApiResponse {
  city_id: string;
  scenario_id: string;
  hazard: string;
  timeline_model_version: string;
  validation_report: {
    is_valid: boolean;
    event_count: number;
    flags: Array<{
      event_id: string;
      flag: string;
      reason: string;
    }>;
  };
  event_count: number;
  events: TimelineEventItem[];
}

interface TimelinePanelProps {
  cityId: string;
  cityName?: string;
  backendUrl?: string;
  scenarioId?: string;
  hazard?: string;
  onClose?: () => void;
  onSelectEvent?: (event: TimelineEventItem) => void;
  onViewExplanation?: (roadId: string, eventId: string) => void;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({
  cityId,
  cityName,
  backendUrl = 'http://localhost:3000',
  scenarioId = 'scenario_monsoon_peak_2026',
  hazard = 'Flood',
  onClose,
  onSelectEvent,
  onViewExplanation
}) => {
  const [timelineData, setTimelineData] = useState<TimelineApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>('ALL');

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    const url = `${backendUrl}/api/cities/${cityId}/timeline?scenario_id=${encodeURIComponent(scenarioId)}&hazard=${encodeURIComponent(hazard)}`;

    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching timeline`);
        return res.json();
      })
      .then((data: TimelineApiResponse) => {
        if (isMounted) {
          setTimelineData(data);
          setLoading(false);
          if (data.events && data.events.length > 0) {
            setSelectedEventId(data.events[0]?.event_id ?? null);
          }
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
  }, [cityId, scenarioId, hazard, backendUrl]);

  const getTimeStatusBadge = (status: TimelineEventItem['timestamp_status']) => {
    switch (status) {
      case 'OBSERVED':
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-emerald-950 text-emerald-300 border border-emerald-500/60 flex items-center gap-1 shadow-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            OBSERVED RECORD
          </span>
        );
      case 'EVENT_RECORDED':
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-cyan-950 text-cyan-300 border border-cyan-500/60 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
            MUNICIPAL LOG
          </span>
        );
      case 'MODELLED':
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-purple-950/80 text-purple-300 border border-purple-500/50 border-dashed flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-400"></span>
            MODELLED PREDICTION
          </span>
        );
      case 'SCENARIO_TIME':
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-amber-950 text-amber-300 border border-amber-500/50 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
            SCENARIO CLOCK
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-800 text-slate-400 border border-slate-600/40">
            UNKNOWN TIME
          </span>
        );
    }
  };

  const filteredEvents = timelineData?.events.filter((evt) => {
    if (filterType === 'ALL') return true;
    if (filterType === 'OBSERVED') return evt.timestamp_status === 'OBSERVED' || evt.timestamp_status === 'EVENT_RECORDED';
    if (filterType === 'MODELLED') return evt.timestamp_status === 'MODELLED';
    if (filterType === 'ROADS') return evt.road_id !== undefined;
    return true;
  }) || [];

  return (
    <div
      id="simulation-timeline-panel"
      data-testid="simulation-timeline-panel"
      className="bg-slate-900/95 border border-slate-700/90 rounded-2xl p-5 shadow-2xl backdrop-blur-xl text-slate-100 max-w-3xl w-full flex flex-col max-h-[85vh] transition-all"
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-700/60 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <span className="text-cyan-400">⏱️</span>
              Evidence-Conditioned Simulation Timeline
            </h3>
            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-cyan-950 text-cyan-300 border border-cyan-500/50">
              STAGE R3
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {cityName || cityId} &bull; Scenario: <span className="text-cyan-400 font-mono">{scenarioId}</span> ({hazard})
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

      {/* Inconsistency Alert Banner */}
      {timelineData && !timelineData.validation_report.is_valid && (
        <div className="mb-3 p-3 bg-red-950/80 border border-red-500/60 rounded-xl text-red-200 text-xs flex items-center gap-2">
          <span className="text-base">⚠️</span>
          <div>
            <div className="font-bold">FLAG_TEMPORAL_INCONSISTENCY DETECTED</div>
            <div className="text-[11px] text-red-300">
              Timeline sequencing violations found. Monotonic physics order was not silently reordered.
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 mb-3 text-xs">
        <span className="text-slate-400 text-[11px]">Filter:</span>
        {(['ALL', 'ROADS', 'OBSERVED', 'MODELLED'] as const).map((ft) => (
          <button
            key={ft}
            onClick={() => setFilterType(ft)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
              filterType === ft
                ? 'bg-cyan-600/80 text-white shadow-sm'
                : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 border border-slate-700/40'
            }`}
          >
            {ft}
          </button>
        ))}
        <span className="ml-auto text-[11px] text-slate-400 font-mono">
          {filteredEvents.length} events
        </span>
      </div>

      {loading && (
        <div className="py-16 flex flex-col items-center justify-center text-slate-400 gap-2">
          <div className="w-7 h-7 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-xs font-mono">Loading chronological evidence events...</span>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-950/70 border border-red-500/40 rounded-xl text-red-300 text-xs">
          <strong>Timeline Error:</strong> {error}
        </div>
      )}

      {/* Events List */}
      {!loading && !error && (
        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {filteredEvents.map((evt, idx) => {
            const isSelected = selectedEventId === evt.event_id;
            return (
              <div
                key={evt.event_id || idx}
                data-testid={`timeline-event-${evt.event_id}`}
                onClick={() => {
                  setSelectedEventId(evt.event_id);
                  if (onSelectEvent) onSelectEvent(evt);
                }}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-slate-800/95 border-cyan-400/80 shadow-lg shadow-cyan-950/40'
                    : 'bg-slate-850/60 hover:bg-slate-800/60 border-slate-700/60'
                }`}
              >
                {/* Event Top Line */}
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 text-xs font-black font-mono rounded bg-slate-900 border border-slate-700 text-cyan-400">
                      {evt.timestamp}
                    </span>
                    <span className="text-xs font-bold text-slate-200">
                      {evt.event_type.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {getTimeStatusBadge(evt.timestamp_status)}
                    {evt.temporal_inconsistency_flag && (
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-red-950 text-red-300 border border-red-500">
                        INCONSISTENCY
                      </span>
                    )}
                  </div>
                </div>

                {/* Event Description (Causal-Gated) */}
                <p className="text-xs text-slate-300 mb-2 leading-relaxed">
                  {evt.description}
                </p>

                {/* Event Provenance Footer */}
                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-750/60">
                  <div className="flex items-center gap-2 truncate">
                    <span className="truncate">
                      Source: <strong className="text-slate-300">{evt.source}</strong>
                    </span>
                    <span>&bull;</span>
                    <span className="truncate font-mono text-[10px] text-purple-300">
                      {evt.model_id} ({evt.model_version})
                    </span>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-[10px] font-mono">
                      Conf: <strong className="text-emerald-400">{(evt.confidence * 100).toFixed(0)}%</strong>
                    </span>

                    {/* If road-attached, button to view input explanation */}
                    {evt.road_id && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onViewExplanation) onViewExplanation(evt.road_id!, evt.event_id);
                        }}
                        className="px-2 py-0.5 text-[10px] font-bold rounded bg-cyan-900/60 text-cyan-300 hover:bg-cyan-800 border border-cyan-500/40 transition-colors"
                      >
                        Trace Inputs &rarr;
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer Instructions */}
      <div className="pt-3 border-t border-slate-700/60 mt-3 text-[11px] text-slate-400 flex items-center justify-between">
        <span>💡 Clicking any event highlights corresponding municipal link on map.</span>
        <span className="font-mono text-cyan-400 text-[10px]">Version: R3.0.0-PROD</span>
      </div>
    </div>
  );
};

export default TimelinePanel;
