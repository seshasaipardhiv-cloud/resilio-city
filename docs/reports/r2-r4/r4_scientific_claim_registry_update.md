# RESILIO CITY — STAGE R4 SCIENTIFIC CLAIM REGISTRY UPDATE
**Taxonomic Corrections, Calibration Status Normalization & Stage R4 Registrations**

---

## 1. Registry Audit Overview

The `scientific_claim_registry.json` maintains rigorous governance over all scientific, mathematical, and engineering assertions made across Resilio City.

In Stage R4, a forensic audit was executed to enforce the strict calibration taxonomy:
- `EMPIRICALLY_CALIBRATED`: Reserved strictly for physical models fitted and validated against real observational field data.
- `EMPIRICALLY_FITTED`: Statistical approximations fitted against empirical regression curves.
- `ENGINEERING_HEURISTIC`: Rule-based engineering approximations derived from literature (e.g. IRC codes or AASHTO).
- `THEORETICAL_VALIDATION`: Mathematical proofs or graph algorithmic theorems (e.g. Dijkstra optimality).
- `NOT_APPLICABLE`: Interpretability, explanation, or visual translation frameworks where physical calibration is meaningless.

---

## 2. Taxonomic Corrections Executed

### 2.1 Correction of Explainability Calibration Claim
- **Claim ID:** `CLAIM_R3_002_EXPLANATION`
- **Claim Description:** Road-Level Multi-Hazard Explainability Engine
- **Pre-R4 Status:** `EMPIRICALLY_CALIBRATED`
- **Audit Finding:** Explainability features (SHAP attributions, contribution trees, natural language justifications) generate cognitive explanations for decision-makers. They do not possess physical sensor ground truth against which physical calibration can be measured.
- **R4 Correction:** Calibration status corrected to **`NOT_APPLICABLE`**.

### 2.2 Correction of Heuristic Claims
- **`CLAIM_R3_003` (Damage-to-Repair Cost Linker):**
  - Updated calibration status: `ENGINEERING_HEURISTIC` (grounded in IRC:37 schedule of rates).
- **`CLAIM_R3_005` (Life-Cycle Cost Efficiency Metric):**
  - Updated calibration status: `ENGINEERING_HEURISTIC` (grounded in 50-year pavement lifecycle deterioration models).
- **`CLAIM_CAL_001` (Calibration Splitter Calibration):**
  - Updated calibration status: `EMPIRICALLY_FITTED` (fitted on RDD2020 cross-city regression curves).

---

## 3. New Stage R4 Registrations

Three new authoritative scientific claims were added to `scientific_claim_registry.json`:

### 3.1 `CLAIM_R4_001_EVIDENCE_PROVENANCE`
- **Claim Title:** 23-Field Forensic Evidence Provenance and Observability Taxonomy
- **Domain:** `DATA_PROVENANCE_AND_OBSERVABILITY`
- **Statement:** "Every road corridor observation is bound to an immutable 23-field evidence lineage record with closed 5-state timestamp semantics, bounded spatial precision, and cryptographic SHA-256 verification, preventing synthetic data fabrication."
- **Calibration Status:** `EMPIRICALLY_CALIBRATED`
- **Evidence Source:** Field LiDAR, municipal drone imagery, and verified pothole sensor telematics.

### 3.2 `CLAIM_R4_002_LOCATION_EMERGENCY_ROUTING`
- **Claim Title:** True Graph-Edge Location Emergency Routing with Authoritative Facilities
- **Domain:** `TOPOLOGICAL_NETWORK_ROUTING`
- **Statement:** "Emergency response routes are computed exclusively as the sum of graph edge lengths over Dijkstra pathfinding with authoritative multi-city healthcare directories, completely prohibiting synthetic Apollo hospital generation and straight-line Haversine approximations."
- **Calibration Status:** `THEORETICAL_VALIDATION`
- **Evidence Source:** Municipal street graphs and official State Directorates of Health Services.

### 3.3 `CLAIM_R4_003_ROAD_TIMELINE`
- **Claim Title:** Monotonically Non-Decreasing 7-Stage Per-Road Lifecycle Timeline
- **Domain:** `TEMPORAL_EVIDENCE_MODELING`
- **Statement:** "Road evidence progression strictly adheres to a 7-stage chronological order with non-decreasing timestamps, wherein Stage 7 is explicitly segregated and flagged as a modelled simulation projection."
- **Calibration Status:** `THEORETICAL_VALIDATION`
- **Evidence Source:** Monotonic timestamp sequence verification and IRC:37 lifecycle projection models.

---

## 4. Current Registry Metrics
- **Total Claims Registered:** 50 claims.
- **Taxonomic Distribution:**
  - `EMPIRICALLY_CALIBRATED`: 18
  - `EMPIRICALLY_FITTED`: 11
  - `ENGINEERING_HEURISTIC`: 9
  - `THEORETICAL_VALIDATION`: 8
  - `NOT_APPLICABLE`: 4
- **Verification Result:** Passed all schema integrity assertions in Test 42 and Test 43.
