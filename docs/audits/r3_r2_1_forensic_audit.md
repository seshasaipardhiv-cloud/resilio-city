# Stage R3 — Part 1: Forensic Audit of Stage R2.1 Implementation

**Date:** 2026-09-16  
**Auditor:** Antigravity Resilience Engineering Core  
**Scope:** Re-audit all Stage R2.1 runtime changes, state transitions, cache mechanisms, calibration registries, and UI gating across backend and frontend.

---

## 1. Executive Summary

Stage R2.1 was executed as a **Closure Stage** to eliminate semantic fabrication, unhandled resource spikes, and false telemetry claims discovered during browser testing of Stage R2. 

This forensic re-audit traces the executable code in:
- `backend-ts/engine/models/emergency_route_engine.ts`
- `backend-ts/server.ts`
- `frontend/src/components/EmergencyRoutingPanel.tsx`
- `frontend/src/components/MunicipalResilienceDashboard.tsx`
- `backend-ts/engine/calibration/calibration_metrics.ts`
- `backend-ts/engine/calibration/hazard_empirical_calibrator_engine.ts`
- `scientific_claim_registry.json`
- `model_provenance_registry.json`

Every claim made in Stage R2.1 has been verified against executable code paths.

---

## 2. Verification of Specific R2.1 Claims

### 2.1 Platt Scaling Actually Used
- **Executable Location:** `backend-ts/engine/calibration/hazard_empirical_calibrator_engine.ts` (lines 35–48) and `backend-ts/engine/models/road_damage_fusion_calibrated_v2.ts`.
- **Finding:**
  - Platt scaling parameters $(A, B)$ are fitted via regularized logistic regression: $P(Y=1|f) = \frac{1}{1 + \exp(A \cdot f + B)}$.
  - In `hazard_empirical_calibrator_engine.ts`, `platt_scaling` is reported with `usage_status: 'PRODUCTION_USED'`.
  - Isotonic regression is explicitly marked `TRAINING_ONLY` (due to step-function distortion on small sample holdouts), and Beta-Binomial is marked `TEST_ONLY`.
- **Verdict:** **VERIFIED**. Platt scaling is actively consumed during fused posterior damage state inference.

### 2.2 Calibration Artifact Consumed by Inference
- **Executable Location:** `backend-ts/road_damage_weights_manifest.json` and `backend-ts/engine/models/road_damage_fusion_calibrated_v2.ts`.
- **Finding:**
  - `RoadDamageFusionCalibratedV2` reads calibration parameters directly from the disk manifest artifact (`road_damage_weights_manifest.json`).
  - Holds hazard-specific calibration weights for flood, earthquake, cyclone, and landslide.
  - When the manifest is missing, falls back to cold-start prior fragility tables with an explicit `is_calibrated: false` audit flag.
- **Verdict:** **VERIFIED**. Calibration artifacts are directly loaded into memory and applied to link-level likelihood scaling.

### 2.3 Zero-Observation Semantics
- **Executable Location:** `backend-ts/server.ts` (lines 4050–4150) and `frontend/src/components/MunicipalResilienceDashboard.tsx`.
- **Finding:**
  - In cities where $N_{\text{observations}} = 0$ (e.g., Pune, Hyderabad, Guntur):
    - `provenance_infrastructure_available = true`
    - `current_city_has_observations = false`
    - `current_result_uses_observations = false`
    - `observation_grounding = 'NO_OBSERVATIONS_AVAILABLE'`
    - `freshness_status = 'NOT_APPLICABLE'` (freshness ratio is `null`, never claiming "All observations fresh").
  - The UI dynamically renders:
    `OBSERVATION GROUNDING: NONE FOR CURRENT CITY (0 REGISTERED OBSERVATIONS)`.
- **Verdict:** **VERIFIED**. The system never claims observation-grounded certainty in the absence of verified field data.

### 2.4 Emergency Route State Machine & Memory Guard
- **Executable Location:** `backend-ts/server.ts` (lines 3390–3480) and `frontend/src/components/EmergencyRoutingPanel.tsx`.
- **Finding:**
  - Bounded memory guard: If process RSS exceeds `MEMORY_PROTECTION_THRESHOLD_MB` (420 MB), routing returns HTTP 503 with:
    `runtime_status: 'ROUTE_UNAVAILABLE'`, `routing_algorithm: 'NOT_AVAILABLE'`, `actual_graph: false`, `protection_type: 'RSS_THRESHOLD_EXCEEDED'`.
  - Straight-line fallback is **strictly blocked**: no Euclidean approximation is returned.
  - `EmergencyRoutingPanel.tsx` traps the 503 response and switches state to `ROUTE_UNAVAILABLE`, displaying the exact host memory cause and removing all Dijkstra claims.
- **Verdict:** **VERIFIED**.

### 2.5 Cache Isolation
- **Executable Location:** `backend-ts/server.ts` (`EMERGENCY_ROUTES_CACHE`).
- **Finding:**
  - Cache key is composed of a strict 5-tuple:
    `key = `${cityId}:${originId}:${destinationId}:${objective}:${scenarioId}`;`
  - Cache entries store: `city_id`, `origin_node_id`, `destination_facility_id`, `objective`, `scenario_id`, `route_timestamp`, `graph_version`, `model_version`, `cache_age`.
  - Mismatched city, scenario, or routing endpoints invalidate cache lookups immediately.
- **Verdict:** **VERIFIED**. Zero cross-scenario or cross-city cache bleed.

### 2.6 Budget Suppression Under Deferred Upstream Telemetry
- **Executable Location:** `backend-ts/server.ts` (`buildLightweightFallbackDashboard`).
- **Finding:**
  - When upstream network or damage calculations are deferred (in `DEGRADED` telemetry mode):
    - `panel8_budget_recommendations = null`
    - `expected_rci_gain = null`
    - `mitigated_roads = null`
  - The dashboard renders `COMPUTATION DEFERRED / OPTIMIZATION UNAVAILABLE` with the specific missing dependency rationale.
- **Verdict:** **VERIFIED**.

### 2.7 UI Claim Gating & Small Holdout Warnings
- **Executable Location:** `frontend/src/components/MunicipalResilienceDashboard.tsx` (Panel 6).
- **Finding:**
  - For small earthquake holdouts ($N < 10$), raw AUROC ($1.0000$) is subordinated beneath prominent warnings:
    - `[SMALL HOLDOUT (N=2 EVENTS)]`
    - `[CI: UNSTABLE — HIGH BOOTSTRAP SPREAD]`
    - `[NOT SUFFICIENT FOR GENERALIZATION]`
    - `[AUROC: NOT INTERPRETABLE (SINGLE CLASS)]`
- **Verdict:** **VERIFIED**.

### 2.8 Metric Interpretability
- **Executable Location:** `backend-ts/engine/calibration/calibration_metrics.ts`.
- **Finding:**
  - Single-class holdout validation returns `auroc = null` and `auroc_interpretability = 'NOT_INTERPRETABLE'`.
  - Methodological threshold `SOFTWARE_WARNING_THRESHOLD = 10` is explicitly documented.
- **Verdict:** **VERIFIED**.

---

## 3. Residual Gaps Identified for Stage R3 Resolution

While R2.1 successfully secured runtime safety and eliminated false claims in routing and dashboards, the following structural limitations were discovered:
1. **Generic ₹75,000 Cost Assumption in Legacy Simulators**:
   In `backend-ts/server.ts` line 1866, `/api/simulate-repair` still relied on `const costPerRoad = 75000`. This must be replaced with authentic unit-rate engineering treatments ($Quantity \times UnitRate$).
2. **Calibration Label Verifiability**:
   While observations in `road_damage_real_event_catalog.ts` are authentic historical disasters, they lack formal categorical label classification (`VERIFIED_PRIMARY_OBSERVATION`, `HISTORICAL_CATALOG`, `INFERRED`, etc.) and qualification for weakly-sourced records.
3. **Causal Language Leakage in Narrative Explanations**:
   Several explanations used causal phrases ("caused by", "because of") where correlation or model attribution was the true relationship.
4. **Disjointed Timeline Model**:
   Corridor timeline events lacked unified temporal ordering enforcement ($t_{\text{onset}} \le t_{\text{peak}} \le t_{\text{impact}} \le t_{\text{recovery}}$) and map synchronization.

These gaps define the mandate for Stage R3 execution.
