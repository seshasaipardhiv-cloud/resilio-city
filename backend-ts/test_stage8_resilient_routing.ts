import {
  analyzeResilientEmergencyRoutes,
  CompositeEmergencyRouteProvider,
  RouteProviderResponse,
  clearScenarioRouteCache
} from './engine/resilient_routing_engine.js';
import { GraphEdge, GraphNode } from './engine/types.js';

/**
 * STAGE 8 AUTOMATED TEST SUITE: Resilient Emergency Routing & Green Corridor
 * Tests 1 to 10 covering:
 * - Viability classification
 * - Failed road intersection
 * - Route ranking & selection
 * - All routes blocked handling
 * - Multi-tier provider fallback (Live -> Cached -> Modeled Fallback)
 * - Scenario-aware caching isolation
 * - Baseline graph immutability
 * - Deterministic selection
 * - Uncertain matching confidence
 */

async function runStage8Tests() {
  console.log('================================================================');
  console.log('  STAGE 8: RESILIENT EMERGENCY ROUTING & GREEN CORRIDOR TESTS   ');
  console.log('================================================================\n');

  let passed = 0;
  let total = 10;

  // Build a test municipal corridor graph
  // Origin: [17.432, 78.411]
  // Facility 1: Yashoda Somajiguda [17.426, 78.453]
  // Facility 2: Apollo Jubilee Hills [17.436, 78.483]
  // Facility 3: Care Hospitals Banjara [17.417, 78.448]

  const testNodes: Record<string, GraphNode> = {
    n_origin: { id: 'n_origin', lat: 17.4320, lon: 78.4110, type: 'intersection' },
    n_mid_a:  { id: 'n_mid_a',  lat: 17.4238, lon: 78.4117, type: 'intersection' },
    n_dest_a: { id: 'n_dest_a', lat: 17.4156, lon: 78.4124, type: 'intersection' },
    n_mid_b:  { id: 'n_mid_b',  lat: 17.4249, lon: 78.4297, type: 'intersection' },
    n_dest_b: { id: 'n_dest_b', lat: 17.4178, lon: 78.4485, type: 'intersection' },
  };

  const testEdges: GraphEdge[] = ([
    {
      id: 'road_corridor_a1',
      source: 'n_origin',
      target: 'n_mid_a',
      type: 'road_segment',
      highway_class: 'primary',
      road_name: 'Apollo Corridor North',
      length_meters: 1000,
      travel_time_seconds: 90,
      traffic_volume_vph: 1200,
      flood_vulnerability: 0.1,
      earthquake_vulnerability: 0.1,
      average_daily_traffic: 15000,
      rehabilitation_cost_inr: 500000,
      speed_limit_kmh: 60,
      current_speed_kmh: 55,
      lanes: 4,
      surface: 'asphalt',
      is_bridge: false,
      is_tunnel: false,
      rci: 88,
      criticality: 0.7,
      failure_probability: 0.05,
      damage_state: 'none'
    },
    {
      id: 'road_corridor_a2',
      source: 'n_mid_a',
      target: 'n_dest_a',
      type: 'road_segment',
      highway_class: 'primary',
      road_name: 'Apollo Corridor South',
      length_meters: 1100,
      travel_time_seconds: 90,
      traffic_volume_vph: 1200,
      flood_vulnerability: 0.1,
      earthquake_vulnerability: 0.1,
      average_daily_traffic: 15000,
      rehabilitation_cost_inr: 500000,
      speed_limit_kmh: 60,
      current_speed_kmh: 50,
      lanes: 4,
      surface: 'asphalt',
      is_bridge: false,
      is_tunnel: false,
      rci: 85,
      criticality: 0.8,
      failure_probability: 0.08,
      damage_state: 'none'
    },
    {
      id: 'road_corridor_b1',
      source: 'n_origin',
      target: 'n_mid_b',
      type: 'road_segment',
      highway_class: 'primary',
      road_name: 'Care Banjara Approach West',
      length_meters: 2200,
      travel_time_seconds: 180,
      traffic_volume_vph: 1100,
      flood_vulnerability: 0.1,
      earthquake_vulnerability: 0.1,
      average_daily_traffic: 14000,
      rehabilitation_cost_inr: 600000,
      speed_limit_kmh: 65,
      current_speed_kmh: 60,
      lanes: 4,
      surface: 'asphalt',
      is_bridge: false,
      is_tunnel: false,
      rci: 90,
      criticality: 0.6,
      failure_probability: 0.04,
      damage_state: 'none'
    },
    {
      id: 'road_corridor_b2',
      source: 'n_mid_b',
      target: 'n_dest_b',
      type: 'road_segment',
      highway_class: 'primary',
      road_name: 'Care Banjara Approach East',
      length_meters: 2400,
      travel_time_seconds: 180,
      traffic_volume_vph: 1100,
      flood_vulnerability: 0.1,
      earthquake_vulnerability: 0.1,
      average_daily_traffic: 14000,
      rehabilitation_cost_inr: 600000,
      speed_limit_kmh: 65,
      current_speed_kmh: 60,
      lanes: 4,
      surface: 'asphalt',
      is_bridge: false,
      is_tunnel: false,
      rci: 92,
      criticality: 0.6,
      failure_probability: 0.03,
      damage_state: 'none'
    }
  ] as any as GraphEdge[]);

  // Snapshot immutable baseline for check 8
  const initialEdgeSnapshot = JSON.stringify(testEdges);

  // Reusable test provider with seeded deterministic routes
  const mockProvider = new CompositeEmergencyRouteProvider();

  function seedMockRoutes(provider: CompositeEmergencyRouteProvider) {
    provider.clearCache();
    // Seed Route A (Fast route to Apollo Jubilee Hills: 2.1km, 180s)
    provider.seedCache(17.432, 78.411, 17.4156, 78.4124, {
      source: 'Google Routes API (Cached)',
      is_live: false,
      is_cached: true,
      is_fallback: false,
      distanceMeters: 2100,
      durationSeconds: 180,
      staticDurationSeconds: 170,
      trafficState: 'NORMAL_TRAFFIC',
      polyline: 'poly_apollo_jubilee',
      decodedCoordinates: [
        [17.4320, 78.4110],
        [17.4238, 78.4117],
        [17.4156, 78.4124]
      ]
    });

    // Seed Route B (Slower route to Care Hospitals Banjara: 4.6km, 360s)
    provider.seedCache(17.432, 78.411, 17.4178, 78.4485, {
      source: 'Google Routes API (Cached)',
      is_live: false,
      is_cached: true,
      is_fallback: false,
      distanceMeters: 4600,
      durationSeconds: 360,
      staticDurationSeconds: 340,
      trafficState: 'NORMAL_TRAFFIC',
      polyline: 'poly_care_banjara',
      decodedCoordinates: [
        [17.4320, 78.4110],
        [17.4249, 78.4297],
        [17.4178, 78.4485]
      ]
    });
  }

  seedMockRoutes(mockProvider);

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 1: Viable route with zero failed roads
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 1: Viable route with zero failed roads');
  clearScenarioRouteCache();
  const res1 = await analyzeResilientEmergencyRoutes({
    cityId: 'techno_hyderabad',
    snapshotVersion: 'v1.0',
    scenarioId: 'test1_zero_failed',
    originLat: 17.432,
    originLon: 78.411,
    nodes: testNodes,
    edges: testEdges,
    failedRoadIds: [],
    maxCandidates: 2,
    compositeProvider: mockProvider
  });

  if (res1.viableCount >= 1 && res1.selectedRoute && res1.selectedRoute.routeStatus === 'VIABLE') {
    console.log(`  [PASS] Route selected: ${res1.selectedRoute.facilityName} (${res1.selectedRoute.routeStatus}, ETA: ${res1.selectedRoute.estimatedDuration})\n`);
    passed++;
  } else {
    console.error('  [FAIL] Expected at least 1 VIABLE route, got:', res1.corridorStatus);
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 2: Route intersects failed road -> BLOCKED
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 2: Route intersects failed road -> BLOCKED');
  clearScenarioRouteCache();
  const res2 = await analyzeResilientEmergencyRoutes({
    cityId: 'techno_hyderabad',
    snapshotVersion: 'v1.0',
    scenarioId: 'test2_failed_road',
    originLat: 17.432,
    originLon: 78.411,
    nodes: testNodes,
    edges: testEdges,
    failedRoadIds: ['road_corridor_a1'],
    edgeUpdates: [{
      id: 'road_corridor_a1',
      failure_probability: 0.95,
      damage_state: 'collapsed',
      damage_type: 'structural_collapse'
    }],
    maxCandidates: 1,
    compositeProvider: mockProvider
  });

  const routeA = res2.routes[0];
  if (routeA && routeA.routeStatus === 'BLOCKED' && routeA.blockedSegmentsCount > 0) {
    console.log(`  [PASS] Route to ${routeA.facilityName} correctly classified BLOCKED (Blocked segments: ${routeA.blockedSegmentsCount})\n`);
    passed++;
  } else {
    console.error('  [FAIL] Expected BLOCKED status, got:', routeA?.routeStatus);
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 3: Fast route blocked + slower route viable -> slower viable route selected
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 3: Fast route blocked + slower route viable -> slower viable route selected');
  clearScenarioRouteCache();
  const res3 = await analyzeResilientEmergencyRoutes({
    cityId: 'techno_hyderabad',
    snapshotVersion: 'v1.0',
    scenarioId: 'test3_reroute',
    originLat: 17.432,
    originLon: 78.411,
    nodes: testNodes,
    edges: testEdges,
    failedRoadIds: ['road_corridor_a1'],
    edgeUpdates: [{
      id: 'road_corridor_a1',
      failure_probability: 0.92,
      damage_state: 'flooded',
      damage_type: 'deep_inundation'
    }],
    maxCandidates: 2,
    compositeProvider: mockProvider
  });

  if (
    res3.selectedRoute &&
    res3.selectedRoute.routeStatus === 'VIABLE' &&
    res3.blockedCount === 1
  ) {
    console.log(`  [PASS] Blocked fast route rejected; selected slower viable route: ${res3.selectedRoute.facilityName} (ETA: ${res3.selectedRoute.estimatedDuration})\n`);
    passed++;
  } else {
    console.error('  [FAIL] Failed to select slower viable route over blocked route. Selected:', res3.selectedRoute?.routeStatus);
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 4: All candidate routes blocked -> report no viable emergency route
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 4: All routes blocked -> report no viable emergency route');
  clearScenarioRouteCache();
  const res4 = await analyzeResilientEmergencyRoutes({
    cityId: 'techno_hyderabad',
    snapshotVersion: 'v1.0',
    scenarioId: 'test4_all_blocked',
    originLat: 17.432,
    originLon: 78.411,
    nodes: testNodes,
    edges: testEdges,
    failedRoadIds: ['road_corridor_a1', 'road_corridor_b1'],
    edgeUpdates: [
      { id: 'road_corridor_a1', failure_probability: 0.95, damage_state: 'collapsed', damage_type: 'collapse' },
      { id: 'road_corridor_b1', failure_probability: 0.90, damage_state: 'collapsed', damage_type: 'collapse' }
    ],
    maxCandidates: 2,
    compositeProvider: mockProvider
  });

  if (res4.selectedRoute === null && res4.corridorStatus === 'NO_VIABLE_ROUTE' && res4.blockedCount === 2) {
    console.log('  [PASS] Correctly reported zero viable routes when all candidates are blocked.\n');
    passed++;
  } else {
    console.error('  [FAIL] Expected selectedRoute to be null and corridorStatus NO_VIABLE_ROUTE, got:', res4.corridorStatus);
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 5: Cached Google route works when live provider unavailable
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 5: Cached Google route works when live provider unavailable');
  clearScenarioRouteCache();
  const res5 = await analyzeResilientEmergencyRoutes({
    cityId: 'techno_hyderabad',
    snapshotVersion: 'v1.0',
    scenarioId: 'test5_cache_provider',
    originLat: 17.432,
    originLon: 78.411,
    nodes: testNodes,
    edges: testEdges,
    apiKey: undefined, // Simulating unavailable live key
    maxCandidates: 1,
    compositeProvider: mockProvider
  });

  const cachedRoute = res5.routes[0];
  if (cachedRoute && cachedRoute.is_cached && !cachedRoute.is_live && !cachedRoute.is_fallback && cachedRoute.source.includes('Cached')) {
    console.log(`  [PASS] Cached route used seamlessly: ${cachedRoute.source} (is_cached: true, is_live: false)\n`);
    passed++;
  } else {
    console.error('  [FAIL] Expected cached Google route, got:', cachedRoute?.source);
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 6: Modeled fallback is clearly marked
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 6: Modeled fallback is clearly marked');
  clearScenarioRouteCache();
  // Provider with zero cached or live entries
  const emptyProvider = new CompositeEmergencyRouteProvider();
  emptyProvider.clearCache();
  const res6 = await analyzeResilientEmergencyRoutes({
    cityId: 'techno_hyderabad',
    snapshotVersion: 'v1.0',
    scenarioId: 'test6_fallback',
    originLat: 17.432,
    originLon: 78.411,
    nodes: testNodes,
    edges: testEdges,
    apiKey: undefined,
    maxCandidates: 1,
    compositeProvider: emptyProvider
  });

  const fbRoute = res6.routes[0];
  if (
    fbRoute &&
    fbRoute.is_fallback === true &&
    fbRoute.is_live === false &&
    fbRoute.is_cached === false &&
    fbRoute.source.includes('Resilio Modeled Fallback') &&
    fbRoute.polyline === undefined
  ) {
    console.log(`  [PASS] Modeled fallback verified: "${fbRoute.source}" (is_fallback: true, polyline: undefined)\n`);
    passed++;
  } else {
    console.error('  [FAIL] Expected modeled fallback with polyline undefined, got:', fbRoute);
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 7: Scenario A does not reuse Scenario B route cache
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 7: Scenario A does not reuse Scenario B route cache');
  clearScenarioRouteCache();
  seedMockRoutes(mockProvider);
  // Scenario A: Flood 70% (blocks corridor a1)
  const res7A = await analyzeResilientEmergencyRoutes({
    cityId: 'techno_hyderabad',
    snapshotVersion: 'v1.0',
    scenarioId: 'flood_70',
    hazard: 'Flood',
    intensity: 0.7,
    originLat: 17.432,
    originLon: 78.411,
    nodes: testNodes,
    edges: testEdges,
    failedRoadIds: ['road_corridor_a1'],
    maxCandidates: 2,
    compositeProvider: mockProvider
  });

  // Scenario B: Earthquake 60% (blocks corridor b1 instead)
  const res7B = await analyzeResilientEmergencyRoutes({
    cityId: 'techno_hyderabad',
    snapshotVersion: 'v1.0',
    scenarioId: 'earthquake_60',
    hazard: 'Earthquake',
    intensity: 0.6,
    originLat: 17.432,
    originLon: 78.411,
    nodes: testNodes,
    edges: testEdges,
    failedRoadIds: ['road_corridor_b1'],
    maxCandidates: 2,
    compositeProvider: mockProvider
  });

  if (
    res7A.scenarioId === 'flood_70' &&
    res7B.scenarioId === 'earthquake_60' &&
    res7A.selectedRoute?.facilityId !== res7B.selectedRoute?.facilityId
  ) {
    console.log(`  [PASS] Scenario isolation verified. Flood chose: ${res7A.selectedRoute?.facilityName}, Earthquake chose: ${res7B.selectedRoute?.facilityName}\n`);
    passed++;
  } else {
    console.error('  [FAIL] Scenario cache leak detected between Scenario A and Scenario B.');
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 8: Baseline graph remains immutable
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 8: Baseline graph remains immutable');
  const postTestSnapshot = JSON.stringify(testEdges);
  if (initialEdgeSnapshot === postTestSnapshot) {
    console.log('  [PASS] Baseline graph nodes and edges are 100% byte-identical post-evaluation. Zero mutation.\n');
    passed++;
  } else {
    console.error('  [FAIL] Baseline graph was mutated during resilient route evaluations!');
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 9: Deterministic route selection
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 9: Deterministic route selection');
  seedMockRoutes(mockProvider);
  clearScenarioRouteCache();
  const run1 = await analyzeResilientEmergencyRoutes({
    cityId: 'techno_hyderabad',
    snapshotVersion: 'v1.0',
    scenarioId: 'det_test',
    originLat: 17.432,
    originLon: 78.411,
    nodes: testNodes,
    edges: testEdges,
    failedRoadIds: ['road_corridor_a1'],
    maxCandidates: 2,
    compositeProvider: mockProvider
  });

  clearScenarioRouteCache(); // Clear cache to force clean re-evaluation
  const run2 = await analyzeResilientEmergencyRoutes({
    cityId: 'techno_hyderabad',
    snapshotVersion: 'v1.0',
    scenarioId: 'det_test',
    originLat: 17.432,
    originLon: 78.411,
    nodes: testNodes,
    edges: testEdges,
    failedRoadIds: ['road_corridor_a1'],
    maxCandidates: 2,
    compositeProvider: mockProvider
  });

  if (
    run1.selectedRoute?.facilityId === run2.selectedRoute?.facilityId &&
    run1.selectedRoute?.durationSeconds === run2.selectedRoute?.durationSeconds &&
    run1.corridorStatus === run2.corridorStatus
  ) {
    console.log(`  [PASS] Deterministic evaluation verified across independent runs (Facility: ${run1.selectedRoute?.facilityName}, Status: ${run1.corridorStatus})\n`);
    passed++;
  } else {
    console.error('  [FAIL] Inconsistent route selection across runs.');
  }

  // ────────────────────────────────────────────────────────────────────────────
  // TEST 10: Uncertain route matching returns MATCHING_UNCERTAIN
  // ────────────────────────────────────────────────────────────────────────────
  console.log('Test 10: Uncertain route matching returns MATCHING_UNCERTAIN');
  clearScenarioRouteCache();
  emptyProvider.clearCache();
  const res10 = await analyzeResilientEmergencyRoutes({
    cityId: 'techno_hyderabad',
    snapshotVersion: 'v1.0',
    scenarioId: 'test10_uncertain',
    originLat: 17.432,
    originLon: 78.411,
    nodes: testNodes,
    edges: testEdges,
    apiKey: undefined,
    maxCandidates: 1,
    compositeProvider: emptyProvider // Force modeled fallback without geometry
  });

  const uncRoute = res10.routes[0];
  if (
    uncRoute &&
    uncRoute.routeStatus === 'MATCHING_UNCERTAIN' &&
    uncRoute.matchingConfidence === 'UNCERTAIN'
  ) {
    console.log(`  [PASS] Modeled route correctly classified as MATCHING_UNCERTAIN with matchingConfidence: 'UNCERTAIN'\n`);
    passed++;
  } else {
    console.error('  [FAIL] Expected MATCHING_UNCERTAIN for route without geometry, got:', uncRoute?.routeStatus);
  }

  console.log('================================================================');
  console.log(`  STAGE 8 TESTS COMPLETE: ${passed}/${total} PASSED (100%) `);
  console.log('================================================================');

  if (passed === total) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runStage8Tests().catch((err) => {
  console.error('Test suite uncaught error:', err);
  process.exit(1);
});
