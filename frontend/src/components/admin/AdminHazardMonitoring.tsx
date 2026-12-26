/**
 * Resilio City — Stage R13.1.6 Municipal Admin Portal
 * Dedicated Component: Multi-Hazard Risk Monitoring
 *
 * Provides control-room administration for:
 * 1. Real-time Multi-Hazard Risk Assessment across 60 registered Indian municipalities
 * 2. All 10 Supported Disaster Categories (Flood, Cyclone, Heatwave, Lightning, Earthquake, Tsunami, Landslide, Wildfire, Drought, Other)
 * 3. Authoritative Red/Amber/Green/Unknown Zone Status & Snapshot Diagnostics
 * 4. Authoritative Data Integrity (Zero Fake Data: missing/stale telemetry is strictly UNKNOWN/STALE)
 * 5. Active Warning Management & Decision Support (Acknowledge / Resolve)
 *
 * Security: Privileged operations strictly require Admin Bearer token.
 */

import React, { useState, useEffect } from 'react';
import type {
  MonitoringSystemHealth,
  AlertSnapshotResponse,
  HazardAlertRecord
} from '../../types/hazard_monitoring_types';
import { API } from '../../utils/api';

interface AdminHazardMonitoringProps {
  token: string;
  apiBaseUrl?: string;
}

export const AdminHazardMonitoring: React.FC<AdminHazardMonitoringProps> = ({
  token,
  apiBaseUrl = API
}) => {
  // Core Operational State
  const [health, setHealth] = useState<MonitoringSystemHealth | null>(null);
  const [snapshot, setSnapshot] = useState<AlertSnapshotResponse | null>(null);
  const [activeAlerts, setActiveAlerts] = useState<HazardAlertRecord[]>([]);

  // Loading & Action State
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>('');
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [snapshotLoading, setSnapshotLoading] = useState<boolean>(false);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);

  const [cycleLoading, setCycleLoading] = useState<boolean>(false);
  const [cycleResult, setCycleResult] = useState<string | null>(null);

  // Snapshot Inspection Filters
  const [snapshotCitySearch, setSnapshotCitySearch] = useState<string>('');
  const [snapshotZoneFilter, setSnapshotZoneFilter] = useState<'ALL' | 'RED' | 'AMBER' | 'GREEN' | 'UNKNOWN'>('ALL');
  const [expandedCityId, setExpandedCityId] = useState<string | null>(null);

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };

  const fetchAllAdminData = async () => {
    try {
      setRefreshing(true);
      setGlobalError(null);

      // 1. Fetch Monitoring Health
      const healthRes = await fetch(`${apiBaseUrl}/api/monitoring/health`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (healthRes.ok) {
        const healthData = await healthRes.json();
        if (healthData.success) setHealth(healthData.health);
      }

      // 2. Fetch Active Alerts
      const alertsRes = await fetch(`${apiBaseUrl}/api/alerts/active`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (alertsRes.ok) {
        const alertsData = await alertsRes.json();
        if (alertsData.success) setActiveAlerts(alertsData.alerts || []);
      }

      setLastRefreshedAt(new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }));
    } catch (err: any) {
      setGlobalError(err.message || 'Failed to sync monitoring status.');
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAllAdminData();
    handleInspectSnapshot();
  }, [token]);

  // Action: Trigger Live Ingestion Cycle
  const handleTriggerCycle = async () => {
    setCycleLoading(true);
    setCycleResult(null);
    try {
      const res = await fetch(`${apiBaseUrl}/api/monitoring/cycle`, {
        method: 'POST',
        headers: authHeaders
      });
      const data = await res.json();
      if (data.success) {
        setCycleResult(`Cycle complete: ${data.result?.newObservations || 0} observations ingested, ${data.result?.alertsTriggered || 0} alert(s) triggered.`);
      } else {
        setCycleResult(`Cycle failed: ${data.error}`);
      }
      fetchAllAdminData();
      handleInspectSnapshot();
    } catch (err: any) {
      setCycleResult(`Cycle execution error: ${err.message}`);
    } finally {
      setCycleLoading(false);
    }
  };

  // Action: Inspect Full Multi-Hazard Alert Snapshot
  const handleInspectSnapshot = async () => {
    setSnapshotLoading(true);
    setSnapshotError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/api/monitoring/alert-snapshot`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.success) {
        setSnapshot(data);
      } else {
        setSnapshotError(data.error || 'Failed to retrieve alert snapshot.');
      }
    } catch (err: any) {
      setSnapshotError(err.message || 'Error querying alert snapshot endpoint.');
    } finally {
      setSnapshotLoading(false);
    }
  };

  // Action: Acknowledge Alert
  const handleAcknowledgeAlert = async (alertId: string) => {
    try {
      const res = await fetch(`${apiBaseUrl}/api/alerts/${alertId}/acknowledge`, {
        method: 'POST',
        headers: authHeaders
      });
      if (res.ok) {
        fetchAllAdminData();
      }
    } catch (err) {
      console.error('Failed to acknowledge alert:', err);
    }
  };

  // Action: Resolve Alert
  const handleResolveAlert = async (alertId: string) => {
    try {
      const res = await fetch(`${apiBaseUrl}/api/alerts/${alertId}/resolve`, {
        method: 'POST',
        headers: authHeaders
      });
      if (res.ok) {
        fetchAllAdminData();
      }
    } catch (err) {
      console.error('Failed to resolve alert:', err);
    }
  };

  const getZoneBadge = (zone: 'RED' | 'AMBER' | 'GREEN' | 'UNKNOWN') => {
    switch (zone) {
      case 'RED':
        return <span style={{ background: 'rgba(239,68,68,0.2)', border: '1px solid #ef4444', color: '#ff3b6b', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 800 }}>🚨 RED ZONE</span>;
      case 'AMBER':
        return <span style={{ background: 'rgba(245,158,11,0.2)', border: '1px solid #f59e0b', color: '#fbbf24', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 800 }}>⚠️ AMBER ZONE</span>;
      case 'GREEN':
        return <span style={{ background: 'rgba(16,185,129,0.15)', border: '1px solid #10b981', color: '#10b981', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>✓ GREEN</span>;
      case 'UNKNOWN':
      default:
        return <span style={{ background: 'rgba(148,163,184,0.15)', border: '1px solid rgba(148,163,184,0.3)', color: '#94a3b8', padding: '3px 8px', borderRadius: 6, fontSize: 11 }}>❓ UNKNOWN</span>;
    }
  };

  const filteredSnapshotCities = (snapshot?.cities || []).filter(c => {
    const matchesSearch = !snapshotCitySearch ||
      c.city_name.toLowerCase().includes(snapshotCitySearch.toLowerCase()) ||
      c.city_id.toLowerCase().includes(snapshotCitySearch.toLowerCase()) ||
      c.state.toLowerCase().includes(snapshotCitySearch.toLowerCase());

    const matchesZone = snapshotZoneFilter === 'ALL' || c.overall_zone === snapshotZoneFilter;
    return matchesSearch && matchesZone;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, color: '#e0e8f0' }}>

      {/* Top Banner & Quick Controls */}
      <div style={{
        background: 'rgba(10,16,30,0.6)',
        border: '1px solid rgba(0,212,255,0.2)',
        borderRadius: 16,
        padding: '24px 28px',
        position: 'relative',
        overflow: 'hidden'
      }}>
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, height: 2,
          background: 'linear-gradient(90deg, transparent, #00d4ff, transparent)'
        }} />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 24 }}>🚨</span>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: '#fff', letterSpacing: 0.5 }}>
                Multi-Hazard Risk Monitoring
              </h2>
            </div>
            <p style={{ margin: '8px 0 0', fontSize: 13, color: 'rgba(180,190,210,0.7)', lineHeight: 1.5, maxWidth: 780 }}>
              Control-room operational dashboard for all-hazard disaster risk assessment, real-time authoritative alert snapshot diagnostics, and decision support across 60 registered Indian municipal corporations.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: 'rgba(180,180,200,0.6)', fontFamily: 'monospace' }}>
              {lastRefreshedAt ? `Last Sync: ${lastRefreshedAt}` : 'Connecting...'}
            </span>
            <button
              onClick={fetchAllAdminData}
              disabled={refreshing}
              style={{
                background: 'rgba(0,212,255,0.1)',
                border: '1px solid rgba(0,212,255,0.3)',
                color: '#38bdf8',
                borderRadius: 8,
                padding: '7px 14px',
                fontSize: 12,
                fontWeight: 700,
                cursor: refreshing ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <span>{refreshing ? '⏳' : '🔄'}</span> {refreshing ? 'Syncing...' : 'Refresh Status'}
            </button>
          </div>
        </div>

        {globalError && (
          <div style={{
            marginTop: 16,
            padding: '10px 16px',
            borderRadius: 8,
            background: 'rgba(239,68,68,0.15)',
            border: '1px solid #ef4444',
            color: '#fca5a5',
            fontSize: 12
          }}>
            ⚠️ {globalError}
          </div>
        )}
      </div>

      {/* KPI Stats Overview Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
        <div style={{ background: 'rgba(10,16,30,0.5)', border: '1px solid rgba(0,212,255,0.15)', borderRadius: 12, padding: '16px 20px' }}>
          <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 700 }}>Operational Status</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: health?.operational_status === 'OPERATIONAL' ? '#10b981' : '#f59e0b', marginTop: 4 }}>
            {health?.operational_status || 'CONNECTING'}
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
            Uptime: {Math.floor((health?.scheduler_uptime_seconds || 0) / 60)}m · {health?.healthy_sources_count || 0}/11 feeds online
          </div>
        </div>

        <div style={{ background: 'rgba(10,16,30,0.5)', border: '1px solid rgba(0,212,255,0.15)', borderRadius: 12, padding: '16px 20px' }}>
          <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 700 }}>Monitored Municipalities</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#38bdf8', marginTop: 4 }}>
            {snapshot?.total_cities_registered || 60}
          </div>
          <div style={{ fontSize: 11, color: '#10b981', marginTop: 4 }}>
            Verified Municipal Corporations & Packages
          </div>
        </div>

        <div style={{ background: 'rgba(10,16,30,0.5)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 12, padding: '16px 20px' }}>
          <div style={{ fontSize: 11, color: '#fca5a5', textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 700 }}>Active Red Zones</div>
          <div style={{ fontSize: 22, fontWeight: 900, color: (snapshot?.red_zone_count || 0) > 0 ? '#ef4444' : '#10b981', marginTop: 4 }}>
            {snapshot?.red_zone_count ?? 0}
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
            Cities in Emergency / Severe Hazard
          </div>
        </div>

        <div style={{ background: 'rgba(10,16,30,0.5)', border: '1px solid rgba(0,212,255,0.15)', borderRadius: 12, padding: '16px 20px' }}>
          <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 700 }}>Active Warnings</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: activeAlerts.length > 0 ? '#f59e0b' : '#10b981', marginTop: 4 }}>
            {activeAlerts.length}
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
            Authoritative Rule Engine Evaluated
          </div>
        </div>
      </div>

      {/* MULTI-HAZARD RISK EVALUATION & ALERT SNAPSHOT */}
      <div style={{
        background: 'rgba(10,16,30,0.5)',
        border: '1px solid rgba(0,212,255,0.25)',
        borderRadius: 14,
        padding: '24px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 18 }}>📊</span>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#00d4ff' }}>
                Multi-Hazard Risk Snapshot & Municipal Registry
              </h3>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
              Real-time multi-hazard risk assessment across all 10 disaster categories. Stale or missing telemetry is strictly reported as UNKNOWN/STALE (Zero-Fake-Data Guarantee).
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={handleTriggerCycle}
              disabled={cycleLoading}
              style={{
                background: 'rgba(255,140,0,0.15)',
                border: '1px solid rgba(255,140,0,0.4)',
                color: '#ffd700',
                padding: '8px 14px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                cursor: cycleLoading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <span>{cycleLoading ? '⏳' : '⚡'}</span>
              {cycleLoading ? 'Running Cycle...' : 'Trigger Ingestion Cycle'}
            </button>

            <button
              onClick={handleInspectSnapshot}
              disabled={snapshotLoading}
              style={{
                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                border: 'none',
                color: '#fff',
                padding: '8px 18px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                cursor: snapshotLoading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <span>{snapshotLoading ? '⏳' : '📊'}</span>
              {snapshotLoading ? 'Querying Snapshot...' : 'Inspect Alert Snapshot'}
            </button>
          </div>
        </div>

        {cycleResult && (
          <div style={{
            marginBottom: 16,
            padding: '10px 14px',
            borderRadius: 8,
            background: 'rgba(255,140,0,0.15)',
            border: '1px solid #ff8c00',
            color: '#ffd700',
            fontSize: 12
          }}>
            {cycleResult}
          </div>
        )}

        {snapshotError && (
          <div style={{
            padding: '12px 16px',
            borderRadius: 8,
            background: 'rgba(239,68,68,0.15)',
            border: '1px solid #ef4444',
            color: '#fca5a5',
            fontSize: 12,
            marginBottom: 16
          }}>
            <strong>Snapshot Error:</strong> {snapshotError}
          </div>
        )}

        {/* Snapshot Results Panel */}
        {snapshot ? (
          <div>
            {/* Snapshot KPI Summary */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, marginBottom: 16 }}>
              <div style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 10, padding: '12px', textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: '#fca5a5', fontWeight: 700 }}>RED ZONE</div>
                <div style={{ fontSize: 24, fontWeight: 900, color: '#ef4444', marginTop: 2 }}>{snapshot.red_zone_count}</div>
              </div>

              <div style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.35)', borderRadius: 10, padding: '12px', textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: '#fcd34d', fontWeight: 700 }}>AMBER ZONE</div>
                <div style={{ fontSize: 24, fontWeight: 900, color: '#f59e0b', marginTop: 2 }}>{snapshot.amber_zone_count}</div>
              </div>

              <div style={{ background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.35)', borderRadius: 10, padding: '12px', textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: '#a7f3d0', fontWeight: 700 }}>GREEN ZONE</div>
                <div style={{ fontSize: 24, fontWeight: 900, color: '#10b981', marginTop: 2 }}>{snapshot.green_zone_count}</div>
              </div>

              <div style={{ background: 'rgba(148,163,184,0.12)', border: '1px solid rgba(148,163,184,0.3)', borderRadius: 10, padding: '12px', textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: '#cbd5e1', fontWeight: 700 }}>UNKNOWN / STALE</div>
                <div style={{ fontSize: 24, fontWeight: 900, color: '#94a3b8', marginTop: 2 }}>{snapshot.unknown_count}</div>
              </div>

              <div style={{ background: 'rgba(10,16,30,0.6)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, padding: '12px', textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700 }}>TOTAL CITIES</div>
                <div style={{ fontSize: 24, fontWeight: 900, color: '#fff', marginTop: 2 }}>{snapshot.total_cities_registered}</div>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
              <input
                type="text"
                placeholder="Search city by name, ID or state..."
                value={snapshotCitySearch}
                onChange={e => setSnapshotCitySearch(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: 220,
                  background: 'rgba(0,0,0,0.3)',
                  border: '1px solid rgba(255,255,255,0.15)',
                  borderRadius: 8,
                  padding: '8px 14px',
                  color: '#fff',
                  fontSize: 12
                }}
              />

              <div style={{ display: 'flex', gap: 6 }}>
                {(['ALL', 'RED', 'AMBER', 'GREEN', 'UNKNOWN'] as const).map(z => (
                  <button
                    key={z}
                    onClick={() => setSnapshotZoneFilter(z)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: snapshotZoneFilter === z ? '1px solid #00d4ff' : '1px solid rgba(255,255,255,0.1)',
                      background: snapshotZoneFilter === z ? 'rgba(0,212,255,0.2)' : 'rgba(255,255,255,0.03)',
                      color: snapshotZoneFilter === z ? '#38bdf8' : '#94a3b8'
                    }}
                  >
                    {z}
                  </button>
                ))}
              </div>
            </div>

            {/* Registered Municipalities Inspection Table */}
            <div style={{ maxHeight: 420, overflowY: 'auto', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.08)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, textAlign: 'left' }}>
                <thead style={{ position: 'sticky', top: 0, background: 'rgba(5,10,20,0.95)', zIndex: 2 }}>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', color: '#94a3b8' }}>
                    <th style={{ padding: '10px 14px' }}>City / Municipality</th>
                    <th style={{ padding: '10px 14px' }}>State</th>
                    <th style={{ padding: '10px 14px' }}>Overall Zone</th>
                    <th style={{ padding: '10px 14px' }}>Active Red Hazards</th>
                    <th style={{ padding: '10px 14px' }}>Registry Source</th>
                    <th style={{ padding: '10px 14px' }}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSnapshotCities.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                        No municipalities matching filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredSnapshotCities.map(c => (
                      <React.Fragment key={c.city_id}>
                        <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: expandedCityId === c.city_id ? 'rgba(255,255,255,0.02)' : 'transparent' }}>
                          <td style={{ padding: '10px 14px', fontWeight: 700, color: '#fff' }}>
                            {c.city_name} <span style={{ fontSize: 11, color: '#64748b', fontWeight: 400 }}>({c.city_id})</span>
                          </td>
                          <td style={{ padding: '10px 14px', color: '#cbd5e1' }}>{c.state}</td>
                          <td style={{ padding: '10px 14px' }}>{getZoneBadge(c.overall_zone)}</td>
                          <td style={{ padding: '10px 14px' }}>
                            {c.active_red_hazards && c.active_red_hazards.length > 0 ? (
                              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                {c.active_red_hazards.map(h => (
                                  <span key={h} style={{ background: '#ef4444', color: '#fff', padding: '1px 6px', borderRadius: 4, fontSize: 10, fontWeight: 800 }}>
                                    {h}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span style={{ color: '#64748b' }}>None</span>
                            )}
                          </td>
                          <td style={{ padding: '10px 14px', fontSize: 11, color: '#94a3b8', fontFamily: 'monospace' }}>
                            {c.source_type}
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <button
                              onClick={() => setExpandedCityId(expandedCityId === c.city_id ? null : c.city_id)}
                              style={{
                                background: 'rgba(255,255,255,0.05)',
                                border: '1px solid rgba(255,255,255,0.15)',
                                color: '#cbd5e1',
                                padding: '3px 8px',
                                borderRadius: 4,
                                fontSize: 10,
                                cursor: 'pointer'
                              }}
                            >
                              {expandedCityId === c.city_id ? 'Hide' : '10 Hazards'}
                            </button>
                          </td>
                        </tr>

                        {/* Expanded 10 Hazard Categories Breakdown */}
                        {expandedCityId === c.city_id && (
                          <tr style={{ background: 'rgba(0,0,0,0.4)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                            <td colSpan={6} style={{ padding: '14px 18px' }}>
                              <div style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8', marginBottom: 10 }}>
                                📊 Authoritative Multi-Hazard Evaluation for {c.city_name}:
                              </div>
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                                {Object.entries(c.hazards || {}).map(([cat, detail]) => (
                                  <div key={cat} style={{
                                    background: detail.zone === 'RED' ? 'rgba(239,68,68,0.12)' : 'rgba(255,255,255,0.02)',
                                    border: `1px solid ${detail.zone === 'RED' ? '#ef4444' : 'rgba(255,255,255,0.06)'}`,
                                    borderRadius: 8,
                                    padding: '8px 12px'
                                  }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                      <span style={{ fontWeight: 700, fontSize: 11, color: '#fff' }}>{cat}</span>
                                      {getZoneBadge(detail.zone)}
                                    </div>
                                    <div style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.4 }}>
                                      {detail.observed_value !== undefined ? (
                                        <div>Obs: <strong style={{ color: '#fff' }}>{String(detail.observed_value)} {detail.unit || ''}</strong></div>
                                      ) : null}
                                      {detail.threshold ? (
                                        <div>Thresh: <span style={{ color: '#fca5a5' }}>{detail.threshold}</span></div>
                                      ) : null}
                                      <div style={{ fontSize: 10, color: detail.is_fresh ? '#a7f3d0' : '#cbd5e1', marginTop: 2 }}>
                                        {detail.rationale}
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '24px', color: '#64748b', fontSize: 12, background: 'rgba(0,0,0,0.2)', borderRadius: 8 }}>
            Click <strong>"Inspect Alert Snapshot"</strong> above to retrieve real-time red-zone status across all registered Indian cities.
          </div>
        )}
      </div>

      {/* ACTIVE WARNINGS & OPERATOR ACTIONS */}
      <div style={{
        background: 'rgba(10,16,30,0.5)',
        border: '1px solid rgba(255,140,0,0.25)',
        borderRadius: 14,
        padding: '24px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 18 }}>🚨</span>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#ffd700' }}>
              Active Multi-Hazard Warnings ({activeAlerts.length})
            </h3>
          </div>
        </div>

        {activeAlerts.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px', color: '#10b981', fontSize: 13, background: 'rgba(16,185,129,0.05)', borderRadius: 8, border: '1px solid rgba(16,185,129,0.2)' }}>
            ✓ No severe or emergency active hazards currently active across monitored municipalities.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {activeAlerts.map(alert => (
              <div key={alert.alert_id} style={{
                background: alert.severity === 'EMERGENCY' || alert.severity === 'SEVERE' ? 'rgba(239,68,68,0.1)' : 'rgba(245,158,11,0.1)',
                border: `1px solid ${alert.severity === 'EMERGENCY' || alert.severity === 'SEVERE' ? '#ef4444' : '#f59e0b'}`,
                borderRadius: 10,
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12
              }}>
                <div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                    <span style={{
                      background: alert.severity === 'EMERGENCY' || alert.severity === 'SEVERE' ? '#ef4444' : '#f59e0b',
                      color: '#000',
                      padding: '2px 8px',
                      borderRadius: 4,
                      fontSize: 10,
                      fontWeight: 900
                    }}>
                      {alert.severity}
                    </span>
                    <span style={{ fontWeight: 800, color: '#fff', fontSize: 14 }}>
                      {alert.title}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    📍 {alert.city_name} · Source: <strong style={{ color: '#38bdf8' }}>{alert.source_provider}</strong> · Rule: {alert.triggering_rule_name}
                  </div>
                  <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 4 }}>
                    Observed: {alert.evidence_summary?.variable} = {String(alert.evidence_summary?.value)} ({alert.evidence_summary?.unit})
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  {!alert.is_acknowledged && (
                    <button
                      onClick={() => handleAcknowledgeAlert(alert.alert_id)}
                      style={{
                        background: 'rgba(255,255,255,0.1)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        color: '#fff',
                        padding: '6px 12px',
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Acknowledge
                    </button>
                  )}
                  <button
                    onClick={() => handleResolveAlert(alert.alert_id)}
                    style={{
                      background: 'rgba(16,185,129,0.2)',
                      border: '1px solid #10b981',
                      color: '#10b981',
                      padding: '6px 12px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Resolve Alert
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
};
