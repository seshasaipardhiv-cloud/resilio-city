import fs from 'fs';
import path from 'path';

export interface ClaimRecord {
  claim_id: string;
  feature: string;
  subsystem: string;
  claim_text: string;
  user_visible: boolean;
  code_locations: string[];
  data_locations: string[];
  source_references: string[];
  claimed_method: string;
  implemented_method: string;
  implementation_status: 'IMPLEMENTED' | 'PARTIAL' | 'NOT_IMPLEMENTED';
  data_evidence_status: 'OBSERVED' | 'OFFICIAL_SOURCE' | 'IMAGE_DERIVED' | 'SIMULATED' | 'SYNTHETIC' | 'TEST_FIXTURE' | 'UNKNOWN' | 'NOT_AVAILABLE';
  calibration_status: 'NOT_APPLICABLE' | 'NOT_PERFORMED' | 'LITERATURE_PRIOR' | 'ENGINEERING_HEURISTIC' | 'EMPIRICALLY_FITTED' | 'UNKNOWN';
  scientific_validation_status: 'NOT_EVALUATED' | 'SOFTWARE_VERIFIED' | 'PHYSICALLY_VERIFIED' | 'EMPIRICALLY_EVALUATED' | 'EXTERNALLY_VALIDATED' | 'INSUFFICIENT_DATA' | 'NOT_APPLICABLE';
  provenance_status: 'OFFICIAL_SOURCE' | 'EXTRACTED_RECORD' | 'SYNTHETIC_FIXTURE' | 'TEST_FIXTURE' | 'LITERATURE_SOURCE' | 'HEURISTIC' | 'UNKNOWN' | 'NOT_AVAILABLE';
  user_claim_status: 'SUPPORTED' | 'OVERSTATED' | 'FALSE' | 'HIDDEN' | 'UNKNOWN';
  scientific_risk: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  reason: string;
  recommended_action: string;
  data_status?: string;
  validation_status?: string;
  evidence_level?: string;
}

export function generateSummary() {
  const rootDir = path.resolve('.');
  const registryPath = path.join(rootDir, 'scientific_claim_registry.json');
  const claims: ClaimRecord[] = JSON.parse(fs.readFileSync(registryPath, 'utf-8'));

  const totalClaims = claims.length;

  // Subsystem breakdown
  const subsystems = Array.from(new Set(claims.map(c => c.subsystem)));
  const subsystemStats: Record<string, {
    total: number;
    implemented: number;
    partial: number;
    not_implemented: number;
    supported: number;
    overstated: number;
    false_claims: number;
    software_verified: number;
    literature_prior: number;
  }> = {};

  for (const s of subsystems) {
    subsystemStats[s] = {
      total: 0,
      implemented: 0,
      partial: 0,
      not_implemented: 0,
      supported: 0,
      overstated: 0,
      false_claims: 0,
      software_verified: 0,
      literature_prior: 0
    };
  }

  for (const c of claims) {
    const s = subsystemStats[c.subsystem]!;
    s.total++;
    if (c.implementation_status === 'IMPLEMENTED') s.implemented++;
    else if (c.implementation_status === 'PARTIAL') s.partial++;
    else if (c.implementation_status === 'NOT_IMPLEMENTED') s.not_implemented++;

    if (c.user_claim_status === 'SUPPORTED') s.supported++;
    else if (c.user_claim_status === 'OVERSTATED') s.overstated++;
    else if (c.user_claim_status === 'FALSE') s.false_claims++;

    if (c.scientific_validation_status === 'SOFTWARE_VERIFIED') s.software_verified++;
    if (c.calibration_status === 'LITERATURE_PRIOR') s.literature_prior++;
  }

  // Dimension totals
  const countDim = (key: keyof ClaimRecord) => {
    const res: Record<string, number> = {};
    for (const c of claims) {
      const v = String(c[key] || 'UNKNOWN');
      res[v] = (res[v] || 0) + 1;
    }
    return res;
  };

  const implCounts = countDim('implementation_status');
  const dataEvidenceCounts = countDim('data_evidence_status');
  const calCounts = countDim('calibration_status');
  const valCounts = countDim('scientific_validation_status');
  const provCounts = countDim('provenance_status');
  const userClaimCounts = countDim('user_claim_status');
  const riskCounts = countDim('scientific_risk');

  // Physical disk records count
  const roadCondDir = path.join(rootDir, 'backend-ts', 'data', 'road_conditions');
  const diskFiles = fs.readdirSync(roadCondDir).filter(f => f.endsWith('.json'));
  const cityDiskRecords: Record<string, number> = {};
  let totalDiskRecords = 0;
  for (const f of diskFiles) {
    const content = JSON.parse(fs.readFileSync(path.join(roadCondDir, f), 'utf-8'));
    const count = Array.isArray(content) ? content.length : 0;
    const city = f.replace('.json', '');
    cityDiskRecords[city] = count;
    totalDiskRecords += count;
  }

  // Generate deterministic Markdown Summary Table
  let summaryTableMd = '| Domain | Claims Audited | Implemented | Partial | Not Implemented | Supported | Overstated | False | Software Verified | Literature Prior |\n';
  summaryTableMd += '|:---|---:|---:|---:|---:|---:|---:|---:|---:|---:|\n';

  let sumClaims = 0;
  let sumImpl = 0;
  let sumPart = 0;
  let sumNotImpl = 0;
  let sumSupp = 0;
  let sumOver = 0;
  let sumFalse = 0;
  let sumSoftVer = 0;
  let sumLitPrior = 0;

  for (const [sub, stat] of Object.entries(subsystemStats)) {
    summaryTableMd += `| **${sub}** | ${stat.total} | ${stat.implemented} | ${stat.partial} | ${stat.not_implemented} | ${stat.supported} | ${stat.overstated} | ${stat.false_claims} | ${stat.software_verified} | ${stat.literature_prior} |\n`;
    sumClaims += stat.total;
    sumImpl += stat.implemented;
    sumPart += stat.partial;
    sumNotImpl += stat.not_implemented;
    sumSupp += stat.supported;
    sumOver += stat.overstated;
    sumFalse += stat.false_claims;
    sumSoftVer += stat.software_verified;
    sumLitPrior += stat.literature_prior;
  }

  summaryTableMd += `| **TOTAL** | **${sumClaims}** | **${sumImpl}** | **${sumPart}** | **${sumNotImpl}** | **${sumSupp}** | **${sumOver}** | **${sumFalse}** | **${sumSoftVer}** | **${sumLitPrior}** |\n`;

  return {
    totalClaims,
    sumClaims,
    implCounts,
    dataEvidenceCounts,
    calCounts,
    valCounts,
    provCounts,
    userClaimCounts,
    riskCounts,
    cityDiskRecords,
    totalDiskRecords,
    summaryTableMd,
    subsystemsCount: subsystems.length
  };
}

if (process.argv[1] && process.argv[1].includes('generate_scientific_claim_summary')) {
  const res = generateSummary();
  console.log('Deterministic Registry Summary Generator:');
  console.log(`- Total claims: ${res.totalClaims} (reconciled sum: ${res.sumClaims})`);
  console.log(`- Subsystems: ${res.subsystemsCount}`);
  console.log(`- Risk counts:`, res.riskCounts);
  console.log(`- Implementation counts:`, res.implCounts);
  console.log(`- Data evidence counts:`, res.dataEvidenceCounts);
  console.log(`- Calibration counts:`, res.calCounts);
  console.log(`- Scientific validation counts:`, res.valCounts);
  console.log(`- Provenance counts:`, res.provCounts);
  console.log(`- User claim counts:`, res.userClaimCounts);
  console.log(`- Local road condition disk records (${res.totalDiskRecords} total):`, res.cityDiskRecords);
  console.log('\nDeterministic Summary Table:\n');
  console.log(res.summaryTableMd);
}
