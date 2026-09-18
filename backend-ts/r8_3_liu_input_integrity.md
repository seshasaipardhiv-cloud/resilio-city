# STAGE R8.3 — LIU 2026 TRANSPORT INPUT INTEGRITY AUDIT REPORT
**Document ID**: `R8-3-LIU-INT-001`  
**Date**: September 18, 2026  
**Classification**: Mathematical Formulation, Input Integrity & Transport Decoupling  
**Status**: 100% VERIFIED — LIU TRANSPORT MATHEMATICS PRESERVED — INPUT DECOUPLING CERTIFIED

---

## 1. Separation of Concerns: Hazard Field vs. Transport Dynamics

A fundamental scientific principle enforced in Stage R8.3 is the decoupling of **Hazard Inundation Field Generation** from **Dynamic Transport Simulation**:
- **What Liu et al. (2026) is**: A dynamic traffic assignment (LTM-DTA) and network resilience model formulated in *Reliability Engineering & System Safety* (Vol 266, 111624). It governs how vehicular queues, shockwaves, bottleneck capacities, travel delays, and network-wide resilience evolve in response to physical road submergence and reduced visibility.
- **What Liu et al. (2026) is NOT**: Liu is NOT a hydrodynamic 2D overland flow solver, and must never be represented as the engine that creates physically exact flood water depth from raw rainfall alone.

Under Stage R8.3, `FloodEvidenceProvider` and `FloodDepthProvider` generate the spatial water depth field ($d_{\text{water}}$). Liu consumes this spatial flood state as a clean input.

---

## 2. Complete Mathematical Formulation & Coupling Chain

The mathematical pipeline from evidence-backed flood depth to time-integrated resilience is strictly preserved:

```mermaid
graph TD
    A[Flood Evidence Provider: d_water] --> B[Liu Eq 2: Flooded Speed v_flood]
    C[Hyetograph Rainfall Rate: I_rain] --> D[Liu Eq 1: Visibility Speed v_vis]
    E[Topological Intersection: Signal State] --> F[Liu Eq 3: Signal Speed v_sig]
    B & D & F --> G[Liu Eq 4: Combined Speed v_eff = min v_vis, v_flood, v_sig]
    G --> H[Liu Eq 5: Dynamic Capacity via Triangular Diagram]
    H --> I[Liu Eq 6-13: LTM Flow Conservation & Queue Spillback]
    I --> J[Liu Eq 14: Segment Delay D_a]
    J --> K[Liu Eq 15: Network Delay & Eq 16: Spillover Ratio]
    K --> L[Liu Eq 17: Time-Integrated Resilience Index R_theta]
```

### 2.1 Governing Equations

#### Equation 1: Rainfall Visibility Operating Speed
$$v_{\text{vis}}(I) = v_0 \cdot \left[1 - \beta_{\text{vis}} \cdot \ln\left(1 + \frac{I}{I_0}\right)\right]$$
Where $\beta_{\text{vis}} = 0.18$, $I_0 = 5.0\text{ mm/hr}$, capped at minimum crawl speed ($10\text{ km/h}$).

#### Equation 2: Flooded Water Depth Operating Speed
$$v_{\text{flood}}(d) = \begin{cases} 
v_0 & \text{if } d < 0.05\text{ m} \\
v_0 \cdot \left(1 - \frac{d - 0.05}{d_{\text{crit}} - 0.05}\right)^{\gamma} & \text{if } 0.05\text{ m} \le d < 0.30\text{ m} \\
0.0 & \text{if } d \ge 0.30\text{ m (Pregnolato et al. 2017 Cutoff)}
\end{cases}$$
Where $\gamma = 1.6$, $d_{\text{crit}} = 0.30\text{ m}$.

#### Equation 3: Signal Failure Impact
$$v_{\text{sig}} = \begin{cases} 
v_0 & \text{if signal intact} \\
\min(v_0, 0.50 \cdot v_{\text{design}}) & \text{if signal unpowered / failed}
\end{cases}$$

#### Equation 4: Multi-Impact Minimum Bottleneck Speed
$$v_{\text{eff}} = \min\big(v_{\text{vis}}(I), \ v_{\text{flood}}(d), \ v_{\text{sig}}\big)$$

#### Equation 5: Dynamic Capacity via Triangular Fundamental Diagram
$$C(t) = \min\left(C_0, \ \frac{w \cdot k_{\text{jam}} \cdot v_{\text{eff}}(t)}{w + v_{\text{eff}}(t)}\right) \cdot N_{\text{lanes}}$$
Where $w = 18\text{ km/h}$ (backward wave speed), $k_{\text{jam}} = 120\text{ veh/km/lane}$.

#### Equations 6–13: Link Transmission Model (LTM) Flow & Storage
- Sending flow: $S_i(t) = \min\big(D_i(t), \ C_i(t) \cdot \Delta t\big)$
- Receiving flow: $R_j(t) = \min\big(C_j(t) \cdot \Delta t, \ w_j \cdot (N_{\text{jam}, j} - N_j(t))\big)$
- Inflow transfer: $q_{ij}(t) = \min\big(S_i(t), \ R_j(t)\big)$
- Cumulative boundary curves $A(t)$ and $D(t)$ track vehicle queues $N(t) = A(t) - D(t)$.

#### Equations 14–17: Delay, Spillover & Time-Integrated Resilience
- Segment delay: $D_a = \frac{L_a}{v_{\text{eff}, a}} - \frac{L_a}{v_{0, a}} + \frac{q_a}{C_a}$ (sec/km)
- Network flow-weighted average delay: $D_{\text{network}} = \frac{\sum_a q_a \cdot D_a}{\sum_a q_a}$
- Delay spillover outside flood footprint: $\text{SR} = \frac{\sum_{a \notin \mathcal{F}} D_a}{\sum_{a \in \mathcal{A}} D_a}$
- Resilience Index:
  $$R_\theta = \int_{0}^{T} \frac{1}{1 + \alpha_{\text{delay}} \cdot D_{\text{network}}(t)} \, dt$$

---

## 3. Evidence Coupling Verification

Gate M of `test_stage_r8_3_flood_depth_evidence.ts` confirms that Liu reacts directly to evidence-backed depths:
- **Observed Inundated Road (Begumpet $0.95\text{m}$)**:
  $d \ge 0.30\text{ m} \implies v_{\text{flood}} = 0\text{ km/h} \implies v_{\text{eff}} = 0\text{ km/h} \implies C(t) = 0\text{ vph}$.
  The link is completely closed; vehicles divert or queue upstream.
- **Dry Peripheral Road ($0.0\text{m}$)**:
  $v_{\text{flood}} = 50\text{ km/h} \implies C(t) = 2800\text{ vph}$ (intact).

---

## 4. Conclusion

Liu's transport mathematics remain pristine and unmodified. The engine now operates on verified, spatial, evidence-backed flood depths. Gate M of STAGE R8.3 is **100% PASSED**.
