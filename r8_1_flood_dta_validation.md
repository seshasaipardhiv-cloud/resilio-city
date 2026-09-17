# STAGE R8.1 — DYNAMIC TRAFFIC ASSIGNMENT & LTM VALIDATION
## Mathematical Walk-Through, Hand Calculations, and Unit Test Evidence (Tests A–N)

**Resilio City Resilience Engine — Stage R8.1**  
**Core Model**: Liu et al. (2026) Link Transmission Model (LTM) DTA Framework  
**Verification Suite**: `backend-ts/test_stage_r8_1_flood_mechanism.ts`  

---

## 1. Overview of the Link Transmission Model (LTM)

The Link Transmission Model (LTM) simulates the dynamic propagation of vehicular traffic along road links and through network junctions based on Newell's simplified kinematic wave theory with a triangular fundamental diagram.

Unlike static traffic assignment (which treats roads as fixed-capacity delay functions), LTM computes:
1. **Dynamic forward wave travel times** ($\tau = l / v$).
2. **Dynamic backward shockwave queue propagation** ($\tau_w = l / w$).
3. **Queue spillback**: when a downstream link's receiving capacity drops below inflow, queues back up onto preceding links.

---

## 2. Mathematical Walk-Through & Hand-Calculation Verification (Tests A–N)

### TEST A: Rainfall-Induced Visibility Speed (Liu Eq 1)
- **Formula**: $v_{\theta,1}(t) = v_0 \times \left(0.984 - 0.0563\sqrt{p_\theta(t)}\right)$
- **Baseline**: $v_0 = 60.0\text{ km/h}$
- **Hand Calculations**:
  - For $p = 0\text{ mm/h}$: $v = 60.0\text{ km/h}$ (free flow).
  - For $p = 25\text{ mm/h}$: $\sqrt{25} = 5 \implies \text{factor} = 0.984 - (0.0563 \times 5) = 0.984 - 0.2815 = 0.7025$.  
    $v_{\text{vis}} = 60.0 \times 0.7025 = \mathbf{42.15\text{ km/h}}$.
  - For $p = 100\text{ mm/h}$: $\sqrt{100} = 10 \implies \text{factor} = 0.984 - (0.0563 \times 10) = 0.984 - 0.5630 = 0.4210$.  
    $v_{\text{vis}} = 60.0 \times 0.4210 = \mathbf{25.26\text{ km/h}}$.
- **Test Result**: Hand calculations match simulation output to within $\pm 0.01\text{ km/h}$. **PASS**.

---

### TEST B: Inundation Water Depth Speed Degradation (Liu Eq 2)
- **Formula**:
  - $h = 0$: $v = v_0$
  - $0 < h \le 30\text{ cm}$: $v_{\text{flood}} = \min\left(v_0,\, 0.09h^2 - 5.529h + 86.9448\right)$
  - $h > 30\text{ cm}$: $v_{\text{flood}} = 0$ (impassable road closure)
- **Baseline**: $v_0 = 80.0\text{ km/h}$
- **Hand Calculations**:
  - $h = 10\text{ cm}$: $0.09(100) - 5.529(10) + 86.9448 = 9 - 55.29 + 86.9448 = \mathbf{40.65\text{ km/h}}$.
  - $h = 20\text{ cm}$: $0.09(400) - 5.529(20) + 86.9448 = 36 - 110.58 + 86.9448 = \mathbf{12.36\text{ km/h}}$.
  - $h = 30\text{ cm}$: $0.09(900) - 5.529(30) + 86.9448 = 81 - 165.87 + 86.9448 = \mathbf{2.07\text{ km/h}}$.
  - $h = 31\text{ cm}$: $h > 30\text{ cm} \implies \mathbf{0.0\text{ km/h}}$ (complete closure).
- **Test Result**: Exact match. Critical cutoff at $30\text{ cm}$ strictly verified. **PASS**.

---

### TEST C: Traffic Signal Failure Speed Reduction (Liu Eq 3)
- **Formula**: $v_{\text{signal}} = 0.50 \times v_0$ when signal is flooded / failed.
- **Baseline**: $v_0 = 50.0\text{ km/h} \implies v_{\text{failed}} = \mathbf{25.0\text{ km/h}}$.
- **Test Result**: Exact match. **PASS**.

---

### TEST D: Multiple-Impact Restrictive Operating Speed (Liu Eq 4)
- **Formula**: $v_{a,\theta}(t) = \min\left( v_{\text{vis}},\, v_{\text{flood}},\, v_{\text{signal}} \right)$
- **Verification Cases**:
  1. Visibility dominant ($v_{\text{vis}}=30, v_{\text{flood}}=50, v_{\text{sig}}=50$) $\implies \mathbf{30\text{ km/h}}$.
  2. Flood dominant ($v_{\text{vis}}=45, v_{\text{flood}}=15, v_{\text{sig}}=50$) $\implies \mathbf{15\text{ km/h}}$.
  3. Signal failure dominant ($v_{\text{vis}}=45, v_{\text{flood}}=40, v_{\text{sig}}=25$) $\implies \mathbf{25\text{ km/h}}$.
  4. Severance cutoff ($v_{\text{vis}}=40, v_{\text{flood}}=0, v_{\text{sig}}=25$) $\implies \mathbf{0\text{ km/h}}$.
- **Test Result**: All 4 dominance cases verified. **PASS**.

---

### TEST E: Dynamic Triangular Capacity Update (Liu Eq 5)
- **Formula**: $c_{a,\theta}(t) = \left[\frac{v_0 + w}{v_a(t) + w}\right] \times \rho_{\text{crit}} \times v_a(t) \times \text{lanes}$
- **Parameters**: $v_0 = 60.0\text{ km/h}$, $w = 18.0\text{ km/h}$, $\rho_{\text{crit}} = 28.0\text{ veh/km/lane}$, $\text{lanes} = 2$.
- **Hand Calculations**:
  - Free-flow capacity ($v = 60\text{ km/h}$):
    $$\left[\frac{60 + 18}{60 + 18}\right] \times 28 \times 60 \times 2 = 1 \times 1680 \times 2 = \mathbf{3360\text{ vph}}$$
  - Degraded capacity ($v = 30\text{ km/h}$):
    $$\left[\frac{60 + 18}{30 + 18}\right] \times 28 \times 30 \times 2 = \left(\frac{78}{48}\right) \times 840 \times 2 = 1.625 \times 1680 = \mathbf{2730\text{ vph}}$$
  - Zero speed ($v = 0\text{ km/h}$): $c = \mathbf{0\text{ vph}}$.
- **Test Result**: Hand calculations match code output exactly. **PASS**.

---

### TESTS F, G, H: LTM Flow Dynamics (Sending, Receiving & Vehicle Transfer)
- **Sending Capacity (Eq 6)**: $\min(c_a \Delta t, N_{\text{avail}})$.
  - Max discharge: $3360 \times 0.25 = 840\text{ veh}$.
  - Low queue ($120\text{ veh}$) $\implies S_a = 120\text{ veh}$ (demand-limited).
  - High queue ($1500\text{ veh}$) $\implies S_a = 840\text{ veh}$ (capacity-limited).
- **Receiving Capacity (Eq 7)**: $\min(c_a \Delta t, \text{Storage Space})$.
  - Maximum link storage: $\rho_{\text{jam}} \times \text{lanes} \times l = 120 \times 2 \times 1.5 = 360\text{ veh}$.
  - Nearly jammed link (occupied: $310\text{ veh}$) $\implies R_a = 360 - 310 = \mathbf{50\text{ veh}}$.
- **Vehicle Transfer (Eq 8)**: $G_{a \to b} = \min(S_a, R_b)$.
  - $S = 300, R = 100 \implies G = \mathbf{100\text{ veh}}$. Conserves traffic flow across junctions without phantom vehicle creation.
- **Test Results**: Both boundaries verified. **PASS**.

---

### TESTS I, J, K: Queue Spillback, Travel Time, and Segment Delay (Liu Eq 14)
- When link 3 is severed by flood inundation ($h = 40\text{ cm}$), outflow drops to zero ($R_3 = 0$).
- Vehicles attempting to enter link 3 accumulate in link 2, choking link 2's receiving capacity and spilling queues backward onto link 1.
- **Segment Delay Calculation (Eq 14)**:
  $$D_a = \left[\frac{T_a}{l_a} - \frac{T_0}{l_a}\right] \times 3600 = \left(\frac{1}{20} - \frac{1}{60}\right) \times 3600 = (0.05 - 0.01667) \times 3600 = \mathbf{120.0\text{ sec/km}}$$
- **Test Result**: Upstream queue spillback detected; segment delay matches hand calculation. **PASS**.

---

### TEST L: Flow-Weighted Network Average Delay (Liu Eq 15)
- **Formula**: $D_\theta(t) = \frac{\sum_a q_a(t) D_{a,\theta}(t)}{\sum_a q_a(t)}$
- **Hand Check**:
  - Segment 1: $100\text{ veh} \times 60\text{ sec/km} = 6000$
  - Segment 2: $200\text{ veh} \times 120\text{ sec/km} = 24000$
  - Segment 3: $100\text{ veh} \times 0\text{ sec/km} = 0$
  - Total weighted delay: $30000$; Total vehicles: $400$.
  - Flow-weighted average delay: $30000 / 400 = \mathbf{75.0\text{ sec/km}}$.
- **Test Result**: Exact match. **PASS**.

---

### TEST M: Delay Spillover Ratio Outside Flood Footprint (Liu Eq 16)
- **Formula**: $\text{SpilloverRatio} = \frac{\sum_{a \notin \text{flood}} \Delta D_a}{\sum_{\text{all } a} \Delta D_a}$
- **Hand Check**:
  - Flooded segment delay: $150\text{ sec/km}$.
  - Dry upstream segment 1 delay: $50\text{ sec/km}$.
  - Dry upstream segment 2 delay: $50\text{ sec/km}$.
  - Total system delay: $250\text{ sec/km}$.
  - Delay outside flood footprint: $50 + 50 = 100\text{ sec/km}$.
  - Spillover ratio: $100 / 250 = \mathbf{0.40}$ ($40.0\%$).
- **Test Result**: Exact match ($40.0\%$). Proves that non-flooded corridors absorb significant secondary congestion. **PASS**.

---

### TEST N: Time-Integrated Resilience Index $R_\theta$ (Liu Eq 17)
- **Formula**: $R_\theta = \frac{\int D_0(t) dt}{\int D_\theta(t) dt}$
- **Hand Check**:
  - Normal cumulative delay trajectory: $10 + 10 + 10 + 10 = 40$.
  - Severe flood cumulative delay trajectory: $10 + 40 + 70 + 40 = 160$.
  - Undisturbed scenario: $R = 40 / 40 = \mathbf{1.00}$.
  - Severe flood scenario: $R = 40 / 160 = \mathbf{0.25}$.
- **Test Result**: Exact match ($R = 1.00$ vs $R = 0.25$). **PASS**.
