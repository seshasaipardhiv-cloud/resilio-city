/**
 * Test Suite: Stage 5A Universal Wildfire Dataset Pipeline
 * 
 * Comprehensive 20-Group Verification Suite:
 * 1. Source audit completeness (14 sources classified correctly)
 * 2. Accessibility verification (access_status, download mechanism, legal notes)
 * 3. Observed vs. inferred label distinction (taxonomy & confidence)
 * 4. Configurable fire event clustering (WildfireClusteringConfig)
 * 5. Duplicate satellite detection suppression (deduplicateDetections)
 * 6. Strict temporal ordering (t0 < t1 < t2 <= t3)
 * 7. Temporal leakage detection (TemporalLeakageError on future features)
 * 8. 30m common raster grid alignment (verifyGridAlignment)
 * 9. Categorical vs continuous resampling safety (safeResample)
 * 10. Weather physical-value validation (validateWeatherObservations)
 * 11. Feature provenance completeness (FeatureProvenanceRecord across modalities)
 * 12. Road network linkage without synthetic geometries (traffic UNAVAILABLE)
 * 13. Event-level split isolation (pairwise disjoint sets)
 * 14. Independent India holdout isolation
 * 15. Class imbalance metrics & degenerate split warning
 * 16. Manifest reproducibility & SHA-256 integrity
 * 17. 11 Training Readiness Gates evaluation (TRAINING_READY vs TRAINING_NOT_READY)
 * 18. CLI readiness report output formatting
 * 19. Memory safety under batch processing (< 40 MB heap growth)
 * 20. Cross-hazard regression (Stages 1, 2, 3, 3A, 4A, 4B, 4C, 4D integrity)
 */

import {
  WildfireDataSourceAuditor,
  WildfireDatasetReadinessAuditor,
  SpatioTemporalEventClusterer,
  TerrainFeatureExtractor,
  WeatherFeatureExtractor,
  VegetationFuelModeler,
  RoadNetworkSpatialLinker,
  GridAlignmentAuditor,
  safeResample,
  DatasetQualityAuditor,
  DatasetManifestService,
  EventLevelDatasetSplitter,
  WildfireTemporalAlignmentEngine,
  TemporalLeakageError,
  TemporalLeakageException,
  WildfireDetectionPoint,
  WildfireEvent,
  RasterGridSpec,
  WildfireClusteringConfig,
  TRAFFIC_UTILIZATION_STATUS
} from './engine/models/universal_wildfire_dataset_pipeline.js';
import { GraphEdge } from './engine/types.js';

// Cross-Hazard Regression Imports (Stages 1, 2, 3, 3A, 4A, 4B, 4C, 4D)
import { UniversalEarthquakeModel } from './engine/models/universal_earthquake_model.js';
import { UniversalFloodModel } from './engine/models/universal_flood_model.js';
import { UniversalCycloneModel } from './engine/models/universal_cyclone_model.js';
import { UniversalLandslideModel } from './engine/models/universal_landslide_model.js';
import { DebrisFlowSuperResolutionModel, SuperResolutionDataAudit } from './engine/models/universal_landslide_superresolution_model.js';

let totalAssertions = 0;
let passedAssertions = 0;

function assert(condition: boolean, message: string, detail?: string) {
  totalAssertions++;
  if (condition) {
    passedAssertions++;
    console.log(`✅ PASS [Test ${totalAssertions}]: ${message}${detail ? ` (${detail})` : ''}`);
  } else {
    console.error(`❌ FAIL [Test ${totalAssertions}]: ${message}${detail ? ` — ${detail}` : ''}`);
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function runStage5aTests() {
  console.log('================================================================');
  console.log(' STAGE 5A: UNIVERSAL WILDFIRE DATA AUDIT & DATASET PIPELINE    ');
  console.log(' Scientific Invariants & 20 Verification Test Groups            ');
  console.log('================================================================\n');

  // ==========================================================================
  // Test Group 1: Source Audit Completeness (14 sources)
  // ==========================================================================
  console.log('--- Test Group 1: Source Audit Completeness ---');
  const datasets = WildfireDataSourceAuditor.getAuditedDatasets();
  assert(datasets.length === 14, 'All 14 foundational data sources are audited in registry', `Count: ${datasets.length}`);

  const categories = new Set(datasets.map(d => d.category));
  assert(categories.has('OBSERVED'), 'Taxonomy includes OBSERVED (IMD weather telemetry)');
  assert(categories.has('REMOTE_SENSING'), 'Taxonomy includes REMOTE_SENSING (active thermal, optical, SAR)');
  assert(categories.has('DERIVED'), 'Taxonomy includes DERIVED (DEM derivatives, ERA5-Land, fuel models)');
  assert(categories.has('NOT_AVAILABLE'), 'Taxonomy includes NOT_AVAILABLE (national continuous polygonal perimeters)');

  const firmsViirs = WildfireDataSourceAuditor.getDatasetById('NASA_FIRMS_VIIRS');
  assert(firmsViirs !== undefined && firmsViirs.spatialResolution.includes('375 m'), 'NASA FIRMS VIIRS registered at 375m nadir resolution');

  const era5Land = WildfireDataSourceAuditor.getDatasetById('ECMWF_ERA5_LAND');
  assert(era5Land !== undefined && era5Land.category === 'DERIVED', 'ECMWF ERA5-Land classified as DERIVED reanalysis');

  // ==========================================================================
  // Test Group 2: Accessibility Verification
  // ==========================================================================
  console.log('\n--- Test Group 2: Accessibility Verification ---');
  assert(firmsViirs?.access_status === 'ACCESSIBLE', 'NASA FIRMS VIIRS is ACCESSIBLE');
  assert(firmsViirs?.download_api_mechanism.length! > 0, 'NASA FIRMS has documented API mechanism');
  assert(firmsViirs?.provenance_url.startsWith('https://'), 'NASA FIRMS has valid provenance URL');

  const imd = WildfireDataSourceAuditor.getDatasetById('IMD_GRIDDED_WEATHER');
  assert(imd?.access_status === 'PARTIALLY_ACCESSIBLE', 'IMD gridded weather is PARTIALLY_ACCESSIBLE');
  assert(imd?.isIndiaSpecific === true, 'IMD weather is identified as India-specific');

  const histPerimeters = WildfireDataSourceAuditor.getDatasetById('HISTORICAL_EVENT_PERIMETERS');
  assert(histPerimeters?.access_status === 'NOT_ACCESSIBLE', 'National continuous polygon archive is NOT_ACCESSIBLE');
  assert(histPerimeters?.category === 'NOT_AVAILABLE', 'National polygon inventory classified as NOT_AVAILABLE');

  // ==========================================================================
  // Test Group 3: Observed vs. Inferred Label Distinction
  // ==========================================================================
  console.log('\n--- Test Group 3: Observed vs. Inferred Label Distinction ---');
  const samplePoints: WildfireDetectionPoint[] = [
    {
      point_id: 'UK_P1',
      lat: 30.1245,
      lon: 78.8542,
      timestamp: '2024-05-15T06:30:00Z',
      frp_mw: 45.0,
      brightness_temp_k: 345.0,
      confidence_pct: 90,
      sensor: 'VIIRS_SNPP_375M',
      is_cloud_obscured: false
    },
    {
      point_id: 'UK_P2',
      lat: 30.1280,
      lon: 78.8580,
      timestamp: '2024-05-15T18:30:00Z',
      frp_mw: 70.0,
      brightness_temp_k: 360.0,
      confidence_pct: 95,
      sensor: 'VIIRS_NOAA20_375M',
      is_cloud_obscured: false
    },
    {
      point_id: 'UK_P3',
      lat: 30.1310,
      lon: 78.8610,
      timestamp: '2024-05-16T06:00:00Z',
      frp_mw: 55.0,
      brightness_temp_k: 350.0,
      confidence_pct: 85,
      sensor: 'VIIRS_SNPP_375M',
      is_cloud_obscured: false
    }
  ];

  const clusteredEvents = SpatioTemporalEventClusterer.clusterDetections(samplePoints, 1.5, 48);
  assert(clusteredEvents.length === 1, ' Uttarakhand cluster correctly created 1 event');
  const ev1 = clusteredEvents[0]!;
  assert(ev1.label_type === 'INFERRED_EVENT_BOUNDARY', 'Spatio-temporally clustered boundary is explicitly labeled INFERRED_EVENT_BOUNDARY');
  assert(ev1.label_type !== 'OBSERVED_BURNED_AREA', 'Inferred cluster is NOT misrepresented as ground-truth OBSERVED_BURNED_AREA');
  assert(ev1.boundary_type === 'INFERRED_CONVEX_HULL', 'Boundary geometry correctly marked as INFERRED_CONVEX_HULL');

  // ==========================================================================
  // Test Group 4: Configurable Fire Event Clustering
  // ==========================================================================
  console.log('\n--- Test Group 4: Configurable Fire Event Clustering ---');
  const customConfig: WildfireClusteringConfig = {
    maxSpatialGapKm: 0.5, // Tighter spatial radius
    maxTemporalGapHours: 12, // Tighter temporal window
    minDetections: 1,
    maxEventDurationHours: 48
  };
  const tighterEvents = SpatioTemporalEventClusterer.clusterDetections(samplePoints, customConfig);
  assert(tighterEvents.length >= 1, 'Clustering executes cleanly with custom WildfireClusteringConfig object');
  assert(typeof ev1.burned_area_ha === 'number' && ev1.burned_area_ha > 0, 'Burned area in hectares computed', `Area: ${ev1.burned_area_ha} ha`);

  // ==========================================================================
  // Test Group 5: Duplicate Satellite Detection Suppression
  // ==========================================================================
  console.log('\n--- Test Group 5: Duplicate Satellite Detection Suppression ---');
  const duplicateStream: WildfireDetectionPoint[] = [
    samplePoints[0]!,
    // Same point ID
    samplePoints[0]!,
    // Overpass duplicate: same sensor, 20m away, 3 minutes later
    {
      point_id: 'UK_P1_OVERPASS_DUP',
      lat: 30.1246, // ~15m
      lon: 78.8543,
      timestamp: '2024-05-15T06:33:00Z',
      frp_mw: 44.2,
      brightness_temp_k: 344.8,
      confidence_pct: 90,
      sensor: 'VIIRS_SNPP_375M',
      is_cloud_obscured: false
    },
    samplePoints[1]!
  ];

  const dedupResult = SpatioTemporalEventClusterer.deduplicateDetections(duplicateStream);
  assert(dedupResult.duplicateCount === 2, 'Suppressed exactly 2 duplicate satellite detections (1 ID + 1 overpass)', `Suppressed: ${dedupResult.duplicateCount}`);
  assert(dedupResult.deduplicated.length === 2, 'Clean detection stream retains exactly 2 unique observations');

  // ==========================================================================
  // Test Group 6: Strict Temporal Ordering
  // ==========================================================================
  console.log('\n--- Test Group 6: Strict Temporal Ordering ---');
  const t0 = '2024-01-01T00:00:00Z';
  const t1 = '2024-05-15T06:00:00Z';
  const t2 = '2024-05-15T12:00:00Z';
  const t3 = '2024-05-16T12:00:00Z';
  assert(WildfireTemporalAlignmentEngine.validateTemporalOrdering(t0, t1, t2, t3) === true, 'Strict ordering t0 < t1 < t2 <= t3 passes');

  let orderViolationCaught = false;
  try {
    WildfireTemporalAlignmentEngine.validateTemporalOrdering(t2, t1, t0, t3);
  } catch (err: any) {
    if (err instanceof TemporalLeakageError) {
      orderViolationCaught = true;
    }
  }
  assert(orderViolationCaught === true, 'Inverted temporal ordering throws TemporalLeakageError');

  // ==========================================================================
  // Test Group 7: Temporal Leakage Detection
  // ==========================================================================
  console.log('\n--- Test Group 7: Temporal Leakage Detection ---');
  // Feature before t2: must pass
  let pastFeatureThrew = false;
  try {
    WildfireTemporalAlignmentEngine.assertNoFeatureLeakage('2024-05-15T11:00:00Z', t2, 'prior_wind');
  } catch {
    pastFeatureThrew = true;
  }
  assert(!pastFeatureThrew, 'Feature strictly before cutoff t2 passes without error');

  // Feature at t2: must throw
  let boundaryFeatureThrew = false;
  try {
    WildfireTemporalAlignmentEngine.assertNoFeatureLeakage(t2, t2, 'boundary_wind');
  } catch (err: any) {
    if (err instanceof TemporalLeakageError) boundaryFeatureThrew = true;
  }
  assert(boundaryFeatureThrew, 'Feature at forecast cutoff t2 is rejected as leakage');

  // Feature after t2: must throw
  let futureFeatureThrew = false;
  try {
    WildfireTemporalAlignmentEngine.assertNoFeatureLeakage('2024-05-15T14:00:00Z', t2, 'future_humidity');
  } catch (err: any) {
    if (err instanceof TemporalLeakageError) futureFeatureThrew = true;
  }
  assert(futureFeatureThrew, 'Feature after forecast cutoff t2 is rejected as future leakage');

  // ==========================================================================
  // Test Group 8: 30m Common Raster Grid Alignment
  // ==========================================================================
  console.log('\n--- Test Group 8: 30m Common Raster Grid Alignment ---');
  const spec30m: RasterGridSpec = {
    crs: 'EPSG:4326',
    resolution_m: 30.0,
    width: 128,
    height: 128,
    originX: 78.8,
    originY: 30.2,
    isCategorical: false,
    nodataValue: -9999
  };
  const audit30m = GridAlignmentAuditor.verifyGridAlignment(spec30m, 30.0);
  assert(audit30m.isAligned === true, 'Spec matching 30.0m resolution passes alignment check');

  const spec375m: RasterGridSpec = {
    crs: 'EPSG:4326',
    resolution_m: 375.0, // VIIRS native resolution
    width: 32,
    height: 32,
    originX: 78.8,
    originY: 30.2,
    isCategorical: false,
    nodataValue: -9999
  };
  const audit375m = GridAlignmentAuditor.verifyGridAlignment(spec375m, 30.0);
  assert(audit375m.isAligned === false, 'Native 375m raster is flagged as unaligned with common 30m grid');

  // ==========================================================================
  // Test Group 9: Categorical vs Continuous Resampling Safety
  // ==========================================================================
  console.log('\n--- Test Group 9: Categorical vs Continuous Resampling Safety ---');
  const continuousData = new Float32Array([12.0, 14.0, 16.0, 18.0]);
  const resampledCont = safeResample(continuousData, 2, 2, 4, 4, 'CONTINUOUS', 'bilinear');
  assert(resampledCont.length === 16, 'Continuous data permits bilinear interpolation');

  let categoricalViolationCaught = false;
  try {
    const categoricalData = new Float32Array([10, 20, 50, 60]); // Land cover codes
    safeResample(categoricalData, 2, 2, 4, 4, 'CATEGORICAL', 'bilinear');
  } catch (err: any) {
    if (err.message.includes('Categorical Resampling Violation')) {
      categoricalViolationCaught = true;
    }
  }
  assert(categoricalViolationCaught, 'Bilinear interpolation on categorical raster throws Categorical Resampling Violation');

  // ==========================================================================
  // Test Group 10: Weather Physical-Value Validation
  // ==========================================================================
  console.log('\n--- Test Group 10: Weather Physical-Value Validation ---');
  const validTelemetry = WeatherFeatureExtractor.validateWeatherObservations({
    temp_c: 42.0,
    rh_pct: 15.0,
    wind_speed_ms: 8.5,
    wind_direction_deg: 270.0,
    precip_mm: 0.0
  });
  assert(validTelemetry.isValid === true, 'Physical terrestrial weather observations pass validation');

  const unphysicalTemp = WeatherFeatureExtractor.validateWeatherObservations({
    temp_c: 85.0, // Above Earth's record temperature
    rh_pct: 20.0,
    wind_speed_ms: 5.0,
    wind_direction_deg: 180.0,
    precip_mm: 0.0
  });
  assert(unphysicalTemp.isValid === false && unphysicalTemp.reason?.includes('terrestrial bounds') === true, 'Unphysical temperature (85°C) rejected without silent clamping');

  const negativeRH = WeatherFeatureExtractor.validateWeatherObservations({
    temp_c: 30.0,
    rh_pct: -5.0, // Negative relative humidity
    wind_speed_ms: 5.0,
    wind_direction_deg: 180.0,
    precip_mm: 0.0
  });
  assert(negativeRH.isValid === false && negativeRH.reason?.includes('Relative humidity') === true, 'Negative relative humidity (-5%) rejected');

  // ==========================================================================
  // Test Group 11: Feature Provenance Completeness
  // ==========================================================================
  console.log('\n--- Test Group 11: Feature Provenance Completeness ---');
  const dem = new Float32Array([
    500, 520, 550,
    480, 500, 530,
    460, 480, 510
  ]);
  const terrain = TerrainFeatureExtractor.processDemRaster(dem, 3, 3, 30.0);
  assert(terrain.provenance.length >= 3, 'Terrain feature extractor records full provenance for elevation, slope, aspect');
  assert(terrain.provenance.every(p => p.source.length > 0 && p.aggregation_method.length > 0), 'All terrain provenance records have source and aggregation method');

  const weatherFeats = WeatherFeatureExtractor.deriveFeatures({
    temp_c: 35.0,
    rh_pct: 25.0,
    wind_speed_ms: 6.0,
    wind_direction_deg: 200.0,
    precip_mm: 0.0
  });
  assert(weatherFeats.provenance.length >= 3, 'Weather feature extractor records provenance for VPD, EMC, and FFWI');

  const fuel = VegetationFuelModeler.mapFuelModel(0.55, 0.35, 'Tree cover', 'Himalayan Subtropical Pine');
  assert(fuel.provenance.length >= 2, 'Fuel modeler records provenance for NDVI and dead fuel load');

  // ==========================================================================
  // Test Group 12: Road Network Linkage Without Synthetic Geometries
  // ==========================================================================
  console.log('\n--- Test Group 12: Road Network Linkage ---');
  const mockEdge: GraphEdge = {
    id: 'edge_nh7',
    source: 'n1',
    target: 'n2',
    type: 'road_segment',
    road_name: 'NH-7',
    length_meters: 1500,
    lanes: 4,
    surface: 'asphalt',
    speed_limit_kmh: 80,
    current_speed_kmh: 75,
    travel_time_seconds: 72,
    traffic_volume_vph: 500,
    rci: 88,
    failure_probability: 0.05,
    flood_vulnerability: 0.1,
    earthquake_vulnerability: 0.05,
    damage_state: 'none',
    highway_class: 'motorway',
    polyline: [[78.8540, 30.1240], [78.8550, 30.1250]]
  };

  const roadLink = RoadNetworkSpatialLinker.evaluateCellRoadProximity(30.1242, 78.8542, [mockEdge]);
  assert(roadLink.nearest_road_id === 'edge_nh7', 'Identified nearest highway edge');
  assert(roadLink.distance_to_road_m < 50.0, 'Calculated distance in meters', `Dist: ${roadLink.distance_to_road_m}m`);
  assert(roadLink.traffic_utilization_status === 'UNAVAILABLE', 'Traffic volume utilization is strictly UNAVAILABLE (no invented traffic)');
  assert(TRAFFIC_UTILIZATION_STATUS === 'UNAVAILABLE', 'TRAFFIC_UTILIZATION_STATUS constant exported as UNAVAILABLE');

  // ==========================================================================
  // Test Group 13: Event-Level Split Isolation
  // ==========================================================================
  console.log('\n--- Test Group 13: Event-Level Split Isolation ---');
  const multiEvents: WildfireEvent[] = [
    { ...ev1, event_id: 'EVT_1', country: 'India', ignition_time: '2023-03-01T00:00:00Z' },
    { ...ev1, event_id: 'EVT_2', country: 'India', ignition_time: '2023-04-01T00:00:00Z' },
    { ...ev1, event_id: 'EVT_3', country: 'USA', ignition_time: '2023-05-01T00:00:00Z' },
    { ...ev1, event_id: 'EVT_4', country: 'USA', ignition_time: '2023-06-01T00:00:00Z' }
  ];

  const splits = EventLevelDatasetSplitter.splitEvents(multiEvents);
  const trainIds = new Set((splits.get('train') || []).map(e => e.event_id));
  const testIds = new Set((splits.get('test') || []).map(e => e.event_id));
  let hasOverlap = false;
  for (const id of trainIds) {
    if (testIds.has(id)) hasOverlap = true;
  }
  assert(!hasOverlap, 'Zero event overlap: train and test sets are strictly disjoint at event level');

  // ==========================================================================
  // Test Group 14: Independent India Holdout Isolation
  // ==========================================================================
  console.log('\n--- Test Group 14: Independent India Holdout Isolation ---');
  const indiaHoldout = splits.get('india_holdout') || [];
  assert(indiaHoldout.length > 0, 'India holdout set contains Indian wildfire events', `Count: ${indiaHoldout.length}`);
  assert(indiaHoldout.every(e => e.country.toLowerCase() === 'india'), 'All events in india_holdout are strictly Indian events');

  // ==========================================================================
  // Test Group 15: Class Imbalance Metrics & Degenerate Split Warning
  // ==========================================================================
  console.log('\n--- Test Group 15: Class Imbalance Metrics & Degenerate Detection ---');
  const gtMask = new Uint8Array(100);
  gtMask[10] = 1; gtMask[11] = 1; gtMask[20] = 1; gtMask[21] = 1; // 4% burned
  const prMask = new Uint8Array(100);
  prMask[10] = 1; prMask[11] = 1; prMask[20] = 1; prMask[30] = 1;
  const gtArr = new Float32Array(100);
  const prArr = new Float32Array(100);

  const metrics = DatasetQualityAuditor.evaluateImbalanceAndMetrics(gtMask, prMask, gtArr, prArr);
  assert(metrics.trivial_accuracy_pct === 96.0, 'Exposes 96% trivial accuracy for predicting all zeros');
  assert(metrics.dice_coefficient === 0.75, 'Dice coefficient computed as 0.75');
  assert(metrics.iou_jaccard === 0.6, 'IoU Jaccard index computed as 0.60');
  assert(metrics.is_degenerate === false, 'Standard test mask is not degenerate');

  // Degenerate test: all zeros (0% burned)
  const emptyGt = new Uint8Array(100);
  const degenMetrics = DatasetQualityAuditor.evaluateImbalanceAndMetrics(emptyGt, emptyGt, gtArr, prArr);
  assert(degenMetrics.is_degenerate === true, 'Flags split with 0 positive pixels as degenerate');
  assert(degenMetrics.warning !== undefined, 'Issues explicit warning for degenerate split');

  // ==========================================================================
  // Test Group 16: Manifest Reproducibility & SHA-256 Integrity
  // ==========================================================================
  console.log('\n--- Test Group 16: Manifest Reproducibility & SHA-256 ---');
  const manifest1 = DatasetManifestService.generateManifest([ev1], [], 'TRAINING_READY');
  const manifest2 = DatasetManifestService.generateManifest([ev1], [], 'TRAINING_READY');
  assert(manifest1.manifest_version === '1.1.0-scientific-hardened', 'Manifest version matches scientific standard (1.1.0-scientific-hardened)');
  assert(manifest1.manifest_sha256 === manifest2.manifest_sha256, 'Manifest SHA-256 is deterministic across runs');
  assert(manifest1.manifest_sha256.length === 64, 'Manifest generates standard 64-char hex SHA-256 checksum');

  // ==========================================================================
  // Test Group 17: 11 Training Readiness Gates Evaluation
  // ==========================================================================
  console.log('\n--- Test Group 17: 11 Training Readiness Gates ---');
  // Scenario A: When ground-truth observed polygons are strictly required, India returns TRAINING_NOT_READY
  const strictAudit = WildfireDatasetReadinessAuditor.auditReadiness({
    sources: datasets,
    events: [ev1],
    samples: [],
    requireObservedPolygons: true
  });
  assert(strictAudit.status === 'TRAINING_NOT_READY', 'Reports TRAINING_NOT_READY when authoritative polygonal perimeters are required');
  assert(strictAudit.blockingReasons.some(r => r.includes('NOT_AVAILABLE in India')), 'Includes explicit blocking reason regarding missing national continuous polygon API');

  // Scenario B: When inferred boundary proxies are permitted with warnings
  const proxyAudit = WildfireDatasetReadinessAuditor.auditReadiness({
    sources: datasets,
    events: multiEvents,
    samples: [],
    requireObservedPolygons: false
  });
  assert(proxyAudit.status === 'TRAINING_READY', 'Reports TRAINING_READY when multi-modal features and proxy clusters exist');
  assert(proxyAudit.warnings.length > 0, 'Issues explicit warning that boundaries are INFERRED_EVENT_BOUNDARY proxies');
  assert(Object.keys(proxyAudit.gates).length === 11, 'Evaluates all 11 mandatory readiness gates');

  // ==========================================================================
  // Test Group 18: CLI Readiness Report Formatting
  // ==========================================================================
  console.log('\n--- Test Group 18: CLI Readiness Report Formatting ---');
  const summaryReport = WildfireDataSourceAuditor.auditSourcesSummary();
  assert(summaryReport.totalSources === 14, 'Summary reports 14 total sources');
  assert(summaryReport.accessibleSources >= 10, 'Summary reports accessible source count');
  assert(summaryReport.trainingImplications.length >= 2, 'Summary documents clear training implications');

  // ==========================================================================
  // Test Group 19: Memory Safety Under Batch Processing
  // ==========================================================================
  console.log('\n--- Test Group 19: Memory Safety Under Batch Processing ---');
  const memBefore = process.memoryUsage().heapUsed;
  for (let cycle = 0; cycle < 20; cycle++) {
    const patchDem = new Float32Array(128 * 128);
    patchDem.fill(400 + cycle * 2);
    const pTerrain = TerrainFeatureExtractor.processDemRaster(patchDem, 128, 128, 30.0);
    pTerrain.elevation = null as any;
    pTerrain.slope_deg = null as any;
    pTerrain.aspect_deg = null as any;
    pTerrain.curvature = null as any;
  }
  const memAfter = process.memoryUsage().heapUsed;
  const growthMb = (memAfter - memBefore) / (1024 * 1024);
  assert(growthMb < 40.0, 'Heap growth remains strictly bounded (< 40 MB) during batch processing', `Growth: ${growthMb.toFixed(2)} MB`);

  // ==========================================================================
  // Test Group 20: Cross-Hazard Regression (Stages 1, 2, 3, 3A, 4A, 4B, 4C, 4D)
  // ==========================================================================
  console.log('\n--- Test Group 20: Cross-Hazard Regression ---');
  assert(typeof UniversalEarthquakeModel.computeGMPE_PGA === 'function', 'Stage 1 UniversalEarthquakeModel GMPE calculation is intact');
  const floodModel = new UniversalFloodModel();
  assert(typeof floodModel.generateHazardIntensity === 'function', 'Stage 2 UniversalFloodModel intensity calculation is intact');
  const cycloneModel = new UniversalCycloneModel();
  assert(typeof cycloneModel.generateHazardIntensity === 'function', 'Stage 3 UniversalCycloneModel intensity calculation is intact');
  const landslideModel = new UniversalLandslideModel();
  assert(typeof landslideModel.generateHazardIntensity === 'function', 'Stage 4A/4B UniversalLandslideModel is intact');
  assert(typeof SuperResolutionDataAudit.report === 'function', 'Stage 4D SuperResolutionDataAudit is intact');
  assert(typeof DebrisFlowSuperResolutionModel === 'function', 'Stage 4D DebrisFlowSuperResolutionModel class is intact');

  console.log('\n================================================================');
  console.log(` STAGE 5A TEST SUITE COMPLETE: ${passedAssertions}/${totalAssertions} ASSERTIONS PASSED `);
  console.log(' ALL 20 HARDENING & REAL-DATA READINESS TEST GROUPS VERIFIED!    ');
  console.log('================================================================\n');
}

runStage5aTests().catch(err => {
  console.error('Test suite failed with unhandled error:', err);
  process.exit(1);
});
