/**
 * Resilio City Resilience Engine — Stage R9.1
 * Compound & Cascading Disaster Forensics Types
 */

export type CausalEdgeType =
  | 'PHYSICAL_MECHANISTIC'
  | 'EMPIRICAL_STANDARDS'
  | 'GEOTECHNICAL_HYDRAULIC'
  | 'UNSUPPORTED_REJECTED';

export type PhysicalUnit =
  | 'm/s'
  | 'km/h'
  | 'm'
  | 'mm'
  | 'mm/hr'
  | 'celsius'
  | 'g'
  | 'kPa'
  | 'dimensionless'
  | 'seconds'
  | 'hours';

export interface CompoundCascadeVisualizationNode {
  id: string;
  label: string;
  hazard_family: 'CYCLONE' | 'FLOOD' | 'HEATWAVE' | 'EARTHQUAKE' | 'LANDSLIDE' | 'WILDFIRE' | 'NETWORK';
  unit: PhysicalUnit;
  min_valid: number;
  max_valid: number;
  description: string;
  current_value: number | null;
  uncertainty_std: number | null;
  status: 'ACTIVE' | 'INACTIVE' | 'NOT_AVAILABLE' | 'TRIGGERED';
  upstream_causes: string[];
  downstream_consequences: string[];
  cumulative_latency_hours: number;
}

export interface CompoundCascadeVisualizationEdge {
  edge_id: string;
  source: string;
  target: string;
  edge_type: CausalEdgeType;
  latency_hours: number;
  cumulative_trigger_hour: number;
  uncertainty_std: number;
  literature_citation: string;
  governing_law: string;
  is_active_at_time: boolean;
}

export interface CompoundCascadeCorridorState {
  corridor_id: string;
  capacity_loss_ratio: number;
  dominant_hazard: string;
  uncertainty_interval: [number, number];
}

export interface CompoundCascadeTimeSliceState {
  hour: number;
  active_hazards: string[];
  node_values: Record<string, {
    value: number | null;
    uncertainty_std: number | null;
    status: 'ACTIVE' | 'NOT_AVAILABLE' | 'TRIGGERED';
  }>;
  active_edge_ids: string[];
  corridors: CompoundCascadeCorridorState[];
  network_expected_connectivity_loss: number;
  network_connectivity_ci_95: [number, number];
}

export interface CorridorCascadeResult {
  corridor_id: string;
  initial_state: string;
  hazard_states: Record<string, number>;
  compound_failure_probability: number;
  capacity_loss_ratio: number;
  dominant_causal_pathway: string[];
  uncertainty_interval: [number, number];
  temporal_progression: { hour: number; capacity_loss: number; dominant_hazard: string }[];
  is_restoration_candidate: boolean;
}

export interface CompoundCascadeVisualizationPayload {
  city_id: string;
  scenario_id: string;
  scenario_name: string;
  duration_hours: number;
  selected_hour: number;
  nodes: CompoundCascadeVisualizationNode[];
  edges: CompoundCascadeVisualizationEdge[];
  timeline_slices: CompoundCascadeTimeSliceState[];
  corridor_evaluations: CorridorCascadeResult[];
  scientific_provenance: {
    literature_citations: string[];
    zero_arbitrary_multipliers_verified: boolean;
    ensemble_size: number;
    restoration_linkage: {
      is_stale: boolean;
      reason?: string;
      latest_posterior_version: string;
      candidate_count: number;
    };
    citizen_telemetry_linkage: {
      observed_count: number;
      lineage_length: number;
      has_citizen_observations: boolean;
      distinction_rules: {
        observed: string;
        modelled: string;
        derived_network: string;
      };
    };
  };
}

export interface SupportedScenario {
  id: string;
  name: string;
  primary_hazard: string;
  description: string;
  duration_hours: number;
  hazard_chain: string[];
}
