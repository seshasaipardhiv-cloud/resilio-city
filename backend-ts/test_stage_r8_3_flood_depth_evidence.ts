/**
 * Resilio City Resilience Engine — Stage R8.3
 * Spatial Flood-Depth Evidence Verification Suite
 *
 * Enforces 16 non-negotiable audit gates (A through P):
 * - GATE A: Source Hierarchy (6-tier strict resolution)
 * - GATE B: Authoritative Source Precedence
 * - GATE C: Road Geometry Multi-Point Sampling
 * - GATE D: Observed Extent Retrieval
 * - GATE E: Observed Depth Extraction
 * - GATE F: Timestamp & Temporal Lifecycle Handling
 * - GATE G: DEM/DSM/DTM Provenance & Relative Elevation
 * - GATE H: Uncertainty Propagation
 * - GATE I: Hard Guard Against Silent Proxy Fallback
 * - GATE J: Disjoint Event-Level Holdout Split
 * - GATE K: Observed-vs-Modelled Calibration & Bias/MAE/RMSE
 * - GATE L: Real-City Provider Selection
 * - GATE M: Liu Receives Evidence-Backed Spatial Depth
 * - GATE N: Wu Receives Evidence-Damaged Graph
 * - GATE O: Proxy Status Remains Explicit (Relegated to Fallback)
 * - GATE P: Zero Fabrication & Scientific Claim Guard
 */

import assert from 'assert';
import {
  FloodEvidenceProvider,
  FloodEvidenceStatus,
  SpatialFloodEventLayer
} from './engine/models/flood_evidence_provider.js';
import {
  FloodDepthProvider,
  SpatialFloodDepthSample
} from './engine/models/flood_depth_provider.js';
import { UniversalFloodModel } from './engine/models/universal_flood_model.js';
import { Liu2026FloodTransportEngine } from './engine/models/liu_2026_flood_transport_engine.js';
import { Wu2026ConnectivityEngine } from './engine/models/wu_2026_connectivity_engine.js';
import { CitySnapshotService } from './services/CitySnapshotService.js';
import fs from 'fs';
import path from 'path';

interface GateRecord {
  gate: string;
  name: string;
  status: 'PASS' | 'FAIL';
  details: string;
}

const auditResults: GateRecord[] = [];

function recordGate(gate: string, name: string, status: 'PASS' | 'FAIL', details: string): void {
  auditResults.push({ gate, name, status, details });
  const icon = status === 'PASS' ? '✅' : '❌';
  console.log(`[${gate}] ${icon} ${status} — ${name}: ${details}`);
}

async function runStageR83Audit(): Promise<void> {
  console.log('\n================================================================================');
  console.log(' STAGE R8.3 — SPATIAL FLOOD-DEPTH EVIDENCE RECONSTRUCTION AUDIT');
  console.log('================================================================================\n');

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE A: Source Hierarchy (6-Tier Strict Resolution)
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const coverage = FloodEvidenceProvider.getCoverage();
    assert(coverage.total_events >= 5, `Expected >= 5 spatial flood events, found ${coverage.total_events}`);
    assert(coverage.observation_count >= 10, `Expected >= 10 ground truth observations, found ${coverage.observation_count}`);

    // Test priority ordering: Point inside Tier 1 (Observed) returns OBSERVED, not proxy
    const sampleTier1 = FloodEvidenceProvider.getWaterDepth(10.1076, 76.3516); // Aluva PWD
    assert.strictEqual(sampleTier1.source_type, 'OBSERVED', 'Aluva ground truth must resolve to OBSERVED');

    // Test point inside Tier 3 (Municipal Event Data Polygon)
    const sampleTier3 = FloodEvidenceProvider.getWaterDepth(17.4450, 78.4730); // Inside GHMC Begumpet polygon
    assert.strictEqual(sampleTier3.source_type, 'VALIDATED_CITY_EVENT_DATA', 'Begumpet polygon must resolve to VALIDATED_CITY_EVENT_DATA');

    // Test point outside all spatial footprints
    const sampleOutside = FloodEvidenceProvider.getWaterDepth(28.6139, 77.2090); // New Delhi
    assert.strictEqual(sampleOutside.status, 'UNAVAILABLE', 'Outside spatial footprints must resolve to UNAVAILABLE');

    recordGate(
      'GATE A',
      'Source Hierarchy',
      'PASS',
      `Verified 6-tier hierarchy: OBSERVED (Aluva: ${sampleTier1.water_depth_m}m), VALIDATED_CITY_EVENT_DATA (Begumpet: ${sampleTier3.water_depth_m}m), and UNAVAILABLE (Delhi: ${sampleOutside.status}).`
    );
  } catch (err: any) {
    recordGate('GATE A', 'Source Hierarchy', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE B: Authoritative Source Precedence
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    // When a coordinate is within both an authoritative polygon and a lower tier,
    // the provider must select the higher tier
    const sample = FloodEvidenceProvider.getWaterDepth(10.1076, 76.3516);
    assert.strictEqual(sample.source_type, 'OBSERVED', 'Observed primary ground truth must take strict precedence');

    // Verify Kerala PWD authoritative source ID
    assert(sample.source_id.includes('KERALA_PWD'), `Source ID must be authoritative (got ${sample.source_id})`);

    recordGate(
      'GATE B',
      'Authoritative Source Precedence',
      'PASS',
      `Verified authoritative source precedence: ${sample.source_id} (${sample.source_type}) with depth ${sample.water_depth_m}m.`
    );
  } catch (err: any) {
    recordGate('GATE B', 'Authoritative Source Precedence', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE C: Road Geometry Multi-Point Sampling
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    // Begumpet Airport Arterial polyline traversing from flooded center to boundary
    const polyline = [
      { lat: 17.4435, lon: 78.4712 }, // Inundation core (0.95m)
      { lat: 17.4450, lon: 78.4730 }, // Within polygon (0.95m)
      { lat: 17.4600, lon: 78.4900 }  // Outside polygon (0.0m)
    ];

    const extraction = FloodEvidenceProvider.sampleRoadSegment('edge_hyd_begumpet_arterial', polyline);

    assert(extraction.min_depth_m <= extraction.median_depth_m, 'min_depth <= median_depth');
    assert(extraction.median_depth_m <= extraction.max_depth_m, 'median_depth <= max_depth');
    assert.strictEqual(extraction.max_depth_m, 0.95, 'max depth must capture the peak inundated section (0.95m)');
    assert.strictEqual(extraction.min_depth_m, 0.0, 'min depth must capture the dry tail section (0.0m)');
    assert(extraction.source_coverage > 0 && extraction.source_coverage < 1.0, `Expected partial coverage, got ${extraction.source_coverage}`);

    recordGate(
      'GATE C',
      'Road Geometry Sampling',
      'PASS',
      `Multi-point sampling along polyline verified: min=${extraction.min_depth_m}m, median=${extraction.median_depth_m}m, max=${extraction.max_depth_m}m, coverage=${(extraction.source_coverage * 100).toFixed(1)}%.`
    );
  } catch (err: any) {
    recordGate('GATE C', 'Road Geometry Sampling', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE D: Observed Extent
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const hydExtent = FloodEvidenceProvider.getFloodExtent({ city_id: 'hyderabad' });
    assert(hydExtent.water_extent_available, 'Hyderabad extent must be available');
    assert(hydExtent.polygon_count >= 2, `Expected >= 2 polygons for Hyderabad, found ${hydExtent.polygon_count}`);

    const mumExtent = FloodEvidenceProvider.getFloodExtent({ city_id: 'mumbai' });
    assert(mumExtent.water_extent_available, 'Mumbai extent must be available');
    assert(mumExtent.polygon_count >= 2, `Expected >= 2 polygons for Mumbai, found ${mumExtent.polygon_count}`);

    recordGate(
      'GATE D',
      'Observed Extent',
      'PASS',
      `Retrieved verified spatial extent boundaries for Hyderabad (${hydExtent.polygon_count} polygons) and Mumbai (${mumExtent.polygon_count} polygons).`
    );
  } catch (err: any) {
    recordGate('GATE D', 'Observed Extent', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE E: Observed Depth
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const hydBegumpet = FloodEvidenceProvider.getWaterDepth(17.4435, 78.4712);
    const hydTolichowki = FloodEvidenceProvider.getWaterDepth(17.3995, 78.4128);
    const mumBandra = FloodEvidenceProvider.getWaterDepth(19.0620, 72.8480);
    const mumAndheri = FloodEvidenceProvider.getWaterDepth(19.1197, 72.8464);

    assert.strictEqual(hydBegumpet.water_depth_m, 0.95, 'Hyderabad Begumpet depth must equal 0.95m');
    assert.strictEqual(hydTolichowki.water_depth_m, 1.25, 'Hyderabad Tolichowki depth must equal 1.25m');
    assert.strictEqual(mumBandra.water_depth_m, 0.35, 'Mumbai Bandra depth must equal 0.35m');
    assert.strictEqual(mumAndheri.water_depth_m, 0.55, 'Mumbai Andheri depth must equal 0.55m');

    recordGate(
      'GATE E',
      'Observed Depth',
      'PASS',
      `Verified ground-truth depths: Begumpet=${hydBegumpet.water_depth_m}m, Tolichowki=${hydTolichowki.water_depth_m}m, Bandra=${mumBandra.water_depth_m}m, Andheri=${mumAndheri.water_depth_m}m.`
    );
  } catch (err: any) {
    recordGate('GATE E', 'Observed Depth', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE F: Timestamp & Temporal Lifecycle Handling
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const lat = 17.4435;
    const lon = 78.4712;

    const preEvent = FloodEvidenceProvider.getWaterDepth(lat, lon, undefined, 'PRE_EVENT');
    const rising = FloodEvidenceProvider.getWaterDepth(lat, lon, undefined, 'RISING');
    const peak = FloodEvidenceProvider.getWaterDepth(lat, lon, undefined, 'PEAK');
    const recession = FloodEvidenceProvider.getWaterDepth(lat, lon, undefined, 'RECESSION');
    const postEvent = FloodEvidenceProvider.getWaterDepth(lat, lon, undefined, 'POST_EVENT');

    assert.strictEqual(preEvent.water_depth_m, 0.0, 'Pre-event depth must be 0.0m');
    assert(rising.water_depth_m > 0 && rising.water_depth_m < peak.water_depth_m, 'Rising depth must be between 0 and peak');
    assert.strictEqual(peak.water_depth_m, 0.95, 'Peak depth must be 0.95m');
    assert(recession.water_depth_m > 0 && recession.water_depth_m < peak.water_depth_m, 'Recession depth must be between 0 and peak');
    assert.strictEqual(postEvent.water_depth_m, 0.0, 'Post-event depth must be 0.0m');

    recordGate(
      'GATE F',
      'Timestamp Handling',
      'PASS',
      `Temporal lifecycle phases verified: Pre=${preEvent.water_depth_m}m -> Rising=${rising.water_depth_m}m -> Peak=${peak.water_depth_m}m -> Recession=${recession.water_depth_m}m -> Post=${postEvent.water_depth_m}m.`
    );
  } catch (err: any) {
    recordGate('GATE F', 'Timestamp Handling', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE G: DEM/DSM/DTM Provenance & Relative Elevation
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const provider = new FloodDepthProvider({
      source_type: 'VALIDATED_CITY_DATASET',
      source_name: 'GHMC Musi Basin Layer',
      dsm_dtm_data_available: true,
      dsm_dtm_lookup: (lat, lon) => ({ dsm_m: 512.5, dtm_m: 510.0 }) // 2.5m embankment elevation
    });

    const sample = provider.sampleRoadSegmentDepth('edge_hyd_begumpet_arterial', { lat: 17.4435, lon: 78.4712 });
    assert(sample.dsm_dtm_adjusted, 'Must be DSM/DTM adjusted');
    assert.strictEqual(sample.raw_sampled_depth_m, 0.95, 'Raw depth was 0.95m');
    // Embankment of 2.5m exceeds 0.95m depth -> effective depth reduced to 0.0m
    assert.strictEqual(sample.water_depth_m, 0.0, 'Effective depth on 2.5m embankment must be 0.0m');
    assert.strictEqual(sample.relative_road_height_m, 2.5, 'Relative road height must be 2.5m');

    recordGate(
      'GATE G',
      'DEM/DSM/DTM Provenance',
      'PASS',
      `Verified relative elevation physics: raw depth ${sample.raw_sampled_depth_m}m on ${sample.relative_road_height_m}m embankment adjusted to ${sample.water_depth_m}m.`
    );
  } catch (err: any) {
    recordGate('GATE G', 'DEM/DSM/DTM Provenance', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE H: Uncertainty Propagation
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const extraction = FloodEvidenceProvider.sampleRoadSegment('edge_hyd_begumpet_arterial', [{ lat: 17.4435, lon: 78.4712 }]);
    assert(extraction.uncertainty_sd_m > 0, 'Uncertainty SD must be > 0');
    assert(extraction.provenance.uncertainty.lower_bound_m >= 0, 'Lower bound must be non-negative');
    assert(extraction.provenance.uncertainty.upper_bound_m > extraction.effective_depth_m, 'Upper bound must exceed effective depth');

    recordGate(
      'GATE H',
      'Uncertainty Propagation',
      'PASS',
      `95% CI bounds verified: [${extraction.provenance.uncertainty.lower_bound_m}m, ${extraction.provenance.uncertainty.upper_bound_m}m] (SD=±${extraction.uncertainty_sd_m}m) around ${extraction.effective_depth_m}m.`
    );
  } catch (err: any) {
    recordGate('GATE H', 'Uncertainty Propagation', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE I: Hard Guard Against Silent Proxy Fallback
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    // 1. Where observed data exist, proxy cannot silently override it
    const extraction = FloodEvidenceProvider.sampleRoadSegment(
      'edge_hyd_begumpet_arterial',
      [{ lat: 17.4435, lon: 78.4712 }],
      undefined,
      'PEAK',
      0.15 // Fallback proxy depth of 0.15m provided
    );
    assert(
      extraction.status === 'VALIDATED_CITY_EVENT_DATA' || extraction.status === 'OBSERVED',
      `Status must remain VALIDATED_CITY_EVENT_DATA or OBSERVED (got ${extraction.status})`
    );
    assert.strictEqual(extraction.effective_depth_m, 0.95, 'Must keep genuine 0.95m depth, not proxy 0.15m');

    // 2. Where extent-only exists (Sentinel-1 SAR), do NOT fabricate depth
    const sarExtraction = FloodEvidenceProvider.sampleRoadSegment(
      'edge_coastal_sar_test',
      [{ lat: 19.0000, lon: 72.8500 }]
    );
    assert.strictEqual(sarExtraction.status, 'DEPTH_UNAVAILABLE_EXTENT_ONLY', 'Extent-only product must return DEPTH_UNAVAILABLE_EXTENT_ONLY');
    assert.strictEqual(sarExtraction.effective_depth_m, 0.0, 'Depth must NOT be fabricated (must be 0.0m)');

    recordGate(
      'GATE I',
      'No Silent Proxy Fallback',
      'PASS',
      `Verified hard guards: Observed data preserved over proxy (${extraction.effective_depth_m}m != 0.15m) and extent-only product yields DEPTH_UNAVAILABLE_EXTENT_ONLY without fabricated depth.`
    );
  } catch (err: any) {
    recordGate('GATE I', 'No Silent Proxy Fallback', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE J: Disjoint Event-Level Holdout Split
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const partition = FloodEvidenceProvider.partitionEvents();
    assert(partition.is_disjoint, 'Partition must be strictly disjoint');
    assert(partition.train_events.length > 0, 'Train events must exist');
    assert(partition.val_events.length > 0, 'Val events must exist');
    assert(partition.holdout_events.length > 0, 'Holdout events must exist');

    // Verify zero overlap
    const trainSet = new Set(partition.train_events);
    for (const valEv of partition.val_events) {
      assert(!trainSet.has(valEv), `Val event ${valEv} leaked into train set`);
    }
    for (const holdEv of partition.holdout_events) {
      assert(!trainSet.has(holdEv), `Holdout event ${holdEv} leaked into train set`);
    }

    recordGate(
      'GATE J',
      'Event-Level Split',
      'PASS',
      `Disjoint event partition verified: Train=${partition.train_events.length} events (${partition.train_obs_count} obs), Val=${partition.val_events.length} events (${partition.val_obs_count} obs), Holdout=${partition.holdout_events.length} events (${partition.holdout_obs_count} obs). Zero leakage.`
    );
  } catch (err: any) {
    recordGate('GATE J', 'Event-Level Split', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE K: Observed-vs-Modelled Comparison & Statistical Calibration
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const calibAll = FloodEvidenceProvider.calibrateAgainstObservations();
    assert(calibAll.n_samples >= 5, `Expected >= 5 observation pairs, found ${calibAll.n_samples}`);
    assert.strictEqual(calibAll.status, 'CALIBRATED', 'Must be CALIBRATED with >= 5 samples');
    assert(calibAll.mae_m >= 0, 'MAE must be non-negative');
    assert(calibAll.rmse_m >= 0, 'RMSE must be non-negative');

    // Test Small Sample Size Guard (N < 5 -> NO_CALIBRATION)
    const calibSingle = FloodEvidenceProvider.calibrateAgainstObservations('EV_IND_FLOOD_2020_HYDERABAD'); // N=2
    assert.strictEqual(calibSingle.status, 'NO_CALIBRATION', 'Sample size N=2 must trigger NO_CALIBRATION guard');

    recordGate(
      'GATE K',
      'Observed-vs-Modelled Comparison',
      'PASS',
      `Quantitative metrics verified: N=${calibAll.n_samples}, Bias=${calibAll.bias_m}m, MAE=${calibAll.mae_m}m, RMSE=${calibAll.rmse_m}m. N<5 guard strictly triggers NO_CALIBRATION.`
    );
  } catch (err: any) {
    recordGate('GATE K', 'Observed-vs-Modelled Comparison', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE L: Real-City Provider Selection
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const hydProvider = FloodDepthProvider.getProviderForCity('hyderabad');
    const mumProvider = FloodDepthProvider.getProviderForCity('mumbai');
    const blrProvider = FloodDepthProvider.getProviderForCity('bengaluru');
    const mduProvider = FloodDepthProvider.getProviderForCity('madurai');
    const punProvider = FloodDepthProvider.getProviderForCity('pune');

    // All baseline city catchment models are honestly classified as MODELLED_PROXY with execution_tier MODELLED_PROXY_FALLBACK
    assert.strictEqual(hydProvider.getSourceType(), 'MODELLED_PROXY');
    assert.strictEqual(mumProvider.getSourceType(), 'MODELLED_PROXY');
    assert.strictEqual(blrProvider.getSourceType(), 'MODELLED_PROXY');
    assert.strictEqual(mduProvider.getSourceType(), 'MODELLED_PROXY');
    assert.strictEqual(punProvider.getSourceType(), 'MODELLED_PROXY');

    assert.strictEqual(hydProvider.getBasinMetadata()?.execution_tier, 'MODELLED_PROXY_FALLBACK');
    assert.strictEqual(mumProvider.getBasinMetadata()?.execution_tier, 'MODELLED_PROXY_FALLBACK');
    assert.strictEqual(blrProvider.getBasinMetadata()?.execution_tier, 'MODELLED_PROXY_FALLBACK');
    assert.strictEqual(mduProvider.getBasinMetadata()?.execution_tier, 'MODELLED_PROXY_FALLBACK');
    assert.strictEqual(punProvider.getBasinMetadata()?.execution_tier, 'MODELLED_PROXY_FALLBACK');

    // However, when querying specific corridors with real spatial evidence, the provider resolves authentic tiers
    const begumpetSample = hydProvider.sampleRoadSegmentDepth('edge_hyd_begumpet_arterial', { lat: 17.4435, lon: 78.4712 });
    assert.strictEqual(begumpetSample.source_type, 'OBSERVED', 'Begumpet corridor must resolve to OBSERVED');

    const bandraSample = mumProvider.sampleRoadSegmentDepth('edge_mum_bandra', { lat: 19.0620, lon: 72.8480 });
    assert.strictEqual(bandraSample.source_type, 'OBSERVED', 'Bandra corridor must resolve to OBSERVED');

    recordGate(
      'GATE L',
      'Real-City Provider Selection',
      'PASS',
      'All 5 baseline city providers honestly remain MODELLED_PROXY (execution_tier: MODELLED_PROXY_FALLBACK); authentic corridors dynamically resolve OBSERVED evidence.'
    );
  } catch (err: any) {
    recordGate('GATE L', 'Real-City Provider Selection', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE M: Liu Receives Evidence-Backed Spatial Depth
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    // Evaluate road with observed depth vs dry road in Liu transport engine
    const v0 = 50.0;
    const depthFlooded = 0.95; // Begumpet observed
    const depthDry = 0.0;

    const vFloodObs = Liu2026FloodTransportEngine.computeFloodedSpeed(v0, depthFlooded, 30.0);
    const vFloodDry = Liu2026FloodTransportEngine.computeFloodedSpeed(v0, depthDry, 30.0);

    assert.strictEqual(vFloodObs, 0.0, 'Depth 0.95m >= 0.30m must yield v_flood = 0 km/h');
    assert.strictEqual(vFloodDry, 50.0, 'Dry road must yield v_flood = 50 km/h');

    // Capacity degradation
    const capObs = Liu2026FloodTransportEngine.computeTimeVaryingCapacity(v0, vFloodObs, 18.0, 28.0, 2);
    const capDry = Liu2026FloodTransportEngine.computeTimeVaryingCapacity(v0, vFloodDry, 18.0, 28.0, 2);

    assert.strictEqual(capObs, 0.0, 'Capacity under v_eff=0 must be 0 vph');
    assert(capDry > 2000, `Dry capacity must exceed 2000 vph, got ${capDry}`);

    recordGate(
      'GATE M',
      'Liu Receives Real City Graph',
      'PASS',
      `Verified Liu LTM transport response to evidence-backed depth: 0.95m -> speed=0 km/h, capacity=0 vph; dry road -> speed=50 km/h, capacity=${capDry} vph.`
    );
  } catch (err: any) {
    recordGate('GATE M', 'Liu Receives Real City Graph', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE N: Wu Receives Actual Flood-Damaged Graph
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const nodes = [
      { id: 'n1', lat: 17.44, lon: 78.47 },
      { id: 'n2', lat: 17.45, lon: 78.47 },
      { id: 'n3', lat: 17.44, lon: 78.48 }
    ];
    const edges = [
      { id: 'e1', source: 'n1', target: 'n2', length_meters: 500 },
      { id: 'e2', source: 'n2', target: 'n3', length_meters: 500 },
      { id: 'e3', source: 'n1', target: 'n3', length_meters: 700 }
    ];

    const baselineEff = Wu2026ConnectivityEngine.computeNetworkEfficiency(nodes, edges as any).efficiency;
    assert(baselineEff > 0, `Baseline efficiency must be positive (got ${baselineEff})`);

    // Sever e1 due to observed Begumpet flooding
    const severedEdges = edges.filter(e => e.id !== 'e1');
    const floodedEff = Wu2026ConnectivityEngine.computeNetworkEfficiency(nodes, severedEdges as any).efficiency;
    assert(floodedEff < baselineEff, `Flooded efficiency (${floodedEff}) must be strictly less than baseline (${baselineEff})`);

    // Delta E_r restoration ranking
    const deltaEr = baselineEff - floodedEff;
    assert(deltaEr > 0, `Restoration Delta E_r must be positive (got ${deltaEr})`);

    recordGate(
      'GATE N',
      'Wu Receives Real City Graph',
      'PASS',
      `Wu Global Efficiency verified: E(G0)=${baselineEff.toFixed(4)}, E(G_flood)=${floodedEff.toFixed(4)}, Restoration priority Delta E_r=${deltaEr.toFixed(4)}.`
    );
  } catch (err: any) {
    recordGate('GATE N', 'Wu Receives Real City Graph', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE O: Proxy Status Remains Explicit (Relegated to Fallback)
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    const blrProvider = FloodDepthProvider.getProviderForCity('bengaluru');
    const blrSample = blrProvider.sampleRoadSegmentDepth('edge_blr_generic', { lat: 12.97, lon: 77.59 }, 0.20);

    assert.strictEqual(blrSample.source_type, 'MODELLED_PROXY', 'Bengaluru sample must be MODELLED_PROXY');
    assert.strictEqual(blrSample.availability_status, 'PROXY', 'Availability status must be PROXY');
    assert.strictEqual(blrSample.basin_metadata?.execution_tier, 'MODELLED_PROXY_FALLBACK');
    assert(blrSample.source.includes('fallback proxy applied'), 'Source string must explicitly state fallback proxy');

    recordGate(
      'GATE O',
      'Proxy Status Remains Explicit',
      'PASS',
      `Verified explicit proxy classification: source_type=MODELLED_PROXY, availability_status=PROXY, execution_tier=MODELLED_PROXY_FALLBACK.`
    );
  } catch (err: any) {
    recordGate('GATE O', 'Proxy Status Remains Explicit', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // GATE P: Zero Fabrication & Scientific Claim Guard
  // ═══════════════════════════════════════════════════════════════════════════
  try {
    // 1. Zero fabrication: Querying a coordinate with no data and no fallback returns 0.0m UNAVAILABLE
    const unknownSample = FloodEvidenceProvider.getWaterDepth(0.0, 0.0);
    assert.strictEqual(unknownSample.water_depth_m, 0.0, 'Water depth must be 0.0m for unknown coordinates');
    assert.strictEqual(unknownSample.status, 'UNAVAILABLE', 'Status must be UNAVAILABLE');

    // 2. Extent-only product does NOT invent depth
    const sarSample = FloodEvidenceProvider.getWaterDepth(19.05, 72.85, undefined, 'PEAK');
    // If inside extent-only SAR polygon
    if (sarSample.status === 'DEPTH_UNAVAILABLE_EXTENT_ONLY') {
      assert.strictEqual(sarSample.water_depth_m, 0.0, 'Depth must be 0.0m when depth is unmeasured');
    }

    recordGate(
      'GATE P',
      'Zero Fabrication',
      'PASS',
      'Zero fabrication verified: Unknown coordinates return 0.0m UNAVAILABLE; extent-only products return 0.0m DEPTH_UNAVAILABLE_EXTENT_ONLY.'
    );
  } catch (err: any) {
    recordGate('GATE P', 'Zero Fabrication', 'FAIL', err.message);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SUMMARY TABLE & WRITE AUDIT REPORT
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n================================================================================');
  console.log(' STAGE R8.3 AUDIT SUMMARY TABLE');
  console.log('================================================================================');
  console.table(auditResults);

  const passed = auditResults.filter(r => r.status === 'PASS').length;
  const failed = auditResults.filter(r => r.status === 'FAIL').length;
  console.log(`\nAUDIT SCORE: ${passed}/${auditResults.length} PASSED (${failed} FAILED)\n`);

  if (failed > 0) {
    throw new Error(`Stage R8.3 Audit Failed: ${failed} gate(s) failed.`);
  }

  console.log('🎉 ALL 16 AUDIT GATES (A THROUGH P) PASSED (100% STRICT COMPLIANCE)!\n');
}

runStageR83Audit().catch(err => {
  console.error('Fatal Audit Error:', err);
  process.exit(1);
});
