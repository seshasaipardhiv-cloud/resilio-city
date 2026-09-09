import {
  UniversalEarthquakeModel,
  type SeismicHazardIntensity,
  type SeismicEvaluationResult as UniversalSeismicEvaluationResult
} from './universal_earthquake_model.js';

export {
  UniversalEarthquakeModel,
  type SeismicHazardIntensity
};

export interface SeismicEvaluationInput {
  edge: any;
  uNode?: any;
  vNode?: any;
  epicenter: {
    lat: number;
    lon: number;
    depth_km?: number;
    source_assumption: string;
  };
  normIntensity: number;
  seismicZone?: 'II' | 'III' | 'IV' | 'V';
  terrainType?: string;
  riverDistanceMeters?: number;
  simulationMode?: 'deterministic' | 'monte_carlo';
  seed?: number;
}

export type SeismicEvaluationResult = UniversalSeismicEvaluationResult;

/**
 * EarthquakeModel — Re-exports UniversalEarthquakeModel maintaining 100% backward compatibility
 */
export class EarthquakeModel extends UniversalEarthquakeModel {}
