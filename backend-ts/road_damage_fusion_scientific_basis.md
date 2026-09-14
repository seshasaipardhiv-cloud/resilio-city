# Scientific Foundation — 2026 Evidence-Conditioned Road Damage Fusion

**Document Version**: 1.0.0-stage8b  
**Subject**: Probabilistic Bayesian Integration of Disaster Physics, Post-Disaster Image Segmentation, and IRC:37 Pavement Engineering Distress  
**Date**: September 2026  

---

## 1. Executive Scientific Stance & Integrity Protocol

The Resilio City platform models and assesses road network integrity during acute disaster events and ambient municipal service. Stage 8B introduces an **Evidence-Conditioned Multi-Source Fusion Engine** that probabilistically synthesizes:
1. **Physical hazard simulation outputs** (hydrodynamics, seismology, thermodynamics, geotechnical slope mechanics),
2. **Post-disaster road-oriented computer vision imagery** (semantic distress segmentation and object detection), and
3. **Mechanistic-empirical pavement engineering mechanics** (IRC:37-2018 / AASHTO MEPDG).

### Strict Scientific Integrity Invariant
> [!IMPORTANT]
> **External Literature vs. Live Platform Metrics**:  
> Benchmark metrics reported in external academic literature (e.g., published mIoU on RescueNet, F1-scores on CRRI RDD2022, or precision figures from 2026 conference proceedings) represent **literature evidence only**. They must **NEVER** be claimed as Resilio's live runtime operational accuracy.
>
> Furthermore, **CNN detection confidence $\ne$ physical engineering damage severity**. A detection confidence score of $0.91$ denotes conditional classifier certainty regarding visual feature existence; it does **NOT** indicate $91\%$ structural road damage.

---

## 2. 2026 Road-Oriented Post-Disaster Segmentation Research

### 2.1 Road-Aware Spatial Attention Mechanisms
Post-disaster aerial and street-level imagery poses unique challenges: non-road surroundings (collapsed buildings, vegetative debris, inundated agricultural land) often exhibit visual textures indistinguishable from ruined asphalt. Recent 2026 research highlights the necessity of **road-aware spatial conditioning**:
- Utilizing vectorized road network geometry (OpenStreetMap / municipal GIS alignments) as prior spatial masks.
- Confining feature extraction and segmentation heads specifically to the carriage width, road margins, and immediate right-of-way.
- Mitigating false alarms from off-road building rubble or agricultural ponding.

### 2.2 Semantic Damage Classes
Visible post-disaster damage on pavement corridors is categorized into 8 standardized distress classes:
1. `POTHOLE`: Localized bowl-shaped cavitation penetrating the wearing course into the structural base.
2. `CRACK`: Longitudinal, transverse, and high-density alligator/fatigue crack networks.
3. `RUTTING`: Longitudinal channelized surface depression along wheel paths.
4. `SURFACE_BREAK`: Stripping, raveling, delamination, or acute mechanical fracturing of the asphalt binder.
5. `DEBRIS`: Non-structural obstructions (uprooted trees, utility poles, masonry rubble, alluvial silt deposits).
6. `FLOOD_DAMAGE`: Roadbed washout, embankment erosion, scour scarps, and saturated sub-base pumping.
7. `EROSION`: Shoulder washout, side-slope slope failure, and culvert undermining.
8. `OTHER_VISIBLE_DAMAGE`: Thermal blistering, liquefaction sand boils, or surface buckling.

---

## 3. 2026 Explainable Pavement Deterioration Research

### 3.1 Pavement Distress Mechanics (IRC:37-2018 & AASHTO MEPDG)
Pavement infrastructure failure is governed by multi-layered structural mechanics:
- **Surface Layer (Wearing Course)**: Bituminous Concrete (BC) designed for friction, impermeable sealing, and load spreading. Failure manifests as cracking and raveling.
- **Base Layer (DBM / WMM)**: Dense Bituminous Macadam or Wet Mix Macadam resisting structural bending tension. Failure manifests as deep fatigue cracking and base depression.
- **Sub-Base Layer (GSB)**: Granular Sub-Base providing capillary break and lateral water evacuation. Moisture stagnation softens CBR and promotes pumping under traffic.
- **Subgrade Layer**: Compacted natural foundation soil. The California Bearing Ratio (CBR) determines subgrade modulus $M_r = 10 \times \text{CBR}$ (in MPa). Flooding or prolonged infiltration reduces CBR by up to $60\%$.

### 3.2 Feature Predictors & Interpretability (SHAP / PDP Formulation)
Modern explainable pavement deterioration models formulate degradation rate $dD/dt$ as a function of:
$$\frac{dD}{dt} = f(\text{Cumulative ESALs}, \text{Precipitation/Inundation}, \text{Pavement Age}, \text{Subgrade CBR}, \text{Drainage Index}, \text{Thermal Cycling})$$
Interpretability frameworks (TreeSHAP, Partial Dependence Plots) isolate the exact marginal attribution:
- Determining whether structural failure was driven by **pre-existing age-related fatigue** versus **acute pore-pressure buildup during flooding**.
- Preventing municipal authorities from attributing chronic maintenance negligence to an acute natural hazard.

---

## 4. Existing Resilio Disaster Physics Integration

The fusion engine does **NOT** invent generic hazard scores. Instead, it extracts the native, physically validated numerical outputs from Resilio's six hazard models:

| Disaster Hazard | Native Physical Simulation Outputs Consumed | Primary Pavement Vulnerability Mechanism |
|---|---|---|
| **Earthquake** | Peak Ground Acceleration (PGA in $g$), Peak Ground Displacement (PGD in cm), HAZUS fragility failure probability | Shear failure, differential embankment settlement, bridge expansion joint rupture |
| **Flood** | Hydrodynamic inundation depth ($h$ in m), flow velocity ($v$ in m/s), stagnation duration ($t$ in hrs), bridge pier scour | Subgrade saturation, loss of CBR, buoyant asphalt stripping, embankment erosion |
| **Cyclone** | Sustained 10m wind velocity ($v_w$ in km/h), storm surge height (m), debris trajectory density | Treefall corridor blockage, overhead utility failure, saline coastal washouts |
| **Landslide** | Newmark permanent displacement ($D_N$ in cm), debris runout thickness ($d_{deb}$ in m), flow velocity | Embankment shearing, roadway obliteration, structural debris burial |
| **Wildfire** | Peak radiative thermal flux ($q''$ in $\text{kW/m}^2$), flame arrival time ($t_a$ in hrs), flame-zone direct intersection | Bitumen binder pyrolytic degradation, guardrail melting, burnt tree fall |
| **Heatwave** | Solar-radiation surface temperature ($T_s$ in °C), thermal hazard duration, heavy axle shear | Viscous asphalt softening, plastic rutting, binder bleeding, shoving |

---

## 5. Bayesian Likelihood Fusion & Correlated-Evidence Guard

### 5.1 Mathematical Formulation
Let $S_k \in \{\text{NONE}, \text{MINOR}, \text{MODERATE}, \text{SEVERE}, \text{CRITICAL}\}$ represent the true discrete physical damage state of road corridor segment $i$.

We observe an evidence vector $\mathbf{E} = \{E_{\text{prior}}, E_{\text{physics}}, E_{\text{image}}, E_{\text{eng}}\}$. The posterior probability is evaluated via Bayes' Theorem:
$$P(S_k \mid \mathbf{E}) = \frac{P(S_k) \cdot L(E_{\text{physics}} \mid S_k) \cdot L(E_{\text{image}} \mid S_k)^{w_{\text{img}}} \cdot L(E_{\text{eng}} \mid S_k)^{w_{\text{eng}}}}{\sum_{j} P(S_j) \cdot L(E_{\text{physics}} \mid S_j) \cdot L(E_{\text{image}} \mid S_j)^{w_{\text{img}}} \cdot L(E_{\text{eng}} \mid S_j)^{w_{\text{eng}}}}$$

### 5.2 Correlated-Evidence Guard (Anti-Double-Counting)
When an external observation (e.g. citizen grievance or field inspection) and an automated computer-vision detection document the **same physical defect** (e.g. a pothole at the same coordinate with $|\Delta t| \le 60\text{ days}$):
- Treating them as conditionally independent sources artificially inflates posterior damage probability.
- The **Correlated-Evidence Guard** dynamically reduces their exponent weights:
  $$w_{\text{img}} + w_{\text{eng}} \le 1.0$$
- This prevents double-counting correlated evidence, preserving calibration accuracy.

---

## 6. Scientific Reporting Standards

1. **No Pseudo-Percentages**: Displays such as `"Road is 63% damaged"` are scientifically prohibited. The platform outputs the discrete Damage State (e.g. `MODERATE`) and its posterior probability `P_DAMAGE_STATE = 0.72`, accompanied by evidence provenance.
2. **Explicit Causal Decoupling**:
   - `EXISTING_CONDITION`: Physical distress observed prior to the disaster event.
   - `DISASTER_CONTRIBUTION`: Incremental acute distress directly attributable to physical simulation hazard dynamics.
   - `TOTAL_OBSERVED_DAMAGE`: Field-confirmed physical ground truth post-event.
   - `MODELLED_CONSEQUENCE`: Inferred downstream structural trajectory.

---

## 7. Implementation Gap Analysis & Scientific Honesty Matrix (Stage R0.1 Audit)

To guarantee scientific integrity and prevent conflating published research with actual code execution, every method is audited below across three explicit dimensions: **Published Method**, **Resilio Implementation**, and **Resilio Validation**.

| Scientific Method / Equation | Implementation Status | Published Method | Resilio Implementation | Resilio Validation |
|---|---|---|---|---|
| **Bayesian Discrete Evidence Formulation** (Eq. 85) | `PARTIALLY_IMPLEMENTED` | Continuous/discrete Bayesian network with continuous likelihood densities $L(E \mid S_k)$ calibrated against empirical post-disaster field inspections. | Discrete 5-state Bayesian fusion evaluating unnormalized posterior with hand-authored, rule-based likelihood tables conditioned on thresholds. | Software-verified (ablation and probability normalization invariants pass). Not independently evaluated against empirical disaster holdout datasets. |
| **Correlated-Evidence Guard** (Eq. 91) | `PARTIALLY_IMPLEMENTED` | Information-theoretic mutual information discounting or Gaussian copula dependency modeling across spatial-temporal observation windows. | Hardcoded heuristic rule: if localized defect classes co-occur in image evidence and baseline condition, exponents are set to $w_{\text{img}} = 0.5, w_{\text{eng}} = 0.5$ ($w_{\text{img}} + w_{\text{eng}} \le 1.0$). | Software-verified (unit tests confirm exponent discount trigger). Not calibrated against field double-count data. |
| **Road-Aware Spatial Attention Mechanisms** (Sec. 2.1) | `DOCUMENTATION_ONLY` | Deep neural network encoder-decoder with cross-attention spatial masks derived from GIS centerline polygons to constrain segmentation heads. | Road bounding-box and corridor ID metadata filtering in TypeScript. Model binary is absent (`MODEL_INTERFACE_ONLY`); no live neural segmentation executes. | Not validated. Specification and data interface only. |
| **Mechanistic Pavement Strain Mechanics** (Sec. 3.1) | `PARTIALLY_IMPLEMENTED` | Multi-layer linear elastic theory (Burmister / IRC:37) calculating horizontal tensile strain $\epsilon_t$ at bottom of bituminous layer and vertical compressive strain $\epsilon_z$ on subgrade. | Parametric heuristic evaluating scalar inputs (`fatigue_damage`, `rutting_damage_mm`, `moisture_damage`) without numerical layer elasticity or strain tensor calculations. | Software-verified against unit tests. No physical strain gage or accelerated pavement test track validation. |
| **Explainable Degradation & Causal Attribution** (Sec. 3.2 / 5.2) | `PARTIALLY_IMPLEMENTED` | Structural Causal Model (SCM) or TreeSHAP game-theoretic attribution isolating pre-existing fatigue from acute hydrodynamic pore-pressure failure. | Deterministic rule-based heuristic decomposing baseline condition from post-event damage state via state rank subtraction. | Software-verified logic. Not validated against forensic civil engineering structural post-mortems. |
| **Disaster Physics Hazard Coupling** (Sec. 4) | `PARTIALLY_IMPLEMENTED` | Native numerical hazard simulation coupling with hydrodynamic 2D shallow water solvers and 3D spectral seismic wave propagation. | Point-based physical metrics (`water_depth_m`, `radiant_heat_flux_kw_m2`, `pga_g`) mapped to damage states via piecewise threshold lookup tables. | Software-verified. Empirical calibration against Indian disaster events is deferred (classified as `LITERATURE_PRIOR`). |
