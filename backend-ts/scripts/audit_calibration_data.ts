import { RoadDamagePrimaryVerifiedCatalog } from '../engine/models/road_damage_primary_verified_catalog.js';
import { RoadDamageRealEventCatalog } from '../engine/models/road_damage_real_event_catalog.js';

const rawObs = RoadDamageRealEventCatalog.getAllObservations();
console.log('Raw observations in RealEventCatalog:', rawObs.length);

const verifiedObs = RoadDamagePrimaryVerifiedCatalog.getPrimaryVerifiedObservations();
console.log('Verified observations in PrimaryVerifiedCatalog:', verifiedObs.length);

const counts = RoadDamagePrimaryVerifiedCatalog.getObservationCountsByHazard();
console.log('Observation counts by hazard:', counts);

const independence = RoadDamagePrimaryVerifiedCatalog.getEventIndependenceReport();
console.log('Independence report:', independence);

const indian = RoadDamagePrimaryVerifiedCatalog.getIndianVerifiedObservations();
const global = RoadDamagePrimaryVerifiedCatalog.getGlobalBenchmarkVerifiedObservations();
console.log('Indian verified:', indian.length, 'Global benchmark:', global.length);

// Hazard-by-hazard breakdown
const hazards = ['Earthquake', 'Flood', 'Cyclone', 'Landslide', 'Wildfire', 'Heatwave'] as const;
for (const h of hazards) {
  const hObs = verifiedObs.filter(o => o.hazard === h);
  const events = new Set(hObs.map(o => o.event_name));
  const roads = new Set(hObs.map(o => o.road_name));
  const indianCount = hObs.filter(o => o.country === 'India').length;
  const globalCount = hObs.filter(o => o.country === 'Global_Benchmark').length;
  const states = hObs.map(o => o.observed_damage_state);
  const stateCounts: Record<string, number> = {};
  for (const s of states) stateCounts[s] = (stateCounts[s] || 0) + 1;

  console.log(`\n--- Hazard: ${h} ---`);
  console.log(`  Total verified: ${hObs.length} (India: ${indianCount}, Global: ${globalCount})`);
  console.log(`  Unique events: ${events.size}, Unique roads: ${roads.size}`);
  console.log(`  Damage states:`, stateCounts);
  console.log(`  Sample event names:`, Array.from(events).slice(0, 5));
  console.log(`  Sample observation:`, {
    id: hObs[0]?.observation_id,
    hazard: hObs[0]?.hazard,
    intensity: hObs[0]?.intensity_metrics,
    damage_state: hObs[0]?.observed_damage_state,
    evidence_type: hObs[0]?.primary_source_metadata?.ground_truth_type,
    source_url: hObs[0]?.primary_source_metadata?.source_url
  });
}
