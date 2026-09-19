/**
 * Resilio City Resilience Engine — Stage R9.1
 * CompoundCascadeDAG — Interactive Causal Dependency Graph Visualizer
 *
 * MANDATORY SCIENTIFIC INTEGRITY INVARIANTS:
 * 1. ZERO ARBITRARY MULTIPLIERS: All edge relationships reflect peer-reviewed literature or standards.
 * 2. Nodes are dynamically loaded from backend R9 registry (zero hardcoded DAG topology).
 * 3. Nodes with latency > selectedHour explicitly display NOT_AVAILABLE (no synthetic interpolation).
 */

import React, { useState } from 'react';
import type {
  CompoundCascadeVisualizationNode,
  CompoundCascadeVisualizationEdge
} from '../types/compound_cascade_types';

export interface CompoundCascadeDAGProps {
  nodes: CompoundCascadeVisualizationNode[];
  edges: CompoundCascadeVisualizationEdge[];
  selectedHour: number;
  activeHazards?: string[];
}

export const CompoundCascadeDAG: React.FC<CompoundCascadeDAGProps> = ({
  nodes,
  edges,
  selectedHour,
  _activeHazards = []
}) => {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [filterFamily, setFilterFamily] = useState<string>('ALL');
  const [showActiveEdgesOnly, setShowActiveEdgesOnly] = useState<boolean>(false);

  const selectedNode = nodes.find(n => n.id === selectedNodeId);
  const selectedEdge = edges.find(e => e.edge_id === selectedEdgeId);

  // Filter nodes
  const filteredNodes = nodes.filter(n => {
    if (filterFamily === 'ALL') return true;
    return n.hazard_family === filterFamily;
  });

  // Filter edges
  const filteredEdges = edges.filter(e => {
    if (showActiveEdgesOnly && !e.is_active_at_time) return false;
    if (filterFamily !== 'ALL') {
      const src = nodes.find(n => n.id === e.source);
      const tgt = nodes.find(n => n.id === e.target);
      return src?.hazard_family === filterFamily || tgt?.hazard_family === filterFamily;
    }
    return true;
  });

  const getFamilyColor = (family: string): { border: string; bg: string; text: string; glow: string } => {
    switch (family) {
      case 'CYCLONE':
        return { border: 'rgba(0, 212, 255, 0.6)', bg: 'rgba(0, 212, 255, 0.08)', text: '#00d4ff', glow: 'rgba(0, 212, 255, 0.25)' };
      case 'FLOOD':
        return { border: 'rgba(6, 182, 212, 0.6)', bg: 'rgba(6, 182, 212, 0.08)', text: '#06b6d4', glow: 'rgba(6, 182, 212, 0.25)' };
      case 'HEATWAVE':
        return { border: 'rgba(245, 158, 11, 0.6)', bg: 'rgba(245, 158, 11, 0.08)', text: '#f59e0b', glow: 'rgba(245, 158, 11, 0.25)' };
      case 'EARTHQUAKE':
        return { border: 'rgba(239, 68, 68, 0.6)', bg: 'rgba(239, 68, 68, 0.08)', text: '#ef4444', glow: 'rgba(239, 68, 68, 0.25)' };
      case 'NETWORK':
        return { border: 'rgba(168, 85, 247, 0.6)', bg: 'rgba(168, 85, 247, 0.08)', text: '#a855f7', glow: 'rgba(168, 85, 247, 0.25)' };
      default:
        return { border: 'rgba(148, 163, 184, 0.4)', bg: 'rgba(148, 163, 184, 0.05)', text: '#94a3b8', glow: 'transparent' };
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Control Bar: Hazard filter & active edge toggle */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, background: 'rgba(10, 18, 35, 0.6)', padding: '10px 14px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.08)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(200,225,245,0.7)', textTransform: 'uppercase', letterSpacing: 1 }}>Filter Hazard:</span>
          {['ALL', 'CYCLONE', 'FLOOD', 'HEATWAVE', 'EARTHQUAKE', 'NETWORK'].map(fam => (
            <button
              key={fam}
              onClick={() => setFilterFamily(fam)}
              style={{
                background: filterFamily === fam ? 'linear-gradient(135deg, rgba(0,212,255,0.3) 0%, rgba(0,100,200,0.2) 100%)' : 'rgba(255,255,255,0.05)',
                border: filterFamily === fam ? '1px solid #00d4ff' : '1px solid rgba(255,255,255,0.1)',
                color: filterFamily === fam ? '#00d4ff' : 'rgba(200,225,245,0.8)',
                padding: '4px 10px',
                borderRadius: 8,
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s'
              }}
            >
              {fam}
            </button>
          ))}
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'rgba(200,225,245,0.8)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={showActiveEdgesOnly}
            onChange={e => setShowActiveEdgesOnly(e.target.checked)}
            style={{ accentColor: '#00d4ff' }}
          />
          Active Edges Only (t = {selectedHour}h)
        </label>
      </div>

      {/* Main Grid: DAG Nodes & Active Causal Pathways */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
        {filteredNodes.map(node => {
          const style = getFamilyColor(node.hazard_family);
          const isSelected = selectedNodeId === node.id;
          const isActive = node.status === 'ACTIVE';

          return (
            <div
              key={node.id}
              onClick={() => {
                setSelectedNodeId(node.id);
                setSelectedEdgeId(null);
              }}
              style={{
                background: isSelected ? 'rgba(15, 28, 55, 0.95)' : style.bg,
                border: isSelected ? '2px solid #00d4ff' : `1px solid ${style.border}`,
                borderRadius: 14,
                padding: 14,
                cursor: 'pointer',
                boxShadow: isSelected ? `0 0 20px ${style.glow}` : 'none',
                transition: 'all 0.2s',
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                gap: 8
              }}
            >
              {/* Header: Label + Status Tag */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ fontWeight: 800, fontSize: 13, color: '#f8fafc', lineHeight: 1.3 }}>
                  {node.label}
                </div>
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 800,
                    padding: '2px 6px',
                    borderRadius: 6,
                    whiteSpace: 'nowrap',
                    background: isActive ? 'rgba(34, 197, 94, 0.2)' : 'rgba(148, 163, 184, 0.15)',
                    color: isActive ? '#4ade80' : 'rgba(148, 163, 184, 0.8)',
                    border: `1px solid ${isActive ? 'rgba(34, 197, 94, 0.4)' : 'rgba(148, 163, 184, 0.2)'}`
                  }}
                >
                  {isActive ? '● ACTIVE' : '○ UNAVAILABLE'}
                </span>
              </div>

              {/* Physical Value Display at Selected Hour */}
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, margin: '4px 0' }}>
                {node.current_value !== null ? (
                  <>
                    <span style={{ fontSize: 20, fontWeight: 900, color: style.text, fontFamily: 'Space Grotesk, sans-serif' }}>
                      {node.current_value}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(200,225,245,0.6)' }}>
                      {node.unit}
                    </span>
                    {node.uncertainty_std !== null && (
                      <span style={{ fontSize: 10, color: 'rgba(200,225,245,0.5)', marginLeft: 'auto' }}>
                        ±{node.uncertainty_std} {node.unit} (1σ)
                      </span>
                    )}
                  </>
                ) : (
                  <span style={{ fontSize: 11, color: 'rgba(148, 163, 184, 0.7)', fontStyle: 'italic' }}>
                    Not available at this time state (latency: {node.cumulative_latency_hours}h)
                  </span>
                )}
              </div>

              {/* Metadata footer: Family + Latency */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10, color: 'rgba(200,225,245,0.5)', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 6 }}>
                <span style={{ color: style.text, fontWeight: 700 }}>{node.hazard_family}</span>
                <span>Latency: {node.cumulative_latency_hours}h</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Node Details Drawer */}
      {selectedNode && (
        <div style={{ background: 'linear-gradient(135deg, rgba(8,16,36,0.95), rgba(4,10,24,0.95))', border: '1px solid rgba(0,212,255,0.4)', borderRadius: 16, padding: 18, boxShadow: '0 8px 32px rgba(0,0,0,0.6)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#00d4ff', textTransform: 'uppercase', letterSpacing: 1.2 }}>Causal Node Specification</div>
              <div style={{ fontSize: 16, fontWeight: 900, color: '#ffffff', marginTop: 2 }}>{selectedNode.label}</div>
              <div style={{ fontSize: 11, color: 'rgba(148,163,184,0.8)', fontFamily: 'monospace', marginTop: 2 }}>ID: {selectedNode.id}</div>
            </div>
            <button
              onClick={() => setSelectedNodeId(null)}
              style={{ background: 'transparent', border: 'none', color: 'rgba(200,225,245,0.6)', cursor: 'pointer', fontSize: 18 }}
            >
              ✕
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 14 }}>
            <div style={{ background: 'rgba(255,255,255,0.03)', padding: 10, borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, color: 'rgba(148,163,184,0.7)', fontWeight: 700 }}>PHYSICAL UNIT</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#f8fafc', marginTop: 3 }}>{selectedNode.unit}</div>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.03)', padding: 10, borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, color: 'rgba(148,163,184,0.7)', fontWeight: 700 }}>OPERATING BOUNDS</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#f8fafc', marginTop: 3 }}>[{selectedNode.min_valid}, {selectedNode.max_valid}]</div>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.03)', padding: 10, borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, color: 'rgba(148,163,184,0.7)', fontWeight: 700 }}>TIME OF ONSET / LATENCY</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#f8fafc', marginTop: 3 }}>+{selectedNode.cumulative_latency_hours}h from trigger</div>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.03)', padding: 10, borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, color: 'rgba(148,163,184,0.7)', fontWeight: 700 }}>STATE AT t={selectedHour}h</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: selectedNode.status === 'ACTIVE' ? '#4ade80' : '#94a3b8', marginTop: 3 }}>
                {selectedNode.current_value !== null ? `${selectedNode.current_value} ${selectedNode.unit}` : 'Not available'}
              </div>
            </div>
          </div>

          <div style={{ fontSize: 12, color: 'rgba(220,235,250,0.85)', lineHeight: 1.5, marginBottom: 12 }}>
            <span style={{ fontWeight: 800, color: '#00d4ff' }}>Physical Law / Description: </span>
            {selectedNode.description}
          </div>

          {/* Upstream & Downstream Causality Links */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'rgba(200,225,245,0.7)' }}>
              Upstream Causal Drivers: {selectedNode.upstream_causes.length > 0 ? selectedNode.upstream_causes.join(', ') : 'Root Trigger Variable (No upstream drivers)'}
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'rgba(200,225,245,0.7)' }}>
              Downstream Consequences: {selectedNode.downstream_consequences.length > 0 ? selectedNode.downstream_consequences.join(', ') : 'Terminal Consequence Metric'}
            </div>
          </div>
        </div>
      )}

      {/* Causal Edges Inspection Table */}
      <div style={{ background: 'rgba(10, 18, 35, 0.7)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: 14 }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: '#00d4ff', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 1 }}>
          Audited Causal Edges ({filteredEdges.length} Active / Defined)
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', color: 'rgba(148,163,184,0.9)' }}>
                <th style={{ padding: '8px 6px' }}>EDGE ID</th>
                <th style={{ padding: '8px 6px' }}>SOURCE → TARGET</th>
                <th style={{ padding: '8px 6px' }}>LATENCY</th>
                <th style={{ padding: '8px 6px' }}>PEER-REVIEWED LITERATURE</th>
                <th style={{ padding: '8px 6px' }}>STATUS AT t={selectedHour}h</th>
              </tr>
            </thead>
            <tbody>
              {filteredEdges.map(edge => {
                const isSelected = selectedEdgeId === edge.edge_id;
                return (
                  <tr
                    key={edge.edge_id}
                    onClick={() => {
                      setSelectedEdgeId(edge.edge_id);
                      setSelectedNodeId(null);
                    }}
                    style={{
                      borderBottom: '1px solid rgba(255,255,255,0.04)',
                      background: isSelected ? 'rgba(0,212,255,0.12)' : 'transparent',
                      cursor: 'pointer',
                      transition: 'background 0.15s'
                    }}
                  >
                    <td style={{ padding: '8px 6px', fontFamily: 'monospace', color: '#00d4ff' }}>{edge.edge_id}</td>
                    <td style={{ padding: '8px 6px', fontWeight: 700, color: '#f8fafc' }}>{edge.source} → {edge.target}</td>
                    <td style={{ padding: '8px 6px', color: '#f59e0b' }}>+{edge.latency_hours}h</td>
                    <td style={{ padding: '8px 6px', color: 'rgba(200,225,245,0.7)', maxWidth: 280, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {edge.literature_citation}
                    </td>
                    <td style={{ padding: '8px 6px' }}>
                      <span
                        style={{
                          fontSize: 9,
                          fontWeight: 800,
                          padding: '2px 6px',
                          borderRadius: 6,
                          background: edge.is_active_at_time ? 'rgba(34, 197, 94, 0.2)' : 'rgba(148, 163, 184, 0.1)',
                          color: edge.is_active_at_time ? '#4ade80' : 'rgba(148, 163, 184, 0.7)',
                          border: `1px solid ${edge.is_active_at_time ? 'rgba(34, 197, 94, 0.4)' : 'rgba(148, 163, 184, 0.2)'}`
                        }}
                      >
                        {edge.is_active_at_time ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Edge Details Drawer */}
      {selectedEdge && (
        <div style={{ background: 'linear-gradient(135deg, rgba(14,24,48,0.95), rgba(6,14,32,0.95))', border: '1px solid rgba(245,158,11,0.5)', borderRadius: 16, padding: 18, boxShadow: '0 8px 32px rgba(0,0,0,0.6)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: 1.2 }}>Causal Edge Specification</div>
              <div style={{ fontSize: 15, fontWeight: 900, color: '#ffffff', marginTop: 2 }}>{selectedEdge.source} ➔ {selectedEdge.target}</div>
              <div style={{ fontSize: 11, color: 'rgba(148,163,184,0.8)', fontFamily: 'monospace' }}>Edge ID: {selectedEdge.edge_id}</div>
            </div>
            <button
              onClick={() => setSelectedEdgeId(null)}
              style={{ background: 'transparent', border: 'none', color: 'rgba(200,225,245,0.6)', cursor: 'pointer', fontSize: 18 }}
            >
              ✕
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ background: 'rgba(255,255,255,0.03)', padding: 12, borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, color: '#00d4ff', fontWeight: 800 }}>GOVERNING PHYSICAL LAW</div>
              <div style={{ fontSize: 12, color: '#f8fafc', fontFamily: 'monospace', marginTop: 4 }}>{selectedEdge.governing_law}</div>
            </div>

            <div style={{ background: 'rgba(255,255,255,0.03)', padding: 12, borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, color: '#f59e0b', fontWeight: 800 }}>PEER-REVIEWED LITERATURE CITATION</div>
              <div style={{ fontSize: 12, color: 'rgba(220,235,250,0.9)', marginTop: 4 }}>{selectedEdge.literature_citation}</div>
            </div>

            <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'rgba(200,225,245,0.7)' }}>
              <span>Forward Latency: <strong style={{ color: '#ffffff' }}>+{selectedEdge.latency_hours}h</strong></span>
              <span>Epistemic Uncertainty: <strong style={{ color: '#ffffff' }}>σ = {selectedEdge.uncertainty_std}</strong></span>
              <span>Classification: <strong style={{ color: '#ffffff' }}>{selectedEdge.edge_type}</strong></span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
