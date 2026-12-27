import { GraphEdge, EnvironmentalTelemetry } from '../types.js';
import { HazardPrediction } from './flood_model.js';

export interface WildfireEvaluationInput {
  edge: GraphEdge;
  normIntensity: number; // 0.0 to 1.0
  tempC?: number;
  rhPercent?: number;
  windSpeedKmh?: number;
}

export interface WildfireEvaluationResult {
  failure_probability: number;
  damage_state: 'none' | 'obstructed' | 'subsided';
  structural_state: 'INTACT' | 'DEGRADED' | 'OBSTRUCTED';
  navigability: 'PASSABLE' | 'CAUTION_NAVIGABLE' | 'IMPASSABLE';
  current_speed_kmh: number;
  rci_drop: number;
  is_affected: boolean;
  damage_type: string;
  hazard_specific_metrics: {
    ndvi_proxy: number;
    fuel_moisture_proxy: number;
    ignition_risk: number;
    spread_multiplier: number;
    susceptibility_index: number;
    temperature_c: number;
    relative_humidity_pct: number;
  };
  provenance: any;
}

export class WildfireModel {

  static vegetationIgnitionIndex(ndvi: number, windSpeedMs: number, tempC: number, rh: number): number {
    // Dead fuel moisture proxy: Fuel Moisture = 0.942*(RH^0.679) + 0.000499*exp(0.1*RH) + 0.18*(21.1+273.15-tempC)*(1-exp(-0.115*RH))
    // We use a simplified linear approximation:
    const fuelMoistureProxy = Math.max(0, Math.min(1, (rh / 100) * 0.7 + (40 - Math.max(25, tempC)) / 100));
    const ignitionRisk = Math.max(0, Math.min(1, ndvi * (1 - fuelMoistureProxy)));
    // Wind multiplier: Rothermel (1972) spread rate proportional to wind speed
    const windMultiplier = 1 + windSpeedMs * 0.08;
    return Math.min(1.0, ignitionRisk * windMultiplier);
  }


  static ndviProxy(highway_class?: string, surface?: string): number {
    // Motorway/trunk = largely paved → low vegetation exposure
    if (highway_class?.includes('motorway') || highway_class?.includes('trunk')) return 0.05;
    // Primary/secondary roads = mixed urban-peri-urban
    if (highway_class?.includes('primary') || highway_class?.includes('secondary')) return 0.15;
    // Tertiary/residential = more vegetation
    if (highway_class?.includes('tertiary') || highway_class?.includes('residential')) return 0.25;
    // Unpaved roads in rural/forest context
    if (surface === 'unpaved') return 0.45;
    return 0.10;
  }

  /**
   * Evaluates vegetation fuel ignition risk and roadside fire obstruction for a single corridor.
   */
  public static evaluateRoadSegment(input: WildfireEvaluationInput): WildfireEvaluationResult {
    const { edge, normIntensity, tempC: customTemp, rhPercent: customRh, windSpeedKmh: customWind } = input;
    const tempC = customTemp !== undefined ? customTemp : 31.0 + normIntensity * 12;
    const rh = customRh !== undefined ? customRh : Math.max(10, 65 - normIntensity * 40);
    const windMs = customWind !== undefined ? customWind / 3.6 : 18.0 / 3.6 + normIntensity * 6;

    const ndvi = WildfireModel.ndviProxy(edge.highway_class, edge.surface);
    const fuelMoistureProxy = Math.max(0, Math.min(1, (rh / 100) * 0.7 + (40 - Math.max(25, tempC)) / 100));
    const ignitionRisk = Math.max(0, Math.min(1, ndvi * (1 - fuelMoistureProxy)));
    const spreadMultiplier = 1 + windMs * 0.08;
    const susceptibility = Math.min(1.0, ignitionRisk * spreadMultiplier);

    const isAffected = susceptibility > 0.45 + (1.0 - normIntensity) * 0.25;
    let damageState: 'none' | 'obstructed' | 'subsided' = 'none';
    let structuralState: 'INTACT' | 'DEGRADED' | 'OBSTRUCTED' = 'INTACT';
    let navigability: 'PASSABLE' | 'CAUTION_NAVIGABLE' | 'IMPASSABLE' = 'PASSABLE';
    let damageType = 'none';
    const baseSpeed = edge.speed_limit_kmh || 50;
    let currentSpeed = baseSpeed;
    let rciDrop = 0;
    let failureProbability = edge.failure_probability || 0.04;

    if (isAffected) {
      damageState = 'obstructed';
      damageType = 'wildfire_smoke_and_debris';
      structuralState = 'OBSTRUCTED';
      if (susceptibility > 0.75) {
        navigability = 'IMPASSABLE';
        currentSpeed = Math.max(5, Math.round(baseSpeed * 0.10));
        failureProbability = Math.min(0.92, Number((0.50 + normIntensity * 0.40).toFixed(2)));
        rciDrop = Math.round((edge.rci || 85) * 0.50);
      } else {
        navigability = 'CAUTION_NAVIGABLE';
        currentSpeed = Math.max(10, Math.round(baseSpeed * 0.40));
        failureProbability = Math.min(0.60, Number((0.25 + normIntensity * 0.30).toFixed(2)));
        rciDrop = Math.round((edge.rci || 85) * 0.25);
      }
    } else {
      failureProbability = Math.min(0.08, failureProbability);
      currentSpeed = baseSpeed;
    }

    const timestamp = new Date().toISOString();
    return {
      failure_probability: failureProbability,
      damage_state: damageState,
      structural_state: structuralState,
      navigability,
      current_speed_kmh: currentSpeed,
      rci_drop: rciDrop,
      is_affected: isAffected,
      damage_type: damageType,
      hazard_specific_metrics: {
        ndvi_proxy: Number(ndvi.toFixed(2)),
        fuel_moisture_proxy: Number(fuelMoistureProxy.toFixed(3)),
        ignition_risk: Number(ignitionRisk.toFixed(3)),
        spread_multiplier: Number(spreadMultiplier.toFixed(2)),
        susceptibility_index: Number(susceptibility.toFixed(3)),
        temperature_c: Number(tempC.toFixed(1)),
        relative_humidity_pct: Number(rh.toFixed(1))
      },
      provenance: {
        model_name: 'NDVI Vegetation Ignition Susceptibility & Rothermel Fire Spread Proxy',
        version: '1.1.0-scientific',
        source_model: 'Empirical Vegetation Flammability and Fuel Moisture Model',
        source_reference: 'Chuvieco & Congalton (1989), Remote Sens. Environ. 29:147-159; Rothermel (1972) USDA INT-115',
        scientific_basis: 'Fuel moisture equilibrium function coupled with highway vegetation exposure index and Rothermel wind spread multiplier',
        limitations: [
          'NDVI derived from OSM highway classification proxy; satellite multi-spectral bands not connected in real time',
          'Directional fire front propagation not resolved (requires full 2D grid FARSITE simulation)'
        ],
        calibration_status: 'Transferred Approximation',
        assumptions: [
          'High ambient temperature (>35°C) and low relative humidity (<35%) accelerate fuel desiccation',
          'Roadside tree canopy ignite and obstruct carriageway above 0.45 susceptibility index'
        ]
      }
    };
  }


  public static execute(
    edges: GraphEdge[],
    telemetry: EnvironmentalTelemetry,
    intensity: number
  ): HazardPrediction[] {
    const timestamp = new Date().toISOString();
    // Intensity scalar amplifies temperature and wind — drought scenario
    const tempC = telemetry.temperature_celsius + intensity * 10;
    const rh = Math.max(10, telemetry.humidity_percent - intensity * 30);
    const windMs = telemetry.wind_speed_kmh / 3.6 + intensity * 5;

    return edges.map((edge) => {
      const ndvi = WildfireModel.ndviProxy(edge.highway_class, edge.surface);
      const susceptibility = WildfireModel.vegetationIgnitionIndex(ndvi, windMs, tempC, rh);

      // Road itself doesn't burn — obstructions from fallen trees / roadside fires
      const damageState: HazardPrediction['damage_state'] = susceptibility > 0.5 ? 'obstructed' : 'none';

      return {
        edge_id: edge.id,
        damage_state: damageState,
        severity: Math.min(1.0, susceptibility),
        provenance: {
          model_name: 'NDVI Vegetation Ignition Susceptibility (Chuvieco & Congalton 1989)',
          version: '1.0.0',
          fallback_from: 'FARSITE (unavailable: fuel moisture maps, 40-class fuel models, FORTRAN binary required). FlamMap (same). WRF-Fire (NWP cluster, 4-12h runtime).',
          input_datasets: [
            'Open-Meteo Temperature (' + tempC.toFixed(1) + '°C)',
            'Open-Meteo Relative Humidity (' + rh.toFixed(0) + '%)',
            'Open-Meteo Wind Speed (' + (windMs * 3.6).toFixed(1) + ' km/h)',
            'OSM Highway + Surface Tags (NDVI proxy)',
          ],
          prediction_timestamp: timestamp,
          confidence_pct: 35,
          confidence_interval_lower_pct: -50,
          confidence_interval_upper_pct: 50,
          rmse: 'N/A — no fuel moisture data, no local fire history',
          mae: 'N/A',
          calibration_dataset: 'None — NDVI proxy, not calibrated to observed fire events',
          scientific_publication: 'Chuvieco & Congalton (1989). Remote Sens. Environ. 29(2):147-159. Rothermel (1972). USDA INT-115.',
          limitations: [
            '⚠ THIS IS A SUSCEPTIBILITY ASSESSMENT — NOT A WILDFIRE SIMULATION',
            'FARSITE/FlamMap not implementable: fuel moisture rasters and compiled binary unavailable',
            'NDVI approximated from road class — not from satellite imagery (no real-time API)',
            'Fuel moisture estimated from temperature + humidity proxy — not measured',
            'Wind direction not modelled — directional spread not computed',
            'No fire history or ignition point available',
          ],
          calibration_status: 'Experimental',
          validation_metrics: {
            dataset: 'Chuvieco & Congalton (1989) Mediterranean validation',
            metric: 'Area Under ROC Curve (transferred)',
            value: '0.68 — uncalibrated transfer to Indian urban context',
          },
        },
      };
    });
  }
}
