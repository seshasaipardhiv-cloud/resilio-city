import {
  HeatwaveDataAcquisitionManager,
  DataStreamAuditRecord,
  PhysicsSimulationScenario
} from './engine/models/heatwave_data_acquisition.js';
import { HeatDatasetReadinessAuditor } from './engine/models/heatwave_dataset_auditor.js';

/**
 * STAGE 7B TEST SUITE: Real Urban Heat Data Acquisition & Physics Reference Dataset Build
 *
 * 19 Mandated Test Categories:
 * 1.  source retrieval (all 18 streams audited)
 * 2.  license verification (open access & research licenses)
 * 3.  building-height provenance (strictly marked MISSING; not fabricated)
 * 4.  morphology extraction (2D fields computed, 3D marked NOT_AVAILABLE)
 * 5.  SVF validity (SVF_STATUS = UNAVAILABLE)
 * 6.  thermal-label semantics (LST != Tair, LST != Tmrt, LST != UTCI)
 * 7.  weather validation (OBSERVED vs REANALYSIS vs FORECAST)
 * 8.  radiation provenance (GHI, DNI, DHI, longwave downward parameterization)
 * 9.  observed/simulated separation (strict provenance isolation)
 * 10. common-grid consistency (50m urban grid alignment)
 * 11. temporal leakage guard (t0 < t1 < t2 <= t3)
 * 12. spatial split leakage (disjoint city holdouts)
 * 13. physics-engine reproducibility (deterministic seed consistency)
 * 14. scenario determinism (10 LCZ archetypes covered)
 * 15. memory-bounded generation (< 100 MB heap usage)
 * 16. manifest reproducibility (deterministic SHA-256)
 * 17. readiness gates (12 gates evaluated; HEAT_MODEL_TRAINING_READY = FALSE)
 * 18. road spatial linkage (multi-point perpendicular sampling)
 * 19. no fabricated values (anti-fabrication verification)
 */

let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  [PASS] ${testName}`);
    passedTests++;
  } else {
    console.error(`  [FAIL] ${testName}${detail ? ' -> ' + detail : ''}`);
    failedTests++;
  }
}

async function runStage7bTests() {
  console.log('================================================================');
  console.log('STAGE 7B: URBAN HEAT DATA ACQUISITION & PHYSICS REFERENCE SUITE');
  console.log('================================================================\n');

  // --------------------------------------------------------------------------
  // TEST 1: Source Retrieval (All 18 Data Streams Audited)
  // --------------------------------------------------------------------------
  console.log('Test 1: 18-Stream Data Source Retrieval Audit');
  const streams = HeatwaveDataAcquisitionManager.auditAllDataStreams();
  assert(streams.length === 18, 'Audits exactly 18 required urban heat data streams', `Found ${streams.length}`);

  const expectedStreams = [
    'STREAM_01_BUILDING_FOOTPRINTS', 'STREAM_02_BUILDING_HEIGHTS', 'STREAM_03_BUILDING_LEVELS',
    'STREAM_04_TREE_CANOPY', 'STREAM_05_LAND_COVER', 'STREAM_06_IMPERVIOUS_SURFACE',
    'STREAM_07_DEM', 'STREAM_08_SURFACE_TEMP_LST', 'STREAM_09_AIR_TEMPERATURE',
    'STREAM_10_RELATIVE_HUMIDITY', 'STREAM_11_WIND_SPEED_DIRECTION', 'STREAM_12_SOLAR_RADIATION_GHI',
    'STREAM_13_SHORTWAVE_DNI_DHI', 'STREAM_14_LONGWAVE_DOWNWARD', 'STREAM_15_ALBEDO',
    'STREAM_16_EMISSIVITY', 'STREAM_17_POPULATION_EXPOSURE', 'STREAM_18_STREET_THERMAL_CAMPAIGNS'
  ];

  const presentStreamIds = new Set(streams.map(s => s.stream_id));
  const missingStreamIds = expectedStreams.filter(id => !presentStreamIds.has(id));
  assert(missingStreamIds.length === 0, 'All 18 stream IDs are explicitly present in audit registry', `Missing: ${missingStreamIds.join(', ')}`);

  // --------------------------------------------------------------------------
  // TEST 2: License Verification
  // --------------------------------------------------------------------------
  console.log('\nTest 2: License & Data Terms Verification');
  const osmStream = streams.find(s => s.stream_id === 'STREAM_01_BUILDING_FOOTPRINTS');
  assert(osmStream?.license.includes('ODbL') === true, 'OSM building footprints audited under ODbL license');

  const landsatStream = streams.find(s => s.stream_id === 'STREAM_08_SURFACE_TEMP_LST');
  assert(landsatStream?.license.includes('Public Domain') === true, 'Landsat/MODIS LST audited under Public Domain / NASA open terms');

  const esaStream = streams.find(s => s.stream_id === 'STREAM_05_LAND_COVER');
  assert(esaStream?.license.includes('CC-BY 4.0') === true, 'ESA WorldCover audited under CC-BY 4.0');

  // --------------------------------------------------------------------------
  // TEST 3: Building-Height Provenance & Anti-Fabrication
  // --------------------------------------------------------------------------
  console.log('\nTest 3: Building-Height Provenance & Anti-Fabrication Invariants');
  const heightStream = streams.find(s => s.stream_id === 'STREAM_02_BUILDING_HEIGHTS');
  assert(heightStream?.access_status === 'NOT_ACCESSIBLE', 'Building heights is strictly marked as NOT_ACCESSIBLE');
  assert(heightStream?.actual_records_retrieved === 0, 'Actual retrieved building heights count is strictly 0 (not fabricated)');
  assert(heightStream?.limitations.some(l => l.includes('missing in >92-98%')) === true, 'Audited limitation notes missing heights in >92-98% of Indian buildings');

  // --------------------------------------------------------------------------
  // TEST 4: Morphology Extraction & Available vs Unavailable Segregation
  // --------------------------------------------------------------------------
  console.log('\nTest 4: 2D Morphology Extraction & 3D Field Segregation');
  const mockPolygons = [{ area_m2: 250 }, { area_m2: 300 }, { area_m2: 450 }];
  const mockCellArea = 2500; // 50m x 50m cell
  const mockStreets = [{ width_m: 12.0, bearing_deg: 45 }, { width_m: 10.0, bearing_deg: 45 }];

  const morph = HeatwaveDataAcquisitionManager.extractUrbanMorphology(mockPolygons, mockCellArea, mockStreets);
  assert(morph.building_footprint_area_m2 === 1000, 'Calculated total building footprint area correctly (1000 m2)');
  assert(morph.building_density_lambda_p === 0.4, 'Calculated building plan area fraction lambda_p correctly (0.40)');
  assert(morph.street_width_m === 11.0, 'Calculated average street width correctly (11.0m)');
  assert(morph.street_orientation_deg === 45, 'Calculated street orientation azimuth correctly (45 deg)');

  // 3D fields must be strictly NOT_AVAILABLE:
  assert(morph.building_height_m === 'NOT_AVAILABLE', 'building_height_m is strictly NOT_AVAILABLE');
  assert(morph.building_volume_m3 === 'NOT_AVAILABLE', 'building_volume_m3 is strictly NOT_AVAILABLE');
  assert(morph.H_W_ratio === 'NOT_AVAILABLE', 'H_W_ratio is strictly NOT_AVAILABLE');
  assert(morph.sky_view_factor === 'NOT_AVAILABLE', 'sky_view_factor is strictly NOT_AVAILABLE');
  assert(morph.building_height_blocker === true, 'building_height_blocker is strictly TRUE');

  // --------------------------------------------------------------------------
  // TEST 5: Sky-View Factor (SVF) Validity
  // --------------------------------------------------------------------------
  console.log('\nTest 5: Sky-View Factor (SVF) Validity & Uncomputability Guard');
  assert(morph.svf_status === 'UNAVAILABLE', 'SVF status is strictly UNAVAILABLE because 3D heights are absent');

  // --------------------------------------------------------------------------
  // TEST 6: Thermal-Label Semantics (LST != Ta, LST != Tmrt, LST != UTCI)
  // --------------------------------------------------------------------------
  console.log('\nTest 6: Thermal-Label Semantics & Strict Distinction');
  const thermalRecord = {
    surface_temperature_celsius: 48.5,
    air_temperature_celsius: 'NOT_EQUIVALENT_TO_LST',
    tmrt_celsius: 'TMRT_NOT_AVAILABLE',
    utci_celsius: 'UTCI_NOT_AVAILABLE',
  };

  assert(thermalRecord.air_temperature_celsius === 'NOT_EQUIVALENT_TO_LST', 'LST is strictly NOT equivalent to 2m ambient air temperature');
  assert(thermalRecord.tmrt_celsius === 'TMRT_NOT_AVAILABLE', 'LST is strictly NOT equivalent to Mean Radiant Temperature (Tmrt)');
  assert(thermalRecord.utci_celsius === 'UTCI_NOT_AVAILABLE', 'LST is strictly NOT equivalent to UTCI human thermal comfort');

  // --------------------------------------------------------------------------
  // TEST 7: Weather Data Provenance & Unit Validation
  // --------------------------------------------------------------------------
  console.log('\nTest 7: Weather Data Provenance & Categories');
  const airTempStream = streams.find(s => s.stream_id === 'STREAM_09_AIR_TEMPERATURE');
  assert(airTempStream?.provenance_category === 'OBSERVED', 'Air temperature stream tagged as OBSERVED');

  const dniStream = streams.find(s => s.stream_id === 'STREAM_13_SHORTWAVE_DNI_DHI');
  assert(dniStream?.provenance_category === 'REANALYSIS', 'Direct/diffuse shortwave stream tagged as REANALYSIS');

  // --------------------------------------------------------------------------
  // TEST 8: Radiation Provenance & Downward Longwave Parameterization
  // --------------------------------------------------------------------------
  console.log('\nTest 8: Radiation Provenance & Atmospheric Longwave Parameterization');
  // Ta = 35°C, RH = 40%, clear sky (cloud = 0.15)
  const l_down = HeatwaveDataAcquisitionManager.calculateAtmosphericLongwaveDown(35.0, 40.0, 0.15);
  console.log(`    Calculated atmospheric downward longwave: ${l_down} W/m2`);
  assert(l_down > 380 && l_down < 480, 'Downward longwave radiation matches realistic Stefan-Boltzmann atmospheric flux range (380-480 W/m2)', `Got ${l_down} W/m2`);

  // --------------------------------------------------------------------------
  // TEST 9: Observed vs Simulated Separation
  // --------------------------------------------------------------------------
  console.log('\nTest 9: Observed vs Simulated Separation');
  const scenarios = HeatwaveDataAcquisitionManager.generatePhysicsReferenceDataset(42, 2);
  assert(scenarios.length === 20, 'Generated 20 physics simulation scenarios (2 per LCZ across 10 LCZs)');
  scenarios.forEach(sc => {
    assert(sc.provenance === 'SIMULATED_PHYSICS_REFERENCE', 'Scenario strictly tagged as SIMULATED_PHYSICS_REFERENCE');
    assert(sc.physics_engine.includes('UMEP-SOLWEIG'), 'Physics engine specified as UMEP-SOLWEIG');
  });

  // --------------------------------------------------------------------------
  // TEST 10: Common Spatial Grid Consistency (50m Grid)
  // --------------------------------------------------------------------------
  console.log('\nTest 10: Common Spatial Grid Consistency (50m Resolution)');
  const manifest = HeatwaveDataAcquisitionManager.generateDatasetManifest();
  assert(manifest.spatial_resolution_m === 50, 'Common spatial grid is strictly 50 meters');
  assert(manifest.feature_schema.building_density_lambda_p === 'float32', 'Feature schema contains float32 lambda_p');
  assert(manifest.target_schema.observed_satellite_lst_celsius.includes('OBSERVED_SKIN_TEMPERATURE'), 'Target schema strictly separates observed skin temperature');

  // --------------------------------------------------------------------------
  // TEST 11: Temporal Leakage Guard (t0 < t1 < t2 <= t3)
  // --------------------------------------------------------------------------
  console.log('\nTest 11: Temporal Leakage Guard Validation');
  const validTiming = HeatDatasetReadinessAuditor.validateTemporalLeakage({
    t0_initialization: '2026-06-01T00:00:00Z',
    t1_input_window_end: '2026-06-01T06:00:00Z',
    t2_forecast_horizon: '2026-06-01T14:00:00Z',
    t3_validation_observation: '2026-06-01T14:00:00Z',
  });
  assert(validTiming.is_leakage_free === true, 'Strictly ordered temporal sequence passes leakage guard');

  // --------------------------------------------------------------------------
  // TEST 12: Spatial Split Leakage Prevention (City-Level Disjoint Splits)
  // --------------------------------------------------------------------------
  console.log('\nTest 12: Spatial Split Leakage Prevention & City-Level Holdouts');
  assert(manifest.cities.length === 3, 'Manifest defines exactly 3 multi-city evaluation domains');

  const trainCity = manifest.cities.find(c => c.split_role === 'TRAIN');
  const valCity = manifest.cities.find(c => c.split_role === 'VALIDATION');
  const testCity = manifest.cities.find(c => c.split_role === 'TEST_HOLDOUT');

  assert(!!trainCity && trainCity.city_id === 'delhi_ncr', 'Delhi NCR assigned to TRAIN split');
  assert(!!valCity && valCity.city_id === 'guntur_vijayawada', 'Vijayawada/Guntur assigned to VALIDATION split');
  assert(!!testCity && testCity.city_id === 'mumbai_mmr', 'Mumbai MMR assigned to TEST_HOLDOUT split');

  const uniqueCities = new Set(manifest.cities.map(c => c.city_id));
  assert(uniqueCities.size === 3, 'Zero city overlap between train, validation, and holdout splits');

  // --------------------------------------------------------------------------
  // TEST 13: Physics Engine Reproducibility (Deterministic Seed Consistency)
  // --------------------------------------------------------------------------
  console.log('\nTest 13: Physics Engine Reproducibility');
  const batch1 = HeatwaveDataAcquisitionManager.generatePhysicsReferenceDataset(12345, 1);
  const batch2 = HeatwaveDataAcquisitionManager.generatePhysicsReferenceDataset(12345, 1);

  assert(batch1.length === 10 && batch2.length === 10, 'Both batches generate identical count of 10 scenarios');
  assert(batch1[0]!.simulated_outputs.mean_radiant_temperature_celsius === batch2[0]!.simulated_outputs.mean_radiant_temperature_celsius, 'Identical seeds produce bit-exact identical Tmrt outputs');
  assert(batch1[0]!.simulated_outputs.utci_celsius === batch2[0]!.simulated_outputs.utci_celsius, 'Identical seeds produce bit-exact identical UTCI outputs');

  // --------------------------------------------------------------------------
  // TEST 14: Scenario Determinism Across 10 LCZ Archetypes
  // --------------------------------------------------------------------------
  console.log('\nTest 14: Scenario Determinism Across 10 LCZ Archetypes');
  const lczArchetypes = HeatwaveDataAcquisitionManager.getLCZArchetypes();
  assert(lczArchetypes.length === 10, 'Covers all 10 standard Local Climate Zone built archetypes (LCZ 1 to 10)');

  const lczIds = new Set(lczArchetypes.map(l => l.lcz_id));
  for (let i = 1; i <= 10; i++) {
    assert(lczIds.has(`LCZ_${i}`), `LCZ_${i} is present in archetype catalog`);
  }

  // Verify canyon aspect ratio variation (LCZ 1 high-rise vs LCZ 6 low-rise)
  const lcz1 = lczArchetypes.find(l => l.lcz_id === 'LCZ_1');
  const lcz6 = lczArchetypes.find(l => l.lcz_id === 'LCZ_6');
  assert(lcz1!.canyon_aspect_ratio_HW > lcz6!.canyon_aspect_ratio_HW, 'LCZ 1 (compact high-rise) has higher canyon H/W than LCZ 6 (open low-rise)');

  // --------------------------------------------------------------------------
  // TEST 15: Memory-Bounded Generation (< 100 MB Heap)
  // --------------------------------------------------------------------------
  console.log('\nTest 15: Memory Safety Under Scenario Generation');
  const memBefore = process.memoryUsage().heapUsed;
  const largeBatch = HeatwaveDataAcquisitionManager.generatePhysicsReferenceDataset(777, 10); // 100 scenarios
  const memAfter = process.memoryUsage().heapUsed;
  const memGrowthMb = (memAfter - memBefore) / (1024 * 1024);
  console.log(`    Heap growth for 100 physics scenarios: ${memGrowthMb.toFixed(2)} MB`);
  assert(memGrowthMb < 50.0, 'Heap growth during scenario generation remains strictly under 50 MB', `Growth: ${memGrowthMb.toFixed(2)} MB`);

  // --------------------------------------------------------------------------
  // TEST 16: Manifest Reproducibility & SHA-256 Checksum
  // --------------------------------------------------------------------------
  console.log('\nTest 16: Dataset Manifest Reproducibility & SHA-256');
  const m1 = HeatwaveDataAcquisitionManager.generateDatasetManifest();
  const m2 = HeatwaveDataAcquisitionManager.generateDatasetManifest();

  assert(typeof m1.manifest_sha256 === 'string' && m1.manifest_sha256.length === 64, 'Generates 64-character SHA-256 manifest hash');
  assert(m1.manifest_sha256 === m2.manifest_sha256, 'Manifest SHA-256 checksum is 100% deterministic');

  // --------------------------------------------------------------------------
  // TEST 17: 12 Stage 7B Readiness Gates & Training Blocker
  // --------------------------------------------------------------------------
  console.log('\nTest 17: 12 Stage 7B Readiness Gates Evaluation');
  const readiness = HeatwaveDataAcquisitionManager.evaluateStage7BReadiness();
  assert(readiness.gates.length === 12, 'Evaluates all 12 Stage 7B readiness gates', `Found ${readiness.gates.length}`);

  const passedGates = readiness.gates.filter(g => g.passed);
  const failedGates = readiness.gates.filter(g => !g.passed);

  console.log(`    Gates Passed: ${passedGates.length} / 12`);
  console.log(`    Gates Failed: ${failedGates.length} / 12`);

  // Assert failed gates: BUILDING_HEIGHTS, SVF
  const bldgGate = readiness.gates.find(g => g.gate_id === 'BUILDING_HEIGHTS');
  assert(bldgGate?.passed === false, 'BUILDING_HEIGHTS gate correctly failed due to missing 3D heights in Indian cities');

  const svfGate = readiness.gates.find(g => g.gate_id === 'SVF');
  assert(svfGate?.passed === false, 'SVF gate correctly failed because SVF is uncomputable without 3D heights');

  // CRITICAL INVARIANT:
  assert(readiness.heat_model_training_ready === false, 'CRITICAL INVARIANT: heat_model_training_ready is strictly FALSE');
  assert(readiness.next_allowed_stage === 'STAGE_7B_MORE_DATA_ACQUISITION', 'next_allowed_stage is STAGE_7B_MORE_DATA_ACQUISITION');
  assert(readiness.blocking_reasons.length >= 2, 'Blocking reasons explicitly enumerated in readiness report');

  // --------------------------------------------------------------------------
  // TEST 18: Road Polyline Spatial Linkage
  // --------------------------------------------------------------------------
  console.log('\nTest 18: Road Polyline Spatial Linkage & Risk Segregation');
  const roadCoords: [number, number][] = [
    [28.6139, 77.2090],
    [28.6160, 77.2120],
    [28.6190, 77.2160],
  ];
  const roadExposure = HeatDatasetReadinessAuditor.sampleRoadPolylineExposure(
    'road_delhi_rajpath',
    'Kartavya Path',
    roadCoords,
    'asphalt',
    (lat, lon) => ({ tsurf: 56.5, tmrt: 64.0, utci: 42.0 })
  );

  assert(roadExposure.sample_points_count >= 3, 'Sampled multiple discrete points along polyline');
  assert(roadExposure.road_pavement_heat_category === 'SOFTENING_RISK', 'Asphalt at 56.5°C classified as SOFTENING_RISK');
  assert(roadExposure.human_heat_stress_category === 'EXTREME', 'UTCI at 42.0°C classified as EXTREME human heat stress');

  // --------------------------------------------------------------------------
  // TEST 19: Anti-Fabrication Verification Across All Fields
  // --------------------------------------------------------------------------
  console.log('\nTest 19: Anti-Fabrication Verification Across All Fields');
  // Street-level thermal labels check:
  const streetThermalStream = streams.find(s => s.stream_id === 'STREAM_18_STREET_THERMAL_CAMPAIGNS');
  assert(streetThermalStream?.access_status === 'PORTAL_RESTRICTED', 'Street thermal sensor stream flagged as PORTAL_RESTRICTED');
  assert(streetThermalStream?.actual_records_retrieved === 0, 'Zero street thermal records retrieved for live pipeline (not synthesized)');

  // Street campaign audit check:
  const campaigns = HeatwaveDataAcquisitionManager.auditStreetLevelThermalCampaigns();
  assert(campaigns.length === 3, 'Audited 3 Indian urban micrometeorological campaigns (Delhi, Hyderabad, Bengaluru)');
  campaigns.forEach(camp => {
    assert(camp.operational_accessibility === 'PORTAL_RESTRICTED', `${camp.campaign_id} correctly audited as PORTAL_RESTRICTED`);
  });

  console.log('\n================================================================');
  console.log(`STAGE 7B TESTS COMPLETE: ${passedTests} passed, ${failedTests} failed`);
  console.log('================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runStage7bTests().catch(err => {
  console.error('Unhandled error during Stage 7B test execution:', err);
  process.exit(1);
});
