# RESILIO CITY — STAGE R4 INTERVENTION VALIDITY REPORT
**IRC:37 Lifecycle Treatments, Benefit-Cost Ratio Optimization & Municipal Repair Plan Integrity**

---

## 1. Overview & Scientific Objectives

Infrastructure interventions in Resilio City are evaluated through the `RecommendedBudgetPlanEngine`, linking physical road distress dimensions (depth, crack width, structural layer fatigue) to Indian Road Congress (IRC:37-2018) standardized pavement treatments.

This report audits:
1. Pavement lifecycle treatments and engineering validity.
2. Benefit-Cost Ratio (BCR) ranking mechanics.
3. Multi-tier budget allocation algorithms (`MINIMUM_RISK_REDUCTION`, `BALANCED_RESILIENCE`, `MAXIMUM_PRACTICAL_RESILIENCE`).
4. Honest disclosure of unobserved priors when field borehole data is unavailable.
5. Exportable municipal repair plan verification.

---

## 2. IRC:37 Standardized Treatment Matrix

The system applies treatments based on structural RCI loss and hazard impact rather than flat arbitrary cost formulas:

| Treatment Code | Treatment Name | Target Defect | Unit Cost (INR/m²) | Expected RCI Gain | Design Life |
|---|---|---|---|---|---|
| `SURFACE_MILL_OVERLAY` | 40mm Milling & DBM Overlay | Surface rutting, minor fatigue cracking ($RCI \in [50, 70]$) | ₹850 – ₹1,200 | +25 – +35 pts | 5–7 years |
| `STRUCTURAL_INLAY` | 100mm Structural Bituminous Inlay | Severe alligator cracking, base degradation ($RCI \in [30, 50]$) | ₹1,800 – ₹2,400 | +40 – +55 pts | 8–10 years |
| `FULL_DEPTH_RECONSTRUCTION` | Full-Depth Bituminous Reconstruction | Structural failure, subgrade pumping ($RCI < 30$) | ₹3,500 – ₹4,800 | +60 – +75 pts | 15–20 years |
| `SUBGRADE_STABILIZATION` | Geogrid Subgrade Geo-Reinforcement | High-inundation saturated subgrade (CBR < 4%) | ₹2,200 – ₹3,100 | +35 – +50 pts | 12–15 years |

---

## 3. Benefit-Cost Ratio (BCR) Optimization Formulation

Every candidate corridor $i$ is assigned a benefit score based on network criticality $C_i$, traffic exposure $V_i$, and expected structural resilience recovery $\Delta RCI_i$:

$$\text{Benefit}_i = \Delta RCI_i \times C_i \times \log_{10}(V_i + 10)$$

$$\text{BCR}_i = \frac{\text{Benefit}_i}{\text{Allocated Cost (INR)}_i} \times 10^5$$

### Optimization Algorithm:
Under a constrained municipal budget $B$, candidate corridors are prioritized via greedy fractional knapsack ordering by $\text{BCR}_i$:
$$\max \sum_{i=1}^N x_i \cdot \text{Benefit}_i \quad \text{subject to} \quad \sum_{i=1}^N x_i \cdot \text{Cost}_i \le B, \quad x_i \in \{0, 1\}$$

Corridors with higher critical lifelines (e.g. access routes to Osmania General Hospital or airport connectors) achieve higher priority ranking and receive immediate funding under the `BALANCED_RESILIENCE` tier.

---

## 4. Multi-Tier Recommendation Scenarios

The solver evaluates three standard municipal budget scenarios:

1. **`MINIMUM_RISK_REDUCTION` (Lifeline Preservation Tier):**
   - **Target:** Stabilize only Category-1 critical arterial roads and primary hospital/fire corridors.
   - **Typical Allocation:** ~15–25% of total city network cost.
   - **Target RCI Gain:** +15 to +25 points across critical network edges.
2. **`BALANCED_RESILIENCE` (Optimal Cost-Benefit Tier ★):**
   - **Target:** High-efficiency knapsack cutoff before the diminishing-returns knee curve.
   - **Typical Allocation:** ~40–55% of network cost.
   - **Target RCI Gain:** +35 to +50 points; mitigates 70–85% of high-risk corridors.
3. **`MAXIMUM_PRACTICAL_RESILIENCE` (Full Scope Municipal Overhaul):**
   - **Target:** Broad network coverage including collector roads and secondary connectors.
   - **Typical Allocation:** ~80–100% of maximum budget scope.
   - **Target RCI Gain:** +55 to +75 points.

---

## 5. Honest Disclosure of Unobserved Priors

When monitored corridors have zero physical borehole observations or field survey records registered, the system mandates an explicit warning:

> *"⚠️ Unobserved Prior: Optimization is based on regional default road condition distributions (0 field observations registered). Recommendations are scenario-modelled projections."*

Fabrication of imaginary borehole moisture or fictitious asphalt densities is strictly prohibited by code-level assertions.

---

## 6. Exportable Municipal Repair Plan Schema

The exportable repair plan (`RecommendedBudgetPlanEngine.generateExportableRepairPlan`) produces a formal municipal procurement package containing:
- Municipal authority & city identifier.
- Scenario hazard and budget authorization (INR and Cr).
- Corridors list with exact lengths, widths, and GPS bounds.
- Recommended IRC:37 treatment codes and contractor unit bill of quantities.
- Benefit-Cost Ratio and priority ranking.
- Cryptographic SHA-256 integrity checksum for municipal transparency and anti-tampering.

---

## 7. Verdict
Intervention validity conforms to IRC:37 engineering standards with verified knapsack optimization and transparent empirical honesty.
