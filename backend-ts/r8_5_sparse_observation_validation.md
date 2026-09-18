# STAGE R8.5 — SPARSE OBSERVATION INFERENCE VALIDATION REPORT
## Multi-Sparsity Scenario Evaluation and Zero-Fabrication Audit

**Resilio City Resilience Engine — Stage R8.5**  
**Audit Standard**: Strict Empirical Data Preservation (Section 13)

---

## 1. Sparsity Scenario Evaluation Matrix

The Cao et al. (2026) paper analyzes post-disaster flood state inference across varying observation availability levels (0% to 100%).  
In strict compliance with Section 13:
- **Zero Synthetic Observations**: No synthetic data points were generated to populate sparsity levels.
- **Genuine Observation Partitioning**: Evaluated exclusively on authentic observations from `FloodObservationStore` ($N = 12$).

| Sparsity Scenario | Target Availability | Actual Observations Used ($N$) | Resilio Availability Status | Inference Engine Behavior |
| :---: | :---: | :---: | :---: | :--- |
| **$0\%$** | Unobserved Prior | $0$ | **AVAILABLE** | Infers solely from geospatial & physical priors (Elevation, Flow, Intersection). |
| **$20\%$** | Sparse | $2$ | **AVAILABLE** | Clamps 2 authentic survey points; infers remaining 10 points via MRF. |
| **$40\%$** | Moderate | $5$ | **AVAILABLE** | Clamps 5 authentic survey points; infers remaining 7 points via MRF. |
| **$60\%$** | Substantial | $7$ | **AVAILABLE** | Clamps 7 authentic survey points; infers remaining 5 points via MRF. |
| **$80\%$** | Dense | $10$ | **AVAILABLE** | Clamps 10 authentic survey points; infers remaining 2 points via MRF. |
| **$100\%$** | Authoritative Survey | $12$ | **AVAILABLE** | Full evidence assimilation; all authentic observations clamped. |

---

## 2. City-Specific Sparsity Availability Audit

| City | Authentic Observations ($N_{obs}$) | Available Scenarios | Unavailable Scenarios | Operational Status |
| :--- | :---: | :---: | :---: | :--- |
| **Hyderabad** | 2 | $0\%$, $100\%$ ($N=2$) | $20\%, 40\%, 60\%, 80\%$ (`INSUFFICIENT_GENUINE_OBSERVATIONS`) | **Data-Sparse MRF Inference** |
| **Mumbai** | 2 | $0\%$, $100\%$ ($N=2$) | $20\%, 40\%, 60\%, 80\%$ (`INSUFFICIENT_GENUINE_OBSERVATIONS`) | **Data-Sparse MRF Inference** |
| **Bengaluru** | 0 | $0\%$ (Priors only) | $20\%, 40\%, 60\%, 80\%, 100\%$ (`UNAVAILABLE_NO_DATA`) | **Prior-Only MRF Inference** |
| **Madurai** | 0 | $0\%$ (Priors only) | $20\%, 40\%, 60\%, 80\%, 100\%$ (`UNAVAILABLE_NO_DATA`) | **Prior-Only MRF Inference** |
| **Pune** | 0 | $0\%$ (Priors only) | $20\%, 40\%, 60\%, 80\%, 100\%$ (`UNAVAILABLE_NO_DATA`) | **Prior-Only MRF Inference** |

---

## 3. Scientific Integrity Certification

1. **Zero Fabrication**:
   - For Bengaluru, Madurai, and Pune, where $N_{obs} = 0$, intermediate sparsity levels are marked `UNAVAILABLE_NO_DATA`.
   - The system **NEVER** generates synthetic sensor readings to fill missing levels.
2. **Houston Disclaimers**:
   - The published performance of Cao et al. (2026) was evaluated on Hurricane Harvey in Houston, TX (Intersection over Union $\text{IoU} = 0.747$).
   - This metric is a publication result for Houston. **It is NOT transferred or claimed as a validation score for Indian cities**, strictly adhering to Section 23.
