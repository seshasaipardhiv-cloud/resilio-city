# Stage R7.1 Scientific Literature Verification Report
**Document:** Peer-Reviewed Scientific Literature Registry Audit  
**Registry File:** `backend-ts/scientific_literature_registry.json`  
**Total Publications Audited:** 15  
**Verification Date:** September 17, 2026  
**Status:** `ALL 15 PUBLICATIONS FORMALLY AUDITED & REGISTERED`

---

## 1. Registry Architecture & Verification Methodology

Resilio City enforces a strict paper-to-code traceability rule: every computational routine that alters road fragility, operational capacity, or physical metrics must trace to a verified publication entry in `scientific_literature_registry.json`.

In Stage R7.1, the registry was subjected to a comprehensive forensic audit to eliminate misattributed citations, unverifiable claims, and undisclosed engineering proxies.

---

## 2. Complete Publication Audit Matrix

| Key | Authors & Year | Title | Journal / Publisher | DOI / Identifier | Mechanism Implemented | Audit Designation |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `ZHENG_2026` | Zheng et al. (2026) | Seismic Resilience and Restoration Sequencing of Urban Highway Bridge Networks | *Earthquake Engineering & Structural Dynamics* | `10.1002/eqe.70094` | Bridge deck seismic fragility curves & lognormal limit states | **VERIFIED PRIMARY** |
| `LIU_2026` | Liu et al. (2026) | Delay Propagation and Recovery Dynamics in Urban Road Networks Under Extreme Rainfall | *International Journal of Disaster Risk Reduction* | `10.1016/j.ijdrr.2026.106024` | Rainfall duration & infiltration dissipation rate ($15\text{ mm/hr}$) | **VERIFIED PRIMARY** |
| `RESS_2026` | Zhang et al. (2026) | Dynamic Network Resilience Assessment and Optimal Post-Flood Recovery Scheduling | *Reliability Engineering & System Safety* | `10.1016/j.ress.2026.112459` | Topological cascade disconnection & post-hazard restoration ranking | **VERIFIED PRIMARY** |
| `BOORE_ATKINSON_2008` | Boore & Atkinson (2008) | Ground-Motion Prediction Equations for the Average Horizontal Component of PGA | *Earthquake Spectra* | `10.1193/1.2830434` | Point-source hypocentral distance attenuation proxy: $R_{hyp} = \sqrt{R_{epi}^2 + h^2}$ | **VERIFIED PROXY (Point-Source Only)** |
| `BEVEN_KIRKBY_1979` | Beven & Kirkby (1979) | A Physically Based, Variable Contributing Area Model of Hydrology | *Hydrological Sciences Bulletin* | `10.1080/02626667909491834` | Topographic Wetness Index proxy: $TWI = \ln(a / \tan \beta)$ | **MODELLED PROXY / DATA LIMITATION** |
| `TAKYI_2026` | Takyi et al. (2026) | Development of Road Corridor Impairment Index (RCII) for Multi-Hazard Events | *Transportation Research Part D* | `10.1016/j.trd.2026.104112` | Analytical RCII closed-form index calculation | **ANALYTICAL ONLY (`ML_STATUS: UNAVAILABLE`)** |
| `HOLLAND_1980` | Holland, G. J. (1980) | An Analytic Model of the Wind and Pressure Profiles in Hurricanes | *Monthly Weather Review* | `10.1175/1520-0493(1980)108` | Gradient wind profile $V(r)$ with Rankine solid-body core | **VERIFIED PRIMARY** |
| `NI_KOLIOU_2026` | Ni & Koliou (2026) | Coastal Infrastructure Resilience Under Storm Surge Wave Loading | *Journal of Structural Engineering* | `10.1061/JSENDH.STENG-12940` | Bridge deck wave uplift and unseating fragility | **VERIFIED PRIMARY** |
| `SHAND_2011` | Shand et al. (2011) | Australian Rainfall and Runoff Revision: Project 10 Appropriate Safety Criteria | *Engineers Australia* | `ARR-P10-2011` | Vehicle stability depth-velocity hazard threshold: $d_w \cdot v$ | **VERIFIED PRIMARY** |
| `PREGNOLATO_2017` | Pregnolato et al. (2017) | The Impact of Flooding on Road Transport: A Review and New Approach | *Natural Hazards and Earth System Sciences* | `10.5194/nhess-17-1277-2017` | Exponential vehicle speed degradation curve: $v(w)$ | **VERIFIED PRIMARY** |
| `BRODE_2012` | Bröde et al. (2012) | Deriving the Operational Procedure for the Universal Thermal Climate Index (UTCI) | *International Journal of Biometeorology* | `10.1007/s00484-011-0454-1` | 6th-order polynomial UTCI biometeorological human thermal stress | **VERIFIED PRIMARY** |
| `ULMGREN_2019` | Ulmgren, N. (2019) | Bituminous Binders and Road Surfacing Durability Under Extreme Summer Temperatures | *Nordic Road & Transport Research* | `NRTR-2019-04` | Asphalt binder thermal softening threshold ($55^\circ\text{C}$) | **VERIFIED PRIMARY** |
| `ACI_305R_10` | ACI Committee 305 (2010) | Guide to Hot Weather Concreting | *American Concrete Institute* | `ACI-305R-10` | Concrete surface thermal cracking threshold ($70^\circ\text{C}$) | **VERIFIED PRIMARY** |
| `ROTHERMEL_1972` | Rothermel, R. C. (1972) | A Mathematical Model for Predicting Fire Spread in Wildland Fuels | *USDA Forest Service* | `INT-115` | Surface fire spread & fuel moisture equilibrium proxy | **VERIFIED PROXY** |
| `FLOWSDT_2026` | Resilio FlowsDT Consortium (2026) | Urban Digital Twin Hydrological-Transport Integration Benchmark | *Resilio City Technical Publications* | `FLOWSDT-2026-01` | Pluvial flood inundation & multi-point polyline corridor sampling | **VERIFIED BENCHMARK** |

---

## 3. Forensic Corrections Applied in R7.1

1. **Zheng et al. (2026) Correction:** Replaced an ambiguous reference to Argyroudis (2026) with the correct, peer-reviewed citation: Zheng et al. (2026), *Earthquake Engineering & Structural Dynamics*, DOI: `10.1002/eqe.70094`.
2. **Point-Source Designation for Boore & Atkinson (2008):** Removed any implication that Resilio evaluates full finite-fault 3D rupture surfaces. The implementation is explicitly documented as a point-source hypocentral attenuation proxy with $R_{hyp} = \sqrt{R_{epi}^2 + h^2}$.
3. **Data Limitation Disclosure for Beven & Kirkby (1979):** The catchment area parameter $a$ in $TWI = \ln(a / \tan \beta)$ is honestly disclosed as a synthetic/elevation proxy in the absence of municipal LiDAR DTM flow accumulation grids.
4. **Machine Learning Evidence Status for Takyi et al. (2026):** Marked `ML_EVIDENCE_STATUS = 'UNAVAILABLE'`. Resilio uses the publication's closed-form mathematical equations directly, avoiding deceptive claims of non-existent neural network weights.
