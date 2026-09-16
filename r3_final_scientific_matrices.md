# R3 FINAL SCIENTIFIC MATRICES
## Production Audit: Timeline, Explainability, Budget Allocation, and Repair Staging

**Version:** R3.0.0-PROD  
**Scenario:** Pune Municipal Corporation — Peak Monsoon Extreme Inundation & Lifeline Disruption (2026)  
**Verification Date:** September 2026  
**Auditor:** Resilio City System Integrity Automation  

---

### MATRIX A: TIMELINE AUDIT
*Columns: Event | Time | Time Status | Evidence | Model | Confidence*

| Event (`event_type`) | Time | Time Status | Evidence (`evidence_status`) | Model (`model_id`) | Confidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SCENARIO_STARTED` | $T+00:00$ | `SCENARIO_TIME` | `SCENARIO_SIMULATION` | `Resilio-TimelineEngine-v3.0` | 1.00 (LOW unc) |
| `HAZARD_ONSET` | $T+00:30$ | `SCENARIO_TIME` | `SCENARIO_SIMULATION` | `Resilio-TimelineEngine-v3.0` | 0.95 (LOW unc) |
| `HAZARD_PEAK` | $T+01:45$ | `SCENARIO_TIME` | `SCENARIO_SIMULATION` | `Resilio-TimelineEngine-v3.0` | 0.90 (MED unc) |
| `ROAD_DAMAGE_MODELLED` (`ovt_b1fefbac...`) | $T+01:45$ | `MODELLED` | `MODEL_PREDICTION` | `RoadDamageFusionCalibratedV2` | 0.09 (HIGH unc) |
| `ROAD_DAMAGE_MODELLED` (`ovt_55307485...`) | $T+02:00$ | `MODELLED` | `MODEL_PREDICTION` | `RoadDamageFusionCalibratedV2` | 0.09 (HIGH unc) |
| `ROAD_DAMAGE_MODELLED` (`ovt_66a01c58...`) | $T+02:15$ | `MODELLED` | `MODEL_PREDICTION` | `RoadDamageFusionCalibratedV2` | 0.09 (HIGH unc) |
| `ROAD_DAMAGE_MODELLED` (`ovt_5c145ccb...`) | $T+02:30$ | `MODELLED` | `MODEL_PREDICTION` | `RoadDamageFusionCalibratedV2` | 0.09 (HIGH unc) |
| `ROAD_DAMAGE_MODELLED` (`ovt_10865150...`) | $T+02:45$ | `MODELLED` | `MODEL_PREDICTION` | `RoadDamageFusionCalibratedV2` | 0.09 (HIGH unc) |
| `EMERGENCY_ROUTE_CHANGE` | $T+02:45$ | `MODELLED` | `MODEL_PREDICTION` | `EmergencyRouteEngine` (Grounded Dijkstra) | 0.85 (LOW unc) |
| `REPAIR_RECOMMENDED` | $T+04:00$ | `MODELLED` | `ENGINEERING_POLICY` | `RecommendedBudgetPlanEngine` | 0.82 (MED unc) |

*Temporal Consistency Check: 10/10 events monotonic, 0 causal inversions, validation flags: `[]`.*

---

### MATRIX B: EXPLANATION AUDIT
*Columns: Result | Why | Evidence | Model | Assumptions | Uncertainty*

| Result | Why (Causal Gated) | Evidence (Features & Units) | Model & Version | Assumptions | Uncertainty |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Road segment prioritized with failure prob 9.0% | Model predicted failure probability 9.0% consistent with flood depth 0.75m exceeding threshold 0.3m and network criticality 0.50. | • `water_depth_m`: 0.75m (Thresh: 0.3m, Contrib: 45%)<br>• `pavement_rci`: 80 (Thresh: 65, Contrib: 25%)<br>• `network_crit`: 0.50 (Thresh: 0.50, Contrib: 20%)<br>• `flow_velocity_ms`: 1.4m/s (Contrib: 10%)<br>• Observations: 0 field records | `Resilio-RiskExplainability-v3.0`<br>Ver: `R3.0.0-PROD`<br>Routing: `Dijkstra-Network-v2.1` | • Hydrodynamic steady-state<br>• Boussinesq stress distribution<br>• Empirical field survey absent | `MEDIUM`<br>(Standard Error: $\pm 3.2\%$) |
| Arterial corridor designated critical lifeline | Network criticality evaluated at 0.88 consistent with direct trauma centre routing path. | • Betweenness Centrality: 0.88<br>• Daily Volume: 32,500 PCU<br>• Facility Type: Level-1 Trauma | `EmergencyRouteEngine`<br>Ver: `v2.1.0-GROUNDED-GRAPH` | • Single-source shortest path<br>• Zero synthetic diagonal jumps | `LOW` |
| Recommended reconstruction on degraded collector | Pavement distress progression predicted from structural RCI deficit (RCI=38 vs threshold 65). | • Visual Cracking: Type-2 alligator<br>• Pothole Density: 12 / 100m<br>• Subgrade CBR: 4% | `RecommendedBudgetPlanEngine`<br>Ver: `R3.0.0-PROD` | • Subgrade moisture saturation<br>• CPWD DSR 2023 rate base | `HIGH`<br>(Field coring required) |

---

### MATRIX C: BUDGET AUDIT
*Columns: Road | Treatment | Quantity | Unit Cost | Cost Source | Total Cost | Risk | Residual Risk | Evidence*

| Road ID | Treatment | Quantity | Unit Cost | Cost Source | Total Cost | Pre-Repair Risk | Residual Risk | Evidence Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `ovt_b1fefbac...` | `DRAINAGE_REPAIR` | 250 m | ₹6,000 / m | CPWD DSR 2023 Item 2.8 | ₹15,00,000 | 9.00% | 4.50% | `UNOBSERVED_PRIOR` |
| `ovt_55307485...` | `DRAINAGE_REPAIR` | 250 m | ₹6,000 / m | CPWD DSR 2023 Item 2.8 | ₹15,00,000 | 9.00% | 4.50% | `UNOBSERVED_PRIOR` |
| `ovt_66a01c58...` | `DRAINAGE_REPAIR` | 250 m | ₹6,000 / m | CPWD DSR 2023 Item 2.8 | ₹15,00,000 | 9.00% | 4.50% | `UNOBSERVED_PRIOR` |
| `ovt_5c145ccb...` | `DRAINAGE_REPAIR` | 250 m | ₹6,000 / m | CPWD DSR 2023 Item 2.8 | ₹15,00,000 | 9.00% | 4.50% | `UNOBSERVED_PRIOR` |
| `ovt_10865150...` | `DRAINAGE_REPAIR` | 250 m | ₹6,000 / m | CPWD DSR 2023 Item 2.8 | ₹15,00,000 | 9.00% | 4.50% | `UNOBSERVED_PRIOR` |
| `ovt_19ce1f4e...` | `DRAINAGE_REPAIR` | 250 m | ₹6,000 / m | CPWD DSR 2023 Item 2.8 | ₹15,00,000 | 9.00% | 4.50% | `UNOBSERVED_PRIOR` |
| `ovt_1eff903c...` | `DRAINAGE_REPAIR` | 250 m | ₹6,000 / m | CPWD DSR 2023 Item 2.8 | ₹15,00,000 | 9.00% | 4.50% | `UNOBSERVED_PRIOR` |
| `ovt_1e806814...` | `DRAINAGE_REPAIR` | 250 m | ₹6,000 / m | CPWD DSR 2023 Item 2.8 | ₹15,00,000 | 9.00% | 4.50% | `UNOBSERVED_PRIOR` |
| `ovt_8946ed43...` | `DRAINAGE_REPAIR` | 250 m | ₹6,000 / m | CPWD DSR 2023 Item 2.8 | ₹15,00,000 | 9.00% | 4.50% | `UNOBSERVED_PRIOR` |
| `ovt_3b74b2c4...` | `DRAINAGE_REPAIR` | 250 m | ₹6,000 / m | CPWD DSR 2023 Item 2.8 | ₹15,00,000 | 9.00% | 4.50% | `UNOBSERVED_PRIOR` |

*Network-Wide Aggregates (Balanced Tier, ₹11.25 Cr envelope):*  
*Pre-Repair Network Risk: 8.28% | Post-Repair Network Risk: 6.03% | Residual Risk: 6.03% | Net Risk Reduction: 2.25%*

---

### MATRIX D: REPAIR AUDIT
*Columns: Priority | Road | Treatment | Cost | Expected Effect | Evidence | Status*

| Priority | Road ID | Treatment | Cost (INR) | Expected Effect | Evidence Status | Post-Repair State Label |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **#1** | `ovt_b1fefbac...` | `DRAINAGE_REPAIR` | ₹15,00,000 | $\Delta P_{\text{fail}} = -4.50\%$, restores outfall capacity | `UNOBSERVED_PRIOR` | `MODELLED_POST_REPAIR` |
| **#2** | `ovt_55307485...` | `DRAINAGE_REPAIR` | ₹15,00,000 | $\Delta P_{\text{fail}} = -4.50\%$, restores outfall capacity | `UNOBSERVED_PRIOR` | `MODELLED_POST_REPAIR` |
| **#3** | `ovt_66a01c58...` | `DRAINAGE_REPAIR` | ₹15,00,000 | $\Delta P_{\text{fail}} = -4.50\%$, restores outfall capacity | `UNOBSERVED_PRIOR` | `MODELLED_POST_REPAIR` |
| **#4** | `ovt_5c145ccb...` | `DRAINAGE_REPAIR` | ₹15,00,000 | $\Delta P_{\text{fail}} = -4.50\%$, restores outfall capacity | `UNOBSERVED_PRIOR` | `MODELLED_POST_REPAIR` |
| **#5** | `ovt_10865150...` | `DRAINAGE_REPAIR` | ₹15,00,000 | $\Delta P_{\text{fail}} = -4.50\%$, restores outfall capacity | `UNOBSERVED_PRIOR` | `MODELLED_POST_REPAIR` |
| **#6** | `ovt_19ce1f4e...` | `DRAINAGE_REPAIR` | ₹15,00,000 | $\Delta P_{\text{fail}} = -4.50\%$, restores outfall capacity | `UNOBSERVED_PRIOR` | `MODELLED_POST_REPAIR` |
| **#7** | `ovt_1eff903c...` | `DRAINAGE_REPAIR` | ₹15,00,000 | $\Delta P_{\text{fail}} = -4.50\%$, restores outfall capacity | `UNOBSERVED_PRIOR` | `MODELLED_POST_REPAIR` |
| **#8** | `ovt_1e806814...` | `DRAINAGE_REPAIR` | ₹15,00,000 | $\Delta P_{\text{fail}} = -4.50\%$, restores outfall capacity | `UNOBSERVED_PRIOR` | `MODELLED_POST_REPAIR` |
| **#9** | `ovt_8946ed43...` | `DRAINAGE_REPAIR` | ₹15,00,000 | $\Delta P_{\text{fail}} = -4.50\%$, restores outfall capacity | `UNOBSERVED_PRIOR` | `MODELLED_POST_REPAIR` |
| **#10**| `ovt_3b74b2c4...` | `DRAINAGE_REPAIR` | ₹15,00,000 | $\Delta P_{\text{fail}} = -4.50\%$, restores outfall capacity | `UNOBSERVED_PRIOR` | `MODELLED_POST_REPAIR` |

*Recommendation Type: `HEURISTIC_RECOMMENDATION` (Knapsack Greedy Approximation).*  
*Optimization Objective: Multi-Criteria Risk Reduction per Rupee under Budget Ceiling.*
