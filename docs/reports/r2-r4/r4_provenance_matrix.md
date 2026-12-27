# RESILIO CITY — STAGE R4 MODEL PROVENANCE MATRIX
**End-to-End Traceability Matrix: Models, Datasets, Lineage Fields & API Endpoints**

---

## 1. Traceability Architecture

The Provenance Matrix establishes bidirectional traceability between scientific claims, underlying algorithms, primary datasets, model outputs, and consumer REST endpoints.

```
 [Scientific Claims] ──► [Model Provenance Registry] ──► [Engine Architecture] ──► [REST Endpoints]
   CLAIM_R4_001           OUT_R4_OBSERVABILITY_LINEAGE    RoadEvidenceEngine          /observability
   CLAIM_R4_002           OUT_R4_EMERGENCY_ROUTING        LocationRoutingEngine       /emergency-routing
   CLAIM_R4_003           OUT_R4_ROAD_TIMELINE            RoadEvidenceEngine          /timeline
```

---

## 2. Model Provenance Registrations (Stage R4)

The following three entries are registered in `model_provenance_registry.json`:

### 2.1 `OUT_R4_OBSERVABILITY_LINEAGE`
- **Output Name:** Road Evidence Lineage & City Observability Summary
- **Engine Module:** `engine/models/road_evidence_observability_engine.ts`
- **Primary Method:** `buildLineageRecord`, `generateCityObservability`
- **Input Parameters:** `city_id`, `road_id`, `verified_observations`, `graph_edges`
- **Data Sources:** Municipal sensor logs, OpenStreetMap road topology, certified drone surveys
- **Output Schema:** 23-field evidence record + 6-state coverage classification matrix
- **Endpoints:**
  - `GET /api/cities/:cityId/observability`
  - `GET /api/cities/:cityId/roads/:roadId/observability`
  - `GET /api/cities/:cityId/roads/:roadId/evidence`

### 2.2 `OUT_R4_EMERGENCY_ROUTING`
- **Output Name:** Location-Specific Emergency Route & Progression Plan
- **Engine Module:** `engine/models/location_emergency_routing_engine.ts`
- **Primary Method:** `computeEmergencyRoute`, `computeRoutes`
- **Input Parameters:** `city_id`, `origin` (multi-modal), `destination_facility_id`, `service_type`, `closed_roads`
- **Data Sources:** Municipal road network graphs, official state health directorates
- **Output Schema:** Multi-criteria Dijkstra routes (`FASTEST_ROUTE`, `SAFEST_ROUTE`, `BALANCED_ROUTE`), graph-grounded distance, baseline & scenario ETAs, trip timeline
- **Endpoints:**
  - `POST /api/cities/:cityId/emergency-routing`
  - `POST /api/cities/:cityId/emergency-timeline`
  - `GET /api/cities/:cityId/emergency-facilities`
  - `GET /api/cities/:cityId/emergency-facilities/nearby`

### 2.3 `OUT_R4_ROAD_TIMELINE`
- **Output Name:** 7-Stage Chronological Lifecycle Evidence Timeline
- **Engine Module:** `engine/models/road_evidence_observability_engine.ts`
- **Primary Method:** `generateRoadTimeline`, `verifyTimelineTemporalOrder`
- **Input Parameters:** `city_id`, `road_id`, `scenario_id`, `hazard_type`, `baseline_rci`
- **Data Sources:** Municipal maintenance archives, physical hazard models, IRC:37 life-cycle models
- **Output Schema:** 7 chronological stages from `NOMINAL_BASELINE` to `MODELLED_POST_REPAIR` with `TEMPORAL_ORDER_VERIFIED`
- **Endpoints:**
  - `GET /api/cities/:cityId/roads/:roadId/timeline`

---

## 3. Evidence Lineage Field Mapping Matrix

| Field | Source Engine / Function | Originating Data Artifact | Cryptographic Binding |
|---|---|---|---|
| `evidence_id` | `buildLineageRecord` | Generated UUID/Hash | Seed for HMAC |
| `road_id` | Municipal Network Graph | OSM Way / Corridor Index | Included in Hash |
| `city_id` | `CityRegistry.normalizeCityId` | Municipal Gazette | Included in Hash |
| `source_type` | `RoadEvidenceObservabilityEngine` | Data Source Tag | Included in Hash |
| `source_organization` | Official Catalog | Administrative Agency Registry | Included in Hash |
| `source_dataset_name` | Dataset Index | Municipal Metadata Catalog | Included in Hash |
| `collection_timestamp` | Primary Ingestion Telematics | Raw Sensor Timestamp / Survey Log | Included in Hash |
| `timestamp_status` | 5-State Semantic Classifier | Automated Taxonomy Validation | Included in Hash |
| `spatial_precision_meters` | Sensor Calibration Profile | Hardware Spec Sheet | Included in Hash |
| `measured_attributes` | Sensor Channel Filter | Raw Telemetry Channels | Included in Hash |
| `unmeasured_attributes` | Engineering Prior Diff | IRC:37 Default Requirements | Included in Hash |
| `coverage_classification` | 6-State Objective Evaluator | Telemetry Presence Auditor | Included in Hash |
| `causal_validation_status` | Temporal Order Validator | Monotonic Sequence Inspector | Included in Hash |
| `cryptographic_hash` | SHA-256 Digest Engine | Canonicalized Lineage JSON | Root Integrity Anchor |
| `freshness_status` | Timestamp Freshness Evaluator | Delta from Current System Date | Runtime Computed |
| `scenario_disclaimer` | Disclaimer Injector | Scenario Road Validator | Mandatory on Unobserved |

---

## 4. End-to-End Integrity Verification
Every model output produced by Resilio City is verifiable through this matrix, providing complete forensic transparency for municipal audits and disaster response operations.
