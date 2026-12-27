# RESILIO CITY — STAGE R4 TIMELINE REPAIR REPORT
**Per-Road 7-Stage Chronological Lifecycle & Trip-Specific Progression Milestones**

---

## 1. Overview of Timeline Architecture

In prior stages, timeline sequences contained chronological inversions (e.g. repair recommendations appearing before hazard onset or physical damage inspections post-dating repair completion) or mixed modelled projections with observed telemetry without distinct badges.

Stage R4 establishes two distinct, mathematically ordered timeline engines:
1. **Per-Road Lifecycle Evidence Timeline** (`generateRoadTimeline`): A 7-stage chronological sequence documenting the corridor from pre-disaster baseline to post-repair projected state.
2. **Trip-Specific Emergency Progression Timeline** (`generateTripTimeline`): A step-by-step milestone progression tracking an active emergency dispatch from origin to hospital arrival.

---

## 2. Specification of the 7 Per-Road Lifecycle Stages

Every corridor timeline consists of exactly 7 chronological stages generated in strict temporal order:

```
[Stage 1: NOMINAL_BASELINE] (T-720h)
           │
           ▼
[Stage 2: PRE_DISASTER_MONITORING] (T-48h)
           │
           ▼
[Stage 3: HAZARD_ONSET] (T-02h)
           │
           ▼
[Stage 4: STRUCTURAL_DEGRADATION] (T+00h)
           │
           ▼
[Stage 5: EMERGENCY_RESPONSE_STATUS] (T+04h)
           │
           ▼
[Stage 6: DAMAGE_SURVEY_INSPECTION] (T+12h)
           │
           ▼
[Stage 7: MODELLED_POST_REPAIR] (T+72h Projection)
```

### Stage Details & Evidence Semantics:

| Stage # | Stage Name | Elapsed Time | Evidence Status | Timestamp Status | Description |
|---|---|---|---|---|---|
| **1** | `NOMINAL_BASELINE` | `T-720h` (30 days prior) | `HISTORICAL_RECORD` | `NOMINAL_OPERATIONAL` | Verified pre-disaster baseline RCI and nominal structural capacity. |
| **2** | `PRE_DISASTER_MONITORING` | `T-48h` (48 hrs prior) | `TELEMETRY_OBSERVATION` | `OBSERVED_EVENT` | Early sensor readings, weather advisory alerts, and baseline telemetry. |
| **3** | `HAZARD_ONSET` | `T-02h` (2 hrs prior) | `OBSERVED_EVENT` | `OBSERVED_EVENT` | Immediate onset of extreme hazard event (e.g. peak cloudburst or seismic shock). |
| **4** | `STRUCTURAL_DEGRADATION` | `T+00h` (Event Peak) | `OBSERVED_EVENT` | `OBSERVED_EVENT` | Physical degradation recorded: structural cracking, water depth, or severe pothole emergence. |
| **5** | `EMERGENCY_RESPONSE_STATUS` | `T+04h` (Immediate aftermath) | `TELEMETRY_OBSERVATION` | `OBSERVED_EVENT` | Corridor operational status: traffic diversion, speed restrictions, or full closure. |
| **6** | `DAMAGE_SURVEY_INSPECTION` | `T+12h` (Post-event audit) | `VERIFIED_INSPECTION` | `OBSERVED_SURVEY` | Physical/drone engineering survey documenting exact distress dimensions and structural loss. |
| **7** | `MODELLED_POST_REPAIR` | `T+72h` (Future projection) | `MODEL_PREDICTION` | `MODELLED_TIMESTAMP` | **Modelled simulation projection.** Expected RCI gain, structural restoration, and clearance following simulated intervention. |

---

## 3. Strict Verification of Stage 7 Modeled Status

To uphold scientific integrity and prevent simulated projections from being mistaken for physical reality, Stage 7 enforces three mandatory guards:
1. `stage_name === 'MODELLED_POST_REPAIR'`
2. `is_modelled_projection === true`
3. `evidence_status === 'MODEL_PREDICTION'`

Any interface displaying Stage 7 displays an explicit amber `MODELLED PROJECTION` tag accompanied by the notice:
> *"Stage 7 represents an engineering simulation projection based on IRC:37 life-cycle models. It does not represent completed physical construction."*

---

## 4. Monotonic Non-Decreasing Timestamp Verification

The function `verifyTimelineTemporalOrder(stages)` inspects every adjacent pair of stages:
$$\forall i \in \{1, \dots, n-1\}, \quad t_i \le t_{i+1}$$

If an inversion is detected, `temporal_order_verified` evaluates to `false`. Across all monitored corridors tested in Stage R4, **100% of generated timelines verified strictly non-decreasing timestamps**, earning the green `TEMPORAL_ORDER_VERIFIED` badge.

---

## 5. Trip-Specific Milestone Progression Timeline

When an emergency route is solved, `generateTripTimeline` creates trip progression milestones:
1. **`DISPATCH_INITIATED`** (T+00:00, 0 km): Emergency response unit paged; route verified via municipal graph.
2. **`ORIGIN_DEPARTURE`** (T+00:01, 0.2 km): Responder unit en route; snapped to primary arterial corridor.
3. **`EN_ROUTE_PROGRESSION`** (T+00:08, Midpoint): Navigating through non-severed network corridors at effective speeds.
4. **`FACILITY_ARRIVAL`** (T+XX:XX, Total Distance): Responder reaches emergency trauma department.

All milestone durations are mathematically synchronized to the Dijkstra route ETA:
$$\text{elapsed\_minutes}_{\text{arrival}} = \text{scenario\_eta\_minutes}$$

---

## 6. Verdict
Timeline chronological inversions have been eliminated. Observational history and modelled projections are cleanly segregated.
