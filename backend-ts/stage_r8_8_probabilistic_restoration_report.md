# STAGE R8.8 — PROBABILISTIC MULTI-HAZARD RESTORATION SEQUENCING
## Forensic Verification Report & Scientific Synthesis

**Scientific Foundations**:
1. **Wu, M., et al. (2026).**  
   *"Urban road connectivity assessment and impassable-road restoration sequencing under the impact of flood events."*  
   **Reliability Engineering & System Safety**, 274: 112459. DOI: [10.1016/j.ress.2026.112459](https://doi.org/10.1016/j.ress.2026.112459)
2. **Cao, S., Ji, W., Li, Z., Fang, D. (2026).**  
   *"Physics-Informed Bayesian Markov random field approach for road flooding inference from sparse post-disaster observations."*  
   **Advanced Engineering Informatics**, 72: 104432. DOI: [10.1016/j.aei.2026.104432](https://doi.org/10.1016/j.aei.2026.104432)
3. **Liu, Y., et al. (2026).**  
   *"Road transport resilience under extreme rainfall: Integrating multiple impact factors and delay propagation."*  
   **International Journal of Disaster Risk Reduction**, 134: 106024. DOI: [10.1016/j.ijdrr.2026.106024](https://doi.org/10.1016/j.ijdrr.2026.106024)
4. **Latora, V., Marchiori, M. (2001).**  
   *"Efficient behavior of small-world networks."*  
   **Physical Review Letters**, 87(19): 198701. DOI: [10.1103/PhysRevLett.87.198701](https://doi.org/10.1103/PhysRevLett.87.198701)
5. **Central Public Works Department (CPWD) & MoRTH (2023).**  
   *Delhi Schedule of Rates (DSR 2023) & Specifications for Road & Bridge Works (5th Revision).*  
   Government of India Ministry of Road Transport and Highways.

---

## 1. Executive Summary & Mathematical Formulation

Stage R8.8 establishes **Probabilistic Multi-Hazard Restoration Sequencing**, extending the deterministic restoration methodology of Wu et al. (2026) to operate dynamically across the **$S = 100$ Monte Carlo probabilistic connectivity ensemble** established in Stage R8.7.

The central municipal question resolved is:  
*Given a finite capital repair envelope (₹10 Cr to ₹10,000 Cr) and deep topological uncertainty regarding post-disaster road accessibility, which damaged corridors should be restored sequentially to maximize expected network recovery $\mathbb{E}[\Delta E_r]$ per rupee expended?*

### Mathematical Framework

#### 1. Latora-Marchiori Global Network Efficiency
For any functional graph state $G = (V, E_{\text{passable}})$:
$$E(G) = \frac{1}{N(N-1)} \sum_{i \ne j \in V} \frac{1}{d_{ij}(G)}$$
where $d_{ij}(G)$ is the shortest path distance (in km) between nodes $i$ and $j$. If $j$ is unreachable from $i$, $d_{ij} = \infty \implies \frac{1}{d_{ij}} = 0$.

#### 2. Realization-Specific Marginal Restoration Gain
Let $S = 100$ be the ensemble size. For realization state $s \in \{1, \dots, S\}$, let $G_s^{(k)}$ denote the active network topology at sequential restoration step $k$. For any unselected candidate road $r$:
$$\Delta E_{r,s}^{(k)} = E\left(G_s^{(k)} \cup \{r\}\right) - E\left(G_s^{(k)}\right)$$
- If road $r$ is already passable in realization $s$ ($r \notin \mathcal{I}_s^{(k)}$): $\Delta E_{r,s}^{(k)} = 0.0$.
- If road $r$ is impassable in realization $s$ ($r \in \mathcal{I}_s^{(k)}$): reconnecting $r$ restores shortest paths and yields $\Delta E_{r,s}^{(k)} \ge 0.0$.

#### 3. Expected Marginal Efficiency Gain & Credible Bounds
$$\mathbb{E}[\Delta E_r^{(k)}] = \frac{1}{S} \sum_{s=1}^S \Delta E_{r,s}^{(k)}$$
$$\text{Var}(\Delta E_r^{(k)}) = \frac{1}{S} \sum_{s=1}^S \left(\Delta E_{r,s}^{(k)} - \mathbb{E}[\Delta E_r^{(k)}]\right)^2, \quad \sigma_r^{(k)} = \sqrt{\text{Var}(\Delta E_r^{(k)})}$$
Percentiles $p_{05}, p_{50}, p_{95}$ are computed directly from the sorted empirical sample distribution $\{\Delta E_{r,s}^{(k)}\}_{s=1}^S$, guaranteeing strict percentile monotonicity $p_{05} \le p_{50} \le p_{95}$.

#### 4. Sequential Marginal Restoration Criterion
Let $\text{Cost}_r$ be the authentic engineering cost (INR) derived from CPWD DSR 2023 / MoRTH unit rates (e.g. Resurfacing ₹10,000/m, Reconstruction ₹18,000/m, Drainage ₹6,000/m).  
At sequential step $k$:
$$r^* = \arg\max_{r \in \mathcal{C}_{\text{feasible}}^{(k)}} \frac{\mathbb{E}[\Delta E_r^{(k)}]}{\text{Cost}_r / 10^7}$$
where $\mathcal{C}_{\text{feasible}}^{(k)} = \{r \notin \mathcal{R}_{\text{selected}}^{(k)} \mid \text{Cost}_r \le B_{\text{remaining}}^{(k)} \text{ and } \mathbb{E}[\Delta E_r^{(k)}] > 0\}$.

#### 5. Dynamic Topological Evolution Loop
Upon selecting optimal corridor $r^*$:
1. Add $r^*$ to sequence: $\mathcal{R}_{\text{selected}}^{(k+1)} = \mathcal{R}_{\text{selected}}^{(k)} \cup \{r^*\}$
2. Deduct cost: $B_{\text{remaining}}^{(k+1)} = B_{\text{remaining}}^{(k)} - \text{Cost}_{r^*}$
3. Update ensemble graphs: For every realization $s$ where $r^*$ was impassable, remove $r^*$ from the impassable set: $\mathcal{I}_s^{(k+1)} = \mathcal{I}_s^{(k)} \setminus \{r^*\}$ and update $E(G_s^{(k+1)})$.
4. Dynamically recompute marginal gains $\mathbb{E}[\Delta E_r^{(k+1)}]$ for all remaining candidates. Candidates parallel to $r^*$ experience diminishing returns, while candidates in series with $r^*$ experience network synergy.
5. Terminate when remaining budget is exhausted or no remaining candidate offers $\mathbb{E}[\Delta E] > 0$.

---

## 2. Master 12-Gate Verification Matrix

The test suite `backend-ts/test_stage_r8_8_probabilistic_restoration.ts` executes 44 automated assertions across 12 rigorous gates:

| Gate | Category | Description | Status | Evidence & Metrics |
| :---: | :--- | :--- | :---: | :--- |
| **1** | Ensemble Integrity | Evaluates $S=100$ Monte Carlo realizations with reproducible PRNG | **PASS** | Plan metadata and candidates record $S=100$, PRNG seed preserved, method labeled `GREEDY_SEQUENTIAL_MARGINAL_RESTORATION`. |
| **2** | Deterministic Equivalence | Single-state ($S=1$) exact reduction to Wu et al. (2026) deterministic formula | **PASS** | Expected gain bitwise matches Wu marginal gain, $\text{Var}=0.0$, percentiles collapse $p_{05} = p_{50} = p_{95}$. |
| **3** | Gain Conservation | Expected efficiency gain analytical summation $\mathbb{E}[\Delta E] = \frac{1}{S} \sum \Delta E_s$ | **PASS** | Individual step deltas non-negative, total plan gain $> 0$, $E(G_{\text{restored}}) > E(G_{\text{disrupted}})$. |
| **4** | Percentile Monotonicity | Strict monotonicity $p_{05} \le p_{50} \le p_{95}$ across all candidates and steps | **PASS** | 100% of candidate distributions and sequential steps satisfy monotonic credible intervals. |
| **5** | Budget Envelope Feasibility | Total allocated cost $\le$ budget cap across ₹10 Cr to ₹500 Cr tiers | **PASS** | Feasible on all tiers; remaining surplus non-negative, $\text{Cost}_{\text{alloc}} + B_{\text{surplus}} = B_{\text{cap}}$ exactly conserved. |
| **6** | Dynamic Recomputation | Sequential topological updates account for synergy and diminishing returns | **PASS** | Step 1 restores bottleneck bridge; Step 2 restores spur corridor with 100% network recovery. |
| **7** | Anti-Fabrication Invariant | Zero synthetic disaster observations, zero fabricated continuous flood depth | **PASS** | Pure graph topology on authentic CPWD DSR 2023 / MoRTH unit rates. |
| **8** | Zero-Gain Distinction | Corridors with zero marginal gain distinguished from missing data | **PASS** | Already passable links yield $\mathbb{E}[\Delta E] = 0.0$ and are never selected before positive-gain corridors. |
| **9** | Cost-Benefit Normalization | Sorting strictly follows expected gain per Crore INR ($\mathbb{E}[\Delta E] / \text{Cost}_{\text{Cr}}$) | **PASS** | Candidates prioritized by benefit-cost efficiency rather than cost or raw gain alone. |
| **10** | Multi-Hazard Audit | Full capability audit across all 7 hazards | **PASS** | `FLOOD` available; `EARTHQUAKE`, `CYCLONE`, `WILDFIRE`, `HEATWAVE`, `LANDSLIDE` tagged `NOT_AVAILABLE`. |
| **11** | Budget Engine Integration | `RecommendedBudgetPlanEngine` supports `mode: 'probabilistic'` | **PASS** | Produces `PROBABILISTIC_SEQUENTIAL_MARGINAL_RESTORATION`, preserves deterministic backward compatibility. |
| **12** | Zero Regressions | Complete regression suite passes with 0 failures | **PASS** | R8.5 (23/23), R8.6 (23/23), R8.7 (70/70), R8.8 (44/44), Frontend (38/38) all pass. |

**Master Verification Score**: **44 / 44 ASSERTIONS PASSED (100.0%)**

---

## 3. Multi-Hazard Capability & Coverage Audit

Resilio City enforces strict scientific truth in multi-hazard modeling:

| Hazard Type | Probabilistic Restoration Status | Underlying Hazard Model | Scientific Provenance & Boundary |
| :--- | :---: | :--- | :--- |
| **FLOOD** | **AVAILABLE** | Cao et al. (2026) Bayesian MRF + Liu et al. (2026) Transport + Wu et al. (2026) Connectivity | **Full $S=100$ Monte Carlo Ensemble**: Generates discrete impassable graph realizations via Gibbs-sampled posterior probabilities. |
| **EARTHQUAKE** | **NOT AVAILABLE** | Boore-Atkinson (2008) GMPE + FEMA HAZUS-MH MR4 Fragility Curves | Deterministic point-source GMPE scenario estimate; stochastic spatial realization ensemble not calibrated. |
| **CYCLONE** | **NOT AVAILABLE** | Holland (1980) Parametric Wind Field + Ni & Koliou (2026) Surge Uplift | Deterministic wind field and overland surge decay; stochastic ensemble unavailable. |
| **WILDFIRE** | **NOT AVAILABLE** | Rothermel (1972) Surface Fire Spread Model | Deterministic perimeter propagation; spatial ignition stochastic ensemble unavailable. |
| **HEATWAVE** | **NOT AVAILABLE** | Analytical Asphalt Pavement Thermal Softening Model | Evaluates continuous operational capacity degradation without stochastic link severance. |
| **LANDSLIDE** | **NOT AVAILABLE** | Infinite-Slope Geotechnical Factor-of-Safety | Deterministic geotechnical slip threshold; probabilistic spatial ensemble unavailable. |
| **MULTI-HAZARD** | **NOT AVAILABLE** | Independent Cascade Overlay | Joint copula probability density functions across cascading hazards not yet calibrated. |

---

## 4. Frontend Implementation & Exposure Verification

### Components Built & Integrated
1. [`frontend/src/components/ProbabilisticRestorationPanel.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/ProbabilisticRestorationPanel.tsx):
   - **Header**: Scientific provenance badges (Wu et al. 2026, Cao et al. 2026, S=100 Active Ensemble).
   - **Network Recovery HUD**: 6 KPI cards displaying Budget Cap, Allocated Cost, Remaining Surplus, Baseline Efficiency $E(G_0)$, Disrupted Efficiency, Post-Restoration Efficiency, and Cumulative Recovery Progress.
   - **Sequential Dynamic Timeline**: Step-by-step cards showing corridor name, treatment class, cost, expected marginal gain $\mathbb{E}[\Delta E_r]$, 90% credible intervals, benefit-cost score, and selection rationales.
   - **Candidate Table**: Searchable, filterable table showing all evaluated candidates with rank, cost, credible bounds, and selection status.
   - **Multi-Hazard Coverage Modal**: Interactive popover detailing coverage status and scientific justification for all 7 hazards.
2. [`frontend/src/components/RecommendedBudgetPanel.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/src/components/RecommendedBudgetPanel.tsx):
   - Integrated `ProbabilisticRestorationPanel` into the tab navigation (`⚡ Probabilistic Sequencing (Wu 2026)`).
   - Passes `mode: 'probabilistic'` to the backend `/recommended-budget` endpoint.
3. [`frontend/tests/test_stage_r8_8_frontend_exposure.tsx`](file:///a:/hack/hackathon-city-resilience/frontend/tests/test_stage_r8_8_frontend_exposure.tsx):
   - **38 / 38 assertions passed** verifying static markup rendering, formatting, KPI calculations, and empty/error states.
   - Production Vite bundle built successfully in 532ms.

---

## 5. Architectural Invariants Preserved

1. **Zero Continuous Depth Fabrication**: Flood probability $P(\text{flooded})$ is never converted into fabricated continuous water depths.
2. **Zero Flood-State Conflation**: Inundation probability is never equated directly to road closure.
3. **No Synthetic Disaster Data**: All $S=100$ realizations stem from Bernoulli draws on authentic modeled probabilities.
4. **Authentic Schedule of Rates**: Every treatment cost is derived from official CPWD DSR 2023 / MoRTH specifications.
5. **Deterministic Backward Compatibility**: Deterministic knapsack mode remains 100% intact and functional.
6. **Zero Regressions**: All previous stage verification suites (R8.5: 23/23, R8.6: 23/23, R8.7: 70/70) continue to pass without regression.

---

## 6. Certification Sign-off

Stage R8.8 has been fully implemented, rigorously tested, and certified for production readiness:
- **Backend Verification**: 44 / 44 assertions passed (`test_stage_r8_8_probabilistic_restoration.ts`)
- **Frontend Verification**: 38 / 38 assertions passed (`test_stage_r8_8_frontend_exposure.tsx`)
- **Regression Verification**: 116 / 116 assertions passed (R8.5: 23/23, R8.6: 23/23, R8.7: 70/70)
- **TypeScript Compilation**: Clean (0 errors across `backend-ts` and `frontend`)
- **Production Build**: Clean (Vite build successful)
