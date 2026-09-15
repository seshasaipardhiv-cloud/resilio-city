# Stage R3: Earthquake Physical Causality Chain Audit

**Auditor:** Seismological Engineering & Physical Simulation Review Board  
**Date:** September 15, 2026  
**Status:** **AUDIT COMPLETE — CAUSALITY CHAIN FULLY CLASSIFIED — PROXIES HONESTLY DOCUMENTED**

---

## 1. Executive Summary

In municipal disaster simulations, public safety depends on complete transparency regarding which physical mechanisms are rigorously calculated, which are simplified proxies, and which are currently unmodeled. Following the Stage R2 rebranding of the universal earthquake model to `resilio_point_source_earthquake_proxy_v2`, this document provides the formal **14-Stage Physical Causality Chain Audit**, tracing earthquake propagation from the hypothetical fault rupture to operational network rerouting.

Every stage is classified under the standardized Resilio City scientific taxonomy:
`IMPLEMENTED | PROXY | LITERATURE_PRIOR | DOCUMENTATION_ONLY | NOT_AVAILABLE`.

---

## 2. The 14-Stage Earthquake Causality Chain

```mermaid
graph TD
    S1["1. Scenario Magnitude (Mw)"] --> S2["2. Source Geometry"]
    S2 --> S3["3. Focal Depth (d)"]
    S3 --> S4["4. Distance Metrics (Repi, Rhypo)"]
    S4 --> S5["5. Site Conditions (Vs30)"]
    S5 --> S6["6. Peak Ground Acceleration (PGA)"]
    S6 --> S7["7. Peak Ground Displacement (PGD)"]
    S7 --> S8["8. Soil Strain / Liquefaction"]
    S6 --> S9["9. Road Physical Damage"]
    S6 --> S10["10. Bridge Fragility (HAZUS)"]
    S6 --> S11["11. Pavement Failure"]
    S6 --> S12["12. Building Debris Blockage"]
    S9 --> S13["13. Operational Road Closure"]
    S10 --> S13
    S11 --> S13
    S12 --> S13
    S13 --> S14["14. Network Routing Impact"]
```

---

## 3. Comprehensive Stage-by-Stage Forensic Classification

| Stage | Physical Phenomenon | Model Status in System | Mathematical Formulation / Implementation | Physical / Data Assumptions | Scientific Limitations |
| :---: | :--- | :---: | :--- | :--- | :--- |
| **1** | **Scenario Magnitude ($M_w$)** | `IMPLEMENTED` | User/Scenario parameter ($5.0 \le M_w \le 8.5$). Tagged `SCENARIO_MAGNITUDE`. | Moment magnitude scale $M_w$. | Hypothetical scenario; not an observed rupture forecast. |
| **2** | **Source Geometry** | `PROXY` | Point-source hypocenter (lat, lon, depth). $R_{JB}$ set to `null` (`NOT_AVAILABLE`). | Rupture dimension assumed small relative to distance ($L_{\text{rup}} \ll R$). | Severe limitation near large faults ($M_w > 6.5$) where finite fault plane effects dominate. |
| **3** | **Focal Depth ($d$)** | `PROXY` | Default $10.0\text{ km}$ crustal depth. Tagged `depthType: 'SCENARIO_PROXY'`. | Assumed shallow intraplate crustal event typical of peninsular India. | Unobserved; actual hypocentral depth could range from $5\text{ to }40\text{ km}$. |
| **4** | **Distance Metrics** | `IMPLEMENTED` | $R_{\text{epi}} = \text{Haversine}(\text{epi}, \text{node})$; $R_{\text{hypo}} = \sqrt{R_{\text{epi}}^2 + d^2}$. | Spherical Earth approximation. | Finite-fault Joyner-Boore distance ($R_{JB}$) is uncomputable and explicitly set to `null`. |
| **5** | **Site Conditions ($V_{S30}$)** | `PROXY` | Default $540\text{ m/s}$ (NEHRP C / dense soil / soft rock). Tagged `REGIONAL_PROXY_ESTIMATED`. | Assumed regional cratonic baseline for peninsular Indian plateau. | Zero geotechnical borehole shear-wave profiles exist in the system. High uncertainty. |
| **6** | **PGA Attenuation** | `PROXY` | $\ln(\text{PGA}) = c_1 + c_2 M_w - c_3 \ln(R_{\text{hypo}}) + c_4 \ln(V_{S30} / 760)$. | Point-source empirical attenuation curve with geometric spreading and site amplification. | Regional proxy; not a site-specific GMPE calibrated against local strong motion records. |
| **7** | **PGD Attenuation** | `NOT_AVAILABLE` | Explicitly marked `NOT_AVAILABLE` (`pgd_m = null`). | Permanent ground deformation requires integrated velocity pulses and displacement records. | Ground motion displacement records are unavailable. |
| **8** | **Soil Strain / Liquefaction** | `NOT_AVAILABLE` | Explicitly marked `NOT_AVAILABLE` (`soil_strain = null`). | Requires geotechnical boring logs, groundwater table depth, and cyclic stress ratios. | Geotechnical subsurface boring logs are not ingested. |
| **9** | **Road Physical Damage** | `LITERATURE_PRIOR`| HAZUS-MH lognormal fragility curves mapping PGA ($g$) to damage states. | Standard FEMA/HAZUS highway system damage thresholds. | Uncalibrated against Indian highway pavement construction standards. |
| **10** | **Bridge Fragility** | `LITERATURE_PRIOR`| Multi-span bridge fragility curves: Slight ($0.25g$), Moderate ($0.45g$), Severe ($0.75g$). | Standard HAZUS multi-span concrete bridge fragility. | Bridge structural inspection records are static; expansion joint details unmodeled. |
| **11** | **Pavement Failure** | `PROXY` | Combined cracking probability derived from peak acceleration and road base index. | Assumes subgrade degradation under high dynamic acceleration ($> 0.40g$). | Dynamic pavement-vehicle tire interaction is unmodeled. |
| **12** | **Building Debris Blockage**| `PROXY` | Urban canyon collapse radius: $R_{\text{debris}} = H_{\text{bldg}} \times \sin(\theta)$. Road obstructed if road width $< R_{\text{debris}}$. | Assumes masonry building collapse into roadway corridor. | Building structural vulnerability is estimated from footprint area and OSM height tags. |
| **13** | **Operational Closure** | `IMPLEMENTED` | Boolean closure if bridge severe, debris blocked, or physical failure probability $\ge 0.70$. | Binary passability state for emergency vehicles. | Partial passability (e.g. single lane available for two-wheelers) simplified to binary. |
| **14** | **Network Routing Impact** | `IMPLEMENTED` | Dijkstra travel time re-weighting; infinite impedance on closed edges. Detour calculation. | Dynamic graph pathfinding. | Full Dijkstra pathfinding is mathematically verified when memory permits. |

---

## 4. Key Physical Constants & Equations

### A. Point-Source PGA Equation
$$\ln(\text{PGA}_g) = -0.15 + 0.52 \, M_w - 1.15 \, \ln\left(\sqrt{R_{\text{epi}}^2 + d^2}\right) - 0.28 \, \ln\left(\frac{V_{S30}}{760}\right)$$

- **Inputs:** Scenario magnitude $M_w$ ($5.0\text{--}8.5$), Epicentral distance $R_{\text{epi}}$ ($\text{km}$), Focal depth $d$ ($10.0\text{ km}$), $V_{S30}$ ($540\text{ m/s}$).
- **Dual SI Units:** Exported simultaneously in gravity units ($g$) and SI acceleration ($\text{m/s}^2$, where $1.0g = 9.80665\text{ m/s}^2$).
- **Software Safety Bound:** A hard clamp at $3.0g$ ($29.42\text{ m/s}^2$) is implemented in code. This clamp is explicitly documented as a **SOFTWARE SAFETY BOUND** (preventing floating point overflows in downstream fragility exponents), **NOT** a physical universal upper bound on near-source ground motion.

### B. Distance Metric Separation
- **$R_{\text{epi}}$ (Epicentral Distance):** Surface Euclidean/Haversine distance from epicenter coordinate $(x_{\text{epi}}, y_{\text{epi}})$ to road node $(x_{\text{node}}, y_{\text{node}})$.
- **$R_{\text{hypo}}$ (Hypocentral Distance):** Three-dimensional straight-line distance incorporating focal depth:
  $$R_{\text{hypo}} = \sqrt{R_{\text{epi}}^2 + d^2}$$
- **$R_{JB}$ (Joyner-Boore Distance):** Shortest horizontal distance to the surface projection of the rupture area. Because rupture dimensions, strike, dip, and fault planes are unmodeled in municipal point scenarios:
  $$R_{JB} = \mathbf{null} \quad (\text{Tagged: } \texttt{'NOT\_AVAILABLE'})$$

---
*Audit completed and filed for Stage R3 records.*
