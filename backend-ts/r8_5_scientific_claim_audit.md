# STAGE R8.5 — SCIENTIFIC CLAIM & TERMINOLOGY AUDIT
## Strict Vocabulary Enforcement and Literature Grounding Verification

**Resilio City Resilience Engine — Stage R8.5**  
**Audit Standard**: Transparent Scientific Vocabulary & Non-Ungrounded Claims (Section 34)

---

## 1. Terminology Compliance Registry

| Category | Term | Audit Status | Code / System Context |
| :--- | :--- | :---: | :--- |
| **Allowed Terminology** | `MRF_INFERRED` | **COMPLIANT** | Assigned to unobserved cells whose flood state is inferred via Markov Random Field. |
| **Allowed Terminology** | `OBSERVED_INUNDATION` | **COMPLIANT** | Assigned exclusively to cells with authentic in-situ municipal post-flood survey marks. |
| **Allowed Terminology** | `MODELLED_DEPTH` | **COMPLIANT** | Assigned to depths calculated from physical/engineering runoff proxies. |
| **Allowed Terminology** | `HYDRAULIC_DEPTH` | **COMPLIANT** | Reserved for 2D Saint-Venant numerical hydrodynamic mesh solutions (HEC-RAS 2D). |
| **Allowed Terminology** | `DEPTH_UNAVAILABLE` | **COMPLIANT** | Applied to MRF probabilistic outputs to signify that continuous depth is not known. |
| **Allowed Terminology** | `PROBABILISTIC_INUNDATION` | **COMPLIANT** | Used for posterior probabilities $P(x_i = 1 \mid \text{obs, priors})$. |
| **Allowed Terminology** | `NO_EXTERNAL_VALIDATION` | **COMPLIANT** | Published for Bengaluru, Madurai, and Pune ($N_{obs} = 0$). |
| **Allowed Terminology** | `MODEL_REQUIRES_CALIBRATION` | **COMPLIANT** | Published for regional proxy parameters pending in-situ sensor networks. |
| **Forbidden Terminology** | `FULLY_VALIDATED` | **PROHIBITED / ABSENT** | Zero occurrences in codebase; no claim of universal predictive validation. |
| **Forbidden Terminology** | `ACCURATE_FLOOD_DEPTH` | **PROHIBITED / ABSENT** | Zero occurrences; continuous depth accuracy is not asserted without gauges. |
| **Forbidden Terminology** | `OBSERVED_FLOOD_MAP` | **PROHIBITED / ABSENT** | Zero occurrences; MRF output is labeled an *Inference Map*, not an observed map. |
| **Forbidden Terminology** | `EXACT_FLOOD_DEPTH` | **PROHIBITED / ABSENT** | Zero occurrences; uncertainty intervals are explicitly attached to all depths. |
| **Forbidden Terminology** | `SCIENTIFICALLY_PROVEN` | **PROHIBITED / ABSENT** | Zero occurrences; models are framed as empirical approximations. |

---

## 2. Literature Attribution & Independence Verification

1. **Cao et al. (2026) Attribution**:
   - Resilio attributes its spatial Bayesian MRF formulation directly to:
     *Cao, S., Ji, W., Li, Z., Fang, D. (2026). "Physics-Informed Bayesian Markov random field approach for road flooding inference from sparse post-disaster observations." Advanced Engineering Informatics 72, 104432.*
   - Classification: **DIRECT** (lattice, potentials, MCMC, sequential updating) with **ADAPTED** inputs (D8 proxy for flow accumulation).
2. **Houston Disclaimers**:
   - The paper's empirical metrics were achieved on Hurricane Harvey in Houston, TX ($\text{IoU} = 0.747$).
   - **Resilio does not claim or transfer this metric to Indian cities.** Indian city validation is honestly reported as `INSUFFICIENT_DATA` ($N < 5$).
3. **Continuous Depth Non-Fabrication**:
   - The MRF engine does not output continuous water depth.
   - `assertZeroDepthFabrication()` automatically throws a critical scientific error if any caller attempts to multiply flood probability by an arbitrary scalar to generate continuous depth.
