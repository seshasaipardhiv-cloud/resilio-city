import { GraphEdge, EnvironmentalTelemetry } from '../types.js';
import { HazardPrediction } from './flood_model.js';
import {
  UniversalCycloneModel,
  type CycloneScenario,
  type CycloneHazardIntensity,
  type CycloneEvaluationInput,
  type CycloneEvaluationResult
} from './universal_cyclone_model.js';

export {
  UniversalCycloneModel,
  type CycloneScenario,
  type CycloneHazardIntensity,
  type CycloneEvaluationInput,
  type CycloneEvaluationResult
};

/**
 * CycloneModel — Re-exports UniversalCycloneModel maintaining 100% backward compatibility
 */
export class CycloneModel extends UniversalCycloneModel {
  /**
   * Helper method for simple wind-damage severity (FEMA P-58 concept)
   */
  public static windDamageSeverity(windSpeed_ms: number, isBridge: boolean): { severity: number; damageState: 'none' | 'flooded' | 'subsided' | 'collapsed' | 'obstructed' } {
    const threshold_obstruction = 25;
    const threshold_severe = 45;
    const threshold_critical = isBridge ? 50 : 65;

    if (windSpeed_ms >= threshold_critical) {
      return { severity: Math.min(1.0, 0.85 + (windSpeed_ms - threshold_critical) / 100), damageState: isBridge ? 'collapsed' : 'obstructed' };
    } else if (windSpeed_ms >= threshold_severe) {
      return { severity: 0.60 + (windSpeed_ms - threshold_severe) / (threshold_critical - threshold_severe) * 0.25, damageState: 'subsided' };
    } else if (windSpeed_ms >= threshold_obstruction) {
      return { severity: (windSpeed_ms - threshold_obstruction) / (threshold_severe - threshold_obstruction) * 0.60, damageState: 'obstructed' };
    }
    return { severity: windSpeed_ms / 100, damageState: 'none' };
  }
}
