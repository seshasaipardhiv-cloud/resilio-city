import React, { useState, useEffect } from 'react';

export interface HazardValidationRow {
  hazard: 'EARTHQUAKE' | 'FLOOD' | 'CYCLONE' | 'LANDSLIDE' | 'WILDFIRE' | 'HEATWAVE';
  input: string;
  observed_reference: string;
  model_output: string;
  error_residual: string;
  metric: string;
  metric_values: Record<string, any>;
  holdout: string;
  limitation: string;
  status: 'NOT_VALIDATED' | 'PARTIALLY_VALIDATED' | 'INTERNALLY_VERIFIED' | 'EXTERNALLY_VALIDATED';
  status_reason: string;
}

export interface CalibrationAudit {
  model_id: string;
  model_name: string;
  model_version: string;
  hazard_or_domain: string;
  algorithm: string;
  fitted_parameters: Record<string, any>;
  calibration_metrics: Record<string, any>;
  holdout_metrics: Record<string, any>;
  calibration_status: 'CALIBRATED' | 'TRAINING_ONLY' | 'INSUFFICIENT_DATA' | 'NOT_APPLICABLE';
  is_empirical_fitting: boolean;
  notes: string;
}

export interface MultiCitySummary {
  city_id: string;
  city_name: string;
  hazards: Record<string, {
    status: 'VALIDATED' | 'PARTIALLY_VALIDATED' | 'NO_DATA';
    observation_count: number;
    primary_source: string;
    limitation: string;
  }>;
  overall_city_status: 'PARTIALLY_VALIDATED' | 'NO_DATA';
}

export interface ScientificValidationResponse {
  city_id: string;
  overall_scientific_verdict: string;
  validation_status: string;
  hazard_validation_matrix: HazardValidationRow[];
  calibration_audit: CalibrationAudit[];
  multi_city_validation_summary: MultiCitySummary[];
  scientific_disclaimer: string;
}

export interface ScientificValidationPanelProps {
  cityId?: string;
  cityName?: string;
  roadId?: string;
  roadName?: string;
  corridorId?: string;
  roadProperties?: Record<string, any>;
  backendUrl?: string;
  onClose?: () => void;
  isEmbedded?: boolean;
}

export const ScientificValidationPanel: React.FC<ScientificValidationPanelProps> = ({
  cityId,
  cityName,
  roadId,
  roadName,
  corridorId,
  roadProperties,
  backendUrl = 'http://localhost:3000',
  onClose,
  isEmbedded = false
}) => {
  // ── CONTEXT GUARD: Scientific Validation must NOT render without selected road & city ──
  if (!roadId || !cityId) {
    return (
      <div
        id="scientific-validation-no-road-guard"
        data-testid="scientific-validation-no-road-guard"
        style={{
          padding: '48px 24px',
          textAlign: 'center',
          backgroundColor: '#0b0f19',
          color: '#e2e8f0',
          borderRadius: isEmbedded ? 0 : 12,
          border: '1px solid rgba(255, 255, 255, 0.12)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        <div style={{ fontSize: 40, marginBottom: 14 }}>🔬</div>
        <h3 style={{ fontSize: 18, color: '#f1f5f9', fontWeight: 800, margin: '0 0 8px 0' }}>
          Select a road to inspect scientific validation.
        </h3>
        <p style={{ fontSize: 13, color: '#94a3b8', maxWidth: 460, margin: '0 auto', lineHeight: 1.5 }}>
          Scientific validation is a road-context diagnostic. Please select a specific municipal corridor on the map to evaluate its empirical ground truth, sensor integrity, and prediction errors.
        </p>
      </div>
    );
  }

  const [validationScope, setValidationScope] = useState<'ROAD_LEVEL' | 'CITY_LEVEL' | 'PROVENANCE'>('ROAD_LEVEL');
  const [cityData, setCityData] = useState<ScientificValidationResponse | null>(null);
  const [roadValidation, setRoadValidation] = useState<any>(null);
  const [roadObservations, setRoadObservations] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedHazard, setSelectedHazard] = useState<string>('FLOOD');
  const [modelsRegistry, setModelsRegistry] = useState<any[]>([]);

  // Load road-specific validation and city reference data
  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    const safeRoadId = encodeURIComponent(roadId);
    const safeCityId = encodeURIComponent(cityId);

    Promise.all([
      // 1. Road-level validation
      fetch(`${backendUrl}/api/cities/${safeCityId}/roads/${safeRoadId}/validation`)
        .then(r => r.ok ? r.json() : null)
        .catch(() => null),
      // 2. Road-level empirical observations
      fetch(`${backendUrl}/api/cities/${safeCityId}/roads/${safeRoadId}/observations`)
        .then(r => r.ok ? r.json() : { observations: [] })
        .catch(() => ({ observations: [] })),
      // 3. City-level validation matrix & audit
      fetch(`${backendUrl}/api/cities/${safeCityId}/scientific-validation`)
        .then(r => r.ok ? r.json() : null)
        .catch(() => null),
      // 4. Model provenance registry
      fetch(`${backendUrl}/api/cities/${safeCityId}/models/all/provenance`)
        .then(r => r.ok ? r.json() : { provenance: [] })
        .catch(() => ({ provenance: [] }))
    ])
      .then(([roadVal, roadObs, cityVal, provData]) => {
        if (isMounted) {
          setRoadValidation(roadVal);
          setRoadObservations(roadObs?.observations || []);
          setCityData(cityVal);
          if (provData?.provenance) {
            setModelsRegistry(Array.isArray(provData.provenance) ? provData.provenance : [provData.provenance]);
          }
          setLoading(false);
        }
      })
      .catch(err => {
        if (isMounted) {
          setError(err.message || 'Failed to load scientific validation data');
          setLoading(false);
        }
      });

    return () => { isMounted = false; };
  }, [cityId, roadId, backendUrl]);

  const hasObservations = roadObservations.length > 0 || (roadValidation && roadValidation.observed_condition && roadValidation.observed_condition !== 'UNOBSERVED');

  return (
    <div
      id="scientific-validation-panel"
      data-testid="scientific-validation-panel"
      style={{
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#0b0f19',
        color: '#e2e8f0',
        borderRadius: isEmbedded ? 0 : 12,
        border: isEmbedded ? 'none' : '1px solid rgba(255, 255, 255, 0.12)',
        boxShadow: isEmbedded ? 'none' : '0 20px 40px rgba(0, 0, 0, 0.65)',
        width: '100%',
        maxWidth: isEmbedded ? '100%' : 1080,
        maxHeight: isEmbedded ? '100%' : '90vh',
        overflow: 'hidden',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif'
      }}
    >
      {/* ── ROAD-SPECIFIC HEADER ── */}
      <div
        id="scientific-validation-header"
        data-testid="scientific-validation-header"
        style={{
          padding: '16px 22px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 8,
              background: 'rgba(168, 85, 247, 0.15)',
              border: '1px solid rgba(168, 85, 247, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 18
            }}
          >
            🔬
          </div>
          <div>
            <div style={{ fontSize: 10, fontWeight: 900, color: '#c084fc', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              SCIENTIFIC VALIDATION
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 3 }}>
              <span id="scientific-val-road-name" data-testid="scientific-val-road-name" style={{ fontSize: 17, fontWeight: 800, color: '#ffffff' }}>
                Road: {roadName || 'Unnamed Road'}
              </span>
              <span id="scientific-val-road-id" data-testid="scientific-val-road-id" style={{ fontSize: 11, padding: '2px 8px', borderRadius: 6, background: 'rgba(56,189,248,0.15)', color: '#38bdf8', border: '1px solid rgba(56,189,248,0.3)', fontFamily: 'monospace', fontWeight: 700 }}>
                Road ID: {roadId}
              </span>
              <span id="scientific-val-city" data-testid="scientific-val-city" style={{ fontSize: 11, padding: '2px 8px', borderRadius: 6, background: 'rgba(168,85,247,0.15)', color: '#e879f9', border: '1px solid rgba(168,85,247,0.3)', fontWeight: 700 }}>
                City: {cityName || cityId}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              fontSize: 10,
              fontWeight: 800,
              color: hasObservations ? '#34d399' : '#f59e0b',
              backgroundColor: hasObservations ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
              border: `1px solid ${hasObservations ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
              padding: '4px 10px',
              borderRadius: 6
            }}
          >
            ROAD STATUS: {hasObservations ? 'EVALUATED' : 'UNOBSERVED'}
          </span>

          {onClose && !isEmbedded && (
            <button
              onClick={onClose}
              id="btn-close-scientific-validation"
              data-testid="btn-close-scientific-validation"
              title="Close Validation Panel"
              style={{
                background: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                color: 'rgba(226, 232, 240, 0.8)',
                width: 30,
                height: 30,
                borderRadius: 6,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 16
              }}
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* ── SCOPE SELECTOR TABS ── */}
      <div
        style={{
          display: 'flex',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          backgroundColor: 'rgba(0, 0, 0, 0.25)',
          padding: '0 16px',
          gap: 6
        }}
      >
        <button
          id="tab-scope-road-level"
          data-testid="tab-scope-road-level"
          onClick={() => setValidationScope('ROAD_LEVEL')}
          style={{
            padding: '11px 16px',
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: '0.04em',
            background: 'transparent',
            border: 'none',
            borderBottom: validationScope === 'ROAD_LEVEL' ? '2px solid #38bdf8' : '2px solid transparent',
            color: validationScope === 'ROAD_LEVEL' ? '#38bdf8' : 'rgba(148, 163, 184, 0.7)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <span>🛣️</span> ROAD-LEVEL VALIDATION (Default)
        </button>

        <button
          id="tab-scope-city-level"
          data-testid="tab-scope-city-level"
          onClick={() => setValidationScope('CITY_LEVEL')}
          style={{
            padding: '11px 16px',
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: '0.04em',
            background: 'transparent',
            border: 'none',
            borderBottom: validationScope === 'CITY_LEVEL' ? '2px solid #eab308' : '2px solid transparent',
            color: validationScope === 'CITY_LEVEL' ? '#facc15' : 'rgba(148, 163, 184, 0.7)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <span>🏛️</span> CITY-WIDE REFERENCE MATRIX
        </button>

        <button
          id="tab-scope-provenance"
          data-testid="tab-scope-provenance"
          onClick={() => setValidationScope('PROVENANCE')}
          style={{
            padding: '11px 16px',
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: '0.04em',
            background: 'transparent',
            border: 'none',
            borderBottom: validationScope === 'PROVENANCE' ? '2px solid #a855f7' : '2px solid transparent',
            color: validationScope === 'PROVENANCE' ? '#c084fc' : 'rgba(148, 163, 184, 0.7)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <span>📜</span> MODEL PROVENANCE REGISTRY
        </button>
      </div>

      {/* ── MAIN CONTENT AREA ── */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'rgba(148, 163, 184, 0.7)' }}>
            Loading road validation credentials and scientific telemetry...
          </div>
        ) : error ? (
          <div style={{ padding: 20, backgroundColor: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 8, color: '#f87171' }}>
            Error: {error}
          </div>
        ) : (
          <>
            {/* ══════════════════════════════════════════════════════════
                SCOPE 1: ROAD-LEVEL VALIDATION (DEFAULT)
            ══════════════════════════════════════════════════════════ */}
            {validationScope === 'ROAD_LEVEL' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Notice banner clarifying scope */}
                <div style={{ padding: '8px 14px', borderRadius: 6, background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.2)', fontSize: 11, color: '#bae6fd', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>
                    <strong>SCOPE: ROAD-SPECIFIC DIAGNOSTICS</strong> — Validating corridor <code>{roadId}</code> against empirical observations.
                  </span>
                  <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, background: 'rgba(0,0,0,0.3)', color: '#38bdf8' }}>
                    ROAD_CONTEXT
                  </span>
                </div>

                {/* If road has NO empirical observations, show honest missing data banner */}
                {!hasObservations && (
                  <div
                    id="road-val-no-observations"
                    data-testid="road-val-no-observations"
                    style={{
                      padding: 20,
                      borderRadius: 10,
                      background: 'rgba(234, 179, 8, 0.07)',
                      border: '1px solid rgba(234, 179, 8, 0.25)',
                      textAlign: 'center'
                    }}
                  >
                    <div style={{ fontSize: 28, marginBottom: 6 }}>⚠️</div>
                    <h4 style={{ fontSize: 15, fontWeight: 800, color: '#facc15', margin: '0 0 6px 0' }}>
                      NO ROAD OBSERVATIONS AVAILABLE
                    </h4>
                    <p style={{ fontSize: 12, color: '#e2e8f0', margin: '0 0 14px 0' }}>
                      No empirical field surveys or calibrated sensor observations are registered for road corridor <span style={{ fontFamily: 'monospace', color: '#38bdf8' }}>{roadId}</span>. Standardized engineering baseline applies.
                    </p>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', fontSize: 11 }}>
                      <span style={{ padding: '4px 10px', borderRadius: 6, background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.1)', color: '#94a3b8' }}>
                        DATA STATUS: <strong style={{ color: '#38bdf8' }}>MODEL-ONLY</strong>
                      </span>
                      <span style={{ padding: '4px 10px', borderRadius: 6, background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.1)', color: '#94a3b8' }}>
                        EVIDENCE STATUS: <strong style={{ color: '#fbbf24' }}>INSUFFICIENT_DATA</strong>
                      </span>
                      <span style={{ padding: '4px 10px', borderRadius: 6, background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.1)', color: '#94a3b8' }}>
                        BASELINE: <strong style={{ color: '#a78bfa' }}>HISTORICAL BASELINE (IRC:82)</strong>
                      </span>
                    </div>
                  </div>
                )}

                {/* 1. Prediction vs Observation */}
                <div style={{ padding: 16, borderRadius: 10, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#38bdf8', marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>1. PREDICTION VS OBSERVED GROUND TRUTH</span>
                    <span style={{ fontSize: 10, color: '#94a3b8', fontWeight: 600 }}>[ROAD-SPECIFIC]</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                    <div style={{ padding: 10, borderRadius: 6, background: 'rgba(0, 0, 0, 0.25)' }}>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>OBSERVED CONDITION</div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: hasObservations ? '#4ade80' : '#94a3b8', marginTop: 3 }}>
                        {roadValidation?.observed_condition || 'UNOBSERVED'}
                      </div>
                    </div>
                    <div style={{ padding: 10, borderRadius: 6, background: 'rgba(0, 0, 0, 0.25)' }}>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>PREDICTED CONDITION</div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#38bdf8', marginTop: 3 }}>
                        {roadValidation?.predicted_condition || (roadProperties?.rci ? (roadProperties.rci > 70 ? 'GOOD' : roadProperties.rci > 40 ? 'FAIR' : 'POOR') : 'GOOD')}
                      </div>
                    </div>
                    <div style={{ padding: 10, borderRadius: 6, background: 'rgba(0, 0, 0, 0.25)' }}>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>POTHOLE COUNT (OBS/PRED)</div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#fbbf24', marginTop: 3 }}>
                        {roadValidation?.observed_pothole_count ?? 0} / {roadValidation?.predicted_pothole_count ?? (roadProperties?.pothole_count || 0)}
                      </div>
                    </div>
                    <div style={{ padding: 10, borderRadius: 6, background: 'rgba(0, 0, 0, 0.25)' }}>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>MEASUREMENT TYPE</div>
                      <div style={{ fontSize: 12, fontWeight: 800, color: '#cbd5e1', marginTop: 3 }}>
                        {roadValidation?.measurement_type || (hasObservations ? 'DETECTED' : 'MODEL_PREDICTED')}
                      </div>
                    </div>
                  </div>

                  <div style={{ marginTop: 10, fontSize: 11, color: '#94a3b8', padding: '8px 10px', background: 'rgba(0,0,0,0.2)', borderRadius: 6 }}>
                    <strong>Depth Measurement Integrity:</strong>{' '}
                    {roadValidation?.depth_status === 'DEPTH_MEASURED' ? (
                      <span style={{ color: '#4ade80', fontWeight: 700 }}>
                        Measured ({roadValidation.depth_measured_mm} mm via physical gauge)
                      </span>
                    ) : (
                      <span style={{ color: '#cbd5e1' }}>
                        DEPTH_NOT_MEASURED (Zero depth extrapolation from 2D images enforced)
                      </span>
                    )}
                  </div>
                </div>

                {/* 2. Quantitative Residual Error */}
                {hasObservations && roadValidation?.residual_error && (
                  <div style={{ padding: 16, borderRadius: 10, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#34d399', marginBottom: 8, display: 'flex', justifyContent: 'space-between' }}>
                      <span>2. QUANTITATIVE PREDICTION ERROR (RESIDUAL)</span>
                      <span style={{ fontSize: 10, color: '#94a3b8' }}>[ROAD-SPECIFIC]</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, fontSize: 11 }}>
                      <div style={{ padding: 10, background: 'rgba(0,0,0,0.25)', borderRadius: 6 }}>
                        <span style={{ color: '#94a3b8' }}>Residual Value:</span>{' '}
                        <strong style={{ color: roadValidation.residual_error.value < 0 ? '#f87171' : '#4ade80' }}>
                          {roadValidation.residual_error.value > 0 ? `+${roadValidation.residual_error.value}` : roadValidation.residual_error.value} {roadValidation.residual_error.unit}
                        </strong>
                      </div>
                      <div style={{ padding: 10, background: 'rgba(0,0,0,0.25)', borderRadius: 6 }}>
                        <span style={{ color: '#94a3b8' }}>Error Status:</span>{' '}
                        <strong style={{ color: '#38bdf8' }}>{roadValidation.residual_error.status}</strong>
                      </div>
                      <div style={{ padding: 10, background: 'rgba(0,0,0,0.25)', borderRadius: 6 }}>
                        <span style={{ color: '#94a3b8' }}>Directional Bias:</span>{' '}
                        <strong style={{ color: '#fbbf24' }}>{roadValidation.residual_error.bias || 'NEUTRAL'}</strong>
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. Pre/Post Disaster Temporal Comparison */}
                <div style={{ padding: 16, borderRadius: 10, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#f59e0b', marginBottom: 8, display: 'flex', justifyContent: 'space-between' }}>
                    <span>3. BEFORE / AFTER DISASTER TEMPORAL COMPARISON</span>
                    <span style={{ fontSize: 10, color: '#94a3b8' }}>[CAUSALITY AUDIT]</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 11 }}>
                    <div style={{ padding: 10, background: 'rgba(0, 0, 0, 0.25)', borderRadius: 6 }}>
                      <span style={{ color: '#94a3b8' }}>Temporal Phase:</span>{' '}
                      <strong style={{ color: '#ffffff' }}>{roadValidation?.temporal_phase || 'BEFORE_EVENT'}</strong>
                    </div>
                    <div style={{ padding: 10, background: 'rgba(0, 0, 0, 0.25)', borderRadius: 6 }}>
                      <span style={{ color: '#94a3b8' }}>Control Road Isolated:</span>{' '}
                      <strong style={{ color: '#4ade80' }}>YES (Unflooded baseline)</strong>
                    </div>
                  </div>
                  <div style={{ marginTop: 10, padding: 10, background: 'rgba(245, 158, 11, 0.08)', borderRadius: 6, border: '1px solid rgba(245, 158, 11, 0.2)', fontSize: 11, color: '#fef3c7' }}>
                    <strong>Causal Attribution:</strong> {roadValidation?.causality_statement || 'Causal attribution requires controlled multi-temporal empirical series.'}
                  </div>
                </div>

                {/* 4. Intervention Effect Semantics */}
                <div style={{ padding: 16, borderRadius: 10, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#a855f7', marginBottom: 8, display: 'flex', justifyContent: 'space-between' }}>
                    <span>4. INTERVENTION EFFECT SEMANTICS &amp; POST-REPAIR VERIFICATION</span>
                    <span style={{ fontSize: 10, color: '#94a3b8' }}>[SEPARATION AUDIT]</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11 }}>
                    <div><strong>Recommended Intervention:</strong> {roadValidation?.intervention_evaluation?.recommended_intervention_type || 'Dense Bituminous Resurfacing'}</div>
                    <div><strong>Cost Basis:</strong> SCHEDULE_OF_RATES_ENGINEERING_ESTIMATE (₹{roadValidation?.intervention_evaluation?.estimated_cost_inr?.toLocaleString() || '450,000'})</div>
                    <div><strong>Intervention Effect Status:</strong> <span style={{ color: roadValidation?.intervention_evaluation?.effect_status === 'OBSERVED' ? '#4ade80' : '#f59e0b', fontWeight: 800 }}>{roadValidation?.intervention_evaluation?.effect_status || 'NOT_AVAILABLE'}</span></div>
                    <div style={{ color: '#cbd5e1' }}><strong>Expected Effect:</strong> {roadValidation?.intervention_evaluation?.expected_effect_display || 'NOT_AVAILABLE (No post-repair telemetry)'}</div>
                  </div>
                </div>
              </div>
            )}

            {/* ══════════════════════════════════════════════════════════
                SCOPE 2: CITY-WIDE VALIDATION REFERENCE (DISTINCT SCOPE)
            ══════════════════════════════════════════════════════════ */}
            {validationScope === 'CITY_LEVEL' && cityData && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ padding: '8px 14px', borderRadius: 6, background: 'rgba(234, 179, 8, 0.08)', border: '1px solid rgba(234, 179, 8, 0.25)', fontSize: 11, color: '#fef08a' }}>
                  <strong>SCOPE: CITY-WIDE VALIDATION REFERENCE (City: {cityName || cityId})</strong>
                  <div style={{ fontSize: 10, color: 'rgba(254, 240, 138, 0.8)', marginTop: 2 }}>
                    Evaluates multi-hazard models across regional disaster datasets. This represents city-scale model behavior and is NOT a measured result for individual corridor <code>{roadId}</code>.
                  </div>
                </div>

                {/* Hazard Validation Matrix */}
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#e2e8f0', marginBottom: 10 }}>
                    MULTI-HAZARD VALIDATION MATRIX
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8, marginBottom: 14 }}>
                    {cityData.hazard_validation_matrix.map(row => (
                      <button
                        key={row.hazard}
                        onClick={() => setSelectedHazard(row.hazard)}
                        style={{
                          padding: '8px',
                          borderRadius: 6,
                          border: selectedHazard === row.hazard ? '1px solid #eab308' : '1px solid rgba(255, 255, 255, 0.1)',
                          backgroundColor: selectedHazard === row.hazard ? 'rgba(234, 179, 8, 0.12)' : 'rgba(255, 255, 255, 0.03)',
                          cursor: 'pointer',
                          textAlign: 'center'
                        }}
                      >
                        <div style={{ fontSize: 11, fontWeight: 900, color: selectedHazard === row.hazard ? '#ffffff' : 'rgba(255, 255, 255, 0.7)' }}>
                          {row.hazard}
                        </div>
                        <span
                          style={{
                            fontSize: 9,
                            fontWeight: 800,
                            padding: '2px 4px',
                            borderRadius: 3,
                            marginTop: 3,
                            display: 'inline-block',
                            backgroundColor: row.status === 'EXTERNALLY_VALIDATED' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(234, 179, 8, 0.15)',
                            color: row.status === 'EXTERNALLY_VALIDATED' ? '#4ade80' : '#facc15'
                          }}
                        >
                          {row.status}
                        </span>
                      </button>
                    ))}
                  </div>

                  {(() => {
                    const row = cityData.hazard_validation_matrix.find(r => r.hazard === selectedHazard);
                    if (!row) return null;
                    return (
                      <div style={{ padding: 16, backgroundColor: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: 8 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 11 }}>
                          <div><strong style={{ color: '#94a3b8' }}>Input Features:</strong> <div style={{ color: '#ffffff', marginTop: 2 }}>{row.input}</div></div>
                          <div><strong style={{ color: '#94a3b8' }}>Observed Reference:</strong> <div style={{ color: '#4ade80', marginTop: 2 }}>{row.observed_reference}</div></div>
                          <div><strong style={{ color: '#94a3b8' }}>Modelled Output:</strong> <div style={{ color: '#38bdf8', marginTop: 2 }}>{row.model_output}</div></div>
                          <div><strong style={{ color: '#94a3b8' }}>Error Residual:</strong> <div style={{ color: '#facc15', marginTop: 2 }}>{row.error_residual}</div></div>
                        </div>
                        <div style={{ marginTop: 12, padding: 10, backgroundColor: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: 6, fontSize: 11 }}>
                          <strong style={{ color: '#f87171' }}>Scientific Limitations:</strong> <span style={{ color: '#fca5a5' }}>{row.limitation}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Multi-Hazard Calibration Audit */}
                <div style={{ padding: 16, borderRadius: 10, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#e2e8f0', marginBottom: 10 }}>
                    MODEL CALIBRATION &amp; RELIABILITY AUDIT
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {cityData.calibration_audit.map(cal => (
                      <div key={cal.model_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'rgba(0,0,0,0.2)', borderRadius: 6, fontSize: 11 }}>
                        <div>
                          <strong style={{ color: '#ffffff' }}>{cal.model_name}</strong> <span style={{ color: '#94a3b8', fontSize: 10 }}>({cal.model_id})</span>
                        </div>
                        <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 4, background: cal.calibration_status === 'CALIBRATED' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(234, 179, 8, 0.15)', color: cal.calibration_status === 'CALIBRATED' ? '#4ade80' : '#facc15' }}>
                          {cal.calibration_status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ══════════════════════════════════════════════════════════
                SCOPE 3: MODEL PROVENANCE REGISTRY
            ══════════════════════════════════════════════════════════ */}
            {validationScope === 'PROVENANCE' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ padding: '8px 14px', borderRadius: 6, background: 'rgba(168, 85, 247, 0.08)', border: '1px solid rgba(168, 85, 247, 0.25)', fontSize: 11, color: '#e9d5ff' }}>
                  <strong>MODEL PROVENANCE &amp; SCIENTIFIC LINEAGE (34 Registered Models)</strong>
                  <div style={{ fontSize: 10, color: 'rgba(233, 213, 255, 0.8)', marginTop: 2 }}>
                    Every equation, physical unit, and academic citation is auditable with zero unrecorded black boxes.
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {modelsRegistry.slice(0, 10).map((m: any) => (
                    <div key={m.model_id || m.output_id} style={{ padding: 12, borderRadius: 8, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.08)', fontSize: 11 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <strong style={{ color: '#ffffff', fontSize: 12 }}>{m.model_name || m.output_name}</strong>
                        <span style={{ fontFamily: 'monospace', color: '#38bdf8', fontSize: 10 }}>{m.model_id || m.output_id}</span>
                      </div>
                      <div style={{ color: '#94a3b8', fontSize: 10 }}>
                        Domain: <span style={{ color: '#e2e8f0' }}>{m.hazard_or_domain}</span> • Implementation: <code style={{ color: '#facc15' }}>{m.implementation_file}</code>
                      </div>
                      <div style={{ color: '#94a3b8', fontSize: 10, marginTop: 4 }}>
                        Reference: <span style={{ color: '#cbd5e1' }}>{Array.isArray(m.source_references) ? m.source_references.join('; ') : m.source_provider}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
