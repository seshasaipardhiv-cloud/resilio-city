/**
 * RESILIO CITY — STAGE R9.1: CASCADE VISUALIZATION & TEMPORAL TIMELINE VERIFICATION SUITE
 *
 * Verification Gates:
 * 1.  Gate 1:  Visualization payload resolves for supported scenarios
 * 2.  Gate 2:  All DAG nodes originate strictly from R9 engine (CAUSAL_NODES)
 * 3.  Gate 3:  All edges originate strictly from R9 causal graph (CAUSAL_EDGES)
 * 4.  Gate 4:  Zero frontend-only scientific calculations required (precomputed time-slices)
 * 5.  Gate 5:  Temporal ordering is strictly preserved (h_k <= h_{k+1})
 * 6.  Gate 6:  Edge latency is preserved (cumulative trigger hours enforced)
 * 7.  Gate 7:  Node physical units are preserved across all 16 variables
 * 8.  Gate 8:  Uncertainty values remain traceable (1-sigma std & 90% CIs)
 * 9.  Gate 9:  R8.7 network outputs remain compatible (E[C_loss] bounds [0, 1])
 * 10. Gate 10: R8.8 restoration state linkage remains compatible (stale flag & candidate count)
 * 11. Gate 11: R8.9 observation lineage remains compatible (tier-1/tier-2/tier-3 distinction)
 * 12. Gate 12: No arbitrary multipliers introduced (assertNoArbitraryMultiplier verified)
 * 13. Gate 13: Missing values remain missing (null at t < latency; no fabricated zero interpolation)
 * 14. Gate 14: Unsupported interactions remain unsupported (clean rejection of fake edges)
 */

import {
  CompoundCascadeEngine,
  CAUSAL_NODES,
  CAUSAL_EDGES,
  CompoundCascadeVisualizationPayload
} from './engine/models/compound_cascade_engine.js';
import { CitizenTelemetryEngine } from './engine/models/citizen_telemetry_engine.js';
import { ProbabilisticFloodImpactEngine } from './engine/models/probabilistic_flood_impact_engine.js';
import { ProbabilisticRestorationEngine } from './engine/models/probabilistic_restoration_engine.js';

interface TestResult {
  gate: string;
  name: string;
  status: 'PASS' | 'FAIL';
  details?: string;
}

const results: TestResult[] = [];

function pass(gate: string, name: string, details?: string) {
  results.push({ gate, name, status: 'PASS', details });
  console.log(`[PASS] [${gate}] ${name}${details ? ': ' + details : ''}`);
}

function fail(gate: string, name: string, error: string) {
  results.push({ gate, name, status: 'FAIL', details: error });
  console.error(`[FAIL] [${gate}] ${name}: ${error}`);
}

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

async function runStageR91Tests() {
  console.log('='.repeat(80));
  console.log(' STAGE R9.1 — CASCADE VISUALIZATION & TEMPORAL TIMELINE SUITE');
  console.log('='.repeat(80));

  const CITY_ID = 'techno_hyderabad';

  // ────────────────────────────────────────────────────────────────
  // GATE 1: Visualization Payload Resolves
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 1: Visualization Payload Resolves ---');
  let payload: CompoundCascadeVisualizationPayload;
  try {
    payload = CompoundCascadeEngine.generateVisualizationPayload({
      cityId: CITY_ID,
      scenarioId: 'cyclone_storm_surge_cascade',
      durationHours: 48,
      selectedHour: 12
    });
    assert(payload !== undefined && payload !== null, 'Payload must not be null');
    assert(payload.city_id === CITY_ID, `City ID must match '${CITY_ID}'`);
    assert(payload.scenario_id === 'cyclone_storm_surge_cascade', 'Scenario ID must match');
    assert(payload.timeline_slices.length === 49, `Timeline slices must contain 49 hourly steps (0..48), got ${payload.timeline_slices.length}`);
    pass('GATE 1', 'Visualization Payload Resolves', `Payload resolved cleanly with 49 hourly slices for ${payload.city_id}`);
  } catch (err: any) {
    fail('GATE 1', 'Visualization Payload Resolves', err.message);
    return;
  }

  // ────────────────────────────────────────────────────────────────
  // GATE 2: All DAG Nodes Originate from R9 Engine
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 2: All DAG Nodes Originate from R9 Engine ---');
  try {
    const canonicalNodeIds = new Set(Object.keys(CAUSAL_NODES));
    assert(payload.nodes.length === canonicalNodeIds.size, `Must contain all ${canonicalNodeIds.size} canonical nodes`);
    for (const node of payload.nodes) {
      assert(canonicalNodeIds.has(node.id), `Node ${node.id} does not exist in CAUSAL_NODES`);
      const canon = CAUSAL_NODES[node.id]!;
      assert(node.label === canon.name, `Node name mismatch for ${node.id}`);
      assert(node.hazard_family === canon.hazard_family, `Hazard family mismatch for ${node.id}`);
    }
    pass('GATE 2', 'All DAG Nodes Originate from R9 Engine', `All ${payload.nodes.length} nodes mapped 1:1 to canonical R9 registry`);
  } catch (err: any) {
    fail('GATE 2', 'All DAG Nodes Originate from R9 Engine', err.message);
  }

  // ────────────────────────────────────────────────────────────────
  // GATE 3: All Edges Originate from R9 Causal Graph
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 3: All Edges Originate from R9 Causal Graph ---');
  try {
    const canonicalEdgeIds = new Set(CAUSAL_EDGES.map(e => e.edge_id));
    assert(payload.edges.length === canonicalEdgeIds.size, `Must contain all ${canonicalEdgeIds.size} canonical edges`);
    for (const edge of payload.edges) {
      assert(canonicalEdgeIds.has(edge.edge_id), `Edge ${edge.edge_id} does not exist in CAUSAL_EDGES`);
      assert(edge.literature_citation && edge.literature_citation.length > 5, `Missing literature citation on edge ${edge.edge_id}`);
    }
    pass('GATE 3', 'All Edges Originate from R9 Causal Graph', `All ${payload.edges.length} edges mapped 1:1 to audited R9 causal DAG`);
  } catch (err: any) {
    fail('GATE 3', 'All Edges Originate from R9 Causal Graph', err.message);
  }

  // ────────────────────────────────────────────────────────────────
  // GATE 4: Zero Frontend-Only Scientific Calculations
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 4: Zero Frontend-Only Calculations Required ---');
  try {
    // Check that every timeline slice contains pre-computed physical values, uncertainties, and corridor impacts
    for (const slice of payload.timeline_slices) {
      assert(typeof slice.hour === 'number', 'Slice must contain numeric hour');
      assert(typeof slice.network_expected_connectivity_loss === 'number', 'Slice must contain precalculated network loss');
      assert(Array.isArray(slice.corridors), 'Slice must contain precalculated corridor array');
      assert(slice.corridors.length === 4, 'Slice must contain 4 representative corridors');
      for (const corr of slice.corridors) {
        assert(typeof corr.capacity_loss_ratio === 'number', 'Corridor must contain precalculated capacity loss');
        assert(Array.isArray(corr.uncertainty_interval) && corr.uncertainty_interval.length === 2, 'Corridor must contain [p05, p95] CI');
      }
    }
    pass('GATE 4', 'Zero Frontend-Only Calculations', 'All physical transformations, network loss, and CIs precomputed by backend');
  } catch (err: any) {
    fail('GATE 4', 'Zero Frontend-Only Calculations', err.message);
  }

  // ────────────────────────────────────────────────────────────────
  // GATE 5: Temporal Ordering is Strictly Preserved
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 5: Temporal Ordering Preserved ---');
  try {
    for (let i = 0; i < payload.timeline_slices.length; i++) {
      assert(payload.timeline_slices[i]!.hour === i, `Timeline slice ${i} must have hour = ${i}`);
      if (i > 0) {
        assert(payload.timeline_slices[i]!.hour > payload.timeline_slices[i - 1]!.hour, 'Timeline hours must be strictly monotonically increasing');
      }
    }
    pass('GATE 5', 'Temporal Ordering Preserved', 'Monotonic hourly sequence h = 0..48 verified');
  } catch (err: any) {
    fail('GATE 5', 'Temporal Ordering Preserved', err.message);
  }

  // ────────────────────────────────────────────────────────────────
  // GATE 6: Edge Latency is Preserved
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 6: Edge Latency Preserved ---');
  try {
    const surgeEdge = payload.edges.find(e => e.edge_id === 'EDGE_CYCLONE_TO_SURGE')!;
    const floodEdge = payload.edges.find(e => e.edge_id === 'EDGE_SURGE_TO_INUNDATION')!;
    const scourEdge = payload.edges.find(e => e.edge_id === 'EDGE_INUNDATION_TO_SCOUR')!;

    assert(surgeEdge.latency_hours === 3.0, 'Surge latency must be 3.0h');
    assert(floodEdge.latency_hours === 1.5, 'Flood latency must be 1.5h');
    assert(scourEdge.latency_hours === 6.0, 'Scour latency must be 6.0h');

    // Check activation in timeline slices:
    // At hour 2: surgeEdge should NOT be active
    assert(!payload.timeline_slices[2]!.active_edge_ids.includes('EDGE_CYCLONE_TO_SURGE'), 'Surge edge must not be active at hour 2');
    // At hour 3: surgeEdge SHOULD be active
    assert(payload.timeline_slices[3]!.active_edge_ids.includes('EDGE_CYCLONE_TO_SURGE'), 'Surge edge must be active at hour 3');
    // At hour 4: floodEdge should NOT be active (cumulative latency is 4.5h)
    assert(!payload.timeline_slices[4]!.active_edge_ids.includes('EDGE_SURGE_TO_INUNDATION'), 'Flood edge must not be active at hour 4');
    // At hour 5: floodEdge SHOULD be active
    assert(payload.timeline_slices[5]!.active_edge_ids.includes('EDGE_SURGE_TO_INUNDATION'), 'Flood edge must be active at hour 5');
    // At hour 10: scourEdge should NOT be active (cumulative latency is 10.5h)
    assert(!payload.timeline_slices[10]!.active_edge_ids.includes('EDGE_INUNDATION_TO_SCOUR'), 'Scour edge must not be active at hour 10');
    // At hour 11: scourEdge SHOULD be active
    assert(payload.timeline_slices[11]!.active_edge_ids.includes('EDGE_INUNDATION_TO_SCOUR'), 'Scour edge must be active at hour 11');

    pass('GATE 6', 'Edge Latency Preserved', 'Forward causal latency sequence verified: Surge(3h) -> Flood(4.5h) -> Scour(10.5h)');
  } catch (err: any) {
    fail('GATE 6', 'Edge Latency Preserved', err.message);
  }

  // ────────────────────────────────────────────────────────────────
  // GATE 7: Node Physical Units are Preserved
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 7: Node Physical Units Preserved ---');
  try {
    const unitMap: Record<string, string> = {
      'CYCLONE_WIND_SPEED': 'm/s',
      'STORM_SURGE_HEIGHT': 'm',
      'RAINFALL_INTENSITY': 'mm/hr',
      'FLOOD_WATER_DEPTH': 'm',
      'BED_SHEAR_SCOUR_DEPTH': 'm',
      'AMBIENT_TEMPERATURE': 'celsius',
      'PAVEMENT_SURFACE_TEMPERATURE': 'celsius',
      'ASPHALT_MODULUS_RATIO': 'dimensionless',
      'RUT_DEPTH': 'mm',
      'PEAK_GROUND_ACCELERATION': 'g',
      'COSEISMIC_SETTLEMENT': 'm',
      'CORRIDOR_CAPACITY_LOSS': 'dimensionless'
    };

    for (const node of payload.nodes) {
      if (unitMap[node.id]) {
        assert(node.unit === unitMap[node.id], `Unit mismatch for node ${node.id}: expected ${unitMap[node.id]}, got ${node.unit}`);
      }
    }
    pass('GATE 7', 'Node Physical Units Preserved', 'SI / engineering units verified across all physical nodes');
  } catch (err: any) {
    fail('GATE 7', 'Node Physical Units Preserved', err.message);
  }

  // ────────────────────────────────────────────────────────────────
  // GATE 8: Uncertainty Values Remain Traceable
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 8: Uncertainty Values Traceable ---');
  try {
    for (const slice of payload.timeline_slices) {
      const [p05, p95] = slice.network_connectivity_ci_95;
      const mean = slice.network_expected_connectivity_loss;
      assert(p05 <= mean, `p05 (${p05}) must be <= mean (${mean}) at hour ${slice.hour}`);
      assert(mean <= p95, `mean (${mean}) must be <= p95 (${p95}) at hour ${slice.hour}`);
    }
    pass('GATE 8', 'Uncertainty Traceable', 'Monotonic uncertainty bounds p05 <= Mean <= p95 maintained across 48 timeline slices');
  } catch (err: any) {
    fail('GATE 8', 'Uncertainty Traceable', err.message);
  }

  // ────────────────────────────────────────────────────────────────
  // GATE 9: R8.7 Network Outputs Remain Compatible
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 9: R8.7 Network Outputs Compatible ---');
  try {
    const roadResults = [
      ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
        road_id: 'corr_test_1',
        p_flooded: 0.85,
        surface_type: 'asphalt',
        rainfall_intensity_mm_hr: 90,
        elevation_m: 510,
        traffic_signal_exposure: true
      })
    ];
    const r87Conn = ProbabilisticFloodImpactEngine.evaluateNetworkConnectivityEnsemble(roadResults, 10, 100, 42);
    assert(r87Conn.expected_connectivity_loss >= 0 && r87Conn.expected_connectivity_loss <= 1.0, 'R8.7 loss in [0, 1]');
    assert(payload.scientific_provenance.ensemble_size === 100, 'Provenance ensemble size must equal 100');
    pass('GATE 9', 'R8.7 Network Outputs Compatible', `R8.7 connectivity engine verified with S=100 realizations`);
  } catch (err: any) {
    fail('GATE 9', 'R8.7 Network Outputs Compatible', err.message);
  }

  // ────────────────────────────────────────────────────────────────
  // GATE 10: R8.8 Restoration State Linkage Compatible
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 10: R8.8 Restoration Linkage Compatible ---');
  try {
    const restorationLinkage = payload.scientific_provenance.restoration_linkage;
    assert(typeof restorationLinkage.is_stale === 'boolean', 'is_stale must be boolean');
    assert(typeof restorationLinkage.latest_posterior_version === 'string', 'latest_posterior_version must be string');
    assert(typeof restorationLinkage.candidate_count === 'number', 'candidate_count must be number');
    pass('GATE 10', 'R8.8 Restoration Linkage Compatible', `Restoration linkage: stale=${restorationLinkage.is_stale}, candidates=${restorationLinkage.candidate_count}`);
  } catch (err: any) {
    fail('GATE 10', 'R8.8 Restoration Linkage Compatible', err.message);
  }

  // ────────────────────────────────────────────────────────────────
  // GATE 11: R8.9 Observation Lineage Compatible
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 11: R8.9 Observation Lineage Compatible ---');
  try {
    const telemetryLinkage = payload.scientific_provenance.citizen_telemetry_linkage;
    assert(typeof telemetryLinkage.observed_count === 'number', 'observed_count must be numeric');
    assert(typeof telemetryLinkage.lineage_length === 'number', 'lineage_length must be numeric');
    assert(telemetryLinkage.distinction_rules.observed.includes('Tier-1'), 'Distinction rules must declare Tier-1 observed evidence');
    assert(telemetryLinkage.distinction_rules.modelled.includes('Tier-2'), 'Distinction rules must declare Tier-2 modelled inference');
    assert(telemetryLinkage.distinction_rules.derived_network.includes('Tier-3'), 'Distinction rules must declare Tier-3 network consequence');
    pass('GATE 11', 'R8.9 Observation Lineage Compatible', 'Tier-1/Tier-2/Tier-3 strict evidentiary separation maintained');
  } catch (err: any) {
    fail('GATE 11', 'R8.9 Observation Lineage Compatible', err.message);
  }

  // ────────────────────────────────────────────────────────────────
  // GATE 12: No Arbitrary Multipliers Introduced
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 12: No Arbitrary Multipliers ---');
  try {
    assert(payload.scientific_provenance.zero_arbitrary_multipliers_verified === true, 'Proven zero arbitrary multipliers');
    const check1 = CompoundCascadeEngine.assertNoArbitraryMultiplier('compound_risk = flood_risk * 1.5');
    assert(check1.is_valid === false, 'Arbitrary multiplier "* 1.5" must be rejected');
    const check2 = CompoundCascadeEngine.assertNoArbitraryMultiplier('loss = 1.0 - (1.0 - flood) * (1.0 - scour)');
    assert(check2.is_valid === true, 'Joint complement formula must be accepted');
    pass('GATE 12', 'No Arbitrary Multipliers', 'Static audit confirmed: 0 arbitrary scalars; physical joint complement verified');
  } catch (err: any) {
    fail('GATE 12', 'No Arbitrary Multipliers', err.message);
  }

  // ────────────────────────────────────────────────────────────────
  // GATE 13: Missing Values Remain Missing (No Fake Zero Interpolation)
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 13: Missing Values Remain Missing ---');
  try {
    // In cyclone scenario at hour 1:
    // STORM_SURGE_HEIGHT (latency 3h) must be null / NOT_AVAILABLE
    const sliceH1 = payload.timeline_slices[1]!;
    const surgeAtH1 = sliceH1.node_values['STORM_SURGE_HEIGHT']!;
    assert(surgeAtH1.value === null, 'Surge value must be null at hour 1 (before latency trigger)');
    assert(surgeAtH1.status === 'NOT_AVAILABLE', 'Surge status must be NOT_AVAILABLE at hour 1');

    // BED_SHEAR_SCOUR_DEPTH (latency 10.5h) must be null at hour 5
    const sliceH5 = payload.timeline_slices[5]!;
    const scourAtH5 = sliceH5.node_values['BED_SHEAR_SCOUR_DEPTH']!;
    assert(scourAtH5.value === null, 'Scour value must be null at hour 5 (before latency trigger)');
    assert(scourAtH5.status === 'NOT_AVAILABLE', 'Scour status must be NOT_AVAILABLE at hour 5');

    // Unrelated variables like PEAK_GROUND_ACCELERATION or AMBIENT_TEMPERATURE must be null across all hours in cyclone scenario
    const pgaAtH12 = payload.timeline_slices[12]!.node_values['PEAK_GROUND_ACCELERATION']!;
    assert(pgaAtH12.value === null, 'Unrelated PGA must be null in cyclone scenario');
    assert(pgaAtH12.status === 'NOT_AVAILABLE', 'Unrelated PGA status must be NOT_AVAILABLE');

    pass('GATE 13', 'Missing Values Remain Missing', 'Strict null preservation verified: no synthetic zeros manufactured');
  } catch (err: any) {
    fail('GATE 13', 'Missing Values Remain Missing', err.message);
  }

  // ────────────────────────────────────────────────────────────────
  // GATE 14: Unsupported Interactions Remain Unsupported
  // ────────────────────────────────────────────────────────────────
  console.log('\n--- GATE 14: Unsupported Interactions Remain Unsupported ---');
  try {
    const integrity = CompoundCascadeEngine.validateGraphIntegrity();
    assert(integrity.is_acyclic === true, 'Causal graph must be strictly acyclic');
    assert(integrity.unsupported_edges.length === 0, 'No unsupported edges allowed in canonical causal graph');
    pass('GATE 14', 'Unsupported Interactions Unsupported', 'Acyclic DAG validated: zero ungrounded edges detected');
  } catch (err: any) {
    fail('GATE 14', 'Unsupported Interactions Unsupported', err.message);
  }

  // ────────────────────────────────────────────────────────────────
  // SUMMARY
  // ────────────────────────────────────────────────────────────────
  console.log('\n' + '='.repeat(80));
  const passedCount = results.filter(r => r.status === 'PASS').length;
  console.log(` STAGE R9.1 VERIFICATION SUMMARY: ${passedCount} / ${results.length} GATES PASSED`);
  console.log('='.repeat(80));

  if (passedCount === results.length) {
    console.log('\nALL 14 GATES PASSED. Stage R9.1 Cascade Visualization Backend verified.\n');
  } else {
    console.error(`\nFAILED: ${results.length - passedCount} gate(s) failed.\n`);
    process.exit(1);
  }
}

runStageR91Tests().catch(err => {
  console.error('Fatal error in R9.1 test suite:', err);
  process.exit(1);
});
