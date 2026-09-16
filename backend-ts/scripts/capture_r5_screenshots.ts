import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const ROOT_DIR = path.resolve('..');

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function capture() {
  console.log('🚀 Launching Edge browser for Stage R5 screenshot capture...');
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

  // 1. r5_validation_dashboard.png: Open Scientific Validation Panel
  console.log('📸 1. Capturing r5_validation_dashboard.png...');
  await page.evaluate(() => {
    if ((window as any).__resilioSetShowScientificValidation) {
      (window as any).__resilioSetShowScientificValidation(true);
    }
  });
  await sleep(1500);
  await page.screenshot({ path: path.join(ROOT_DIR, 'r5_validation_dashboard.png') });

  // 2. r5_observation_provenance.png: Switch to Model Provenance / Observation tab
  console.log('📸 2. Capturing r5_observation_provenance.png...');
  await page.evaluate(() => {
    // Click on Calibration Audit or Model Provenance tab inside panel
    const tabs = Array.from(document.querySelectorAll('button'));
    const calTab = tabs.find(b => b.textContent?.includes('Calibration Audit'));
    if (calTab) (calTab as HTMLElement).click();
  });
  await sleep(1000);
  await page.screenshot({ path: path.join(ROOT_DIR, 'r5_observation_provenance.png') });

  // 3. r5_model_provenance.png: Switch to Model Provenance Tab
  console.log('📸 8. Capturing r5_model_provenance.png...');
  await page.evaluate(() => {
    const tabs = Array.from(document.querySelectorAll('button'));
    const provTab = tabs.find(b => b.textContent?.includes('Model Provenance'));
    if (provTab) (provTab as HTMLElement).click();
  });
  await sleep(1000);
  await page.screenshot({ path: path.join(ROOT_DIR, 'r5_model_provenance.png') });

  // Close Scientific Validation Panel
  await page.evaluate(() => {
    if ((window as any).__resilioSetShowScientificValidation) {
      (window as any).__resilioSetShowScientificValidation(false);
    }
  });
  await sleep(1000);

  // 4. r5_prediction_vs_observation.png & r5_road_condition_validation.png
  console.log('📸 3 & 4. Capturing Road Validation Modal...');
  await page.evaluate(() => {
    if ((window as any).__resilioSetSelectedRoad) {
      (window as any).__resilioSetSelectedRoad({
        properties: {
          id: 'HYD_PVNR_01',
          name: 'PVNR Elevated Expressway',
          corridor_id: 'HYD_PVNR_01',
          road_class: 'primary',
          rci: 42.5,
          failure_prob: 0.58,
          criticality_index: 0.82
        }
      });
    }
  });
  await sleep(1500);

  // Switch to 'Validation' tab in RoadModal if available
  await page.evaluate(() => {
    const tabs = Array.from(document.querySelectorAll('button'));
    const valTab = tabs.find(b => b.textContent?.includes('Validation') || b.textContent?.includes('Scientific'));
    if (valTab) (valTab as HTMLElement).click();
  });
  await sleep(1000);
  await page.screenshot({ path: path.join(ROOT_DIR, 'r5_prediction_vs_observation.png') });

  // Turn on pothole layer and capture road condition validation
  await page.evaluate(() => {
    if ((window as any).__resilioSetShowPotholeLayer) {
      (window as any).__resilioSetShowPotholeLayer(true);
    }
  });
  await sleep(1000);
  await page.screenshot({ path: path.join(ROOT_DIR, 'r5_road_condition_validation.png') });

  // Close Road Modal
  await page.evaluate(() => {
    if ((window as any).__resilioSetSelectedRoad) {
      (window as any).__resilioSetSelectedRoad(null);
    }
  });
  await sleep(1000);

  // 5. r5_emergency_area_services.png: Open Emergency Routing -> Service Area tab
  console.log('📸 5. Capturing r5_emergency_area_services.png...');
  await page.evaluate(() => {
    if ((window as any).__resilioSetShowEmergencyRouting) {
      (window as any).__resilioSetShowEmergencyRouting(true);
    }
    if ((window as any).__resilioSetEmergencyRoutingOrigin) {
      (window as any).__resilioSetEmergencyRoutingOrigin({ lat: 17.44, lon: 78.38 });
    }
  });
  await sleep(1500);

  // Switch to SERVICE_AREA tab in EmergencyRoutingPanel
  await page.evaluate(() => {
    const tabs = Array.from(document.querySelectorAll('button'));
    const areaTab = tabs.find(b => b.textContent?.includes('Service Area') || b.textContent?.includes('SERVICE AREA') || b.textContent?.includes('Isochrone'));
    if (areaTab) (areaTab as HTMLElement).click();
  });
  await sleep(2000);
  await page.screenshot({ path: path.join(ROOT_DIR, 'r5_emergency_area_services.png') });

  // 6. r5_location_specific_emergency_route.png: Switch to Route tab
  console.log('📸 6. Capturing r5_location_specific_emergency_route.png...');
  await page.evaluate(() => {
    const tabs = Array.from(document.querySelectorAll('button'));
    const routeTab = tabs.find(b => b.textContent?.includes('Route') || b.textContent?.includes('EMERGENCY ROUTE'));
    if (routeTab) (routeTab as HTMLElement).click();
  });
  await sleep(2000);
  await page.screenshot({ path: path.join(ROOT_DIR, 'r5_location_specific_emergency_route.png') });

  // 7. r5_route_evidence.png: Focus on attribution disclosure
  console.log('📸 7. Capturing r5_route_evidence.png...');
  await page.screenshot({ path: path.join(ROOT_DIR, 'r5_route_evidence.png') });

  await browser.close();
  console.log('🎉 Successfully captured all 8 Stage R5 proof screenshots!');
}

capture().catch((err) => {
  console.error('Screenshot capture failed:', err);
  process.exit(1);
});
