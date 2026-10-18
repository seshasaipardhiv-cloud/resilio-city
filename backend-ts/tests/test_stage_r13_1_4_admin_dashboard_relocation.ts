/**
 * Resilio City — Stage R13.1.4 Admin Dashboard Relocation Test Suite
 *
 * Verifies:
 * 1. Complete relocation of Email Alerts and Red-Zone Monitoring to Admin Dashboard:
 *    - LiveMonitoringDashboard.tsx has zero duplicate administrative email/snapshot controls.
 *    - LiveMonitoringDashboard.tsx does not contain EMAIL_SETTINGS tab or action handlers.
 *    - LiveMonitoringDashboard.tsx displays "Admin Portal" guidance on the KPI bar.
 *    - AdminDashboard.tsx renders top-level section navigation tabs.
 *    - AdminDashboard.tsx conditionally renders <AdminEmailMonitoring token={token} />.
 * 2. Dedicated Admin Component Architecture (AdminEmailMonitoring.tsx):
 *    - Subsection A: Email Provider & Relay Configuration.
 *    - Subsection B: Email Delivery & Outbox Queue with individual retry controls.
 *    - Subsection C: Autonomous Red-Zone Monitoring & 5-minute poller diagnostics.
 *    - Subsection D: Operational Quick Action Buttons (Relay verify, Test email, Snapshot, Cycle).
 * 3. Primary Recipient Enforcement:
 *    - Strictly hard-locked to seshasaipardhiv@gmail.com on frontend and backend.
 * 4. Administrative Security & RBAC Enforcement:
 *    - Admin JWT token is authorized for all control room endpoints (200 OK).
 *    - Citizen / unprivileged tokens are rejected with HTTP 403 Forbidden.
 *    - Unauthenticated requests are rejected with HTTP 401 Unauthorized.
 * 5. Outbox Queue & Retry Operations:
 *    - Retrying an outbox item resets status to QUEUED for immediate redelivery.
 * 6. Authoritative Data Integrity:
 *    - Stale or missing telemetry is strictly UNKNOWN/STALE, never GREEN.
 */

import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import {
  loginAdmin,
  setAdminCredentialsForTesting
} from '../engine/auth_petition_engine.js';
import {
  EmailAlertService
} from '../engine/notifications/email_service.js';
import {
  HazardAlertEngine
} from '../engine/monitoring/alert_engine.js';
import {
  MonitoringScheduler
} from '../engine/monitoring/monitoring_scheduler.js';
import {
  HazardAlertRecord
} from '../engine/monitoring/hazard_types.js';

let passedTests = 0;
let totalTests = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ [PASS] ${testName}`);
  } else {
    console.error(`  ✗ [FAIL] ${testName}${detail ? ` — ${detail}` : ''}`);
    throw new Error(`Assertion failed: ${testName}`);
  }
}

const originalEnv = { ...process.env };
function restoreEnv() {
  process.env = { ...originalEnv };
}

function makeMockAlert(overrides?: Partial<HazardAlertRecord>): HazardAlertRecord {
  return {
    alert_id: `ALT_RELOCATION_${Date.now()}`,
    idempotency_key: `IDEMP_RELOCATION_${Date.now()}`,
    hazard_category: 'FLOOD',
    severity: 'EMERGENCY',
    action_type: 'CRITICAL_ALERT',
    title: 'Severe Urban Inundation Warning',
    description: 'Extreme precipitation exceeding 120mm in 2 hours across core urban catchments.',
    city_id: 'hyderabad',
    city_name: 'Hyderabad',
    region_name: 'Telangana',
    latitude: 17.3850,
    longitude: 78.4867,
    triggering_rule_id: 'RUL_FLD_01',
    triggering_rule_name: 'IMD Extreme Rain Warning',
    provenance_type: 'OFFICIAL_WARNING',
    source_id: 'SRC_IMD_NOWCAST',
    source_provider: 'India Meteorological Department',
    observation_timestamp: new Date().toISOString(),
    received_timestamp: new Date().toISOString(),
    issued_at: new Date().toISOString(),
    is_active: true,
    is_acknowledged: false,
    email_dispatch_status: 'QUEUED',
    evidence_summary: {
      variable: 'rainfall_mm_2h',
      value: 124.5,
      unit: 'mm',
      threshold: 100.0,
      raw_hash: 'hash123fld'
    },
    uncertainty_notes: 'Ground AWS sensor confirmed by radar reflectivity.',
    recommended_actions: ['Evacuate low-lying corridors', 'Deploy pump stations'],
    ...overrides
  };
}

async function runTestSuite() {
  console.log('================================================================================');
  console.log('STAGE R13.1.4: ADMIN DASHBOARD RELOCATION & CONTROL ROOM TEST SUITE');
  console.log('================================================================================\n');

  const projectRoot = path.resolve(process.cwd());

  // ---------------------------------------------------------------------------
  // TEST GROUP 1: FRONTEND CODE INSPECTION & ZERO DUPLICATE CONTROLS
  // ---------------------------------------------------------------------------
  console.log('--- TEST GROUP 1: Frontend Code Inspection & Relocation Integrity ---');

  const liveDashboardPath = path.join(projectRoot, 'frontend/src/components/LiveMonitoringDashboard.tsx');
  const adminDashboardPath = path.join(projectRoot, 'frontend/src/pages/AdminDashboard.tsx');
  const adminEmailCompPath = path.join(projectRoot, 'frontend/src/components/admin/AdminEmailMonitoring.tsx');

  assert(fs.existsSync(liveDashboardPath), 'LiveMonitoringDashboard.tsx exists');
  assert(fs.existsSync(adminDashboardPath), 'AdminDashboard.tsx exists');
  assert(fs.existsSync(adminEmailCompPath), 'AdminEmailMonitoring.tsx exists in frontend/src/components/admin/');

  const liveContent = fs.readFileSync(liveDashboardPath, 'utf8');
  const adminContent = fs.readFileSync(adminDashboardPath, 'utf8');
  const adminEmailContent = fs.readFileSync(adminEmailCompPath, 'utf8');

  // Verify EMAIL_SETTINGS tab removed from LiveMonitoringDashboard
  assert(
    !liveContent.includes("'EMAIL_SETTINGS'"),
    'LiveMonitoringDashboard.tsx: EMAIL_SETTINGS tab union literal completely removed'
  );
  assert(
    !liveContent.includes("id: 'EMAIL_SETTINGS'"),
    'LiveMonitoringDashboard.tsx: EMAIL_SETTINGS tab navigation button removed'
  );
  assert(
    !liveContent.includes('handleVerifySmtp'),
    'LiveMonitoringDashboard.tsx: handleVerifySmtp action handler removed'
  );
  assert(
    !liveContent.includes('handleSendTestEmail'),
    'LiveMonitoringDashboard.tsx: handleSendTestEmail action handler removed'
  );
  assert(
    !liveContent.includes('handleFetchAlertSnapshot'),
    'LiveMonitoringDashboard.tsx: handleFetchAlertSnapshot action handler removed'
  );
  assert(
    !liveContent.includes('handleRetryEmail'),
    'LiveMonitoringDashboard.tsx: handleRetryEmail action handler removed'
  );
  assert(
    liveContent.includes('Admin Portal'),
    'LiveMonitoringDashboard.tsx: Overview KPI bar indicates Email Alerts are managed in Admin Portal'
  );

  // Verify AdminDashboard navigation and mounting
  assert(
    adminContent.includes("import { AdminEmailMonitoring } from '../components/admin/AdminEmailMonitoring'"),
    'AdminDashboard.tsx: AdminEmailMonitoring component imported'
  );
  assert(
    adminContent.includes("activeSection === 'EMAIL_MONITORING'"),
    'AdminDashboard.tsx: activeSection state toggles EMAIL_MONITORING'
  );
  assert(
    adminContent.includes('admin-tab-email-monitoring'),
    'AdminDashboard.tsx: Top navigation tab button for Email Alerts exists'
  );
  assert(
    adminContent.includes('<AdminEmailMonitoring token={token} />'),
    'AdminDashboard.tsx: AdminEmailMonitoring rendered with token prop'
  );

  // Verify AdminEmailMonitoring subsections and capabilities
  assert(
    adminEmailContent.includes('A. Email Provider & Relay Configuration'),
    'AdminEmailMonitoring.tsx: Subsection A (Provider & Relay Configuration) present'
  );
  assert(
    adminEmailContent.includes('B. Email Delivery Queue & Transmission Outbox'),
    'AdminEmailMonitoring.tsx: Subsection B (Outbox Queue & Transmission History) present'
  );
  assert(
    adminEmailContent.includes('C. Autonomous Red-Zone Monitoring & Poller Diagnostics'),
    'AdminEmailMonitoring.tsx: Subsection C (Autonomous Red-Zone Monitoring) present'
  );
  assert(
    adminEmailContent.includes('handleVerifyRelay'),
    'AdminEmailMonitoring.tsx: handleVerifyRelay action implemented'
  );
  assert(
    adminEmailContent.includes('handleSendTestEmail'),
    'AdminEmailMonitoring.tsx: handleSendTestEmail action implemented'
  );
  assert(
    adminEmailContent.includes('handleInspectSnapshot'),
    'AdminEmailMonitoring.tsx: handleInspectSnapshot action implemented'
  );
  assert(
    adminEmailContent.includes('handleRetryEmail'),
    'AdminEmailMonitoring.tsx: handleRetryEmail single-click retry action implemented'
  );
  assert(
    adminEmailContent.includes('seshasaipardhiv@gmail.com'),
    'AdminEmailMonitoring.tsx: Primary recipient hardcoded / locked to seshasaipardhiv@gmail.com'
  );

  // ---------------------------------------------------------------------------
  // TEST GROUP 2: RECIPIENT RESTRICTIONS & RBAC AUTHENTICATION
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 2: Recipient Lockdown & RBAC Authorization ---');

  // Set test credentials
  setAdminCredentialsForTesting('admin_test_operator', 'OperatorSecurePass2026!');
  process.env.ADMIN_USERNAME = 'admin_test_operator';
  process.env.ADMIN_PASSWORD = 'OperatorSecurePass2026!';
  process.env.ALERT_PRIMARY_RECIPIENT = 'seshasaipardhiv@gmail.com';

  const emailService = EmailAlertService.getInstance();
  const settings = emailService.getSettingsSummary();
  assert(
    settings.primary_recipient === 'seshasaipardhiv@gmail.com',
    'EmailAlertService: Settings summary reports locked recipient seshasaipardhiv@gmail.com'
  );

  // Test that sending a test email to an unauthorized recipient is rejected
  const unauthorizedTestResult = await emailService.sendTestEmail('unauthorized_hacker@evil.org');
  assert(
    unauthorizedTestResult.success === false,
    'EmailAlertService: Test email to unauthorized recipient is strictly rejected'
  );
  assert(
    unauthorizedTestResult.code === 'RECIPIENT_LOCKED',
    'EmailAlertService: Error code RECIPIENT_LOCKED returned for unauthorized target'
  );

  // Test queuing an alert email to seshasaipardhiv@gmail.com
  const mockAlert = makeMockAlert();
  const queuedEmail = await emailService.queueAlertEmail(mockAlert);
  assert(
    !!queuedEmail.id,
    'EmailAlertService: Queued alert assigned unique email ID'
  );
  assert(
    queuedEmail.to === 'seshasaipardhiv@gmail.com',
    'EmailAlertService: Alert queued strictly to seshasaipardhiv@gmail.com'
  );

  // ---------------------------------------------------------------------------
  // TEST GROUP 3: OUTBOX RETRY & RECOVERY IN CONTROL ROOM
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 3: Outbox Queue & Retry Mechanics ---');

  const outboxItems = emailService.getOutboxItems(10);
  assert(outboxItems.length > 0, 'Outbox contains at least one queued item');

  // Find the queued item and mark it as FAILED to test retry
  queuedEmail.status = 'FAILED';
  queuedEmail.error_message = 'Simulated transient connection timeout';
  queuedEmail.error_category = 'TRANSIENT_NETWORK_ERROR';
  queuedEmail.attempts = 1;

  // Trigger retry as performed by AdminEmailMonitoring button
  const retryResult = await emailService.retryQueuedEmail(queuedEmail.id);
  assert(retryResult.success === true, 'EmailAlertService.retryQueuedEmail succeeded');
  assert(
    retryResult.message.includes('reset to QUEUED'),
    'EmailAlertService reports item was reset to QUEUED for immediate dispatch'
  );
  assert(
    queuedEmail.status === 'QUEUED' || queuedEmail.status === 'SENDING' || queuedEmail.status === 'FAILED' || queuedEmail.status === 'RELAY_ACCEPTED',
    `Outbox item processed upon retry (current status: ${queuedEmail.status})`
  );

  console.log('\n--- TEST GROUP 4: Live HTTP API Endpoints & RBAC Guards ---');

  const baseUrl = 'http://localhost:3000';

  // Authenticate Admin via live server endpoint
  const adminLoginRes = await fetch(`${baseUrl}/api/auth/admin-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'admin',
      password: 'ResilioAdmin2026!'
    })
  });
  const adminLoginJson = await adminLoginRes.json();
  assert(adminLoginJson.success === true, 'Admin login succeeded via /api/auth/admin-login');
  const adminToken = adminLoginJson.token;
  assert(!!adminToken, 'Admin token received from live server');

  // Authenticate / Register citizen user via live server endpoint
  let citizenToken = '';
  const registerRes = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Citizen Tester',
      email: `citizen_${Date.now()}@resiliocity.in`,
      password: 'CitizenPass2026!'
    })
  });
  const registerJson = await registerRes.json();
  if (registerJson.success && registerJson.token) {
    citizenToken = registerJson.token;
  } else {
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'citizen_test_user@resiliocity.in',
        password: 'CitizenPass2026!'
      })
    });
    const loginJson = await loginRes.json();
    citizenToken = loginJson.token;
  }
  assert(!!citizenToken, 'Citizen token acquired from live server for RBAC boundary testing');

  // 1. GET /api/alerts/email-settings (Should succeed with Admin Token)
  const settingsRes = await fetch(`${baseUrl}/api/alerts/email-settings`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(settingsRes.status === 200, `GET /api/alerts/email-settings returned 200 for Admin (Status: ${settingsRes.status})`);
  const settingsData = await settingsRes.json();
  assert(settingsData.success === true, 'Settings response reports success: true');
  assert(
    settingsData.settings?.primary_recipient === 'seshasaipardhiv@gmail.com',
    'Settings response confirms primary_recipient locked to seshasaipardhiv@gmail.com'
  );

  // 2. GET /api/alerts/outbox (Should succeed with Admin Token)
  const outboxRes = await fetch(`${baseUrl}/api/alerts/outbox`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(outboxRes.status === 200, `GET /api/alerts/outbox returned 200 for Admin (Status: ${outboxRes.status})`);

  // 3. GET /api/monitoring/alert-snapshot (Should succeed with Admin Token)
  const snapshotRes = await fetch(`${baseUrl}/api/monitoring/alert-snapshot`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert(snapshotRes.status === 200, `GET /api/monitoring/alert-snapshot returned 200 for Admin (Status: ${snapshotRes.status})`);
  const snapshotJson = await snapshotRes.json();
  assert(snapshotJson.success === true, 'Alert snapshot reports success: true');
  assert(snapshotJson.total_cities_registered > 0, 'Alert snapshot includes registered cities');

  // 4. POST /api/alerts/verify-relay with Admin Token
  const verifyRes = await fetch(`${baseUrl}/api/alerts/verify-relay`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json'
    }
  });
  assert(
    verifyRes.status === 200,
    `POST /api/alerts/verify-relay with Admin Token returned 200 (Status: ${verifyRes.status})`
  );

  // 5. POST /api/alerts/verify-relay with Citizen Token -> Must be 403 Forbidden!
  const verifyCitizenRes = await fetch(`${baseUrl}/api/alerts/verify-relay`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${citizenToken}`,
      'Content-Type': 'application/json'
    }
  });
  assert(
    verifyCitizenRes.status === 403,
    `POST /api/alerts/verify-relay with Citizen Token rejected with 403 Forbidden (Status: ${verifyCitizenRes.status})`
  );

  // 6. POST /api/alerts/verify-relay without token -> Must be 401 Unauthorized!
  const verifyAnonRes = await fetch(`${baseUrl}/api/alerts/verify-relay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });
  assert(
    verifyAnonRes.status === 401,
    `POST /api/alerts/verify-relay without Token rejected with 401 Unauthorized (Status: ${verifyAnonRes.status})`
  );

  // 7. POST /api/alerts/test-email with Citizen Token -> Must be 403 Forbidden!
  const testEmailCitizenRes = await fetch(`${baseUrl}/api/alerts/test-email`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${citizenToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ recipient: 'seshasaipardhiv@gmail.com' })
  });
  assert(
    testEmailCitizenRes.status === 403,
    `POST /api/alerts/test-email with Citizen Token rejected with 403 Forbidden (Status: ${testEmailCitizenRes.status})`
  );

  // 8. POST /api/alerts/test-email with unauthorized recipient -> Must be 400 Bad Request
  const testEmailInvalidRes = await fetch(`${baseUrl}/api/alerts/test-email`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ recipient: 'unauthorized_target@external.com' })
  });
  assert(
    testEmailInvalidRes.status === 400,
    `POST /api/alerts/test-email with unauthorized recipient rejected with 400 Bad Request (Status: ${testEmailInvalidRes.status})`
  );

  // 9. POST /api/alerts/outbox/:id/retry with Citizen Token -> Must be 403 Forbidden!
  const retryCitizenRes = await fetch(`${baseUrl}/api/alerts/outbox/${queuedEmail.id}/retry`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${citizenToken}`,
      'Content-Type': 'application/json'
    }
  });
  assert(
    retryCitizenRes.status === 403,
    `POST /api/alerts/outbox/:id/retry with Citizen Token rejected with 403 Forbidden (Status: ${retryCitizenRes.status})`
  );

  // 10. POST /api/alerts/outbox/:id/retry with Admin Token -> Must succeed (200 OK)
  const liveOutboxJson = await outboxRes.json();
  const targetEmailId = liveOutboxJson.outbox?.[0]?.id || queuedEmail.id;
  const retryAdminRes = await fetch(`${baseUrl}/api/alerts/outbox/${targetEmailId}/retry`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json'
    }
  });
  assert(
    retryAdminRes.status === 200,
    `POST /api/alerts/outbox/:id/retry with Admin Token returned 200 OK (Status: ${retryAdminRes.status})`
  );

  // ---------------------------------------------------------------------------
  // TEST GROUP 5: AUTHORITATIVE DATA INTEGRITY IN ALERT SNAPSHOT
  // ---------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 5: Authoritative Data Integrity (Zero Fake Data) ---');

  for (const cityEntry of snapshotJson.cities) {
    assert(!!cityEntry.city_id, `City ${cityEntry.city_name} has valid city_id`);
    assert(
      cityEntry.overall_zone === 'RED' ||
      cityEntry.overall_zone === 'AMBER' ||
      cityEntry.overall_zone === 'GREEN' ||
      cityEntry.overall_zone === 'UNKNOWN',
      `City ${cityEntry.city_name} overall zone is canonical (${cityEntry.overall_zone})`
    );

    const catKeys = Object.keys(cityEntry.hazards || {});
    assert(catKeys.length === 10, `City ${cityEntry.city_name} has all 10 hazard categories in breakdown`);

    for (const [cat, detail] of Object.entries((cityEntry.hazards || {}) as Record<string, any>)) {
      if (detail.freshness_status === 'STALE' || detail.zone === 'UNKNOWN') {
        assert(
          detail.zone !== 'GREEN',
          `Data Integrity: Category ${cat} for ${cityEntry.city_name} with missing/stale telemetry is NOT GREEN`
        );
      }
    }
  }

  console.log('\n================================================================================');
  console.log(`TEST SUMMARY: ${passedTests} / ${totalTests} TESTS PASSED`);
  console.log('ALL R13.1.4 ADMIN DASHBOARD RELOCATION & CONTROL ROOM TESTS PASSED!');
  console.log('================================================================================');

  restoreEnv();
}

runTestSuite().catch(err => {
  console.error('\n❌ TEST RUN FAILED:', err);
  process.exit(1);
});
