import fs from 'fs';
import path from 'path';

const raw = JSON.parse(fs.readFileSync('scientific_claim_registry.json', 'utf-8'));

for (let i = 0; i < 18; i++) {
  const c = raw[i];
  console.log(`[${i+1}] ${c.claim_id} | ${c.subsystem} | ${c.feature}`);
  console.log(`    claim_text: ${c.claim_text.substring(0, 80)}...`);
  console.log(`    impl: ${c.implementation_status} | data: ${c.data_status} | cal: ${c.calibration_status} | val: ${c.validation_status} | evid: ${c.evidence_level}`);
}
