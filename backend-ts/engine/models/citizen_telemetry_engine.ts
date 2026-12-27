/**
 * Resilio City Resilience Engine — Stage R8.9
 * Citizen Inundation Telemetry & Bayesian MRF Sequential Ingestion Engine
 *
 * Literature Foundations:
 * 1. Cao, S., Ji, W., Li, Z., Fang, D. (2026).
 *    "Physics-Informed Bayesian Markov random field approach for road flooding
 *    inference from sparse post-disaster observations."
 *    Advanced Engineering Informatics, 72: 104432. DOI: 10.1016/j.aei.2026.104432
 * 2. Liu, Y., et al. (2026).
 *    "Road transport resilience under extreme rainfall: Integrating multiple impact factors and delay propagation."
 *    International Journal of Disaster Risk Reduction, 134: 106024. DOI: 10.1016/j.ijdrr.2026.106024
 * 3. Wu, M., et al. (2026).
 *    "Urban road connectivity assessment and impassable-road restoration sequencing under the impact of flood events."
 *    Reliability Engineering & System Safety, 274: 112459. DOI: 10.1016/j.ress.2026.112459
 *
 * Implements:
 * - Citizen flood telemetry ingestion pipeline:
 *   Citizen Observation -> Validation -> Spatial Lattice Mapping -> Bayesian Posterior Update -> R8.7 -> R8.8
 * - Strict separation between:
 *   1. Observed citizen evidence (CITIZEN_OBSERVED / CITIZEN_VALIDATED)
 *   2. Bayesian model inference (MODEL_INFERRED)
 *   3. Probabilistic road impairment (MODELLED_PROBABILISTIC_CLOSURE)
 *   4. Network-level connectivity loss (MODELLED_CONNECTIVITY_ENSEMBLE)
 * - Strict Zero-Fabrication Guard: qualitative observations NEVER converted to continuous depths.
 * - Gelman-Rubin MCMC convergence gate (R-hat < 1.10).
 * - Full posterior version chaining (v_k -> v_{k+1}) with audit lineage.
 * - Duplicate detection (distance <= 50m, dt <= 15min) and conflicting observation flagging.
 */

import { FloodMRFGrid, FloodGridCell } from './flood_mrf_grid.js';
import { FloodObservationConstraint } from './flood_mrf_observation_constraints.js';
import { FloodMRFInference, FloodMRFInferenceSummary } from './flood_mrf_inference.js';
import { FloodEvidenceProvider } from './flood_evidence_provider.js';
import { ProbabilisticFloodImpactEngine, ProbabilisticFloodRoadResult, ProbabilisticConnectivityResult } from './probabilistic_flood_impact_engine.js';

export type CitizenFloodCondition =
  | 'FLOODED'
  | 'NOT_FLOODED'
  | 'WATERLOGGED_IMPASSABLE'
  | 'WATERLOGGED_PASSABLE';

export type PassabilityState = 'OPEN' | 'IMPAIRED' | 'CLOSED' | 'UNKNOWN';

export type TemporalStatus = 'CURRENT' | 'AGING' | 'STALE';

export type TelemetryValidationStatus =
  | 'RECEIVED'
  | 'VALIDATING'
  | 'VALIDATED'
  | 'QUEUED_FOR_BAYESIAN_UPDATE'
  | 'UPDATING'
  | 'CONVERGENCE_CHECK'
  | 'PUBLISHED'
  | 'INVALID_COORDINATE'
  | 'INVALID_TIMESTAMP'
  | 'UNSUPPORTED_OBSERVATION_TYPE'
  | 'DUPLICATE'
  | 'UNMAPPED'
  | 'NON_CONVERGED'
  | 'UPDATE_FAILED';

export type CitizenTelemetryProvenance =
  | 'CITIZEN_OBSERVED'
  | 'CITIZEN_VALIDATED'
  | 'MODEL_INFERRED'
  | 'MODEL_UPDATED_FROM_CITIZEN_EVIDENCE';

export interface CitizenInundationObservation {
  observation_id: string;
  city_id: string;
  latitude: number;
  longitude: number;
  timestamp: string;               // ISO-8601
  condition: CitizenFloodCondition;
  passability_state?: PassabilityState | undefined;
  observed_depth_m?: number | undefined; // STRICTLY undefined for qualitative observations. Never fabricated.
  waterlogging_extent?: 'LOCALIZED' | 'WIDESPREAD' | undefined;
  duration_hours?: number | undefined;
  confidence_score?: number | undefined; // [0.1, 1.0]
  reporter_type: 'CITIZEN_MOBILE' | 'CITIZEN_PORTAL' | 'FIELD_VOLUNTEER' | 'MUNICIPAL_WARD_ENGINEER';
  reporter_id?: string | undefined; // Anonymized hash
  description?: string | undefined;
  image_reference?: string | undefined;
  validation_status: TelemetryValidationStatus;
  rejection_reason?: string | undefined;
  spatial_cell_id?: string | undefined;
  snapped_distance_m?: number | undefined;
  mapping_method?: string | undefined;
  temporal_status: TemporalStatus;
  posterior_version_id?: string | undefined;
  provenance: CitizenTelemetryProvenance;
  is_conflicting?: boolean | undefined;
  conflict_notes?: string | undefined;
  duplicate_of_id?: string | undefined;
}

export interface PosteriorVersionRecord {
  version_id: string;
  previous_version_id: string;
  city_id: string;
  timestamp: string;
  triggering_observation_id: string;
  triggering_observation_condition: CitizenFloodCondition;
  affected_cells: string[];
  mean_flood_probability: number;
  mean_r_hat: number;
  is_converged: boolean;
  active_observations_count: number;
  chain_count: number;
  sample_count: number;
  update_status: 'PUBLISHED' | 'NON_CONVERGED' | 'REJECTED';
  provenance: 'MODEL_UPDATED_FROM_CITIZEN_EVIDENCE';
  r8_7_recomputed: boolean;
  r8_8_plan_stale: boolean;
}

export interface ObservationValidationResult {
  is_valid: boolean;
  status: TelemetryValidationStatus;
  rejection_code?: string | undefined;
  reason?: string | undefined;
  snapped_cell_id?: string | undefined;
  distance_m?: number | undefined;
  is_duplicate?: boolean | undefined;
  duplicate_of_id?: string | undefined;
  is_conflicting?: boolean | undefined;
  conflicting_with_id?: string | undefined;
}

export interface CitizenTelemetrySubmissionInput {
  observation_id?: string | undefined;
  city_id: string;
  latitude: number;
  longitude: number;
  timestamp?: string | undefined;
  condition: CitizenFloodCondition;
  passability_state?: PassabilityState | undefined;
  observed_depth_m?: number | undefined; // Permitted ONLY with calibrated meter; otherwise undefined
  waterlogging_extent?: 'LOCALIZED' | 'WIDESPREAD' | undefined;
  duration_hours?: number | undefined;
  reporter_type?: 'CITIZEN_MOBILE' | 'CITIZEN_PORTAL' | 'FIELD_VOLUNTEER' | 'MUNICIPAL_WARD_ENGINEER' | undefined;
  reporter_id?: string | undefined;
  description?: string | undefined;
  image_reference?: string | undefined;
}

export interface CitizenTelemetryProcessingResult {
  success: boolean;
  observation: CitizenInundationObservation;
  validation: ObservationValidationResult;
  posterior_version?: PosteriorVersionRecord | undefined;
  r8_7_summary?: {
    city_id: string;
    expected_connectivity_loss: number;
    connectivity_loss_p05: number;
    connectivity_loss_p95: number;
    ensemble_size: number;
  } | undefined;
  r8_8_restoration_stale: boolean;
  message: string;
}

export class CitizenTelemetryEngine {
  // Store observations per city
  private static observationsStore: Map<string, Map<string, CitizenInundationObservation>> = new Map();
  // Store posterior versions per city
  private static posteriorVersionsStore: Map<string, PosteriorVersionRecord[]> = new Map();
  // Track stale state for R8.8 restoration plans per city
  private static restorationStaleStatus: Map<string, { is_stale: boolean; reason?: string | undefined; latest_version?: string | undefined }> = new Map();

  // Known city centers for territorial geographic validation
  private static readonly CITY_COORDINATES: Record<string, { lat: number; lon: number; maxRadiusKm: number }> = {
    hyderabad: { lat: 17.3850, lon: 78.4867, maxRadiusKm: 45.0 },
    techno_hyderabad: { lat: 17.3850, lon: 78.4867, maxRadiusKm: 45.0 },
    mumbai: { lat: 19.0760, lon: 72.8777, maxRadiusKm: 50.0 },
    coastal_mumbai: { lat: 19.0760, lon: 72.8777, maxRadiusKm: 50.0 },
    bengaluru: { lat: 12.9716, lon: 77.5946, maxRadiusKm: 45.0 },
    cyber_bangalore: { lat: 12.9716, lon: 77.5946, maxRadiusKm: 45.0 },
    madurai: { lat: 9.9252, lon: 78.1198, maxRadiusKm: 40.0 },
    pune: { lat: 18.5204, lon: 73.8567, maxRadiusKm: 40.0 }
  };

  /**
   * Normalizes city ID to canonical representation.
   */
  public static normalizeCityKey(cityId: string): 'hyderabad' | 'mumbai' | 'bengaluru' | 'madurai' | 'pune' {
    const raw = (cityId || 'hyderabad').toLowerCase().trim();
    if (raw.includes('mumbai')) return 'mumbai';
    if (raw.includes('bengaluru') || raw.includes('bangalore')) return 'bengaluru';
    if (raw.includes('madurai')) return 'madurai';
    if (raw.includes('pune')) return 'pune';
    return 'hyderabad';
  }

  /**
   * Computes great-circle Euclidean distance in meters.
   */
  public static computeDistanceM(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const dLat = (lat1 - lat2) * 111320.0;
    const dLon = (lon1 - lon2) * 111320.0 * Math.cos(((lat1 + lat2) / 2.0 * Math.PI) / 180.0);
    return Math.sqrt(dLat * dLat + dLon * dLon);
  }

  /**
   * Evaluates temporal freshness of an observation timestamp.
   * <= 6h: CURRENT
   * 6h - 24h: AGING
   * > 24h: STALE
   */
  public static evaluateTemporalStatus(isoTimestamp: string): TemporalStatus {
    const parsed = Date.parse(isoTimestamp);
    if (isNaN(parsed)) return 'STALE';
    const ageHours = Math.max(0, (Date.now() - parsed) / (1000 * 3600));
    if (ageHours <= 6.0) return 'CURRENT';
    if (ageHours <= 24.0) return 'AGING';
    return 'STALE';
  }

  /**
   * Validates coordinates, timestamp, and observation fields against physical and territorial bounds.
   */
  public static validateObservation(
    input: CitizenTelemetrySubmissionInput,
    grid: FloodMRFGrid
  ): ObservationValidationResult {
    // 1. Coordinate validity
    if (
      typeof input.latitude !== 'number' ||
      typeof input.longitude !== 'number' ||
      isNaN(input.latitude) ||
      isNaN(input.longitude) ||
      !isFinite(input.latitude) ||
      !isFinite(input.longitude) ||
      input.latitude < -90.0 ||
      input.latitude > 90.0 ||
      input.longitude < -180.0 ||
      input.longitude > 180.0
    ) {
      return {
        is_valid: false,
        status: 'INVALID_COORDINATE',
        rejection_code: 'ERR_NON_FINITE_COORDINATES',
        reason: 'Observation contains non-finite or invalid geographic coordinates.'
      };
    }

    // 2. City territorial radius bounds
    const cityKey = this.normalizeCityKey(input.city_id);
    const cityCoord = this.CITY_COORDINATES[cityKey] || this.CITY_COORDINATES.hyderabad!;
    const distToCenterKm = this.computeDistanceM(input.latitude, input.longitude, cityCoord.lat, cityCoord.lon) / 1000.0;
    if (distToCenterKm > cityCoord.maxRadiusKm) {
      return {
        is_valid: false,
        status: 'INVALID_COORDINATE',
        rejection_code: 'ERR_TERRITORIAL_OUT_OF_BOUNDS',
        reason: `Observation coordinate is ${distToCenterKm.toFixed(1)} km from ${cityKey} center, exceeding maximum municipal territory of ${cityCoord.maxRadiusKm} km.`
      };
    }

    // 3. Timestamp validity
    const tsStr = input.timestamp || new Date().toISOString();
    const parsedTs = Date.parse(tsStr);
    if (isNaN(parsedTs)) {
      return {
        is_valid: false,
        status: 'INVALID_TIMESTAMP',
        rejection_code: 'ERR_MALFORMED_TIMESTAMP',
        reason: 'Observation timestamp is not a valid ISO-8601 date string.'
      };
    }
    // Future guard: reject if timestamp is more than 5 minutes in the future
    if (parsedTs > Date.now() + 5 * 60 * 1000) {
      return {
        is_valid: false,
        status: 'INVALID_TIMESTAMP',
        rejection_code: 'ERR_FUTURE_TIMESTAMP',
        reason: 'Observation timestamp is in the future. Predictive citizen reports must use scenario modeling.'
      };
    }

    // 4. Observation condition validation
    const validConditions: CitizenFloodCondition[] = [
      'FLOODED',
      'NOT_FLOODED',
      'WATERLOGGED_IMPASSABLE',
      'WATERLOGGED_PASSABLE'
    ];
    if (!validConditions.includes(input.condition)) {
      return {
        is_valid: false,
        status: 'UNSUPPORTED_OBSERVATION_TYPE',
        rejection_code: 'ERR_UNSUPPORTED_CONDITION',
        reason: `Observation condition '${input.condition}' is not in supported condition taxonomy.`
      };
    }

    // 5. Spatial lattice mapping
    const mapping = this.mapToLatticeCell(input.latitude, input.longitude, grid);
    if (!mapping.snapped_cell_id) {
      return {
        is_valid: false,
        status: 'UNMAPPED',
        rejection_code: 'ERR_LATTICE_DISTANCE_EXCEEDED',
        reason: mapping.reason || 'Observation coordinate could not be mapped to an MRF lattice cell.'
      };
    }

    return {
      is_valid: true,
      status: 'VALIDATED',
      snapped_cell_id: mapping.snapped_cell_id,
      distance_m: mapping.distance_m
    };
  }

  /**
   * Deterministically maps geographic coordinates to the closest FloodMRFGrid cell.
   * Enforces a maximum snapping radius of 1500m.
   */
  public static mapToLatticeCell(
    lat: number,
    lon: number,
    grid: FloodMRFGrid,
    maxDistanceM: number = 1500.0
  ): { snapped_cell_id?: string | undefined; distance_m?: number | undefined; reason?: string | undefined } {
    let closestCell: FloodGridCell | null = null;
    let minDistanceM = Infinity;

    for (const cell of grid.getAllCells()) {
      const dist = this.computeDistanceM(lat, lon, cell.lat, cell.lon);
      if (dist < minDistanceM) {
        minDistanceM = dist;
        closestCell = cell;
      }
    }

    if (!closestCell || minDistanceM > maxDistanceM) {
      return {
        reason: `Distance to nearest lattice cell (${minDistanceM.toFixed(1)}m) exceeds maximum allowable threshold (${maxDistanceM}m).`
      };
    }

    return {
      snapped_cell_id: closestCell.cell_id,
      distance_m: Number(minDistanceM.toFixed(1))
    };
  }

  /**
   * Detects duplicate or conflicting submissions within spatial (50m / 100m) and temporal (15m / 60m) windows.
   */
  public static detectDuplicatesAndConflicts(
    newObs: CitizenTelemetrySubmissionInput,
    snappedCellId: string
  ): {
    is_duplicate: boolean;
    duplicate_of_id?: string | undefined;
    is_conflicting: boolean;
    conflicting_with_id?: string | undefined;
    conflict_notes?: string | undefined;
  } {
    const cityKey = this.normalizeCityKey(newObs.city_id);
    const existing = this.getObservations(cityKey);
    const newTs = Date.parse(newObs.timestamp || new Date().toISOString());

    const isFloodedCondition = (c: CitizenFloodCondition): boolean =>
      c === 'FLOODED' || c === 'WATERLOGGED_IMPASSABLE';

    const isDryCondition = (c: CitizenFloodCondition): boolean =>
      c === 'NOT_FLOODED' || c === 'WATERLOGGED_PASSABLE';

    for (const prev of existing) {
      // Check explicit ID match
      if (newObs.observation_id && prev.observation_id === newObs.observation_id) {
        return {
          is_duplicate: true,
          duplicate_of_id: prev.observation_id,
          is_conflicting: false
        };
      }

      const prevTs = Date.parse(prev.timestamp);
      const dtMinutes = Math.abs(newTs - prevTs) / (1000 * 60);
      const distM = this.computeDistanceM(newObs.latitude, newObs.longitude, prev.latitude, prev.longitude);

      // Duplicate criterion: same state, within 50m and within 15 minutes
      const sameState =
        (isFloodedCondition(newObs.condition) && isFloodedCondition(prev.condition)) ||
        (isDryCondition(newObs.condition) && isDryCondition(prev.condition));

      if (sameState && (distM <= 50.0 || prev.spatial_cell_id === snappedCellId) && dtMinutes <= 15.0) {
        return {
          is_duplicate: true,
          duplicate_of_id: prev.observation_id,
          is_conflicting: false
        };
      }

      // Conflict criterion: opposite state, within 100m and within 60 minutes
      const oppositeState =
        (isFloodedCondition(newObs.condition) && isDryCondition(prev.condition)) ||
        (isDryCondition(newObs.condition) && isFloodedCondition(prev.condition));

      if (oppositeState && (distM <= 100.0 || prev.spatial_cell_id === snappedCellId) && dtMinutes <= 60.0) {
        return {
          is_duplicate: false,
          is_conflicting: true,
          conflicting_with_id: prev.observation_id,
          conflict_notes: `Conflicting evidence with observation ${prev.observation_id} (${prev.condition}) reported ${dtMinutes.toFixed(0)} min ago within ${distM.toFixed(0)}m.`
        };
      }
    }

    return { is_duplicate: false, is_conflicting: false };
  }

  /**
   * Ingests, validates, maps, and executes sequential Bayesian MRF updating
   * for an authentic citizen inundation observation.
   */
  public static async ingestAndProcessObservation(
    input: CitizenTelemetrySubmissionInput,
    options: {
      seed?: number | undefined;
      burnInIterations?: number | undefined;
      sampleIterations?: number | undefined;
      forceConvergenceFailureForTest?: boolean | undefined;
    } = {}
  ): Promise<CitizenTelemetryProcessingResult> {
    const cityKey = this.normalizeCityKey(input.city_id);
    const mrfData = FloodEvidenceProvider.getCityMRF(cityKey);
    const grid = mrfData.grid;
    const currentInference = mrfData.inference;

    const obsId = input.observation_id || `OBS_CITIZEN_${cityKey.toUpperCase()}_${Date.now()}`;
    const tsStr = input.timestamp || new Date().toISOString();

    // 1. Validation phase
    const validation = this.validateObservation(input, grid);
    if (!validation.is_valid || !validation.snapped_cell_id) {
      const failedObs: CitizenInundationObservation = {
        observation_id: obsId,
        city_id: cityKey,
        latitude: input.latitude,
        longitude: input.longitude,
        timestamp: tsStr,
        condition: input.condition,
        passability_state: input.passability_state,
        observed_depth_m: undefined, // Never fabricated
        waterlogging_extent: input.waterlogging_extent,
        duration_hours: input.duration_hours,
        reporter_type: input.reporter_type || 'CITIZEN_MOBILE',
        reporter_id: input.reporter_id,
        description: input.description,
        image_reference: input.image_reference,
        validation_status: validation.status,
        rejection_reason: validation.reason,
        spatial_cell_id: undefined,
        temporal_status: this.evaluateTemporalStatus(tsStr),
        provenance: 'CITIZEN_OBSERVED',
        is_conflicting: false
      };

      this.storeObservation(cityKey, failedObs);

      return {
        success: false,
        observation: failedObs,
        validation,
        r8_8_restoration_stale: false,
        message: validation.reason || 'Observation validation failed.'
      };
    }

    // 2. Duplicate & Conflict Check
    const dupConflict = this.detectDuplicatesAndConflicts(input, validation.snapped_cell_id);
    if (dupConflict.is_duplicate) {
      validation.is_duplicate = true;
      validation.duplicate_of_id = dupConflict.duplicate_of_id;
      validation.status = 'DUPLICATE';

      const dupObs: CitizenInundationObservation = {
        observation_id: obsId,
        city_id: cityKey,
        latitude: input.latitude,
        longitude: input.longitude,
        timestamp: tsStr,
        condition: input.condition,
        passability_state: input.passability_state,
        observed_depth_m: undefined,
        waterlogging_extent: input.waterlogging_extent,
        duration_hours: input.duration_hours,
        reporter_type: input.reporter_type || 'CITIZEN_MOBILE',
        reporter_id: input.reporter_id,
        description: input.description,
        image_reference: input.image_reference,
        validation_status: 'DUPLICATE',
        rejection_reason: `Duplicate of existing observation ${dupConflict.duplicate_of_id}`,
        spatial_cell_id: validation.snapped_cell_id,
        snapped_distance_m: validation.distance_m,
        mapping_method: 'NEAREST_LATTICE_CELL_EUCLIDEAN_V1',
        temporal_status: this.evaluateTemporalStatus(tsStr),
        provenance: 'CITIZEN_OBSERVED',
        duplicate_of_id: dupConflict.duplicate_of_id,
        is_conflicting: false
      };

      this.storeObservation(cityKey, dupObs);

      return {
        success: false,
        observation: dupObs,
        validation,
        r8_8_restoration_stale: false,
        message: `Observation rejected as probable duplicate of ${dupConflict.duplicate_of_id}.`
      };
    }

    // 3. Build MRF Observation Constraint
    const isFlooded =
      input.condition === 'FLOODED' || input.condition === 'WATERLOGGED_IMPASSABLE';

    // Calibrated quality score per Cao et al. (2026) Section 2.3
    // Reduced to 0.50 if conflicting evidence exists to reflect heightened physical ambiguity
    let qualityWeight = dupConflict.is_conflicting ? 0.50 : 0.75;
    if (input.reporter_type === 'MUNICIPAL_WARD_ENGINEER' || input.reporter_type === 'FIELD_VOLUNTEER') {
      qualityWeight = dupConflict.is_conflicting ? 0.60 : 0.85;
    }

    const constraint: FloodObservationConstraint = {
      observation_id: obsId,
      event_id: `EV_CITIZEN_${cityKey.toUpperCase()}`,
      lat: input.latitude,
      lon: input.longitude,
      flooded_state: isFlooded ? 1 : 0,
      timestamp: tsStr,
      source: `CITIZEN_TELEMETRY_${input.reporter_type || 'MOBILE'}`,
      quality: qualityWeight,
      grid_cell_id: validation.snapped_cell_id
    };

    // 4. Execute Sequential Bayesian Update
    const prevVersionId = currentInference.posterior_version_id || 'post_v0';
    const versionCount = (this.posteriorVersionsStore.get(cityKey)?.length || 0) + 1;
    const newVersionId = `post_${cityKey}_v${versionCount}`;

    const burnIn = options.burnInIterations ?? 100;
    const sampleIters = options.sampleIterations ?? 250;
    const seed = options.seed ?? 42;

    const updatedInference = FloodMRFInference.updatePosteriorWithObservation(
      grid,
      currentInference,
      constraint,
      {
        numChains: 3,
        burnInIterations: burnIn,
        sampleIterations: sampleIters,
        seed,
        posterior_version_id: newVersionId
      }
    );

    // Simulated non-convergence for testing Gate 8 if requested
    const isConverged = options.forceConvergenceFailureForTest
      ? false
      : (updatedInference.mean_r_hat < 1.10 && updatedInference.all_converged);

    if (!isConverged) {
      // Non-converged MCMC Gate: Reject publication, preserve prior posterior
      const nonConvergedObs: CitizenInundationObservation = {
        observation_id: obsId,
        city_id: cityKey,
        latitude: input.latitude,
        longitude: input.longitude,
        timestamp: tsStr,
        condition: input.condition,
        passability_state: input.passability_state,
        // Verbatim citizen-measured depth is preserved. Depth is NEVER inferred from qualitative condition (zero-fabrication).
        observed_depth_m: (typeof input.observed_depth_m === 'number' && isFinite(input.observed_depth_m) && input.observed_depth_m >= 0)
          ? input.observed_depth_m
          : undefined,
        waterlogging_extent: input.waterlogging_extent,
        duration_hours: input.duration_hours,
        reporter_type: input.reporter_type || 'CITIZEN_MOBILE',
        reporter_id: input.reporter_id,
        description: input.description,
        image_reference: input.image_reference,
        validation_status: 'NON_CONVERGED',
        rejection_reason: `MCMC sampler failed Gelman-Rubin convergence check: R-hat=${updatedInference.mean_r_hat.toFixed(4)} >= 1.10. Unconverged posterior rejected from publication.`,
        spatial_cell_id: validation.snapped_cell_id,
        snapped_distance_m: validation.distance_m,
        mapping_method: 'NEAREST_LATTICE_CELL_EUCLIDEAN_V1',
        temporal_status: this.evaluateTemporalStatus(tsStr),
        provenance: 'CITIZEN_OBSERVED',
        is_conflicting: dupConflict.is_conflicting,
        conflict_notes: dupConflict.conflict_notes
      };

      this.storeObservation(cityKey, nonConvergedObs);

      // Record non-converged version record
      const rejectedVersionRecord: PosteriorVersionRecord = {
        version_id: newVersionId,
        previous_version_id: prevVersionId,
        city_id: cityKey,
        timestamp: new Date().toISOString(),
        triggering_observation_id: obsId,
        triggering_observation_condition: input.condition,
        affected_cells: [validation.snapped_cell_id],
        mean_flood_probability: updatedInference.mean_flood_probability,
        mean_r_hat: updatedInference.mean_r_hat,
        is_converged: false,
        active_observations_count: updatedInference.observed_cells_count,
        chain_count: 3,
        sample_count: sampleIters,
        update_status: 'NON_CONVERGED',
        provenance: 'MODEL_UPDATED_FROM_CITIZEN_EVIDENCE',
        r8_7_recomputed: false,
        r8_8_plan_stale: false
      };
      this.storePosteriorVersion(cityKey, rejectedVersionRecord);

      return {
        success: false,
        observation: nonConvergedObs,
        validation: {
          ...validation,
          status: 'NON_CONVERGED',
          reason: rejectedVersionRecord.update_status
        },
        posterior_version: rejectedVersionRecord,
        r8_8_restoration_stale: false,
        message: `Bayesian update rejected: Gelman-Rubin convergence threshold violated (R-hat=${updatedInference.mean_r_hat.toFixed(4)} >= 1.10). Prior posterior retained.`
      };
    }

    // 5. Accepted & Converged Update Publication
    // Atomically commit updated inference to FloodEvidenceProvider
    FloodEvidenceProvider.updateCityMRFPosterior(cityKey, grid, updatedInference);

    // Identify affected cells (cell where observation snapped + 1-hop neighbors)
    const affectedCells = [validation.snapped_cell_id, ...grid.getNeighborIds(validation.snapped_cell_id)];

    const versionRecord: PosteriorVersionRecord = {
      version_id: newVersionId,
      previous_version_id: prevVersionId,
      city_id: cityKey,
      timestamp: new Date().toISOString(),
      triggering_observation_id: obsId,
      triggering_observation_condition: input.condition,
      affected_cells: affectedCells,
      mean_flood_probability: updatedInference.mean_flood_probability,
      mean_r_hat: updatedInference.mean_r_hat,
      is_converged: true,
      active_observations_count: updatedInference.observed_cells_count,
      chain_count: 3,
      sample_count: sampleIters,
      update_status: 'PUBLISHED',
      provenance: 'MODEL_UPDATED_FROM_CITIZEN_EVIDENCE',
      r8_7_recomputed: true,
      r8_8_plan_stale: true
    };
    this.storePosteriorVersion(cityKey, versionRecord);

    // 6. Final Observation Record
    const publishedObs: CitizenInundationObservation = {
      observation_id: obsId,
      city_id: cityKey,
      latitude: input.latitude,
      longitude: input.longitude,
      timestamp: tsStr,
      condition: input.condition,
      passability_state: input.passability_state,
      // Verbatim citizen-measured depth preserved if explicitly provided. Never inferred from qualitative condition (zero-fabrication).
      observed_depth_m: (typeof input.observed_depth_m === 'number' && isFinite(input.observed_depth_m) && input.observed_depth_m >= 0)
        ? input.observed_depth_m
        : undefined,
      waterlogging_extent: input.waterlogging_extent,
      duration_hours: input.duration_hours,
      confidence_score: qualityWeight,
      reporter_type: input.reporter_type || 'CITIZEN_MOBILE',
      reporter_id: input.reporter_id,
      description: input.description,
      image_reference: input.image_reference,
      validation_status: 'PUBLISHED',
      spatial_cell_id: validation.snapped_cell_id,
      snapped_distance_m: validation.distance_m,
      mapping_method: 'NEAREST_LATTICE_CELL_EUCLIDEAN_V1',
      temporal_status: this.evaluateTemporalStatus(tsStr),
      posterior_version_id: newVersionId,
      provenance: 'CITIZEN_VALIDATED',
      is_conflicting: dupConflict.is_conflicting,
      conflict_notes: dupConflict.conflict_notes
    };
    this.storeObservation(cityKey, publishedObs);

    // 7. Flag R8.8 restoration plan as stale
    this.restorationStaleStatus.set(cityKey, {
      is_stale: true,
      reason: `Posterior updated to ${newVersionId} by observation ${obsId}`,
      latest_version: newVersionId
    });

    // 8. Recompute R8.7 Network Connectivity Ensemble Impact
    // Evaluate sample road results across the updated lattice
    const sampleRoadResults: ProbabilisticFloodRoadResult[] = Array.from(updatedInference.cell_results.entries()).map(([cid, cr]) => {
      const pFlooded = cr.flood_probability;
      return ProbabilisticFloodImpactEngine.evaluateRoadProbabilisticImpact({
        road_id: `road_${cid}`,
        p_flooded: pFlooded,
        pathway: 'MRF_INFERRED_FLOOD_STATE',
        v0_kmh: 50.0,
        lanes: 2,
        length_km: 0.5,
        rainfall_rate_mm_hr: 40.0,
        has_signal: cr.intersection_indicator === 1,
        signal_failure_prob: 0.25,
        mrf_r_hat: cr.r_hat,
        ensemble_size: 100,
        seed
      });
    });

    const networkEnsemble = ProbabilisticFloodImpactEngine.evaluateNetworkConnectivityEnsemble(
      sampleRoadResults,
      sampleRoadResults.length,
      100,
      seed
    );

    return {
      success: true,
      observation: publishedObs,
      validation: {
        ...validation,
        status: 'PUBLISHED',
        is_conflicting: dupConflict.is_conflicting,
        conflicting_with_id: dupConflict.conflicting_with_id
      },
      posterior_version: versionRecord,
      r8_7_summary: {
        city_id: cityKey,
        expected_connectivity_loss: networkEnsemble.expected_connectivity_loss,
        connectivity_loss_p05: networkEnsemble.connectivity_loss_p05,
        connectivity_loss_p95: networkEnsemble.connectivity_loss_p95,
        ensemble_size: networkEnsemble.ensemble_size
      },
      r8_8_restoration_stale: true,
      message: `Your validated observation has been incorporated as evidence into the current flood-risk estimate (Posterior ${newVersionId}, R-hat=${updatedInference.mean_r_hat.toFixed(4)}).`
    };
  }

  /**
   * Retrieves all registered citizen observations for a city.
   */
  public static getObservations(cityId: string): CitizenInundationObservation[] {
    const cityKey = this.normalizeCityKey(cityId);
    const store = this.observationsStore.get(cityKey);
    return store ? Array.from(store.values()) : [];
  }

  /**
   * Retrieves a specific observation by ID.
   */
  public static getObservationById(observationId: string): CitizenInundationObservation | undefined {
    for (const store of this.observationsStore.values()) {
      const found = store.get(observationId);
      if (found) return found;
    }
    return undefined;
  }

  /**
   * Retrieves the posterior version lineage for a city.
   */
  public static getPosteriorLineage(cityId: string): PosteriorVersionRecord[] {
    const cityKey = this.normalizeCityKey(cityId);
    return this.posteriorVersionsStore.get(cityKey) || [];
  }

  /**
   * Checks whether the R8.8 restoration plan is stale for a city.
   */
  public static getCityRestorationStaleStatus(cityId: string): {
    is_stale: boolean;
    reason?: string | undefined;
    latest_version?: string | undefined;
  } {
    const cityKey = this.normalizeCityKey(cityId);
    return this.restorationStaleStatus.get(cityKey) || { is_stale: false };
  }

  /**
   * Acknowledges or resets the stale flag on the restoration plan (e.g. after recomputation).
   */
  public static resetRestorationStaleStatus(cityId: string, computedVersionId: string): void {
    const cityKey = this.normalizeCityKey(cityId);
    this.restorationStaleStatus.set(cityKey, {
      is_stale: false,
      latest_version: computedVersionId
    });
  }

  /**
   * Stores an observation in the in-memory registry.
   */
  private static storeObservation(cityKey: string, obs: CitizenInundationObservation): void {
    let store = this.observationsStore.get(cityKey);
    if (!store) {
      store = new Map();
      this.observationsStore.set(cityKey, store);
    }
    store.set(obs.observation_id, obs);
  }

  /**
   * Stores a posterior version record in the lineage list.
   */
  private static storePosteriorVersion(cityKey: string, ver: PosteriorVersionRecord): void {
    let list = this.posteriorVersionsStore.get(cityKey);
    if (!list) {
      list = [];
      this.posteriorVersionsStore.set(cityKey, list);
    }
    list.push(ver);
  }

  /**
   * Clears telemetry and resets posterior lineage for testing or city resets.
   */
  public static clearCityTelemetry(cityId?: string): void {
    if (cityId) {
      const key = this.normalizeCityKey(cityId);
      this.observationsStore.delete(key);
      this.posteriorVersionsStore.delete(key);
      this.restorationStaleStatus.delete(key);
      FloodEvidenceProvider.clearMRFCache();
    } else {
      this.observationsStore.clear();
      this.posteriorVersionsStore.clear();
      this.restorationStaleStatus.clear();
      FloodEvidenceProvider.clearMRFCache();
    }
  }
}
