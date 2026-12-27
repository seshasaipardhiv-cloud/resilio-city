# R3 REPAIR PLAN REPORT
## Implementation Phasing, Post-Repair Semantics, and Exportable Engineering Specifications

**Version:** R3.0.0-PROD  
**Author:** Resilio City Engineering & Scientific Resilience Taskforce  
**Date:** September 2026  
**Status:** IMPLEMENTATION COMPLETE — EXPORTABLE SPECIFICATIONS & MODELLED LABELS VERIFIED  

---

### 1. Executive Summary

Municipal infrastructure departments require actionable, exportable repair plans to issue work orders and allocate capital improvement budgets. In previous system iterations, post-repair condition was ambiguously presented as if it were a guaranteed physical state, risking severe misinterpretation by municipal engineers.

Stage R3 introduces the **Authoritative Municipal Repair Plan Engine**:
1. **Exportable Plan Schema:** Machine-readable JSON specifications exportable directly from the UI or API (`POST /api/cities/:cityId/repair-plan`).
2. **Explicit Semantic Guard:** All post-repair operational indices are explicitly designated with `post_repair_state_label: "MODELLED_POST_REPAIR"`, preventing conflation with physical reality.
3. **Multi-Phase Staging:** Phased intervention scheduling based on emergency lifeline priority, road hierarchy, and spatial proximity.
4. **Resilience Multi-Hazard Upgrades:** Incorporation of climate-resilient specifications (e.g., polymer-modified bitumen, permeable base courses) rather than like-for-like replacement.

---

### 2. Exportable Repair Plan Schema Specification

The Repair Plan JSON output adheres to the formal schema below:

```json
{
  "plan_id": "plan_pune_1789534009641",
  "city_id": "pune",
  "scenario_id": "scenario_monsoon_peak_2026",
  "budget_envelope_inr": 50000000,
  "allocated_budget_inr": 49850000,
  "remaining_budget_inr": 150000,
  "interventions_count": 33,
  "interventions": [
    {
      "priority_rank": 1,
      "road_id": "ovt_b1fefbac-c65d-4b3e-b77c-aeb63e852b7f",
      "road_name": "Unnamed Road",
      "treatment": "RESURFACING",
      "quantity": 1250,
      "unit": "sqm",
      "unit_cost_inr": 1200,
      "cost_inr": 1500000,
      "cost_source": "MoRTH Section 500 (BC 40mm)",
      "pre_repair_rci": 62,
      "post_repair_rci": 97,
      "expected_rci_gain": 35,
      "failure_probability_before": 0.09,
      "failure_probability_after": 0.01,
      "condition_evidence_status": "UNOBSERVED_PRIOR",
      "post_repair_state_label": "MODELLED_POST_REPAIR",
      "lifeline_status": "CRITICAL_LIFELINE"
    }
  ],
  "constraints": [
    "Budget Envelope: ₹5 Cr",
    "Interventions prioritized by Multi-Criteria Risk Reduction per Rupee",
    "Official Schedule of Rates: CPWD DSR 2023 / MoRTH Specifications"
  ],
  "expected_risk_reduction_pct": 1.85,
  "residual_risk_pct": 6.43,
  "post_repair_state_label": "MODELLED_POST_REPAIR",
  "recommendation_type": "HEURISTIC_RECOMMENDATION",
  "model_versions": {
    "budget_engine": "R3.0.0-PROD",
    "hazard_model_version": "UniversalHazardModel-v3.0",
    "routing_model_version": "Dijkstra-Network-v2.1",
    "cost_data_version": "CPWD-DSR-2023-MoRTH-v1"
  },
  "data_versions": {
    "cost_data": "CPWD-DSR-2023-MoRTH-v1",
    "road_network": "OpenStreetMap / Grounded Municipal Graph v2.1"
  }
}
```

---

### 3. Implementation Phasing Strategy

To prevent municipal gridlock during construction, interventions are staged into 3 temporal phases:

```mermaid
gantt
    title Municipal Repair Execution Phasing
    dateFormat  X
    axisFormat %s

    section Phase 1 (Lifeline Restoration)
    Critical Hospital Corridors :active, 0, 72
    Emergency Evacuation Arterials :active, 12, 96

    section Phase 2 (Major Arterials)
    Commercial Spine Resurfacing : 48, 168
    Primary Drainage Outfall Reconstructions : 48, 192

    section Phase 3 (Secondary & Local)
    Collector Pothole Patching : 120, 240
    Shoulder Stabilization & Micro-surfacing : 144, 300
```

#### Phase 1: Immediate Lifeline Restoration ($T+00$ to $T+72$ hours)
- **Focus:** Corridors directly linking Level-1 trauma centres, fire stations, and disaster management authority (DDMA) command bunkers.
- **Intervention Types:** `LOCALIZED_PATCH`, `POTHOLE_REPAIR`, and temporary gravel drainage bypasses.

#### Phase 2: High-Volume Arterials ($T+3$ to $T+10$ days)
- **Focus:** Primary multi-lane roads carrying $>20,000$ passenger car units (PCU) daily.
- **Intervention Types:** `RESURFACING` (Bituminous Concrete 40mm) and `DRAINAGE_REPAIR`.

#### Phase 3: Secondary Collectors & Stabilization ($T+10$ to $T+30$ days)
- **Focus:** Secondary access streets, feeder roads, and vulnerable road embankments.
- **Intervention Types:** `SURFACE_TREATMENT`, `SHOULDER_REPAIR`, and slope stabilization.

---

### 4. Post-Repair Verification & Residual Risk Acceptance

Before signing off on municipal capital expenditures, city engineers must review:
1. **Modelled Residual Risk:** The post-repair network risk that remains unmitigated (e.g., 6.43% under a ₹5 Cr allocation).
2. **Residual Bottlenecks:** Corridors that were excluded due to budget limits, requiring institutional traffic police restrictions.
3. **Empirical Field Audit Requirement:** The repair plan requires pre-construction coring or automated distress survey to validate the synthetic `UNOBSERVED_PRIOR` structural index.
