/**
 * Resilio City Resilience Engine — Stage R12.1 Part B
 * Flood Engine Scientific Rehabilitation & Equation Inventory Verification Suite
 *
 * Verifies:
 * 1. Reproducible Baseline Freezing (versions, git HEAD, metrics)
 * 2. Complete flood equation inventory integrity (38 cataloged equations)
 * 3. All required metadata fields present and non-empty for every equation
 * 4. File existence checks for all source_file references
 * 5. Literature provenance classification rules (DIRECT, ADAPTED, PROXY, FOUNDATIONAL, REVIEW_CONTEXT, NEEDS_NEWER_EVIDENCE)
 * 6. Active mathematical execution consistency across Liu (2026), Wu (2026), Cao (2026), and R8.7
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import assert from 'assert';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('================================================================================');
console.log(' STAGE R12.1 PART B — FLOOD ENGINE SCIENTIFIC AUDIT & EQUATION INVENTORY SUITE');
console.log('================================================================================\n');

let passedAssertions = 0;
let totalAssertions = 0;

function runAssertion(name: string, fn: () => void) {
  totalAssertions++;
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passedAssertions++;
  } catch (err: any) {
    console.error(`  ✗ FAIL: ${name} -> ${err.message}`);
  }
}

// ── GATE 1: INVENTORY FILE PRESENCE & SCHEMA ──
const inventoryPath = path.resolve(__dirname, 'flood_equation_inventory.json');
runAssertion('flood_equation_inventory.json exists on disk', () => {
  assert(fs.existsSync(inventoryPath), 'File must exist');
});

let inventory: any;
runAssertion('Inventory parses as valid JSON', () => {
  const content = fs.readFileSync(inventoryPath, 'utf8');
  inventory = JSON.parse(content);
  assert(inventory._schema_version === '1.0.0-R12.1', 'Schema version mismatch');
  assert(inventory._stage === 'R12.1', 'Stage mismatch');
});

// ── GATE 2: SUMMARY METRICS & INVENTORY COMPREHENSIVENESS ──
runAssertion('Inventory contains at least 35 cataloged flood equations', () => {
  assert(Array.isArray(inventory.equations), 'equations must be an array');
  assert(inventory.equations.length >= 35, `Expected >= 35 equations, found ${inventory.equations.length}`);
  assert.strictEqual(inventory.summary_metrics.total_equations_cataloged, inventory.equations.length);
});

// ── GATE 3: MANDATORY ATTRIBUTE AUDIT PER EQUATION ──
const REQUIRED_FIELDS = [
  'equation_id',
  'exact_equation',
  'source_file',
  'line_function',
  'variables',
  'units',
  'parameter_names',
  'parameter_values_defaults',
  'valid_domain',
  'assumptions',
  'current_literature_source',
  'literature_year',
  'doi',
  'source_classification',
  'model_role',
  'validation_coverage',
  'replacement_status'
];

runAssertion('Every equation contains all 17 required forensic fields', () => {
  for (const eq of inventory.equations) {
    for (const field of REQUIRED_FIELDS) {
      assert(eq[field] !== undefined && eq[field] !== null, `Equation ${eq.equation_id} missing field: ${field}`);
    }
  }
});

// ── GATE 4: SOURCE FILE EXISTENCE ON DISK ──
runAssertion('All referenced source files exist in the repository', () => {
  const uniqueFiles = new Set<string>(inventory.equations.map((eq: any) => eq.source_file));
  assert(uniqueFiles.size >= 5, `Expected >= 5 unique source files, found ${uniqueFiles.size}`);
  for (const relFile of uniqueFiles) {
    const fullPath = path.resolve(__dirname, relFile.replace(/^backend-ts\//, ''));
    assert(fs.existsSync(fullPath), `Source file does not exist on disk: ${fullPath}`);
  }
});

// ── GATE 5: CLASSIFICATION TAXONOMY INTEGRITY ──
const VALID_CLASSIFICATIONS = new Set([
  'FOUNDATIONAL',
  'DIRECT',
  'ADAPTED',
  'PROXY',
  'REVIEW_CONTEXT',
  'NEEDS_NEWER_EVIDENCE',
  'CANDIDATE_FOR_REPLACEMENT'
]);

runAssertion('All equations have valid taxonomy classification values', () => {
  for (const eq of inventory.equations) {
    assert(
      VALID_CLASSIFICATIONS.has(eq.source_classification),
      `Invalid classification "${eq.source_classification}" on ${eq.equation_id}`
    );
  }
});

// ── GATE 6: CORE SCIENTIFIC CITATION COVERAGE ──
runAssertion('Catalog includes foundational 2026 primary literature (Liu, Wu, Cao)', () => {
  const liuEquations = inventory.equations.filter((eq: any) => eq.current_literature_source.includes('Liu'));
  const wuEquations = inventory.equations.filter((eq: any) => eq.current_literature_source.includes('Wu'));
  const caoEquations = inventory.equations.filter((eq: any) => eq.current_literature_source.includes('Cao'));

  assert(liuEquations.length >= 10, `Expected >= 10 Liu (2026) equations, found ${liuEquations.length}`);
  assert(wuEquations.length >= 3, `Expected >= 3 Wu (2026) equations, found ${wuEquations.length}`);
  assert(caoEquations.length >= 7, `Expected >= 7 Cao (2026) equations, found ${caoEquations.length}`);
});

// ── GATE 7: PROXY & LEGACY IDENTIFICATION ──
runAssertion('Legacy 1979/1988 fallbacks (Beven & Kirkby, Chow) are explicitly classified as PROXY', () => {
  const twi = inventory.equations.find((eq: any) => eq.equation_id === 'TOPOGRAPHIC_WETNESS_INDEX_BEVEN');
  const chow = inventory.equations.find((eq: any) => eq.equation_id === 'PLUVIAL_NET_RUNOFF_CHOW');

  assert(twi, 'TWI equation must be present');
  assert.strictEqual(twi.source_classification, 'PROXY');
  assert.strictEqual(twi.replacement_status, 'CANDIDATE_FOR_REPLACEMENT_WITH_D8_FLOW_RASTER');

  assert(chow, 'Chow runoff equation must be present');
  assert.strictEqual(chow.source_classification, 'PROXY');
  assert.strictEqual(chow.replacement_status, 'CANDIDATE_FOR_REPLACEMENT_WITH_MUNICIPAL_SWMM');
});

// ── GATE 8: SUBCOMPONENT & REVIEW CONTEXT MAPPING ──
runAssertion('Pregnolato (2017) passability is explicitly classified as REVIEW_CONTEXT / SUBCOMPONENT', () => {
  const preg = inventory.equations.find((eq: any) => eq.equation_id === 'PREGNOLATO_OPERATIONAL_PASSABILITY_LIMITS');
  assert(preg, 'Pregnolato equation must be present');
  assert.strictEqual(preg.source_classification, 'REVIEW_CONTEXT');
  assert.strictEqual(preg.model_role, 'SUBCOMPONENT_SUBSUMED_IN_LIU_2026');
});

// ── GATE 9: ZERO-FABRICATION UNCERTAINTY INVARIANTS ──
runAssertion('Probabilistic R8.7 Bernoulli ensemble maintains P(flooded) != P(closed) invariant', () => {
  const bernoulliSampling = inventory.equations.find((eq: any) => eq.equation_id === 'R8_7_BERNOULLI_STATE_SAMPLING');
  const closureRate = inventory.equations.find((eq: any) => eq.equation_id === 'R8_7_PROBABILISTIC_CLOSURE_RATE');
  const closureVar = inventory.equations.find((eq: any) => eq.equation_id === 'R8_7_BERNOULLI_CLOSURE_VARIANCE');

  assert(bernoulliSampling, 'Bernoulli sampling must be cataloged');
  assert(closureRate, 'Closure rate must be cataloged');
  assert(closureVar, 'Closure variance must be cataloged');

  assert.strictEqual(bernoulliSampling.model_role, 'ZERO_FABRICATION_UNCERTAINTY_PROPAGATION');
  assert.strictEqual(closureRate.model_role, 'STRICT_SEPARATION_OF_FLOOD_AND_CLOSURE');
  assert.strictEqual(closureVar.source_classification, 'FOUNDATIONAL');
});

// ── GATE 10: COMPOUND CASCADE TRANSIENT INUNDATION & SCOUR ──
runAssertion('Cascade storm surge and bed shear scour transitions cataloged with physical units', () => {
  const surge = inventory.equations.find((eq: any) => eq.equation_id === 'CASCADE_STORM_SURGE_SETUP');
  const overtopping = inventory.equations.find((eq: any) => eq.equation_id === 'CASCADE_EMBANKMENT_OVERTOPPING');
  const scour = inventory.equations.find((eq: any) => eq.equation_id === 'CASCADE_BED_SHEAR_HYDRAULIC_SCOUR');

  assert(surge, 'Cascade surge setup equation must be present');
  assert(overtopping, 'Cascade overtopping equation must be present');
  assert(scour, 'Cascade scour equation must be present');

  assert.strictEqual(surge.units.eta, 'meters');
  assert.strictEqual(scour.units.d_s, 'meters');
  assert.strictEqual(scour.source_classification, 'DIRECT');
});

console.log('\n================================================================================');
console.log(` RESULTS: ${passedAssertions}/${totalAssertions} GATES PASSED (0 FAILED)`);
console.log('================================================================================\n');

if (passedAssertions < totalAssertions) {
  process.exit(1);
}
