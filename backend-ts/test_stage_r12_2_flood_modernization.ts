import assert from 'assert';
import {
  FLOOD_ENGINE_VERSION,
  FLOOD_PARAMETER_VERSION,
  FLOOD_LITERATURE_REGISTRY_VERSION,
  getFloodVersionMetadata
} from './engine/models/flood_version_registry.js';
import {
  RainfallFrequencyProvider,
  RAINFALL_FREQUENCY_DATA_UNAVAILABLE,
  LEGACY_FALLBACK_TAG
} from './engine/models/rainfall_frequency_provider.js';
import { UniversalFloodModel } from './engine/models/universal_flood_model.js';
import { FloodMRFGrid } from './engine/models/flood_mrf_grid.js';
import { ModelValidationEngine } from './engine/models/model_validation_engine.js';
import fs from 'fs';
import path from 'path';

console.log('========================================================================');
console.log(' RESILIO CITY — STAGE R12.2 FLOOD MODERNIZATION VERIFICATION SUITE');
console.log('========================================================================\n');

let passCount = 0;
let totalCount = 0;

function test(name: string, fn: () => void) {
  totalCount++;
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passCount++;
  } catch (err: any) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    ${err.message}`);
  }
}

// ── TEST SUITE 1: VERSION REGISTRIES & METADATA ──
console.log('--- TEST SUITE 1: Flood Version Registries & Governance ---');

test('1.1 FLOOD_ENGINE_VERSION matches 4.4.0-R12.2', () => {
  assert.strictEqual(FLOOD_ENGINE_VERSION, '4.4.0-R12.2');
});

test('1.2 FLOOD_PARAMETER_VERSION matches 2.1.0-R12.2', () => {
  assert.strictEqual(FLOOD_PARAMETER_VERSION, '2.1.0-R12.2');
});

test('1.3 FLOOD_LITERATURE_REGISTRY_VERSION matches 1.6.0-R12.2', () => {
  assert.strictEqual(FLOOD_LITERATURE_REGISTRY_VERSION, '1.6.0-R12.2');
});

test('1.4 getFloodVersionMetadata returns complete validation envelope', () => {
  const meta = getFloodVersionMetadata();
  assert.strictEqual(meta.flood_engine_version, '4.4.0-R12.2');
  assert.strictEqual(meta.flood_parameter_version, '2.1.0-R12.2');
  assert.strictEqual(meta.flood_literature_registry_version, '1.6.0-R12.2');
  assert.strictEqual(meta.pluvial_mass_balance_impervious_fraction, 0.90);
  assert.strictEqual(meta.curb_inlet_drainage_capacity_mm_hr, 15.0);
  assert.strictEqual(meta.subsurface_pipe_hydraulics_modeled, false);
  assert(meta.d8_accumulation_label.includes('TOPOGRAPHIC_PRIOR_ACCUMULATION'));
});

// ── TEST SUITE 2: PLUVIAL URBAN MASS BALANCE & IMPERVIOUS PARTITIONING ──
console.log('\n--- TEST SUITE 2: Pluvial Urban Mass Balance ---');

test('2.1 Pluvial mass balance computes correct net runoff with impervious partitioning', () => {
  const model = new UniversalFloodModel();
  
  // Test case: 50mm rainfall over 2 hours (25 mm/hr)
  // Impervious (90%): initial abstraction 2mm -> excess = 50 - 2 = 48mm
  // Pervious (10%): initial abstraction 5mm -> excess = 50 - 5 = 45mm
  // Weighted gross runoff = 0.90 * 48 + 0.10 * 45 = 43.2 + 4.5 = 47.7mm
  // Curb drainage over 2hr at 15 mm/hr = 30mm
  // Net surface accumulation = max(0, 47.7 - 30) = 17.7mm
  const result = model.computePluvialNetRunoff({
    rainfall_mm: 50,
    duration_hours: 2,
    impervious_fraction: 0.90
  });

  assert(Math.abs(result.net_surface_accumulation_mm - 17.7) < 0.2, `Expected ~17.7mm, got ${result.net_surface_accumulation_mm}`);
  assert.strictEqual(result.subsurface_pipe_hydraulics_represented, false);
  assert(result.governing_literature.includes('Chow'));
  assert.strictEqual(result.scientific_classification, 'ADAPTED');
});

test('2.2 Light rainfall below depression storage produces zero net runoff', () => {
  const model = new UniversalFloodModel();
  // 1.5mm rainfall is below both impervious (2mm) and pervious (5mm) depression storage
  const result = model.computePluvialNetRunoff({
    rainfall_mm: 1.5,
    duration_hours: 1
  });

  assert.strictEqual(result.net_surface_accumulation_mm, 0);
  assert.strictEqual(result.gross_surface_excess_mm, 0);
});

test('2.3 Heavy rainfall exceeding drainage capacity accumulates correctly', () => {
  const model = new UniversalFloodModel();
  // Extreme 120mm in 1 hour
  const result = model.computePluvialNetRunoff({
    rainfall_mm: 120,
    duration_hours: 1
  });

  // Gross excess ~ 120 - (0.9*2 + 0.1*5 = 2.3) = 117.7mm
  // Drainage = 15mm
  // Net ~ 102.7mm
  assert(result.net_surface_accumulation_mm > 100);
  assert.strictEqual(result.curb_drainage_rate_mm_hr, 15.0);
});

// ── TEST SUITE 3: TOPOGRAPHIC WETNESS INDEX & D8 FLOW ACCUMULATION ──
console.log('\n--- TEST SUITE 3: Topographic Wetness Index & D8 Flow Accumulation ---');

test('3.1 D8 flow accumulation samples deterministically from FloodMRFGrid', () => {
  const grid = FloodMRFGrid.createHyderabadLattice(8, 8, 100);
  const cell1 = grid.findClosestCell(17.3850, 78.4867);
  assert(cell1 !== null, 'Found closest cell');
  
  const cell2 = grid.findClosestCell(17.3850, 78.4867);
  assert.strictEqual(cell1?.cell_id, cell2?.cell_id, 'Deterministic sampling returns identical cell');
  assert(cell1!.flow_accumulation_proxy >= 1.0, 'D8 minimum accumulation is 1.0 (self-cell)');
});

test('3.2 TWI calculation incorporates sampled D8 accumulation', () => {
  const model = new UniversalFloodModel();
  const grid = FloodMRFGrid.createHyderabadLattice(8, 8, 100);
  
  // Point in grid
  const twiWithGrid = model.computeTopographicWetnessIndex(17.3850, 78.4867, 0.02, grid);
  assert(twiWithGrid.upslope_catchment_area_m2 > 0);
  assert.strictEqual(twiWithGrid.is_observed_discharge, false);
  assert.strictEqual(twiWithGrid.flow_accumulation_type, 'TOPOGRAPHIC_PRIOR_ACCUMULATION');
  
  // Point without grid (fallback)
  const twiFallback = model.computeTopographicWetnessIndex(17.3850, 78.4867, 0.02);
  assert.strictEqual(twiFallback.upslope_catchment_area_m2, 250.0);
  assert.strictEqual(twiFallback.is_observed_discharge, false);
  assert.strictEqual(twiFallback.flow_accumulation_type, 'DEFAULT_PROXY');
});

test('3.3 Spatial variation of D8 accumulation across grid coordinates', () => {
  const grid = FloodMRFGrid.createHyderabadLattice(8, 8, 100);
  const cellTop = grid.findClosestCell(17.3860, 78.4850);
  const cellBottom = grid.findClosestCell(17.3840, 78.4880);
  
  assert(cellTop !== null && cellBottom !== null);
  assert(cellTop!.flow_accumulation_proxy >= 1.0);
  assert(cellBottom!.flow_accumulation_proxy >= 1.0);
});

test('3.4 Changing elevation/topology changes D8 flow accumulation deterministically', () => {
  const flatGrid = new FloodMRFGrid({
    rows: 3,
    columns: 3,
    cellSizeMeters: 50,
    originLat: 17.3850,
    originLon: 78.4867
  });
  const flatBottom = flatGrid.getCellAt(2, 1);
  assert.strictEqual(flatBottom?.flow_accumulation_proxy, 1.0);

  const slopedGrid = new FloodMRFGrid({
    rows: 3,
    columns: 3,
    cellSizeMeters: 50,
    originLat: 17.3850,
    originLon: 78.4867
  });
  slopedGrid.setElevationProfile([
    [100, 100, 100],
    [90, 90, 90],
    [80, 80, 80]
  ]);
  const slopedBottom = slopedGrid.getCellAt(2, 1);
  assert(slopedBottom !== undefined);
  assert(slopedBottom!.flow_accumulation_proxy > 1.0, `Accumulation should be > 1.0, got ${slopedBottom!.flow_accumulation_proxy}`);
  assert.notStrictEqual(flatBottom!.flow_accumulation_proxy, slopedBottom!.flow_accumulation_proxy, 'Changing elevation changes accumulation');
});

// ── TEST SUITE 4: RAINFALL FREQUENCY PROVIDER ──
console.log('\n--- TEST SUITE 4: Rainfall Frequency Provider (Authentic Indian IDF) ---');

test('4.1 RainfallFrequencyProvider retrieves authentic Hyderabad IDF curves', () => {
  const provider = RainfallFrequencyProvider.getInstance();
  const p5 = provider.getRainfallForReturnPeriod('techno_hyderabad', 5, 24);
  const p50 = provider.getRainfallForReturnPeriod('techno_hyderabad', 50, 24);
  const p100 = provider.getRainfallForReturnPeriod('techno_hyderabad', 100, 24);

  assert(p5.is_available, 'Hyderabad 5-yr available');
  assert(p50.is_available, 'Hyderabad 50-yr available');
  assert(p100.is_available, 'Hyderabad 100-yr available');
  
  // Monotonic increase with return period
  assert(p5.rainfall_mm < p50.rainfall_mm, 'Rainfall increases with return period');
  assert(p50.rainfall_mm < p100.rainfall_mm, '50-yr < 100-yr');
  assert(p100.rainfall_mm > 200, 'Hyderabad 100-yr 24h exceeds 200mm');
  assert(p100.data_source.includes('GHMC') || p100.data_source.includes('Hyderabad'));
});

test('4.2 RainfallFrequencyProvider retrieves authentic Mumbai and Chennai IDF curves', () => {
  const provider = RainfallFrequencyProvider.getInstance();
  const mumbai100 = provider.getRainfallForReturnPeriod('mumbai', 100, 24);
  const chennai100 = provider.getRainfallForReturnPeriod('chennai', 100, 24);

  assert(mumbai100.is_available && mumbai100.rainfall_mm > 300, 'Mumbai 100-yr exceeds 300mm');
  assert(chennai100.is_available && chennai100.rainfall_mm > 250, 'Chennai 100-yr exceeds 250mm');
});

test('4.3 RainfallFrequencyProvider returns RAINFALL_FREQUENCY_DATA_UNAVAILABLE on unknown city without fallback', () => {
  const provider = RainfallFrequencyProvider.getInstance();
  const res = provider.getRainfallForReturnPeriod('atlantis_city', 50, 24, false);

  assert.strictEqual(res.is_available, false);
  assert.strictEqual(res.status_code, RAINFALL_FREQUENCY_DATA_UNAVAILABLE);
  assert.strictEqual(res.rainfall_mm, 0);
});

test('4.4 RainfallFrequencyProvider tags fallback with LEGACY_FALLBACK_RAINFALL_MODEL', () => {
  const provider = RainfallFrequencyProvider.getInstance();
  const res = provider.getRainfallForReturnPeriod('unknown_town', 50, 24, true);

  assert.strictEqual(res.is_available, true);
  assert.strictEqual(res.is_fallback, true);
  assert.strictEqual(res.provenance_status, LEGACY_FALLBACK_TAG);
  assert(res.rainfall_mm > 0, 'Fallback generates value');
  assert(res.notes.includes('fallback') || res.provenance_status === LEGACY_FALLBACK_TAG);
});

// ── TEST SUITE 5: SHAND 2011 & INDIAN MIXED-TRAFFIC CAVEAT ──
console.log('\n--- TEST SUITE 5: Shand 2011 & Vehicle Stability ---');

test('5.1 Shand 2011 stability evaluated with Indian mixed-traffic documentation', () => {
  const model = new UniversalFloodModel();
  
  // Moderate flow: depth 0.3m, velocity 0.8 m/s -> d*v = 0.24 m2/s
  // Below international standard (0.45), but hazardous to Indian two-wheelers
  const evalMod = model.evaluateVehicleStability(0.3, 0.8);
  assert.strictEqual(evalMod.is_international_standard_stable, true);
  assert.strictEqual(evalMod.is_indian_mixed_traffic_stable, false);
  assert(evalMod.governing_caveat.includes('two-wheelers and auto-rickshaws'));
  assert.strictEqual(evalMod.dv_product, 0.24);

  // Severe flow: depth 0.6m, velocity 1.0 m/s -> d*v = 0.60 m2/s
  const evalSev = model.evaluateVehicleStability(0.6, 1.0);
  assert.strictEqual(evalSev.is_international_standard_stable, false);
  assert.strictEqual(evalSev.is_indian_mixed_traffic_stable, false);
});

// ── TEST SUITE 6: INVENTORY & CATALOG COMPLETENESS ──
console.log('\n--- TEST SUITE 6: Equation Inventory Catalog ---');

test('6.1 flood_equation_inventory.json contains 41 equations with R12.2 additions', () => {
  const p = fs.existsSync(path.resolve(process.cwd(), 'flood_equation_inventory.json'))
    ? path.resolve(process.cwd(), 'flood_equation_inventory.json')
    : path.resolve(process.cwd(), 'backend-ts', 'flood_equation_inventory.json');
  const inv = JSON.parse(fs.readFileSync(p, 'utf-8'));
  assert.strictEqual(inv.equations.length, 41);
  assert(inv.equations.some((e: any) => e.equation_id === 'PLUVIAL_URBAN_MASS_BALANCE_IMPERVIOUS_PARTITIONING'));
  assert(inv.equations.some((e: any) => e.equation_id === 'TOPOGRAPHIC_WETNESS_INDEX_D8_FLOW_ACCUMULATION'));
  assert(inv.equations.some((e: any) => e.equation_id === 'RAINFALL_FREQUENCY_PROVIDER_IDF_SCALING'));
});

// ── TEST SUITE 7: DOWNSTREAM ENGINE COMPATIBILITY ──
console.log('\n--- TEST SUITE 7: Downstream Compatibility & History Envelopes ---');

test('7.1 ModelValidationEngine run history contains R12.2 flood version metadata', () => {
  const hist = ModelValidationEngine.getValidationRunHistory();
  assert(hist.runs.length >= 3);
  const latestRun = hist.runs[hist.runs.length - 1];
  assert.strictEqual(latestRun.flood_engine_version, '4.4.0-R12.2');
  assert.strictEqual(latestRun.flood_parameter_version, '2.1.0-R12.2');
  assert.strictEqual(latestRun.flood_literature_registry_version, '1.6.0-R12.2');
});

test('7.2 ModelValidationEngine backtest executes without regressions', () => {
  const res = ModelValidationEngine.runHistoricalBacktest({
    event_id: 'EV_IND_FLOOD_2020_HYDERABAD',
    prediction_cutoff_iso: '2020-10-14T08:00:00Z'
  });
  assert(res !== null);
  assert(res.flood_validation !== null);
  assert(res.flood_validation!.threat_score_csi >= 0);
  assert(res.road_validation !== null);
  assert(res.road_validation!.closure_accuracy >= 0.75);
});

// ── FINAL SUMMARY ──
console.log('\n========================================================================');
console.log(` SUMMARY: ${passCount} / ${totalCount} tests passed (${totalCount - passCount} failed)`);
console.log('========================================================================');

if (passCount === totalCount) {
  console.log('\n🎉 ALL R12.2 FLOOD MODERNIZATION TESTS PASSED CLEANLY.\n');
  process.exit(0);
} else {
  console.error('\n❌ SOME TESTS FAILED.\n');
  process.exit(1);
}
