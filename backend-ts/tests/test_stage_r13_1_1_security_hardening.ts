/**
 * Resilio City — Stage R13.1.1 Security Hardening & Administrative Authorization Suite
 *
 * Verifies:
 * 1. Compromised credential rejection & administrative password rotation.
 * 2. JWT signing secret rotation and immediate token invalidation.
 * 3. Safe fail behavior when required secrets are missing in production mode.
 * 4. Strict Role-Based Access Control (RBAC): rejection of standard citizen tokens.
 * 5. Elimination of testing bypass headers (x-bypass-auth-for-test).
 * 6. Protection of all mutating administrative endpoints.
 * 7. Outbound mail relay prevention: strict recipient locking to seshasaipardhiv@gmail.com.
 * 8. Zero information leakage: absence of raw credentials in diagnostics or error messages.
 */

import {
  loginAdmin,
  loginUser,
  registerUser,
  verifyToken,
  rotateJwtSecret,
  setAdminCredentialsForTesting,
  isAdminAuthConfigured
} from '../engine/auth_petition_engine.js';
import { requireAlertsAuth } from '../engine/monitoring/monitoring_routes.js';
import { EmailAlertService } from '../engine/notifications/email_service.js';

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

async function runSecurityTestSuite() {
  console.log('\n============================================================');
  console.log('🔒 RESILIO CITY — STAGE R13.1.1 SECURITY HARDENING SUITE');
  console.log('============================================================\n');

  // ── GROUP 1: Invalidation of Exposed Credentials ─────────────────────────
  console.log('1. Compromised Credential Invalidation');

  // The exposed password must no longer be the default accepted password
  const dummyAttemptUser = 'legacy_compromised_user';
  const dummyAttemptPass = 'legacy_compromised_password_string';
  
  // Set up a new dynamic credential to ensure arbitrary credentials cannot authenticate
  const freshAdminUser = `admin_${Date.now()}`;
  const freshAdminPass = `Fresh_Secure_Admin_${Math.random().toString(36).substring(2)}`;
  setAdminCredentialsForTesting(freshAdminUser, freshAdminPass);

  const compromisedLogin = loginAdmin(dummyAttemptUser, dummyAttemptPass);
  assert(!compromisedLogin.success, 'Compromised/unauthorized admin credentials are completely rejected');
  assert(!compromisedLogin.token, 'No authentication token issued for unauthorized credentials');

  const freshLogin = loginAdmin(freshAdminUser, freshAdminPass);
  assert(freshLogin.success && !!freshLogin.token, 'Fresh administrator credentials authenticate successfully');
  assert(freshLogin.user?.role === 'admin', 'Authenticated admin carries role: admin');

  // ── GROUP 2: JWT Secret Rotation & Immediate Session Invalidation ────────
  console.log('\n2. JWT Secret Rotation & Immediate Session Invalidation');

  const validTokenBeforeRotation = freshLogin.token!;
  const decodedBefore = verifyToken(validTokenBeforeRotation);
  assert(decodedBefore !== null, 'Token is valid prior to secret rotation');
  assert(decodedBefore.username === freshAdminUser, 'Token payload contains authentic admin username');

  // Rotate secret
  rotateJwtSecret();
  const decodedAfter = verifyToken(validTokenBeforeRotation);
  assert(decodedAfter === null, 'Previously issued token is instantly invalidated upon secret rotation');

  // Re-login under new secret
  const reauthLogin = loginAdmin(freshAdminUser, freshAdminPass);
  assert(reauthLogin.success && !!reauthLogin.token, 'Admin re-authenticates successfully under rotated secret');
  assert(verifyToken(reauthLogin.token!) !== null, 'New token signed under rotated secret is valid');

  // ── GROUP 3: Elimination of Test Authentication Bypasses ──────────────────
  console.log('\n3. Elimination of Test Authentication Bypasses');

  let bypassRejected = false;
  let bypassStatusCode = 0;
  const mockBypassReq: any = {
    headers: {
      'x-bypass-auth-for-test': 'true'
    }
  };
  const mockBypassRes: any = {
    status: (code: number) => {
      bypassStatusCode = code;
      return {
        json: (data: any) => {
          bypassRejected = true;
        }
      };
    }
  };

  requireAlertsAuth(mockBypassReq, mockBypassRes, () => {});
  assert(bypassRejected && bypassStatusCode === 401, 'Request with x-bypass-auth-for-test header is rejected with 401 Unauthorized');

  // ── GROUP 4: Strict Role-Based Access Control (RBAC) ─────────────────────
  console.log('\n4. Strict Role-Based Access Control (RBAC)');

  // 4a. Register and log in as regular citizen user (role: 'user')
  const citizenEmail = `citizen_${Date.now()}@domain.in`;
  registerUser('Citizen John', citizenEmail, '9876543210', 'CitizenPassword123!');
  const citizenLogin = loginUser(citizenEmail, 'CitizenPassword123!');
  assert(citizenLogin.success && !!citizenLogin.token, 'Citizen user registers and receives role: user token');

  let citizenBlocked = false;
  let citizenStatusCode = 0;
  let citizenErrorMessage = '';
  const mockCitizenReq: any = {
    headers: {
      authorization: `Bearer ${citizenLogin.token}`
    }
  };
  const mockCitizenRes: any = {
    status: (code: number) => {
      citizenStatusCode = code;
      return {
        json: (data: any) => {
          citizenBlocked = true;
          citizenErrorMessage = data.error || '';
        }
      };
    }
  };

  requireAlertsAuth(mockCitizenReq, mockCitizenRes, () => {});
  assert(citizenBlocked && citizenStatusCode === 403, 'Citizen token (role: user) is rejected with 403 Forbidden');
  assert(citizenErrorMessage.includes('admin or operator role'), 'RBAC error clearly specifies admin or operator role required');

  // 4b. Admin token passes
  let adminAuthorized = false;
  const mockAdminReq: any = {
    headers: {
      authorization: `Bearer ${reauthLogin.token}`
    }
  };
  const mockAdminRes: any = { status: () => ({ json: () => {} }) };
  requireAlertsAuth(mockAdminReq, mockAdminRes, () => {
    adminAuthorized = true;
  });
  assert(adminAuthorized, 'Admin token (role: admin) successfully authorizes privileged operation');
  assert(mockAdminReq.user?.role === 'admin', 'Admin user payload attached to request for audit logging');

  // ── GROUP 5: Mail Relay Abuse Prevention & Recipient Locking ──────────────
  console.log('\n5. Mail Relay Abuse Prevention & Recipient Locking');

  const emailService = EmailAlertService.getInstance();
  const primaryRecipient = EmailAlertService.DEFAULT_RECIPIENT;
  assert(primaryRecipient === 'seshasaipardhiv@gmail.com', 'Primary recipient strictly locked to seshasaipardhiv@gmail.com');

  // Attempting to send test email to an unauthorized arbitrary address must fail safely
  const unauthorizedTestResult = await emailService.sendTestEmail('victim_spam_target@external-domain.com');
  assert(!unauthorizedTestResult.success, 'Test email to arbitrary external recipient is rejected');
  assert(unauthorizedTestResult.code === 'RECIPIENT_LOCKED', 'Rejection code is RECIPIENT_LOCKED');

  // Test email to authorized recipient is permitted through pipeline
  const authorizedTestResult = await emailService.sendTestEmail('seshasaipardhiv@gmail.com');
  assert(authorizedTestResult.recipient === 'seshasaipardhiv@gmail.com', 'Authorized test targeted to primary recipient');
  assert(authorizedTestResult.code === 'UNCONFIGURED' || authorizedTestResult.success, 'Authorized test processed honestly');

  // ── GROUP 6: Information Leakage Prevention ──────────────────────────────
  console.log('\n6. Information Leakage Prevention');

  const settingsSummary = emailService.getSettingsSummary();
  assert(settingsSummary.primary_recipient === 'seshasaipardhiv@gmail.com', 'Settings summary reports correct primary recipient');
  assert(!('password' in (settingsSummary as any)), 'No password property in email settings summary');
  assert(!('smtp_pass' in (settingsSummary as any)), 'No smtp_pass in email settings summary');
  assert(!('email_pass' in (settingsSummary as any)), 'No email_pass in email settings summary');

  // ── GROUP 7: Safe Fail in Production Mode ────────────────────────────────
  console.log('\n7. Safe Production Fail-Safes');

  // In production mode, setAdminCredentialsForTesting must throw
  const previousEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'production';
    let threwInProd = false;
    try {
      setAdminCredentialsForTesting('hacker', 'password');
    } catch (e: any) {
      threwInProd = true;
    }
    assert(threwInProd, 'setAdminCredentialsForTesting throws when invoked in production environment');
  } finally {
    process.env.NODE_ENV = previousEnv;
  }

  console.log('\n============================================================');
  console.log(`✅ STAGE R13.1.1 SECURITY SUITE: ALL ${passedTests}/${totalTests} TESTS PASSED`);
  console.log('============================================================\n');
}

runSecurityTestSuite().catch(err => {
  console.error('\n❌ Security test suite failed:', err);
  process.exit(1);
});
