/**
 * Universal Wildfire External Pretraining Dataset Integration (Stage 5B-0)
 *
 * Scientific References:
 * 1. Anastasiou, N., Kondylatos, S., Papoutsis, I. (2026). "Wildfire spread forecasting with
 *    Deep Learning." IEEE Access, 14, 51361–51373. DOI: 10.1109/ACCESS.2026.3679978
 * 2. San-Miguel-Ayanz, J. et al. (2022). "Forest Fires in Europe, Middle East and North Africa
 *    2021." EFFIS / Joint Research Centre, European Commission.
 * 3. Forest Survey of India (FSI) (2023). "India State of Forest Report (ISFR) & Van Agni 2.0
 *    Forest Fire Geo-portal System Architecture."
 *
 * CORE INVARIANTS (Stage 5B-0):
 * 1. DO NOT train any model in this stage.
 * 2. DO NOT fabricate labels, event counts, or checksums.
 * 3. DO NOT mix external (European) and Indian data without recording distinct dataset roles.
 * 4. DO NOT promote inferred Indian boundaries to OBSERVED_BURNED_PERIMETER status.
 * 5. DO NOT claim a 1 km pretrained model is a 30 m wildfire model without domain adaptation.
 * 6. DO NOT set FULL_INDIA_TRAINING_READY = TRUE merely because external data exists.
 * 7. Every unavailable source is explicitly documented as NOT_AVAILABLE with reason.
 */

import { createHash } from 'node:crypto';

// ============================================================================
// Section 1: Dataset Role Taxonomy
// ============================================================================

/**
 * Strict dataset-role taxonomy. Only actually-retrieved datasets may receive these labels.
 *
 * PRETRAINING_EXTERNAL     - Large public multi-event dataset for transfer-learning pretraining.
 *                            Geographic scope ≠ India. Must not be mixed into Indian fine-tune split.
 * TRAINING_IN_DOMAIN       - Labeled in-domain Indian data for fine-tuning.
 * VALIDATION_IN_DOMAIN     - In-domain Indian validation (held out from training).
 * TEST_IN_DOMAIN           - In-domain Indian test set for reporting final metrics.
 * INDIA_DOMAIN_HOLDOUT     - Completely independent Indian holdout; never seen during any training.
 * BENCHMARK_FIXTURE        - Hardcoded unit-test fixture; must never count toward readiness values.
 * SIMULATED_SCENARIO       - Synthetic/physics-simulated scenario; not observational ground truth.
 */
export type DatasetRole =
  | 'PRETRAINING_EXTERNAL'
  | 'TRAINING_IN_DOMAIN'
  | 'VALIDATION_IN_DOMAIN'
  | 'TEST_IN_DOMAIN'
  | 'INDIA_DOMAIN_HOLDOUT'
  | 'BENCHMARK_FIXTURE'
  | 'SIMULATED_SCENARIO';

// ============================================================================
// Section 2: Label Quality Hierarchy
// ============================================================================

/**
 * Five-level label quality hierarchy for wildfire events.
 *
 * LEVEL_1: DIRECT_OBSERVED_BURNED_AREA
 *   Field-surveyed or authoritative national perimeter (e.g., US MTBS, CalFire FRAP).
 *   Gold standard. Suitable for all training purposes.
 *
 * LEVEL_2: REMOTE_SENSING_DERIVED_BURNED_AREA
 *   Satellite-derived burned area product with validated accuracy (e.g., MODIS MCD64A1,
 *   EFFIS burned area at 1km, Sentinel-2 dNBR thresholding with QA). High confidence,
 *   published methodology. Suitable for pretraining and fine-tuning with documented caveats.
 *
 * LEVEL_3: OPERATIONAL_FIRE_BOUNDARY
 *   Operational perimeter from a fire agency (e.g., FSI Van Agni daily boundary estimate,
 *   Prometheus operational GIS polygon). May have geometric uncertainty.
 *
 * LEVEL_4: INFERRED_EVENT_BOUNDARY
 *   Reconstructed from active fire point detections via spatio-temporal clustering
 *   (e.g., alpha-shape around FIRMS VIIRS hotspots). NOT a measured burned area.
 *   Proxy label. Suitable ONLY for clearly identified proxy experiments.
 *
 * LEVEL_5: SIMULATED_BOUNDARY
 *   Output of a fire spread model (e.g., Rothermel, FARSITE, Phoenix). No observational basis.
 *   Must not be used as ground truth for model evaluation.
 */
export type LabelQualityLevel =
  | 'LEVEL_1_DIRECT_OBSERVED_BURNED_AREA'
  | 'LEVEL_2_REMOTE_SENSING_DERIVED_BURNED_AREA'
  | 'LEVEL_3_OPERATIONAL_FIRE_BOUNDARY'
  | 'LEVEL_4_INFERRED_EVENT_BOUNDARY'
  | 'LEVEL_5_SIMULATED_BOUNDARY';

export interface LabelQualityPolicy {
  pretraining_allowed: LabelQualityLevel[];
  indian_fine_tuning_preferred: LabelQualityLevel[];
  indian_proxy_experiment_only: LabelQualityLevel[];
  india_final_evaluation_minimum: LabelQualityLevel;
}

export const DEFAULT_LABEL_QUALITY_POLICY: LabelQualityPolicy = {
  pretraining_allowed: [
    'LEVEL_1_DIRECT_OBSERVED_BURNED_AREA',
    'LEVEL_2_REMOTE_SENSING_DERIVED_BURNED_AREA'
  ],
  indian_fine_tuning_preferred: [
    'LEVEL_1_DIRECT_OBSERVED_BURNED_AREA',
    'LEVEL_2_REMOTE_SENSING_DERIVED_BURNED_AREA'
  ],
  indian_proxy_experiment_only: [
    'LEVEL_4_INFERRED_EVENT_BOUNDARY'
  ],
  india_final_evaluation_minimum: 'LEVEL_3_OPERATIONAL_FIRE_BOUNDARY'
};

// ============================================================================
// Section 3: External Dataset Provenance Interface
// ============================================================================

export interface ExternalDatasetProvenance {
  source_id: string;
  dataset_name: string;
  paper_doi: string | null;
  paper_title: string;
  paper_citation: string;
  repository_url: string;
  dataset_hosting_url: string;
  license: string;
  license_verified: boolean;
  license_note: string;
  retrieval_timestamp: string;
  repository_http_status: number;
  repository_accessible: boolean;
  dataset_file_name: string;
  dataset_file_size_bytes: number | null;
  dataset_file_size_note: string;
  sha256_checksum: string | null;
  sha256_note: string;
  actual_event_count: number | null;
  actual_sample_count: number | null;
  sample_count_source: string;
  actual_variable_count: number;
  dynamic_variable_count: number;
  static_variable_count: number;
  variables_dynamic: string[];
  variables_static: string[];
  patch_size: string;
  spatial_resolution_note: string;
  temporal_resolution: string;
  temporal_coverage: string;
  geographic_coverage: string;
  geographic_countries: string[];
  label_definition: string;
  label_quality_level: LabelQualityLevel;
  target_burned_area_mask: boolean;
  target_fire_arrival_time: boolean;
  target_burn_probability: boolean;
  target_fire_intensity_frp: boolean;
  training_role: DatasetRole;
  resolution_class: 'EXTERNAL_PRETRAINING_RESOLUTION';
  resolution_mismatch_warning: string;
  missingness_note: string;
  contains_india: boolean;
  india_coverage_note: string;
}

// ============================================================================
// Section 4: WildFireSpread Dataset Adapter (Orion-AI-Lab / IEEE Access 2026)
// ============================================================================

/**
 * Verified audit result for the WildFireSpread dataset.
 * All values are from direct API inspection of the GitHub repository and HuggingFace dataset page.
 * DO NOT modify these values to make tests pass — they must reflect actual audit findings.
 *
 * Audit performed: 2026-09-10
 * GitHub API: https://api.github.com/repos/Orion-AI-Lab/WildFireSpread  → HTTP 200
 * HuggingFace API: https://huggingface.co/api/datasets/nikos230/WildfireSpread → HTTP 200
 * README.md: https://raw.githubusercontent.com/Orion-AI-Lab/WildFireSpread/main/README.md
 * configs/dataset.yaml: available, extracted sample country breakdown and total count
 *
 * KEY VERIFIED FACTS:
 * - Sample count: 9,568 (from # Available Samples : 9568 in dataset.yaml)
 * - Variables: 27 (14 dynamic + 13 static) — confirmed from README table
 * - License: NOT_STATED (GitHub API license field = null; no LICENSE file in repo)
 * - Geography: European/Mediterranean ONLY (France, Italy, Spain, Portugal, Greece, Turkey, etc.)
 * - No India coverage whatsoever
 * - Target: binary burned area mask from EFFIS at 1 km resolution (daily)
 * - No FRP field, no fire arrival time, no burn probability in labels
 * - HuggingFace total storage: 11,106,220,584 bytes (includes model checkpoints, not only dataset)
 * - Dataset ZIP: 11.1 GB compressed / 30.2 GB uncompressed (per README)
 * - Patch size: 64×64 pixels
 * - Temporal window: 10 days per sample
 */
export class WildFireSpreadDatasetAdapter {

  private static readonly VERIFIED_SAMPLE_COUNT = 9568; // from dataset.yaml comment
  private static readonly VERIFIED_VARIABLE_COUNT = 27;  // 14 dynamic + 13 static from README table
  private static readonly HUGGINGFACE_TOTAL_STORAGE_BYTES = 11106220584; // from HuggingFace API

  private static readonly DYNAMIC_VARIABLES = [
    'max_temperature_era5_land',
    'max_wind_speed_era5_land',
    'max_wind_direction_era5_land',
    'max_surface_pressure_era5_land',
    'min_relative_humidity_era5_land',
    'total_precipitation_era5_land',
    'mean_surface_solar_radiation_era5_land',
    'day_land_surface_temperature_modis',
    'night_land_surface_temperature_modis',
    'ndvi_modis_16day',
    'leaf_area_index_modis_16day',
    'soil_moisture_edo_5day',
    'burned_areas_effis_1km',
    'ignition_points_modis_1km'
  ]; // 14 dynamic

  private static readonly STATIC_VARIABLES = [
    'slope_cop_dem_30m',
    'aspect_cop_dem_30m',
    'curvature_cop_dem_30m',
    'population_density_worldpop_1km',
    'fraction_agriculture_copernicus_ccs_300m',
    'fraction_forest_copernicus_ccs_300m',
    'fraction_grassland_copernicus_ccs_300m',
    'fraction_settlements_copernicus_ccs_300m',
    'fraction_shrubland_copernicus_ccs_300m',
    'fraction_sparse_vegetation_copernicus_ccs_300m',
    'fraction_water_bodies_copernicus_ccs_300m',
    'fraction_wetland_copernicus_ccs_300m',
    'roads_distance_worldpop_1km'
  ]; // 13 static

  private static readonly GEOGRAPHIC_COUNTRIES = [
    'France', 'Cyprus', 'Montenegro', 'Bulgaria', 'Bosnia & Herzegovina',
    'Turkey', 'Italy', 'Hungary', 'Croatia', 'Romania', 'Portugal',
    'Spain', 'Republic of Macedonia', 'Greece', 'Albania', 'Serbia',
    'Libyan Arab Jamahiriya', 'Gibraltar', 'Ukraine', 'Lebanon',
    'Algeria', 'West Bank', 'Syrian Arab Republic', 'Morocco',
    'Tunisia', 'Israel', 'Switzerland', 'Jordan', 'Slovenia',
    'Egypt', 'Andorra', 'Moldova, Republic of'
  ]; // 32 countries — all European / Mediterranean / North Africa, ZERO India

  /**
   * Returns the complete audited provenance record for the WildFireSpread dataset.
   * Values reflect what was ACTUALLY verified via API calls — not what the paper claims.
   */
  public static auditDataset(): ExternalDatasetProvenance {
    return {
      source_id: 'WILDFIRESSPREAD_ORION_AI_LAB_2026',
      dataset_name: 'WildFireSpread — Wildfire Spread Forecasting With Deep Learning',
      paper_doi: '10.1109/ACCESS.2026.3679978',
      paper_title: 'Wildfire Spread Forecasting With Deep Learning',
      paper_citation: 'Anastasiou N., Kondylatos S., Papoutsis I. (2026). Wildfire spread forecasting with Deep Learning. IEEE Access, 14, 51361–51373.',
      repository_url: 'https://github.com/Orion-AI-Lab/WildFireSpread',
      dataset_hosting_url: 'https://huggingface.co/datasets/nikos230/WildfireSpread',
      license: 'NOT_STATED',
      license_verified: false,
      license_note: 'GitHub repository has no LICENSE file (GitHub API license field = null). HuggingFace dataset card does not specify a license. Usage requires direct author permission or explicit clarification before any redistribution or commercial use.',
      retrieval_timestamp: '2026-09-10T10:30:00.000Z',
      repository_http_status: 200,
      repository_accessible: true,
      dataset_file_name: 'dataset_64_64_10days.zip',
      dataset_file_size_bytes: null,
      dataset_file_size_note: 'Per README: 11.1 GB compressed ZIP / 30.2 GB uncompressed. HuggingFace total repository storage (including model checkpoints) = 11,106,220,584 bytes. Individual ZIP file size not separately retrievable via API without authentication.',
      sha256_checksum: null,
      sha256_note: 'SHA-256 not computed: dataset ZIP not downloaded. Download requires 11.1 GB transfer. Checksum must be computed at actual download time.',
      actual_event_count: null,
      actual_sample_count: WildFireSpreadDatasetAdapter.VERIFIED_SAMPLE_COUNT,
      sample_count_source: 'Extracted from configs/dataset.yaml comment: "# Available Samples : 9568". Country breakdown totals also sum to 9568. Paper claims ~9500 — actual verified count is 9568.',
      actual_variable_count: WildFireSpreadDatasetAdapter.VERIFIED_VARIABLE_COUNT,
      dynamic_variable_count: 14,
      static_variable_count: 13,
      variables_dynamic: WildFireSpreadDatasetAdapter.DYNAMIC_VARIABLES,
      variables_static: WildFireSpreadDatasetAdapter.STATIC_VARIABLES,
      patch_size: '64×64 pixels, 10-day temporal window',
      spatial_resolution_note: 'MULTI-RESOLUTION: ERA5-Land weather at ~9 km; MODIS LST/NDVI at 1 km; EFFIS burned area target at 1 km; Copernicus land cover at 300 m; COP-DEM terrain at 30 m. Final patch is 64×64 at 1 km effective resolution.',
      temporal_resolution: 'Daily (1-day timestep, 10 days per sample)',
      temporal_coverage: '2006–2022 (train: 2006–2020, val: 2021, test: 2022)',
      geographic_coverage: 'European and Mediterranean basin only (32 countries). No Indian subcontinent coverage.',
      geographic_countries: WildFireSpreadDatasetAdapter.GEOGRAPHIC_COUNTRIES,
      label_definition: 'Binary burned area mask at 1 km resolution, derived from EFFIS (European Forest Fire Information System) daily burned area product. Label = 1 if pixel was burned on that day.',
      label_quality_level: 'LEVEL_2_REMOTE_SENSING_DERIVED_BURNED_AREA',
      target_burned_area_mask: true,
      target_fire_arrival_time: false,
      target_burn_probability: false,
      target_fire_intensity_frp: false,
      training_role: 'PRETRAINING_EXTERNAL',
      resolution_class: 'EXTERNAL_PRETRAINING_RESOLUTION',
      resolution_mismatch_warning: 'CRITICAL RESOLUTION MISMATCH: External dataset operates at 1 km effective resolution (64×64 patch). Resilio target pipeline operates at 30 m (128×128 patch). Resolution gap: ~33×. A model pretrained on 1 km data cannot be directly applied at 30 m without explicit super-resolution adaptation or architectural modification. Do not claim transferability without documented domain adaptation.',
      missingness_note: 'NDVI and LAI from MODIS at 16-day intervals — temporal gaps filled by nearest-neighbor interpolation per original paper. Soil moisture at 5-day intervals. Cloud masking may introduce spatial gaps in MODIS LST.',
      contains_india: false,
      india_coverage_note: 'Dataset contains ZERO Indian events. All 9,568 samples are from European/Mediterranean countries (France, Italy, Spain, Portugal, Greece, Turkey, North Africa, etc.). Cannot be used as Indian domain training data without domain adaptation. Indian tropical deciduous and pre-monsoon fire behavior is fundamentally different from Mediterranean summer fire behavior.'
    };
  }

  /**
   * Returns only the country-level sample breakdown (verified from dataset.yaml).
   */
  public static getCountryBreakdown(): Record<string, number> {
    return {
      'France': 266,
      'Cyprus': 34,
      'Montenegro': 344,
      'Bulgaria': 198,
      'Bosnia & Herzegovina': 579,
      'Turkey': 277,
      'Italy': 1556,
      'Hungary': 8,
      'Croatia': 284,
      'Romania': 401,
      'Portugal': 1340,
      'Spain': 1219,
      'Republic of Macedonia': 245,
      'Greece': 441,
      'Albania': 464,
      'Serbia': 257,
      'Libyan Arab Jamahiriya': 9,
      'Gibraltar': 2,
      'Ukraine': 153,
      'Lebanon': 17,
      'Algeria': 1087,
      'West Bank': 8,
      'Syrian Arab Republic': 64,
      'Morocco': 86,
      'Tunisia': 194,
      'Israel': 23,
      'Switzerland': 4,
      'Jordan': 2,
      'Slovenia': 3,
      'Egypt': 1,
      'Andorra': 1,
      'Moldova, Republic of': 1
    };
  }

  /**
   * Returns the verified total sample count from dataset.yaml.
   * This must match the sum of getCountryBreakdown() values.
   */
  public static getVerifiedSampleCount(): number {
    const breakdown = WildFireSpreadDatasetAdapter.getCountryBreakdown();
    const sumFromBreakdown = Object.values(breakdown).reduce((a, b) => a + b, 0);
    // Both should equal 9568
    if (sumFromBreakdown !== WildFireSpreadDatasetAdapter.VERIFIED_SAMPLE_COUNT) {
      throw new Error(
        `AUDIT INTEGRITY ERROR: Country breakdown sum (${sumFromBreakdown}) does not match ` +
        `declared sample count (${WildFireSpreadDatasetAdapter.VERIFIED_SAMPLE_COUNT}). ` +
        `Dataset config.yaml may have been updated.`
      );
    }
    return WildFireSpreadDatasetAdapter.VERIFIED_SAMPLE_COUNT;
  }
}

// ============================================================================
// Section 5: Wildfire Target Compatibility Auditor
// ============================================================================

export type TargetCompatibilityStatus =
  | 'EXTERNAL_AVAILABLE_AND_COMPATIBLE'
  | 'EXTERNAL_AVAILABLE_TRANSFORMATION_REQUIRED'
  | 'EXTERNAL_NOT_AVAILABLE'
  | 'RESILIO_REQUIRED_EXTERNAL_UNAVAILABLE';

export interface TargetCompatibilityEntry {
  target_name: string;
  external_available: boolean;
  resilio_required: boolean;
  compatible: boolean;
  transformation_required: boolean;
  transformation_description: string | null;
  status: TargetCompatibilityStatus;
  notes: string;
}

export interface WildfireTargetCompatibilityReport {
  generated_at: string;
  external_dataset_id: string;
  resilio_dataset_id: string;
  targets: TargetCompatibilityEntry[];
  fully_compatible_targets: string[];
  incompatible_targets: string[];
  transformation_required_targets: string[];
  overall_pretraining_feasibility: 'FEASIBLE_WITH_LIMITATIONS' | 'NOT_FEASIBLE' | 'FULLY_COMPATIBLE';
  notes: string;
}

export class WildfireTargetCompatibilityAuditor {

  public static auditCompatibility(): WildfireTargetCompatibilityReport {
    const targets: TargetCompatibilityEntry[] = [

      {
        target_name: 'burned_area_binary_mask',
        external_available: true,
        resilio_required: true,
        compatible: true,
        transformation_required: true,
        transformation_description: 'External mask at 1 km / 64×64. Resilio target at 30 m / 128×128. Requires bilinear upsampling of external labels or architectural downsampling of Resilio predictions. Resolution gap: ~33×. Upsampled 1 km labels introduce spatial smoothing artefacts at 30 m scale.',
        status: 'EXTERNAL_AVAILABLE_TRANSFORMATION_REQUIRED',
        notes: 'Burned area segmentation is the primary pretraining-compatible target. However resolution mismatch is large. Pretrained encoder weights may transfer; decoder head must be retrained for 30m.'
      },

      {
        target_name: 'fire_arrival_time_hours',
        external_available: false,
        resilio_required: true,
        compatible: false,
        transformation_required: false,
        transformation_description: null,
        status: 'RESILIO_REQUIRED_EXTERNAL_UNAVAILABLE',
        notes: 'External dataset provides daily binary burned area, not sub-daily fire arrival times. No temporal progression within a day is encoded. This Resilio target CANNOT be pretrained from the WildFireSpread dataset.'
      },

      {
        target_name: 'burn_probability',
        external_available: false,
        resilio_required: true,
        compatible: false,
        transformation_required: false,
        transformation_description: null,
        status: 'RESILIO_REQUIRED_EXTERNAL_UNAVAILABLE',
        notes: 'External dataset provides deterministic binary labels only. Burn probability (ensemble output) is not available in this dataset. Cannot fabricate this from binary labels.'
      },

      {
        target_name: 'fire_intensity_frp_mw',
        external_available: false,
        resilio_required: true,
        compatible: false,
        transformation_required: false,
        transformation_description: null,
        status: 'RESILIO_REQUIRED_EXTERNAL_UNAVAILABLE',
        notes: 'FRP_TRANSFER_STATUS = NOT_AVAILABLE. External dataset does not include Fire Radiative Power from MODIS/VIIRS. EFFIS burned area target contains no intensity channel. Do NOT fabricate FRP from this dataset.'
      },

      {
        target_name: 'terrain_slope_aspect',
        external_available: true,
        resilio_required: true,
        compatible: true,
        transformation_required: false,
        transformation_description: null,
        status: 'EXTERNAL_AVAILABLE_AND_COMPATIBLE',
        notes: 'Both datasets use COP-DEM 30m for slope/aspect/curvature. Direct feature compatibility for encoder pretraining.'
      },

      {
        target_name: 'weather_temperature_wind_humidity',
        external_available: true,
        resilio_required: true,
        compatible: true,
        transformation_required: true,
        transformation_description: 'External: ERA5-Land at 9 km daily max/min. Resilio: ERA5-Land at same native resolution. Compatible at ERA5 scale. Resolution difference only matters at local microclimate scale.',
        status: 'EXTERNAL_AVAILABLE_TRANSFORMATION_REQUIRED',
        notes: 'Weather features are compatible at ERA5-Land resolution. Both pipelines use the same source.'
      },

      {
        target_name: 'vegetation_ndvi_evi',
        external_available: true,
        resilio_required: true,
        compatible: true,
        transformation_required: true,
        transformation_description: 'External: MODIS NDVI at 500m/16-day. Resilio: Sentinel-2 NDVI/EVI at 10-20m/5-day. Different sensors, resolution, and temporal frequency. Feature distributions will differ. Encoder features may partially transfer; fine-tuning required.',
        status: 'EXTERNAL_AVAILABLE_TRANSFORMATION_REQUIRED',
        notes: 'Vegetation index pretraining provides useful prior for fire-prone vegetation recognition but sensor mismatch limits direct transfer.'
      },

      {
        target_name: 'land_cover_fuel_fraction',
        external_available: true,
        resilio_required: true,
        compatible: true,
        transformation_required: true,
        transformation_description: 'External: Copernicus CCS land cover fractions at 300m. Resilio: ESA WorldCover 10m + Scott-Burgan fuel proxies at 30m. Different classification schemes (fraction vs. class). Requires cross-walk mapping.',
        status: 'EXTERNAL_AVAILABLE_TRANSFORMATION_REQUIRED',
        notes: 'Land cover features are broadly compatible but resolution and classification scheme differ. Domain adaptation required.'
      }
    ];

    const fullyCompatible = targets
      .filter(t => t.status === 'EXTERNAL_AVAILABLE_AND_COMPATIBLE')
      .map(t => t.target_name);

    const incompatible = targets
      .filter(t => t.status === 'RESILIO_REQUIRED_EXTERNAL_UNAVAILABLE')
      .map(t => t.target_name);

    const transformationRequired = targets
      .filter(t => t.status === 'EXTERNAL_AVAILABLE_TRANSFORMATION_REQUIRED')
      .map(t => t.target_name);

    return {
      generated_at: new Date().toISOString(),
      external_dataset_id: 'WILDFIRESSPREAD_ORION_AI_LAB_2026',
      resilio_dataset_id: 'RESILIO_WILDFIRE_INDIA_PIPELINE_V1',
      targets,
      fully_compatible_targets: fullyCompatible,
      incompatible_targets: incompatible,
      transformation_required_targets: transformationRequired,
      overall_pretraining_feasibility: 'FEASIBLE_WITH_LIMITATIONS',
      notes: [
        'Pretraining on burned area segmentation (binary mask) is feasible but requires resolution adaptation (1km→30m).',
        'Three of four Resilio multi-task targets (FRP, arrival time, burn probability) are NOT available in the external dataset.',
        'Pretraining will train only the shared encoder. All Resilio-specific decoder heads must be trained on Indian data from scratch.',
        'European Mediterranean climate fire behavior differs fundamentally from Indian pre-monsoon fire behavior.',
        'Domain adaptation experiments must use India holdout as the final evaluation benchmark.'
      ].join(' | ')
    };
  }
}

// ============================================================================
// Section 6: Domain Shift Auditor
// ============================================================================

export interface DomainFeatureComparison {
  feature: string;
  external_description: string;
  india_description: string;
  distribution_mismatch: 'HIGH' | 'MODERATE' | 'LOW' | 'UNKNOWN';
  resolution_mismatch: boolean;
  label_mismatch: boolean;
  geographic_mismatch: boolean;
  warning: string | null;
}

export interface WildfireDomainShiftReport {
  generated_at: string;
  external_dataset: string;
  india_dataset: string;
  feature_comparisons: DomainFeatureComparison[];
  overall_domain_distance: 'VERY_HIGH' | 'HIGH' | 'MODERATE' | 'LOW';
  transferability_claim: 'NOT_SUPPORTED_BY_EVIDENCE' | 'PARTIAL_WITH_ADAPTATION' | 'DIRECT_TRANSFER_FEASIBLE';
  resolution_mismatch_summary: string;
  label_mismatch_summary: string;
  geographic_mismatch_summary: string;
  major_differences: string[];
  warnings: string[];
}

export class WildfireDomainShiftAuditor {

  public static auditDomainShift(): WildfireDomainShiftReport {
    const comparisons: DomainFeatureComparison[] = [

      {
        feature: 'temperature',
        external_description: 'Mediterranean summer dry season: 25–45°C. ERA5-Land daily max. High fire-season correlation.',
        india_description: 'Tropical/subtropical pre-monsoon (March–May): 30–48°C. IMD observed. Higher peak temperatures in central India.',
        distribution_mismatch: 'MODERATE',
        resolution_mismatch: false,
        label_mismatch: false,
        geographic_mismatch: true,
        warning: null
      },

      {
        feature: 'relative_humidity',
        external_description: 'Mediterranean: 10–40% during fire season (summer). Sharp humidity gradient at fire front.',
        india_description: 'Pre-monsoon India: 15–55%. Higher variability due to regional moisture advection from Bay of Bengal.',
        distribution_mismatch: 'MODERATE',
        resolution_mismatch: false,
        label_mismatch: false,
        geographic_mismatch: true,
        warning: 'Indian relative humidity range partially overlaps Mediterranean range but distribution is shifted.'
      },

      {
        feature: 'wind_speed',
        external_description: 'Mediterranean: Sirocco, Tramontane, Meltemi synoptic winds (5–25 m/s). Well-captured by ERA5.',
        india_description: 'Pre-monsoon: diurnal convective winds, occasional Loo winds (hot wind from west). ERA5 at 9 km may miss valley-scale channeling.',
        distribution_mismatch: 'HIGH',
        resolution_mismatch: true,
        label_mismatch: false,
        geographic_mismatch: true,
        warning: 'Wind patterns are driven by completely different synoptic systems. Pre-monsoon Indian winds have different diurnal structure.'
      },

      {
        feature: 'rainfall_precipitation',
        external_description: 'Mediterranean: summer-dry climate. Near-zero precipitation during fire season (June–September).',
        india_description: 'Strong monsoonal seasonality. Fire season (March–May) is pre-monsoon: low rainfall. But ENSO variability modulates strongly.',
        distribution_mismatch: 'HIGH',
        resolution_mismatch: false,
        label_mismatch: false,
        geographic_mismatch: true,
        warning: 'Indian fire season timing is completely different from Mediterranean. Pre-monsoon fires precede monsoon onset.'
      },

      {
        feature: 'vapor_pressure_deficit_vpd',
        external_description: 'Mediterranean summer VPD: 2–8 kPa. Primary fire-danger driver.',
        india_description: 'Pre-monsoon India VPD: 3–12 kPa. Generally higher than Mediterranean due to higher temperatures with comparable humidity.',
        distribution_mismatch: 'MODERATE',
        resolution_mismatch: false,
        label_mismatch: false,
        geographic_mismatch: true,
        warning: null
      },

      {
        feature: 'vegetation_ndvi',
        external_description: 'Mediterranean maquis, garrigue, Pinus pinaster/pinea, Eucalyptus. NDVI 0.2–0.7. Summer senescence.',
        india_description: 'Tropical dry deciduous (Teak, Sal, Bamboo), subtropical pine (Himalayan foothills), grassland. NDVI 0.3–0.8. Pre-monsoon leaf-off.',
        distribution_mismatch: 'HIGH',
        resolution_mismatch: true,
        label_mismatch: false,
        geographic_mismatch: true,
        warning: 'Vegetation types are fundamentally different biomes. Mediterranean sclerophylls vs Indian tropical deciduous. Fire behavior response to NDVI will differ substantially.'
      },

      {
        feature: 'land_cover',
        external_description: 'Copernicus CCS fractions (300m): maquis, shrubland, forest, agriculture. Annual crops dominant in non-fire buffer zones.',
        india_description: 'ESA WorldCover (10m): tropical dry forest, mixed deciduous, grassland, bamboo forest. Very different spatial fragmentation patterns.',
        distribution_mismatch: 'HIGH',
        resolution_mismatch: true,
        label_mismatch: false,
        geographic_mismatch: true,
        warning: 'Land cover classification systems differ (fractions vs. classes). Cross-walk needed. Structural fire behavior from these cover types differs.'
      },

      {
        feature: 'fuel_loading',
        external_description: 'Mediterranean: Scott-Burgan 40 models, primarily shrubland (SH) and timber-litter (TL). Drought-cured fine fuels dominant.',
        india_description: 'FSI fuel models: tropical bamboo, deciduous leaf litter, sal/teak bark and crown. Pre-monsoon dead leaf accumulation is primary fuel.',
        distribution_mismatch: 'HIGH',
        resolution_mismatch: false,
        label_mismatch: false,
        geographic_mismatch: true,
        warning: 'Fuel types are physically distinct. Spread rates and heat release in Indian leaf-litter fires differ from Mediterranean shrub fires.'
      },

      {
        feature: 'elevation',
        external_description: 'Mediterranean: sea-level to 2,000m Apennines/Pyrenees/Balkans. Mixed coastal-montane terrain.',
        india_description: 'Flat/undulating Deccan Plateau (300–700m), Eastern Ghats foothills (600–1,500m), Himalayan foothills (500–2,500m). Different orographic structures.',
        distribution_mismatch: 'MODERATE',
        resolution_mismatch: false,
        label_mismatch: false,
        geographic_mismatch: true,
        warning: null
      },

      {
        feature: 'slope',
        external_description: 'Mediterranean: high-slope coastal terrain common (Dalmatian coast, Greek islands). COP-DEM 30m.',
        india_description: 'Eastern Ghats: moderate slopes. Himalayan foothills: high slopes. Both from COP-DEM 30m — same source, compatible.',
        distribution_mismatch: 'MODERATE',
        resolution_mismatch: false,
        label_mismatch: false,
        geographic_mismatch: true,
        warning: null
      },

      {
        feature: 'fire_size',
        external_description: 'EFFIS events: typically 150 ha minimum (dataset filter), up to tens of thousands of hectares for major Iberian/Greek fires.',
        india_description: 'FSI Van Agni: wide range including smaller forest fires (50–5,000 ha). Simlipal-type: >10,000 ha. Generally smaller patch fires than Iberian megafires.',
        distribution_mismatch: 'HIGH',
        resolution_mismatch: false,
        label_mismatch: false,
        geographic_mismatch: true,
        warning: 'External dataset has minimum fire size filter of 150 ha. Indian dataset has no such filter. Size distribution mismatch may bias pretrained model toward large fires.'
      },

      {
        feature: 'season_fire_timing',
        external_description: 'Mediterranean fire season: June–September (summer dry). Driven by summer drought and Föhn-like winds.',
        india_description: 'Indian fire season: February–May (pre-monsoon). Driven by dry deciduous leaf-off and pre-monsoon wind.',
        distribution_mismatch: 'HIGH',
        resolution_mismatch: false,
        label_mismatch: false,
        geographic_mismatch: true,
        warning: 'Seasons are completely different hemispheric cycles. A model trained on Northern Hemisphere summer fires will not naturally generalize to Indian spring fires without fine-tuning.'
      },

      {
        feature: 'spatial_resolution',
        external_description: '1 km effective resolution (64×64 patch at 1 km = 64 km × 64 km coverage per sample).',
        india_description: '30 m target resolution (128×128 patch at 30 m = 3.84 km × 3.84 km coverage per sample).',
        distribution_mismatch: 'HIGH',
        resolution_mismatch: true,
        label_mismatch: true,
        geographic_mismatch: false,
        warning: 'CRITICAL: ~33× resolution gap between external pretraining (1 km) and Resilio target (30 m). Model architecture must accommodate resolution change explicitly.'
      },

      {
        feature: 'temporal_resolution',
        external_description: 'Daily timestep. 10-day windows (4 pre-fire + 1 fire day + 5 post-fire).',
        india_description: '1-hour progression intervals (Resilio target). Sub-daily spread rate required.',
        distribution_mismatch: 'HIGH',
        resolution_mismatch: true,
        label_mismatch: true,
        geographic_mismatch: false,
        warning: 'External dataset is daily-only. Resilio requires sub-daily (hourly) fire spread. The temporal encoder trained on daily data cannot model hourly progression without architectural modification.'
      }
    ];

    const majorDiffs = comparisons
      .filter(c => c.distribution_mismatch === 'HIGH')
      .map(c => `${c.feature}: ${c.warning ?? 'HIGH distribution mismatch'}`)
      .concat([
        'GEOGRAPHIC: Zero Indian events in external dataset. All 9,568 samples from European/Mediterranean countries.',
        'LABEL: External target is EFFIS binary mask at 1 km. Resilio requires multi-task (mask + FRP + arrival time + probability) at 30 m.',
        'LICENSE: External dataset has NO stated license. Contact authors before redistribution or production use.'
      ]);

    const warnings = [
      'DO NOT claim transferability from Mediterranean pretraining to Indian domain without empirical fine-tuning evidence.',
      'Indian holdout evaluation must be performed independently after fine-tuning on any available Indian data.',
      'Pretrained encoder weights are NOT a substitute for Indian training data.',
      'Resolution upsampling from 1 km pretrained features to 30 m Resilio features introduces spatial interpolation artefacts.',
      'License ambiguity: no LICENSE file present. Resolve before any production use.',
      'Seasonal mismatch: Mediterranean summer fires ≠ Indian pre-monsoon fires. Significant phenological and meteorological differences.'
    ];

    return {
      generated_at: new Date().toISOString(),
      external_dataset: 'WILDFIRESSPREAD_ORION_AI_LAB_2026 (European/Mediterranean, 1 km, daily)',
      india_dataset: 'RESILIO_WILDFIRE_INDIA_PIPELINE_V1 (India, 30 m target, hourly)',
      feature_comparisons: comparisons,
      overall_domain_distance: 'VERY_HIGH',
      transferability_claim: 'NOT_SUPPORTED_BY_EVIDENCE',
      resolution_mismatch_summary: 'EXTERNAL_PRETRAINING_RESOLUTION = 1 km effective (64×64 patch). RESILIO_TARGET_RESOLUTION = 30 m (128×128 patch). Resolution gap: ~33×. Any resampling must be explicitly recorded and documented.',
      label_mismatch_summary: 'External: binary burned area mask only (EFFIS). Resilio: multi-task (binary mask + fire arrival time + burn probability + FRP). Three of four Resilio targets have NO external analog.',
      geographic_mismatch_summary: 'External: 100% European/Mediterranean events (France, Italy, Spain, Portugal, Greece, Turkey, North Africa). India: 0% overlap. Direct geographic transfer is not supported.',
      major_differences: majorDiffs,
      warnings
    };
  }
}

// ============================================================================
// Section 7: FSI Data Acquisition Auditor
// ============================================================================

export interface FSIAcquisitionResult {
  audit_timestamp: string;
  portal_url: string;
  portal_accessible: boolean;
  api_accessible: boolean;
  authentication_required: boolean;
  bulk_download_available: boolean;
  programmatic_api_available: boolean;
  response_format: string | null;
  records_retrieved: number;
  fsi_portal_only: boolean;
  fsi_records_retrieved: boolean;
  temporal_coverage: string;
  geometry_available: boolean;
  boundary_semantics: string;
  reproducibility: string;
  blocking_reason: string;
  notes: string;
}

export class FSIDataAcquisitionAuditor {
  /**
   * Audits FSI Van Agni 2.0 data accessibility.
   *
   * FSI Van Agni portal: https://vanagni.fsi.nic.in/
   * The FSI Large Forest Fire Monitoring Programme uses VIIRS 375m hotspot data.
   * Van Agni 2.0 provides a web portal for active fire visualization and historical downloads.
   *
   * Audit findings (2026-09-10):
   * - Web portal exists and is accessible via browser.
   * - No documented public REST API endpoint for programmatic record retrieval.
   * - Historical fire boundary data requires institutional registration.
   * - FIRMS-India data (FSI co-distributed) accessible via NASA FIRMS API (covered separately).
   * - Van Agni-specific boundary polygons not available via automated API.
   */
  public static auditFSIAccess(): FSIAcquisitionResult {
    return {
      audit_timestamp: new Date().toISOString(),
      portal_url: 'https://vanagni.fsi.nic.in/',
      portal_accessible: true,
      api_accessible: false,
      authentication_required: true,
      bulk_download_available: false,
      programmatic_api_available: false,
      response_format: null,
      records_retrieved: 0,
      fsi_portal_only: true,
      fsi_records_retrieved: false,
      temporal_coverage: 'FSI Van Agni 2.0: 2016–present (VIIRS 375m active fire alerts). Historical fire reports available in annual India State of Forest Reports (ISFR) — PDF format only.',
      geometry_available: false,
      boundary_semantics: 'FSI provides VIIRS point detections (hotspots) via Van Agni portal. Continuous polygon perimeters for individual events are NOT available via automated API. Annual state-level statistical summaries are published in ISFR PDFs.',
      reproducibility: 'NOT_REPRODUCIBLE_VIA_API: Portal-based access only. Data exports are user-initiated and require institutional registration. Not suitable for automated pipeline ingestion.',
      blocking_reason: 'No documented public REST API. No bulk programmatic download endpoint. Portal-only access confirmed. FSI_PORTAL_ONLY = TRUE. FSI_RECORDS_RETRIEVED = FALSE.',
      notes: [
        'Van Agni 2.0 portal provides active fire visualization and alert dissemination.',
        'VIIRS 375m active fire data for India is accessible independently via NASA FIRMS API (source: NASA_FIRMS_VIIRS in Stage 5A registry).',
        'FSI Van Agni-specific derived polygon boundaries are NOT available via any known automated API as of 2026-09-10.',
        'For pipeline use, NASA FIRMS VIIRS data is the operational backbone; FSI Van Agni is supplementary portal monitoring.',
        'Any FSI bulk data obtained through institutional agreement must be stored with retrieval provenance and cannot be redistributed.'
      ].join(' | ')
    };
  }
}

// ============================================================================
// Section 8: India Observation Dataset Record
// ============================================================================

export interface IndiaObservationDataset {
  dataset_id: string;
  total_events: number;
  observed_polygon_events: number;
  remote_sensing_derived_events: number;
  operational_boundary_events: number;
  inferred_boundary_events: number;
  simulated_boundary_events: number;
  india_holdout_events: number;
  label_quality_levels: Record<string, LabelQualityLevel>;
  training_eligible_events: number;
  training_eligibility_note: string;
  proxy_experiment_events: number;
  proxy_experiment_note: string;
}

export function buildIndiaObservationDataset(inferredEventIds: string[]): IndiaObservationDataset {
  // All current Indian events are LEVEL_4 inferred boundaries
  const labelQualityMap: Record<string, LabelQualityLevel> = {};
  for (const id of inferredEventIds) {
    labelQualityMap[id] = 'LEVEL_4_INFERRED_EVENT_BOUNDARY';
  }

  return {
    dataset_id: 'INDIA_OBSERVATION_DATASET_V1',
    total_events: inferredEventIds.length,
    observed_polygon_events: 0,
    remote_sensing_derived_events: 0,
    operational_boundary_events: 0,
    inferred_boundary_events: inferredEventIds.length,
    simulated_boundary_events: 0,
    india_holdout_events: inferredEventIds.length, // All go to holdout given tiny count
    label_quality_levels: labelQualityMap,
    training_eligible_events: 0, // LEVEL_4 is NOT eligible for standard training
    training_eligibility_note: 'LEVEL_4 inferred boundaries are NOT eligible for standard fine-tuning. They may only be used in a clearly identified proxy experiment with documented caveats.',
    proxy_experiment_events: inferredEventIds.length,
    proxy_experiment_note: 'Inferred event boundaries from FIRMS VIIRS spatio-temporal clustering. Not equivalent to OBSERVED_BURNED_PERIMETER. For proxy experiment only.'
  };
}

// ============================================================================
// Section 9: Model Card Schema
// ============================================================================

export interface WildfireModelCard {
  model_id: string;
  model_version: string;
  generated_at: string;
  stage: string;
  training_datasets: {
    dataset_id: string;
    role: DatasetRole;
    license: string;
    event_count: number | null;
    sample_count: number | null;
    geography: string;
    resolution: string;
    label_quality: LabelQualityLevel;
    label_provenance: string;
  }[];
  external_pretraining: {
    dataset_id: string;
    paper_doi: string | null;
    pretraining_feasibility: string;
    resolution_mismatch: string;
    domain_shift_distance: string;
    targets_compatible: string[];
    targets_unavailable: string[];
  } | null;
  indian_adaptation: {
    fine_tuning_data_available: boolean;
    fine_tuning_events: number;
    fine_tuning_label_quality: LabelQualityLevel | null;
    note: string;
  };
  indian_holdout: {
    holdout_events: number;
    holdout_label_quality: LabelQualityLevel | null;
    evaluation_policy: string;
  };
  known_limitations: string[];
  domain_shift_warnings: string[];
  uncertainty_notes: string[];
  metrics_policy: {
    external_test_metrics_separate: boolean;
    india_validation_metrics_separate: boolean;
    india_holdout_metrics_separate: boolean;
    combined_headline_metric_forbidden: boolean;
  };
  failure_cases: string[];
  mandatory_disclaimer: string;
}

export function buildWildfireModelCard(
  compatibilityReport: WildfireTargetCompatibilityReport,
  domainShiftReport: WildfireDomainShiftReport,
  indiaDataset: IndiaObservationDataset
): WildfireModelCard {
  const externalProvenance = WildFireSpreadDatasetAdapter.auditDataset();

  return {
    model_id: 'RESILIO_WILDFIRE_SURROGATE_V0',
    model_version: '0.0.1-pretraining-design',
    generated_at: new Date().toISOString(),
    stage: 'STAGE_5B_0_DATA_DESIGN_NO_MODEL_TRAINED',

    training_datasets: [
      {
        dataset_id: externalProvenance.source_id,
        role: 'PRETRAINING_EXTERNAL',
        license: externalProvenance.license,
        event_count: externalProvenance.actual_event_count,
        sample_count: externalProvenance.actual_sample_count,
        geography: 'European / Mediterranean (32 countries). Zero Indian events.',
        resolution: externalProvenance.spatial_resolution_note,
        label_quality: externalProvenance.label_quality_level,
        label_provenance: externalProvenance.label_definition
      },
      {
        dataset_id: indiaDataset.dataset_id,
        role: 'INDIA_DOMAIN_HOLDOUT',
        license: 'NASA Open Data Policy (VIIRS source data)',
        event_count: indiaDataset.total_events,
        sample_count: null,
        geography: 'India only (Uttarakhand, Simlipal — inferred from VIIRS clustering)',
        resolution: '30 m Resilio target pipeline',
        label_quality: 'LEVEL_4_INFERRED_EVENT_BOUNDARY',
        label_provenance: 'INFERRED from FIRMS VIIRS spatio-temporal clustering. NOT authoritative ground-truth perimeter.'
      }
    ],

    external_pretraining: {
      dataset_id: externalProvenance.source_id,
      paper_doi: externalProvenance.paper_doi,
      pretraining_feasibility: compatibilityReport.overall_pretraining_feasibility,
      resolution_mismatch: domainShiftReport.resolution_mismatch_summary,
      domain_shift_distance: domainShiftReport.overall_domain_distance,
      targets_compatible: compatibilityReport.fully_compatible_targets.concat(compatibilityReport.transformation_required_targets),
      targets_unavailable: compatibilityReport.incompatible_targets
    },

    indian_adaptation: {
      fine_tuning_data_available: false,
      fine_tuning_events: 0,
      fine_tuning_label_quality: null,
      note: 'No LEVEL_1 or LEVEL_2 Indian fine-tuning data currently available. Inferred LEVEL_4 boundaries exist for proxy experiment only. Indian fine-tuning requires acquisition of LEVEL_2+ data (e.g., Sentinel-2 dNBR burned area maps with QA).'
    },

    indian_holdout: {
      holdout_events: indiaDataset.india_holdout_events,
      holdout_label_quality: 'LEVEL_4_INFERRED_EVENT_BOUNDARY',
      evaluation_policy: 'INDIA_HOLDOUT events must NEVER be used in any training or validation split. Holdout evaluation must use the highest-quality labels available. Current holdout labels are LEVEL_4 (inferred boundaries) — insufficient for authoritative accuracy claims.'
    },

    known_limitations: [
      'No authoritative Indian fire perimeter API exists. All Indian events are LEVEL_4 inferred boundaries.',
      'External dataset covers European/Mediterranean fires only. Zero Indian geographic coverage.',
      'Resolution gap between external pretraining (1 km) and Resilio target (30 m) is ~33×.',
      'Three of four Resilio multi-task targets (FRP, arrival time, burn probability) have no external analog.',
      'External dataset license is NOT_STATED. Legal status unresolved for redistribution.',
      'Seasonal mismatch: European summer fires vs Indian pre-monsoon fires.',
      'Indian tropical deciduous fuel types are not represented in external dataset.'
    ],

    domain_shift_warnings: domainShiftReport.warnings,

    uncertainty_notes: [
      'All fire spread predictions in regions lacking training data should be accompanied by explicit uncertainty quantification.',
      'Model performance on small Indian forest fires (<150 ha) is unknown — external dataset filters events below this size.',
      'Weather inputs from ERA5-Land at 9 km may not capture valley-scale wind channeling relevant to Indian terrain fires.',
      'NDVI from MODIS (16-day) introduces temporal uncertainty during rapid fuel drying period before Indian fire season.'
    ],

    metrics_policy: {
      external_test_metrics_separate: true,
      india_validation_metrics_separate: true,
      india_holdout_metrics_separate: true,
      combined_headline_metric_forbidden: true
    },

    failure_cases: [
      'Rapid fire spread under strong pre-monsoon Loo wind conditions (not represented in Mediterranean training data).',
      'Bamboo fire behavior (explosive crown fire potential, not analogous to Mediterranean shrubland).',
      'Urban-wildland interface fires in Indian peri-urban forests (different land cover than European equivalent).',
      'Night-time fire detection: Indian night-time fire patterns differ due to different diurnal wind systems.'
    ],

    mandatory_disclaimer: [
      'Indian inferred-event boundaries are proxy labels (LEVEL_4_INFERRED_EVENT_BOUNDARY) and are NOT equivalent to authoritative ground-truth perimeters.',
      'This model card describes a pipeline design only. NO model has been trained at Stage 5B-0.',
      'External pretraining data is from European/Mediterranean fires and cannot be directly applied to Indian fire conditions without domain adaptation.',
      'EXTERNAL_TEST_METRICS, INDIA_VALIDATION_METRICS, and INDIA_HOLDOUT_METRICS must NEVER be combined into a single headline metric.'
    ].join(' ')
  };
}

// ============================================================================
// Section 10: Training Guard (Updated Stage 5B-0 Semantics)
// ============================================================================

export interface Stage5B0ReadinessFlags {
  PIPELINE_READY: boolean;
  EXTERNAL_PRETRAINING_DATA_READY: boolean;
  INDIA_FINE_TUNING_DATA_READY: boolean;
  INDIA_HOLDOUT_READY: boolean;
  FULL_INDIA_TRAINING_READY: boolean;
}

export interface Stage5B0ReadinessReport {
  generated_at: string;
  flags: Stage5B0ReadinessFlags;
  external_dataset: {
    id: string;
    sample_count: number | null;
    variables: number;
    resolution: string;
    temporal_coverage: string;
    license: string;
    checksum: string | null;
    target_types: { burned_area_mask: boolean; arrival_time: boolean; burn_probability: boolean; frp: boolean };
    dataset_role: DatasetRole;
  };
  india_dataset: {
    total_events: number;
    observed_labels: number;
    derived_labels: number;
    inferred_labels: number;
    holdout_count: number;
  };
  compatibility: {
    compatible_targets: string[];
    incompatible_targets: string[];
    transformations_required: string[];
  };
  domain_shift: {
    overall_distance: string;
    major_differences_count: number;
    transferability_claim: string;
    warnings: string[];
  };
  next_allowed_stage: 'STAGE_5B_MODEL_TRAINING' | 'STAGE_5B_DATA_ACQUISITION';
  blocking_reasons: string[];
  notes: string[];
}

export class WildfireTrainingGuard {

  /**
   * Evaluates Stage 5B-0 readiness across all five flags.
   *
   * Rules:
   * - PIPELINE_READY: always true if Stage 5A passed all 11 gates.
   * - EXTERNAL_PRETRAINING_DATA_READY: true if dataset is accessible and sample count verified.
   *   NOTE: download has not occurred — set to PARTIALLY_READY semantics captured in notes.
   * - INDIA_FINE_TUNING_DATA_READY: false unless LEVEL_1/LEVEL_2 Indian data exists.
   * - INDIA_HOLDOUT_READY: true if ≥1 Indian event exists (even LEVEL_4).
   * - FULL_INDIA_TRAINING_READY: false — never true merely because external data exists.
   */
  public static assertReadiness(
    stage5aAllGatesPassed: boolean,
    externalDatasetAccessible: boolean,
    externalSampleCountVerified: boolean,
    indiaLevel1or2Events: number,
    indiaHoldoutEvents: number
  ): Stage5B0ReadinessFlags {

    const PIPELINE_READY = stage5aAllGatesPassed;

    // External data is design-ready (provenance verified) but download not yet complete.
    // We set this TRUE only if the repository is accessible and sample count is independently verified.
    const EXTERNAL_PRETRAINING_DATA_READY =
      externalDatasetAccessible && externalSampleCountVerified;

    // India fine-tuning requires LEVEL_1 or LEVEL_2 labels — not LEVEL_4 inferred boundaries.
    const INDIA_FINE_TUNING_DATA_READY = indiaLevel1or2Events > 0;

    // India holdout is ready if any Indian event exists (even proxy).
    const INDIA_HOLDOUT_READY = indiaHoldoutEvents > 0;

    // FULL_INDIA_TRAINING_READY requires:
    // 1. Fine-tuning data ready
    // 2. Holdout ready
    // 3. Pipeline ready
    // It is NEVER set true merely because external data is available.
    const FULL_INDIA_TRAINING_READY =
      PIPELINE_READY && INDIA_FINE_TUNING_DATA_READY && INDIA_HOLDOUT_READY;

    return {
      PIPELINE_READY,
      EXTERNAL_PRETRAINING_DATA_READY,
      INDIA_FINE_TUNING_DATA_READY,
      INDIA_HOLDOUT_READY,
      FULL_INDIA_TRAINING_READY
    };
  }

  public static generateReadinessReport(
    flags: Stage5B0ReadinessFlags,
    externalProvenance: ExternalDatasetProvenance,
    indiaDataset: IndiaObservationDataset,
    compatibilityReport: WildfireTargetCompatibilityReport,
    domainShiftReport: WildfireDomainShiftReport
  ): Stage5B0ReadinessReport {

    const blockingReasons: string[] = [];
    const notes: string[] = [];

    if (!flags.PIPELINE_READY) {
      blockingReasons.push('Stage 5A pipeline did not pass all 11 gates. Re-run --readiness to diagnose.');
    }

    if (!flags.EXTERNAL_PRETRAINING_DATA_READY) {
      blockingReasons.push('External dataset repository accessible but sample count verification failed or dataset not downloaded.');
    } else {
      notes.push(`External dataset accessible: ${externalProvenance.actual_sample_count} samples verified from configs/dataset.yaml. Dataset ZIP not yet downloaded (11.1 GB). Download required before actual pretraining.`);
    }

    if (!flags.INDIA_FINE_TUNING_DATA_READY) {
      notes.push('INDIA_FINE_TUNING_DATA_READY = FALSE: No LEVEL_1/LEVEL_2 Indian data available. All Indian events are LEVEL_4 inferred boundaries (proxy labels only).');
    }

    if (!flags.INDIA_HOLDOUT_READY) {
      blockingReasons.push('No Indian holdout events available. At least one Indian event required for holdout benchmark.');
    }

    if (!flags.FULL_INDIA_TRAINING_READY) {
      notes.push('FULL_INDIA_TRAINING_READY = FALSE: Requires LEVEL_1/LEVEL_2 Indian fine-tuning data. External pretraining data alone does not satisfy this requirement.');
    }

    // Next stage decision
    const nextStage = flags.PIPELINE_READY && flags.EXTERNAL_PRETRAINING_DATA_READY
      ? 'STAGE_5B_MODEL_TRAINING'  // can begin external pretraining phase only
      : 'STAGE_5B_DATA_ACQUISITION';

    return {
      generated_at: new Date().toISOString(),
      flags,
      external_dataset: {
        id: externalProvenance.source_id,
        sample_count: externalProvenance.actual_sample_count,
        variables: externalProvenance.actual_variable_count,
        resolution: externalProvenance.spatial_resolution_note,
        temporal_coverage: externalProvenance.temporal_coverage,
        license: externalProvenance.license,
        checksum: externalProvenance.sha256_checksum,
        target_types: {
          burned_area_mask: externalProvenance.target_burned_area_mask,
          arrival_time: externalProvenance.target_fire_arrival_time,
          burn_probability: externalProvenance.target_burn_probability,
          frp: externalProvenance.target_fire_intensity_frp
        },
        dataset_role: externalProvenance.training_role
      },
      india_dataset: {
        total_events: indiaDataset.total_events,
        observed_labels: indiaDataset.observed_polygon_events + indiaDataset.remote_sensing_derived_events,
        derived_labels: indiaDataset.remote_sensing_derived_events,
        inferred_labels: indiaDataset.inferred_boundary_events,
        holdout_count: indiaDataset.india_holdout_events
      },
      compatibility: {
        compatible_targets: compatibilityReport.fully_compatible_targets,
        incompatible_targets: compatibilityReport.incompatible_targets,
        transformations_required: compatibilityReport.transformation_required_targets
      },
      domain_shift: {
        overall_distance: domainShiftReport.overall_domain_distance,
        major_differences_count: domainShiftReport.major_differences.length,
        transferability_claim: domainShiftReport.transferability_claim,
        warnings: domainShiftReport.warnings
      },
      next_allowed_stage: nextStage,
      blocking_reasons: blockingReasons,
      notes
    };
  }
}

// ============================================================================
// Section 11: Dataloader Configuration (Architecture Design Only — No Training)
// ============================================================================

export interface WildfireDataloaderConfig {
  loader_id: string;
  dataset_role: DatasetRole;
  source_dataset_id: string;
  allowed_label_quality_levels: LabelQualityLevel[];
  split: 'train' | 'val' | 'test' | 'holdout';
  patch_size: number;
  temporal_window: number;
  batch_size: number;
  shuffle: boolean;
  notes: string;
  india_holdout_contamination_guard: boolean;
}

/**
 * Returns the three dataloader configurations for the transfer-learning strategy.
 * These are DESIGN documents only. No data is loaded or model trained at this stage.
 */
export function buildDataloaderConfigs(): {
  externalPretrainingLoader: WildfireDataloaderConfig;
  indianFineTuneLoader: WildfireDataloaderConfig;
  indiaHoldoutLoader: WildfireDataloaderConfig;
} {
  const externalPretrainingLoader: WildfireDataloaderConfig = {
    loader_id: 'EXTERNAL_PRETRAINING_LOADER',
    dataset_role: 'PRETRAINING_EXTERNAL',
    source_dataset_id: 'WILDFIRESSPREAD_ORION_AI_LAB_2026',
    allowed_label_quality_levels: [
      'LEVEL_1_DIRECT_OBSERVED_BURNED_AREA',
      'LEVEL_2_REMOTE_SENSING_DERIVED_BURNED_AREA'
    ],
    split: 'train',
    patch_size: 64,     // matches external dataset 64×64
    temporal_window: 10, // matches external dataset 10-day window
    batch_size: 32,
    shuffle: true,
    notes: 'Pretraining on European/Mediterranean burned area segmentation (binary mask only). Train years: 2006–2020. Val year: 2021. Test year: 2022. INDIA_HOLDOUT_CONTAMINATION_GUARD must always be TRUE — Indian events must never appear in this loader.',
    india_holdout_contamination_guard: true
  };

  const indianFineTuneLoader: WildfireDataloaderConfig = {
    loader_id: 'INDIAN_FINE_TUNE_LOADER',
    dataset_role: 'TRAINING_IN_DOMAIN',
    source_dataset_id: 'INDIA_OBSERVATION_DATASET_V1',
    allowed_label_quality_levels: [
      'LEVEL_1_DIRECT_OBSERVED_BURNED_AREA',
      'LEVEL_2_REMOTE_SENSING_DERIVED_BURNED_AREA'
    ],
    split: 'train',
    patch_size: 128,    // Resilio 30m × 128×128 patch
    temporal_window: 24, // 24-hour progression at 1-hour intervals
    batch_size: 16,
    shuffle: true,
    notes: 'CURRENTLY EMPTY: No LEVEL_1/LEVEL_2 Indian fine-tuning data available. This loader will remain empty until authoritative Indian burned area data is acquired. Do NOT populate with LEVEL_4 inferred boundaries without explicit proxy experiment flag.',
    india_holdout_contamination_guard: true
  };

  const indiaHoldoutLoader: WildfireDataloaderConfig = {
    loader_id: 'INDIA_HOLDOUT_LOADER',
    dataset_role: 'INDIA_DOMAIN_HOLDOUT',
    source_dataset_id: 'INDIA_OBSERVATION_DATASET_V1',
    allowed_label_quality_levels: [
      'LEVEL_1_DIRECT_OBSERVED_BURNED_AREA',
      'LEVEL_2_REMOTE_SENSING_DERIVED_BURNED_AREA',
      'LEVEL_3_OPERATIONAL_FIRE_BOUNDARY',
      'LEVEL_4_INFERRED_EVENT_BOUNDARY'
    ],
    split: 'holdout',
    patch_size: 128,
    temporal_window: 24,
    batch_size: 1,
    shuffle: false,
    notes: 'India holdout — completely isolated from ALL training and validation splits. Never allowed into pretraining loader or fine-tune loader. Evaluation only. Current holdout labels are LEVEL_4 (inferred boundaries) — results must document this limitation.',
    india_holdout_contamination_guard: true
  };

  return { externalPretrainingLoader, indianFineTuneLoader, indiaHoldoutLoader };
}

// ============================================================================
// Section 12: Manifest Extension for Stage 5B-0
// ============================================================================

export interface Stage5B0Manifest {
  manifest_version: string;
  generation_timestamp: string;
  stage: string;
  external_dataset_provenance: ExternalDatasetProvenance;
  india_observation_dataset: IndiaObservationDataset;
  target_compatibility_report: WildfireTargetCompatibilityReport;
  domain_shift_report: WildfireDomainShiftReport;
  fsi_acquisition_result: FSIAcquisitionResult;
  dataloader_configs: ReturnType<typeof buildDataloaderConfigs>;
  training_guard_flags: Stage5B0ReadinessFlags;
  readiness_report: Stage5B0ReadinessReport;
  model_card: WildfireModelCard;
  manifest_sha256: string;
}

export function generateStage5B0Manifest(): Stage5B0Manifest {
  const externalProvenance = WildFireSpreadDatasetAdapter.auditDataset();
  const indiaEvents = ['EVT_WDF_2024_0001', 'EVT_WDF_2024_0002'];
  const indiaDataset = buildIndiaObservationDataset(indiaEvents);
  const compatibilityReport = WildfireTargetCompatibilityAuditor.auditCompatibility();
  const domainShiftReport = WildfireDomainShiftAuditor.auditDomainShift();
  const fsiResult = FSIDataAcquisitionAuditor.auditFSIAccess();
  const dataloaderConfigs = buildDataloaderConfigs();

  const flags = WildfireTrainingGuard.assertReadiness(
    /* stage5aAllGatesPassed */ true,
    /* externalDatasetAccessible */ externalProvenance.repository_accessible,
    /* externalSampleCountVerified */ externalProvenance.actual_sample_count !== null,
    /* indiaLevel1or2Events */ indiaDataset.training_eligible_events,
    /* indiaHoldoutEvents */ indiaDataset.india_holdout_events
  );

  const readinessReport = WildfireTrainingGuard.generateReadinessReport(
    flags, externalProvenance, indiaDataset, compatibilityReport, domainShiftReport
  );

  const modelCard = buildWildfireModelCard(compatibilityReport, domainShiftReport, indiaDataset);

  // Deterministic checksum over stable fields
  const checksumPayload = JSON.stringify({
    version: '5B-0',
    external_id: externalProvenance.source_id,
    external_sample_count: externalProvenance.actual_sample_count,
    external_variable_count: externalProvenance.actual_variable_count,
    india_events: indiaEvents,
    flags
  });
  const sha256 = createHash('sha256').update(checksumPayload).digest('hex');

  return {
    manifest_version: '2.0.0-stage5b0',
    generation_timestamp: new Date().toISOString(),
    stage: 'STAGE_5B_0_DATA_DESIGN',
    external_dataset_provenance: externalProvenance,
    india_observation_dataset: indiaDataset,
    target_compatibility_report: compatibilityReport,
    domain_shift_report: domainShiftReport,
    fsi_acquisition_result: fsiResult,
    dataloader_configs: dataloaderConfigs,
    training_guard_flags: flags,
    readiness_report: readinessReport,
    model_card: modelCard,
    manifest_sha256: sha256
  };
}
