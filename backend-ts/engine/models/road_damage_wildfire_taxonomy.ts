/**
 * Resilio City Resilience Engine — Stage 8D
 * Wildfire Road Damage Taxonomy & Thermal Distress Evaluator
 *
 * Establishes a rigorous multi-category physical damage taxonomy that separates
 * operational/surface obstructions from structural pavement failure.
 *
 * Core Scientific Invariant:
 * Fire proximity != Pavement structural failure.
 * High radiant flux without verified physical pavement distress (bleeding, charring,
 * binder stripping, subgrade collapse) CANNOT be labeled as CRITICAL pavement failure.
 */

import { FusedDamageState } from './road_damage_fusion_types.js';
import { LikelihoodOriginClassification } from './road_damage_calibration_types.js';

export type WildfireDamageCategory =
  | 'SMOKE_OBSTRUCTION'             // Zero physical road distress; visibility < 20m, precautionary closure
  | 'VEGETATION_DEBRIS'             // Twigs, leaf ash, light brush on carriageway; cleared by sweeping
  | 'TREE_FALL'                     // Large pine/oak fallen timber blocking lanes; cleared by chainsaw
  | 'GUARDRAIL_DAMAGE'              // Thermal warping or burnt timber posts; carriageway structurally intact
  | 'SIGNAGE_DAMAGE'                // Reflective sheeting scorched or melted; road structurally operational
  | 'ROAD_SURFACE_THERMAL_DISTRESS' // Surface bitumen bleeding, softening, asphalt binder sweating
  | 'PAVEMENT_DISTRESS'             // Aggregate raveling, surface alligator cracking under emergency vehicle loads
  | 'DRAINAGE_DAMAGE'               // Silted lined drains, burnt plastic culverts, shoulder gullying
  | 'CULVERT_DAMAGE'                // Corrugated metal / HDPE culvert collapse under fire heat
  | 'EROSION'                       // Post-fire slope sheetwash washing sediment onto pavement
  | 'STRUCTURAL_DAMAGE';            // Subgrade collapse, embankment failure, deep pavement cratering

export interface WildfireThermalObservation {
  surface_temperature_c?: number;
  exposure_duration_minutes?: number;
  radiant_heat_flux_kw_m2?: number;
  distance_from_flame_front_m: number;
  burn_severity: 'UNBURNED' | 'LOW' | 'MODERATE' | 'HIGH' | 'EXTREME';
}

export interface WildfirePhysicalDistressSigns {
  observed_bleeding?: boolean;         // Bitumen rising to surface
  observed_softening?: boolean;        // High tyre indentation under load
  observed_raveling?: boolean;         // Coarse aggregate dislodging
  observed_surface_cracking?: boolean; // Thermal contraction / brittle cracks
  observed_binder_damage?: boolean;    // Oxidation, charring, or loss of adhesion
  observed_debris_depth_m?: number;    // Fallen ash / branches
  observed_structural_collapse?: boolean; // Pavement collapse / culvert failure
}

export interface WildfireTaxonomyEvaluation {
  primary_category: WildfireDamageCategory;
  is_structural_damage: boolean;
  is_operational_closure_only: boolean;
  assigned_damage_state: FusedDamageState;
  justification: string;
}

export interface WildfireIntensityVariableAudit {
  variable_name: string;
  unit: string;
  source_classification: LikelihoodOriginClassification;
  threshold_ranges: Record<FusedDamageState, string>;
  is_empirically_grounded: boolean;
  calibration_notes: string;
}

export class RoadDamageWildfireTaxonomy {
  /**
   * Evaluates observation based on verified physical evidence.
   * Enforces: No physical pavement distress observation -> NOT structurally damaged.
   */
  public static evaluateWildfireObservation(
    thermal: WildfireThermalObservation,
    physical: WildfirePhysicalDistressSigns
  ): WildfireTaxonomyEvaluation {
    // 1. Check for verified structural collapse
    if (physical.observed_structural_collapse) {
      return {
        primary_category: 'STRUCTURAL_DAMAGE',
        is_structural_damage: true,
        is_operational_closure_only: false,
        assigned_damage_state: 'CRITICAL',
        justification: 'Verified embankment failure or culvert structural collapse caused by sustained fire heat.'
      };
    }

    // 2. Check for severe binder damage and structural pavement distress
    if (physical.observed_binder_damage && (physical.observed_surface_cracking || physical.observed_raveling)) {
      return {
        primary_category: 'PAVEMENT_DISTRESS',
        is_structural_damage: true,
        is_operational_closure_only: false,
        assigned_damage_state: 'SEVERE',
        justification: 'Severe asphalt binder oxidation and aggregate stripping under intense radiant flux (>35 kW/m²).'
      };
    }

    // 3. Check for surface thermal distress (bleeding / softening)
    if (physical.observed_bleeding || physical.observed_softening) {
      return {
        primary_category: 'ROAD_SURFACE_THERMAL_DISTRESS',
        is_structural_damage: false,
        is_operational_closure_only: false,
        assigned_damage_state: 'MODERATE',
        justification: 'Surface bitumen softening and plastic deformation without deep pavement structural breach.'
      };
    }

    // 4. Check for physical obstruction / debris / tree fall
    if (physical.observed_debris_depth_m && physical.observed_debris_depth_m > 0.3) {
      return {
        primary_category: 'TREE_FALL',
        is_structural_damage: false,
        is_operational_closure_only: true,
        assigned_damage_state: 'MODERATE',
        justification: 'Carriageway blocked by fallen timber and burning branches; underlying asphalt structure intact.'
      };
    }

    if (physical.observed_debris_depth_m && physical.observed_debris_depth_m > 0.05) {
      return {
        primary_category: 'VEGETATION_DEBRIS',
        is_structural_damage: false,
        is_operational_closure_only: true,
        assigned_damage_state: 'MINOR',
        justification: 'Vegetation ash and brush debris on road shoulder; pavement structural condition unaffected.'
      };
    }

    // 5. Fire proximity without physical pavement distress -> Smoke obstruction or unburned
    if (thermal.distance_from_flame_front_m < 50 || thermal.burn_severity === 'HIGH' || thermal.burn_severity === 'EXTREME') {
      return {
        primary_category: 'SMOKE_OBSTRUCTION',
        is_structural_damage: false,
        is_operational_closure_only: true,
        assigned_damage_state: 'MINOR',
        justification: 'Severe smoke reducing visibility causing precautionary road closure; zero physical pavement damage.'
      };
    }

    return {
      primary_category: 'SMOKE_OBSTRUCTION',
      is_structural_damage: false,
      is_operational_closure_only: false,
      assigned_damage_state: 'NONE',
      justification: 'Carriageway clear of fire front; no smoke impediment and zero thermal distress.'
    };
  }

  /**
   * Complete audit of current wildfire intensity variables and their mapping origin.
   */
  public static auditWildfireIntensityVariables(): WildfireIntensityVariableAudit[] {
    return [
      {
        variable_name: 'radiant_heat_flux',
        unit: 'kW/m²',
        source_classification: 'LITERATURE_DERIVED',
        threshold_ranges: {
          NONE: '< 5 kW/m²',
          MINOR: '5 – 15 kW/m²',
          MODERATE: '15 – 35 kW/m²',
          SEVERE: '35 – 55 kW/m²',
          CRITICAL: '> 55 kW/m² with active flame impingement'
        },
        is_empirically_grounded: false,
        calibration_notes: 'Thresholds derived from NIST pavement thermal radiation experiments, not yet calibrated to Indian NHAI/PWD field survey records.'
      },
      {
        variable_name: 'flame_front_temperature',
        unit: '°C',
        source_classification: 'LITERATURE_DERIVED',
        threshold_ranges: {
          NONE: '< 150 °C',
          MINOR: '150 – 350 °C',
          MODERATE: '350 – 600 °C',
          SEVERE: '600 – 900 °C',
          CRITICAL: '> 900 °C crown fire front'
        },
        is_empirically_grounded: false,
        calibration_notes: 'Wildfire front temperatures based on Albini & Rothermel flame models; asphalt surface temperature differs sharply from ambient flame temperature.'
      },
      {
        variable_name: 'thermal_exposure_duration',
        unit: 'minutes',
        source_classification: 'ENGINEERING_ASSUMPTION',
        threshold_ranges: {
          NONE: '< 2 min (fast grass fire)',
          MINOR: '2 – 10 min',
          MODERATE: '10 – 30 min (underbrush)',
          SEVERE: '30 – 90 min (heavy logs burning on pavement)',
          CRITICAL: '> 90 min sustained burning directly on road'
        },
        is_empirically_grounded: false,
        calibration_notes: 'IRC-SP-20 and Caltrans post-fire emergency guidelines specify that sustained timber combustion is necessary for bitumen binder stripping.'
      },
      {
        variable_name: 'burn_proximity_distance',
        unit: 'meters',
        source_classification: 'SCENARIO_ONLY',
        threshold_ranges: {
          NONE: '> 250 m',
          MINOR: '100 – 250 m',
          MODERATE: '25 – 100 m',
          SEVERE: '5 – 25 m',
          CRITICAL: '< 5 m or crossing road'
        },
        is_empirically_grounded: false,
        calibration_notes: 'Proximity alone is a proxy for operational hazard and smoke closure, NEVER direct proof of asphalt structural failure.'
      },
      {
        variable_name: 'fire_arrival_time',
        unit: 'hours',
        source_classification: 'SCENARIO_ONLY',
        threshold_ranges: {
          NONE: '> 24 h',
          MINOR: '12 – 24 h',
          MODERATE: '4 – 12 h',
          SEVERE: '1 – 4 h',
          CRITICAL: '< 1 h (imminent overrun)'
        },
        is_empirically_grounded: false,
        calibration_notes: 'Used solely in evacuation routing simulations; zero correlation with pavement physical degradation.'
      }
    ];
  }
}
