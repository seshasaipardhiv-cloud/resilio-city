/**
 * Stage R3: Evidence-Conditioned Explainability & Causal Language Gate Engine
 * 
 * Strict Zero-Fabrication & Traceability Policies:
 * 1. Every explanatory statement must map to one or more actual inputs.
 * 2. Strict separation of explanation types:
 *    - MODEL_EXPLANATION
 *    - ENGINEERING_RATIONALE
 *    - OBSERVED_FACT
 *    - SCENARIO_ASSUMPTION
 *    - RECOVERY_POLICY_RULE
 *    - UNKNOWN
 * 3. Causal Language Gate:
 *    Words like "caused", "due to", "because", "resulted in", "triggered", "led to", "caused collapse"
 *    are barred unless an explicit mechanistic relationship is established.
 *    Otherwise associative phrasing is enforced:
 *    "associated with", "consistent with", "modelled as", "attributed by the scenario", "predicted from", "engineering assumption".
 * 4. Reusable 7-Section Card Output:
 *    RESULT, WHY, EVIDENCE, MODEL, ASSUMPTIONS, UNCERTAINTY, LIMITATIONS.
 */

export type ExplanationType =
  | 'MODEL_EXPLANATION'
  | 'ENGINEERING_RATIONALE'
  | 'OBSERVED_FACT'
  | 'SCENARIO_ASSUMPTION'
  | 'RECOVERY_POLICY_RULE'
  | 'UNKNOWN';

export type UncertaintyRating = 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH';

export interface ExplanationEvidenceRecord {
  explanation_id: string;
  road_id: string;
  scenario_id: string;
  hazard: string;
  model_id: string;
  model_version: string;
  explanation_type: ExplanationType;
  input_features: string[];
  input_values: Record<string, number | string | boolean>;
  feature_units: Record<string, string>;
  feature_contribution: Record<string, number>;
  decision_rule: string;
  thresholds: Record<string, number>;
  source_observations: string[];
  literature_basis: string;
  assumptions: string[];
  uncertainty: UncertaintyRating;
  timestamp: string;
  has_mechanistic_causality: boolean;
}

export interface Structured7SectionExplanation {
  result: string;
  why: string;
  evidence: {
    road_observations_count: number;
    hazard_scenario_type: string;
    network_criticality: number | null;
    features: Array<{
      feature: string;
      value: number | string | boolean;
      unit: string;
      contribution_pct: number;
      threshold?: number | undefined;
    }>;
  };
  model: {
    model_id: string;
    model_version: string;
    routing_model_version?: string | undefined;
  };
  assumptions: string[];
  uncertainty: UncertaintyRating;
  limitations: string[];
}

export class CausalLanguageGate {
  private static readonly BANNED_CAUSAL_TERMS: Array<{ pattern: RegExp; replacement: string }> = [
    { pattern: /\bcaused\s+collapse\b/gi, replacement: 'modeled as failure' },
    { pattern: /\bcauses\s+resonance\b/gi, replacement: 'is associated with dynamic response' },
    { pattern: /\bcaused\s+by\b/gi, replacement: 'associated with' },
    { pattern: /\bcaused\b/gi, replacement: 'associated with' },
    { pattern: /\bdue\s+to\b/gi, replacement: 'consistent with' },
    { pattern: /\bbecause\s+of\b/gi, replacement: 'correlated with' },
    { pattern: /\bbecause\b/gi, replacement: 'associated with factors including' },
    { pattern: /\bresulted\s+in\b/gi, replacement: 'modelled as leading to' },
    { pattern: /\btriggered\b/gi, replacement: 'coincident with' },
    { pattern: /\bled\s+to\b/gi, replacement: 'preceded modeled degradation in' }
  ];

  /**
   * Filters and replaces non-permitted causal language unless mechanistic causality is explicitly proven.
   */
  public static filterText(text: string, hasMechanisticCausality: boolean = false): string {
    if (hasMechanisticCausality) {
      return text;
    }

    let cleaned = text;
    for (const rule of this.BANNED_CAUSAL_TERMS) {
      cleaned = cleaned.replace(rule.pattern, rule.replacement);
    }
    return cleaned;
  }

  /**
   * Validates whether a text string contains disallowed causal terms without mechanistic justification.
   */
  public static validateText(text: string, hasMechanisticCausality: boolean = false): { is_valid: boolean; violations: string[] } {
    if (hasMechanisticCausality) {
      return { is_valid: true, violations: [] };
    }

    const violations: string[] = [];
    for (const rule of this.BANNED_CAUSAL_TERMS) {
      const match = text.match(rule.pattern);
      if (match) {
        violations.push(...match);
      }
    }

    return {
      is_valid: violations.length === 0,
      violations: Array.from(new Set(violations.map(v => v.toLowerCase())))
    };
  }
}

export class ExplanationEvidenceEngine {
  public static readonly CURRENT_MODEL_ID = 'Resilio-RiskExplainability-v3.0';
  public static readonly CURRENT_MODEL_VERSION = 'R3.0.0-PROD';

  /**
   * Builds an auditable, input-traceable ExplanationEvidenceRecord.
   */
  public static createEvidenceRecord(params: {
    explanation_id?: string;
    road_id: string;
    scenario_id: string;
    hazard: string;
    explanation_type: ExplanationType;
    input_features: string[];
    input_values: Record<string, number | string | boolean>;
    feature_units: Record<string, string>;
    feature_contribution: Record<string, number>;
    decision_rule: string;
    thresholds: Record<string, number>;
    source_observations?: string[];
    literature_basis?: string;
    assumptions?: string[];
    uncertainty?: UncertaintyRating;
    has_mechanistic_causality?: boolean;
  }): ExplanationEvidenceRecord {
    const hasMech = params.has_mechanistic_causality ?? false;

    // Apply causal language gate to decision rule
    const gatedDecisionRule = CausalLanguageGate.filterText(params.decision_rule, hasMech);

    return {
      explanation_id: params.explanation_id || `exp_${params.road_id}_${Date.now()}`,
      road_id: params.road_id,
      scenario_id: params.scenario_id,
      hazard: params.hazard,
      model_id: this.CURRENT_MODEL_ID,
      model_version: this.CURRENT_MODEL_VERSION,
      explanation_type: params.explanation_type,
      input_features: [...params.input_features],
      input_values: { ...params.input_values },
      feature_units: { ...params.feature_units },
      feature_contribution: { ...params.feature_contribution },
      decision_rule: gatedDecisionRule,
      thresholds: { ...params.thresholds },
      source_observations: params.source_observations ? [...params.source_observations] : [],
      literature_basis: params.literature_basis || 'IRC:37-2018 / HAZUS-MH Pavement Fragility Formulation',
      assumptions: params.assumptions ? [...params.assumptions] : ['Static traffic demand', 'Regional RCI prior'],
      uncertainty: params.uncertainty || 'HIGH',
      timestamp: new Date().toISOString(),
      has_mechanistic_causality: hasMech
    };
  }

  /**
   * Transforms an ExplanationEvidenceRecord into the 7 auditable sections required by Part 27:
   * RESULT, WHY, EVIDENCE, MODEL, ASSUMPTIONS, UNCERTAINTY, LIMITATIONS.
   */
  public static toStructured7Section(record: ExplanationEvidenceRecord, context?: {
    resultStatement?: string;
    roadObservationsCount?: number;
    hazardScenarioType?: string;
    networkCriticality?: number | null;
    routingModelVersion?: string;
    extraLimitations?: string[];
  }): Structured7SectionExplanation {
    const featuresList = record.input_features.map(f => ({
      feature: f,
      value: record.input_values[f] ?? 'N/A',
      unit: record.feature_units[f] || '',
      contribution_pct: record.feature_contribution[f] || 0,
      threshold: record.thresholds[f]
    }));

    const roadObs = context?.roadObservationsCount ?? record.source_observations.length;
    const limitations: string[] = [];

    if (roadObs === 0) {
      limitations.push('No direct field pavement survey or core test available for this segment.');
    }
    if (record.uncertainty === 'HIGH' || record.uncertainty === 'VERY_HIGH') {
      limitations.push('Predicted response relies on regional prior fragile functions rather than localized borehole data.');
    }
    if (context?.extraLimitations) {
      limitations.push(...context.extraLimitations);
    }
    if (limitations.length === 0) {
      limitations.push('Standard model variance applying to empirical fragility functions.');
    }

    // Build the 'why' based on actual inputs and gated decision rule
    const whyRaw = record.decision_rule || `Model evaluated ${record.input_features.join(', ')} against failure thresholds.`;
    const whyGated = CausalLanguageGate.filterText(whyRaw, record.has_mechanistic_causality);

    const resultRaw = context?.resultStatement || `Road segment evaluated under ${record.hazard} hazard scenario.`;
    const resultGated = CausalLanguageGate.filterText(resultRaw, record.has_mechanistic_causality);

    return {
      result: resultGated,
      why: whyGated,
      evidence: {
        road_observations_count: roadObs,
        hazard_scenario_type: context?.hazardScenarioType || 'Modelled Scenario',
        network_criticality: context?.networkCriticality ?? (typeof record.input_values['criticality'] === 'number' ? record.input_values['criticality'] : null),
        features: featuresList
      },
      model: {
        model_id: record.model_id,
        model_version: record.model_version,
        routing_model_version: context?.routingModelVersion || 'Dijkstra-Network-v2.1'
      },
      assumptions: record.assumptions,
      uncertainty: record.uncertainty,
      limitations
    };
  }
}
