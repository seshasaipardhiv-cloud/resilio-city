# Stage R3: Dashboard Cross-Panel Consistency & State Machine Report

**Auditor:** Systems Architecture & Scientific Integrity Group  
**Date:** September 15, 2026  
**Status:** **AUDIT COMPLETE — DEGRADED SEMANTICS FORMALIZED — CONSISTENCY ENFORCED**

---

## 1. Executive Summary

In Stage R2, a multi-tier degradation architecture (`FULL | DEGRADED | UNAVAILABLE`) was introduced to protect server memory while serving municipal resilience requests. However, forensic analysis of Screenshot A revealed that while heavy panels (Panels 1, 3, 4, 8, 9) were marked `COMPUTATION DEFERRED`, several downstream quantitative values (such as Expected RCI Gain, Mitigated Roads, Budget Optimization, and RCI Distribution) continued to display numbers as if full-graph risk modeling had completed. Additionally, when a city had zero registered field observations, the UI falsely claimed "Observation Grounded" and "All observations currently fresh (100%)".

This report documents the mathematical and architectural remediation enforcing strict **Cross-Panel Dependency Consistency**, **Zero-Observation Semantic Truth**, and the **Authoritative Dashboard State Machine**.

---

## 2. Cross-Panel Dependency Audit & Pruning

In scientific modeling, a derived metric cannot exist if its input metrics are absent or uncomputed. The following dependency chains have been audited and pruned:

```
[Full Road Network Graph] ──(Deferred in DEGRADED Mode)──┐
                                                         ▼
[Panel 2: Road Risk Profile] ───────────────> [Panel 8: Budget Optimizer]
             │                                              │
             ▼                                              ▼
[Panel 4: RCI Profilometry] ────────────────> [Expected RCI Gain & Mitigated Roads]
```

### Dependency Rules Enforced:
1. **RCI Distribution & Profilometry (Panel 4)**:
   - In `DEGRADED` mode, laser profilometry is uncomputed. The displayed distribution represents unobserved regional priors.
   - **Enforcement:** Explicitly tagged `rci_data_status: 'UNOBSERVED_DEFAULT_DISTRIBUTION'`. UI displays: `"UNOBSERVED DEFAULT RCI DISTRIBUTION (Regional Prior — No Field Profilometry Data)"`.
2. **Budget Optimization & Repair Tiers (Panel 8)**:
   - Linear programming / greedy corridor optimization requires actual road link risk probabilities and network betweenness centrality.
   - If Network Topology and Road Risk are deferred, **no optimization can occur**.
   - **Enforcement:** Set `budget_recommendations: null`, `mitigated_roads: null`, `expected_rci_gain: null`. Status set to `'UNAVAILABLE'`, with reason: `"Budget optimization requires computed road risk profile and network topology"`.
3. **Composite Resilience Index (Panel 9)**:
   - Formula:
     $$\text{Index} = 1 - \Big[0.35 \times \overline{\text{RoadRisk}} + 0.25 \times (1 - \text{Reachability}) + 0.20 \times \text{Fragmentation} + 0.20 \times (1 - \text{FreshnessRatio})\Big]$$
   - In `DEGRADED` mode, Reachability and Fragmentation are uncomputed.
   - **Enforcement:** Label explicitly as `PROVISIONAL_ENGINEERING_INDEX` (`is_provisional: true`). Expose `component_status`, `data_status`, and `fallback_status` explicitly declaring which components are uncomputed defaults.

---

## 3. Zero-Observation Semantics (Panel 5 & Dashboard Header)

A major integrity defect in Screenshot A was claiming "Observation Grounded" when zero field observations existed for the selected city. Resilio City enforces a strict three-way distinction:

| Claim Category | Definition | Allowed When Obs = 0? | Allowed When Obs > 0? |
| :--- | :--- | :---: | :---: |
| **Provenance Infrastructure Active** | Schemas, hashing, and audit logs exist in software | **YES** | **YES** |
| **City Has Observed Data** | Municipal road network has ground-truth field surveys | ❌ **PROHIBITED** | **YES** |
| **Current Result Uses Observed Data** | Active risk scores are calibrated against local observations | ❌ **PROHIBITED** | **YES** |

### Semantic Rules Enforced:
- If `observation_count === 0`:
  - Header Badge: `OBSERVATION GROUNDING: NONE FOR CURRENT CITY (0 FIELD OBSERVATIONS)`.
  - Panel 5 Title: `0 Ground Truth Observations Available`.
  - Freshness Card: `Data Freshness: Not Applicable (0 Observations Registered)`.
  - **Prohibition:** Prohibit `"All observations currently fresh (100%)"` when count is 0.

---

## 4. Authoritative Dashboard State Machine

The dashboard transitions through four discrete states:

```mermaid
stateDiagram-v2
    [*] --> LOADING
    LOADING --> FULL: Full Graph & Risk Engine Processed (< 420MB RSS)
    LOADING --> DEGRADED: Memory Safety Guard Triggered / Heavy Deferred
    LOADING --> ERROR: Network Failure / Server Down
    DEGRADED --> FULL: Manual Cache Refresh / Background Graph Completion
```

| State | Heavy Panels (1, 3, 4, 8, 9) | Panel 5 (Observations) | Panel 6 (Hazards) | Terminology Allowed | Terminology Prohibited |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **LOADING** | Skeletons / Spinners | Skeletons | Skeletons | "Fetching municipal digital twin..." | Any quantitative claim |
| **FULL** | Computed numbers & graphs | Live observed records | Empirical calibration matrix | "Topological Digital Twin", "Graph Computed" | "100% Validated", "Zero Fabrication" |
| **DEGRADED** | `null` / Explicitly Deferred | Actual city count (or 0) | Authoritative R1 manifest | "Degraded Telemetry Mode", "Provisional Index" | "Observation Grounded" (if 0 obs), "Optimal Budget" |
| **ERROR** | Hidden / Error message | Hidden | Hidden | "Digital Twin Service Unavailable" | Any operational recommendation |

---

## 5. Required Dashboard Component Matrix (Part 46)

| Feature / Panel | Input Available? | Computed? | Cached? | Degraded Status | User-Visible Status Label |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Panel 1: Network Topology** | ❌ (Deferred) | ❌ (`null`) | ❌ | `COMPUTATION_DEFERRED` | `COMPUTATION DEFERRED — Memory Protection Active` |
| **Panel 2: Road Risk Profile** | ⚠️ (Context only) | ⚠️ (Proxy) | ⚠️ | `SCENARIO_ESTIMATE` | `SCENARIO ESTIMATE — Uncalibrated Physical Proxy` |
| **Panel 3: Critical Lifelines** | ❌ (Deferred) | ❌ (`null`) | ❌ | `COMPUTATION_DEFERRED` | `COMPUTATION DEFERRED — Graph Traversal Paused` |
| **Panel 4: RCI Distribution** | ⚠️ (Regional prior) | ⚠️ (Default) | ⚠️ | `DEFAULT_DISTRIBUTION` | `UNOBSERVED DEFAULT RCI DISTRIBUTION` |
| **Panel 5: Data Freshness** | ⚠️ (City registry) | ✅ (Calculated) | ❌ | `CALCULATED_LIVE` | `0 Observations Available — Freshness N/A` |
| **Panel 6: Multi-Hazard Calibration** | ✅ (R1 Manifest) | ✅ (Fit) | ✅ | `ACTIVE_MANIFEST` | `PARTIALLY CALIBRATED (N=18, 9 calib / 4 holdout)` |
| **Panel 7: Model Explainability** | ⚠️ (Physics formula)| ✅ (Static) | ❌ | `FORMULA_EXPLAINED` | `PHYSICAL PROXY DECOMPOSITION` |
| **Panel 8: Budget Optimizer** | ❌ (Inputs missing)| ❌ (`null`) | ❌ | `UNAVAILABLE` | `OPTIMIZATION UNAVAILABLE — Awaiting Risk Inputs` |
| **Panel 9: Composite Resilience** | ⚠️ (Partial inputs)| ⚠️ (Provisional)| ❌ | `PROVISIONAL_INDEX` | `PROVISIONAL ENGINEERING INDEX (Unvalidated)` |

---
*Report completed and stored for Stage R3 verification.*
