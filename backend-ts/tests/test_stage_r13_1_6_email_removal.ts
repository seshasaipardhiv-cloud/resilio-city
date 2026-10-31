/**
 * Resilio City — Stage R13.1.6 Comprehensive Regression & Verification Suite
 * Verifies complete removal of email notification infrastructure while preserving
 * multi-hazard monitoring, early warning, alert snapshot, and urban resilience digital twin.
 */

import fs from 'fs';
import path from 'path';
import { HazardAlertEngine } from '../engine/monitoring/alert_engine.js';
import { NormalizedHazardObservation } from '../engine/monitoring/hazard_types.js';
import { ALL_MONITORED_HAZARD_CATEGORIES } from '../engine/monitoring/monitoring_routes.js';

let passedTests = 0;
let totalTests = 0;

function assert(condition: boolean, message: string) {
  totalTests++;
  if (!condition) {
    console.error(`  ✕ [FAIL] ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  } else {
    console.log(`  ✓ [PASS] ${message}`);
    passedTests++;
  }
}

async function runTestSuite() {
  console.log('================================================================================');
  console.log('STAGE R13.1.6: COMPLETE REMOVAL OF EMAIL NOTIFICATION INFRASTRUCTURE');
  console.log('================================================================================\n');

  // ---------------------------------------------------------------------------
  // GROUP 1: Source Code & Frontend Architecture Audit
  // ---------------------------------------------------------------------------
  console.log('--- TEST GROUP 1: Code & Architecture Audit (Zero Email Relics) ---');

  const adminEmailPath = path.join(process.cwd(), 'frontend', 'src', 'components', 'admin', 'AdminEmailMonitoring.tsx');
  assert(!fs.existsSync(adminEmailPath), '1.1 AdminEmailMonitoring.tsx is completely removed from disk');

  const adminHazardPath = path.join(process.cwd(), 'frontend', 'src', 'components', 'admin', 'AdminHazardMonitoring.tsx');
  assert(fs.existsSync(adminHazardPath), '1.2 AdminHazardMonitoring.tsx exists in frontend/src/components/admin/');

  const adminDashboardContent = fs.readFileSync(path.join(process.cwd(), 'frontend', 'src', 'pages', 'AdminDashboard.tsx'), 'utf-8');
  assert(adminDashboardContent.includes('AdminHazardMonitoring'), '1.3 AdminDashboard.tsx imports AdminHazardMonitoring');
  assert(!adminDashboardContent.includes('AdminEmailMonitoring'), '1.4 AdminDashboard.tsx has zero imports of AdminEmailMonitoring');
  assert(adminDashboardContent.includes('HAZARD_MONITORING'), '1.5 AdminDashboard.tsx activeSection manages HAZARD_MONITORING');
  assert(!adminDashboardContent.includes("'EMAIL_MONITORING'"), '1.6 AdminDashboard.tsx eliminated EMAIL_MONITORING union literal');
  assert(adminDashboardContent.includes('id="admin-tab-hazard-monitoring"'), '1.7 AdminDashboard.tsx tab button updated to admin-tab-hazard-monitoring');
  assert(adminDashboardContent.includes('Multi-Hazard Risk Monitoring'), '1.8 AdminDashboard.tsx displays "Multi-Hazard Risk Monitoring" tab');

  const liveDashContent = fs.readFileSync(path.join(process.cwd(), 'frontend', 'src', 'components', 'LiveMonitoringDashboard.tsx'), 'utf-8');
  assert(!liveDashContent.includes('Email Dispatch:'), '1.9 LiveMonitoringDashboard.tsx removed "Email Dispatch:" label');
  assert(!liveDashContent.includes('Emergency Alerts & Relay'), '1.10 LiveMonitoringDashboard.tsx removed "Emergency Alerts & Relay" label');
  assert(!liveDashContent.includes('dispatch email tests'), '1.11 LiveMonitoringDashboard.tsx removed "dispatch email tests" login modal text');

  const alertEngineContent = fs.readFileSync(path.join(process.cwd(), 'backend-ts', 'engine', 'monitoring', 'alert_engine.ts'), 'utf-8');
  assert(!alertEngineContent.includes("from '../notifications/email_service"), '1.12 alert_engine.ts has zero imports of email_service');
  assert(!alertEngineContent.includes('queueAlertEmail'), '1.13 alert_engine.ts has zero calls to queueAlertEmail');

  const schedulerContent = fs.readFileSync(path.join(process.cwd(), 'backend-ts', 'engine', 'monitoring', 'monitoring_scheduler.ts'), 'utf-8');
  assert(!schedulerContent.includes("from '../notifications/email_service"), '1.14 monitoring_scheduler.ts has zero imports of email_service');
  assert(!schedulerContent.includes('processOutboxQueue'), '1.15 monitoring_scheduler.ts has zero calls to processOutboxQueue');

  const routesContent = fs.readFileSync(path.join(process.cwd(), 'backend-ts', 'engine', 'monitoring', 'monitoring_routes.ts'), 'utf-8');
  assert(!routesContent.includes("from '../notifications/email_service"), '1.16 monitoring_routes.ts has zero imports of email_service');

  const appsScriptContent = fs.readFileSync(path.join(process.cwd(), 'deploy', 'google-apps-script', 'Code.gs'), 'utf-8');
  assert(!appsScriptContent.includes('MailApp.sendEmail'), '1.17 deploy/google-apps-script/Code.gs has zero calls to MailApp.sendEmail');
  assert(appsScriptContent.includes('DECOMMISSIONED'), '1.18 deploy/google-apps-script/Code.gs documents DECOMMISSIONED status');

  const appsScriptReadme = fs.readFileSync(path.join(process.cwd(), 'deploy', 'google-apps-script', 'README.md'), 'utf-8');
  assert(appsScriptReadme.includes('Decommissioning Runbook'), '1.19 deploy/google-apps-script/README.md provides decommissioning runbook');

  // ---------------------------------------------------------------------------
  // GROUP 2: Decommissioned Email API Endpoints (404 Verification)
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 2: Decommissioned Endpoints (Clean HTTP 404) ---');

  const baseUrl = 'http://localhost:3000';

  const testEmailRes = await fetch(`${baseUrl}/api/alerts/test-email`, { method: 'POST' });
  assert(testEmailRes.status === 404, `2.1 POST /api/alerts/test-email returns 404 Not Found (Actual: ${testEmailRes.status})`);

  const emailSettingsRes = await fetch(`${baseUrl}/api/alerts/email-settings`);
  assert(emailSettingsRes.status === 404, `2.2 GET /api/alerts/email-settings returns 404 Not Found (Actual: ${emailSettingsRes.status})`);

  const verifyRelayRes = await fetch(`${baseUrl}/api/alerts/verify-relay`, { method: 'POST' });
  assert(verifyRelayRes.status === 404, `2.3 POST /api/alerts/verify-relay returns 404 Not Found (Actual: ${verifyRelayRes.status})`);

  const outboxRes = await fetch(`${baseUrl}/api/alerts/outbox`);
  assert(outboxRes.status === 404, `2.4 GET /api/alerts/outbox returns 404 Not Found (Actual: ${outboxRes.status})`);

  const outboxRetryRes = await fetch(`${baseUrl}/api/alerts/outbox/123/retry`, { method: 'POST' });
  assert(outboxRetryRes.status === 404, `2.5 POST /api/alerts/outbox/:id/retry returns 404 Not Found (Actual: ${outboxRetryRes.status})`);

  // ---------------------------------------------------------------------------
  // GROUP 3: Alert Engine Evaluates RED Hazard Without Queuing or Sending Emails
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 3: Hazard Alert Evaluation without Email Dispatch ---');

  const alertEngine = HazardAlertEngine.getInstance();
  const testObs: NormalizedHazardObservation = {
    observation_id: `OBS_EXTREME_TEST_${Date.now()}`,
    source_id: 'SRC_OPEN_METEO_SURFACE',
    provider: 'Open-Meteo High-Resolution Weather',
    hazard_category: 'FLOOD',
    city_id: 'mumbai',
    city_name: 'Mumbai',
    latitude: 19.076,
    longitude: 72.8777,
    variable: 'ACCUMULATED_RAINFALL_24H',
    value: 285.0, // Extreme rainfall emergency threshold (>204.4 mm)
    unit: 'mm',
    observation_timestamp: new Date().toISOString(),
    received_timestamp: new Date().toISOString(),
    provenance_type: 'MEASURED_OBSERVATION',
    raw_payload_hash: 'test-extreme-hash-stage-r13-1-6',
    qc_status: 'VALID'
  };

  const alert = await alertEngine.evaluateObservation(testObs);
  assert(alert !== null, '3.1 Extreme precipitation observation triggered an alert');
  assert(alert?.severity === 'EMERGENCY', `3.2 Alert evaluated as EMERGENCY severity (Actual: ${alert?.severity})`);
  assert(alert?.hazard_category === 'FLOOD', '3.3 Alert hazard category is FLOOD');
  assert(alert?.city_id === 'mumbai', '3.4 Alert city is Mumbai');
  assert(alert?.email_dispatch_status === 'NOT_CONFIGURED', '3.5 email_dispatch_status set to NOT_CONFIGURED (no email queued)');

  // ---------------------------------------------------------------------------
  // GROUP 4: Multi-Hazard Alert Snapshot & Municipal Coverage
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 4: Multi-Hazard Alert Snapshot & Municipal Coverage ---');

  // Authenticate admin to acquire session token
  const adminLoginRes = await fetch(`${baseUrl}/api/auth/admin-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: process.env.ADMIN_USERNAME || 'admin',
      password: process.env.ADMIN_PASSWORD || 'ResilioAdmin2026!'
    })
  });
  const adminLoginJson = await adminLoginRes.json();
  assert(adminLoginJson.success === true, '4.1 Admin login succeeded via /api/auth/admin-login');
  const adminToken = adminLoginJson.token;
  assert(!!adminToken, '4.2 Admin Bearer token acquired');

  // Query Alert Snapshot
  const snapshotRes = await fetch(`${baseUrl}/api/monitoring/alert-snapshot`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(snapshotRes.status === 200, `4.3 GET /api/monitoring/alert-snapshot returned 200 OK (Status: ${snapshotRes.status})`);
  const snapshotJson = await snapshotRes.json();
  assert(snapshotJson.success === true, '4.4 Alert snapshot reports success: true');
  assert(snapshotJson.total_cities_registered >= 50, `4.5 Monitored municipalities baseline intact (${snapshotJson.total_cities_registered} cities)`);
  assert(snapshotJson.cities && snapshotJson.cities.length > 0, '4.6 Alert snapshot contains populated cities array');

  // Verify all 10 hazard categories in every city entry
  const sampleCity = snapshotJson.cities[0];
  assert(!!sampleCity, '4.7 Sample city present in snapshot');
  assert(!!sampleCity.hazards, '4.8 Sample city contains hazards map');
  for (const cat of ALL_MONITORED_HAZARD_CATEGORIES) {
    assert(cat in sampleCity.hazards, `4.9 Hazard category ${cat} present in city breakdown`);
  }

  // Zero-Fake-Data Integrity Check
  let fakeGreenViolations = 0;
  for (const c of snapshotJson.cities) {
    for (const [cat, detail] of Object.entries(c.hazards) as [string, any][]) {
      if (detail.zone === 'GREEN') {
        if (!detail.is_fresh || detail.freshness_status !== 'FRESH') {
          fakeGreenViolations++;
        }
      }
    }
  }
  assert(fakeGreenViolations === 0, '4.10 Zero-Fake-Data guarantee: 0 stale/missing telemetry items reported as GREEN');

  // ---------------------------------------------------------------------------
  // GROUP 5: Preserved Hazard Monitoring & Alert Management APIs
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 5: Preserved Hazard Monitoring APIs ---');

  const healthRes = await fetch(`${baseUrl}/api/monitoring/health`);
  assert(healthRes.status === 200, '5.1 GET /api/monitoring/health returned 200 OK');
  const healthJson = await healthRes.json();
  assert(healthJson.health.operational_status === 'OPERATIONAL', '5.2 Monitoring system status is OPERATIONAL');
  assert(healthJson.health.total_sources_configured === 11, '5.3 All 11 authoritative data sources configured');

  const sourcesRes = await fetch(`${baseUrl}/api/monitoring/sources`);
  assert(sourcesRes.status === 200, '5.4 GET /api/monitoring/sources returned 200 OK');

  const activeAlertsRes = await fetch(`${baseUrl}/api/alerts/active`);
  assert(activeAlertsRes.status === 200, '5.5 GET /api/alerts/active returned 200 OK');

  const cycleRes = await fetch(`${baseUrl}/api/monitoring/cycle`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(cycleRes.status === 200, '5.7 POST /api/monitoring/cycle returned 200 OK with Admin Token');

  // ---------------------------------------------------------------------------
  // GROUP 6: Historical Data Archive Verification
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 6: Historical Data Archive Verification ---');

  const outboxArchive = path.join(process.cwd(), 'data', 'archive', 'alert_outbox.archive.json');
  assert(fs.existsSync(outboxArchive), '6.1 Historical outbox safely preserved in data/archive/alert_outbox.archive.json');

  const settingsArchive = path.join(process.cwd(), 'data', 'archive', 'email_settings.archive.json');
  assert(fs.existsSync(settingsArchive), '6.2 Historical email settings safely preserved in data/archive/email_settings.archive.json');

  console.log('\n================================================================================');
  console.log(`TEST SUMMARY: ${passedTests} / ${totalTests} TESTS PASSED (100% SUCCESS)`);
  console.log('ALL R13.1.6 EMAIL REMOVAL & HAZARD PRESERVATION VERIFICATIONS PASSED!');
  console.log('================================================================================');
}

runTestSuite().catch(err => {
  console.error('\nTest Suite execution failed:', err);
  process.exit(1);
});
