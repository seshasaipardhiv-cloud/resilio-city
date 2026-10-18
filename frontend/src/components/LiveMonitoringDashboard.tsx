/**
 * Resilio City — Stage R13 All-Hazard Live Monitoring & Early Warning Dashboard
 * Displays real-time operational status, 10 disaster categories, active warnings,
 * feed health diagnostics, observation timeline, and email dispatch controls.
 *
 * Primary Recipient: seshasaipardhiv@gmail.com
 */

import React, { useState, useEffect } from 'react';
import type {
  HazardCategory,
  AlertSeverity,
  MonitoringSystemHealth,
  FeedHealthRecord,
  NormalizedHazardObservation,
  HazardAlertRecord,
  EmailSettingsSummary,
  QueuedEmail
} from '../types/hazard_monitoring_types';

interface LiveMonitoringDashboardProps {
  onClose: () => void;
  apiBaseUrl?: string;
  activeCityId?: string;
}

export const LiveMonitoringDashboard: React.FC<LiveMonitoringDashboardProps> = ({
  onClose,
  apiBaseUrl = '',
  activeCityId
}) => {
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'ALERTS' | 'FEEDS' | 'OBSERVATIONS' | 'EMAIL_SETTINGS' | 'AUDIT'>('OVERVIEW');
  const [health, setHealth] = useState<MonitoringSystemHealth | null>(null);
  const [sources, setSources] = useState<FeedHealthRecord[]>([]);
  const [activeAlerts, setActiveAlerts] = useState<HazardAlertRecord[]>([]);
  const [recentObservations, setRecentObservations] = useState<NormalizedHazardObservation[]>([]);
  const [emailSettings, setEmailSettings] = useState<EmailSettingsSummary | null>(null);
  const [outboxItems, setOutboxItems] = useState<QueuedEmail[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Auth & Permissions State
  const [authToken, setAuthToken] = useState<string>(() => localStorage.getItem('resilio_admin_token') || localStorage.getItem('resilio_token') || '');
  const [showAdminLoginModal, setShowAdminLoginModal] = useState<boolean>(false);
  const [adminUsernameInput, setAdminUsernameInput] = useState<string>('');
  const [adminPasswordInput, setAdminPasswordInput] = useState<string>('');
  const [operatorUsername, setOperatorUsername] = useState<string>(() => {
    try {
      return localStorage.getItem('resilio_operator_username') || 'Operator';
    } catch {
      return 'Operator';
    }
  });
  const [adminLoginLoading, setAdminLoginLoading] = useState<boolean>(false);
  const [adminLoginError, setAdminLoginError] = useState<string | null>(null);

  // Email test & SMTP verify state
  const [testEmailSending, setTestEmailSending] = useState<boolean>(false);
  const [testEmailResult, setTestEmailResult] = useState<any | null>(null);
  const [verifySmtpLoading, setVerifySmtpLoading] = useState<boolean>(false);
  const [verifySmtpResult, setVerifySmtpResult] = useState<any | null>(null);

  // Filter state
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [selectedAlert, setSelectedAlert] = useState<HazardAlertRecord | null>(null);

  // Stage R13.1.3: Red-zone alert snapshot state
  const [snapshotData, setSnapshotData] = useState<any | null>(null);
  const [snapshotLoading, setSnapshotLoading] = useState<boolean>(false);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);

  useEffect(() => {
    fetchAllData();
    const interval = setInterval(fetchAllData, 15000);
    return () => clearInterval(interval);
  }, []);

  const getAuthHeaders = (): Record<string, string> => {
    const token = authToken || localStorage.getItem('resilio_admin_token') || localStorage.getItem('resilio_token') || '';
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const handleAdminLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAdminLoginLoading(true);
    setAdminLoginError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/api/auth/admin-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: adminUsernameInput, password: adminPasswordInput })
      });
      const data = await res.json();
      if (data.success && data.token) {
        localStorage.setItem('resilio_admin_token', data.token);
        const resolvedName = data.user?.username || adminUsernameInput || 'Operator';
        localStorage.setItem('resilio_operator_username', resolvedName);
        setOperatorUsername(resolvedName);
        setAuthToken(data.token);
        setAdminPasswordInput(''); // Immediately erase cleartext password from memory
        setShowAdminLoginModal(false);
      } else {
        setAdminLoginError(data.message || 'Invalid admin credentials');
      }
    } catch (err: any) {
      setAdminLoginError(err.message || 'Connection to auth service failed');
    } finally {
      setAdminLoginLoading(false);
    }
  };

  const handleAdminLogout = () => {
    localStorage.removeItem('resilio_admin_token');
    localStorage.removeItem('resilio_operator_username');
    setAuthToken('');
    setAdminPasswordInput('');
    setOperatorUsername('Operator');
  };

  const fetchAllData = async () => {
    try {
      // 1. Health
      const hRes = await fetch(`${apiBaseUrl}/api/monitoring/health`);
      if (hRes.ok) {
        const hData = await hRes.json();
        setHealth(hData.health);
      }

      // 2. Sources
      const sRes = await fetch(`${apiBaseUrl}/api/monitoring/sources`);
      if (sRes.ok) {
        const sData = await sRes.json();
        setSources(sData.sources || []);
      }

      // 3. Active Alerts
      const aRes = await fetch(`${apiBaseUrl}/api/alerts/active`);
      if (aRes.ok) {
        const aData = await aRes.json();
        setActiveAlerts(aData.alerts || []);
      }

      // 4. Recent Observations
      const oRes = await fetch(`${apiBaseUrl}/api/monitoring/observations?limit=50`);
      if (oRes.ok) {
        const oData = await oRes.json();
        setRecentObservations(oData.observations || []);
      }

      // 5. Email Settings
      const eRes = await fetch(`${apiBaseUrl}/api/alerts/email-settings`);
      if (eRes.ok) {
        const eData = await eRes.json();
        setEmailSettings(eData.settings || null);
      }

      // 6. Outbox
      const obRes = await fetch(`${apiBaseUrl}/api/alerts/outbox?limit=30`);
      if (obRes.ok) {
        const obData = await obRes.json();
        setOutboxItems(obData.outbox || []);
      }

      // 7. Audit logs
      const auRes = await fetch(`${apiBaseUrl}/api/alerts/audit?limit=30`);
      if (auRes.ok) {
        const auData = await auRes.json();
        setAuditLogs(auData.auditLogs || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to communicate with monitoring service.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleManualCycle = async () => {
    setRefreshing(true);
    try {
      const headers = { ...getAuthHeaders() };
      const res = await fetch(`${apiBaseUrl}/api/monitoring/cycle`, { method: 'POST', headers });
      const data = await res.json();
      if (!data.success && (res.status === 401 || res.status === 403)) {
        setShowAdminLoginModal(true);
      }
      await fetchAllData();
    } catch (err: any) {
      setError(`Polling cycle error: ${err.message}`);
      setRefreshing(false);
    }
  };

  const handleVerifySmtp = async () => {
    setVerifySmtpLoading(true);
    setVerifySmtpResult(null);
    try {
      const headers = { 'Content-Type': 'application/json', ...getAuthHeaders() };
      const res = await fetch(`${apiBaseUrl}/api/alerts/verify-relay`, {
        method: 'POST',
        headers
      });
      const data = await res.json();
      if (!data.success && (res.status === 401 || res.status === 403)) {
        setShowAdminLoginModal(true);
      }
      setVerifySmtpResult(data);
      fetchAllData();
    } catch (err: any) {
      setVerifySmtpResult({ success: false, message: `Handshake error: ${err.message}` });
    } finally {
      setVerifySmtpLoading(false);
    }
  };

  const handleSendTestEmail = async () => {
    setTestEmailSending(true);
    setTestEmailResult(null);
    try {
      const headers = { 'Content-Type': 'application/json', ...getAuthHeaders() };
      const res = await fetch(`${apiBaseUrl}/api/alerts/test-email`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ recipient: 'seshasaipardhiv@gmail.com' })
      });
      const data = await res.json();
      if (!data.success && (res.status === 401 || res.status === 403)) {
        setShowAdminLoginModal(true);
      }
      setTestEmailResult(data);
      fetchAllData();
    } catch (err: any) {
      setTestEmailResult({ success: false, message: `Request error: ${err.message}` });
    } finally {
      setTestEmailSending(false);
    }
  };

  const handleFetchAlertSnapshot = async () => {
    setSnapshotLoading(true);
    setSnapshotError(null);
    try {
      const headers: Record<string, string> = { ...getAuthHeaders() };
      const res = await fetch(`${apiBaseUrl}/api/monitoring/alert-snapshot`, { headers });
      const data = await res.json();
      if (res.ok && data.success) {
        setSnapshotData(data);
      } else {
        if (res.status === 401 || res.status === 403) {
          setShowAdminLoginModal(true);
        }
        setSnapshotError(data.error || `HTTP ${res.status}: Failed to fetch alert snapshot`);
      }
    } catch (err: any) {
      setSnapshotError(err.message || 'Network error fetching alert snapshot');
    } finally {
      setSnapshotLoading(false);
    }
  };

  const handleAcknowledgeAlert = async (alertId: string) => {
    try {
      const headers = { 'Content-Type': 'application/json', ...getAuthHeaders() };
      const res = await fetch(`${apiBaseUrl}/api/alerts/${alertId}/acknowledge`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ acknowledged_by: 'Authorized Emergency Controller' })
      });
      const data = await res.json();
      if (!data.success && (res.status === 401 || res.status === 403)) {
        setShowAdminLoginModal(true);
        return;
      }
      fetchAllData();
    } catch (err: any) {
      alert(`Could not acknowledge alert: ${err.message}`);
    }
  };

  const handleResolveAlert = async (alertId: string) => {
    const reason = prompt('Enter resolution reason:', 'Conditions normalized / verified by official advisory');
    if (!reason) return;
    try {
      const headers = { 'Content-Type': 'application/json', ...getAuthHeaders() };
      const res = await fetch(`${apiBaseUrl}/api/alerts/${alertId}/resolve`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ resolved_by: 'Authorized Emergency Controller', reason })
      });
      const data = await res.json();
      if (!data.success && (res.status === 401 || res.status === 403)) {
        setShowAdminLoginModal(true);
        return;
      }
      fetchAllData();
    } catch (err: any) {
      alert(`Could not resolve alert: ${err.message}`);
    }
  };

  const handleRetryEmail = async (emailId: string) => {
    try {
      const headers = { 'Content-Type': 'application/json', ...getAuthHeaders() };
      const res = await fetch(`${apiBaseUrl}/api/alerts/outbox/${emailId}/retry`, {
        method: 'POST',
        headers
      });
      const data = await res.json();
      if (!data.success) {
        if (res.status === 401 || res.status === 403) {
          setShowAdminLoginModal(true);
        } else {
          alert(`Retry failed: ${data.message || data.error}`);
        }
      }
      fetchAllData();
    } catch (err: any) {
      alert(`Retry request failed: ${err.message}`);
    }
  };

  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case 'FLOOD': return '🌊';
      case 'CYCLONE': return '🌀';
      case 'HEATWAVE': return '🔥';
      case 'LIGHTNING': return '⚡';
      case 'EARTHQUAKE': return '🌋';
      case 'TSUNAMI': return '🌊⚠️';
      case 'LANDSLIDE': return '⛰️';
      case 'WILDFIRE': return '🌲🔥';
      case 'DROUGHT': return '☀️';
      default: return '🚨';
    }
  };

  const getSeverityBadge = (sev: AlertSeverity) => {
    let bg = 'rgba(16,185,129,0.2)';
    let border = '1px solid #10b981';
    let color = '#10b981';

    if (sev === 'EMERGENCY') {
      bg = 'rgba(255,0,85,0.25)';
      border = '1px solid #ff0055';
      color = '#ff0055';
    } else if (sev === 'SEVERE') {
      bg = 'rgba(255,59,107,0.2)';
      border = '1px solid #ff3b6b';
      color = '#ff3b6b';
    } else if (sev === 'WARNING') {
      bg = 'rgba(245,158,11,0.2)';
      border = '1px solid #f59e0b';
      color = '#f59e0b';
    } else if (sev === 'WATCH') {
      bg = 'rgba(56,189,248,0.2)';
      border = '1px solid #38bdf8';
      color = '#38bdf8';
    }

    return (
      <span style={{
        background: bg,
        border,
        color,
        padding: '3px 8px',
        borderRadius: 6,
        fontSize: 10,
        fontWeight: 800,
        textTransform: 'uppercase',
        letterSpacing: '0.5px'
      }}>
        {sev}
      </span>
    );
  };

  const getStatusBadge = (status: string) => {
    let color = '#94a3b8';
    let bg = 'rgba(255,255,255,0.06)';

    if (status === 'LIVE' || status === 'FETCH_SUCCEEDED' || status === 'DELIVERED') {
      color = '#10b981';
      bg = 'rgba(16,185,129,0.15)';
    } else if (status === 'AVAILABLE' || status === 'RELAY_ACCEPTED' || status === 'SENT_TO_PROVIDER') {
      color = '#38bdf8';
      bg = 'rgba(56,189,248,0.15)';
    } else if (status === 'REQUIRES_CREDENTIALS') {
      color = '#f59e0b';
      bg = 'rgba(245,158,11,0.15)';
    } else if (status === 'ERROR' || status === 'FAILED') {
      color = '#ef4444';
      bg = 'rgba(239,68,68,0.15)';
    } else if (status === 'STALE') {
      color = '#f97316';
      bg = 'rgba(249,115,22,0.15)';
    }

    return (
      <span style={{
        background: bg,
        border: `1px solid ${color}44`,
        color,
        padding: '2px 8px',
        borderRadius: 4,
        fontSize: 10,
        fontWeight: 700
      }}>
        {status}
      </span>
    );
  };

  const getProvenanceBadge = (type: string) => {
    switch (type) {
      case 'OFFICIAL_WARNING':
        return (
          <span style={{
            background: 'rgba(99,102,241,0.18)',
            border: '1px solid rgba(99,102,241,0.5)',
            color: '#a5b4fc',
            padding: '2px 8px',
            borderRadius: 6,
            fontSize: 10,
            fontWeight: 800,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4
          }}>
            🏛️ Official Advisory
          </span>
        );
      case 'MEASURED_OBSERVATION':
        return (
          <span style={{
            background: 'rgba(16,185,129,0.18)',
            border: '1px solid rgba(16,185,129,0.5)',
            color: '#6ee7b7',
            padding: '2px 8px',
            borderRadius: 6,
            fontSize: 10,
            fontWeight: 800,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4
          }}>
            📡 Measured Telemetry
          </span>
        );
      case 'METEOROLOGICAL_FORECAST':
        return (
          <span style={{
            background: 'rgba(56,189,248,0.18)',
            border: '1px solid rgba(56,189,248,0.5)',
            color: '#7dd3fc',
            padding: '2px 8px',
            borderRadius: 6,
            fontSize: 10,
            fontWeight: 800,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4
          }}>
            🌦️ NWP Forecast Proxy
          </span>
        );
      case 'MODEL_DERIVED_RISK':
        return (
          <span style={{
            background: 'rgba(245,158,11,0.18)',
            border: '1px solid rgba(245,158,11,0.5)',
            color: '#fcd34d',
            padding: '2px 8px',
            borderRadius: 6,
            fontSize: 10,
            fontWeight: 800,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4
          }}>
            🧮 Model Risk Proxy
          </span>
        );
      case 'CITIZEN_REPORT':
        return (
          <span style={{
            background: 'rgba(20,184,166,0.18)',
            border: '1px solid rgba(20,184,166,0.5)',
            color: '#5eead4',
            padding: '2px 8px',
            borderRadius: 6,
            fontSize: 10,
            fontWeight: 800,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4
          }}>
            👥 Citizen Field Report
          </span>
        );
      default:
        return (
          <span style={{
            background: 'rgba(148,163,184,0.18)',
            border: '1px solid rgba(148,163,184,0.5)',
            color: '#cbd5e1',
            padding: '2px 8px',
            borderRadius: 6,
            fontSize: 10,
            fontWeight: 800
          }}>
            {type}
          </span>
        );
    }
  };

  const categories: Array<{ id: HazardCategory; name: string; icon: string }> = [
    { id: 'FLOOD', name: 'Floods & Extreme Rainfall', icon: '🌊' },
    { id: 'CYCLONE', name: 'Cyclones & High Winds', icon: '🌀' },
    { id: 'HEATWAVE', name: 'Heatwaves & Temp Extremes', icon: '🔥' },
    { id: 'LIGHTNING', name: 'Lightning & Thunderstorms', icon: '⚡' },
    { id: 'EARTHQUAKE', name: 'Earthquakes & Seismology', icon: '🌋' },
    { id: 'TSUNAMI', name: 'Tsunamis & Coastal Surges', icon: '🌊⚠️' },
    { id: 'LANDSLIDE', name: 'Landslides & Slope Hazard', icon: '⛰️' },
    { id: 'WILDFIRE', name: 'Wildfires & Forest Fires', icon: '🌲🔥' },
    { id: 'DROUGHT', name: 'Drought & Water Scarcity', icon: '☀️' },
    { id: 'OTHER', name: 'Air Quality & Emergencies', icon: '🚨' }
  ];

  return (
    <div
      id="live-monitoring-modal-backdrop"
      data-testid="live-monitoring-modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(2, 6, 16, 0.88)',
        backdropFilter: 'blur(16px)',
        zIndex: 4000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}
    >
      <div
        id="live-monitoring-dashboard-container"
        data-testid="live-monitoring-dashboard-container"
        style={{
          width: '100%',
          maxWidth: '1280px',
          height: '90vh',
          maxHeight: '920px',
          background: 'linear-gradient(145deg, #070d1e 0%, #030611 100%)',
          border: '1px solid rgba(0, 212, 255, 0.35)',
          borderRadius: 16,
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.8), 0 0 40px rgba(0, 212, 255, 0.15)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#e2e8f0',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
        }}
      >
        {/* Header */}
        <div style={{
          padding: '16px 24px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'rgba(255, 255, 255, 0.02)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              background: 'linear-gradient(135deg, rgba(239,68,68,0.2) 0%, rgba(245,158,11,0.2) 100%)',
              border: '1px solid rgba(239,68,68,0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 20
            }}>
              🚨
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#ffffff', letterSpacing: '-0.3px' }}>
                  All-Hazard Live Monitoring & Early Warning
                </h2>
                <span style={{
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: 6,
                  background: 'linear-gradient(90deg, rgba(0,212,255,0.2), rgba(168,85,247,0.2))',
                  border: '1px solid rgba(0,212,255,0.4)',
                  color: '#38bdf8'
                }}>
                  STAGE R13
                </span>
                {health && (
                  <span style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 11,
                    fontWeight: 700,
                    color: health.operational_status === 'OPERATIONAL' ? '#10b981' : '#f59e0b',
                    background: health.operational_status === 'OPERATIONAL' ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.1)',
                    border: `1px solid ${health.operational_status === 'OPERATIONAL' ? '#10b98144' : '#f59e0b44'}`,
                    padding: '2px 8px',
                    borderRadius: 12
                  }}>
                    <span style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: health.operational_status === 'OPERATIONAL' ? '#10b981' : '#f59e0b',
                      boxShadow: `0 0 8px ${health.operational_status === 'OPERATIONAL' ? '#10b981' : '#f59e0b'}`
                    }} />
                    {health.operational_status}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
                National Multi-Disaster Ingestion Engine · Recipient: <code style={{ color: '#38bdf8' }}>seshasaipardhiv@gmail.com</code>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {authToken ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: '#34d399',
                  background: 'rgba(16,185,129,0.12)',
                  border: '1px solid rgba(16,185,129,0.4)',
                  padding: '5px 10px',
                  borderRadius: 8,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4
                }}>
                  🛡️ Admin: {operatorUsername}
                </span>
                <button
                  onClick={handleAdminLogout}
                  title="Lock / Logout operator session"
                  style={{
                    background: 'rgba(255, 255, 255, 0.05)',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    color: '#94a3b8',
                    fontSize: 11,
                    cursor: 'pointer',
                    padding: '5px 8px',
                    borderRadius: 6
                  }}
                >
                  Lock
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowAdminLoginModal(true)}
                style={{
                  background: 'rgba(245, 158, 11, 0.12)',
                  border: '1px solid rgba(245, 158, 11, 0.4)',
                  color: '#fbbf24',
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <span>🔓</span> Operator Auth
              </button>
            )}

            <button
              onClick={handleManualCycle}
              disabled={refreshing}
              style={{
                background: 'rgba(0, 212, 255, 0.1)',
                border: '1px solid rgba(0, 212, 255, 0.4)',
                color: '#38bdf8',
                padding: '7px 14px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                cursor: refreshing ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                transition: 'all 0.15s'
              }}
            >
              <span>{refreshing ? '⏳' : '🔄'}</span>
              {refreshing ? 'Polling Feeds...' : 'Poll Now'}
            </button>
            <button
              onClick={onClose}
              style={{
                background: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                color: '#cbd5e1',
                padding: '6px 12px',
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Top KPI Metrics Bar */}
        <div style={{
          padding: '12px 24px',
          background: 'rgba(0, 0, 0, 0.25)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
          display: 'grid',
          gridTemplateColumns: 'repeat(5, 1fr)',
          gap: 12
        }}>
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.05)' }}>
            <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Active Warnings</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: activeAlerts.length > 0 ? '#ff3b6b' : '#10b981', marginTop: 2 }}>
              {activeAlerts.length}
            </div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.05)' }}>
            <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Live Healthy Feeds</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#38bdf8', marginTop: 2 }}>
              {health?.healthy_sources_count || 0} / {health?.total_sources_configured || sources.length}
            </div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.05)' }}>
            <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Disaster Categories</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#a855f7', marginTop: 2 }}>
              10 Supported
            </div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.05)' }}>
            <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Scheduler Heartbeat</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#f1f5f9', marginTop: 6, fontFamily: 'monospace' }}>
              {health?.scheduler_heartbeat ? new Date(health.scheduler_heartbeat).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'Pending'}
            </div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.05)' }}>
            <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>Email Notification Path</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: emailSettings?.is_configured ? '#10b981' : '#f59e0b', marginTop: 6 }}>
              {emailSettings?.is_configured ? `Active (${emailSettings.provider_type})` : 'Dev Mode (Logged)'}
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div style={{
          display: 'flex',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          background: 'rgba(0, 0, 0, 0.15)',
          padding: '0 24px',
          gap: 6
        }}>
          {[
            { id: 'OVERVIEW', label: '10 Disaster Categories', icon: '🌐' },
            { id: 'ALERTS', label: `Active Warnings (${activeAlerts.length})`, icon: '⚠️' },
            { id: 'FEEDS', label: `Data Sources & Feeds (${sources.length})`, icon: '📡' },
            { id: 'OBSERVATIONS', label: 'Telemetry Stream', icon: '📊' },
            { id: 'EMAIL_SETTINGS', label: 'Email Alerts & Test', icon: '✉️' },
            { id: 'AUDIT', label: 'Audit Timeline', icon: '📜' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              style={{
                padding: '12px 16px',
                background: 'none',
                border: 'none',
                borderBottom: activeTab === tab.id ? '2px solid #00d4ff' : '2px solid transparent',
                color: activeTab === tab.id ? '#00d4ff' : 'rgba(200, 220, 240, 0.65)',
                fontWeight: activeTab === tab.id ? 800 : 600,
                fontSize: 12,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                transition: 'all 0.15s ease'
              }}
            >
              <span>{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          {error && (
            <div style={{
              background: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              borderRadius: 8,
              padding: '12px 16px',
              color: '#fca5a5',
              fontSize: 13,
              marginBottom: 16
            }}>
              ⚠️ {error}
            </div>
          )}

          {/* TAB 1: 10 DISASTER CATEGORIES */}
          {activeTab === 'OVERVIEW' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#fff' }}>Supported Disaster Categories</h3>
                  <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
                    Authentic monitoring matrix covering Indian metropolitan areas and surrounding geohazard zones.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    style={{
                      background: 'rgba(255,255,255,0.06)',
                      border: '1px solid rgba(255,255,255,0.15)',
                      borderRadius: 8,
                      color: '#fff',
                      padding: '6px 12px',
                      fontSize: 12
                    }}
                  >
                    <option value="ALL">All Categories (10)</option>
                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 16 }}>
                {categories
                  .filter(c => categoryFilter === 'ALL' || categoryFilter === c.id)
                  .map(cat => {
                    const activeForCat = activeAlerts.filter(a => a.hazard_category === cat.id);
                    const feedsForCat = sources.filter(s => s.hazard_categories.includes(cat.id));
                    const latestObs = recentObservations.filter(o => o.hazard_category === cat.id).slice(0, 2);

                    return (
                      <div
                        key={cat.id}
                        style={{
                          background: 'rgba(255, 255, 255, 0.02)',
                          border: `1px solid ${activeForCat.length > 0 ? '#ff3b6b66' : 'rgba(255, 255, 255, 0.08)'}`,
                          borderRadius: 12,
                          padding: '16px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 12
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span style={{ fontSize: 24 }}>{cat.icon}</span>
                            <div>
                              <div style={{ fontWeight: 800, fontSize: 14, color: '#fff' }}>{cat.name}</div>
                              <div style={{ fontSize: 10, color: '#94a3b8' }}>Category ID: <code>{cat.id}</code></div>
                            </div>
                          </div>
                          {activeForCat.length > 0 ? (
                            <span style={{ background: '#ff005522', border: '1px solid #ff0055', color: '#ff0055', padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 800 }}>
                              {activeForCat.length} ACTIVE WARNING
                            </span>
                          ) : (
                            <span style={{ background: '#10b98115', border: '1px solid #10b98144', color: '#10b981', padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 700 }}>
                              NORMAL
                            </span>
                          )}
                        </div>

                        {/* Feeds for this hazard */}
                        <div style={{ fontSize: 11, background: 'rgba(0,0,0,0.2)', padding: '8px 10px', borderRadius: 8 }}>
                          <div style={{ color: '#94a3b8', fontWeight: 600, marginBottom: 4 }}>Connected Sources:</div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {feedsForCat.map(f => (
                              <div key={f.source_id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                {getStatusBadge(f.status)}
                                <span style={{ fontSize: 10, color: '#cbd5e1' }}>{f.name.substring(0, 24)}...</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Recent observation values */}
                        {latestObs.length > 0 && (
                          <div style={{ fontSize: 11, color: '#cbd5e1' }}>
                            <div style={{ color: '#64748b', fontSize: 10, textTransform: 'uppercase', fontWeight: 700 }}>Latest Telemetry:</div>
                            {latestObs.map(obs => (
                              <div key={obs.observation_id} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                                <span style={{ color: '#94a3b8' }}>{obs.city_name} ({obs.variable}):</span>
                                <span style={{ fontWeight: 700, color: '#fff', fontFamily: 'monospace' }}>{String(obs.value)} {obs.unit}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* TAB 2: ACTIVE WARNINGS */}
          {activeTab === 'ALERTS' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#fff' }}>Currently Active Warnings</h3>
                  <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
                    Authoritative warning conditions exceeding critical thresholds with verified evidence hashes.
                  </p>
                </div>
              </div>

              {activeAlerts.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px 20px', background: 'rgba(255,255,255,0.02)', borderRadius: 12 }}>
                  <div style={{ fontSize: 32, marginBottom: 10 }}>🛡️</div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: '#10b981' }}>Zero Severe Hazard Exceedances Active</div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                    All connected meteorological and seismic feeds are reporting values below emergency warning criteria.
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {activeAlerts.map(alert => (
                    <div
                      key={alert.alert_id}
                      style={{
                        background: 'rgba(255, 255, 255, 0.03)',
                        border: '1px solid rgba(255, 59, 107, 0.4)',
                        borderRadius: 12,
                        padding: '18px 20px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                            {getSeverityBadge(alert.severity)}
                            <span style={{ fontSize: 11, background: 'rgba(255,255,255,0.1)', padding: '2px 8px', borderRadius: 4, fontWeight: 700 }}>
                              {alert.action_type}
                            </span>
                            {getProvenanceBadge(alert.provenance_type)}
                            {alert.is_acknowledged && (
                              <span style={{ fontSize: 10, color: '#10b981', background: 'rgba(16,185,129,0.15)', padding: '2px 6px', borderRadius: 4 }}>
                                ✓ Acknowledged by {alert.acknowledged_by}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>
                            {getCategoryIcon(alert.hazard_category)} {alert.title}
                          </div>
                          <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                            📍 {alert.city_name}, {alert.region_name} | Lat: {alert.latitude.toFixed(4)}, Lon: {alert.longitude.toFixed(4)}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 8 }}>
                          {!alert.is_acknowledged && (
                            <button
                              onClick={() => handleAcknowledgeAlert(alert.alert_id)}
                              style={{
                                background: 'rgba(16,185,129,0.15)',
                                border: '1px solid #10b981',
                                color: '#10b981',
                                padding: '6px 12px',
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              ✓ Acknowledge
                            </button>
                          )}
                          <button
                            onClick={() => handleResolveAlert(alert.alert_id)}
                            style={{
                              background: 'rgba(56,189,248,0.15)',
                              border: '1px solid #38bdf8',
                              color: '#38bdf8',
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

                      <div style={{ background: 'rgba(0,0,0,0.25)', padding: '12px', borderRadius: 8, fontSize: 13, color: '#e2e8f0', lineHeight: 1.5 }}>
                        {alert.description}
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, fontSize: 11 }}>
                        <div>
                          <span style={{ color: '#64748b' }}>Triggering Rule:</span>
                          <div style={{ fontWeight: 700, color: '#cbd5e1' }}>{alert.triggering_rule_name}</div>
                        </div>
                        <div>
                          <span style={{ color: '#64748b' }}>Evidence Value:</span>
                          <div style={{ fontWeight: 700, color: '#fff', fontFamily: 'monospace' }}>
                            {String(alert.evidence_summary.value)} {alert.evidence_summary.unit}
                          </div>
                        </div>
                        <div>
                          <span style={{ color: '#64748b' }}>Authoritative Source:</span>
                          <div style={{ fontWeight: 700, color: '#38bdf8' }}>{alert.source_provider}</div>
                        </div>
                        <div>
                          <span style={{ color: '#64748b' }}>Email Dispatch:</span>
                          <div style={{ fontWeight: 700, color: alert.email_dispatch_status === 'SENT_TO_PROVIDER' ? '#10b981' : '#f59e0b' }}>
                            {alert.email_dispatch_status}
                          </div>
                        </div>
                      </div>

                      {alert.recommended_actions.length > 0 && (
                        <div style={{ background: 'rgba(16,185,129,0.06)', borderLeft: '3px solid #10b981', padding: '10px 14px', borderRadius: '0 8px 8px 0' }}>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#a7f3d0', marginBottom: 4 }}>Official Recommended Actions:</div>
                          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#cbd5e1' }}>
                            {alert.recommended_actions.map((act, i) => <li key={i}>{act}</li>)}
                          </ul>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: DATA SOURCES & FEEDS */}
          {activeTab === 'FEEDS' && (
            <div>
              <div style={{ marginBottom: 16 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#fff' }}>Authoritative Data Feed Registry</h3>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
                  Transparent operational state of all integrated providers with zero synthetic fabrication guarantees.
                </p>
              </div>

              <div style={{ overflowX: 'auto', background: 'rgba(255,255,255,0.02)', borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.3)', color: '#94a3b8' }}>
                      <th style={{ padding: '12px 16px' }}>Source ID / Name</th>
                      <th style={{ padding: '12px 16px' }}>Provider</th>
                      <th style={{ padding: '12px 16px' }}>Hazard Categories</th>
                      <th style={{ padding: '12px 16px' }}>Operational Status</th>
                      <th style={{ padding: '12px 16px' }}>Freshness</th>
                      <th style={{ padding: '12px 16px' }}>Last Successful Fetch</th>
                      <th style={{ padding: '12px 16px' }}>Latency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sources.map(src => (
                      <tr key={src.source_id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ fontWeight: 700, color: '#fff' }}>{src.name}</div>
                          <div style={{ fontSize: 10, color: '#64748b', fontFamily: 'monospace' }}>{src.source_id}</div>
                        </td>
                        <td style={{ padding: '12px 16px', color: '#cbd5e1' }}>{src.provider}</td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            {src.hazard_categories.map(c => (
                              <span key={c} style={{ background: 'rgba(255,255,255,0.08)', padding: '2px 6px', borderRadius: 4, fontSize: 10 }}>
                                {getCategoryIcon(c)} {c}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          {getStatusBadge(src.status)}
                          {src.last_error_message && (
                            <div style={{ fontSize: 10, color: '#fca5a5', marginTop: 4, maxWidth: 220 }}>
                              {src.last_error_message.substring(0, 80)}...
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{
                            color: src.freshness_status === 'FRESH' ? '#10b981' : (src.freshness_status === 'AGING' ? '#f59e0b' : '#94a3b8'),
                            fontWeight: 700, fontSize: 11
                          }}>
                            {src.freshness_status}
                          </span>
                        </td>
                        <td style={{ padding: '12px 16px', color: '#cbd5e1', fontFamily: 'monospace', fontSize: 11 }}>
                          {src.last_successful_fetch ? new Date(src.last_successful_fetch).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'Pending'}
                        </td>
                        <td style={{ padding: '12px 16px', color: '#cbd5e1', fontFamily: 'monospace', fontSize: 11 }}>
                          {src.latency_ms !== undefined ? `${src.latency_ms} ms` : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: TELEMETRY STREAM */}
          {activeTab === 'OBSERVATIONS' && (
            <div>
              <div style={{ marginBottom: 16 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#fff' }}>Validated Hazard Telemetry Stream</h3>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
                  SHA-256 cryptographically verified observations normalized by unit and coordinate boundaries.
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {recentObservations.slice(0, 30).map(obs => (
                  <div
                    key={obs.observation_id}
                    style={{
                      background: 'rgba(255,255,255,0.02)',
                      border: '1px solid rgba(255,255,255,0.06)',
                      borderRadius: 10,
                      padding: '12px 16px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: 12
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ fontSize: 20 }}>{getCategoryIcon(obs.hazard_category)}</span>
                      <div>
                        <div style={{ fontWeight: 700, color: '#fff' }}>
                          {obs.city_name} — <code>{obs.variable}</code>: <span style={{ color: '#38bdf8' }}>{String(obs.value)} {obs.unit}</span>
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          Source: {obs.provider} · Observed: {new Date(obs.observation_timestamp).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })}
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {getProvenanceBadge(obs.provenance_type)}
                        <span style={{ background: 'rgba(16,185,129,0.15)', color: '#10b981', padding: '2px 8px', borderRadius: 4, fontSize: 10, fontWeight: 700 }}>
                          {obs.qc_status}
                        </span>
                      </div>
                      <div style={{ fontSize: 10, color: '#64748b', fontFamily: 'monospace' }}>
                        Hash: {obs.raw_payload_hash.substring(0, 10)}...
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: EMAIL SETTINGS & TEST */}
          {activeTab === 'EMAIL_SETTINGS' && (
            <div>
              <div style={{ marginBottom: 16 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#fff' }}>Email Alert Configuration & Delivery Subsystem</h3>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
                  Authoritative early warning delivery pipeline with transient error exponential backoff and persistent outbox queue.
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 24 }}>
                {/* Provider Card */}
                <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: '20px' }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#fff', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>⚙️</span> Notification Credentials & Target
                  </div>
                  <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                    <tbody>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        <td style={{ padding: '8px 0', color: '#94a3b8' }}>Primary Recipient:</td>
                        <td style={{ padding: '8px 0', fontWeight: 800, color: '#38bdf8', fontFamily: 'monospace' }}>
                          {emailSettings?.primary_recipient || 'seshasaipardhiv@gmail.com'}
                        </td>
                      </tr>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        <td style={{ padding: '8px 0', color: '#94a3b8' }}>Delivery Provider:</td>
                        <td style={{ padding: '8px 0', fontWeight: 700, color: '#cbd5e1' }}>
                          <span style={{
                            background: emailSettings?.provider_type === 'GOOGLE_APPS_SCRIPT' ? 'rgba(56,189,248,0.2)' : 'rgba(255,255,255,0.08)',
                            color: emailSettings?.provider_type === 'GOOGLE_APPS_SCRIPT' ? '#38bdf8' : '#e2e8f0',
                            padding: '2px 8px',
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 800
                          }}>
                            {emailSettings?.provider_type || 'LOCAL_DEV_SIMULATOR'}
                          </span>
                        </td>
                      </tr>
                      {emailSettings?.relay_url_masked && (
                        <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                          <td style={{ padding: '8px 0', color: '#94a3b8' }}>Relay Web App URL:</td>
                          <td style={{ padding: '8px 0', fontFamily: 'monospace', fontSize: 11, color: '#a5b4fc' }}>
                            {emailSettings.relay_url_masked}
                          </td>
                        </tr>
                      )}
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        <td style={{ padding: '8px 0', color: '#94a3b8' }}>Configuration State:</td>
                        <td style={{ padding: '8px 0' }}>
                          {emailSettings?.is_configured ? (
                            <span style={{ color: '#10b981', fontWeight: 700 }}>
                              ✓ Live {emailSettings.provider_type === 'GOOGLE_APPS_SCRIPT' ? 'Apps Script Relay' : 'SMTP'} Active
                            </span>
                          ) : (
                            <span style={{ color: '#f59e0b', fontWeight: 700 }}>Requires GOOGLE_APPS_SCRIPT_URL/SECRET or SMTP</span>
                          )}
                        </td>
                      </tr>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        <td style={{ padding: '8px 0', color: '#94a3b8' }}>Sender Identity:</td>
                        <td style={{ padding: '8px 0', color: '#cbd5e1' }}>{emailSettings?.sender_address}</td>
                      </tr>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        <td style={{ padding: '8px 0', color: '#94a3b8' }}>Delivery Metrics:</td>
                        <td style={{ padding: '8px 0', color: '#cbd5e1' }}>
                          <span style={{ color: '#10b981', fontWeight: 700 }}>{emailSettings?.total_sent_count || 0} Sent/Accepted</span>
                          <span style={{ margin: '0 6px', color: '#64748b' }}>·</span>
                          <span style={{ color: '#f59e0b', fontWeight: 700 }}>{emailSettings?.retryable_count || 0} In Backoff Retry</span>
                          <span style={{ margin: '0 6px', color: '#64748b' }}>·</span>
                          <span style={{ color: '#ef4444', fontWeight: 700 }}>{emailSettings?.permanent_failed_count || 0} Permanent Fails</span>
                        </td>
                      </tr>
                      {emailSettings?.last_verify_result && (
                        <tr>
                          <td style={{ padding: '8px 0', color: '#94a3b8' }}>Last Relay Verify:</td>
                          <td style={{ padding: '8px 0', fontSize: 11, color: emailSettings.last_verify_result.success ? '#10b981' : '#f59e0b' }}>
                            {emailSettings.last_verify_result.success ? '✓' : '⚠️'} {emailSettings.last_verify_result.message}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>

                  <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <button
                        onClick={handleVerifySmtp}
                        disabled={verifySmtpLoading}
                        style={{
                          background: 'rgba(56, 189, 248, 0.15)',
                          border: '1px solid rgba(56, 189, 248, 0.4)',
                          color: '#38bdf8',
                          padding: '10px 16px',
                          borderRadius: 8,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: verifySmtpLoading ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8
                        }}
                      >
                        <span>{verifySmtpLoading ? '⏳' : '🔍'}</span>
                        {verifySmtpLoading
                          ? 'Verifying Handshake...'
                          : emailSettings?.provider_type === 'GOOGLE_APPS_SCRIPT'
                          ? 'Verify Apps Script Relay'
                          : 'Verify Connection'}
                      </button>

                      <button
                        onClick={handleSendTestEmail}
                        disabled={testEmailSending}
                        style={{
                          background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                          border: 'none',
                          color: '#fff',
                          padding: '10px 18px',
                          borderRadius: 8,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: testEmailSending ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8
                        }}
                      >
                        <span>{testEmailSending ? '⏳' : '✉️'}</span>
                        {testEmailSending ? 'Dispatching...' : 'Send Test Email'}
                      </button>
                    </div>

                    {verifySmtpResult && (
                      <div style={{
                        padding: '10px 14px',
                        borderRadius: 8,
                        background: verifySmtpResult.success ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
                        border: `1px solid ${verifySmtpResult.success ? '#10b981' : '#f59e0b'}`,
                        color: verifySmtpResult.success ? '#a7f3d0' : '#fcd34d',
                        fontSize: 12
                      }}>
                        <strong>Relay Verification:</strong> {verifySmtpResult.message}
                      </div>
                    )}

                    {testEmailResult && (
                      <div style={{
                        padding: '10px 14px',
                        borderRadius: 8,
                        background: testEmailResult.success ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
                        border: `1px solid ${testEmailResult.success ? '#10b981' : '#ef4444'}`,
                        color: testEmailResult.success ? '#a7f3d0' : '#fca5a5',
                        fontSize: 12
                      }}>
                        <strong>Dispatch Test:</strong> {testEmailResult.message}
                      </div>
                    )}
                  </div>
                </div>

                {/* Setup Steps Card */}
                <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, padding: '20px' }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#fff', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>🛡️</span> Production Environment Setup
                  </div>
                  <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.6 }}>
                    <p style={{ margin: '0 0 8px 0' }}>
                      To enable live delivery from Render Free without outbound SMTP port blocking, configure the Google Apps Script Relay:
                    </p>
                    <div style={{ background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.25)', padding: '10px 12px', borderRadius: 8, fontFamily: 'monospace', fontSize: 11, marginBottom: 8, color: '#e0f2fe' }}>
                      <strong style={{ color: '#38bdf8' }}># Google Apps Script Relay (Recommended on Render Free):</strong><br />
                      EMAIL_PROVIDER=google_apps_script<br />
                      GOOGLE_APPS_SCRIPT_URL=https://script.google.com/macros/s/.../exec<br />
                      GOOGLE_APPS_SCRIPT_SECRET=&lt;your-64-char-hex-secret&gt;<br />
                      ALERT_PRIMARY_RECIPIENT=seshasaipardhiv@gmail.com
                    </div>
                    <div style={{ background: 'rgba(0,0,0,0.3)', padding: '10px 12px', borderRadius: 8, fontFamily: 'monospace', fontSize: 11, marginBottom: 8 }}>
                      # Or Standard SMTP Fallback:<br />
                      SMTP_HOST=smtp.sendgrid.net<br />
                      SMTP_PORT=587<br />
                      SMTP_USER=apikey<br />
                      SMTP_PASS=&lt;your-secret-api-key&gt;<br />
                      ALERT_FROM_EMAIL=alerts@resiliocity.in
                    </div>
                    <div style={{ background: 'rgba(0,0,0,0.3)', padding: '10px 12px', borderRadius: 8, fontFamily: 'monospace', fontSize: 11 }}>
                      # Or Gmail App Password:<br />
                      EMAIL_USER=&lt;your-gmail-address&gt;<br />
                      EMAIL_PASS=&lt;your-16-char-app-password&gt;
                    </div>
                  </div>
                </div>

                {/* Stage R13.1.3: Autonomous Red-Zone Monitoring & Poller Card */}
                <div style={{ background: 'rgba(255,59,107,0.03)', border: '1px solid rgba(255,59,107,0.25)', borderRadius: 12, padding: '20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#ff6b8b', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>🚨</span> Stage R13.1.3 — Autonomous Red-Zone Monitoring
                    </div>
                    <button
                      onClick={handleFetchAlertSnapshot}
                      disabled={snapshotLoading}
                      style={{
                        background: 'rgba(255,59,107,0.15)',
                        border: '1px solid rgba(255,59,107,0.4)',
                        color: '#ff6b8b',
                        padding: '6px 14px',
                        borderRadius: 8,
                        fontSize: 11,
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

                  <p style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.6, margin: '0 0 12px 0' }}>
                    Google Apps Script autonomously triggers <code style={{ color: '#38bdf8' }}>checkResilioRedZones()</code> every 5 minutes in Google Cloud, querying the protected snapshot endpoint over HTTPS. Any city transitioning into the <strong>RED ZONE</strong> triggers an immediate consolidated alert email to <strong style={{ color: '#38bdf8' }}>seshasaipardhiv@gmail.com</strong>.
                  </p>

                  <div style={{ background: 'rgba(0,0,0,0.35)', padding: '10px 14px', borderRadius: 8, fontFamily: 'monospace', fontSize: 11, marginBottom: 12 }}>
                    <span style={{ color: '#94a3b8' }}>Protected Endpoint:</span> <span style={{ color: '#a5b4fc' }}>GET /api/monitoring/alert-snapshot</span><br/>
                    <span style={{ color: '#94a3b8' }}>Server-to-Server Auth:</span> <span style={{ color: '#34d399' }}>X-Resilio-Monitor-Secret: CITY_ALERT_MONITOR_SECRET</span><br/>
                    <span style={{ color: '#94a3b8' }}>Apps Script Property:</span> <span style={{ color: '#fbbf24' }}>RESILIO_MONITOR_SECRET</span>
                  </div>

                  {snapshotError && (
                    <div style={{ padding: '8px 12px', background: 'rgba(239,68,68,0.15)', border: '1px solid #ef4444', borderRadius: 8, color: '#fca5a5', fontSize: 11, marginBottom: 12 }}>
                      <strong>Snapshot Error:</strong> {snapshotError}
                    </div>
                  )}

                  {snapshotData && (
                    <div style={{ background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, padding: '12px' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, textAlign: 'center', marginBottom: 10 }}>
                        <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', padding: '6px', borderRadius: 6 }}>
                          <div style={{ fontSize: 10, color: '#fca5a5' }}>RED ZONE</div>
                          <div style={{ fontSize: 16, fontWeight: 800, color: '#ef4444' }}>{snapshotData.red_zone_count}</div>
                        </div>
                        <div style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', padding: '6px', borderRadius: 6 }}>
                          <div style={{ fontSize: 10, color: '#fcd34d' }}>AMBER ZONE</div>
                          <div style={{ fontSize: 16, fontWeight: 800, color: '#f59e0b' }}>{snapshotData.amber_zone_count}</div>
                        </div>
                        <div style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', padding: '6px', borderRadius: 6 }}>
                          <div style={{ fontSize: 10, color: '#a7f3d0' }}>GREEN ZONE</div>
                          <div style={{ fontSize: 16, fontWeight: 800, color: '#10b981' }}>{snapshotData.green_zone_count}</div>
                        </div>
                        <div style={{ background: 'rgba(148,163,184,0.1)', border: '1px solid rgba(148,163,184,0.3)', padding: '6px', borderRadius: 6 }}>
                          <div style={{ fontSize: 10, color: '#cbd5e1' }}>UNKNOWN / STALE</div>
                          <div style={{ fontSize: 16, fontWeight: 800, color: '#94a3b8' }}>{snapshotData.unknown_count}</div>
                        </div>
                      </div>
                      <div style={{ fontSize: 11, color: '#94a3b8', display: 'flex', justifyContent: 'space-between' }}>
                        <span>Total Registered Municipalities: <strong style={{ color: '#fff' }}>{snapshotData.total_cities_registered}</strong></span>
                        <span>Active Red Hazards: <strong style={{ color: snapshotData.total_active_red_hazards > 0 ? '#ef4444' : '#10b981' }}>{snapshotData.total_active_red_hazards}</strong></span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Outbox Items */}
              <div>
                <h4 style={{ margin: '0 0 12px 0', fontSize: 14, fontWeight: 700, color: '#fff' }}>
                  Outbox Queue & Transmission History ({outboxItems.length})
                </h4>
                <div style={{ overflowX: 'auto', background: 'rgba(255,255,255,0.02)', borderRadius: 12, border: '1px solid rgba(255,255,255,0.06)' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.3)', color: '#94a3b8' }}>
                        <th style={{ padding: '10px 14px' }}>Recipient</th>
                        <th style={{ padding: '10px 14px' }}>Subject</th>
                        <th style={{ padding: '10px 14px' }}>Status</th>
                        <th style={{ padding: '10px 14px' }}>Error Class</th>
                        <th style={{ padding: '10px 14px' }}>Attempts</th>
                        <th style={{ padding: '10px 14px' }}>Next Retry</th>
                        <th style={{ padding: '10px 14px' }}>Diagnostics</th>
                        <th style={{ padding: '10px 14px' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {outboxItems.length === 0 ? (
                        <tr>
                          <td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                            Outbox queue is empty.
                          </td>
                        </tr>
                      ) : (
                        outboxItems.map(item => (
                          <tr key={item.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                            <td style={{ padding: '10px 14px', fontFamily: 'monospace', color: '#38bdf8' }}>{item.to}</td>
                            <td style={{ padding: '10px 14px', color: '#fff', fontWeight: 600 }}>{item.subject}</td>
                            <td style={{ padding: '10px 14px' }}>{getStatusBadge(item.status)}</td>
                            <td style={{ padding: '10px 14px', fontSize: 10, color: item.error_category === 'TRANSIENT_NETWORK_ERROR' ? '#fbbf24' : '#94a3b8', fontFamily: 'monospace' }}>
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
                                  style={{
                                    background: 'rgba(56, 189, 248, 0.15)',
                                    border: '1px solid rgba(56, 189, 248, 0.4)',
                                    color: '#38bdf8',
                                    padding: '4px 8px',
                                    borderRadius: 4,
                                    fontSize: 10,
                                    fontWeight: 700,
                                    cursor: 'pointer'
                                  }}
                                >
                                  Retry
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
            </div>
          )}

          {/* TAB 6: AUDIT TIMELINE */}
          {activeTab === 'AUDIT' && (
            <div>
              <div style={{ marginBottom: 16 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#fff' }}>Immutable Alert Audit Timeline</h3>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
                  Complete traceability of alert triggers, severity escalations, human operator acknowledgements, and resolutions.
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {auditLogs.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '36px', color: '#64748b' }}>
                    No audit events recorded yet.
                  </div>
                ) : (
                  auditLogs.map((log, i) => (
                    <div
                      key={i}
                      style={{
                        background: 'rgba(255,255,255,0.02)',
                        border: '1px solid rgba(255,255,255,0.05)',
                        borderRadius: 8,
                        padding: '10px 14px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: 12
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontFamily: 'monospace', color: '#64748b', fontSize: 11 }}>
                          {new Date(log.timestamp).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' })}
                        </span>
                        <span style={{ fontWeight: 800, color: '#38bdf8' }}>{log.event}</span>
                        <span style={{ color: '#cbd5e1' }}>{JSON.stringify(log.details)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Operator Authentication Modal */}
      {showAdminLoginModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.8)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 5000
        }}>
          <div style={{
            background: 'linear-gradient(145deg, #070e20 0%, #030611 100%)',
            border: '1px solid rgba(0, 212, 255, 0.5)',
            borderRadius: 14,
            padding: '24px',
            width: '100%',
            maxWidth: '380px',
            boxShadow: '0 24px 64px rgba(0,0,0,0.8), 0 0 30px rgba(0,212,255,0.2)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 18 }}>🛡️</span>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#fff' }}>Operator Authentication</h3>
              </div>
              <button
                onClick={() => { setShowAdminLoginModal(false); setAdminPasswordInput(''); setAdminLoginError(null); }}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 16 }}
              >
                ✕
              </button>
            </div>
            <p style={{ fontSize: 12, color: '#94a3b8', margin: '0 0 16px 0', lineHeight: 1.5 }}>
              Administrative credentials are required to acknowledge/resolve alerts, trigger polling cycles, and dispatch email tests.
            </p>
            <form onSubmit={handleAdminLogin}>
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', fontSize: 11, color: '#94a3b8', marginBottom: 4, fontWeight: 600 }}>Username</label>
                <input
                  type="text"
                  value={adminUsernameInput}
                  onChange={e => setAdminUsernameInput(e.target.value)}
                  placeholder="Enter administrator username"
                  style={{ width: '100%', boxSizing: 'border-box', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 6, padding: '8px 10px', color: '#fff', fontSize: 12 }}
                />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 11, color: '#94a3b8', marginBottom: 4, fontWeight: 600 }}>Password</label>
                <input
                  type="password"
                  value={adminPasswordInput}
                  onChange={e => setAdminPasswordInput(e.target.value)}
                  placeholder="Enter administrator password"
                  style={{ width: '100%', boxSizing: 'border-box', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 6, padding: '8px 10px', color: '#fff', fontSize: 12 }}
                />
              </div>
              {adminLoginError && (
                <div style={{ marginBottom: 12, color: '#fca5a5', fontSize: 12, background: 'rgba(239,68,68,0.15)', border: '1px solid #ef4444', padding: '8px 10px', borderRadius: 6 }}>
                  {adminLoginError}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => { setShowAdminLoginModal(false); setAdminPasswordInput(''); setAdminLoginError(null); }}
                  style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', color: '#cbd5e1', padding: '8px 14px', borderRadius: 6, fontSize: 12, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adminLoginLoading}
                  style={{ background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)', border: 'none', color: '#fff', padding: '8px 16px', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                >
                  {adminLoginLoading ? 'Verifying...' : 'Unlock Operator Session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default LiveMonitoringDashboard;
