import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const ROOT_DIR = path.resolve('..');

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function captureR6Screenshots() {
  console.log('🚀 Launching Edge browser for Stage R6 screenshot verification...');
  const browser = await puppeteer.launch({
    executablePath: EDGE_PATH,
    headless: true,
    defaultViewport: { width: 1920, height: 1080 },
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu']
  });

  const page = await browser.newPage();
  console.log('🌐 Navigating to http://localhost:5173...');
  await page.goto('http://localhost:5173', { waitUntil: 'networkidle0', timeout: 30000 });
  await sleep(2000);

  // 1. r6_clean_global_navbar.png: Navbar without Scientific Validation button
  console.log('📸 1. Capturing r6_clean_global_navbar.png...');
  await page.screenshot({ path: path.join(ROOT_DIR, 'r6_clean_global_navbar.png') });

  // 2. r6_no_validation_before_road_selection.png: Clean MapView before road selection
  console.log('📸 2. Capturing r6_no_validation_before_road_selection.png...');
  await page.screenshot({ path: path.join(ROOT_DIR, 'r6_no_validation_before_road_selection.png') });

  // 3. r6_selected_road_modal.png: Open RoadModal for a road
  console.log('📸 3. Capturing r6_selected_road_modal.png...');
  await page.evaluate(() => {
    if ((window as any).__resilioSetSelectedRoad) {
      (window as any).__resilioSetSelectedRoad({
        properties: {
          id: 'HYD_PVNR_01',
          name: 'PVNR Expressway Lower Corridor',
          road_name: 'PVNR Expressway Lower Corridor',
          highway: 'primary',
          rci: 48.5,
          criticality: 0.88,
          failure_probability: 0.65,
          lanes: 4,
          surface: 'asphalt',
          damage_type: 'pothole',
          corridor_id: 'CORRIDOR_PVNR_AIRPORT_EXP',
          city_name: 'Hyderabad'
        }
      });
    }
  });
  await sleep(1500);
  await page.screenshot({ path: path.join(ROOT_DIR, 'r6_selected_road_modal.png') });

  // 4. r6_road_scientific_validation.png: Switch to Scientific Validation tab inside RoadModal
  console.log('📸 4. Capturing r6_road_scientific_validation.png...');
  await page.evaluate(() => {
    const valTab = document.querySelector('#tab-validation') || Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Scientific Validation'));
    if (valTab) (valTab as HTMLElement).click();
  });
  await sleep(1500);
  await page.screenshot({ path: path.join(ROOT_DIR, 'r6_road_scientific_validation.png') });

  // 5. r6_second_road_validation_context.png: Switch to a DIFFERENT road
  console.log('📸 5. Capturing r6_second_road_validation_context.png...');
  await page.evaluate(() => {
    if ((window as any).__resilioSetSelectedRoad) {
      (window as any).__resilioSetSelectedRoad({
        properties: {
          id: 'BLR_ORR_04',
          name: 'Outer Ring Road Bellandur',
          road_name: 'Outer Ring Road Bellandur',
          highway: 'trunk',
          rci: 32.0,
          criticality: 0.94,
          failure_probability: 0.78,
          lanes: 6,
          surface: 'asphalt',
          damage_type: 'water_intrusion',
          corridor_id: 'CORRIDOR_BLR_ORR_IT_CORRIDOR',
          city_name: 'Bengaluru'
        }
      });
    }
  });
  await sleep(1500);
  await page.screenshot({ path: path.join(ROOT_DIR, 'r6_second_road_validation_context.png') });

  // Close RoadModal
  await page.evaluate(() => {
    if ((window as any).__resilioSetSelectedRoad) {
      (window as any).__resilioSetSelectedRoad(null);
    }
  });
  await sleep(1000);

  // 6. r6_emergency_location_workflow.png: Open Emergency Routing with location snapping
  console.log('📸 6. Capturing r6_emergency_location_workflow.png...');
  await page.evaluate(() => {
    if ((window as any).__resilioSetShowEmergencyRouting) {
      (window as any).__resilioSetShowEmergencyRouting(true);
    }
    if ((window as any).__resilioSetEmergencyRoutingOrigin) {
      (window as any).__resilioSetEmergencyRoutingOrigin({ lat: 17.4401, lon: 78.3489 });
    }
  });
  await sleep(2000);
  await page.screenshot({ path: path.join(ROOT_DIR, 'r6_emergency_location_workflow.png') });

  // Close Emergency Routing
  await page.evaluate(() => {
    if ((window as any).__resilioSetShowEmergencyRouting) {
      (window as any).__resilioSetShowEmergencyRouting(false);
    }
  });
  await sleep(1000);

  // 7. r6_final_ui_layout.png: Final clean UI layout
  console.log('📸 7. Capturing r6_final_ui_layout.png...');
  await page.screenshot({ path: path.join(ROOT_DIR, 'r6_final_ui_layout.png') });

  await browser.close();
  console.log('✅ All 7 Stage R6 screenshots captured successfully!');
}

captureR6Screenshots().catch(err => {
  console.error('Screenshot capture failed:', err);
  process.exit(1);
});
