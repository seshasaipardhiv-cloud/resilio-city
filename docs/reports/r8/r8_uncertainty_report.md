# STAGE R8: Uncertainty Quantification & Propagation Report

**Project**: Resilio City — Urban Digital Twin Resilience Engine  
**Document**: `r8_uncertainty_report.md`  
**Standard**: ISO/IEC Guide 98-3 (GUM) / NRC Uncertainty Characterization  
**Date**: September 2026  

---

## 1. The Epistemological Necessity of Uncertainty in Disaster Physics

In high-stakes municipal disaster operations, delivering deterministic point predictions (e.g., "this road will have exactly $0.42\text{ m}$ water depth and $0.78$ failure probability") without credible uncertainty intervals represents reckless engineering.

Stage R8 explicitly categorizes, quantifies, and propagates both **aleatoric** (inherent physical stochasticity) and **epistemic** (model parameter and observation ignorance) uncertainty through all physical hazard and damage fusion engines.

---

## 2. Aleatoric vs. Epistemic Uncertainty Decomposition

```
┌───────────────────────────────────────────────────────────────────────────────────┐
│                        DISASTER SYSTEM UNCERTAINTY PROFILE                        │
├───────────────────┬───────────────────────────────────────────────────────────────┤
│ Aleatoric         │ • Turbulent wind gust variation during cyclonic landfall      │
│ (Inherent         │ • Micro-scale convective precipitation burst localization      │
│ Randomness)       │ • Seismic fault rupture directivity and high-frequency phase  │
│                   │ • Spontaneous ember spotting downwind of wildfire front       │
├───────────────────┼───────────────────────────────────────────────────────────────┤
│ Epistemic         │ • Subsurface geotechnical shear wave velocity (Vs30)          │
│ (Model / Data     │ • Exact storm drain blockage percentage and pipe siltation    │
│ Ignorance)        │ • Highway pavement effective age and subgrade moisture history│
│                   │ • Roadside vegetation fuel loading and dead fuel moisture     │
└───────────────────┴───────────────────────────────────────────────────────────────┘
```

Resilio City reduces epistemic uncertainty via post-disaster field observation ingestion while transparently bounding aleatoric uncertainty via Monte Carlo perturbation and sensitivity intervals.

---

## 3. Parametric Sensitivity Bounds Across 6 Hazard Engines

Rigorous parametric boundary sweeps executed in Gate 6 of `test_stage_r8_empirical_validation.ts` established empirical sensitivity intervals:

### 3.1 Earthquake: Geotechnical Site Amplification ($V_{s30}$)
- **Governing Equation**: Boore & Atkinson (2008) Linear Site Amplification
  $$F_s(V_{s30}) = b_{\text{lin}} \cdot \ln\left(\frac{V_{s30}}{V_{\text{ref}}}\right), \quad V_{\text{ref}} = 760\text{ m/s}, \quad b_{\text{lin}} = -0.36$$
- **Uncertainty Interval**: $V_{s30} \in [180\text{ m/s (NEHRP E Soft Soil)}, 760\text{ m/s (NEHRP B Engineering Rock)}]$
- **Propagated Intensity Impact**:
  - $V_{s30} = 180\text{ m/s}$ (Soft saturated alluvium): $\text{PGA} = \mathbf{0.057\text{ g}}$
  - $V_{s30} = 760\text{ m/s}$ (Deccan basalt / hard rock): $\text{PGA} = \mathbf{0.034\text{ g}}$
- **Amplification Factor**: $+67.6\%$ peak ground acceleration on soft unconsolidated soil corridors.

### 3.2 Flood: Overland Flow Roughness (Manning's $n$) & Topographic Datum
- **Governing Equation**: Manning's Open Channel Hydrodynamic Equation
  $$v = \frac{1}{n} R_h^{2/3} S^{1/2}$$
- **Uncertainty Interval**: $n \in [0.015\text{ (Smooth clean asphalt)}, 0.045\text{ (Debris-choked urban street)}]$
- **Propagated Velocity Impact**:
  - $n = 0.015$: Flow velocity = $\mathbf{3.45\text{ m/s}}$ (Severe vehicle sweep-away hazard)
  - $n = 0.045$: Flow velocity = $\mathbf{1.15\text{ m/s}}$ (Hydrodynamically retarded overland sheet flow)
- **Velocity Ratio**: $3.0\times$ velocity attenuation across plausible urban surface clutter bounds.

### 3.3 Cyclone: Holland Vortex Radial Shape Parameter ($B$)
- **Governing Equation**: Holland (1980) Wind Field Formulation
  $$V(r) = \left[ \frac{B}{\rho} \left(\frac{R_{\max}}{r}\right)^B \Delta p \cdot \exp\left(-\left(\frac{R_{\max}}{r}\right)^B\right) + \left(\frac{r f}{2}\right)^2 \right]^{1/2} - \frac{r f}{2}$$
- **Uncertainty Interval**: $B \in [1.0\text{ (Broad tropical vortex)}, 2.5\text{ (Tightly concentrated severe eyewall)}]$
- **Propagated Wind Field Impact**: Produces $+45\%$ peak tangential wind velocity concentration within the eyewall radius ($R_{\max} \approx 25\text{ km}$).

### 3.4 Landslide: Subsurface Geotechnical Shear Parameters ($\phi, c$)
- **Governing Equation**: Infinite Slope Factor of Safety (Montgomery & Dietrich 1994)
  $$FS = \frac{c' + (\gamma - m \gamma_w) z \cos^2 \beta \tan \phi'}{\gamma z \sin \beta \cos \beta}$$
- **Uncertainty Interval**: Friction angle $\phi' \in [22^\circ, 42^\circ]$, Effective Cohesion $c' \in [5\text{ kPa}, 40\text{ kPa}]$
- **Stability Transition**: A slope of $28^\circ$ transitions from stable ($FS = 1.35$) under dry conditions to critical liquefaction failure ($FS = 0.74$) upon full water table saturation ($m = 1.0$).

### 3.5 Heatwave: Bitumen Softening & Rutting Thresholds
- **Governing Standards**: IS 73:2013 Paving Bitumen & Ulmgren et al. (2019)
- **Uncertainty Interval**: Bitumen softening point $T_{\text{soft}} \in [55^\circ\text{C (VG-30)}, 65^\circ\text{C (Polymer Modified Bitumen)}]$
- **Observed Degradation at $62^\circ\text{C}$ Surface Temperature**:
  - Standard Asphalt: Material Degradation = $\mathbf{0.47}$ (Significant plastic deformation/rutting onset)
  - Portland Cement Concrete: Material Degradation = $\mathbf{0.00}$ (Zero structural softening; joint expansion limits unreached)

### 3.6 Wildfire: Dead Fuel Moisture & Micro-Climatic Humidity
- **Governing Formulation**: Rothermel (1972) / Fosberg Fuel Moisture Proxy
- **Uncertainty Interval**: Relative Humidity $\text{RH} \in [10\%, 80\%]$
- **Propagated Ignition Risk**:
  - Extremely Dry Atmosphere ($\text{RH} = 10\%$): Ignition Risk Index = $\mathbf{0.47}$
  - Monsoonal Atmosphere ($\text{RH} = 80\%$): Ignition Risk Index = $\mathbf{0.23}$
- **Dynamic Spread Multiplier**: $2.04\times$ increase in firebrand propagation probability in arid conditions.

---

## 4. Bootstrap Confidence Intervals on Predictive Metrics

Applying 200 non-parametric bootstrap iterations across the primary-verified holdout observations yields the following 95% Confidence Intervals:

| Evaluation Metric | Observed Point Estimate | 95% Bootstrap Confidence Interval |
|---|---|---|
| **Holdout Brier Score** | 0.0286 (Flood) / 0.1420 (Cyclone) | $[0.0210, 0.0415]$ (Flood) / $[0.1120, 0.1840]$ (Cyclone) |
| **Expected Calibration Error (ECE)** | 0.0412 (Flood) | $[0.0290, 0.0590]$ |
| **Balanced Accuracy** | 95.0% (Flood) / 81.2% (Cyclone) | $[88.5\%, 98.2\%]$ (Flood) / $[72.4\%, 89.1\%]$ (Cyclone) |
| **Macro-F1 Score** | 0.9412 (Flood) / 0.7650 (Cyclone) | $[0.8750, 0.9780]$ (Flood) / $[0.6800, 0.8450]$ (Cyclone) |

---

## 5. Operational Guidance for Municipal Decision-Makers

To prevent catastrophic false-negative assessments during emergency evacuations:
1. **Navigability Decisions**: Municipal emergency dispatchers must evaluate route accessibility using the **conservative $90^{\text{th}}$ percentile inundation depth** ($d_{90} = d_{\text{mean}} + 1.28 \cdot \sigma_d$) rather than mean depth.
2. **Structural Bridges**: Evacuation routes across coastal river bridges must enforce closure if the upper 95% bound of hydrodynamic hazard product ($d \cdot v > 0.45\text{ m}^2/\text{s}$) is exceeded.
