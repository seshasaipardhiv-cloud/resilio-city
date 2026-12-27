# STAGE R8.1 — FLOOD MECHANISM RECONSTRUCTION
## Comprehensive Architecture, Mathematical Formulation & Scientific Grounding

**Resilio City Resilience Engine — Stage R8.1**  
**Classification**: DIRECT SCIENTIFIC IMPLEMENTATION  
**Primary Literature**: 
- **Liu, Y. et al. (2026)**, *"Road transport resilience under extreme rainfall: Integrating multiple impact factors and delay propagation"*, *International Journal of Disaster Risk Reduction* 134, 106024. [DOI: 10.1016/j.ijdrr.2026.106024](https://doi.org/10.1016/j.ijdrr.2026.106024)
- **Wu, M. et al. (2026)**, *"Urban road connectivity assessment and impassable-road restoration sequencing under the impact of flood events"*, *Reliability Engineering & System Safety* 274, 112459. [DOI: 10.1016/j.ress.2026.112459](https://doi.org/10.1016/j.ress.2026.112459)

---

## 1. Executive Summary & Scientific Motivation

Prior to Stage R8.1, the Resilio City flood resilience model relied on a composite of empirical and semi-empirical legacy mechanisms:
1. **Topographic Wetness Index (TWI) Proxy** (Beven & Kirkby, 1979) to estimate relative wetness based on slope and upstream area.
2. **Simplified Infiltration/Runoff Balances** (Chow, 1988) approximating depression storage and drainage rates.
3. **Static Empirical Fragility Curves** (Pregnolato et al., 2017) applied statically to road links without dynamic traffic assignment or delay spillover.

While these legacy formulations provided directional sensitivity (verified in Stage R7.2), they suffered from three fundamental physical and transport-network limitations:
1. **Omission of Non-Flood Meteorological Impacts**: Extreme storm events degrade road operating speeds through reduced visibility and precipitation shear long before surface inundation reaches critical depths.
2. **Omission of Critical Infrastructure Interdependencies**: Electrical substations and traffic signal controllers frequently fail due to flood immersion, severely throttling junction capacity and halving free-flow speeds even when water depths are physically passable for vehicles.
3. **Static vs. Dynamic Network Spillback**: Road closures do not merely eliminate capacity on the flooded link; they induce queue accumulation and spillover congestion that propagates upstream onto unflooded, dry corridors. A static vulnerability model undercounts total network delay by up to 60%.

**Stage R8.1 completely reconstructs the primary flood mechanism** around the cutting-edge 2026 peer-reviewed literature, establishing a rigorous 17-equation Dynamic Traffic Assignment (DTA) and Link Transmission Model (LTM) framework (Liu et al., 2026) paired with a dynamic topological restoration optimization engine (Wu et al., 2026).

---

## 2. Core Scientific Rule & Zero-Fabrication Invariant

### 2.1 The Core Scientific Rule
> **Never call a model "validated" merely because TypeScript compiles, simulation runs, outputs are finite, sensitivity is monotonic, or a map looks plausible.**
>
> True empirical validation requires:
> 1. Independent observational evidence with documented primary provenance.
> 2. Decoupled software/mechanism verification (proving equations operate correctly) separated from observational calibration (measuring goodness-of-fit against real disasters).
> 3. Zero fabrication: unobserved parameters and missing datasets must be explicitly reported as `UNAVAILABLE` rather than masked with synthetic numbers.

### 2.2 Provider Abstraction & Data Availability States
To satisfy the zero-fabrication invariant, Resilio City introduces three dedicated data provider abstractions:
- **`FloodDepthProvider`**: Enforces a 4-tier data hierarchy (`AUTHORITATIVE_RASTER` $\to$ `HYDRAULIC_MODEL_OUTPUT` $\to$ `VALIDATED_CITY_DATASET` $\to$ `MODELLED_PROXY`). If no spatial evidence exists, the engine returns `FLOOD_DEPTH_UNAVAILABLE` rather than inventing synthetic water depths. Incorporates DSM/DTM relative road elevation adjustments:
  $$h_{\text{adj}} = h_{\text{sample}} - (h_{\text{DSM}} - h_{\text{DTM}})$$
- **`SignalExposureProvider`**: Models electrical and traffic signal immersion dependencies. Where signal GIS infrastructure is unmapped, status is explicitly returned as `SIGNAL_DEPENDENCY_UNAVAILABLE` and signal failures are not fabricated.
- **`TrafficDemandProvider`**: Manages Origin-Destination (OD) trip matrices and background traffic flows. Where real sensor counts are absent, status is flagged as `DEMAND_UNAVAILABLE` or `ESTIMATED` rather than falsely claiming empirical calibration.

---

## 3. Mathematical Architecture: Liu et al. (2026) 17-Equation Framework

### 3.1 Multiple-Impact Road Speed Mechanism (Equations 1–4)

#### Equation (1): Rainfall-Induced Visibility Speed Reduction
Rainfall reduces driver sight distance and induces cautious driving behavior. The visibility operating speed $v_{\theta,1}(t)$ is governed by:
$$v_{\theta,1}(t) = v_0 \times \left(0.984 - 0.0563 \times \sqrt{p_\theta(t)}\right)$$
where $v_0$ is the undisturbed free-flow speed (km/h) and $p_\theta(t)$ is the precipitation rate (mm/h). Physical boundary conditions restrict the factor to $[0.20, 0.984]$.

#### Equation (2): Inundation Water Depth Speed Degradation
Water depth $h$ (cm) degrades vehicle operating speed quadratically up to the critical impassability threshold $c = 30\text{ cm}$:
$$v_{\theta,2}(t) = \begin{cases} 
v_0 & \text{if } h = 0 \\
\min\left(v_0,\, 0.09\,h^2 - 5.529\,h + 86.9448\right) & \text{if } 0 < h \le 30\text{ cm} \\
0 & \text{if } h > 30\text{ cm (Impassable / Severed)}
\end{cases}$$

#### Equation (3): Traffic Signal Immersion Failure Dependency
When traffic control signals or power distribution substations suffer flood immersion, uncontrolled intersections operate under four-way stop/yield conditions:
$$v_{\theta,3}(t) = \begin{cases}
0.5 \times v_0 & \text{if signal is in failed state} \\
v_0 & \text{if signal is operational}
\end{cases}$$

#### Equation (4): Combined Restrictive Operating Speed
Drivers and vehicles are bounded simultaneously by the most restrictive active bottleneck constraint:
$$v_{a,\theta}(t) = \min\left\{ v_{\theta,1}(t),\, v_{\theta,2}(t),\, v_{\theta,3}(t) \right\}$$

---

### 3.2 Time-Varying Capacity via Triangular Fundamental Diagram (Equation 5)

Under a triangular fundamental diagram with free-flow speed $v_0$, operating speed $v_{a,\theta}(t)$, backward wave speed $w = 18.0\text{ km/h}$, and critical density $\rho_{\text{crit}} = 28.0\text{ veh/km/lane}$, dynamic capacity $c_{a,\theta}(t)$ is given by:
$$c_{a,\theta}(t) = \left[ \frac{v_0 + w}{v_{a,\theta}(t) + w} \right] \times \rho_{\text{crit}} \times v_{a,\theta}(t) \times \text{lanes}$$
When $v_{a,\theta}(t) = 0$, $c_{a,\theta}(t) = 0$.

---

### 3.3 Dynamic Traffic Assignment (DTA) & Link Transmission Model (Equations 6–11)

The Link Transmission Model (LTM) models traffic propagation via cumulative vehicle counts $N_{a,\text{up}}(t)$ and $N_{a,\text{down}}(t)$ at link boundaries:

- **Sending Capacity (Eq 6)**: Maximum vehicle discharge from link $a$ during interval $\Delta t$:
  $$S_a(t) = \min\left( c_a(t)\,\Delta t,\, N_{a,\text{up}}(t - \tau_a) - N_{a,\text{down}}(t) \right)$$
  where $\tau_a = l_a / v_a(t)$ is the forward free-flow travel time.

- **Receiving Capacity (Eq 7)**: Maximum vehicle inflow link $a$ can accept:
  $$R_a(t) = \min\left( c_a(t)\,\Delta t,\, N_{a,\text{down}}(t - \tau_w) + \rho_{\text{jam}}\,l_a - N_{a,\text{up}}(t) \right)$$
  where $\tau_w = l_a / w$ is the backward shockwave travel time, and $\rho_{\text{jam}} = 120\text{ veh/km/lane}$.

- **Node Vehicle Transfer (Eq 8)**: Conservation at link interfaces:
  $$G_{a \to b}(t) = \min\left( S_a(t),\, R_b(t) \right)$$

- **Queue Accumulation & State Tracking (Eq 9–11)**:
  $$q_a(t) = N_{a,\text{up}}(t) - N_{a,\text{down}}(t)$$

---

### 3.4 Delay Metrics & Spillover Ratio (Equations 14–16)

- **Segment Delay per Unit Distance (Eq 14)**: Delay in seconds per kilometer relative to free-flow baseline:
  $$D_{a,\theta}(t) = \left[ \frac{T_{a,\theta}(t)}{l_a} - \frac{T_{a,0}(t)}{l_a} \right] \times 3600\quad (\text{sec/km})$$

- **Vehicle-Weighted Network Average Delay (Eq 15)**:
  $$D_\theta(t) = \frac{\sum_a q_a(t) \times D_{a,\theta}(t)}{\sum_a q_a(t)}$$

- **Flood Delay Spillover Ratio (Eq 16)**: Fraction of total system delay occurring on unflooded dry roads:
  $$\text{SpilloverRatio}_\theta(t) = \frac{\sum_{a \notin \text{flood}} \Delta D_a(t)}{\sum_{\text{all } a} \Delta D_a(t)}$$

---

### 3.5 Network Resilience Index (Equation 17)

The system-level resilience index $R_\theta \in [0.0, 1.0]$ integrates total delay trajectories over the full duration of the storm and recovery lifecycle:
$$R_\theta = \frac{\int_{0}^{T_{\text{sim}}} D_0(t)\,dt}{\int_{0}^{T_{\text{sim}}} D_\theta(t)\,dt}$$
An undisturbed system scores $R_\theta = 1.0$; severe flooding yields $R_\theta \to 0$.

---

## 4. Topological Connectivity & Restoration Sequencing: Wu et al. (2026)

### 4.1 Global Network Efficiency
To evaluate topological network integrity under road severance, Resilio City implements the Latora-Marchiori global network efficiency metric:
$$E(G) = \frac{1}{N(N - 1)} \sum_{i \ne j} \frac{1}{d_{ij}}$$
where $d_{ij}$ is the shortest path distance between nodes $i$ and $j$. When $i$ and $j$ are disconnected, $d_{ij} = \infty \implies \frac{1}{d_{ij}} = 0$.

### 4.2 Flood Connectivity Loss Ratio
$$C_{\text{loss}} = \frac{E(G_0) - E(G_{\text{flood}})}{E(G_0)}$$

### 4.3 Dynamic Scenario-Specific Restoration Sequencing
Traditional restoration planning prioritizes high-class motorways or roads with high pre-disaster betweenness. Wu et al. (2026) demonstrated that such static heuristics are suboptimal during disaster recovery. 

Resilio City implements marginal efficiency restoration prioritization:
$$\Delta E_r = E\left(G_{\text{flood}} \cup \{r\}\right) - E(G_{\text{flood}})$$
Every impassable link $r$ is evaluated for the marginal network efficiency gain obtained upon its restoration. In disaster scenarios, minor secondary bridges that reconnect isolated urban components often yield a far higher $\Delta E_r$ than major arterial highways with existing parallel detours (rank inversion).

---

## 5. Summary of Architecture Changes

| Feature | Legacy System (Pre-R8.1) | Reconstructed Engine (R8.1) |
|---|---|---|
| **Primary Inundation Model** | TWI Proxy + Infiltration Formula | 4-Tier Spatial Depth Hierarchy (`FloodDepthProvider`) + Hydraulic/Raster Data |
| **Meteorological Speed Impact** | Ignored | Liu et al. (2026) Eq (1) Visibility Reduction |
| **Critical Infrastructure** | Ignored | Liu et al. (2026) Eq (3) Signal/Power Failure (50% speed cap) |
| **Combined Operating Speed** | Single empirical formula | Liu et al. (2026) Eq (4) $\min(v_{\text{vis}}, v_{\text{flood}}, v_{\text{sig}})$ |
| **Link Capacity** | Static multiplier | Liu et al. (2026) Eq (5) Dynamic Triangular Diagram Capacity |
| **Traffic Assignment** | Static road RCI multiplier | Liu et al. (2026) Eq (6-11) Link Transmission Model DTA |
| **Delay Spillover** | Undetected (0% spillover) | Liu et al. (2026) Eq (16) Explicit Spillover Tracking |
| **Network Resilience** | Static mean RCI score | Liu et al. (2026) Eq (17) Time-Integrated Resilience $R_\theta$ |
| **Restoration Priority** | Static highway class ranking | Wu et al. (2026) Marginal Network Efficiency $\Delta E_r$ |
