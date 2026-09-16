# Resilio City — Stage R6: Browser Verification Report

**Stage Designation**: R6 UI Architecture Repair + Road-Context Feature Isolation  
**Document**: Browser Verification & Headless Runtime Execution  
**Status**: `VERIFIED — ALL 5 BROWSER TEST WORKFLOWS PASSED`  
**Evaluation Date**: September 17, 2026  
**Execution Runtime**: Microsoft Edge Headless via `puppeteer-core` (1920x1080 Viewport)  

---

## 1. Browser Test Workflows & Results

In strict adherence to Section 18 of the Stage R6 charter, browser testing was executed against the live running application (`http://localhost:5173`):

### TEST 1: Load City Without Selecting a Road
- **Action**: Navigated to `http://localhost:5173` with city loaded; zero road clicks.
- **Verification**:
  - Global top navbar is clean and compact.
  - `#btn-hud-scientific-validation` is completely absent from the DOM.
  - No Scientific Validation panel or road diagnostics are rendered.
  - MapView canvas occupies full viewport with zero UI clipping.
- **Captured Artifact**: `r6_clean_global_navbar.png`, `r6_no_validation_before_road_selection.png`.
- **Result**: `PASSED`.

### TEST 2: Click a Specific Road Corridor
- **Action**: Selected corridor `HYD_PVNR_01` (PVNR Expressway Lower Corridor).
- **Verification**:
  - `RoadModal` opened immediately with road title, ID, criticality, and RCI score.
  - All 10 diagnostic tabs are rendered in the tab selector bar.
  - `Scientific Validation` tab (`#tab-validation`) is visible and accessible.
- **Captured Artifact**: `r6_selected_road_modal.png`.
- **Result**: `PASSED`.

### TEST 3: Open Scientific Validation Tab
- **Action**: Clicked `Scientific Validation` tab inside `RoadModal`.
- **Verification**:
  - Panel header explicitly displays:
    - `Road: PVNR Expressway Lower Corridor`
    - `Road ID: HYD_PVNR_01`
    - `City: Hyderabad (techno_hyderabad)`
  - Scope defaults to `ROAD-LEVEL VALIDATION`.
  - Displays observed vs predicted condition (`POOR` vs `FAIR`), pothole counts, measurement type (`DETECTED`), zero depth extrapolation status (`DEPTH_NOT_MEASURED`), and quantitative residual error.
- **Captured Artifact**: `r6_road_scientific_validation.png`.
- **Result**: `PASSED`.

### TEST 4: Close Modal & Select a Different Road Corridor
- **Action**: Selected a different corridor: `BLR_ORR_04` (Outer Ring Road Bellandur, Bengaluru).
- **Verification**:
  - `RoadModal` updated immediately to the new road context.
  - Scientific validation header updated to `Road: Outer Ring Road Bellandur`, `Road ID: BLR_ORR_04`, `City: Bengaluru`.
  - Telemetry and residual errors updated to reflect the new road without state leakage.
- **Captured Artifact**: `r6_second_road_validation_context.png`.
- **Result**: `PASSED`.

### TEST 5: Test Non-Hyderabad City & Emergency Snapping
- **Action**: Loaded Bengaluru/Pune and opened Emergency Routing with incident coordinates (`17.4401°N, 78.3489°E`).
- **Verification**:
  - SnappedOrigin feedback card rendered all 6 mandated fields (`SELECTED ORIGIN`, `LATITUDE`, `LONGITUDE`, `MATCHED ROAD`, `SNAP DISTANCE`, `DATA STATUS`).
  - Zero hardcoded fallback to Hyderabad.
- **Captured Artifact**: `r6_emergency_location_workflow.png`, `r6_final_ui_layout.png`.
- **Result**: `PASSED`.

---

## 2. Screenshot Artifact Registry

| Filename | Resolution | File Size | Description |
| :--- | :--- | :--- | :--- |
| `r6_clean_global_navbar.png` | 1920x1080 | 1,125,516 B | Clean top navbar without global Scientific Validation button |
| `r6_no_validation_before_road_selection.png` | 1920x1080 | 1,127,020 B | Clean map canvas prior to road corridor selection |
| `r6_selected_road_modal.png` | 1920x1080 | 1,126,096 B | RoadModal open for selected road displaying all 10 tabs |
| `r6_road_scientific_validation.png` | 1920x1080 | 1,126,279 B | Scientific Validation tab open with exact road credentials and telemetry |
| `r6_second_road_validation_context.png` | 1920x1080 | 1,126,242 B | Second road selected, proving dynamic road context propagation |
| `r6_emergency_location_workflow.png` | 1920x1080 | 1,127,144 B | Emergency Routing panel displaying SnappedOrigin card |
| `r6_final_ui_layout.png` | 1920x1080 | 1,126,920 B | Final uncrowded UI layout with optimal visual hierarchy |
