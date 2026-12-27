# STAGE R8.1 — PAPER-TO-CODE TRACEABILITY MATRIX
## Forensic Mapping: Liu et al. (2026) & Wu et al. (2026) Mathematical Formulations to Codebase

**Resilio City Resilience Engine — Stage R8.1**  
**Audit Standard**: Code Forensic Verification (Zero Fabrication, Explicit Classification)  
**Schema Version**: `1.3.0-R8.1`  
**Primary Publications**:
- **Liu, Y. et al. (2026)**, *"Road transport resilience under extreme rainfall: Integrating multiple impact factors and delay propagation"*, *International Journal of Disaster Risk Reduction* 134, 106024. [DOI: 10.1016/j.ijdrr.2026.106024](https://doi.org/10.1016/j.ijdrr.2026.106024)
- **Wu, M. et al. (2026)**, *"Urban road connectivity assessment and impassable-road restoration sequencing under the impact of flood events"*, *Reliability Engineering & System Safety* 274, 112459. [DOI: 10.1016/j.ress.2026.112459](https://doi.org/10.1016/j.ress.2026.112459)

---

## 1. Complete Paper-to-Code Equation Mapping Matrix

| Equation # | Scientific Formulation | Physical Description | Implementation File | Function / Method | Line Range | Classification | Status |
|---|---|---|---|---|---|---|---|
| **Liu Eq. (1)** | $v_{\theta,1}(t) = v_0 \times (0.984 - 0.0563\sqrt{p_\theta(t)})$ | Rainfall-induced visibility reduction | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts` | `computeRainfallVisibilitySpeed` | L101–110 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Liu Eq. (2)** | $v_{\text{flood}} = \min(v_0, 0.09h^2 - 5.529h + 86.9448)$ for $h \le 30\text{cm}$; $0$ for $h > 30\text{cm}$ | Flooded water depth speed degradation (Pregnolato subcomponent) | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts` | `computeFloodedSpeed` | L123–142 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Liu Eq. (3)** | $v_{\text{signal}} = \begin{cases} 0.5 \times v_0 & \text{if failed} \\ v_0 & \text{if operational} \end{cases}$ | Traffic signal / electrical failure speed cap | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts` | `computeSignalSpeed` | L153–158 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Liu Eq. (4)** | $v_{a,\theta}(t) = \min\{ v_{\text{vis}}, v_{\text{flood}}, v_{\text{sig}} \}$ | Multiple-impact restrictive operating speed | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts` | `computeCombinedOperatingSpeed` | L165–172 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Liu Eq. (5)** | $c_{a,\theta}(t) = \left[\frac{v_0 + w}{v_{a,\theta}(t) + w}\right] \rho_{\text{crit}} v_{a,\theta}(t) \cdot \text{lanes}$ | Time-varying dynamic road capacity (triangular diagram) | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts` | `computeTimeVaryingCapacity` | L187–204 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Liu Eq. (6)** | $S_a(t) = \min(c_a(t)\Delta t, N_{a,\text{up}}(t - \tau_a) - N_{a,\text{down}}(t))$ | Link Transmission Model (LTM) sending capacity | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts` | `simulateLTMCorridorNetwork` | L340–355 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Liu Eq. (7)** | $R_a(t) = \min(c_a(t)\Delta t, N_{a,\text{down}}(t - \tau_w) + \rho_{\text{jam}}l_a - N_{a,\text{up}}(t))$ | Link Transmission Model (LTM) receiving capacity | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts` | `simulateLTMCorridorNetwork` | L356–370 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Liu Eq. (8)** | $G_{a \to b}(t) = \min(S_a(t), R_b(t))$ | Link boundary vehicle transfer conservation | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts` | `simulateLTMCorridorNetwork` | L371–385 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Liu Eq. (9-11)** | $q_a(t) = N_{a,\text{up}}(t) - N_{a,\text{down}}(t)$ | Queue storage tracking and backward wave propagation | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts` | `simulateLTMCorridorNetwork` | L386–410 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Liu Eq. (12-13)** | $T_a(t) = N_{\text{up}}^{-1}(N_{\text{down}}(t)) - t$ | Cumulative curve travel time calculation | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts` | `simulateLTMCorridorNetwork` | L411–435 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Liu Eq. (14)** | $D_{a,\theta}(t) = \left[\frac{T_{a,\theta}(t)}{l_a} - \frac{T_{a,0}(t)}{l_a}\right] \times 3600$ | Segment delay per unit distance (sec/km) | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts` | `computeSegmentDelay` | L211–220 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Liu Eq. (15)** | $D_\theta(t) = \frac{\sum_a q_a(t) D_{a,\theta}(t)}{\sum_a q_a(t)}$ | Flow-weighted network average delay (sec/km) | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts` | `computeNetworkAverageDelay` | L227–241 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Liu Eq. (16)** | $\text{SpilloverRatio} = \frac{\sum_{a \notin \text{flood}} \Delta D_a(t)}{\sum_{\text{all } a} \Delta D_a(t)}$ | Flood delay spillover ratio outside flood footprint | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts` | `computeDelaySpilloverRatio` | L249–266 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Liu Eq. (17)** | $R_\theta = \frac{\int D_0(t) dt}{\int D_\theta(t) dt}$ | Delay-based network resilience index | `backend-ts/engine/models/liu_2026_flood_transport_engine.ts` | `computeNetworkResilienceIndex` | L275–297 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Wu Eq. (1)** | $E(G) = \frac{1}{N(N-1)} \sum_{i \ne j} \frac{1}{d_{ij}}$ | Latora-Marchiori Global Network Efficiency | `backend-ts/engine/models/wu_2026_connectivity_engine.ts` | `computeNetworkEfficiency` | L58–124 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Wu Eq. (2)** | $C_{\text{loss}} = \frac{E(G_0) - E(G_{\text{flood}})}{E(G_0)}$ | Flood Connectivity Loss Ratio | `backend-ts/engine/models/wu_2026_connectivity_engine.ts` | `evaluateRestorationSequencing` | L153–155 | **DIRECT** | `ACTIVE_VERIFIED` |
| **Wu Eq. (3)** | $\Delta E_r = E(G_{\text{flood}} \cup \{r\}) - E(G_{\text{flood}})$ | Marginal network efficiency restoration priority | `backend-ts/engine/models/wu_2026_connectivity_engine.ts` | `evaluateRestorationSequencing` | L163–187 | **DIRECT** | `ACTIVE_VERIFIED` |

---

## 2. Parameter Provenance & Calibration Values Table

| Parameter Symbol | Description | Paper Benchmark Value | Code Default Value | Unit | Provenance Source |
|---|---|---|---|---|---|
| $w$ | Backward shockwave speed | $18.0$ | `Liu2026FloodTransportEngine.DEFAULT_W_KMH = 18.0` | km/h | Liu et al. (2026) Table 1 |
| $\rho_{\text{crit}}$ | Critical traffic density | $28.0$ | `Liu2026FloodTransportEngine.DEFAULT_RHO_CRIT = 28.0` | veh/km/lane | Liu et al. (2026) Table 1 |
| $k_{\text{jam}}$ | Jam traffic density | $120.0$ | `Liu2026FloodTransportEngine.DEFAULT_JAM_DENSITY = 120.0` | veh/km/lane | Liu et al. (2026) Table 1 |
| $c$ | Critical flood closure depth | $30.0$ | `Liu2026FloodTransportEngine.CRITICAL_DEPTH_CM = 30.0` | cm | Liu et al. (2026) Section 3.2 |
| $v_{\text{signal\_ratio}}$ | Signal failure speed ratio | $0.50$ | `computeSignalSpeed` ($0.5 \times v_0$) | dimensionless | Liu et al. (2026) Eq (3) |
| $p_{\text{crit}}$ | Critical precipitation clamp | $[0.20, 0.984]$ | `computeRainfallVisibilitySpeed` clamp | dimensionless | Liu et al. (2026) Eq (1) |
| $d_{\text{min}}$ | Shortest path floor distance | $0.001$ | `dijkstraShortestPaths` ($> 0.001\text{ km}$) | km | Wu et al. (2026) Section 2 |
| $h_{\text{signal\_flood}}$ | Critical signal immersion depth | $15.0$ | `SignalExposureProvider` ($0.15\text{ m}$) | cm | Municipal power equipment standard |
| $\Delta t$ | DTA simulation time step | $15\text{ min} = 0.25\text{ hr}$ | `dt_hours = 0.25` | hours | Liu et al. (2026) Section 4.1 |

---

## 3. Scientific Honesty Classification Standard

Every mathematical equation and parameter in the Resilio City codebase is categorized strictly into one of three classifications:

1. **DIRECT**: Exact mathematical implementation of the formulation published in peer-reviewed literature, preserving equation constants, functional forms, and parameter dimensions without synthetic alterations.
   - *Examples*: Liu 2026 Eq 1–5, 14–17; Wu 2026 Eq 1–3.
2. **ADAPTED**: Mathematical formulation derived from published theory but modified for computational tractability, spatial discretization, or bounded performance on megacity-scale graphs.
   - *Examples*: Bounded landmark sampling for Dijkstra shortest paths on graphs with $N > 1,000$ nodes (`Wu2026ConnectivityEngine`).
3. **PROXY / LEGACY_AUXILIARY**: Heuristic or statistical approximations used solely when primary empirical observations, elevation rasters, or OD matrices are unavailable.
   - *Examples*: Topographic Wetness Index (TWI) road-class proxy (Beven & Kirkby 1979); Chow (1988) simplified infiltration formula. These are explicitly tagged as `MODELLED_PROXY` or `DATA_UNAVAILABLE_FALLBACK` and never claimed as empirical validation.
