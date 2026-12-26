/**
 * Resilio City Resilience Twin — Stage R8.7 Frontend Types
 * Probabilistic Flood-Impact Data Contract
 *
 * Scientific Basis:
 * - Cao et al. (2026): Physics-informed Bayesian MRF spatial flood probability P(flooded)
 * - Liu et al. (2026): Multi-factor speed & dynamic capacity degradation (Eq 1-5)
 * - Wu et al. (2026): Post-disaster network connectivity loss & restoration sequencing
 */
export const PROBABILISTIC_IMPACT_VERSION = 'R8.7';

export type ProbabilisticImpactDerivation =
  | 'MODELLED_PROBABILISTIC_CLOSURE'
  | 'OBSERVED_DEPTH_LIU'
  | 'UNAVAILABLE_NO_IMPACT';

export type ProbabilisticRoadState =
  | 'ROAD_OPEN'
  | 'ROAD_IMPAIRED'
  | 'ROAD_CLOSED';

export interface ProbabilisticRoadMetrics {
  expected_capacity_loss?: number;
  capacity_loss_p05?: number;
  capacity_loss_p95?: number;
  n_dry_samples?: number;
  n_impaired_samples?: number;
  n_closed_samples?: number;
  ensemble_size?: number;
  dominant_state?: ProbabilisticRoadState;
  p_closure_modelled?: number;
  expected_speed_reduction?: number;
  impact_derivation?: ProbabilisticImpactDerivation;
  data_source_labels?: string[];

  // Bayesian MRF Spatial Inundation State (Cao et al. 2026)
  flood_probability?: number;
  posterior_flood_state?: 0 | 1;
  mrf_invoked?: boolean;
  mrf_r_hat?: number;
  depth_status?: string;
  flood_depth_source_type?: string;
}

export interface ProbabilisticConnectivityMetrics {
  ensemble_size: number;
  expected_connectivity_loss: number;
  connectivity_loss_std: number;
  connectivity_loss_p05: number;
  connectivity_loss_p95: number;
  expected_impassable_count: number;
  p_any_impassable: number;
  high_risk_roads_count?: number;
  derivation: string;
  data_source_labels: string[];
}
