# Validation & Provenance Results

This folder keeps the key empirical validation, calibration, runtime fingerprint, and parameter provenance JSON outputs after removing obsolete phase-wise markdown reports and old screenshots.

## Root Result Files (`results/`)

- `earthquake_validation_requirements.json` — Earthquake validation criteria and data requirements
- `r7_2_parameter_provenance.json` — Parameter provenance records from calibration validation
- `r8_calibration_registry.json` — Multi-hazard calibration registry outputs
- `r8_observation_inventory.json` — Empirical observation dataset inventory
- `r8_validation_dataset_manifest.json` — Validation dataset manifest

## Backend Result Files (`results/backend/`)

- `r7_2_parameter_provenance.json` — Backend-side parameter provenance snapshot
- `r8_2_1_city_runtime_fingerprint.json` — Per-city runtime geometry/network fingerprint
- `r8_4_flood_validation_status.json` — Flood prediction validation status summary
- `r8_6_mrf_parameter_provenance.json` — Markov Random Field flood parameter provenance
- `stage7d1_per_city_memory.json` — Per-city memory footprint measurements
- `stage7d1_validation_results.json` — Heatwave production validation results

> Note: `model_provenance_registry.json` and `scientific_claim_registry.json` remain at the repository root because the live backend (`backend-ts/server.ts` and `scientific_validation_engine.ts`) reads them directly at runtime.
