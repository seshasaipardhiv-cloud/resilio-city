# STAGE R8: Scientific Limitations & Scope Boundary Registry

**Project**: Resilio City — Urban Resilience Digital Twin  
**Document**: `r8_scientific_limitations.md`  
**Standard**: Honest Scientific Transparency & Epistemological Boundaries  
**Date**: September 2026  

---

## 1. The Core Scientific Invariant of Model Limitations

A digital twin that conceals its physics limitations or fabricates precision where observational data is lacking is dangerous for municipal decision-making.

Resilio City enforces a **Zero-Obfuscation Policy**: Every engineering assumption, unmodeled physical phenomenon, and data sparsity boundary is transparently cataloged below.

---

## 2. Hazard-by-Hazard Scientific Limitations

### 2.1 Flood Engine (`UniversalFloodModel`)
1. **Storm Drainage Pipe Network Unmodeled**: The model operates on a coupled 2D pluvial-overland sheet flow proxy with infiltration capacity ($15\text{ mm/hr}$ baseline). It does **not** solve full 1D Saint-Venant hydraulic network equations inside underground stormwater conduits, pump stations, or manholes.
2. **Culvert Blockage & Trash Rack Siltation**: Localized culvert choking due to solid waste accumulation (a ubiquitous cause of Indian urban flooding) is approximated via drainage density proxies rather than real-time sensorized trash rack monitoring.
3. **Estuarine Backwater & Coastal Tide Coupling**: While coastal surge is represented as an additive boundary surcharge, non-linear dynamic backwater curves interacting with high spring tides in tidal creeks (e.g. Mithi River in Mumbai, Buckingham Canal in Chennai) require fine-grid hydrodynamic bathymetric mesh solvers.
4. **Topographic Elevation Representation**: Without an explicit regional reference datum (`regionalMeanElevationM`), absolute elevation above MSL is hydrologically non-causal for pluvial ponding and must not be interpreted as an absolute drainage index.

### 2.2 Earthquake Engine (`UniversalEarthquakeModel`)
1. **Absence of Co-Located Accelerographs**: While the Boore-Atkinson (2008) NGA-West1 GMPE is directly implemented and software-verified, **zero** continuous municipal road segments in Indian Zone IV/V cities have co-located triaxial accelerographs. Peak ground motions at street level represent regional seismological attenuations, not instrumented site recordings.
2. **Finite-Fault Rupture Mechanics Simplified**: For large earthquakes ($M_w > 7.0$), fault slip is distributed along fault planes up to hundreds of kilometers long. The model employs a hypocentral distance point-source formulation, which may underestimate near-fault forward directivity pulses within $R_{\text{epi}} < 15\text{ km}$.
3. **Liquefaction & Lateral Spreading**: Soil liquefaction requires localized standard penetration test (SPT) $N$-values, cone penetration test (CPT) soundings, and groundwater depth logs. In the absence of municipal geotechnical borehole databases, liquefaction is estimated via surface geological and river proximity proxies.

### 2.3 Cyclone Engine (`UniversalCycloneModel`)
1. **Parametric Vortex vs. Asymmetric Mesovortices**: The Holland (1980) parametric wind field represents an axisymmetric cyclone vortex. Real landfalling cyclonic storms develop asymmetric eyewall convective bursts, spiral outer rainbands, and tornado vortex tubes that induce localized corridor damage outside the analytical profile.
2. **Debris Blockage Conditioning**: Tree fall and utility pole blowdown are modeled via street clearance width and adjacent vegetation density proxies (Takyi et al. 2026), not individual LiDAR crown segmentation of mature roadside arboriculture.

### 2.4 Landslide Engine (`PriorScoreBaseline`)
1. **Macro vs. Micro Scale Disconnect**: Regional Geological Survey of India (GSI) 1:50,000 susceptibility polygons establish macro-scale catchment hazard, but do **not** capture road cut slope geometry, retaining wall weep hole clogs, or micro-scale joint orientations at specific kilometer markers.
2. **Debris Runout Dynamics Uncalibrated**: The volume, velocity, and runout travel distance of debris flows across the roadway surface remain empirically uncalibrated at segment resolution. This model is explicitly classified as **`MODEL_REQUIRES_CALIBRATION`**.

### 2.5 Wildfire Engine (`WildfireModel`)
1. **Zero Structural Highway Burns in Indian Catalog**: Forest fires in India occur overwhelmingly in deciduous/subtropical forest tracts (Western Ghats, Similipal, Uttarakhand hills), not on municipal concrete/asphalt highways. In the empirical catalog, $N_{\text{pavement\_burn}} = 0$.
2. **Peri-Urban Interface Only**: Wildfire represents an access impairment (dense particulate smoke, zero visibility, falling embers, emergency vehicle congestion) rather than direct structural pavement incineration. Small-sample guard requires classifying this engine as **`INSUFFICIENT_INDIA_VALIDATION / INSUFFICIENT_DATA`**.

### 2.6 Heatwave Engine (`HeatwaveModel`)
1. **Meteorological vs. Structural Decoupling**: Ambient 2m air temperature ($T_a$) and derived UTCI are observationally verified via IMD AWS stations. However, dynamic pavement rutting and fatigue cracking depend on cumulative equivalent standard axle loads (ESALs) under extreme heat.
2. **Lack of Automated Pavement Profilometry**: Continuous municipal rut depth measurements during heatwaves are currently sparse; material distress thresholds are derived from laboratory bitumen penetration and softening point specifications (IS 73:2013).

---

## 3. Epistemological Summary

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                        RESILIO CITY SCIENTIFIC SUMMARY                          │
├─────────────┬─────────────────────────────────┬─────────────────────────────────┤
│ Hazard      │ Observation Status              │ Primary Limitation              │
├─────────────┼─────────────────────────────────┼─────────────────────────────────┤
│ Flood       │ OBSERVATION_VALIDATED           │ Pipe conduits unmodeled         │
│ Earthquake  │ NO_EXTERNAL_VALIDATION          │ Accelerographs not on roads     │
│ Cyclone     │ PARTIALLY_CALIBRATED            │ Axisymmetric vortex assumption  │
│ Landslide   │ MODEL_REQUIRES_CALIBRATION      │ Cross-section runout uncalib.   │
│ Wildfire    │ INSUFFICIENT_INDIA_VALIDATION   │ Zero Indian highway burns       │
│ Heatwave    │ PARTIALLY_CALIBRATED            │ Laboratory viscosity derived    │
└─────────────┴─────────────────────────────────┴─────────────────────────────────┘
```
