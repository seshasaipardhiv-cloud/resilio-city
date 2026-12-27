# STAGE R8: Event-Level Disjoint Holdout Strategy & Quarantine Architecture

**Project**: Resilio City — Urban Disaster Resilience Engine  
**Document**: `r8_holdout_strategy.md`  
**Standard**: Scientific Quarantine & Zero Spatial-Temporal Data Leakage  
**Date**: September 2026  

---

## 1. The Peril of Row-Level Splitting in Spatial Disaster Engineering

In conventional machine learning and empirical regression, practitioners frequently apply uniform random row splitting (e.g. `train_test_split(test_size=0.25)`). In spatial-temporal disaster resilience modeling, **uniform row splitting is scientifically fatal and produces fraudulent validation metrics**.

### Why Row-Level Splitting Causes Catastrophic Leakage:
1. **Shared Catchment Hydrology**: If Road Segment A on State Highway 16 (Aluva) is in the training set and Road Segment B (Chalakudy, 15 km away during the same 2018 Kerala Flood) is placed in the test set, the model does not validate predictive skill. It merely memorizes the shared monsoonal synoptic state, antecedent soil moisture, and regional reservoir discharge rate.
2. **Correlated Seismic Rupture**: For an earthquake event, placing two road segments within the same epicentral radius across training and test partitions leaks the specific fault rupture mechanism, focal depth directivity, and regional crustal attenuation.
3. **Optimistic Metric Inflation**: Models evaluated with row-level leakage report artificially low Brier scores and near-perfect F1 metrics ($>0.98$) that collapse immediately when deployed in a new city or unseen disaster.

---

## 2. Event-Level Disjoint Partitioning Standard

Stage R8 enforces a strict **Event-Level Disjoint Split** governed by `RoadDamageCalibrationSplitter`:

```
                       ALL VERIFIED DISASTER EVENTS (N = 63)
                                       │
                    ┌──────────────────┴──────────────────┐
                    │                                     │
           CALIBRATION PARTITION                 VALIDATION & HOLDOUT
             (31 Events / ~50%)                   (32 Events / ~50%)
             (46 Observations)                            │
                    │                    ┌────────────────┴────────────────┐
                    │                    │                                 │
                    │           VALIDATION PARTITION             FINAL HOLDOUT PARTITION
                    │            (15 Events / ~25%)                (17 Events / ~25%)
                    │            (20 Observations)                 (31 Observations)
                    ▼                    ▼                                 ▼
           Model Tuning & Prior     Hyperparameter Selection      FROZEN QUARANTINE
           Likelihood Estimation    & Threshold Optimization      Zero-Tuning Validation
```

### Partitioning Invariants:
1. **Event Disjointness**: Every disaster event exists in **exactly one** partition.
   $$\mathcal{E}_{\text{calib}} \cap \mathcal{E}_{\text{val}} = \emptyset$$
   $$\mathcal{E}_{\text{calib}} \cap \mathcal{E}_{\text{holdout}} = \emptyset$$
   $$\mathcal{E}_{\text{val}} \cap \mathcal{E}_{\text{holdout}} = \emptyset$$
2. **Zero Leakage Invariant**: No observation, road corridor, or spatial feature belonging to an event in $\mathcal{E}_{\text{holdout}}$ is ever visible to parameter fitting, feature scaling, or Bayesian prior calibration.
3. **Deterministic Reproducibility**: Split execution is seeded via a cryptographic/deterministic pseudo-random permutation (seed `42`), producing identical splits across repeated evaluations.

---

## 3. Disjoint Partition Inventory Audit

The 63 primary-source disaster events are partitioned as follows:

### 3.1 Calibration Partition (31 Events, 46 Observations)
Used exclusively for parameter fitting, slope/intercept calibration, and prior formulation:
- `EV_IND_FLOOD_2018_KERALA` (Periyar & Chalakudy inundations)
- `EV_IND_FLOOD_2020_HYDERABAD` (Musiriver / Begumpet cloudburst)
- `EV_IND_EQ_2001_BHUJ` (Kutch intraplate seismic event)
- `EV_IND_CYCLONE_2019_FANI` (Puri / Odisha coastal landfall)
- `EV_IND_CYCLONE_2020_AMPHAN` (Sundarbans / Kolkata storm surge)
- `EV_IND_CYCLONE_2023_MICHAUNG` (Chennai metropolitan inundation)
- `EV_IND_HEAT_2024_TELANGANA` (Hyderabad / Ramagundam severe heatwave)
- `EV_USA_EQ_1994_NORTHRIDGE` (USGS benchmark)
- `EV_USA_FLOOD_2017_HARVEY` (Houston pluvial benchmark)
- *(plus 22 additional regional events)*

### 3.2 Validation Partition (15 Events, 20 Observations)
Used exclusively for model selection, threshold tuning, and drift monitoring:
- `EV_IND_FLOOD_2021_CHENNAI`
- `EV_IND_EQ_1993_LATUR`
- `EV_IND_EQ_2015_GORKHA`
- `EV_IND_CYCLONE_2021_YAAS`
- `EV_IND_LANDSLIDE_2024_WAYANAD` (Meppadi debris flow)
- `EV_IND_HEAT_2024_DELHI`
- *(plus 9 additional regional events)*

### 3.3 Final Holdout Partition (17 Events, 31 Observations)
**STRICT QUARANTINE**: Parameters frozen. Evaluates true generalization:
- `EV_IND_FLOOD_2015_CHENNAI` (Adyar River urban overflow)
- `EV_IND_FLOOD_2019_KOLHAPUR` (Panchganga basin flooding)
- `EV_IND_FLOOD_2023_DELHI` (Yamuna River flood plain inundation)
- `EV_IND_EQ_2005_KASHMIR` (Muzaffarabad / Uri ground motion)
- `EV_IND_CYCLONE_2014_HUDHUD` (Visakhapatnam eyewall passage)
- `EV_IND_CYCLONE_2021_TAUKTAE` (Gujarat coastal landfall)
- `EV_IND_LANDSLIDE_2023_HIMACHAL` (Kullu-Manali highway failure)
- `EV_IND_HEAT_2023_ODISHA`
- `EV_BENCH_EQ_1989_LOMA_PRIETA` (Cypress viaduct failure)
- `EV_BENCH_EQ_1995_KOBE` (Hanshin expressway benchmark)
- *(plus 7 additional regional events)*

---

## 4. Verification of Holdout Quarantine Integrity

During automated execution of Gate 3 and Gate 7 in `backend-ts/test_stage_r8_empirical_validation.ts`:
1. The intersection of event IDs across partitions was checked algorithmically; **0 leakage events were found**.
2. Record assignment sum matched the primary catalog length exactly ($46 + 20 + 31 = 97$).
3. Bitwise deterministic stability was proved across 3 sequential runs without partition drift.

This empirical holdout architecture ensures that Resilio City's reported predictive metrics represent honest, un-cheated generalization performance.
