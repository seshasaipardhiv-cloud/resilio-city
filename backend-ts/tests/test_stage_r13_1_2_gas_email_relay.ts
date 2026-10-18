/**
 * Resilio City — Stage R13.1.2 Google Apps Script Email Relay Integration Test Suite
 *
 * Verifies:
 * 1. Email provider resolution precedence (Google Apps Script -> SMTP -> Gmail -> Simulator).
 * 2. Apps Script non-dispatch verification probe with shared secret validation.
 * 3. Apps Script probe rejection on invalid secret or unreachable endpoint.
 * 4. Safe unconfigured behavior when Google Apps Script credentials are absent.
 * 5. Full alert email dispatch via Google Apps Script and transition to RELAY_ACCEPTED.
 * 6. Interactive test email dispatch to primary recipient (seshasaipardhiv@gmail.com).
 * 7. Strict recipient lockdown in both sendTestEmail() and dispatchViaAppsScript().
 * 8. Ambiguous timeout handling on fetch AbortError (AMBIGUOUS_RELAY_TIMEOUT).
 * 9. Conservative backoff schedule for ambiguous timeouts (5 min initial vs 30s standard).
 * 10. Quota exceeded handling (DAILY_QUOTA_EXCEEDED classified as retryable).
 * 11. Permanent authentication failure classification (401/403/INVALID_SHARED_SECRET).
 * 12. Idempotent outbox queuing preventing duplicate dispatches.
 * 13. Restart recovery: resetting unconfirmed in-flight SENDING status to QUEUED.
 * 14. Zero credential leakage in settings summary: URL masked and secret never exposed.
 * 15. Memory safety: outbox persistence bounded to 200 items.
 * 16. Backward compatibility: SMTP provider path preserved.
 */

import fs from 'fs';
import path from 'path';
import {
  EmailAlertService,
  classifyEmailError,
  computeNextRetryDelayMs,
  maskUrl,
  QueuedEmail
} from '../engine/notifications/email_service.js';
import { HazardAlertRecord } from '../engine/monitoring/hazard_types.js';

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

// Preserve original environment
const originalEnv = { ...process.env };
const originalFetch = globalThis.fetch;

function restoreEnv() {
  process.env = { ...originalEnv };
  globalThis.fetch = originalFetch;
}

function makeMockAlert(overrides?: Partial<HazardAlertRecord>): HazardAlertRecord {
  return {
    alert_id: `ALT_TEST_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    idempotency_key: `IDEMP_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    hazard_category: 'FLOOD',
    severity: 'WARNING',
    action_type: 'TRIGGERED',
    title: 'Extreme Inundation Warning — South Zone',
    description: 'Automated flood detection exceeded stage alert boundary.',
    city_id: 'mumbai',
    city_name: 'Mumbai',
    region_name: 'Maharashtra',
    latitude: 19.0760,
    longitude: 72.8777,
    triggering_rule_id: 'RUL_FLD_01',
    triggering_rule_name: 'IMD Inundation Warning',
    provenance_type: 'MEASURED_OBSERVATION',
    source_id: 'SRC_CWC_WATER',
    source_provider: 'Central Water Commission',
    observation_timestamp: new Date().toISOString(),
    received_timestamp: new Date().toISOString(),
    issued_at: new Date().toISOString(),
    is_active: true,
    is_acknowledged: false,
    email_dispatch_status: 'QUEUED',
    evidence_summary: {
      variable: 'water_level_m',
      value: 3.4,
      unit: 'meters',
      threshold: 3.0,
      raw_hash: 'abc123hash'
    },
    uncertainty_notes: 'Standard hydro-metric acoustic sensor reading.',
    recommended_actions: ['Evacuate low-lying culverts', 'Deploy pumping units'],
    history: [],
    ...overrides
  };
}

async function runTestSuite() {
  console.log('\n============================================================');
  console.log('📬 RESILIO CITY — STAGE R13.1.2 GOOGLE APPS SCRIPT RELAY SUITE');
  console.log('============================================================\n');

  try {
    // ── TEST 1: Provider Resolution — Unconfigured Default ───────────────────
    console.log('1. Provider Resolution & Configuration Precedence');
    delete process.env.EMAIL_PROVIDER;
    delete process.env.GOOGLE_APPS_SCRIPT_URL;
    delete process.env.GOOGLE_APPS_SCRIPT_SECRET;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.EMAIL_USER;
    delete process.env.EMAIL_PASS;

    EmailAlertService.resetInstance();
    const service1 = EmailAlertService.getInstance();
    const cfg1 = service1.getProviderConfig();
    assert(cfg1.providerType === 'LOCAL_DEV_SIMULATOR', 'Unconfigured environment defaults to LOCAL_DEV_SIMULATOR');
    assert(cfg1.isConfigured === false, 'LOCAL_DEV_SIMULATOR marked as unconfigured');

    // ── TEST 2: Provider Resolution — Google Apps Script Explicit ───────────
    process.env.EMAIL_PROVIDER = 'google_apps_script';
    process.env.GOOGLE_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxTestMockRelay/exec';
    process.env.GOOGLE_APPS_SCRIPT_SECRET = 'a1b2c3d4e5f67890abcdef1234567890abcdef1234567890abcdef1234567890';
    EmailAlertService.resetInstance();
    const service2 = EmailAlertService.getInstance();
    const cfg2 = service2.getProviderConfig();
    assert(cfg2.providerType === 'GOOGLE_APPS_SCRIPT', 'Resolves to GOOGLE_APPS_SCRIPT when EMAIL_PROVIDER=google_apps_script');
    assert(cfg2.isConfigured === true, 'GOOGLE_APPS_SCRIPT marked configured with valid URL & secret');

    // ── TEST 3: Provider Resolution — Google Apps Script Implicit ───────────
    delete process.env.EMAIL_PROVIDER;
    const cfg3 = service2.getProviderConfig();
    assert(cfg3.providerType === 'GOOGLE_APPS_SCRIPT', 'Implicitly selects GOOGLE_APPS_SCRIPT when GOOGLE_APPS_SCRIPT_URL is provided');

    // ── TEST 4: Provider Resolution — SMTP Precedence when explicit ─────────
    process.env.EMAIL_PROVIDER = 'smtp';
    process.env.SMTP_HOST = 'smtp.sendgrid.net';
    process.env.SMTP_USER = 'apikey';
    process.env.SMTP_PASS = 'SG.mockSecret';
    const cfg4 = service2.getProviderConfig();
    assert(cfg4.providerType === 'SMTP', 'Explicit EMAIL_PROVIDER=smtp overrides Google Apps Script presence');

    // ── TEST 5: Verification Probe — Success ────────────────────────────────
    console.log('\n2. Non-Dispatch Verification Probe & Handshake');
    process.env.EMAIL_PROVIDER = 'google_apps_script';
    let capturedProbePayload: any = null;

    globalThis.fetch = async (url: any, init: any) => {
      capturedProbePayload = JSON.parse(init.body);
      return new Response(JSON.stringify({
        success: true,
        status: 'VERIFIED',
        relay_id: 'GAS_VERIFY_999',
        message: 'Resilio Apps Script Relay endpoint verified and shared secret authenticated.'
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    };

    const verifyResultSuccess = await service2.verifyConnection();
    assert(verifyResultSuccess.success === true, 'Verification probe reports success: true');
    assert(verifyResultSuccess.provider_type === 'GOOGLE_APPS_SCRIPT', 'Reports provider_type as GOOGLE_APPS_SCRIPT');
    assert(capturedProbePayload.action === 'verify', 'Verification probe sends action="verify"');
    assert(capturedProbePayload.secret === process.env.GOOGLE_APPS_SCRIPT_SECRET, 'Probe transmits shared secret securely in body');

    // ── TEST 6: Verification Probe — Unauthorized Secret ────────────────────
    globalThis.fetch = async () => {
      return new Response(JSON.stringify({
        success: false,
        error: 'Unauthorized: Invalid shared secret',
        code: 'INVALID_SHARED_SECRET'
      }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    };

    const verifyResultInvalidSecret = await service2.verifyConnection();
    assert(verifyResultInvalidSecret.success === false, 'Invalid secret returns success: false');
    assert(verifyResultInvalidSecret.code === 'INVALID_SHARED_SECRET', 'Rejection code classified as INVALID_SHARED_SECRET');

    // ── TEST 7: Verification Probe — Endpoint Unreachable ───────────────────
    globalThis.fetch = async () => {
      throw new Error('connect ECONNREFUSED script.google.com:443');
    };

    const verifyResultUnreachable = await service2.verifyConnection();
    assert(verifyResultUnreachable.success === false, 'Unreachable endpoint returns success: false');
    assert(verifyResultUnreachable.code === 'CONNECTION_ERROR', 'Network failure classified as CONNECTION_ERROR');

    // ── TEST 8: Verification Probe — Unconfigured Environment ───────────────
    delete process.env.GOOGLE_APPS_SCRIPT_SECRET;
    const verifyResultUnconfigured = await service2.verifyConnection();
    assert(verifyResultUnconfigured.success === false, 'Missing secret returns success: false');
    assert(verifyResultUnconfigured.code === 'UNCONFIGURED', 'Missing secret reports code UNCONFIGURED');
    process.env.GOOGLE_APPS_SCRIPT_SECRET = 'a1b2c3d4e5f67890abcdef1234567890abcdef1234567890abcdef1234567890';

    // ── TEST 9: Alert Email Dispatch via Google Apps Script ─────────────────
    console.log('\n3. Alert Dispatch & Outbox Processing');
    let capturedDispatchPayload: any = null;

    globalThis.fetch = async (_url: any, init: any) => {
      capturedDispatchPayload = JSON.parse(init.body);
      return new Response(JSON.stringify({
        success: true,
        status: 'RELAY_ACCEPTED',
        relay_id: 'GAS_RELAY_MSG_12345',
        message: 'Message accepted by MailApp'
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    };

    const alert = makeMockAlert();
    service2.clearForTesting();
    const queued = await service2.queueAlertEmail(alert);
    assert(queued.status === 'QUEUED', 'Alert initial status is QUEUED');

    // Process outbox
    const processRes = await service2.processOutboxQueue();
    assert(processRes.processed >= 1, 'Process outbox processed at least 1 item');
    assert(processRes.success >= 1, 'Process outbox recorded at least 1 success');

    const outboxItems = service2.getOutboxItems();
    const dispatched = outboxItems.find(i => i.id === queued.id);
    assert(dispatched?.status === 'RELAY_ACCEPTED', 'Outbox item updated to status RELAY_ACCEPTED');
    assert(dispatched?.provider_message_id === 'GAS_RELAY_MSG_12345', 'Recorded provider_message_id from Apps Script response');
    assert(capturedDispatchPayload.action === 'send_alert', 'Payload action sent as send_alert');
    assert(capturedDispatchPayload.to === 'seshasaipardhiv@gmail.com', 'Payload recipient set to designated target');

    // ── TEST 10: Test Email Dispatch via Google Apps Script ─────────────────
    console.log('\n4. Test Email Dispatch & Recipient Locking');
    const testEmailRes = await service2.sendTestEmail('seshasaipardhiv@gmail.com');
    assert(testEmailRes.success === true, 'Test email dispatch returns success: true');
    assert(testEmailRes.provider_type === 'GOOGLE_APPS_SCRIPT', 'Test email dispatched via GOOGLE_APPS_SCRIPT');
    assert(testEmailRes.message_id === 'GAS_RELAY_MSG_12345', 'Test email records relay message ID');

    // ── TEST 11: Recipient Lockdown in sendTestEmail() ───────────────────────
    const unauthorizedTestAttempt = await service2.sendTestEmail('unauthorized_hacker@malicious.com');
    assert(unauthorizedTestAttempt.success === false, 'Unauthorized test email recipient rejected');
    assert(unauthorizedTestAttempt.code === 'RECIPIENT_LOCKED', 'Rejection code is RECIPIENT_LOCKED');

    // ── TEST 12: Recipient Lockdown in dispatchViaAppsScript() ──────────────
    const unauthorizedDispatchAttempt = await service2.dispatchViaAppsScript({
      to: 'infiltrator@darkweb.org',
      subject: 'Injected Mail',
      html: '<p>Exploit</p>',
      text: 'Exploit'
    });
    assert(unauthorizedDispatchAttempt.success === false, 'dispatchViaAppsScript rejects unauthorized target');
    assert(unauthorizedDispatchAttempt.code === 'RECIPIENT_LOCKED', 'Dispatch code is RECIPIENT_LOCKED');

    // ── TEST 13: Ambiguous Timeout Handling ─────────────────────────────────
    console.log('\n5. Reliability, Timeouts & Error Classification');
    globalThis.fetch = async () => {
      const err: any = new Error('The operation was aborted due to timeout.');
      err.name = 'AbortError';
      throw err;
    };

    const timeoutAlert = makeMockAlert({ alert_id: 'ALT_TIMEOUT_TEST' });
    const queuedTimeout = await service2.queueAlertEmail(timeoutAlert);
    await service2.processOutboxQueue();

    const itemsAfterTimeout = service2.getOutboxItems();
    const timedOutItem = itemsAfterTimeout.find(i => i.id === queuedTimeout.id);
    assert(timedOutItem?.status === 'FAILED', 'Timed out item marked as FAILED');
    assert(timedOutItem?.error_code === 'AMBIGUOUS_RELAY_TIMEOUT', 'Error code marked AMBIGUOUS_RELAY_TIMEOUT');
    assert(timedOutItem?.error_category === 'TRANSIENT_NETWORK_ERROR', 'Category marked TRANSIENT_NETWORK_ERROR');

    // ── TEST 14: Conservative Backoff for Ambiguous Timeout ─────────────────
    const ambiguousDelay1 = computeNextRetryDelayMs(1, 'AMBIGUOUS_RELAY_TIMEOUT');
    const standardDelay1 = computeNextRetryDelayMs(1, 'ECONNRESET');
    assert(ambiguousDelay1 === 300 * 1000, 'Ambiguous timeout 1st retry delay is 5 minutes (300,000ms)');
    assert(standardDelay1 === 30 * 1000, 'Standard network error 1st retry delay is 30 seconds (30,000ms)');

    const ambiguousDelay2 = computeNextRetryDelayMs(2, 'AMBIGUOUS_RELAY_TIMEOUT');
    assert(ambiguousDelay2 === 900 * 1000, 'Ambiguous timeout 2nd retry delay is 15 minutes (900,000ms)');

    // ── TEST 15: Error Classification for Daily Quota Exceeded ──────────────
    const quotaErr = classifyEmailError({ code: 'DAILY_QUOTA_EXCEEDED', message: 'MailApp daily email quota exceeded' });
    assert(quotaErr.category === 'TRANSIENT_NETWORK_ERROR', 'Quota exceeded classified as TRANSIENT_NETWORK_ERROR');
    assert(quotaErr.isRetryable === true, 'Quota exceeded marked retryable');

    // ── TEST 16: Error Classification for Permanent Auth Failure ────────────
    const authErr = classifyEmailError({ code: 'INVALID_SHARED_SECRET', message: 'Unauthorized: Invalid shared secret' });
    assert(authErr.category === 'PERMANENT_AUTH_ERROR', 'Invalid shared secret classified as PERMANENT_AUTH_ERROR');
    assert(authErr.isRetryable === false, 'Invalid shared secret marked not retryable');

    // ── TEST 17: Idempotent Outbox Queuing ──────────────────────────────────
    console.log('\n6. Queue Idempotency, Recovery & Security');
    const sharedAlert = makeMockAlert({ alert_id: 'ALT_IDEMP_TEST' });
    const itemA = await service2.queueAlertEmail(sharedAlert);
    const itemB = await service2.queueAlertEmail(sharedAlert);
    assert(itemA.id === itemB.id, 'Duplicate alert submission returns existing queued item (idempotency)');

    // ── TEST 18: Restart Recovery Resets SENDING to QUEUED ──────────────────
    const testDataDir = path.join(process.cwd(), 'data');
    const outboxFile = path.join(testDataDir, 'alert_outbox.json');
    const simulatedCrashedState: QueuedEmail[] = [
      {
        id: 'EML_CRASH_TEST_01',
        to: 'seshasaipardhiv@gmail.com',
        subject: 'Crashed Dispatch Test',
        html: '<p>Crash</p>',
        text: 'Crash',
        status: 'SENDING', // In flight when process exited
        attempts: 1,
        max_attempts: 5,
        created_at: new Date().toISOString()
      }
    ];
    fs.writeFileSync(outboxFile, JSON.stringify(simulatedCrashedState, null, 2), 'utf-8');

    EmailAlertService.resetInstance();
    const recoveredService = EmailAlertService.getInstance();
    const recoveredItem = recoveredService.getOutboxItems().find(i => i.id === 'EML_CRASH_TEST_01');
    assert(recoveredItem?.status === 'QUEUED', 'Restart recovery resets unconfirmed in-flight SENDING back to QUEUED');

    // ── TEST 19: URL Masking & Secret Protection in Settings Summary ─────────
    const summary = recoveredService.getSettingsSummary();
    assert(summary.provider_type === 'GOOGLE_APPS_SCRIPT', 'Settings summary reports GOOGLE_APPS_SCRIPT');
    assert(summary.relay_url_masked !== undefined, 'Settings summary contains masked relay URL');
    assert(!summary.relay_url_masked?.includes('AKfycbxTestMockRelay'), 'Masked URL obscures internal token');
    assert(!JSON.stringify(summary).includes('a1b2c3d4e5f67890abcdef'), 'Shared secret is NEVER leaked in settings summary');

    // ── TEST 20: Memory Safety — Outbox Persistence Retention Bound ─────────
    const memoryStressService = EmailAlertService.getInstance();
    memoryStressService.clearForTesting();
    for (let i = 0; i < 250; i++) {
      const stressAlert = makeMockAlert({
        alert_id: `ALT_STRESS_${i}`,
        idempotency_key: `IDEMP_STRESS_${i}_${Date.now()}`
      });
      // Directly place in outbox map to simulate history
      (memoryStressService as any).outbox.set(`EML_${i}`, {
        id: `EML_${i}`,
        to: 'seshasaipardhiv@gmail.com',
        subject: `Stress Test ${i}`,
        html: '<p>Test</p>',
        text: 'Test',
        status: 'RELAY_ACCEPTED',
        attempts: 1,
        max_attempts: 5,
        created_at: new Date(Date.now() - i * 1000).toISOString()
      });
    }
    (memoryStressService as any).persistOutbox();

    const persistedJson = JSON.parse(fs.readFileSync(outboxFile, 'utf-8'));
    assert(persistedJson.length <= 200, `Outbox retention bounded to <= 200 items (actual: ${persistedJson.length})`);

    console.log('\n============================================================');
    console.log(`🎉 ALL ${passedTests} / ${totalTests} TESTS PASSED SUCCESSFULLY!`);
    console.log('============================================================\n');

  } finally {
    restoreEnv();
  }
}

runTestSuite().catch(err => {
  console.error('\n❌ TEST SUITE FAILED:', err);
  process.exit(1);
});
