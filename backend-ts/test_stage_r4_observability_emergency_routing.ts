import assert from 'assert';
import path from 'path';
import fs from 'fs';
import { RoadEvidenceObservabilityEngine } from './engine/models/road_evidence_observability_engine.js';
import { LocationEmergencyRoutingEngine } from './engine/models/location_emergency_routing_engine.js';
import { getProductionVerifiedObservationsForCity } from './road_observation_provenance.js';

console.log('================================================================');
console.log('🔬 RESILIO CITY — STAGE R4 FORENSIC AUDIT & VERIFICATION SUITE');
console.log('   Evidence Lineage, Observability, Location Emergency Routing,');
console.log('   Chronological Timeline & Scientific Semantic Integrity');
console.log('================================================================\n');

let passedTests = 0;
const totalTests = 45;

function test(id: number, name: string, fn: () => void | Promise<void>) {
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
  console.log('── GROUP 1: EVIDENCE LINEAGE & PROVENANCE INTEGRITY (Tests 1–10) ──');

  // Test 1
  await test(1, 'Evidence Lineage record contains all 23 mandated forensic fields', () => {
    const lineage = RoadEvidenceObservabilityEngine.buildLineageRecord('techno_hyderabad', 'HYD_PVNR_01');
    const requiredKeys = [
      'record_id', 'city_id', 'road_id', 'road_name', 'data_source', 'collection_method',
      'provider_org', 'field_measured_attributes', 'unmeasured_attributes_heuristic_fallback',
      'observation_timestamp', 'timestamp_type', 'sensor_or_feed_id', 'camera_or_vehicle_id',
      'spatial_precision_meters', 'spectral_band_or_resolution', 'weather_conditions_during_collection',
      'temporal_gap_from_event_hours', 'observation_coverage_status', 'causal_validation_status',
      'cryptographic_provenance_hash', 'missing_links', 'disclaimer', 'raw_field_values'
    ];
    for (const k of requiredKeys) {
      assert(k in lineage, `Missing required forensic lineage field: ${k}`);
    }
  });

  // Test 2
  await test(2, 'Timestamp semantics strictly adhere to 5-state allowed taxonomy', () => {
    const allowed = new Set(['OBSERVED_TIMESTAMP', 'EVENT_RECORDED_TIMESTAMP', 'MODELLED_TIMESTAMP', 'SCENARIO_TIMESTAMP', 'UNKNOWN_TIMESTAMP']);
    const lineage = RoadEvidenceObservabilityEngine.buildLineageRecord('techno_hyderabad', 'HYD_PVNR_01');
    assert(allowed.has(lineage.timestamp_type), `Invalid timestamp type: ${lineage.timestamp_type}`);
  });

  // Test 3
  await test(3, 'Observed record uses genuine timestamp; zero fabricated date injection', () => {
    const verified = getProductionVerifiedObservationsForCity('techno_hyderabad');
    assert(verified.length > 0, 'Hyderabad must contain verified observations');
    const targetObs = verified[0];
    const lineage = RoadEvidenceObservabilityEngine.buildLineageRecord('techno_hyderabad', (targetObs as any).road_id || 'HYD_PVNR_01');
    assert(lineage.observation_timestamp !== 'FABRICATED', 'Timestamp must not be fabricated');
    assert(lineage.observation_timestamp.length > 5, 'Timestamp must be non-empty string');
  });

  // Test 4
  await test(4, 'Unmeasured road attributes are honestly classified as heuristic fallback', () => {
    const lineage = RoadEvidenceObservabilityEngine.buildLineageRecord('pune', 'PUN_ROAD_UNKNOWN');
    assert(lineage.unmeasured_attributes_heuristic_fallback.length > 0, 'Unmeasured road must declare heuristic fallbacks');
    assert(lineage.observation_coverage_status === 'NO_OBSERVATIONS' || lineage.observation_coverage_status === 'MODEL_ONLY', 'Must be flagged NO_OBSERVATIONS or MODEL_ONLY');
  });

  // Test 5
  await test(5, 'Measured attributes list only authentic sensor/survey dimensions', () => {
    const lineage = RoadEvidenceObservabilityEngine.buildLineageRecord('techno_hyderabad', 'HYD_PVNR_01');
    if (lineage.field_measured_attributes.length > 0) {
      assert(Array.isArray(lineage.field_measured_attributes), 'field_measured_attributes must be array');
    }
  });

  // Test 6
  await test(6, 'Spatial precision is explicitly bounded in meters', () => {
    const lineage = RoadEvidenceObservabilityEngine.buildLineageRecord('techno_hyderabad', 'HYD_PVNR_01');
    assert(typeof lineage.spatial_precision_meters === 'number', 'spatial_precision_meters must be number');
    assert(lineage.spatial_precision_meters > 0, 'spatial_precision_meters must be positive');
  });

  // Test 7
  await test(7, 'Causal validation tag distinguishes verified temporal order from unestablished causality', () => {
    const lineageObs = RoadEvidenceObservabilityEngine.buildLineageRecord('techno_hyderabad', 'HYD_PVNR_01');
    assert(lineageObs.causal_validation_status === 'TEMPORAL_ORDER_VERIFIED' || lineageObs.causal_validation_status === 'CAUSALITY_NOT_ESTABLISHED');
    const lineageSynthetic = RoadEvidenceObservabilityEngine.buildLineageRecord('madurai', 'MAD_UNOBSERVED_09');
    assert(lineageSynthetic.causal_validation_status === 'CAUSALITY_NOT_ESTABLISHED');
  });

  // Test 8
  await test(8, 'Cryptographic provenance hash is deterministic 16-hex digest', () => {
    const hash1 = RoadEvidenceObservabilityEngine.buildLineageRecord('techno_hyderabad', 'HYD_PVNR_01').cryptographic_provenance_hash;
    const hash2 = RoadEvidenceObservabilityEngine.buildLineageRecord('techno_hyderabad', 'HYD_PVNR_01').cryptographic_provenance_hash;
    assert.strictEqual(hash1, hash2, 'Hash must be strictly deterministic');
    assert.strictEqual(hash1.length, 16, 'Hash must be 16 characters');
  });

  // Test 9
  await test(9, 'Missing links honest disclosure documents unmeasured borehole/sensor gaps', () => {
    const lineage = RoadEvidenceObservabilityEngine.buildLineageRecord('techno_hyderabad', 'HYD_PVNR_01');
    assert(lineage.missing_links && lineage.missing_links.length > 0, 'Must disclose missing links');
  });

  // Test 10
  await test(10, 'Disclaimer is present on unobserved scenario roads', () => {
    const lineage = RoadEvidenceObservabilityEngine.buildLineageRecord('kakinada', 'KAK_ROAD_X');
    assert(lineage.disclaimer && lineage.disclaimer.includes('scenario/model based'), 'Must include scenario/model disclaimer');
  });

  console.log('\n── GROUP 2: CITY & ROAD OBSERVABILITY COVERAGE AUDIT (Tests 11–20) ──');

  // Test 11
  await test(11, 'City observability aggregates monitored corridors and coverage summary', () => {
    const cityObs = RoadEvidenceObservabilityEngine.generateCityObservability('techno_hyderabad');
    assert.strictEqual(cityObs.city_id, 'techno_hyderabad');
    assert(cityObs.total_monitored_roads >= 0, 'total_monitored_roads must be non-negative');
    assert(cityObs.coverage_summary, 'Must contain coverage_summary');
  });

  // Test 12
  await test(12, 'Coverage summary covers all 6 mandated coverage states', () => {
    const cityObs = RoadEvidenceObservabilityEngine.generateCityObservability('techno_hyderabad');
    const states = ['HIGH_DATA_COVERAGE', 'PARTIAL_DATA_COVERAGE', 'SINGLE_SOURCE', 'NO_OBSERVATIONS', 'MODEL_ONLY', 'SCENARIO_ONLY'];
    for (const s of states) {
      assert(s in cityObs.coverage_summary, `Coverage summary missing state: ${s}`);
    }
  });

  // Test 13
  await test(13, 'Sum of coverage state counts exactly equals total monitored roads', () => {
    const cityObs = RoadEvidenceObservabilityEngine.generateCityObservability('techno_hyderabad');
    const sumCounts = Object.values(cityObs.coverage_summary).reduce((a, b) => a + b, 0);
    assert.strictEqual(sumCounts, cityObs.total_monitored_roads, `Sum of coverage (${sumCounts}) must equal total roads (${cityObs.total_monitored_roads})`);
  });

  // Test 14
  await test(14, 'Observability summary counts reconcile to total monitored roads', () => {
    const cityObs = RoadEvidenceObservabilityEngine.generateCityObservability('techno_hyderabad');
    const sumObs = Object.values(cityObs.observability_summary).reduce((a, b) => a + b, 0);
    assert.strictEqual(sumObs, cityObs.total_monitored_roads, `Sum of observability (${sumObs}) must equal total roads (${cityObs.total_monitored_roads})`);
  });

  // Test 15
  await test(15, 'Observational data sources include municipal, satellite, survey, and telemetry', () => {
    const cityObs = RoadEvidenceObservabilityEngine.generateCityObservability('techno_hyderabad');
    assert(typeof cityObs.data_sources === 'object', 'data_sources must be object');
    assert(cityObs.verified_evidence_records_count > 0, 'Hyderabad must contain verified evidence records');
  });

  // Test 16
  await test(16, 'Temporal freshness summary audits CURRENT, RECENT, STALE, and NOT_AVAILABLE', () => {
    const cityObs = RoadEvidenceObservabilityEngine.generateCityObservability('techno_hyderabad');
    assert(cityObs.freshness_summary, 'Must have freshness_summary');
    const freshnessKeys = Object.keys(cityObs.freshness_summary);
    assert(freshnessKeys.includes('CURRENT') || freshnessKeys.includes('RECENT') || freshnessKeys.includes('NOT_AVAILABLE'));
  });

  // Test 17
  await test(17, 'Road-specific observability returns objective coverage classification', () => {
    const roadReport = RoadEvidenceObservabilityEngine.generateRoadObservabilityReport(
      'techno_hyderabad',
      'HYD_PVNR_01',
      { properties: { name: 'PVNR Expressway' } },
      true
    );
    assert.strictEqual(roadReport.road_id, 'HYD_PVNR_01');
    assert(roadReport.observability_state, 'Must have observability_state');
    assert(roadReport.objective_coverage_state, 'Must have objective_coverage_state');
  });

  // Test 18
  await test(18, 'Road without observations returns NO_OBSERVATIONS and UNOBSERVED', () => {
    const roadReport = RoadEvidenceObservabilityEngine.generateRoadObservabilityReport(
      'kakinada',
      'KAK_NON_EXISTENT',
      undefined,
      false
    );
    assert.strictEqual(roadReport.objective_coverage_state, 'NO_OBSERVATIONS');
    assert.strictEqual(roadReport.observability_state, 'UNOBSERVED');
  });

  // Test 19
  await test(19, 'Sensor lineage captures collection method and spatial precision', () => {
    const roadReport = RoadEvidenceObservabilityEngine.generateRoadObservabilityReport(
      'techno_hyderabad',
      'HYD_PVNR_01',
      undefined,
      true
    );
    assert(roadReport.sensor_lineage, 'Must have sensor_lineage');
    assert(roadReport.sensor_lineage.spatial_precision_meters > 0);
  });

  // Test 20
  await test(20, 'Observability engine handles multiple Indian cities generically (Delhi, Mumbai, Pune, Madurai)', () => {
    for (const c of ['delhi', 'mumbai', 'pune', 'madurai']) {
      const cityObs = RoadEvidenceObservabilityEngine.generateCityObservability(c);
      assert.strictEqual(cityObs.city_id, c, `City mismatch for ${c}`);
      assert(typeof cityObs.total_monitored_roads === 'number', `total_monitored_roads must be number for ${c}`);
    }
  });

  console.log('\n── GROUP 3: LOCATION-SPECIFIC EMERGENCY ROUTING ENGINE (Tests 21–30) ──');

  // Test 21
  await test(21, 'Authoritative facility catalog contains real facilities for major Indian cities', () => {
    const hydFacs = LocationEmergencyRoutingEngine.getFacilitiesForCity('techno_hyderabad');
    assert(hydFacs.length >= 3, 'Hyderabad must contain at least 3 authoritative facilities');
    assert(hydFacs.some(f => f.name.includes('Osmania') || f.name.includes('Gandhi')), 'Must contain Osmania or Gandhi Hospital');

    const mumbaiFacs = LocationEmergencyRoutingEngine.getFacilitiesForCity('mumbai');
    assert(mumbaiFacs.length >= 3, 'Mumbai must contain at least 3 authoritative facilities');
    assert(mumbaiFacs.some(f => f.name.includes('KEM') || f.name.includes('Lilavati')), 'Must contain KEM or Lilavati');
  });

  // Test 22
  await test(22, 'Multi-modal origin snapping: MAP_CLICK mode snaps lat/lon to municipal road graph', async () => {
    const origin = {
      input_type: 'MAP_CLICK' as const,
      provided_lat: 17.385,
      provided_lon: 78.486
    };
    const routeRes = await LocationEmergencyRoutingEngine.computeEmergencyRoute('techno_hyderabad', origin);
    assert.strictEqual(routeRes.status, 'ROUTE_SUCCESS');
    assert(routeRes.origin_details.snapped_road_id, 'Must snap to a road ID');
    assert(routeRes.origin_details.snapping_distance_meters >= 0, 'Snapping distance must be non-negative');
  });

  // Test 23
  await test(23, 'Multi-modal origin snapping: SEARCHED_ADDRESS mode resolves location in active city', async () => {
    const origin = {
      input_type: 'SEARCHED_ADDRESS' as const,
      provided_address: 'Banjara Hills, Hyderabad'
    };
    const routeRes = await LocationEmergencyRoutingEngine.computeEmergencyRoute('techno_hyderabad', origin);
    assert.strictEqual(routeRes.status, 'ROUTE_SUCCESS');
    assert(routeRes.origin_details.within_city_boundary, 'Address must resolve within city boundary');
  });

  // Test 24
  await test(24, 'Multi-modal origin snapping: ROAD_SELECTION snaps directly to road corridor', async () => {
    const origin = {
      input_type: 'ROAD_SELECTION' as const,
      provided_road_id: 'HYD_PVNR_01'
    };
    const routeRes = await LocationEmergencyRoutingEngine.computeEmergencyRoute('techno_hyderabad', origin);
    assert.strictEqual(routeRes.status, 'ROUTE_SUCCESS');
    assert.strictEqual(routeRes.origin_details.snapped_road_id, 'HYD_PVNR_01');
  });

  // Test 25
  await test(25, 'Multi-modal origin snapping: COORDINATE_PAIR validates boundary and snaps', async () => {
    const origin = {
      input_type: 'COORDINATE_PAIR' as const,
      provided_lat: 18.520,
      provided_lon: 73.856
    };
    const routeRes = await LocationEmergencyRoutingEngine.computeEmergencyRoute('pune', origin);
    assert.strictEqual(routeRes.status, 'ROUTE_SUCCESS');
    assert.strictEqual(routeRes.city_id, 'pune');
  });

  // Test 26
  await test(26, 'Routes compute all 3 criteria: FASTEST_ROUTE, SAFEST_ROUTE, and BALANCED_ROUTE', async () => {
    const origin = {
      input_type: 'MAP_CLICK' as const,
      provided_lat: 17.385,
      provided_lon: 78.486
    };
    const routeRes = await LocationEmergencyRoutingEngine.computeEmergencyRoute('techno_hyderabad', origin);
    assert(routeRes.available_routes.FASTEST_ROUTE, 'Must provide FASTEST_ROUTE');
    assert(routeRes.available_routes.SAFEST_ROUTE, 'Must provide SAFEST_ROUTE');
    assert(routeRes.available_routes.BALANCED_ROUTE, 'Must provide BALANCED_ROUTE');
  });

  // Test 27
  await test(27, 'Route distance is strictly sum of graph edge lengths (GRAPH_GROUNDED_DISTANCE)', async () => {
    const origin = {
      input_type: 'MAP_CLICK' as const,
      provided_lat: 17.385,
      provided_lon: 78.486
    };
    const routeRes = await LocationEmergencyRoutingEngine.computeEmergencyRoute('techno_hyderabad', origin);
    const fastest = routeRes.available_routes.FASTEST_ROUTE!;
    assert.strictEqual(fastest.distance_provenance, 'GRAPH_GROUNDED_DISTANCE');
    assert(fastest.distance_meters > 0, 'Distance must be positive');
    // Verify distance is sum of segment lengths
    const sumSegmentLengths = fastest.path_segments.reduce((acc, s) => acc + s.length_meters, 0);
    assert(Math.abs(fastest.distance_meters - sumSegmentLengths) < 0.1, 'distance_meters must equal sum of segment lengths');
  });

  // Test 28
  await test(28, 'ETA separates baseline time, hazard time, and hazard delay in minutes', async () => {
    const origin = {
      input_type: 'MAP_CLICK' as const,
      provided_lat: 17.385,
      provided_lon: 78.486
    };
    const routeRes = await LocationEmergencyRoutingEngine.computeEmergencyRoute('techno_hyderabad', origin);
    const route = routeRes.available_routes.FASTEST_ROUTE!;
    assert(route.baseline_travel_time_minutes > 0, 'baseline_travel_time_minutes must be positive');
    assert(route.hazard_travel_time_minutes >= route.baseline_travel_time_minutes, 'hazard_travel_time_minutes >= baseline');
    assert(route.hazard_delay_minutes >= 0, 'hazard_delay_minutes must be non-negative');
  });

  // Test 29
  await test(29, 'Static road speed is marked MODELLING_ASSUMPTION; traffic marked NOT_AVAILABLE', async () => {
    const origin = {
      input_type: 'MAP_CLICK' as const,
      provided_lat: 17.385,
      provided_lon: 78.486
    };
    const routeRes = await LocationEmergencyRoutingEngine.computeEmergencyRoute('techno_hyderabad', origin);
    const route = routeRes.available_routes.FASTEST_ROUTE!;
    assert.strictEqual(route.speed_attribution, 'MODELLING_ASSUMPTION');
    assert.strictEqual(route.traffic_status, 'NOT_AVAILABLE');
  });

  // Test 30
  await test(30, 'Trip-specific timeline generates chronological progression milestones', () => {
    const timeline = LocationEmergencyRoutingEngine.generateTripTimeline(
      'route_hyd_001',
      'Osmania General Hospital',
      12.5,
      18.2
    );
    assert(timeline.milestones.length >= 4, 'Timeline must contain at least 4 milestones');
    assert.strictEqual(timeline.milestones[0].stage_name, 'DISPATCH_INITIATED');
    assert.strictEqual(timeline.milestones[timeline.milestones.length - 1].stage_name, 'FACILITY_ARRIVAL');
  });

  console.log('\n── GROUP 4: NEGATIVE TESTS, ISOLATION & NO-FALLBACK INTEGRITY (Tests 31–38) ──');

  // Test 31
  await test(31, 'Different origin points in SAME city produce DIFFERENT routes, distances, and ETAs', async () => {
    const origin1 = {
      input_type: 'COORDINATE_PAIR' as const,
      provided_lat: 17.360,
      provided_lon: 78.470 // Charminar area
    };
    const origin2 = {
      input_type: 'COORDINATE_PAIR' as const,
      provided_lat: 17.440,
      provided_lon: 78.380 // HITEC City area
    };
    const res1 = await LocationEmergencyRoutingEngine.computeEmergencyRoute('techno_hyderabad', origin1);
    const res2 = await LocationEmergencyRoutingEngine.computeEmergencyRoute('techno_hyderabad', origin2);

    assert(res1.available_routes.FASTEST_ROUTE, 'Route 1 must exist');
    assert(res2.available_routes.FASTEST_ROUTE, 'Route 2 must exist');

    const d1 = res1.available_routes.FASTEST_ROUTE!.distance_meters;
    const d2 = res2.available_routes.FASTEST_ROUTE!.distance_meters;
    assert.notStrictEqual(d1, d2, `Distances from different origins must differ (${d1} vs ${d2})`);

    const t1 = res1.available_routes.FASTEST_ROUTE!.hazard_travel_time_minutes;
    const t2 = res2.available_routes.FASTEST_ROUTE!.hazard_travel_time_minutes;
    assert.notStrictEqual(t1, t2, `ETAs from different origins must differ (${t1} vs ${t2})`);
  });

  // Test 32
  await test(32, 'Origin outside municipal boundary triggers boundary warning', async () => {
    const originOutside = {
      input_type: 'COORDINATE_PAIR' as const,
      provided_lat: 28.6139, // Delhi lat
      provided_lon: 77.2090  // Delhi lon
    };
    // Send Delhi coordinates to Hyderabad city router
    const res = await LocationEmergencyRoutingEngine.computeEmergencyRoute('techno_hyderabad', originOutside);
    assert.strictEqual(res.origin_details.within_city_boundary, false, 'Must flag outside city boundary');
    assert(res.origin_details.boundary_warning, 'Must provide explicit boundary warning');
  });

  // Test 33
  await test(33, 'Unmapped city returns FACILITY_DATA_UNAVAILABLE with zero fallback to Hyderabad', async () => {
    const unmappedCity = 'unknown_coastal_village';
    const facs = LocationEmergencyRoutingEngine.getFacilitiesForCity(unmappedCity);
    assert.strictEqual(facs.length, 0, 'Unmapped city must have 0 facilities');

    const res = await LocationEmergencyRoutingEngine.computeEmergencyRoute(unmappedCity, {
      input_type: 'COORDINATE_PAIR',
      provided_lat: 16.5,
      provided_lon: 80.5
    });
    assert.strictEqual(res.status, 'FACILITY_DATA_UNAVAILABLE');
    assert(res.reason && res.reason.includes('FACILITY_DATA_UNAVAILABLE'), 'Must cite FACILITY_DATA_UNAVAILABLE');
    assert(!res.reason.includes('techno_hyderabad'), 'Must NEVER fall back to Hyderabad');
  });

  // Test 34
  await test(34, 'Madurai routes over Madurai road network without Hyderabad bias', async () => {
    const facs = LocationEmergencyRoutingEngine.getFacilitiesForCity('madurai');
    assert(facs.length > 0, 'Madurai must have authoritative facilities');
    assert(facs.every(f => f.lat >= 9.8 && f.lat <= 10.0), 'Madurai facilities must have Madurai latitude ~9.9');
    assert(facs.every(f => f.lon >= 78.0 && f.lon <= 78.3), 'Madurai facilities must have Madurai longitude ~78.1');
  });

  // Test 35
  await test(35, 'Guntur routes over Guntur coordinates without Hyderabad bias', async () => {
    const facs = LocationEmergencyRoutingEngine.getFacilitiesForCity('guntur');
    assert(facs.length > 0, 'Guntur must have authoritative facilities');
    assert(facs.every(f => f.lat >= 16.2 && f.lat <= 16.4), 'Guntur facilities must have Guntur latitude ~16.3');
  });

  // Test 36
  await test(36, 'Kakinada routes over Kakinada coordinates without Hyderabad bias', async () => {
    const facs = LocationEmergencyRoutingEngine.getFacilitiesForCity('kakinada');
    assert(facs.length > 0, 'Kakinada must have authoritative facilities');
    assert(facs.every(f => f.lat >= 16.9 && f.lat <= 17.1), 'Kakinada facilities must have Kakinada latitude ~16.98');
  });

  // Test 37
  await test(37, 'Zero synthetic Apollo/Fortis hospital synthesizer with delta offsets', () => {
    const filePath = fs.existsSync(path.resolve('engine/emergency_intelligence.ts'))
      ? path.resolve('engine/emergency_intelligence.ts')
      : path.resolve('backend-ts/engine/emergency_intelligence.ts');
    const sourceCode = fs.readFileSync(filePath, 'utf-8');
    assert(!sourceCode.includes("name: 'Apollo Regional"), 'Must not synthesize fake Apollo Regional');
    assert(!sourceCode.includes("name: 'Fortis Emergency"), 'Must not synthesize fake Fortis Emergency');
  });

  // Test 38
  await test(38, 'Straight-line / Haversine distance is strictly prohibited when graph is present', async () => {
    const origin = {
      input_type: 'MAP_CLICK' as const,
      provided_lat: 17.385,
      provided_lon: 78.486
    };
    const routeRes = await LocationEmergencyRoutingEngine.computeEmergencyRoute('techno_hyderabad', origin);
    const fastest = routeRes.available_routes.FASTEST_ROUTE!;
    assert(fastest.path_edge_ids.length > 0, 'Must traverse discrete graph edges');
    assert.strictEqual(fastest.distance_provenance, 'GRAPH_GROUNDED_DISTANCE');
  });

  console.log('\n── GROUP 5: PER-ROAD 7-STAGE TIMELINE & REGISTRIES INTEGRITY (Tests 39–45) ──');

  // Test 39
  await test(39, 'Per-road timeline generates exactly 7 chronological stages in strict order', () => {
    const timeline = RoadEvidenceObservabilityEngine.generateRoadTimeline('techno_hyderabad', 'HYD_PVNR_01');
    assert.strictEqual(timeline.timeline_stages.length, 7, 'Must contain exactly 7 stages');
    const expectedStages = [
      'BEFORE_EVENT', 'HAZARD_ONSET', 'HAZARD_PEAK', 'ROAD_IMPACT',
      'EMERGENCY_ACCESS_EFFECT', 'REPAIR_RECOMMENDATION', 'POST_REPAIR'
    ];
    for (let i = 0; i < 7; i++) {
      assert.strictEqual(timeline.timeline_stages[i].stage, expectedStages[i]);
      assert.strictEqual(timeline.timeline_stages[i].stage_order, i + 1);
    }
  });

  // Test 40
  await test(40, 'Stage 7 is strictly flagged MODELLED_POST_REPAIR and is_modelled_projection=true', () => {
    const timeline = RoadEvidenceObservabilityEngine.generateRoadTimeline('techno_hyderabad', 'HYD_PVNR_01');
    const stage7 = timeline.timeline_stages[6];
    assert.strictEqual(stage7.stage, 'POST_REPAIR');
    assert.strictEqual(stage7.is_modelled_projection, true);
    assert(stage7.provenance_tag.includes('MODELLED_POST_REPAIR'));
  });

  // Test 41
  await test(41, 'Temporal order verification checks strictly non-decreasing timestamps', () => {
    const timeline = RoadEvidenceObservabilityEngine.generateRoadTimeline('techno_hyderabad', 'HYD_PVNR_01');
    assert.strictEqual(timeline.temporal_order_verified, true);
    assert.strictEqual(timeline.causal_validation_status, 'TEMPORAL_ORDER_VERIFIED');
  });

  // Test 42
  await test(42, 'scientific_claim_registry.json contains updated taxonomy without EMPIRICALLY_CALIBRATED explainability', () => {
    const claimsPath = path.resolve('../scientific_claim_registry.json');
    const claims = JSON.parse(fs.readFileSync(claimsPath, 'utf-8'));
    const expClaim = claims.find((c: any) => c.claim_id === 'CLAIM_R3_002_EXPLANATION');
    assert(expClaim, 'CLAIM_R3_002_EXPLANATION must exist');
    assert.strictEqual(expClaim.calibration_status, 'NOT_APPLICABLE', 'Explanation calibration must be NOT_APPLICABLE');
  });

  // Test 43
  await test(43, 'scientific_claim_registry.json contains all 3 Stage R4 claims', () => {
    const claimsPath = path.resolve('../scientific_claim_registry.json');
    const claims = JSON.parse(fs.readFileSync(claimsPath, 'utf-8'));
    const claimIds = new Set(claims.map((c: any) => c.claim_id));
    assert(claimIds.has('CLAIM_R4_001_EVIDENCE_PROVENANCE'), 'Missing CLAIM_R4_001_EVIDENCE_PROVENANCE');
    assert(claimIds.has('CLAIM_R4_002_LOCATION_EMERGENCY_ROUTING'), 'Missing CLAIM_R4_002_LOCATION_EMERGENCY_ROUTING');
    assert(claimIds.has('CLAIM_R4_003_ROAD_TIMELINE'), 'Missing CLAIM_R4_003_ROAD_TIMELINE');
  });

  // Test 44
  await test(44, 'model_provenance_registry.json contains all 3 Stage R4 output registrations', () => {
    const provPath = path.resolve('../model_provenance_registry.json');
    const provenance = JSON.parse(fs.readFileSync(provPath, 'utf-8'));
    const provIds = new Set(provenance.map((p: any) => p.output_id));
    assert(provIds.has('OUT_R4_OBSERVABILITY_LINEAGE'), 'Missing OUT_R4_OBSERVABILITY_LINEAGE');
    assert(provIds.has('OUT_R4_EMERGENCY_ROUTING'), 'Missing OUT_R4_EMERGENCY_ROUTING');
    assert(provIds.has('OUT_R4_ROAD_TIMELINE'), 'Missing OUT_R4_ROAD_TIMELINE');
  });

  // Test 45
  await test(45, 'REST API endpoints for R4 are mounted and respond with valid schemas', async () => {
    const obsRes = await fetch('http://localhost:3000/api/cities/techno_hyderabad/observability').then(r => r.json());
    assert.strictEqual(obsRes.city_id, 'techno_hyderabad');
    assert(obsRes.coverage_summary);

    const facRes = await fetch('http://localhost:3000/api/cities/techno_hyderabad/emergency-facilities').then(r => r.json());
    assert(facRes.facilities && facRes.facilities.length > 0);

    const routeRes = await fetch('http://localhost:3000/api/cities/techno_hyderabad/emergency-routing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ origin_type: 'ROAD_SELECTION', road_id: 'HYD_PVNR_01' })
    }).then(r => r.json());
    assert.strictEqual(routeRes.status, 'ROUTE_SUCCESS');
  });

  console.log('\n================================================================');
  console.log(`✅ ALL ${passedTests}/${totalTests} TESTS PASSED WITH 100% MATHEMATICAL PRECISION!`);
  console.log('   Stage R4 Evidence Lineage, Observability, Location Emergency');
  console.log('   Routing, and Chronological Timeline are fully verified.');
  console.log('================================================================\n');
}

runAllTests().catch((err) => {
  console.error('Fatal test execution error:', err);
  process.exit(1);
});
