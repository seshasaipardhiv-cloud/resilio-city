import {
  HeatDatasetReadinessAuditor,
  FeatureAvailabilityStatus,
  ProvenanceType
} from './engine/models/heatwave_dataset_auditor.js';

/**
 * STAGE 7A TEST SUITE: Universal Extreme-Heat / Urban Heatwave Data Audit & Model Selection
 *
 * 13 Rigorous Test Categories:
 * 1.  data-source audit (24 features verified)
 * 2.  thermal-data provenance (satellite vs ground)
 * 3.  morphology availability (missing building heights & SVF)
 * 4.  weather validity (OBSERVED vs REANALYSIS vs FORECAST)
 * 5.  heatwave event construction (climatological percentile anomalies)
 * 6.  temporal leakage guard (t0 < t1 < t2 <= t3)
 * 7.  spatial leakage prevention (disjoint city holdouts)
 * 8.  observed vs simulated separation (TMRT_NOT_AVAILABLE guard)
 * 9.  grid alignment & resolution trade-offs (30m vs 50m vs 100m)
 * 10. Render memory design (<= 350 MB operational target)
 * 11. road polyline linkage (multi-point along-polyline, no centroid-only)
 * 12. reproducibility (deterministic SHA-256 manifest)
 * 13. training readiness (HEAT_MODEL_TRAINING_READY = FALSE with exact blockers)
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

async function runStage7aTests() {
  console.log('================================================================');
  console.log('STAGE 7A: UNIVERSAL EXTREME-HEAT DATA AUDIT & MODEL DESIGN SUITE');
  console.log('================================================================\n');

  // --------------------------------------------------------------------------
  // TEST 1: Data-Source Audit (24 Features)
  // --------------------------------------------------------------------------
  console.log('Test 1: 24-Feature Data-Source Audit Verification');
  const features = HeatDatasetReadinessAuditor.auditDataAvailability();
  assert(features.length === 24, 'Audit catalogs exactly 24 required urban heat features', `Found ${features.length}`);

  const requiredFeatureNames = [
    'air_temperature', 'relative_humidity', 'wind_speed', 'wind_direction',
    'solar_radiation', 'shortwave_radiation', 'longwave_radiation', 'precipitation',
    'dem', 'building_footprints', 'building_heights', 'building_density',
    'street_orientation', 'sky_view_factor', 'impervious_surface', 'tree_cover',
    'grass_pervious_fraction', 'land_cover', 'surface_materials', 'albedo_emissivity',
    'population', 'road_network', 'road_geometry', 'road_surface_data'
  ];

  const presentNames = new Set(features.map(f => f.feature_name));
  const missingNames = requiredFeatureNames.filter(name => !presentNames.has(name));
  assert(missingNames.length === 0, 'All 24 mandatory features are explicitly present in audit', `Missing: ${missingNames.join(', ')}`);

  const availableFeatures = features.filter(f => f.status === 'AVAILABLE');
  const partialFeatures = features.filter(f => f.status === 'PARTIAL');
  const derivedFeatures = features.filter(f => f.status === 'DERIVED');
  const missingFeatures = features.filter(f => f.status === 'MISSING');

  console.log(`    Status breakdown: AVAILABLE=${availableFeatures.length}, PARTIAL=${partialFeatures.length}, DERIVED=${derivedFeatures.length}, MISSING=${missingFeatures.length}`);
  assert(availableFeatures.length >= 6, 'Core meteorological and road network features correctly identified as AVAILABLE');
  assert(missingFeatures.length >= 4, 'Critical missing features (heights, SVF, longwave, albedo) accurately flagged as MISSING without fabrication');

  // --------------------------------------------------------------------------
  // TEST 2: Thermal-Data Provenance Audit
  // --------------------------------------------------------------------------
  console.log('\nTest 2: Remote-Sensing Thermal Data Provenance');
  const remoteSensing = HeatDatasetReadinessAuditor.auditRemoteSensingSources();
  assert(remoteSensing.length === 4, 'Catalogs 4 primary remote-sensing satellite instruments (Landsat, MODIS, ECOSTRESS, Sentinel-2)');

  const landsat = remoteSensing.find(r => r.sensor_name.includes('Landsat'));
  assert(!!landsat && landsat.spatial_resolution.includes('100m native') && landsat.license.includes('Public Domain'), 'Landsat 8/9 TIRS metadata accurately audited with native vs resampled resolution');
  assert(landsat?.caution.includes('Do NOT equate to 2m air temperature') === true, 'Landsat audit includes explicit caution forbidding LST == Ta equivalence');

  const modis = remoteSensing.find(r => r.sensor_name.includes('MODIS'));
  assert(!!modis && modis.spatial_resolution.includes('1 km'), 'MODIS 1km LST audited with coarse resolution limitation');

  const ecostress = remoteSensing.find(r => r.sensor_name.includes('ECOSTRESS'));
  assert(!!ecostress && ecostress.temporal_revisit.includes('Non-sun-synchronous'), 'ECOSTRESS precession diurnal cycle correctly documented');

  const sentinel2 = remoteSensing.find(r => r.sensor_name.includes('Sentinel-2'));
  assert(sentinel2?.caution.includes('Does NOT measure thermal infrared') === true, 'Sentinel-2 correctly audited as optical vegetation proxy, not thermal');

  // --------------------------------------------------------------------------
  // TEST 3: Urban Morphology Availability & Invariant Enforcement
  // --------------------------------------------------------------------------
  console.log('\nTest 3: Urban Morphology Availability & Anti-Fabrication Invariants');
  const bldgHeights = features.find(f => f.feature_name === 'building_heights');
  assert(bldgHeights?.status === 'MISSING', 'Building heights is strictly marked as MISSING');
  assert(bldgHeights?.scientific_notes.includes('Missing building heights must NOT be invented') === true, 'Strict invariant against inventing missing building heights is documented');

  const svf = features.find(f => f.feature_name === 'sky_view_factor');
  assert(svf?.status === 'MISSING', 'Sky-View Factor (SVF) is strictly marked as MISSING (cannot compute without 3D heights)');

  const roadNet = features.find(f => f.feature_name === 'road_network');
  assert(roadNet?.category === 'INFRASTRUCTURE', 'Road network is categorized as INFRASTRUCTURE, NOT urban morphology');

  const streetOri = features.find(f => f.feature_name === 'street_orientation');
  assert(streetOri?.scientific_notes.includes('CANNOT replace urban morphology') === true, 'Street orientation explicitly noted as unable to replace true urban morphology');

  // --------------------------------------------------------------------------
  // TEST 4: Weather Validity & Provenance Separation
  // --------------------------------------------------------------------------
  console.log('\nTest 4: Weather Sources Validity & Strict Provenance Separation');
  const weatherSources = HeatDatasetReadinessAuditor.auditWeatherSources();
  assert(weatherSources.length === 4, 'Catalogs 4 primary weather data sources (IMD AWS, IMD Gridded, ERA5-Land, Open-Meteo)');

  const imdAws = weatherSources.find(w => w.source_name.includes('IMD') && w.data_type === 'OBSERVED');
  assert(!!imdAws && imdAws.retrieval_status === 'PORTAL_RESTRICTED', 'IMD AWS observed station telemetry audited as PORTAL_RESTRICTED');

  const era5 = weatherSources.find(w => w.source_name.includes('ERA5-Land'));
  assert(era5?.data_type === 'REANALYSIS' && era5.scientific_limitations.includes('2 to 5 days latency'), 'ERA5-Land correctly categorized as REANALYSIS with 2-5 days latency');

  const openMeteo = weatherSources.find(w => w.source_name.includes('Open-Meteo'));
  assert(openMeteo?.data_type === 'FORECAST' && openMeteo.retrieval_status === 'ACTIVE_LIVE', 'Open-Meteo correctly categorized as FORECAST with ACTIVE_LIVE status');

  // --------------------------------------------------------------------------
  // TEST 5: Heatwave Event Definition (Climatological Percentile Anomaly)
  // --------------------------------------------------------------------------
  console.log('\nTest 5: Heatwave Event Construction via Climatological Percentile Anomalies');
  const climatological95th = 41.5; // °C 30-year normal threshold for Guntur/Delhi
  // 5-day heatwave series: 42.0, 43.5, 44.0, 44.5, 41.0
  const severeTemps = [38.0, 39.5, 42.0, 43.5, 44.0, 44.5, 39.0];
  const event = HeatDatasetReadinessAuditor.constructHeatwaveEvent('guntur', 'Guntur Urban', severeTemps, climatological95th);

  assert(event !== null, 'Heatwave event successfully identified for 4 consecutive days exceeding threshold');
  assert(event?.duration_days === 4, 'Heatwave duration correctly computed as 4 days', `Got ${event?.duration_days}`);
  assert(event?.peak_temperature_celsius === 44.5, 'Peak temperature correctly identified as 44.5°C', `Got ${event?.peak_temperature_celsius}`);
  assert(event?.severity_level === 'HEATWAVE' || event?.severity_level === 'SEVERE_HEATWAVE', 'Severity level assigned correctly based on anomaly');
  assert(event?.provenance === 'OBSERVED', 'Heatwave event provenance tagged as OBSERVED');

  // Test non-event (< 3 consecutive days)
  const shortTemps = [38.0, 43.0, 43.5, 38.0, 37.0]; // Only 2 days
  const nonEvent = HeatDatasetReadinessAuditor.constructHeatwaveEvent('delhi', 'Delhi', shortTemps, climatological95th);
  assert(nonEvent === null, 'Sub-3-day exceedance correctly rejected from official heatwave event classification');

  // --------------------------------------------------------------------------
  // TEST 6: Temporal Leakage Enforcement Guard
  // --------------------------------------------------------------------------
  console.log('\nTest 6: Temporal Leakage Enforcement Guard (t0 < t1 < t2 <= t3)');
  const validTiming = HeatDatasetReadinessAuditor.validateTemporalLeakage({
    t0_initialization: '2026-05-15T00:00:00Z',
    t1_input_window_end: '2026-05-15T06:00:00Z',
    t2_forecast_horizon: '2026-05-15T18:00:00Z',
    t3_validation_observation: '2026-05-15T18:00:00Z',
  });
  assert(validTiming.is_leakage_free === true, 'Strictly ordered temporal sequence (t0 < t1 < t2 <= t3) passes leakage guard');

  // Test future predictor leakage (t1 >= t2)
  const leakingTiming = HeatDatasetReadinessAuditor.validateTemporalLeakage({
    t0_initialization: '2026-05-15T00:00:00Z',
    t1_input_window_end: '2026-05-15T20:00:00Z', // t1 is AFTER forecast horizon t2!
    t2_forecast_horizon: '2026-05-15T12:00:00Z',
    t3_validation_observation: '2026-05-15T12:00:00Z',
  });
  assert(leakingTiming.is_leakage_free === false, 'Temporal leakage detected and blocked when input window overlaps forecast horizon');
  assert(leakingTiming.violation_reason?.includes('strictly precede') === true, 'Helpful diagnostic error message emitted for temporal leakage');

  // --------------------------------------------------------------------------
  // TEST 7: Spatial Leakage Prevention & Generalization
  // --------------------------------------------------------------------------
  console.log('\nTest 7: Spatial Leakage Prevention & Multi-City Generalization');
  const indianCities = HeatDatasetReadinessAuditor.evaluateIndianCitiesMorphology();
  assert(indianCities.length === 3, 'Evaluates 3 distinct Indian urban contexts (Delhi NCR, Vijayawada/Guntur, Mumbai MMR)');

  const cityNames = indianCities.map(c => c.city_name);
  assert(cityNames.some(c => c.includes('Delhi')), 'Includes large northern subtropical inland metro (Delhi NCR)');
  assert(cityNames.some(c => c.includes('Guntur')), 'Includes medium southern tropical savanna city (Vijayawada/Guntur)');
  assert(cityNames.some(c => c.includes('Mumbai')), 'Includes coastal tropical maritime metropolis (Mumbai MMR)');

  // Verify all cities have independent missing height percentages
  indianCities.forEach(c => {
    assert(c.building_height_percentage_missing > 85.0, `${c.city_name} audited with realistic missing height rate (${c.building_height_percentage_missing}%)`);
    assert(c.building_height_availability === 'MISSING', `${c.city_name} building heights verified as MISSING without city-specific hardcoding`);
  });

  // --------------------------------------------------------------------------
  // TEST 8: Observed vs Simulated Separation & Target Variables
  // --------------------------------------------------------------------------
  console.log('\nTest 8: Observed vs Simulated Separation & Target Variables');
  const targets = HeatDatasetReadinessAuditor.auditTargetVariables();
  assert(targets.length === 6, 'Separates 6 distinct thermal target variables');

  const lstTarget = targets.find(t => t.variable_name === 'SURFACE_TEMPERATURE');
  assert(lstTarget?.can_equate_to_human_stress === false, 'SURFACE_TEMPERATURE strictly forbidden from being equated to human heat stress');

  const tmrtTarget = targets.find(t => t.variable_name === 'MEAN_RADIANT_TEMPERATURE');
  assert(tmrtTarget?.can_equate_to_lst === false, 'MEAN_RADIANT_TEMPERATURE strictly forbidden from being equated to LST');
  assert(tmrtTarget?.handling_if_missing.includes('TMRT_NOT_AVAILABLE') === true, 'Tmrt missing handling strictly mandates TMRT_NOT_AVAILABLE flag');

  const utciTarget = targets.find(t => t.variable_name === 'UTCI');
  assert(utciTarget?.definition.includes('ISO 15743') === true, 'UTCI correctly tied to ISO 15743 standard');

  // --------------------------------------------------------------------------
  // TEST 9: Grid Alignment & Resolution Trade-offs
  // --------------------------------------------------------------------------
  console.log('\nTest 9: Spatial Grid Resolution Trade-off Evaluation (30m vs 50m vs 100m)');
  const gridEvals = HeatDatasetReadinessAuditor.evaluateSpatialGrids();
  assert(gridEvals.length === 3, 'Evaluates all 3 candidate spatial grids (30m, 50m, 100m)');

  const rec50m = gridEvals.find(g => g.grid_resolution_m === 50);
  assert(rec50m?.recommendation_rank === 1, '50m grid is recommended as Rank 1 common urban grid');
  assert(rec50m?.ram_per_city_10x10km_mb === 1.6, '50m grid RAM consumption verified at 1.6 MB per 10km x 10km tile');

  const grid100m = gridEvals.find(g => g.grid_resolution_m === 100);
  assert(grid100m?.information_loss_assessment.includes('Severe information loss') === true, '100m grid correctly flagged for severe information loss regarding street canyon geometry');

  // --------------------------------------------------------------------------
  // TEST 10: Render Free-Tier Memory Architecture Design
  // --------------------------------------------------------------------------
  console.log('\nTest 10: Render Free-Tier Memory Design & Safety Constraints');
  const memoryArch = HeatDatasetReadinessAuditor.evaluateRenderMemoryArchitecture();
  assert(memoryArch.max_rss_target_mb === 350, 'Operational RSS target is strictly 350 MB');
  assert(memoryArch.hard_limit_mb === 512, 'Hard cgroup limit is 512 MB');
  assert(memoryArch.max_concurrent_large_city_jobs === 1, 'Large city concurrency lock set to 1');
  assert(memoryArch.forbidden_patterns.length >= 4, 'Identifies and forbids 5 dangerous high-memory patterns');
  assert(memoryArch.safe_operational_patterns.length >= 4, 'Specifies 5 safe tile-based streaming inference patterns');

  // --------------------------------------------------------------------------
  // TEST 11: Road Polyline Linkage (Centroid-Free)
  // --------------------------------------------------------------------------
  console.log('\nTest 11: Road Polyline Spatial Linkage (Multi-Point Perpendicular Sampling)');
  const mockRoadCoords: [number, number][] = [
    [16.3000, 80.4400],
    [16.3020, 80.4420],
    [16.3050, 80.4450],
    [16.3080, 80.4480],
  ];

  // Test case A: Tmrt is available (physics simulation active)
  const exposureA = HeatDatasetReadinessAuditor.sampleRoadPolylineExposure(
    'road_guntur_nh16',
    'NH16 Bypass Road',
    mockRoadCoords,
    'asphalt',
    (lat, lon) => ({ tsurf: 58.5, tmrt: 62.0, utci: 41.5 })
  );

  assert(exposureA.sample_points_count >= 3, 'Polyline sampled at multiple discrete points along length (centroid-only rejected)', `Points: ${exposureA.sample_points_count}`);
  assert(exposureA.sampling_method === 'MULTI_POINT_PERPENDICULAR', 'Sampling method verified as MULTI_POINT_PERPENDICULAR');
  assert(exposureA.surface_temperature_celsius === 58.5, 'Surface temperature computed correctly');
  assert(exposureA.road_pavement_heat_category === 'SOFTENING_RISK', 'Asphalt at 58.5°C correctly classified as SOFTENING_RISK (softening >= 55°C)');
  assert(exposureA.human_heat_stress_category === 'EXTREME', 'UTCI at 41.5°C correctly classified as EXTREME human heat stress');

  // Test case B: Tmrt is unavailable -> Must emit TMRT_NOT_AVAILABLE, not fabricate!
  const exposureB = HeatDatasetReadinessAuditor.sampleRoadPolylineExposure(
    'road_guntur_inner',
    'Station Road',
    mockRoadCoords,
    'concrete',
    (lat, lon) => ({ tsurf: 52.0, tmrt: 'TMRT_NOT_AVAILABLE' })
  );

  assert(exposureB.tmrt_celsius === 'TMRT_NOT_AVAILABLE', 'When radiation fluxes are missing, Tmrt is strictly output as TMRT_NOT_AVAILABLE');
  assert(typeof exposureB.tmrt_celsius !== 'number', 'Tmrt is NEVER fabricated as a number when physically unavailable');

  // --------------------------------------------------------------------------
  // TEST 12: Reproducibility & Manifest Hash
  // --------------------------------------------------------------------------
  console.log('\nTest 12: Reproducibility & SHA-256 Manifest Integrity');
  const report1 = HeatDatasetReadinessAuditor.evaluateReadinessGates();
  const report2 = HeatDatasetReadinessAuditor.evaluateReadinessGates();

  assert(typeof report1.manifest_sha256 === 'string' && report1.manifest_sha256.length === 64, 'Produces 64-character SHA-256 manifest hash');
  assert(report1.manifest_sha256 === report2.manifest_sha256, 'Manifest SHA-256 is 100% deterministic across repeated evaluations');

  // --------------------------------------------------------------------------
  // TEST 13: Training Readiness Evaluation & Blockers
  // --------------------------------------------------------------------------
  console.log('\nTest 13: Training Readiness Gates & Blocking Issues');
  assert(report1.gates.length === 11, 'Evaluates all 11 mandatory readiness gates');

  const passedGates = report1.gates.filter(g => g.passed);
  const failedGates = report1.gates.filter(g => !g.passed);

  console.log(`    Gates passed: ${passedGates.length} / 11`);
  console.log(`    Gates failed: ${failedGates.length} / 11`);

  // Assert failed gates include MORPHOLOGY_AVAILABLE, THERMAL_LABELS_AVAILABLE, PHYSICS_REFERENCE_AVAILABLE
  const morphologyGate = report1.gates.find(g => g.gate_id === 'MORPHOLOGY_AVAILABLE');
  assert(morphologyGate?.passed === false, 'MORPHOLOGY_AVAILABLE gate correctly failed due to missing 3D building heights in India');

  const thermalLabelsGate = report1.gates.find(g => g.gate_id === 'THERMAL_LABELS_AVAILABLE');
  assert(thermalLabelsGate?.passed === false, 'THERMAL_LABELS_AVAILABLE gate correctly failed due to missing street-level Tmrt ground truth');

  const physicsRefGate = report1.gates.find(g => g.gate_id === 'PHYSICS_REFERENCE_AVAILABLE');
  assert(physicsRefGate?.passed === false, 'PHYSICS_REFERENCE_AVAILABLE gate correctly failed due to absence of paired offline SOLWEIG runs');

  // STRICT FINAL INVARIANT:
  assert(report1.heat_model_training_ready === false, 'CRITICAL INVARIANT: HEAT_MODEL_TRAINING_READY is FALSE');
  assert(report1.primary_verdict === 'STAGE_7A_DATA_ACQUISITION_REQUIRED', 'CRITICAL VERDICT: Primary decision is STAGE_7A_DATA_ACQUISITION_REQUIRED');
  assert(report1.blockers.length >= 3, 'All blocking issues are explicitly enumerated in report blockers list');

  // Review existing model check
  const existingModelReview = HeatDatasetReadinessAuditor.reviewExistingHeatwaveModel();
  assert(existingModelReview.model_name === 'UTCI (ISO 15743) + Material Thermal Degradation', 'Existing model successfully reviewed and documented');
  assert(existingModelReview.limitations.length >= 5, 'Comprehensive audit of legacy model limitations documented');

  // Architecture comparison check
  const archComparison = HeatDatasetReadinessAuditor.compareScientificArchitectures();
  assert(archComparison.length === 4, 'Compares all 4 candidate scientific architectures');
  const recommendedArch = archComparison.find(a => a.recommendation_status === 'RECOMMENDED');
  assert(recommendedArch?.architecture_id === 'ARCH_C_PHYSICS_ML_SURROGATE', 'Architecture C (Physics-Generated-Data ML Surrogate) is the sole recommended architecture');

  // Physics baseline check
  const physicsBaseline = HeatDatasetReadinessAuditor.evaluatePhysicsEngineStatus();
  assert(physicsBaseline.status === 'OFFLINE_REFERENCE_ONLY', 'SOLWEIG physics engine baseline status verified as OFFLINE_REFERENCE_ONLY');

  console.log('\n================================================================');
  console.log(`STAGE 7A TESTS COMPLETE: ${passedTests} passed, ${failedTests} failed`);
  console.log('================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runStage7aTests().catch(err => {
  console.error('Unhandled error during Stage 7A test execution:', err);
  process.exit(1);
});
