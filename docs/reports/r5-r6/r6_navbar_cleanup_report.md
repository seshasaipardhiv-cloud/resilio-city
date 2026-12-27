# Resilio City — Stage R6: Global Navbar Cleanup & Layout Polish Report

**Stage Designation**: R6 UI Architecture Repair + Road-Context Feature Isolation  
**Document**: Global Navbar Cleanup & Layout Polish  
**Status**: `COMPLETED — CLEAN NAVBAR & ZERO HUD SPRAWL`  
**Evaluation Date**: September 17, 2026  

---

## 1. Scope & Objective

The objective of the navbar cleanup was to eliminate dashboard crowding and remove road-specific analytical tools that had leaked into the global top navigation bar in `MapView.tsx`.

### Issues Remediated:
1. **Removed Global Scientific Validation Button**: `#btn-hud-scientific-validation` was removed from lines 3385–3413 of `MapView.tsx`.
2. **Removed Global Scientific Validation Overlay**: `<ScientificValidationPanel ... />` modal overlay was removed from lines 6597–6605 of `MapView.tsx`.
3. **Prevented Road Feature Infiltration**: Road-specific analytical functions (Timeline, Explainability, Observability, Repair Analysis) were audited and quarantined to `RoadModal`.
4. **Preserved Legitimate Global & City Controls**: Kept clean, uncluttered controls for city selection, search, cartographic basemap switcher, municipal twin dashboard, and layer toggles.

---

## 2. Before & After Navbar Comparison

```
BEFORE (Stage R5 — Crowded Top HUD with Leaked Road Analytics):
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│ [City ▼] [Search Corridor] [🌙|🛰️|🗺️] [🏛️ Municipal Twin] [💰 Budget] [🔬 Scientific Validation]│
│ [🟣 Pothole Roads] [⚡ Multi-Hazard] [🚨 Services] [Roads: 4,821] [Intersections: 3,114]         │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
  ⚠️ Problem: "Scientific Validation" floating globally without any road selected.

AFTER (Stage R6 — Clean Global Navbar & Strict Road-Context Isolation):
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│ [City ▼] [Search Corridor] [🌙|🛰️|🗺️] [🏛️ Municipal Twin] [💰 Budget Optimizer]                 │
│ [🟣 Pothole Roads] [⚡ Multi-Hazard Analysis] [🚨 Show Services] [Roads: 4,821] [Critical: 42]   │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
  ✓ Solution: "Scientific Validation" accessible ONLY inside RoadModal after user clicks a corridor.
```

---

## 3. Navbar Layout Audit

The top bar layout was audited against the design requirements:
- **No Clipped Buttons**: Buttons utilize flexible flex layouts (`flexShrink: 0`, `whiteSpace: 'nowrap'`) with generous padding.
- **No Partially Hidden Controls**: Spacing and margins between buttons are bounded at 6–10px with clear border demarcations.
- **No Overflowing Panels**: Side drawers and overlay modals utilize viewport-bounded maximum dimensions (`maxHeight: '90vh'`, `overflowY: 'auto'`).
- **Map Visual Primacy**: The Leaflet map canvas occupies 100% of the viewport background, serving as the central interactive surface.

---

## 4. Verification

Automated regression tests verify:
- Test #1: `btn-hud-scientific-validation` is strictly ABSENT from `MapView.tsx`.
- Test #2: `ScientificValidationPanel` overlay modal is completely removed from `MapView.tsx` root.
- Test #3: No prohibited road-context buttons (`btn-road-validation`, `btn-road-evidence`, `btn-road-timeline`) pollute the navbar.
- Test #5: Legitimate global controls (`btn-municipal-dashboard`, `btn-pothole-layer-toggle`, `btn-recommended-budget`) remain fully operational.
