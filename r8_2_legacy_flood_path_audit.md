# STAGE R8.2 — LEGACY FLOOD PATH & MECHANISM AUDIT

**Resilio City Urban Infrastructure Resilience Simulation Platform**  
**Audit Stage:** Stage R8.2 Forensic Audit  
**Scope:** Complete Codebase Review of All Mathematical & Hydrodynamic Formulations  
**Auditor:** Automated Forensic Engineering Agent (DeepMind / Antigravity)

---

## 1. Classification Methodology

To prevent legacy heuristics or early prototype formulas from quietly dictating real production outputs, every equation, index, and empirical relationship in the repository is audited and classified into one of six mutually exclusive categories:

1. **`PRIMARY_PRODUCTION`**: The active, authoritative mathematical formula executed by default in the production pipeline.
2. **`SECONDARY`**: A peer-reviewed physical check or constraint integrated as a subcomponent of the primary framework (e.g., hydrodynamic vehicle stability limits).
3. **`LEGACY_AUXILIARY`**: Retained for backward-compatibility metadata or multi-hazard context, but does not control closure or effective velocity.
4. **`FALLBACK`**: A parameter estimation mechanism executed strictly when primary authoritative raster/vector inputs are unavailable.
5. **`TEST_ONLY`**: Formulas or mocks instantiated exclusively within test harnesses to validate edge cases.
6. **`DEAD_CODE`**: Unreachable code blocks, unreferenced legacy functions, or obsolete prototypes verified absent from production execution paths.

---

## 2. Comprehensive Mechanism Audit Table

| Mechanism / Formulation | Academic / Engineering Source | File Location | Classification | Trigger Conditions & Execution Role |
| :--- | :--- | :--- | :--- | :--- |
| **Multi-Factor Speed Degradation (Eq 1-4)** | Liu et al. (2026) IJDRR 134, 106024 | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts:90-140` | `PRIMARY_PRODUCTION` | Executed on every road corridor. Computes combined operating speed $v_{eff} = \min(v_{vis}, v_{flood}, v_{sig})$. |
| **Dynamic Link Capacity via Triangular FD (Eq 5)** | Liu et al. (2026) IJDRR 134, 106024 | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts:145-165` | `PRIMARY_PRODUCTION` | Executed on every road corridor. Adjusts sending flow and throughput based on operating speed and density. |
| **Link Transmission Model (LTM / DTA) (Eq 6-11)** | Liu et al. (2026) IJDRR 134, 106024 | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts:170-260` | `PRIMARY_PRODUCTION` | Executed in Phase D across 5 temporal timesteps ($t_0 \to t_4$) for network delay and queue spillover. |
| **Network Resilience Index $R_\theta$ (Eq 14-17)** | Liu et al. (2026) IJDRR 134, 106024 | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts:270-340` | `PRIMARY_PRODUCTION` | Executed in Phase D. Integrates travel time delay ratio to compute macro resilience index $R_\theta \in (0, 1]$. |
| **Global Network Efficiency $E(G)$ & Connectivity Loss** | Wu et al. (2026) RESS 274, 112459 | `backend-ts/engine/models/wu_2026_connectivity_engine.ts:50-120` | `PRIMARY_PRODUCTION` | Executed in Phase D. Assesses harmonic mean shortest path efficiency and post-flood loss percentage. |
| **Marginal Restoration Sequencing $\Delta E_r$** | Wu et al. (2026) RESS 274, 112459 | `backend-ts/engine/models/wu_2026_connectivity_engine.ts:125-180` | `PRIMARY_PRODUCTION` | Executed in Phase D. Evaluates $\Delta E_r = E(G_{flood} \cup \{r\}) - E(G_{flood})$ to rank recovery interventions. |
| **Spatial Flood Depth Provider** | BMC Waterlogging Register 2024-2025 / FlowsDT-2026 | `backend-ts/engine/models/flood_depth_provider.ts:80-280` | `PRIMARY_PRODUCTION` | Samples ground truth spatial depths. Validated dataset for Mumbai; calibrated proxy for Hyderabad, Bengaluru, Madurai, Pune. |
| **DSM/DTM Relative Elevation Adjustment** | Liu et al. (2026) Section 2.1 | `backend-ts/engine/models/flood_depth_provider.ts:245-265` & `universal_flood_model.ts:875-885` | `PRIMARY_PRODUCTION` | Adjusts water depth for bridges, flyovers, and embankments: $h_{eff} = \max(0, h_{sample} - \Delta h_{deck})$. |
| **Hydrodynamic Flow Stability ($d \cdot v$)** | Shand et al. (2011) ARR Project 10 | `backend-ts/engine/models/universal_flood_model.ts:520-530` | `SECONDARY` | Checks vehicle buoyancy and loss of traction under high overland sheet flow velocities ($d \cdot v \ge 0.45\text{ m}^2/\text{s}$). |
| **Bridge Elevation Clearance Protection** | Urban Highway Design Criteria (IRC:5-2015) | `backend-ts/engine/models/universal_flood_model.ts:530-535` | `SECONDARY` | Protects elevated bridge decks from surface street closures unless extreme river overtopping ($d > 1.0\text{ m}$) occurs. |
| **Tunnel / Underpass Inundation Trapping** | Empirical Transportation Vulnerability | `backend-ts/engine/models/universal_flood_model.ts:537-543` | `SECONDARY` | Forces 100% closure if water depth in an underpass/tunnel exceeds 15 cm. |
| **Pregnolato Speed Reduction Curve** | Pregnolato et al. (2017) NHESS 17, 1277 | `backend-ts/engine/models/universal_flood_model.ts:498` | `SECONDARY` | Subsumed directly as the $v_{flood}$ subcomponent inside Liu (2026) Eq 2; no longer operates in isolation. |
| **Net Pluvial Runoff Mass Balance ($S_{dep}, f_{inf}$)** | Chow et al. (1988) Applied Hydrology | `backend-ts/engine/models/universal_flood_model.ts:325-337` | `FALLBACK` | Triggers ONLY when city is using `MODELLED_PROXY` and no authoritative 2D hydrodynamic raster polygon intersects the corridor. |
| **Topographic Wetness Index (TWI = $\ln(a / \tan\beta)$)** | Beven & Kirkby (1979) Hydrol. Sci. Bull. | `backend-ts/engine/models/universal_flood_model.ts:298-302` | `LEGACY_AUXILIARY` | Retained as an auxiliary topographic attribute in `hazard_specific_metrics.twi`. Does NOT control link closure or speed. |
| **Elevation Depression Index** | Regional Terrain Datum Normalization | `backend-ts/engine/models/universal_flood_model.ts:303-313` | `LEGACY_AUXILIARY` | Modulates runoff pooling in the pluvial fallback equation. Does NOT override authoritative spatial raster depths. |
| **Structural Pavement Washout Scour** | Pavement Geotechnical Degradation | `backend-ts/engine/models/universal_flood_model.ts:544-555` | `SECONDARY` | Flags severe physical washout damage only when $v > 2.0\text{ m/s}$ and $d > 0.30\text{ m}$ for sustained periods. |
| **Linear Synthetic RCI Drop (`rciDrop = intensity * 40`)** | Pre-R7 Prototype Heuristic | `backend-ts/server.ts` (Legacy Fallback) | `DEAD_CODE` | Completely excised from production simulation path. RCI is now calculated via physical structural state. |

---

## 3. Fallback Trigger Conditions & Invariant Enforcement

### Condition A: Primary Path Invariant
* In Mumbai, `FloodDepthProvider` resolves to `VALIDATED_CITY_DATASET`.
* The BMC Monsoon Waterlogging Register and Sentinel-1 SAR inundation extents supply the exact ground truth water depths.
* Fallback formulas (`Chow` depression storage, `TWI`) are completely bypassed.

### Condition B: Modelled Proxy Path
* In Hyderabad, Bengaluru, Madurai, and Pune, `FloodDepthProvider` resolves to `MODELLED_PROXY`.
* The proxy evaluates localized pluvial runoff accumulation using municipal digital elevation models and Horton infiltration abstraction.
* All resulting depths are fed directly into **Liu (2026) Equations 1 through 5** and **Wu (2026)** connectivity evaluation.

---

## 4. Verification of R8.1 Production Bypass Closure

In Stage R8.1, the `Liu2026FloodTransportEngine` was implemented but initially only invoked inside unit test harnesses, while `SimulationWorkerPool` called `UniversalFloodModel` without passing `cityId`, causing default fallback routing.

### Forensic Confirmation of Closure in R8.2:
1. **`SimulationJobManager.ts`**: Injected `cityId: job.city_id` into worker context and integrated Phase D execution of `Liu2026FloodTransportEngine` and `Wu2026ConnectivityEngine`.
2. **`SimulationWorkerPool.ts`**:
   * Accepts `cityId` in `context` and passes it to `FloodModel.evaluateRoadSegment`.
   * Evaluates and logs Liu Eq 1-5 metrics in Phase A batch processing.
   * Executes `Liu2026FloodTransportEngine.simulateLTMCorridorNetwork` across 5 timesteps in Phase D.
   * Executes `Wu2026ConnectivityEngine.evaluateRestorationSequencing` in Phase D.
   * Attaches `liu_dta` and `wu_connectivity` to the returned `SimulationPipelineResult`.
3. **`UniversalFloodModel.ts`**:
   * Explicitly accepts `cityId`.
   * Samples depths via `FloodDepthProvider.getProviderForCity(cityId)`.
   * Implements Liu Eq 2.1 DSM/DTM elevation adjustment for bridges and flyovers.
   * Populates `hazard_specific_metrics` with all intermediate and final Liu variables.

**Conclusion:** Zero production bypasses remain. The production simulation pipeline exclusively executes the certified Liu (2026) and Wu (2026) scientific engines.
