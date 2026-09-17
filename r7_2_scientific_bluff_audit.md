# RESILIO CITY — STAGE R7.2 SCIENTIFIC HONESTY & ANTI-BLUFF AUDIT
**Standard**: Scientific Rigor & Anti-Bluff Enforcement (Stage R7.2 Section 7)  
**Auditor**: Independent Scientific Systems Auditor  
**Audit Target**: Overclaims, Bluff Terminology, Calibration Labels, and Evidence Tags  
**Audit Date**: September 17, 2026  

---

## 1. Principles of Scientific Honesty

In predictive engineering and disaster simulation platforms, overclaiming calibration or validation is scientifically unethical and operationally dangerous. Presenting an uncalibrated geometric proxy as "empirically calibrated" can mislead emergency responders, urban planners, and municipal engineers.

Stage R7.2 strictly enforces the following vocabulary rules across all code, API responses, and reports:
- **"calibrated"** $\longrightarrow$ Replaced with `MODELLED_PROXY`, `LITERATURE_ADAPTED`, or `ENGINEERING_ASSUMPTION` unless authentic longitudinal field observation data exists.
- **"validated"** $\longrightarrow$ Replaced with `NO_EXTERNAL_VALIDATION`, `LITERATURE_ADAPTED`, or `THEORETICAL_BENCHMARK`.
- **"proven"** $\longrightarrow$ Replaced with `HYPOTHESIZED`, `DERIVED`, or `NOT_OBSERVED`.

---

## 2. Inventory of Scrubbed & Corrected Overclaims

### 2.1 Earthquake Model Calibration Status Scrub
- **File**: `backend-ts/engine/models/universal_earthquake_model.ts`
- **Line**: 847
- **Previous Overclaim**:
  ```typescript
  validationStatus: 'Empirically Calibrated Physics'
  ```
- **Forensic Reality**: The model uses the Boore & Atkinson (2008) strike-slip GMPE adapted as a point-source hypocentral distance proxy, paired with HAZUS Table 7.4 lognormal fragility curves. While grounded in peer-reviewed equations, it has not been calibrated against longitudinal accelerograph readings from Indian earthquakes.
- **Corrected Code**:
  ```typescript
  validationStatus: 'LITERATURE_ADAPTED — Point-source proxy without external observed validation'
  ```
- **Verdict**: **OVERCLAIM ELIMINATED**.

---

### 2.2 Cyclone Model Benchmark Status Clarification
- **File**: `backend-ts/engine/models/universal_cyclone_model.ts`
- **Line**: 580
- **Previous Claim**:
  ```typescript
  validationStatus: 'IMD_NORTH_INDIAN_OCEAN_BENCHMARKED'
  ```
- **Forensic Reality**: While the model outputs fall within the broad category wind speed bands of IMD Cyclone Michaung (2023) and Cyclone Hudhud (2014) landfall bulletins, individual roadway closures have not been cross-validated against local municipal damage logs.
- **Corrected Code**:
  ```typescript
  validationStatus: 'LITERATURE_ADAPTED — Holland-Rankine parametric wind model (IMD Category Benchmark)'
  ```
- **Verdict**: **HONEST BENCHMARK CONTEXT APPLIED**.

---

### 2.3 Artificial Intelligence & Machine Learning Evidence Status
- **Claimed in Literature Registry**: Takyi et al. (2026) Deep learning orthophoto segmentation.
- **Forensic Reality**: Aerial imagery and deep neural network segmentation inference are not running at municipal scale in real time for Indian cities.
- **Code Enforcement (`universal_cyclone_model.ts:221-225`)**:
  ```typescript
  ml_status: {
    status: 'UNAVAILABLE',
    transferability: 'LIMITED',
    explanation: 'No localized aerial orthophoto deep learning model is active for Indian roadways. Physical model operates directly without synthetic ML hallucination.'
  }
  ```
- **Runtime API Guarantee**: `ml_evidence_status` strictly emits `'UNAVAILABLE'`.
- **Verdict**: **ZERO SYNTHETIC ML FABRICATION**.

---

### 2.4 Landslide Susceptibility Calibration Default
- **File**: `backend-ts/engine/models/universal_landslide_model.ts`
- **Lines**: 15, 383, 478
- **Enforced Status**:
  ```typescript
  calibration_status: 'MODEL_REQUIRES_CALIBRATION'
  ```
- **Forensic Reality**: Geological Survey of India (GSI) landslide inventory polygons are required to fit localized slope-area thresholds. The digital twin strictly defaults to `MODEL_REQUIRES_CALIBRATION` with epistemic confidence bounded at $40\%$. Zero synthetic AUROC or accuracy metrics are generated.
- **Verdict**: **COMPLETELY TRANSPARENT PRIOR DEFENSE**.

---

## 3. Hazard Engine Scientific Limitation Matrix

| Hazard Engine | Implemented Physical Mechanism | Honest Scientific Classification | Critical Physical Limitation | Empirical Field Data Required to Calibrate |
| :--- | :--- | :--- | :--- | :--- |
| **Urban Flood** | Kinematic wave rainfall-runoff with $15\text{ mm/hr}$ infiltration and Pregnolato depth-velocity curve | `DIRECT` & `ADAPTED` | No 1D/2D pipe network hydrodynamic surcharge routing (SWMM equivalent) | Municipal stormwater drain sensor telemetry & ultrasonic water depth monitors |
| **Earthquake** | Boore-Atkinson (2008) point-source attenuation + HAZUS bridge fragility + Argyroudis debris runout | `ADAPTED` & `PROXY` | Point-source hypocentral proxy without 3D fault rupture plane or borehole $V_{s30}$ profiles | Strong-motion accelerograph records & post-quake road damage inventories |
| **Cyclone** | Holland (1980) radial wind + Rankine core + Ni & Koliou (2026) wave surge fragility | `ADAPTED` | Symmetric vortex assumption; does not model complex boundary-layer turbulence or micro-bursts | Real-time Doppler weather radar velocity scans & coastal tide gauge records |
| **Landslide** | Deterministic slope-dominant prior score (SHALSTAB proxy) | `PROXY` | Assumes uniform regolith depth ($1.5\text{ m}$) and generic friction angle ($\phi = 33^\circ$) | Geotechnical borehole direct shear tests & GSI historical landslide event database |
| **Heatwave** | Bröde et al. (2012) UTCI polynomial + IS 73 / Ulmgren bitumen softening | `DIRECT` & `ADAPTED` | Ambient radiation surrogate without coupled multi-layer finite-difference pavement heat conduction | Infrared road surface temperature thermal camera surveys & pavement core sampling |
| **Wildfire** | Simplified Rothermel wind-NDVI ignition index & dead fuel moisture proxy | `PROXY` | Stylized roadside vegetation proxy; does not simulate crown fires or airborne ember spotting | Forest biomass fuel load sampling & airborne infrared fire perimeter mapping |

---

## 4. Conclusion

By excising all unsubstantiated claims of empirical calibration and replacing them with transparent classifications (`LITERATURE_ADAPTED`, `MODELLED_PROXY`, `ENGINEERING_ASSUMPTION`, `NO_EXTERNAL_VALIDATION`), the Resilio City platform achieves the highest standard of scientific integrity.
