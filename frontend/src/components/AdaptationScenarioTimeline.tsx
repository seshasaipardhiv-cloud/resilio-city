/**
 * RESILIO CITY — STAGE R10.1: ADAPTATION SCENARIO TIMELINE SCRUBBER
 *
 * Interactive 0–10 Year Temporal Simulator with Playback, Speed Options,
 * and Implementation Phase Demarcation (T0 Planning -> T1 Construction -> T2 Operational).
 */

import React, { useState, useEffect, useRef } from 'react';
import type {
  ScenarioTimelineSlice,
  ImplementationPhase
} from '../types/adaptation_scenario_types';

interface AdaptationScenarioTimelineProps {
  currentYear: number;
  maxYear?: number;
  timelineSlices: ScenarioTimelineSlice[];
  onYearChange: (year: number) => void;
  scenarioTitle?: string;
  isOperational?: boolean;
}

export const AdaptationScenarioTimeline: React.FC<AdaptationScenarioTimelineProps> = ({
  currentYear,
  maxYear = 10,
  timelineSlices,
  onYearChange,
  scenarioTitle = 'Current Scenario',
  _isOperational = false
}) => {
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const activeSlice = timelineSlices[currentYear] || timelineSlices[0];

  // Playback loop
  useEffect(() => {
    if (isPlaying) {
      const intervalMs = Math.round(1500 / playbackSpeed);
      timerRef.current = setInterval(() => {
        onYearChange(prev => {
          if (prev >= maxYear) {
            setIsPlaying(false);
            return maxYear;
          }
          return prev + 1;
        });
      }, intervalMs);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, playbackSpeed, maxYear, onYearChange]);

  const handleStepBack = () => {
    setIsPlaying(false);
    onYearChange(Math.max(0, currentYear - 1));
  };

  const handleStepForward = () => {
    setIsPlaying(false);
    onYearChange(Math.min(maxYear, currentYear + 1));
  };

  const handleReset = () => {
    setIsPlaying(false);
    onYearChange(0);
  };

  const getPhaseBadge = (phase: ImplementationPhase) => {
    switch (phase) {
      case 'PLANNING_T0':
        return { label: 'T0: Planning & Permitting', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.15)', border: 'rgba(148, 163, 184, 0.4)' };
      case 'CONSTRUCTION_T1':
        return { label: 'T1: Civil Construction', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.15)', border: 'rgba(245, 158, 11, 0.4)' };
      case 'OPERATIONAL_T2_PLUS':
      default:
        return { label: 'T2+: Commissioned & Operational', color: '#00ff9d', bg: 'rgba(0, 255, 157, 0.15)', border: 'rgba(0, 255, 157, 0.4)' };
    }
  };

  const currentPhase = activeSlice?.phase || 'PLANNING_T0';
  const badgeInfo = getPhaseBadge(currentPhase);

  return (
    <div
      id="adaptation-scenario-timeline-container"
      style={{
        background: 'linear-gradient(180deg, rgba(8, 14, 30, 0.95) 0%, rgba(5, 9, 20, 0.98) 100%)',
        border: '1px solid rgba(0, 212, 255, 0.25)',
        borderRadius: 14,
        padding: '16px 20px',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        fontFamily: 'Space Grotesk, sans-serif',
        color: '#e2e8f0'
      }}
    >
      {/* Top Header: Scenario Title & Phase Status */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#00d4ff', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>⏱️ Adaptation Horizon (0–10 Years)</span>
            <span style={{ fontSize: 11, color: 'rgba(148, 163, 184, 0.8)', fontWeight: 400 }}>· {scenarioTitle}</span>
          </div>
          <div style={{ fontSize: 11, color: 'rgba(203, 213, 225, 0.75)', marginTop: 2 }}>
            {activeSlice?.phase_description || `Year ${currentYear} Simulation Snapshot`}
          </div>
        </div>

        {/* Phase Pill */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            id="badge-scenario-phase"
            style={{
              fontSize: 11,
              fontWeight: 800,
              padding: '4px 10px',
              borderRadius: 8,
              background: badgeInfo.bg,
              color: badgeInfo.color,
              border: `1px solid ${badgeInfo.border}`,
              letterSpacing: 0.3
            }}
          >
            {badgeInfo.label}
          </span>
          <span
            id="badge-operational-status"
            style={{
              fontSize: 10,
              fontWeight: 700,
              padding: '3px 8px',
              borderRadius: 6,
              background: activeSlice?.is_operational ? 'rgba(0, 255, 157, 0.1)' : 'rgba(239, 68, 68, 0.1)',
              color: activeSlice?.is_operational ? '#00ff9d' : '#f87171',
              border: `1px solid ${activeSlice?.is_operational ? 'rgba(0, 255, 157, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
            }}
          >
            {activeSlice?.is_operational ? '🛡️ Physical Mitigation Active' : '⏳ Benefits Pending Construction'}
          </span>
        </div>
      </div>

      {/* Main Slider Track */}
      <div style={{ position: 'relative', padding: '10px 4px 6px' }}>
        <input
          id="slider-scenario-year"
          type="range"
          min={0}
          max={maxYear}
          step={1}
          value={currentYear}
          onChange={(e) => {
            setIsPlaying(false);
            onYearChange(Number(e.target.value));
          }}
          style={{
            width: '100%',
            height: 6,
            appearance: 'none',
            background: 'linear-gradient(90deg, #3b82f6 0%, #10b981 30%, #00d4ff 100%)',
            borderRadius: 6,
            outline: 'none',
            cursor: 'pointer'
          }}
        />

        {/* Year Ticks */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
          {Array.from({ length: maxYear + 1 }, (_, i) => {
            const isSelected = i === currentYear;
            const slice = timelineSlices[i];
            const isOp = slice?.is_operational;
            return (
              <button
                key={i}
                id={`btn-year-tick-${i}`}
                onClick={() => {
                  setIsPlaying(false);
                  onYearChange(i);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  cursor: 'pointer',
                  padding: 2
                }}
              >
                <div
                  style={{
                    width: isSelected ? 12 : 6,
                    height: isSelected ? 12 : 6,
                    borderRadius: '50%',
                    background: isSelected ? '#00d4ff' : isOp ? '#10b981' : 'rgba(148, 163, 184, 0.5)',
                    boxShadow: isSelected ? '0 0 10px #00d4ff' : 'none',
                    transition: 'all 0.2s',
                    marginBottom: 4
                  }}
                />
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: isSelected ? 800 : 500,
                    color: isSelected ? '#00d4ff' : 'rgba(148, 163, 184, 0.7)'
                  }}
                >
                  Y{i}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Control Buttons & Playback Speed */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: 10 }}>
        {/* Playback Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            id="btn-timeline-reset"
            onClick={handleReset}
            style={{
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: 8,
              padding: '6px 12px',
              color: '#94a3b8',
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            ⏮ Reset (Y0)
          </button>
          <button
            id="btn-timeline-step-back"
            onClick={handleStepBack}
            disabled={currentYear === 0}
            style={{
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: 8,
              padding: '6px 10px',
              color: currentYear === 0 ? 'rgba(148, 163, 184, 0.3)' : '#cbd5e1',
              fontSize: 12,
              cursor: currentYear === 0 ? 'not-allowed' : 'pointer'
            }}
          >
            ◀
          </button>
          <button
            id="btn-timeline-play-pause"
            onClick={() => setIsPlaying(p => !p)}
            style={{
              background: isPlaying
                ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.4), rgba(220, 38, 38, 0.5))'
                : 'linear-gradient(135deg, rgba(0, 212, 255, 0.3), rgba(16, 185, 129, 0.4))',
              border: `1px solid ${isPlaying ? '#ef4444' : '#00d4ff'}`,
              borderRadius: 8,
              padding: '6px 16px',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: isPlaying ? '0 0 12px rgba(239, 68, 68, 0.4)' : '0 0 12px rgba(0, 212, 255, 0.3)'
            }}
          >
            <span>{isPlaying ? '⏸ Pause' : '▶ Play Simulation'}</span>
          </button>
          <button
            id="btn-timeline-step-forward"
            onClick={handleStepForward}
            disabled={currentYear === maxYear}
            style={{
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: 8,
              padding: '6px 10px',
              color: currentYear === maxYear ? 'rgba(148, 163, 184, 0.3)' : '#cbd5e1',
              fontSize: 12,
              cursor: currentYear === maxYear ? 'not-allowed' : 'pointer'
            }}
          >
            ▶
          </button>
        </div>

        {/* Current Year Badge & Speed Options */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ fontSize: 10, color: 'rgba(148, 163, 184, 0.7)' }}>Speed:</span>
            {[1, 2, 5].map(spd => (
              <button
                key={spd}
                id={`btn-speed-${spd}x`}
                onClick={() => setPlaybackSpeed(spd)}
                style={{
                  background: playbackSpeed === spd ? 'rgba(0, 212, 255, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                  border: playbackSpeed === spd ? '1px solid #00d4ff' : '1px solid transparent',
                  borderRadius: 4,
                  padding: '2px 6px',
                  color: playbackSpeed === spd ? '#00d4ff' : 'rgba(148, 163, 184, 0.6)',
                  fontSize: 10,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                {spd}x
              </button>
            ))}
          </div>

          <div
            id="badge-current-year"
            style={{
              background: 'rgba(0, 212, 255, 0.15)',
              border: '1px solid rgba(0, 212, 255, 0.4)',
              borderRadius: 8,
              padding: '4px 12px',
              fontSize: 12,
              fontWeight: 800,
              color: '#00d4ff'
            }}
          >
            Year {currentYear} / {maxYear}
          </div>
        </div>
      </div>
    </div>
  );
};
