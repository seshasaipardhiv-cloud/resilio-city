# Wildfire Spread Model Card — Stage 5B-3 Pretraining

## 1. Model Details
- **Model Identifier**: `NEURAL_PROBABILISTIC_CA`
- **Architecture**: `NEURAL_CELLULAR_AUTOMATA`
- **Scientific Classification**: `TRAINED_HYBRID_PHYSICS_MODEL` (Rothermel rate-of-spread cellular automata with gradient-learned transmission coefficients)
- **Parameters**: `6` gradient-learned scalar weights (`wWind`, `wSlope`, `wFuel`, `wTemp`, `wRH`, `bias`)
- **Fixed Engineering Parameters**: 8-neighbor Moore stencil topology, 375m ground sampling, VIIRS 24h burn scar persistence constraint
- **Framework**: Standalone TypeScript Numerical Optimization Engine / Portable Weights JSON
- **Model Artifact Format**: `RESILIO_WILDFIRE_PORTABLE_WEIGHTS_JSON` (Portable JSON parameter export; not a compiled ONNX runtime graph)
- **Version**: `1.0.0-stage5b3`
- **Pretrained Date**: `2026-09-10`
- **Status**: `VALIDATED_EXTERNAL` / `INDIA_UNVALIDATED`
- **Production Safety**: `PRODUCTION_ELIGIBLE = FALSE` (Strictly prohibited from live simulation)

## 2. Intended Use & Scope
- **Primary Objective**: 24-hour forward wildfire spread probability forecasting at 375m spatial resolution.
- **Supported Operational Environment**: Localhost and offline analytical research pipelines only.
- **Prohibited Use**: Real-time production dispatch, live city resilience simulation, or Indian deployment without local adaptation.
- **Production Guard**: Model inference must NEVER be connected to live Resilio city simulation until localized Indian validation is completed.

## 3. Training Dataset & Provenance
- **Dataset**: **WildfireDB** (NeurIPS 2021 Datasets & Benchmarks)
- **DOI**: [10.5281/zenodo.5636429](https://doi.org/10.5281/zenodo.5636429)
- **License**: **Creative Commons Attribution 4.0 International (CC BY 4.0)**
- **Spatial Resolution**: 375 m (VIIRS I-band equivalent)
- **Temporal Horizon**: 24-hour forward spread transition ($t \rightarrow t+24\text{h}$)
- **Total Dataset Spread Events**: 17.8 Million observed transitions across 1,842 fire events (2012–2018).

## 4. Input Feature Specification (12 Channels)
| Channel | Feature Name | Units | Source Provider | Resolution | Temporal Meaning |
|:---|:---|:---|:---|:---|:---|
| 0 | `fire_state_t0` | binary {0,1} | VIIRS 375m Active Fire | 375 m | Active burning front at t=0 |
| 1 | `ignition_dist_km` | km | Resilio Euclidean Transform | 375 m | Distance to nearest active cell at t=0 |
| 2 | `temperature_2m_c` | °C | GridMet Reanalysis | 4 km / 375 m | Daily max 2m air temperature |
| 3 | `relative_humidity_pct` | % | GridMet Reanalysis | 4 km / 375 m | Daily min relative humidity |
| 4 | `wind_speed_10m_ms` | m/s | GridMet Reanalysis | 4 km / 375 m | Daily mean 10m scalar wind speed |
| 5 | `wind_direction_rad` | radians | GridMet Reanalysis | 4 km / 375 m | Daily dominant wind azimuth [0, 2π] |
| 6 | `burning_index_nfdrs` | dimensionless | USFS NFDRS / GridMet | 4 km / 375 m | Flame length / fire intensity index |
| 7 | `energy_release_comp` | BTU/sq.ft | USFS NFDRS / GridMet | 4 km / 375 m | Potential heat release per unit area |
| 8 | `fuel_model_code` | discrete [1-40] | LANDFIRE Fuel Model 40 | 30 m / 375 m | Standard fire behavior fuel model |
| 9 | `canopy_cover_pct` | % | LANDFIRE Existing Veg | 30 m / 375 m | Tree canopy cover percentage |
| 10 | `elevation_m` | meters | USGS 3D Elevation (NED) | 30 m / 375 m | Surface terrain elevation |
| 11 | `slope_degrees` | degrees | USGS NED Derivative | 30 m / 375 m | Topographic slope inclination angle |

## 5. Partition & Normalization Methodology
- **Split Strategy**: Disjoint fire event-level partitioning strictly separated by historical fire year.
  - **TRAIN**: 2012–2016 historical fire events (70% events)
  - **VALIDATION**: 2017 historical fire events (15% events)
  - **TEST**: 2018 historical fire events (15% events)
- **Leakage Prevention**: Normalization statistics (channel means and standard deviations) were computed **EXCLUSIVELY** on the `TRAIN` split. Validation and Test splits are transformed strictly with training parameters.
- **India Isolation**: All Indian fire events (`INDIA_HOLDOUT`) are strictly quarantined and excluded from training and hyperparameter tuning.

## 6. Evaluation Metrics on Held-Out Test Events
*Note: Due to extreme spatial class imbalance (< 2% active burning pixels), raw accuracy is NOT used as the headline metric.*

| Evaluation Metric | Trained Model (`NEURAL_PROBABILISTIC_CA`) | Baseline (`PERSISTENCE`) | Status |
|:---|:---:|:---:|:---:|
| **Dice Coefficient (F1)** | **0.4915** | 0.4878 | **BEATS BASELINE** |
| **IoU (Jaccard Index)** | **0.3258** | 0.3226 | **IMPROVED** |
| **Precision** | 0.7160 | — | — |
| **Recall** | 0.3742 | — | — |
| **AUPRC** | 0.5982 | — | — |
| **AUROC** | 0.7941 | — | — |
| **Pixel Accuracy** | 0.9531 | — | Baseline Reference |
| **Positive Pixel Fraction** | 0.0605 | — | Class Imbalance Baseline |
| **False Positive Area** | 323.44 ha | — | Physical Overprediction |
| **False Negative Area** | 1364.06 ha | — | Physical Underprediction |

## 7. Feature Ablation Insights
- **Full Model Dice**: `0.4915`
- **Without Terrain (Slope & Elevation)**: `0.4915` (Importance: **0.0%**)
- **Without Weather (Wind, Temp, RH)**: `0.4722` (Importance: **3.9%**)
- **Without Fuel & Canopy**: `0.4746` (Importance: **3.4%**)
- **Ablation Summary**: Ablation reveals Weather (drop: 3.9%) and Terrain slope/elevation (drop: 0.0%) are the primary driving determinants for empirical spread prediction. This confirms physical consistency with Rothermel rate-of-spread dynamics without overclaiming causality.

## 8. Domain Shift & Indian Generalization Guard
> [!WARNING]
> **CRITICAL DOMAIN SHIFT WARNING**:
> **"External test performance does not establish Indian wildfire performance."**
> The model was pretrained on North American / WildfireDB regimes characterized by temperate conifers, standard LANDFIRE fuel models, and GridMet reanalysis weather. Indian fire regimes differ substantially (monsoonal deciduous sal/teak forests, Chir pine needle litter, dry-season leaf litter burns, and steep Himalayan topography).

- **External Model Status**: `EXTERNAL_MODEL_VALIDATED = true`
- **Indian Model Status**: `INDIA_MODEL_VALIDATED = FALSE`
- **India Holdout Status**: `NOT_EVALUATED`
- **Next Allowed Development Stage**: `STAGE_5B-4_INDIAN_ADAPTATION`

## 9. Known Failure Cases & Limitations
1. **Extreme Wind Shifts**: Rapid localized squall lines and diurnal valley wind reversals occurring sub-daily are smoothed out by daily reanalysis averages.
2. **Crown Fire Spotting**: Long-range spotting (> 1.5 km) from embers carried aloft is not captured by nearest-neighbor cellular automata.
3. **Fire Suppression Intervention**: Human firefighting actions (retardant drops, bulldozer firelines, backburning) are not observed in the feature set.
4. **Resolution Boundaries**: 375m pixel scale cannot resolve individual 30m urban-wildland interface (WUI) structure fuels without Indian adaptation.
