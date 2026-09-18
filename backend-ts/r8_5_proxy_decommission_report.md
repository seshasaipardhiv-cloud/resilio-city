# STAGE R8.5 — PROXY DECOMMISSION & RELEGATION REPORT
## Formal Relegation of Macro-Basin 1D Mass Balance Proxy to Auxiliary Fallback

**Resilio City Resilience Engine — Stage R8.5**  
**Audit Standard**: Decommissioning Uniform Basin Proxies from Primary Inundation State (Section 30)

---

## 1. Decommissioning Summary

The legacy Resilio flood model generated urban flood states via a 1D regional basin mass balance proxy:
$$\Delta h = \max\left(0, \frac{\text{Rainfall} \times \text{Duration} - (\text{Storage} + \text{Drainage} \times \text{Duration})}{1000}\right)$$
This formula applied uniform depth across an entire metropolitan area based on three regional parameters:
- Regional elevation datum ($z_0$)
- Drainage capacity rate ($D$, mm/h)
- Initial depression storage ($S_0$, mm)

### Formal Status Transition
- **PRE-R8.5 STATUS**: Primary flood state and road closure generator for all corridors lacking direct observations.
- **POST-R8.5 STATUS**: **`MODELLED_PROXY_FALLBACK` / `LEGACY_AUXILIARY`**.
- **NEW PRIMARY INUNDATION STATE**: **`FloodMRFEngine` (Cao et al., 2026 Physics-Informed Bayesian MRF)**.

---

## 2. Relegation Architecture

| Feature | Legacy 1D Basin Proxy | Stage R8.5 Bayesian MRF | Architectural Status |
| :--- | :--- | :--- | :---: |
| **Spatial Granularity** | Single macro-catchment scalar | Discretized $100\text{m}$ spatial grid lattice $G=(V, E)$ | **Replaced** |
| **Topographic Physics** | Constant basin datum | Cell-by-cell elevation gradient & slope | **Replaced** |
| **Drainage Convergence** | Uniform drainage rate (mm/h) | D8 steepest descent flow routing & accumulation proxy | **Replaced** |
| **Infrastructure Vulnerability** | None | Road network intersection topology prior | **Replaced** |
| **Evidence Assimilation** | Static calculation | Bayesian sequential MCMC updating | **Replaced** |
| **Uncertainty Quantification**| None (deterministic scalar) | Posterior mean, std, and 95% credible interval | **Replaced** |
| **Continuous Water Depth** | Used as fallback depth scalar | **Preserved only as fallback** where no hydraulic/gauge data exist | **Relegated to Auxiliary** |

---

## 3. Strict Fallback Guardrails

1. **Anti-Promoting Guard**: The 1D basin proxy is explicitly labeled `MODELLED_PROXY_FALLBACK` in all outputs. It is **never** termed "validated depth", "authoritative", or "measured".
2. **Spatial State Primacy**: Inundation presence ($x_i \in \{0, 1\}$) is determined by the Bayesian MRF posterior probability $P(x_i = 1)$.
3. **Continuous Depth Separation**: Where continuous depth is strictly required by the Liu et al. (2026) transport engine and no gauge/hydraulic data exist, the legacy proxy may provide an auxiliary scalar labeled `MODELLED_PROXY_FALLBACK`. However, if only MRF probability is available, continuous depth remains `UNAVAILABLE` without synthesis.
