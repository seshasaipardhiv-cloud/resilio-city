import { useState, useEffect } from 'react';
import axios from 'axios';

import { API } from '../utils/api';
import { AdminHazardMonitoring } from '../components/admin/AdminHazardMonitoring';

interface Props {
  token: string;
  onLogout: () => void;
  onGoToCity: (cityId: string, cityName: string) => void;
}

export type PetitionStatusType =
  | 'SUBMITTED'
  | 'PROVISIONING'
  | 'READY'
  | 'REVIEW_REQUIRED'
  | 'rejected'
  | 'pending'
  | 'accepted'
  | 'failed';

export interface Petition {
  id: string;
  user_name: string;
  user_email: string;
  user_phone?: string;
  city_name: string;
  state: string;
  country: string;
  district?: string;
  subdistrict_id?: number;
  subdistrict_name?: string;
  latitude?: number;
  longitude?: number;
  source_id?: string;
  source_version?: string;
  canonical_place_id?: string;
  place_type?: string;
  geographical_status?: string;
  admin_notes?: string;
  reason: string;
  status: PetitionStatusType;
  admin_comment?: string;
  created_at: string;
  resolved_at?: string;
  city_id?: string;
  provisioning_phase?: string;
  provisioning_status?: 'IDLE' | 'PROVISIONING' | 'READY' | 'FAILED' | 'REVIEW_REQUIRED';
  provisioning_progress?: number;
  provisioning_logs?: string[];
  boundary_status?: string;
  boundary_source?: string;
  boundary_hash?: string;
  road_network_status?: string;
  road_count?: number;
  inside_count?: number;
  crossing_count?: number;
  outside_count?: number;
  city_readiness?: string;
  municipality_name?: string;
  validation_report?: any;
}

export default function AdminDashboard({ token, onLogout, onGoToCity }: Props) {
  const [activeSection, setActiveSection] = useState<'PETITIONS' | 'HAZARD_MONITORING'>('PETITIONS');
  const [petitions, setPetitions] = useState<Petition[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'SUBMITTED' | 'PROVISIONING' | 'READY' | 'REVIEW_REQUIRED' | 'rejected'>('all');
  const [actionPetition, setActionPetition] = useState<Petition | null>(null);
  const [actionType, setActionType] = useState<'accept' | 'reject' | 'approve-geography' | 'request-correction' | null>(null);
  const [adminComment, setAdminComment] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [selectedLogsPetition, setSelectedLogsPetition] = useState<Petition | null>(null);

  const authHeaders = { headers: { Authorization: `Bearer ${token}` } };

  const isSubmitted = (s: string) => s === 'SUBMITTED' || s === 'pending';
  const isProvisioning = (s: string) => s === 'PROVISIONING' || s === 'provisioning';
  const isReady = (s: string) => s === 'READY' || s === 'accepted' || s === 'verified';
  const isReviewRequired = (s: string) => s === 'REVIEW_REQUIRED';
  const isRejected = (s: string) => s === 'rejected' || s === 'failed';

  const fetchPetitions = async () => {
    try {
      const { data } = await axios.get(`${API}/petitions`, authHeaders);
      if (data.success) {
        setPetitions(data.petitions);
      }
    } catch (e) {
      console.error('Failed to load petitions:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPetitions();
  }, []);

  // Auto-poll every 1.5s when any petition is currently PROVISIONING
  useEffect(() => {
    const hasProvisioning = petitions.some(p => isProvisioning(p.status));
    if (!hasProvisioning) return;

    const interval = setInterval(async () => {
      try {
        const { data } = await axios.get(`${API}/petitions`, authHeaders);
        if (data.success) {
          setPetitions(data.petitions);
        }
      } catch (err) {
        console.warn('Auto-poll error:', err);
      }
    }, 1500);

    return () => clearInterval(interval);
  }, [petitions, token]);

  const handleAction = async () => {
    if (!actionPetition || !actionType) return;
    setActionLoading(true);
    setActionMsg('');
    try {
      const url = `${API}/petitions/${actionPetition.id}/${actionType}`;
      const { data } = await axios.post(url, { admin_comment: adminComment }, authHeaders);
      if (data.success) {
        setActionMsg(data.message);
        
        // Optimistically update local state
        if (actionType === 'accept') {
          setPetitions(prev => prev.map(p => {
            if (p.id === actionPetition.id) {
              return {
                ...p,
                status: 'PROVISIONING',
                provisioning_status: 'PROVISIONING',
                provisioning_phase: 'CITY REQUEST ACCEPTED',
                provisioning_progress: 10,
                boundary_status: 'ACQUIRING',
                road_network_status: 'PENDING',
                city_readiness: 'PROVISIONING'
              };
            }
            return p;
          }));
        } else if (actionType === 'approve-geography') {
          setPetitions(prev => prev.map(p => {
            if (p.id === actionPetition.id) {
              return {
                ...p,
                geographical_status: 'VERIFIED',
                admin_comment: adminComment || p.admin_comment
              };
            }
            return p;
          }));
        } else if (actionType === 'request-correction') {
          setPetitions(prev => prev.map(p => {
            if (p.id === actionPetition.id) {
              return {
                ...p,
                geographical_status: 'NEEDS_CORRECTION',
                status: 'pending',
                admin_comment: adminComment
              };
            }
            return p;
          }));
        }

        await fetchPetitions();
        setTimeout(() => {
          setActionPetition(null);
          setActionType(null);
          setAdminComment('');
          setActionMsg('');
        }, 1200);
      } else {
        setActionMsg(data.message || 'Action failed');
      }
    } catch (e: any) {
      setActionMsg(e?.response?.data?.message || 'Action failed. Check admin permissions.');
    } finally {
      setActionLoading(false);
    }
  };

  const stats = {
    total: petitions.length,
    submitted: petitions.filter(p => isSubmitted(p.status)).length,
    provisioning: petitions.filter(p => isProvisioning(p.status)).length,
    ready: petitions.filter(p => isReady(p.status)).length,
    review_required: petitions.filter(p => isReviewRequired(p.status)).length,
    rejected: petitions.filter(p => isRejected(p.status)).length,
  };

  const filtered = petitions.filter(p => {
    if (filter === 'all') return true;
    if (filter === 'SUBMITTED') return isSubmitted(p.status);
    if (filter === 'PROVISIONING') return isProvisioning(p.status);
    if (filter === 'READY') return isReady(p.status);
    if (filter === 'REVIEW_REQUIRED') return isReviewRequired(p.status);
    if (filter === 'rejected') return isRejected(p.status);
    return true;
  });

  const getStatusBadge = (p: Petition) => {
    if (isReady(p.status)) {
      return {
        label: 'READY',
        icon: '✅',
        color: '#00ff9d',
        bg: 'rgba(0,255,157,0.12)',
        border: 'rgba(0,255,157,0.4)'
      };
    }
    if (isProvisioning(p.status)) {
      return {
        label: `PROVISIONING (${p.provisioning_progress || 10}%)`,
        icon: '⚙️',
        color: '#00d4ff',
        bg: 'rgba(0,212,255,0.12)',
        border: 'rgba(0,212,255,0.4)'
      };
    }
    if (isReviewRequired(p.status)) {
      return {
        label: 'REVIEW REQUIRED',
        icon: '⚠️',
        color: '#ff9100',
        bg: 'rgba(255,145,0,0.12)',
        border: 'rgba(255,145,0,0.4)'
      };
    }
    if (isRejected(p.status)) {
      return {
        label: 'REJECTED',
        icon: '❌',
        color: '#ff3b6b',
        bg: 'rgba(255,59,107,0.12)',
        border: 'rgba(255,59,107,0.4)'
      };
    }
    return {
      label: 'SUBMITTED',
      icon: '⏳',
      color: '#ffd700',
      bg: 'rgba(255,215,0,0.12)',
      border: 'rgba(255,215,0,0.4)'
    };
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 300, overflowY: 'auto',
      background: 'linear-gradient(180deg, #020508 0%, #030814 100%)',
      fontFamily: 'Space Grotesk, sans-serif',
      color: '#e0e8f0'
    }}>
      {/* Header */}
      <div style={{
        position: 'sticky', top: 0, zIndex: 10,
        background: 'rgba(2,6,15,0.95)', backdropFilter: 'blur(20px)',
        borderBottom: '1px solid rgba(255,140,0,0.2)',
        padding: '16px 36px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ fontWeight: 900, fontSize: 22, background: 'linear-gradient(90deg, #ff8c00, #ffd700)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', letterSpacing: 2 }}>
            🏙️ RESILIO CITY
          </div>
          <div style={{ height: 24, width: 1, background: 'rgba(255,140,0,0.3)' }} />
          <div style={{ fontSize: 14, fontWeight: 700, color: 'rgba(255,200,100,0.8)', letterSpacing: 1 }}>🛡️ Municipal Admin Portal</div>
        </div>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <div style={{ fontSize: 12, color: 'rgba(200,160,80,0.7)' }}>
            Logged in as <span style={{ color: '#ffd700', fontWeight: 700 }}>Administrator</span>
          </div>
          <button onClick={onLogout} style={{
            background: 'rgba(255,59,107,0.1)', border: '1px solid rgba(255,59,107,0.3)',
            borderRadius: 10, padding: '8px 16px', color: '#ff6b8a',
            fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 13, cursor: 'pointer',
            transition: 'all 0.2s'
          }}>Logout</button>
        </div>
      </div>

      {/* Top Navigation Tabs */}
      <div style={{
        background: 'rgba(10,16,30,0.85)',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
        padding: '0 36px',
        display: 'flex',
        gap: 12
      }}>
        <button
          id="admin-tab-petitions"
          onClick={() => setActiveSection('PETITIONS')}
          style={{
            padding: '14px 20px',
            background: 'transparent',
            border: 'none',
            borderBottom: activeSection === 'PETITIONS' ? '3px solid #ff8c00' : '3px solid transparent',
            color: activeSection === 'PETITIONS' ? '#ffd700' : 'rgba(180,190,210,0.7)',
            fontFamily: 'Space Grotesk, sans-serif',
            fontWeight: 800,
            fontSize: 14,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            transition: 'all 0.2s'
          }}
        >
          <span>🏙️</span> City Petitions & Universal Provisioning
        </button>

        <button
          id="admin-tab-hazard-monitoring"
          onClick={() => setActiveSection('HAZARD_MONITORING')}
          style={{
            padding: '14px 20px',
            background: 'transparent',
            border: 'none',
            borderBottom: activeSection === 'HAZARD_MONITORING' ? '3px solid #00d4ff' : '3px solid transparent',
            color: activeSection === 'HAZARD_MONITORING' ? '#00d4ff' : 'rgba(180,190,210,0.7)',
            fontFamily: 'Space Grotesk, sans-serif',
            fontWeight: 800,
            fontSize: 14,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            transition: 'all 0.2s'
          }}
        >
          <span>🚨</span> Multi-Hazard Risk Monitoring
          <span style={{
            fontSize: 10,
            padding: '2px 8px',
            borderRadius: 10,
            background: 'rgba(0,212,255,0.15)',
            border: '1px solid rgba(0,212,255,0.4)',
            color: '#00d4ff',
            fontWeight: 700
          }}>
            CONTROL ROOM
          </span>
        </button>
      </div>

      <div style={{ padding: '32px 36px', maxWidth: 1280, margin: '0 auto' }}>
        {activeSection === 'HAZARD_MONITORING' ? (
          <AdminHazardMonitoring token={token} />
        ) : (
          <>
            {/* Title Banner */}
            <div style={{ marginBottom: 28 }}>
              <h1 style={{ margin: 0, fontSize: 26, fontWeight: 900, color: '#fff' }}>
                National Digital Twin · City Petition Management
              </h1>
          <p style={{ margin: '6px 0 0', fontSize: 14, color: 'rgba(180,190,210,0.6)' }}>
            Review submitted petitions, trigger the universal provisioning pipeline, and audit verified municipal boundaries.
          </p>
        </div>

        {/* Stats row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 14, marginBottom: 28 }}>
          {[
            { label: 'Total Petitions', val: stats.total, color: '#00d4ff', icon: '📋' },
            { label: 'Submitted', val: stats.submitted, color: '#ffd700', icon: '⏳' },
            { label: 'Provisioning', val: stats.provisioning, color: '#38bdf8', icon: '⚙️' },
            { label: 'Ready', val: stats.ready, color: '#00ff9d', icon: '✅' },
            { label: 'Review Req.', val: stats.review_required, color: '#ff9100', icon: '⚠️' },
            { label: 'Rejected', val: stats.rejected, color: '#ff3b6b', icon: '❌' },
          ].map(s => (
            <div key={s.label} style={{
              background: 'rgba(10,16,30,0.6)',
              border: `1px solid ${s.color}25`,
              borderRadius: 14, padding: '16px 20px', position: 'relative', overflow: 'hidden'
            }}>
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, transparent, ${s.color}80, transparent)` }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontSize: 11, color: 'rgba(180,180,200,0.6)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4, fontWeight: 700 }}>{s.label}</div>
                  <div style={{ fontSize: 28, fontWeight: 900, color: s.color }}>{s.val}</div>
                </div>
                <div style={{ fontSize: 24, opacity: 0.8 }}>{s.icon}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Filter tabs */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 24, flexWrap: 'wrap' }}>
          {([
            { id: 'all', label: 'All Petitions', icon: '📋' },
            { id: 'SUBMITTED', label: 'Submitted', icon: '⏳' },
            { id: 'PROVISIONING', label: 'Provisioning', icon: '⚙️' },
            { id: 'READY', label: 'Ready', icon: '✅' },
            { id: 'REVIEW_REQUIRED', label: 'Review Required', icon: '⚠️' },
            { id: 'rejected', label: 'Rejected', icon: '❌' }
          ] as const).map(f => (
            <button key={f.id} onClick={() => setFilter(f.id)} style={{
              padding: '8px 18px', borderRadius: 20, border: 'none', cursor: 'pointer',
              background: filter === f.id ? 'rgba(255,140,0,0.2)' : 'rgba(255,255,255,0.04)',
              color: filter === f.id ? '#ffd700' : 'rgba(180,180,200,0.6)',
              fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 13,
              borderLeft: filter === f.id ? '2px solid #ff8c00' : '2px solid transparent',
              transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: 6
            }}>
              <span>{f.icon}</span> {f.label}
            </button>
          ))}
        </div>

        {/* Petitions list */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: 60, color: 'rgba(180,180,200,0.5)' }}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>⏳</div>
            Loading petitions...
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 60, color: 'rgba(180,180,200,0.4)', background: 'rgba(10,16,30,0.4)', borderRadius: 16, border: '1px solid rgba(255,255,255,0.05)' }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>📭</div>
            <div style={{ fontWeight: 700, fontSize: 18 }}>No {filter !== 'all' ? filter.replace('_', ' ') : ''} petitions found</div>
            <div style={{ fontSize: 13, marginTop: 8 }}>Petitions submitted by citizens will appear here.</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {filtered.map(p => {
              const badge = getStatusBadge(p);
              const submitted = isSubmitted(p.status);
              const provisioning = isProvisioning(p.status);
              const ready = isReady(p.status);
              const reviewReq = isReviewRequired(p.status);

              return (
                <div key={p.id} style={{
                  background: 'rgba(10,18,34,0.85)', border: `1px solid ${badge.border}`,
                  borderRadius: 18, overflow: 'hidden',
                  boxShadow: '0 4px 24px rgba(0,0,0,0.4)',
                  transition: 'border 0.2s'
                }}>
                  {/* Status Top Bar */}
                  <div style={{ height: 3, background: `linear-gradient(90deg, transparent, ${badge.color}, transparent)` }} />

                  <div style={{ padding: '24px' }}>
                    {/* Top Row: City info + Status Badge + Actions */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 16 }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
                          <div style={{ fontWeight: 900, fontSize: 22, color: '#ffd700', letterSpacing: 0.5 }}>
                            🗺️ {p.city_name}
                          </div>
                          {p.municipality_name && p.municipality_name !== p.city_name && (
                            <div style={{ fontSize: 13, color: '#38bdf8', fontWeight: 600, background: 'rgba(56,189,248,0.1)', padding: '2px 8px', borderRadius: 6 }}>
                              🏛️ {p.municipality_name}
                            </div>
                          )}
                          <div style={{ fontSize: 13, color: 'rgba(180,180,200,0.7)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span>{p.subdistrict_name ? `${p.subdistrict_name}, ` : ''}{p.district ? `${p.district}, ` : ''}{p.state}, {p.country}</span>
                            {p.canonical_place_id && (
                              <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#00d4ff', background: 'rgba(0,212,255,0.1)', padding: '2px 6px', borderRadius: 4, border: '1px solid rgba(0,212,255,0.3)' }}>
                                {p.canonical_place_id}
                              </span>
                            )}
                            {p.place_type && (
                              <span style={{ fontSize: 10, fontWeight: 800, color: '#38bdf8', background: 'rgba(56,189,248,0.12)', padding: '1px 6px', borderRadius: 4 }}>
                                {p.place_type}
                              </span>
                            )}
                            {p.geographical_status && (
                              <span style={{
                                fontSize: 10, fontWeight: 800, padding: '1px 6px', borderRadius: 4,
                                background: p.geographical_status === 'VERIFIED' ? 'rgba(0,255,157,0.15)' : 'rgba(255,145,0,0.15)',
                                color: p.geographical_status === 'VERIFIED' ? '#00ff9d' : '#ff9100',
                                border: `1px solid ${p.geographical_status === 'VERIFIED' ? '#00ff9d' : '#ff9100'}`
                              }}>
                                GEO: {p.geographical_status}
                              </span>
                            )}
                          </div>
                          <div style={{
                            background: badge.bg, border: `1px solid ${badge.border}`,
                            borderRadius: 20, padding: '3px 12px', fontSize: 11, fontWeight: 800,
                            color: badge.color, textTransform: 'uppercase', letterSpacing: 1,
                            display: 'flex', alignItems: 'center', gap: 6
                          }}>
                            <span>{badge.icon}</span> {badge.label}
                          </div>
                        </div>

                        {/* Petitioner metadata */}
                        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13, color: 'rgba(180,190,210,0.75)', marginBottom: 8 }}>
                          <span>👤 Submitted by: <strong style={{ color: '#ffb347' }}>{p.user_name}</strong></span>
                          <span>📧 {p.user_email}</span>
                          {p.user_phone && <span>📱 {p.user_phone}</span>}
                          <span>🆔 Petition: <code style={{ color: '#38bdf8' }}>{p.id}</code></span>
                          {p.city_id && <span>🏙️ City ID: <code style={{ color: '#00ff9d' }}>{p.city_id}</code></span>}
                        </div>

                        {/* Reason */}
                        <div style={{ fontSize: 13, color: 'rgba(210,220,240,0.85)', background: 'rgba(255,140,0,0.04)', border: '1px solid rgba(255,140,0,0.12)', borderRadius: 8, padding: '10px 14px', lineHeight: 1.5 }}>
                          <strong>Justification:</strong> {p.reason}
                        </div>
                      </div>

                      {/* Action buttons on Top-Right */}
                      <div style={{ display: 'flex', gap: 10, flexShrink: 0, flexWrap: 'wrap', alignItems: 'center' }}>
                        {submitted && (
                          <>
                            <button
                              id={`accept-btn-${p.id}`}
                              onClick={() => { setActionPetition(p); setActionType('accept'); setAdminComment(''); }}
                              style={{
                                background: 'rgba(0,255,157,0.15)', border: '1px solid rgba(0,255,157,0.5)',
                                borderRadius: 10, padding: '10px 22px', color: '#00ff9d',
                                fontFamily: 'Space Grotesk', fontWeight: 800, fontSize: 13, cursor: 'pointer',
                                transition: 'all 0.2s', boxShadow: '0 0 15px rgba(0,255,157,0.15)'
                              }}
                              onMouseEnter={e => e.currentTarget.style.background = 'rgba(0,255,157,0.25)'}
                              onMouseLeave={e => e.currentTarget.style.background = 'rgba(0,255,157,0.15)'}
                            >
                              ✅ Accept Petition
                            </button>
                            <button
                              id={`reject-btn-${p.id}`}
                              onClick={() => { setActionPetition(p); setActionType('reject'); setAdminComment(''); }}
                              style={{
                                background: 'rgba(255,59,107,0.1)', border: '1px solid rgba(255,59,107,0.3)',
                                borderRadius: 10, padding: '10px 18px', color: '#ff6b8a',
                                fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 13, cursor: 'pointer',
                                transition: 'all 0.2s'
                              }}
                              onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,59,107,0.2)'}
                              onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,59,107,0.1)'}
                            >
                              ❌ Reject
                            </button>
                          </>
                        )}

                        {provisioning && (
                          <div style={{
                            display: 'flex', alignItems: 'center', gap: 8,
                            background: 'rgba(0,212,255,0.1)', border: '1px solid rgba(0,212,255,0.3)',
                            borderRadius: 10, padding: '10px 18px', color: '#00d4ff',
                            fontSize: 13, fontWeight: 700
                          }}>
                            <span style={{ animation: 'spin 1.5s linear infinite', display: 'inline-block' }}>⚙️</span>
                            <span>Provisioning ({p.provisioning_progress || 10}%)...</span>
                          </div>
                        )}

                        {ready && p.city_id && (
                          <button
                            id={`view-city-btn-${p.city_id}`}
                            onClick={() => onGoToCity(p.city_id!, p.city_name)}
                            style={{
                              background: 'rgba(0,212,255,0.15)', border: '1px solid rgba(0,212,255,0.5)',
                              borderRadius: 10, padding: '10px 22px', color: '#00d4ff',
                              fontFamily: 'Space Grotesk', fontWeight: 800, fontSize: 13, cursor: 'pointer',
                              transition: 'all 0.2s', boxShadow: '0 0 15px rgba(0,212,255,0.15)'
                            }}
                            onMouseEnter={e => e.currentTarget.style.background = 'rgba(0,212,255,0.25)'}
                            onMouseLeave={e => e.currentTarget.style.background = 'rgba(0,212,255,0.15)'}
                          >
                            🗺️ View City in Twin
                          </button>
                        )}

                        {reviewReq && (
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            <div style={{
                              background: 'rgba(255,145,0,0.15)', border: '1px solid rgba(255,145,0,0.4)',
                              borderRadius: 8, padding: '6px 10px', color: '#ff9100',
                              fontSize: 11, fontWeight: 800
                            }}>
                              ⚠️ Review Required
                            </div>
                            <button
                              id={`approve-geo-btn-${p.id}`}
                              onClick={() => { setActionPetition(p); setActionType('approve-geography'); setAdminComment('Geographical hierarchy and sovereign Indian coordinates verified by administrator.'); }}
                              style={{
                                background: 'rgba(0,255,157,0.15)', border: '1px solid rgba(0,255,157,0.5)',
                                borderRadius: 8, padding: '8px 14px', color: '#00ff9d',
                                fontFamily: 'Space Grotesk', fontWeight: 800, fontSize: 12, cursor: 'pointer',
                                transition: 'all 0.2s', boxShadow: '0 0 10px rgba(0,255,157,0.15)'
                              }}
                              onMouseEnter={e => e.currentTarget.style.background = 'rgba(0,255,157,0.25)'}
                              onMouseLeave={e => e.currentTarget.style.background = 'rgba(0,255,157,0.15)'}
                            >
                              ✓ Approve Geography
                            </button>
                            <button
                              id={`request-correction-btn-${p.id}`}
                              onClick={() => { setActionPetition(p); setActionType('request-correction'); setAdminComment(''); }}
                              style={{
                                background: 'rgba(255,140,0,0.15)', border: '1px solid rgba(255,140,0,0.5)',
                                borderRadius: 8, padding: '8px 14px', color: '#ffa726',
                                fontFamily: 'Space Grotesk', fontWeight: 800, fontSize: 12, cursor: 'pointer',
                                transition: 'all 0.2s'
                              }}
                              onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,140,0,0.25)'}
                              onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,140,0,0.15)'}
                            >
                              💬 Request Correction
                            </button>
                            <button
                              id={`reject-geo-btn-${p.id}`}
                              onClick={() => { setActionPetition(p); setActionType('reject'); setAdminComment(''); }}
                              style={{
                                background: 'rgba(255,59,107,0.1)', border: '1px solid rgba(255,59,107,0.3)',
                                borderRadius: 8, padding: '8px 12px', color: '#ff6b8a',
                                fontFamily: 'Space Grotesk', fontWeight: 700, fontSize: 12, cursor: 'pointer'
                              }}
                              onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,59,107,0.2)'}
                              onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,59,107,0.1)'}
                            >
                              ❌ Reject
                            </button>
                          </div>
                        )}

                        {p.provisioning_logs && p.provisioning_logs.length > 0 && (
                          <button
                            onClick={() => setSelectedLogsPetition(p)}
                            style={{
                              background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.15)',
                              borderRadius: 10, padding: '8px 12px', color: 'rgba(200,210,230,0.8)',
                              fontFamily: 'Space Grotesk', fontSize: 12, cursor: 'pointer'
                            }}
                          >
                            📜 Logs ({p.provisioning_logs.length})
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Progress Bar (Visible during PROVISIONING) */}
                    {provisioning && (
                      <div style={{ marginBottom: 16 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#38bdf8', marginBottom: 6, fontWeight: 700 }}>
                          <span>Current Phase: {p.provisioning_phase || 'ACQUIRING DATA'}</span>
                          <span>{p.provisioning_progress || 10}%</span>
                        </div>
                        <div style={{ height: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 3, overflow: 'hidden' }}>
                          <div style={{
                            height: '100%', width: `${p.provisioning_progress || 10}%`,
                            background: 'linear-gradient(90deg, #00d4ff, #00ff9d)',
                            transition: 'width 0.4s ease'
                          }} />
                        </div>
                      </div>
                    )}

                    {/* 4 REQUIRED METRIC STATUS CARDS */}
                    <div style={{
                      display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                      gap: 12, marginTop: 16, paddingTop: 16, borderTop: '1px solid rgba(255,255,255,0.08)'
                    }}>
                      {/* Metric 1: Provisioning Status */}
                      <div style={{
                        background: 'rgba(15,23,42,0.6)', border: '1px solid rgba(255,255,255,0.06)',
                        borderRadius: 12, padding: '12px 16px'
                      }}>
                        <div style={{ fontSize: 11, textTransform: 'uppercase', color: 'rgba(180,190,210,0.5)', fontWeight: 700, letterSpacing: 1, marginBottom: 4 }}>
                          1. Provisioning Status
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 800, color: provisioning ? '#00d4ff' : (ready ? '#00ff9d' : (reviewReq ? '#ff9100' : '#ffd700')) }}>
                          {p.provisioning_phase || (ready ? 'CITY READY' : (provisioning ? 'PROVISIONING' : (submitted ? 'SUBMITTED' : 'IDLE')))}
                        </div>
                        <div style={{ fontSize: 12, color: 'rgba(180,190,210,0.6)', marginTop: 4 }}>
                          Progress: {p.provisioning_progress !== undefined ? `${p.provisioning_progress}%` : (ready ? '100%' : '0%')}
                        </div>
                      </div>

                      {/* Metric 2: Boundary Status */}
                      <div style={{
                        background: 'rgba(15,23,42,0.6)', border: '1px solid rgba(255,255,255,0.06)',
                        borderRadius: 12, padding: '12px 16px'
                      }}>
                        <div style={{ fontSize: 11, textTransform: 'uppercase', color: 'rgba(180,190,210,0.5)', fontWeight: 700, letterSpacing: 1, marginBottom: 4 }}>
                          2. Boundary Status
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 800, color: p.boundary_status === 'VALIDATED' ? '#00ff9d' : (p.boundary_status === 'REVIEW_REQUIRED' ? '#ff9100' : '#ffd700') }}>
                          {p.boundary_status || (ready ? 'VALIDATED' : (provisioning ? 'ACQUIRING' : 'PENDING'))}
                        </div>
                        <div style={{ fontSize: 12, color: 'rgba(180,190,210,0.6)', marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          Source: {p.boundary_source || (ready ? 'Official Government / OSM' : '5-Tier Provider Chain')}
                        </div>
                        {p.boundary_hash && (
                          <div style={{ fontSize: 11, color: '#38bdf8', marginTop: 2, fontFamily: 'monospace' }} title={p.boundary_hash}>
                            Hash: {p.boundary_hash.substring(0, 14)}...
                          </div>
                        )}
                      </div>

                      {/* Metric 3: Road Network Status */}
                      <div style={{
                        background: 'rgba(15,23,42,0.6)', border: '1px solid rgba(255,255,255,0.06)',
                        borderRadius: 12, padding: '12px 16px'
                      }}>
                        <div style={{ fontSize: 11, textTransform: 'uppercase', color: 'rgba(180,190,210,0.5)', fontWeight: 700, letterSpacing: 1, marginBottom: 4 }}>
                          3. Road Network Status
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 800, color: p.road_network_status === 'VALIDATED' ? '#00ff9d' : (p.road_network_status === 'FAILED' ? '#ff3b6b' : '#ffd700') }}>
                          {p.road_network_status || (ready ? 'VALIDATED' : (provisioning ? 'PROCESSING' : 'PENDING'))}
                        </div>
                        <div style={{ fontSize: 12, color: 'rgba(180,190,210,0.6)', marginTop: 4 }}>
                          Road Count: <strong style={{ color: '#fff' }}>{p.road_count !== undefined ? p.road_count : (ready ? 'Contained' : 'Pending')}</strong>
                        </div>
                        {p.inside_count !== undefined && (
                          <div style={{ fontSize: 11, color: 'rgba(180,190,210,0.5)', marginTop: 2 }}>
                            {p.inside_count} inside · {p.crossing_count || 0} crossing · {p.outside_count || 0} pruned
                          </div>
                        )}
                      </div>

                      {/* Metric 4: City Readiness */}
                      <div style={{
                        background: 'rgba(15,23,42,0.6)', border: '1px solid rgba(255,255,255,0.06)',
                        borderRadius: 12, padding: '12px 16px'
                      }}>
                        <div style={{ fontSize: 11, textTransform: 'uppercase', color: 'rgba(180,190,210,0.5)', fontWeight: 700, letterSpacing: 1, marginBottom: 4 }}>
                          4. City Readiness
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 800, color: ready ? '#00ff9d' : (reviewReq ? '#ff9100' : (provisioning ? '#00d4ff' : '#ffd700')) }}>
                          {p.city_readiness || (ready ? 'READY (EXPLORABLE)' : (reviewReq ? 'REVIEW REQUIRED' : (provisioning ? 'PROVISIONING' : 'NOT READY')))}
                        </div>
                        <div style={{ fontSize: 12, color: 'rgba(180,190,210,0.6)', marginTop: 4 }}>
                          {ready ? 'Available in National Twin' : (reviewReq ? 'Awaiting Geo Confirmation' : 'Pending Ingestion')}
                        </div>
                      </div>
                    </div>

                    {/* Footer Info */}
                    <div style={{ fontSize: 11, color: 'rgba(150,160,180,0.4)', marginTop: 14, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <span>Submitted: {new Date(p.created_at).toLocaleString()}</span>
                      {p.resolved_at && <span>Accepted/Resolved: {new Date(p.resolved_at).toLocaleString()}</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
          </>
        )}
      </div>

      {/* Action Confirmation Modal */}
      {actionPetition && actionType && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 400,
          background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(10px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20
        }}>
          <div style={{
            background: 'rgba(8,14,28,0.99)',
            border: `1px solid ${actionType === 'accept' || actionType === 'approve-geography' ? 'rgba(0,255,157,0.4)' : actionType === 'request-correction' ? 'rgba(255,145,0,0.4)' : 'rgba(255,59,107,0.4)'}`,
            borderRadius: 20, padding: '32px', maxWidth: 500, width: '100%',
            boxShadow: `0 0 60px ${actionType === 'accept' || actionType === 'approve-geography' ? 'rgba(0,255,100,0.15)' : actionType === 'request-correction' ? 'rgba(255,145,0,0.15)' : 'rgba(255,59,107,0.15)'}`
          }}>
            <div style={{
              fontWeight: 900, fontSize: 22,
              color: actionType === 'accept' || actionType === 'approve-geography' ? '#00ff9d' : actionType === 'request-correction' ? '#ffa726' : '#ff6b8a',
              marginBottom: 8
            }}>
              {actionType === 'accept' ? '✅ Accept & Provision City' :
               actionType === 'approve-geography' ? '✓ Approve Geographical Review' :
               actionType === 'request-correction' ? '💬 Request Geographical Correction' :
               '❌ Reject Petition'}
            </div>
            <div style={{ fontSize: 14, color: 'rgba(180,190,210,0.8)', marginBottom: 20, lineHeight: 1.5 }}>
              {actionType === 'accept'
                ? `Accepting will initiate the autonomous City Provisioning Pipeline for "${actionPetition.city_name}" (${actionPetition.state}, ${actionPetition.country}). It will resolve the authoritative municipal boundary, ingest the road network, validate containment, and compile the city package.`
                : actionType === 'approve-geography'
                ? `Approving geography will verify "${actionPetition.city_name}" (${actionPetition.canonical_place_id || 'India'}) as an official sovereign Indian administrative entity and mark its geographical status as VERIFIED.`
                : actionType === 'request-correction'
                ? `Requesting correction will notify ${actionPetition.user_email} to re-check the administrative hierarchy, district, or place name in the Resilio City portal.`
                : `Rejecting will notify ${actionPetition.user_email} that this petition was not approved.`}
            </div>

            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'rgba(180,190,210,0.7)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
                Admin Note {actionType === 'request-correction' ? '(Required)' : '(Optional)'}
              </label>
              <textarea
                value={adminComment} onChange={e => setAdminComment(e.target.value)}
                rows={3}
                placeholder={
                  actionType === 'request-correction'
                    ? "Explain what needs correction (e.g. 'Please select the correct district under Maharashtra')..."
                    : "Add an administrative resolution comment..."
                }
                style={{
                  width: '100%', background: 'rgba(10,20,40,0.8)',
                  border: '1px solid rgba(255,140,0,0.25)', borderRadius: 10,
                  padding: '10px 14px', color: '#fff', fontFamily: 'Space Grotesk',
                  fontSize: 13, outline: 'none', resize: 'vertical', boxSizing: 'border-box'
                }}
              />
            </div>

            {actionMsg && (
              <div style={{
                background: actionMsg.includes('failed') || actionMsg.includes('Error') ? 'rgba(255,59,107,0.1)' : 'rgba(0,255,157,0.1)',
                border: `1px solid ${actionMsg.includes('failed') || actionMsg.includes('Error') ? 'rgba(255,59,107,0.3)' : 'rgba(0,255,157,0.3)'}`,
                borderRadius: 10, padding: '10px 14px',
                color: actionMsg.includes('failed') || actionMsg.includes('Error') ? '#ff6b8a' : '#00ff9d',
                fontSize: 13, marginBottom: 16
              }}>
                {actionMsg}
              </div>
            )}

            <div style={{ display: 'flex', gap: 12 }}>
              <button
                id="confirm-action-btn"
                onClick={handleAction}
                disabled={actionLoading || (actionType === 'request-correction' && !adminComment.trim())}
                style={{
                  flex: 1, padding: '14px',
                  background: actionType === 'accept' || actionType === 'approve-geography' ? 'rgba(0,255,157,0.15)' : actionType === 'request-correction' ? 'rgba(255,140,0,0.15)' : 'rgba(255,59,107,0.15)',
                  border: `1px solid ${actionType === 'accept' || actionType === 'approve-geography' ? 'rgba(0,255,157,0.5)' : actionType === 'request-correction' ? 'rgba(255,140,0,0.5)' : 'rgba(255,59,107,0.5)'}`,
                  borderRadius: 12,
                  color: actionType === 'accept' || actionType === 'approve-geography' ? '#00ff9d' : actionType === 'request-correction' ? '#ffa726' : '#ff6b8a',
                  fontFamily: 'Space Grotesk', fontWeight: 800, fontSize: 14,
                  cursor: (actionLoading || (actionType === 'request-correction' && !adminComment.trim())) ? 'not-allowed' : 'pointer',
                  opacity: (actionType === 'request-correction' && !adminComment.trim()) ? 0.6 : 1,
                  transition: 'all 0.2s'
                }}
              >
                {actionLoading ? '⏳ Transmitting Action...' :
                 actionType === 'accept' ? '✅ Confirm & Provision' :
                 actionType === 'approve-geography' ? '✓ Confirm Approve Geography' :
                 actionType === 'request-correction' ? '💬 Submit Correction Request' :
                 '❌ Confirm Reject'}
              </button>
              <button
                onClick={() => { setActionPetition(null); setActionType(null); setAdminComment(''); setActionMsg(''); }}
                style={{
                  padding: '14px 22px', background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.15)', borderRadius: 12,
                  color: 'rgba(200,210,230,0.7)', fontFamily: 'Space Grotesk', fontWeight: 700, cursor: 'pointer'
                }}
              >Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Logs Viewer Modal */}
      {selectedLogsPetition && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 400,
          background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(10px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20
        }}>
          <div style={{
            background: 'rgba(8,14,28,0.99)', border: '1px solid rgba(0,212,255,0.4)',
            borderRadius: 20, padding: '28px', maxWidth: 700, width: '100%', maxHeight: '80vh',
            display: 'flex', flexDirection: 'column', boxShadow: '0 0 60px rgba(0,212,255,0.15)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ fontWeight: 800, fontSize: 18, color: '#00d4ff' }}>
                📜 Provisioning Audit Logs: {selectedLogsPetition.city_name}
              </div>
              <button
                onClick={() => setSelectedLogsPetition(null)}
                style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: 18, cursor: 'pointer' }}
              >✕</button>
            </div>
            <div style={{
              flex: 1, overflowY: 'auto', background: 'rgba(0,0,0,0.5)',
              borderRadius: 10, padding: 14, fontFamily: 'monospace', fontSize: 12,
              lineHeight: 1.6, color: '#a0c0e0'
            }}>
              {selectedLogsPetition.provisioning_logs?.map((l, i) => (
                <div key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', padding: '4px 0' }}>{l}</div>
              ))}
            </div>
            <div style={{ marginTop: 16, textAlign: 'right' }}>
              <button
                onClick={() => setSelectedLogsPetition(null)}
                style={{
                  padding: '10px 20px', background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.2)', borderRadius: 10,
                  color: '#fff', fontFamily: 'Space Grotesk', fontWeight: 700, cursor: 'pointer'
                }}
              >Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
