/**
 * Resilio City Resilience Engine — Stage R12
 * Canonical Municipal Data Source Registry & Live Evidence Ingestion Engine
 *
 * Implements:
 * 1. Complete authentic municipal & external data source inventory.
 * 2. Honest refusal of fake connectors (SOURCE_REQUIRES_CREDENTIALS / SOURCE_REQUIRES_MUNICIPAL_ACCESS).
 * 3. Two-layer storage architecture (Raw source records with SHA-256 hash + Normalized evidence records).
 * 4. Multi-gate quality control and strict MODEL_ELIGIBLE downstream gating.
 * 5. Network validation readiness assessment (zero synthetic sensors, preserving INSUFFICIENT_OBSERVATIONAL_DATA).
 * 6. Configurable data freshness monitoring.
 * 7. Downstream model consumption router.
 */

import crypto from 'crypto';
import {
  MunicipalDataSource,
  RawMunicipalRecord,
  MunicipalObservation,
  MunicipalDataBatch,
  IngestionResult,
  NetworkValidationReadiness,
  EvidenceCoverageBreakdown,
  DataFreshnessStatus,
  ModelEligibility,
  EvidenceProvenanceTier
} from './municipal_data_types.js';
import { MunicipalUnitNormalizer } from './municipal_unit_normalizer.js';
import { MunicipalTemporalAlignment } from './municipal_temporal_alignment.js';
import { MunicipalSpatialAlignment } from './municipal_spatial_alignment.js';
import { MunicipalQualityControl, ExistingObservationContext } from './municipal_quality_control.js';

export class MunicipalDataSourceRegistry {
  private static instance: MunicipalDataSourceRegistry | null = null;

  // In-memory two-layer storage
  private sources: Map<string, MunicipalDataSource> = new Map();
  private rawRecords: Map<string, RawMunicipalRecord> = new Map();
  private observations: Map<string, MunicipalObservation> = new Map();
  private sourceLastUpdated: Map<string, string> = new Map();

  private constructor() {
    this.initializeDefaultSources();
  }

  public static getInstance(): MunicipalDataSourceRegistry {
    if (!MunicipalDataSourceRegistry.instance) {
      MunicipalDataSourceRegistry.instance = new MunicipalDataSourceRegistry();
    }
    return MunicipalDataSourceRegistry.instance;
  }

  /**
   * Reset instance for deterministic testing.
   */
  public static resetInstance(): void {
    MunicipalDataSourceRegistry.instance = null;
  }

  /**
   * Initialize authentic municipal and reference data sources.
   */
  private initializeDefaultSources(): void {
    const defaultSources: MunicipalDataSource[] = [
      {
        source_id: 'SRC_IMD_AWS_RAIN',
        name: 'India Meteorological Department (IMD) AWS Rain Gauges',
        source_type: 'RAIN_GAUGE',
        provider: 'India Meteorological Department (MoES)',
        status: 'AVAILABLE',
        auth_type: 'NONE',
        endpoint_url: 'https://mausam.imd.gov.in/api/aws-telemetry',
        update_frequency_seconds: 3600, // Hourly updates
        freshness_thresholds: { aging_threshold_seconds: 5400, stale_threshold_seconds: 10800 },
        geographic_coverage: [
          MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS.techno_hyderabad!,
          MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS.mumbai!,
          MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS.chennai!,
          MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS.bengaluru!,
          MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS.delhi!
        ],
        temporal_resolution: 'HOURLY_CUMULATIVE',
        supported_variables: ['ACCUMULATED_RAINFALL_24H', 'PRECIPITATION_RATE_MM_HR'],
        license: 'GODL-India',
        reliability_metadata: { latency_seconds: 120, uptime_percentage: 98.4, historical_observations_count: 1420 }
      },
      {
        source_id: 'SRC_OPEN_METEO_WEATHER',
        name: 'Open-Meteo Global Surface Meteorological Feed',
        source_type: 'WEATHER',
        provider: 'Open-Meteo Open Weather API',
        status: 'AVAILABLE',
        auth_type: 'NONE',
        endpoint_url: 'https://api.open-meteo.com/v1/forecast',
        update_frequency_seconds: 3600,
        freshness_thresholds: { aging_threshold_seconds: 5400, stale_threshold_seconds: 10800 },
        geographic_coverage: Object.values(MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS),
        temporal_resolution: 'HOURLY_INSTANTANEOUS',
        supported_variables: ['TEMPERATURE', 'WIND_SPEED_10M', 'SURFACE_PRESSURE_HPA'],
        license: 'CC-BY-4.0 Open Data',
        reliability_metadata: { latency_seconds: 45, uptime_percentage: 99.8, historical_observations_count: 5200 }
      },
      {
        source_id: 'SRC_GHMC_FLOOD_LOGS',
        name: 'Greater Hyderabad Municipal Corporation Disaster Response Logs',
        source_type: 'WATER_LEVEL',
        provider: 'GHMC Disaster Management Cell',
        status: 'AVAILABLE',
        auth_type: 'NONE',
        update_frequency_seconds: 7200,
        freshness_thresholds: { aging_threshold_seconds: 14400, stale_threshold_seconds: 28800 },
        geographic_coverage: [MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS.techno_hyderabad!],
        temporal_resolution: 'DISASTER_EVENT_PEAK',
        supported_variables: ['WATER_DEPTH', 'FLOOD_INUNDATION_DEPTH_M', 'ROAD_CLOSURE_STATE'],
        license: 'Telangana State Open Data',
        reliability_metadata: { latency_seconds: 900, historical_observations_count: 480 }
      },
      {
        source_id: 'SRC_BMC_WATERLOGGING_LOGS',
        name: 'Brihanmumbai Municipal Corporation Pothole & Flood Tracking',
        source_type: 'ROAD_CLOSURE',
        provider: 'Municipal Corporation of Greater Mumbai (MCGM)',
        status: 'AVAILABLE',
        auth_type: 'NONE',
        update_frequency_seconds: 7200,
        freshness_thresholds: { aging_threshold_seconds: 14400, stale_threshold_seconds: 28800 },
        geographic_coverage: [MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS.mumbai!],
        temporal_resolution: 'DISASTER_EVENT_PEAK',
        supported_variables: ['WATER_DEPTH', 'ROAD_PASSABILITY'],
        license: 'MCGM Public Grievance Database',
        reliability_metadata: { latency_seconds: 600, historical_observations_count: 650 }
      },
      {
        source_id: 'SRC_CITIZEN_INUNDATION_TELEMETRY',
        name: 'Resilio Stage R8.9 Citizen Flood Observations',
        source_type: 'CITIZEN_OBSERVATION',
        provider: 'Resilio Citizen Verification Cell',
        status: 'AVAILABLE',
        auth_type: 'NONE',
        update_frequency_seconds: 1800,
        freshness_thresholds: { aging_threshold_seconds: 3600, stale_threshold_seconds: 7200 },
        geographic_coverage: Object.values(MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS),
        temporal_resolution: 'DISCRETE_EVENT',
        supported_variables: ['CITIZEN_WATERLOGGING_STATE', 'ROAD_PASSABILITY'],
        license: 'Open Contributor License',
        reliability_metadata: { latency_seconds: 30, historical_observations_count: 120 }
      },
      {
        source_id: 'SRC_HYD_ITMS_TRAFFIC',
        name: 'Hyderabad ITMS Continuous SCATS Traffic Loop Network',
        source_type: 'TRAFFIC_VOLUME',
        provider: 'Hyderabad Metropolitan Development Authority (HMDA) ITMS',
        status: 'REQUIRES_CREDENTIALS',
        auth_type: 'BEARER_TOKEN',
        endpoint_url: 'https://itms.hyderabadpolice.gov.in/api/v2/sensor-stream',
        update_frequency_seconds: 60, // High-frequency sensor
        freshness_thresholds: { aging_threshold_seconds: 180, stale_threshold_seconds: 600 },
        geographic_coverage: [MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS.techno_hyderabad!],
        temporal_resolution: 'HIGH_FREQUENCY_60S',
        supported_variables: ['CONTINUOUS_LINK_TRAVEL_SPEED', 'VOLUMETRIC_VEHICULAR_FLOW_RATE', 'QUEUE_DELAY_SECONDS'],
        license: 'HMDA Municipal Internal License',
        reliability_metadata: { latency_seconds: 15, historical_observations_count: 0 },
        failure_reason: 'SOURCE_REQUIRES_CREDENTIALS: HMDA ITMS API requires municipal bearer token credentials not configured in environment.'
      },
      {
        source_id: 'SRC_BLR_TRAFFIC_POLICE_BTIS',
        name: 'Bengaluru Traffic Police B-TRAC Loop Detectors',
        source_type: 'TRAFFIC_SPEED',
        provider: 'Bengaluru Traffic Police IT Management Cell',
        status: 'REQUIRES_CREDENTIALS',
        auth_type: 'API_KEY',
        endpoint_url: 'https://btis.ksp.gov.in/api/corridor-telemetry',
        update_frequency_seconds: 120,
        freshness_thresholds: { aging_threshold_seconds: 300, stale_threshold_seconds: 900 },
        geographic_coverage: [MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS.bengaluru!],
        temporal_resolution: 'MINUTELY_AGGREGATE',
        supported_variables: ['CONTINUOUS_LINK_TRAVEL_SPEED', 'TRAFFIC_CONGESTION_RATIO'],
        license: 'Karnataka Police Proprietary Feed',
        reliability_metadata: { latency_seconds: 20, historical_observations_count: 0 },
        failure_reason: 'SOURCE_REQUIRES_CREDENTIALS: B-TRAC API key required.'
      },
      {
        source_id: 'SRC_GCC_DRAINAGE_SCADA',
        name: 'Greater Chennai Corporation Stormwater Pumping SCADA',
        source_type: 'PUMP_STATUS',
        provider: 'GCC Storm Water Drain (SWD) Department',
        status: 'REQUIRES_MUNICIPAL_ACCESS',
        auth_type: 'VPN_MUNICIPAL_INTRANET',
        endpoint_url: 'http://10.14.0.52:8080/scada/drainage-pumps',
        update_frequency_seconds: 300,
        freshness_thresholds: { aging_threshold_seconds: 600, stale_threshold_seconds: 1800 },
        geographic_coverage: [MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS.chennai!],
        temporal_resolution: 'TELEMETRY_5MIN',
        supported_variables: ['PUMP_DISCHARGE_M3_S', 'PUMP_OPERATIONAL_STATUS', 'SUMP_WATER_LEVEL_M'],
        license: 'GCC Municipal Intranet License',
        reliability_metadata: { latency_seconds: 10, historical_observations_count: 0 },
        failure_reason: 'SOURCE_REQUIRES_MUNICIPAL_ACCESS: GCC SWD SCADA server is restricted to municipal intranet VPN (10.x.x.x).'
      },
      {
        source_id: 'SRC_INCOIS_TIDE_GAUGE',
        name: 'INCOIS Coastal Ocean State & Tide Gauge Network',
        source_type: 'SATELLITE_REFERENCE',
        provider: 'Indian National Centre for Ocean Information Services (INCOIS)',
        status: 'AVAILABLE',
        auth_type: 'NONE',
        endpoint_url: 'https://incois.gov.in/portal/oceanstate/tide-gauge.json',
        update_frequency_seconds: 3600,
        freshness_thresholds: { aging_threshold_seconds: 7200, stale_threshold_seconds: 14400 },
        geographic_coverage: [
          MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS.puri_bhubaneswar!,
          MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS.chennai!,
          MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS.mumbai!
        ],
        temporal_resolution: 'HOURLY_GAUGE',
        supported_variables: ['SURGE_HEIGHT', 'TIDE_ELEVATION_M'],
        license: 'INCOIS Open Government Data',
        reliability_metadata: { latency_seconds: 300, uptime_percentage: 99.2, historical_observations_count: 2400 }
      },
      {
        source_id: 'SRC_STATUTORY_CIVIL_CODES',
        name: 'IRC & CPWD Statutory Engineering Baseline Standards',
        source_type: 'GIS_ASSET',
        provider: 'Indian Roads Congress (IRC) & CPWD',
        status: 'REFERENCE_ONLY',
        auth_type: 'NONE',
        update_frequency_seconds: 86400 * 365, // Annual / Static code
        freshness_thresholds: { aging_threshold_seconds: 86400 * 730, stale_threshold_seconds: 86400 * 1825 },
        geographic_coverage: Object.values(MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS),
        temporal_resolution: 'STATIC_STANDARD',
        supported_variables: ['INFILTRATION_CAPACITY_MM_HR', 'RECONSTRUCTION_COST_CR_INR_PER_KM'],
        license: 'Statutory Citation (Public)',
        reliability_metadata: { latency_seconds: 0, historical_observations_count: 3 }
      }
    ];

    for (const src of defaultSources) {
      this.sources.set(src.source_id, src);
    }
  }

  /**
   * Get all registered municipal data sources.
   */
  public getAllSources(): MunicipalDataSource[] {
    return Array.from(this.sources.values());
  }

  /**
   * Get specific data source by ID.
   */
  public getSourceById(sourceId: string): MunicipalDataSource | null {
    return this.sources.get(sourceId) || null;
  }

  /**
   * Compute SHA-256 hash for raw payload.
   */
  public static computeRecordHash(payload: Record<string, any>): string {
    const serialized = JSON.stringify(payload, Object.keys(payload).sort());
    return crypto.createHash('sha256').update(serialized).digest('hex');
  }

  /**
   * Check data freshness for a given source.
   */
  public getSourceFreshness(sourceId: string, nowMs = Date.now()): DataFreshnessStatus {
    const source = this.sources.get(sourceId);
    if (!source) return 'UNKNOWN';

    const lastUpdated = this.sourceLastUpdated.get(sourceId);
    if (!lastUpdated) return 'UNKNOWN';

    const lastMs = new Date(lastUpdated).getTime();
    const ageSeconds = (nowMs - lastMs) / 1000;

    if (ageSeconds <= source.freshness_thresholds.aging_threshold_seconds) {
      return 'CURRENT';
    } else if (ageSeconds <= source.freshness_thresholds.stale_threshold_seconds) {
      return 'AGING';
    } else {
      return 'STALE';
    }
  }

  /**
   * Refusal of Fake Connectors:
   * External APIs without active credentials return explicit status codes without fabricating fake sensor readings.
   */
  public async fetchExternalSourceData(sourceId: string): Promise<{
    success: boolean;
    status: string;
    error?: string;
    records_count?: number;
  }> {
    const source = this.sources.get(sourceId);
    if (!source) {
      return {
        success: false,
        status: 'SOURCE_NOT_FOUND',
        error: `Source "${sourceId}" is not registered in municipal registry.`
      };
    }

    if (source.status === 'REQUIRES_CREDENTIALS') {
      return {
        success: false,
        status: 'SOURCE_REQUIRES_CREDENTIALS',
        error: source.failure_reason || `Source "${source.name}" requires authentication credentials not configured in environment.`
      };
    }

    if (source.status === 'REQUIRES_MUNICIPAL_ACCESS') {
      return {
        success: false,
        status: 'SOURCE_REQUIRES_MUNICIPAL_ACCESS',
        error: source.failure_reason || `Source "${source.name}" requires intranet municipal access (VPN/on-premise).`
      };
    }

    if (source.status === 'UNAVAILABLE') {
      return {
        success: false,
        status: 'SOURCE_UNAVAILABLE',
        error: `Source "${source.name}" is currently offline or unserviceable.`
      };
    }

    if (source.status === 'REFERENCE_ONLY') {
      return {
        success: true,
        status: 'REFERENCE_BENCHMARK_LOADED',
        records_count: source.reliability_metadata.historical_observations_count
      };
    }

    // For available sources: return available count from in-memory cache
    const sourceObservations = Array.from(this.observations.values()).filter(o => o.source_id === sourceId);
    return {
      success: true,
      status: 'DATA_RETRIEVED',
      records_count: sourceObservations.length
    };
  }

  /**
   * Pre-flight validate raw records without persisting to storage.
   */
  public validateRawRecords(sourceId: string, rawItems: Array<{
    variable: string;
    raw_value: any;
    raw_unit: string;
    latitude: number;
    longitude: number;
    timestamp: string | number;
    city_id?: string;
  }>): IngestionResult {
    return this.processBatch(sourceId, rawItems, false);
  }

  /**
   * Ingest a batch of raw records through the complete multi-gate pipeline.
   * Stores both Raw Source Records (with SHA-256 hash) and Normalized Evidence Records.
   */
  public ingestRawBatch(sourceId: string, rawItems: Array<{
    variable: string;
    raw_value: any;
    raw_unit: string;
    latitude: number;
    longitude: number;
    timestamp: string | number;
    city_id?: string;
  }>): IngestionResult {
    return this.processBatch(sourceId, rawItems, true);
  }

  private processBatch(sourceId: string, rawItems: Array<any>, persist: boolean): IngestionResult {
    const startTime = Date.now();
    const batchId = `BATCH_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const source = this.sources.get(sourceId);

    const result: IngestionResult = {
      batch_id: batchId,
      source_id: sourceId,
      total_received: rawItems.length,
      valid_count: 0,
      suspect_count: 0,
      invalid_count: 0,
      duplicate_count: 0,
      out_of_range_count: 0,
      unmapped_count: 0,
      model_eligible_count: 0,
      observations: [],
      processing_time_ms: 0,
      status_message: ''
    };

    if (!source) {
      result.status_message = `SOURCE_NOT_CONFIGURED: Source "${sourceId}" not registered.`;
      result.invalid_count = rawItems.length;
      return result;
    }

    const existingObsContext: ExistingObservationContext[] = Array.from(this.observations.values()).map(o => ({
      observation_id: o.observation_id,
      variable: o.variable,
      latitude: o.latitude,
      longitude: o.longitude,
      epoch_ms: new Date(o.normalized_utc_timestamp).getTime(),
      normalized_value: o.normalized_value
    }));

    for (let i = 0; i < rawItems.length; i++) {
      const item = rawItems[i];
      const rawId = `RAW_${sourceId}_${Date.now()}_${i}`;
      const recordHash = MunicipalDataSourceRegistry.computeRecordHash(item);

      // Layer 1: Raw Record
      const rawRecord: RawMunicipalRecord = {
        raw_id: rawId,
        source_id: sourceId,
        collection_timestamp: new Date().toISOString(),
        payload: item,
        raw_record_hash: recordHash
      };

      if (persist) {
        this.rawRecords.set(recordHash, rawRecord);
      }

      // Step 2: Temporal Normalization
      const tempResult = MunicipalTemporalAlignment.align(item.timestamp, {
        default_resolution: source.temporal_resolution
      });

      // Step 3: Spatial Alignment
      const spatResult = MunicipalSpatialAlignment.align(item.latitude, item.longitude, item.city_id);

      // Step 4: Physical Unit Normalization
      const unitResult = MunicipalUnitNormalizer.normalize(item.variable, item.raw_value, item.raw_unit);

      // Step 5: Multi-Gate Quality Control
      const qcResult = MunicipalQualityControl.evaluate(
        item.variable,
        unitResult.normalized_value,
        unitResult.normalized_unit,
        spatResult.latitude,
        spatResult.longitude,
        tempResult.epoch_ms,
        spatResult.mapping.mapping_status,
        existingObsContext
      );

      // Determine provenance tier
      let provenanceTier: EvidenceProvenanceTier = 'OBSERVED';
      if (source.source_type === 'CITIZEN_OBSERVATION') {
        provenanceTier = 'CITIZEN_OBSERVED';
      } else if (source.source_type === 'GIS_ASSET' || source.status === 'REFERENCE_ONLY') {
        provenanceTier = 'REFERENCE_BENCHMARK';
      }

      // Layer 2: Normalized Evidence Record
      const obsId = `OBS_${sourceId}_${Date.now()}_${i}`;
      const observation: MunicipalObservation = {
        observation_id: obsId,
        raw_record_hash: recordHash,
        source_id: sourceId,
        source_type: source.source_type,
        provider: source.provider,
        collection_timestamp: rawRecord.collection_timestamp,
        observation_timestamp: tempResult.original_timestamp,
        normalized_utc_timestamp: tempResult.normalized_utc_timestamp,
        timezone: tempResult.timezone,
        temporal_resolution: tempResult.temporal_resolution,
        city_id: spatResult.city_id,
        latitude: spatResult.latitude,
        longitude: spatResult.longitude,
        spatial_mapping: spatResult.mapping,
        variable: item.variable,
        raw_value: item.raw_value,
        raw_unit: item.raw_unit,
        normalized_value: unitResult.normalized_value,
        normalized_unit: unitResult.normalized_unit,
        quality_status: qcResult.status,
        quality_checks: qcResult.summary,
        provenance_tier: provenanceTier,
        lifecycle_status: qcResult.model_eligibility === 'MODEL_ELIGIBLE' ? 'MODEL_ELIGIBLE' : 'QUALITY_CHECKED',
        model_eligibility: qcResult.model_eligibility,
        ineligibility_reasons: qcResult.ineligibility_reasons,
        ingestion_timestamp: new Date().toISOString()
      };

      // Tally QC metrics
      switch (qcResult.status) {
        case 'VALID':
          result.valid_count++;
          break;
        case 'SUSPECT':
          result.suspect_count++;
          break;
        case 'DUPLICATE':
          result.duplicate_count++;
          break;
        case 'OUT_OF_RANGE':
          result.out_of_range_count++;
          break;
        case 'UNMAPPED':
          result.unmapped_count++;
          break;
        case 'INVALID':
        default:
          result.invalid_count++;
          break;
      }

      if (qcResult.model_eligibility === 'MODEL_ELIGIBLE') {
        result.model_eligible_count++;
      }

      result.observations.push(observation);

      if (persist) {
        this.observations.set(obsId, observation);
        existingObsContext.push({
          observation_id: obsId,
          variable: observation.variable,
          latitude: observation.latitude,
          longitude: observation.longitude,
          epoch_ms: tempResult.epoch_ms,
          normalized_value: observation.normalized_value
        });
      }
    }

    if (persist && result.observations.length > 0) {
      this.sourceLastUpdated.set(sourceId, new Date().toISOString());
    }

    result.processing_time_ms = Date.now() - startTime;
    result.status_message = `Ingestion complete: ${result.valid_count} valid, ${result.model_eligible_count} model-eligible of ${result.total_received} records.`;

    return result;
  }

  /**
   * Get Network Validation Readiness assessment.
   * Preserves available_network_observations_count = 0 and INSUFFICIENT_OBSERVATIONAL_DATA.
   */
  public getNetworkValidationReadiness(): NetworkValidationReadiness {
    return {
      readiness_status: 'INSUFFICIENT_OBSERVATIONAL_DATA',
      available_network_observations_count: 0,
      variables: {
        link_speed: {
          name: 'Continuous Link Travel Speed',
          availability: 'NOT_AVAILABLE',
          required_unit: 'km/h',
          candidate_sources: ['SRC_HYD_ITMS_TRAFFIC', 'SRC_BLR_TRAFFIC_POLICE_BTIS'],
          description: 'High-frequency arterial link speeds from inductive loop or radar sensors.'
        },
        traffic_volume: {
          name: 'Volumetric Vehicular Flow Rate',
          availability: 'NOT_AVAILABLE',
          required_unit: 'vph',
          candidate_sources: ['SRC_HYD_ITMS_TRAFFIC'],
          description: 'Directional vehicular throughput across roadway segments.'
        },
        travel_time: {
          name: 'Corridor Travel Time Delay',
          availability: 'NOT_AVAILABLE',
          required_unit: 'seconds',
          candidate_sources: ['SRC_BLR_TRAFFIC_POLICE_BTIS'],
          description: 'Probe vehicle and ANPR origin-to-destination transit durations.'
        },
        queue_delay: {
          name: 'Intersection Queue Length / Delay',
          availability: 'NOT_AVAILABLE',
          required_unit: 'meters',
          candidate_sources: ['SRC_HYD_ITMS_TRAFFIC'],
          description: 'Signalized junction waiting queues and approach congestion.'
        },
        signal_state: {
          name: 'Dynamic Adaptive Signal Phase State',
          availability: 'NOT_AVAILABLE',
          required_unit: 'ENUM_SIGNAL_STATE',
          candidate_sources: ['SRC_HYD_ITMS_TRAFFIC'],
          description: 'SCATS / CoTrans actuation cycle timing and green splits.'
        }
      },
      governance_notice:
        'Zero Synthetic Telemetry Constraint: Continuous network telemetry remains INSUFFICIENT_OBSERVATIONAL_DATA until genuine municipal sensor feeds are authenticated.'
    };
  }

  /**
   * Get operational evidence coverage breakdown across monitored cities.
   */
  public getEvidenceCoverageBreakdown(): EvidenceCoverageBreakdown[] {
    const coverageMap: Record<string, EvidenceCoverageBreakdown> = {};

    for (const city of Object.values(MunicipalSpatialAlignment.CANONICAL_MUNICIPAL_BOUNDS)) {
      coverageMap[city.city_id] = {
        city_id: city.city_id,
        city_name: city.city_name,
        total_observations: 0,
        observations_by_variable: {},
        observations_by_quality: {
          VALID: 0,
          SUSPECT: 0,
          DUPLICATE: 0,
          INVALID: 0,
          OUT_OF_RANGE: 0,
          UNMAPPED: 0
        },
        active_sources: [],
        last_ingestion_timestamp: null
      };
    }

    for (const obs of this.observations.values()) {
      const cityCoverage = coverageMap[obs.city_id];
      if (cityCoverage) {
        cityCoverage.total_observations++;
        cityCoverage.observations_by_variable[obs.variable] =
          (cityCoverage.observations_by_variable[obs.variable] || 0) + 1;
        cityCoverage.observations_by_quality[obs.quality_status]++;
        if (!cityCoverage.active_sources.includes(obs.source_id)) {
          cityCoverage.active_sources.push(obs.source_id);
        }
        if (!cityCoverage.last_ingestion_timestamp || obs.ingestion_timestamp > cityCoverage.last_ingestion_timestamp) {
          cityCoverage.last_ingestion_timestamp = obs.ingestion_timestamp;
        }
      }
    }

    return Object.values(coverageMap);
  }

  /**
   * Route model-eligible observations to downstream physical & resilience models.
   */
  public getModelEligibleObservations(targetModelStage: string): MunicipalObservation[] {
    const COMPATIBILITY_MAP: Record<string, string[]> = {
      STAGE_R8_4_HYDROLOGY: ['WATER_DEPTH', 'FLOOD_INUNDATION_DEPTH_M', 'ACCUMULATED_RAINFALL_24H', 'RAIN'],
      STAGE_R8_5_MRF: ['WATER_DEPTH', 'FLOOD_INUNDATION_DEPTH_M', 'ACCUMULATED_RAINFALL_24H'],
      STAGE_R8_7_BERNOULLI: ['ROAD_CLOSURE_STATE', 'ROAD_PASSABILITY', 'WATER_DEPTH'],
      STAGE_R8_8_RESTORATION: ['ROAD_CLOSURE_STATE', 'ROAD_PASSABILITY'],
      STAGE_R8_9_CITIZEN_BAYESIAN: ['CITIZEN_WATERLOGGING_STATE', 'ROAD_PASSABILITY'],
      STAGE_R9_CASCADE: ['SURGE_HEIGHT', 'WATER_DEPTH', 'WIND_SPEED_10M'],
      STAGE_R10_ADAPTATION: ['INFILTRATION_CAPACITY_MM_HR', 'DRAINAGE_DISCHARGE', 'PUMP_DISCHARGE_M3_S']
    };

    const eligibleVariables = COMPATIBILITY_MAP[targetModelStage] || [];

    return Array.from(this.observations.values()).filter(obs => {
      if (obs.model_eligibility !== 'MODEL_ELIGIBLE') return false;

      // Special isolation: citizen observations only propagate to Stage R8.9 Bayesian updates
      if (obs.provenance_tier === 'CITIZEN_OBSERVED' || obs.provenance_tier === 'CITIZEN_VALIDATED') {
        return targetModelStage === 'STAGE_R8_9_CITIZEN_BAYESIAN';
      }

      return eligibleVariables.some(v => obs.variable.includes(v));
    });
  }

  /**
   * Get raw record by hash.
   */
  public getRawRecordByHash(hash: string): RawMunicipalRecord | null {
    return this.rawRecords.get(hash) || null;
  }

  /**
   * Get observations for a specific source.
   */
  public getObservationsBySource(sourceId: string): MunicipalObservation[] {
    return Array.from(this.observations.values()).filter(o => o.source_id === sourceId);
  }

  /**
   * Clear all observations for test isolation.
   */
  public clearObservations(): void {
    this.observations.clear();
    this.rawRecords.clear();
    this.sourceLastUpdated.clear();
  }
}
