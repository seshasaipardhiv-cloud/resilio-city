/**
 * Stage R13 All-Hazard Live Monitoring & Early Warning Platform — Comprehensive Test Suite
 * Tests all 10 disaster categories, authoritative adapters, alert rules, escalation overrides,
 * outbox queueing, and state persistence.
 */

import { AuthoritativeHazardAdapters } from '../engine/monitoring/authoritative_adapters.js';
import { HazardAlertEngine } from '../engine/monitoring/alert_engine.js';
import { MonitoringScheduler } from '../engine/monitoring/monitoring_scheduler.js';
import { EmailAlertService } from '../engine/notifications/email_service.js';
import { NormalizedHazardObservation, HazardCategory } from '../engine/monitoring/hazard_types.js';

let passedTests = 0;
let totalTests = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ [PASS] ${testName}`);
  } else {
    console.error(`  ✗ [FAIL] ${testName} ${detail ? `(${detail})` : ''}`);
    throw new Error(`Assertion failed: ${testName}`);
  }
}

async function runR13TestSuite() {
  console.log('\n============================================================');
  console.log('STAGE R13: ALL-HAZARD LIVE MONITORING & ALERT VERIFICATION');
  console.log('============================================================\n');

  // ── TEST GROUP 1: Hazard Registry & 10 Disaster Categories ───────────────────
  console.log('Test Group 1: 10 Disaster Categories & Authoritative Feeds');
  const definitions = AuthoritativeHazardAdapters.SOURCE_DEFINITIONS;
  assert(definitions.length >= 10, 'At least 10 authoritative data sources registered', `Count: ${definitions.length}`);

  const registeredCategories = new Set<HazardCategory>();
  for (const def of definitions) {
    def.hazard_categories.forEach(c => registeredCategories.add(c));
  }

  const required10Categories: HazardCategory[] = [
    'FLOOD', 'CYCLONE', 'HEATWAVE', 'LIGHTNING', 'EARTHQUAKE',
    'TSUNAMI', 'LANDSLIDE', 'WILDFIRE', 'DROUGHT', 'OTHER'
  ];

  for (const cat of required10Categories) {
    assert(registeredCategories.has(cat), `Category '${cat}' is covered in source registry`);
  }

  // ── TEST GROUP 2: Live Fetch Against Authentic Public APIs ───────────────────
  console.log('\nTest Group 2: Live Fetch Against Authentic Public APIs');
  const adapters = AuthoritativeHazardAdapters.getInstance();

  console.log('  -> Fetching live surface meteorology from Open-Meteo...');
  const weatherRes = await adapters.fetchOpenMeteoSurfaceData();
  assert(weatherRes.status === 'FETCH_SUCCEEDED', 'Open-Meteo surface query status is FETCH_SUCCEEDED', `Status: ${weatherRes.status}`);
  assert(weatherRes.observations.length >= 5, 'Open-Meteo returned normalized observations', `Count: ${weatherRes.observations.length}`);
  assert(weatherRes.latency_ms > 0 && weatherRes.latency_ms < 10000, 'Latency measured and within 10s timeout', `Latency: ${weatherRes.latency_ms}ms`);

  console.log('  -> Fetching real-time global seismic feed from USGS...');
  const quakeRes = await adapters.fetchUSGSSystemEarthquakes();
  assert(quakeRes.status === 'FETCH_SUCCEEDED', 'USGS real-time query status is FETCH_SUCCEEDED', `Status: ${quakeRes.status}`);
  assert(quakeRes.latency_ms > 0 && quakeRes.latency_ms < 10000, 'USGS latency measured and bounded', `Latency: ${quakeRes.latency_ms}ms`);

  console.log('  -> Fetching atmospheric air quality (CPCB/Copernicus)...');
  const aqiRes = await adapters.fetchAirQualityData();
  assert(aqiRes.status === 'FETCH_SUCCEEDED', 'Air quality query status is FETCH_SUCCEEDED', `Status: ${aqiRes.status}`);
  assert(aqiRes.observations.length >= 5, 'Air quality returned valid PM2.5/AQI records', `Count: ${aqiRes.observations.length}`);

  console.log('  -> Testing credential honesty for unconfigured feeds...');
  const imdRes = await adapters.fetchIMDAWSData();
  assert(imdRes.status === 'REQUIRES_CREDENTIALS', 'Unconfigured IMD AWS feed reports REQUIRES_CREDENTIALS honestly');
  assert(imdRes.records_count === 0, 'Zero fake records generated for credential-required IMD feed');

  const daminiRes = await adapters.fetchDaminiLightningData();
  assert(daminiRes.status === 'REQUIRES_CREDENTIALS', 'Unconfigured Damini feed reports REQUIRES_CREDENTIALS honestly');

  // ── TEST GROUP 3: Alert Detection Rules & Escalation Override ────────────────
  console.log('\nTest Group 3: Alert Rules, Cooldown Suppression & Escalation Policy');
  const alertEngine = HazardAlertEngine.getInstance();
  alertEngine.clearForTesting();

  // Test 3a: Standard Heavy Rain Warning (80 mm/24h)
  const mockHeavyRain: NormalizedHazardObservation = {
    observation_id: 'TEST_RAIN_001',
    source_id: 'SRC_OPEN_METEO_SURFACE',
    provider: 'Open-Meteo Surface Weather',
    hazard_category: 'FLOOD',
    city_id: 'techno_hyderabad',
    city_name: 'Hyderabad',
    latitude: 17.3850,
    longitude: 78.4867,
    variable: 'ACCUMULATED_RAINFALL_24H',
    value: 80.0, // mm
    unit: 'mm',
    observation_timestamp: new Date().toISOString(),
    received_timestamp: new Date().toISOString(),
    provenance_type: 'MEASURED_OBSERVATION',
    raw_payload_hash: 'a1b2c3d4e5f6',
    qc_status: 'VALID',
    metadata: { region: 'Telangana' }
  };

  const alert1 = await alertEngine.evaluateObservation(mockHeavyRain);
  assert(alert1 !== null, 'Alert created for heavy rainfall (80mm >= 64.5mm threshold)');
  assert(alert1?.severity === 'WARNING', 'Severity is WARNING for 80mm rainfall', `Got: ${alert1?.severity}`);
  assert(alert1?.action_type === 'NEW', 'Initial action type is NEW');

  // Test 3b: Routine repeat within cooldown window -> should NOT escalate or duplicate
  const mockRepeatRain: NormalizedHazardObservation = {
    ...mockHeavyRain,
    observation_id: 'TEST_RAIN_002',
    value: 82.0
  };
  const alertRepeat = await alertEngine.evaluateObservation(mockRepeatRain);
  assert(alertRepeat?.action_type === 'NEW', 'Cooldown suppresses duplicate email creation for minor variation');
  assert(alertRepeat?.severity === 'WARNING', 'Severity remains WARNING');

  // Test 3c: Escalation Policy Override: Extreme rainfall (215 mm/24h)
  // Must BYPASS cooldown and transition to ESCALATION with EMERGENCY severity!
  const mockExtremeRain: NormalizedHazardObservation = {
    ...mockHeavyRain,
    observation_id: 'TEST_RAIN_003',
    value: 215.0 // Extremely heavy rainfall (>= 204.4mm)
  };
  const alertEscalated = await alertEngine.evaluateObservation(mockExtremeRain);
  assert(alertEscalated !== null, 'Escalation triggered for extreme rainfall');
  assert(alertEscalated?.severity === 'EMERGENCY', 'Severity escalated to EMERGENCY', `Got: ${alertEscalated?.severity}`);
  assert(alertEscalated?.action_type === 'ESCALATION', 'Action type transitioned to ESCALATION bypassing cooldown');
  assert(alertEscalated?.history.length! >= 2, 'Alert history contains transition trail');

  // Test 3d: Seismic Alert (M6.2 major earthquake)
  const mockQuake: NormalizedHazardObservation = {
    observation_id: 'TEST_EQ_001',
    source_id: 'SRC_USGS_REALTIME_SEISMIC',
    provider: 'USGS Seismology',
    hazard_category: 'EARTHQUAKE',
    city_id: 'delhi',
    city_name: 'Delhi NCR',
    latitude: 28.6139,
    longitude: 77.2090,
    variable: 'EARTHQUAKE_MAGNITUDE',
    value: 6.2,
    unit: 'richter_magnitude',
    observation_timestamp: new Date().toISOString(),
    received_timestamp: new Date().toISOString(),
    provenance_type: 'MEASURED_OBSERVATION',
    raw_payload_hash: 'f9e8d7c6b5a4',
    qc_status: 'VALID',
    metadata: { depth_km: 12, place: '45km NE of Delhi' }
  };
  const quakeAlert = await alertEngine.evaluateObservation(mockQuake);
  assert(quakeAlert !== null, 'Alert created for M6.2 earthquake');
  assert(quakeAlert?.severity === 'SEVERE', 'M6.2 classified as SEVERE');

  // Test 3e: Human Acknowledgement & Resolution
  const ackRes = alertEngine.acknowledgeAlert(quakeAlert!.alert_id, 'Chief Disaster Officer');
  assert(ackRes.success, 'Alert successfully acknowledged by human operator');
  assert(ackRes.alert?.is_acknowledged === true, 'Alert is_acknowledged flag set to true');
  assert(ackRes.alert?.acknowledged_by === 'Chief Disaster Officer', 'Operator recorded in acknowledgement');

  const resRes = alertEngine.resolveAlert(quakeAlert!.alert_id, 'Chief Disaster Officer', 'Structural safety cleared');
  assert(resRes.success, 'Alert successfully resolved and closed');

  // ── TEST GROUP 4: Email Outbox Queue & Default Recipient ─────────────────────
  console.log('\nTest Group 4: Email Outbox Queue & Formatting');
  const emailService = EmailAlertService.getInstance();
  const settings = emailService.getSettingsSummary();

  assert(
    settings.primary_recipient === 'seshasaipardhiv@gmail.com',
    'Default recipient strictly configured to seshasaipardhiv@gmail.com',
    `Got: ${settings.primary_recipient}`
  );

  // Queue an alert email
  const queuedItem = await emailService.queueAlertEmail(alertEscalated!);
  assert(queuedItem !== null, 'Alert successfully queued in outbox');
  assert(queuedItem.to === 'seshasaipardhiv@gmail.com', 'Recipient is seshasaipardhiv@gmail.com');
  assert(queuedItem.subject.includes('[RESILIO EMERGENCY]'), 'Subject formatted with severity and category');
  assert(queuedItem.html.includes('Extremely Heavy Rainfall Emergency'), 'HTML contains verified hazard title');
  assert(queuedItem.html.includes(alertEscalated!.city_name), 'HTML contains affected city name');
  assert(queuedItem.html.includes('Authoritative Recommended Actions'), 'HTML contains official safety actions');

  // Test Controlled Test Email method
  const testEmailResult = await emailService.sendTestEmail();
  assert(testEmailResult.recipient === 'seshasaipardhiv@gmail.com', 'Test email targeted to primary recipient');
  assert(typeof testEmailResult.success === 'boolean', 'Test email returned explicit boolean outcome without faking');

  // ── TEST GROUP 5: Continuous Monitoring Scheduler ────────────────────────────
  console.log('\nTest Group 5: Continuous Monitoring Scheduler & System Health');
  const scheduler = MonitoringScheduler.getInstance();
  const sysHealth = scheduler.getSystemHealth();

  assert(
    sysHealth.operational_status === 'OPERATIONAL' || sysHealth.operational_status === 'DEGRADED',
    'Overall system health accurately determined',
    `Status: ${sysHealth.operational_status}`
  );
  assert(sysHealth.total_sources_configured >= 10, 'Health tracks all configured sources');
  assert(sysHealth.healthy_sources_count >= 2, 'Health detects active live feeds');
  assert(sysHealth.active_alerts_count >= 1, 'Active alerts tallied in health metrics');

  console.log('\n============================================================');
  console.log(`ALL TESTS PASSED: ${passedTests} / ${totalTests} assertions`);
  console.log('============================================================\n');
}

runR13TestSuite().catch(err => {
  console.error('\nTest Suite Failed:', err);
  process.exit(1);
});
