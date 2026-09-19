/**
 * Resilio City Resilience Engine — Stage R9.1
 * CompoundCascadeTimeline — Interactive Temporal Timeline & Time-Slice State Display
 *
 * MANDATORY SCIENTIFIC INTEGRITY INVARIANTS:
 * 1. ZERO FRONTEND INTERPOLATION: Display values are extracted from backend precomputed time slices.
 * 2. Missing data at t < latency explicitly displays "Not available at this time state".
 * 3. Play/pause animation drives visualization time without altering underlying physical equations.
 */

import React, { useEffect, useRef, useState } from 'react';
import type {
  CompoundCascadeTimeSliceState,
  CompoundCascadeVisualizationNode
} from '../types/compound_cascade_types';

export interface CompoundCascadeTimelineProps {
  timelineSlices: CompoundCascadeTimeSliceState[];
  nodes: CompoundCascadeVisualizationNode[];
  durationHours: number;
  selectedHour: number;
  onSelectHour: (hour: number) => void;
  scenarioId?: string;
}

export const CompoundCascadeTimeline: React.FC<CompoundCascadeTimelineProps> = ({
  timelineSlices,
  nodes,
  durationHours,
  selectedHour,
  onSelectHour,
  scenarioId = 'cyclone_storm_surge_cascade'
}) => {
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const playTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Playback timer loop
  useEffect(() => {
    if (isPlaying) {
      const intervalMs = Math.max(100, 1000 / playbackSpeed);
      playTimerRef.current = setInterval(() => {
        onSelectHour(Math.min(durationHours, selectedHour >= durationHours ? 0 : selectedHour + 1));
      }, intervalMs);
    } else if (playTimerRef.current) {
      clearInterval(playTimerRef.current);
      playTimerRef.current = null;
    }
    return () => {
      if (playTimerRef.current) clearInterval(playTimerRef.current);
    };
  }, [isPlaying, playbackSpeed, selectedHour, durationHours, onSelectHour]);

  const currentSlice = timelineSlices.find(s => s.hour === selectedHour) || timelineSlices[0]!;

  // Event markers for timeline axis
  const eventMarkers = scenarioId.includes('cyclone') ? [
    { hour: 0, label: '🌪 Cyclone Gale Onset', sub: 'U10 >= 38 m/s' },
    { hour: 3, label: '🌊 Surge Elevation Starts', sub: 'Latency: +3.0h' },
    { hour: 4.5, label: '🛑 Seawall Overtopping', sub: 'Inundation active' },
    { hour: 10.5, label: '⚠️ Bed Scour Initiates', sub: 'Structural threat' },
    { hour: 24, label: '📉 Surge Recedes', sub: 'Inland ponding remains' }
  ] : scenarioId.includes('heatwave') ? [
    { hour: 0, label: '☀️ Solar Radiation Peak', sub: 'T_air >= 45°C' },
    { hour: 2, label: '🔥 Pavement Surface Heat', sub: 'T_pave >= 62°C' },
    { hour: 6, label: '🌡 Modulus Viscoelastic Loss', sub: 'E/E0 drops to 0.25' },
    { hour: 18, label: '🚜 Plastic Rutting Deformation', sub: 'RD >= 22mm' }
  ] : [
    { hour: 0, label: '💥 Seismic Rupture', sub: 'PGA >= 0.35g' },
    { hour: 0.05, label: '⚡ Cyclic Liquefaction', sub: 'Approach settlement' }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* ── TIMELINE CONTROLS BAR ── */}
      <div style={{ background: 'linear-gradient(135deg, rgba(10,20,42,0.9), rgba(6,12,28,0.9))', border: '1px solid rgba(0,212,255,0.25)', borderRadius: 16, padding: '16px 20px', boxShadow: '0 8px 24px rgba(0,0,0,0.5)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14, marginBottom: 14 }}>
          {/* Play/Pause & Stepping */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={() => onSelectHour(0)}
              title="Reset to Hour 0"
              style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: 'rgba(220,235,250,0.85)', padding: '6px 12px', borderRadius: 10, cursor: 'pointer', fontSize: 13, fontWeight: 700 }}
            >
              ⏮ Reset
            </button>
            <button
              onClick={() => onSelectHour(Math.max(0, selectedHour - 1))}
              title="Step Backward -1h"
              style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: 'rgba(220,235,250,0.85)', padding: '6px 12px', borderRadius: 10, cursor: 'pointer', fontSize: 13, fontWeight: 700 }}
            >
              ◀ -1h
            </button>
            <button
              onClick={() => setIsPlaying(p => !p)}
              style={{
                background: isPlaying
                  ? 'linear-gradient(135deg, rgba(239,68,68,0.4) 0%, rgba(185,28,28,0.3) 100%)'
                  : 'linear-gradient(135deg, rgba(0,212,255,0.3) 0%, rgba(0,100,200,0.2) 100%)',
                border: isPlaying ? '1px solid #ef4444' : '1px solid #00d4ff',
                color: isPlaying ? '#fca5a5' : '#00d4ff',
                padding: '6px 18px',
                borderRadius: 10,
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 900,
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              {isPlaying ? '⏸ Pause' : '▶ Play Cascade'}
            </button>
            <button
              onClick={() => onSelectHour(Math.min(durationHours, selectedHour + 1))}
              title="Step Forward +1h"
              style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: 'rgba(220,235,250,0.85)', padding: '6px 12px', borderRadius: 10, cursor: 'pointer', fontSize: 13, fontWeight: 700 }}
            >
              +1h ▶
            </button>
          </div>

          {/* Speed Multipliers */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(148,163,184,0.8)' }}>SPEED:</span>
            {[0.5, 1.0, 2.0, 4.0].map(spd => (
              <button
                key={spd}
                onClick={() => setPlaybackSpeed(spd)}
                style={{
                  background: playbackSpeed === spd ? 'rgba(0,212,255,0.25)' : 'rgba(255,255,255,0.04)',
                  border: playbackSpeed === spd ? '1px solid #00d4ff' : '1px solid rgba(255,255,255,0.08)',
                  color: playbackSpeed === spd ? '#00d4ff' : 'rgba(200,225,245,0.7)',
                  padding: '4px 8px',
                  borderRadius: 6,
                  fontSize: 11,
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                {spd}x
              </button>
            ))}
          </div>

          {/* Current Time Badge */}
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, background: 'rgba(0,212,255,0.1)', border: '1px solid rgba(0,212,255,0.3)', padding: '6px 14px', borderRadius: 10 }}>
            <span style={{ fontSize: 11, color: 'rgba(0,212,255,0.8)', fontWeight: 700, textTransform: 'uppercase' }}>TIMESTEP</span>
            <span style={{ fontSize: 18, fontWeight: 900, color: '#00d4ff', fontFamily: 'Space Grotesk, sans-serif' }}>
              t = {selectedHour}.0 h
            </span>
            <span style={{ fontSize: 11, color: 'rgba(200,225,245,0.6)' }}>/ {durationHours}h</span>
          </div>
        </div>

        {/* Range Scrubber Slider */}
        <div style={{ position: 'relative', padding: '10px 0' }}>
          <input
            type="range"
            min={0}
            max={durationHours}
            step={1}
            value={selectedHour}
            onChange={e => onSelectHour(Number(e.target.value))}
            style={{
              width: '100%',
              height: 8,
              borderRadius: 4,
              accentColor: '#00d4ff',
              cursor: 'pointer',
              background: 'rgba(255,255,255,0.1)'
            }}
          />

          {/* Event markers on timeline */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: 10, color: 'rgba(148,163,184,0.8)' }}>
            {eventMarkers.map(marker => {
              const isPast = selectedHour >= marker.hour;
              return (
                <div
                  key={marker.hour}
                  onClick={() => onSelectHour(marker.hour)}
                  style={{
                    cursor: 'pointer',
                    textAlign: 'center',
                    color: isPast ? '#00d4ff' : 'rgba(148,163,184,0.6)',
                    fontWeight: isPast ? 800 : 500,
                    transition: 'color 0.2s'
                  }}
                >
                  <div>{marker.hour}h</div>
                  <div style={{ fontSize: 9, opacity: 0.9 }}>{marker.label}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── TIME-SLICE PHYSICAL STATE CARDS ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
        {/* Card 1: Active Hazard Dynamics */}
        <div style={{ background: 'rgba(12,22,44,0.7)', border: '1px solid rgba(0,212,255,0.2)', borderRadius: 14, padding: 14 }}>
          <div style={{ fontSize: 10, fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: 1 }}>HAZARD STATE AT t={selectedHour}h</div>
          <div style={{ fontSize: 14, fontWeight: 900, color: '#f8fafc', marginTop: 4 }}>
            {currentSlice.active_hazards.length > 0 ? currentSlice.active_hazards.join(' + ') : 'QUIESCENT (Below Trigger)'}
          </div>
          <div style={{ fontSize: 11, color: 'rgba(200,225,245,0.7)', marginTop: 6, lineHeight: 1.4 }}>
            Active Causal Edges: {currentSlice.active_edge_ids.length} of {nodes.length}
          </div>
        </div>

        {/* Card 2: Expected Network Connectivity Loss */}
        <div style={{ background: 'rgba(12,22,44,0.7)', border: '1px solid rgba(168,85,247,0.3)', borderRadius: 14, padding: 14 }}>
          <div style={{ fontSize: 10, fontWeight: 800, color: '#a855f7', textTransform: 'uppercase', letterSpacing: 1 }}>NETWORK CONNECTIVITY IMPACT</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
            <span style={{ fontSize: 22, fontWeight: 900, color: '#c084fc', fontFamily: 'Space Grotesk, sans-serif' }}>
              {(currentSlice.network_expected_connectivity_loss * 100).toFixed(1)}%
            </span>
            <span style={{ fontSize: 11, color: 'rgba(200,225,245,0.6)' }}>E[C_loss]</span>
          </div>
          <div style={{ fontSize: 11, color: 'rgba(200,225,245,0.6)', marginTop: 4 }}>
            90% CI: [{(currentSlice.network_connectivity_ci_95[0] * 100).toFixed(1)}%, {(currentSlice.network_connectivity_ci_95[1] * 100).toFixed(1)}%]
          </div>
        </div>

        {/* Card 3: Corridor Degradation Summary */}
        <div style={{ background: 'rgba(12,22,44,0.7)', border: '1px solid rgba(245,158,11,0.25)', borderRadius: 14, padding: 14 }}>
          <div style={{ fontSize: 10, fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: 1 }}>INFRASTRUCTURE DEGRADATION</div>
          <div style={{ fontSize: 14, fontWeight: 900, color: '#f8fafc', marginTop: 4 }}>
            {currentSlice.corridors.filter(c => c.capacity_loss_ratio > 0.20).length} Corridors Impaired
          </div>
          <div style={{ fontSize: 11, color: 'rgba(200,225,245,0.7)', marginTop: 6 }}>
            Worst: {(Math.max(...currentSlice.corridors.map(c => c.capacity_loss_ratio)) * 100).toFixed(1)}% Peak Loss
          </div>
        </div>
      </div>

      {/* ── VARIABLE VALUES AT CURRENT TIMESTEP TABLE ── */}
      <div style={{ background: 'rgba(10,18,35,0.7)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: 'rgba(200,225,245,0.8)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 }}>
          Physical Variable Realizations at Hour {selectedHour} (Derived from Governing Laws)
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
          {Object.entries(currentSlice.node_values).map(([varId, state]) => {
            const node = nodes.find(n => n.id === varId);
            const isAvailable = state.value !== null;
            return (
              <div
                key={varId}
                style={{
                  background: isAvailable ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.01)',
                  border: isAvailable ? '1px solid rgba(0,212,255,0.2)' : '1px dashed rgba(255,255,255,0.06)',
                  borderRadius: 10,
                  padding: 10
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 700, color: isAvailable ? '#f8fafc' : 'rgba(148,163,184,0.6)' }}>
                  {node?.label || varId}
                </div>
                <div style={{ marginTop: 4 }}>
                  {isAvailable ? (
                    <span style={{ fontSize: 15, fontWeight: 800, color: '#00d4ff' }}>
                      {state.value} <span style={{ fontSize: 10, color: 'rgba(200,225,245,0.6)' }}>{node?.unit}</span>
                    </span>
                  ) : (
                    <span style={{ fontSize: 10, color: 'rgba(148,163,184,0.6)', fontStyle: 'italic' }}>
                      Not available (latency: {node?.cumulative_latency_hours}h)
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
