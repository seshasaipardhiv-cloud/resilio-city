/**
 * Stage 9.3: Browser Verification Script
 * Uses Puppeteer to capture high-resolution visual proof of:
 * 1. Indian Location Selector with locked India, State & District selection
 * 2. Ranked Autocomplete dropdown with place type badges
 * 3. Automated Geographical Verification card (Canonical ID & Boundary Confirmation)
 * 4. Actionable Admin Review Workflow buttons ([Approve Geography], [Request Correction], [Reject])
 */

import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn, ChildProcess } from 'child_process';
import axios from 'axios';
import { createPetition, loginAdmin, setAdminCredentialsForTesting } from './engine/auth_petition_engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ARTIFACTS_DIR = path.resolve(__dirname, 'artifacts/stage9_3');
const BACKEND_URL = 'http://localhost:3000';
const FRONTEND_URL = 'http://localhost:5173';

async function waitForUrl(url: string, timeoutMs = 30000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await axios.get(url, { timeout: 2000 });
      return true;
    } catch {
      await new Promise(r => setTimeout(r, 800));
    }
  }
  return false;
}

async function runBrowserVerification() {
  console.log('\n============================================================');
  console.log('STAGE 9.3 — BROWSER VISUAL PROOF & WORKFLOW VERIFICATION');
  console.log('============================================================\n');

  if (!fs.existsSync(ARTIFACTS_DIR)) {
    fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  }

  // Ensure test review_required petition exists for admin visual verification
  const testRevPetition = createPetition({
    user_name: 'Gram Panchayat Officer',
    user_email: 'gramsevak@telangana.gov.in',
    user_phone: '+91 94400 12345',
    city_name: 'Ghatkesar Rural',
    state: 'Telangana',
    district: 'Medchal-Malkajgiri',
    country: 'India',
    canonical_place_id: 'IN-TG-VIL-GHATKESAR',
    place_type: 'VILLAGE',
    geographical_status: 'REVIEW_REQUIRED',
    reason: 'Village connecting outer ring road requires resilience assessment and official review.'
  });
  console.log(`[Setup] Prepared test petition for admin review: ${testRevPetition.id}`);

  let backendProc: ChildProcess | null = null;
  let frontendProc: ChildProcess | null = null;

  // Check if backend is alive
  const backendAlive = await waitForUrl(`${BACKEND_URL}/api/health`, 2000);
  if (!backendAlive) {
    console.log('[Setup] Launching Backend Server on port 3000...');
    backendProc = spawn('npx', ['tsx', 'server.ts'], {
      cwd: __dirname,
      shell: true,
      stdio: 'ignore'
    });
    const ready = await waitForUrl(`${BACKEND_URL}/api/health`, 25000);
    if (!ready) throw new Error('Backend failed to start on port 3000 within 25s');
    console.log('[Setup] Backend server active and healthy.');
  } else {
    console.log('[Setup] Existing Backend server detected at http://localhost:3000');
  }

  // Check if frontend is alive
  const frontendAlive = await waitForUrl(FRONTEND_URL, 2000);
  if (!frontendAlive) {
    console.log('[Setup] Launching Frontend Vite Server on port 5173...');
    const frontendDir = path.resolve(__dirname, '../frontend');
    frontendProc = spawn('npm', ['run', 'dev'], {
      cwd: frontendDir,
      shell: true,
      stdio: 'ignore'
    });
    const ready = await waitForUrl(FRONTEND_URL, 25000);
    if (!ready) throw new Error('Frontend failed to start on port 5173 within 25s');
    console.log('[Setup] Frontend server active.');
  } else {
    console.log('[Setup] Existing Frontend server detected at http://localhost:5173');
  }

  console.log(`[Puppeteer] Launching Chrome from: ${CHROME_PATH}`);
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--window-size=1440,900'
    ]
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  try {
    // ── SCREENSHOT 1: Structured Location Selector ─────────────────────────────
    console.log('[Browser] Navigating to Petition Page (?page=petition)...');
    await page.goto(`${FRONTEND_URL}/?page=petition`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForSelector('#state-selector', { timeout: 15000 });
    await new Promise(r => setTimeout(r, 1500));

    const shot1Path = path.join(ARTIFACTS_DIR, 'stage9_3_india_location_selector_modal.png');
    await page.screenshot({ path: shot1Path });
    console.log(`✅ [Proof 1 Captured] Location Selector Modal: ${shot1Path}`);

    // ── SCREENSHOT 2: Ranked Autocomplete Dropdown ──────────────────────────────
    console.log('[Browser] Selecting Telangana and searching "Hyd"...');
    await page.select('#state-selector', 'Telangana');
    await new Promise(r => setTimeout(r, 800));

    const searchInput = await page.$('#place-search-input');
    if (searchInput) {
      await searchInput.type('Hyd', { delay: 100 });
    }
    await page.waitForSelector('#location-search-dropdown', { timeout: 10000 });
    await new Promise(r => setTimeout(r, 1000));

    const shot2Path = path.join(ARTIFACTS_DIR, 'stage9_3_india_location_autocomplete_dropdown.png');
    await page.screenshot({ path: shot2Path });
    console.log(`✅ [Proof 2 Captured] Ranked Autocomplete Dropdown: ${shot2Path}`);

    // ── SCREENSHOT 3: Geography Verified Card ─────────────────────────────────
    console.log('[Browser] Selecting Hyderabad from dropdown...');
    await page.click('#location-search-dropdown > div:first-child');
    await page.waitForSelector('#geography-verification-card', { timeout: 10000 });
    await new Promise(r => setTimeout(r, 1000));

    const shot3Path = path.join(ARTIFACTS_DIR, 'stage9_3_india_geography_verified_card.png');
    await page.screenshot({ path: shot3Path });
    console.log(`✅ [Proof 3 Captured] Geography Verified Card: ${shot3Path}`);

    // ── SCREENSHOT 4: Admin Dashboard Actionable Review Buttons ────────────────
    console.log('[Browser] Navigating to Admin Dashboard (?page=admin)...');
    await page.goto(`${FRONTEND_URL}/?page=admin`, { waitUntil: 'domcontentloaded', timeout: 25000 });

    // Set dynamic admin test credentials in memory & reload
    const testAdminUser = 'admin_verifier';
    const testAdminPass = 'secure_test_pass_' + Date.now();
    setAdminCredentialsForTesting(testAdminUser, testAdminPass);
    const adminLogin = loginAdmin(testAdminUser, testAdminPass);
    const realAdminToken = adminLogin.token || '';
    await page.evaluate(({ tok, u }) => {
      localStorage.setItem('resilio_admin_token', tok);
      localStorage.setItem('resilio_user', JSON.stringify({ username: u, role: 'admin' }));
    }, { tok: realAdminToken, u: testAdminUser });
    await page.goto(`${FRONTEND_URL}/?page=admin`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await new Promise(r => setTimeout(r, 2500));

    const shot4Path = path.join(ARTIFACTS_DIR, 'stage9_3_admin_geographical_review_actions.png');
    await page.screenshot({ path: shot4Path });
    console.log(`✅ [Proof 4 Captured] Admin Geographical Review Action Buttons: ${shot4Path}`);

    console.log('\n═══════════════════════════════════════════════════════════════════');
    console.log('🎉 ALL 4 BROWSER VISUAL PROOF SCREENSHOTS CAPTURED SUCCESSFULLY!');
    console.log('═══════════════════════════════════════════════════════════════════\n');
  } finally {
    await browser.close();
    if (backendProc) {
      backendProc.kill();
      console.log('[Cleanup] Stopped spawned backend server process.');
    }
    if (frontendProc) {
      frontendProc.kill();
      console.log('[Cleanup] Stopped spawned frontend server process.');
    }
  }
}

runBrowserVerification().catch(err => {
  console.error('Browser verification failed:', err);
  process.exit(1);
});
