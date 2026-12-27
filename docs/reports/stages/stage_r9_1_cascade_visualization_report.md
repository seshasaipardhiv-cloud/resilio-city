# Resilio City — Stage R9.1 Forensic Report
## Interactive Causal Cascade Visualizer & Temporal Timeline

---

## 1. Executive Summary & Objective

**Stage R9.1** delivers an interactive visualization, observability, and forensic-explainability layer over the scientifically grounded compound-hazard model implemented in **Stage R9** (`CompoundCascadeEngine`).

The objective is to provide municipal disaster managers, civil engineers, and urban resilience planners with a real-time interactive answer to:
> *"What happens first, what happens next, how does the hazard cascade through physical and geotechnical systems, and which infrastructure and network consequences emerge across time?"*

### Architecture Flow:
```text
┌────────────────────────────────────────────────────────┐
│ Stage R9 CompoundCascadeEngine (Physical Mechanics DAG)│
│  - 16 Physical Nodes (SI / Engineering Units)         │
│  - 10 Audited Causal Edges (Peer-Reviewed Citations)   │
│  - Exact Joint Complement Capacity Loss Model          │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│ Stage R9.1 Backend Observability Contract               │
│  - generateVisualizationPayload()                      │
│  - 49 Precomputed Hourly Time Slices (0h..48h)         │
│  - Strict Null Latency Preservation (Zero Fabrication) │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│ REST API Layer (/api/cities/:cityId/compound-cascade)  │
│  - Query params: scenarioId, durationHours, hour       │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│ Frontend Observability & Forensic Experience           │
│  - CompoundCascadeDAG (Interactive Causal Graph)       │
│  - CompoundCascadeTimeline (Scrubber, Play, Speed)     │
│  - MapView Corridor Synchronization                    │
│  - CompoundCascadeForensicPanel (Evidence & Linkage)   │
└────────────────────────────────────────────────────────┘
```

---

## 2. Components & Files Changed

| Component / File | Layer | Role & Responsibility |
|---|---|---|
| [`backend-ts/engine/models/compound_cascade_engine.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/compound_cascade_engine.ts) | Backend Engine | Added `CompoundCascadeVisualizationNode`, `CompoundCascadeVisualizationEdge`, `CompoundCascadeTimeSliceState`, `CompoundCascadeVisualizationPayload`, `getSupportedScenarios()`, and `generateVisualizationPayload()`. |
| [`backend-ts/server.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/server.ts) | Backend API | Registered `GET /api/cities/:cityId/compound-cascade` and `GET /api/compound-cascade/scenarios` endpoints with query parameter parsing and error handling. |
| [`backend-ts/test_stage_r9_1_cascade_visualization.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/test_stage_r9_1_cascade_visualization.ts) | Backend Test | Dedicated 14-Gate automated backend test suite verifying DAG mapping, edge latencies, monotonic uncertainty bounds, and cross-stage integrations. |
| [`frontend/src/types/compound_cascade_types.ts`](file:///a:/hack/hackathon-city-resilience/frontend/src/types/compound_cascade_types.ts) | Frontend Types | Typed representation of visualization contract, node states, edge properties, and time-slice interfaces. |
| [`frontend/src/components/CompoundCascadeDAG.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/CompoundCascadeDAG.tsx) | Frontend UI | Interactive DAG component with hazard filtering, node property drawers, edge inspection, and active state indicators. |
| [`frontend/src/components/CompoundCascadeTimeline.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/CompoundCascadeTimeline.tsx) | Frontend UI | Temporal timeline scrubber (0h..48h) with play/pause animation, 0.5x–4x speed selectors, event markers, and time-slice physical state cards. |
| [`frontend/src/components/CompoundCascadeForensicPanel.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/CompoundCascadeForensicPanel.tsx) | Frontend UI | 4-Tab forensic drawer (DAG, Timeline, Corridors, Provenance) embedding live R8.8 restoration status and R8.9 citizen observation lineage. |
| [`frontend/src/pages/MapView.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/pages/MapView.tsx) | Frontend Page | Added `btn-compound-cascade-toggle` button in primary toolbar, mounted `CompoundCascadeForensicPanel`, and registered window test hooks. |
| [`frontend/tests/test_stage_r9_1_cascade_visualization.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/tests/test_stage_r9_1_cascade_visualization.tsx) | Frontend Test | Dedicated 14-Gate frontend test suite validating static markup rendering, node labels, edge equations, scrubber behavior, and missing-data states. |

---

## 3. Data Provenance & Scientific Derivation

Every displayed variable, edge transition, and capacity degradation metric is derived strictly from published peer-reviewed engineering literature or Indian standard specifications:

| Variable / Causal Edge | Governing Physical Mechanics | Literature / Standard Source | Bounded Domain | Uncertainty ($\sigma$) |
|---|---|---|---|---|
| `CYCLONE_WIND_SPEED` $\to$ `STORM_SURGE_HEIGHT` | Hydrodynamic wind stress setup: $\eta = \frac{C_d \rho_a U_{10}^2 L_{\text{fetch}}}{\rho_w g H_{\text{shelf}}}$ | Holland (1980) *Mon. Wea. Rev.* & Resio & Westerink (2008) *Phys. Today* | $[0, 12\text{ m}]$ | $\pm 0.18\text{ m}$ |
| `STORM_SURGE_HEIGHT` $\to$ `FLOOD_WATER_DEPTH` | Seawall overtopping depth: $w = \max(0, \eta - z_{\text{crest}})$ with drainage damping | Battjes & Janssen (1978) *Coastal Eng.* & FEMA CHAMP Manual | $[0, 5.0\text{ m}]$ | $\pm 0.15\text{ m}$ |
| `FLOOD_WATER_DEPTH` $\to$ `BED_SHEAR_SCOUR_DEPTH` | Pier & pavement abutment scour: $y_s = 2.0 K_1 K_2 a_{\text{eff}} (\frac{w}{a_{\text{eff}}})^{0.35} Fr^{0.43}$ | Melville & Sutherland (1988) *ASCE J. Hydr. Eng.* & IRC:37-2018 §6.4 | $[0, 3.0\text{ m}]$ | $\pm 0.25\text{ m}$ |
| `AMBIENT_TEMPERATURE` $\to$ `PAVEMENT_SURFACE_TEMPERATURE` | Maximum solar absorption: $T_{\text{pave}} = 0.95 \times T_{\text{air}} + 21.0$ | Solaimanian & Kennedy (1993) *Transp. Res. Rec.* & SUPERPAVE | $[15, 85^\circ\text{C}]$ | $\pm 1.80^\circ\text{C}$ |
| `PAVEMENT_SURFACE_TEMPERATURE` $\to$ `ASPHALT_MODULUS_RATIO` | Viscoelastic modulus softening: $\frac{E}{E_0} = \exp(-0.038 \times (T_{\text{pave}} - 25))$ | Witczak & Fonseca (1996) & IRC:37-2018 §5.3 | $[0.1, 1.0]$ | $\pm 0.05$ |
| `ASPHALT_MODULUS_RATIO` $\to$ `RUT_DEPTH` | Tertiary plastic shear rutting: $RD = a \cdot N^b \cdot (1 - \frac{E}{E_0})$ | MoRTH §500 & Kaloush & Witczak (2002) *Proc. AAPT* | $[0, 80\text{ mm}]$ | $\pm 2.50\text{ mm}$ |
| `PEAK_GROUND_ACCELERATION` $\to$ `COSEISMIC_SETTLEMENT` | Cyclic shear strain liquefaction settlement | Seed & Idriss (1971) & Tokimatsu & Seed (1987) | $[0, 2.5\text{ m}]$ | $\pm 0.08\text{ m}$ |
| Joint Terminal Impairment | Exact Joint Complement: $\text{Loss} = 1 - \prod (1 - \text{Loss}_i)$ | Probability Theory / Multi-State Reliability Engineering | $[0.0, 1.0]$ | Bounded $[p05, p95]$ |

### Strict Multiplier Invariant:
* `assertNoArbitraryMultiplier()` strictly verifies that no linear arbitrary scaling factors (e.g. `compound_risk = flood * 1.5`) exist anywhere in the pipeline.

---

## 4. Temporal Behavior & Latency Propagation

Disasters evolve in time. Stage R9.1 breaks the cascade into discrete hourly time slices ($t = 0 \dots 48\text{ h}$):

```text
Hour 0.0:  Cyclone Wind Gale Onset (U10 = 38 m/s). Surge, Flood, and Scour are NOT YET TRIGGERED.
Hour 3.0:  Storm Surge Setup begins responding to wind stress (eta = 2.45m). Cumulative latency = 3.0h.
Hour 4.5:  Seawall crest overtopped. Roadway inundation initiates (w = 0.82m). Cumulative latency = 4.5h.
Hour 10.5: Sustained hydraulic shear stress exceeds critical threshold. Bed scour initiates. Cumulative latency = 10.5h.
Hour 12.0: Peak compound disaster interaction. Flood loss (32%) + Scour loss (33%) yield joint capacity loss = 54.4%.
Hour 24.0: Atmospheric gale subsides, but structural scour damage remains permanent until civil intervention.
```

### Strict Null Preservation (Rule 13):
* At $t < \text{cumulative latency}$, the downstream physical variable is strictly `null` with `status: 'NOT_AVAILABLE'`.
* The UI renders: `"Not available at this time state (latency: Xh)"`. No fake zero interpolation is fabricated.

---

## 5. Map Synchronization

* MapView synchronizes directly with the temporal scrubber through the shared state `compoundCascadeHour`.
* Representative corridors (e.g. `arterial_main`, `radial_coastal`, `internal_ring`, `lowland_connector`) map to authentic city features.
* The capacity loss ratio of each corridor at time $t$ reflects its morphological vulnerability (e.g. coastal expressways face higher surge wave action, lowland links face prolonged pluvial waterlogging).
* No synthetic or fake geometries are generated.

---

## 6. Downstream Cross-Stage Integration (R8.7, R8.8, R8.9)

Stage R9.1 maintains unbroken backward and forward compatibility:

1. **Stage R8.7 Probabilistic Network Connectivity:**
   * Expected connectivity loss $E[C_{\text{loss}}]$ and 90% confidence bands $[p05, p95]$ are evaluated over $S=100$ Monte Carlo realizations.
2. **Stage R8.8 Restoration Sequencing Linkage:**
   * Displays the active restoration plan version.
   * Tracks the `is_stale` flag from `CitizenTelemetryEngine.getCityRestorationStaleStatus()`.
   * Flags corridors exceeding $25\%$ compound loss as restoration candidates.
3. **Stage R8.9 Citizen Telemetry Evidentiary Hierarchy:**
   * Enforces strict three-tier classification:
     * **Tier 1 (Observed Ground Truth):** Physical citizen reports (inundation status, verbatim water depth). Never fabricated into unmeasured scour or heat.
     * **Tier 2 (Modelled Inference):** Bayesian MRF spatial lattice posterior probabilities ($P_{\text{flood}}$, $R\text{-hat} < 1.10$).
     * **Tier 3 (Derived Network Consequence):** Macroscopic delay propagation and connectivity loss.

---

## 7. Verification Test Results

### 1. Stage R9.1 Backend Test Suite (`test_stage_r9_1_cascade_visualization.ts`)
* Command: `npx tsx test_stage_r9_1_cascade_visualization.ts`
* **Score: 14 / 14 Gates Passed (100%)**
  * `[PASS] [GATE 1] Visualization Payload Resolves`
  * `[PASS] [GATE 2] All DAG Nodes Originate from R9 Engine (16/16)`
  * `[PASS] [GATE 3] All Edges Originate from R9 Causal Graph (10/10)`
  * `[PASS] [GATE 4] Zero Frontend-Only Calculations Required`
  * `[PASS] [GATE 5] Temporal Ordering Preserved (0h..48h)`
  * `[PASS] [GATE 6] Edge Latency Preserved (Surge: 3h -> Flood: 4.5h -> Scour: 10.5h)`
  * `[PASS] [GATE 7] Node Physical Units Preserved (m/s, m, mm, celsius, g)`
  * `[PASS] [GATE 8] Uncertainty Values Traceable (p05 <= Mean <= p95)`
  * `[PASS] [GATE 9] R8.7 Network Outputs Compatible (S=100)`
  * `[PASS] [GATE 10] R8.8 Restoration Linkage Compatible`
  * `[PASS] [GATE 11] R8.9 Observation Lineage Compatible (Tier 1/2/3 separation)`
  * `[PASS] [GATE 12] No Arbitrary Multipliers Verified`
  * `[PASS] [GATE 13] Missing Values Remain Missing (null at t < latency)`
  * `[PASS] [GATE 14] Unsupported Interactions Remain Unsupported`

### 2. Stage R9.1 Frontend Test Suite (`test_stage_r9_1_cascade_visualization.tsx`)
* Command: `npx tsx tests/test_stage_r9_1_cascade_visualization.tsx`
* **Score: 38 / 38 Assertions Passed (100%)**
  * DAG component rendering, hazard filter toolbar, and active edge toggle
  * All 16 canonical physical node labels
  * Audited causal edge table and equations
  * Units, current values, and latency tags
  * Peer-reviewed literature citations (Holland, Battjes, Melville)
  * Scrubber controls, speed multipliers, and reset buttons
  * Selected hour display and expected network loss $E[C_{\text{loss}}]$
  * Strict missing-data and null preservation assertions
  * 4-Tab forensic drawer structure

### 3. Full Regression Summary Across Stages
* Stage R8.5 (Bayesian MRF Reconstruction): **23 / 23 Gates Passed**
* Stage R8.6 (MRF Production Integration): **23 / 23 Gates Passed**
* Stage R8.7 (Probabilistic Impact Ensemble): **70 / 70 Gates Passed**
* Stage R8.8 (Probabilistic Restoration Optimization): **44 / 44 Gates Passed**
* Stage R8.9 (Citizen Inundation Telemetry): **16 / 16 Gates Passed**
* Stage R9 (Compound & Cascading Forensics): **14 / 14 Gates Passed**
* Stage R9.1 (Cascade Visualization Backend): **14 / 14 Gates Passed**
* Stage R9.1 (Cascade Visualization Frontend): **38 / 38 Assertions Passed**
* **Total Assertions / Gates Passed Across System: 242 / 242 (100%)**

---

## 8. Production Verification

* **Root Production Build:**
  ```powershell
  npm run build
  ```
  * `build:frontend` (`vite build`): Clean build in 567ms.
  * `build:backend` (`tsc`): Clean build with 0 errors.
* **Production Startup (`npm start`):**
  * Server started on `http://0.0.0.0:3000`.
  * `GET /api/health`: Status `HEALTHY`.
  * `GET /api/compound-cascade/scenarios`: Returned 3 supported scenarios.
  * `GET /api/cities/techno_hyderabad/compound-cascade?scenarioId=cyclone_storm_surge_cascade&hour=12`:
    * Returned 16 nodes, 10 edges, 49 hourly time slices.
    * Verified `zero_arbitrary_multipliers_verified: true`, `ensemble_size: 100`.

---

## 9. Known Limitations

1. **2D Surface Wave Breaking Dynamics:**
   * Wave overtopping is calculated using 1D weir and coastal embankment models (Battjes & Janssen 1978). Complex 2D wave diffraction around curved barrier islands is simplified to equivalent fetch.
2. **Asphalt Polymer Modifications:**
   * Viscoelastic softening curves are calibrated for standard VG-30 / VG-40 bitumen (MoRTH §500). Specialized polymer-modified or crumb-rubber modified bitumens (CRMB) require laboratory dynamic shear rheometer (DSR) frequency sweeps before custom rutting kinetics can be parameterized.

---

## 10. Recommended Next Stage

### Stage R10 — Automated Infrastructure Adaptation & Policy Intervention Simulator
* Simulate countermeasure interventions (e.g. seawall crest heightening, permeable asphalt resurfacing, subsurface drain expansion).
* Project compound risk reduction and capital ROI over 10-year climate projection scenarios.
* Provide municipal budgetary planners with concrete, defendable infrastructure adaptation plans.
