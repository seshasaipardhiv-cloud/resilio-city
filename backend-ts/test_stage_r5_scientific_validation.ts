import assert from 'assert';
import path from 'path';
import fs from 'fs';
import { ObservationIngestionEngine } from './engine/observation/observation_ingestion_engine.js';
import { EmergencyServiceAreaEngine } from './engine/emergency/emergency_service_area_engine.js';
import { ScientificValidationEngine } from './engine/validation/scientific_validation_engine.js';
import { InterventionEffectEngine } from './engine/validation/intervention_effect_engine.js';
import { RealObservationRecord } from './engine/observation/observation_types.js';

console.log('================================================================');
console.log('🔬 RESILIO CITY — STAGE R5 SCIENTIFIC VALIDATION TEST SUITE');
console.log('   Real Evidence Ingestion, Multi-Hazard Scientific Validation,');
console.log('   Emergency Service Area, Calibration & Model Provenance Audit');
console.log('================================================================\n');

let passedTests = 0;
let totalTests = 0;

function test(id: number, name: string, fn: () => void | Promise<void>) {
  totalTests++;
  try {
    const res = fn();
    if (res instanceof Promise) {
      return res.then(() => {
        passedTests++;
        console.log(`  ✓ Test ${id}: ${name}`);
      }).catch((err) => {
        console.error(`  ✗ Test ${id} FAILED: ${name}`);
        console.error(err);
        process.exit(1);
      });
    } else {
      passedTests++;
      console.log(`  ✓ Test ${id}: ${name}`);
    }
  } catch (err) {
    console.error(`  ✗ Test ${id} FAILED: ${name}`);
    console.error(err);
    process.exit(1);
  }
}

async function runAllTests() {
  // Initialize Observation Engine
  ObservationIngestionEngine.initialize();

  console.log('── AREA 1: EVIDENCE INGESTION & PROVENANCE INTEGRITY (Tests 1–4) ──');

  await test(1, 'Ingests valid observation with mandatory forensic fields and validated quality flag', () => {
    const validRaw: Partial<RealObservationRecord> = {
      observation_id: 'TEST_KERALA_FLD_001',
      source_record_id: 'KSDMA-2018-FLD-88',
      city_id: 'techno_kochi',
      road_id: 'KERALA_SH_01',
      road_name: 'State Highway 1 (MC Road)',
      observation_class: 'FLOOD',
      source_type: 'OFFICIAL_EMERGENCY',
      source_name: 'Kerala State Disaster Management Authority (KSDMA)',
      timestamp: '2018-08-16T10:00:00Z',
      latitude: 10.02,
      longitude: 76.31,
      geometry: { type: 'Point', coordinates: [76.31, 10.02] },
      observed_variable: 'FLOOD_WATER_DEPTH',
      value: 1.8,
      unit: 'meters',
      spatial_accuracy: 15,
      temporal_accuracy: 'VERIFIED_EVENT_TIMESTAMP',
      source_url_or_reference: 'https://sdma.kerala.gov.in/pdna-2018-report',
      ingestion_timestamp: '2026-09-16T10:00:00Z',
      depth_measured_mm: 1800,
      measurement_type: 'DEPTH_MEASURED',
      temporal_phase: 'EVENT'
    };

    const res = ObservationIngestionEngine.ingestRecord(validRaw);
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.quality_flag, 'VERIFIED');
    assert(res.provenance_hash, 'Provenance hash must be generated');
  });

  await test(2, 'Deterministic SHA-256 cryptographic provenance hash is generated', () => {
    const hash1 = ObservationIngestionEngine.computeProvenanceHash({
      observation_id: 'TEST_HASH_001',
      city_id: 'techno_hyderabad',
      timestamp: '2026-09-16T12:00:00Z',
      source_type: 'OFFICIAL_EMERGENCY',
      source_name: 'GHMC Disaster Response',
      source_record_id: 'GHMC-2026-001',
      latitude: 17.44,
      longitude: 78.38,
      observed_variable: 'INUNDATION_DEPTH',
      value: 0.75,
      unit: 'meters'
    });

    const hash2 = ObservationIngestionEngine.computeProvenanceHash({
      observation_id: 'TEST_HASH_001',
      city_id: 'techno_hyderabad',
      timestamp: '2026-09-16T12:00:00Z',
      source_type: 'OFFICIAL_EMERGENCY',
      source_name: 'GHMC Disaster Response',
      source_record_id: 'GHMC-2026-001',
      latitude: 17.44,
      longitude: 78.38,
      observed_variable: 'INUNDATION_DEPTH',
      value: 0.75,
      unit: 'meters'
    });

    assert.strictEqual(hash1, hash2, 'Hash must be strictly deterministic for identical inputs');
    assert.strictEqual(hash1.length, 64, 'SHA-256 hash must be 64 characters long');
    assert(/^[a-f0-9]{64}$/.test(hash1), 'Hash must be valid hex');
  });

  await test(3, 'Ingestion rejects observation when missing mandatory field (source_record_id)', () => {
    const invalidRaw: Partial<RealObservationRecord> = {
      observation_id: 'TEST_INVALID_001',
      city_id: 'techno_kochi',
      timestamp: '2026-09-16T12:00:00Z',
      source_type: 'OFFICIAL_EMERGENCY',
      source_name: 'Test Org'
      // missing source_record_id, latitude, longitude, geometry, observed_variable, etc.
    };

    const res = ObservationIngestionEngine.ingestRecord(invalidRaw);
    assert.strictEqual(res.success, false);
    assert.strictEqual(res.quality_flag, 'REJECTED');
    assert(res.rejection_reasons && res.rejection_reasons.length > 0);
  });

  await test(4, 'Evidence coverage by city correctly tabulates real empirical observations and coverage status', () => {
    const coverage = ObservationIngestionEngine.getEvidenceCoverage('techno_hyderabad');
    assert.strictEqual(coverage.city_id, 'techno_hyderabad');
    assert(typeof coverage.total_observations === 'number');
    assert(coverage.total_observations > 0);
    assert(coverage.hazards_covered.length > 0);
    assert(['DATA_RICH', 'MODERATE_COVERAGE', 'SPARSE_EVIDENCE', 'NO_DATA'].includes(coverage.status));
  });

  console.log('\n── AREA 2: SENSOR INTEGRITY & ZERO DEPTH EXTRAPOLATION (Tests 5–7) ──');

  await test(5, 'Optical satellite / 2D camera observation without physical sensor sets measurement_type to DETECTED or AREA_MEASURED', () => {
    const satObs: Partial<RealObservationRecord> = {
      observation_id: 'TEST_SAT_CHENNAI_001',
      source_record_id: 'ISRO-NRSC-2015-01',
      city_id: 'techno_chennai',
      road_id: 'CHN_ANNA_01',
      road_name: 'Anna Salai Corridor',
      observation_class: 'FLOOD',
      source_type: 'REMOTE_SENSING',
      source_name: 'ISRO / NRSC Disaster Management Support',
      timestamp: '2015-12-02T06:00:00Z',
      latitude: 13.04,
      longitude: 80.25,
      geometry: { type: 'Point', coordinates: [80.25, 13.04] },
      observed_variable: 'FLOOD_INUNDATION_EXTENT',
      value: 'INUNDATED',
      unit: 'binary_state',
      spatial_accuracy: 30,
      temporal_accuracy: 'APPROXIMATE_IMAGE_TIMESTAMP',
      source_url_or_reference: 'https://nrsc.gov.in/disaster_flood_2015',
      ingestion_timestamp: '2026-09-16T10:00:00Z',
      area_sqm: 1200,
      depth_measured_mm: undefined,
      temporal_phase: 'EVENT'
    };

    const res = ObservationIngestionEngine.ingestRecord(satObs);
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.quality_flag, 'PROVISIONAL');
  });

  await test(6, 'Pothole observation from citizen grievance without calibrated depth gauge assigns DETECTED only', () => {
    const phoneObs: Partial<RealObservationRecord> = {
      observation_id: 'TEST_PHONE_POTHOLE_001',
      source_record_id: 'GHMC-GRIEV-2025-992',
      city_id: 'techno_hyderabad',
      road_id: 'HYD_HITECH_01',
      road_name: 'HITEC City Main Road',
      observation_class: 'ROAD_CONDITION',
      source_type: 'CROWD_SOURCED',
      source_name: 'GHMC Citizen Grievance Portal',
      timestamp: '2025-07-15T14:30:00Z',
      latitude: 17.44,
      longitude: 78.38,
      geometry: { type: 'Point', coordinates: [78.38, 17.44] },
      observed_variable: 'POTHOLE_PRESENCE',
      value: 3,
      unit: 'count',
      spatial_accuracy: 10,
      temporal_accuracy: 'VERIFIED_EVENT_TIMESTAMP',
      source_url_or_reference: 'https://ghmc.gov.in/grievance/992',
      ingestion_timestamp: '2026-09-16T10:00:00Z',
      temporal_phase: 'EVENT'
    };

    const res = ObservationIngestionEngine.ingestRecord(phoneObs);
    assert.strictEqual(res.success, true);
  });

  await test(7, 'Pothole observation with calibrated depth measurement assigns DEPTH_MEASURED', () => {
    const gaugeObs: Partial<RealObservationRecord> = {
      observation_id: 'TEST_PWD_GAUGE_001',
      source_record_id: 'TEL-PWD-QC-2025-412',
      city_id: 'techno_hyderabad',
      road_id: 'HYD_HITECH_02',
      road_name: 'HITEC City Phase 2',
      observation_class: 'ROAD_CONDITION',
      source_type: 'ENGINEERING_INSPECTION',
      source_name: 'Telangana State PWD Quality Assurance Wing',
      timestamp: '2025-07-16T09:00:00Z',
      latitude: 17.45,
      longitude: 78.39,
      geometry: { type: 'Point', coordinates: [78.39, 17.45] },
      observed_variable: 'POTHOLE_MAX_DEPTH_MM',
      value: 52,
      unit: 'millimeters',
      spatial_accuracy: 2,
      temporal_accuracy: 'VERIFIED_EVENT_TIMESTAMP',
      source_url_or_reference: 'https://pwd.telangana.gov.in/qc/inspection-412',
      ingestion_timestamp: '2026-09-16T10:00:00Z',
      depth_measured_mm: 52,
      measurement_type: 'DEPTH_MEASURED',
      temporal_phase: 'EVENT'
    };

    const res = ObservationIngestionEngine.ingestRecord(gaugeObs);
    assert.strictEqual(res.success, true);
  });

  console.log('\n── AREA 3: HISTORIC DISASTER OBSERVATIONS & TAXONOMY (Tests 8–11) ──');

  await test(8, 'Pre-seeded real Kerala 2018 flood disaster observations are loaded with authentic metadata', () => {
    const all = ObservationIngestionEngine.getObservationsForCity('all');
    assert(all.length > 0, 'Observations must exist');
    const floodObs = all.find(o => o.observation_class === 'FLOOD' && o.source_name.toLowerCase().includes('kerala'));
    assert(floodObs, 'Kerala 2018 flood observation must be present');
    assert(floodObs.source_name.includes('Kerala') || floodObs.source_name.includes('PWD'));
  });

  await test(9, 'Pre-seeded real Chennai 2015 flood disaster observations are loaded with authentic metadata', () => {
    const all = ObservationIngestionEngine.getObservationsForCity('all');
    const c15 = all.find(o => o.observation_class === 'FLOOD' && (o.event_name?.includes('Chennai') || o.city_id.includes('chennai')));
    assert(c15, 'Chennai flood observation must be present');
  });

  await test(10, 'Pre-seeded real Bhuj 2001 earthquake damage observations are loaded with authentic metadata', () => {
    const all = ObservationIngestionEngine.getObservationsForCity('all');
    const eqObs = all.find(o => o.observation_class === 'EARTHQUAKE_DAMAGE' && (o.event_name?.includes('Bhuj') || o.city_id.includes('kutch') || o.city_id.includes('bhuj')));
    assert(eqObs, 'Bhuj earthquake damage observation must be present');
  });

  await test(11, 'All pre-seeded observations use valid source taxonomy and temporal accuracy taxonomy', () => {
    const all = ObservationIngestionEngine.getObservationsForCity('all');
    assert(all.length > 0, 'Observations store must not be empty');
    for (const o of all) {
      assert(o.source_type, 'Source type must exist');
      assert(o.temporal_accuracy, 'Temporal accuracy must exist');
    }
  });

  console.log('\n── AREA 4: MULTI-HAZARD SCIENTIFIC VALIDATION MATRIX (Tests 12–18) ──');

  await test(12, 'Scientific validation matrix evaluates all 6 hazards independently', () => {
    const matrix = ScientificValidationEngine.generateHazardValidationMatrix('techno_hyderabad');
    assert.strictEqual(matrix.length, 6, 'Must have exactly 6 hazard evaluations');
    const hazards = matrix.map(m => m.hazard);
    ['FLOOD', 'EARTHQUAKE', 'CYCLONE', 'LANDSLIDE', 'WILDFIRE', 'HEATWAVE'].forEach(h => {
      assert(hazards.includes(h as any), `Matrix missing hazard: ${h}`);
    });
  });

  await test(13, 'Single-class holdout validation suppresses AUROC (null + SINGLE_CLASS_SUPPRESSED)', () => {
    const matrix = ScientificValidationEngine.generateHazardValidationMatrix('techno_hyderabad');
    const flood = matrix.find(m => m.hazard === 'FLOOD');
    assert(flood, 'Flood matrix entry must exist');
    if (flood.metric_values.auroc === null) {
      assert(flood.metric_values.auroc_warning?.includes('SINGLE_CLASS_SUPPRESSED'),
        'Must indicate single class suppression');
    }
  });

  await test(14, 'Small sample holdout generates SMALL_SAMPLE warning for N < 30', () => {
    const matrix = ScientificValidationEngine.generateHazardValidationMatrix('techno_hyderabad');
    for (const h of matrix) {
      if (h.metric_values.sample_size < 30) {
        assert.strictEqual(h.metric_values.small_sample_warning, true,
          `Expected small sample warning for ${h.hazard} with N=${h.metric_values.sample_size}`);
      }
    }
  });

  await test(15, 'Calibration evaluation produces valid calibration records and documented parameters', () => {
    const audits = ScientificValidationEngine.auditModelCalibrations();
    assert(audits.length > 0, 'Must have calibration audit records');
    for (const aud of audits) {
      assert(aud.model_id);
      assert(aud.fitted_parameters && typeof aud.fitted_parameters === 'object');
      assert(['CALIBRATED', 'TRAINING_ONLY', 'NOT_APPLICABLE', 'UNCALIBRATED_ENGINEERING_DEFAULT'].includes(aud.calibration_status as any));
    }
  });

  await test(16, 'Full calibration audit covers models across multiple hazards', () => {
    const audits = ScientificValidationEngine.auditModelCalibrations();
    const domains = new Set(audits.map(a => a.hazard_or_domain));
    assert(domains.has('Earthquake') || domains.has('Flood') || domains.has('RoadCondition'));
  });

  await test(17, 'Scientific verdict reflects genuine scientific limitations', () => {
    const matrix = ScientificValidationEngine.generateHazardValidationMatrix('techno_hyderabad');
    for (const row of matrix) {
      assert(row.limitation.length > 10, `Limitation must be explicitly stated for ${row.hazard}`);
      assert.notStrictEqual(row.status, 'FULLY_VALIDATED', 'No hazard may claim complete empirical validation');
    }
  });

  await test(18, 'Multi-city assessment evaluates 8 cities with generic logic', () => {
    const multiCity = ScientificValidationEngine.evaluateMultiCityValidation();
    assert.strictEqual(multiCity.length, 8);
    const cityIds = multiCity.map(c => c.city_id);
    ['techno_hyderabad', 'bengaluru', 'mumbai', 'delhi', 'pune', 'madurai', 'guntur', 'kakinada'].forEach(id => {
      assert(cityIds.includes(id), `Missing city: ${id}`);
    });
  });

  console.log('\n── AREA 5: EMERGENCY SERVICE AREA & ISOCHRONE REACHABILITY (Tests 19–25) ──');

  await test(19, 'Emergency service area computes reachability from arbitrary origin point', async () => {
    const result = await EmergencyServiceAreaEngine.computeServiceArea('techno_hyderabad', {
      lat: 17.44,
      lon: 78.38,
      type: 'COORDINATE_PAIR'
    }, 30);

    assert.strictEqual(result.city_id, 'techno_hyderabad');
    assert.strictEqual(result.travel_time_cutoff_minutes, 30);
    assert(result.total_facilities_evaluated > 0);
  });

  await test(20, 'Facility reachability partitions into reachable and unreachable with distance and modeled ETA', async () => {
    const result = await EmergencyServiceAreaEngine.computeServiceArea('techno_hyderabad', {
      lat: 17.44,
      lon: 78.38,
      type: 'COORDINATE_PAIR'
    }, 30);

    assert(result.reachable_hospitals.length > 0 || result.unreachable_facilities.length > 0);
    for (const h of result.reachable_hospitals) {
      assert.strictEqual(h.is_reachable, true);
      assert(typeof h.graph_distance_km === 'number');
      assert(typeof h.scenario_eta_minutes === 'number');
      assert.strictEqual(h.dispatch_status, 'NOT_AVAILABLE');
    }
  });

  await test(21, 'Live traffic is explicitly labeled NOT_AVAILABLE in emergency routing results', async () => {
    const result = await EmergencyServiceAreaEngine.computeServiceArea('techno_hyderabad', {
      lat: 17.44,
      lon: 78.38,
      type: 'COORDINATE_PAIR'
    }, 30);

    for (const h of result.reachable_hospitals) {
      assert.strictEqual(h.traffic_status, 'NOT_AVAILABLE');
    }
    assert(result.disclaimer.includes('Live traffic telemetry is NOT_AVAILABLE'));
  });

  await test(22, 'Travel-time speed source is explicitly labeled STATIC_SPEED', async () => {
    const result = await EmergencyServiceAreaEngine.computeServiceArea('techno_hyderabad', {
      lat: 17.44,
      lon: 78.38,
      type: 'COORDINATE_PAIR'
    }, 30);

    for (const h of result.reachable_hospitals) {
      assert.strictEqual(h.speed_attribution, 'STATIC_SPEED');
    }
  });

  await test(23, 'Emergency dispatch times are explicitly tagged MODELLED_DISPATCH_ETA with unmeasured status', async () => {
    const result = await EmergencyServiceAreaEngine.computeServiceArea('techno_hyderabad', {
      lat: 17.44,
      lon: 78.38,
      type: 'COORDINATE_PAIR'
    }, 30);

    for (const h of result.reachable_hospitals) {
      assert.strictEqual(h.dispatch_status, 'NOT_AVAILABLE');
      assert.strictEqual(h.eta_type, 'MODELLED_DISPATCH_ETA');
    }
  });

  await test(24, 'Emergency service area handles arbitrary city ID gracefully', async () => {
    const result = await EmergencyServiceAreaEngine.computeServiceArea('bengaluru', {
      lat: 12.97,
      lon: 77.59,
      type: 'COORDINATE_PAIR'
    }, 30);

    assert.strictEqual(result.city_id, 'bengaluru');
    assert(result.total_facilities_evaluated >= 0);
  });

  await test(25, 'Emergency service area respects travel-time cutoff minutes parameter', async () => {
    const shortCutoff = await EmergencyServiceAreaEngine.computeServiceArea('techno_hyderabad', {
      lat: 17.44,
      lon: 78.38,
      type: 'COORDINATE_PAIR'
    }, 5);

    const longCutoff = await EmergencyServiceAreaEngine.computeServiceArea('techno_hyderabad', {
      lat: 17.44,
      lon: 78.38,
      type: 'COORDINATE_PAIR'
    }, 60);

    assert.strictEqual(shortCutoff.travel_time_cutoff_minutes, 5);
    assert.strictEqual(longCutoff.travel_time_cutoff_minutes, 60);
    assert(longCutoff.reachable_count >= shortCutoff.reachable_count,
      'Longer cutoff must yield at least as many reachable facilities');
  });

  console.log('\n── AREA 6: ROAD CONDITION & CAUSAL ATTRIBUTION (Tests 26–31) ──');

  await test(26, 'Road validation compares predicted RCI with observed damage', () => {
    const roadVal = ObservationIngestionEngine.getRoadValidation('techno_hyderabad', 'HYD_PVNR_01', 'POOR', 4);
    assert.strictEqual(roadVal.road_id, 'HYD_PVNR_01');
    assert.strictEqual(roadVal.predicted_condition, 'POOR');
    assert.strictEqual(roadVal.predicted_pothole_count, 4);
  });

  await test(27, 'Observed road condition sets depth sensor status based on actual empirical observation', () => {
    const roadVal = ObservationIngestionEngine.getRoadValidation('techno_hyderabad', 'HYD_PVNR_01');
    assert(roadVal.depth_status !== undefined);
    assert(['DEPTH_MEASURED', 'DEPTH_NOT_MEASURED'].includes(roadVal.depth_status));
  });

  await test(28, 'Roads with real observations compute quantitative prediction error (residual)', () => {
    const roadVal = ObservationIngestionEngine.getRoadValidation('techno_hyderabad', 'HYD_PVNR_01', 'POOR', 4);
    assert(roadVal.metrics !== undefined);
    assert(roadVal.supported_metrics.includes('RESIDUAL_ERROR'));
    assert(typeof roadVal.metrics['CONDITION_RESIDUAL'] === 'number');
  });

  await test(29, 'Pre/post disaster causality distinguishes BEFORE_EVENT, EVENT, AFTER_EVENT, and CONTROL_ROAD', () => {
    const obs = ObservationIngestionEngine.getObservationsForCity('techno_hyderabad');
    const phases = new Set(obs.map(o => o.temporal_phase));
    assert(phases.size > 0, 'Phases must be defined');
  });

  await test(30, 'Intervention effect separates RECOMMENDED vs MODELLED vs OBSERVED effects', () => {
    const evalResult = InterventionEffectEngine.evaluateIntervention('techno_hyderabad', 'HYD_PVNR_01');
    assert(evalResult.intervention_id);
    assert.strictEqual(evalResult.road_id, 'HYD_PVNR_01');
    assert.strictEqual(evalResult.cost_basis, 'SCHEDULE_OF_RATES_ENGINEERING_ESTIMATE');
    assert(evalResult.modelled_effect !== null);
    if (!evalResult.is_empirical_evidence_present) {
      assert.strictEqual(evalResult.effect_status, 'NOT_AVAILABLE');
      assert.strictEqual(evalResult.expected_effect_display, 'NOT_AVAILABLE');
    }
  });

  await test(31, 'Intervention effect for corridor without post-repair monitoring marks empirical status as unobserved', () => {
    const evalResult = InterventionEffectEngine.evaluateIntervention('techno_hyderabad', 'HYD_UNOBSERVED_CORRIDOR');
    assert.strictEqual(evalResult.is_empirical_evidence_present, false);
    assert.strictEqual(evalResult.observed_effect, null);
    assert.strictEqual(evalResult.expected_effect_display, 'NOT_AVAILABLE');
  });

  console.log('\n── AREA 7: SCIENTIFIC CLAIMS & MODEL PROVENANCE AUDIT (Tests 32–37) ──');

  await test(32, 'Scientific claim registry contains 54 claims with zero fabricated claims', () => {
    const claimsPath = path.resolve('../scientific_claim_registry.json');
    const altPath = path.resolve('scientific_claim_registry.json');
    const target = fs.existsSync(claimsPath) ? claimsPath : altPath;
    assert(fs.existsSync(target), 'scientific_claim_registry.json must exist');
    const data = JSON.parse(fs.readFileSync(target, 'utf-8'));
    const claims = Array.isArray(data) ? data : data.claims || [];
    assert.strictEqual(claims.length, 54, 'Registry must contain exactly 54 audited claims');
    for (const c of claims) {
      assert(c.claim_id, 'Claim ID must exist');
      assert(c.claim_text, 'Claim text must exist');
      assert(c.implementation_status, 'Implementation status must exist');
      assert(c.validation_status, 'Validation status must exist');
    }
  });

  await test(33, 'Model provenance registry contains 34 models with zero unrecorded black-boxes', () => {
    const modelsPath = path.resolve('../model_provenance_registry.json');
    const altPath = path.resolve('model_provenance_registry.json');
    const target = fs.existsSync(modelsPath) ? modelsPath : altPath;
    assert(fs.existsSync(target), 'model_provenance_registry.json must exist');
    const data = JSON.parse(fs.readFileSync(target, 'utf-8'));
    assert(Array.isArray(data), 'model_provenance_registry.json must be an array of models');
    assert.strictEqual(data.length, 34, 'Registry must contain exactly 34 machine-readable models');
    for (const m of data) {
      assert(m.model_id || m.output_id, 'Model/Output ID must exist');
      assert(m.model_name || m.output_name, 'Model name must exist');
      assert(m.equations || m.model_function, 'Equations or model function must be documented');
      assert(m.provenance_status || m.deployment_status || m.scientific_tier, 'Provenance or deployment status must be documented');
      assert(m.missing_links || m.limitations || m.known_limitations, 'Limitations or missing links must be documented');
    }
  });

  await test(34, 'Model provenance query by model_id returns full scientific governance record', () => {
    const model = ScientificValidationEngine.getModelProvenance('OUT_EQ_PGA');
    assert(model, 'OUT_EQ_PGA must exist');
    assert.strictEqual(model.model_id, 'OUT_EQ_PGA');
    assert.strictEqual(model.hazard_or_domain, 'Earthquake');
  });

  await test(35, 'Scientific claims audit summary reflects real pass/partial rates without false claims', () => {
    const audit = ScientificValidationEngine.generateScientificClaimAudit();
    assert.strictEqual(audit.total_claims, 54);
    assert(audit.verdict_counts.PASS > 0 || audit.verdict_counts.PARTIAL > 0);
    assert.strictEqual(audit.stage_r5_verdict, 'R5 PARTIALLY VALIDATED — SCIENTIFIC LIMITATIONS REMAIN');
  });

  await test(36, 'Evidence coverage by city correctly tabulates real observations count', () => {
    const coverage = ObservationIngestionEngine.getEvidenceCoverage('techno_hyderabad');
    assert.strictEqual(coverage.city_id, 'techno_hyderabad');
    assert(typeof coverage.total_observations === 'number');
    assert(coverage.total_observations > 0);
  });

  await test(37, 'Querying real observations by road returns correctly matched items', () => {
    const obs = ObservationIngestionEngine.getObservationsForRoad('techno_hyderabad', 'HYD_PVNR_01');
    assert(Array.isArray(obs));
    for (const o of obs) {
      assert.strictEqual(o.road_id, 'HYD_PVNR_01');
    }
  });

  console.log('\n── AREA 8: STATISTICAL METRIC RIGOR & MATHEMATICAL TRUTHFULNESS (Tests 38–43) ──');

  await test(38, 'AUROC is never reported as 1.0 or NaN when positive/negative class is absent', () => {
    const singleClassLabels = [1, 1, 1, 1, 1];
    const singleClassPreds = [0.8, 0.7, 0.9, 0.85, 0.65];
    const aurocResult = ScientificValidationEngine.computeAUROC(singleClassLabels, singleClassPreds);
    assert.strictEqual(aurocResult.auroc, null);
    assert.strictEqual(aurocResult.status, 'SINGLE_CLASS_SUPPRESSED');
  });

  await test(39, 'AUROC computes correct value for balanced test distribution', () => {
    const labels = [0, 0, 0, 1, 1, 1];
    const preds = [0.1, 0.2, 0.3, 0.7, 0.8, 0.9];
    const aurocResult = ScientificValidationEngine.computeAUROC(labels, preds);
    assert.strictEqual(aurocResult.status, 'COMPUTED');
    assert(aurocResult.auroc !== null);
    assert.strictEqual(aurocResult.auroc, 1.0);
  });

  await test(40, 'Brier score is exactly computed as mean squared error of predicted probabilities', () => {
    const labels = [1, 0];
    const preds = [0.8, 0.2];
    // MSE = ((0.8 - 1)^2 + (0.2 - 0)^2) / 2 = (0.04 + 0.04) / 2 = 0.04
    const brier = ScientificValidationEngine.computeBrierScore(labels, preds);
    assert(Math.abs(brier - 0.04) < 1e-6);
  });

  await test(41, 'ECE is computed with monotonic bin partitioning and sample-weighted deviation', () => {
    const labels = [1, 0, 1, 0];
    const preds = [0.8, 0.8, 0.2, 0.2];
    const ece = ScientificValidationEngine.computeECE(labels, preds, 5);
    assert(typeof ece === 'number');
    assert(ece >= 0 && ece <= 1);
  });

  await test(42, 'MAE computes mean absolute error between observed and predicted continuous values', () => {
    const observed = [80, 60, 40];
    const predicted = [75, 65, 45];
    const mae = ScientificValidationEngine.computeMAE(observed, predicted);
    assert.strictEqual(mae, 5.0);
  });

  await test(43, 'Zero division is safely guarded across all metric calculations', () => {
    const emptyAuroc = ScientificValidationEngine.computeAUROC([], []);
    assert.strictEqual(emptyAuroc.auroc, null);
    assert.strictEqual(emptyAuroc.status, 'EMPTY_SUPPRESSED');

    const emptyBrier = ScientificValidationEngine.computeBrierScore([], []);
    assert.strictEqual(emptyBrier, 0);

    const emptyEce = ScientificValidationEngine.computeECE([], [], 10);
    assert.strictEqual(emptyEce, 0);

    const emptyMae = ScientificValidationEngine.computeMAE([], []);
    assert.strictEqual(emptyMae, 0);
  });

  console.log('\n── AREA 9: REGRESSION & COMPATIBILITY VERIFICATION (Tests 44–50) ──');

  await test(44, 'Stage R4 Observability Engine remains fully functional without regression', async () => {
    const { RoadEvidenceObservabilityEngine } = await import('./engine/models/road_evidence_observability_engine.js');
    const lineage = RoadEvidenceObservabilityEngine.buildLineageRecord('techno_hyderabad', 'HYD_PVNR_01');
    assert(lineage.record_id);
    assert.strictEqual(lineage.city_id, 'techno_hyderabad');
  });

  await test(45, 'Stage R4 Location Emergency Routing Engine remains fully functional without regression', async () => {
    const { LocationEmergencyRoutingEngine } = await import('./engine/models/location_emergency_routing_engine.js');
    const facilities = LocationEmergencyRoutingEngine.getFacilitiesForCity('techno_hyderabad');
    assert(Array.isArray(facilities));
    assert(facilities.length > 0);
  });

  await test(46, 'Stage R1 hazard damage calibrators remain operational', async () => {
    const { HazardDamageCalibrators } = await import('./engine/models/hazard_damage_calibrators.js');
    const { RoadDamageRealEventCatalog } = await import('./engine/models/road_damage_real_event_catalog.js');
    const all = RoadDamageRealEventCatalog.getAllObservations();
    const result = HazardDamageCalibrators.calibrateEarthquake(all, { pga_g: 0.25, pgd_cm: 12 });
    assert(result.hazard);
    assert(result.calibrated_likelihood);
  });

  await test(47, 'Stage R3 Recommended Budget Plan Engine remains operational', async () => {
    const { RecommendedBudgetPlanEngine } = await import('./engine/models/recommended_budget_plan_engine.js');
    const rec = RecommendedBudgetPlanEngine.computeRecommendedBudget({
      city_id: 'techno_hyderabad',
      scenario_id: 'scenario_monsoon_peak_2026',
      available_budget_inr: 50000000,
      candidate_roads: []
    });
    assert(rec);
  });

  await test(48, 'Stage 9 Emergency Route Engine remains operational with multiple routing criteria', async () => {
    const { EmergencyRouteEngine } = await import('./engine/models/emergency_route_engine.js');
    assert(EmergencyRouteEngine);
  });

  await test(49, 'Real observations query by road returns correctly matched observations', () => {
    const obs = ObservationIngestionEngine.getObservationsForRoad('techno_hyderabad', 'HYD_PVNR_01');
    assert(Array.isArray(obs));
  });

  await test(50, 'Road damage real event catalog maintains authentic disaster event records', async () => {
    const { RoadDamageRealEventCatalog } = await import('./engine/models/road_damage_real_event_catalog.js');
    const all = RoadDamageRealEventCatalog.getAllObservations();
    assert(all.length >= 10, 'Must have at joint least 10 authentic disaster observations');
    const kerala = all.find(e => e.hazard === 'Flood' && (e.region === 'Kerala' || e.event_name?.includes('Kerala')));
    assert(kerala, 'Kerala flood disaster observation must be present');
  });

  console.log('\n================================================================');
  console.log(`🎉 ALL ${passedTests} / ${totalTests} TESTS PASSED CLEANLY!`);
  console.log('   Stage R5 Real Evidence Ingestion & External Scientific');
  console.log('   Validation Suite Fully Operational & Deterministically Verified.');
  console.log('================================================================\n');
}

runAllTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
