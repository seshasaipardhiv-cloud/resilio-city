import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import assert from 'assert';
import MapView from '../src/pages/MapView';

console.log('========================================================================');
console.log(' RESILIO CITY — STAGE R12.2 UI REGRESSION REPAIR VERIFICATION SUITE');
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

// Minimal mock data for MapView rendering
const mockPreloadedData = {
  city_id: 'techno_hyderabad',
  city_name: 'Hyderabad (Tech Corridor / GHMC)',
  metadata: {
    lat: 17.44,
    lon: 78.38,
    boundary: [[[78.35, 17.40], [78.42, 17.40], [78.42, 17.48], [78.35, 17.48], [78.35, 17.40]]]
  },
  edges: [
    {
      id: 'road-001',
      name: 'Cyber Towers Main Flyover',
      rci: 62.5,
      fail_probability: 0.12,
      criticality_index: 0.88,
      is_closed: false,
      is_blocked: false,
      geometry: [[78.375, 17.445], [78.385, 17.455]]
    }
  ],
  verified_observations: [],
  stat_cards: {
    critical_roads_count: 0,
    average_rci: 62.5,
    average_criticality: 0.88
  }
};

const html = renderToStaticMarkup(
  <MapView
    cityId="techno_hyderabad"
    cityName="Hyderabad (Tech Corridor / GHMC)"
    preloadedData={mockPreloadedData}
    onSwitchCity={() => {}}
    onBack={() => {}}
  />
);

console.log('--- TEST SUITE 1: Flood Model Panel Established Appearance & Controls ---');

test('1.1 Flood model panel renders with required ID and dark navy/cyan card styling', () => {
  assert(html.includes('id="flood-model-panel"'), 'Expected #flood-model-panel');
  assert(html.includes('data-testid="flood-model-panel"'), 'Expected data-testid="flood-model-panel"');
  assert(html.includes('rgba(0,212,255,0.06)') || html.includes('rgba(0, 212, 255, 0.06)'), 'Expected dark cyan background');
});

test('1.2 Engine title and FlowsDT alignment badge are properly positioned with correct text', () => {
  assert(html.includes('Hydrodynamic Flood Engine'), 'Expected "Hydrodynamic Flood Engine"');
  assert(html.includes('FlowsDT 2026 Aligned'), 'Expected "FlowsDT 2026 Aligned"');
});

test('1.3 Scientific literature references remain complete and uncorrupted', () => {
  assert(html.includes('Pregnolato (2017) Speed Degradation'), 'Expected Pregnolato (2017)');
  assert(html.includes('Shand (2011) d·v Vehicle Hazard'), 'Expected Shand (2011)');
  assert(html.includes('Temporal Recession'), 'Expected Temporal Recession');
});

test('1.4 Rainfall and duration inputs are present with exact constraints', () => {
  assert(html.includes('id="flood-rainfall-input"'), 'Expected #flood-rainfall-input');
  assert(html.includes('id="flood-duration-input"'), 'Expected #flood-duration-input');
  assert(html.includes('min="10"'), 'Rainfall min must be 10');
  assert(html.includes('max="600"'), 'Rainfall max must be 600');
  assert(html.includes('min="1"'), 'Duration min must be 1');
  assert(html.includes('max="48"'), 'Duration max must be 48');
});

test('1.5 Deterministic and Monte Carlo simulation controls are present', () => {
  assert(html.includes('id="btn-flood-mode-deterministic"'), 'Expected #btn-flood-mode-deterministic');
  assert(html.includes('id="btn-flood-mode-monte-carlo"'), 'Expected #btn-flood-mode-monte-carlo');
  assert(html.includes('Deterministic'), 'Expected Deterministic label');
  assert(html.includes('Monte Carlo'), 'Expected Monte Carlo label');
});

console.log('\n--- TEST SUITE 2: Global Top Toolbar Horizontal Scrolling Controls ---');

test('2.1 Global top toolbar includes dedicated horizontal scrolling container and flanking scroll buttons', () => {
  assert(html.includes('id="topbar-nav-scroll-container"'), 'Expected #topbar-nav-scroll-container');
  assert(html.includes('data-testid="topbar-nav-scroll-container"'), 'Expected data-testid="topbar-nav-scroll-container"');
  assert(html.includes('id="btn-topbar-scroll-left"'), 'Expected #btn-topbar-scroll-left');
  assert(html.includes('id="btn-topbar-scroll-right"'), 'Expected #btn-topbar-scroll-right');
});

test('2.2 Top toolbar container enforces non-wrapping horizontal layout with hidden scrollbar', () => {
  assert(html.includes('overflow-x:auto') || html.includes('overflowX:auto') || html.includes('overflow-x: auto'), 'Expected overflow-x: auto');
  assert(html.includes('white-space:nowrap') || html.includes('whiteSpace:nowrap') || html.includes('white-space: nowrap'), 'Expected white-space: nowrap');
  assert(html.includes('#topbar-nav-scroll-container::-webkit-scrollbar'), 'Expected webkit scrollbar hidden rule');
});

test('2.3 All global application modules are contained within the horizontal scroll track', () => {
  const containerMatch = html.match(/id="topbar-nav-scroll-container"[\s\S]*?id="btn-topbar-scroll-right"/);
  assert(containerMatch, 'Expected container block matching');
  const cHtml = containerMatch[0];

  assert(cHtml.includes('id="btn-municipal-dashboard"'), 'Expected Municipal Twin inside container');
  assert(cHtml.includes('id="btn-recommended-budget"'), 'Expected Budget Optimizer inside container');
  assert(cHtml.includes('id="btn-reports-menu-toggle"'), 'Expected Reports inside container');
  assert(cHtml.includes('id="btn-compound-cascade-toggle"'), 'Expected Compound Cascade inside container');
  assert(cHtml.includes('id="btn-adaptation-interventions-toggle"'), 'Expected Adaptation Simulator inside container');
  assert(cHtml.includes('id="btn-adaptation-scenarios-toggle"'), 'Expected Counterfactual Scenarios inside container');
  assert(cHtml.includes('id="btn-validation-dashboard-toggle"'), 'Expected Model Validation inside container');
  assert(cHtml.includes('id="btn-municipal-data-sources-toggle"'), 'Expected Municipal Data inside container');
  assert(cHtml.includes('id="btn-pothole-layer-toggle"'), 'Expected Pothole Layer inside container');
  assert(cHtml.includes('id="btn-multihazard-toggle"'), 'Expected Multi-Hazard Analysis inside container');
  assert(cHtml.includes('id="btn-services-toggle"'), 'Expected Show/Hide Services inside container');
  assert(cHtml.includes('LIVE SAT-LINK'), 'Expected Live Sat-Link inside container');
});

console.log('\n--- TEST SUITE 3: Reports Menu Hierarchy & Protection ---');

test('3.1 Exactly one top-level Reports menu button is rendered', () => {
  const reportsButtons = html.match(/\bid="btn-reports-menu-toggle"/g);
  assert.strictEqual(reportsButtons?.length, 1, 'There must be exactly one #btn-reports-menu-toggle');
  assert(html.includes('Reports'), 'Button text must include Reports');
});

console.log('\n--- TEST SUITE 4: City Selection & Navigation Context ---');

test('4.1 City back button and city selection dropdown are present on toolbar', () => {
  assert(html.includes('id="btn-back-cities"'), 'Expected #btn-back-cities');
  assert(html.includes('id="select-city-nav"'), 'Expected #select-city-nav');
});

console.log('========================================================================');
console.log(` SUMMARY: ${passCount} / ${totalCount} tests passed (${totalCount - passCount} failed)`);
console.log('========================================================================\n');

if (passCount === totalCount) {
  console.log('🎉 ALL R12.2 UI REPAIR FRONTEND TESTS PASSED CLEANLY.\n');
  process.exit(0);
} else {
  console.error('❌ SOME TESTS FAILED.\n');
  process.exit(1);
}
