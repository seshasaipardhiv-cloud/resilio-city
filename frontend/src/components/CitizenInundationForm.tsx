/**
 * Resilio City — Stage R8.9
 * CitizenInundationForm
 *
 * Municipal citizen flood observation submission form.
 * Strict constraints:
 *  - Observed depth (m) is OPTIONAL — only shown if citizen chooses to provide it.
 *  - Qualitative condition is the primary input; depth must NEVER be inferred.
 *  - Reporter type must be explicitly selected.
 *  - Bayesian update status is shown after submission.
 */

import React, { useState } from 'react';
import type {
  CitizenFloodCondition,
  CitizenTelemetryProcessingResult
} from '../types/citizen_telemetry_types';

interface CitizenInundationFormProps {
  cityId: string;
  backendUrl: string;
  prefilledLat?: number;
  prefilledLon?: number;
  onSuccess?: (result: CitizenTelemetryProcessingResult) => void;
}

type ReporterType = 'CITIZEN_MOBILE' | 'CITIZEN_PORTAL' | 'FIELD_VOLUNTEER' | 'MUNICIPAL_WARD_ENGINEER';

const CONDITIONS: { value: CitizenFloodCondition; label: string; desc: string; color: string }[] = [
  { value: 'FLOODED',                label: 'FLOODED',                desc: 'Road is fully inundated and impassable due to flood water',       color: '#ff4c6a' },
  { value: 'WATERLOGGED_IMPASSABLE', label: 'WATERLOGGED (IMPASSABLE)',desc: 'Road has significant water accumulation preventing vehicle passage', color: '#ff8c00' },
  { value: 'WATERLOGGED_PASSABLE',   label: 'WATERLOGGED (PASSABLE)', desc: 'Road has water accumulation but vehicles can still pass carefully',  color: '#ffd700' },
  { value: 'NOT_FLOODED',            label: 'NOT FLOODED',            desc: 'Road is clear — no inundation or waterlogging observed',             color: '#00ff9d' },
];

const REPORTER_TYPES: { value: ReporterType; label: string }[] = [
  { value: 'CITIZEN_MOBILE',             label: 'Citizen (Mobile App)'        },
  { value: 'CITIZEN_PORTAL',             label: 'Citizen (Web Portal)'         },
  { value: 'FIELD_VOLUNTEER',            label: 'Field Volunteer'              },
  { value: 'MUNICIPAL_WARD_ENGINEER',    label: 'Municipal Ward Engineer'      },
];

export const CitizenInundationForm: React.FC<CitizenInundationFormProps> = ({
  cityId, backendUrl, prefilledLat, prefilledLon, onSuccess
}) => {
  const [lat, setLat] = useState<string>(prefilledLat !== undefined ? prefilledLat.toFixed(5) : '');
  const [lon, setLon] = useState<string>(prefilledLon !== undefined ? prefilledLon.toFixed(5) : '');
  const [condition, setCondition] = useState<CitizenFloodCondition | ''>('');
  const [reporterType, setReporterType] = useState<ReporterType>('CITIZEN_PORTAL');
  const [description, setDescription] = useState<string>('');
  const [provideDepth, setProvideDepth] = useState<boolean>(false);
  const [observedDepthM, setObservedDepthM] = useState<string>('');
  const [passabilityState, setPassabilityState] = useState<string>('');
  const [waterloggingExtent, setWaterloggingExtent] = useState<string>('');
  const [durationHours, setDurationHours] = useState<string>('');
  const [confidenceScore, setConfidenceScore] = useState<number>(0.7);
  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<CitizenTelemetryProcessingResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inputStyle: React.CSSProperties = {
    width: '100%', background: 'rgba(10,20,40,0.8)', border: '1px solid rgba(0,212,255,0.2)',
    borderRadius: 8, padding: '10px 14px', color: '#e0edff',
    fontFamily: 'Space Grotesk, sans-serif', fontSize: 13, outline: 'none',
    boxSizing: 'border-box', transition: 'border 0.2s'
  };
  const labelStyle: React.CSSProperties = {
    display: 'block', fontSize: 10, fontWeight: 700, color: 'rgba(0,212,255,0.6)',
    textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!condition) { setError('Please select a flood condition.'); return; }
    const latN = parseFloat(lat);
    const lonN = parseFloat(lon);
    if (isNaN(latN) || isNaN(lonN)) { setError('Please enter valid latitude and longitude coordinates.'); return; }
    if (latN < 6 || latN > 38 || lonN < 67 || lonN > 98) { setError('Coordinates must be within India (lat 6–38, lon 67–98).'); return; }

    setLoading(true); setError(null); setResult(null);
    try {
      const body: any = {
        latitude: latN,
        longitude: lonN,
        condition,
        reporter_type: reporterType,
        description: description.trim() || undefined,
        confidence_score: confidenceScore,
        passability_state: passabilityState || undefined,
        waterlogging_extent: waterloggingExtent || undefined,
        duration_hours: durationHours ? parseFloat(durationHours) : undefined,
      };
      // Only include observed_depth_m if citizen explicitly provided it
      if (provideDepth && observedDepthM.trim() !== '') {
        const d = parseFloat(observedDepthM);
        if (!isNaN(d) && d >= 0 && d <= 20) body.observed_depth_m = d;
      }
      const res = await fetch(`${backendUrl}/api/cities/${cityId}/citizen-inundation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data: CitizenTelemetryProcessingResult = await res.json();
      setResult(data);
      if (data.success && onSuccess) onSuccess(data);
      // Reset form on success
      if (data.success) {
        setCondition(''); setDescription(''); setProvideDepth(false);
        setObservedDepthM(''); setPassabilityState(''); setWaterloggingExtent(''); setDurationHours('');
      } else {
        setError(data.message || 'Observation rejected by validation pipeline.');
      }
    } catch (e: any) {
      setError(e?.message || 'Network error. Please try again.');
    } finally { setLoading(false); }
  };

  if (result && result.success) return <SuccessCard result={result} onReset={() => setResult(null)} />;

  return (
    <form id="citizen-inundation-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Scientific preamble */}
      <div style={{ padding: '12px 16px', background: 'rgba(0,212,255,0.04)', border: '1px solid rgba(0,212,255,0.12)', borderRadius: 10, fontSize: 12, color: 'rgba(0,200,255,0.7)', lineHeight: 1.6 }}>
        Your observation will be validated and ingested into the Bayesian Markov Random Field flood inference model (Cao et al. 2026).
        Qualitative flood conditions are processed as binary evidence — continuous depth is never inferred from qualitative reports.
        All observations are subject to spatial validity, temporal consistency, and MCMC convergence gating (R-hat &lt; 1.10).
      </div>

      {error && (
        <div style={{ padding: '10px 14px', background: 'rgba(255,59,107,0.1)', border: '1px solid rgba(255,59,107,0.3)', borderRadius: 8, color: '#ff6b8a', fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Condition selector */}
      <div>
        <label style={labelStyle}>Flood Condition Observed *</label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {CONDITIONS.map(c => (
            <button
              key={c.value}
              type="button"
              id={`condition-btn-${c.value.toLowerCase()}`}
              onClick={() => setCondition(c.value)}
              style={{
                padding: '10px 14px', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                background: condition === c.value ? `${c.color}20` : 'rgba(10,20,40,0.7)',
                border: condition === c.value ? `1px solid ${c.color}` : '1px solid rgba(0,212,255,0.1)',
                color: condition === c.value ? c.color : 'rgba(180,200,230,0.7)',
                transition: 'all 0.2s', fontFamily: 'Space Grotesk, sans-serif'
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 800, marginBottom: 3 }}>{c.label}</div>
              <div style={{ fontSize: 10, opacity: 0.7, lineHeight: 1.4 }}>{c.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Coordinates */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <label style={labelStyle}>Latitude (Decimal Degrees) *</label>
          <input id="obs-lat" type="number" step="0.00001" min={6} max={38} required value={lat}
            onChange={e => setLat(e.target.value)}
            placeholder="e.g. 17.38500"
            style={inputStyle}
          />
        </div>
        <div>
          <label style={labelStyle}>Longitude (Decimal Degrees) *</label>
          <input id="obs-lon" type="number" step="0.00001" min={67} max={98} required value={lon}
            onChange={e => setLon(e.target.value)}
            placeholder="e.g. 78.48670"
            style={inputStyle}
          />
        </div>
      </div>
      <div style={{ fontSize: 10, color: 'rgba(160,200,230,0.4)', marginTop: -10 }}>
        Coordinates must be within India (Lat 6–38°N, Lon 67–98°E). Observations are snapped to the nearest spatial lattice cell.
      </div>

      {/* Reporter type */}
      <div>
        <label style={labelStyle}>Reporter Type *</label>
        <select id="reporter-type" value={reporterType} onChange={e => setReporterType(e.target.value as ReporterType)}
          style={{ ...inputStyle, cursor: 'pointer' }}>
          {REPORTER_TYPES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>

      {/* Conditional fields based on condition */}
      {(condition === 'WATERLOGGED_IMPASSABLE' || condition === 'WATERLOGGED_PASSABLE') && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={labelStyle}>Waterlogging Extent</label>
            <select value={waterloggingExtent} onChange={e => setWaterloggingExtent(e.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
              <option value="">Select extent</option>
              <option value="LOCALIZED">Localized (section only)</option>
              <option value="WIDESPREAD">Widespread (full road)</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>Duration (Hours)</label>
            <input type="number" step="0.5" min={0} max={168} value={durationHours}
              onChange={e => setDurationHours(e.target.value)}
              placeholder="e.g. 3.5"
              style={inputStyle}
            />
          </div>
        </div>
      )}

      {/* Passability state */}
      {condition && condition !== 'NOT_FLOODED' && (
        <div>
          <label style={labelStyle}>Passability State</label>
          <select value={passabilityState} onChange={e => setPassabilityState(e.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
            <option value="">Not specified</option>
            <option value="OPEN">OPEN — vehicles can pass</option>
            <option value="IMPAIRED">IMPAIRED — restricted movement</option>
            <option value="CLOSED">CLOSED — road blocked</option>
          </select>
        </div>
      )}

      {/* Depth — strictly optional */}
      <div style={{ padding: '12px 14px', background: 'rgba(255,215,0,0.04)', border: '1px solid rgba(255,215,0,0.1)', borderRadius: 8 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginBottom: 0 }}>
          <input type="checkbox" checked={provideDepth} onChange={e => setProvideDepth(e.target.checked)}
            style={{ accentColor: '#ffd700', width: 14, height: 14 }} />
          <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(255,215,0,0.8)' }}>I can provide an observed water depth (optional)</span>
        </label>
        {provideDepth && (
          <div style={{ marginTop: 10 }}>
            <label style={{ ...labelStyle, color: 'rgba(255,215,0,0.6)' }}>Observed Depth (metres) — as directly measured or visually estimated</label>
            <input id="obs-depth" type="number" step="0.01" min={0} max={20} value={observedDepthM}
              onChange={e => setObservedDepthM(e.target.value)}
              placeholder="e.g. 0.45"
              style={{ ...inputStyle, width: '50%', border: '1px solid rgba(255,215,0,0.3)' }}
            />
            <div style={{ fontSize: 10, color: 'rgba(160,200,230,0.4)', marginTop: 4 }}>
              This value is recorded as a direct observer measurement only. It is NOT used to infer depth from your qualitative condition report.
            </div>
          </div>
        )}
        {!provideDepth && (
          <div style={{ marginTop: 6, fontSize: 10, color: 'rgba(160,200,230,0.4)' }}>
            If unchecked, no depth value is recorded. The Bayesian model uses only your qualitative condition as binary evidence.
          </div>
        )}
      </div>

      {/* Confidence & description */}
      <div>
        <label style={labelStyle}>Observation Confidence: {(confidenceScore * 100).toFixed(0)}%</label>
        <input type="range" min={0.3} max={1.0} step={0.05} value={confidenceScore}
          onChange={e => setConfidenceScore(parseFloat(e.target.value))}
          style={{ width: '100%', accentColor: '#00d4ff', cursor: 'pointer' }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'rgba(160,200,230,0.4)', marginTop: 2 }}>
          <span>30% (Low certainty)</span><span>100% (Directly observed)</span>
        </div>
      </div>

      <div>
        <label style={labelStyle}>Description (Optional)</label>
        <textarea
          value={description}
          onChange={e => setDescription(e.target.value)}
          rows={3}
          placeholder="Describe what you observed: road width affected vehicle type that passed nearby landmarks etc."
          style={{ ...inputStyle, resize: 'vertical', minHeight: 80 }}
        />
      </div>

      {/* Submit */}
      <button
        id="submit-inundation-obs-btn"
        type="submit"
        disabled={loading || !condition}
        style={{
          padding: '14px', borderRadius: 10,
          background: loading ? 'rgba(0,100,150,0.3)' : condition ? 'linear-gradient(135deg, rgba(0,212,255,0.2), rgba(0,100,200,0.15))' : 'rgba(100,100,100,0.2)',
          border: condition ? '1px solid rgba(0,212,255,0.5)' : '1px solid rgba(255,255,255,0.1)',
          color: condition ? '#00d4ff' : 'rgba(160,200,230,0.4)',
          fontFamily: 'Space Grotesk, sans-serif', fontWeight: 800, fontSize: 14,
          cursor: loading || !condition ? 'not-allowed' : 'pointer',
          transition: 'all 0.25s', letterSpacing: 0.5
        }}
      >
        {loading ? 'SUBMITTING TO BAYESIAN MRF PIPELINE...' : 'SUBMIT INUNDATION OBSERVATION'}
      </button>

      <p style={{ textAlign: 'center', fontSize: 11, color: 'rgba(150,170,200,0.4)', margin: 0, lineHeight: 1.6 }}>
        Observations are validated, spatially mapped to the flood inference grid, and used to update the Bayesian MRF posterior.
        All processing is subject to MCMC convergence gating. Rejected updates preserve the prior posterior.
      </p>
    </form>
  );
};

function SuccessCard({ result, onReset }: { result: CitizenTelemetryProcessingResult; onReset: () => void }) {
  const obs = result.observation;
  const ver = result.posterior_version;
  const val = result.validation;
  const isPublished = obs.validation_status === 'PUBLISHED';

  return (
    <div id="inundation-success-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ textAlign: 'center', padding: '24px 0 8px' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>{isPublished ? 'OK' : 'ACCEPTED'}</div>
        <div style={{ fontWeight: 900, fontSize: 20, color: isPublished ? '#00ff9d' : '#fbbf24', marginBottom: 8 }}>
          {isPublished ? 'Observation Published to MRF' : 'Observation Accepted — Processing'}
        </div>
        <div style={{ fontSize: 12, color: 'rgba(180,220,200,0.7)', lineHeight: 1.6 }}>
          {result.message}
        </div>
      </div>

      {/* Observation summary */}
      <div style={{ padding: '14px 16px', background: 'rgba(0,255,157,0.05)', border: '1px solid rgba(0,255,157,0.15)', borderRadius: 10 }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(0,255,157,0.6)', textTransform: 'uppercase', marginBottom: 8, letterSpacing: 0.5 }}>Observation Record</div>
        <div style={{ fontSize: 11, color: 'rgba(180,220,200,0.8)', lineHeight: 1.7 }}>
          <div>ID: <span style={{ fontFamily: 'monospace', color: '#34d399' }}>{obs.observation_id}</span></div>
          <div>Condition: <strong>{obs.condition}</strong></div>
          <div>Location: {obs.latitude.toFixed(5)}, {obs.longitude.toFixed(5)}</div>
          <div>Status: <span style={{ color: isPublished ? '#00ff9d' : '#fbbf24' }}>{obs.validation_status}</span></div>
          <div>Provenance: <span style={{ color: '#34d399' }}>{obs.provenance}</span></div>
          {obs.spatial_cell_id && <div>Mapped to cell: <span style={{ fontFamily: 'monospace', color: '#a78bfa' }}>{obs.spatial_cell_id}</span></div>}
          {val.distance_m !== undefined && <div>Snapped distance: {val.distance_m.toFixed(1)}m from nearest cell</div>}
        </div>
      </div>

      {/* Bayesian update summary */}
      {ver && (
        <div style={{ padding: '14px 16px', background: 'rgba(167,139,250,0.05)', border: '1px solid rgba(167,139,250,0.2)', borderRadius: 10 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(167,139,250,0.7)', textTransform: 'uppercase', marginBottom: 8, letterSpacing: 0.5 }}>Bayesian MRF Update (Cao et al. 2026)</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            <div style={{ textAlign: 'center', padding: '8px', background: 'rgba(0,0,0,0.3)', borderRadius: 6 }}>
              <div style={{ fontSize: 9, color: 'rgba(160,200,230,0.5)', marginBottom: 2 }}>POSTERIOR VERSION</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#a78bfa', fontFamily: 'monospace' }}>{ver.version_id}</div>
            </div>
            <div style={{ textAlign: 'center', padding: '8px', background: 'rgba(0,0,0,0.3)', borderRadius: 6 }}>
              <div style={{ fontSize: 9, color: 'rgba(160,200,230,0.5)', marginBottom: 2 }}>MEAN P(FLOODED)</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#60a5fa', fontFamily: 'monospace' }}>{(ver.mean_flood_probability*100).toFixed(1)}%</div>
            </div>
            <div style={{ textAlign: 'center', padding: '8px', background: 'rgba(0,0,0,0.3)', borderRadius: 6 }}>
              <div style={{ fontSize: 9, color: 'rgba(160,200,230,0.5)', marginBottom: 2 }}>R-HAT (CONVERGENCE)</div>
              <div style={{ fontSize: 13, fontWeight: 800, fontFamily: 'monospace', color: ver.is_converged ? '#00ff9d' : '#f87171' }}>{ver.mean_r_hat.toFixed(4)}</div>
            </div>
          </div>
          <div style={{ marginTop: 8, fontSize: 10, color: 'rgba(160,200,230,0.5)' }}>
            {ver.is_converged
              ? 'MCMC converged (R-hat < 1.10). Grid cells updated. Posterior published.'
              : 'MCMC did NOT converge (R-hat >= 1.10). Prior posterior preserved. Observation retained for audit.'}
          </div>
          {result.r8_7_summary && (
            <div style={{ marginTop: 8, padding: '8px 10px', background: 'rgba(56,189,248,0.05)', borderRadius: 6, fontSize: 10, color: 'rgba(56,189,248,0.7)' }}>
              R8.7 Network Impact: E[Connectivity Loss] = {(result.r8_7_summary.expected_connectivity_loss*100).toFixed(1)}%
              (p05={(result.r8_7_summary.connectivity_loss_p05*100).toFixed(1)}%, p95={(result.r8_7_summary.connectivity_loss_p95*100).toFixed(1)}%) · S={result.r8_7_summary.ensemble_size}
            </div>
          )}
          {result.r8_8_restoration_stale && (
            <div style={{ marginTop: 8, padding: '6px 10px', background: 'rgba(255,140,0,0.08)', borderRadius: 6, fontSize: 10, color: '#ff8c00' }}>
              R8.8 Restoration plan is now STALE. Recompute restoration in the Budget Optimizer panel.
            </div>
          )}
        </div>
      )}

      {/* Conflict/duplicate notices */}
      {val.is_conflicting && (
        <div style={{ padding: '10px 14px', background: 'rgba(255,140,0,0.1)', border: '1px solid rgba(255,140,0,0.3)', borderRadius: 8, fontSize: 11, color: '#ff8c00' }}>
          NOTE: Your observation conflicts with an existing observation for this cell. Both are retained; the posterior integrates all evidence.
        </div>
      )}
      {val.is_duplicate && (
        <div style={{ padding: '10px 14px', background: 'rgba(107,114,128,0.15)', border: '1px solid rgba(107,114,128,0.3)', borderRadius: 8, fontSize: 11, color: '#9ca3af' }}>
          This observation is a duplicate of {val.duplicate_of_id}. It has been rejected from Bayesian processing but is retained for audit.
        </div>
      )}

      <button onClick={onReset} id="obs-submit-another-btn" style={{ padding: '12px', borderRadius: 8, background: 'rgba(0,212,255,0.1)', border: '1px solid rgba(0,212,255,0.3)', color: '#00d4ff', fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
        Submit Another Observation
      </button>
    </div>
  );
}
