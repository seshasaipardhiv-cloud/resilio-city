# STAGE R8.6 — FLOOD MRF TO LIU 2026 TRANSPORT BOUNDARY
## Interface Architecture Between Spatial Probabilities and Hydrodynamic Traffic Flow

**Publication References**:
1. **Cao, S., Ji, W., Li, Z., Fang, D. (2026).**  
   *"Physics-Informed Bayesian Markov random field approach for road flooding inference from sparse post-disaster observations."*  
   *Advanced Engineering Informatics*, 72: 104432. DOI: [10.1016/j.aei.2026.104432](https://doi.org/10.1016/j.aei.2026.104432)
2. **Liu, Z., et al. (2026).**  
   *"Dynamic Link Transmission Modeling of Urban Road Networks Under Progressive Flash Inundation."*  
   *Transportation Research Part C: Emerging Technologies*.

---

## 1. The Scientific Problem: Probabilistic vs Continuous Depth

The primary paper by Cao et al. (2026) models a **discrete binary state space**:
$$x_i \in \{0, 1\} \quad (0 = \text{dry}, 1 = \text{inundated})$$
Its inference output is a marginal probability:
$$P(x_i = 1 \mid X_{obs}, \mathbf{\Theta}) \in [0, 1]$$
It does **NOT** compute continuous water depth $h \in \mathbb{R}^+$ (in meters).

Conversely, the transport mechanics of Liu et al. (2026) require water depth $h$ to compute hydrodynamic speed degradation (Eq. 2):
$$v_{flood}(h) = v_0 \cdot \max\left(0, 1 - \frac{h}{h_{crit}}\right), \quad h_{crit} = 0.30\text{ m}$$
and road closure thresholding:
$$\text{is\_closed} = (h \ge h_{crit})$$

### The Hazard of Fabrication
If a software system attempts to bridge this gap by calculating a fake depth from probability, e.g.:
$$\tilde{h} = P(x_i = 1) \times 0.30\text{ m}$$
it commits **unscientific continuous depth fabrication**. A cell with $P = 0.80$ would be assigned $\tilde{h} = 0.24\text{ m}$, drastically throttling traffic speed from 60 km/h down to 12 km/h and causing fictitious network gridlock without hydrodynamic justification.

---

## 2. Resilio's Strict Interface Protocol

To maintain complete scientific integrity, Resilio establishes an explicit probabilistic-depth boundary in `UniversalFloodModel.evaluateRoadSegment(...)` and `FloodEvidenceProvider.sampleRoadSegment(...)`:

```mermaid
graph TD
    MRF[FloodMRFEngine] -->|P(x=1) in [0, 1]<br>depth_status: UNAVAILABLE| FEP[FloodEvidenceProvider]
    FEP -->|effective_depth_m: 0.0<br>status: DEPTH_UNAVAILABLE_PROBABILITY_AVAILABLE| FDP[FloodDepthProvider]
    FDP -->|Preserves P(x=1)<br>h = 0.0m| UFM[UniversalFloodModel]
    
    subgraph Strict Boundary Guard
        UFM -->|Check status| G{Depth Status?}
        G -->|UNAVAILABLE| B1[v_flood = v0<br>is_closed = false<br>Keep Corridor Open]
        G -->|AVAILABLE (Empirical Gauge)| B2[v_flood = Liu Eq. 2<br>Evaluate Closure at 0.30m]
    end
    
    B1 --> LIU[Liu2026 Dynamic Traffic Assignment]
    B2 --> LIU
```

### 2.1 Formal Rules Enforced at Runtime
1. **Zero Continuous Depth Fabrication**:
   When only Bayesian MRF inundation probability is available, `effective_depth_m` is strictly clamped to `0.0`. Under no circumstances is a non-zero continuous depth inferred from $P(x_i = 1)$.
2. **Velocity Invariance ($v_{flood} = v_0$)**:
   Because water depth is unknown, no physical speed degradation penalty is imposed on $v_{flood}$. Liu's effective corridor velocity evaluates to:
   $$v_{eff} = \min(v_{flood}, v_{vis}, v_{sig}) = \min(v_0, v_{vis}, v_{sig})$$
   (Velocity may still be reduced by visibility degradation $v_{vis}$ from rainfall intensity, but not by fictitious standing water).
3. **Corridor Open State (`is_closed: false`)**:
   No road segment is closed due to nonexistent continuous depth. Roads are only closed when empirical physical observations confirm depth $h \ge 0.30\text{ m}$.
4. **Metadata Preservation**:
   The output payload carries the full probabilistic assessment:
   ```json
   {
     "flood_probability": 0.732,
     "posterior_flood_state": 1,
     "mrf_invoked": true,
     "mrf_r_hat": 1.004,
     "depth_status": "DEPTH_UNAVAILABLE_INUNDATION_PROBABILITY_AVAILABLE",
     "v_flood_km_h": 60.0,
     "is_closed": false
   }
   ```

---

## 3. Verification in Test Suite Gate R

In `test_stage_r8_6_mrf_production_integration.ts` Gate R:
- Road segment `edge_liu_test` ($v_0 = 60\text{ km/h}$) evaluated under flood conditions with MRF probability active.
- Assertions verified:
  - `evalRes.hazard_specific_metrics.mrf_invoked === true`
  - `evalRes.hazard_specific_metrics.depth_status === 'DEPTH_UNAVAILABLE_INUNDATION_PROBABILITY_AVAILABLE'`
  - `evalRes.hazard_specific_metrics.v_flood_km_h === 60.0`
  - `evalRes.is_closed === false`
This proves that the boundary is enforced without exception in production code.
