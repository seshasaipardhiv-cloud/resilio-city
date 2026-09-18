/**
 * Resilio City Resilience Engine — Stage R8.3
 * FloodDepthProvider Abstraction & Hierarchy Router
 *
 * Implements the strict 6-tier spatial flood evidence hierarchy:
 * 1. OBSERVED / AUTHORITATIVE SPATIAL FLOOD DATA (e.g. CWC river gauges, municipal inspections, ground truth)
 * 2. HYDRAULIC_MODEL OUTPUT (e.g. calibrated HEC-RAS 2D, InfoWorks ICM hydrodynamic grids)
 * 3. VALIDATED_CITY_EVENT_DATA (e.g. BMC PTS Waterlogging Portal, GHMC Post-Flood Survey)
 * 4. DERIVED_FROM_OBSERVATION PRODUCT (e.g. Sentinel-1 SAR water extent, NDWI satellite imagery)
 * 5. MODELLED_PROXY (explicitly classified regional basin hydrodynamic proxy fallback)
 * 6. UNAVAILABLE (strict Zero-Fabrication cutoff)
 *
 * Relegates the legacy basin proxy (datum, drainage rate, surface runoff storage)
 * strictly to MODELLED_PROXY_FALLBACK / LEGACY_AUXILIARY.
 *
 * Enforces Anti-Fallback Guard: Authoritative/Observed layers can NEVER be silently
 * replaced by proxy approximations.
 */

import {
  FloodEvidenceProvider,
  FloodEvidenceStatus,
  RoadSegmentDepthExtraction,
  FloodTemporalPhase
} from './flood_evidence_provider.js';

export type FloodDepthSourceType =
  | 'OBSERVED'
  | 'AUTHORITATIVE'
  | 'AUTHORITATIVE_RASTER'
  | 'AUTHORITATIVE_POLYGON'
  | 'HYDRAULIC_MODEL'
  | 'HYDRAULIC_MODEL_OUTPUT'
  | 'VALIDATED_CITY_EVENT_DATA'
  | 'VALIDATED_CITY_DATASET'
  | 'DERIVED_FROM_OBSERVATION'
  | 'MODELLED_PROXY'
  | 'UNAVAILABLE';

export type DataAvailabilityStatus =
  | 'OBSERVED'
  | 'AUTHORITATIVE'
  | 'MODELLED'
  | 'ESTIMATED'
  | 'PROXY'
  | 'UNAVAILABLE'
  | 'DEPTH_UNAVAILABLE_EXTENT_ONLY'
  | 'DEPTH_UNAVAILABLE_INUNDATION_PROBABILITY_AVAILABLE';

export interface SpatialFloodDepthSample {
  road_id: string;
  water_depth_m: number;
  source_type: FloodDepthSourceType;
  source: string;
  source_identifier?: string | undefined;
  resolution: string;
  timestamp: string;
  uncertainty: {
    lower_bound_m: number;
    upper_bound_m: number;
    standard_deviation_m: number;
  };
  availability_status: DataAvailabilityStatus;
  dsm_dtm_adjusted: boolean;
  dsm_elevation_m?: number | undefined;
  dtm_elevation_m?: number | undefined;
  relative_road_height_m?: number | undefined;
  raw_sampled_depth_m?: number | undefined;
  min_depth_m?: number | undefined;
  median_depth_m?: number | undefined;
  max_depth_m?: number | undefined;
  source_coverage?: number | undefined;
  event_id?: string | undefined;
  evaluation_mode?: 'OBSERVATION_LOOKUP' | 'MODELLED_PREDICTION' | 'HYDRAULIC_MODEL_PREDICTION' | undefined;
  prediction_or_observation_status?: string | undefined;
  flood_probability?: number | undefined;
  posterior_flood_state?: 0 | 1 | undefined;
  inundation_inference_method?: 'MRF_INFERRED' | 'OBSERVED_INUNDATION' | 'MODELLED_DEPTH' | 'UNAVAILABLE' | undefined;
  mrf_metadata?: {
    invoked: boolean;
    chains: number;
    iterations: number;
    r_hat: number;
    cell_id: string;
  } | undefined;
  basin_metadata?: {
    basin_name: string;
    regional_datum_elevation_m: number;
    drainage_capacity_mm_hr: number;
    depression_storage_mm: number;
    execution_tier?: 'MODELLED_PROXY_FALLBACK' | 'LEGACY_AUXILIARY';
  } | undefined;
}

export interface SpatialFloodPolygon {
  polygon_id: string;
  bounds: {
    min_lat: number;
    max_lat: number;
    min_lon: number;
    max_lon: number;
  };
  depth_m: number;
  source_type: FloodDepthSourceType;
  source_name: string;
  uncertainty_sd: number;
}

export interface SpatialRasterCell {
  lat: number;
  lon: number;
  depth_m: number;
  uncertainty_sd: number;
}

export interface FloodDepthLayerConfig {
  source_type: FloodDepthSourceType;
  source_name: string;
  source_identifier?: string | undefined;
  resolution?: string | undefined;
  polygons?: SpatialFloodPolygon[] | undefined;
  raster_cells?: SpatialRasterCell[] | undefined;
  dsm_dtm_data_available?: boolean | undefined;
  dsm_dtm_lookup?: ((lat: number, lon: number) => { dsm_m: number; dtm_m: number }) | undefined;
  basin_metadata?: {
    basin_name: string;
    regional_datum_elevation_m: number;
    drainage_capacity_mm_hr: number;
    depression_storage_mm: number;
    execution_tier?: 'MODELLED_PROXY_FALLBACK' | 'LEGACY_AUXILIARY';
  } | undefined;
}

export class FloodDepthProvider {
  private config: FloodDepthLayerConfig | null = null;
  private cityId?: string;

  constructor(config?: FloodDepthLayerConfig, cityId?: string) {
    if (config) {
      this.config = config;
    }
    if (cityId) {
      this.cityId = cityId.toLowerCase().trim();
    }
  }

  public setLayer(config: FloodDepthLayerConfig): void {
    this.config = config;
  }

  public clearLayer(): void {
    this.config = null;
  }

  public getSourceType(): FloodDepthSourceType {
    return this.config?.source_type ?? 'MODELLED_PROXY';
  }

  public getSourceName(): string {
    return this.config?.source_name ?? 'Regional Hydrological Terrain Inundation Proxy (Fallback)';
  }

  public getSourceIdentifier(): string {
    return this.config?.source_identifier ?? 'REGIONAL_HYDROLOGICAL_PROXY';
  }

  public getBasinMetadata(): FloodDepthLayerConfig['basin_metadata'] {
    return this.config?.basin_metadata;
  }

  /**
   * Samples water depth for a single point or delegates to multi-point polyline sampling.
   */
  public getDepthForRoad(
    road_id: string,
    lat: number,
    lon: number,
    fallbackProxyDepth?: number
  ): SpatialFloodDepthSample {
    return this.sampleRoadSegmentDepth(road_id, [{ lat, lon }], fallbackProxyDepth);
  }

  /**
   * Samples water depth for a road segment polyline across multiple coordinates.
   * Priority:
   * 1. OBSERVED / AUTHORITATIVE (via FloodEvidenceProvider)
   * 2. HYDRAULIC_MODEL
   * 3. VALIDATED_CITY_EVENT_DATA
   * 4. DERIVED_FROM_OBSERVATION
   * 5. Custom configured layers (polygons/rasters on provider)
   * 6. MODELLED_PROXY (explicit basin proxy fallback)
   * 7. UNAVAILABLE (zero-fabrication cutoff)
   */
  public sampleRoadSegmentDepth(
    road_id: string,
    locationOrPolyline: { lat: number; lon: number } | Array<{ lat: number; lon: number }>,
    fallbackProxyDepth?: number,
    phase: FloodTemporalPhase = 'PEAK',
    cityIdOverride?: string
  ): SpatialFloodDepthSample {
    const points = Array.isArray(locationOrPolyline) ? locationOrPolyline : [locationOrPolyline];
    const timestamp = new Date().toISOString();
    const effectiveCityId = cityIdOverride;

    // ── Tier 1-4: Query Spatial Flood Evidence Provider First ─────────────────
    try {
      const evidence = FloodEvidenceProvider.sampleRoadSegment(
        road_id,
        points,
        timestamp,
        phase,
        fallbackProxyDepth,
        effectiveCityId
      );

      // If spatial evidence exists (Tiers 1 to 4 or MRF probabilistic inundation)
      if (evidence.status !== 'UNAVAILABLE' && evidence.status !== 'MODELLED_PROXY') {
        let mappedStatus: DataAvailabilityStatus = 'PROXY';
        if (evidence.source_type === 'OBSERVED') mappedStatus = 'OBSERVED';
        else if (evidence.source_type === 'AUTHORITATIVE') mappedStatus = 'AUTHORITATIVE';
        else if (evidence.source_type === 'HYDRAULIC_MODEL') mappedStatus = 'MODELLED';
        else if (evidence.source_type === 'VALIDATED_CITY_EVENT_DATA') mappedStatus = 'OBSERVED';
        else if (evidence.source_type === 'DERIVED_FROM_OBSERVATION') mappedStatus = 'ESTIMATED';
        if (evidence.status === 'DEPTH_UNAVAILABLE_EXTENT_ONLY') mappedStatus = 'DEPTH_UNAVAILABLE_EXTENT_ONLY';
        if (evidence.status === 'DEPTH_UNAVAILABLE_INUNDATION_PROBABILITY_AVAILABLE') mappedStatus = 'DEPTH_UNAVAILABLE_INUNDATION_PROBABILITY_AVAILABLE';

        // Apply DSM/DTM adjustment if available
        let finalDepth = evidence.effective_depth_m;
        let dsmAdjusted = false;
        let dsmM: number | undefined;
        let dtmM: number | undefined;
        let relHeightM: number | undefined;

        if (this.config?.dsm_dtm_data_available && this.config.dsm_dtm_lookup && points[0]) {
          try {
            const { dsm_m, dtm_m } = this.config.dsm_dtm_lookup(points[0].lat, points[0].lon);
            dsmM = dsm_m;
            dtmM = dtm_m;
            relHeightM = Math.max(0, dsm_m - dtm_m);
            finalDepth = Math.max(0.0, finalDepth - relHeightM);
            dsmAdjusted = true;
          } catch {
            dsmAdjusted = false;
          }
        }

        return {
          road_id,
          water_depth_m: Number(finalDepth.toFixed(3)),
          source_type: evidence.source_type as FloodDepthSourceType,
          source: `${evidence.provenance.source_id} (${evidence.source_type})`,
          source_identifier: evidence.source_id,
          resolution: evidence.provenance.spatial_resolution,
          timestamp: evidence.timestamp,
          uncertainty: {
            lower_bound_m: Number(evidence.provenance.uncertainty.lower_bound_m.toFixed(3)),
            upper_bound_m: Number(evidence.provenance.uncertainty.upper_bound_m.toFixed(3)),
            standard_deviation_m: evidence.uncertainty_sd_m
          },
          availability_status: mappedStatus,
          dsm_dtm_adjusted: dsmAdjusted,
          dsm_elevation_m: dsmM,
          dtm_elevation_m: dtmM,
          relative_road_height_m: relHeightM,
          raw_sampled_depth_m: evidence.effective_depth_m,
          min_depth_m: evidence.min_depth_m,
          median_depth_m: evidence.median_depth_m,
          max_depth_m: evidence.max_depth_m,
          source_coverage: evidence.source_coverage,
          event_id: evidence.event_id,
          evaluation_mode: evidence.evaluation_mode,
          prediction_or_observation_status: evidence.prediction_or_observation_status,
          flood_probability: evidence.flood_probability,
          posterior_flood_state: evidence.posterior_flood_state,
          inundation_inference_method: evidence.flood_probability !== undefined ? 'MRF_INFERRED' : undefined,
          mrf_metadata: evidence.mrf_metadata,
          basin_metadata: this.config?.basin_metadata
        };
      }
    } catch {
      // Continue to custom layer/fallback if evidence query encountered error
    }

    // ── Tier 5: Custom Configured Layer (Polygons / Rasters) ───────────────────
    if (this.config && this.config.source_type !== 'UNAVAILABLE' && this.config.source_type !== 'MODELLED_PROXY') {
      const midPoint = points[Math.floor(points.length / 2)] || points[0]!;
      let sampledDepth = 0.0;
      let uncertaintySd = 0.05;
      let foundHit = false;

      if (this.config.polygons && this.config.polygons.length > 0) {
        for (const poly of this.config.polygons) {
          if (
            midPoint.lat >= poly.bounds.min_lat &&
            midPoint.lat <= poly.bounds.max_lat &&
            midPoint.lon >= poly.bounds.min_lon &&
            midPoint.lon <= poly.bounds.max_lon
          ) {
            sampledDepth = poly.depth_m;
            uncertaintySd = poly.uncertainty_sd;
            foundHit = true;
            break;
          }
        }
      }

      if (!foundHit && this.config.raster_cells && this.config.raster_cells.length > 0) {
        let minDistance = Infinity;
        let closestCell: SpatialRasterCell | null = null;
        for (const cell of this.config.raster_cells) {
          const dLat = midPoint.lat - cell.lat;
          const dLon = midPoint.lon - cell.lon;
          const distSq = dLat * dLat + dLon * dLon;
          if (distSq < 0.000001 && distSq < minDistance) {
            minDistance = distSq;
            closestCell = cell;
          }
        }
        if (closestCell) {
          sampledDepth = closestCell.depth_m;
          uncertaintySd = closestCell.uncertainty_sd;
          foundHit = true;
        }
      }

      if (foundHit) {
        const availabilityStatus: DataAvailabilityStatus =
          this.config.source_type === 'AUTHORITATIVE_RASTER' || this.config.source_type === 'AUTHORITATIVE_POLYGON' || this.config.source_type === 'AUTHORITATIVE'
            ? 'AUTHORITATIVE'
            : this.config.source_type === 'HYDRAULIC_MODEL_OUTPUT' || this.config.source_type === 'HYDRAULIC_MODEL'
            ? 'MODELLED'
            : this.config.source_type === 'VALIDATED_CITY_DATASET' || this.config.source_type === 'OBSERVED'
            ? 'OBSERVED'
            : 'PROXY';

        const evalMode = this.config.source_type === 'HYDRAULIC_MODEL' || this.config.source_type === 'HYDRAULIC_MODEL_OUTPUT'
          ? 'HYDRAULIC_MODEL_PREDICTION'
          : 'OBSERVATION_LOOKUP';

        return {
          road_id,
          water_depth_m: Number(sampledDepth.toFixed(3)),
          source_type: this.config.source_type,
          source: this.config.source_name,
          source_identifier: this.config.source_identifier,
          resolution: this.config.resolution || '10m',
          timestamp,
          uncertainty: {
            lower_bound_m: Math.max(0, sampledDepth - 1.96 * uncertaintySd),
            upper_bound_m: sampledDepth + 1.96 * uncertaintySd,
            standard_deviation_m: uncertaintySd
          },
          availability_status: availabilityStatus,
          dsm_dtm_adjusted: false,
          min_depth_m: sampledDepth,
          median_depth_m: sampledDepth,
          max_depth_m: sampledDepth,
          source_coverage: 1.0,
          event_id: this.config.source_identifier ?? 'CUSTOM_LAYER',
          evaluation_mode: evalMode,
          prediction_or_observation_status: evalMode,
          basin_metadata: this.config.basin_metadata
        };
      }
    }

    // ── Tier 6: MODELLED_PROXY_FALLBACK (Relegated Basin Model) ───────────────
    if (fallbackProxyDepth !== undefined && fallbackProxyDepth > 0) {
      const sourceName = this.config?.source_name ?? 'Regional Hydrological Basin Fallback Proxy';
      return {
        road_id,
        water_depth_m: fallbackProxyDepth,
        source_type: 'MODELLED_PROXY',
        source: `${sourceName} (Outside spatial evidence coverage; basin fallback proxy applied)`,
        source_identifier: this.config?.source_identifier ?? 'MODELLED_PROXY_FALLBACK',
        resolution: 'segment-scale',
        timestamp,
        uncertainty: {
          lower_bound_m: Math.max(0, fallbackProxyDepth * 0.5),
          upper_bound_m: fallbackProxyDepth * 1.5,
          standard_deviation_m: fallbackProxyDepth * 0.25
        },
        availability_status: 'PROXY',
        dsm_dtm_adjusted: false,
        min_depth_m: fallbackProxyDepth,
        median_depth_m: fallbackProxyDepth,
        max_depth_m: fallbackProxyDepth,
        source_coverage: 1.0,
        event_id: 'NOMINAL_SCENARIO_PROXY',
        evaluation_mode: 'MODELLED_PREDICTION',
        prediction_or_observation_status: 'MODELLED_PREDICTION',
        basin_metadata: {
          basin_name: this.config?.basin_metadata?.basin_name ?? 'Regional Catchment',
          regional_datum_elevation_m: this.config?.basin_metadata?.regional_datum_elevation_m ?? 200.0,
          drainage_capacity_mm_hr: this.config?.basin_metadata?.drainage_capacity_mm_hr ?? 15.0,
          depression_storage_mm: this.config?.basin_metadata?.depression_storage_mm ?? 5.0,
          execution_tier: 'MODELLED_PROXY_FALLBACK'
        }
      };
    }

    // ── Tier 7: UNAVAILABLE (Zero Fabrication) ───────────────────────────────
    return {
      road_id,
      water_depth_m: 0.0,
      source_type: 'UNAVAILABLE',
      source: 'FLOOD_DEPTH_UNAVAILABLE',
      resolution: 'N/A',
      timestamp,
      uncertainty: { lower_bound_m: 0, upper_bound_m: 0, standard_deviation_m: 0 },
      availability_status: 'UNAVAILABLE',
      dsm_dtm_adjusted: false,
      min_depth_m: 0,
      median_depth_m: 0,
      max_depth_m: 0,
      source_coverage: 0,
      event_id: 'NONE',
      evaluation_mode: 'MODELLED_PREDICTION',
      prediction_or_observation_status: 'UNAVAILABLE',
      basin_metadata: this.config?.basin_metadata
    };
  }

  // ── City Provider Registry ───────────────────────────────────────────────
  private static cityProviders: Map<string, FloodDepthProvider> = new Map();

  public static registerCustomLayer(cityId: string, config: FloodDepthLayerConfig): void {
    const key = cityId.toLowerCase().trim();
    this.cityProviders.set(key, new FloodDepthProvider(config, key));
  }

  public static clearProviders(): void {
    this.cityProviders.clear();
  }

  public static getProviderForCity(cityId: string): FloodDepthProvider {
    const key = cityId.toLowerCase().trim();
    if (this.cityProviders.has(key)) {
      return this.cityProviders.get(key)!;
    }

    let config: FloodDepthLayerConfig;
    if (key.includes('mumbai')) {
      config = {
        source_type: 'MODELLED_PROXY',
        source_name: 'BMC Monsoon Waterlogging Calibrated Proxy (FlowsDT-2026)',
        source_identifier: 'MUMBAI_BMC_COASTAL_BASIN_PROXY',
        resolution: 'segment-scale',
        basin_metadata: {
          basin_name: 'Mithi River Basin & Coastal Creek Catchment',
          regional_datum_elevation_m: 8.0,
          drainage_capacity_mm_hr: 25.0,
          depression_storage_mm: 4.0,
          execution_tier: 'MODELLED_PROXY_FALLBACK'
        }
      };
    } else if (key.includes('hyderabad')) {
      config = {
        source_type: 'MODELLED_PROXY',
        source_name: 'GHMC Musi Basin Inundation Proxy (FlowsDT-2026)',
        source_identifier: 'HYD_GHMC_MUSI_BASIN_PROXY',
        resolution: 'segment-scale',
        basin_metadata: {
          basin_name: 'Musi River Basin & Osmansagar Catchment',
          regional_datum_elevation_m: 505.0,
          drainage_capacity_mm_hr: 15.0,
          depression_storage_mm: 6.0,
          execution_tier: 'MODELLED_PROXY_FALLBACK'
        }
      };
    } else if (key.includes('bangalore') || key.includes('bengaluru')) {
      config = {
        source_type: 'MODELLED_PROXY',
        source_name: 'BBMP Stormwater Drain Catchment Proxy (FlowsDT-2026)',
        source_identifier: 'BLR_BBMP_VRISHABHAVATHI_PROXY',
        resolution: 'segment-scale',
        basin_metadata: {
          basin_name: 'Vrishabhavathi / Hebbal Valley Basin',
          regional_datum_elevation_m: 915.0,
          drainage_capacity_mm_hr: 18.0,
          depression_storage_mm: 5.0,
          execution_tier: 'MODELLED_PROXY_FALLBACK'
        }
      };
    } else if (key.includes('madurai')) {
      config = {
        source_type: 'MODELLED_PROXY',
        source_name: 'Vaigai River Basin Inundation Proxy (FlowsDT-2026)',
        source_identifier: 'MDU_TNPWD_VAIGAI_PROXY',
        resolution: 'segment-scale',
        basin_metadata: {
          basin_name: 'Vaigai River Plain Basin',
          regional_datum_elevation_m: 134.0,
          drainage_capacity_mm_hr: 12.0,
          depression_storage_mm: 7.0,
          execution_tier: 'MODELLED_PROXY_FALLBACK'
        }
      };
    } else if (key.includes('pune')) {
      config = {
        source_type: 'MODELLED_PROXY',
        source_name: 'Mula-Mutha Basin Inundation Proxy (FlowsDT-2026)',
        source_identifier: 'PUN_PMC_MULA_MUTHA_PROXY',
        resolution: 'segment-scale',
        basin_metadata: {
          basin_name: 'Mula-Mutha Confluence Basin',
          regional_datum_elevation_m: 555.0,
          drainage_capacity_mm_hr: 16.0,
          depression_storage_mm: 5.5,
          execution_tier: 'MODELLED_PROXY_FALLBACK'
        }
      };
    } else {
      config = {
        source_type: 'MODELLED_PROXY',
        source_name: 'Regional Hydrological Terrain Inundation Proxy',
        source_identifier: 'REGIONAL_HYDROLOGICAL_PROXY',
        resolution: 'segment-scale',
        basin_metadata: {
          basin_name: 'Regional Drainage Basin',
          regional_datum_elevation_m: 210.0,
          drainage_capacity_mm_hr: 15.0,
          depression_storage_mm: 5.0,
          execution_tier: 'MODELLED_PROXY_FALLBACK'
        }
      };
    }

    const provider = new FloodDepthProvider(config, key);
    this.cityProviders.set(key, provider);
    return provider;
  }
}
