import assert from 'assert';
import path from 'path';
import fs from 'fs';
import { ObservationIngestionEngine } from './engine/observation/observation_ingestion_engine.js';
import { EmergencyServiceAreaEngine } from './engine/emergency/emergency_service_area_engine.js';
import { ScientificValidationEngine } from './engine/validation/scientific_validation_engine.js';
import { InterventionEffectEngine } from './engine/validation/intervention_effect_engine.js';

/* ══════════════════════════════════════════════════════════════════
   RESILIO CITY — STAGE R6 AUTOMATED VERIFICATION SUITE
   UI Architecture, Road-Context Feature Isolation, Navbar Cleanup,
   and Location Emergency UX Integrity
   ══════════════════════════════════════════════════════════════════ */

let passedCount = 0;
let failedCount = 0;

async function test(num: number, name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  ✓ Test ${num}: ${name}`);
    passedCount++;
  } catch (err: any) {
    console.error(`  ✗ Test ${num} FAILED: ${name}`);
    console.error(`    ${err.message}`);
    failedCount++;
  }
}

async function runStageR6TestSuite() {
  console.log('================================================================');
  console.log('🏛️ RESILIO CITY — STAGE R6 UI ARCHITECTURE & ROAD-CONTEXT SUITE');
  console.log('   Navbar Cleanup, Road-Context Isolation, Context Guards,');
  console.log('   and Location-Specific Emergency Routing Polish');
  console.log('================================================================\n');

  const frontendSrc = path.resolve('../frontend/src');
  const mapViewPath = path.join(frontendSrc, 'pages', 'MapView.tsx');
  const roadModalPath = path.join(frontendSrc, 'components', 'RoadModal.tsx');
  const sciValPanelPath = path.join(frontendSrc, 'components', 'ScientificValidationPanel.tsx');
  const emergPanelPath = path.join(frontendSrc, 'components', 'EmergencyRoutingPanel.tsx');
  const scopesPath = path.join(frontendSrc, 'utils', 'ui_architecture_scopes.ts');

  const mapViewCode = fs.readFileSync(mapViewPath, 'utf8');
  const roadModalCode = fs.readFileSync(roadModalPath, 'utf8');
  const sciValPanelCode = fs.readFileSync(sciValPanelPath, 'utf8');
  const emergPanelCode = fs.readFileSync(emergPanelPath, 'utf8');
  const scopesCode = fs.readFileSync(scopesPath, 'utf8');

  // ── AREA 1: GLOBAL NAVBAR & HUD CLEANUP (Tests 1–5) ──
  console.log('── AREA 1: GLOBAL NAVBAR & HUD CLEANUP (Tests 1–5) ──');

  await test(1, 'Scientific Validation button is strictly ABSENT from global navbar/HUD in MapView.tsx', () => {
    assert.strictEqual(mapViewCode.includes('id="btn-hud-scientific-validation"'), false, 'btn-hud-scientific-validation must be completely removed from MapView');
    assert.strictEqual(mapViewCode.includes('data-testid="btn-hud-scientific-validation"'), false, 'data-testid btn-hud-scientific-validation must not exist in MapView');
  });

  await test(2, 'Global showScientificValidation overlay modal is completely removed from MapView root', () => {
    assert.strictEqual(mapViewCode.includes('<ScientificValidationPanel'), false, 'ScientificValidationPanel must not be directly rendered as a global overlay in MapView');
  });

  await test(3, 'No road-specific analytical tools pollute the global top navbar', () => {
    const prohibitedNavbarStrings = [
      'id="btn-road-validation"',
      'id="btn-road-evidence"',
      'id="btn-road-timeline"',
      'id="btn-road-explainability"',
      'id="btn-road-condition"',
      'id="btn-hud-road-repair"'
    ];
    for (const s of prohibitedNavbarStrings) {
      assert.strictEqual(mapViewCode.includes(s), false, `Prohibited road-context button '${s}' found in MapView.tsx`);
    }
  });

  await test(4, 'UI scope architecture enforces strict boundaries between GLOBAL, CITY, and ROAD_CONTEXT', () => {
    assert.strictEqual(scopesCode.includes("scope: 'ROAD_CONTEXT'"), true, 'Scopes must define ROAD_CONTEXT');
    assert.strictEqual(scopesCode.includes('guardNavbarPlacement'), true, 'Scopes must define guardNavbarPlacement');
    assert.strictEqual(scopesCode.includes('FEATURE_SCOPE_REGISTRY'), true, 'FEATURE_SCOPE_REGISTRY must be declared');
  });

  await test(5, 'Legitimate global & city controls remain preserved in top navigation', () => {
    assert.strictEqual(mapViewCode.includes('btn-municipal-dashboard'), true, 'Municipal Twin dashboard button preserved');
    assert.strictEqual(mapViewCode.includes('btn-pothole-layer-toggle'), true, 'Pothole layer map toggle preserved');
    assert.strictEqual(mapViewCode.includes('btn-recommended-budget'), true, 'City budget optimizer button preserved');
  });

  // ── AREA 2: ROADMODAL AS SINGLE SOURCE OF TRUTH (Tests 6–10) ──
  console.log('\n── AREA 2: ROADMODAL AS SINGLE SOURCE OF TRUTH (Tests 6–10) ──');

  await test(6, 'RoadModal contains the dedicated Scientific Validation tab', () => {
    assert.strictEqual(roadModalCode.includes("id: 'validation'") && roadModalCode.includes('Scientific Validation'), true, 'RoadModal must contain validation tab');
  });

  await test(7, 'RoadModal embeds ScientificValidationPanel with full road context props', () => {
    assert.strictEqual(roadModalCode.includes('<ScientificValidationPanel'), true, 'RoadModal must embed ScientificValidationPanel');
    assert.strictEqual(roadModalCode.includes('isEmbedded={true}'), true, 'Must set isEmbedded={true}');
    assert.strictEqual(roadModalCode.includes('roadId='), true, 'Must propagate roadId');
    assert.strictEqual(roadModalCode.includes('cityId='), true, 'Must propagate cityId');
    assert.strictEqual(roadModalCode.includes('roadName='), true, 'Must propagate roadName');
  });

  await test(8, 'Scientific Validation entry point is singular (no duplicate global entry points)', () => {
    // Only RoadModal embeds ScientificValidationPanel
    const occurrences = (roadModalCode.match(/<ScientificValidationPanel/g) || []).length;
    assert.strictEqual(occurrences, 1, 'RoadModal must contain exactly 1 entry point for ScientificValidationPanel');
    const mapViewOccurrences = (mapViewCode.match(/<ScientificValidationPanel/g) || []).length;
    assert.strictEqual(mapViewOccurrences, 0, 'MapView must contain 0 global occurrences of ScientificValidationPanel');
  });

  await test(9, 'RoadModal groups road diagnostics logically without navbar sprawl', () => {
    const requiredModalTabs = ['stations', 'damagefusion', 'crosssection', 'timeline', 'observability', 'explainability', 'emergency', 'validation'];
    for (const tab of requiredModalTabs) {
      assert.strictEqual(roadModalCode.includes(`id: '${tab}'`), true, `RoadModal must contain tab '${tab}'`);
    }
  });

  await test(10, 'RoadModal passes corridorId and roadProperties to support deep diagnostics', () => {
    assert.strictEqual(roadModalCode.includes('corridorId={p.corridor_id}'), true, 'Must pass corridorId');
    assert.strictEqual(roadModalCode.includes('roadProperties={p}'), true, 'Must pass roadProperties');
  });

  // ── AREA 3: CONTEXT GUARDS & ROAD-AWARE VALIDATION (Tests 11–15) ──
  console.log('\n── AREA 3: CONTEXT GUARDS & ROAD-AWARE VALIDATION (Tests 11–15) ──');

  await test(11, 'ScientificValidationPanel enforces context guard when roadId or cityId is missing', () => {
    assert.strictEqual(sciValPanelCode.includes('if (!roadId || !cityId)'), true, 'Context guard must check !roadId || !cityId');
    assert.strictEqual(sciValPanelCode.includes('Select a road to inspect scientific validation.'), true, 'Context guard must show explicit prompt message');
    assert.strictEqual(sciValPanelCode.includes('id="scientific-validation-no-road-guard"'), true, 'Must render identifiable test guard element');
  });

  await test(12, 'ScientificValidationPanel header displays exact road name, road ID, and city', () => {
    assert.strictEqual(sciValPanelCode.includes('id="scientific-val-road-name"'), true, 'Header must display road name');
    assert.strictEqual(sciValPanelCode.includes('Road: {roadName'), true, 'Header must use roadName');
    assert.strictEqual(sciValPanelCode.includes('id="scientific-val-road-id"'), true, 'Header must display road ID');
    assert.strictEqual(sciValPanelCode.includes('Road ID: {roadId}'), true, 'Header must format Road ID');
    assert.strictEqual(sciValPanelCode.includes('id="scientific-val-city"'), true, 'Header must display city');
  });

  await test(13, 'ScientificValidationPanel separates ROAD-LEVEL (default) from CITY-LEVEL validation', () => {
    assert.strictEqual(sciValPanelCode.includes("const [validationScope, setValidationScope] = useState<'ROAD_LEVEL' | 'CITY_LEVEL' | 'PROVENANCE'>('ROAD_LEVEL');"), true, 'Default scope must be ROAD_LEVEL');
    assert.strictEqual(sciValPanelCode.includes('tab-scope-road-level'), true, 'Must have road-level tab');
    assert.strictEqual(sciValPanelCode.includes('tab-scope-city-level'), true, 'Must have city-level tab');
  });

  await test(14, 'Road without observations displays explicit NO ROAD OBSERVATIONS AVAILABLE banner', () => {
    assert.strictEqual(sciValPanelCode.includes('NO ROAD OBSERVATIONS AVAILABLE'), true, 'Must display explicit missing-observations notice');
    assert.strictEqual(sciValPanelCode.includes('DATA STATUS: <strong style={{ color: \'#38bdf8\' }}>MODEL-ONLY</strong>'), true, 'Must label MODEL-ONLY');
    assert.strictEqual(sciValPanelCode.includes('EVIDENCE STATUS: <strong style={{ color: \'#fbbf24\' }}>INSUFFICIENT_DATA</strong>'), true, 'Must label INSUFFICIENT_DATA');
  });

  await test(15, 'Sensor integrity enforces zero depth extrapolation when physical gauge is absent', () => {
    assert.strictEqual(sciValPanelCode.includes('DEPTH_NOT_MEASURED (Zero depth extrapolation from 2D images enforced)'), true, 'Must enforce zero depth extrapolation');
  });

  // ── AREA 4: EMERGENCY LOCATION UX POLISH (Tests 16–18) ──
  console.log('\n── AREA 4: EMERGENCY LOCATION UX POLISH (Tests 16–18) ──');

  await test(16, 'Emergency routing SnappedOrigin feedback card displays all 6 mandated fields', () => {
    assert.strictEqual(emergPanelCode.includes('id="origin-snapping-feedback-card"'), true, 'Feedback card must be identifiable');
    assert.strictEqual(emergPanelCode.includes('SELECTED ORIGIN'), true, 'Must display SELECTED ORIGIN');
    assert.strictEqual(emergPanelCode.includes('LATITUDE:'), true, 'Must display LATITUDE');
    assert.strictEqual(emergPanelCode.includes('LONGITUDE:'), true, 'Must display LONGITUDE');
    assert.strictEqual(emergPanelCode.includes('MATCHED ROAD:'), true, 'Must display MATCHED ROAD');
    assert.strictEqual(emergPanelCode.includes('SNAP DISTANCE:'), true, 'Must display SNAP DISTANCE');
    assert.strictEqual(emergPanelCode.includes('DATA STATUS:'), true, 'Must display DATA STATUS');
  });

  await test(17, 'Emergency routing supports both map-click origin and road-selection origin', () => {
    assert.strictEqual(emergPanelCode.includes("'MAP_CLICK'"), true, 'Supports MAP_CLICK');
    assert.strictEqual(emergPanelCode.includes("'ROAD_SELECTION'"), true, 'Supports ROAD_SELECTION');
    assert.strictEqual(emergPanelCode.includes("'SEARCHED_ADDRESS'"), true, 'Supports SEARCHED_ADDRESS');
    assert.strictEqual(emergPanelCode.includes("'COORDINATE_PAIR'"), true, 'Supports COORDINATE_PAIR');
  });

  await test(18, 'Speed attribution in emergency routing is explicitly marked STATIC SPEED (IRC:86)', () => {
    assert.strictEqual(emergPanelCode.includes('STATIC SPEED'), true, 'Must display STATIC SPEED');
  });

  // ── AREA 5: NO-FALLBACK & SCIENTIFIC BACKEND INTEGRITY (Tests 19–20) ──
  console.log('\n── AREA 5: NO-FALLBACK & SCIENTIFIC BACKEND INTEGRITY (Tests 19–20) ──');

  await test(19, 'Road validation endpoint returns corridor data for arbitrary city without Hyderabad fallback', () => {
    ObservationIngestionEngine.initialize();
    const coverage = ObservationIngestionEngine.getEvidenceCoverage('bengaluru');
    assert.strictEqual(coverage.city_id, 'bengaluru', 'Coverage city_id must match requested city');
    assert.strictEqual(coverage.total_observations > 0, true, 'Bengaluru observations must be populated');

    const mumbaiCov = ObservationIngestionEngine.getEvidenceCoverage('mumbai');
    assert.strictEqual(mumbaiCov.city_id, 'mumbai', 'Coverage city_id must match requested city');
  });

  await test(20, 'Intervention effect status semantics strictly enforce NOT_AVAILABLE when unobserved', () => {
    const unobservedEval = InterventionEffectEngine.evaluateIntervention('techno_hyderabad', 'HYD_NEW_CORRIDOR_99', 'MILL_AND_OVERLAY_40MM', 45.0);
    assert.strictEqual(unobservedEval.effect_status, 'NOT_AVAILABLE', 'Unobserved corridor must return NOT_AVAILABLE');
    assert.strictEqual(unobservedEval.observed_effect, null, 'Unobserved post repair effect must be null');
    assert.strictEqual(unobservedEval.is_empirical_evidence_present, false, 'Empirical evidence present must be false');
  });

  console.log('\n================================================================');
  if (failedCount === 0) {
    console.log(`🎉 ALL ${passedCount} / ${passedCount + failedCount} TESTS PASSED CLEANLY!`);
    console.log('   Stage R6 UI Architecture, Road-Context Feature Isolation,');
    console.log('   and Navbar Cleanup Fully Verified.');
  } else {
    console.log(`❌ ${failedCount} TESTS FAILED out of ${passedCount + failedCount}.`);
  }
  console.log('================================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runStageR6TestSuite().catch(err => {
  console.error('Unhandled suite error:', err);
  process.exit(1);
});
