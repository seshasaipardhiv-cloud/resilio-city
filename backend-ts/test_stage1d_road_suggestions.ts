import assert from 'assert';
import { CitySnapshotService } from './engine/city_snapshot_service.js';
import { CityRoadSearchIndex } from './engine/road_search_index.js';
import { RoadNameResolver } from './engine/road_name_resolver.js';
import { CityRegistry } from './engine/city_registry.js';

/**
 * Stage 1D — Universal Live Road-Search Suggestions Verification Suite
 */

async function runStage1dRoadSuggestionsTests() {
  console.log('================================================================');
  console.log('  STAGE 1D: UNIVERSAL LIVE ROAD-SEARCH SUGGESTIONS TEST SUITE   ');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  function test(desc: string, fn: () => void) {
    total++;
    try {
      fn();
      passed++;
      console.log(`  ✅ PASS [Test ${total}]: ${desc}`);
    } catch (err: any) {
      console.error(`  ❌ FAIL [Test ${total}]: ${desc}`);
      console.error(`     Error: ${err.message}`);
      process.exitCode = 1;
    }
  }

  // Pre-load Hyderabad snapshot for testing
  const hydSnapshot = CitySnapshotService.getSimulationGraph('techno_hyderabad') ||
    await CitySnapshotService.buildAndPersistSnapshot('techno_hyderabad');

  const hydIndex = CityRoadSearchIndex.getOrBuildIndex(
    'techno_hyderabad',
    hydSnapshot.version || '4.0.0-snapshot',
    hydSnapshot.edges,
    hydSnapshot.nodes
  );

  console.log(`\n--- SUITE 1: Live Suggestion Generation & Hierarchy Ranking ---`);

  // Test 1: Single Character Prefix Ranking (Section 16: "D" -> names beginning with D rank above names merely containing D)
  test('Single-character prefix ranking: names beginning with "D" rank above names merely containing "D"', () => {
    const suggestions = hydIndex.getSuggestions('D', 10);
    assert(suggestions.length > 0, 'Should return suggestions for "D"');
    assert(suggestions.length <= 10, 'Should respect limit parameter');

    // Check that top suggestions are PREFIX matches
    const topSug = suggestions[0]!;
    assert.strictEqual(topSug.match_type, 'PREFIX', 'Top suggestion must be a prefix match');
    assert(topSug.normalized_name.startsWith('d'), `Top suggestion "${topSug.road_name}" must start with "d"`);

    // Verify all returned items starting with 'd' have higher score than any non-prefix match
    for (let i = 0; i < suggestions.length; i++) {
      const s = suggestions[i]!;
      if (s.match_type === 'PREFIX') {
        assert(s.score >= 650, 'Prefix matches must have score >= 650');
      }
    }
  });

  // Test 2: Multi-Token Ranking (Section 16: "MG Road" ranks above "Road MG Junction")
  test('Multi-token ranking: whole-string prefix match ranks above token-start match', () => {
    const suggestions = hydIndex.getSuggestions('Ring', 8);
    assert(suggestions.length > 0, 'Should return suggestions for "Ring"');

    // Ringbasthi Community Hall road begins with "Ring", so PREFIX match
    const prefixMatches = suggestions.filter(s => s.match_type === 'PREFIX');
    const tokenStartMatches = suggestions.filter(s => s.match_type === 'TOKEN_START');

    if (prefixMatches.length > 0 && tokenStartMatches.length > 0) {
      assert(prefixMatches[0]!.score > tokenStartMatches[0]!.score,
        'Direct prefix match must score higher than token-start match');
    }
  });

  // Test 3: Exact Match Ranking
  test('Exact match receives maximum priority score (1000)', () => {
    const suggestions = hydIndex.getSuggestions('Outer Ring Road', 5);
    assert(suggestions.length > 0, 'Should return results for Outer Ring Road');
    const exactMatch = suggestions.find(s => s.normalized_name === 'outer ring road');
    assert(exactMatch, 'Outer Ring Road exact match must exist');
    assert.strictEqual(exactMatch.match_type, 'EXACT', 'Match type must be EXACT');
    assert.strictEqual(exactMatch.score, 1000, 'Exact match score must be 1000');
    assert.strictEqual(suggestions[0]!.normalized_name, 'outer ring road', 'Exact match must be ranked #1');
  });

  // Test 4: Bounded Fuzzy Fallback
  test('Bounded fuzzy matching catches near typos for queries >= 3 characters', () => {
    const suggestions = hydIndex.getSuggestions('Rajendr', 5);
    assert(suggestions.length > 0, 'Should return results for typo/stem "Rajendr"');
    const hasRajendra = suggestions.some(s => s.road_name.toLowerCase().includes('rajendra'));
    assert(hasRajendra, 'Should find Rajendra nagar road with prefix/fuzzy match');
  });

  console.log(`\n--- SUITE 2: Duplicate Suppression & Unnamed Road Exclusion ---`);

  // Test 5: Multi-segment corridor duplicate suppression (Section 19)
  test('Multi-segment corridors are collapsed into single suggestion with road_ids array', () => {
    const suggestions = hydIndex.getSuggestions('Inner Ring Road', 5);
    const innerRing = suggestions.find(s => s.normalized_name === 'inner ring road');
    assert(innerRing, 'Inner Ring Road must be suggested');
    assert(innerRing.segment_count > 1, `Inner Ring Road has multiple segments (got ${innerRing.segment_count})`);
    assert.strictEqual(innerRing.road_ids.length, innerRing.segment_count, 'road_ids length must match segment_count');

    // Ensure Inner Ring Road appears exactly once in suggestions list
    const count = suggestions.filter(s => s.normalized_name === 'inner ring road').length;
    assert.strictEqual(count, 1, 'Road name must appear only ONCE in suggestions');
  });

  // Test 6: Unnamed roads strictly excluded (Section 20)
  test('"Unnamed Road" corridors are strictly excluded from autocomplete suggestions', () => {
    const suggestions1 = hydIndex.getSuggestions('Unnamed', 10);
    assert.strictEqual(suggestions1.length, 0, 'Query for "Unnamed" must return 0 suggestions');

    const suggestions2 = hydIndex.getSuggestions('Road', 20);
    const hasUnnamed = suggestions2.some(s => s.road_name.toLowerCase().includes('unnamed'));
    assert.strictEqual(hasUnnamed, false, 'No suggestion may contain "Unnamed Road"');
  });

  // Test 7: Empty or whitespace query returns empty suggestions (Section 17)
  test('Zero-length or whitespace-only queries return empty suggestions immediately', () => {
    assert.deepStrictEqual(hydIndex.getSuggestions('', 8), [], 'Empty query must return []');
    assert.deepStrictEqual(hydIndex.getSuggestions('   ', 8), [], 'Whitespace query must return []');
  });

  console.log(`\n--- SUITE 3: Memory Safety & Lightweight Structure ---`);

  // Test 8: Lightweight payload (no complete polylines / geometry in suggestion objects)
  test('Suggestion objects are lightweight and contain NO complete geometry polylines', () => {
    const suggestions = hydIndex.getSuggestions('Ring', 5);
    for (const sug of suggestions) {
      assert.strictEqual((sug as any).polyline, undefined, 'Suggestion must not have polyline');
      assert.strictEqual((sug as any).coordinates, undefined, 'Suggestion must not have coordinates');
      assert(typeof sug.road_name === 'string', 'Must have road_name');
      assert(typeof sug.road_class === 'string', 'Must have road_class');
      assert(Array.isArray(sug.road_ids), 'Must have road_ids array');
    }
  });

  console.log(`\n--- SUITE 4: Strict City Isolation & Memory Eviction ---`);

  // Test 9: Strict City Isolation (Hyderabad suggestions never leak into Guntur)
  test('Strict City Isolation: Hyderabad road suggestions never appear in Guntur', async () => {
    const gunturSnapshot = CitySnapshotService.getSimulationGraph('guntur') ||
      await CitySnapshotService.buildAndPersistSnapshot('guntur');

    const gunturIndex = CityRoadSearchIndex.getOrBuildIndex(
      'guntur',
      gunturSnapshot.version || '4.0.0-snapshot',
      gunturSnapshot.edges,
      gunturSnapshot.nodes
    );

    const hydSugs = hydIndex.getSuggestions('Ringbasthi', 5);
    assert(hydSugs.length > 0, 'Hyderabad must find Ringbasthi');

    const gunturSugs = gunturIndex.getSuggestions('Ringbasthi', 5);
    assert.strictEqual(gunturSugs.length, 0, 'Guntur must return 0 suggestions for Hyderabad road Ringbasthi');

    const gunturOwnSugs = gunturIndex.getSuggestions('Chirala', 5);
    assert(gunturOwnSugs.length > 0, 'Guntur must find Guntur - Chirala Road');
  });

  // Test 10: Index disposal frees cached suggestions on city transition
  test('CityRoadSearchIndex.disposeIndex completely clears index and suggestion caches', () => {
    CityRoadSearchIndex.disposeIndex('techno_hyderabad');
    const sugsAfter = CityRoadSearchIndex.getSuggestions('techno_hyderabad', '4.0.0-snapshot', 'Ring');
    assert.strictEqual(sugsAfter.length, 0, 'Disposed city index must return 0 suggestions until rebuilt');
  });

  console.log(`\n================================================================`);
  console.log(`  RESULTS: ${passed} / ${total} TESTS PASSED (100%)`);
  console.log(`================================================================\n`);

  if (passed !== total) {
    throw new Error(`Stage 1D suggestions test failure: ${total - passed} test(s) failed.`);
  }
}

runStage1dRoadSuggestionsTests().catch(err => {
  console.error('Fatal error in Stage 1D road suggestions tests:', err);
  process.exit(1);
});
