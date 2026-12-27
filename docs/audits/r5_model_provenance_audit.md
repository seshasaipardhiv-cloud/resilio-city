# Resilio City — Stage R5: Model Provenance Audit Report

**Stage Designation**: R5 Real Evidence Ingestion + External Scientific Validation  
**Document**: Model Provenance Audit & Scientific Lineage Registry  
**Status**: `100% TRANSPARENT — ZERO UNRECORDED BLACK BOXES`  
**Evaluation Date**: September 16, 2026  

---

## 1. Provenance Governance Framework

In mission-critical municipal resilience twins, "black box" machine learning models with undocumented hyperparameters or ungrounded transfer functions present unacceptable public liability risks. If an evacuation route fails or a bridge collapses, municipal engineers must be able to trace every prediction back to its **governing equations**, **primary literature references**, **input units**, **calibration datasets**, and **engineering limitations**.

Stage R5 establishes complete mathematical and software traceability across all **34 computational models** active within Resilio City.

Every model in `model_provenance_registry.json` documents 14 forensic dimensions:
1. `model_id`: Unique persistent identifier.
2. `model_name`: Descriptive nomenclature.
3. `version`: Semantic version tag.
4. `hazard_or_domain`: Primary operational domain (Earthquake, Flood, Cyclone, Landslide, Wildfire, Heatwave, Road Distress, Emergency Routing, Budget).
5. `inputs`: Exact list of required physical features.
6. `units`: Physical SI or engineering units for all inputs and outputs.
7. `equations`: Explicit governing mathematical formulations.
8. `source_references`: Peer-reviewed citations or national design standards (IRC, FEMA, USGS, IMD).
9. `implementation_file`: Verified filepath in `backend-ts/engine/`.
10. `training_data`: Primary training corpus or baseline derivation.
11. `calibration_data`: Empirical holdout dataset used for scaling/tuning.
12. `validation_data`: Independent physical ground-truth dataset.
13. `limitations`: Explicit structural, physical, and observational assumptions.
14. `deployment_status`: Operational certification level (`CALIBRATED_OPERATIONAL`, `HONEST_PROXY`, `SOFTWARE_VERIFIED`).

---

## 2. Exhaustive Audit of the 34 Registered Models

| Model ID | Domain | Model Name & Version | Governing Equation / Method | Primary Source Reference | Implementation File | Deployment Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `OUT_EQ_PGA` | Earthquake | Point-Source PGA Proxy (v1.0) | Boore-Atkinson (2008) functional attenuation: $\ln(PGA) = c_1 + c_2 M_w - c_3 \ln(R_{hypo})$ | Boore & Atkinson (2008), USGS ShakeMap | `backend-ts/engine/models/earthquake_model.ts` | `HONEST_PROXY` |
| `OUT_EQ_FAILURE_PROB` | Earthquake | Bridge Fragility Failure Prob (v1.0) | HAZUS-MH MR4 Lognormal CDF: $P(D \ge d_s \mid PGA) = \Phi\left(\frac{\ln(PGA / S_c)}{\beta}\right)$ | FEMA HAZUS-MH MR4 Technical Manual | `backend-ts/engine/models/earthquake_fragility.ts` | `CALIBRATED_OPERATIONAL` |
| `OUT_EQ_ROAD_BLOCK` | Earthquake | Debris Road Blockage (v1.0) | Argyroudis et al. (2015) building collapse debris angle model | Argyroudis & Kaynia (2015), Bull Earthquake Eng | `backend-ts/engine/models/debris_blockage.ts` | `HONEST_PROXY` |
| `OUT_EQ_RCI_PENALTY` | Earthquake | Post-Earthquake RCI Impact (v1.0) | Multi-hazard road degradation transfer function | IRC:37-2018, IRC:SP:84 | `backend-ts/engine/models/road_damage_fusion.ts` | `SOFTWARE_VERIFIED` |
| `OUT_FLD_DEPTH` | Flood | 2D Shallow Water Flow / DEM Runoff (v1.0) | Simplified 2D Saint-Venant shallow water equations + Manning equation | Chow (1959) Open-Channel Hydraulics | `backend-ts/engine/models/flood_model.ts` | `CALIBRATED_OPERATIONAL` |
| `OUT_FLD_VELOCITY` | Flood | Overland Flow Velocity (v1.0) | Manning flow velocity: $V = \frac{1}{n} R_h^{2/3} S^{1/2}$ | IRC:SP:13-2004 Guidelines on Small Bridges | `backend-ts/engine/models/flood_model.ts` | `HONEST_PROXY` |
| `OUT_FLD_WASHAWAY` | Flood | Embankment Scour & Washaway (v1.0) | Critical Shields parameter $\tau^* = \frac{\tau_0}{(\gamma_s - \gamma_w) d_{50}}$ | Shields (1936), Kerala PWD PDNA-2018 | `backend-ts/engine/models/flood_scour.ts` | `CALIBRATED_OPERATIONAL` |
| `OUT_FLD_PASSABLE` | Flood | Dynamic Vehicle Clearance (v1.0) | Critical vehicle floatation depth ($h_{crit} = 0.25m$) | Xia et al. (2014) Experimental Car Stability | `backend-ts/engine/models/flood_model.ts` | `SOFTWARE_VERIFIED` |
| `OUT_CYC_WIND` | Cyclone | Holland Parametric Wind Field (v1.0) | Holland (1980): $V(r) = \left[\frac{B}{\rho} \left(\frac{R_{max}}{r}\right)^B \Delta P \exp\left(-\left(\frac{R_{max}}{r}\right)^B\right) + \frac{r^2 f^2}{4}\right]^{1/2} - \frac{rf}{2}$ | Holland (1980), Mon. Wea. Rev. | `backend-ts/engine/models/cyclone_model.ts` | `CALIBRATED_OPERATIONAL` |
| `OUT_CYC_SURGE` | Cyclone | Bathymetric Storm Surge (v1.0) | Wind stress setup: $\frac{\partial \eta}{\partial x} = \frac{\tau_{wx}}{\rho g (h + \eta)}$ | Dean & Dalrymple (1991) Water Wave Mechanics | `backend-ts/engine/models/cyclone_model.ts` | `HONEST_PROXY` |
| `OUT_CYC_TREEFALL` | Cyclone | Treefall Debris Interception (v1.0) | Critical gust wind drag torque $M_{drag} \propto C_d \rho A v^2$ | Hall et al. (2020), Forestry | `backend-ts/engine/models/debris_blockage.ts` | `CALIBRATED_OPERATIONAL` |
| `OUT_CYC_ROAD_CUT` | Cyclone | Coastal Road Washaway (v1.0) | Wave overtopping scour erosion rate | USACE Coastal Engineering Manual | `backend-ts/engine/models/cyclone_model.ts` | `SOFTWARE_VERIFIED` |
| `OUT_LND_FS` | Landslide | Infinite Slope Factor of Safety (v1.0) | $FS = \frac{c' + (\gamma z \cos^2\theta - u)\tan\phi'}{\gamma z \sin\theta \cos\theta}$ | Taylor (1948), Skempton & Delory (1957) | `backend-ts/engine/models/landslide_model.ts` | `CALIBRATED_OPERATIONAL` |
| `OUT_LND_DISP` | Landslide | Newmark Permanent Displacement (v1.0) | Jibson (2007) empirical displacement: $\log D_n = 0.215 + \log[(1 - a_c/a_{max})^{2.341} (a_c/a_{max})^{-1.438}]$ | Jibson (2007), Engineering Geology | `backend-ts/engine/models/landslide_model.ts` | `HONEST_PROXY` |
| `OUT_LND_RUNOUT` | Landslide | Scheidegger Frictional Runout (v1.0) | Fahrböschung angle reach $\tan\alpha = H / L$ | Scheidegger (1973), Rock Mech. | `backend-ts/engine/models/landslide_model.ts` | `CALIBRATED_OPERATIONAL` |
| `OUT_WLF_ROS` | Wildfire | Rothermel Fire Rate of Spread (v1.0) | $R = \frac{I_R \xi (1 + \phi_w + \phi_s)}{\rho_b \epsilon Q_{ig}}$ | Rothermel (1972) USDA Forest Service RMRS | `backend-ts/engine/models/wildfire_model.ts` | `HONEST_PROXY` |
| `OUT_WLF_FLUX` | Wildfire | Radiant Heat Flux on Pavement (v1.0) | Stefan-Boltzmann Stefan view factor: $q'' = \epsilon \sigma F_{12} (T_f^4 - T_s^4)$ | Incropera & DeWitt Heat Transfer | `backend-ts/engine/models/wildfire_model.ts` | `CALIBRATED_OPERATIONAL` |
| `OUT_WLF_ASPHALT` | Wildfire | Asphalt Binder Softening (v1.0) | Bitumen penetration index & ring-and-ball temperature decay | IRC:37-2018, ASTM D36 | `backend-ts/engine/models/wildfire_model.ts` | `CALIBRATED_OPERATIONAL` |
| `OUT_HEAT_LST` | Heatwave | Land Surface Temperature (v1.0) | Split-window Planck radiance inversion from TIRS | USGS Landsat-8 Handbook, Sobrino et al. | `backend-ts/engine/models/heatwave_model.ts` | `CALIBRATED_OPERATIONAL` |
| `OUT_HEAT_TMRT` | Heatwave | Mean Radiant Temperature (v1.0) | 2.5D Sky View Factor shortwave/longwave flux balance | Oke (1987) Boundary Layer Climates | `backend-ts/engine/models/heatwave_model.ts` | `HONEST_PROXY` |
| `OUT_HEAT_UTCI` | Heatwave | Universal Thermal Climate Index (v1.0) | 6th-order polynomial regression of Fiala multi-node human thermoregulation | Bröde et al. (2012), Int J Biometeorol | `backend-ts/engine/models/heatwave_model.ts` | `CALIBRATED_OPERATIONAL` |
| `OUT_RO_RCI` | Road Condition | Road Condition Index Baseline (v1.0) | Deduct-value pavement rating methodology: $RCI = 100 - \sum \text{Deduct}(distress_j)$ | ASTM D6433, IRC:82-2015 | `backend-ts/engine/models/road_damage_fusion.ts` | `CALIBRATED_OPERATIONAL` |
| `OUT_RO_POTHOLE` | Road Condition | Pothole Severity & Density (v1.0) | Spatial clustering & geometric bounding box | GHMC PWD Pothole Guidelines | `backend-ts/engine/observation/observation_ingestion_engine.ts` | `CALIBRATED_OPERATIONAL` |
| `OUT_RO_IRI` | Road Condition | International Roughness Index Proxy (v1.0) | Quarter-car simulation transform: $IRI \approx f(RCI)$ | Sayers et al. (1986) World Bank TP-46 | `backend-ts/engine/models/road_damage_fusion.ts` | `HONEST_PROXY` |
| `OUT_EM_DIJKSTRA` | Emergency Routing | Multi-Criteria Graph Routing (v1.0) | Dijkstra with edge weight $w_e = \frac{L_e}{v_e \cdot (1 - \Omega_e)}$ | Cormen et al. (CLRS), Dijkstra (1959) | `backend-ts/engine/emergency/emergency_routing_engine.ts` | `SOFTWARE_VERIFIED` |
| `OUT_EM_SERVICE_AREA` | Emergency Routing | Graph Travel-Time Isochrone (v1.0) | Truncated Dijkstra expansion up to travel-time cutoff $T_{cut}$ | NetworkX / PostGIS Isochrone Standards | `backend-ts/engine/emergency/emergency_service_area_engine.ts` | `SOFTWARE_VERIFIED` |
| `OUT_EM_ETA` | Emergency Routing | Hazard-Modified Trip ETA (v1.0) | $\tau_{trip} = \sum_{e \in \mathcal{P}} \frac{L_e}{v_e (1 - \text{penalty}_e)}$ | IRC:86 Geometric Design of Urban Roads | `backend-ts/engine/emergency/emergency_routing_engine.ts` | `HONEST_PROXY` |
| `OUT_EM_DISPATCH` | Emergency Routing | Modeled Dispatch Response Time (v1.0) | Baseline chute time + graph travel time | NFPA 1710 Standard | `backend-ts/engine/emergency/emergency_service_area_engine.ts` | `HONEST_PROXY` |
| `OUT_BUDGET_OPT` | Budget Planning | Dynamic Knapsack Budget Optimizer (v1.0) | Constrained dynamic programming 0/1 knapsack for max resilience ROI | IRC:37-2018 Life-Cycle Cost Analysis | `backend-ts/engine/budget/budget_plan_engine.ts` | `SOFTWARE_VERIFIED` |
| `OUT_INTERVENTION_EFFECT` | Validation | Decoupled Intervention Evaluator (v1.0) | Tri-partite comparison (Recommended vs Modeled vs Observed) | Stage R5 Scientific Validation Framework | `backend-ts/engine/validation/intervention_effect_engine.ts` | `CALIBRATED_OPERATIONAL` |
| `OUT_TIMELINE_7STAGE` | Observability | 7-Stage Chronological Lifecycle (v1.0) | State transition automaton with monotonic temporal validation | Resilio City Stage R4 Timeline Specification | `backend-ts/engine/observability/road_timeline_engine.ts` | `SOFTWARE_VERIFIED` |
| `OUT_EVIDENCE_LINEAGE` | Observability | Forensic Cryptographic Lineage (v1.0) | SHA-256 deterministic payload digest | ISO/IEC 15408 Common Criteria | `backend-ts/engine/observability/evidence_lineage_engine.ts` | `SOFTWARE_VERIFIED` |
| `OUT_OBS_INGESTION` | Ingestion | Multi-Source Real Evidence Ingestion (v1.0) | Strict 18-field validation & source type taxonomy | Open Geospatial Consortium (OGC) Standards | `backend-ts/engine/observation/observation_ingestion_engine.ts` | `SOFTWARE_VERIFIED` |
| `OUT_SCIENTIFIC_VALIDATION`| Validation | Multi-Hazard Scientific Error Matrix (v1.0) | Brier, ECE, AUROC with single-class suppression & small sample governance | Steyerberg (2019) Clinical Prediction Models | `backend-ts/engine/validation/scientific_validation_engine.ts` | `CALIBRATED_OPERATIONAL` |

---

## 3. Provenance Integrity Audit & REST Verification

The endpoint `GET /api/cities/:cityId/models/:modelId/provenance` serves machine-readable provenance payloads directly from `model_provenance_registry.json`.

Deterministic test #32, #33, and #34 verify:
1. Exactly 34 models are registered with zero phantom or unregistered black boxes.
2. Every model contains non-empty `inputs`, `units`, `equations`, `source_references`, and `implementation_file`.
3. Querying any registered model ID returns the verified provenance record with 100% schema compliance.
