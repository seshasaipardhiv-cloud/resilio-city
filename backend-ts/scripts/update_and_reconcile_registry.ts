import fs from 'fs';
import path from 'path';

const registryPath = path.resolve('scientific_claim_registry.json');
const claims: any[] = JSON.parse(fs.readFileSync(registryPath, 'utf-8'));

console.log(`Processing ${claims.length} claims in ${registryPath}...`);

// Precise mapping for each of the 42 claims to the 6 separated dimensions
const claimUpdates: Record<string, {
  implementation_status: 'IMPLEMENTED' | 'PARTIAL' | 'NOT_IMPLEMENTED';
  data_evidence_status: 'OBSERVED' | 'OFFICIAL_SOURCE' | 'IMAGE_DERIVED' | 'SIMULATED' | 'SYNTHETIC' | 'TEST_FIXTURE' | 'UNKNOWN' | 'NOT_AVAILABLE';
  calibration_status: 'NOT_APPLICABLE' | 'NOT_PERFORMED' | 'LITERATURE_PRIOR' | 'ENGINEERING_HEURISTIC' | 'EMPIRICALLY_FITTED' | 'UNKNOWN';
  scientific_validation_status: 'NOT_EVALUATED' | 'SOFTWARE_VERIFIED' | 'PHYSICALLY_VERIFIED' | 'EMPIRICALLY_EVALUATED' | 'EXTERNALLY_VALIDATED' | 'INSUFFICIENT_DATA' | 'NOT_APPLICABLE';
  provenance_status: 'OFFICIAL_SOURCE' | 'EXTRACTED_RECORD' | 'SYNTHETIC_FIXTURE' | 'TEST_FIXTURE' | 'LITERATURE_SOURCE' | 'HEURISTIC' | 'UNKNOWN' | 'NOT_AVAILABLE';
  user_claim_status: 'SUPPORTED' | 'OVERSTATED' | 'FALSE' | 'HIDDEN' | 'UNKNOWN';
}> = {
  // 1-4: Earthquake Hazard
  'CLAIM_EQ_001_BA08_GMPE': {
    implementation_status: 'PARTIAL',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'LITERATURE_PRIOR',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'LITERATURE_SOURCE',
    user_claim_status: 'OVERSTATED'
  },
  'CLAIM_EQ_002_MW_PROXY': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'OVERSTATED'
  },
  'CLAIM_EQ_003_VS30_PROXY': {
    implementation_status: 'NOT_IMPLEMENTED',
    data_evidence_status: 'SYNTHETIC',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'NOT_EVALUATED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'FALSE'
  },
  'CLAIM_EQ_004_DEBRIS_BLOCKAGE': {
    implementation_status: 'PARTIAL',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'LITERATURE_PRIOR',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'LITERATURE_SOURCE',
    user_claim_status: 'OVERSTATED'
  },

  // 5-7: Flood Hazard
  'CLAIM_FLD_001_HYDRODYNAMICS': {
    implementation_status: 'PARTIAL',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'OVERSTATED'
  },
  'CLAIM_FLD_002_ELEVATION_FALLBACK': {
    implementation_status: 'NOT_IMPLEMENTED',
    data_evidence_status: 'SYNTHETIC',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'NOT_EVALUATED',
    provenance_status: 'SYNTHETIC_FIXTURE',
    user_claim_status: 'FALSE'
  },
  'CLAIM_FLD_003_SPEED_PREGNOLATO': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'LITERATURE_PRIOR',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'LITERATURE_SOURCE',
    user_claim_status: 'SUPPORTED'
  },

  // 8-9: Cyclone Hazard
  'CLAIM_CYC_001_HOLLAND_WIND': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'LITERATURE_PRIOR',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'LITERATURE_SOURCE',
    user_claim_status: 'SUPPORTED'
  },
  'CLAIM_CYC_002_SURGE_DECAY': {
    implementation_status: 'PARTIAL',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'OVERSTATED'
  },

  // 10-11: Landslide Hazard
  'CLAIM_LND_001_FOS_STABILITY': {
    implementation_status: 'PARTIAL',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'OVERSTATED'
  },
  'CLAIM_LND_002_NEWMARK_DISPLACEMENT': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'LITERATURE_PRIOR',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'LITERATURE_SOURCE',
    user_claim_status: 'SUPPORTED'
  },

  // 12-13: Wildfire Hazard
  'CLAIM_WLD_001_ROTHERMEL_CA': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'LITERATURE_PRIOR',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'LITERATURE_SOURCE',
    user_claim_status: 'SUPPORTED'
  },
  'CLAIM_WLD_002_STRUCTURAL_UNCALIBRATED': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'NOT_AVAILABLE',
    calibration_status: 'LITERATURE_PRIOR',
    scientific_validation_status: 'INSUFFICIENT_DATA',
    provenance_status: 'LITERATURE_SOURCE',
    user_claim_status: 'SUPPORTED'
  },

  // 14-15: Heatwave Hazard
  'CLAIM_HET_001_SURROGATE_MODEL': {
    implementation_status: 'NOT_IMPLEMENTED',
    data_evidence_status: 'SYNTHETIC',
    calibration_status: 'NOT_PERFORMED',
    scientific_validation_status: 'NOT_EVALUATED',
    provenance_status: 'SYNTHETIC_FIXTURE',
    user_claim_status: 'FALSE'
  },
  'CLAIM_HET_002_UTCI_ISO15743': {
    implementation_status: 'PARTIAL',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'LITERATURE_PRIOR',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'LITERATURE_SOURCE',
    user_claim_status: 'OVERSTATED'
  },

  // 16-18: Road Damage Fusion
  'CLAIM_FUS_001_BAYESIAN_FUSION': {
    implementation_status: 'PARTIAL',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'OVERSTATED'
  },
  'CLAIM_FUS_002_CORRELATED_GUARD': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'SUPPORTED'
  },
  'CLAIM_FUS_003_SHANNON_ENTROPY': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'NOT_APPLICABLE',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'SUPPORTED'
  },

  // 19-20: Hazard Damage Calibrators
  'CLAIM_CAL_001_HAZARD_CALIBRATORS': {
    implementation_status: 'NOT_IMPLEMENTED',
    data_evidence_status: 'NOT_AVAILABLE',
    calibration_status: 'NOT_PERFORMED',
    scientific_validation_status: 'NOT_EVALUATED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'FALSE'
  },
  'CLAIM_CAL_002_METRICS_EVALUATOR': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'NOT_APPLICABLE',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'SUPPORTED'
  },

  // 21-22: Road Damage Computer Vision
  'CLAIM_CV_001_SEGMENTATION_MODEL': {
    implementation_status: 'NOT_IMPLEMENTED',
    data_evidence_status: 'NOT_AVAILABLE',
    calibration_status: 'NOT_APPLICABLE',
    scientific_validation_status: 'NOT_EVALUATED',
    provenance_status: 'NOT_AVAILABLE',
    user_claim_status: 'FALSE'
  },
  'CLAIM_CV_002_ROAD_PRIOR_MASK': {
    implementation_status: 'PARTIAL',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'OVERSTATED'
  },

  // 23-24: Road Condition & Pavement
  'CLAIM_RCI_001_DEDUCTION_FORMULA': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'SUPPORTED'
  },
  'CLAIM_RCI_002_DEFAULT_IMPUTATION': {
    implementation_status: 'NOT_IMPLEMENTED',
    data_evidence_status: 'SYNTHETIC',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'NOT_EVALUATED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'FALSE'
  },

  // 25-26: Pothole Pipeline
  'CLAIM_POT_001_CATALOG_PROVENANCE': {
    implementation_status: 'PARTIAL',
    data_evidence_status: 'TEST_FIXTURE',
    calibration_status: 'NOT_APPLICABLE',
    scientific_validation_status: 'INSUFFICIENT_DATA',
    provenance_status: 'TEST_FIXTURE',
    user_claim_status: 'OVERSTATED'
  },
  'CLAIM_POT_002_MEASURED_DEPTH': {
    implementation_status: 'NOT_IMPLEMENTED',
    data_evidence_status: 'NOT_AVAILABLE',
    calibration_status: 'NOT_APPLICABLE',
    scientific_validation_status: 'NOT_EVALUATED',
    provenance_status: 'NOT_AVAILABLE',
    user_claim_status: 'FALSE'
  },

  // 27: Pavement Engineering
  'CLAIM_PAV_001_MEPDG_ENGINE': {
    implementation_status: 'PARTIAL',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'OVERSTATED'
  },

  // 28-29: Emergency Routing
  'CLAIM_ROU_001_ROUTE_DISTANCE': {
    implementation_status: 'PARTIAL',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'OVERSTATED'
  },
  'CLAIM_ROU_002_FACILITY_REGISTRY': {
    implementation_status: 'NOT_IMPLEMENTED',
    data_evidence_status: 'SYNTHETIC',
    calibration_status: 'NOT_APPLICABLE',
    scientific_validation_status: 'NOT_EVALUATED',
    provenance_status: 'SYNTHETIC_FIXTURE',
    user_claim_status: 'FALSE'
  },

  // 30-32: Budget Recommendation Engine
  'CLAIM_BDG_001_FIXED_SEGMENT_COST': {
    implementation_status: 'PARTIAL',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'OVERSTATED'
  },
  'CLAIM_BDG_002_PRIORITY_SCORE': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'SUPPORTED'
  },
  'CLAIM_BDG_003_KNEE_POINT': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'NOT_APPLICABLE',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'SUPPORTED'
  },

  // 33-34: Multi-Hazard Engine
  'CLAIM_MLH_001_INDEPENDENCE_APPROX': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'SUPPORTED'
  },
  'CLAIM_MLH_002_COMPOSITE_CRITICALITY': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'ENGINEERING_HEURISTIC',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'SUPPORTED'
  },

  // 35: Geographic Intelligence (PART C FIX: genuine official data, not validated predictive model)
  'CLAIM_GEO_001_LGD_GAZETTEER': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'OFFICIAL_SOURCE',
    calibration_status: 'NOT_APPLICABLE',
    scientific_validation_status: 'NOT_APPLICABLE',
    provenance_status: 'OFFICIAL_SOURCE',
    user_claim_status: 'SUPPORTED'
  },

  // 36-37: Dataset Ingestion
  'CLAIM_DAT_001_EXTERNAL_ACADEMIC_DATASETS': {
    implementation_status: 'NOT_IMPLEMENTED',
    data_evidence_status: 'NOT_AVAILABLE',
    calibration_status: 'NOT_PERFORMED',
    scientific_validation_status: 'NOT_EVALUATED',
    provenance_status: 'NOT_AVAILABLE',
    user_claim_status: 'FALSE'
  },
  'CLAIM_DAT_002_MUNICIPAL_GRIEVANCE_FEEDS': {
    implementation_status: 'NOT_IMPLEMENTED',
    data_evidence_status: 'TEST_FIXTURE',
    calibration_status: 'NOT_APPLICABLE',
    scientific_validation_status: 'INSUFFICIENT_DATA',
    provenance_status: 'TEST_FIXTURE',
    user_claim_status: 'FALSE'
  },

  // 38: Testing & QA
  'CLAIM_TST_001_UNIT_TEST_VALIDATION': {
    implementation_status: 'NOT_IMPLEMENTED',
    data_evidence_status: 'TEST_FIXTURE',
    calibration_status: 'NOT_APPLICABLE',
    scientific_validation_status: 'NOT_EVALUATED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'FALSE'
  },

  // 39-42: Frontend UI
  'CLAIM_UI_001_REALTIME_TRAFFIC': {
    implementation_status: 'PARTIAL',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'NOT_APPLICABLE',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'FALSE'
  },
  'CLAIM_UI_002_CALIBRATED_BADGES': {
    implementation_status: 'NOT_IMPLEMENTED',
    data_evidence_status: 'NOT_AVAILABLE',
    calibration_status: 'NOT_PERFORMED',
    scientific_validation_status: 'NOT_EVALUATED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'FALSE'
  },
  'CLAIM_UI_003_ZERO_SYNTHETIC': {
    implementation_status: 'NOT_IMPLEMENTED',
    data_evidence_status: 'SYNTHETIC',
    calibration_status: 'NOT_PERFORMED',
    scientific_validation_status: 'NOT_EVALUATED',
    provenance_status: 'SYNTHETIC_FIXTURE',
    user_claim_status: 'FALSE'
  },
  'CLAIM_UI_004_DISCRETE_DAMAGE_STATES': {
    implementation_status: 'IMPLEMENTED',
    data_evidence_status: 'SIMULATED',
    calibration_status: 'NOT_APPLICABLE',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    provenance_status: 'HEURISTIC',
    user_claim_status: 'SUPPORTED'
  }
};

let updatedCount = 0;
for (const claim of claims) {
  const update = claimUpdates[claim.claim_id];
  if (!update) {
    console.error(`ERROR: No update mapping found for claim ${claim.claim_id}!`);
    process.exit(1);
  }

  // Set the 6 standardized separated dimensions
  claim.implementation_status = update.implementation_status;
  claim.data_evidence_status = update.data_evidence_status;
  claim.calibration_status = update.calibration_status;
  claim.scientific_validation_status = update.scientific_validation_status;
  claim.provenance_status = update.provenance_status;
  claim.user_claim_status = update.user_claim_status;

  // Preserve backward-compatible fields with honest values
  claim.data_status = update.data_evidence_status;
  claim.validation_status = update.scientific_validation_status;
  claim.evidence_level = update.user_claim_status === 'SUPPORTED' ? 'LITERATURE_PRIOR' : update.user_claim_status;

  // Update specific reasons and recommended actions where needed
  if (claim.claim_id === 'CLAIM_GEO_001_LGD_GAZETTEER') {
    claim.reason = 'Authentic official Government of India Local Government Directory (LGD) dataset loaded and indexed into SQLite database. Because this is authentic administrative reference data rather than a predictive model, scientific predictive validation is NOT_APPLICABLE.';
    claim.recommended_action = 'Maintain OFFICIAL_SOURCE status; distinguish authoritative gazetteer data from predictive scientific models.';
  }

  updatedCount++;
}

console.log(`Successfully updated ${updatedCount} claims.`);

fs.writeFileSync(registryPath, JSON.stringify(claims, null, 2), 'utf-8');
console.log(`Wrote reconciled claims to ${registryPath}`);
