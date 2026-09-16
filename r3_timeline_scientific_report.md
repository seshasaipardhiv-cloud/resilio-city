# R3 TIMELINE SCIENTIFIC REPORT
## Municipal Scenario Simulation & Temporal Causality Architecture

**Version:** R3.0.0-PROD  
**Author:** Resilio City Engineering & Scientific Resilience Taskforce  
**Date:** September 2026  
**Status:** IMPLEMENTATION COMPLETE — SCIENTIFIC TIMELINE VALIDATION OPERATIONAL  

---

### 1. Executive Summary

In previous releases (R1, R2, R2.1), multi-hazard simulations presented static, snapshot-based risk outputs. Hazard onset, hydrodynamic flooding, structural pavement distress, emergency rerouting, and municipal repair were treated as concurrent phenomena, obscuring causal progression.

Stage R3 introduces the **Evidence-Conditioned Simulation Timeline Engine** (`SimulationTimelineEngine`), enforcing strict temporal ordering, physical causality validation, and honest classification of time and evidence semantics across all simulated events.

Key achievements in R3 Timeline:
1. **Physical Causality DAG:** Hazard onset strictly precedes peak hazard, which strictly precedes pavement damage modeling, which strictly precedes network rerouting and municipal repair recommendations.
2. **Temporal Inconsistency Guard:** A bidirectional monotonicity validator (`validateTimelineOrdering()`) that detects and flags any temporal anomalies with `FLAG_TEMPORAL_INCONSISTENCY`.
3. **Rigorous Semantic Labels:** Every event explicitly distinguishes between `SCENARIO_TIME` (simulation steps relative to scenario start $T+00:00$) vs `MODELLED` (computed propagation) vs `REAL_TIMESTAMP` (clock-synchronized real observations).
4. **Honest Evidence Status:** Events are labeled `SCENARIO_SIMULATION`, `MODEL_PREDICTION`, `ENGINEERING_POLICY`, or `OBSERVED_EVENT`. Under zero sensor observations, events are never mislabeled as empirical facts.

---

### 2. Timeline Architecture & State Transition Sequence

The timeline models a municipal shock lifecycle across 15 standard event types:

```mermaid
flowchart TD
    A[SCENARIO_STARTED T+00:00] --> B[HAZARD_ONSET T+00:30]
    B --> C[HAZARD_PEAK T+01:45]
    C --> D[ROAD_DAMAGE_MODELLED T+01:45 - T+02:45]
    D --> E[ROAD_CLOSED / SPEED_RESTRICTED]
    E --> F[EMERGENCY_ROUTE_CHANGE T+02:45]
    F --> G[REPAIR_RECOMMENDED T+04:00]
    G --> H[REPAIR_EXECUTION_MODELLED T+12:00]
    H --> I[POST_REPAIR_STATE_MODELLED T+24:00]
```

#### Event Priority Hierarchy (Enforced by `EVENT_PRIORITY`):
1. `SCENARIO_STARTED` (Priority 1)
2. `HAZARD_ONSET` (Priority 2)
3. `HAZARD_PEAK` (Priority 3)
4. `ROAD_INUNDATION_OBSERVED` / `ROAD_DAMAGE_OBSERVED` (Priority 4)
5. `ROAD_DAMAGE_MODELLED` (Priority 5)
6. `ROAD_CLOSED` / `ROAD_RESTRICTED` (Priority 6)
7. `TRAFFIC_BOTTLENECK_DETECTED` (Priority 7)
8. `EMERGENCY_ROUTE_CHANGE` (Priority 8)
9. `REPAIR_RECOMMENDED` (Priority 9)
10. `BUDGET_ALLOCATED` (Priority 10)
11. `REPAIR_MOBILIZATION` (Priority 11)
12. `REPAIR_EXECUTION_MODELLED` (Priority 12)
13. `ROAD_REOPENED_MODELLED` (Priority 13)
14. `POST_REPAIR_STATE_MODELLED` (Priority 14)
15. `SCENARIO_COMPLETED` (Priority 15)

---

### 3. Temporal Semantics & Evidence Status Classifications

#### 3.1 Time Status (`TimelineTimestampStatus`)
- **`SCENARIO_TIME`**: Relative time coordinate (e.g., $T+01:45$) defined by the scenario boundary condition. Used for synthetic scenario milestones.
- **`MODELLED`**: Computed event time derived from hydrodynamic wave arrival, cumulative pavement fatigue, or routing recalculation.
- **`REAL_TIMESTAMP`**: ISO 8601 UTC timestamp originating from an authentic, timestamped sensor, citizen report, or agency feed.

#### 3.2 Evidence Status (`TimelineEvidenceStatus`)
- **`SCENARIO_SIMULATION`**: Event produced directly by scenario parameterization without local field validation.
- **`MODEL_PREDICTION`**: Event predicted by calibrated fragility models (e.g., Platt-scaled road damage fusion).
- **`OBSERVED_EVENT`**: Event verified by ground-truth sensor, satellite radar, or municipal inspection.
- **`ENGINEERING_POLICY`**: Event determined by engineering standards (e.g., IRC:37, MoRTH guidelines).

---

### 4. Mathematical Validation of Monotonicity & Causality

Let $E = \{e_1, e_2, \dots, e_n\}$ be the chronologically ordered sequence of timeline events with timestamps $t(e_i)$ converted to elapsed minutes $m(e_i) \in \mathbb{R}_{\ge 0}$ and priorities $p(e_i) \in \{1, \dots, 15\}$.

The sequence is temporally consistent if and only if:
$$\forall i < j, \quad m(e_i) \le m(e_j)$$
and for any causally coupled events where priority represents physical sequence ($p(e_i) < p(e_j)$):
$$m(e_i) \le m(e_j)$$

If an event $e_j$ with lower priority ($p(e_i) < p(e_j)$) possesses an earlier timestamp ($m(e_i) > m(e_j)$), or if an antecedent event occurs later than its downstream dependency ($e_i \in \text{dependencies}(e_j) \land m(e_i) > m(e_j)$), the validator raises:
$$\text{validation\_report.is\_valid} = \text{false}$$
$$\text{flags} = [\text{FLAG\_TEMPORAL\_INCONSISTENCY}]$$

#### Automated Unit Test Verification:
The test suite `test_stage_r3_timeline_explainability_budget.ts` verified this logic:
1. Normal ordered timeline: `is_valid: true`, flags: `[]`.
2. Injected out-of-order timeline (Road Damage at $T+01:00$ before Peak at $T+02:00$): detected as `is_valid: false` with flag `FLAG_TEMPORAL_INCONSISTENCY`.

---

### 5. Multi-City Production Evaluation

| City | Hazard Scenario | Event Count | Temporal Consistency | Observed Observations | Evidence Label |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Pune** | Flood Inundation & Lifeline Disruption (Peak 2026) | 10 | 100% VALID | 0 (Field catalog zero) | `SCENARIO_SIMULATION` / `MODEL_PREDICTION` |
| **Hyderabad** | Extreme Urban Cloudburst & Pavement Scour | 10 | 100% VALID | 0 (Field catalog zero) | `SCENARIO_SIMULATION` / `MODEL_PREDICTION` |
| **Guntur** | Cyclone Wind-Field & Coastal Surge | 10 | 100% VALID | 0 (Field catalog zero) | `SCENARIO_SIMULATION` / `MODEL_PREDICTION` |
| **Kakinada** | Coastal Inundation & High-Tide Surge | 10 | 100% VALID | 0 (Field catalog zero) | `SCENARIO_SIMULATION` / `MODEL_PREDICTION` |

All four test cities pass 100% of temporal causality constraints with zero inverted timestamps and zero ungrounded claims of empirical observation.
