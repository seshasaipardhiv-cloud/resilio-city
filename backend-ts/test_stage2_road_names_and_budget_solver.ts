/**
 * STAGE 2 — Universal Road Names, Road Search & Budget Optimization Test Suite
 * Validates: Section 44 Road Name Priority, Zero Fabrication, Provenance Audit,
 * ₹0 to ₹10,000 Cr Range, Integer INR Math, Target-Risk Solver (Mode B),
 * Frontier Curve & Complete Recovery Budget.
 */

import { RoadNameResolver } from './engine/road_name_resolver.js';
import { CityRoadSearchIndex } from './engine/road_search_index.js';
import { BudgetRecommendationEngine } from './engine/budget_recommendation_engine.js';
import { CitySnapshotService } from './engine/city_snapshot_service.js';
import { CityRegistry } from './engine/city_registry.js';

let passedTests = 0;
let totalTests = 0;

function assert(condition: boolean, msg: string) {
  totalTests++;
  if (!condition) {
    console.error(`❌ FAIL [Test ${totalTests}]: ${msg}`);
    throw new Error(`Assertion failed: ${msg}`);
  }
  passedTests++;
  console.log(`✅ PASS [Test ${totalTests}]: ${msg}`);
}

async function runStage2RoadAndBudgetTests() {
  console.log('══════════════════════════════════════════════════════════════════');
  console.log('🛣️ STAGE 2 ROAD NAMES, SEARCH & BUDGET OPTIMIZER TEST SUITE');
  console.log('══════════════════════════════════════════════════════════════════\n');

  // Test 1: Section 44 Priority Hierarchy Resolution
  console.log('--- TEST 1: Section 44 Road Name Priority Resolution ---');
  // (a) Google Authorized priority
  const googleTags = {
    google_name: 'Dr. A.S. Rao Nagar Main Road',
    name: 'AS Rao Nagar Road',
    highway: 'secondary'
  };
  const resGoogle = RoadNameResolver.resolveRoadName(googleTags);
  assert(resGoogle.name === 'Dr. A.S. Rao Nagar Main Road', 'Google authorized name takes precedence over OSM name');
  assert(resGoogle.name_source === 'GOOGLE', 'Name source correctly marked as GOOGLE');

  // (b) Official Government Name
  const govTags = {
    official_name: 'National Highway 44 (Hyderabad Bypass)',
    name: 'NH44',
    highway: 'trunk'
  };
  const resGov = RoadNameResolver.resolveRoadName(govTags);
  assert(resGov.name === 'National Highway 44 (Hyderabad Bypass)', 'Official government name preferred when Google absent');
  assert(resGov.name_source === 'GOVERNMENT', 'Name source correctly marked as GOVERNMENT');

  // (c) Localized names (name:en)
  const localTags = {
    'name:en': 'Tank Bund Road',
    highway: 'primary'
  };
  const resLocal = RoadNameResolver.resolveRoadName(localTags);
  assert(resLocal.name === 'Tank Bund Road', 'name:en resolved correctly');
  assert(resLocal.name_source === 'OSM', 'OSM source correctly captured');

  // (d) Route ref fallback
  const refTags = {
    ref: 'SH-1',
    highway: 'primary'
  };
  const resRef = RoadNameResolver.resolveRoadName(refTags);
  assert(resRef.name === 'SH-1', 'Route reference used when name absent');
  assert(resRef.name_source === 'ROUTE_REF', 'Marked as ROUTE_REF');

  // (e) Authoritative Unnamed Road fallback
  const unnamedTags = {
    highway: 'residential'
  };
  const resUnnamed = RoadNameResolver.resolveRoadName(unnamedTags);
  assert(resUnnamed.name === 'Unnamed Road', 'Unlabeled road falls back to "Unnamed Road"');
  assert(resUnnamed.is_named === false, 'is_named is false for Unnamed Road');
  assert(resUnnamed.name_source === 'NONE', 'name_source is NONE');

  // Test 2: Strict Zero Fabrication
  console.log('\n--- TEST 2: Strict Zero Fabrication Guarantee ---');
  const syntheticCases = [
    'Corridor (edge_12345)',
    'way_999888',
    'Municipal Corridor',
    'edge_4455',
    '123456789'
  ];
  for (const syn of syntheticCases) {
    const isSynthetic = RoadNameResolver.isSyntheticOrPlaceholder(syn);
    assert(isSynthetic, `Correctly identified synthetic/placeholder: "${syn}"`);
    const resolved = RoadNameResolver.resolveRoadName({ name: syn });
    assert(resolved.name === 'Unnamed Road', `Synthetic placeholder "${syn}" replaced with "Unnamed Road"`);
  }

  // Test 3: Whole-Network Road Name Coverage Audit
  console.log('\n--- TEST 3: Whole-Network Road Name Coverage Audit ---');
  const testEdges: any[] = [
    { id: 'e1', road_name: 'MG Road', is_named: true },
    { id: 'e2', road_name: 'Resilience Express', is_named: true },
    { id: 'e3', road_name: 'Unnamed Road', is_named: false },
    { id: 'e4', road_name: 'Station Road', is_named: true }
  ];
  const audit = RoadNameResolver.auditRoadNameCoverage(testEdges);
  assert(audit.total_roads === 4, 'Audit counted 4 roads');
  assert(audit.named_roads === 3, 'Audit counted 3 named roads');
  assert(audit.unnamed_roads === 1, 'Audit counted 1 unnamed road');
  assert(audit.coverage_percentage === 75.0, 'Coverage percentage is exactly 75.0%');

  // Test 4: City Road Search Index (Exact, Prefix, Substring, Fuzzy)
  console.log('\n--- TEST 4: City Road Search Index & Matching ---');
  const searchIndex = new CityRoadSearchIndex('test_city', '1.0.0');
  searchIndex.buildFromEdges([
    { id: 'r1', road_name: 'Outer Ring Road', road_class: 'motorway', rci: 90, failure_probability: 0.05, boundary_status: 'INSIDE', polyline: [[78.4, 17.4], [78.5, 17.5]] },
    { id: 'r2', road_name: 'Inner Ring Road', road_class: 'trunk', rci: 80, failure_probability: 0.15, boundary_status: 'INSIDE', polyline: [[78.42, 17.42], [78.45, 17.45]] },
    { id: 'r3', road_name: 'Banjara Hills Road Number 1', road_class: 'secondary', rci: 75, failure_probability: 0.2, boundary_status: 'INSIDE', polyline: [[78.41, 17.41], [78.43, 17.43]] },
    { id: 'r4', road_name: 'Unnamed Road', road_class: 'residential', rci: 70, failure_probability: 0.1, boundary_status: 'INSIDE', polyline: [[78.44, 17.44], [78.45, 17.45]] }
  ]);

  // Exact / Prefix match
  const exactRes = searchIndex.search('Outer Ring Road');
  assert(exactRes.length > 0 && exactRes[0]!.road_id === 'r1', 'Exact match returns Outer Ring Road at rank 1');

  // Substring match
  const subRes = searchIndex.search('Ring');
  assert(subRes.length >= 2, 'Substring match "Ring" finds both Outer and Inner Ring Roads');

  // Fuzzy match with minor typo
  const fuzzyRes = searchIndex.search('Banajara');
  assert(fuzzyRes.length > 0 && fuzzyRes[0]!.road_id === 'r3', 'Fuzzy match handles typo "Banajara" -> Banjara Hills');

  // Test 5: Budget Range Expansion (₹0 to ₹10,000 Cr)
  console.log('\n--- TEST 5: Budget Cap Expansion to ₹10,000 Crore ---');
  assert(BudgetRecommendationEngine.MAX_BUDGET_CAP_INR === 100_000_000_000, 'Budget cap must be exactly 100,000,000,000 INR (₹10,000 Cr)');
  assert(BudgetRecommendationEngine.MIN_BUDGET_CAP_INR === 0, 'Min budget cap must be 0 INR');

  // Test 6: Integer Arithmetic Enforcement (No floating-point pennies)
  console.log('\n--- TEST 6: Integer Arithmetic Financial Ledgers ---');
  const sampleCandidatePool: any[] = [
    { id: 'c1', road_name: 'Arterial Corridor 1', highway_class: 'motorway', length_meters: 5000, lanes: 4, rci: 40, failure_probability: 0.8, boundary_status: 'INSIDE' },
    { id: 'c2', road_name: 'Primary Arterial 2', highway_class: 'primary', length_meters: 3000, lanes: 4, rci: 45, failure_probability: 0.7, boundary_status: 'INSIDE' },
    { id: 'c3', road_name: 'Secondary Avenue 3', highway_class: 'secondary', length_meters: 2000, lanes: 2, rci: 50, failure_probability: 0.6, boundary_status: 'INSIDE' },
    { id: 'c4', road_name: 'Collector Street 4', highway_class: 'tertiary', length_meters: 1000, lanes: 2, rci: 60, failure_probability: 0.4, boundary_status: 'INSIDE' }
  ];

  const evalCandidates = BudgetRecommendationEngine.evaluateAllCorridors(sampleCandidatePool, 'flood');
  for (const c of evalCandidates) {
    assert(Number.isInteger(c.repair_cost_inr), `Repair cost for ${c.id} must be an integer INR (got ${c.repair_cost_inr})`);
    assert(typeof c.why_ranked === 'string' && c.why_ranked.length > 0, `Candidate ${c.id} has transparent why_ranked justification`);
  }

  // Test 7: Universal RepairPriorityScore Prioritizing Arterials
  console.log('\n--- TEST 7: Universal RepairPriorityScore Arterial Prioritization ---');
  // Motorway / Primary should score higher priority than tertiary under similar risk
  const motorwayCand = evalCandidates.find(c => c.id === 'c1')!;
  const tertiaryCand = evalCandidates.find(c => c.id === 'c4')!;
  assert(motorwayCand.priority_score > tertiaryCand.priority_score,
    `Motorway priority score (${motorwayCand.priority_score}) > Tertiary priority score (${tertiaryCand.priority_score})`);

  // Test 8: Target-Risk Level Solver (Mode B: 50%, 40%, 30%, 20%, 10%, 5%)
  console.log('\n--- TEST 8: Target-Risk Solver (Mode B) Monotonic Search ---');
  const targetLevels = [50, 40, 30, 20, 10, 5];
  let prevRequiredBudget = 0;

  for (const tgt of targetLevels) {
    const sol = BudgetRecommendationEngine.solveTargetRisk(evalCandidates, sampleCandidatePool, tgt);
    assert(sol.target_risk_pct === tgt, `Target risk pct set to ${tgt}`);
    assert(typeof sol.recommended_budget_inr === 'number', `Computed integer INR budget for ${tgt}%`);
    assert(Number.isInteger(sol.recommended_budget_inr), `Budget is integer INR: ${sol.recommended_budget_inr}`);
    assert(sol.predicted_residual_risk_pct <= tgt || !sol.is_achievable, `Predicted residual risk (${sol.predicted_residual_risk_pct}%) meets target (<= ${tgt}%) or flagged unachievable`);
    // More stringent targets (lower residual risk) require equal or more budget
    assert(sol.recommended_budget_inr >= prevRequiredBudget, `Stricter target ${tgt}% requires >= budget than previous (${sol.recommended_budget_inr} >= ${prevRequiredBudget})`);
    prevRequiredBudget = sol.recommended_budget_inr;
    console.log(`  Target <= ${tgt}%: Requires ₹${sol.recommended_budget_cr} Cr (${sol.corridors_repaired_count} corridors repaired, predicted risk: ${sol.predicted_residual_risk_pct}%, achievable: ${sol.is_achievable})`);
  }

  // Test 9: Budget Frontier Curve & Diminishing Returns Knee Detection
  console.log('\n--- TEST 9: Budget Frontier Curve & Diminishing Returns Knee ---');
  const frontier = BudgetRecommendationEngine.computeBudgetFrontier(evalCandidates, sampleCandidatePool);
  assert(frontier.length > 5, `Budget frontier generated ${frontier.length} evaluation points`);
  assert(frontier[0]!.budget_cr === 0, 'First frontier point is ₹0 Cr baseline');
  assert(frontier[frontier.length - 1]!.budget_cr === 10000, 'Final frontier point reaches ₹10,000 Cr cap');

  // Verify monotonic risk reduction (or equal) along budget curve
  for (let i = 1; i < frontier.length; i++) {
    assert(frontier[i]!.residual_risk_pct <= frontier[i - 1]!.residual_risk_pct + 0.001,
      `Frontier curve must be monotonically non-increasing at index ${i}`);
  }

  // Test 10: Complete Disaster Recovery Budget
  console.log('\n--- TEST 10: Complete Disaster Recovery Budget Calculation ---');
  const recovery = BudgetRecommendationEngine.calculateCompleteDisasterRecoveryBudget(evalCandidates);
  assert(recovery.eligible_damaged_corridors === evalCandidates.length, 'All damaged corridors evaluated for complete recovery');
  assert(recovery.total_disaster_recovery_budget_inr > 0, `Total recovery budget is positive (₹${recovery.total_disaster_recovery_budget_cr} Cr)`);
  assert(Number.isInteger(recovery.total_disaster_recovery_budget_inr), 'Total recovery budget is integer INR');

  // Test 11: Real Municipal City Test (Hyderabad Full Network)
  console.log('\n--- TEST 11: Real City Full Network Evaluation (Hyderabad) ---');
  const hydSnapshot = CitySnapshotService.getSimulationGraph('techno_hyderabad')!;
  const fullRec = BudgetRecommendationEngine.evaluateBudgetRecommendation(
    'techno_hyderabad',
    hydSnapshot.version,
    hydSnapshot.edges,
    'flood'
  );
  assert(fullRec.status === 'SUCCESS', 'Full budget evaluation succeeded');
  assert(fullRec.total_eligible_roads === hydSnapshot.edges.length, `Evaluated all ${hydSnapshot.edges.length} corridors`);
  assert(fullRec.budget_frontier.length >= 10, 'Frontier curve computed for full city');
  assert(typeof fullRec.diminishing_returns_knee.statement === 'string', 'Generated diminishing returns knee statement');
  assert(typeof fullRec.target_risk_solutions['target_20']?.recommended_budget_cr === 'number', 'Target 20% residual risk solution computed');
  console.log(`  ✓ Hyderabad Complete: ${fullRec.total_eligible_roads} roads, Baseline Risk: ${fullRec.baseline_residual_risk_pct}%, Knee: ₹${fullRec.diminishing_returns_knee.budget_cr} Cr (${fullRec.diminishing_returns_knee.residual_risk_pct}% risk)`);

  console.log('\n══════════════════════════════════════════════════════════════════');
  console.log(`🎉 ALL ${passedTests}/${totalTests} STAGE 2 ROAD NAME & BUDGET TESTS PASSED!`);
  console.log('══════════════════════════════════════════════════════════════════\n');
}

runStage2RoadAndBudgetTests().catch(err => {
  console.error('\n❌ STAGE 2 ROAD & BUDGET TEST RUNNER FAILED:', err);
  process.exit(1);
});
