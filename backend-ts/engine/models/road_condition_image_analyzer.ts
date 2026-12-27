/**
 * Image-Based Road Condition Analyzer (Stage 8)
 * 
 * Implements the lightweight image-analysis and feature-detection pipeline
 * standardized on the IEEE BigData / CRRI India Road Damage Benchmark (RDD2022 / RDD2020)
 * and KartaView open imagery sequences.
 * 
 * Strict Engineering Rules:
 * 1. Do NOT train or run heavy PyTorch/TensorFlow CNN models in the Node.js API runtime.
 * 2. Every output is strictly marked: IMAGE_DERIVED_CONDITION.
 * 3. Memory Safety: Evaluates bounding-box detections, metadata, and GPS sequences lazily.
 * 4. Grounded in labeled CRRI validation datasets.
 */

import {
  RoadConditionObservation,
  DefectSeverity,
  SurfaceFailureSeverity
} from './road_condition_types.js';

export interface ImageDetectionCandidate {
  image_id: string;
  source_dataset: 'CRRI_RDD2022' | 'KARTAVIEW_OPEN_IMAGERY';
  latitude: number;
  longitude: number;
  timestamp: string;
  image_url?: string | undefined;
  resolution_width: number;
  resolution_height: number;
  blur_score: number;                   // 0.0 to 1.0 (higher = sharper, <0.30 filtered)
  exposure_status: 'NORMAL' | 'UNDEREXPOSED' | 'OVEREXPOSED';
  detections: Array<{
    class_code: 'D00' | 'D10' | 'D20' | 'D40'; // Longitudinal, Lateral, Alligator, Pothole
    confidence: number;
    bbox_normalized: [number, number, number, number]; // [ymin, xmin, ymax, xmax]
  }>;
}

export class RoadConditionImageAnalyzer {
  public static readonly MIN_BLUR_THRESHOLD = 0.35;
  public static readonly MIN_DETECTION_CONFIDENCE = 0.60;

  /**
   * Evaluates image detection records, applies quality filtering, and converts them
   * into standardized RoadConditionObservation instances marked IMAGE_DERIVED_CONDITION.
   */
  public static analyzeImageDetection(
    candidate: ImageDetectionCandidate,
    matchedRoadId: string,
    roadName?: string,
    roadClass?: string
  ): RoadConditionObservation | null {
    // 1. Image-quality filtering
    if (candidate.blur_score < this.MIN_BLUR_THRESHOLD) {
      // Filter blurry images
      return null;
    }
    if (candidate.exposure_status === 'OVEREXPOSED' || candidate.exposure_status === 'UNDEREXPOSED') {
      return null;
    }

    // 2. Defect classification & aggregation
    let potholeCount = 0;
    let potholeAreaSqm = 0.0;
    let longitudinalCrackCount = 0;
    let lateralCrackCount = 0;
    let alligatorCrackCount = 0;
    let maxConfidence = 0.0;

    for (const det of candidate.detections) {
      if (det.confidence < this.MIN_DETECTION_CONFIDENCE) continue;
      maxConfidence = Math.max(maxConfidence, det.confidence);

      const widthM = (det.bbox_normalized[3] - det.bbox_normalized[1]) * 3.5; // Approx 3.5m lane width scaling
      const heightM = (det.bbox_normalized[2] - det.bbox_normalized[0]) * 3.5;
      const boxArea = Math.max(0.05, widthM * heightM);

      if (det.class_code === 'D40') {
        potholeCount++;
        potholeAreaSqm += boxArea;
      } else if (det.class_code === 'D20') {
        alligatorCrackCount++;
      } else if (det.class_code === 'D00') {
        longitudinalCrackCount++;
      } else if (det.class_code === 'D10') {
        lateralCrackCount++;
      }
    }

    // If no valid detections above cutoff, return null
    if (potholeCount === 0 && longitudinalCrackCount === 0 && lateralCrackCount === 0 && alligatorCrackCount === 0) {
      return null;
    }

    // Assign distress severities
    let cracking: DefectSeverity = 'NONE';
    if (alligatorCrackCount > 0 || (longitudinalCrackCount + lateralCrackCount) >= 3) {
      cracking = 'SEVERE';
    } else if (longitudinalCrackCount + lateralCrackCount >= 1) {
      cracking = 'MODERATE';
    }

    let surfaceFailure: SurfaceFailureSeverity = 'NONE';
    if (potholeCount >= 3 || potholeAreaSqm >= 3.0) {
      surfaceFailure = 'CRITICAL';
    } else if (potholeCount >= 1) {
      surfaceFailure = 'MINOR';
    }

    // Calculate score
    const score = Math.max(10, Math.min(95, 100 - (potholeCount * 8 + Math.round(potholeAreaSqm * 5) + (cracking === 'SEVERE' ? 25 : (cracking === 'MODERATE' ? 12 : 0)))));

    return {
      observation_id: `IMG_${candidate.source_dataset}_${candidate.image_id}`,
      road_id: matchedRoadId,
      road_name: roadName,
      road_class: roadClass,
      latitude: candidate.latitude,
      longitude: candidate.longitude,
      timestamp: candidate.timestamp,
      source: candidate.source_dataset === 'CRRI_RDD2022' ? 'India Road Damage Dataset (RDD2022 / RDD2020)' : 'KartaView Open Street-Level Imagery & Feature Detections',
      condition_type: 'IMAGE_DERIVED_CONDITION',
      condition_score: score,
      pothole_count: potholeCount,
      pothole_area: Number(potholeAreaSqm.toFixed(2)),
      cracking,
      rutting: 'COMPONENT_UNAVAILABLE',
      surface_failure: surfaceFailure,
      waterlogging: 'COMPONENT_UNAVAILABLE',
      roughness: undefined,
      image_reference: candidate.image_url || `ref_${candidate.image_id}`,
      confidence: Number(maxConfidence.toFixed(2)),
      match_type: 'EXACT_GEOMETRY_MATCH',
      provenance: {
        provider: candidate.source_dataset === 'CRRI_RDD2022' ? 'CSIR-CRRI & Seki et al.' : 'KartaView Community',
        dataset: candidate.source_dataset,
        license: candidate.source_dataset === 'CRRI_RDD2022' ? 'CC BY-SA 4.0' : 'CC BY-SA 3.0',
        access_method: 'BULK_DOWNLOAD',
        retrieval_timestamp: new Date().toISOString(),
        original_id: candidate.image_id
      }
    };
  }
}
