/**
 * Resilio City Resilience Engine — Stage R12.2
 * Flood Engine Version & Literature Registry
 * 
 * Formal version constants and registries required by Stage R12.2:
 * - FLOOD_ENGINE_VERSION: Incremented to reflect modernization of pluvial runoff and D8 TWI
 * - FLOOD_PARAMETER_VERSION: Incremented to reflect updated calibration and impervious defaults
 * - FLOOD_LITERATURE_REGISTRY_VERSION: Incremented to reflect modernized equation classifications
 */

export const FLOOD_ENGINE_VERSION = '4.4.0-R12.2';
export const FLOOD_PARAMETER_VERSION = '2.1.0-R12.2';
export const FLOOD_LITERATURE_REGISTRY_VERSION = '1.6.0-R12.2';

export interface FloodVersionMetadata {
  flood_engine_version: string;
  flood_parameter_version: string;
  flood_literature_registry_version: string;
  git_commit_baseline: string;
  stage_id: string;
  status: 'ACTIVE_PRODUCTION' | 'CALIBRATED' | 'DEPRECATED';
  timestamp: string;
  pluvial_mass_balance_impervious_fraction: number;
  curb_inlet_drainage_capacity_mm_hr: number;
  subsurface_pipe_hydraulics_modeled: boolean;
  d8_accumulation_label: string;
}

export function getFloodVersionMetadata(): FloodVersionMetadata {
  return {
    flood_engine_version: FLOOD_ENGINE_VERSION,
    flood_parameter_version: FLOOD_PARAMETER_VERSION,
    flood_literature_registry_version: FLOOD_LITERATURE_REGISTRY_VERSION,
    git_commit_baseline: process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || '085a8bd',
    stage_id: 'R12.2',
    status: 'ACTIVE_PRODUCTION',
    timestamp: new Date().toISOString(),
    pluvial_mass_balance_impervious_fraction: 0.90,
    curb_inlet_drainage_capacity_mm_hr: 15.0,
    subsurface_pipe_hydraulics_modeled: false,
    d8_accumulation_label: 'TOPOGRAPHIC_PRIOR_ACCUMULATION'
  };
}
