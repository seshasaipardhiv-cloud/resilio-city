# Resilio City — Stage R6: Scientific Validation Context & Guard Report

**Stage Designation**: R6 UI Architecture Repair + Road-Context Feature Isolation  
**Document**: Scientific Validation Context & Guard Verification  
**Status**: `VERIFIED — STRICT ROAD CONTEXT ENFORCED`  
**Evaluation Date**: September 17, 2026  

---

## 1. Context Guard Architecture

Section 16 of the Stage R6 charter specifies:
> *"Prevent `ScientificValidationPanel` from rendering unless `selectedRoad != null` and `cityId != null` and `roadId != null`. If invoked without a road context: return a controlled state: 'Select a road to inspect scientific validation.' Do NOT silently use first road, default road, Hyderabad road, or city average."*

In `ScientificValidationPanel.tsx`, this guard is implemented as an immediate early exit:

```tsx
if (!roadId || !cityId) {
  return (
    <div id="scientific-validation-no-road-guard" data-testid="scientific-validation-no-road-guard" style={{ ... }}>
      <div style={{ fontSize: 40, marginBottom: 14 }}>🔬</div>
      <h3 style={{ fontSize: 18, color: '#f1f5f9', fontWeight: 800 }}>
        Select a road to inspect scientific validation.
      </h3>
      <p style={{ fontSize: 13, color: '#94a3b8', maxWidth: 460 }}>
        Scientific validation is a road-context diagnostic. Please select a specific municipal corridor on the map to evaluate its empirical ground truth, sensor integrity, and prediction errors.
      </p>
    </div>
  );
}
```

---

## 2. Road-Specific Header Presentation

When `ScientificValidationPanel` mounts within `RoadModal`, its header explicitly identifies the active corridor:

```
┌────────────────────────────────────────────────────────────────────────────┐
│ 🔬 SCIENTIFIC VALIDATION                                                  │
│    Road: PVNR Expressway Lower Corridor   Road ID: HYD_PVNR_01   City: techno_hyderabad
│    Corridor-Level Ground Truth Matching • Sensor Integrity • Zero Depth    │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Road-Level vs City-Level Scope Separation

The panel provides two clearly demarcated tabs:

### 3.1 Scope 1: ROAD-LEVEL VALIDATION (Default)
- **Prediction vs Observation**:
  - Compares modeled condition against field survey ground truth (e.g. `POOR` vs `FAIR`).
  - Pothole count observed vs predicted (e.g. 4 observed vs 1 predicted).
  - Measurement type: `DETECTED`, `DEPTH_MEASURED`, or `MODEL_PREDICTED`.
- **Sensor Integrity & Zero Depth Extrapolation**:
  - If a calibrated physical gauge or profilometer is verified: displays `Measured (X mm via physical caliper)`.
  - If only 2D photos or citizen grievances exist: strictly displays `DEPTH_NOT_MEASURED (Zero depth extrapolation from 2D images enforced)`.
- **Quantitative Residual Error**:
  - Displays numerical residual $e = \text{Model} - \text{Observed}$ (e.g. $-18.5$ RCI points).
- **Pre/Post Disaster Causality**:
  - Identifies temporal phase (`BEFORE_EVENT`, `EVENT`, `AFTER_EVENT`, `CONTROL_ROAD`).
  - Documents causal attribution status.
- **Intervention Effect Status**:
  - Categorized as `OBSERVED`, `CALIBRATED_MODEL`, `ENGINEERING_ASSUMPTION`, `MODELLED_ONLY`, or `NOT_AVAILABLE`.

### 3.2 Scope 2: CITY-WIDE REFERENCE MATRIX (Distinct Reference Scope)
- Displays the 6-hazard validation matrix across regional disaster holdouts.
- Prominently tagged:
  `SCOPE: CITY-WIDE REFERENCE (City: <cityId>)`
  `NOTICE: City-level validation evaluates global model behavior across regional datasets; it is NOT an empirical measurement of this specific corridor.`

---

## 4. Honest Missing Data Handling

When a selected road has no empirical observations in municipal records:
- The system **does not** generate synthetic charts or fake percentages.
- Instead, it renders an explicit missing data banner:
  ```
  ⚠️ NO ROAD OBSERVATIONS AVAILABLE
  No empirical field surveys or calibrated sensor observations are registered
  for road corridor BLR_LOCAL_09. Standardized engineering baseline applies.
  [DATA STATUS: MODEL-ONLY] [EVIDENCE: INSUFFICIENT_DATA] [BASELINE: IRC:82]
  ```

---

## 5. Verification Evidence

- Test #11: Context guard halts rendering when `roadId` or `cityId` is missing.
- Test #12: Header displays exact road name, road ID, and city.
- Test #13: Explicitly defaults to `ROAD_LEVEL` scope with optional `CITY_LEVEL` reference.
- Test #14: Road without observations renders `NO ROAD OBSERVATIONS AVAILABLE` banner with honest `MODEL-ONLY` tags.
- Test #15: Enforces zero depth extrapolation from 2D imagery.
