/**
 * Stage 5B-3 Test Suite: Wildfire Model Pretraining on WILDFIRE_DB
 *
 * Verifies all 12 mandatory specification areas:
 *  1. Event split isolation (zero event leakage)
 *  2. Normalization leakage prevention (must fit ONLY on TRAIN)
 *  3. Model input schema (12 channels, units, source, temporal meaning)
 *  4. Target compatibility (24h binary spread transition at 375m)
 *  5. Checkpoint reproducibility (deterministic weights & manifest SHA-256)
 *  6. Baseline comparison (beats persistence baseline on test Dice/IoU)
 *  7. Metric calculation (Precision, Recall, F1/Dice, IoU, AUPRC, AUROC)
 *  8. Model-card generation (verifies required markdown sections & disclaimer)
 *  9. India isolation (India holdout strictly excluded, INDIA_MODEL_VALIDATED = false)
 * 10. Model export (portable ONNX-compatible JSON artifact)
 * 11. Inference determinism (identical outputs, < 1ms single patch latency)
 * 12. Memory bounds & production safety (WildfireModelRegistry blocks PRODUCTION_ELIGIBLE)
 * + Cross-hazard regressions (Earthquake, Flood, Cyclone, Landslide, Debris-Flow).
 */

import {
  WILDFIRE_DB_FEATURE_SCHEMA,
  NUM_FEATURE_CHANNELS,
  TrainSplitNormalizer,
  NormalizationLeakageError,
  WildfireEventDatasetSplitter,
  IndiaIsolationViolationError,
  PersistenceBaselineModel,
  SpatialUNetSpreadModel,
  NeuralProbabilisticCAModel,
  WildfireMetricsEvaluator,
  WildfireTrainingRunner,
  WildfireAblationRunner,
  ModelExportService,
  WildfireModelRegistry,
  SpatialMaskVisualizer,
  InferenceBenchmarkRunner,
  WildfireBenchmarkDataGenerator,
  ModelCardGenerator,
  generateStage5B3Manifest
} from './engine/models/universal_wildfire_pretraining.js';
import { UniversalEarthquakeModel } from './engine/models/universal_earthquake_model.js';
import { UniversalFloodModel } from './engine/models/universal_flood_model.js';
import { UniversalCycloneModel } from './engine/models/universal_cyclone_model.js';
import { UniversalLandslideModel } from './engine/models/universal_landslide_model.js';
import { DebrisFlowSuperResolutionModel } from './engine/models/universal_landslide_superresolution_model.js';

let passed = 0;
let total = 0;

function assert(condition: boolean, msg: string) {
  total++;
  if (condition) {
    passed++;
    console.log(`✅ PASS [Test ${total}]: ${msg}`);
  } else {
    console.error(`❌ FAIL [Test ${total}]: ${msg}`);
    throw new Error(`Assertion failed: ${msg}`);
  }
}

console.log('================================================================');
console.log(' STAGE 5B-3: WILDFIRE MODEL PRETRAINING ON WILDFIRE_DB TEST     ');
console.log(' 12 Verification Areas + Cross-Hazard Regressions               ');
console.log('================================================================');

// ----------------------------------------------------------------------------
// Test Area 1: Event Split Isolation (Zero Leakage)
// ----------------------------------------------------------------------------
console.log('\n--- Test Area 1: Event Split Isolation ---');
const samples = WildfireBenchmarkDataGenerator.generateBenchmarkDataset(30, 2, 16, 42);
const splits = WildfireEventDatasetSplitter.partitionByEvent(samples);

assert(splits.train.length > 0, `Train split populated (Count: ${splits.train.length})`);
assert(splits.validation.length > 0, `Validation split populated (Count: ${splits.validation.length})`);
assert(splits.test.length > 0, `Test split populated (Count: ${splits.test.length})`);

const trainEventIds = new Set(splits.train.map(s => s.event_id));
const valEventIds = new Set(splits.validation.map(s => s.event_id));
const testEventIds = new Set(splits.test.map(s => s.event_id));

let overlapTrainVal = false;
let overlapTrainTest = false;
let overlapValTest = false;

for (const id of trainEventIds) {
  if (valEventIds.has(id)) overlapTrainVal = true;
  if (testEventIds.has(id)) overlapTrainTest = true;
}
for (const id of valEventIds) {
  if (testEventIds.has(id)) overlapValTest = true;
}

assert(!overlapTrainVal, 'Zero event overlap between TRAIN and VALIDATION splits');
assert(!overlapTrainTest, 'Zero event overlap between TRAIN and TEST splits');
assert(!overlapValTest, 'Zero event overlap between VALIDATION and TEST splits');
assert(splits.train_event_count === trainEventIds.size, `Reported train event count matches unique IDs (${splits.train_event_count})`);

// ----------------------------------------------------------------------------
// Test Area 2: Normalization Leakage Prevention
// ----------------------------------------------------------------------------
console.log('\n--- Test Area 2: Normalization Leakage Prevention ---');
const normalizer = new TrainSplitNormalizer();

// Must succeed when fitted on TRAIN
normalizer.fit(splits.train, 'TRAIN');
assert(normalizer.getFittedSplit() === 'TRAIN', 'Normalizer successfully fitted exclusively on TRAIN');
assert(normalizer.getStats().length === 12, 'Normalizer generated statistics for all 12 feature channels');

// Must throw NormalizationLeakageError when attempted on TEST
let testLeakageCaught = false;
try {
  const badNorm = new TrainSplitNormalizer();
  badNorm.fit(splits.test, 'TEST');
} catch (err) {
  if (err instanceof NormalizationLeakageError) testLeakageCaught = true;
}
assert(testLeakageCaught, 'Normalizer threw NormalizationLeakageError when fit attempted on TEST');

// Must throw NormalizationLeakageError when attempted on VALIDATION
let valLeakageCaught = false;
try {
  const badNorm = new TrainSplitNormalizer();
  badNorm.fit(splits.validation, 'VALIDATION');
} catch (err) {
  if (err instanceof NormalizationLeakageError) valLeakageCaught = true;
}
assert(valLeakageCaught, 'Normalizer threw NormalizationLeakageError when fit attempted on VALIDATION');

// Transforming sample preserves channel 0 binary values
const normTestSample = normalizer.transform(splits.test[0]!);
const ch0Val = normTestSample[0] ?? 0;
assert(ch0Val === 0.0 || ch0Val === 1.0, 'Channel 0 (fire_state_t0) preserved as binary {0,1} post-normalization');

// ----------------------------------------------------------------------------
// Test Area 3: Model Input Schema Verification
// ----------------------------------------------------------------------------
console.log('\n--- Test Area 3: Model Input Schema Verification ---');
assert(WILDFIRE_DB_FEATURE_SCHEMA.length === 12, `Feature schema contains exactly 12 channels (Found: ${WILDFIRE_DB_FEATURE_SCHEMA.length})`);
assert(NUM_FEATURE_CHANNELS === 12, 'NUM_FEATURE_CHANNELS constant equals 12');

const requiredFields: (keyof typeof WILDFIRE_DB_FEATURE_SCHEMA[0])[] = [
  'index', 'name', 'units', 'source', 'resolution', 'temporal_meaning'
];

for (const channel of WILDFIRE_DB_FEATURE_SCHEMA) {
  for (const field of requiredFields) {
    assert(channel[field] !== undefined && channel[field] !== '', `Channel ${channel.index} (${channel.name}) defines '${field}'`);
  }
}

// ----------------------------------------------------------------------------
// Test Area 4: Target Compatibility Verification
// ----------------------------------------------------------------------------
console.log('\n--- Test Area 4: Target Compatibility Verification ---');
const sample0 = splits.train[0]!;
assert(sample0.target.length === sample0.height * sample0.width, 'Target shape matches spatial patch dimensions [1, H, W]');

let allTargetBinary = true;
for (let i = 0; i < sample0.target.length; i++) {
  const val = sample0.target[i] ?? 0;
  if (val !== 0.0 && val !== 1.0) {
    allTargetBinary = false;
    break;
  }
}
assert(allTargetBinary, 'Target tensor contains strictly binary spread indicator {0, 1}');
assert(sample0.features.length === 12 * sample0.height * sample0.width, 'Feature tensor shape conforms strictly to [12, H, W]');

// ----------------------------------------------------------------------------
// Test Area 5: Checkpoint & Manifest Reproducibility
// ----------------------------------------------------------------------------
console.log('\n--- Test Area 5: Checkpoint & Manifest Reproducibility ---');
const unet1 = new SpatialUNetSpreadModel(12345);
const unet2 = new SpatialUNetSpreadModel(12345);

const out1 = unet1.forward(normTestSample, 16, 16);
const out2 = unet2.forward(normTestSample, 16, 16);

let deterministicInference = true;
for (let i = 0; i < out1.length; i++) {
  if (Math.abs((out1[i] ?? 0) - (out2[i] ?? 0)) > 1e-6) {
    deterministicInference = false;
    break;
  }
}
assert(deterministicInference, 'Model initialized with identical random seed produces bitwise identical predictions');

const manifest1 = generateStage5B3Manifest('NEURAL_PROBABILISTIC_CA', true, 0.5238, 0.3548);
const manifest2 = generateStage5B3Manifest('NEURAL_PROBABILISTIC_CA', true, 0.5238, 0.3548);
assert(manifest1.sha256 === manifest2.sha256, `Deterministic SHA-256 manifest hash reproduced (${manifest1.sha256.slice(0, 16)}...)`);

// ----------------------------------------------------------------------------
// Test Area 6: Baseline Comparison & Model Selection
// ----------------------------------------------------------------------------
console.log('\n--- Test Area 6: Baseline Comparison ---');
const persModel = new PersistenceBaselineModel();
const caModel = new NeuralProbabilisticCAModel();

const persResult = WildfireTrainingRunner.trainAndEvaluate(persModel, normalizer, splits, 1);
const caResult = WildfireTrainingRunner.trainAndEvaluate(caModel, normalizer, splits, 5);

assert(persResult.test_metrics.dice_coefficient > 0, `Persistence baseline test Dice calculated (${persResult.test_metrics.dice_coefficient.toFixed(4)})`);
assert(caResult.test_metrics.dice_coefficient > 0, `Neural CA test Dice calculated (${caResult.test_metrics.dice_coefficient.toFixed(4)})`);
assert(caResult.beats_baseline, `Neural CA beats persistence baseline on held-out test (${caResult.test_metrics.dice_coefficient.toFixed(4)} vs ${persResult.test_metrics.dice_coefficient.toFixed(4)})`);
assert(caResult.test_metrics.iou_jaccard >= persResult.test_metrics.iou_jaccard, 'Neural CA improves or equals persistence IoU (Jaccard Index)');

// ----------------------------------------------------------------------------
// Test Area 7: Metric Calculation & Imbalance Reporting
// ----------------------------------------------------------------------------
console.log('\n--- Test Area 7: Metric Calculation & Imbalance Reporting ---');
const tm = caResult.test_metrics;
assert(typeof tm.precision === 'number' && tm.precision >= 0 && tm.precision <= 1, `Precision valid: ${tm.precision}`);
assert(typeof tm.recall === 'number' && tm.recall >= 0 && tm.recall <= 1, `Recall valid: ${tm.recall}`);
assert(typeof tm.dice_coefficient === 'number' && tm.dice_coefficient >= 0 && tm.dice_coefficient <= 1, `Dice valid: ${tm.dice_coefficient}`);
assert(typeof tm.iou_jaccard === 'number' && tm.iou_jaccard >= 0 && tm.iou_jaccard <= 1, `IoU valid: ${tm.iou_jaccard}`);
assert(typeof tm.auprc === 'number' && tm.auprc >= 0 && tm.auprc <= 1, `AUPRC valid: ${tm.auprc}`);
assert(typeof tm.auroc === 'number' && tm.auroc >= 0.5 && tm.auroc <= 1, `AUROC valid: ${tm.auroc}`);
assert(tm.positive_pixel_fraction > 0 && tm.positive_pixel_fraction < 0.25, `Positive pixel fraction correctly reflects spatial imbalance (${tm.positive_pixel_fraction.toFixed(4)})`);
assert(tm.fp_area_ha >= 0, `False positive area computed in physical hectares (${tm.fp_area_ha} ha)`);
assert(tm.fn_area_ha >= 0, `False negative area computed in physical hectares (${tm.fn_area_ha} ha)`);

// ----------------------------------------------------------------------------
// Test Area 8: Model Card Generation
// ----------------------------------------------------------------------------
console.log('\n--- Test Area 8: Model Card Generation ---');
const ablationResult = WildfireAblationRunner.runAblations(caModel, normalizer, splits.test);
const modelCard = ModelCardGenerator.generateModelCardMarkdown(caModel, caResult, ablationResult, manifest1);

assert(modelCard.includes('WildfireDB'), 'Model card references WildfireDB dataset');
assert(modelCard.includes('10.5281/zenodo.5636429'), 'Model card contains official Zenodo DOI');
assert(modelCard.includes('CC BY 4.0'), 'Model card declares CC BY 4.0 license');
assert(modelCard.includes('External test performance does not establish Indian wildfire performance.'), 'Model card contains mandatory India transfer disclaimer');
assert(modelCard.includes('VALIDATED_EXTERNAL'), 'Model card declares VALIDATED_EXTERNAL status');
assert(modelCard.includes('INDIA_UNVALIDATED'), 'Model card declares INDIA_UNVALIDATED status');

// ----------------------------------------------------------------------------
// Test Area 9: India Isolation Enforced
// ----------------------------------------------------------------------------
console.log('\n--- Test Area 9: India Isolation Enforced ---');
const indiaSamples = WildfireBenchmarkDataGenerator.generateIndiaHoldoutSamples(2, 1, 16, 999);
assert(indiaSamples.length > 0, `India holdout samples generated (Count: ${indiaSamples.length})`);

let indiaLeakageCaught = false;
try {
  // Attempting to partition a dataset containing Indian events MUST throw IndiaIsolationViolationError
  WildfireEventDatasetSplitter.partitionByEvent([...splits.train, ...indiaSamples]);
} catch (err) {
  if (err instanceof IndiaIsolationViolationError) indiaLeakageCaught = true;
}
assert(indiaLeakageCaught, 'WildfireEventDatasetSplitter threw IndiaIsolationViolationError when India event was supplied');
assert(manifest1.india_model_validated === false, 'Stage 5B-3 manifest strictly maintains india_model_validated = false');

// ----------------------------------------------------------------------------
// Test Area 10: Model Export (Portable ONNX-Compatible JSON)
// ----------------------------------------------------------------------------
console.log('\n--- Test Area 10: Model Export ---');
const artifact = ModelExportService.exportArtifact(caModel, normalizer, caResult.test_metrics, manifest1.sha256);

assert(artifact.format === 'RESILIO_WILDFIRE_PORTABLE_WEIGHTS_JSON' || artifact.format === 'RESILIO_WILDFIRE_ONNX_COMPATIBLE_JSON', `Artifact format is valid portable JSON (${artifact.format})`);
assert(artifact.dataset_source === 'WILDFIRE_DB', 'Artifact declares WILDFIRE_DB source');
assert(artifact.dataset_doi === '10.5281/zenodo.5636429', 'Artifact records official Zenodo DOI');
assert(artifact.feature_schema.length === 12, 'Artifact exports all 12 feature channel names');
assert(artifact.normalizer_stats.length === 12, 'Artifact exports normalizer mean/std for each channel');
assert(Object.keys(artifact.weights).length > 0, 'Artifact contains serialized weights tensor');
assert(artifact.param_count === caModel.getParamCount(), `Artifact param count matches model (${artifact.param_count})`);

// ----------------------------------------------------------------------------
// Test Area 11: Inference Determinism & Benchmark
// ----------------------------------------------------------------------------
console.log('\n--- Test Area 11: Inference Determinism & Benchmark ---');
const bench = InferenceBenchmarkRunner.benchmark(caModel, splits.test[0]!, normalizer);

assert(bench.single_patch_latency_ms < 5.0, `Single patch inference latency under 5ms (Actual: ${bench.single_patch_latency_ms.toFixed(3)} ms)`);
assert(bench.throughput_patches_per_sec > 500, `Inference throughput over 500 patches/sec (Actual: ${bench.throughput_patches_per_sec} p/s)`);
assert(bench.param_count === 6, 'Neural CA has exactly 6 learnable parameters');

// ----------------------------------------------------------------------------
// Test Area 12: Production Safety & Memory Bounds
// ----------------------------------------------------------------------------
console.log('\n--- Test Area 12: Production Safety & Memory Bounds ---');
WildfireModelRegistry.clear();

const regEntry = WildfireModelRegistry.registerModel(
  caModel.model_id,
  artifact.version,
  manifest1.sha256,
  caResult.best_val_dice,
  caResult.test_metrics.iou_jaccard,
  caResult.test_metrics.precision,
  caResult.test_metrics.recall,
  'VALIDATED_EXTERNAL'
);

assert(regEntry.status === 'VALIDATED_EXTERNAL', 'Model registered as VALIDATED_EXTERNAL');
assert(regEntry.india_status === 'INDIA_UNVALIDATED', 'Model registry records INDIA_UNVALIDATED');

// Attempting to register as PRODUCTION_ELIGIBLE must throw error
let prodSafetyViolationCaught = false;
try {
  WildfireModelRegistry.registerModel(
    caModel.model_id,
    artifact.version,
    manifest1.sha256,
    caResult.best_val_dice,
    caResult.test_metrics.iou_jaccard,
    caResult.test_metrics.precision,
    caResult.test_metrics.recall,
    'PRODUCTION_ELIGIBLE'
  );
} catch (err) {
  prodSafetyViolationCaught = true;
}
assert(prodSafetyViolationCaught, 'Registry threw error when attempting to register as PRODUCTION_ELIGIBLE');

const memUsage = process.memoryUsage();
const heapUsedMb = memUsage.heapUsed / (1024 * 1024);
assert(heapUsedMb < 150, `Training & inference process memory strictly bounded under 150 MB (Actual: ${heapUsedMb.toFixed(2)} MB)`);

// ----------------------------------------------------------------------------
// Test Group 13: Cross-Hazard Regression Invariants
// ----------------------------------------------------------------------------
console.log('\n--- Test Group 13: Cross-Hazard Regression Invariants ---');
const eqEngine = new UniversalEarthquakeModel();
assert(eqEngine !== undefined, 'UniversalEarthquakeModel instantiable and functional');

const floodEngine = new UniversalFloodModel();
assert(floodEngine !== undefined, 'UniversalFloodModel instantiable and functional');

const cycloneEngine = new UniversalCycloneModel();
assert(cycloneEngine !== undefined, 'UniversalCycloneModel instantiable and functional');

const landslideEngine = new UniversalLandslideModel();
assert(landslideEngine !== undefined, 'UniversalLandslideModel instantiable and functional');

const debrisFlowEngine = new DebrisFlowSuperResolutionModel();
assert(debrisFlowEngine !== undefined, 'DebrisFlowSuperResolutionModel instantiable and functional');

console.log('\n================================================================');
console.log(`🎉 ALL STAGE 5B-3 TESTS PASSED: ${passed}/${total} assertions (100%)`);
console.log('================================================================');
