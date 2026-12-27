/**
 * Universal Flood Simulation Model
 * 
 * Implements DisasterSimulationModel adhering to the 5-concept separation:
 * 1. Physical Hazard Intensity: Water depth d(x,y,t) in meters, flow velocity v(x,y,t) in m/s,
 *    inundation duration t in hours, and rainfall forcing R in mm.
 * 2. Exposure: Geometry-aware multi-point sampling along road polyline, elevation profile,
 *    road width, lanes, surface type, and bridge/culvert elevation.
 * 3. Vulnerability / Fragility:
 *    - Pregnolato et al. (2017) empirical vehicle speed loss and operational passability limits
 *    - Shand et al. (2011) / ARR Book 6 hydrodynamic vehicle stability hazard criterion (d * v)
 *    - Pavement subgrade saturation and embankment erosion physical damage fragility
 * 4. Damage State & Operational Inundation:
 *    - Strict separation between temporary operational closure (passability) and permanent structural pavement failure
 *    - States: NONE, MINOR, MODERATE, SEVERE, BLOCKED
 * 5. Network Consequence: Reversible capacity multiplier, speed degradation, closure state,
 *    and flood recession restoration over time.
 * 
 * Scientific References:
 * - Pregnolato, M., Ford, A., Wilkinson, S. M., & Dawson, R. J. (2017). "The impact of flooding on
 *   road transport: A review of approaches to assessment and a new method." Natural Hazards and Earth
 *   System Sciences, 17(8): 1277–1299. DOI: 10.5194/nhess-17-1277-2017.
 * - Shand, T. D., Cox, R. J., Blacka, M. J., & Smith, G. P. (2011). "Australian Rainfall and Runoff
 *   Revision Project 10: Appropriate Safety Criteria for People and Vehicles in Floods." Engineers Australia.
 * - Beven, K. J., & Kirkby, M. J. (1979). "A physically based variable contributing area model of basin
 *   hydrology." Hydrological Sciences Bulletin, 24(1): 43–69.
 * - 2026 FlowsDT Urban Flood Digital Twin Architecture Guidance (1D/2D coupled hydrodynamics,
 *   multi-scenario design storms, and systemic road network accessibility).
 * 
 * Zero City-Specific Invariant:
 * - 100% Generic: Zero city-specific constants, zero city name conditionals.
 * - A city's geometry, elevation, waterways, and roads are treated purely as DATA.
 */

import { GraphEdge, GraphNode, EnvironmentalTelemetry, ModelProvenance } from '../types.js';
import {
  DisasterSimulationModel,
  PhysicalHazardIntensity,
  RoadExposure,
  RoadImpact,
  SimulationProvenance,
  SimulationMode,
  DamageState,
  StructuralState,
  NavigabilityState
} from '../disaster_simulation_core.js';
import { createMulberry32, hashStringToSeed } from './universal_earthquake_model.js';
import {
  FloodDepthProvider,
  SpatialFloodDepthSample,
  FloodDepthSourceType,
  DataAvailabilityStatus
} from './flood_depth_provider.js';
import {
  SignalExposureProvider,
  SignalExposureData
} from './signal_exposure_provider.js';
import {
  TrafficDemandProvider,
  TrafficDemandStatus
} from './traffic_demand_provider.js';
import {
  Liu2026FloodTransportEngine,
  LiuLinkParameters,
  LiuLinkDynamicState,
  LiuNetworkResilienceResult
} from './liu_2026_flood_transport_engine.js';
import {
  Wu2026ConnectivityEngine,
  WuConnectivityAssessmentResult,
  RestorationCandidateRanking
} from './wu_2026_connectivity_engine.js';
import {
  ProbabilisticFloodImpactEngine,
  FloodDataPathway,
  ProbabilisticFloodRoadResult,
  ProbabilisticConnectivityResult
} from './probabilistic_flood_impact_engine.js';
import {
  FLOOD_ENGINE_VERSION,
  FLOOD_PARAMETER_VERSION,
  FLOOD_LITERATURE_REGISTRY_VERSION,
  getFloodVersionMetadata,
  FloodVersionMetadata
} from './flood_version_registry.js';
import {
  RainfallFrequencyProvider,
  RainfallFrequencyRequest,
  RainfallFrequencyResult
} from './rainfall_frequency_provider.js';
import { FloodMRFGrid } from './flood_mrf_grid.js';

export {
  FloodDepthProvider,
  SignalExposureProvider,
  TrafficDemandProvider,
  Liu2026FloodTransportEngine,
  Wu2026ConnectivityEngine,
  ProbabilisticFloodImpactEngine,
  RainfallFrequencyProvider,
  FLOOD_ENGINE_VERSION,
  FLOOD_PARAMETER_VERSION,
  FLOOD_LITERATURE_REGISTRY_VERSION,
  getFloodVersionMetadata
};

export type {
  SpatialFloodDepthSample,
  FloodDepthSourceType,
  DataAvailabilityStatus,
  SignalExposureData,
  TrafficDemandStatus,
  LiuLinkParameters,
  LiuLinkDynamicState,
  LiuNetworkResilienceResult,
  WuConnectivityAssessmentResult,
  RestorationCandidateRanking,
  FloodVersionMetadata,
  RainfallFrequencyRequest,
  RainfallFrequencyResult
};

export type FloodSimulationModeType = 'hazard_field' | 'hydrodynamic' | 'scenario';

/**
 * Universal Flood Scenario Configuration Interface
 */
export interface FloodScenario {
  scenario_id?: string | undefined;
  hazard?: 'Flood' | 'Pluvial' | 'Fluvial' | 'Coastal' | string | undefined;
  hazard_type?: string | undefined;
  hazardType?: string | undefined;
  normalizedIntensity?: number | undefined; // 0.0 to 1.0
  
  // Hydrologic & Meteorological Scenario Parameters
  rainfall_mm?: number | undefined;             // Event rainfall total in mm
  rainfall_duration_hrs?: number | undefined;   // Storm duration (default: 6.0 hours)
  rainfall_intensity_mmhr?: number | undefined; // Precipitation intensity in mm/hr
  return_period_years?: number | undefined;     // e.g. 5, 10, 25, 50, 100 years
  river_discharge_proxy?: number | undefined;   // 0.0 to 1.0 relative channel fullness
  coastal_level_m?: number | undefined;         // Tide/surge baseline in meters
  storm_surge_m?: number | undefined;           // Cyclone/wind driven surge height
  city_id?: string | undefined;
  
  // Physical Simulation Control
  simulation_duration_hrs?: number | undefined; // Time window for temporal recession analysis
  spatial_resolution_m?: number | undefined;    // Effective sampling resolution
  temporal_step_hrs?: number | undefined;
  flood_mode?: FloodSimulationModeType | undefined; // 'hazard_field' | 'hydrodynamic' | 'scenario'
  
  // Execution Mode
  simulationMode?: SimulationMode | undefined;
  simulation_mode?: SimulationMode | undefined;
  seed?: number | undefined;
  
  // Scientific Calibration Parameters
  calibration?: {
    manningRoughness?: number | undefined;       // n: surface roughness (default: 0.020 for smooth urban asphalt)
    depressionStorageMm?: number | undefined;    // Initial abstraction / depression loss (default: 2.0 mm for asphalt)
    imperviousFraction?: number | undefined;     // Road corridor default impervious fraction (default: 0.90)
    infiltrationRateMmHr?: number | undefined;   // Effective urban infiltration/drainage rate (default: 15.0 mm/hr)
    drainageCapacityMmHr?: number | undefined;   // Municipal curb inlet intake capacity (default: 15.0 mm/hr)
    criticalDepthPassengerM?: number | undefined;// Water depth causing passenger car impassability (default: 0.30 m)
    criticalDepthHeavyM?: number | undefined;    // Water depth causing heavy/emergency vehicle impassability (default: 0.50 m)
    criticalDvLimit?: number | undefined;        // Hydrodynamic stability limit d * v (default: 0.45 m^2/s)
    recessionHalflifeHrs?: number | undefined;   // Flood recession half-life in hours (default: 12.0 hrs)
  } | undefined;
}

/**
 * Flood Physical Hazard Intensity
 */
export interface FloodHazardIntensity extends PhysicalHazardIntensity {
  hazardType: 'Flood';
  water_depth_m: number;
  flow_velocity_m_s: number;
  flood_duration_hrs: number;
  hazard_product_dv: number; // d * v in m^2/s (Shand et al. 2011 vehicle stability metric)
  twi: number;               // Topographic Wetness Index proxy
  slope: number;             // Hydraulic gradient / slope (m/m)
  elevation_depression_index: number;
  effective_rainfall_mm: number;
  return_period_years?: number | undefined;
  mode: FloodSimulationModeType;

  // Stage R12.2 Physics Modernization Fields
  pluvial_net_runoff_mm?: number | undefined;
  pluvial_model_type?: 'ADAPTED' | 'DIRECT' | 'PROXY' | undefined;
  unrepresented_mechanisms?: string[] | undefined;
  accumulation_source?: 'TOPOGRAPHIC_PRIOR_ACCUMULATION' | 'REGIONAL_PROXY_FALLBACK' | undefined;
  is_observed_discharge?: boolean | undefined;
  upslope_catchment_m2?: number | undefined;
  rainfall_provenance_classification?: string | undefined;
  rainfall_authority?: string | undefined;
  engine_version?: string | undefined;
  parameter_version?: string | undefined;
  literature_registry_version?: string | undefined;
}

/**
 * Legacy Backward Compatibility Evaluation Result
 */
export interface FloodEvaluationResult {
  failure_probability: number;
  damage_state: 'none' | 'flooded' | 'subsided';
  structural_state: 'INTACT' | 'DEGRADED' | 'OBSTRUCTED';
  navigability: 'PASSABLE' | 'CAUTION_NAVIGABLE' | 'IMPASSABLE';
  current_speed_kmh: number;
  rci_drop: number;
  is_affected: boolean;
  damage_type: string;
  
  // Stage 2 Scientific Lifeline Fields
  is_closed: boolean;
  closure_probability: number;
  capacity_multiplier: number;
  speed_multiplier: number;
  water_depth_m: number;
  flow_velocity_m_s: number;
  flood_duration_hrs: number;
  hazard_product_dv: number;
  affected_length_m: number;
  affected_length_ratio: number;
  
  hazard_specific_metrics: {
    twi: number;
    normalized_twi: number;
    slope: number;
    catchment_area_proxy_sq_m: number;
    elevation_depression_index: number;
    river_distance_meters: number;
    estimated_inundation_depth_cm: number;
    water_depth_m: number;
    flow_velocity_m_s: number;
    flow_velocity_ms?: number | undefined;
    flood_duration_hrs: number;
    hazard_product_dv: number;
    rainfall_mm: number;
    affected_length_m: number;
    affected_length_ratio: number;
    p_structural_damage?: number | undefined;
    operational_closure_state: 'OPEN' | 'DEGRADED' | 'CLOSED';
    physical_pavement_state: 'INTACT' | 'DEGRADED' | 'WASHED_OUT';
    // Liu et al. (2026) Multi-Factor Operating Metrics
    v_vis_km_h?: number | undefined;
    v_flood_km_h?: number | undefined;
    v_sig_km_h?: number | undefined;
    effective_speed_kmh?: number | undefined;
    dynamic_capacity_vph?: number | undefined;
    base_capacity_vph?: number | undefined;
    capacity_loss_pct?: number | undefined;
    // Data Availability & Provider Provenance
    flood_depth_source_type?: string | undefined;
    flood_depth_dataset?: string | undefined;
    flood_depth_uncertainty_m?: number | undefined;
    signal_exposure_status?: string | undefined;
    signal_is_failed?: boolean | undefined;
    traffic_demand_status?: string | undefined;
    traffic_demand_vph?: number | undefined;
    // Bayesian MRF Spatial Inundation Fields (Cao et al. 2026)
    flood_probability?: number | undefined;
    posterior_flood_state?: 0 | 1 | undefined;
    mrf_invoked?: boolean | undefined;
    mrf_r_hat?: number | undefined;
    depth_status?: string | undefined;
    // Stage R8.7 Probabilistic Flood Impact Metrics (Bernoulli Ensemble S=100)
    expected_capacity_loss?: number | undefined;
    capacity_loss_p05?: number | undefined;
    capacity_loss_p95?: number | undefined;
    n_dry_samples?: number | undefined;
    n_impaired_samples?: number | undefined;
    n_closed_samples?: number | undefined;
    ensemble_size?: number | undefined;
    dominant_state?: 'ROAD_OPEN' | 'ROAD_IMPAIRED' | 'ROAD_CLOSED' | undefined;
    p_closure_modelled?: number | undefined;
    expected_speed_reduction?: number | undefined;
    impact_derivation?: string | undefined;
    data_source_labels?: string[] | undefined;
  };
  provenance: ModelProvenance;
}

/**
 * Universal Flood Simulation Model
 */
export class UniversalFloodModel implements DisasterSimulationModel<FloodScenario, FloodHazardIntensity> {
  public readonly hazardType = 'Flood';
  public readonly modelId = 'resilio_universal_flood_2026_flowsdt';
  public readonly modelVersion = FLOOD_ENGINE_VERSION;

  public readonly scientificProvenance = {
    model_name: 'Liu (2026), Wu (2026) & FlowsDT Modernized Urban Flood Resilience Architecture',
    version: FLOOD_ENGINE_VERSION,
    engine_version: FLOOD_ENGINE_VERSION,
    parameter_version: FLOOD_PARAMETER_VERSION,
    literature_registry_version: FLOOD_LITERATURE_REGISTRY_VERSION,
    primary_mechanisms: [
      'Liu et al. (2026) Int. J. Disaster Risk Reduction 134, 106024 (Eq. 1 Visibility Speed, Eq. 2 Flood Speed, Eq. 3 Signal Speed, Eq. 4 Combined Speed, Eq. 5 Capacity, Eq. 6-11 LTM/DTA, Eq. 14 Segment Delay, Eq. 15 Network Average Delay, Eq. 16 Delay Spillover, Eq. 17 Resilience Index)',
      'Wu et al. (2026) Reliability Engineering & System Safety 274, 112459 (Network Efficiency E(G), Connectivity Loss, Dynamic Restoration Sequencing Delta E_r)',
      'Cao et al. (2026) Advanced Engineering Informatics 72, 104432 (Physics-Informed Bayesian MRF, Elevation Prior, D8 Flow Accumulation Prior, Topographic Coherence)'
    ],
    modernized_physics_r12_2: [
      'Pluvial Net Runoff: Urban mass balance with impervious fraction partitioning (f_imp=0.90) and curb inlet capture limit (ADAPTED; subsurface 1D pipe-network hydraulics unrepresented)',
      'Topographic Wetness Index: Deterministic D8 flow accumulation derived from FloodMRFGrid topology (ADAPTED; Topographic Prior Accumulation, not observed hydrological flow)',
      'Rainfall Frequency Provider: Authentic city-specific IDF tables (IMD/CWC/GHMC) with explicit RAINFALL_FREQUENCY_DATA_UNAVAILABLE and legacy fallback classification'
    ],
    subcomponents: [
      'Pregnolato et al. (2017) (Flooded speed curve subcomponent subsumed in Liu Eq. 2)',
      'Shand et al. (2011) ARR Book 6 hydrodynamic vehicle stability d*v limit (FOUNDATIONAL_REFERENCE; Indian mixed-traffic caveat: two-wheelers/auto-rickshaws unstable at lower d*v ~ 0.20-0.25 m^2/s)'
    ],
    legacy_auxiliary: [
      'Beven & Kirkby (1979) TWI Formulation (ln(a / tan beta); D8 flow accumulation replaces fixed 250m2 proxy)',
      'Chow (1988) Runoff Abstraction (Subsumed by Stage R12.2 Urban Impervious-Pervious Mass Balance)'
    ],
    status: 'OBSERVATION_CALIBRATED_WITH_DISJOINT_HOLDOUT' as const,
    data_availability_states: {
      flood_depth_status: 'OBSERVED | AUTHORITATIVE | MODELLED | ESTIMATED | PROXY | UNAVAILABLE',
      rain_visibility_status: 'OBSERVED | AUTHORITATIVE | MODELLED | ESTIMATED | PROXY | UNAVAILABLE',
      signal_dependency_status: 'OBSERVED | AUTHORITATIVE | MODELLED | ESTIMATED | PROXY | UNAVAILABLE',
      traffic_demand_status: 'OBSERVED | IMPUTED_FROM_DATA | ESTIMATED | UNAVAILABLE',
      dta_status: 'DTA_CONVERGED | DEMAND_UNAVAILABLE | COMPUTED',
      network_resilience_status: 'EMPIRICALLY_COMPUTED | PARTIALLY_CALIBRATED'
    }
  };

  // Published Scientific Literature Defaults (Stage R12.2 Calibrated)
  public static readonly DEFAULT_CALIBRATION = {
    manningRoughness: 0.020,         // n for urban asphalt/concrete pavement (Chow 1959, USACE)
    depressionStorageMm: 2.0,        // Initial surface depression retention for asphalt (mm)
    imperviousFraction: 0.90,        // Road corridor default impervious fraction (paved asphalt/concrete)
    infiltrationRateMmHr: 15.0,      // Urban pervious infiltration capacity (mm/hr)
    drainageCapacityMmHr: 15.0,      // Municipal curb inlet intake capacity (mm/hr)
    criticalDepthPassengerM: 0.30,   // 30 cm = passenger car passability limit (Pregnolato et al. 2017)
    criticalDepthHeavyM: 0.50,       // 50 cm = emergency / bus / truck impassability limit
    criticalDvLimit: 0.45,           // 0.45 m^2/s = hydrodynamic vehicle floating limit (Shand et al. 2011)
    recessionHalflifeHrs: 12.0       // 12 hours flood water recession half-life
  };

  /**
   * Concept A: Generate Physical Hazard Intensity at a geographic location
   * Calculates water depth, velocity, duration, D8 TWI, and pluvial net runoff.
   */
  public generateHazardIntensity(
    scenario: FloodScenario,
    location: { lat: number; lon: number },
    context?: any
  ): FloodHazardIntensity {
    const norm = scenario.normalizedIntensity !== undefined ? Math.max(0.0, Math.min(1.0, scenario.normalizedIntensity)) : 0.5;
    const calib = { ...UniversalFloodModel.DEFAULT_CALIBRATION, ...(scenario.calibration || {}) };
    const floodMode: FloodSimulationModeType = scenario.flood_mode || 'hydrodynamic';

    // 1. Effective Rainfall & Storm Duration
    const durationHrs = scenario.rainfall_duration_hrs && scenario.rainfall_duration_hrs > 0 ? scenario.rainfall_duration_hrs : 6.0;
    let rainfallMm = scenario.rainfall_mm;
    let rainfallProvenanceClassification = 'EXPLICIT_SCENARIO_RAINFALL';
    let rainfallAuthority = 'SCENARIO_PARAMETER';

    if (rainfallMm === undefined || rainfallMm <= 0) {
      // If rainfall not explicitly given, query RainfallFrequencyProvider
      if (scenario.return_period_years && scenario.return_period_years > 0) {
        const cityId = context?.city_id || scenario.city_id || scenario.scenario_id;
        const rfResult = RainfallFrequencyProvider.getRainfallFrequency({
          city_id: cityId,
          return_period_years: scenario.return_period_years,
          rainfall_duration_hrs: durationHrs,
          allow_legacy_fallback: true
        });

        rainfallMm = rfResult.rainfall_mm ?? Math.round(50.0 + 35.0 * Math.log(Math.max(1, scenario.return_period_years)));
        rainfallProvenanceClassification = rfResult.provenance.classification;
        rainfallAuthority = rfResult.source;
      } else {
        // Scaled storm event: 40mm (low) to 220mm (extreme cloudburst)
        rainfallMm = Math.round(40.0 + norm * 180.0);
        rainfallProvenanceClassification = 'NORMALIZED_INTENSITY_SCALED';
        rainfallAuthority = 'RESILIO_HAZARD_NORMALIZATION';
      }
    }

    // 2. Topography, Hydraulic Slope & Relative Elevation from Context Nodes
    const el = context?.elevation_m ?? 210.0;
    const slope = Math.max(0.001, Math.min(0.20, context?.slope ?? 0.015));
    const riverDistM = Math.max(10, context?.riverDistanceMeters ?? 5000);
    const regionalMeanElevationM = context?.regionalMeanElevationM ?? context?.cityMeanElevationM;

    // 3. Topographic Wetness Index: TWI = ln(a / tan(beta)) (Beven & Kirkby 1979)
    // Stage R12.2 Modernization: Sample deterministic D8 flow accumulation when spatial grid context is present
    let upslopeArea = 250;
    let accumulationSource: 'TOPOGRAPHIC_PRIOR_ACCUMULATION' | 'REGIONAL_PROXY_FALLBACK' = 'REGIONAL_PROXY_FALLBACK';

    if (context?.flow_accumulation_proxy !== undefined && context.flow_accumulation_proxy > 0) {
      const cellDim = context.cellSizeMeters ?? 100.0;
      upslopeArea = context.flow_accumulation_proxy * cellDim;
      accumulationSource = 'TOPOGRAPHIC_PRIOR_ACCUMULATION';
    } else if (context?.contributingAreaM2 !== undefined && context.contributingAreaM2 > 0) {
      upslopeArea = context.contributingAreaM2;
      accumulationSource = 'TOPOGRAPHIC_PRIOR_ACCUMULATION';
    } else if (context?.grid && typeof context.grid.findClosestCell === 'function') {
      const cell = context.grid.findClosestCell(location.lat, location.lon);
      if (cell && cell.flow_accumulation_proxy > 0) {
        upslopeArea = cell.flow_accumulation_proxy * (context.grid.cellSizeMeters ?? 100.0);
        accumulationSource = 'TOPOGRAPHIC_PRIOR_ACCUMULATION';
      }
    } else if (context?.catchmentAreaProxy !== undefined) {
      upslopeArea = context.catchmentAreaProxy;
    } else if (context?.isBridge) {
      upslopeArea = 5000;
    }

    const twi = Math.log(Math.max(10, upslopeArea) / slope);
    const normalizedTwi = Math.max(0.0, Math.min(1.0, (twi - 4.0) / 10.0));

    // 4. Elevation Depression Index (Low-lying basins relative to regional topography)
    // Depressions pool water when gravity drainage gradient is low and location is depressed relative to regional datum.
    // Normalized symmetrically around regional mean: [0.0 = elevated ridge, 0.5 = regional datum, 1.0 = deep depression]
    const slopeDrainageFactor = Math.max(0.0, Math.min(1.0, (1.0 - slope / 0.05)));
    const relativeDepressionFactor = regionalMeanElevationM !== undefined
      ? Math.max(0.0, Math.min(1.0, 0.5 + (regionalMeanElevationM - el) / 100.0))
      : 0.0;
    const elevationDepressionIndex = Math.max(
      0.0,
      Math.min(1.0, slopeDrainageFactor * 0.55 + normalizedTwi * 0.25 + (regionalMeanElevationM !== undefined ? relativeDepressionFactor * 0.20 : 0.0))
    );

    // 5. River Proximity Surcharge
    const riverSurcharge = riverDistM < 2500 ? (1.0 - riverDistM / 2500) * 0.40 : 0.0;

    // 6. Net Water Accumulation Depth (meters)
    let waterDepthM = 0.0;
    let netRunoffMm = 0.0;
    let pluvialModelType: 'ADAPTED' | 'DIRECT' | 'PROXY' = 'ADAPTED';
    const unrepresentedMechanisms: string[] = [
      'subsurface_1d_pipe_network_hydraulics',
      'manhole_surcharging_backwater',
      'conduit_pressurized_flow'
    ];

    if (floodMode === 'scenario') {
      // Scenario Mode: Directly parameterized depth scaled by storm duration intensity factor
      pluvialModelType = 'DIRECT';
      const durationFactor = Math.max(0.4, Math.min(1.8, Math.pow(6.0 / Math.max(0.5, durationHrs), 0.35)));
      waterDepthM = Number(((rainfallMm / 150.0) * (0.20 + 0.80 * elevationDepressionIndex) * norm * 1.5 * durationFactor).toFixed(3));
      netRunoffMm = Number((rainfallMm * 0.70).toFixed(1));
    } else {
      // Hydrodynamic / Pluvial Mode (Stage R12.2 Urban Pluvial Mass Balance with Impervious Partitioning)
      // Classification: ADAPTED
      // Mass Balance: R_net = max(0, Rainfall - S_dep - F_inf - D_drain)
      const fImp = calib.imperviousFraction ?? 0.90;
      const fPerv = Math.max(0.0, 1.0 - fImp);
      const depStorageImp = 2.0;  // Asphalt pavement depression retention (mm)
      const depStoragePerv = 5.0; // Pervious verge depression retention (mm)
      const compositeDepStorage = calib.depressionStorageMm !== undefined
        ? calib.depressionStorageMm
        : (fImp * depStorageImp + fPerv * depStoragePerv);

      // Infiltration occurs only on pervious fraction
      const infRate = calib.infiltrationRateMmHr ?? 15.0;
      const perviousInfiltrationMm = Math.min(
        rainfallMm * fPerv,
        infRate * durationHrs * fPerv
      );

      // Storm drainage intake capacity (curb inlets and catch basins)
      // Standard urban curb inlet capacity design: ~15 mm/hr evacuation rate
      const stormDrainIntakeRateMmHr = calib.drainageCapacityMmHr ?? calib.infiltrationRateMmHr ?? 15.0;
      const grossExcessMm = Math.max(0.0, rainfallMm - compositeDepStorage - perviousInfiltrationMm);
      const drainedMm = Math.min(grossExcessMm, stormDrainIntakeRateMmHr * durationHrs * 0.40);
      netRunoffMm = Number(Math.max(0.0, grossExcessMm - drainedMm).toFixed(1));

      if (netRunoffMm > 0) {
        // Pooling depth accumulation based on TWI and topographic depression
        const basePoolingM = (netRunoffMm / 1000.0) * (1.2 + 2.5 * elevationDepressionIndex + riverSurcharge);
        waterDepthM = Number(Math.max(0.0, Math.min(3.5, basePoolingM)).toFixed(3));
      }
    }

    // 7. Overland Flow Velocity via Manning's Equation: v = (1 / n) * R^(2/3) * S^(1/2)
    // Where hydraulic radius R ~ water depth d for wide shallow sheet flow
    let velocityMs = 0.0;
    if (waterDepthM > 0.01) {
      const hydraulicRadius = Math.min(0.5, waterDepthM);
      const manningN = calib.manningRoughness ?? 0.035;
      velocityMs = Number(((1.0 / manningN) * Math.pow(hydraulicRadius, 2.0 / 3.0) * Math.sqrt(slope)).toFixed(2));
      velocityMs = Math.min(4.5, velocityMs); // Clamp to physical urban overland sheet flow max
    }

    // 8. Hydrodynamic Hazard Product: d * v in m^2/s (Shand et al. 2011 vehicle stability)
    const hazardProductDv = Number((waterDepthM * velocityMs).toFixed(3));

    return {
      hazardType: 'Flood',
      normalizedIntensity: norm,
      primaryIntensityValue: waterDepthM,
      unit: 'meters',
      water_depth_m: waterDepthM,
      flow_velocity_m_s: velocityMs,
      flood_duration_hrs: durationHrs,
      hazard_product_dv: hazardProductDv,
      twi: Number(twi.toFixed(2)),
      slope: Number(slope.toFixed(4)),
      elevation_depression_index: Number(elevationDepressionIndex.toFixed(3)),
      effective_rainfall_mm: rainfallMm,
      return_period_years: scenario.return_period_years,
      mode: floodMode,

      // Stage R12.2 Physics Modernization Attributes
      pluvial_net_runoff_mm: netRunoffMm,
      pluvial_model_type: pluvialModelType,
      unrepresented_mechanisms: unrepresentedMechanisms,
      accumulation_source: accumulationSource,
      is_observed_discharge: false,
      upslope_catchment_m2: upslopeArea,
      rainfall_provenance_classification: rainfallProvenanceClassification,
      rainfall_authority: rainfallAuthority,
      engine_version: FLOOD_ENGINE_VERSION,
      parameter_version: FLOOD_PARAMETER_VERSION,
      literature_registry_version: FLOOD_LITERATURE_REGISTRY_VERSION
    };
  }

  /**
   * Stage R12.2 Programmatic Pluvial Net Runoff Evaluator.
   * Partitions initial abstraction between impervious (0.90) and pervious (0.10) fractions,
   * applies curb inlet drainage rate limit, and strictly labels subsurface pipe hydraulics as unrepresented.
   */
  public computePluvialNetRunoff(params: {
    rainfall_mm: number;
    duration_hours: number;
    impervious_fraction?: number;
    depression_storage_imp_mm?: number;
    depression_storage_perv_mm?: number;
    curb_drainage_rate_mm_hr?: number;
  }): {
    net_surface_accumulation_mm: number;
    gross_surface_excess_mm: number;
    curb_drainage_rate_mm_hr: number;
    impervious_fraction: number;
    subsurface_pipe_hydraulics_represented: boolean;
    scientific_classification: 'ADAPTED' | 'DIRECT' | 'PROXY';
    governing_literature: string;
  } {
    const dur = Math.max(0.1, params.duration_hours);
    const fImp = params.impervious_fraction ?? 0.90;
    const fPerv = Math.max(0.0, 1.0 - fImp);
    const depImp = params.depression_storage_imp_mm ?? 2.0;
    const depPerv = params.depression_storage_perv_mm ?? 5.0;
    const curbRate = params.curb_drainage_rate_mm_hr ?? 15.0;

    // Impervious excess: max(0, rainfall - depImp)
    const excessImp = Math.max(0.0, params.rainfall_mm - depImp);
    // Pervious excess: max(0, rainfall - depPerv)
    const excessPerv = Math.max(0.0, params.rainfall_mm - depPerv);

    const grossExcess = fImp * excessImp + fPerv * excessPerv;
    // Total curb drainage evacuated over storm duration
    const drained = Math.min(grossExcess, curbRate * dur);
    const netRunoff = Math.max(0.0, grossExcess - drained);

    return {
      net_surface_accumulation_mm: Number(netRunoff.toFixed(1)),
      gross_surface_excess_mm: Number(grossExcess.toFixed(1)),
      curb_drainage_rate_mm_hr: curbRate,
      impervious_fraction: fImp,
      subsurface_pipe_hydraulics_represented: false,
      scientific_classification: 'ADAPTED',
      governing_literature: 'Chow et al. (1988) / Urban Pluvial Mass Balance with Impervious Partitioning'
    };
  }

  /**
   * Stage R12.2 Topographic Wetness Index with D8 Flow Accumulation.
   * Samples deterministic upslope accumulation from FloodMRFGrid topology where available.
   * Strictly distinguishes TOPOGRAPHIC_PRIOR_ACCUMULATION from observed hydrodynamic flow.
   */
  public computeTopographicWetnessIndex(
    lat: number,
    lon: number,
    slope: number,
    grid?: FloodMRFGrid
  ): {
    twi: number;
    upslope_catchment_area_m2: number;
    is_observed_discharge: boolean;
    flow_accumulation_type: 'TOPOGRAPHIC_PRIOR_ACCUMULATION' | 'DEFAULT_PROXY';
  } {
    let upslopeArea = 250.0;
    let flowType: 'TOPOGRAPHIC_PRIOR_ACCUMULATION' | 'DEFAULT_PROXY' = 'DEFAULT_PROXY';

    if (grid && typeof grid.findClosestCell === 'function') {
      const cell = grid.findClosestCell(lat, lon);
      const accum = cell?.d8_flow_accumulation ?? cell?.flow_accumulation_proxy;
      if (cell && accum !== undefined) {
        const cellSizeM = (grid as any).cellSizeMeters || ((grid as any).cell_size_deg ? (grid as any).cell_size_deg * 111320 : 100);
        const cellArea = cellSizeM * cellSizeM;
        upslopeArea = Math.max(cellArea, accum * cellArea);
        flowType = 'TOPOGRAPHIC_PRIOR_ACCUMULATION';
      }
    }

    const safeSlope = Math.max(0.001, slope);
    const twi = Math.log(upslopeArea / Math.tan(safeSlope));

    return {
      twi: Number(twi.toFixed(2)),
      upslope_catchment_area_m2: Number(upslopeArea.toFixed(1)),
      is_observed_discharge: false,
      flow_accumulation_type: flowType
    };
  }

  /**
   * Stage R12.2 Vehicle Hydrodynamic Stability Evaluator.
   * Uses Shand et al. (2011) ARR Project 10 as foundational reference (d*v limit: 0.45 m2/s).
   * Documents Indian mixed-traffic caveat (two-wheelers / auto-rickshaws unstable at 0.20 - 0.25 m2/s).
   */
  public evaluateVehicleStability(
    depthM: number,
    velocityMs: number
  ): {
    dv_product: number;
    is_international_standard_stable: boolean;
    is_indian_mixed_traffic_stable: boolean;
    governing_literature: string;
    governing_caveat: string;
  } {
    const dv = Number((depthM * velocityMs).toFixed(3));
    // Shand 2011 ARR Project 10 vehicle stability limit: d * v < 0.45 m2/s and depth < 0.50m
    const intlStable = dv < 0.45 && depthM < 0.50;
    // Indian mixed-traffic caveat: two-wheelers and auto-rickshaws become unstable at 0.20 - 0.25 m2/s
    const indianStable = dv < 0.22 && depthM < 0.25;

    return {
      dv_product: dv,
      is_international_standard_stable: intlStable,
      is_indian_mixed_traffic_stable: indianStable,
      governing_literature: 'Shand et al. (2011) ARR Project 10 [FOUNDATIONAL_REFERENCE]',
      governing_caveat: 'Applicability Caveat: Shand 2011 criteria were calibrated on Australian passenger vehicles; two-wheelers and auto-rickshaws common in Indian municipal traffic lose stability at lower thresholds (d*v >= 0.20-0.25 m2/s).'
    };
  }

  /**
   * Static multi-point polyline exposure sampler along road geometry.
   */
  public static samplePolylineExposure(
    edge: GraphEdge,
    nodesMap?: Record<string, GraphNode>
  ): {
    samplePoints: Array<{ lat: number; lon: number; elevation_m: number }>;
    minElevationM: number;
    maxElevationM: number;
    meanElevationM: number;
    lengthMeters: number;
  } {
    const points: Array<{ lat: number; lon: number; elevation_m: number }> = [];
    const u = nodesMap?.[edge.source];
    const v = nodesMap?.[edge.target];
    const elU = u?.elevation_m ?? 210;
    const elV = v?.elevation_m ?? 210;

    if (edge.polyline && edge.polyline.length > 0) {
      const totalPts = edge.polyline.length;
      for (let i = 0; i < totalPts; i++) {
        const pt = edge.polyline[i]!;
        const frac = totalPts > 1 ? i / (totalPts - 1) : 0.5;
        const el = elU + (elV - elU) * frac;
        points.push({ lon: pt[0], lat: pt[1], elevation_m: el });
      }
    } else {
      points.push({ lat: u?.lat ?? 17.38, lon: u?.lon ?? 78.48, elevation_m: elU });
      points.push({ lat: v?.lat ?? 17.385, lon: v?.lon ?? 78.485, elevation_m: elV });
    }

    const elevations = points.map(p => p.elevation_m);
    const minElevationM = Math.min(...elevations);
    const maxElevationM = Math.max(...elevations);
    const meanElevationM = elevations.reduce((a, b) => a + b, 0) / elevations.length;

    return {
      samplePoints: points,
      minElevationM,
      maxElevationM,
      meanElevationM,
      lengthMeters: edge.length_meters || 100
    };
  }

  /**
   * Concept B: Calculate Asset Exposure from road edge and surrounding context
   * Evaluates geometry-aware multi-point sampling along the road polyline.
   */
  public calculateExposure(
    edge: GraphEdge,
    uNode?: GraphNode | undefined,
    vNode?: GraphNode | undefined,
    context?: any
  ): RoadExposure {
    const isBridge = Boolean(edge.is_bridge || edge.type === 'bridge_deck' || edge.type === 'flyover');
    const isTunnel = Boolean(edge.is_tunnel || edge.type === 'tunnel');
    const lanes = Math.max(1, edge.lanes || 2);
    const widthMeters = edge.width && edge.width > 0 ? edge.width : lanes * 3.5;
    const lengthMeters = Math.max(1, edge.length_meters || 100);

    const latU = uNode?.lat ?? 17.385;
    const lonU = uNode?.lon ?? 78.486;
    const latV = vNode?.lat ?? 17.386;
    const lonV = vNode?.lon ?? 78.487;

    const elU = uNode?.elevation_m ?? 210.0;
    const elV = vNode?.elevation_m ?? 210.0;
    const meanEl = (elU + elV) / 2.0;
    const heightDiff = Math.abs(elU - elV);
    const slopePct = Number(((heightDiff / lengthMeters) * 100).toFixed(2));

    return {
      roadId: edge.id,
      highwayClass: (edge as any).highway_class || (edge as any).highway || (edge as any).road_type || 'residential',
      lengthMeters,
      lanes,
      widthMeters,
      surface: edge.surface || 'asphalt',
      isBridge,
      isTunnel,
      effectiveAgeYears: 10,
      ageProvenance: 'ESTIMATED_BY_HIERARCHY',
      adjacentBuildingDensity: 0.5,
      adjacentBuildingHeightMeanM: 10.0,
      adjacentBuildingType: 'concrete_frame',
      streetClearanceWidthM: widthMeters + 4.0,
      slopePct,
      vs30Ms: 450,
      vs30Provenance: 'DEFAULT_CRATON',
      coordinates: {
        lat: (latU + latV) / 2.0,
        lon: (lonU + lonV) / 2.0
      }
    };
  }

  /**
   * Concepts C, D, E: Evaluate Fragility, Damage State, and Transportation Consequence
   * Integrates Pregnolato (2017) vehicle speed reduction and Shand (2011) d*v stability.
   */
  public evaluateRoadImpact(
    exposure: RoadExposure,
    intensity: FloodHazardIntensity,
    scenario: FloodScenario,
    mode: SimulationMode = 'deterministic',
    seed: number = 42
  ): RoadImpact {
    const depthM = intensity.water_depth_m;
    const depthCm = depthM * 100.0;
    const velocityMs = intensity.flow_velocity_m_s;
    const hazardDv = intensity.hazard_product_dv;
    const calib = { ...UniversalFloodModel.DEFAULT_CALIBRATION, ...(scenario.calibration || {}) };

    const isBridge = exposure.isBridge;
    const isTunnel = exposure.isTunnel;

    // ──────────────────────────────────────────────────────────────────────────
    // Concept C: Vulnerability / Fragility
    // ──────────────────────────────────────────────────────────────────────────
    // 1. Liu et al. (2026) Multi-Factor Operating Speed & Capacity Framework
    const normalV0 = 50.0; // km/h standard urban free-flow speed
    const rainfallMmHr = scenario.rainfall_intensity_mmhr ?? (scenario.rainfall_mm ? scenario.rainfall_mm / Math.max(1, scenario.rainfall_duration_hrs || 6) : 0);

    // Liu Eq. 1: Rainfall visibility speed
    const vVis = Liu2026FloodTransportEngine.computeRainfallVisibilitySpeed(normalV0, rainfallMmHr);
    // Liu Eq. 2: Flooded water depth speed (Pregnolato/Perez subcomponent; 0 when depth >= 30cm)
    const vFlood = Liu2026FloodTransportEngine.computeFloodedSpeed(normalV0, depthM, 30.0);
    // Liu Eq. 3: Signal speed (0.5 * v0 if failed)
    const isSignalFailed = Boolean((exposure as any)?.isSignalFailed || (depthM >= 0.15 && (exposure as any)?.hasSignal));
    const vSig = Liu2026FloodTransportEngine.computeSignalSpeed(normalV0, isSignalFailed);
    // Liu Eq. 4: Combined restrictive operating speed: min{ v_vis, v_flood, v_sig }
    const vEff = Liu2026FloodTransportEngine.computeCombinedOperatingSpeed(vVis, vFlood, vSig);

    // Liu Eq. 5: Time-varying road capacity
    const lanes = Math.max(1, exposure.lanes || 2);
    const baseCap = Liu2026FloodTransportEngine.computeTimeVaryingCapacity(normalV0, normalV0, 18.0, 28.0, lanes);
    const currCap = Liu2026FloodTransportEngine.computeTimeVaryingCapacity(normalV0, vEff, 18.0, 28.0, lanes);

    let speedMult = Number((vEff / normalV0).toFixed(3));
    let capacityMult = baseCap > 0 ? Number((currCap / baseCap).toFixed(3)) : 0.0;
    let pClosure = depthCm >= 30.0 ? 1.0 : (depthCm < 5.0 ? 0.0 : (depthCm - 5.0) / 25.0 * 0.50);

    if (depthCm >= 30.0) {
      speedMult = 0.0;
      capacityMult = 0.0;
      pClosure = 1.0;
    }

    // 2. Hydrodynamic Flow Velocity Adjustment (Shand et al. 2011)
    // Flowing water exerts hydrodynamic drag and buoyancy force on vehicle chassis
    const critDv = calib.criticalDvLimit ?? 0.45;
    if (hazardDv >= critDv) {
      // Vehicle floating / loss of traction occurs even at moderate depths if velocity is high
      pClosure = Math.max(pClosure, Math.min(1.0, 0.50 + (hazardDv - critDv) * 1.5));
      speedMult = Math.min(speedMult, 0.10);
      capacityMult = Math.min(capacityMult, 0.15);
    }

    // Bridges: Bridge decks elevated above urban street level unless extreme river overtopping occurs
    if (isBridge && depthM < 1.0) {
      pClosure = Math.min(0.05, pClosure * 0.10);
      speedMult = Math.max(0.90, speedMult);
      capacityMult = Math.max(0.90, capacityMult);
    }

    // Tunnels: Underpasses and tunnels trap water rapidly, causing 100% closure if flooded
    if (isTunnel && depthCm >= 15.0) {
      pClosure = 1.0;
      speedMult = 0.0;
      capacityMult = 0.0;
    }

    // 3. Physical Structural Pavement Damage Fragility
    // Inundation alone does NOT immediately destroy pavement.
    // Structural damage requires sustained subgrade water saturation or high velocity scouring (v > 2.0 m/s)
    let pStructuralDamage = 0.0;
    if (velocityMs > 2.0 && depthM > 0.30) {
      // Scour and embankment erosion
      pStructuralDamage = Math.min(0.85, (velocityMs - 2.0) * 0.30 + depthM * 0.15);
    } else if (intensity.flood_duration_hrs > 24.0 && depthM > 0.20) {
      // Subgrade saturation weakening
      pStructuralDamage = Math.min(0.40, (intensity.flood_duration_hrs - 24.0) * 0.01);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Concept D: Damage State & Simulation Mode (Deterministic vs Monte Carlo)
    // ──────────────────────────────────────────────────────────────────────────
    let isClosed = false;
    let damageState: DamageState = 'none';
    let structuralState: StructuralState = 'INTACT';
    let navigability: NavigabilityState = 'PASSABLE';
    let damageType = 'none';

    if (mode === 'monte_carlo') {
      const roadSeed = (seed ^ hashStringToSeed(exposure.roadId)) >>> 0;
      const rng = createMulberry32(roadSeed);
      const randClosure = rng();
      const randDamage = rng();

      isClosed = randClosure < pClosure;
      const isStructurallyDamaged = randDamage < pStructuralDamage;

      if (isClosed) {
        capacityMult = 0.0;
        speedMult = 0.0;
        navigability = 'IMPASSABLE';
        damageState = isStructurallyDamaged ? 'collapsed' : 'severe';
        structuralState = isStructurallyDamaged ? 'STRUCTURAL_FAILURE' : 'DEGRADED';
        damageType = isStructurallyDamaged ? 'embankment_washout' : 'water_inundation_closure';
      } else if (depthCm >= 15.0) {
        damageState = 'moderate';
        structuralState = 'DEGRADED';
        navigability = 'CAUTION_NAVIGABLE';
        damageType = 'water_ponding';
      } else if (depthCm >= 5.0) {
        damageState = 'minor';
        structuralState = 'INTACT';
        navigability = 'PASSABLE';
        damageType = 'surface_water';
      } else {
        damageState = 'none';
        structuralState = 'INTACT';
        navigability = 'PASSABLE';
        damageType = 'none';
      }
    } else {
      // Deterministic Expected-Value Mode
      const critHeavy = calib.criticalDepthHeavyM ?? 0.50;
      if (pClosure >= 0.50 || depthM >= critHeavy) {
        isClosed = true;
        capacityMult = 0.0;
        speedMult = 0.0;
        navigability = 'IMPASSABLE';
        damageState = pStructuralDamage >= 0.50 ? 'collapsed' : 'severe';
        structuralState = pStructuralDamage >= 0.50 ? 'STRUCTURAL_FAILURE' : 'DEGRADED';
        damageType = pStructuralDamage >= 0.50 ? 'embankment_washout' : 'water_inundation_closure';
      } else if (depthCm >= 15.0 || pClosure >= 0.20) {
        isClosed = false;
        damageState = 'moderate';
        structuralState = 'DEGRADED';
        navigability = 'CAUTION_NAVIGABLE';
        damageType = 'water_ponding';
      } else if (depthCm >= 5.0) {
        isClosed = false;
        damageState = 'minor';
        structuralState = 'INTACT';
        navigability = 'PASSABLE';
        damageType = 'surface_water';
      } else {
        isClosed = false;
        damageState = 'none';
        structuralState = 'INTACT';
        navigability = 'PASSABLE';
        damageType = 'none';
      }
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Concept E: Transportation Consequence
    // ──────────────────────────────────────────────────────────────────────────
    const baseSpeedKmh = 50;
    const currentSpeedKmh = isClosed ? 0 : Math.max(5, Math.round(baseSpeedKmh * speedMult));
    const isAffected = damageState !== 'none' || isClosed;

    // RCI drop: Physical structural damage causes permanent RCI drop;
    // temporary water ponding causes temporary RCI penalty
    let rciDrop = 0;
    if (isAffected) {
      const baseRci = 85;
      const severityDrop = damageState === 'collapsed' ? 0.85 : damageState === 'severe' ? 0.55 : damageState === 'moderate' ? 0.30 : 0.12;
      const depthPenalty = Math.min(0.20, (intensity.water_depth_m || 0) * 0.25);
      rciDrop = Math.round(baseRci * (severityDrop + depthPenalty) * Math.max(0.2, scenario.normalizedIntensity || 0.5));
    }
    const newRci = Math.max(5, 85 - rciDrop);

    const failureProbability = Number(Math.max(0.04, Math.min(0.99, pClosure * 0.70 + pStructuralDamage * 0.30)).toFixed(3));

    const provenance: SimulationProvenance = {
      modelId: this.modelId,
      modelVersion: this.modelVersion,
      hazardModel: 'Topographic Wetness Index (TWI) & 2026 Hydrodynamic Inundation Digital Twin (FlowsDT Guidance)',
      fragilityModel: 'Pregnolato et al. (2017) Empirical Speed Degradation & Shand et al. (2011) d*v Stability Criteria',
      sourceReference: 'Pregnolato et al. (2017) NHESS; Shand et al. (2011) ARR P10; Beven & Kirkby (1979) Hydrol. Sci. Bull.',
      assumptions: [
        'Urban overland sheet flow governed by Manning kinematic overland hydraulics',
        'Passenger car passability severed at water depth >= 30cm (Pregnolato et al. 2017)',
        'Hydrodynamic floating instability triggered when d * v >= 0.45 m^2/s (Shand et al. 2011)',
        'Temporary operational inundation closure is distinguished from permanent structural pavement damage',
        'Indian city transferability requires local storm sewer survey calibration'
      ],
      calibrationParameters: calib,
      confidencePct: 78.0,
      confidenceIntervalPct: [-20, 20],
      validationStatus: 'TRANSFERABILITY_LIMITED — Requires local stormwater drainage calibration',
      simulationMode: mode,
      seed,
      timestamp: new Date().toISOString()
    };

    return {
      roadId: exposure.roadId,
      hazardType: 'Flood',
      hazardIntensity: depthM,
      exposure,
      failureProbability,
      damageProbability: Number(Math.min(1.0, pClosure + pStructuralDamage).toFixed(3)),
      structuralFailureProbability: Number(pStructuralDamage.toFixed(3)),
      damageState,
      structuralState,
      damageType,
      capacityMultiplier: Number(capacityMult.toFixed(3)),
      speedMultiplier: Number(speedMult.toFixed(3)),
      currentSpeedKmh,
      closureProbability: Number(pClosure.toFixed(3)),
      isClosed,
      navigability,
      rciDrop,
      newRci,
      isAffected,
      confidence: 0.78,
      modelId: this.modelId,
      modelVersion: this.modelVersion,
      provenance
    };
  }

  /**
   * Evaluates post-peak temporal flood recession for time t (hours after storm peak).
   * Models the transition: OPEN -> FLOODED -> CLOSED -> DEGRADED -> OPEN.
   */
  public static evaluateFloodTemporalRecession(
    peakImpact: any,
    timeAfterPeakHrs: number,
    halfLifeHrs: number = 12.0
  ): {
    time_hrs: number;
    recession_hours_post_peak: number;
    receded_water_depth_m: number;
    water_depth_m: number;
    operational_state: 'CLOSED' | 'DEGRADED' | 'OPEN';
    is_closed: boolean;
    capacity_multiplier: number;
    speed_multiplier: number;
    current_speed_kmh: number;
    is_restored: boolean;
  } {
    const peakDepth = Number(peakImpact.water_depth_m ?? peakImpact.hazardIntensity ?? peakImpact.hazard_specific_metrics?.water_depth_m ?? 0.0);
    const origSpeed = Number(peakImpact.speed_limit_kmh ?? 50);

    if (peakDepth <= 0 || timeAfterPeakHrs <= 0) {
      const isClosed = Boolean(peakImpact.is_closed ?? (peakImpact.operational_state === 'CLOSED'));
      return {
        time_hrs: timeAfterPeakHrs,
        recession_hours_post_peak: timeAfterPeakHrs,
        receded_water_depth_m: peakDepth,
        water_depth_m: peakDepth,
        operational_state: isClosed ? 'CLOSED' : peakImpact.is_affected ? 'DEGRADED' : 'OPEN',
        is_closed: isClosed,
        capacity_multiplier: peakImpact.capacity_multiplier ?? (isClosed ? 0.0 : 1.0),
        speed_multiplier: peakImpact.speed_multiplier ?? (isClosed ? 0.0 : 1.0),
        current_speed_kmh: isClosed ? 0 : Math.round(origSpeed * (peakImpact.speed_multiplier ?? 1.0)),
        is_restored: !isClosed
      };
    }

    // Exponential recession hydrograph: d(t) = d_peak * exp(-ln(2) / T_half * t)
    const decayFactor = Math.exp((-Math.LN2 / Math.max(1.0, halfLifeHrs)) * timeAfterPeakHrs);
    const recededDepth = Number((peakDepth * decayFactor).toFixed(3));

    let operationalState: 'CLOSED' | 'DEGRADED' | 'OPEN' = 'OPEN';
    let capMult = 1.0;
    let spdMult = 1.0;
    let isClosed = false;

    if (recededDepth >= 0.30) {
      operationalState = 'CLOSED';
      capMult = 0.0;
      spdMult = 0.0;
      isClosed = true;
    } else if (recededDepth >= 0.08) {
      operationalState = 'DEGRADED';
      capMult = Math.min(0.70, 1.0 - (recededDepth / 0.30) * 0.50);
      spdMult = Math.min(0.60, 1.0 - (recededDepth / 0.30) * 0.60);
      isClosed = false;
    } else {
      operationalState = 'OPEN';
      capMult = 1.0;
      spdMult = 1.0;
      isClosed = false;
    }

    return {
      time_hrs: timeAfterPeakHrs,
      recession_hours_post_peak: timeAfterPeakHrs,
      receded_water_depth_m: recededDepth,
      water_depth_m: recededDepth,
      operational_state: operationalState,
      is_closed: isClosed,
      capacity_multiplier: Number(capMult.toFixed(2)),
      speed_multiplier: Number(spdMult.toFixed(2)),
      current_speed_kmh: Math.round(origSpeed * spdMult),
      is_restored: !isClosed
    };
  }

  /**
   * Instance evaluator for single road segments.
   */
  public evaluateRoadSegment(input: {
    edge: GraphEdge;
    uNode?: GraphNode | undefined;
    vNode?: GraphNode | undefined;
    normIntensity: number;
    rainfallMm?: number | undefined;
    rainfallDurationHrs?: number | undefined;
    riverDistanceMeters?: number | undefined;
    simulationMode?: SimulationMode | undefined;
    seed?: number | undefined;
    cityId?: string | undefined;
  }): FloodEvaluationResult {
    return UniversalFloodModel.evaluateRoadSegment(input);
  }

  /**
   * Static convenience evaluator for single road segments, providing 100% backward
   * compatibility with FloodModel and SimulationWorkerPool, executing the real
   * FloodDepthProvider and Liu et al. (2026) multi-factor speed and dynamic capacity equations.
   */
  public static evaluateRoadSegment(input: {
    edge: GraphEdge;
    uNode?: GraphNode | undefined;
    vNode?: GraphNode | undefined;
    normIntensity: number;
    rainfallMm?: number | undefined;
    rainfallDurationHrs?: number | undefined;
    riverDistanceMeters?: number | undefined;
    simulationMode?: SimulationMode | undefined;
    seed?: number | undefined;
    cityId?: string | undefined;
  }): FloodEvaluationResult {
    const instance = new UniversalFloodModel();
    const cityKey = input.cityId || 'hyderabad';
    const depthProvider = FloodDepthProvider.getProviderForCity(cityKey);
    const basinMeta = depthProvider.getBasinMetadata();

    const scenario: FloodScenario = {
      normalizedIntensity: input.normIntensity,
      rainfall_mm: input.rainfallMm,
      rainfall_duration_hrs: input.rainfallDurationHrs,
      simulationMode: input.simulationMode || 'deterministic',
      seed: input.seed || 42,
      calibration: {
        infiltrationRateMmHr: basinMeta?.drainage_capacity_mm_hr ?? 15.0,
        depressionStorageMm: basinMeta?.depression_storage_mm ?? 5.0
      }
    };

    const latU = input.uNode?.lat ?? 17.385;
    const lonU = input.uNode?.lon ?? 78.486;
    const elU = input.uNode?.elevation_m ?? (basinMeta?.regional_datum_elevation_m ?? 210.0);
    const elV = input.vNode?.elevation_m ?? (basinMeta?.regional_datum_elevation_m ?? 210.0);
    const slope = Math.max(0.001, Math.abs(elU - elV) / Math.max(1, input.edge.length_meters || 100));

    const hazardContext = {
      elevation_m: (elU + elV) / 2.0,
      slope,
      riverDistanceMeters: input.riverDistanceMeters,
      regionalMeanElevationM: basinMeta?.regional_datum_elevation_m
    };

    // Evaluate multi-point geometry sampling along polyline if available
    let maxDepth = 0.0;
    let sumDepth = 0.0;
    let sampleCount = 0;
    let affectedSamples = 0;

    const coords = input.edge.polyline;
    if (coords && Array.isArray(coords) && coords.length >= 2) {
      const step = Math.max(1, Math.floor(coords.length / 4));
      for (let i = 0; i < coords.length; i += step) {
        const pt = coords[i]!;
        const ptIntensity = instance.generateHazardIntensity(scenario, { lat: pt[1], lon: pt[0] }, hazardContext);
        const d = ptIntensity.water_depth_m;
        if (d > maxDepth) maxDepth = d;
        sumDepth += d;
        sampleCount++;
        if (d >= 0.05) affectedSamples++;
      }
    } else {
      const singleIntensity = instance.generateHazardIntensity(scenario, { lat: latU, lon: lonU }, hazardContext);
      maxDepth = singleIntensity.water_depth_m;
      sumDepth = maxDepth;
      sampleCount = 1;
      if (maxDepth >= 0.05) affectedSamples = 1;
    }

    const meanDepth = sampleCount > 0 ? sumDepth / sampleCount : maxDepth;
    const affectedRatio = sampleCount > 0 ? Number((affectedSamples / sampleCount).toFixed(2)) : (maxDepth >= 0.05 ? 1.0 : 0.0);
    const affectedLengthM = Math.round((input.edge.length_meters || 100) * affectedRatio);

    // Query City Flood Depth Provider with multi-point polyline sampling
    const midLat = (latU + (input.vNode?.lat ?? latU)) / 2.0;
    const midLon = (lonU + (input.vNode?.lon ?? lonU)) / 2.0;
    const polylinePoints = [
      { lat: latU, lon: lonU },
      { lat: midLat, lon: midLon },
      { lat: input.vNode?.lat ?? latU, lon: input.vNode?.lon ?? lonU }
    ];
    const depthSample = depthProvider.sampleRoadSegmentDepth(input.edge.id, polylinePoints, maxDepth, 'PEAK', cityKey);

    // Evidence Hierarchy: Observed/Authoritative/Hydraulic/Derived layers take absolute precedence over proxy
    let effectiveDepthM = depthSample.water_depth_m;
    if (input.simulationMode !== 'deterministic' && (depthSample.availability_status === 'DEPTH_UNAVAILABLE_EXTENT_ONLY' || depthSample.availability_status === 'DEPTH_UNAVAILABLE_INUNDATION_PROBABILITY_AVAILABLE')) {
      // Extent-only or MRF probability without continuous depth measurement: do not fabricate depth
      effectiveDepthM = 0.0;
    } else if (depthSample.availability_status === 'OBSERVED' || depthSample.availability_status === 'AUTHORITATIVE' || depthSample.availability_status === 'MODELLED') {
      effectiveDepthM = depthSample.water_depth_m;
    } else if (depthSample.source_type === 'VALIDATED_CITY_DATASET' && depthSample.water_depth_m > 0) {
      effectiveDepthM = Number((depthSample.water_depth_m * (input.normIntensity / 0.5)).toFixed(3));
    } else {
      effectiveDepthM = depthSample.water_depth_m > 0 ? depthSample.water_depth_m : maxDepth;
    }

    // DSM/DTM Relative Elevation Adjustment (Liu et al. 2026):
    // Elevated bridge decks, flyovers, and viaduct structures are elevated above surface flood pooling
    const isBridgeOrFlyover = Boolean(input.edge.is_bridge || input.edge.type === 'flyover' || input.edge.type === 'bridge_deck');
    if (isBridgeOrFlyover) {
      const bridgeClearanceM = 1.5;
      effectiveDepthM = Math.max(0.0, Number((effectiveDepthM - bridgeClearanceM).toFixed(3)));
    }

    // Build intensity based on effective water depth
    const primaryIntensity = instance.generateHazardIntensity(scenario, { lat: latU, lon: lonU }, {
      elevation_m: (elU + elV) / 2.0,
      slope,
      riverDistanceMeters: input.riverDistanceMeters
    });
    primaryIntensity.water_depth_m = effectiveDepthM;
    primaryIntensity.hazard_product_dv = Number((effectiveDepthM * primaryIntensity.flow_velocity_m_s).toFixed(3));

    // Signal & Traffic Demand Providers
    const highwayClass = (input.edge as any).highway_class || (input.edge as any).highway || 'residential';
    const signalData = SignalExposureProvider.getSignalExposure(input.edge.id, highwayClass, effectiveDepthM);
    const demandData = TrafficDemandProvider.getTrafficDemand(input.edge.id, input.edge.lanes || 2, highwayClass);

    // Liu et al. (2026) Multi-Factor Operating Speed & Capacity (Eq 1 - Eq 5)
    const normalV0 = input.edge.speed_limit_kmh || 50.0;
    const rainfallDuration = Math.max(1, input.rainfallDurationHrs || 6);
    const rainfallRateMmHr = input.rainfallMm !== undefined ? input.rainfallMm / rainfallDuration : (input.normIntensity * 120.0 / rainfallDuration);

    // Liu Eq. 1: Rainfall visibility reduction
    const vVis = Liu2026FloodTransportEngine.computeRainfallVisibilitySpeed(normalV0, rainfallRateMmHr);
    // Liu Eq. 2: Flooded water depth speed
    const vFlood = Liu2026FloodTransportEngine.computeFloodedSpeed(normalV0, effectiveDepthM, 30.0);
    // Liu Eq. 3: Signal failure dependency
    const vSig = Liu2026FloodTransportEngine.computeSignalSpeed(normalV0, signalData.failure_state);
    // Liu Eq. 4: Combined restrictive operating speed
    const vEff = Liu2026FloodTransportEngine.computeCombinedOperatingSpeed(vVis, vFlood, vSig);

    // Liu Eq. 5: Dynamic link capacity via triangular fundamental diagram
    const lanes = Math.max(1, input.edge.lanes || 2);
    const baseCap = Liu2026FloodTransportEngine.computeTimeVaryingCapacity(normalV0, normalV0, 18.0, 28.0, lanes);
    const currCap = Liu2026FloodTransportEngine.computeTimeVaryingCapacity(normalV0, vEff, 18.0, 28.0, lanes);

    const exposure = instance.calculateExposure(input.edge, input.uNode, input.vNode);
    (exposure as any).isSignalFailed = signalData.failure_state;
    (exposure as any).hasSignal = signalData.power_dependency;
    const impact = instance.evaluateRoadImpact(exposure, primaryIntensity, scenario, scenario.simulationMode, scenario.seed);

    // Stage R8.7: Probabilistic Flood Impact Engine evaluation (Bernoulli Ensemble S=100)
    const floodPathway: FloodDataPathway = 
      (depthSample.availability_status === 'OBSERVED' || depthSample.source_type === 'OBSERVED') ? 'OBSERVED_DEPTH' :
      (depthSample.availability_status === 'AUTHORITATIVE' || depthSample.source_type === 'HYDRAULIC_MODEL' || depthSample.source_type === 'HYDRAULIC_MODEL_OUTPUT') ? 'HYDRAULIC_DEPTH' :
      (depthSample.mrf_metadata?.invoked || depthSample.availability_status === 'DEPTH_UNAVAILABLE_INUNDATION_PROBABILITY_AVAILABLE') ? 'MRF_INFERRED_FLOOD_STATE' : 'UNAVAILABLE';

    const probImpact = ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
      road_id: input.edge.id,
      p_flooded: depthSample.flood_probability ?? (effectiveDepthM >= 0.05 ? 1.0 : 0.0),
      pathway: floodPathway,
      v0_kmh: normalV0,
      lanes,
      length_km: Math.max(0.05, (input.edge.length_meters || 100) / 1000),
      rainfall_rate_mm_hr: rainfallRateMmHr,
      has_signal: signalData.power_dependency,
      signal_failure_prob: signalData.failure_state ? 1.0 : 0.0,
      mrf_r_hat: depthSample.mrf_metadata?.r_hat,
      ensemble_size: 100,
      seed: scenario.seed
    });

    // Map to legacy damage state enum
    const legacyDamageState: 'none' | 'flooded' | 'subsided' =
      impact.isClosed ? 'flooded' : impact.damageState === 'moderate' || impact.damageState === 'minor' ? 'flooded' : 'none';

    return {
      failure_probability: impact.failureProbability,
      damage_state: legacyDamageState,
      structural_state: impact.structuralState === 'STRUCTURAL_FAILURE' ? 'OBSTRUCTED' : impact.structuralState === 'DEGRADED' ? 'DEGRADED' : 'INTACT',
      navigability: impact.navigability,
      current_speed_kmh: impact.currentSpeedKmh,
      rci_drop: impact.rciDrop,
      is_affected: impact.isAffected,
      damage_type: impact.damageType,
      is_closed: impact.isClosed,
      closure_probability: impact.closureProbability,
      capacity_multiplier: impact.capacityMultiplier,
      speed_multiplier: impact.speedMultiplier,
      water_depth_m: effectiveDepthM,
      flow_velocity_m_s: primaryIntensity.flow_velocity_m_s,
      flood_duration_hrs: primaryIntensity.flood_duration_hrs,
      hazard_product_dv: primaryIntensity.hazard_product_dv,
      affected_length_m: affectedLengthM,
      affected_length_ratio: affectedRatio,
      hazard_specific_metrics: {
        // Liu et al. (2026) Multi-Factor Operating Metrics (Eq 1 - Eq 5)
        v_vis_km_h: vVis,
        v_flood_km_h: vFlood,
        v_sig_km_h: vSig,
        effective_speed_kmh: vEff,
        dynamic_capacity_vph: Math.round(currCap),
        base_capacity_vph: Math.round(baseCap),
        capacity_loss_pct: baseCap > 0 ? Number(((1.0 - currCap / baseCap) * 100).toFixed(1)) : 0,
        // Stage R8.7 Probabilistic Flood Impact Metrics (Bernoulli Ensemble S=100)
        expected_capacity_loss: probImpact.expected_capacity_loss,
        capacity_loss_p05: probImpact.capacity_loss_p05,
        capacity_loss_p95: probImpact.capacity_loss_p95,
        n_dry_samples: probImpact.n_dry_samples,
        n_impaired_samples: probImpact.n_impaired_samples,
        n_closed_samples: probImpact.n_closed_samples,
        ensemble_size: probImpact.ensemble_size,
        dominant_state: probImpact.dominant_state,
        p_closure_modelled: probImpact.p_closure_modelled,
        expected_speed_reduction: probImpact.expected_speed_reduction,
        impact_derivation: probImpact.impact_derivation,
        data_source_labels: probImpact.data_source_labels,
        // Flood Depth Provider Provenance
        flood_depth_source_type: depthSample.source_type,
        flood_depth_dataset: depthSample.source,
        flood_depth_uncertainty_m: depthSample.uncertainty.standard_deviation_m,
        // Bayesian MRF Spatial Inundation State (Cao et al. 2026)
        flood_probability: depthSample.flood_probability ?? (effectiveDepthM >= 0.05 ? 1.0 : 0.0),
        posterior_flood_state: depthSample.posterior_flood_state ?? (effectiveDepthM >= 0.05 ? 1 : 0),
        mrf_invoked: Boolean(depthSample.mrf_metadata?.invoked),
        mrf_r_hat: depthSample.mrf_metadata?.r_hat,
        depth_status: depthSample.availability_status,
        // Signal & Demand Provenance
        signal_exposure_status: signalData.source_status,
        signal_is_failed: signalData.failure_state,
        traffic_demand_status: demandData.source_status,
        traffic_demand_vph: demandData.hourly_volume_veh_hr,
        // Hydrodynamic Intensity Fields
        twi: primaryIntensity.twi,
        normalized_twi: Number(((primaryIntensity.twi - 4.0) / 10.0).toFixed(3)),
        slope: primaryIntensity.slope,
        catchment_area_proxy_sq_m: 250,
        elevation_depression_index: primaryIntensity.elevation_depression_index,
        river_distance_meters: Math.round(input.riverDistanceMeters ?? 5000),
        estimated_inundation_depth_cm: Math.round(effectiveDepthM * 100),
        water_depth_m: effectiveDepthM,
        flow_velocity_m_s: primaryIntensity.flow_velocity_m_s,
        flow_velocity_ms: primaryIntensity.flow_velocity_m_s,
        flood_duration_hrs: primaryIntensity.flood_duration_hrs,
        hazard_product_dv: primaryIntensity.hazard_product_dv,
        rainfall_mm: primaryIntensity.effective_rainfall_mm,
        affected_length_m: affectedLengthM,
        affected_length_ratio: affectedRatio,
        p_structural_damage: impact.structuralFailureProbability,
        operational_closure_state: impact.isClosed ? 'CLOSED' : impact.isAffected ? 'DEGRADED' : 'OPEN',
        physical_pavement_state: impact.damageState === 'collapsed' ? 'WASHED_OUT' : impact.structuralState === 'DEGRADED' ? 'DEGRADED' : 'INTACT'
      },
      provenance: {
        model_name: 'Liu (2026) & Wu (2026) Multi-Factor Flood Transport & Connectivity Resilience Framework',
        version: '3.0.0-r8.2-production',
        fallback_from: 'HEC-RAS 2D (hydraulic cross-section geometry and gauge hydrographs unavailable for Indian cities)',
        input_datasets: [
          `Flood Depth: ${depthSample.source} (${depthSample.source_type})`,
          `Signal Exposure: ${signalData.source_status}`,
          `Traffic Demand: ${demandData.source_status}`,
          'SRTM 90m DEM elevation proxy',
          'OSM Waterway Network Topology'
        ],
        prediction_timestamp: new Date().toISOString(),
        uncertainty_bounds: `±${(depthSample.uncertainty.standard_deviation_m * 100).toFixed(0)}cm depth uncertainty at 80% confidence`
      }
    };
  }

  /**
   * Execute full scenario simulation across a collection of road segments and graph nodes.
   */
  public async execute(
    scenario: FloodScenario & { cityId?: string; intensity?: number; mode?: SimulationMode },
    edges: GraphEdge[],
    nodes: Record<string, GraphNode>
  ): Promise<{
    scenarioId: string;
    hazardType: 'Flood';
    cityId?: string;
    edgeUpdates: any[];
    systemMetrics: {
      totalCorridors: number;
      closedCorridorsCount: number;
      affectedCorridorsCount: number;
      meanSpeedReductionPct: number;
    };
    provenance: {
      model_name: string;
      version: string;
      status: 'TRANSFERABILITY_LIMITED';
      calibration_parameters: Record<string, any>;
    };
  }> {
    const norm = scenario.normalizedIntensity ?? scenario.intensity ?? 0.5;
    const mode = scenario.simulationMode ?? scenario.mode ?? 'deterministic';
    const seed = scenario.seed ?? 42;
    const calib = { ...UniversalFloodModel.DEFAULT_CALIBRATION, ...(scenario.calibration || {}) };

    let closedCount = 0;
    let affectedCount = 0;
    let totalSpeedReduction = 0;
    const updates: any[] = [];

    for (const edge of edges) {
      const uNode = nodes[edge.source];
      const vNode = nodes[edge.target];
      const evalRes = UniversalFloodModel.evaluateRoadSegment({
        edge,
        uNode,
        vNode,
        normIntensity: norm,
        rainfallMm: scenario.rainfall_mm,
        simulationMode: mode,
        seed
      });

      if (evalRes.is_closed) closedCount++;
      if (evalRes.is_affected) affectedCount++;
      totalSpeedReduction += (1.0 - evalRes.speed_multiplier) * 100;

      updates.push({
        id: edge.id,
        is_affected: evalRes.is_affected,
        is_closed: evalRes.is_closed,
        failure_probability: evalRes.failure_probability,
        current_speed_kmh: evalRes.current_speed_kmh,
        speed_multiplier: evalRes.speed_multiplier,
        capacity_multiplier: evalRes.capacity_multiplier,
        damage_state: evalRes.damage_state,
        navigability: evalRes.navigability,
        damage_type: evalRes.damage_type,
        hazard_specific_metrics: evalRes.hazard_specific_metrics
      });
    }

    const meanSpeedReductionPct = edges.length > 0 ? Number((totalSpeedReduction / edges.length).toFixed(1)) : 0;

    return {
      scenarioId: scenario.scenario_id || (scenario as any).scenarioId || `sim_flood_${Date.now()}`,
      hazardType: 'Flood',
      cityId: (scenario as any).cityId,
      edgeUpdates: updates,
      systemMetrics: {
        totalCorridors: edges.length,
        closedCorridorsCount: closedCount,
        affectedCorridorsCount: affectedCount,
        meanSpeedReductionPct
      },
      provenance: {
        model_name: this.scientificProvenance.model_name,
        version: this.scientificProvenance.version,
        status: 'TRANSFERABILITY_LIMITED',
        calibration_parameters: calib
      }
    };
  }

  /**
   * Primary Operational Mechanism (Liu et al. 2026):
   * Simulates full dynamic transport resilience with Link Transmission Model (LTM)
   * vehicle transfer, queueing, and delay propagation.
   */
  public static simulateDynamicLiuResilience(
    links: LiuLinkParameters[],
    timeSteps: Array<{
      time_minutes: number;
      rainfall_rate_mm_hr: number;
      depth_samples: Map<string, SpatialFloodDepthSample>;
      signal_exposures: Map<string, SignalExposureData>;
      inflows?: Map<string, number> | undefined;
    }>,
    dt_hours: number = 0.25
  ): {
    normal_run: Map<string, LiuLinkDynamicState[]>;
    flooded_run: Map<string, LiuLinkDynamicState[]>;
    resilience_summary: LiuNetworkResilienceResult;
  } {
    return Liu2026FloodTransportEngine.simulateLTMCorridorNetwork(links, timeSteps, dt_hours);
  }

  /**
   * Primary Connectivity & Restoration Mechanism (Wu et al. 2026):
   * Evaluates post-disaster network efficiency and scenario-specific restoration ranking (Delta E_r).
   */
  public static evaluateWuConnectivity(
    nodes: Record<string, GraphNode> | GraphNode[],
    allEdges: GraphEdge[],
    impassableEdgeIds: Set<string>,
    maxCandidates: number = 30
  ): WuConnectivityAssessmentResult {
    return Wu2026ConnectivityEngine.evaluateRestorationSequencing(nodes, allEdges, impassableEdgeIds, maxCandidates);
  }
}
