# Stage R7.1 Flood Physics Validation Report
**Model:** `resilio_universal_flood_2026_flowsdt`  
**Primary References:** FlowsDT (2026), Shand et al. (2011), Pregnolato et al. (2017), Beven & Kirkby (1979), Liu et al. (2026)  
**Status:** `VERIFIED FOR IMPLEMENTED MECHANISMS`

---

## 1. Physical Formulation & Governing Equations

### 1.1 Hydrological Infiltration & Urban Drainage Dissipation
In urban pluvial flooding, short-duration cloudbursts overwhelm drainage capacities, generating rapid overland accumulation. Longer-duration storms allow continuous soil infiltration and municipal drainage evacuation:

$$R_{net} = \max\left(0,\, P - S_{dep} - \min\left(P - S_{dep},\, f_{inf} \cdot t_{dur} \cdot \kappa\right)\right)$$

Where:
- $P$: Total rainfall depth ($\text{mm}$)
- $S_{dep}$: Depression storage ($5.0\text{ mm}$ default)
- $f_{inf}$: Infiltration/drainage dissipation rate ($15.0\text{ mm/hr}$)
- $t_{dur}$: Storm duration ($\text{hrs}$)
- $\kappa$: Effective drainage efficiency factor ($0.35$)

### 1.2 Basin Pooling & Topographic Wetness Index (TWI)
Water depth ($d_w$) is accumulated as a function of net runoff and topographic basin morphology:

$$TWI = \ln\left(\frac{a}{\tan \beta}\right)$$

$$I_{dep} = \max\left(0,\, \min\left(1.0,\, \left(1.0 - \frac{\beta}{0.05}\right) \cdot 0.6 + \frac{TWI - 4.0}{10.0} \cdot 0.4\right)\right)$$

$$d_w = \min\left(3.5,\, \frac{R_{net}}{1000} \cdot (1.2 + 2.5 \cdot I_{dep} + S_{river})\right)$$

### 1.3 Shand et al. (2011) Vehicle Instability Thresholds
Flow velocity is computed using Manning's equation for overland sheet flow:

$$v = \frac{1}{n} \cdot d_w^{2/3} \cdot S^{1/2}$$

Vehicle hazard is governed by the depth-velocity product ($d_w \cdot v$):
- **Safe:** $d_w \cdot v < 0.3\text{ m}^2\text{/s}$ and $d_w < 0.2\text{ m}$
- **Caution / High Clearance Only:** $0.3 \le d_w \cdot v < 0.6\text{ m}^2\text{/s}$
- **Impassable / Danger to Vehicles:** $d_w \cdot v \ge 0.6\text{ m}^2\text{/s}$ or $d_w \ge 0.5\text{ m}$

### 1.4 Pregnolato et al. (2017) Operating Speed Degradation
Vehicle operating velocity degrades non-linearly with water depth:

$$v(d_w) = v_0 \cdot \exp\left(-0.0077 \cdot (d_w \cdot 100)^{1.85}\right)$$

### 1.5 Road Condition Impairment (RCI) Drop
Permanent pavement damage and temporary water impoundment cause road condition degradation:

$$\Delta RCI = \text{round}\left(RCI_0 \cdot (\Delta_{severity} + \min(0.20,\, d_w \cdot 0.25)) \cdot \max(0.2,\, I_{norm})\right)$$

---

## 2. Experimental Verification Results

The automated verification suite evaluated identical road segments under varying storm durations and total rainfalls:

| Test Case | Rainfall ($P$) | Duration ($t_{dur}$) | Inundation Depth ($d_w$) | Velocity ($v$) | Hazard ($d_w \cdot v$) | $P(closure)$ | Network Closed Roads | RCI Drop |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Cloudburst Flash Flood** | $120\text{ mm}$ | $1.0\text{ hr}$ | **$0.448\text{ m}$** | $0.62\text{ m/s}$ | $0.278\text{ m}^2\text{/s}$ | **$0.768$** | **$16$ / $20$** | **$636.0$** |
| **Steady Dissipated Rain** | $120\text{ mm}$ | $6.0\text{ hrs}$ | **$0.320\text{ m}$** | $0.50\text{ m/s}$ | $0.160\text{ m}^2\text{/s}$ | **$0.540$** | **$11$ / $20$** | **$495.0$** |
| **Delta ($\Delta$)** | $0\text{ mm}$ | $+5.0\text{ hrs}$ | **$-0.128\text{ m}$** | $-0.12\text{ m/s}$ | $-0.118\text{ m}^2\text{/s}$ | **$-0.228$** | **$-5$ roads** | **$-141.0$** |

### Findings:
1. At the same total rainfall ($120\text{ mm}$), increasing duration from $1\text{ hr}$ to $6\text{ hrs}$ enables $31.5\text{ mm}$ of infiltration/drainage dissipation, reducing ponding depth by $12.8\text{ cm}$.
2. Reduced water depth directly decreases vehicle closure probability from $0.768$ to $0.540$, maintaining 5 additional arterial corridors in an operable state.
3. Network RCI drop drops from $636.0$ to $495.0$, confirming continuous physical sensitivity.

---

## 3. Code Traceability

- **Duration Drainage Mechanics:** [`backend-ts/engine/models/universal_flood_model.ts:244-255`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/universal_flood_model.ts#L244-L255)
- **Shand Vehicle Instability:** [`backend-ts/engine/models/universal_flood_model.ts:480-515`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/universal_flood_model.ts#L480-L515)
- **Pregnolato Speed Curve:** [`backend-ts/engine/models/universal_flood_model.ts:520-545`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/universal_flood_model.ts#L520-L545)
- **Continuous RCI Drop:** [`backend-ts/engine/models/universal_flood_model.ts:563-570`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/models/universal_flood_model.ts#L563-L570)
- **UI Parameter Dispatch:** [`frontend/src/pages/MapView.tsx:1555-1560`](file:///a:/hack/hackathon-city-resilience/frontend/src/pages/MapView.tsx#L1555-L1560)
- **Worker Pool Forwarding:** [`backend-ts/engine/simulation_worker_pool.ts:297-307`](file:///a:/hack/hackathon-city-resilience/backend-ts/engine/simulation_worker_pool.ts#L297-L307)
