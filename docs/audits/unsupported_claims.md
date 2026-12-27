# Unsupported Claims & Rectification Registry — Stage R0.1 Truth Freeze

**Repository**: Resilio City  
**Audit Date**: September 2026  
**Auditor**: Scientific Truth & Integrity Audit Subagent  
**R0 SCIENTIFIC FREEZE**: CLOSED  
**R0.1**: CLOSED  
**Status**: STAGE R0.1 CLOSED — TRUTH REGISTRY FROZEN & PROVEN FALSE USER CLAIMS RECTIFIED  

---

## Executive Summary of Unsupported Claims

This document provides an exhaustive inventory of every **FALSE_CLAIM** and **USER_CLAIM_OVERSTATED** identified during the Stage R0 scientific audit of the Resilio City codebase.

Each entry documents:
1. **The Exact Claim Made** (in UI, documentation, manifest, or code docstrings)
2. **The Exact Code / Data Location**
3. **The Empirical Truth Established from the Repository**
4. **The Severity Level** (`CRITICAL`, `HIGH`, `MEDIUM`)
5. **The Required Remediation Action for Stage R1+**

---

## 1. False Claim: "Zero Synthetic Fabrication / Zero Synthetic Observations"

- **Claim Text**: 
  - *"Scientific Honesty Guarantee: Every field distress record must maintain an auditable provenance chain to an original municipal or survey dataset. Zero synthetic observations."* (`frontend/src/components/RoadModal.tsx:1290`)
  - *"Zero synthetic condition fabrication enforced."* (`frontend/src/components/RoadModal.tsx:1115`)
  - *"Zero synthetic fabrication: sub-surface strata are only rendered with model provenance."* (`frontend/src/components/PavementCrossSectionPanel.tsx:106`)
- **Code Locations**:
  - `frontend/src/components/RoadModal.tsx:621, 1115, 1290, 1857`
  - `frontend/src/components/PavementCrossSectionPanel.tsx:106`
- **Empirical Truth Established from Repository**:
  - **PROVEN CONTRADICTION 1 (Elevation)**: In `backend-ts/engine/simulation_worker_pool.ts:247-248`, missing node elevation is silently injected as synthetic default:
    ```typescript
    const elevationU = u?.elevation_m !== undefined ? u.elevation_m : 210;
    const elevationV = v?.elevation_m !== undefined ? v.elevation_m : 210;
    ```
  - **PROVEN CONTRADICTION 2 (Road Condition Index)**: In `backend-ts/engine/road_parser.ts:273`, unobserved roads are assigned hardcoded default RCI:
    ```typescript
    rci: isBridge ? 88 : 78,
    ```
    and in `backend-ts/engine/graph_builder.ts:129`:
    ```typescript
    rci: edge.rci !== undefined ? edge.rci : 82,
    ```
  - **PROVEN CONTRADICTION 3 (Heatwave Training Data)**: In `backend-ts/engine/models/heatwave_surrogate_model.ts:216-302`, 2500 training samples are generated using a pseudorandom number generator (`prng()`) and 70% are tagged `'OBSERVED_LANDSAT_LST'` via `prng() > 0.3`.
- **Severity**: **CRITICAL**
- **Recommended Action**: Retract all absolute "zero synthetic fabrication" guarantees in the UI. Explicitly state that when ground observations are absent, standardized engineering defaults are applied.

---

## 2. False Claim: "Empirical Calibration across Authentic Post-Disaster Observations"

- **Claim Text**:
  - *"Empirically calibrated across real post-earthquake highway observations (Bhuj, Gorkha)."* (`backend-ts/engine/models/hazard_damage_calibrators.ts:81`)
  - *"Full empirical calibration decoupling inundation from structural road breach."* (`backend-ts/engine/models/hazard_damage_calibrators.ts:118`)
  - *"Flood: CALIBRATED — Empirically calibrated against primary-source Indian flood events."* (`frontend/src/components/ScientificStatusBanner.tsx:12`)
- **Code Locations**:
  - `backend-ts/engine/models/hazard_damage_calibrators.ts:42-299`
  - `frontend/src/components/ScientificStatusBanner.tsx:12-16`
- **Empirical Truth Established from Repository**:
  - In `HazardDamageCalibrators`, **no parameters are fitted from observations**. No regression, isotonic binning, maximum likelihood estimation, or Platt scaling is performed.
  - The observation array is only used to count `records.length >= 15`. If the count exceeds 15, the status string flips to `'CALIBRATED'`, but the function returns the **exact same hardcoded threshold table**:
    ```typescript
    if (pga >= 0.60 || pgd >= 30) {
      calib = { NONE: 0.0001, MINOR: 0.002, MODERATE: 0.04, SEVERE: 0.38, CRITICAL: 0.5779 };
    } else if (pga >= 0.40 || pgd >= 15) {
      calib = { NONE: 0.005, MINOR: 0.05, MODERATE: 0.28, SEVERE: 0.48, CRITICAL: 0.185 };
    }
    ```
  - In `calibrateFlood`, the returned vector from `getFloodCalibratedVector()` is **identical** whether the sample size is 0 or 100.
- **Severity**: **CRITICAL**
- **Recommended Action**: Reclassify calibration status across backend and frontend from `CALIBRATED` to `ENGINEERING_HEURISTIC` / `LITERATURE_PRIOR`. Remove claims of empirical isotonic fitting until real parameter estimation is implemented in Stage R1.

---

## 3. False Claim: "Heatwave Surrogate Trained on Satellite Landsat LST Observations (R² = 0.999)"

- **Claim Text**:
  - *"Multi-task neural surrogate with 4 distinct prediction heads: 1. surface_temperature (°C) [Observational Track: Landsat 8/9 LST]"* (`backend-ts/engine/models/heatwave_surrogate_model.ts:8-14`)
  - *"surface_temp: MAE: 0.06, RMSE: 0.08, R²: 0.999"* (`backend-ts/heat_training_manifest.json:35-39`)
- **Code Locations**:
  - `backend-ts/engine/models/heatwave_surrogate_model.ts:216-327`
  - `backend-ts/heat_training_manifest.json:34-60`
- **Empirical Truth Established from Repository**:
  - `generateMultiCityDataset()` generates 2500 samples using Mulberry/linear congruential PRNG (`let seed = 42; const prng = () => ...`).
  - Target surface temperature is calculated inside the loop using a toy algebraic formula:
    ```typescript
    const netRadiation = ghi * (1.0 - albedo) + ldown * emissivity;
    const aerodynamicCooling = 10.0 + 4.0 * wind;
    const surfaceTempC = ta + (netRadiation * 0.035) / (1.0 + aerodynamicCooling * 0.05) - treeFrac * 4.5;
    ```
  - Provenance is assigned by random coin flip:
    ```typescript
    surface_temp_source: prng() > 0.3 ? 'OBSERVED_LANDSAT_LST' : 'SIMULATED_PHYSICS_REFERENCE',
    ```
  - The model then fits these exact equations, creating a self-referential $R^2 = 0.999$ on synthetic data that is falsely labeled as Landsat satellite observations.
- **Severity**: **CRITICAL**
- **Recommended Action**: Retract claims of empirical Landsat LST training. Reclassify the model as a synthetic parametric energy-balance surrogate.

---

## 4. False Claim: "ResilioRoadSeg-MobileV4-8B Edge Computer Vision Model Executing On-Device"

- **Claim Text**:
  - *"ResilioRoadSeg-MobileV4-8B (Road-Aware Disaster Damage Segmenter) ... 3.78M parameters, INT8 Quantized, 14.76 MB binary"* (`backend-ts/road_damage_weights_manifest.json:8-15`)
  - *"checksum_sha256: e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"* (`backend-ts/road_damage_weights_manifest.json:28`)
- **Code Locations**:
  - `backend-ts/engine/models/road_damage_segmentation_model.ts:96-108`
  - `backend-ts/road_damage_weights_manifest.json:6-35`
- **Empirical Truth Established from Repository**:
  - No ONNX, TFLite, PyTorch (`.pt`/`.pth`), or binary weight file exists anywhere in the repository.
  - The SHA-256 hash `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` is the universally known hash of an **empty string** (`""`).
  - At runtime, `inferDamageFromObservation()` executes no convolution or neural operations; it simply reads pre-existing `detections` arrays from input objects and applies a spatial distance filter.
- **Severity**: **CRITICAL**
- **Recommended Action**: Retract claims of live on-device MobileNetV4 inference. Clarify that `RoadDamageSegmentationModel` is an input ingestion filter and schema interface for external vision detections.

---

## 5. False Claim: "Thousands of Municipal Road Distress Records Retrieved & Verified in Production"

- **Claim Text**:
  - *"GHMC Citizen Grievance & Pothole Monitoring Feed: 1,420 sample records, actual_retrieval_status: RETRIEVED_AND_VERIFIED"* (`backend-ts/road_condition_source_manifest.json:9-14`)
  - *"BBMP FixMyStreet: 1,850 sample records, actual_retrieval_status: RETRIEVED_AND_VERIFIED"* (`backend-ts/road_condition_source_manifest.json:44-76`)
  - *"MCD Delhi: 2,100 sample records, actual_retrieval_status: RETRIEVED_AND_VERIFIED"* (`backend-ts/road_condition_source_manifest.json:79-100`)
- **Code Locations**:
  - `backend-ts/road_condition_source_manifest.json:7-140`
  - `backend-ts/data/road_conditions/`
- **Empirical Truth Established from Repository**:
  - Actual disk files in `backend-ts/data/road_conditions/`:
    - `techno_hyderabad.json`: Exactly 4 records.
    - `cyber_bangalore.json`: Exactly 3 records.
    - `nova_delhi.json`: Exactly 3 records.
    - `coastal_mumbai.json`: Exactly 3 records.
    - `guntur.json`: Exactly 2 records.
    - `kakinada.json`: Exactly 2 records.
    - `ahmedabad.json`, `chandigarh.json`, `guwahati.json`, `madurai.json`, `pune.json`, `varanasi.json`: Exactly 2 bytes (`[]` - 0 records).
  - The claimed thousands of verified municipal records do not exist anywhere on disk.
- **Severity**: **CRITICAL**
- **Recommended Action**: Correct `road_condition_source_manifest.json` to state exact disk counts. Reclassify unpopulated municipal feeds as `PLANNED_INTEGRATION` / `NOT_AVAILABLE`.

---

## 6. False Claim: "Pothole Measured 3D Depth"

- **Claim Text**:
  - Implication in 3D cross-section and visualization panels that pothole depth is measured by instrumentation or 3D computer vision.
- **Code Locations**:
  - `backend-ts/road_observation_provenance.ts:153-154, 179-180`
- **Empirical Truth Established from Repository**:
  - Every production pothole record explicitly defines:
    ```typescript
    depth_measured_mm: undefined,
    depth_status: 'UNAVAILABLE',
    ```
  - Physical 3D depth is never observed or measured in any data source.
- **Severity**: **HIGH**
- **Recommended Action**: Maintain strict UI guard: whenever pothole depth is displayed, it must read "Field measurement unavailable". Never allow estimated or default depths to be labeled as "measured".

---

## 7. False Claim: "Real-Time Traffic Adjusted Dispatch Routing"

- **Claim Text**:
  - *"Provides verified private and public hospitals registered in Google Maps Platform with real coordinates, Place IDs, ratings, trauma levels, and real-time traffic-adjusted rapid dispatch ETA calculations."* (`backend-ts/engine/emergency_intelligence.ts:6-8`)
- **Code Locations**:
  - `backend-ts/engine/resilient_routing_engine.ts:307-342`
  - `backend-ts/engine/emergency_intelligence.ts:1056-1067`
- **Empirical Truth Established from Repository**:
  - When running without a live Google Routes API key (the standard deployment and offline mode), routing falls back to `ResilioFallbackRouteProvider`.
  - In fallback mode:
    - Distance is straight-line Haversine chord length multiplied by 1.28:
      ```typescript
      urbanRouteKm = Math.max(0.6, rawKm * 1.28);
      ```
    - Speed is a fixed static constant from the facility profile (35-75 km/h) plus a hardcoded 75-second buffer:
      ```typescript
      travelSeconds = Math.round((urbanRouteKm / effectiveSpeed) * 3600) + 75;
      ```
    - No real-time traffic congestion feed is ingested.
- **Severity**: **HIGH**
- **Recommended Action**: Update UI badge to display "Modeled Flow (Static Speed Heuristic)" when running on fallback, reserving "Live Traffic" strictly for successful Google Routes API calls.

---

## 8. False Claim: "Live Emergency Hospital Capacities, Ambulance Counts, and Ratings"

- **Claim Text**:
  - Real-time hospital readiness with active ambulance availability.
- **Code Locations**:
  - `backend-ts/engine/emergency_intelligence.ts:78-100, 1102-1106`
- **Empirical Truth Established from Repository**:
  - Hospital data originates from a static in-memory TypeScript dictionary `GOOGLE_MAPS_EMERGENCY_REGISTRY`.
  - Ambulance counts (e.g. `ambulances: 16`), bed capacities (`bed_capacity: 750`), and reviews (`google_maps_rating: '4.7 ⭐ (22,400+ reviews)'`) are hardcoded string and integer literals.
  - Cities not in the dictionary fallback to generic constants: `ambulances: 8`, `bed_capacity: '150 Beds'`, `personnel: 40`.
- **Severity**: **HIGH**
- **Recommended Action**: Label emergency facility telemetry as "Curated Static Facility Directory" rather than live hospital dispatch telemetry.

---

## 9. Overstated Claim: "Civil Engineering Schedule of Rates (SOR) Budget Optimization"

- **Claim Text**:
  - Suggestion that budget recommendations are grounded in civil engineering cost databases and municipal procurement standards.
- **Code Locations**:
  - `backend-ts/engine/budget_recommendation_engine.ts:160, 301-308`
- **Empirical Truth Established from Repository**:
  - Every road segment in the network is assigned a flat cost between ₹56,250 and ₹150,000 using:
    ```typescript
    repairCost = Math.round(DEFAULT_BASE_REPAIR_COST_INR (75000) * costMultiplier);
    ```
    where `costMultiplier` is 0.75 for service streets, 1.0 for residential, 1.25 for secondary, 1.5 for primary, and 2.0 for motorways.
  - Segment length in meters, road width, and treatment type (slurry seal vs mill-and-overlay vs deep reconstruction) are **completely ignored** in the repair cost.
- **Severity**: **HIGH**
- **Recommended Action**: Reclassify cost calculation as "Macro-Level Segment Proxy Budgeting" and incorporate $L \times W \times \text{Rate}(T)$ in Stage R3.

---

## 10. False Claim: "207 Unit Tests Passing Proves Scientific Validation"

- **Claim Text**:
  - Prior reports describing "207/207 tests passing" as proof of empirical scientific validation.
- **Code Locations**:
  - `backend-ts/test_stage*.ts`
- **Empirical Truth Established from Repository**:
  - All existing test suites perform **software unit verification** (verifying that code runs without throwing), **numerical sanity checks** (verifying output is between 0 and 1), and **self-consistency checks** against hardcoded in-memory fixtures or self-generated synthetic PRNG data.
  - Zero test suites evaluate model predictions against independent, real-world holdout observations.
- **Severity**: **CRITICAL**
- **Recommended Action**: Prohibit test passing rates from being described as "scientific validation" in any documentation or report.
