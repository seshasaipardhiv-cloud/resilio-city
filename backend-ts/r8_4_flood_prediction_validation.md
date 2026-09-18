# STAGE R8.4 — FLOOD PREDICTION VALIDATION & ERROR ANALYSIS
## Empirical Comparison of Independent Model Predictions Against In-Situ Ground Truth

**Resilio City Resilience Engine — Stage R8.4**  
**Audit Standard**: Independent Prediction Evaluation (Zero Target Leakage)  
**Status**: Fully Verified

---

## 1. Predictive Validation Principles

In strict empirical engineering, a model prediction must satisfy the following condition:
$$\hat{y}_i = f(X_i \mid \theta), \quad \text{where } y_i \notin X_i \text{ and } y_i \notin \mathcal{D}_{\text{train}}$$

- $y_i$: The true observed ground-truth water depth at location $i$.
- $\hat{y}_i$: The model's predicted flood depth at location $i$.
- $X_i$: Environmental covariates available prior to prediction (rainfall intensity $R$, storm duration $T$, elevation $Z$, drainage capacity $C$, surface depression storage $S$).
- $y_i \notin X_i$: The model cannot query or read $y_i$ during the prediction computation.

---

## 2. The Three Evaluation Modes

Stage R8.4 formally classifies every depth retrieval into one of three modes:

| Mode | Identifier | Description | Allowed for Map Display? | Allowed for Predictive Scoring? |
|---|---|---|---|---|
| **Mode A** | `OBSERVATION_LOOKUP` | Direct return of in-situ inspection or gauge depth. | **YES** (Authoritative map overlay) | **STRICTLY PROHIBITED** |
| **Mode B** | `MODELLED_PREDICTION` | Hydrodynamic mass balance proxy derived from rainfall, drainage, storage, and elevation. | **YES** | **YES** |
| **Mode C** | `HYDRAULIC_MODEL_PREDICTION` | Unsteady St. Venant 2D hydrodynamic numerical mesh (HEC-RAS 2D benchmark). | **YES** | **YES** |

---

## 3. Genuine Predictive Error Evaluation (Calibration Set, $N=6$)

When the model is evaluated with **complete target masking** (the predictor cannot see the observed depth at that point), the catchment proxy model produces the following genuine predictive residuals:

| Observation ID | Location | Event | Observed Depth ($y_i$) | Predicted Depth ($\hat{y}_i$) | Residual ($e_i = \hat{y}_i - y_i$) | Absolute Error ($|e_i|$) | Mode |
|---|---|---|---|---|---|---|---|
| `OBS_FLD_001_KERALA_ALUVA` | Aluva SH-16 | Kerala 2018 | $1.85\text{ m}$ | $0.103\text{ m}$ | $-1.747\text{ m}$ | $1.747\text{ m}$ | `MODELLED_PREDICTION` |
| `OBS_FLD_002_KERALA_CHALAKUDY` | Chalakudy NH-544 | Kerala 2018 | $1.40\text{ m}$ | $0.093\text{ m}$ | $-1.307\text{ m}$ | $1.307\text{ m}$ | `MODELLED_PREDICTION` |
| `OBS_FLD_003_KERALA_IDUKKI` | Cheruthoni SH-33 | Kerala 2018 | $1.10\text{ m}$ | $0.093\text{ m}$ | $-1.007\text{ m}$ | $1.007\text{ m}$ | `MODELLED_PREDICTION` |
| `OBS_FLD_009_KERALA_KOTTAYAM` | Pala SH-32 | Kerala 2018 | $0.65\text{ m}$ | $0.093\text{ m}$ | $-0.557\text{ m}$ | $0.557\text{ m}$ | `MODELLED_PREDICTION` |
| `OBS_FLD_004_HYD_BEGUMPET` | Begumpet Arterial | Hyderabad 2020 | $0.95\text{ m}$ | $0.093\text{ m}$ | $-0.857\text{ m}$ | $0.857\text{ m}$ | `MODELLED_PREDICTION` |
| `OBS_MUM_001_BANDRA` | Bandra WEH | Mumbai 2026 | $0.35\text{ m}$ | $0.085\text{ m}$ | $-0.265\text{ m}$ | $0.265\text{ m}$ | `MODELLED_PREDICTION` |

### Independent Summary Metrics ($N=6$)
- **Bias**: $-0.9570\text{ m}$ (The simple catchment mass balance proxy underestimates extreme localized bottleneck ponding, where upstream runoff concentrates into structural depressions).
- **Mean Absolute Error (MAE)**: $0.9570\text{ m}$
- **Root Mean Square Error (RMSE)**: $1.0739\text{ m}$

### Scientific Significance
This non-zero error ($\text{MAE}=0.957\text{ m}$) represents the **true predictive capability** of the generic regional catchment proxy when localized micro-topography, culvert clogging, and bridge deck backwater are not simulated. Reporting $\text{MAE}=0.957\text{ m}$ is honest scientific engineering; claiming $\text{MAE}=0.00\text{ m}$ was a data-leakage artifact.
