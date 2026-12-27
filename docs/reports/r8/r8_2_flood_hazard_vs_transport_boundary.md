# STAGE R8.2 — FLOOD HAZARD DEPTH GENERATION VS. TRANSPORT RESILIENCE BOUNDARY

**Resilio City Urban Infrastructure Resilience Simulation Platform**  
**Audit Stage:** Stage R8.2 Scientific Delineation  
**Focus:** Explicit Decoupling of Hydrodynamic Hazard Depth Fields and Dynamic Transport Resilience Engines

---

## 1. The Core Scientific Distinction

A critical source of confusion in urban flood modeling is conflating:
1. **The Hydrodynamic Hazard Solver / Inundation Ingestion Layer** (which determines water depth $h(x, y, t)$ and flow velocity $v_{water}(x, y, t)$ across terrain).
2. **The Transport Resilience & Dynamic Traffic Assignment Framework** (which takes water depth $h$ and precipitation rate $p$ as inputs to compute vehicular traffic dynamics, queue spillback, network delay, and restoration sequences).

**Liu et al. (2026)** (*International Journal of Disaster Risk Reduction*, 134, 106024) is a **transport-network resilience framework**, NOT a 2D shallow-water hydrodynamic solver. It does NOT compute Navier-Stokes equations, Saint-Venant equations, or rainfall-runoff cell routing across surface topography. Instead, it accepts spatial flood depth samples $h$ as exogenous boundary conditions to model traffic delay propagation.

Similarly, **Wu et al. (2026)** (*Reliability Engineering & System Safety*, 274, 112459) evaluates post-disaster topological connectivity and greedy restoration scheduling based on severed link sets.

---

## 2. Layer 1: Flood Hazard Depth Generation (`FloodDepthProvider`)

### Role in Resilio City
Determines whether, where, and how deeply each road corridor is inundated during a flood event.

### Sources of Inundation Data
1. **Authoritative City GIS Registries & Satellite Earth Observation (`VALIDATED_CITY_DATASET`)**:
   * **Mumbai:** BMC Monsoon Waterlogging Register (2024-2025) and Sentinel-1 SAR flood inundation polygons.
   * Direct spatial polygon or raster cell intersection determines exact water depth $h_{sample}$.
2. **Hydrodynamic Digital Twin Proxy (`MODELLED_PROXY`)**:
   * **Hyderabad, Bengaluru, Madurai, Pune:** Calibrated urban pluvial terrain proxy (FlowsDT-2026).
   * Ingests digital elevation models (DEM), hydraulic slope, and Horton infiltration/drainage abstraction ($f_{inf} = 15.0\text{ mm/hr}$, $S_{dep} = 5.0\text{ mm}$).
3. **DSM / DTM Relative Road Deck Adjustment (Liu et al. 2026 Eq 2.1)**:
   * To prevent elevated infrastructure (viaducts, flyovers, bridges, embankments) from falsely pooling street-level floodwater, water depth is adjusted:
     $$h_{effective} = \max(0, h_{sample} - (h_{DSM} - h_{DTM}))$$
   * For flyovers and bridges, this clearance elevation protects the road surface ($h_{effective} = 0$), preserving open bypass corridors.
4. **Zero-Fabrication Guard (`UNAVAILABLE`)**:
   * If a city lacks both authoritative spatial layers and elevation terrain models, the system sets `source_type: 'UNAVAILABLE'` and logs `FLOOD_DEPTH_UNAVAILABLE` rather than fabricating synthetic water depths.

---

## 3. Layer 2: Transport Resilience Framework (`Liu2026FloodTransportEngine`)

### Role in Resilio City
Takes the effective water depth $h_{effective}$ from Layer 1 and precipitation telemetry $p(t)$ from weather stations to compute dynamic corridor degradation and network delay.

### The 17 Equations of Liu et al. (2026)
* **Equation 1 (Rainfall Visibility Reduction):**
  $$v_{vis}(t) = v_0 \cdot \left(0.984 - 0.0563 \cdot \sqrt{p_\theta(t)}\right)$$
* **Equation 2 (Flood Depth Speed Degradation):**
  $$v_{flood}(t) = \begin{cases} \min\left(v_0, 0.09 h^2 - 5.529 h + 86.9448\right) & 0 < h \le 30\text{ cm} \\ 0 & h > 30\text{ cm} \text{ (Impassable Cutoff)} \end{cases}$$
* **Equation 3 (Traffic Signal Power Immersion):**
  $$v_{sig}(t) = \begin{cases} 0.5 \cdot v_0 & \text{if signal junction is flooded / power lost} \\ v_0 & \text{otherwise} \end{cases}$$
* **Equation 4 (Combined Operating Free-Flow Speed):**
  $$v_{eff}(t) = \min\left(v_{vis}(t), v_{flood}(t), v_{sig}(t)\right)$$
* **Equation 5 (Dynamic Capacity via Triangular Fundamental Diagram):**
  $$c_a(t) = \frac{v_0 + w}{v_{eff}(t) + w} \cdot \rho_{crit} \cdot v_{eff}(t) \cdot \text{lanes}$$
* **Equations 6–11 (Link Transmission Model / Dynamic Traffic Assignment):**
  * Evaluates vehicle sending flow $S_i(t)$ and receiving capacity $R_i(t)$
  * Solves vehicle transfer $f_{ab}(t) = \min(S_a, R_b)$
  * Enforces vehicle conservation: $N_{in}(t), N_{out}(t)$, and internal link storage / queue accumulation $q_a(t)$
* **Equations 12–14 (Segment Delay Per Unit Distance):**
  $$D_a(t) = \left(\frac{T_a(t)}{l_a} - \frac{T_0}{l_a}\right) \times 3600 \quad (\text{sec/km})$$
* **Equation 15 (Flow-Weighted Network Average Delay):**
  $$D_\theta(t) = \frac{\sum_a q_a(t) \cdot D_a(t)}{\sum_a q_a(t)}$$
* **Equation 16 (Delay Spillover Ratio Outside Flood Footprint):**
  $$\text{Spillover Ratio} = \frac{\sum_{a \notin \text{flood}} \Delta D_a(t)}{\sum_{\text{all } a} \Delta D_a(t)}$$
* **Equation 17 (Time-Integrated Network Resilience Index $R_\theta$):**
  $$R_\theta = \frac{\int_{t_0}^{t_N} D_0(t) \, dt}{\int_{t_0}^{t_N} D_\theta(t) \, dt} \in (0, 1]$$

---

## 4. Layer 3: Network Connectivity & Restoration (`Wu2026ConnectivityEngine`)

### Role in Resilio City
Takes the set of closed links ($h \ge 30\text{ cm}$) produced by Layer 1 & 2 and computes the global network topological efficiency and optimal restoration sequence.

### Formulations of Wu et al. (2026)
* **Global Network Efficiency $E(G)$:**
  $$E(G) = \frac{1}{N(N-1)} \sum_{i \ne j} \frac{1}{d_{ij}}$$
* **Network Connectivity Loss Ratio $C_{loss}$:**
  $$C_{loss} = \frac{E(G_0) - E(G_{flood})}{E(G_0)}$$
* **Marginal Restoration Priority $\Delta E_r$:**
  $$\Delta E_r = E(G_{flood} \cup \{r\}) - E(G_{flood})$$
  Ranks impassable corridors by their marginal contribution to restoring overall municipal reachability.

---

## 5. Architectural Delineation Summary

```mermaid
graph TD
    A[Precipitation & Inundation Data] --> B[FloodDepthProvider]
    B -->|Water Depth h_effective| C[UniversalFloodModel]
    D[Telemetry p_t] --> C
    E[SignalExposureProvider] --> C
    F[TrafficDemandProvider] --> C
    
    subgraph "Layer 1: Hazard Inundation"
    B
    end
    
    subgraph "Layer 2: Transport Resilience (Liu 2026)"
    C -->|v_eff, c_a, Closed Roads| G[Liu2026FloodTransportEngine]
    G -->|LTM Flows, DTA, Queue Spillback| H[Network Delay D_theta]
    G -->|Spillover Ratio| I[Delay Spillover]
    G -->|Time-Integrated Resilience| J[Resilience Index R_theta]
    end
    
    subgraph "Layer 3: Restoration Logistics (Wu 2026)"
    C -->|Impassable Roads Cut Set| K[Wu2026ConnectivityEngine]
    K -->|Global Efficiency E_G| L[Connectivity Loss C_loss]
    K -->|Marginal Delta E_r| M[Prioritized Restoration Sequence]
    end
```

By strictly honoring this boundary, Resilio City provides rigorous, scientifically grounded flood transport simulations that avoid pseudo-scientific claims while delivering exact, actionable municipal intelligence.
