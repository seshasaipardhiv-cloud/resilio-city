# Resilio City — Stage R6: Road-Context Feature Matrix Report

**Stage Designation**: R6 UI Architecture Repair + Road-Context Feature Isolation  
**Document**: Road-Context Feature Matrix & RoadModal Integration  
**Status**: `ISOLATED — ROADMODAL SINGLE SOURCE OF TRUTH`  
**Evaluation Date**: September 17, 2026  

---

## 1. RoadModal Architecture Overview

In Stage R6, `RoadModal.tsx` serves as the **single authoritative inspection window** for any selected municipal corridor. Users no longer need to cross-reference multiple disconnected global panels to analyze a road. Clicking a road corridor highlights the feature on the Leaflet map and opens `RoadModal` populated with full geometry and forensic attributes.

---

## 2. RoadModal Tab Navigation Matrix

The 10 tabs inside `RoadModal` are logically grouped without navbar feature sprawl:

| Tab ID | Tab Label | Icon | Scope | Primary Diagnostic Output | Backend Endpoint Utilized |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `stations` | 360° 3D Network Node | 🌐 | `ROAD_CONTEXT` | Holographic 3D road layers, lane stripes, survey drone, and subgrade waves | Client Canvas Rendering |
| `damagefusion` | Damage Fusion Engine | 🧬 | `ROAD_CONTEXT` | Bayesian multi-hazard structural fusion across physical forces | `GET /api/cities/:cityId/damage-fusion/:roadId` |
| `crosssection` | Layer Cross-Section | 📐 | `ROAD_CONTEXT` | Pavement structural thickness (Wearing, Binder, DBM, GSB, Subgrade) | `GET /api/cities/:cityId/roads/engineering-cross-section/:roadId` |
| `timeline` | Evidence Timeline | ⏳ | `ROAD_CONTEXT` | 7-stage chronological asset progression from baseline to repair | `GET /api/cities/:cityId/roads/:roadId/timeline` |
| `observability` | Evidence Observability | 📡 | `ROAD_CONTEXT` | Forensic provenance records, sensor accuracy bounds, SHA-256 digests | `GET /api/cities/:cityId/roads/:roadId/observability` |
| `explainability` | Explainability | 🧠 | `ROAD_CONTEXT` | Transparent attribution of physical factors influencing failure probability | `GET /api/cities/:cityId/roads/:roadId/explainability` |
| `aerial` | Aerial Satellite | 🛰️ | `ROAD_CONTEXT` | High-resolution satellite imagery inspection centered on road polyline | Mapbox / ESRI World Imagery |
| `elevation` | Elevation Profile | 📈 | `ROAD_CONTEXT` | 2D longitudinal elevation gradient and slope percentage along chainage | DEM Interpolation Engine |
| `emergency` | Emergency Routing | 🚑 | `EMERGENCY_CONTEXT` | Multi-criteria evacuation routing using the selected road as the incident origin | `POST /api/cities/:cityId/emergency/route` |
| `validation` | Scientific Validation | 🔬 | `ROAD_CONTEXT` | Ground truth matching, zero-depth extrapolation audit, and residual errors | `GET /api/cities/:cityId/roads/:roadId/validation` |

---

## 3. Data Flow into Scientific Validation Tab

When user switches to the `Scientific Validation` tab:

```
[ User Clicks Road on Map ]
             │
             ▼
      [ RoadModal Opens ]
  (Propagates roadId, cityId,
   roadName, corridorId, props)
             │
             ▼
  [ User Clicks 🔬 Tab ]
             │
             ▼
[ ScientificValidationPanel Mounts ]
  - isEmbedded = true
  - roadId = "HYD_PVNR_01"
  - cityId = "techno_hyderabad"
  - roadName = "PVNR Expressway Lower Corridor"
             │
             ▼
   [ Parallel API Fetch ]
  ├── /api/cities/.../roads/.../validation
  ├── /api/cities/.../roads/.../observations
  ├── /api/cities/.../scientific-validation
  └── /api/cities/.../models/all/provenance
             │
             ▼
 [ Displays Road-Level Ground Truth ]
  (Observed vs Predicted, Residual,
   Zero-Depth Audit, Temporal Phase)
```

---

## 4. Verification Evidence

- Test #6: `RoadModal` contains the dedicated `Scientific Validation` tab (`id: 'validation'`).
- Test #7: `RoadModal` embeds `ScientificValidationPanel` with full road context props (`isEmbedded={true}`, `roadId`, `cityId`, `roadName`).
- Test #8: Scientific Validation entry point is singular (1 occurrence in `RoadModal`, 0 in `MapView`).
- Test #9: `RoadModal` groups all 10 diagnostic tabs logically without navbar sprawl.
- Test #10: Propagates `corridorId` and `roadProperties` to support deep engineering diagnostics.
