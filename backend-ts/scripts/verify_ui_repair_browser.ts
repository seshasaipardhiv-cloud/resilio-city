import puppeteer from 'puppeteer-core';
import path from 'path';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const APP_URL = 'http://localhost:5173/?city=techno_hyderabad';
const ARTIFACTS_DIR = path.resolve('artifacts', 'stage_r12_2_ui_repair');

async function runBrowserVerification() {
  console.log('🚀 Launching headless Chrome for live UI regression repair verification...');
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--window-size=1920,1080']
  });

  const page = await browser.newPage();

  console.log(`Navigating directly to MapView at ${APP_URL}...`);
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await new Promise(r => setTimeout(r, 4000));

  // Ensure we are in MapView
  await page.waitForSelector('#topbar-nav-scroll-container', { timeout: 15000 });
  console.log('✓ MapView top toolbar detected successfully.');

  // Ensure Flood hazard is selected to view the flood engine panel
  const hazardSelect = await page.$('select');
  if (hazardSelect) {
    await page.evaluate(() => {
      // Find hazard select
      const selects = document.querySelectorAll('select');
      for (const s of selects) {
        for (let i = 0; i < s.options.length; i++) {
          const opt = s.options[i];
          if (opt && opt.value === 'Flood') {
            s.selectedIndex = i;
            s.dispatchEvent(new Event('change', { bubbles: true }));
            return;
          }
        }
      }
    });
    await new Promise(r => setTimeout(r, 1000));
  }

  // --- VIEWPORT 1: 1920x1080 ---
  console.log('\n--- Viewport 1: 1920x1080 (Desktop Full HD) ---');
  await page.setViewport({ width: 1920, height: 1080 });
  await new Promise(r => setTimeout(r, 1000));

  // Verify Flood Model Panel
  const floodPanel = await page.$('#flood-model-panel');
  console.log(`Flood model panel present: ${floodPanel !== null}`);

  const floodTitle = await page.$eval('#flood-model-panel', el => el.textContent);
  console.log(`Flood model panel text snippet: ${floodTitle?.slice(0, 80)}...`);

  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '01_viewport_1920_full_layout.png') });
  console.log('✓ Captured 01_viewport_1920_full_layout.png');

  // Open Reports menu popover
  const reportsToggle = await page.$('#btn-reports-menu-toggle');
  if (reportsToggle) {
    await reportsToggle.click();
    await new Promise(r => setTimeout(r, 600));
    const popover = await page.$('#reports-popover-menu');
    console.log(`Reports popover menu opened: ${popover !== null}`);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, '02_reports_popover_open_1920.png') });
    console.log('✓ Captured 02_reports_popover_open_1920.png');
    // Close popover
    await page.keyboard.press('Escape');
    await new Promise(r => setTimeout(r, 400));
  }

  // --- VIEWPORT 2: 1440x900 ---
  console.log('\n--- Viewport 2: 1440x900 (Desktop Laptop - Screenshot Resolution) ---');
  await page.setViewport({ width: 1440, height: 900 });
  await new Promise(r => setTimeout(r, 1000));

  // Check scroll buttons and container state
  const scrollStateBefore = await page.evaluate(() => {
    const el = document.getElementById('topbar-nav-scroll-container');
    const btnLeft = document.getElementById('btn-topbar-scroll-left');
    const btnRight = document.getElementById('btn-topbar-scroll-right');
    return {
      scrollLeft: el?.scrollLeft,
      scrollWidth: el?.scrollWidth,
      clientWidth: el?.clientWidth,
      btnLeftDisabled: btnLeft?.getAttribute('disabled'),
      btnLeftColor: window.getComputedStyle(btnLeft as Element).color,
      btnRightColor: window.getComputedStyle(btnRight as Element).color
    };
  });
  console.log('Scroll state before scroll:', scrollStateBefore);

  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '03_viewport_1440_before_scroll.png') });
  console.log('✓ Captured 03_viewport_1440_before_scroll.png');

  // Click scroll right button twice to reveal Model Validation and Municipal Data
  const btnRight = await page.$('#btn-topbar-scroll-right');
  if (btnRight) {
    console.log('Clicking #btn-topbar-scroll-right...');
    await btnRight.click();
    await new Promise(r => setTimeout(r, 500));
    await btnRight.click();
    await new Promise(r => setTimeout(r, 800));
  }

  const scrollStateAfter = await page.evaluate(() => {
    const el = document.getElementById('topbar-nav-scroll-container');
    const btnLeft = document.getElementById('btn-topbar-scroll-left');
    const btnRight = document.getElementById('btn-topbar-scroll-right');
    return {
      scrollLeft: el?.scrollLeft,
      scrollWidth: el?.scrollWidth,
      clientWidth: el?.clientWidth,
      btnLeftColor: window.getComputedStyle(btnLeft as Element).color,
      btnRightColor: window.getComputedStyle(btnRight as Element).color
    };
  });
  console.log('Scroll state after scrolling right:', scrollStateAfter);

  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '04_viewport_1440_after_scroll_right.png') });
  console.log('✓ Captured 04_viewport_1440_after_scroll_right.png');

  // Click scroll left button to scroll back
  const btnLeft = await page.$('#btn-topbar-scroll-left');
  if (btnLeft) {
    console.log('Clicking #btn-topbar-scroll-left...');
    await btnLeft.click();
    await new Promise(r => setTimeout(r, 500));
    await btnLeft.click();
    await new Promise(r => setTimeout(r, 800));
  }

  // --- VIEWPORT 3: 1280x800 ---
  console.log('\n--- Viewport 3: 1280x800 (Compact Laptop) ---');
  await page.setViewport({ width: 1280, height: 800 });
  await new Promise(r => setTimeout(r, 1000));
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '05_viewport_1280_compact.png') });
  console.log('✓ Captured 05_viewport_1280_compact.png');

  // --- VIEWPORT 4: 1024x768 ---
  console.log('\n--- Viewport 4: 1024x768 (Tablet Landscape) ---');
  await page.setViewport({ width: 1024, height: 768 });
  await new Promise(r => setTimeout(r, 1000));
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '06_viewport_1024_tablet.png') });
  console.log('✓ Captured 06_viewport_1024_tablet.png');

  // --- VIEWPORT 5: 768x1024 ---
  console.log('\n--- Viewport 5: 768x1024 (Tablet Portrait) ---');
  await page.setViewport({ width: 768, height: 1024 });
  await new Promise(r => setTimeout(r, 1000));
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, '07_viewport_768_portrait.png') });
  console.log('✓ Captured 07_viewport_768_portrait.png');

  // Reset to 1440x900 for city switching test
  console.log('\n--- City Context Switching Test ---');
  await page.setViewport({ width: 1440, height: 900 });
  await new Promise(r => setTimeout(r, 600));

  const citySelect = await page.$('#select-city-nav');
  if (citySelect) {
    // Switch to another city (e.g. Bangalore or Mumbai)
    const options = await page.$$eval('#select-city-nav option', opts => opts.map(o => ({ value: o.value, text: o.textContent })));
    console.log(`Available cities in dropdown: ${options.map(o => o.text).join(', ')}`);
    const targetCity = options[1];
    if (targetCity && targetCity.value) {
      await page.select('#select-city-nav', targetCity.value);
      await new Promise(r => setTimeout(r, 2000));
      console.log(`Switched to city: ${targetCity.text}`);
      await page.screenshot({ path: path.join(ARTIFACTS_DIR, '08_city_switch_retention.png') });
      console.log('✓ Captured 08_city_switch_retention.png');
    }
  }

  // Monte Carlo toggle test on flood model panel
  console.log('\n--- Monte Carlo Mode Selector Test ---');
  const btnMonteCarlo = await page.$('#btn-flood-mode-monte-carlo');
  if (btnMonteCarlo) {
    await btnMonteCarlo.click();
    await new Promise(r => setTimeout(r, 500));
    const seedInput = await page.$('#flood-sim-seed-input');
    console.log(`PRNG Seed input revealed: ${seedInput !== null}`);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, '09_flood_monte_carlo_mode.png') });
    console.log('✓ Captured 09_flood_monte_carlo_mode.png');
  }

  await browser.close();
  console.log('\n🎉 Live browser verification completed successfully with all screenshot artifacts saved!');
}

runBrowserVerification().catch(err => {
  console.error('❌ Browser verification error:', err);
  process.exit(1);
});
