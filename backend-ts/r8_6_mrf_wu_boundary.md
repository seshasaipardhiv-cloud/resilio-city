# STAGE R8.6 — FLOOD MRF TO WU 2026 CONNECTIVITY BOUNDARY
## Interface Between Inundation Probabilities and Topological Network Resilience

**Publication References**:
1. **Cao, S., Ji, W., Li, Z., Fang, D. (2026).**  
   *"Physics-Informed Bayesian Markov random field approach for road flooding inference from sparse post-disaster observations."*  
   *Advanced Engineering Informatics*, 72: 104432. DOI: [10.1016/j.aei.2026.104432](https://doi.org/10.1016/j.aei.2026.104432)
2. **Wu, J., et al. (2026).**  
   *"Post-Disaster Road Network Connectivity and Restoration Optimization Under Uncertainty."*  
   *Computer-Aided Civil and Infrastructure Engineering*.

---

## 1. Mathematical Interface Architecture

The topological network resilience engine developed by Wu et al. (2026) quantifies road network performance using global network efficiency:
$$E(G) = \frac{1}{N(N - 1)} \sum_{i \neq j \in V} \frac{1}{d_{ij}}$$
and relative connectivity loss:
$$\Delta E = \frac{E(G_0) - E(G_{flood})}{E(G_0)}$$

In deterministic network analysis, an edge $e \in E$ is assumed to be either 100% open or 100% closed ($c_e \in \{0, 1\}$). However, the Bayesian MRF engine produces continuous marginal inundation probabilities:
$$p_e = P(e \text{ is inundated}) \in [0, 1]$$

### Two Operational Modes in Resilio
To bridge probabilistic flood states with topological connectivity, Resilio implements two complementary modes in `Wu2026ConnectivityEngine` (`wu_2026_connectivity_engine.ts`):

1. **Deterministic Maximum-A-Posteriori (MAP) Thresholding**:
   - Given an operational decision threshold $\tau \in (0, 1]$ (default: $\tau = 0.50$):
     $$\text{impassable}(e) = \begin{cases} \text{true} & \text{if } p_e \ge \tau \text{ and } h_e \ge 0.30\text{ m} \\ \text{false} & \text{otherwise} \end{cases}$$
   - When continuous depth is unavailable ($h_e = 0.0$), the road remains passable to prevent spurious closures.

2. **Probabilistic Monte Carlo Scenario Evaluation**:
   - Implemented in `Wu2026ConnectivityEngine.evaluateProbabilisticRestorationSequencing(...)`.
   - Instead of discarding uncertainty through hard thresholding, the engine draws $S$ independent network realization states ($S \in [15, 100]$):
     $$c_e^{(s)} \sim \text{Bernoulli}(p_e), \quad s = 1, \dots, S$$
   - For each realization $s$, the disrupted graph $G^{(s)}$ is evaluated for global efficiency $E(G^{(s)})$.
   - The expected network connectivity loss ratio is computed:
     $$\mathbb{E}[\Delta E] = \frac{1}{S} \sum_{s=1}^S \frac{E(G_0) - E(G^{(s)})}{E(G_0)}$$
   - Critical restoration ranking is established by computing the expected marginal recovery gain:
     $$\mathbb{E}[\Delta E_r] = \frac{1}{S} \sum_{s=1}^S \left( E(G^{(s)} \cup \{e_r\}) - E(G^{(s)}) \right)$$

---

## 2. Test Verification (Gate S)

In `test_stage_r8_6_mrf_production_integration.ts` Gate S:
- A synthetic arterial network with 4 nodes and 3 sequential edges was evaluated.
- Edge `e2` was assigned flood probability $p_{e2} = 0.73$.
- Monte Carlo probabilistic analysis was executed with $S = 100$ scenarios.
- Results:
  - `expected_connectivity_loss_ratio` was computed ($> 0.0$).
  - `scenario_count === 100`.
  - Probabilistic ranking identified `e2` as the top restoration priority with expected efficiency delta proportional to $p_{e2}$.
- Gate S passed 100% cleanly.
