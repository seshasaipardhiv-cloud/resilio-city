/**
 * RESILIO CITY — UI ARCHITECTURE SCOPES & FEATURE BOUNDARY GOVERNANCE
 * 
 * Enforces strict architectural separation between global controls,
 * city-level dashboards, selected road diagnostics, simulation scenarios,
 * and emergency response workflows.
 * 
 * Rule: No ROAD_CONTEXT feature may automatically become a GLOBAL navbar item.
 */

export type UiScope = 
  | 'GLOBAL'
  | 'CITY'
  | 'ROAD_CONTEXT'
  | 'SCENARIO_CONTEXT'
  | 'EMERGENCY_CONTEXT';

export interface FeatureScopeDeclaration {
  feature_id: string;
  feature_name: string;
  scope: UiScope;
  allowed_surfaces: ('TOP_NAVBAR' | 'MAP_VIEW_HUD' | 'CITY_DASHBOARD' | 'ROAD_MODAL' | 'EMERGENCY_PANEL' | 'SCENARIO_DRAWER')[];
  description: string;
}

export const FEATURE_SCOPE_REGISTRY: Record<string, FeatureScopeDeclaration> = {
  // ── GLOBAL CONTROLS ──
  BASE_MAP_CARTOGRAPHY: {
    feature_id: 'BASE_MAP_CARTOGRAPHY',
    feature_name: 'Base Map Mode Switcher',
    scope: 'GLOBAL',
    allowed_surfaces: ['TOP_NAVBAR', 'MAP_VIEW_HUD'],
    description: 'Switch between Dark, Satellite, and Carto base tiles.'
  },
  CITY_SELECTOR: {
    feature_id: 'CITY_SELECTOR',
    feature_name: 'City Selector Dropdown',
    scope: 'GLOBAL',
    allowed_surfaces: ['TOP_NAVBAR'],
    description: 'Select the active municipal twin digital twin.'
  },

  // ── CITY CONTROLS ──
  MUNICIPAL_TWIN_DASHBOARD: {
    feature_id: 'MUNICIPAL_TWIN_DASHBOARD',
    feature_name: 'Municipal Digital Twin Dashboard',
    scope: 'CITY',
    allowed_surfaces: ['TOP_NAVBAR', 'CITY_DASHBOARD'],
    description: 'High-level city-wide resilience metrics, capital allocation, and asset health.'
  },
  CITY_POTHOLE_LAYER: {
    feature_id: 'CITY_POTHOLE_LAYER',
    feature_name: 'Pothole Layer Map Toggle',
    scope: 'CITY',
    allowed_surfaces: ['TOP_NAVBAR', 'MAP_VIEW_HUD'],
    description: 'Toggle purple highlighting of municipal roads with recorded pothole observations.'
  },
  CITY_BUDGET_OVERVIEW: {
    feature_id: 'CITY_BUDGET_OVERVIEW',
    feature_name: 'City Budget Optimization Overview',
    scope: 'CITY',
    allowed_surfaces: ['TOP_NAVBAR', 'CITY_DASHBOARD'],
    description: 'City-wide capital expenditure allocation and multi-corridor budget optimization.'
  },
  MULTI_HAZARD_OVERVIEW: {
    feature_id: 'MULTI_HAZARD_OVERVIEW',
    feature_name: 'Multi-Hazard Risk Summary',
    scope: 'CITY',
    allowed_surfaces: ['TOP_NAVBAR', 'CITY_DASHBOARD'],
    description: 'Municipal-scale disaster exposure across earthquake, flood, cyclone, landslide, wildfire, and heat.'
  },

  // ── ROAD_CONTEXT CONTROLS (STRICTLY PROHIBITED IN TOP NAVBAR) ──
  SCIENTIFIC_VALIDATION: {
    feature_id: 'SCIENTIFIC_VALIDATION',
    feature_name: 'Road Scientific Validation',
    scope: 'ROAD_CONTEXT',
    allowed_surfaces: ['ROAD_MODAL'],
    description: 'Predicted vs observed distress, sensor integrity, and empirical validation for the selected road.'
  },
  ROAD_CONDITION_TELEMETRY: {
    feature_id: 'ROAD_CONDITION_TELEMETRY',
    feature_name: 'Road Condition Telemetry & 3D Model',
    scope: 'ROAD_CONTEXT',
    allowed_surfaces: ['ROAD_MODAL'],
    description: '360° holographic view of road layers, sub-base condition, and distress classifications.'
  },
  ROAD_DAMAGE_FUSION: {
    feature_id: 'ROAD_DAMAGE_FUSION',
    feature_name: 'Multi-Hazard Damage Fusion Engine',
    scope: 'ROAD_CONTEXT',
    allowed_surfaces: ['ROAD_MODAL'],
    description: 'Evidence-conditioned Bayesian fusion of physical hazard forces on the selected road.'
  },
  ROAD_CROSS_SECTION: {
    feature_id: 'ROAD_CROSS_SECTION',
    feature_name: 'Layer Cross-Section',
    scope: 'ROAD_CONTEXT',
    allowed_surfaces: ['ROAD_MODAL'],
    description: 'Sub-surface pavement structural depth, asphalt wearing course, and subgrade soil.'
  },
  ROAD_EVIDENCE_TIMELINE: {
    feature_id: 'ROAD_EVIDENCE_TIMELINE',
    feature_name: '7-Stage Road Evidence Timeline',
    scope: 'ROAD_CONTEXT',
    allowed_surfaces: ['ROAD_MODAL'],
    description: 'Chronological timeline of road asset lifecycle from baseline to disaster and repair.'
  },
  ROAD_OBSERVABILITY: {
    feature_id: 'ROAD_OBSERVABILITY',
    feature_name: 'Evidence Observability & Lineage',
    scope: 'ROAD_CONTEXT',
    allowed_surfaces: ['ROAD_MODAL'],
    description: 'Forensic provenance records, sensor accuracy bounds, and SHA-256 digests for selected road.'
  },
  ROAD_EXPLAINABILITY: {
    feature_id: 'ROAD_EXPLAINABILITY',
    feature_name: 'Causal Risk Explainability',
    scope: 'ROAD_CONTEXT',
    allowed_surfaces: ['ROAD_MODAL'],
    description: 'Transparent attribution of hazard factors influencing road failure probability.'
  },
  ROAD_REPAIR_CANDIDATE: {
    feature_id: 'ROAD_REPAIR_CANDIDATE',
    feature_name: 'Road Repair & Intervention Treatment',
    scope: 'ROAD_CONTEXT',
    allowed_surfaces: ['ROAD_MODAL'],
    description: 'Candidate treatments, cost basis, and observed vs modeled intervention effects.'
  },

  // ── EMERGENCY_CONTEXT CONTROLS ──
  EMERGENCY_SERVICE_AREA: {
    feature_id: 'EMERGENCY_SERVICE_AREA',
    feature_name: 'Emergency Service Area Reachability',
    scope: 'EMERGENCY_CONTEXT',
    allowed_surfaces: ['EMERGENCY_PANEL', 'ROAD_MODAL'],
    description: 'Isochrone travel-time reachability to hospitals, fire stations, and shelters.'
  },
  EMERGENCY_DISPATCH_ROUTING: {
    feature_id: 'EMERGENCY_DISPATCH_ROUTING',
    feature_name: 'Multi-Criteria Emergency Routing',
    scope: 'EMERGENCY_CONTEXT',
    allowed_surfaces: ['EMERGENCY_PANEL', 'ROAD_MODAL'],
    description: 'Fastest, Safest, and Balanced evacuation routing with graph-grounded distances.'
  },

  // ── SCENARIO_CONTEXT CONTROLS ──
  SIMULATION_SCENARIOS: {
    feature_id: 'SIMULATION_SCENARIOS',
    feature_name: 'Disaster Scenario Parameterization',
    scope: 'SCENARIO_CONTEXT',
    allowed_surfaces: ['SCENARIO_DRAWER'],
    description: 'Hazard sliders for earthquake Mw, flood rainfall mm/h, cyclone wind speed, etc.'
  }
};

/**
 * Validates whether a feature is permitted to be rendered on a given UI surface.
 */
export function assertAllowedSurface(featureId: string, surface: 'TOP_NAVBAR' | 'MAP_VIEW_HUD' | 'CITY_DASHBOARD' | 'ROAD_MODAL' | 'EMERGENCY_PANEL' | 'SCENARIO_DRAWER'): boolean {
  const feat = FEATURE_SCOPE_REGISTRY[featureId];
  if (!feat) return false;
  return feat.allowed_surfaces.includes(surface);
}

/**
 * Throws a runtime error or returns a warning if a road-context feature is rendered in the global navbar.
 */
export function guardNavbarPlacement(featureId: string): void {
  const feat = FEATURE_SCOPE_REGISTRY[featureId];
  if (feat && feat.scope === 'ROAD_CONTEXT') {
    throw new Error(`[UI Architecture Violation] Road-context feature '${feat.feature_name}' (${featureId}) cannot be placed in the global navbar.`);
  }
}
