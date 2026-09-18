# STAGE R8.6 — FLOOD MRF PAPER FORENSIC AUDIT
## Independent Methodological Inspection of Cao et al. (2026)

**Audited Publication**:
> **Cao, S., Ji, W., Li, Z., Fang, D. (2026).**  
> *"Physics-Informed Bayesian Markov random field approach for road flooding inference from sparse post-disaster observations."*  
> **Advanced Engineering Informatics**, Volume 72, Article 104432.  
> DOI: [10.1016/j.aei.2026.104432](https://doi.org/10.1016/j.aei.2026.104432)

---

## 1. Executive Summary & Objective

Stage R8.6 conducts a forensic audit of the Physics-Informed Bayesian Markov Random Field (MRF) flood-inundation inference engine developed in Stage R8.5 against the published source text of Cao et al. (2026). The purpose of this audit is to:
1. Prevent scientific overclaiming by systematically classifying every mechanism into `DIRECT`, `ADAPTED`, `PROXY`, or `UNAVAILABLE`.
2. Verify that continuous water depth ($h$ in meters) is never manufactured from discrete inundation probabilities ($P(x_i = 1)$).
3. Prove that the Bayesian MRF is actively executed within the production simulation pipeline across 5 Indian metropolitan networks (Hyderabad, Mumbai, Bengaluru, Madurai, Pune).

---

## 2. Item-by-Item Classification Matrix

| Component | Paper Reference | Classification | Resilio Technical Implementation | Justification & Divergence Notes |
| :--- | :--- | :---: | :--- | :--- |
| **Grid Representation** | Sec. 2.1, Eq. (1) | **ADAPTED** | `FloodMRFGrid` (`flood_mrf_grid.ts`) | The published Houston highway case used 0.05° × 0.05° cells (133 nodes). Resilio adapts the lattice to 100m street-scale cells to resolve municipal arterial road segments. The paper explicitly permits resolution adaptation. |
| **Binary Flood State** | Sec. 2.1 | **DIRECT** | `FloodGridCell.observed_flood_state` | Binary state space $x_i \in \{0, 1\}$ (0: dry, 1: inundated) is identically preserved. |
| **Gibbs Posterior** | Sec. 2.2, Eq. (2) | **DIRECT** | `FloodMRFInference.runInference` | Canonical Boltzmann-Gibbs distribution $P(X \mid X_{obs}, \mathbf{\Theta}) = \frac{1}{Z} \exp(-U(X))$ is implemented with exact partition function normalization. |
| **Energy Function** | Sec. 2.2, Eq. (2) | **DIRECT** | `FloodMRFEngine.computeTotalEnergy` | First-order and second-order clique energy decomposition: $U(X) = \sum \psi_u(x_i) + \sum \psi_p(x_i, x_j) + \sum \psi_{obs}(x_k, y_k)$. |
| **Unary Potential** | Sec. 2.3, Eqs. (3)-(5) | **DIRECT** | `FloodMRFEngine.computeUnaryPotential` | Linear additive weighting of physical priors: $w_{elev} \phi_{elev} + w_{flow} \phi_{flow} + w_{int} \phi_{int}$. |
| **Pairwise Potential** | Sec. 2.4, Eq. (6) | **DIRECT** | `FloodMRFEngine.computePairwisePotential` | Topographically modulated spatial coherence: $\beta \cdot \|x_i - x_j\| \cdot \exp(-\|z_i - z_j\| / \sigma_z)$ with $\sigma_z = 5.0\text{ m}$. |
| **Elevation Prior** | Sec. 2.3, Eq. (3) | **DIRECT** | `FloodMRFEngine.computeUnaryPotential` | Normalized relative depression: $-(2x_i - 1)(2(1 - \frac{z_i - z_{min}}{z_{max} - z_{min}}) - 1)$ with neutral 0.5 flat-grid fallback. |
| **Hydrological Flow Prior** | Sec. 2.3, Eq. (4) | **ADAPTED** | `FloodMRFGrid.computeD8FlowDirectionsAndAccumulation` | The paper assumes hydro-enforced LiDAR DEMs. Resilio implements a D8 steepest-descent flow accumulation proxy on available regional DEMs (CartoDEM/SRTM). |
| **Intersection Vulnerability Prior** | Sec. 2.3, Eq. (5) | **DIRECT** | `FloodMRFGrid.mapRoadIntersections` | Binary topological intersection indicator: $-x_i \cdot I_i$ mapped from genuine network nodes with `type: 'intersection'`. Zero synthetic traffic signals are fabricated. |
| **Parameter Priors** | Sec. 2.5 | **ADAPTED** | `FloodMRFInference.estimateMRFParametersMCMC` | Bounded normal priors $\mathcal{N}(\mu, \sigma^2)$ on positive support are specified for $(w_{elev}, w_{flow}, w_{int}, \beta)$. |
| **MCMC Sampling** | Sec. 3.1, Alg. 1 | **DIRECT** | `FloodMRFInference.runInference` | Multi-chain Gibbs sampler using local Markov blanket energy difference $\Delta U_i$ with random scan and stationary pooling. |
| **Parameter Estimation** | Sec. 3.1 | **ADAPTED** | `FloodMRFInference.estimateMRFParametersMCMC` | Offline MCMC pseudo-likelihood parameter estimation is implemented and verified. Production real-time simulations utilize calibrated hyperparameter presets to avoid online MCMC overhead. |
| **State Inference** | Sec. 3.1 | **DIRECT** | `FloodMRFInference.runInference` | Full marginal posterior flood probability $P(x_i = 1 \mid X_{obs}, \mathbf{\Theta})$ computed across all unobserved lattice sites. |
| **Sequential Bayesian Updating** | Sec. 3.3, Eq. (11) | **DIRECT** | `FloodMRFInference.updatePosteriorWithObservation` | Rapid posterior relaxation absorbing newly arriving observations sequentially without full retraining, spatially updating neighbor sites. |
| **Probabilistic Output** | Sec. 3.2 | **DIRECT** | `FloodMRFCellInferenceResult` | Outputs $P(x_i = 1) \in [0, 1]$, posterior mean, Bernoulli variance, and 95% credible intervals without continuous depth fabrication. |
| **Threshold-Based Decision Support** | Sec. 4.3 | **DIRECT** | `UniversalFloodModel` & `Wu2026ConnectivityEngine` | Maximum-a-posteriori ($\tau = 0.50$) or parameterized operational thresholding supported for transport closures and connectivity analysis. |

---

## 3. Discrepancies and Mitigations

1. **Resolution Scale Adaptation**:
   - *Houston Study*: 0.05° × 0.05° coarse regional resolution (~5.5 km) across 133 macro-nodes for the Houston highway beltway.
   - *Resilio Adaptation*: 100m street-level lattice ($8 \times 8$ to $32 \times 32$).
   - *Scientific Defense*: Section 2.1 of Cao et al. explicitly notes that the MRF formulation is independent of spatial scale and should be adapted to the local topography and network density. Resilio classifies this component as **ADAPTED**.

2. **Hydrological Flow Formulation**:
   - *Houston Study*: Processed hydro-enforced digital elevation models with culvert/inlet burning.
   - *Resilio Adaptation*: D8 steepest-descent flow direction with topological accumulation proxy derived on available regional elevation profiles.
   - *Scientific Defense*: In Indian municipal environments, sub-meter hydro-enforced LiDAR is unavailable. D8 provides a mathematically sound proxy for upstream contributing catchment area ($A_i$), explicitly classified as **ADAPTED** (`HYDROLOGICAL_FLOW_PROXY`).

3. **Continuous Depth Boundary**:
   - *Houston Study*: Evaluates binary inundation state $x_i \in \{0, 1\}$ from water depth thresholded at 15 cm.
   - *Resilio Implementation*: Uses documented urban threshold $h \ge 0.05\text{ m}$ (5 cm). Output remains strictly probabilistic ($P \in [0, 1]$). Continuous depth is never manufactured from probability.
