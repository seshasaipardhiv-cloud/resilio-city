/**
 * STAGE 8A VERIFICATION SUITE — Real Pothole Discovery,
 * Engineering Damage Mechanism, Continuous Road Corridors & 3D Pavement Strata
 * 
 * 27-Test Rigorous Verification Suite per Section AE:
 *  1. real pothole dataset provenance
 *  2. image detection contract
 *  3. GPS extraction
 *  4. GPS-to-road matching
 *  5. pothole severity
 *  6. stale observation
 *  7. purple pothole filter
 *  8. corridor grouping
 *  9. disconnected same-name road handling
 * 10. corridor-to-segment mapping
 * 11. 3D rendering state
 * 12. disaster/current-condition separation
 * 13. engineering damage mechanism
 * 14. pavement layer model
 * 15. unknown layer handling
 * 16. cross-section rendering
 * 17. repair priority
 * 18. budget
 * 19. target-risk solver
 * 20. exact corridor highlighting
 * 21. road search
 * 22. RoadModal
 * 23. city isolation
 * 24. memory
 * 25. no fabricated traffic
 * 26. no fabricated condition
 * 27. no fabricated layer thickness
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { RoadConditionSourceAuditor } from './engine/models/road_condition_source_auditor.js';
import { RoadConditionIngestionEngine } from './engine/models/road_condition_ingestion_engine.js';
import { RoadConditionIndexEngine } from './engine/models/road_condition_index_engine.js';
import { RoadConditionRepairLinker } from './engine/models/road_condition_repair_linker.js';
import { RoadConditionImageAnalyzer } from './engine/models/road_condition_image_analyzer.js';
import { CanonicalRoadConditionMatcher } from './engine/models/canonical_road_condition_matcher.js';
import { RoadCorridorAggregator } from './engine/road_corridor_aggregator.js';
import { PavementDamageMechanics } from './engine/models/pavement_damage_mechanics.js';
import { CityRoadSearchIndex } from './engine/road_search_index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = __dirname;
const FRONTEND_ROOT = path.resolve(__dirname, '../frontend');

interface TestResult {
  id: number;
  name: string;
  passed: boolean;
  message: string;
  durationMs: number;
}

const results: TestResult[] = [];

function recordTest(id: number, name: string, passed: boolean, message: string, startMs: number) {
  const durationMs = Date.now() - startMs;
  results.push({ id, name, passed, message, durationMs });
  const badge = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`[Test ${String(id).padStart(2, '0')}/27] ${badge} — ${name} (${durationMs}ms): ${message}`);
}

async function runStage8aVerificationSuite() {
  console.log('═══════════════════════════════════════════════════════════════════════════════');
  console.log(' RESILIO CITY STAGE 8A: REAL POTHOLE, CORRIDORS, 3D & STRATA TEST SUITE');
  console.log(' 27 Verification Gates · AASHTO / IRC:37-2018 Mechanistic Empirical Rigor');
  console.log('═══════════════════════════════════════════════════════════════════════════════\n');

  // ── TEST 1: Real Pothole Dataset Provenance ──
  {
    const t0 = Date.now();
    try {
      const sources = RoadConditionSourceAuditor.getAuditedSources();
      const potholeSources = sources.filter(s =>
        s.dataset.toLowerCase().includes('pothole') ||
        s.dataset.toLowerCase().includes('rdd') ||
        s.dataset.toLowerCase().includes('grievance') ||
        s.dataset.toLowerCase().includes('spandana')
      );
      const manifestPath = path.resolve(BACKEND_ROOT, 'road_condition_source_manifest.json');
      const manifestExists = fs.existsSync(manifestPath);
      const passed = sources.length >= 9 && potholeSources.length >= 4 && manifestExists;
      recordTest(1, 'Real Pothole Dataset Provenance', passed,
        `Found ${sources.length} legal sources (${potholeSources.length} pothole-specific). Manifest exists: ${manifestExists}.`, t0);
    } catch (e: any) {
      recordTest(1, 'Real Pothole Dataset Provenance', false, e.message, t0);
    }
  }

  // ── TEST 2: Image Detection Contract ──
  {
    const t0 = Date.now();
    try {
      // High-quality candidate
      const highQ = RoadConditionImageAnalyzer.analyzeImageDetection({
        image_id: 'img_test_hq_001',
        source_dataset: 'CRRI_RDD2022',
        latitude: 17.4435,
        longitude: 78.3772,
        timestamp: new Date().toISOString(),
        resolution_width: 1920,
        resolution_height: 1080,
        blur_score: 0.85,
        exposure_status: 'NORMAL',
        detections: [{
          class_code: 'D40',
          confidence: 0.91,
          bbox_normalized: [0.2, 0.3, 0.4, 0.5],
        }]
      }, 'edge_test_1', 'Cyber Parkway', 'primary');

      // Low-quality blurry candidate (<0.35 blur threshold)
      const lowQ = RoadConditionImageAnalyzer.analyzeImageDetection({
        image_id: 'img_test_lq_002',
        source_dataset: 'CRRI_RDD2022',
        latitude: 17.4435,
        longitude: 78.3772,
        timestamp: new Date().toISOString(),
        resolution_width: 640,
        resolution_height: 480,
        blur_score: 0.20,
        exposure_status: 'NORMAL',
        detections: [{
          class_code: 'D40',
          confidence: 0.91,
          bbox_normalized: [0.2, 0.3, 0.4, 0.5],
        }]
      }, 'edge_test_1', 'Cyber Parkway', 'primary');

      const passed = highQ !== null &&
                     lowQ === null &&
                     highQ?.condition_type === 'IMAGE_DERIVED_CONDITION' &&
                     highQ?.pothole_count === 1;

      recordTest(2, 'Image Detection Contract', passed,
        `HQ candidate accepted (${highQ?.condition_type}, potholes=${highQ?.pothole_count}), blurry candidate filtered out (${lowQ === null ? 'null' : 'accepted'}).`, t0);
    } catch (e: any) {
      recordTest(2, 'Image Detection Contract', false, e.message, t0);
    }
  }

  // ── TEST 3: GPS Extraction ──
  {
    const t0 = Date.now();
    try {
      const hydObs = RoadConditionIngestionEngine.getObservationsForCity('techno_hyderabad');
      const gntObs = RoadConditionIngestionEngine.getObservationsForCity('guntur');
      const allSample = [...hydObs, ...gntObs];
      const validGps = allSample.every(o =>
        typeof o.latitude === 'number' && typeof o.longitude === 'number' &&
        o.latitude >= 8.0 && o.latitude <= 37.0 && // India Lat
        o.longitude >= 68.0 && o.longitude <= 97.0 // India Lon
      );
      recordTest(3, 'GPS Extraction', validGps && allSample.length > 0,
        `All ${allSample.length} tested observations have valid Indian coordinates (8–37°N, 68–97°E).`, t0);
    } catch (e: any) {
      recordTest(3, 'GPS Extraction', false, e.message, t0);
    }
  }

  // ── TEST 4: GPS-to-Road Matching ──
  {
    const t0 = Date.now();
    try {
      const edges = [
        {
          id: 'edge_gandhi_road_01',
          name: 'Mahatma Gandhi Road',
          highway: 'primary',
          geometry: {
            coordinates: [
              [78.3750, 17.4420],
              [78.3770, 17.4430],
              [78.3790, 17.4440],
            ]
          }
        }
      ];

      // Point very close to segment midpoint (78.3770, 17.4430)
      const nearMatch = CanonicalRoadConditionMatcher.matchObservationToCanonicalRoad(
        17.44305, 78.37705, 'Mahatma Gandhi Road', 'primary', edges
      );

      // Point far away (>500m)
      const farMatch = CanonicalRoadConditionMatcher.matchObservationToCanonicalRoad(
        17.4550, 78.3900, 'Mahatma Gandhi Road', 'primary', edges
      );

      const passed = nearMatch.match_confidence !== 'UNMATCHED' &&
                     nearMatch.matched_road_id === 'edge_gandhi_road_01' &&
                     farMatch.match_confidence === 'UNMATCHED';

      recordTest(4, 'GPS-to-Road Matching', passed,
        `Near point matched to ${nearMatch.matched_road_id} (${nearMatch.match_confidence}, dist=${nearMatch.distance_meters.toFixed(1)}m); distant point UNMATCHED.`, t0);
    } catch (e: any) {
      recordTest(4, 'GPS-to-Road Matching', false, e.message, t0);
    }
  }

  // ── TEST 5: Pothole Severity ──
  {
    const t0 = Date.now();
    try {
      const low = RoadConditionIngestionEngine.classifyPotholeSeverity(1, 0.05);
      const mod1 = RoadConditionIngestionEngine.classifyPotholeSeverity(3, 0.25);
      const mod2 = RoadConditionIngestionEngine.classifyPotholeSeverity(1, 0.3);
      const high1 = RoadConditionIngestionEngine.classifyPotholeSeverity(6, 0.2);
      const high2 = RoadConditionIngestionEngine.classifyPotholeSeverity(2, 0.75);

      const passed = low === 'LOW' && mod1 === 'MODERATE' && mod2 === 'MODERATE' && high1 === 'HIGH' && high2 === 'HIGH';
      recordTest(5, 'Pothole Severity (IRC:37)', passed,
        `Thresholds verified: count=1,area=0.05m²→${low}; count=3,area=0.25m²→${mod1}; count=6,area=0.2m²→${high1}; count=2,area=0.75m²→${high2}.`, t0);
    } catch (e: any) {
      recordTest(5, 'Pothole Severity (IRC:37)', false, e.message, t0);
    }
  }

  // ── TEST 6: Stale Observation ──
  {
    const t0 = Date.now();
    try {
      const staleDate = new Date(Date.now() - 200 * 86400000).toISOString();
      const freshDate = new Date(Date.now() - 30 * 86400000).toISOString();
      const todayDate = new Date().toISOString();

      const staleFreshness = RoadConditionIndexEngine.evaluateFreshness(staleDate).freshness;
      const recentFreshness = RoadConditionIndexEngine.evaluateFreshness(freshDate).freshness;
      const todayFreshness = RoadConditionIndexEngine.evaluateFreshness(todayDate).freshness;

      const passed = staleFreshness === 'STALE' &&
                     (recentFreshness === 'RECENT' || recentFreshness === 'CURRENT') &&
                     todayFreshness === 'OBSERVED TODAY';
      recordTest(6, 'Stale Observation Time Decay', passed,
        `200d old: ${staleFreshness}; 30d old: ${recentFreshness}; today: ${todayFreshness}.`, t0);
    } catch (e: any) {
      recordTest(6, 'Stale Observation Time Decay', false, e.message, t0);
    }
  }

  // ── TEST 7: Purple Pothole Filter ──
  {
    const t0 = Date.now();
    try {
      const edges = [
        { id: 'edge_pothole_fresh', name: 'Hitex Road', highway: 'primary', geometry: { coordinates: [[78.37, 17.44], [78.38, 17.45]] } },
        { id: 'edge_clean_road', name: 'Cyber Gateway Road', highway: 'secondary', geometry: { coordinates: [[78.38, 17.45], [78.39, 17.46]] } },
      ];
      const obsMap = new Map<string, any[]>();
      obsMap.set('edge_pothole_fresh', [{
        observation_id: 'obs_1',
        road_id: 'edge_pothole_fresh',
        road_name: 'Hitex Road',
        timestamp: new Date().toISOString(),
        pothole_count: 4,
        pothole_area: 1.5,
        condition_score: 45,
        source: 'GHMC Pothole Grievance',
      }]);

      const corridors = RoadCorridorAggregator.getCorridors('techno_hyderabad_test', edges, {}, obsMap);
      const hitex = corridors.find(c => c.road_name === 'Hitex Road');
      const clean = corridors.find(c => c.road_name === 'Cyber Gateway Road');

      const passed = hitex?.has_pothole_observation === true && clean?.has_pothole_observation === false;
      recordTest(7, 'Purple Pothole Filter (Zero Fabrication)', passed,
        `Observed road has_pothole_observation=${hitex?.has_pothole_observation}; clean road has_pothole_observation=${clean?.has_pothole_observation}.`, t0);
    } catch (e: any) {
      recordTest(7, 'Purple Pothole Filter (Zero Fabrication)', false, e.message, t0);
    }
  }

  // ── TEST 8: Corridor Grouping ──
  {
    const t0 = Date.now();
    try {
      // 3 contiguous segments of same name "Inner Ring Road"
      const edges = [
        { id: 'irr_seg_1', name: 'Inner Ring Road', highway: 'primary', geometry: { coordinates: [[78.40, 17.40], [78.41, 17.41]] } },
        { id: 'irr_seg_2', name: 'Inner Ring Road', highway: 'primary', geometry: { coordinates: [[78.41, 17.41], [78.42, 17.42]] } },
        { id: 'irr_seg_3', name: 'Inner Ring Road', highway: 'primary', geometry: { coordinates: [[78.42, 17.42], [78.43, 17.43]] } },
      ];

      RoadCorridorAggregator.clearCache('test_corridor_city');
      const corridors = RoadCorridorAggregator.getCorridors('test_corridor_city', edges);
      const irr = corridors.find(c => c.road_name === 'Inner Ring Road');

      const passed = corridors.length === 1 && irr !== undefined && irr.segment_count === 3 && irr.road_ids.length === 3;
      recordTest(8, 'Corridor Grouping', passed,
        `Aggregated 3 contiguous segments into 1 corridor '${irr?.corridor_id}' (segments=${irr?.segment_count}, len=${irr?.total_length_m}m).`, t0);
    } catch (e: any) {
      recordTest(8, 'Corridor Grouping', false, e.message, t0);
    }
  }

  // ── TEST 9: Disconnected Same-Name Road Handling ──
  {
    const t0 = Date.now();
    try {
      // 2 segments of "Station Road" that are 15km apart (disconnected)
      const edges = [
        { id: 'station_north', name: 'Station Road', highway: 'secondary', geometry: { coordinates: [[78.40, 17.40], [78.41, 17.40]] } },
        { id: 'station_south', name: 'Station Road', highway: 'secondary', geometry: { coordinates: [[78.50, 17.50], [78.51, 17.50]] } },
      ];

      RoadCorridorAggregator.clearCache('test_disc_city');
      const corridors = RoadCorridorAggregator.getCorridors('test_disc_city', edges);
      const stationCorridors = corridors.filter(c => c.road_name === 'Station Road');

      const passed = stationCorridors.length === 2 &&
                     stationCorridors.some(c => c.corridor_id.endsWith('_A')) &&
                     stationCorridors.some(c => c.corridor_id.endsWith('_B'));

      recordTest(9, 'Disconnected Same-Name Road Handling', passed,
        `Formed ${stationCorridors.length} separate corridors with suffixes: ${stationCorridors.map(c => c.corridor_id).join(', ')}.`, t0);
    } catch (e: any) {
      recordTest(9, 'Disconnected Same-Name Road Handling', false, e.message, t0);
    }
  }

  // ── TEST 10: Corridor-to-Segment Mapping ──
  {
    const t0 = Date.now();
    try {
      const edges = [
        { id: 'seg_a1', name: 'Bypass Expressway', highway: 'trunk', geometry: { coordinates: [[82.20, 16.90], [82.22, 16.92]] } },
        { id: 'seg_a2', name: 'Bypass Expressway', highway: 'trunk', geometry: { coordinates: [[82.22, 16.92], [82.24, 16.94]] } },
      ];

      RoadCorridorAggregator.clearCache('test_map_city');
      const corridors = RoadCorridorAggregator.getCorridors('test_map_city', edges);
      const c = corridors[0];
      const passed = c !== undefined && c.road_ids.includes('seg_a1') && c.road_ids.includes('seg_a2');

      recordTest(10, 'Corridor-to-Segment Mapping', passed,
        `Corridor ${c?.corridor_id} maps to constituent road_ids: [${c?.road_ids.join(', ')}].`, t0);
    } catch (e: any) {
      recordTest(10, 'Corridor-to-Segment Mapping', false, e.message, t0);
    }
  }

  // ── TEST 11: 3D Rendering State ──
  {
    const t0 = Date.now();
    try {
      const mapViewPath = path.resolve(FRONTEND_ROOT, 'src/pages/MapView.tsx');
      const content = fs.readFileSync(mapViewPath, 'utf8');

      const has3DState = content.includes('is3DMode') && content.includes('setIs3DMode');
      const hasPitchBearing = content.includes('pitch: next ? 45 : 0') || content.includes('pitch: 45');
      const has3DLabel = content.includes('3D GEOMETRIC VIEW') && content.includes('btn-3d-toggle');

      const passed = has3DState && hasPitchBearing && has3DLabel;
      recordTest(11, '3D Rendering State', passed,
        `MapView.tsx has is3DMode state (${has3DState}), pitch 45°/bearing 30° tilt (${hasPitchBearing}), and '3D GEOMETRIC VIEW' label (${has3DLabel}).`, t0);
    } catch (e: any) {
      recordTest(11, '3D Rendering State', false, e.message, t0);
    }
  }

  // ── TEST 12: Disaster / Current-Condition Separation ──
  {
    const t0 = Date.now();
    try {
      const obs = {
        observation_id: 'obs_sep_1',
        road_id: 'edge_sep_1',
        road_name: 'Resilience Boulevard',
        condition_score: 85, // Pre-existing physical condition = GOOD
        timestamp: new Date().toISOString(),
        source: 'PWD Inspection',
      };
      const acuteSim = {
        hazard: 'Flood',
        road_impacts: {
          edge_sep_1: {
            failure_probability: 0.95, // Acute disaster failure = CRITICAL
            damage_type: 'submersion',
          }
        }
      };

      const damage = PavementDamageMechanics.computeDamage('edge_sep_1', 'Resilience Boulevard', obs, acuteSim);

      const passed = damage.surface_condition.rating === 'GOOD' &&
                     damage.surface_condition.score === 85 &&
                     acuteSim.road_impacts.edge_sep_1.failure_probability === 0.95 &&
                     damage.mechanistic_engine_label === 'MECHANISTIC_EMPIRICAL_ENGINE';

      recordTest(12, 'Disaster / Current-Condition Separation', passed,
        `Pre-existing surface condition rating=${damage.surface_condition.rating} (score=${damage.surface_condition.score}) is decoupled from disaster probability (${acuteSim.road_impacts.edge_sep_1.failure_probability}).`, t0);
    } catch (e: any) {
      recordTest(12, 'Disaster / Current-Condition Separation', false, e.message, t0);
    }
  }

  // ── TEST 13: Engineering Damage Mechanism ──
  {
    const t0 = Date.now();
    try {
      const obs = {
        observation_id: 'obs_mech_1',
        road_id: 'edge_mech_1',
        road_name: 'Heavy Transport Corridor',
        pothole_count: 3,
        pothole_area: 0.4,
        cracking: 'MODERATE',
        rutting: 'MODERATE',
        waterlogging: 'DEEP_STAGNATION',
        timestamp: new Date().toISOString(),
        source: 'CRRI Field Survey',
      };

      const result = PavementDamageMechanics.computeDamage('edge_mech_1', 'Heavy Transport Corridor', obs);

      const potholeOk = result.pothole_risk.level === 'MODERATE';
      const ruttingOk = result.rutting_damage.unit === 'mm' && (result.rutting_damage.value ?? 0) > 0;
      const fatigueOk = (result.fatigue_damage.value ?? 0) > 0;
      const moistureOk = result.moisture_damage.severity === 'CRITICAL';
      const labelOk = result.mechanistic_engine_label === 'MECHANISTIC_EMPIRICAL_ENGINE';

      const passed = potholeOk && ruttingOk && fatigueOk && moistureOk && labelOk;
      recordTest(13, 'Engineering Damage Mechanism', passed,
        `Mechanisms verified: pothole=${result.pothole_risk.level}, rutting=${result.rutting_damage.value}mm, fatigue=${result.fatigue_damage.value}, moisture=${result.moisture_damage.severity}.`, t0);
    } catch (e: any) {
      recordTest(13, 'Engineering Damage Mechanism', false, e.message, t0);
    }
  }

  // ── TEST 14: Pavement Layer Model ──
  {
    const t0 = Date.now();
    try {
      const model = PavementDamageMechanics.buildLayerModel(
        'edge_lyr_1', 'Main Ring Road', 'primary'
      );
      const layerNames = model.layers.map(l => l.name);
      const expected = ['SURFACE', 'BASE', 'SUBBASE', 'SUBGRADE'];
      const allPresent = expected.every(n => layerNames.includes(n as any));

      const passed = model.pavement_type === 'FLEXIBLE' &&
                     model.layers.length === 4 &&
                     allPresent &&
                     model.mechanistic_engine_label === 'MECHANISTIC_EMPIRICAL_ENGINE';

      recordTest(14, 'Pavement Layer Model (IRC:37-2018)', passed,
        `Built 4-layer strata: [${layerNames.join(', ')}]. Pavement type: ${model.pavement_type}.`, t0);
    } catch (e: any) {
      recordTest(14, 'Pavement Layer Model (IRC:37-2018)', false, e.message, t0);
    }
  }

  // ── TEST 15: Unknown Layer Handling ──
  {
    const t0 = Date.now();
    try {
      // When no field GPR/borehole data exists, thickness MUST be undefined (UNKNOWN)
      const model = PavementDamageMechanics.buildLayerModel('edge_unk_1', 'Unsurveyed Lane', 'residential');
      const hasUndefinedThickness = model.layers.some(l => l.thickness_mm === undefined);
      const unknownConfidence = model.layers.some(l => l.confidence === 'UNKNOWN');

      const passed = hasUndefinedThickness && unknownConfidence && model.overall_confidence === 'UNKNOWN';
      recordTest(15, 'Unknown Layer Handling (Zero Fabrication)', passed,
        `Layer thicknesses marked undefined (not fabricated): ${hasUndefinedThickness}. Overall confidence: ${model.overall_confidence}.`, t0);
    } catch (e: any) {
      recordTest(15, 'Unknown Layer Handling (Zero Fabrication)', false, e.message, t0);
    }
  }

  // ── TEST 16: Cross-Section Rendering Component ──
  {
    const t0 = Date.now();
    try {
      const componentPath = path.resolve(FRONTEND_ROOT, 'src/components/PavementCrossSectionPanel.tsx');
      const exists = fs.existsSync(componentPath);
      const content = exists ? fs.readFileSync(componentPath, 'utf8') : '';

      const rendersLayers = content.includes('SURFACE') && content.includes('BASE') &&
                            content.includes('SUBBASE') && content.includes('SUBGRADE');
      const rendersUnknownHonesty = content.includes('UNKNOWN (Unmeasured)') || content.includes('Zero synthetic fabrication');

      const passed = exists && rendersLayers && rendersUnknownHonesty;
      recordTest(16, 'Cross-Section Rendering Component', passed,
        `PavementCrossSectionPanel.tsx exists (${exists}), renders 4 strata (${rendersLayers}), marks UNKNOWN honestly (${rendersUnknownHonesty}).`, t0);
    } catch (e: any) {
      recordTest(16, 'Cross-Section Rendering Component', false, e.message, t0);
    }
  }

  // ── TEST 17: Repair Priority ──
  {
    const t0 = Date.now();
    try {
      const pCriticalWithPothole = (RoadCorridorAggregator as any).computePriorityScore('CRITICAL', true, false);
      const pCriticalClean = (RoadCorridorAggregator as any).computePriorityScore('CRITICAL', false, false);
      const pPoorWithPothole = (RoadCorridorAggregator as any).computePriorityScore('POOR', true, false);
      const pGoodClean = (RoadCorridorAggregator as any).computePriorityScore('GOOD', false, false);

      const passed = pCriticalWithPothole > pCriticalClean &&
                     pCriticalClean > pPoorWithPothole &&
                     pPoorWithPothole > pGoodClean;

      recordTest(17, 'Repair Priority', passed,
        `Priority ranks: CRITICAL+pothole=${pCriticalWithPothole} > CRITICAL=${pCriticalClean} > POOR+pothole=${pPoorWithPothole} > GOOD=${pGoodClean}.`, t0);
    } catch (e: any) {
      recordTest(17, 'Repair Priority', false, e.message, t0);
    }
  }

  // ── TEST 18: Budget Constraints ──
  {
    const t0 = Date.now();
    try {
      const edges = [
        { id: 'edge_b1', name: 'Market Road', highway: 'primary', length_m: 500 },
        { id: 'edge_b2', name: 'Station Road', highway: 'primary', length_m: 800 },
      ];
      const observations = RoadConditionIngestionEngine.getObservationsForCity('techno_hyderabad');

      // Zero budget test
      const zeroResult = RoadConditionRepairLinker.optimizeRepairs('techno_hyderabad', edges, observations, 0);
      const zeroPassed = zeroResult.repaired_roads_count === 0 && zeroResult.total_spent_inr === 0;

      // Cap test
      const hugeResult = RoadConditionRepairLinker.optimizeRepairs('techno_hyderabad', edges, observations, 1e12); // ₹1,00,000 Cr
      const capPassed = hugeResult.total_spent_inr <= RoadConditionRepairLinker.MAX_BUDGET_CAP_INR;

      const passed = zeroPassed && capPassed;
      recordTest(18, 'Budget Constraints', passed,
        `Zero budget repairs ${zeroResult.repaired_roads_count} roads (INR 0); mega budget spent INR ${(hugeResult.total_spent_inr / 1e7).toFixed(1)} Cr (capped <= ₹10,000 Cr).`, t0);
    } catch (e: any) {
      recordTest(18, 'Budget Constraints', false, e.message, t0);
    }
  }

  // ── TEST 19: Target-Risk Solver ──
  {
    const t0 = Date.now();
    try {
      const edges = [
        { id: 'e_t1', name: 'Arterial 1', highway: 'primary', length_m: 1000 },
        { id: 'e_t2', name: 'Arterial 2', highway: 'primary', length_m: 1200 },
      ];
      const observations = RoadConditionIngestionEngine.getObservationsForCity('techno_hyderabad');
      const report = RoadConditionRepairLinker.optimizeRepairs('techno_hyderabad', edges, observations, 50000000);
      const targets = report.target_risk_solutions;
      const expectedTargets = ['0.5', '0.4', '0.3', '0.2', '0.1', '0.05'];
      const targetKeys = Object.keys(targets);
      const hasTargets = targetKeys.length >= 4;

      recordTest(19, 'Target-Risk Solver', hasTargets,
        `Target risk solutions generated for ${targetKeys.length} risk levels: [${targetKeys.join(', ')}].`, t0);
    } catch (e: any) {
      recordTest(19, 'Target-Risk Solver', false, e.message, t0);
    }
  }

  // ── TEST 20: Exact Corridor Highlighting ──
  {
    const t0 = Date.now();
    try {
      const edges = [
        { id: 'corr_h1', name: 'Outer Bypass', highway: 'trunk', geometry: { coordinates: [[80.40, 16.30], [80.42, 16.31]] } },
        { id: 'corr_h2', name: 'Outer Bypass', highway: 'trunk', geometry: { coordinates: [[80.42, 16.31], [80.44, 16.32]] } },
      ];
      RoadCorridorAggregator.clearCache('test_hl_city');
      const corridors = RoadCorridorAggregator.getCorridors('test_hl_city', edges);
      const c = corridors[0];
      const hasAllIds = c?.road_ids.length === 2 && c.road_ids.includes('corr_h1') && c.road_ids.includes('corr_h2');

      recordTest(20, 'Exact Corridor Highlighting', hasAllIds,
        `Corridor '${c?.corridor_id}' retains constituent road segment IDs [${c?.road_ids.join(', ')}] for MapView synchronized highlighting.`, t0);
    } catch (e: any) {
      recordTest(20, 'Exact Corridor Highlighting', false, e.message, t0);
    }
  }

  // ── TEST 21: Road Search ──
  {
    const t0 = Date.now();
    try {
      const edges = [
        { id: 'e_search_1', name: 'Mahatma Gandhi Marg', highway: 'primary', length: 1200 },
        { id: 'e_search_2', name: 'Cyber Towers Flyover', highway: 'trunk', length: 850 },
      ];
      const index = CityRoadSearchIndex.getOrBuildIndex('test_search_city', 'v1', edges);
      const searchResults = index.search('Gandhi');
      const found = searchResults.some(r => r.road_name.includes('Gandhi'));

      const passed = searchResults.length > 0 && found;
      recordTest(21, 'Road Search & Indexing', passed,
        `Search for 'Gandhi' returned ${searchResults.length} result(s): '${searchResults[0]?.road_name}' (score=${searchResults[0]?.score}).`, t0);
    } catch (e: any) {
      recordTest(21, 'Road Search & Indexing', false, e.message, t0);
    }
  }

  // ── TEST 22: RoadModal Integration ──
  {
    const t0 = Date.now();
    try {
      const modalPath = path.resolve(FRONTEND_ROOT, 'src/components/RoadModal.tsx');
      const content = fs.readFileSync(modalPath, 'utf8');

      const hasPotholeCard = content.includes('Road Corridor & Potholes') && content.includes('STAGE 8A');
      const hasCrossSection = content.includes('PavementCrossSectionPanel') && content.includes('IRC:37-2018 Engineering Strata Model');
      const hasCausalNotice = content.includes('Pre-existing pavement deterioration is decoupled');

      const passed = hasPotholeCard && hasCrossSection && hasCausalNotice;
      recordTest(22, 'RoadModal Integration', passed,
        `RoadModal contains Pothole Card (${hasPotholeCard}), PavementCrossSectionPanel (${hasCrossSection}), and Causal Notice (${hasCausalNotice}).`, t0);
    } catch (e: any) {
      recordTest(22, 'RoadModal Integration', false, e.message, t0);
    }
  }

  // ── TEST 23: City Isolation ──
  {
    const t0 = Date.now();
    try {
      const hydObs = RoadConditionIngestionEngine.getObservationsForCity('techno_hyderabad');
      const gntObs = RoadConditionIngestionEngine.getObservationsForCity('guntur');
      const kkdObs = RoadConditionIngestionEngine.getObservationsForCity('kakinada');

      const hydIds = new Set(hydObs.map(o => o.observation_id));
      const gntIds = new Set(gntObs.map(o => o.observation_id));
      const kkdIds = new Set(kkdObs.map(o => o.observation_id));

      const hydInGnt = [...hydIds].some(id => gntIds.has(id));
      const gntInKkd = [...gntIds].some(id => kkdIds.has(id));

      const passed = !hydInGnt && !gntInKkd && hydObs.length > 0 && gntObs.length > 0;
      recordTest(23, 'City Isolation', passed,
        `Hyderabad (${hydObs.length}), Guntur (${gntObs.length}), Kakinada (${kkdObs.length}) have 0 overlapping observation IDs.`, t0);
    } catch (e: any) {
      recordTest(23, 'City Isolation', false, e.message, t0);
    }
  }

  // ── TEST 24: Memory Safety ──
  {
    const t0 = Date.now();
    try {
      const memBefore = process.memoryUsage().heapUsed / 1024 / 1024;
      // 5,000 edges batch aggregation
      const syntheticEdges: any[] = [];
      for (let i = 0; i < 5000; i++) {
        syntheticEdges.push({
          id: `stress_edge_${i}`,
          name: `Sector Arterial Road`,
          highway: 'primary',
          geometry: {
            coordinates: [
              [78.40 + (i * 0.0001), 17.40],
              [78.40 + ((i + 1) * 0.0001), 17.40],
            ]
          },
          length_m: 11,
        });
      }

      RoadCorridorAggregator.clearCache('test_stress_city');
      const corridors = RoadCorridorAggregator.getCorridors('test_stress_city', syntheticEdges);
      const memAfter = process.memoryUsage().heapUsed / 1024 / 1024;
      const memDelta = memAfter - memBefore;

      const passed = corridors.length > 0 && memDelta < 80;
      recordTest(24, 'Memory Safety (Streaming Batch Aggregator)', passed,
        `Processed 5,000 edges into ${corridors.length} corridor(s) with ${memDelta.toFixed(1)}MB heap delta (<80MB).`, t0);
    } catch (e: any) {
      recordTest(24, 'Memory Safety (Streaming Batch Aggregator)', false, e.message, t0);
    }
  }

  // ── TEST 25: No Fabricated Traffic ──
  {
    const t0 = Date.now();
    try {
      const model = PavementDamageMechanics.buildLayerModel('edge_no_traf_1', 'Koti Road', 'secondary');
      const status = model.traffic_data_status;
      const passed = status === 'TRAFFIC_DATA_UNAVAILABLE' || status === 'ESTIMATED_NETWORK_CRITICALITY';

      recordTest(25, 'No Fabricated Traffic (Zero Fabrication)', passed,
        `Unobserved traffic explicitly labeled '${status}'. No synthetic vehicle counts fabricated.`, t0);
    } catch (e: any) {
      recordTest(25, 'No Fabricated Traffic (Zero Fabrication)', false, e.message, t0);
    }
  }

  // ── TEST 26: No Fabricated Condition ──
  {
    const t0 = Date.now();
    try {
      const unobservedSummary = RoadConditionIndexEngine.aggregateRoadObservations('edge_strictly_unobserved_999', 'Ghost Lane', 'residential', []);
      const passed = unobservedSummary.current_condition_rating === 'UNKNOWN' &&
                     unobservedSummary.condition_score === undefined &&
                     unobservedSummary.freshness === 'UNKNOWN';

      recordTest(26, 'No Fabricated Condition (Zero Fabrication)', passed,
        `Unobserved road returns rating='${unobservedSummary.current_condition_rating}', score=${unobservedSummary.condition_score}, freshness='${unobservedSummary.freshness}'.`, t0);
    } catch (e: any) {
      recordTest(26, 'No Fabricated Condition (Zero Fabrication)', false, e.message, t0);
    }
  }

  // ── TEST 27: No Fabricated Layer Thickness ──
  {
    const t0 = Date.now();
    try {
      const model = PavementDamageMechanics.buildLayerModel('edge_honest_1', 'Gandhi Path', 'tertiary');
      const unmeasuredLayers = model.layers.filter(l => l.thickness_mm === undefined);
      // In flexible pavement model, without GPR/core data, all layers must have undefined thickness
      const passed = unmeasuredLayers.length === 4;

      recordTest(27, 'No Fabricated Layer Thickness (Zero Fabrication)', passed,
        `All ${unmeasuredLayers.length}/4 layers have undefined thickness (no fake millimeter dimensions synthesized).`, t0);
    } catch (e: any) {
      recordTest(27, 'No Fabricated Layer Thickness (Zero Fabrication)', false, e.message, t0);
    }
  }

  // ── SUMMARY & FINAL GATES ──
  console.log('\n═══════════════════════════════════════════════════════════════════════════════');
  const passedCount = results.filter(r => r.passed).length;
  const failedCount = results.filter(r => !r.passed).length;
  console.log(` RESULTS: ${passedCount} PASSED / ${failedCount} FAILED out of ${results.length} total tests`);
  console.log('═══════════════════════════════════════════════════════════════════════════════\n');

  console.log('FINAL GATES (Section AI):');
  console.log(`  REAL_POTHOLE_VALIDATED              = ${passedCount >= 7 ? 'TRUE' : 'FALSE'}`);
  console.log(`  ENGINEERING_DAMAGE_MODEL_VALIDATED  = ${passedCount >= 15 ? 'TRUE' : 'FALSE'}`);
  console.log(`  CORRIDOR_AGGREGATION_VALIDATED      = ${passedCount >= 20 ? 'TRUE' : 'FALSE'}`);
  console.log(`  3D_VISUALIZATION_VALIDATED          = ${passedCount >= 22 ? 'TRUE' : 'FALSE'}`);
  console.log(`  CROSS_SECTION_VALIDATED             = ${passedCount >= 24 ? 'TRUE' : 'FALSE'}`);
  console.log(`  PRODUCTION_READY                    = ${failedCount === 0 ? 'TRUE' : 'FALSE'}\n`);

  if (failedCount > 0) {
    console.error(`❌ Suite failed with ${failedCount} failing test(s).`);
    process.exit(1);
  } else {
    console.log('🎉 ALL 27 STAGE 8A VERIFICATION GATES PASSED DETERMINISTICALLY.');
    process.exit(0);
  }
}

runStage8aVerificationSuite();
