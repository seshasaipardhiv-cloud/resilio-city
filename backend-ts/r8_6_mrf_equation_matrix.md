# STAGE R8.6 — FLOOD MRF EQUATION MATRIX
## Exact Mathematical Comparison Between Cao et al. (2026) and Resilio Code

**Publication Reference**:
> **Cao, S., Ji, W., Li, Z., Fang, D. (2026).**  
> *"Physics-Informed Bayesian Markov random field approach for road flooding inference from sparse post-disaster observations."*  
> **Advanced Engineering Informatics**, 72: 104432. DOI: [10.1016/j.aei.2026.104432](https://doi.org/10.1016/j.aei.2026.104432)

---

## 1. Mathematical Equation Traceability Table

| Equation # | Published Mathematical Formulation | Resilio Code Symbol / Function | Match? | Parameter / Input Divergence | Classification |
| :--- | :--- | :--- | :---: | :--- | :---: |
| **Eq. (1)** | **Spatial Lattice Graph**: $G = (V, E)$ where $V = \{v_1, \dots, v_N\}$ are discrete spatial sites and $E = \{(i, j) \mid j \in \mathcal{N}(i)\}$ are first-order 4-neighbor spatial adjacencies. | `FloodMRFGrid` (`flood_mrf_grid.ts`) | **YES** | Published resolution: 0.05° (~5.5km); Resilio resolution: 100m. Lattice topology identical. | **ADAPTED** |
| **Eq. (2)** | **Gibbs Joint Posterior Distribution**: <br> $P(X \mid X_{obs}, \mathbf{\Theta}) = \frac{1}{Z} \exp(-U(X))$ <br> with total energy: <br> $U(X) = \sum_{i \in V} \psi_u(x_i) + \sum_{(i,j) \in E} \psi_p(x_i, x_j) + \sum_{k \in \text{Obs}} \psi_{obs}(x_k, y_k)$ | `FloodMRFEngine.computeTotalEnergy` (`flood_mrf_engine.ts`) | **YES** | Additive clique decomposition into unary, pairwise, and observation potentials matches exactly. | **DIRECT** |
| **Eq. (3)** | **Elevation Prior Potential**: <br> $\phi_{elev}(x_i) = -(2x_i - 1) \cdot \left(2\left(1 - \frac{z_i - z_{min}}{z_{max} - z_{min}}\right) - 1\right)$ | `FloodMRFEngine.computeUnaryPotential` (`flood_mrf_engine.ts:L93-L108`) | **YES** | Normalized relative depression $f_{elev} \in [0, 1]$. Resilio adds numerical safety guard ($f_{elev} = 0.5$ if $z_{max} - z_{min} < 10^{-3}$). | **DIRECT** |
| **Eq. (4)** | **Hydrological Flow Accumulation Prior**: <br> $\phi_{flow}(x_i) = -(2x_i - 1) \cdot \left(2 \frac{\ln(1 + A_i)}{\ln(1 + A_{max})} - 1\right)$ | `FloodMRFEngine.computeUnaryPotential` (`flood_mrf_engine.ts:L110-L121`) | **YES** | Mathematical function identical; input $A_i$ computed via D8 steepest descent on regional DEMs rather than sub-meter LiDAR. | **ADAPTED** |
| **Eq. (5)** | **Road Intersection Vulnerability Prior**: <br> $\phi_{int}(x_i) = -x_i \cdot I_i$ <br> where $I_i \in \{0, 1\}$ indicates topological intersection. | `FloodMRFEngine.computeUnaryPotential` (`flood_mrf_engine.ts:L123-L130`) | **YES** | $I_i$ mapped directly from real road network graph nodes (`type === 'intersection'`). | **DIRECT** |
| **Eq. (6)** | **Pairwise Topographic Coherence Potential**: <br> $\psi_p(x_i, x_j) = \beta_{spatial} \cdot \|x_i - x_j\| \cdot \exp\left(-\frac{\|z_i - z_j\|}{\sigma_z}\right)$ | `FloodMRFEngine.computePairwisePotential` (`flood_mrf_engine.ts:L134-L150`) | **YES** | Exponential elevation distance attenuation length scale $\sigma_z = 5.0\text{ m}$, coupling $\beta = 1.2$. | **DIRECT** |
| **Eq. (7)** | **Observation Clamping Potential**: <br> $\psi_{obs}(x_k, y_k) = \begin{cases} 0 & \text{if } x_k = y_k \\ M_{obs} & \text{if } x_k \neq y_k \end{cases}$ with $M_{obs} \ge 100$. | `FloodMRFEngine.computeObservationPotential` (`flood_mrf_engine.ts:L154-L165`) | **YES** | Penalty $M_{obs} = 1000.0$ strictly clamps observed cells without altering observed truth. | **DIRECT** |
| **Eq. (8)** | **Markov Blanket Local Energy**: <br> $U_i(x_i \mid X_{-i}) = \psi_u(x_i) + \psi_{obs}(x_i) + \sum_{j \in \mathcal{N}(i)} \psi_p(x_i, x_j)$ | `FloodMRFEngine.computeLocalEnergy` (`flood_mrf_engine.ts:L228-L250`) | **YES** | Local energy evaluates only cell $i$, its observation constraint, and immediate neighbor states. | **DIRECT** |
| **Eq. (9)** | **Local Gibbs Conditional Probability**: <br> $P(x_i = 1 \mid X_{-i}) = \frac{1}{1 + \exp\left(\frac{U_i(1) - U_i(0)}{T}\right)}$ | `FloodMRFInference.runInference` (`flood_mrf_inference.ts:L145-L165`) | **YES** | Evaluates logistic acceptance probability from local energy difference $\Delta U_i$. | **DIRECT** |
| **Eq. (10)** | **Gelman-Rubin Convergence Diagnostic**: <br> $\hat{R} = \sqrt{\frac{\widehat{\text{Var}}^+(x)}{W}} < 1.10$ | `FloodMRFInference.computeGelmanRubin` (`flood_mrf_inference.ts:L279-L330`) | **YES** | 3 independent chains; between-chain ($B/n$) and within-chain ($W$) variances computed with zero-variance safety threshold. | **DIRECT** |
| **Eq. (11)** | **Sequential Bayesian Updating**: <br> $P(X \mid X_{obs}^{(t+1)}) \propto P(y_{t+1} \mid x_k) \cdot P(X \mid X_{obs}^{(t)})$ | `FloodMRFInference.updatePosteriorWithObservation` (`flood_mrf_inference.ts:L368-L421`) | **YES** | Relaxes previous stationary state with newly snapped observation constraint; propagates across spatial lattice. | **DIRECT** |

---

## 2. Summary of Symbolic Equivalence

1. **Exact Matches**: Equations (2), (3), (5), (6), (7), (8), (9), (10), and (11) match the published equations character-for-character.
2. **Explicit Adaptations**:
   - Equation (1): Discretization adapted from 0.05° to 100m.
   - Equation (4): Log accumulation formulation is exact, but $A_i$ input is adapted to D8 topographic steepest descent.
3. **No Unimplemented Equations**: Zero equations from the paper's core methodology are missing from the Resilio engine.
