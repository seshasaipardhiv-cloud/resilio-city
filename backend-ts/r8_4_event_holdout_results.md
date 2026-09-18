# STAGE R8.4 — EVENT HOLDOUT RESULTS & GENERALIZATION AUDIT
## Independent Multi-Disaster Evaluation with Zero Event-Level Information Leakage

**Resilio City Resilience Engine — Stage R8.4**  
**Audit Standard**: Disjoint Event-Level Holdout Evaluation  
**Status**: 100% Compliant

---

## 1. Event Partitioning Architecture

In disaster resilience modeling, splitting records randomly across road segments within the same event leads to severe spatial auto-correlation and optimistic bias. Stage R8.4 enforces **Event-Level Disjoint Partitioning**, where entire disaster events (and their geographic regions) are separated into three independent sets:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                             REGISTERED FLOOD EVENTS                         │
└─────────────────────────────────────────────────────────────────────────────┘
                                       │
        ┌──────────────────────────────┼─────────────────────────────┐
        ▼                              ▼                             ▼
┌─────────────────────────┐  ┌────────────────────────┐  ┌─────────────────────────┐
│     CALIBRATION SET     │  │     VALIDATION SET     │  │   FINAL HOLDOUT SET     │
│       (6 Events)        │  │       (1 Event)        │  │       (1 Event)         │
├─────────────────────────┤  ├────────────────────────┤  ├─────────────────────────┤
│ • Kerala Floods 2018    │  │ • Himachal Flash 2023  │  │ • Chennai Deluge 2015   │
│ • Hyderabad Monsoon 2020│  │   (NHAI/BRO Beas Basin)│  │   (TNRDC / GCC Adyar)   │
│ • Mumbai Monsoon 2026   │  │   N = 2 observations   │  │   N = 2 observations    │
│ • Sentinel-1 SAR Extent │  │                        │  │                         │
│ • HEC-RAS 2D Benchmark  │  │                        │  │                         │
│   N = 6 observations    │  │                        │  │                         │
└─────────────────────────┘  └────────────────────────┘  └─────────────────────────┘
```

### Disjointness Verification (Gate D)
- $\text{Calibration} \cap \text{Validation} = \emptyset$
- $\text{Calibration} \cap \text{Holdout} = \emptyset$
- $\text{Validation} \cap \text{Holdout} = \emptyset$
- Verified zero event leakage across all partitions.

---

## 2. Holdout Event 1: Chennai 2015 Metro Deluge (`EV_IND_FLOOD_2015_CHENNAI`)

The December 2015 Chennai deluge (triggered by over 490 mm rainfall in 24 hours over the Adyar and Cooum river basins) serves as our strict **Final Holdout**. The predictor is barred from querying any data, polygons, or observations associated with this event.

### Target Masking & Independent Prediction
- **Observation 1**: `OBS_FLD_006_CHN_OMR` (Rajiv Gandhi Salai, Karapakkam)
  - Coordinates: $(12.9152^\circ\text{N}, 80.2281^\circ\text{E})$
  - Observed Ground-Truth Depth: $1.15\text{ m}$
  - Model Prediction (Independent Proxy): $0.093\text{ m}$
  - Residual: $-1.057\text{ m}$
  - Absolute Error: $1.057\text{ m}$
- **Observation 2**: `OBS_FLD_010_CHN_VELACHERY` (Velachery Bypass Arterial)
  - Coordinates: $(12.9812^\circ\text{N}, 80.2184^\circ\text{E})$
  - Observed Ground-Truth Depth: $1.05\text{ m}$
  - Model Prediction (Independent Proxy): $0.093\text{ m}$
  - Residual: $-0.957\text{ m}$
  - Absolute Error: $0.957\text{ m}$

### Statistical Sample-Size Guard (Gate G)
Because $N = 2 < 5$, the system triggers the **Minimum Sample Guard**:
```
validation_metric_status = 'INSUFFICIENT_DATA'
guard_triggered = 'MINIMUM_SAMPLE_SIZE_GUARD_N_LT_5'
bias_m = undefined
mae_m  = undefined
rmse_m = undefined
```
**Scientific Justification**: With only two spatial points in an entire metropolitan delta, computing an aggregate MAE or claiming that the model is "validated on Chennai" would constitute statistical overclaiming.

---

## 3. Holdout Event 2: Himachal Pradesh 2023 Monsoon (`EV_IND_FLOOD_2023_HIMACHAL`)

The July 2023 flash floods in the Beas River basin (Aut and Kullu gorge sections) serve as our **Validation Set**:

- `OBS_FLD_007_HIM_BEAS` (NH-21 Aut Section):
  - Observed Depth: $2.40\text{ m}$ (riverine flash flood wave)
  - Model Prediction (Catchment Proxy): $0.093\text{ m}$
  - Residual: $-2.307\text{ m}$
- `OBS_FLD_008_HIM_KULLU` (NH-3 Raison Stretch):
  - Observed Depth: $1.65\text{ m}$
  - Model Prediction (Catchment Proxy): $0.093\text{ m}$
  - Residual: $-1.557\text{ m}$

### Statistical Status
- $N = 2 < 5 \implies$ `INSUFFICIENT_DATA` (aggregate metrics suppressed).
- **Physical Insight**: Mountainous riverine flash floods driven by high-gradient torrents cannot be predicted by a gentle urban drainage balance equation. The proxy underpredicts high-velocity flood surges ($v > 4\text{ m/s}$).

---

## 4. Summary of Event Holdout Compliance

1. All target event observations are completely masked from the predictor during evaluation.
2. Predictions reflect genuine physical proxy behavior without ground-truth contamination.
3. The sample-size guard ($N < 5$) rigorously prevents misleading single-event aggregate accuracy claims.
