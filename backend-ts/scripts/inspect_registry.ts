import fs from 'fs';
import path from 'path';

const registryPath = path.resolve('scientific_claim_registry.json');
const raw = JSON.parse(fs.readFileSync(registryPath, 'utf-8'));

console.log('Total claims:', raw.length);

const subsystems: Record<string, number> = {};
for (const c of raw) {
  subsystems[c.subsystem] = (subsystems[c.subsystem] || 0) + 1;
}
console.log('Subsystems count:', Object.keys(subsystems).length);
console.log('Subsystems:', subsystems);

const sevCounts: Record<string, number> = {};
for (const c of raw) {
  const s = c.scientific_risk || 'UNKNOWN';
  sevCounts[s] = (sevCounts[s] || 0) + 1;
}
console.log('Scientific risk:', sevCounts);

const valCounts: Record<string, number> = {};
for (const c of raw) {
  const v = c.validation_status || 'UNKNOWN';
  valCounts[v] = (valCounts[v] || 0) + 1;
}
console.log('Validation status:', valCounts);

const userClaimCounts: Record<string, number> = {};
for (const c of raw) {
  const u = c.evidence_level || 'UNKNOWN';
  userClaimCounts[u] = (userClaimCounts[u] || 0) + 1;
}
console.log('Evidence level:', userClaimCounts);

const userVisible = raw.filter((c: any) => c.user_visible);
const hidden = raw.filter((c: any) => !c.user_visible);
console.log('User visible count:', userVisible.length);
console.log('Hidden claims count:', hidden.length, hidden.map((c: any) => c.claim_id));

const dims = ['implementation_status', 'data_evidence_status', 'calibration_status', 'scientific_validation_status', 'provenance_status', 'user_claim_status'];
for (const d of dims) {
  const counts: Record<string, number> = {};
  for (const c of raw) counts[c[d] || 'UNKNOWN'] = (counts[c[d] || 'UNKNOWN'] || 0) + 1;
  console.log(`[DIM] ${d}:`, counts);
}

