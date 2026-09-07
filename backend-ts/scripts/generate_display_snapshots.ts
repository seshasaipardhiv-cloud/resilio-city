import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DisplaySnapshotService } from '../engine/display_snapshot_service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  console.log('=== Stage 9.2B: Precomputing Lightweight City Display Snapshots ===');
  const simDir = DisplaySnapshotService.getSimulationStorageDirectory();
  const displayDir = DisplaySnapshotService.getDisplayStorageDirectory();

  if (!fs.existsSync(displayDir)) {
    fs.mkdirSync(displayDir, { recursive: true });
  }

  const files = fs.readdirSync(simDir).filter(f => f.endsWith('.json') && !f.includes('.tmp') && !f.includes('.meta'));
  console.log(`Found ${files.length} simulation snapshots in ${simDir}.\n`);

  // Prioritize primary cities first
  const priority = [
    'techno_hyderabad.json',
    'coimbatore.json',
    'cyber_bangalore.json',
    'coastal_mumbai.json',
    'kanpur.json'
  ];

  const sortedFiles = [
    ...priority.filter(f => files.includes(f)),
    ...files.filter(f => !priority.includes(f))
  ];

  let generatedCount = 0;
  let skippedCount = 0;

  for (const file of sortedFiles) {
    const cityId = file.replace(/\.json$/, '');
    const simPath = path.join(simDir, file);
    const gzPath = DisplaySnapshotService.getDisplayGzSnapshotPath(cityId);
    const metaPath = DisplaySnapshotService.getDisplayMetadataPath(cityId);
    const legacyJsonPath = path.join(displayDir, `${cityId}.json`);

    const simMtime = fs.statSync(simPath).mtimeMs;
    let displayMtime = 0;
    if (fs.existsSync(gzPath) && fs.existsSync(metaPath)) {
      displayMtime = fs.statSync(gzPath).mtimeMs;
    }

    if (displayMtime >= simMtime) {
      // Remove legacy raw file if present
      if (fs.existsSync(legacyJsonPath)) {
        try { fs.unlinkSync(legacyJsonPath); } catch {}
      }
      console.log(`[SKIP] Compressed display snapshot for '${cityId}' is already up-to-date.`);
      skippedCount++;
      continue;
    }

    try {
      console.log(`\nProcessing '${cityId}' (${(fs.statSync(simPath).size / 1024 / 1024).toFixed(1)} MB on disk)...`);
      const t0 = Date.now();
      await DisplaySnapshotService.buildDisplaySnapshotFromSimulation(cityId);
      generatedCount++;

      // Suggest GC if available
      if (typeof global.gc === 'function') {
        global.gc();
      }
    } catch (err: any) {
      console.error(`[ERROR] Failed generating display snapshot for '${cityId}':`, err?.message);
    }
  }

  console.log(`\n=== Display Snapshot Generation Complete ===`);
  console.log(`Generated: ${generatedCount}, Skipped: ${skippedCount}, Total: ${sortedFiles.length}`);
}

main().catch(console.error);
