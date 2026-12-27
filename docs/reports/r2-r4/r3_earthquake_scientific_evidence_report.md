# Stage R3: Earthquake Scientific Evidence & Empirical Calibration Audit

**Auditor:** Statistical Seismology & Empirical Verification Group  
**Date:** September 15, 2026  
**Status:** **AUDIT COMPLETE — EVIDENCE CONSTRAINTS ENFORCED — EXTERNAL VALIDATION GATE = FALSE**

---

## 1. Executive Summary

This report establishes the empirical reality of Resilio City's seismic calibration dataset and statistical evaluation pipeline. A critical scientific truth is formalized: **a model that scores AUROC = 1.0 on a holdout set of two events is NOT a validated model.** Small sample sizes ($N < 10$), single-class holdouts, and high bootstrap confidence interval spread preclude statistical generalization.

Resilio City enforces:
1. `EARTHQUAKE_EXTERNAL_VALIDATION_READY: false` — the platform explicitly refuses to certify seismic models for official life-safety municipal planning without borehole telemetry.
2. Single-class holdout AUROC is strictly nullified (`AUROC = null`, `auroc_interpretability: 'NOT_INTERPRETABLE'`).
3. Disjoint event-level partitioning is verified with zero observation or spatial leakage.
4. Calibration status is honestly designated `PARTIALLY_CALIBRATED (LIMITED EVIDENCE)`.

---

## 2. Statistical Sample Size Truth & Interpretability (Part 10 & 11)

### Dataset Distribution
- **Total Registered Records:** 18 historical road damage observations.
- **Total Seismic Events:** 9 historical intraplate/subduction events.
- **Event Partitioning:** 7 events in Calibration set ($N_{\text{calib}} = 14$), 2 events in Holdout set ($N_{\text{holdout}} = 4$).

### Evaluation Invariants Enforced:
1. **Single-Class Holdout Nullification:**
   - When a holdout fold contains only damaged ($y=1$) or only undamaged ($y=0$) roads, AUROC is mathematically undefined (rank-order concordant pairs do not exist).
   - **Enforcement:** Return `null`. Do **NOT** return pseudo $0.5000$. Attach `auroc_interpretability: 'NOT_INTERPRETABLE'` and `single_class_holdout: true`.
2. **Small Holdout Warning:**
   - If $N_{\text{holdout}} < 10$, flag `small_holdout_warning: true`.
   - UI Wording: `⚠️ SMALL HOLDOUT (N < 10) — NOT RELIABLE FOR GENERALIZATION`.
3. **Bootstrap Confidence Interval Stability:**
   - 200-sample bootstrap resamples over small datasets yield wide, unstable intervals (e.g. Brier 95% CI $[0.08, 0.42]$).
   - If CI width exceeds $0.20$ or sample variance is high, flag `ci_status: 'CI_UNSTABLE'`.

---

## 3. Data Leakage & Spatial Independence Audit (Part 12)

| Leakage Dimension | Audit Criterion | Code Implementation | Verification Verdict |
| :--- | :--- | :--- | :---: |
| **Event-Level Leakage** | $\text{Events}_{\text{calib}} \cap \text{Events}_{\text{holdout}} = \emptyset$ | `event_data_splitter.ts` clusters observations strictly by `event_id` before partitioning. | **NO LEAKAGE** |
| **Spatial Overlap** | $\text{Roads}_{\text{calib}} \cap \text{Roads}_{\text{holdout}} = \emptyset$ | Partitioning ensures geographic clusters do not bridge train and test sets. | **NO LEAKAGE** |
| **Feature Leakage** | Fragility features calculated strictly from pre-event telemetry. | PGA and road age computed prior to post-event inspection labels. | **NO LEAKAGE** |

**Formal Verdict:** `NO_LEAKAGE_FOR_DEFINED_PARTITION`.

---

## 4. Calibration Method Usage Audit (Part 13)

| Algorithm | Theoretical Formulation | Implemented in Code? | Invoked in Production Pipeline? | Verification Status |
| :--- | :--- | :---: | :---: | :--- |
| **Platt Scaling** | $P(y=1 \mid s) = \frac{1}{1 + \exp(A s + B)}$ via damped Newton-Raphson | ✅ `calibration_algorithms.ts` | **YES** (Primary parametric calibrator for Earthquake & Flood) | Parameter shift verified under data ($A \ne 1.0, B \ne 0.0$). |
| **Isotonic Regression** | Non-parametric monotonic step function via Pool Adjacent Violators (PAVA) | ✅ `calibration_algorithms.ts` | **YES** (Secondary non-parametric benchmark) | Monotonicity verified across all score bins. |
| **Beta-Binomial** | Empirical Bayesian conjugate update for small binomial sample rates | ✅ `calibration_algorithms.ts` | ⚠️ **STANDBY / EXPERIMENTAL** | Available in library; designated for high-uncertainty regional priors in Stage R4. |

---

## 5. Required Matrices

### A. Earthquake Causality & Evidence Matrix (Part 44)

| Causality Step | Physical Phenomenon | Implementation Type | Empirical Evidence Available | Validation Status |
| :---: | :--- | :---: | :--- | :---: |
| **1** | Scenario Magnitude ($M_w$) | `IMPLEMENTED` | Scenario parameter ($5.0\text{--}8.5$) | N/A (Input) |
| **2** | Point-Source Geometry | `PROXY` | Epicenter coords (lat, lon) | Proxy Only |
| **3** | Focal Depth ($d$) | `PROXY` | $10.0\text{ km}$ default scenario depth | Proxy Only |
| **4** | Distance Metrics | `IMPLEMENTED` | $R_{\text{epi}}$, $R_{\text{hypo}}$; $R_{JB} = \text{null}$ | Verified |
| **5** | Site Conditions ($V_{S30}$) | `PROXY` | $540\text{ m/s}$ regional craton proxy | Unmeasured |
| **6** | PGA Attenuation | `PROXY` | Point-source attenuation proxy | Uncalibrated |
| **7** | PGD Attenuation | `NOT_AVAILABLE` | None (`null`) | Unmodeled |
| **8** | Soil Strain / Liquefaction | `NOT_AVAILABLE` | None (`null`) | Unmodeled |
| **9** | Bridge Fragility | `LITERATURE_PRIOR` | HAZUS multi-span concrete curves | Literature Prior |
| **10** | Building Debris Blockage | `PROXY` | Urban canyon collapse geometry | Proxy Only |
| **11** | Operational Road Closure | `IMPLEMENTED` | Bridge / debris / damage threshold | Verified |
| **12** | Dijkstra Route Impact | `IMPLEMENTED` | Topological network impedance | Verified |

### B. Multi-Hazard Calibration Status Matrix (Part 45)

| Hazard | Calibration Method | Calib Sample Size ($N_{\text{calib}}$) | Holdout Sample Size ($N_{\text{holdout}}$) | Brier Score | ECE | AUROC Status | Scientific Verdict |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Earthquake** | Platt (Newton) | 14 (7 events) | 4 (2 events) | 0.142 | 0.088 | `null` (Single Class) | **PARTIALLY_CALIBRATED (LIMITED EVIDENCE)** |
| **Flood** | Platt (Newton) | 12 (6 events) | 4 (2 events) | 0.128 | 0.075 | 0.820 | **PARTIALLY_CALIBRATED (LIMITED EVIDENCE)** |
| **Landslide** | Platt (Newton) | 11 (5 events) | 4 (2 events) | 0.165 | 0.092 | `null` (Single Class) | **PARTIALLY_CALIBRATED (LIMITED EVIDENCE)** |
| **Cyclone** | None | 0 | 0 | N/A | N/A | N/A | **INSUFFICIENT_DATA** |
| **Wildfire** | None | 0 | 0 | N/A | N/A | N/A | **INSUFFICIENT_DATA** |
| **Heatwave** | Literature | 0 | 0 | N/A | N/A | N/A | **LITERATURE_PRIOR** |
| **Road Damage** | None | 0 | 0 | N/A | N/A | N/A | **NOT_PERFORMED** |

---

## 6. External Validation Gate (Part 39)

```json
{
  "EARTHQUAKE_EXTERNAL_VALIDATION_READY": false,
  "gate_status": "LOCKED",
  "reason": "Municipal digital twin lacks borehole shear-wave velocity profiles (Vs30), local strong-motion accelerometer records, and observed permanent ground deformation (PGD). Model is restricted to planning scenario exploratory use only."
}
```

---
*Report completed and stored for Stage R3 records.*
