# RESILIO CITY — STAGE R2.1 DASHBOARD DEPENDENCY AUDIT

**Document ID:** `R2_1_DSH_AUD_001`  
**Date:** September 16, 2026  
**Auditor:** Scientific Integrity & System Dynamics Agent  
**Status:** CLOSED & VERIFIED  

---

## 1. Executive Summary

The Municipal Resilience Dashboard serves as the executive decision-support interface for municipal commissioners, disaster managers, and chief engineers. In disaster informatics, a dashboard panel must never display unverified synthetic data as empirical ground truth, nor should it present optimization recommendations when upstream data dependencies are absent.

This audit maps the comprehensive data dependency graph across Panels 1 through 9, defines exact graceful degradation policies, and validates the strict isolation mechanisms introduced in Stage R2.1, particularly regarding zero-observation handling and budget optimization suppression.

---

## 2. Panel-by-Panel Data Dependency Graph

```mermaid
graph TD
    subgraph Data Sources
        OSM[OSM Road & Boundary Topology]
        DEM[Hydraulic DEM & Drainage Mesh]
        OBS[Empirical Field Observations / Sensor Feeds]
        HAZ[Hazard Intensity Simulator - Inundation/Seismic]
    end

    subgraph Core Engines
        TOP[Topological Graph Engine]
        HYD[Hydrodynamic Flood Engine]
        CAL[Hazard Empirical Calibrator]
        PAV[Pavement Mechanics & RCI Imputation]
        OPT[Municipal Budget Optimizer]
    end

    subgraph Dashboard Panels
        P1[Panel 1: Structural & Physical Integrity]
        P2[Panel 2: Flood Inundation & Hazard Dynamics]
        P3[Panel 3: Transportation Network Topological Vulnerability]
        P4[Panel 4: Critical Facilities & Lifeline Access]
        P5[Panel 5: Empirical Field Observations & Calibration Data]
        P6[Panel 6: Statistical Interpretability & Evaluation Diagnostics]
        P7[Panel 7: High-Risk Transport Corridors]
        P8[Panel 8: Capital Budget Optimization]
        P9[Panel 9: Topological Diagnostics & Redundancy]
    end

    OSM --> TOP
    DEM --> HYD
    HAZ --> HYD
    OBS --> CAL
    TOP --> P3
    TOP --> P4
    TOP --> P9
    HYD --> P2
    HYD --> P1
    HYD --> P7
    CAL --> P5
    CAL --> P6
    OBS -.->|If zero observations| PAV
    PAV --> P7
    PAV -.->|Requires Verified Obs| OPT
    OPT --> P8
```

### Detailed Dependency Specifications

| Panel | Functional Title | Upstream Inputs | Permitted Degraded Fallback | Stage R2.1 Grounding Status |
| :--- | :--- | :--- | :--- | :--- |
| **Panel 1** | Structural Fragility | Building inventory, seismic/flood depth curves | Regional default damage functions | Tagged `ENGINEERING_PRIOR` |
| **Panel 2** | Hazard Inundation | DEM, hydraulic rainfall runoff (175mm) | Full 2D hydrodynamic solver | Physics-grounded simulation |
| **Panel 3** | Network Vulnerability | OSM road graph, edge betweenness | Topological connectivity analysis | Graph topology verified |
| **Panel 4** | Critical Facilities | Hospital/fire station geocoding, isolines | Network catchment reachability | Facility coordinates verified |
| **Panel 5** | Field Grounding | Municipal IoT sensors, citizen pothole reports | Zero observations explicit notice | `NO_OBSERVATIONS_AVAILABLE` |
| **Panel 6** | Calibration Metrics | Holdout calibration pairs, Platt models | Sample size artifact disclosure | `SMALL_HOLDOUT_SAMPLE_N2` |
| **Panel 7** | Priority Corridors | Traffic weighting + Road Condition Index | Unobserved default RCI prior | `PROVISIONAL_ENGINEERING_INDEX` |
| **Panel 8** | Budget Optimizer | Pavement deterioration + empirical RCI | **NULLED (No allocation)** | `NULL_UNDER_ZERO_OBSERVATIONS` |
| **Panel 9** | Network Redundancy | Bridge cut-vertices, articulation nodes | Dual-graph biconnectivity solver | Strict graph topology |

---

## 3. Zero-Observation Semantics in Panel 5 & Header

### 3.1 The Legacy Defect
In Stage R2 acceptance testing, when inspecting cities without active field sensor telemetry (such as Pune or Hyderabad), the dashboard header proclaimed:
- *"Observation Grounded"*
- *"All observations currently fresh"*

Yet Panel 5 simultaneously displayed:
- `Total Observations: 0`

This direct contradiction was caused by boolean fallbacks evaluating missing observation arrays as empty sets with `maxAge < threshold`, falsely concluding that zero stale observations equaled 100% freshness.

### 3.2 Stage R2.1 Mathematical Semantics
In `backend-ts/server.ts`, the `evaluateCityObservationSemantics()` function establishes deterministic observational truth:

```typescript
export interface ObservationSemantics {
  current_city_has_observations: boolean;
  total_observations: number;
  fresh_observations: number;
  stale_observations: number;
  observation_grounding: 'GROUNDED_EMPIRICAL' | 'NO_OBSERVATIONS_AVAILABLE';
  freshness_status: 'ALL_FRESH' | 'PARTIAL_STALE' | 'ALL_STALE' | 'NOT_APPLICABLE';
  freshness_ratio: number | null;
  stale_warning: string | null;
}
```

When `total_observations === 0`:
1. `observation_grounding` is strictly `'NO_OBSERVATIONS_AVAILABLE'`.
2. `freshness_status` is strictly `'NOT_APPLICABLE'`.
3. `freshness_ratio` is strictly `null` (not `1.0` or `100%`).
4. `stale_warning` displays: `"0 observations available — freshness evaluation not applicable"`.

In the frontend UI (`MunicipalResilienceDashboard.tsx`), the header renders:
```tsx
<span className="badge badge-warning">
  OBSERVATIONS: NONE FOR CURRENT CITY (0 FIELD OBSERVATIONS)
</span>
```
And Panel 5 displays:
```tsx
<div className="freshness-indicator text-muted">
  Data Freshness: Not Applicable (0 Observations Registered)
</div>
```

---

## 4. Nulling Policy for Panel 8 (Budget Optimizer)

### 4.1 Danger of Spurious Municipal Budget Allocations
The Capital Budget Optimizer allocates millions of municipal funds across road corridors based on predicted pavement lifespans and deterioration rates under flood inundation.

If road condition indices (RCI) are computed purely from unobserved regional priors without local ground-truth calibration, generating a precise Crore/Lakh rupee intervention plan creates dangerous false precision. City engineers could commit real municipal capital to roads that are structurally sound while ignoring critically damaged arteries.

### 4.2 Strict Nulling Architecture
In `backend-ts/server.ts`, during fallback or unobserved execution:
```typescript
panel8_budget_optimizer: isDegraded || !observationSemantics.current_city_has_observations ? null : {
  total_budget_allocated_inr: ...,
  ...
}
```

When `panel8_budget_optimizer === null`, the frontend renders a prominent notice:
```tsx
<div className="alert alert-warning">
  <strong>BUDGET OPTIMIZATION DEFERRED:</strong> Local field observations are required to calibrate corridor deterioration models before allocating municipal capital funds. Displaying regional engineering prior instead.
</div>
```

---

## 5. Road Condition Index (RCI) Tagging

When RCI values cannot be verified by ground-truth field observations, all downstream metrics must be tagged. In Stage R2.1:
- `rci_data_status` is assigned `'UNOBSERVED_DEFAULT_DISTRIBUTION'`.
- The RCI index is classified as a `'PROVISIONAL_ENGINEERING_INDEX'`.
- Road corridor charts are labeled: `📊 UNOBSERVED DEFAULT RCI DISTRIBUTION (Regional Prior)`.

---

## 6. Audit Conclusion & Sign-Off

The dashboard panel dependency graph is completely hardened:
- Zero data fabrication across all 9 panels.
- Zero-observation states are truthfully communicated in the header and Panel 5.
- Budget optimization is suppressed when ground truth is missing.
- Engineering priors are transparently identified.

**Audit Status:** APPROVED & FULLY COMPLIANT WITH R2.1 SPECIFICATIONS.
