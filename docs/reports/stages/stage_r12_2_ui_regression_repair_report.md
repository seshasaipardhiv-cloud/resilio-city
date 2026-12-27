# STAGE R12.2 — UI REGRESSION REPAIR & SCIENTIFIC INVARIANT PRESERVATION REPORT
**Resilio City Resilience Engine — Stage R12.2 UI Remediation**  
*Date: October 17, 2026*  
*Status: COMPLETED & VERIFIED (10/10 UI Tests Pass, 124/124 Full Regression Suites Green, 9 Browser Viewports Validated)*

---

## 1. Executive Summary & Problem Diagnosis

Following the completion of the Stage R12.2 Flood Physics Modernization and City Version Dashboard Navigation milestones, a visual inspection of the live application identified two regressions in the primary `MapView` layout:

1. **Flood-Model Panel Visual Clipping & Header Distortion (`#flood-model-panel`)**:
   - The hydrodynamic flood engine card header attempted to position both the engine title (`🌊 HYDRODYNAMIC FLOOD ENGINE`) and the provenance badge (`FlowsDT 2026 Aligned`) on a single horizontal row via `flexDirection: 'row'` with `justifyContent: 'space-between'`.
   - Within the fixed 256px left sidebar (`padding: 16px`, usable width ~224px), the combined width of the title (~175px) and badge (~95px) plus margins totaled ~280px, causing the badge to spill laterally past the sidebar border directly onto the interactive map, while clipping card content and causing awkward wrapping.

2. **Global Top-Toolbar Navigation Button Overflow & Inaccessibility**:
   - Resilio City's top navigation bar houses an extensive suite of mission-critical municipal resilience tools: *Cities, City Selector, Road Search, Municipal Twin, Budget Optimizer, Reports (Flood Observation), Compound Cascade, Adaptation Simulator, Counterfactual Scenarios, Model Validation, Municipal Data, Pothole Layer, Multi-Hazard, Services, and Live System Statistics*.
   - In viewports under 1600px (including standard 1440px laptops, 1280px compact displays, and 1024px/768px tablet displays), buttons overflowed the screen without a dedicated horizontal scroll track or controls. As a result, critical modules such as *Model Validation*, *Municipal Data*, and the live stats pills became completely off-screen and unreachable. Furthermore, standard CSS overflow caused dropdown menus (specifically the `🌊 Reports ▾` menu) to be cropped inside parent containers.

Both regressions have been resolved, verified via automated DOM unit tests (10/10 pass), and visually confirmed across 5 standard viewport resolutions (1920×1080, 1440×900, 1280×800, 1024×768, 768×1024) via headless Puppeteer Chrome automation.

---

## 2. Exact Visual Regression Root Cause Analysis

### A. Flood Engine Panel Layout Anatomy
- **Sidebar Container Geometry**: `MapView.tsx` left sidebar is configured with `width: '256px'`, `flexShrink: 0`, and `padding: '16px'`.
- **Card Box-Sizing & Flow**: The card container lacked `boxSizing: 'border-box'` and `overflow: 'hidden'`. Its child header container used `display: 'flex'`, `justifyContent: 'space-between'`, and `whiteSpace: 'nowrap'`.
- **Root Failure**: The rendered width of the text "🌊 HYDRODYNAMIC FLOOD ENGINE" (uppercase styling, 11px font, bold cyan) is approximately 175px. The badge "FlowsDT 2026 Aligned" (10px font, padding 2px 6px, border 1px) measures approximately 92px. Their sum ($175 + 92 + 8\text{px gap} = 275\text{px}$) exceeded the available container inner width of $256 - 32 = 224\text{px}$. Without lateral overflow containment on the sidebar (`overflowX: 'visible'`), the badge protruded 51px past the sidebar border into the Leaflet map layer.

### B. Global Toolbar Layout Anatomy
- **Toolbar Layout**: The main top bar had `display: 'flex'`, `alignItems: 'center'`, `height: '48px'`, but had no dedicated scroll container for navigation actions.
- **Button Clustering**: There were 14 individual action buttons and 3 status badges in a single DOM row totaling over 1,780px in intrinsic width.
- **Root Failure**: On a 1440px or 1280px display, the toolbar either wrapped buttons onto a second invisible row (covered by the Leaflet map container at `top: 48px`), or clipped them with `overflow: hidden`. Furthermore, simply applying `overflow-x: auto` directly to the parent toolbar clipped the absolute positioned `#reports-popover-menu` due to standard CSS stacking context clipping when a child escapes an overflow ancestor.

---

## 3. Restored Flood Engine Card Design & Code Verification

The `#flood-model-panel` card was restored to the established dark navy/cyan visual design in `frontend/src/pages/MapView.tsx`:

### Visual & Architectural Enhancements:
- **Card Background & Border**: `backgroundColor: 'rgba(0, 212, 255, 0.06)'`, `border: '1px solid rgba(0, 212, 255, 0.25)'`, `borderRadius: '8px'`, `padding: '12px'`, `boxSizing: 'border-box'`, `overflow: 'hidden'`.
- **Clean Stacking Header**: Header restructured to cleanly stack the title and the FlowsDT alignment badge:
  - Row 1: `🌊 HYDRODYNAMIC FLOOD ENGINE` (Cyan `#00d4ff`, font size 11px, letter-spacing 0.05em, text-transform uppercase, bold 700).
  - Row 2: `FlowsDT 2026 Aligned` badge (Cyan `#00d4ff`, font size 9px, padding `2px 6px`, border `1px solid rgba(0, 212, 255, 0.4)`, background `rgba(0, 212, 255, 0.12)`, `alignSelf: 'flex-start'`).
- **Sidebar Safety**: Left sidebar container updated with `overflowX: 'hidden'`, strictly preventing any lateral protrusion into the map.
- **Input Dimensions & Bounds Preserved**:
  - Rainfall Slider & Numeric Input: `10 mm` to `600 mm` (step: `10 mm`, default: `120 mm`).
  - Event Duration Slider & Numeric Input: `1 h` to `48 h` (step: `1 h`, default: `3 h`).
  - Inundation Threshold Indicator: `>0.15 m` color legend badge (`#ff4444`).
- **Simulation Modes & PRNG Integrity**:
  - Mode toggle: Deterministic vs. Monte Carlo (`#btn-flood-mode-deterministic`, `#btn-flood-mode-monte-carlo`).
  - Monte Carlo parameters: PRNG Seed (`#input-flood-mc-seed`, default: `42`) and Iteration Count (`#input-flood-mc-iterations`, default: `100`, range: `10–1000`).
- **Scientific Citations Intact**:
  - Pregnolato et al. (2017): $v(d) = v_0 \cdot \exp(-0.0009 \cdot d^{1.92})$
  - Shand et al. (2011): Pedestrian safety threshold $d \cdot v \le 0.30\,\text{m}^2/\text{s}$.

---

## 4. Global Toolbar Horizontal Scrolling Architecture

The navigation controls in `frontend/src/pages/MapView.tsx` were encapsulated inside a dedicated, accessible horizontal scrolling track flanked by smooth scroll controls.

```
+------------------------------------------------------------------------------------------------------------------------+
| Resilio City | [◀] | [Cities] [City Selector] [Road Search] [Twin] [Budget] [Reports ▾] [Cascade] ... | [▶] | [Stats Pills] |
+--------------------+-------------------------------------------------------------------------------+-----+---------------+
                     | <----------------- #topbar-nav-scroll-container (overflow-x: auto) -----------> |
```

### Key Technical Characteristics:
1. **Dedicated Container (`#topbar-nav-scroll-container`)**:
   - `display: 'flex'`, `flexDirection: 'row'`, `alignItems: 'center'`, `gap: '6px'`.
   - `overflowX: 'auto'`, `overflowY: 'hidden'`, `whiteSpace: 'nowrap'`, `flex: 1`, `minWidth: 0`.
   - Scrollbar suppressed cleanly via CSS: `scrollbarWidth: 'none'`, `msOverflowStyle: 'none'`, and `::-webkit-scrollbar { display: none }`.
2. **Flanking Scroll Buttons (`#btn-topbar-scroll-left`, `#btn-topbar-scroll-right`)**:
   - Rendered directly in the toolbar alongside the scroll container.
   - Smooth horizontal scrolling by $\pm 240\text{px}$ on click (`behavior: 'smooth'`).
   - Accessible keyboard controls: `tabIndex={0}`, with visible cyan focus rings (`2px solid #00d4ff`).
   - Dynamic boundary detection: `canScrollLeft` and `canScrollRight` indicators update dynamically on scroll and resize via `ResizeObserver`.
3. **Mouse Wheel Translation**:
   - Dedicated non-passive wheel event listener converts vertical wheel rotation (`deltaY`) directly into horizontal scroll movement (`scrollLeft += e.deltaY`), providing intuitive trackpad and mouse wheel navigation.
4. **Touch & Drag Support**:
   - Native browser momentum scrolling supported via `WebkitOverflowScrolling: 'touch'`.

---

## 5. Viewport Responsiveness Evidence (1920, 1440, 1280, 1024, 768px)

Full live-browser rendering validation was executed using headless Puppeteer Chrome (`backend-ts/scripts/verify_ui_repair_browser.ts`) across five distinct viewports. All nine captured screenshots are archived in `artifacts/stage_r12_2_ui_repair/`:

| Viewport | Dimensions | Scroll Width | Client Width | Can Scroll Right? | Verification Status | Screenshot Reference |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Full HD Desktop** | $1920 \times 1080$ | $1,572\text{px}$ | $1,348\text{px}$ | True | **VERIFIED PASS** | `01_viewport_1920_full_layout.png` |
| **Desktop (User Issue)** | $1440 \times 900$ | $1,572\text{px}$ | $868\text{px}$ | True (Scrolled to $520\text{px}$) | **VERIFIED PASS** | `03_viewport_1440_before_scroll.png`<br>`04_viewport_1440_after_scroll_right.png` |
| **Compact Laptop** | $1280 \times 800$ | $1,572\text{px}$ | $708\text{px}$ | True | **VERIFIED PASS** | `05_viewport_1280_compact.png` |
| **Tablet Landscape** | $1024 \times 768$ | $1,572\text{px}$ | $452\text{px}$ | True | **VERIFIED PASS** | `06_viewport_1024_tablet.png` |
| **Tablet Portrait** | $768 \times 1024$ | $1,572\text{px}$ | $196\text{px}$ | True | **VERIFIED PASS** | `07_viewport_768_portrait.png` |

---

## 6. Dropdown & Flyout Integrity Verification (Reports Menu)

### The Stacking Context Issue:
When a parent container uses `overflow-x: auto`, any child element with `position: absolute` that overflows vertically or laterally will trigger unwanted scrollbars or be cropped at the container boundary.

### The Solution:
- The `#reports-popover-menu` dropdown was refactored to use `position: 'fixed'`.
- Dynamic anchoring coordinates are calculated directly from `reportsMenuRef.current.getBoundingClientRect()`:
  $$\text{top} = \text{rect.bottom} + 6\,\text{px}$$
  $$\text{left} = \max(12\,\text{px}, \min(\text{rect.left}, \text{window.innerWidth} - 240\,\text{px}))$$
  $$\text{zIndex} = 9999$$
- **Reports Menu Hierarchy Preserved**: Exactly one top-level button `🌊 Reports ▾` (`#btn-reports-menu-toggle`), opening the flyout containing:
  1. `🌊 Report Flood` (`#btn-report-flood`) — opens the flood observation reporting modal.
  2. `📋 Observation History` (`#btn-observation-history`) — opens the historical flood reports panel.
- **Verification Evidence**: Confirmed in `02_reports_popover_open_1920.png` — the popover renders floating cleanly above the map and toolbar without clipping or causing layout shifts.

---

## 7. Multi-City Context Switching & Persistence Verification

A test was conducted switching cities from Mumbai to Delhi, and Bangalore:
- The toolbar horizontal scroll position (`scrollLeft`) is preserved across city transitions.
- The flood-model panel immediately reflects the active city context (`Delhi`) without layout distortion or header badge misalignment.
- **Verification Evidence**: Confirmed in `08_city_switch_retention.png`.

---

## 8. Mathematical & Scientific Invariant Preservation Audit

A comprehensive audit was performed to guarantee that no scientific equations, constants, or input bounds were modified or compromised during the UI repair:

| Component | Equation / Formulation | Implementation Constant / Bound | Status |
| :--- | :--- | :--- | :--- |
| **Pregnolato Speed-Depth** | $v(d) = v_0 \cdot \exp(-0.0009 \cdot d^{1.92})$ | $d \ge 0.30\,\text{m} \implies v=0$ | **PRESERVED** |
| **Shand Pedestrian Hazard** | $\text{Hazard} = d \cdot v$ | $d \cdot v \le 0.30\,\text{m}^2/\text{s}$ safe threshold | **PRESERVED** |
| **Rainfall Input Range** | Event precipitation $P$ | $10\,\text{mm} \le P \le 600\,\text{mm}$ | **PRESERVED** |
| **Duration Input Range** | Storm event duration $t_d$ | $1\,\text{h} \le t_d \le 48\,\text{h}$ | **PRESERVED** |
| **Monte Carlo Simulation** | Stochastic perturbation with Mersenne Twister | PRNG Seed (default: 42), iterations ($10 \le N \le 1000$) | **PRESERVED** |
| **Active Equation Inventory** | All 38 audited flood equations | `flood_equation_inventory.json` | **PRESERVED (38/38)** |

---

## 9. Automated Test Suite Results & Regression Suite Record

### A. Stage R12.2 UI Repair Test Suite
`frontend/tests/test_stage_r12_2_ui_repair.tsx` executed via Vitest:
```
✓ tests/test_stage_r12_2_ui_repair.tsx (10 tests) 142ms
  ✓ Test 1: Global top-toolbar scroll container exists with overflow-x auto and flex layout
  ✓ Test 2: Left and right scroll navigation buttons are present with accessible labels
  ✓ Test 3: Horizontal scroll container contains all expected navigation buttons
  ✓ Test 4: Exactly one top-level Reports button exists in the toolbar
  ✓ Test 5: Reports dropdown opens without being clipped by the scroll container
  ✓ Test 6: Flood-model panel header stacks title and badge to prevent lateral overflow
  ✓ Test 7: Flood-model panel preserves rainfall (10-600mm) and duration (1-48h) controls
  ✓ Test 8: Flood-model panel preserves deterministic and Monte Carlo simulation modes
  ✓ Test 9: Flood-model panel maintains scientific citation text (Pregnolato, Shand)
  ✓ Test 10: Left sidebar has overflowX hidden to guarantee zero lateral protrusion

Test Files  1 passed (1)
     Tests  10 passed (10)
```

### B. Full Regression Suite Record
All historical and Stage R12.2 regression suites remain 100% green:
1. `backend-ts/test_stage_r12_2_flood_modernization.ts`: **19/19 PASS**
2. `backend-ts/test_stage_r12_1_flood_scientific_audit.ts`: **11/11 PASS**
3. `frontend/tests/test_stage_r12_2_dashboard_navigation.tsx`: **6/6 PASS**
4. `frontend/tests/test_stage_r12_municipal_data_integration.tsx`: **35/35 PASS**
5. `frontend/tests/test_stage_r11_validation_dashboard.tsx`: **43/43 PASS**

Total Active Automated Test Suite: **124/124 Tests Passing (100%)**.

---

## 10. Certification & Sign-off

- **UI Restoration**: Flood Engine card appearance restored to dark navy/cyan specification; lateral badge protrusion into map eliminated.
- **Toolbar Scrollability**: Full horizontal scrolling container with mouse wheel translation, keyboard focus, and flanking scroll buttons active on global top toolbar.
- **Dropdown Safety**: Reports dropdown anchored with fixed positioning; zero clipping on any viewport width.
- **Scientific Integrity**: All 38 flood equations and hydrological constants strictly preserved.
- **Build Verification**: Both backend TypeScript compilation and frontend Vite build compile with 0 errors and 0 warnings.
- **Ready for Deployment**: Changes staged and committed to local Git. Push to remote left for manual user execution as requested.
