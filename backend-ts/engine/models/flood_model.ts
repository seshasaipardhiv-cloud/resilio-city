import { GraphNode, GraphEdge, EnvironmentalTelemetry, ModelProvenance } from '../types.js';
import {
  UniversalFloodModel,
  type FloodScenario,
  type FloodHazardIntensity,
  type FloodEvaluationResult as UniversalFloodEvaluationResult
} from './universal_flood_model.js';

export {
  UniversalFloodModel,
  type FloodScenario,
  type FloodHazardIntensity
};

export interface HazardPrediction {
  edge_id: string;
  damage_state: 'none' | 'flooded' | 'subsided' | 'collapsed' | 'obstructed' | null;
  /** 0.0–1.0 severity driving the 4-tier damage color scheme */
  severity: number;
  provenance: ModelProvenance;
}

export interface FloodEvaluationInput {
  edge: GraphEdge;
  uNode?: GraphNode | undefined;
  vNode?: GraphNode | undefined;
  normIntensity: number; // 0.0 to 1.0
  rainfallMm?: number | undefined;
  rainfallDurationHrs?: number | undefined;
  riverDistanceMeters?: number | undefined;
  simulationMode?: 'deterministic' | 'monte_carlo' | undefined;
  seed?: number | undefined;
  cityId?: string | undefined;
}

export type FloodEvaluationResult = UniversalFloodEvaluationResult;

/**
 * FloodModel — Re-exports UniversalFloodModel maintaining 100% backward compatibility
 */
export class FloodModel extends UniversalFloodModel {
  public static execute(
    nodes: Record<string, GraphNode>,
    edges: GraphEdge[],
    telemetry: EnvironmentalTelemetry,
    intensity: number
  ): HazardPrediction[] {
    const predictions: HazardPrediction[] = [];
    const rainfall = telemetry.rainfall_mm > 0 ? telemetry.rainfall_mm : intensity * 150;
    const durationHrs = telemetry.rainfall_duration_hrs || 6.0;

    edges.forEach((edge) => {
      const u = nodes[edge.source];
      const v = nodes[edge.target];
      if (!u || !v) return;

      const res = FloodModel.evaluateRoadSegment({
        edge,
        uNode: u,
        vNode: v,
        normIntensity: intensity,
        rainfallMm: rainfall,
        rainfallDurationHrs: durationHrs
      });

      predictions.push({
        edge_id: edge.id,
        damage_state: res.damage_state,
        severity: res.is_affected ? Math.min(1.0, res.failure_probability) : 0,
        provenance: res.provenance
      });
    });

    return predictions;
  }
}
