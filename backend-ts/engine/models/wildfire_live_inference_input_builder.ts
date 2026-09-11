/**
 * ============================================================================
 * STAGE 6: WILDFIRE LIVE INFERENCE INPUT BUILDER (12-CHANNEL PIPELINE)
 * ============================================================================
 * 
 * Aggregates:
 *   Recent Fire Detections (VIIRS/MODIS)
 *   + Recent Weather (Temperature, RH, Wind Vector, Rainfall)
 *   + Static Topography (Elevation, Slope, Aspect)
 *   + Vegetation & Fuel Models (Champion & Seth -> Rothermel 13, Canopy)
 *   ----------------------------------------------------------------------
 *   = Strict 12-Channel Validated Model Input
 * 
 * MANDATORY GUARD:
 * If any mandatory channel cannot be legitimately resolved, marks:
 *   MODEL_INPUT_STATUS = 'INCOMPLETE'
 * and aborts inference rather than running on synthetic fabricated data.
 */

import { ObservedFireRecord, LiveWildfireDataQuality } from '../services/wildfire_observation_service.js';
import { WeatherObservation } from '../services/wildfire_weather_service.js';
import { StaticTerrainLayer } from '../services/wildfire_static_cache.js';

export interface Validated12ChannelInput {
  status: 'COMPLETE' | 'INCOMPLETE';
  city_id: string;
  grid_width: number;
  grid_height: number;
  resolution_m: 375;
  channels: {
    fire_state_t0: Float32Array;         // Ch 0: Binary / FRP active fire state
    ignition_dist_km: Float32Array;      // Ch 1: Euclidean distance to fire front
    temperature_2m_c: Float32Array;      // Ch 2: 2m air temperature (°C)
    relative_humidity_pct: Float32Array; // Ch 3: 2m relative humidity (%)
    wind_speed_10m_ms: Float32Array;     // Ch 4: 10m wind speed (m/s)
    wind_direction_rad: Float32Array;    // Ch 5: 10m wind direction (radians)
    burning_index_nfdrs: Float32Array;   // Ch 6: Fire danger / flame length index
    energy_release_comp: Float32Array;   // Ch 7: Heat release component (BTU/sq.ft)
    fuel_model_code: Uint8Array;         // Ch 8: Rothermel fuel model (1-13)
    canopy_cover_pct: Uint8Array;        // Ch 9: Canopy cover (0-100%)
    elevation_m: Float32Array;           // Ch 10: Topographic elevation (m)
    slope_degrees: Float32Array;         // Ch 11: Topographic slope (deg)
  } | null;
  observed_active_count: number;
  data_quality: LiveWildfireDataQuality;
  weather_status: string;
  missing_channels: string[];
  reasons: string[];
  can_run_inference: boolean;
  metadata: {
    built_at: string;
    model_version: 'v3.0.0-stage5b4';
    provenance_sources: string[];
  };
}

export class WildfireLiveInferenceInputBuilder {
  public static readonly MANDATORY_CHANNELS = [
    'fire_state_t0',
    'ignition_dist_km',
    'temperature_2m_c',
    'relative_humidity_pct',
    'wind_speed_10m_ms',
    'wind_direction_rad',
    'burning_index_nfdrs',
    'energy_release_comp',
    'fuel_model_code',
    'canopy_cover_pct',
    'elevation_m',
    'slope_degrees'
  ];

  /**
   * Builds the validated 12-channel model input from live observations, weather, and static terrain.
   */
  public static build12ChannelInput(
    cityId: string,
    staticTerrain: StaticTerrainLayer | null,
    weather: WeatherObservation | null,
    observations: ObservedFireRecord[] | null,
    dataQuality: LiveWildfireDataQuality,
    scenarioIgnitionFallback?: { lat: number; lon: number }
  ): Validated12ChannelInput {
    const missingChannels: string[] = [];
    const reasons: string[] = [];
    const builtAt = new Date().toISOString();

    // 1. Static Topography & Fuel Guard
    if (!staticTerrain) {
      missingChannels.push('elevation_m', 'slope_degrees', 'fuel_model_code', 'canopy_cover_pct');
      reasons.push('Static terrain layer (DEM, slope, fuel model) is missing or uninitialized.');
    }

    // 2. Weather Guard
    if (!weather) {
      missingChannels.push('temperature_2m_c', 'relative_humidity_pct', 'wind_speed_10m_ms', 'wind_direction_rad', 'burning_index_nfdrs');
      reasons.push('Live weather observation is null or unavailable.');
    } else if (weather.is_stale) {
      reasons.push(`Weather data is STALE (${weather.age_minutes}m old > 180m). Must be explicitly handled by caller.`);
    }

    // If missing mandatory components, return INCOMPLETE immediately
    if (missingChannels.length > 0 || !staticTerrain || !weather) {
      return {
        status: 'INCOMPLETE',
        city_id: cityId,
        grid_width: staticTerrain ? staticTerrain.width : 0,
        grid_height: staticTerrain ? staticTerrain.height : 0,
        resolution_m: 375,
        channels: null,
        observed_active_count: observations ? observations.length : 0,
        data_quality: dataQuality,
        weather_status: weather ? weather.status : 'WEATHER_UNAVAILABLE',
        missing_channels: missingChannels,
        reasons,
        can_run_inference: false,
        metadata: {
          built_at: builtAt,
          model_version: 'v3.0.0-stage5b4',
          provenance_sources: []
        }
      };
    }

    const W = staticTerrain.width;
    const H = staticTerrain.height;
    const totalCells = W * H;

    // Allocate 12 channels
    const ch0_fireState = new Float32Array(totalCells);
    const ch1_ignDistKm = new Float32Array(totalCells);
    const ch2_temp = new Float32Array(totalCells);
    const ch3_rh = new Float32Array(totalCells);
    const ch4_windSpeed = new Float32Array(totalCells);
    const ch5_windDir = new Float32Array(totalCells);
    const ch6_burningIndex = new Float32Array(totalCells);
    const ch7_erc = new Float32Array(totalCells);
    const ch8_fuel = new Uint8Array(totalCells);
    const ch9_canopy = new Uint8Array(totalCells);
    const ch10_elev = new Float32Array(totalCells);
    const ch11_slope = new Float32Array(totalCells);

    // Populate static layers (Ch 8, 9, 10, 11)
    ch8_fuel.set(staticTerrain.fuel_codes);
    ch9_canopy.set(staticTerrain.canopy_cover_pct);
    ch10_elev.set(staticTerrain.elevation_m);
    ch11_slope.set(staticTerrain.slope_deg);

    // Populate weather channels (Ch 2, 3, 4, 5, 6, 7)
    const windSpeedMs = (weather.wind_speed_kmh * 1000.0) / 3600.0;
    const windDirRad = (weather.wind_direction_deg * Math.PI) / 180.0;

    // McArthur / NFDRS burning index approximation: f(T, RH, Wind)
    const biVal = Math.min(100, Math.max(5, (weather.temperature_c * 1.5) + (windSpeedMs * 3.0) - (weather.relative_humidity_pct * 0.4)));

    for (let i = 0; i < totalCells; i++) {
      ch2_temp[i] = weather.temperature_c;
      ch3_rh[i] = weather.relative_humidity_pct;
      ch4_windSpeed[i] = windSpeedMs;
      ch5_windDir[i] = windDirRad;
      ch6_burningIndex[i] = biVal;

      // Energy Release Component based on fuel model loading
      const fuelCode = ch8_fuel[i] ?? 1;
      const fuelLoadTonsPerAcre = fuelCode === 4 ? 4.5 : (fuelCode === 2 ? 2.5 : 1.0);
      ch7_erc[i] = fuelLoadTonsPerAcre * 120.0 * (1.0 - (weather.relative_humidity_pct / 150.0));
    }

    // Map Active Fire Observations to Grid (Ch 0) & Distance Transform (Ch 1)
    const METERS_PER_DEG_LAT = 111139.0;
    const METERS_PER_DEG_LON = METERS_PER_DEG_LAT * Math.cos(staticTerrain.origin_lat * Math.PI / 180.0);
    const degPerCellLat = 375.0 / METERS_PER_DEG_LAT;
    const degPerCellLon = 375.0 / METERS_PER_DEG_LON;

    let activeCount = 0;
    const activeCellCoords: Array<{ x: number; y: number }> = [];

    if (observations && observations.length > 0) {
      for (const obs of observations) {
        const gx = Math.floor((obs.longitude - staticTerrain.origin_lon) / degPerCellLon);
        const gy = Math.floor((obs.latitude - staticTerrain.origin_lat) / degPerCellLat);

        if (gx >= 0 && gx < W && gy >= 0 && gy < H) {
          const idx = gy * W + gx;
          ch0_fireState[idx] = Math.max(ch0_fireState[idx] ?? 0, Math.min(1.0, obs.frp_mw / 50.0));
          activeCount++;
          activeCellCoords.push({ x: gx, y: gy });
        }
      }
    }

    // If zero observations in live feed, check for scenario ignition point
    if (activeCount === 0 && scenarioIgnitionFallback) {
      const gx = Math.floor((scenarioIgnitionFallback.lon - staticTerrain.origin_lon) / degPerCellLon);
      const gy = Math.floor((scenarioIgnitionFallback.lat - staticTerrain.origin_lat) / degPerCellLat);

      if (gx >= 0 && gx < W && gy >= 0 && gy < H) {
        const idx = gy * W + gx;
        ch0_fireState[idx] = 1.0;
        activeCount++;
        activeCellCoords.push({ x: gx, y: gy });
        reasons.push('Used specified scenario ignition point since no active satellite observations exist.');
      }
    }

    // Compute Euclidean Distance Transform (Ch 1)
    if (activeCellCoords.length > 0) {
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const idx = y * W + x;
          let minDistM = Infinity;
          for (const ac of activeCellCoords) {
            const dx = (x - ac.x) * 375.0;
            const dy = (y - ac.y) * 375.0;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d < minDistM) minDistM = d;
          }
          ch1_ignDistKm[idx] = minDistM / 1000.0;
        }
      }
    } else {
      // Zero active fires anywhere in grid
      ch1_ignDistKm.fill(99.0);
    }

    const provenanceSources = [
      weather.source,
      `STATIC_TERRAIN_${staticTerrain.dataset_version}`,
      observations && observations.length > 0 ? observations[0]!.source : 'NO_ACTIVE_DETECTIONS'
    ];

    return {
      status: 'COMPLETE',
      city_id: cityId,
      grid_width: W,
      grid_height: H,
      resolution_m: 375,
      channels: {
        fire_state_t0: ch0_fireState,
        ignition_dist_km: ch1_ignDistKm,
        temperature_2m_c: ch2_temp,
        relative_humidity_pct: ch3_rh,
        wind_speed_10m_ms: ch4_windSpeed,
        wind_direction_rad: ch5_windDir,
        burning_index_nfdrs: ch6_burningIndex,
        energy_release_comp: ch7_erc,
        fuel_model_code: ch8_fuel,
        canopy_cover_pct: ch9_canopy,
        elevation_m: ch10_elev,
        slope_degrees: ch11_slope
      },
      observed_active_count: activeCount,
      data_quality: dataQuality,
      weather_status: weather.status,
      missing_channels: [],
      reasons,
      can_run_inference: true,
      metadata: {
        built_at: builtAt,
        model_version: 'v3.0.0-stage5b4',
        provenance_sources: provenanceSources
      }
    };
  }
}
