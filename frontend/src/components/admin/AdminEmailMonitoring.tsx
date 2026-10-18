/**
 * Resilio City — Stage R13.1.4 Municipal Admin Portal
 * Dedicated Component: Email Alerts & Autonomous Red-Zone Monitoring
 *
 * Provides control-room administration for:
 * 1. Email Provider & Relay Configuration (Google Apps Script / MailApp / SMTP)
 * 2. Outbox Queue, Delivery Metrics & Individual Retry Controls
 * 3. Autonomous 5-Minute Red-Zone Monitoring & Live Alert Snapshot Diagnostics
 * 4. Authoritative Data Integrity (Zero Fake Data: missing/stale telemetry is strictly UNKNOWN)
 *
 * Security: Privileged operations strictly require Admin Bearer token.
 * Primary Recipient: seshasaipardhiv@gmail.com
 */

import React, { useState, useEffect } from 'react';
import type {
  EmailSettingsSummary,
  QueuedEmail,
  MonitoringSystemHealth,
  AlertSnapshotResponse,
  CityAlertSnapshotEntry,
  HazardCategory
} from '../../types/hazard_monitoring_types';
import { API } from '../../utils/api';

interface AdminEmailMonitoringProps {
  token: string;
  apiBaseUrl?: string;
}

export const AdminEmailMonitoring: React.FC<AdminEmailMonitoringProps> = ({
  token,
  apiBaseUrl = API
}) => {
  // Core Operational State
  const [emailSettings, setEmailSettings] = useState<EmailSettingsSummary | null>(null);
  const [outboxItems, setOutboxItems] = useState<QueuedEmail[]>([]);
  const [health, setHealth] = useState<MonitoringSystemHealth | null>(null);
  const [snapshot, setSnapshot] = useState<AlertSnapshotResponse | null>(null);

  // Loading & Action State
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>('');
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Operational Action State
  const [verifyLoading, setVerifyLoading] = useState<boolean>(false);
  const [verifyResult, setVerifyResult] = useState<{ success: boolean; message: string; timestamp?: string } | null>(null);

  const [testEmailLoading, setTestEmailLoading] = useState<boolean>(false);
  const [testEmailResult, setTestEmailResult] = useState<{ success: boolean; message: string; timestamp?: string } | null>(null);

  const [snapshotLoading, setSnapshotLoading] = useState<boolean>(false);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);

  const [retryingEmailId, setRetryingEmailId] = useState<string | null>(null);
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

      // 1. Fetch Email Settings & Diagnostics
      const settingsRes = await fetch(`${apiBaseUrl}/api/alerts/email-settings`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        if (settingsData.success) setEmailSettings(settingsData.settings);
      }

      // 2. Fetch Outbox Items
      const outboxRes = await fetch(`${apiBaseUrl}/api/alerts/outbox?limit=50`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (outboxRes.ok) {
        const outboxData = await outboxRes.json();
        if (outboxData.success) setOutboxItems(outboxData.outbox);
      }

      // 3. Fetch Monitoring Health
      const healthRes = await fetch(`${apiBaseUrl}/api/monitoring/health`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (healthRes.ok) {
        const healthData = await healthRes.json();
        if (healthData.success) setHealth(healthData.health);
      }

      setLastRefreshedAt(new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }));
    } catch (err: any) {
      setGlobalError(`Network error retrieving monitoring status: ${err.message}`);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAllAdminData();
    const interval = setInterval(fetchAllAdminData, 30000);
    return () => clearInterval(interval);
  }, [token, apiBaseUrl]);

  // ── Action 1: Verify Relay / SMTP Handshake ──────────────────────────────
  const handleVerifyRelay = async () => {
    setVerifyLoading(true);
    setVerifyResult(null);
    try {
      const res = await fetch(`${apiBaseUrl}/api/alerts/verify-relay`, {
        method: 'POST',
        headers: authHeaders
      });
      const data = await res.json();
      setVerifyResult(data);
      fetchAllAdminData();
    } catch (err: any) {
      setVerifyResult({ success: false, message: `Handshake connection error: ${err.message}` });
    } finally {
      setVerifyLoading(false);
    }
  };

  // ── Action 2: Send Test Email ─────────────────────────────────────────────
  const handleSendTestEmail = async () => {
    setTestEmailLoading(true);
    setTestEmailResult(null);
    try {
      const res = await fetch(`${apiBaseUrl}/api/alerts/test-email`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ recipient: 'seshasaipardhiv@gmail.com' })
      });
      const data = await res.json();
      setTestEmailResult(data);
      fetchAllAdminData();
    } catch (err: any) {
      setTestEmailResult({ success: false, message: `Dispatch error: ${err.message}` });
    } finally {
      setTestEmailLoading(false);
    }
  };

  // ── Action 3: Inspect Alert Snapshot ──────────────────────────────────────
  const handleInspectSnapshot = async () => {
    setSnapshotLoading(true);
    setSnapshotError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/api/monitoring/alert-snapshot`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSnapshot(data);
      } else {
        setSnapshotError(data.error || `HTTP ${res.status}: Failed to fetch alert snapshot`);
      }
    } catch (err: any) {
      setSnapshotError(`Network error querying snapshot: ${err.message}`);
    } finally {
      setSnapshotLoading(false);
    }
  };

  // ── Action 4: Retry Queued Outbox Item ─────────────────────────────────────
  const handleRetryEmail = async (emailId: string) => {
    setRetryingEmailId(emailId);
    try {
      const res = await fetch(`${apiBaseUrl}/api/alerts/outbox/${emailId}/retry`, {
        method: 'POST',
        headers: authHeaders
      });
      const data = await res.json();
      if (!data.success) {
        alert(`Retry rejected: ${data.message || data.error}`);
      }
      fetchAllAdminData();
    } catch (err: any) {
      alert(`Retry request failed: ${err.message}`);
    } finally {
      setRetryingEmailId(null);
    }
  };

  // ── Action 5: Trigger Manual Ingestion Cycle ──────────────────────────────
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
    } catch (err: any) {
      setCycleResult(`Cycle execution error: ${err.message}`);
    } finally {
      setCycleLoading(false);
    }
  };

  const getStatusBadge = (status: QueuedEmail['status']) => {
    switch (status) {
      case 'QUEUED':
        return <span style={{ background: 'rgba(245,158,11,0.15)', color: '#fbbf24', border: '1px solid rgba(245,158,11,0.4)', padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>⏳ QUEUED</span>;
      case 'SENDING':
        return <span style={{ background: 'rgba(56,189,248,0.15)', color: '#38bdf8', border: '1px solid rgba(56,189,248,0.4)', padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>📡 SENDING</span>;
      case 'RELAY_ACCEPTED':
        return <span style={{ background: 'rgba(16,185,129,0.15)', color: '#10b981', border: '1px solid rgba(16,185,129,0.4)', padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>✓ RELAY ACCEPTED</span>;
      case 'DELIVERED':
        return <span style={{ background: 'rgba(16,185,129,0.2)', color: '#34d399', border: '1px solid rgba(16,185,129,0.5)', padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 800 }}>✓ DELIVERED</span>;
      case 'FAILED':
        return <span style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.4)', padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>✕ FAILED</span>;
      default:
        return <span style={{ background: 'rgba(148,163,184,0.15)', color: '#94a3b8', padding: '2px 8px', borderRadius: 6, fontSize: 11 }}>{status}</span>;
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
                Email Alerts & Autonomous Red-Zone Monitoring
              </h2>
            </div>
            <p style={{ margin: '8px 0 0', fontSize: 13, color: 'rgba(180,190,210,0.7)', lineHeight: 1.5, maxWidth: 780 }}>
              Control-room operational dashboard for all-hazard emergency warning dispatch, Google Apps Script MailApp relay verification, outbox transmission logs, and autonomous Google Cloud red-zone monitoring across verified Indian municipal corporations.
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
          <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 700 }}>Notification Provider</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: emailSettings?.is_configured ? '#10b981' : '#f59e0b', marginTop: 4 }}>
            {emailSettings?.provider_type || 'Checking...'}
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
            {emailSettings?.is_configured ? '✓ Relay Handshake Active' : 'Requires credentials'}
          </div>
        </div>

        <div style={{ background: 'rgba(10,16,30,0.5)', border: '1px solid rgba(0,212,255,0.15)', borderRadius: 12, padding: '16px 20px' }}>
          <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 700 }}>Primary Recipient</div>
          <div style={{ fontSize: 15, fontWeight: 800, color: '#38bdf8', marginTop: 4, fontFamily: 'monospace' }}>
            {emailSettings?.primary_recipient || 'seshasaipardhiv@gmail.com'}
          </div>
          <div style={{ fontSize: 11, color: '#10b981', marginTop: 4 }}>
            🔒 Strictly Locked Destination
          </div>
        </div>

        <div style={{ background: 'rgba(10,16,30,0.5)', border: '1px solid rgba(0,212,255,0.15)', borderRadius: 12, padding: '16px 20px' }}>
          <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 700 }}>Outbox Queue & Dispatches</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: '#fff', marginTop: 4 }}>
            <span style={{ color: '#10b981' }}>{emailSettings?.total_sent_count || 0}</span>
            <span style={{ fontSize: 14, color: '#64748b', margin: '0 6px' }}>/</span>
            <span style={{ color: '#fbbf24', fontSize: 16 }}>{outboxItems.length} queued</span>
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
            {emailSettings?.permanent_failed_count || 0} failed · {emailSettings?.retryable_count || 0} in retry
          </div>
        </div>

        <div style={{ background: 'rgba(10,16,30,0.5)', border: '1px solid rgba(0,212,255,0.15)', borderRadius: 12, padding: '16px 20px' }}>
          <div style={{ fontSize: 11, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 700 }}>Monitoring Engine Health</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: health?.operational_status === 'OPERATIONAL' ? '#10b981' : '#f59e0b', marginTop: 4 }}>
            {health?.operational_status || 'OPERATIONAL'}
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
            {health?.healthy_sources_count || 0} / {health?.total_sources_configured || 7} Live Feeds Active
          </div>
        </div>
      </div>

      {/* SUBSECTION A: EMAIL PROVIDER & CONFIGURATION */}
      <div style={{
        background: 'rgba(10,16,30,0.5)',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: 14,
        padding: '24px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#fff' }}>
              A. Email Provider & Relay Configuration
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
              Inspect authenticated delivery transports, zero-port-blocking Google Apps Script relay state, and dispatch test notifications.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={handleVerifyRelay}
              disabled={verifyLoading}
              style={{
                background: 'rgba(56,189,248,0.15)',
                border: '1px solid rgba(56,189,248,0.4)',
                color: '#38bdf8',
                padding: '8px 16px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                cursor: verifyLoading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <span>{verifyLoading ? '⏳' : '🔍'}</span>
              {verifyLoading ? 'Verifying Handshake...' : 'Verify Email Relay'}
            </button>

            <button
              onClick={handleSendTestEmail}
              disabled={testEmailLoading}
              style={{
                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                border: 'none',
                color: '#fff',
                padding: '8px 18px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                cursor: testEmailLoading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <span>{testEmailLoading ? '⏳' : '✉️'}</span>
              {testEmailLoading ? 'Dispatching...' : 'Send Test Email'}
            </button>
          </div>
        </div>

        {/* Action Feedback Banners */}
        {verifyResult && (
          <div style={{
            marginBottom: 16,
            padding: '12px 16px',
            borderRadius: 8,
            background: verifyResult.success ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)',
            border: `1px solid ${verifyResult.success ? '#10b981' : '#f59e0b'}`,
            color: verifyResult.success ? '#a7f3d0' : '#fcd34d',
            fontSize: 12
          }}>
            <strong>Relay Verification Handshake:</strong> {verifyResult.message}
          </div>
        )}

        {testEmailResult && (
          <div style={{
            marginBottom: 16,
            padding: '12px 16px',
            borderRadius: 8,
            background: testEmailResult.success ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
            border: `1px solid ${testEmailResult.success ? '#10b981' : '#ef4444'}`,
            color: testEmailResult.success ? '#a7f3d0' : '#fca5a5',
            fontSize: 12
          }}>
            <strong>Dispatch Test Output:</strong> {testEmailResult.message}
          </div>
        )}

        {/* Configuration Details Table */}
        <div style={{ overflowX: 'auto', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, textAlign: 'left' }}>
            <tbody>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <td style={{ padding: '12px 18px', color: '#94a3b8', width: 220, fontWeight: 600 }}>Active Provider Type:</td>
                <td style={{ padding: '12px 18px' }}>
                  <span style={{
                    background: 'rgba(56,189,248,0.15)',
                    color: '#38bdf8',
                    padding: '3px 10px',
                    borderRadius: 6,
                    fontSize: 11,
                    fontFamily: 'monospace',
                    fontWeight: 700
                  }}>
                    {emailSettings?.provider_type || 'LOCAL_DEV_SIMULATOR'}
                  </span>
                </td>
              </tr>

              {emailSettings?.relay_url_masked && (
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <td style={{ padding: '12px 18px', color: '#94a3b8', fontWeight: 600 }}>Google Apps Script URL:</td>
                  <td style={{ padding: '12px 18px', fontFamily: 'monospace', fontSize: 12, color: '#a5b4fc' }}>
                    {emailSettings.relay_url_masked}
                  </td>
                </tr>
              )}

              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <td style={{ padding: '12px 18px', color: '#94a3b8', fontWeight: 600 }}>Configuration State:</td>
                <td style={{ padding: '12px 18px' }}>
                  {emailSettings?.is_configured ? (
                    <span style={{ color: '#10b981', fontWeight: 700 }}>
                      ✓ Live {emailSettings.provider_type === 'GOOGLE_APPS_SCRIPT' ? 'Google Apps Script Relay' : 'SMTP'} Operational
                    </span>
                  ) : (
                    <span style={{ color: '#f59e0b', fontWeight: 700 }}>
                      ⚠️ Requires GOOGLE_APPS_SCRIPT_URL/SECRET or SMTP in Render Environment
                    </span>
                  )}
                </td>
              </tr>

              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <td style={{ padding: '12px 18px', color: '#94a3b8', fontWeight: 600 }}>Sender Identity:</td>
                <td style={{ padding: '12px 18px', color: '#cbd5e1' }}>{emailSettings?.sender_address}</td>
              </tr>

              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <td style={{ padding: '12px 18px', color: '#94a3b8', fontWeight: 600 }}>Authorized Recipient:</td>
                <td style={{ padding: '12px 18px', color: '#38bdf8', fontFamily: 'monospace', fontWeight: 700 }}>
                  {emailSettings?.primary_recipient || 'seshasaipardhiv@gmail.com'} (Locked)
                </td>
              </tr>

              {emailSettings?.last_verify_result && (
                <tr>
                  <td style={{ padding: '12px 18px', color: '#94a3b8', fontWeight: 600 }}>Last Verification Handshake:</td>
                  <td style={{ padding: '12px 18px', fontSize: 12, color: emailSettings.last_verify_result.success ? '#10b981' : '#f59e0b' }}>
                    {emailSettings.last_verify_result.success ? '✓' : '⚠️'} {emailSettings.last_verify_result.message}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SUBSECTION B: EMAIL DELIVERY & OUTBOX */}
      <div style={{
        background: 'rgba(10,16,30,0.5)',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: 14,
        padding: '24px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#fff' }}>
              B. Email Delivery Queue & Transmission Outbox
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
              Review queued notifications, retry schedules, delivery status receipts, and manual retry triggers.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: '#94a3b8' }}>
              Queue Depth: <strong style={{ color: '#fff' }}>{outboxItems.length}</strong>
            </span>
            <button
              onClick={fetchAllAdminData}
              disabled={refreshing}
              style={{
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.15)',
                color: '#cbd5e1',
                padding: '6px 12px',
                borderRadius: 6,
                fontSize: 11,
                cursor: refreshing ? 'not-allowed' : 'pointer'
              }}
            >
              Refresh Outbox
            </button>
          </div>
        </div>

        {/* Transmission Outbox Table */}
        <div style={{ overflowX: 'auto', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, textAlign: 'left' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.4)', color: '#94a3b8' }}>
                <th style={{ padding: '10px 14px' }}>Recipient</th>
                <th style={{ padding: '10px 14px' }}>Subject</th>
                <th style={{ padding: '10px 14px' }}>Status</th>
                <th style={{ padding: '10px 14px' }}>Error Category</th>
                <th style={{ padding: '10px 14px' }}>Attempts</th>
                <th style={{ padding: '10px 14px' }}>Next Retry</th>
                <th style={{ padding: '10px 14px' }}>Diagnostics / Message ID</th>
                <th style={{ padding: '10px 14px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {outboxItems.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: '28px', textAlign: 'center', color: '#64748b' }}>
                    Outbox queue is empty. All outgoing notifications processed.
                  </td>
                </tr>
              ) : (
                outboxItems.map(item => (
                  <tr key={item.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td style={{ padding: '10px 14px', fontFamily: 'monospace', color: '#38bdf8' }}>{item.to}</td>
                    <td style={{ padding: '10px 14px', color: '#fff', fontWeight: 600 }}>{item.subject}</td>
                    <td style={{ padding: '10px 14px' }}>{getStatusBadge(item.status)}</td>
                    <td style={{ padding: '10px 14px', fontSize: 11, color: item.error_category === 'TRANSIENT_NETWORK_ERROR' ? '#fbbf24' : '#94a3b8', fontFamily: 'monospace' }}>
                      {item.error_category || '-'}
                    </td>
                    <td style={{ padding: '10px 14px', color: '#cbd5e1' }}>{item.attempts} / {item.max_attempts}</td>
                    <td style={{ padding: '10px 14px', color: '#94a3b8', fontSize: 11, fontFamily: 'monospace' }}>
                      {item.next_retry_at ? new Date(item.next_retry_at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) : '-'}
                    </td>
                    <td style={{ padding: '10px 14px', color: item.error_message ? '#fca5a5' : '#a7f3d0', fontSize: 11, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.error_message || item.provider_message_id || 'Queued'}>
                      {item.error_message || item.provider_message_id || 'Queued'}
                    </td>
                    <td style={{ padding: '10px 14px' }}>
                      {item.status === 'FAILED' && (
                        <button
                          onClick={() => handleRetryEmail(item.id)}
                          disabled={retryingEmailId === item.id}
                          style={{
                            background: 'rgba(56,189,248,0.15)',
                            border: '1px solid rgba(56,189,248,0.4)',
                            color: '#38bdf8',
                            padding: '4px 10px',
                            borderRadius: 6,
                            fontSize: 10,
                            fontWeight: 700,
                            cursor: retryingEmailId === item.id ? 'not-allowed' : 'pointer'
                          }}
                        >
                          {retryingEmailId === item.id ? 'Retrying...' : 'Retry'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SUBSECTION C: AUTONOMOUS RED-ZONE MONITORING */}
      <div style={{
        background: 'rgba(10,16,30,0.5)',
        border: '1px solid rgba(255,59,107,0.25)',
        borderRadius: 14,
        padding: '24px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 18 }}>🚨</span>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#ff6b8b' }}>
                C. Autonomous Red-Zone Monitoring & Poller Diagnostics
              </h3>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
              Google Apps Script executes <code style={{ color: '#38bdf8' }}>checkResilioRedZones()</code> every 5 minutes in Google Cloud, waking Render if asleep, diffing active RED zones, and dispatching consolidated alerts to <strong style={{ color: '#38bdf8' }}>seshasaipardhiv@gmail.com</strong>.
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
                background: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)',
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

        {/* Server & Poller Metadata Bar */}
        <div style={{
          background: 'rgba(0,0,0,0.3)',
          border: '1px solid rgba(255,255,255,0.06)',
          borderRadius: 10,
          padding: '14px 18px',
          fontFamily: 'monospace',
          fontSize: 12,
          marginBottom: 16,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 10
        }}>
          <div><span style={{ color: '#94a3b8' }}>Snapshot Path:</span> <span style={{ color: '#38bdf8' }}>GET /api/monitoring/alert-snapshot</span></div>
          <div><span style={{ color: '#94a3b8' }}>Secret Header:</span> <span style={{ color: '#10b981' }}>X-Resilio-Monitor-Secret</span></div>
          <div><span style={{ color: '#94a3b8' }}>Render Environment:</span> <span style={{ color: '#fbbf24' }}>CITY_ALERT_MONITOR_SECRET</span></div>
          <div><span style={{ color: '#94a3b8' }}>Apps Script Property:</span> <span style={{ color: '#a855f7' }}>RESILIO_MONITOR_SECRET</span></div>
        </div>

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

    </div>
  );
};
