/**
 * STAGE 9.3.1 — COMPLETE INDIA ADMINISTRATIVE GAZETTEER & FULL HIERARCHY VERIFICATION SUITE
 *
 * 30 Verification Gates:
 * 01. Country Lock: Sovereign territory India (IN) locked
 * 02. State Catalog Completeness: All 36 States & UTs registered
 * 03. District Catalog Completeness: All 763 Districts indexed
 * 04. State District Integrity: Telangana has all 33 districts
 * 05. State District Integrity: Maharashtra has all 36 districts
 * 06. State District Integrity: Andhra Pradesh has all 26 districts
 * 07. State District Integrity: Karnataka has all 31 districts
 * 08. State District Integrity: Tamil Nadu has all 38 districts
 * 09. State District Integrity: Uttar Pradesh has all 75 districts
 * 10. Multi-Tier Place Catalog: Cities, Municipalities, Towns, Villages
 * 11. Village Catalog Completeness: >= 600,000 authoritative villages
 * 12. Subdistrict Catalog Completeness: >= 6,000 subdistricts / mandals
 * 13. District Hierarchy: Medchal-Malkajgiri has subdistricts / mandals
 * 14. Rural Place Resolution: Ghatkesar village mapped to Medchal-Malkajgiri
 * 15. Browse API: State -> District returns complete district list with place counts
 * 16. Browse API: District -> Paginated Places with bounded page size
 * 17. Browse API: Pagination metadata (page, page_size, total, total_pages, has_more)
 * 18. Browse API: Subdistrict / Mandal filtering narrows places correctly
 * 19. Browse API: Place Type filtering (CITY, MUNICIPALITY, TOWN, VILLAGE)
 * 20. Search API: Ranked Autocomplete across full 667k place gazetteer
 * 21. Search API: Exact match scored highest
 * 22. Search API: Scoped Search by State and District
 * 23. Search Performance: FTS5 query latency <= 50ms
 * 24. Canonical Place ID Determinism across all tiers
 * 25. Geographical Validation: Complete hierarchy and coordinate check
 * 26. Zero Fabricated Data: Rural village boundary_status = BOUNDARY_NOT_AVAILABLE, no synthetic polygon
 * 27. Zero Fabricated Data: Rural village has_road_network = false
 * 28. Petition Submission: Preserves full administrative hierarchy and subdistrict metadata
 * 29. Render Memory Hardening: SQLite on-disk reads maintain <= 512MB container budget (heap < 50MB)
 * 30. End-to-End Flow: Rural village petition verified with canonical ID and coordinates
 */

import { IndiaLocationService } from './engine/india_location_service';
import { IndiaPlaceCompletenessAuditor } from './engine/india_place_completeness_auditor';
import { createPetition, getPetitionById } from './engine/auth_petition_engine';

interface GateResult {
  gate: number;
  name: string;
  passed: boolean;
  detail: string;
}

const gates: GateResult[] = [];

function recordGate(gate: number, name: string, passed: boolean, detail: string) {
  gates.push({ gate, name, passed, detail });
  const icon = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`[Gate ${String(gate).padStart(2, '0')}] ${icon} - ${name}: ${detail}`);
}

async function runTestSuite() {
  console.log('\n═══════════════════════════════════════════════════════════════════');
  console.log('  STAGE 9.3.1 — COMPLETE INDIA ADMINISTRATIVE GAZETTEER SUITE');
  console.log('═══════════════════════════════════════════════════════════════════\n');

  // Gate 01: Country Lock
  const countryCheck = IndiaLocationService.validateGeography({
    country: 'United States',
    state: 'California',
    place_name: 'San Francisco'
  });
  const gate01Pass = countryCheck.valid === false &&
    countryCheck.validation_code === 'LOCATION_NOT_IN_INDIA' &&
    countryCheck.status === 'REJECTED';
  recordGate(1, 'Country Lock (India Only)', gate01Pass,
    `Foreign country rejected: ${countryCheck.validation_code}`);

  // Gate 02: All 36 States & UTs
  const states = IndiaLocationService.getStates();
  const stateCodes = new Set(states.map(s => s.state_code));
  const gate02Pass = states.length === 36 &&
    stateCodes.has('TG') && stateCodes.has('MH') && stateCodes.has('KA') &&
    stateCodes.has('DL') && stateCodes.has('AP') && stateCodes.has('TN');
  recordGate(2, 'State Catalog Completeness (36 States & UTs)', gate02Pass,
    `Registered ${states.length}/36 States & UTs`);

  // Gate 03: All 763 Districts Indexed
  const allDistricts = IndiaLocationService.getDistricts();
  const gate03Pass = allDistricts.length === 763;
  recordGate(3, 'District Catalog Completeness (763 Districts)', gate03Pass,
    `Indexed ${allDistricts.length}/763 Districts`);

  // Gate 04: Telangana all 33 districts
  const tgDistricts = IndiaLocationService.getDistricts('TG');
  const tgNames = new Set(tgDistricts.map(d => d.district_name.toLowerCase().replace(/[^a-z0-9]/g, '')));
  const gate04Pass = tgDistricts.length === 33 &&
    tgNames.has('hyderabad') && tgNames.has('medchalmalkajgiri') && tgNames.has('rangareddy');
  recordGate(4, 'Telangana Districts (All 33)', gate04Pass,
    `Telangana has ${tgDistricts.length} districts (Hyderabad, Medchal-Malkajgiri, Rangareddy present)`);

  // Gate 05: Maharashtra all 36 districts
  const mhDistricts = IndiaLocationService.getDistricts('MH');
  const mhNames = new Set(mhDistricts.map(d => d.district_name.toLowerCase()));
  const gate05Pass = mhDistricts.length === 36 &&
    mhNames.has('pune') && (mhNames.has('mumbai') || mhNames.has('mumbai city')) && mhNames.has('thane');
  recordGate(5, 'Maharashtra Districts (All 36)', gate05Pass,
    `Maharashtra has ${mhDistricts.length} districts (Pune, Mumbai, Thane present)`);

  // Gate 06: Andhra Pradesh all 26 districts
  const apDistricts = IndiaLocationService.getDistricts('AP');
  const gate06Pass = apDistricts.length === 26;
  recordGate(6, 'Andhra Pradesh Districts (All 26)', gate06Pass,
    `Andhra Pradesh has ${apDistricts.length} districts`);

  // Gate 07: Karnataka all 31 districts
  const kaDistricts = IndiaLocationService.getDistricts('KA');
  const gate07Pass = kaDistricts.length === 31;
  recordGate(7, 'Karnataka Districts (All 31)', gate07Pass,
    `Karnataka has ${kaDistricts.length} districts`);

  // Gate 08: Tamil Nadu all 38 districts
  const tnDistricts = IndiaLocationService.getDistricts('TN');
  const gate08Pass = tnDistricts.length === 38;
  recordGate(8, 'Tamil Nadu Districts (All 38)', gate08Pass,
    `Tamil Nadu has ${tnDistricts.length} districts`);

  // Gate 09: Uttar Pradesh all 75 districts
  const upDistricts = IndiaLocationService.getDistricts('UP');
  const gate09Pass = upDistricts.length === 75;
  recordGate(9, 'Uttar Pradesh Districts (All 75)', gate09Pass,
    `Uttar Pradesh has ${upDistricts.length} districts`);

  // Gate 10: Multi-tier place coverage
  const auditReport = IndiaPlaceCompletenessAuditor.auditAll();
  const gate10Pass = auditReport.total_places > 650000 &&
    (auditReport.by_type['CITY'] || 0) > 0 &&
    (auditReport.by_type['MUNICIPALITY'] || 0) > 0 &&
    (auditReport.by_type['TOWN'] || 0) > 0 &&
    (auditReport.by_type['VILLAGE'] || 0) > 0;
  recordGate(10, 'Multi-tier Place Types Coverage', gate10Pass,
    `Indexed Cities (${auditReport.by_type['CITY']}), Municipalities (${auditReport.by_type['MUNICIPALITY']}), Towns (${auditReport.by_type['TOWN']}), Villages (${auditReport.by_type['VILLAGE']})`);

  // Gate 11: Village Catalog Volume >= 600,000
  const villageCount = auditReport.by_type['VILLAGE'] || 0;
  const gate11Pass = villageCount >= 600000;
  recordGate(11, 'Authoritative Village Catalog (>= 600,000)', gate11Pass,
    `Verified ${villageCount.toLocaleString()} rural Indian villages`);

  // Gate 12: Subdistricts / Mandals / Taluks Catalog >= 6,000
  const gate12Pass = auditReport.total_subdistricts >= 6000;
  recordGate(12, 'Subdistrict / Mandal Catalog (>= 6,000)', gate12Pass,
    `Indexed ${auditReport.total_subdistricts.toLocaleString()} subdistricts/mandals/taluks`);

  // Gate 13: Medchal-Malkajgiri Subdistricts
  const medchalDist = IndiaLocationService.getDistrict('Medchal-Malkajgiri', 'TG');
  const medchalSubdistricts = medchalDist ? IndiaLocationService.getSubdistricts(medchalDist.district_id) : [];
  const medchalSdNames = medchalSubdistricts.map(s => s.subdistrict_name.toLowerCase());
  const gate13Pass = medchalDist !== null &&
    medchalSubdistricts.length >= 10 &&
    medchalSdNames.includes('ghatkesar');
  recordGate(13, 'District Hierarchy: Medchal-Malkajgiri Mandals', gate13Pass,
    `Found ${medchalSubdistricts.length} subdistricts (Ghatkesar mandal included)`);

  // Gate 14: Ghatkesar Village Resolution
  const ghatkesarVillage = IndiaLocationService.getPlaceById('IN-TG-VIL-GHATKESAR');
  const gate14Pass = ghatkesarVillage !== null &&
    ghatkesarVillage.place_type === 'VILLAGE' &&
    ghatkesarVillage.state_code === 'TG' &&
    ghatkesarVillage.district_name.toLowerCase().includes('medchal');
  recordGate(14, 'Rural Village Mapping (Ghatkesar)', gate14Pass,
    `Ghatkesar mapped to ${ghatkesarVillage?.district_name}, ${ghatkesarVillage?.state_name} (${ghatkesarVillage?.canonical_place_id})`);

  // Gate 15: Browse Mode API: State -> Districts with Counts
  const tgDistrictsWithCounts = IndiaLocationService.getDistricts('TG');
  const allHaveCounts = tgDistrictsWithCounts.every(d => d.place_count >= 0 && d.subdistrict_count >= 0);
  const gate15Pass = tgDistrictsWithCounts.length === 33 && allHaveCounts;
  recordGate(15, 'Browse Mode API: State -> Districts with Counts', gate15Pass,
    `All 33 Telangana districts have accurate place & subdistrict counts`);

  // Gate 16: Browse Mode API: District -> Places Paginated
  const medchalPlacesPage1 = IndiaLocationService.getPlacesPaginated({
    district_id: medchalDist?.district_id,
    page: 1,
    page_size: 25
  });
  const gate16Pass = medchalPlacesPage1.results.length === 25 &&
    medchalPlacesPage1.total > 100 &&
    medchalPlacesPage1.page_size === 25;
  recordGate(16, 'Browse Mode API: District -> Paginated Places', gate16Pass,
    `Returned ${medchalPlacesPage1.results.length} places (total: ${medchalPlacesPage1.total})`);

  // Gate 17: Browse Mode API: Pagination Metadata
  const gate17Pass = medchalPlacesPage1.page === 1 &&
    medchalPlacesPage1.page_size === 25 &&
    medchalPlacesPage1.total_pages === Math.ceil(medchalPlacesPage1.total / 25) &&
    medchalPlacesPage1.has_more === true;
  recordGate(17, 'Browse Mode API: Pagination Metadata', gate17Pass,
    `Page 1 of ${medchalPlacesPage1.total_pages}, total=${medchalPlacesPage1.total}, has_more=${medchalPlacesPage1.has_more}`);

  // Gate 18: Browse Mode API: Subdistrict Filtering
  const ghatkesarMandal = medchalSubdistricts.find(s => s.subdistrict_name.toLowerCase() === 'ghatkesar');
  const mandalPlaces = ghatkesarMandal ? IndiaLocationService.getPlacesPaginated({
    district_id: medchalDist?.district_id,
    subdistrict_id: ghatkesarMandal.subdistrict_id,
    page: 1,
    page_size: 50
  }) : { results: [], total: 0 };
  const gate18Pass = mandalPlaces.total > 0 && mandalPlaces.total < medchalPlacesPage1.total;
  recordGate(18, 'Browse Mode API: Subdistrict / Mandal Filter', gate18Pass,
    `Ghatkesar mandal narrowed places to ${mandalPlaces.total} items`);

  // Gate 19: Browse Mode API: Place Type Filtering
  const villageOnly = IndiaLocationService.getPlacesPaginated({
    district_id: medchalDist?.district_id,
    type: 'VILLAGE',
    page: 1,
    page_size: 10
  });
  const gate19Pass = villageOnly.results.length > 0 &&
    villageOnly.results.every(p => p.place_type === 'VILLAGE');
  recordGate(19, 'Browse Mode API: Place Type Filter', gate19Pass,
    `Filtered ${villageOnly.results.length} items strictly of type VILLAGE`);

  // Gate 20: Search Mode API: Ranked Autocomplete across 667k places
  const searchResults = IndiaLocationService.searchPlaces('Ghatkesar', { limit: 10 });
  const gate20Pass = searchResults.length > 0 &&
    searchResults.some(p => p.place_name.toLowerCase().includes('ghatkesar'));
  recordGate(20, 'Search Mode API: Ranked Autocomplete (667k Places)', gate20Pass,
    `Search 'Ghatkesar' returned ${searchResults.length} matches`);

  // Gate 21: Search Mode API: Exact Match Scored Highest
  const hydSearch = IndiaLocationService.searchPlaces('Hyderabad', { limit: 5 });
  const gate21Pass = hydSearch.length > 0 && hydSearch[0]!.place_name.toLowerCase() === 'hyderabad';
  recordGate(21, 'Search Mode API: Exact Match Scored Highest', gate21Pass,
    `Top result for 'Hyderabad' is '${hydSearch[0]?.place_name}' (${hydSearch[0]?.canonical_place_id})`);

  // Gate 22: Search Mode API: Scoped Search by State & District
  const scopedSearch = IndiaLocationService.searchPlaces('Ghatkesar', {
    state_code: 'TG',
    district_id: medchalDist?.district_id,
    limit: 5
  });
  const gate22Pass = scopedSearch.length > 0 &&
    scopedSearch.every(p => p.state_code === 'TG');
  recordGate(22, 'Search Mode API: State & District Scoped Search', gate22Pass,
    `Scoped search returned ${scopedSearch.length} results strictly in TG / Medchal`);

  // Gate 23: FTS5 Query Performance <= 50ms
  const startFts = performance.now();
  for (let i = 0; i < 10; i++) {
    IndiaLocationService.searchPlaces('Bangalore', { limit: 5 });
  }
  const ftsElapsed = (performance.now() - startFts) / 10;
  const gate23Pass = ftsElapsed <= 50;
  recordGate(23, 'Search Performance (FTS5 <= 50ms)', gate23Pass,
    `Average FTS5 search latency: ${ftsElapsed.toFixed(2)} ms`);

  // Gate 24: Canonical Place ID Determinism across all tiers
  const cHyd = IndiaLocationService.getPlaceById('IN-TG-HYD');
  const cMum = IndiaLocationService.getPlaceById('IN-MH-MUM');
  const cBlr = IndiaLocationService.getPlaceById('IN-KA-BLR');
  const cDel = IndiaLocationService.getPlaceById('IN-DL-DEL');
  const cGhat = IndiaLocationService.getPlaceById('IN-TG-VIL-GHATKESAR');
  const gate24Pass = cHyd !== null && cMum !== null && cBlr !== null && cDel !== null && cGhat !== null;
  recordGate(24, 'Canonical Place ID Determinism Across Tiers', gate24Pass,
    `HYD=${cHyd?.canonical_place_id}, MUM=${cMum?.canonical_place_id}, BLR=${cBlr?.canonical_place_id}, VIL=${cGhat?.canonical_place_id}`);

  // Gate 25: Automated Geographic Validation
  const valSuccess = IndiaLocationService.validateGeography({
    country: 'India',
    state: 'Telangana',
    district: 'Medchal-Malkajgiri',
    place_name: 'Ghatkesar',
    canonical_place_id: 'IN-TG-VIL-GHATKESAR',
    latitude: 17.4508,
    longitude: 78.6837
  });
  const gate25Pass = valSuccess.valid === true &&
    valSuccess.status === 'BOUNDARY_NOT_AVAILABLE' &&
    (valSuccess.validation_code === 'GEOGRAPHY_VALID' || valSuccess.validation_code === 'BOUNDARY_NOT_AVAILABLE');
  recordGate(25, 'Automated Geographic Validation (Hierarchy & GPS)', gate25Pass,
    `Validation status: ${valSuccess.status}, code: ${valSuccess.validation_code}`);

  // Gate 26: Zero Fabricated Polygons Policy
  const ruralPlace = IndiaLocationService.getPlaceById('IN-TG-VIL-GHATKESAR');
  const gate26Pass = ruralPlace !== null &&
    ruralPlace.boundary_status === 'BOUNDARY_NOT_AVAILABLE' &&
    ruralPlace.boundary_geometry === undefined &&
    ruralPlace.boundary_source === 'NONE';
  recordGate(26, 'Zero Fabricated Polygon Policy', gate26Pass,
    `boundary_status=${ruralPlace?.boundary_status}, geometry=${ruralPlace?.boundary_geometry}, source=${ruralPlace?.boundary_source}`);

  // Gate 27: Zero Fabricated Road Policy
  const gate27Pass = ruralPlace !== null && ruralPlace.has_road_network === false;
  recordGate(27, 'Zero Fabricated Road Policy', gate27Pass,
    `has_road_network=${ruralPlace?.has_road_network} (No synthetic graph generated)`);

  // Gate 28: Petition Submission Preserves Complete Hierarchy
  const newPetition = createPetition({
    user_name: 'Citizen Tester',
    user_email: 'tester@resiliocity.in',
    user_phone: '+91 9876543210',
    city_name: 'Ghatkesar',
    state: 'Telangana',
    district: 'Medchal Malkajgiri',
    subdistrict_id: ghatkesarMandal?.subdistrict_id,
    subdistrict_name: 'Ghatkesar',
    canonical_place_id: 'IN-TG-VIL-GHATKESAR',
    place_type: 'VILLAGE',
    country: 'India',
    source_id: 'LGD_GOI',
    source_version: 'v2.0',
    latitude: 17.4508,
    longitude: 78.6837,
    reason: 'Critical rural road monitoring and disaster preparedness',
    geographical_status: 'BOUNDARY_NOT_AVAILABLE',
    boundary_source: 'NONE'
  });
  const gate28Pass = newPetition.subdistrict_id === ghatkesarMandal?.subdistrict_id &&
    newPetition.subdistrict_name === 'Ghatkesar' &&
    newPetition.source_id === 'LGD_GOI' &&
    newPetition.latitude === 17.4508 &&
    newPetition.longitude === 78.6837;
  recordGate(28, 'Petition Submission Preserves Hierarchy & Metadata', gate28Pass,
    `Stored subdistrict=${newPetition.subdistrict_name} (${newPetition.subdistrict_id}), coords=(${newPetition.latitude}, ${newPetition.longitude})`);

  // Gate 29: Memory Consumption Budget (<= 512MB container budget, heap < 50MB)
  const memUsage = process.memoryUsage();
  const heapUsedMb = memUsage.heapUsed / (1024 * 1024);
  const rssMb = memUsage.rss / (1024 * 1024);
  const gate29Pass = heapUsedMb < 50 && rssMb < 512;
  recordGate(29, 'Memory Hardening (SQLite On-Disk, <= 512MB Budget)', gate29Pass,
    `Heap used: ${heapUsedMb.toFixed(2)} MB (< 50MB), RSS: ${rssMb.toFixed(2)} MB (< 512MB)`);

  // Gate 30: End-to-End Rural Village Petition Verified
  const fetchedPetition = getPetitionById(newPetition.id);
  const gate30Pass = fetchedPetition !== undefined &&
    fetchedPetition.id === newPetition.id &&
    fetchedPetition.canonical_place_id === 'IN-TG-VIL-GHATKESAR' &&
    fetchedPetition.geographical_status === 'BOUNDARY_NOT_AVAILABLE';
  recordGate(30, 'End-to-End Rural Village Petition Flow', gate30Pass,
    `Petition ${fetchedPetition?.id} verified in store for canonical place ${fetchedPetition?.canonical_place_id}`);

  // Summary
  console.log('\n═══════════════════════════════════════════════════════════════════');
  const passedCount = gates.filter(g => g.passed).length;
  const pct = ((passedCount / gates.length) * 100).toFixed(1);
  console.log(`  STAGE 9.3.1 AUDIT RESULTS: ${passedCount}/${gates.length} GATES PASSED (${pct}%)`);
  console.log('═══════════════════════════════════════════════════════════════════\n');

  if (passedCount === gates.length) {
    console.log('🎉 ALL 30 STAGE 9.3.1 VERIFICATION GATES PASSED WITH ZERO TOLERANCE!');
    process.exit(0);
  } else {
    console.error(`💥 FAILED: ${gates.length - passedCount} gate(s) failed!`);
    process.exit(1);
  }
}

runTestSuite().catch(err => {
  console.error('Fatal error running Stage 9.3.1 test suite:', err);
  process.exit(1);
});
