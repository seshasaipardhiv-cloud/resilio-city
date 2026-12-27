# Stage R3: Screenshot Forensic Audit & Defect Root-Cause Analysis

**Auditor:** Scientific Integrity & Systems Reliability Team  
**Date:** September 15, 2026  
**Context:** Forensics of Browser Visual Inspection (Screenshots A & B)  
**Status:** **DEFECTS CATALOGED — REMEDIATION IN PROGRESS**

---

## Executive Summary

During Stage R2 verification, visual browser captures revealed persistent scientific, runtime, and semantic contradictions across the Municipal Resilience Dashboard and the Emergency Routing HUD. While the underlying backend implemented memory safeguards and point-source calibrations, the frontend presentation and cross-panel data flow failed to communicate degraded states honestly, allowing uncomputed numbers, contradictory claims, and unhandled 503 error states to be presented to the user.

This document systematically analyzes every defect in Screenshots A and B according to the mandated forensic template:
`symptom -> frontend component -> API endpoint -> backend source -> root cause -> scientific consequence -> user consequence -> fix -> verification`.

---

## Part 1: Screenshot A Forensic Defects (Municipal Resilience Dashboard)

### Defect A1: Contradictory "Observation Grounded" Claim with 0 Observations
- **Symptom:** The dashboard header prominently displays `Data Integrity: Observation Grounded`, while Panel 5 directly below it explicitly reports `Total Ground Truth Records: 0` and `Status: No field observations available for current city`.
- **Frontend Component:** [`MunicipalResilienceDashboard.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/MunicipalResilienceDashboard.tsx) (Header status badge line 147-156).
- **API Endpoint:** `GET /api/cities/:cityId/resilience-dashboard`.
- **Backend Source:** [`server.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/server.ts) (`buildLightweightFallbackDashboard` line 3448).
- **Root Cause:** The header badge statically rendered `"Observation Grounded"` if the platform architecture had observation verification schemas, ignoring the fact that the currently queried city (`cityId = pune` or `hyderabad`) had zero registered field calibration records.
- **Scientific Consequence:** Fabricates an aura of empirical calibration over an unobserved municipal network. A model with zero observations cannot be "observation grounded".
- **User Consequence:** Municipal planners are led to believe that the displayed risk metrics are calibrated against verified local disaster ground truth.
- **Fix:** Dynamically evaluate `observation_count`. If `observation_count === 0`, display `OBSERVATION GROUNDING: NONE FOR CURRENT CITY (0 FIELD OBSERVATIONS)`. Reserve `"Observation Grounded"` strictly for cities where `observation_count > 0` and records are utilized in the active computation.
- **Verification:** Tested in `test_stage_r3_dashboard_consistency.ts` Gate 18.

---

### Defect A2: "All Observations Fresh" Claimed When Observation Count Is Zero
- **Symptom:** Panel 5 reports `Data Freshness: All observations currently fresh (100%)`, despite reporting 0 total observations.
- **Frontend Component:** [`MunicipalResilienceDashboard.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/MunicipalResilienceDashboard.tsx) (Panel 5 Freshness card).
- **API Endpoint:** `GET /api/cities/:cityId/resilience-dashboard`.
- **Backend Source:** [`server.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/server.ts) (`panel5_data_freshness` calculation in fallback builder).
- **Root Cause:** Freshness percentage was calculated as `(freshCount / totalCount) || 1.0`. When `totalCount === 0`, the fallback evaluator evaluated `0/0` to `100%` freshness, generating the label `"All observations fresh"`.
- **Scientific Consequence:** Mathematically fallacious division by zero resulting in a false claim of perfect data currency. Zero records cannot be fresh.
- **User Consequence:** False confidence in sensor and inspection readiness.
- **Fix:** If `totalCount === 0`, set `freshness_verdict: 'NO_OBSERVATIONS_AVAILABLE'`, `freshness_pct: null`, and render: `"Freshness evaluation not applicable — zero observations registered for this municipality"`.
- **Verification:** Verified via `test_stage_r3_dashboard_consistency.ts` Gate 17.

---

### Defect A3: Visually Compressed, Unreadable Calibration Warnings (`"N<10 CI:UNSTABLE"`)
- **Symptom:** In Panel 6 (Hazard Vulnerability Matrix), calibration warnings are rendered as densely cramped text strings such as `"N<10 CI:UNSTABLE"`, overlapping adjacent columns and truncating statistical interpretation.
- **Frontend Component:** [`MunicipalResilienceDashboard.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/MunicipalResilienceDashboard.tsx) (Panel 6 table cell renderer lines 530-580).
- **API Endpoint:** `GET /api/cities/:cityId/resilience-dashboard` (Panel 6 payload).
- **Backend Source:** Manifest properties `small_holdout_warning` and `ci_status` from `hazard_empirical_calibrator_engine.ts`.
- **Root Cause:** The table layout utilized fixed pixel widths without flex wrapping or structured badge hierarchy, concatenating two distinct critical statistical alerts into a single monospace string.
- **Scientific Consequence:** Critical statistical qualifications (that the holdout sample size is too small for generalization and that bootstrap confidence intervals are unstable) are hidden in plain sight due to illegibility.
- **User Consequence:** Planners fail to notice that the model's AUROC is non-generalizable.
- **Fix:** Refactor Panel 6 into a structured, responsive badge hierarchy:
  - Separate badge for Evidence: `N=18 (9 calib / 4 holdout)`
  - Dedicated warning badge: `⚠️ SMALL HOLDOUT (N < 10) — NOT RELIABLE FOR GENERALIZATION`
  - Dedicated uncertainty badge: `CI: UNSTABLE (BOOTSTRAP SPREAD HIGH)`
  - Single-class holdout badge: `AUROC: NOT INTERPRETABLE (SINGLE CLASS)`
- **Verification:** Visual confirmation in Chrome at 1920x1080 and 1366x768 viewports; test assertions in `test_stage_r3_dashboard_consistency.ts` Gate 33.

---

### Defect A4: Presentation of Incomplete Digital Twin as "Municipal Command Hub" Without Qualification
- **Symptom:** In degraded mode, the dashboard still titles itself `MUNICIPAL RESILIENCE COMMAND HUB — EXECUTIVE DIGITAL TWIN`, even though 5 out of 9 panels are marked `COMPUTATION DEFERRED`.
- **Frontend Component:** [`MunicipalResilienceDashboard.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/MunicipalResilienceDashboard.tsx) (Modal header line 135).
- **API Endpoint:** `GET /api/cities/:cityId/resilience-dashboard`.
- **Backend Source:** Contract status `status: 'DEGRADED'`.
- **Root Cause:** Static header title disconnected from runtime status.
- **Scientific Consequence:** Implies operational civil defense readiness when the underlying digital twin is running in an emergency degraded telemetry mode.
- **User Consequence:** Dangerous over-reliance on a partially computed operational picture.
- **Fix:** Dynamically alter header title and banner when `status === 'DEGRADED'`:
  `MUNICIPAL RESILIENCE DASHBOARD — [DEGRADED TELEMETRY MODE]` with prominent alert: `"Heavy topological graph computation deferred under container memory protection. Only baseline physical proxies and empirical manifests are displayed."`
- **Verification:** Asserted in `test_stage_r3_dashboard_consistency.ts` Gate 28.

---

## Part 2: Screenshot B Forensic Defects (Emergency Routing HUD & Map View)

### Defect B1: Unhandled HTTP 503 Displayed in Emergency Routing HUD
- **Symptom:** The emergency routing HUD displays a raw error string: `⚠️ HTTP 503 fetching emergency routes`.
- **Frontend Component:** [`EmergencyRoutingPanel.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/EmergencyRoutingPanel.tsx) (Error alert line 460-477).
- **API Endpoint:** `POST /api/cities/:cityId/emergency-routes`.
- **Backend Source:** [`server.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/server.ts) (Lines 3270-3298, memory guard).
- **Root Cause:** When server memory RSS exceeded 420 MB (actual RSS was 467 MB), the backend memory guard rejected the heavy pathfinding request with HTTP 503 `RESOURCE_PROTECTION`. The frontend caught the non-200 response and displayed the raw HTTP error string without structured state handling.
- **Scientific Consequence:** No route exists, but the user is given no indication of whether the network is physically disconnected or if the computation was throttled by host resources.
- **User Consequence:** Emergency routing fails abruptly during operations.
- **Fix:** 
  1. Backend must return structured error details (`error: 'RESOURCE_PROTECTION'`, `route_status: 'ROUTE_UNAVAILABLE'`, `reason: 'Memory protection active (RSS 467 MB > 420 MB)'`).
  2. Frontend must implement explicit state machine: `ROUTE_LOADING | ROUTE_FULL | ROUTE_DEGRADED | ROUTE_UNAVAILABLE`.
  3. When route is unavailable, render an explicit, styled notification:
     `EMERGENCY ROUTE UNAVAILABLE: Topological pathfinding deferred under container memory protection. No route computed.`
- **Verification:** Verified in `test_stage_r3_emergency_routing_integrity.ts` Gate 24.

---

### Defect B2: Contradictory "Grounded Dijkstra" Claim Displayed During Route Failure
- **Symptom:** While the HUD displayed `HTTP 503 fetching emergency routes`, the subtitle directly above it claimed:
  `Grounded Dijkstra network pathfinding • Zero straight-line approximations`.
- **Frontend Component:** [`EmergencyRoutingPanel.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/EmergencyRoutingPanel.tsx) (Header subtitle line 178-180).
- **API Endpoint:** `POST /api/cities/:cityId/emergency-routes`.
- **Backend Source:** Static JSX template.
- **Root Cause:** The subtitle was hardcoded in the header component regardless of the actual routing state or API response.
- **Scientific Consequence:** Direct semantic fraud: claiming verified Dijkstra pathfinding for a route that was never computed.
- **User Consequence:** Total loss of user trust in the system's claims.
- **Fix:** Bind the subtitle to the route runtime state:
  - `ROUTE_FULL`: `"Grounded Dijkstra network pathfinding • Verified topological road graph"`
  - `ROUTE_DEGRADED`: `"Degraded Topological Path • Documented Corridor Approximation"`
  - `ROUTE_UNAVAILABLE`: `"Route Computation Deferred • No Active Pathfinding"`
- **Verification:** Verified in `test_stage_r3_emergency_routing_integrity.ts` Gate 25.

---

### Defect B3: Active Objective Buttons (*Fastest*, *Low Risk*, *Balanced*) During Failure
- **Symptom:** Even though the route request failed with HTTP 503, the three objective buttons (`⚡ FASTEST`, `🛡️ LOW RISK`, `⚖️ BALANCED`) remained brightly colored and interactive as if routes had been computed.
- **Frontend Component:** [`EmergencyRoutingPanel.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/EmergencyRoutingPanel.tsx) (Objective buttons lines 288-383).
- **API Endpoint:** `POST /api/cities/:cityId/emergency-routes`.
- **Backend Source:** Frontend component state (`routes = null`).
- **Root Cause:** Objective buttons were rendered unconditionally, independent of `routes` availability.
- **Scientific Consequence:** Implies multi-criteria Pareto optimization occurred when zero routes exist.
- **User Consequence:** Users click buttons expecting route switching, but nothing happens.
- **Fix:** When `routes === null` or `route_status === 'ROUTE_UNAVAILABLE'`, visually disable or mute the buttons, and display in the results pane: `"NO ROUTE COMPUTED — Pathfinding unavailable under current system state"`.
- **Verification:** Verified in `test_stage_r3_emergency_routing_integrity.ts` Gate 26.

---

### Defect B4: Budget Recommendations Shown While Underlying Risk Calculations Are Deferred
- **Symptom:** In Screenshot B, the Budget Optimization panel displayed exact monetary figures (`Recommended Budget: ₹45,00,000`, `Mitigated Roads: 12`, `Expected RCI Gain: +8.4%`), even while road risk profile and network topology computations were marked `COMPUTATION DEFERRED`.
- **Frontend Component:** [`MunicipalResilienceDashboard.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/MunicipalResilienceDashboard.tsx) (Panel 8 Budget card).
- **API Endpoint:** `GET /api/cities/:cityId/resilience-dashboard`.
- **Backend Source:** [`server.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/server.ts) (`buildLightweightFallbackDashboard`).
- **Root Cause:** The fallback builder generated dummy budget optimization numbers or preserved stale scenario heuristics instead of setting them to `null` when inputs were missing.
- **Scientific Consequence:** Fabricates civil engineering investment allocations without the necessary structural and network risk prerequisites.
- **User Consequence:** Municipal treasuries could be presented with arbitrary financial recommendations.
- **Fix:** In `DEGRADED` mode, if road risk and network topology are deferred, set `budget_recommendations: null`, `mitigated_roads: null`, `expected_rci_gain: null`, and display: `"Budget optimization unavailable — requires computed road risk profile and network topology"`.
- **Verification:** Verified in `test_stage_r3_dashboard_consistency.ts` Gates 21 & 22.

---

### Defect B5: RCI Distribution Histogram Displayed While Resilience Index Is Deferred
- **Symptom:** Panel 4 displayed an RCI distribution chart showing a bell-curve spread of road conditions, while the Composite Resilience Index in Panel 9 was marked `COMPUTATION DEFERRED`.
- **Frontend Component:** [`MunicipalResilienceDashboard.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/MunicipalResilienceDashboard.tsx) (Panel 4 RCI distribution).
- **API Endpoint:** `GET /api/cities/:cityId/resilience-dashboard`.
- **Backend Source:** [`server.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/server.ts) (`panel4_rci_distribution`).
- **Root Cause:** A hardcoded synthetic or regional default histogram was returned without declaring that it represented unobserved defaults rather than measured road condition indices.
- **Scientific Consequence:** Confuses unobserved default priors with empirical road condition surveys.
- **User Consequence:** Public works engineers assume roads have been surveyed with laser profilometry.
- **Fix:** Explicitly tag `rci_data_status: 'UNOBSERVED_DEFAULT_DISTRIBUTION'`. In the UI, render the banner: `"UNOBSERVED DEFAULT RCI DISTRIBUTION (Regional Prior — No Field Profilometry Data)"`.
- **Verification:** Verified in `test_stage_r3_dashboard_consistency.ts` Gate 23.

---

### Defect B6: Widespread Flood Map Road Network Coloration
- **Symptom:** The map visualization rendered an overwhelming majority of Pune's road segments in bright cyan/amber flood exposure colors.
- **Frontend Component:** [`MapView.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/pages/MapView.tsx) (DeckGL / Mapbox GeoJSON road layer).
- **API Endpoint:** `/api/cities/:cityId/hazards/flood` or simulation state.
- **Backend Source:** [`flood_simulation_engine.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/flood_simulation_engine.ts).
- **Root Cause:** Detailed in `r3_flood_visual_sanity_note.md`. A combination of:
  1. Permissive low water-depth threshold (0.05m / 5cm) triggering "impacted" classification.
  2. Uniform catchment rainfall applied across the entire municipal boundary without urban drainage attenuation.
  3. Visual color scale mapping even low-probability flooding to saturated cyan.
- **Scientific Consequence:** Overstates catastrophic municipal paralysis; obscures actionable prioritization.
- **User Consequence:** Emergency dispatchers cannot distinguish passable roads (5cm water) from impassable washouts (>30cm water).
- **Fix:** Documented as a forensic finding in `r3_flood_visual_sanity_note.md`. For R3, update legend semantics to clearly distinguish *"Minor Surface Water Exposure (<0.15m)"* from *"Severe Inundation / Washout (>0.30m)"*. Full hydrodynamic model overhaul scheduled for Stage R4.
- **Verification:** Documented in `r3_flood_visual_sanity_note.md`.

---

## Summary Matrix of Screenshot Forensic Actions

| Defect ID | Defect Summary | Severity | Backend Change | Frontend Change | Gate Test |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **A1** | "Observation Grounded" with 0 obs | **CRITICAL** | Set `observation_grounding: 'NONE_FOR_CURRENT_CITY'` | Dynamic badge: `OBSERVATIONS: 0` | Gate 18 |
| **A2** | "All observations fresh" on 0 count | **HIGH** | Set `freshness_verdict: 'NO_OBSERVATIONS_AVAILABLE'` | Suppress 100% label; show "N/A" | Gate 17 |
| **A3** | Compressed `"N<10 CI:UNSTABLE"` | **HIGH** | Return structured manifest properties | Responsive badge hierarchy & tooltips | Gate 33 |
| **A4** | Unqualified "Command Hub" in Degraded | **MEDIUM** | Contract status `DEGRADED` | Title badge: `[DEGRADED TELEMETRY MODE]` | Gate 28 |
| **B1** | Unhandled HTTP 503 in Emergency HUD | **CRITICAL** | Structured `ROUTE_UNAVAILABLE` payload | Styled `EMERGENCY ROUTE UNAVAILABLE` banner | Gate 24 |
| **B2** | Contradictory "Grounded Dijkstra" | **CRITICAL** | Expose `route_computation_type` | Bind subtitle strictly to runtime state | Gate 25 |
| **B3** | Active objective buttons on failure | **HIGH** | Return `routes: null` on failure | Disable buttons; show "NO ROUTE COMPUTED" | Gate 26 |
| **B4** | Budget recommendations with deferred risk | **CRITICAL** | Set budget & RCI gain to `null` | Render "Optimization unavailable" notice | Gate 21, 22 |
| **B5** | Unlabeled default RCI distribution | **HIGH** | Tag `UNOBSERVED_DEFAULT_DISTRIBUTION` | Render "UNOBSERVED DEFAULT RCI" banner | Gate 23 |
| **B6** | Saturated flood road network | **HIGH** | Document hydraulic & threshold roots | Clarify depth thresholds in UI legend | Sanity Note |

---
*Report completed and stored for Stage R3 tracking.*
