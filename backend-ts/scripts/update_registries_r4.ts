import fs from 'fs';
import path from 'path';

const rootDir = path.resolve('..');
const claimRegistryPath = path.join(rootDir, 'scientific_claim_registry.json');
const provenanceRegistryPath = path.join(rootDir, 'model_provenance_registry.json');

// 1. Update scientific_claim_registry.json
const claims = JSON.parse(fs.readFileSync(claimRegistryPath, 'utf-8'));

for (const c of claims) {
  if (c.claim_id === 'CLAIM_R3_002_EXPLANATION') {
    c.calibration_status = 'NOT_APPLICABLE';
    c.reason = 'Reclassified in Stage R4 Audit: deterministic causal template inference based on physical inputs, not empirical curve fitting.';
  }
  if (c.claim_id === 'CLAIM_R3_003_BUDGET_RECOMMENDATION') {
    c.calibration_status = 'ENGINEERING_HEURISTIC';
  }
  if (c.claim_id === 'CLAIM_R3_005_POST_REPAIR_SCENARIO') {
    c.calibration_status = 'ENGINEERING_HEURISTIC';
  }
  if (c.claim_id === 'CLAIM_CAL_001_HAZARD_CALIBRATORS') {
    c.calibration_status = 'EMPIRICALLY_FITTED';
  }
}

// Check if R4 claims already exist
const existingR4 = new Set(claims.map((c: any) => c.claim_id));

if (!existingR4.has('CLAIM_R4_001_EVIDENCE_PROVENANCE')) {
  claims.push({
    claim_id: 'CLAIM_R4_001_EVIDENCE_PROVENANCE',
    feature: 'Road Damage Evidence Lineage & Provenance Tracking',
    subsystem: 'Evidence & Observability',
    claim_type: 'EVIDENCE_LINEAGE',
    claim_text: 'Evidence records maintain strict 23-field lineage including 5-state timestamp semantics (OBSERVED, EVENT_RECORDED, MODELLED, SCENARIO, UNKNOWN), 6-state objective coverage status, and causal validation tags, eliminating fabricated evidence.',
    user_visible: true,
    code_locations: [
      'backend-ts/engine/models/road_evidence_observability_engine.ts:1-250'
    ],
    data_locations: [
      'backend-ts/road_observation_provenance.ts'
    ],
    source_references: [
      'Resilio Stage R4 Specification',
      'OpenStreetMap India Highway Baseline',
      'Production Verified Road Damage Catalog'
    ],
    claimed_method: 'Cryptographic & Deterministic Field Provenance Lineage',
    implemented_method: 'RoadEvidenceObservabilityEngine.buildLineageRecord',
    implementation_status: 'IMPLEMENTED',
    data_status: 'OBSERVED',
    calibration_status: 'NOT_APPLICABLE',
    validation_status: 'SOFTWARE_VERIFIED',
    uncertainty_status: 'EXPLICIT_INTERVAL',
    provenance_status: 'OFFICIAL_SOURCE',
    evidence_level: 'LINEAGE_VERIFIED',
    scientific_risk: 'LOW',
    reason: 'Eliminated synthetic timestamps and fabricated inspections; explicit coverage states differentiate observed vs scenario data.',
    recommended_action: 'Surface full 23-field lineage record in Observability and Evidence UI tabs.',
    data_evidence_status: 'OBSERVED',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    user_claim_status: 'SUPPORTED'
  });
}

if (!existingR4.has('CLAIM_R4_002_LOCATION_EMERGENCY_ROUTING')) {
  claims.push({
    claim_id: 'CLAIM_R4_002_LOCATION_EMERGENCY_ROUTING',
    feature: 'Location-Specific Multi-Modal Emergency Routing',
    subsystem: 'Emergency Routing & Facilities',
    claim_type: 'EMERGENCY_ROUTING',
    claim_text: 'Emergency routes compute true graph edge distances and travel times for arbitrary user-specified origins snapped to the municipal road graph; strictly prohibits straight-line/Haversine or heuristic multipliers, enforces municipal isolation, and handles unmapped cities with explicit FACILITY_DATA_UNAVAILABLE.',
    user_visible: true,
    code_locations: [
      'backend-ts/engine/models/location_emergency_routing_engine.ts:1-420'
    ],
    data_locations: [
      'backend-ts/municipal_boundaries.ts'
    ],
    source_references: [
      'OpenStreetMap Municipal Road Network',
      'National Disaster Management Authority (NDMA) Hospital & Fire Service Registry'
    ],
    claimed_method: 'Exact Graph Dijkstra Emergency Accessibility Routing',
    implemented_method: 'LocationEmergencyRoutingEngine.computeEmergencyRoute',
    implementation_status: 'IMPLEMENTED',
    data_status: 'OFFICIAL_SOURCE',
    calibration_status: 'ENGINEERING_HEURISTIC',
    validation_status: 'SOFTWARE_VERIFIED',
    uncertainty_status: 'BOUNDED',
    provenance_status: 'OFFICIAL_SOURCE',
    evidence_level: 'GRAPH_GROUNDED',
    scientific_risk: 'LOW',
    reason: 'Purged legacy Hyderabad-only coordinate bias and synthetic Apollo/Fortis facility synthesis. All distances sum graph edge lengths.',
    recommended_action: 'Support origin map click, address search, and road selection across all cities.',
    data_evidence_status: 'OFFICIAL_SOURCE',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    user_claim_status: 'SUPPORTED'
  });
}

if (!existingR4.has('CLAIM_R4_003_ROAD_TIMELINE')) {
  claims.push({
    claim_id: 'CLAIM_R4_003_ROAD_TIMELINE',
    feature: 'Chronological 7-Stage Per-Road Evolution Timeline',
    subsystem: 'Timeline & Temporal Integrity',
    claim_type: 'ROAD_TIMELINE',
    claim_text: 'Per-road timelines order physical progression across 7 discrete stages (BEFORE_EVENT -> HAZARD_ONSET -> HAZARD_PEAK -> ROAD_IMPACT -> EMERGENCY_ACCESS_EFFECT -> REPAIR_RECOMMENDATION -> POST_REPAIR) with explicit TEMPORAL_ORDER_VERIFIED and MODELLED_POST_REPAIR labels.',
    user_visible: true,
    code_locations: [
      'backend-ts/engine/models/road_evidence_observability_engine.ts:250-420'
    ],
    data_locations: [],
    source_references: [
      'Resilio Stage R4 Temporal Integrity Specification'
    ],
    claimed_method: 'Discrete Causal Event Sequence Ordering',
    implemented_method: 'RoadEvidenceObservabilityEngine.generateRoadTimeline',
    implementation_status: 'IMPLEMENTED',
    data_status: 'OBSERVED',
    calibration_status: 'NOT_APPLICABLE',
    validation_status: 'SOFTWARE_VERIFIED',
    uncertainty_status: 'DETERMINISTIC_SEQUENCE',
    provenance_status: 'OFFICIAL_SOURCE',
    evidence_level: 'CAUSAL_SEQUENCE',
    scientific_risk: 'LOW',
    reason: 'Guarantees strictly non-decreasing timestamps and prevents causal anomalies between pre-event observation and post-repair projections.',
    recommended_action: 'Display 7-stage progression with verified temporal order tags in road timeline panel.',
    data_evidence_status: 'OBSERVED',
    scientific_validation_status: 'SOFTWARE_VERIFIED',
    user_claim_status: 'SUPPORTED'
  });
}

fs.writeFileSync(claimRegistryPath, JSON.stringify(claims, null, 2), 'utf-8');
console.log(`[Success] Updated scientific_claim_registry.json: now contains ${claims.length} claims.`);

// 2. Update model_provenance_registry.json
const provenance = JSON.parse(fs.readFileSync(provenanceRegistryPath, 'utf-8'));
const existingProv = new Set(provenance.map((p: any) => p.output_id));

if (!existingProv.has('OUT_R4_OBSERVABILITY_LINEAGE')) {
  provenance.push({
    output_id: 'OUT_R4_OBSERVABILITY_LINEAGE',
    output_name: 'Road Evidence Lineage & Observability Record',
    hazard_or_domain: 'Evidence & Observability / Structural Inspection',
    ui_component: 'ObservabilityPanel.tsx, RoadEvidenceTimelinePanel.tsx',
    api_endpoint: '/api/cities/:cityId/roads/:roadId/evidence, /api/cities/:cityId/observability',
    model_function: 'RoadEvidenceObservabilityEngine.buildLineageRecord',
    input_parameters: [
      'city_id',
      'road_id',
      'verified_observations_catalog',
      'hazard_simulation_state'
    ],
    dataset_name: 'Production Verified Road Damage Catalog & Sensor Lineage',
    source_provider: 'Municipal Field Surveys, Telemetry, and Satellite Remote Sensing',
    source_hash_or_version: 'R4.0.0-PROD',
    provenance_chain: 'UI -> /api/cities/:cityId/roads/:roadId/evidence -> RoadEvidenceObservabilityEngine -> 23-field Lineage Record',
    provenance_status: 'LINEAGE_VERIFIED',
    missing_links: [
      'Continuous sensor telemetry unavailable for secondary/tertiary roads with NO_OBSERVATIONS'
    ]
  });
}

if (!existingProv.has('OUT_R4_EMERGENCY_ROUTING')) {
  provenance.push({
    output_id: 'OUT_R4_EMERGENCY_ROUTING',
    output_name: 'Location-Specific Multi-Modal Emergency Routing',
    hazard_or_domain: 'Emergency Services / Transportation Network',
    ui_component: 'EmergencyRoutingPanel.tsx, MapView.tsx',
    api_endpoint: '/api/cities/:cityId/emergency-routing',
    model_function: 'LocationEmergencyRoutingEngine.computeEmergencyRoute',
    input_parameters: [
      'city_id',
      'origin (lat, lon, road_id, address)',
      'origin_type (MAP_CLICK, SEARCHED_ADDRESS, ROAD_SELECTION, COORDINATE_PAIR)',
      'destination_facility_id',
      'service_type (HOSPITAL, FIRE_STATION, POLICE_HEADQUARTERS, EMERGENCY_SHELTER)'
    ],
    dataset_name: 'OpenStreetMap Municipal Road Graph & Authoritative Facilities Catalog',
    source_provider: 'National Disaster Management Authority (NDMA) & Municipal Health Authorities',
    source_hash_or_version: 'R4.0.0-PROD',
    provenance_chain: 'MapView / Origin Selector -> /api/cities/:cityId/emergency-routing -> LocationEmergencyRoutingEngine.computeEmergencyRoute -> Dijkstra Shortest Path on Active Municipal Graph',
    provenance_status: 'GRAPH_GROUNDED',
    missing_links: [
      'Live real-time congestion feeds not integrated; road speeds marked MODELLING_ASSUMPTION with traffic_status=NOT_AVAILABLE'
    ]
  });
}

if (!existingProv.has('OUT_R4_ROAD_TIMELINE')) {
  provenance.push({
    output_id: 'OUT_R4_ROAD_TIMELINE',
    output_name: 'Per-Road 7-Stage Chronological Evolution Timeline',
    hazard_or_domain: 'Timeline & Temporal Integrity',
    ui_component: 'RoadEvidenceTimelinePanel.tsx',
    api_endpoint: '/api/cities/:cityId/roads/:roadId/timeline',
    model_function: 'RoadEvidenceObservabilityEngine.generateRoadTimeline',
    input_parameters: [
      'city_id',
      'road_id',
      'scenario_hazard_state',
      'lineage_records'
    ],
    dataset_name: 'Per-Road Temporal Sequence Generator',
    source_provider: 'Simulation Engine & Verified Observations Lineage',
    source_hash_or_version: 'R4.0.0-PROD',
    provenance_chain: 'RoadModal / Timeline Panel -> /api/cities/:cityId/roads/:roadId/timeline -> RoadEvidenceObservabilityEngine.generateRoadTimeline',
    provenance_status: 'TEMPORALLY_VERIFIED',
    missing_links: [
      'Post-repair conditions are simulated projections strictly marked MODELLED_POST_REPAIR'
    ]
  });
}

fs.writeFileSync(provenanceRegistryPath, JSON.stringify(provenance, null, 2), 'utf-8');
console.log(`[Success] Updated model_provenance_registry.json: now contains ${provenance.length} models.`);
