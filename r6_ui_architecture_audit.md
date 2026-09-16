# Resilio City — Stage R6: UI Architecture & Scope Governance Audit Report

**Stage Designation**: R6 UI Architecture Repair + Road-Context Feature Isolation  
**Document**: UI Architecture & Scope Governance Audit  
**Status**: `COMPLIANT — SCOPE BOUNDARIES STRICTLY ENFORCED`  
**Evaluation Date**: September 17, 2026  

---

## 1. Architectural Defect Analysis

Prior to Stage R6, development velocity caused **architectural scope leakage**:
- In Stage R5, an analytical button `#btn-hud-scientific-validation` was added directly into `MapView.tsx` top HUD.
- This allowed users to open a generic scientific validation overlay before selecting a road corridor, blurring the critical scientific distinction between **city-wide model behavior** and **measured road-level distress**.
- Floating analytical tools in the top navigation caused navbar crowding, visual clutter, and ambiguous context (e.g. "What road is being validated?").

---

## 2. Five-Tier UI Scope Architecture

Stage R6 establishes a strict 5-tier architectural taxonomy governed by `frontend/src/utils/ui_architecture_scopes.ts`:

```
┌────────────────────────────────────────────────────────────────────────┐
│                   RESILIO CITY UI SCOPE TAXONOMY                       │
├───────────────────┬────────────────────────────────────────────────────┤
│ SCOPE             │ PERMITTED SURFACES & FUNCTIONAL DOMAINS            │
├───────────────────┼────────────────────────────────────────────────────┤
│ GLOBAL            │ Top Navbar, Global Settings, Base Map Cartography  │
│ CITY              │ City Selector, Municipal Twin, City Budget, Layers │
│ ROAD_CONTEXT      │ RoadModal ONLY (Telemetry, Validation, Timeline)   │
│ SCENARIO_CONTEXT  │ Disaster Scenario Drawers (Sliders, Sim Worker)    │
│ EMERGENCY_CONTEXT │ Emergency Panel, Isochrone Reachability, Snapping  │
└───────────────────┴────────────────────────────────────────────────────┘
```

### Scope Governance Rules:
1. **Rule 1 (Road Isolation)**: No feature declaring `scope: 'ROAD_CONTEXT'` may be rendered as a global button, HUD item, or top-level navbar link.
2. **Rule 2 (Context Propagation)**: Road diagnostics require active credentials (`cityId`, `roadId`, `roadName`, `corridorId`, `roadProperties`) before mounting.
3. **Rule 3 (Guard Activation)**: If a road-context component is invoked without road context, it must render a controlled informational state rather than falling back to default or synthetic data.

---

## 3. Scope Declarations in Code

Every interactive subsystem is registered in `FEATURE_SCOPE_REGISTRY`:

| Feature ID | Feature Name | Scope | Allowed Surfaces |
| :--- | :--- | :--- | :--- |
| `BASE_MAP_CARTOGRAPHY` | Base Map Mode Switcher | `GLOBAL` | `TOP_NAVBAR`, `MAP_VIEW_HUD` |
| `CITY_SELECTOR` | City Selector Dropdown | `GLOBAL` | `TOP_NAVBAR` |
| `MUNICIPAL_TWIN_DASHBOARD` | Municipal Digital Twin Dashboard | `CITY` | `TOP_NAVBAR`, `CITY_DASHBOARD` |
| `CITY_POTHOLE_LAYER` | Pothole Layer Map Toggle | `CITY` | `TOP_NAVBAR`, `MAP_VIEW_HUD` |
| `CITY_BUDGET_OVERVIEW` | City Budget Optimization Overview | `CITY` | `TOP_NAVBAR`, `CITY_DASHBOARD` |
| `MULTI_HAZARD_OVERVIEW` | Multi-Hazard Risk Summary | `CITY` | `TOP_NAVBAR`, `CITY_DASHBOARD` |
| `SCIENTIFIC_VALIDATION` | Road Scientific Validation | `ROAD_CONTEXT` | `ROAD_MODAL` (Exclusively) |
| `ROAD_CONDITION_TELEMETRY` | Road Condition Telemetry & 3D Model | `ROAD_CONTEXT` | `ROAD_MODAL` (Exclusively) |
| `ROAD_DAMAGE_FUSION` | Multi-Hazard Damage Fusion Engine | `ROAD_CONTEXT` | `ROAD_MODAL` (Exclusively) |
| `ROAD_CROSS_SECTION` | Layer Cross-Section | `ROAD_CONTEXT` | `ROAD_MODAL` (Exclusively) |
| `ROAD_EVIDENCE_TIMELINE` | 7-Stage Road Evidence Timeline | `ROAD_CONTEXT` | `ROAD_MODAL` (Exclusively) |
| `ROAD_OBSERVABILITY` | Evidence Observability & Lineage | `ROAD_CONTEXT` | `ROAD_MODAL` (Exclusively) |
| `ROAD_EXPLAINABILITY` | Causal Risk Explainability | `ROAD_CONTEXT` | `ROAD_MODAL` (Exclusively) |
| `ROAD_REPAIR_CANDIDATE` | Road Repair & Intervention Treatment | `ROAD_CONTEXT` | `ROAD_MODAL` (Exclusively) |
| `EMERGENCY_SERVICE_AREA` | Emergency Service Area Reachability | `EMERGENCY_CONTEXT` | `EMERGENCY_PANEL`, `ROAD_MODAL` |
| `EMERGENCY_DISPATCH_ROUTING`| Multi-Criteria Emergency Routing | `EMERGENCY_CONTEXT` | `EMERGENCY_PANEL`, `ROAD_MODAL` |
| `SIMULATION_SCENARIOS` | Disaster Scenario Parameterization | `SCENARIO_CONTEXT` | `SCENARIO_DRAWER` |

---

## 4. Verification & Automated Guard Enforcement

Automated test #4 in `test_stage_r6_ui_architecture_road_context.ts` validates:
- `guardNavbarPlacement()` throws an error if any road-context feature attempts to mount on the global navbar.
- The top navbar in `MapView.tsx` contains 0 instances of road-context analytical buttons.
