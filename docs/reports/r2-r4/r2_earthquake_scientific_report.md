# RESILIO CITY — STAGE R2-A SCIENTIFIC REPORT
## Earthquake Physical Model Rehabilitation, Distance Metrics, and Evidence Bounds
### Document ID: `r2_earthquake_scientific_report.md`

---

## 1. Executive Summary

Stage R2-A rehabilitates the seismic hazard simulation pipeline in the Resilio City platform. Following the forensic audit documented in [`r2_earthquake_implementation_audit.md`](file:///a:/hack/hackathon-city-resilience/r2_earthquake_implementation_audit.md), the system eliminates the misleading claim that its simulation engine implements a certified Boore & Atkinson (2008) NGA-West1 Ground Motion Prediction Equation (GMPE).

Because municipal simulation graphs lack finite-fault rupture geometries, dip angles, slip mechanisms, and borehole-measured shear-wave velocities ($V_{S30}$), the model has been formally renamed and restructured as:
$$\textbf{Point-Source Seismic Attenuation Scenario Proxy } (\texttt{resilio\_point\_source\_earthquake\_proxy\_v2})$$

All physical inputs, distance metrics, site proxies, and output units are now exposed with complete mathematical honesty and rigorous boundary separation.

---

## 2. Mathematical Formulation of the Point-Source Attenuation Proxy

The rehabilitated model evaluates median Peak Ground Acceleration ($\text{PGA}$) for a point source at location $(\phi_{\text{epi}}, \lambda_{\text{epi}})$ with focal depth $d_{\text{focal}}$:

### 2.1 Distance Formulation
The distance between the earthquake source and a road segment $(\phi_{\text{seg}}, \lambda_{\text{seg}})$ is evaluated using two explicit, unambiguous metrics:
1. **Epicentral Distance ($R_{\text{epi}}$)**:
   $$R_{\text{epi}} = 2 R_{\text{earth}} \arcsin\left(\sqrt{\sin^2\left(\frac{\Delta \phi}{2}\right) + \cos \phi_{\text{epi}} \cos \phi_{\text{seg}} \sin^2\left(\frac{\Delta \lambda}{2}\right)}\right)$$
   where $R_{\text{earth}} = 6371.0\text{ km}$.
2. **Hypocentral Distance ($R_{\text{hypo}}$)**:
   $$R_{\text{hypo}} = \sqrt{R_{\text{epi}}^2 + d_{\text{focal}}^2}$$
3. **Joyner-Boore Distance ($R_{JB}$)**:
   $$\mathbf{R_{JB} = \text{NOT\_AVAILABLE}}$$
   *Rationale*: $R_{JB}$ is the shortest horizontal distance to the vertical surface projection of the fault rupture plane. Because fault rupture geometry is unobserved in urban scenario planning, $R_{JB}$ is truthfully marked `NOT_AVAILABLE`. Epicentral distance is strictly NOT equated to Joyner-Boore distance.

### 2.2 Magnitude Scaling Term $F_M(M_w)$
For scenario moment magnitude $M_w \in [4.0, 8.5]$:
$$F_M(M_w) = \begin{cases} 
e_1 + e_5 (M_w - M_h) + e_6 (M_w - M_h)^2, & M_w \le M_h \\
e_1 + e_7 (M_w - M_h), & M_w > M_h 
\end{cases}$$
Coefficients: $e_1 = -0.5335, e_5 = 0.2889, e_6 = -0.0500, e_7 = 0.0890, M_h = 6.75$.

### 2.3 Distance Attenuation Term $F_D(R_{\text{epi}}, M_w)$
Effective distance incorporates an empirical fictitious focal depth factor $h = 2.90\text{ km}$:
$$r_{\text{eff}} = \sqrt{R_{\text{epi}}^2 + h^2}$$
$$F_D(R_{\text{epi}}, M_w) = \left[ c_1 + c_2 (M_w - M_{\text{ref}}) \right] \ln(r_{\text{eff}}) + c_3 (r_{\text{eff}} - 1.0)$$
Coefficients: $c_1 = -1.2340, c_2 = 0.1440, c_3 = -0.0030, M_{\text{ref}} = 4.50$.

### 2.4 Geotechnical Site Amplification Proxy $F_S(V_{S30})$
The model implements linear site response relative to reference rock ($V_{\text{ref}} = 760\text{ m/s}$):
$$F_S(V_{S30}) = b_{\text{lin}} \ln\left(\frac{V_{S30}}{V_{\text{ref}}}\right), \quad b_{\text{lin}} = -0.36$$
- **$V_{S30}$ Provenance**: `ESTIMATED_REGIONAL_PROXY`.
- *Limitation*: Non-linear soil damping $F_{\text{NL}}(\text{PGA}_{\text{low}}, V_{S30})$ is **`NOT_IMPLEMENTED`** due to the absence of dynamic geotechnical soil borings along municipal corridors.

### 2.5 Dual-Unit Output & Reversible Conversions
$$\text{PGA}_g = \exp\left(F_M + F_D + F_S\right), \quad \text{clamped to } [0.001g, 2.50g]$$
$$\text{PGA}_{\text{m/s}^2} = \text{PGA}_g \times 9.80665\text{ m/s}^2$$
Both units are explicitly reported in every simulation response, and verified for bidirectional numerical reversibility.

---

## 3. Physical Sanity & Dimensional Tests

The following analytical sanity properties were verified for the point-source proxy:
1. **Positivity & Finiteness**: $\forall M \in [4, 8.5], R \in [0.1, 200], V_{S30} \in [180, 1000]$, $\text{PGA}_g > 0$ and $\text{PGA}_g < \infty$.
2. **Magnitude Monotonicity**: For fixed distance $R$ and $V_{S30}$, $\frac{\partial \text{PGA}}{\partial M_w} > 0$ across the entire operational range.
3. **Distance Attenuation**: For fixed magnitude $M_w$ and $V_{S30}$, $\frac{\partial \text{PGA}}{\partial R_{\text{epi}}} < 0$ for all $R_{\text{epi}} \ge 0.1\text{ km}$.
4. **Site Softening**: Lower $V_{S30}$ (e.g. soft alluvium near riverbeds, $V_{S30} \approx 220\text{ m/s}$) amplifies PGA relative to bedrock ($V_{S30} \ge 760\text{ m/s}$).

---

## 4. Earthquake Damage Boundary Separation

Stage R2 strictly enforces conceptual and mathematical separation between six physical and operational dimensions:

```
[1. Ground Shaking: PGA (g, m/s²)]
                 │
                 ├──> [2. Ground Deformation: PGD (cm) empirical proxy]
                 │
                 ├──> [3. Bridge Fragility: FEMA HAZUS-MH MR4 continuous box girder fragility]
                 │
                 ├──> [4. Road Pavement Damage: Subgrade shear and tensile crack lognormal CDF]
                 │
                 └──> [5. Urban Street Blockage: Adjacent building collapse debris runout (Argyroudis 2026)]
                                 │
                                 ▼
                 [6. Network Consequence: Operational Road Closure boolean & Detour Routing]
```

- **Pavement Damage vs Bridge Collapse**: Bridge fragility curves are not substituted for flexible pavement damage. Bridge decks are modeled as elevated structures unaffected by building facade debris runout.
- **Debris Blockage vs Structural Failure**: A road may be blocked by building debris without suffering pavement failure, or suffer pavement failure while remaining geometrically clear of debris. These are evaluated independently.
- **Closure Rule**: Operational closure requires either structural failure or street clearance falling below $3.0\text{m}$.

---

## 5. Single-Class Holdout & Small-Sample Metric Truth

In Stage R1, the held-out validation set for earthquakes consisted of 4 records across 2 events (Sikkim 2011 and Gorkha 2015). For Flood ($N=3$) and Landslide ($N=5$), all held-out disaster records were positive failure cases.

Under Stage R2:
1. **Single-Class AUROC Correction (Part A11)**:
   - When a holdout partition contains only positive or only negative instances ($N_{\text{pos}} = 0$ or $N_{\text{neg}} = 0$), the mathematical definition of the ROC curve degenerates.
   - The platform now sets:
     $$\mathbf{\text{AUROC} = \text{null}}, \quad \mathbf{\text{interpretability} = \text{'NOT\_INTERPRETABLE'}}, \quad \mathbf{\text{single\_class\_holdout} = \text{true}}$$
   - Misleading reporting of $\text{AUROC} = 0.5000$ or $1.0000$ on single-class holdouts is permanently prohibited.
2. **Small-Sample Warning (`SMALL_HOLDOUT_WARNING`)**:
   - For all targets where holdout sample size $N_{\text{holdout}} < 10$, the engine attaches `small_holdout_warning = true`.
3. **Confidence Interval Stability (`ci_status`)**:
   - For tiny holdouts where bootstrap 95% CI span exceeds $0.35$ (e.g. Earthquake Brier CI $[0.0083, 0.6213]$), the report flags `ci_status = 'CI_UNSTABLE'` to prevent false precision.

---

## 6. Spatial Leakage Audit (Part A13)

The following table documents the exact spatial leakage boundaries enforced and audited by Resilio City:

| Spatial Mode | Protection Mechanism | Status | Audit Method |
| :--- | :--- | :---: | :--- |
| **Exact Road Segment ID** | Disjoint road ID filtering: $\text{Roads}_{\text{calib}} \cap \text{Roads}_{\text{holdout}} = \emptyset$ | **BLOCKED** | Set intersection check on canonical `road_id` |
| **Disaster Event Cluster** | Disjoint event clustering: $\text{Events}_{\text{calib}} \cap \text{Events}_{\text{holdout}} = \emptyset$ | **BLOCKED** | Hash partitioner assigns entire event clusters to single split |
| **Same Corridor / Road Name** | Audited cross-reference between calibration and holdout road names | **BLOCKED** | Zero identical corridor names bridge calib and holdout |
| **Same Municipal Territory** | Disasters occurring in the same Indian state across different years (e.g. Sikkim 2011 vs Chamoli 1999) | **DISCLOSED** | Not blocked; disclosed as regional geographic clustering |
| **Spatial Radius Threshold** | Geodesic coordinate distance between calibration and holdout surveyed points | **DISCLOSED** | Minimum inter-event centroid distance is $84\text{ km}$ across partitions |

---

## 7. Bayesian Beta-Binomial Updating Usage Audit (Part A14)

- **Audit Finding**: In Stage R1, the `fitBetaBinomial` algorithm was implemented in `calibration_algorithms.ts` and tested in the unit suite.
- **Production Status**: **`IMPLEMENTED_BUT_TEST_ONLY`**.
- **Active Calibration Solver**: The active empirical engine in `HazardEmpiricalCalibratorEngine` uses regularized Platt Scaling for binary disaster damage states.
- **Truth Invariant**: The platform does not claim active production deployment of Bayesian conjugate updating until segment-level empirical field priors are connected to runtime routing.

---

## 8. Final Earthquake Scientific Status Matrix (Part B18)

| Component | Implemented | Data-Supported | Calibrated | Validated | Status |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Magnitude** | YES | YES | NO | NO | `SCENARIO_MAGNITUDE_PROXY` |
| **Distance** | YES | YES | NO | NO | `EPICENTRAL_POINT_SOURCE` ($R_{JB} = \text{NOT\_AVAILABLE}$) |
| **Rupture Geometry** | NO | NO | NO | NO | `NOT_AVAILABLE` |
| **Vs30** | YES | PARTIAL | NO | NO | `ESTIMATED_REGIONAL_PROXY` (Zero borehole measurements) |
| **Site Amplification** | PARTIAL | HEURISTIC | NO | NO | `LINEAR_PROXY_ONLY` (Nonlinear $F_{\text{NL}}$ not implemented) |
| **PGA** | YES | YES | YES | PARTIAL | `POINT_SOURCE_SEISMIC_PROXY` (Platt-calibrated, $N=18$) |
| **PGD** | YES | HEURISTIC | NO | NO | `EMPIRICAL_HEURISTIC_PROXY` |
| **Damage Probability** | YES | YES | YES | PARTIAL | `PARTIALLY_CALIBRATED` (Sikkim/Gorkha holdout) |
| **Road Pavement Scour** | YES | YES | YES | PARTIAL | `ENGINEERING_HEURISTIC` + Platt Scaling |
| **Road Blockage (Debris)** | YES | HEURISTIC | NO | NO | `PHYSICAL_DEBRIS_PROXY` (Argyroudis 2026) |
| **Network Consequence** | YES | YES | NO | NO | `NETWORK_ROUTING_HEURISTIC` (Resilient Dijkstra) |
