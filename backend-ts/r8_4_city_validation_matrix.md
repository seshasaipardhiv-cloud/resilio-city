# STAGE R8.4 — REAL-CITY FLOOD VALIDATION MATRIX & PROVENANCE AUDIT
## Multi-City Forensic Assessment: Hyderabad, Mumbai, Bengaluru, Madurai, Pune

**Resilio City Resilience Engine — Stage R8.4**  
**Audit Standard**: Comprehensive Zero-Fabrication City Audit  
**Status**: 100% Certified & Explicitly Categorized

---

## 1. Five-City Overview Matrix

| City | Basin Name | Baseline Depth Source | Corridors with In-Situ Evidence | Observed Depth Count | Lookup Count | Independent Prediction Count | Holdout Count | Predictive Validation Status |
|---|---|---|---|---|---|---|---|---|
| **Hyderabad** | Musi River / Begumpet Catchment | `MODELLED_PROXY` | Begumpet, Tolichowki | 2 | 2 | 2 | 1 (Tolichowki) | `NO_PREDICTIVE_VALIDATION` ($N < 5$) |
| **Mumbai** | Mithi River / Mahim Creek | `MODELLED_PROXY` | Bandra WEH, Andheri SV Road | 2 | 2 | 2 | 1 (Andheri) | `NO_PREDICTIVE_VALIDATION` ($N < 5$) |
| **Bengaluru** | Vrishabhavathi / Bellandur Basin | `MODELLED_PROXY` | None | 0 | 0 | 0 | 0 | `NO_PREDICTIVE_VALIDATION` (Zero Obs) |
| **Madurai** | Vaigai River Lowland Basin | `MODELLED_PROXY` | None | 0 | 0 | 0 | 0 | `NO_PREDICTIVE_VALIDATION` (Zero Obs) |
| **Pune** | Mula-Mutha Confluence Basin | `MODELLED_PROXY` | None | 0 | 0 | 0 | 0 | `NO_PREDICTIVE_VALIDATION` (Zero Obs) |

---

## 2. City-Specific Proxy Parameters & Provenance Classification

Every model parameter used in the baseline catchment proxy has been audited and assigned an exact scientific provenance tier:
- `PUBLISHED`: Derived from peer-reviewed literature or official municipal publications.
- `OBSERVED`: Measured directly via telemetry or in-situ sensors.
- `CALIBRATED`: Fitted mathematically to independent empirical data.
- `ENGINEERING_ASSUMPTION`: Standard engineering design guidelines (e.g. CPHEEO storm water norms).
- `PROXY`: Topographic or geospatial contour approximations.

### 2.1 Hyderabad
- **Elevation Datum**: $490.0\text{ m}$ — **`PROXY`** (SRTM 30m regional basin minimum along the Musi River corridor).
- **Drainage Capacity**: $18.5\text{ mm/h}$ — **`ENGINEERING_ASSUMPTION`** (CPHEEO storm water design guidelines for municipal open drains).
- **Depression Storage**: $20.0\text{ mm}$ — **`ENGINEERING_ASSUMPTION`** (Urban impervious catchment retention estimate).
- **Depth Computation Without Lookup**: `MODELLED_PROXY` (Catchment mass balance fallback).
- **Status**: `NO_PREDICTIVE_VALIDATION` ($N=2 < 5$; sample size too small for statistical generalization).

### 2.2 Mumbai
- **Elevation Datum**: $2.0\text{ m}$ — **`PROXY`** (Survey of India coastal datum reference relative to Mumbai High Water Spring).
- **Drainage Capacity**: $25.0\text{ mm/h}$ — **`ENGINEERING_ASSUMPTION`** (BMC Master Drainage BRIMSTOWAD design discharge rate).
- **Depression Storage**: $15.0\text{ mm}$ — **`ENGINEERING_ASSUMPTION`** (Saturated coastal alluvium initial abstraction estimate).
- **Depth Computation Without Lookup**: `MODELLED_PROXY` (Catchment mass balance fallback).
- **Status**: `NO_PREDICTIVE_VALIDATION` ($N=2 < 5$).

### 2.3 Bengaluru
- **Elevation Datum**: $890.0\text{ m}$ — **`PROXY`** (Deccan plateau topographic contour minimum in Bellandur valley).
- **Drainage Capacity**: $15.0\text{ mm/h}$ — **`ENGINEERING_ASSUMPTION`** (BBMP storm water drain design criteria).
- **Depression Storage**: $22.0\text{ mm}$ — **`ENGINEERING_ASSUMPTION`** (Urban lake cascade retention estimate).
- **Depth Computation Without Lookup**: `MODELLED_PROXY` (Catchment mass balance fallback).
- **Status**: `NO_PREDICTIVE_VALIDATION` ($N=0$; zero in-situ ground-truth depth observations).

### 2.4 Madurai
- **Elevation Datum**: $136.0\text{ m}$ — **`PROXY`** (Vaigai river plain gauge elevation).
- **Drainage Capacity**: $12.0\text{ mm/h}$ — **`ENGINEERING_ASSUMPTION`** (Semi-arid municipal canal network capacity).
- **Depression Storage**: $18.0\text{ mm}$ — **`ENGINEERING_ASSUMPTION`** (Traditional tank cascade retention assumption).
- **Depth Computation Without Lookup**: `MODELLED_PROXY` (Catchment mass balance fallback).
- **Status**: `NO_PREDICTIVE_VALIDATION` ($N=0$).

### 2.5 Pune
- **Elevation Datum**: $560.0\text{ m}$ — **`PROXY`** (Mula-Mutha river bed elevation).
- **Drainage Capacity**: $16.0\text{ mm/h}$ — **`ENGINEERING_ASSUMPTION`** (PMC natural nullah discharge capacity).
- **Depression Storage**: $17.0\text{ mm}$ — **`ENGINEERING_ASSUMPTION`** (Basalt subgrade depression storage estimate).
- **Depth Computation Without Lookup**: `MODELLED_PROXY` (Catchment mass balance fallback).
- **Status**: `NO_PREDICTIVE_VALIDATION` ($N=0$).

---

## 3. Scientific Synthesis

1. **Honest Evaluation**: No city claims "fully validated flood depth." Cities without direct observations legitimately operate on `MODELLED_PROXY_FALLBACK`.
2. **Zero Fabrication**: When coordinates in Bengaluru, Madurai, or Pune are queried, the system does not fabricate synthetic observation points.
3. **Transparent Parameters**: All datum, drainage, and storage constants are explicitly labeled as engineering assumptions or proxies.
