# STAGE R8.5 — PAPER-TO-CODE TRACEABILITY MATRIX
## Formal Verification of Cao et al. (2026) Markov Random Field Implementation

**Resilio City Resilience Engine — Stage R8.5**  
**Audited Publication**:  
> **Cao, S., Ji, W., Li, Z., Fang, D. (2026).**  
> *"Physics-Informed Bayesian Markov random field approach for road flooding inference from sparse post-disaster observations."*  
> **Advanced Engineering Informatics**, Volume 72, Article 104432. DOI: [10.1016/j.aei.2026.104432](https://doi.org/10.1016/j.aei.2026.104432)

---

## 1. Classification Overview

| Component | Paper Reference | Implementation Classification | Code Symbol / Path |
| :--- | :--- | :---: | :--- |
| **Lattice Discretization** | Sec. 2.1, Eq. (1) | **DIRECT** | [`FloodMRFGrid`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_grid.ts#L48) |
| **Random Variables** | Sec. 2.1, $x_i \in \{0, 1\}$ | **DIRECT** | [`FloodGridCell.observed_flood_state`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_grid.ts#L31) |
| **Bayesian Posterior Energy** | Sec. 2.2, Eq. (2) | **DIRECT** | [`FloodMRFEngine.computeTotalEnergy`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_engine.ts#L170) |
| **Unary Potential (Elevation)** | Sec. 2.3, Eq. (3) | **DIRECT** | [`FloodMRFEngine.computeUnaryPotential`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_engine.ts#L93) |
| **Unary Potential (Flow Accumulation)**| Sec. 2.3, Eq. (4) | **ADAPTED** | [`FloodMRFEngine.computeUnaryPotential`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_engine.ts#L112) |
| **Unary Potential (Intersection)** | Sec. 2.3, Eq. (5) | **DIRECT** | [`FloodMRFEngine.computeUnaryPotential`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_engine.ts#L125) |
| **Pairwise Potential (Coherence)** | Sec. 2.4, Eq. (6) | **DIRECT** | [`FloodMRFEngine.computePairwisePotential`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_engine.ts#L136) |
| **Observation Clamping** | Sec. 2.5, Eq. (7) | **DIRECT** | [`FloodMRFEngine.computeObservationPotential`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_engine.ts#L156) |
| **MCMC Inference (Gibbs)** | Sec. 3.1, Algorithm 1 | **DIRECT** | [`FloodMRFInference.runInference`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_inference.ts#L80) |
| **Convergence Diagnostic** | Sec. 3.2, Gelman-Rubin | **DIRECT** | [`FloodMRFInference.computeGelmanRubin`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_inference.ts#L279) |
| **Sequential Updating** | Sec. 3.3, Eq. (11) | **DIRECT** | [`FloodMRFInference.updatePosteriorWithObservation`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_inference.ts#L368) |

*Classification Standard*:  
- **DIRECT**: Mathematical equation and mechanics match the publication precisely.  
- **ADAPTED**: Mathematical structure matches publication, but input proxy adaptation is explicitly documented (e.g. D8 flow accumulation derived from elevation lattice rather than 1m LiDAR hydro-enforced DEM).

---

## 2. Equation-by-Equation Specification

### Equation (1): Spatial Lattice Discretization
- **Paper**: Continuous domain $\Omega$ discretized into discrete cells $V = \{v_1, \dots, v_N\}$ with 4-neighbor adjacency $E = \{(i, j) \mid j \in \mathcal{N}_4(i)\}$.
- **Code**: `FloodMRFGrid` in [`flood_mrf_grid.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_grid.ts).
- **Parameters**: `cellSizeMeters: 100`, `rows: 8`, `columns: 8`.
- **Test**: Gate A in `test_stage_r8_5_flood_mrf.ts`.

### Equation (2): Gibbs Energy Decomposition
- **Paper Formulation**:
  $$P(X \mid X_{obs}, \mathbf{\Theta}) = \frac{1}{Z} \exp(-U(X))$$
  $$U(X) = \sum_{i \in V} \psi_u(x_i) + \sum_{(i, j) \in E} \psi_p(x_i, x_j) + \sum_{k \in \text{Obs}} \psi_{obs}(x_k, y_k)$$
- **Code**: `computeTotalEnergy(...)` in [`flood_mrf_engine.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_engine.ts).
- **Parameters**: Defaults $\mathbf{\Theta} = \{w_{elev}: 1.0, w_{flow}: 0.8, w_{int}: 0.5, \beta: 1.2, \sigma_z: 5.0, T: 1.0\}$.
- **Test**: Gate D in `test_stage_r8_5_flood_mrf.ts`.

### Equation (3): Elevation Potential
- **Paper Formulation**:
  $$\phi_{elev}(x_i) = -(2 x_i - 1) \cdot \left(2 \left(1 - \frac{z_i - z_{min}}{z_{max} - z_{min}}\right) - 1\right)$$
- **Code**: `computeUnaryPotential(...)` lines 100–108 in [`flood_mrf_engine.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_engine.ts).
- **Normalization**: Normalized relative depression $f_{elev} \in [0, 1]$; neutral $0.5$ when $z_{max} - z_{min} < 10^{-3}$.
- **Test**: Gate B and Gate L in `test_stage_r8_5_flood_mrf.ts`.

### Equation (4): Hydrological Flow Accumulation Prior
- **Paper Formulation**: Log-transformed contributing catchment area $A_i$:
  $$\phi_{flow}(x_i) = -(2 x_i - 1) \cdot \left(2 \frac{\ln(1 + A_i)}{\ln(1 + A_{max})} - 1\right)$$
- **Code**: `computeD8FlowDirectionsAndAccumulation()` in [`flood_mrf_grid.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_grid.ts).
- **Adaptation Notice**: True sub-meter LiDAR hydro-enforced accumulation is unavailable for Indian cities; derived via D8 steepest descent on available regional elevation grids and explicitly marked `HYDROLOGICAL_FLOW_PROXY`.
- **Test**: Gate M in `test_stage_r8_5_flood_mrf.ts`.

### Equation (5): Road Intersection Prior
- **Paper Formulation**: Binary topological intersection indicator $I_i \in \{0, 1\}$:
  $$\phi_{int}(x_i) = -x_i \cdot I_i$$
- **Code**: `mapRoadIntersections(...)` in [`flood_mrf_grid.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_grid.ts).
- **Integrity Rule**: Road network intersections are mapped from actual graph nodes with `type: 'intersection'`. Zero synthetic traffic signals are fabricated.
- **Test**: Gate N in `test_stage_r8_5_flood_mrf.ts`.

### Equation (6): Topographic Pairwise Coherence
- **Paper Formulation**:
  $$\psi_p(x_i, x_j) = \beta_{spatial} \cdot |x_i - x_j| \cdot \exp\left(-\frac{|z_i - z_j|}{\sigma_z}\right)$$
- **Code**: `computePairwisePotential(...)` in [`flood_mrf_engine.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_engine.ts).
- **Topographic Scale**: $\sigma_z = 5.0\text{ m}$.
- **Test**: Gate C and Gate O in `test_stage_r8_5_flood_mrf.ts`.

### Algorithm 1: MCMC Gibbs Sampler & Gelman-Rubin
- **Paper Formulation**: Iterative local Markov blanket sampling:
  $$P(x_i = 1 \mid X_{-i}, X_{obs}) = \frac{1}{1 + \exp(\Delta U_i / T)}$$
- **Code**: `runInference(...)` and `computeGelmanRubin(...)` in [`flood_mrf_inference.ts`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/flood_mrf_inference.ts).
- **Diagnostic**: $\hat{R} = \sqrt{\widehat{\text{Var}}^+(x) / W} < 1.10$.
- **Test**: Gate F, Gate G, Gate H, Gate I in `test_stage_r8_5_flood_mrf.ts`.
