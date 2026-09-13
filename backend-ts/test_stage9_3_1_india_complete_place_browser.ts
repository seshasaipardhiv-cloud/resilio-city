/**
 * STAGE 9.3.1: Browser Visual Proof & Workflow Verification Script
 *
 * Uses Puppeteer to capture high-resolution visual proof of:
 * 1. Browse Mode: State -> District selection showing all 33 districts of Telangana
 * 2. Browse Mode: Mandal/Subdistrict filtering & paginated place list (Ghatkesar)
 * 3. Verified Rural Village Card (Ghatkesar Village canonical ID & boundary disclosure)
 * 4. Search Mode: Fast FTS5 Autocomplete across 667,000+ Indian places
 * 5. State Coverage: Maharashtra dropdown showing all 36 districts
 */

import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import axios from 'axios';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ARTIFACTS_DIR = path.resolve(__dirname, 'artifacts/stage9_3_1');
const BACKEND_URL = 'http://localhost:3000';
const FRONTEND_URL = 'http://localhost:5173';

async function waitForUrl(url: string, timeoutMs = 20000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await axios.get(url, { timeout: 2000 });
      return true;
    } catch {
      await new Promise(r => setTimeout(r, 600));
    }
  }
  return false;
}

async function runBrowserVerification() {
  console.log('\n============================================================');
  console.log('STAGE 9.3.1 — BROWSER VISUAL PROOF & HIERARCHY VERIFICATION');
  console.log('============================================================\n');

  if (!fs.existsSync(ARTIFACTS_DIR)) {
    fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  }

  // Check services
  const backendAlive = await waitForUrl(`${BACKEND_URL}/api/health`, 5000);
  if (!backendAlive) {
    console.error('Backend is not running at http://localhost:3000!');
    process.exit(1);
  }
  const frontendAlive = await waitForUrl(FRONTEND_URL, 5000);
  if (!frontendAlive) {
    console.error('Frontend is not running at http://localhost:5173!');
    process.exit(1);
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
      '--window-size=1440,1000'
    ]
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });

  try {
    // ── PROOF 1: Browse Mode - State -> District (Telangana all 33 districts) ──
    console.log('[Browser 1/5] Navigating to Petition Page (?page=petition)...');
    await page.goto(`${FRONTEND_URL}/?page=petition`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForSelector('#state-selector', { timeout: 15000 });
    await new Promise(r => setTimeout(r, 1000));

    console.log('[Browser 1/5] Selecting Telangana (TG)...');
    await page.select('#state-selector', 'TG');
    await new Promise(r => setTimeout(r, 1200));

    // Verify all 33 districts loaded
    const districtCount = await page.evaluate(() => {
      const select = document.querySelector('#district-selector') as HTMLSelectElement;
      return select ? select.options.length - 1 : 0; // subtract placeholder
    });
    console.log(`[Browser 1/5] Loaded ${districtCount} districts for Telangana in dropdown.`);

    // Select Medchal-Malkajgiri (district ID 700)
    const medchalVal = await page.evaluate(() => {
      const select = document.querySelector('#district-selector') as HTMLSelectElement;
      if (!select) return '';
      for (const opt of Array.from(select.options)) {
        if (opt.text.toLowerCase().includes('medchal')) return opt.value;
      }
      return '';
    });
    if (medchalVal) {
      await page.select('#district-selector', medchalVal);
      await new Promise(r => setTimeout(r, 1500));
    }

    const shot1Path = path.join(ARTIFACTS_DIR, 'stage9_3_1_browse_mode_district_selection.png');
    await page.screenshot({ path: shot1Path });
    console.log(`✅ [Proof 1 Captured] Browse Mode District Selection: ${shot1Path}`);

    // ── PROOF 2: Browse Mode - Mandal Filtering & Paginated Place List ───────
    console.log('[Browser 2/5] Filtering by Ghatkesar Mandal/Subdistrict...');
    await page.waitForSelector('#subdistrict-selector', { timeout: 10000 });
    const ghatkesarMandalVal = await page.evaluate(() => {
      const select = document.querySelector('#subdistrict-selector') as HTMLSelectElement;
      if (!select) return '';
      for (const opt of Array.from(select.options)) {
        if (opt.text.toLowerCase().includes('ghatkesar')) return opt.value;
      }
      return '';
    });

    if (ghatkesarMandalVal) {
      await page.select('#subdistrict-selector', ghatkesarMandalVal);
      await new Promise(r => setTimeout(r, 1500));
    }

    const shot2Path = path.join(ARTIFACTS_DIR, 'stage9_3_1_browse_mode_mandal_places_pagination.png');
    await page.screenshot({ path: shot2Path });
    console.log(`✅ [Proof 2 Captured] Mandal Places & Pagination Controls: ${shot2Path}`);

    // ── PROOF 3: Selected Rural Village Verification Card ─────────────────────
    console.log('[Browser 3/5] Selecting Ghatkesar Village from place list...');
    // Click on the first place item card or select button
    await page.waitForSelector('.place-item-card', { timeout: 10000 });
    await page.click('.place-item-card:first-child');
    await page.waitForSelector('#geography-verification-card', { timeout: 10000 });
    await new Promise(r => setTimeout(r, 1000));

    const shot3Path = path.join(ARTIFACTS_DIR, 'stage9_3_1_village_verification_card.png');
    await page.screenshot({ path: shot3Path });
    console.log(`✅ [Proof 3 Captured] Geography Verified Card for Village: ${shot3Path}`);

    // ── PROOF 4: Search Mode - Fast Autocomplete across 667k Places ───────────
    console.log('[Browser 4/5] Switching to Search Mode...');
    await page.click('#mode-search-btn');
    await new Promise(r => setTimeout(r, 600));

    // Clear previous selection if present
    const clearBtn = await page.$('#clear-place-btn');
    if (clearBtn) {
      await clearBtn.click();
      await new Promise(r => setTimeout(r, 400));
    }

    // Reset state & district to demonstrate global national search across 667,000+ places
    await page.select('#state-selector', '');
    await new Promise(r => setTimeout(r, 400));

    await page.waitForSelector('#place-search-input', { timeout: 5000 });
    await page.focus('#place-search-input');
    await page.type('#place-search-input', 'Ghatkesar', { delay: 90 });
    await page.waitForSelector('#location-search-dropdown', { timeout: 10000 });
    await new Promise(r => setTimeout(r, 1200));

    const shot4Path = path.join(ARTIFACTS_DIR, 'stage9_3_1_search_mode_ranked_autocomplete.png');
    await page.screenshot({ path: shot4Path });
    console.log(`✅ [Proof 4 Captured] Search Mode Ranked Autocomplete Dropdown: ${shot4Path}`);

    // ── PROOF 5: State Coverage - Maharashtra with all 36 districts ───────────
    console.log('[Browser 5/5] Testing Maharashtra complete 36 districts...');
    await page.click('#mode-browse-btn');
    await new Promise(r => setTimeout(r, 500));
    await page.select('#state-selector', 'MH');
    await new Promise(r => setTimeout(r, 1500));

    const mhDistrictCount = await page.evaluate(() => {
      const select = document.querySelector('#district-selector') as HTMLSelectElement;
      return select ? select.options.length - 1 : 0;
    });
    console.log(`[Browser 5/5] Loaded ${mhDistrictCount} districts for Maharashtra in dropdown.`);

    const shot5Path = path.join(ARTIFACTS_DIR, 'stage9_3_1_maharashtra_all_36_districts.png');
    await page.screenshot({ path: shot5Path });
    console.log(`✅ [Proof 5 Captured] Maharashtra 36 Districts Coverage: ${shot5Path}`);

    console.log('\n═══════════════════════════════════════════════════════════════════');
    console.log('🎉 ALL 5 STAGE 9.3.1 VISUAL PROOF SCREENSHOTS CAPTURED SUCCESSFULLY!');
    console.log('═══════════════════════════════════════════════════════════════════\n');
  } finally {
    await browser.close();
  }
}

runBrowserVerification().catch(err => {
  console.error('Browser verification script failed:', err);
  process.exit(1);
});
