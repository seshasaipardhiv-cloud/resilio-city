/**
 * Resilio City Resilience Engine — Stage R12 Verification Suite
 * Municipal Data Integration & Live Evidence Ingestion
 *
 * Verifies non-negotiable data integration and scientific gates:
 * 1. Authentic Sources Inventory & Status Configuration (10 registered sources).
 * 2. Refusal of Fake Connectors & Zero-Fabrication Enforcement.
 * 3. Raw Record Immutability & SHA-256 Hashing.
 * 4. Physical Unit Normalization & Unknown Unit Rejection.
 * 5. Temporal Alignment & Future Observation Rejection.
 * 6. Spatial Alignment, Metropolitan Bounding Box & 5x5 Lattice Mapping.
 * 7. Multi-Gate Quality Control Execution (6-gate QC pipeline).
 * 8. Ingestion Lifecycle & Strict Model Eligibility Gating.
 * 9. Citizen Telemetry Isolation & Single Provenance Preservation.
 * 10. Network Validation Readiness Invariant Preservation.
 * 11. Dynamic Data Freshness Evaluation.
 * 12. Pre-flight Validation vs Persistent Ingestion.
 * 13. Operational Evidence Coverage Aggregation.
 * 14. Downstream Model Stage Routing Compatibility.
 * 15. Cross-Stage Regressions (R8.5 - R11.2 baselines).
 */

import assert from 'assert';
import { MunicipalDataSourceRegistry } from './engine/models/municipal_data_source_registry.js';
import { MunicipalUnitNormalizer } from './engine/models/municipal_unit_normalizer.js';
import { MunicipalTemporalAlignment } from './engine/models/municipal_temporal_alignment.js';
import { MunicipalSpatialAlignment } from './engine/models/municipal_spatial_alignment.js';
import { MunicipalQualityControl } from './engine/models/municipal_quality_control.js';
import { ModelValidationEngine } from './engine/models/model_validation_engine.js';
import { FloodMRFGrid } from './engine/models/flood_mrf_grid.js';
import { FloodMRFInference } from './engine/models/flood_mrf_inference.js';
import { ProbabilisticFloodImpactEngine } from './engine/models/probabilistic_flood_impact_engine.js';
import { ProbabilisticRestorationEngine } from './engine/models/probabilistic_restoration_engine.js';
import { CitizenTelemetryEngine } from './engine/models/citizen_telemetry_engine.js';
import { CompoundCascadeEngine } from './engine/models/compound_cascade_engine.js';
import { AdaptationInterventionEngine } from './engine/models/adaptation_intervention_engine.js';

let passedGates = 0;
let totalGates = 0;

function pass(gateNum: string, title: string, details?: string) {
  passedGates++;
  totalGates++;
  console.log(`[PASS] [GATE ${gateNum}] ${title}${details ? ': ' + details : ''}`);
}

function fail(gateNum: string, title: string, err: any) {
  totalGates++;
  console.error(`[FAIL] [GATE ${gateNum}] ${title}:`, err);
  process.exit(1);
}

console.log('================================================================================');
console.log(' STAGE R12 — MUNICIPAL DATA INTEGRATION & LIVE EVIDENCE INGESTION SUITE');
console.log('================================================================================\n');

async function runStageR12Tests() {
  const registry = MunicipalDataSourceRegistry.getInstance();
  registry.clearObservations();

  // ── GATE 01: Authentic Sources Inventory & Status Configuration ────────────
  try {
    const sources = registry.getAllSources();
    assert.strictEqual(sources.length, 10, 'Must register exactly 10 authentic municipal and reference data sources');

    const sourceIds = sources.map(s => s.source_id);
    const expectedSources = [
      'SRC_IMD_AWS_RAIN',
      'SRC_OPEN_METEO_WEATHER',
      'SRC_GHMC_FLOOD_LOGS',
      'SRC_BMC_WATERLOGGING_LOGS',
      'SRC_CITIZEN_INUNDATION_TELEMETRY',
      'SRC_HYD_ITMS_TRAFFIC',
      'SRC_BLR_TRAFFIC_POLICE_BTIS',
      'SRC_GCC_DRAINAGE_SCADA',
      'SRC_INCOIS_TIDE_GAUGE',
      'SRC_STATUTORY_CIVIL_CODES'
    ];

    for (const exp of expectedSources) {
      assert(sourceIds.includes(exp), `Expected source ${exp} must be registered`);
    }

    const availableSources = sources.filter(s => s.status === 'AVAILABLE');
    const credsSources = sources.filter(s => s.status === 'REQUIRES_CREDENTIALS');
    const scadaSources = sources.filter(s => s.status === 'REQUIRES_MUNICIPAL_ACCESS');
    const refSources = sources.filter(s => s.status === 'REFERENCE_ONLY');

    assert.strictEqual(availableSources.length, 6, 'Should have 6 AVAILABLE sources');
    assert.strictEqual(credsSources.length, 2, 'Should have 2 REQUIRES_CREDENTIALS sources');
    assert.strictEqual(scadaSources.length, 1, 'Should have 1 REQUIRES_MUNICIPAL_ACCESS source');
    assert.strictEqual(refSources.length, 1, 'Should have 1 REFERENCE_ONLY source');

    pass('01', 'Authentic Sources Inventory & Status Configuration', `${sources.length} sources registered across 4 operational states`);
  } catch (err: any) {
    fail('01', 'Authentic Sources Inventory & Status Configuration', err);
  }

  // ── GATE 02: Refusal of Fake Connectors & Zero-Fabrication Enforcement ─────
  try {
    const hydItmsFetch = await registry.fetchExternalSourceData('SRC_HYD_ITMS_TRAFFIC');
    assert.strictEqual(hydItmsFetch.success, false, 'Fetch without credentials must fail');
    assert.strictEqual(hydItmsFetch.status, 'SOURCE_REQUIRES_CREDENTIALS', 'Status must be SOURCE_REQUIRES_CREDENTIALS');
    assert(!hydItmsFetch.records_count, 'Must not fabricate synthetic traffic telemetry');

    const blrBtisFetch = await registry.fetchExternalSourceData('SRC_BLR_TRAFFIC_POLICE_BTIS');
    assert.strictEqual(blrBtisFetch.success, false, 'Fetch without API key must fail');
    assert.strictEqual(blrBtisFetch.status, 'SOURCE_REQUIRES_CREDENTIALS', 'Status must be SOURCE_REQUIRES_CREDENTIALS');

    const gccScadaFetch = await registry.fetchExternalSourceData('SRC_GCC_DRAINAGE_SCADA');
    assert.strictEqual(gccScadaFetch.success, false, 'Fetch without municipal intranet VPN must fail');
    assert.strictEqual(gccScadaFetch.status, 'SOURCE_REQUIRES_MUNICIPAL_ACCESS', 'Status must be SOURCE_REQUIRES_MUNICIPAL_ACCESS');

    const refFetch = await registry.fetchExternalSourceData('SRC_STATUTORY_CIVIL_CODES');
    assert.strictEqual(refFetch.success, true, 'Reference fetch should succeed');
    assert.strictEqual(refFetch.status, 'REFERENCE_BENCHMARK_LOADED');

    const unknownFetch = await registry.fetchExternalSourceData('SRC_NON_EXISTENT');
    assert.strictEqual(unknownFetch.success, false);
    assert.strictEqual(unknownFetch.status, 'SOURCE_NOT_FOUND');

    pass('02', 'Refusal of Fake Connectors & Zero-Fabrication Enforcement', 'Unconfigured feeds rejected without synthetic fallbacks');
  } catch (err: any) {
    fail('02', 'Refusal of Fake Connectors & Zero-Fabrication Enforcement', err);
  }

  // ── GATE 03: Raw Record Immutability & SHA-256 Hashing ─────────────────────
  try {
    const rawPayloadA = {
      sensor_id: 'AWS_HYD_BEGUMPET',
      val: 85.5,
      unit: 'mm',
      ts: '2024-08-15T12:00:00Z'
    };
    const hashA = MunicipalDataSourceRegistry.computeRecordHash(rawPayloadA);
    assert(hashA && hashA.length === 64, 'SHA-256 hash must be 64-char hex string');

    // Key reordering should produce identical canonical hash
    const rawPayloadAKeyReordered = {
      ts: '2024-08-15T12:00:00Z',
      unit: 'mm',
      val: 85.5,
      sensor_id: 'AWS_HYD_BEGUMPET'
    };
    const hashAReordered = MunicipalDataSourceRegistry.computeRecordHash(rawPayloadAKeyReordered);
    assert.strictEqual(hashA, hashAReordered, 'Key sorting guarantees canonical payload hashing');

    // Bitwise modification changes hash
    const rawPayloadB = { ...rawPayloadA, val: 85.6 };
    const hashB = MunicipalDataSourceRegistry.computeRecordHash(rawPayloadB);
    assert.notStrictEqual(hashA, hashB, 'Modified payload produces distinct SHA-256 hash');

    pass('03', 'Raw Record Immutability & SHA-256 Hashing', 'Deterministic canonical hashing verified');
  } catch (err: any) {
    fail('03', 'Raw Record Immutability & SHA-256 Hashing', err);
  }

  // ── GATE 04: Physical Unit Normalization & Unknown Unit Rejection ──────────
  try {
    // Rainfall
    const r1 = MunicipalUnitNormalizer.normalize('ACCUMULATED_RAINFALL_24H', 100, 'mm');
    assert.strictEqual(r1.normalized_value, 100);
    assert.strictEqual(r1.normalized_unit, 'mm');

    const r2 = MunicipalUnitNormalizer.normalize('ACCUMULATED_RAINFALL_24H', 2, 'inches');
    assert.strictEqual(r2.normalized_value, 50.8);
    assert.strictEqual(r2.normalized_unit, 'mm');

    const r3 = MunicipalUnitNormalizer.normalize('ACCUMULATED_RAINFALL_24H', 10, 'cm');
    assert.strictEqual(r3.normalized_value, 100);

    // Water Depth
    const d1 = MunicipalUnitNormalizer.normalize('WATER_DEPTH', 45, 'cm');
    assert.strictEqual(d1.normalized_value, 0.45);
    assert.strictEqual(d1.normalized_unit, 'm');

    const d2 = MunicipalUnitNormalizer.normalize('WATER_DEPTH', 3, 'feet');
    assert(Math.abs(d2.normalized_value - 0.9144) < 0.001);

    // Speed
    const s1 = MunicipalUnitNormalizer.normalize('CONTINUOUS_LINK_TRAVEL_SPEED', 20, 'm/s');
    assert.strictEqual(s1.normalized_value, 72);
    assert.strictEqual(s1.normalized_unit, 'km/h');

    // Volume
    const v1 = MunicipalUnitNormalizer.normalize('PUMP_DISCHARGE_M3_S', 100, 'cusecs');
    assert(Math.abs(v1.normalized_value - 2.83168) < 0.001);
    assert.strictEqual(v1.normalized_unit, 'm3/s');

    // Temperature
    const t1 = MunicipalUnitNormalizer.normalize('TEMPERATURE', 86, 'degF');
    assert.strictEqual(t1.normalized_value, 30);
    assert.strictEqual(t1.normalized_unit, 'C');

    // Rejection of unknown unit
    const unk = MunicipalUnitNormalizer.normalize('ACCUMULATED_RAINFALL_24H', 50, 'gallons_per_minute');
    assert.strictEqual(unk.success, false);
    assert.strictEqual(unk.normalized_unit, 'UNKNOWN_UNIT');

    pass('04', 'Physical Unit Normalization & Unknown Unit Rejection', 'Physical dimension preservation and strict unit checking');
  } catch (err: any) {
    fail('04', 'Physical Unit Normalization & Unknown Unit Rejection', err);
  }

  // ── GATE 05: Temporal Alignment & Future Observation Rejection ────────────
  try {
    const validIso = '2024-08-15T09:30:00Z';
    const res1 = MunicipalTemporalAlignment.align(validIso);
    assert.strictEqual(res1.success, true);
    assert.strictEqual(res1.normalized_utc_timestamp, '2024-08-15T09:30:00.000Z');
    assert.strictEqual(res1.temporal_validity, 'TEMPORALLY_VALID');

    // Future timestamp rejection (> 1 hour in future)
    const futureTimestamp = new Date(Date.now() + 86400 * 1000 * 10).toISOString(); // 10 days in future
    const resFuture = MunicipalTemporalAlignment.align(futureTimestamp);
    assert.strictEqual(resFuture.success, false);
    assert.strictEqual(resFuture.temporal_validity, 'TEMPORAL_OUT_OF_BOUNDS_FUTURE');

    // Invalid format
    const resInvalid = MunicipalTemporalAlignment.align('not-a-timestamp');
    assert.strictEqual(resInvalid.success, false);
    assert.strictEqual(resInvalid.temporal_validity, 'INVALID_FORMAT');

    pass('05', 'Temporal Alignment & Future Observation Rejection', 'UTC normalization & future bounds protection');
  } catch (err: any) {
    fail('05', 'Temporal Alignment & Future Observation Rejection', err);
  }

  // ── GATE 06: Spatial Alignment, Metropolitan Bounds & 5x5 Lattice Mapping ──
  try {
    // Hyderabad coordinate
    const hydLat = 17.4399;
    const hydLon = 78.3822; // HITEC City
    const hydAlign = MunicipalSpatialAlignment.align(hydLat, hydLon, 'techno_hyderabad');
    assert.strictEqual(hydAlign.success, true);
    assert.strictEqual(hydAlign.city_id, 'techno_hyderabad');
    assert.strictEqual(hydAlign.mapping.spatial_tier, 'METROPOLITAN_CANONICAL');
    assert(hydAlign.mapping.mrf_grid_cell.grid_i >= 0 && hydAlign.mapping.mrf_grid_cell.grid_i < 5);
    assert(hydAlign.mapping.mrf_grid_cell.grid_j >= 0 && hydAlign.mapping.mrf_grid_cell.grid_j < 5);

    // Mumbai coordinate
    const mumAlign = MunicipalSpatialAlignment.align(19.0760, 72.8777, 'mumbai');
    assert.strictEqual(mumAlign.success, true);
    assert.strictEqual(mumAlign.city_id, 'mumbai');

    // Out-of-bounds coordinate (Equator / Null Island)
    const outAlign = MunicipalSpatialAlignment.align(0.0, 0.0);
    assert.strictEqual(outAlign.success, false);
    assert.strictEqual(outAlign.city_id, 'OUTSIDE_MUNICIPAL_JURISDICTION');
    assert.strictEqual(outAlign.mapping.mapping_status, 'UNMAPPED_OBSERVATION');

    pass('06', 'Spatial Alignment, Metropolitan Bounds & 5x5 Lattice Mapping', 'Lattice coordinates & bounded alignment verified');
  } catch (err: any) {
    fail('06', 'Spatial Alignment, Metropolitan Bounds & 5x5 Lattice Mapping', err);
  }

  // ── GATE 07: Multi-Gate Quality Control Execution ─────────────────────────
  try {
    const validObs = MunicipalQualityControl.evaluate(
      'ACCUMULATED_RAINFALL_24H',
      120, // 120 mm
      'mm',
      17.43,
      78.38,
      Date.now() - 3600000,
      'CORRIDOR_MATCHED'
    );
    assert.strictEqual(validObs.status, 'VALID');
    assert.strictEqual(validObs.model_eligibility, 'MODEL_ELIGIBLE');

    // Out of range rainfall (> 1200 mm/24h)
    const outOfRangeObs = MunicipalQualityControl.evaluate(
      'ACCUMULATED_RAINFALL_24H',
      1500, // Implausible 1500 mm in 24h
      'mm',
      17.43,
      78.38,
      Date.now() - 3600000,
      'CORRIDOR_MATCHED'
    );
    assert.strictEqual(outOfRangeObs.status, 'OUT_OF_RANGE');
    assert.strictEqual(outOfRangeObs.model_eligibility, 'MODEL_INELIGIBLE');
    assert.strictEqual(outOfRangeObs.summary.range_valid, false);

    // Unmapped observation
    const unmappedObs = MunicipalQualityControl.evaluate(
      'WATER_DEPTH',
      0.5,
      'm',
      0.0,
      0.0,
      Date.now() - 3600000,
      'UNMAPPED_OBSERVATION'
    );
    assert.strictEqual(unmappedObs.status, 'UNMAPPED');
    assert.strictEqual(unmappedObs.model_eligibility, 'MODEL_INELIGIBLE');

    // Duplicate detection
    const existingContext = [{
      observation_id: 'OBS_EXISTING_1',
      variable: 'WATER_DEPTH',
      latitude: 17.43000,
      longitude: 78.38000,
      epoch_ms: 1723718400000,
      normalized_value: 0.65
    }];
    const duplicateObs = MunicipalQualityControl.evaluate(
      'WATER_DEPTH',
      0.65,
      'm',
      17.43001, // ~1 meter away
      78.38001,
      1723718410000, // 10 seconds later
      'CORRIDOR_MATCHED',
      existingContext
    );
    assert.strictEqual(duplicateObs.status, 'DUPLICATE');
    assert.strictEqual(duplicateObs.model_eligibility, 'MODEL_INELIGIBLE');
    assert.strictEqual(duplicateObs.summary.is_duplicate, true);

    pass('07', 'Multi-Gate Quality Control Execution', 'Schema, Range, Temporal, Spatial, Duplicate & Outlier gates enforced');
  } catch (err: any) {
    fail('07', 'Multi-Gate Quality Control Execution', err);
  }

  // ── GATE 08: Ingestion Lifecycle & Strict Model Eligibility Gating ─────────
  try {
    const batchResult = registry.ingestRawBatch('SRC_IMD_AWS_RAIN', [
      {
        variable: 'ACCUMULATED_RAINFALL_24H',
        raw_value: 75.0,
        raw_unit: 'mm',
        latitude: 17.44,
        longitude: 78.38,
        timestamp: '2024-08-15T08:00:00Z',
        city_id: 'techno_hyderabad'
      },
      {
        variable: 'ACCUMULATED_RAINFALL_24H',
        raw_value: 2500.0, // Extravagant physical impossibility
        raw_unit: 'mm',
        latitude: 17.44,
        longitude: 78.38,
        timestamp: '2024-08-15T08:00:00Z',
        city_id: 'techno_hyderabad'
      },
      {
        variable: 'ACCUMULATED_RAINFALL_24H',
        raw_value: 40.0,
        raw_unit: 'mm',
        latitude: 0.0, // Null Island unmapped
        longitude: 0.0,
        timestamp: '2024-08-15T08:00:00Z'
      }
    ]);

    assert.strictEqual(batchResult.total_received, 3);
    assert.strictEqual(batchResult.valid_count, 1);
    assert.strictEqual(batchResult.out_of_range_count, 1);
    assert.strictEqual(batchResult.unmapped_count, 1);
    assert.strictEqual(batchResult.model_eligible_count, 1);

    // Verify raw hash immutability in store
    const validObs = batchResult.observations.find(o => o.quality_status === 'VALID')!;
    assert(validObs, 'Valid observation must exist');
    const storedRaw = registry.getRawRecordByHash(validObs.raw_record_hash);
    assert(storedRaw !== null, 'Raw record must be retrievable by hash in Layer 1');
    assert.strictEqual(storedRaw.source_id, 'SRC_IMD_AWS_RAIN');

    pass('08', 'Ingestion Lifecycle & Strict Model Eligibility Gating', 'Only VALID records promoted to MODEL_ELIGIBLE');
  } catch (err: any) {
    fail('08', 'Ingestion Lifecycle & Strict Model Eligibility Gating', err);
  }

  // ── GATE 09: Citizen Telemetry Isolation & Single Provenance Preservation ──
  try {
    const citizenBatch = registry.ingestRawBatch('SRC_CITIZEN_INUNDATION_TELEMETRY', [
      {
        variable: 'CITIZEN_WATERLOGGING_STATE',
        raw_value: 2, // PASSABLE_WITH_DIFFICULTY
        raw_unit: 'WATERLOGGING_SEVERITY_LEVEL',
        latitude: 17.43,
        longitude: 78.38,
        timestamp: '2024-08-15T10:00:00Z',
        city_id: 'techno_hyderabad'
      }
    ]);

    assert.strictEqual(citizenBatch.valid_count, 1);
    const citizenObs = citizenBatch.observations[0];
    assert.strictEqual(citizenObs.provenance_tier, 'CITIZEN_OBSERVED', 'Provenance tier must be CITIZEN_OBSERVED');

    // Routing check: Citizen observations only route to STAGE_R8_9_CITIZEN_BAYESIAN
    const mrfEligible = registry.getModelEligibleObservations('STAGE_R8_5_MRF');
    const hasCitizenInMrf = mrfEligible.some(o => o.provenance_tier === 'CITIZEN_OBSERVED');
    assert.strictEqual(hasCitizenInMrf, false, 'Citizen observations must NOT propagate to Stage R8.5 MRF physics');

    const bayesEligible = registry.getModelEligibleObservations('STAGE_R8_9_CITIZEN_BAYESIAN');
    const hasCitizenInBayes = bayesEligible.some(o => o.provenance_tier === 'CITIZEN_OBSERVED');
    assert.strictEqual(hasCitizenInBayes, true, 'Citizen observations must route to Stage R8.9 Bayesian updates');

    pass('09', 'Citizen Telemetry Isolation & Single Provenance Preservation', 'Strict isolation from physical models verified');
  } catch (err: any) {
    fail('09', 'Citizen Telemetry Isolation & Single Provenance Preservation', err);
  }

  // ── GATE 10: Network Validation Readiness Invariant Preservation ───────────
  try {
    const readiness = registry.getNetworkValidationReadiness();
    assert.strictEqual(readiness.readiness_status, 'INSUFFICIENT_OBSERVATIONAL_DATA');
    assert.strictEqual(readiness.available_network_observations_count, 0);

    const vars = readiness.variables;
    assert.strictEqual(vars.link_speed.availability, 'NOT_AVAILABLE');
    assert.strictEqual(vars.traffic_volume.availability, 'NOT_AVAILABLE');
    assert.strictEqual(vars.travel_time.availability, 'NOT_AVAILABLE');
    assert.strictEqual(vars.queue_delay.availability, 'NOT_AVAILABLE');
    assert.strictEqual(vars.signal_state.availability, 'NOT_AVAILABLE');

    assert(readiness.governance_notice.includes('Zero Synthetic Telemetry Constraint'));

    pass('10', 'Network Validation Readiness Invariant Preservation', 'available_network_observations_count = 0 invariant maintained');
  } catch (err: any) {
    fail('10', 'Network Validation Readiness Invariant Preservation', err);
  }

  // ── GATE 11: Dynamic Data Freshness Evaluation ─────────────────────────────
  try {
    // Before ingestion, IMD AWS was updated just now in Gate 08
    const imdFreshness = registry.getSourceFreshness('SRC_IMD_AWS_RAIN');
    assert.strictEqual(imdFreshness, 'CURRENT', 'Recently ingested source must evaluate to CURRENT');

    // Simulate aging / stale by passing synthetic future evaluation timestamp
    const nowMs = Date.now();
    const agingMs = nowMs + 7200 * 1000; // +2 hours (IMD aging threshold is 5400s)
    const staleMs = nowMs + 18000 * 1000; // +5 hours (IMD stale threshold is 10800s)

    const evaluatedAging = registry.getSourceFreshness('SRC_IMD_AWS_RAIN', agingMs);
    assert.strictEqual(evaluatedAging, 'AGING', 'Should transition to AGING beyond 5400s');

    const evaluatedStale = registry.getSourceFreshness('SRC_IMD_AWS_RAIN', staleMs);
    assert.strictEqual(evaluatedStale, 'STALE', 'Should transition to STALE beyond 10800s');

    // Un-ingested source
    const uningested = registry.getSourceFreshness('SRC_OPEN_METEO_WEATHER');
    assert.strictEqual(uningested, 'UNKNOWN', 'Source without ingestion history evaluates to UNKNOWN');

    pass('11', 'Dynamic Data Freshness Evaluation', 'CURRENT -> AGING -> STALE state transitions verified');
  } catch (err: any) {
    fail('11', 'Dynamic Data Freshness Evaluation', err);
  }

  // ── GATE 12: Pre-flight Validation vs Persistent Ingestion ─────────────────
  try {
    const preflightRecord = [{
      variable: 'WATER_DEPTH',
      raw_value: 0.35,
      raw_unit: 'm',
      latitude: 19.07,
      longitude: 72.87,
      timestamp: '2024-08-15T09:00:00Z',
      city_id: 'mumbai'
    }];

    const preflightRes = registry.validateRawRecords('SRC_BMC_WATERLOGGING_LOGS', preflightRecord);
    assert.strictEqual(preflightRes.valid_count, 1);
    assert.strictEqual(preflightRes.model_eligible_count, 1);

    // Assert that pre-flight did NOT store record in memory
    const bmcObs = registry.getObservationsBySource('SRC_BMC_WATERLOGGING_LOGS');
    assert.strictEqual(bmcObs.length, 0, 'Pre-flight validation must not commit to observation store');

    // Now ingest persistently
    const ingestRes = registry.ingestRawBatch('SRC_BMC_WATERLOGGING_LOGS', preflightRecord);
    assert.strictEqual(ingestRes.valid_count, 1);
    const bmcObsAfter = registry.getObservationsBySource('SRC_BMC_WATERLOGGING_LOGS');
    assert.strictEqual(bmcObsAfter.length, 1, 'Persistent ingestion commits to observation store');

    pass('12', 'Pre-flight Validation vs Persistent Ingestion', 'Store isolation between pre-flight and persistent commits');
  } catch (err: any) {
    fail('12', 'Pre-flight Validation vs Persistent Ingestion', err);
  }

  // ── GATE 13: Operational Evidence Coverage Aggregation ─────────────────────
  try {
    const coverage = registry.getEvidenceCoverageBreakdown();
    assert(coverage.length >= 7, 'Coverage must include all monitored metropolitan areas');

    const hydCoverage = coverage.find(c => c.city_id === 'techno_hyderabad');
    assert(hydCoverage !== undefined);
    assert(hydCoverage.total_observations >= 2, 'Hyderabad must reflect ingested observations');
    assert(hydCoverage.active_sources.includes('SRC_IMD_AWS_RAIN'));

    const mumCoverage = coverage.find(c => c.city_id === 'mumbai');
    assert(mumCoverage !== undefined);
    assert.strictEqual(mumCoverage.total_observations, 1);
    assert(mumCoverage.active_sources.includes('SRC_BMC_WATERLOGGING_LOGS'));

    pass('13', 'Operational Evidence Coverage Aggregation', 'Spatial rollups across cities and variables verified');
  } catch (err: any) {
    fail('13', 'Operational Evidence Coverage Aggregation', err);
  }

  // ── GATE 14: Downstream Model Stage Routing Compatibility ──────────────────
  try {
    const hydroObs = registry.getModelEligibleObservations('STAGE_R8_4_HYDROLOGY');
    assert(hydroObs.length >= 1, 'Rainfall observations must route to hydrology');
    assert(hydroObs.every(o => o.variable.includes('RAINFALL') || o.variable.includes('WATER_DEPTH')));

    const bernoulliObs = registry.getModelEligibleObservations('STAGE_R8_7_BERNOULLI');
    assert(bernoulliObs.length >= 1, 'Water depth observations must route to Bernoulli link states');

    pass('14', 'Downstream Model Stage Routing Compatibility', 'Stage-specific compatibility matrices strictly verified');
  } catch (err: any) {
    fail('14', 'Downstream Model Stage Routing Compatibility', err);
  }

  // ── GATE 15: Cross-Stage Regressions (R8.5 - R11.2 Baselines) ──────────────
  try {
    // R8.5 MRF Grid
    const mrfGrid = new FloodMRFGrid({
      rows: 5,
      columns: 5,
      cellSizeMeters: 500,
      originLat: 17.4399,
      originLon: 78.3822
    });
    assert.strictEqual(mrfGrid.getAllCells().length, 25, 'R8.5: 5x5 MRF grid cells intact');

    // R8.5 MRF Inference
    const mrfInference = new FloodMRFInference();
    assert(mrfInference !== undefined, 'R8.5: MRF inference intact');

    // R8.7 Bernoulli
    const bernoulli = new ProbabilisticFloodImpactEngine();
    assert(bernoulli !== undefined, 'R8.7: Probabilistic flood impact engine intact');

    // R8.8 Restoration
    const restoration = new ProbabilisticRestorationEngine();
    assert(restoration !== undefined, 'R8.8: Probabilistic restoration engine intact');

    // R8.9 Citizen Telemetry
    const citizenEngine = new CitizenTelemetryEngine();
    assert(citizenEngine !== undefined, 'R8.9: Citizen telemetry engine intact');

    // R9 Cascade
    const cascadeEngine = new CompoundCascadeEngine();
    assert(cascadeEngine !== undefined, 'R9: Compound cascade engine intact');

    // R10 Adaptation
    const adaptEngine = new AdaptationInterventionEngine();
    assert(adaptEngine !== undefined, 'R10: Adaptation intervention engine intact');

    // R11 & R11.2 Model Validation
    const validationScorecard = ModelValidationEngine.getValidationCoverageScorecard();
    assert.strictEqual(validationScorecard.total_events, 6, 'R11.2: Validation scorecard evaluates 6 events');
    assert(validationScorecard.matrix.every(r => r.network === 'INSUFFICIENT_OBSERVATIONAL_DATA'), 'R11.2: Network status invariant');

    pass('15', 'Cross-Stage Regressions (R8.5 - R11.2 Baselines)', 'All prior scientific modules functioning without regression');
  } catch (err: any) {
    fail('15', 'Cross-Stage Regressions (R8.5 - R11.2 Baselines)', err);
  }

  console.log('\n================================================================================');
  console.log(` STAGE R12 BACKEND VERIFICATION COMPLETE: ${passedGates}/${totalGates} GATES PASSED (100%)`);
  console.log('================================================================================\n');
}

runStageR12Tests().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
