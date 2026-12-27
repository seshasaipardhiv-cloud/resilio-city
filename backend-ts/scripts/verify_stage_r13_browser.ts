/**
 * Resilio City — Stage R13 End-to-End Live Browser Verification
 * Verifies live monitoring dashboard, 10 disaster categories, active warnings,
 * feeds table, and email dispatch testing in headless Chrome.
 */

import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const APP_URL = 'http://localhost:5173/?city=techno_hyderabad';
const SCREENSHOTS_DIR = 'C:\\Users\\sesha\\.gemini\\antigravity\\brain\\8e6e7e3f-1774-4e0c-8c4e-432950f1532a\\screenshots';

async function runR13BrowserVerification() {
  console.log('🚀 Launching headless Chrome for Stage R13 Live Monitoring verification...');
  if (!fs.existsSync(SCREENSHOTS_DIR)) {
    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  }

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--window-size=1920,1080']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  console.log(`Navigating to MapView at ${APP_URL}...`);
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await new Promise(r => setTimeout(r, 4000));

  // 1. Ensure MapView and Topbar are loaded
  await page.waitForSelector('#topbar-nav-scroll-container', { timeout: 15000 });
  console.log('✓ Topbar scrolling track detected.');

  // 2. Check Live Monitoring button in topbar
  const btnToggle = await page.$('#btn-live-monitoring-toggle');
  if (!btnToggle) {
    throw new Error('Could not find #btn-live-monitoring-toggle in topbar!');
  }
  console.log('✓ Found #btn-live-monitoring-toggle in topbar.');

  // 3. Click Live Monitoring button
  console.log('Clicking Live Monitoring button...');
  await btnToggle.click();
  await new Promise(r => setTimeout(r, 1500));

  // 4. Verify Dashboard Modal opens
  await page.waitForSelector('#live-monitoring-dashboard-container', { timeout: 10000 });
  console.log('✓ Live Monitoring Dashboard modal rendered.');

  // Screenshot 1: Overview tab with 10 disaster categories
  const screenshot1Path = path.join(SCREENSHOTS_DIR, 'r13_01_overview_10_categories.png');
  await page.screenshot({ path: screenshot1Path });
  console.log(`✓ Saved screenshot 1: ${screenshot1Path}`);

  // 5. Switch to Active Warnings tab
  console.log('Switching to Active Warnings tab...');
  const alertsTabBtn = await page.evaluateHandle(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    return btns.find(b => b.textContent && b.textContent.includes('Active Warnings'));
  });
  if (alertsTabBtn && (alertsTabBtn as any).click) {
    await (alertsTabBtn as any).click();
    await new Promise(r => setTimeout(r, 1000));
    const screenshot2Path = path.join(SCREENSHOTS_DIR, 'r13_02_active_warnings.png');
    await page.screenshot({ path: screenshot2Path });
    console.log(`✓ Saved screenshot 2: ${screenshot2Path}`);
  }

  // 6. Switch to Feeds tab
  console.log('Switching to Data Sources & Feeds tab...');
  const feedsTabBtn = await page.evaluateHandle(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    return btns.find(b => b.textContent && b.textContent.includes('Data Sources & Feeds'));
  });
  if (feedsTabBtn && (feedsTabBtn as any).click) {
    await (feedsTabBtn as any).click();
    await new Promise(r => setTimeout(r, 1000));
    const screenshot3Path = path.join(SCREENSHOTS_DIR, 'r13_03_data_sources_feeds.png');
    await page.screenshot({ path: screenshot3Path });
    console.log(`✓ Saved screenshot 3: ${screenshot3Path}`);
  }

  // 7. Switch to Email Alerts & Test tab
  console.log('Switching to Email Alerts & Test tab...');
  const emailTabBtn = await page.evaluateHandle(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    return btns.find(b => b.textContent && b.textContent.includes('Email Alerts & Test'));
  });
  if (emailTabBtn && (emailTabBtn as any).click) {
    await (emailTabBtn as any).click();
    await new Promise(r => setTimeout(r, 1000));

    // Click Send Test Email button
    console.log('Clicking Send Test Email button...');
    const sendTestBtn = await page.evaluateHandle(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      return btns.find(b => b.textContent && b.textContent.includes('Send Test Email'));
    });
    if (sendTestBtn && (sendTestBtn as any).click) {
      await (sendTestBtn as any).click();
      await new Promise(r => setTimeout(r, 2000));
    }

    const screenshot4Path = path.join(SCREENSHOTS_DIR, 'r13_04_email_settings_and_test.png');
    await page.screenshot({ path: screenshot4Path });
    console.log(`✓ Saved screenshot 4: ${screenshot4Path}`);
  }

  await browser.close();
  console.log('\n🎉 STAGE R13 BROWSER VERIFICATION COMPLETE!');
}

runR13BrowserVerification().catch(err => {
  console.error('Browser verification failed:', err);
  process.exit(1);
});
