# RESILIO CITY — STAGE R2-A
## Comprehensive Forensic Implementation Audit of the Earthquake Hazard Pipeline
### Document ID: `r2_earthquake_implementation_audit.md`

---

## 1. Executive Summary & Objective

In accordance with Stage R2 Mission and Part A1, this document establishes a line-by-line, function-by-function forensic audit of the entire earthquake hazard modeling chain in the Resilio City platform.

The objective is to expose every mathematical assumption, identify misleading nomenclature (specifically regarding claims of implementing the full Boore-Atkinson 2008 NGA-West1 Ground Motion Prediction Equation), verify unit conversions, audit data provenance, and establish the boundary between ground-motion physics, geotechnical site proxies, structural pavement failure, and urban street debris blockage.

---

## 2. End-to-End Pipeline Trace

The diagram below traces the transformation of an earthquake from user initiation to emergency routing:

```
[UI Intensity Slider: 0.0 - 1.0]
               │
               ▼
[Scenario Construction: Scenario Magnitude Mw (4.8 - 8.0) & Point Epicenter]
               │
               ▼
[Source Geometry: Point Source (lat, lon, depth=10km) | Rupture Plane UNKNOWN]
               │
               ▼
[Distance Metrics: Repi (Haversine km) | Rhypo (3D km) | Rjb: NOT_AVAILABLE]
               │
               ▼
[Geotechnical Site Condition: Vs30 Estimated via Regional Proxy (180 - 1000 m/s)]
               │
               ▼
[Ground Motion Attenuation: Point-Source Attenuation Proxy (PGA in g)]
               │
               ▼
[Secondary Motion: PGD Empirical Scaling (cm)]
               │
               ▼
[Damage Separation: Structural Pavement Scour vs Building Debris Street Blockage]
               │
               ▼
[Empirical Calibration: Regularized Platt Scaling Likelihood (Partially Calibrated, N=18)]
               │
               ▼
[Network Consequence: Capacity Degradation & Resilient Dijkstra Routing]
```

---

## 3. Transformation Record Matrix

The following matrix documents each transformation step in the operational earthquake pipeline:

| Step | Transformation Name | File & Function | Input Variables | Formula / Implementation | Units | Source / Reference | Scientific Status |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **T01** | **UI Intensity Slider** | `MapView.tsx:3415-3505`<br>`setIntensity()` | User slider position | $I_{\text{raw}} \in [0.0, 1.0]$ | Unitless $[0, 1]$ | User interface control | `SCENARIO_INPUT` |
| **T02** | **Scenario Parsing** | `server.ts:1522-1556`<br>`parseIntensity()` | $I_{\text{raw}}$ | Discrete bins: `LOW` ($<0.3$), `MODERATE` ($<0.6$), `SEVERE` ($<0.85$), `CATASTROPHIC` | Dimensionless | Engineering heuristic | `SCENARIO_MAPPING` |
| **T03** | **Magnitude Derivation** | `universal_earthquake_model.ts:334-339`<br>`generateHazardIntensity()` | `scenario.magnitudeMw` or `normalizedIntensity` | $M_w = 4.80 + I_{\text{norm}} \times 3.20$ | Moment Magnitude ($M_w$) | Scenario scaling linear proxy | `SCENARIO_MAGNITUDE_PROXY` |
| **T04** | **Epicenter & Focal Depth** | `universal_earthquake_model.ts:340-348`<br>`generateHazardIntensity()` | `scenario.epicenter` | Point coordinates $(lat, lon)$; $d_{\text{focal}} = 10.0\text{ km}$ default | Coordinates ($^\circ$), Depth ($\text{km}$) | Synthetic default point | `POINT_SOURCE_ONLY` |
| **T05** | **Rupture Geometry** | `universal_earthquake_model.ts:348` | Scenario fault rupture | **None**. Rupture length $L$, width $W$, strike $\theta$, dip $\delta$, rake $\lambda$ are unmodeled. | $\text{km}$, degrees | Unobserved municipal data | `RUPTURE_GEOMETRY_UNAVAILABLE` |
| **T06** | **Distance Metrics** | `universal_earthquake_model.ts:192-201`<br>`haversineDistanceKm()` | Epicenter $(lat_1, lon_1)$, Segment midpoint $(lat_2, lon_2)$ | $R_{\text{epi}} = 2 R_E \arcsin(\sqrt{\sin^2(\Delta \phi / 2) + \dots})$<br>Code set: $R_{JB} = R_{\text{epi}}$ | Kilometers ($\text{km}$) | Spherical Earth Haversine ($R_E = 6371\text{ km}$) | **FALSE SUBSTITUTION IN V1** ($R_{JB}$ equated to $R_{\text{epi}}$). Remediation: $R_{JB} = \text{NOT\_AVAILABLE}$. |
| **T07** | **Vs30 Estimation** | `universal_earthquake_model.ts:287-324`<br>`estimateVs30()` | `seismicZone`, `riverDistanceMeters`, pavement `surface` | Base: Zone II (620), III (540), IV (340), V (420). River $<2500\text{m} \implies \times (0.65 + 0.35 d/2500)$. Concrete $+40$, Unpaved $-70$. | $\text{m/s}$ | Heuristic craton/alluvium proxy | `ESTIMATED_REGIONAL_PROXY` (Zero borehole measurements). |
| **T08** | **Ground Motion Prediction (PGA)** | `universal_earthquake_model.ts:223-249`<br>`computeGMPE_PGA()` | $M_w$, $R$, $V_{S30}$ | $F_M(M) + F_D(R, M) + F_S(V_{S30})$ (partial BA08 functional form). | $g$ ($1g \approx 9.80665\text{ m/s}^2$) | Boore-Atkinson (2008) partial extraction | `POINT_SOURCE_SEISMIC_PROXY` (Misleadingly labelled full BA08 in v1). |
| **T09** | **Peak Ground Displacement (PGD)** | `universal_earthquake_model.ts:515-519`<br>`evaluateRoadSegment()` | $\text{PGA}_g$, $M_w$ | $PGD_{\text{cm}} = 25 \times (\text{PGA}_g)^{1.5} \times (M_w / 6.0)^2$ | Centimeters ($\text{cm}$) | HAZUS-MH lifelines empirical proxy | `EMPIRICAL_HEURISTIC_PROXY` |
| **T10** | **Structural Pavement Degradation** | `universal_earthquake_model.ts:520-525`<br>`evaluateRoadSegment()` | $\text{PGA}_g$, road age, pavement surface | $z_{\text{collapse}} = \frac{\ln(\text{PGA} / \theta_{\text{pave}})}{\beta}$; $P_{\text{struct}} = \Phi(z_{\text{collapse}})$ | Probability $[0, 1]$ | HAZUS-MH Lifelines Fragility Formulations | `ENGINEERING_HEURISTIC` |
| **T11** | **Building Collapse & Street Debris** | `universal_earthquake_model.ts:530-565`<br>`evaluateRoadSegment()` | $\text{PGA}_g$, street width, building density, height | $P_{\text{bldg}} = \Phi\left(\frac{\ln(\text{PGA} / 0.35)}{0.50}\right)$; $W_{\text{debris}} = 0.40 \cdot H_{\text{bldg}} \cdot P_{\text{bldg}}$ | Meters ($\text{m}$), Probability $[0, 1]$ | Argyroudis et al. (2026) urban debris research | `PHYSICAL_DEBRIS_PROXY` |
| **T12** | **Navigable Clearance & Road Blockage** | `universal_earthquake_model.ts:560-580`<br>`evaluateRoadSegment()` | Road width $W_{\text{road}}$, debris runout $W_{\text{debris}}$ | $\text{Clearance} = W_{\text{road}} - 2 W_{\text{debris}}$. If $\text{Clearance} < 3.0\text{m} \implies \text{BLOCKED}$. | Meters ($\text{m}$), Boolean | Disaster response clearance threshold | `OPERATIONAL_BLOCKAGE_RULE` |
| **T13** | **Empirical Platt Calibration** | `hazard_empirical_calibrator_engine.ts:250-320` | Model intensity $s$, verified post-disaster labels | $P(Y=1 \mid s) = \sigma(0.0100 s + 2.2941)$ | Probability $[0, 1]$ | Platt scaling on 18 verified records (Bhuj, Kashmir, etc.) | `PARTIALLY_CALIBRATED` (N=18 < 50 threshold). |
| **T14** | **Emergency Routing Penalty** | `graph_algorithms.ts:370-440`<br>`calculateRoute()` | Segment damage state, blockage boolean | $C_{\text{edge}} = \text{length} \times (1.0 + \text{damagePenalty} + 100 \times \mathbb{I}_{\text{blocked}})$ | Generalized Cost (m) | Resilient Dijkstra network solver | `NETWORK_ROUTING_HEURISTIC` |

---

## 4. Key Scientific Deficiencies Identified in V1

1. **Misleading BA08 Claim (Part A2)**:
   - *Issue*: `universal_earthquake_model.ts` claimed to implement the Boore & Atkinson (2008) NGA-West1 GMPE (`resilio_universal_earthquake_ba08_debris`).
   - *Forensic Finding*: True BA08 requires:
     a) Finite-fault rupture geometry producing the Joyner-Boore distance $R_{JB}$.
     b) Faulting mechanism categorization: Unspecified ($U$), Strike-Slip ($S$), Normal ($N$), Reverse ($R$). The code hardcoded $U=1$ and omitted $S, N, R$ terms ($e_2, e_3, e_4$).
     c) Non-linear site amplification $F_{\text{NL}}(\text{PGA}_{\text{low}}, V_{S30})$. The code only included linear site amplification $F_{\text{LIN}}$.
     d) Borehole-measured $V_{S30}$. The code used a heuristic based on municipal zones and river proximity.
   - *Verdict*: The implementation is NOT a genuine BA08 GMPE. It is an **Epicentral Point-Source Attenuation Proxy**.

2. **Distance Substitution Error (Part A3)**:
   - *Issue*: Line 348 stated: `const rjbKm = epicentralDistanceKm; // Joyner-Boore surface projection approximation`.
   - *Forensic Finding*: Joyner-Boore distance is the shortest horizontal distance to the vertical projection of the rupture plane. Equating it to point-source epicentral distance conflates a finite-fault dimension with a point.
   - *Verdict*: When fault rupture geometry is unavailable, $R_{JB}$ MUST be reported as `NOT_AVAILABLE`.

3. **Magnitude Provenance Conflation (Part A4)**:
   - *Issue*: The variable was called `magnitudeMw`.
   - *Forensic Finding*: In simulation, $M_w$ was derived purely from a UI slider ($4.8 + 3.2 I_{\text{norm}}$). It was never an observed seismological record from an agency like USGS or NCS.
   - *Verdict*: Must be explicitly categorized as `SCENARIO_MAGNITUDE`.

4. **Vs30 Measurement Exaggeration (Part A5)**:
   - *Issue*: In some UI tooltips and comments, $V_{S30}$ was referenced as a geotechnical parameter without disclosing its derived proxy nature.
   - *Forensic Finding*: $V_{S30}$ is derived from a heuristic based on Indian BIS seismic zones and river proximity ($<2.5\text{km}$).
   - *Verdict*: Provenance must be strictly marked `ESTIMATED_REGIONAL_PROXY`.

5. **Single-Class AUROC Degeneracy (Part A11)**:
   - *Issue*: In Stage R1 evaluation, when the holdout set contained only positive observations (e.g. Sikkim 2011 and Gorkha 2015 holdouts where all inspected road segments suffered damage), the evaluation metric reported `AUROC = 0.5000` or `1.0000`.
   - *Forensic Finding*: When $N_{\text{neg}} = 0$, the ROC curve is mathematically undefined (degenerate denominator $TPR = TP/P$, $FPR = FP/0$).
   - *Verdict*: Must report `AUROC = null` and flag `interpretability: 'NOT_INTERPRETABLE'` with `single_class_holdout: true`.

---

## 5. Required Remediation Actions

1. **Refactor `universal_earthquake_model.ts`**:
   - Change `modelId` from `resilio_universal_earthquake_ba08_debris` to `resilio_point_source_earthquake_proxy_v2`.
   - Rename model references from "BA08 GMPE" to `PointSourceSeismicProxy`.
   - Tag $R_{JB}$ as `NOT_AVAILABLE` and expose `epicentralDistanceKm` and `hypocentralDistanceKm` explicitly.
   - Explicitly tag $V_{S30}$ as `ESTIMATED_REGIONAL_PROXY`.
2. **Update Metric Evaluator in `calibration_metrics.ts`**:
   - Detect single-class holdout sets and set `auroc = null` with `NOT_INTERPRETABLE` status.
   - Attach `SMALL_HOLDOUT_WARNING` when sample size is below threshold ($N < 10$).
3. **Purge Frontend Claims**:
   - Remove "Boore-Atkinson (2008) GMPE" from `MapView.tsx:3458` and replace with "Point-Source Attenuation Proxy + Building Debris Blockage".
   - Update `ScientificStatusBanner.tsx` to reflect honest earthquake status.
