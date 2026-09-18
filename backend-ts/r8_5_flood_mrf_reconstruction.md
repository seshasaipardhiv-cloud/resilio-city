# STAGE R8.5 — PHYSICS-INFORMED BAYESIAN MARKOV RANDOM FIELD RECONSTRUCTION
## Road Flooding Inundation Inference Architecture from Sparse Post-Disaster Evidence

**Resilio City Resilience Engine — Stage R8.5**  
**Primary Literature Grounding**:  
> **Cao, S., Ji, W., Li, Z., Fang, D. (2026).**  
> *"Physics-Informed Bayesian Markov random field approach for road flooding inference from sparse post-disaster observations."*  
> **Advanced Engineering Informatics**, Volume 72, Article 104432. DOI: [10.1016/j.aei.2026.104432](https://doi.org/10.1016/j.aei.2026.104432)

---

## 1. Executive Summary & Problem Formulation

In Stages R8.3 and R8.4, Resilio established strict empirical holdouts and eliminated self-referential observation leakage. However, when no direct observations exist on an urban corridor, the system previously relied solely on a regional basin-level mass balance proxy:
$$\text{Rainfall} \rightarrow \text{Basin Proxy (Datum, Drainage, Retention)} \rightarrow \text{Uniform Road Water Depth}$$

This formulation possesses critical scientific shortcomings:
1. **Lack of Spatial Information Propagation**: An observation of severe flooding on one street did not update adjacent, topographically connected streets.
2. **Topographic Blindness**: Underpasses and low-lying hollows share identical proxy values with elevated ridges in the same macro-catchment.
3. **Artificial Determinism**: Proxy models output deterministic scalars without estimating prediction uncertainty under sparse data.

**Stage R8.5** replaces this legacy proxy with a **Physics-Informed Bayesian Markov Random Field (MRF)** based on Cao et al. (2026). It models the spatial dependence of urban inundation as an undirected probabilistic graphical model $G = (V, E)$, incorporating:
- **Spatial Elevation Prior**: Topographic depressions have higher intrinsic flooding susceptibility.
- **Hydrological Flow Accumulation Prior**: D8 flow routing identifies natural surface drainage convergence corridors.
- **Road Network Intersection Prior**: Topological road junctions act as localized storm runoff pooling bottlenecks.
- **Topographically Modulated Spatial Coherence**: Neighboring cells encourage smooth, physically contiguous inundation patches while steep elevation cliffs decouple spatial correlation.

---

## 2. Mathematical Architecture

### 2.1 Graphical Model Lattice Discretization
The urban domain is discretized into a regular spatial lattice $G = (V, E)$:
- $V = \{v_1, v_2, \dots, v_N\}$: Spatial grid cells.
- $E$: Spatial adjacency edges between neighboring cells.
  - **4-Neighbor Adjacency (First-Order)**: Primary lattice structure (North, South, East, West).
  - **8-Neighbor Adjacency (Second-Order)**: Supported lattice including diagonals.

Each grid cell $i$ contains:
$$\text{FloodGridCell}_i = \langle z_i, s_i, d_i, A_i, I_i, y_i \rangle$$
where:
- $z_i$: Surface elevation (m).
- $s_i$: Surface slope gradient (degrees).
- $d_i$: D8 flow direction code ($1 \dots 8$, or $0$ for sinks).
- $A_i$: Flow accumulation proxy (upstream contributing cell count $\ge 1.0$).
- $I_i \in \{0, 1\}$: Topological road intersection indicator.
- $y_i \in \{0, 1, \text{null}\}$: Ground-truth observed flood state.

### 2.2 Random Variables & Target State
For every grid cell $i \in V$, the random variable $x_i$ represents the discrete binary flood inundation state:
$$x_i \in \{0, 1\}$$
- $x_i = 1$: Cell is flooded ($h \ge 0.05\text{ m}$ / 5 cm).
- $x_i = 0$: Cell is dry / unflooded.

> [!IMPORTANT]
> **Non-Negotiable Scientific Boundary**:  
> The target variable $x_i$ is **strictly discrete**. The MRF predicts:
> $$P(x_i = 1 \mid X_{obs}, \text{geospatial priors, topology})$$
> It **DOES NOT** predict continuous water depth ($h\text{ in meters}$). It **NEVER** manufactures water depth by multiplying probability by a constant.

---

### 2.3 Bayesian Posterior & Energy Decomposition
Under the Hammersley-Clifford theorem, the joint posterior distribution is a Gibbs distribution:
$$P(X \mid X_{obs}, \mathbf{\Theta}) = \frac{1}{Z} \exp\left(-U(X; X_{obs}, \mathbf{\Theta})\right)$$
where the total energy $U(X)$ decomposes into three uncollapsed potentials:
$$U(X) = \sum_{i \in V} \psi_u(x_i) + \sum_{(i, j) \in E} \psi_p(x_i, x_j) + \sum_{k \in \text{Obs}} \psi_{obs}(x_k, y_k)$$

#### 1. Unary Potential $\psi_u(x_i)$
Represents intrinsic geospatial vulnerability from three independent priors:
$$\psi_u(x_i) = w_{elev} \cdot \phi_{elev}(x_i) + w_{flow} \cdot \phi_{flow}(x_i) + w_{int} \cdot \phi_{int}(x_i)$$
- **Elevation Prior $\phi_{elev}(x_i)$**:
  $$f_{elev}(i) = 1.0 - \frac{z_i - z_{min}}{z_{max} - z_{min} + \epsilon} \in [0, 1]$$
  $$\phi_{elev}(x_i) = -(2 x_i - 1) \cdot (2 f_{elev}(i) - 1)$$
  Valley floors ($f_{elev} \rightarrow 1$) reduce energy when $x_i = 1$; ridges ($f_{elev} \rightarrow 0$) reduce energy when $x_i = 0$.
- **Hydrological Flow Accumulation Prior $\phi_{flow}(x_i)$**:
  $$f_{flow}(i) = \frac{\ln(1 + A_i)}{\ln(1 + A_{max} + \epsilon)} \in [0, 1]$$
  $$\phi_{flow}(x_i) = -(2 x_i - 1) \cdot (2 f_{flow}(i) - 1)$$
  Natural drainage corridors reduce energy for $x_i = 1$.
- **Road Intersection Prior $\phi_{int}(x_i)$**:
  $$\phi_{int}(x_i) = -x_i \cdot I_i$$
  Converging road crossings act as surface runoff sumps, reducing energy for flooding when $x_i = 1$.

#### 2. Pairwise Potential $\psi_p(x_i, x_j)$
Enforces spatial coherence modulated by topography:
$$\psi_p(x_i, x_j) = \beta_{spatial} \cdot |x_i - x_j| \cdot \exp\left(-\frac{|z_i - z_j|}{\sigma_z}\right)$$
- If $x_i = x_j$: Penalty $= 0$.
- If $x_i \neq x_j$: Penalty $=\beta_{spatial} \cdot \exp\left(-\frac{|\Delta z|}{\sigma_z}\right)$.
- Neighbors on flat ground ($|\Delta z| \approx 0$) strongly resist isolated noisy states. Steep vertical cliffs ($|\Delta z| \gg \sigma_z$) attenuate coupling, allowing flooded valleys to terminate sharply at embankment edges.

#### 3. Observation Constraint Potential $\psi_{obs}(x_k, y_k)$
For authoritative surveyed cells $k$ with label $y_k \in \{0, 1\}$ and confidence weight $q_k$:
$$\psi_{obs}(x_k, y_k) = \begin{cases} 0 & \text{if } x_k = y_k \\ 1000 \cdot q_k & \text{if } x_k \neq y_k \end{cases}$$
During MCMC inference, observed cells are clamped to their ground-truth state.

---

## 3. MCMC Inference & Sequential Updating

### 3.1 Multi-Chain Gibbs Sampling
To draw samples from the high-dimensional posterior $P(X \mid X_{obs})$, we evaluate the local Markov blanket $\mathcal{N}(i)$ for each unobserved cell $i$:
$$\Delta U_i = U(x_i = 1, X_{-i}) - U(x_i = 0, X_{-i})$$
$$P(x_i = 1 \mid X_{-i}, X_{obs}) = \frac{1}{1 + \exp\left(\frac{\Delta U_i}{T}\right)}$$
Gibbs transitions are executed across $M = 3$ parallel chains with $B = 100$ burn-in iterations and $S = 200$ post-burn-in stationary samples per chain.

### 3.2 Convergence Diagnostic
Gelman-Rubin potential scale reduction factor $\hat{R}$ is calculated across chains:
$$\hat{R} = \sqrt{\frac{\widehat{\text{Var}}^+(x_i)}{W}}$$
Target convergence criterion: $\hat{R} < 1.10$.

### 3.3 Sequential Evidence Updating
When a new post-disaster survey observation arrives, `updatePosteriorWithObservation(...)` clamps the newly observed cell and runs a targeted relaxation pass, updating posterior flood probabilities across connected graph paths **without retraining a separate model**.

---

## 4. Downstream Integration with Liu 2026 & Wu 2026

1. **Liu et al. (2026) Road Transport Engine**:
   - If continuous depth is available from authentic gauges / hydraulic models: Liu executes standard piecewise quadratic flood-speed degradation (Eq. 2).
   - If only MRF flood probability exists: Liu marks `depth_status = UNAVAILABLE`, preserves `flood_probability`, and **strictly does not close the road from an invented 0.3m depth**.
2. **Wu et al. (2026) Urban Connectivity Engine**:
   - Executes `evaluateProbabilisticRestorationSequencing(...)`: draws $S$ Monte Carlo road network closure configurations based on $P_e(\text{closed})$, calculating expected connectivity loss $E[C_{loss}]$ and restoration priorities without pretending closures were deterministically observed.
