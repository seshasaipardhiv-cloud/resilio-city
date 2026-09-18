# STAGE R8.5 — DEPTH VS STATE BOUNDARY REPORT
## Rigorous Architectural Boundary Between Inundation Probability and Continuous Water Depth

**Resilio City Resilience Engine — Stage R8.5**  
**Non-Negotiable Scientific Guard**: Prohibiting Depth Fabrication from Probability (Sections 0, 16, 17, 18, 19)

---

## 1. The Core Scientific Principle

In computational disaster informatics, inferring whether a roadway is inundated ($x_i \in \{0, 1\}$) and quantifying the continuous hydrostatic flood depth ($h \in \mathbb{R}^+$ meters) are fundamentally distinct physical problems:

$$\text{Inundation State: } x_i \in \{0, 1\} \quad \text{vs.} \quad \text{Continuous Water Depth: } h_i \in [0.0, \infty) \text{ meters}$$

- **Cao et al. (2026)** rigorously focuses on **Inundation State Inference**:
  $$P(x_i = 1 \mid X_{obs}, \text{geospatial priors, topology})$$
  The publication derives probabilistic occupancy states from sparse post-disaster photographs, crowdsourced logs, and terrain priors. **It does not solve the 2D Saint-Venant shallow water hydrodynamic equations to yield continuous depth.**
- **Prohibited Anti-Pattern**:
  $$\text{Fabricated Depth} = \text{flood\_probability} \times \text{magic\_multiplier} \quad (\text{STRICTLY PROHIBITED})$$
  Multiplying a probability (e.g. $P = 0.85$) by an arbitrary constant (e.g. $0.5\text{ m}$) to manufacture a depth of $0.425\text{ m}$ is pseudoscience. It fabricates hydrostatic head out of statistical uncertainty.

---

## 2. Strict Architectural Decoupling

Resilio establishes two completely decoupled layers:

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ LAYER A: PROBABILISTIC INUNDATION STATE (Stage R8.5)                         │
│ Engine: FloodMRFEngine & FloodMRFInference                                   │
│ Target: P(flooded | obs, priors) in [0.0, 1.0]                               │
│ Status: MRF_INFERRED, PROBABILISTIC_INUNDATION                               │
│ Output: flood_probability, posterior_mean, std, credible_interval            │
│ Depth Contract: depth_status = UNAVAILABLE (depth_m is undefined / null)     │
└──────────────────────────────────────┬───────────────────────────────────────┘
                                       │ Independent Layers
┌──────────────────────────────────────┴───────────────────────────────────────┐
│ LAYER B: CONTINUOUS WATER DEPTH (Stage R8.3 / R8.4)                          │
│ Engines: FloodObservationStore, Hydraulic 2D Solvers, Modelled Proxy         │
│ Sources: In-situ gauges, calibrated HEC-RAS 2D meshes, CPHEEO fallback       │
│ Status: OBSERVED, HYDRAULIC_MODEL_OUTPUT, MODELLED_PROXY_FALLBACK            │
│ Output: water_depth_m (meters), uncertainty_m                                │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Downstream Transport & Connectivity Behavior

### 3.1 Liu et al. (2026) Road Transport Engine
- **When Continuous Depth is Available**:
  Liu Eq. (2) degrades vehicle operating speed quadratically based on actual hydrostatic depth:
  $$v_{flood} = \begin{cases} v_0 & h = 0 \\ \min(v_0, 0.09 h^2 - 5.529 h + 86.9448) & 0 < h \le 0.30\text{ m} \\ 0\text{ km/h} & h > 0.30\text{ m} \end{cases}$$
- **When Only MRF Flood Probability is Available**:
  - Availability status is set to `DEPTH_UNAVAILABLE_INUNDATION_PROBABILITY_AVAILABLE`.
  - Water depth is set to $0.0\text{ m}$ (depth unavailable).
  - Operating speed is **not degraded** by an invented depth ($v_{flood} = v_0$).
  - The road is **strictly NOT closed** from an invented $0.3\text{ m}$ depth.
  - The dynamic link state preserves `flood_probability` and records `depth_status = 'UNAVAILABLE'`, exposing honest epistemic uncertainty to planners.

### 3.2 Wu et al. (2026) Urban Connectivity Engine
- **When Continuous Depth is Available**:
  Edges with $h \ge 0.30\text{ m}$ are physically severed, and deterministic restoration sequencing evaluates $\Delta E_r$.
- **When Only MRF Flood Probability is Available**:
  - Wu executes `evaluateProbabilisticRestorationSequencing(...)`.
  - Draws $S = 15$ Monte Carlo network realization scenarios where road edges close with probability $P_e(\text{closed})$.
  - Computes expected network efficiency loss:
    $$E[C_{loss}] = \frac{1}{S} \sum_{s=1}^S C_{loss}^{(s)}$$
  - Ranks restoration candidates by expected marginal efficiency gains $E[\Delta E_r]$.
  - Preserves probabilistic reality without asserting false certainty.
