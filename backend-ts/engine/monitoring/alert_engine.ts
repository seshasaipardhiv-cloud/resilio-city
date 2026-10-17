/**
 * Resilio City — Stage R13 Multi-Hazard Detection & Alert Rule Engine
 * Evaluates real-time normalized observations against authoritative standards
 * (IMD, CWC, USGS, INCOIS, CPCB) with deduplication, cooldowns, escalation override,
 * resolution lifecycle, and persistent audit trail.
 */

import fs from 'fs';
import path from 'path';
import {
  HazardCategory,
  AlertSeverity,
  AlertActionType,
  ProvenanceType,
  NormalizedHazardObservation,
  HazardAlertRecord,
  AlertTransition
} from './hazard_types.js';
import { EmailAlertService } from '../notifications/email_service.js';

export interface HazardDetectionRule {
  rule_id: string;
  name: string;
  hazard_category: HazardCategory;
  target_variable: string;
  min_severity: AlertSeverity;
  cooldown_seconds: number;
  evaluator: (obs: NormalizedHazardObservation) => {
    isTriggered: boolean;
    severity: AlertSeverity;
    title: string;
    description: string;
    threshold: number | string;
    uncertainty_notes: string;
    recommended_actions: string[];
  } | null;
}

export class HazardAlertEngine {
  private static instance: HazardAlertEngine | null = null;

  private static readonly DATA_DIR = path.join(process.cwd(), 'data');
  private static readonly ACTIVE_ALERTS_FILE = path.join(process.cwd(), 'data', 'active_alerts.json');
  private static readonly ALERT_HISTORY_FILE = path.join(process.cwd(), 'data', 'alert_history.json');
  private static readonly AUDIT_LOG_FILE = path.join(process.cwd(), 'data', 'alert_audit_log.json');

  private activeAlerts: Map<string, HazardAlertRecord> = new Map();
  private alertHistory: HazardAlertRecord[] = [];
  private auditLog: Array<{ timestamp: string; event: string; details: any }> = [];
  private rules: HazardDetectionRule[] = [];

  private constructor() {
    this.ensureStorage();
    this.initializeRules();
    this.loadState();
  }

  public static getInstance(): HazardAlertEngine {
    if (!HazardAlertEngine.instance) {
      HazardAlertEngine.instance = new HazardAlertEngine();
    }
    return HazardAlertEngine.instance;
  }

  public static resetInstance(): void {
    HazardAlertEngine.instance = null;
  }

  public clearForTesting(): void {
    this.activeAlerts.clear();
    this.alertHistory = [];
    this.auditLog = [];
  }

  private ensureStorage(): void {
    if (!fs.existsSync(HazardAlertEngine.DATA_DIR)) {
      fs.mkdirSync(HazardAlertEngine.DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(HazardAlertEngine.ACTIVE_ALERTS_FILE)) {
      fs.writeFileSync(HazardAlertEngine.ACTIVE_ALERTS_FILE, '[]', 'utf-8');
    }
    if (!fs.existsSync(HazardAlertEngine.ALERT_HISTORY_FILE)) {
      fs.writeFileSync(HazardAlertEngine.ALERT_HISTORY_FILE, '[]', 'utf-8');
    }
    if (!fs.existsSync(HazardAlertEngine.AUDIT_LOG_FILE)) {
      fs.writeFileSync(HazardAlertEngine.AUDIT_LOG_FILE, '[]', 'utf-8');
    }
  }

  private loadState(): void {
    try {
      if (fs.existsSync(HazardAlertEngine.ACTIVE_ALERTS_FILE)) {
        const raw = fs.readFileSync(HazardAlertEngine.ACTIVE_ALERTS_FILE, 'utf-8');
        const items: HazardAlertRecord[] = JSON.parse(raw);
        this.activeAlerts.clear();
        for (const item of items) {
          this.activeAlerts.set(item.idempotency_key, item);
        }
      }
      if (fs.existsSync(HazardAlertEngine.ALERT_HISTORY_FILE)) {
        const raw = fs.readFileSync(HazardAlertEngine.ALERT_HISTORY_FILE, 'utf-8');
        this.alertHistory = JSON.parse(raw);
      }
      if (fs.existsSync(HazardAlertEngine.AUDIT_LOG_FILE)) {
        const raw = fs.readFileSync(HazardAlertEngine.AUDIT_LOG_FILE, 'utf-8');
        this.auditLog = JSON.parse(raw);
      }
    } catch (e: any) {
      console.warn(`[HazardAlertEngine] Could not load state: ${e.message}`);
    }
  }

  private persistState(): void {
    try {
      // Bounded active alerts
      const activeList = Array.from(this.activeAlerts.values());
      fs.writeFileSync(HazardAlertEngine.ACTIVE_ALERTS_FILE, JSON.stringify(activeList, null, 2), 'utf-8');

      // Keep most recent 500 in history
      const historySlice = this.alertHistory.slice(-500);
      fs.writeFileSync(HazardAlertEngine.ALERT_HISTORY_FILE, JSON.stringify(historySlice, null, 2), 'utf-8');

      // Keep most recent 500 audit logs
      const auditSlice = this.auditLog.slice(-500);
      fs.writeFileSync(HazardAlertEngine.AUDIT_LOG_FILE, JSON.stringify(auditSlice, null, 2), 'utf-8');
    } catch (e: any) {
      console.error(`[HazardAlertEngine] State persistence failed: ${e.message}`);
    }
  }

  private logAudit(event: string, details: any): void {
    const entry = {
      timestamp: new Date().toISOString(),
      event,
      details
    };
    this.auditLog.push(entry);
    if (this.auditLog.length > 500) this.auditLog.shift();
  }

  /**
   * Severity order for escalation comparisons.
   */
  public static severityWeight(sev: AlertSeverity): number {
    switch (sev) {
      case 'INFO': return 1;
      case 'WATCH': return 2;
      case 'WARNING': return 3;
      case 'SEVERE': return 4;
      case 'EMERGENCY': return 5;
      default: return 0;
    }
  }

  /**
   * Authoritative detection rules grounded in official Indian and international standards.
   */
  private initializeRules(): void {
    this.rules = [
      // 1. FLOOD — Extreme Rainfall & Inundation
      {
        rule_id: 'RULE_FLOOD_IMD_RAINFALL_EXTREME',
        name: 'IMD Heavy to Extremely Heavy Rainfall Threshold',
        hazard_category: 'FLOOD',
        target_variable: 'ACCUMULATED_RAINFALL_24H',
        min_severity: 'WARNING',
        cooldown_seconds: 21600, // 6h cooldown
        evaluator: (obs) => {
          const val = typeof obs.value === 'number' ? obs.value : parseFloat(String(obs.value));
          if (isNaN(val) || val < 64.5) return null; // IMD: >= 64.5mm is Heavy Rainfall

          let severity: AlertSeverity = 'WARNING';
          let title = `Heavy Rainfall Warning (IMD Criterion: ${val.toFixed(1)} mm/24h)`;
          let recs = ['Avoid low-lying underpasses and waterlogged arterial corridors.', 'Monitor municipal drainage updates.'];

          if (val >= 204.4) {
            severity = 'EMERGENCY';
            title = `Extremely Heavy Rainfall Emergency (${val.toFixed(1)} mm/24h)`;
            recs = ['Immediate flash flood danger. Evacuate subterranean areas and ground-level facilities.', 'Halt non-essential transit along unpaved or flood-prone roads.'];
          } else if (val >= 115.5) {
            severity = 'SEVERE';
            title = `Very Heavy Rainfall Alert (${val.toFixed(1)} mm/24h)`;
            recs = ['High risk of localized urban waterlogging and storm-drain overflow.', 'Exercise extreme caution near stormwater canals.'];
          }

          return {
            isTriggered: true,
            severity,
            title,
            description: `Authoritative meteorological telemetry indicates 24-hour cumulative precipitation of ${val.toFixed(1)} mm exceeding IMD threshold criteria for ${severity.toLowerCase()} flood risk in ${obs.city_name}.`,
            threshold: '64.5 mm (Heavy), 115.5 mm (Very Heavy), 204.4 mm (Extremely Heavy)',
            uncertainty_notes: 'Rainfall measured at physical AWS station. Spatial downscaling to municipal street corridors assumes uniform spatial catchment response.',
            recommended_actions: recs
          };
        }
      },
      // 2. FLOOD — Road Waterlogging & Inundation Depth
      {
        rule_id: 'RULE_FLOOD_ROAD_INUNDATION_DEPTH',
        name: 'Municipal Corridor Inundation Critical Threshold',
        hazard_category: 'FLOOD',
        target_variable: 'FLOOD_INUNDATION_DEPTH_M',
        min_severity: 'WARNING',
        cooldown_seconds: 14400,
        evaluator: (obs) => {
          const val = typeof obs.value === 'number' ? obs.value : parseFloat(String(obs.value));
          if (isNaN(val) || val < 0.25) return null; // 25cm critical for standard vehicular stalling

          let severity: AlertSeverity = 'WARNING';
          let recs = ['Small vehicle transit impaired. Use alternative high-elevation corridors.'];
          if (val >= 0.75) {
            severity = 'EMERGENCY';
            recs = ['Arterial corridor impassable. Total road closure enforced. Emergency service diversions active.'];
          } else if (val >= 0.45) {
            severity = 'SEVERE';
            recs = ['Severe standing water. High probability of vehicle stall and submerged electrical boxes.'];
          }

          return {
            isTriggered: true,
            severity,
            title: `Arterial Road Waterlogging: ${Math.round(val * 100)} cm Depth`,
            description: `Validated municipal water depth measurement of ${(val * 100).toFixed(0)} cm detected on corridor segment in ${obs.city_name}.`,
            threshold: '0.25 m (Impaired), 0.45 m (Severe), 0.75 m (Critical Road Closure)',
            uncertainty_notes: 'Physical water depth verified by municipal telemetry or ground survey. Qualitative citizen observations do not trigger this numeric rule.',
            recommended_actions: recs
          };
        }
      },
      // 3. CYCLONE — Extreme Wind & Gusts
      {
        rule_id: 'RULE_CYCLONE_IMD_WIND_SCALE',
        name: 'IMD Tropical Cyclone Wind Speed Classification',
        hazard_category: 'CYCLONE',
        target_variable: 'WIND_SPEED_10M',
        min_severity: 'WATCH',
        cooldown_seconds: 21600,
        evaluator: (obs) => {
          const val = typeof obs.value === 'number' ? obs.value : parseFloat(String(obs.value));
          if (isNaN(val) || val < 50.0) return null; // km/h

          let severity: AlertSeverity = 'WATCH';
          let catName = 'Deep Depression / Strong Winds';
          let recs = ['Secure loose roof structures, signboards, and outdoor equipment.'];

          if (val >= 118.0) {
            severity = 'EMERGENCY';
            catName = 'Very Severe Cyclonic Storm (>= 118 km/h)';
            recs = ['Stay indoors away from windows. Power grid shutdown anticipated to prevent electrocution.', 'Follow local SDMA evacuation orders.'];
          } else if (val >= 89.0) {
            severity = 'SEVERE';
            catName = 'Severe Cyclonic Storm (89–117 km/h)';
            recs = ['Major damage to thatched/unreinforced roofs. Fallen trees and power line breaks probable.'];
          } else if (val >= 62.0) {
            severity = 'WARNING';
            catName = 'Cyclonic Storm (62–88 km/h)';
            recs = ['Commercial traffic and coastal marine operations suspended. Avoid overhead cables.'];
          }

          return {
            isTriggered: true,
            severity,
            title: `Cyclone & Wind Alert: ${catName} (${val.toFixed(0)} km/h)`,
            description: `Sustained 10m surface winds measured at ${val.toFixed(1)} km/h in ${obs.city_name}, meeting IMD criteria for ${catName}.`,
            threshold: '50 km/h (Watch), 62 km/h (Warning), 89 km/h (Severe), 118 km/h (Emergency)',
            uncertainty_notes: 'Measured by automated surface station anemometer at 10m above ground.',
            recommended_actions: recs
          };
        }
      },
      // 4. HEATWAVE — IMD Temperature Criteria
      {
        rule_id: 'RULE_HEATWAVE_IMD_CRITERIA',
        name: 'IMD Official Heatwave & Severe Heatwave Standard',
        hazard_category: 'HEATWAVE',
        target_variable: 'TEMPERATURE_2M',
        min_severity: 'WARNING',
        cooldown_seconds: 28800, // 8h cooldown
        evaluator: (obs) => {
          const val = typeof obs.value === 'number' ? obs.value : parseFloat(String(obs.value));
          if (isNaN(val) || val < 40.0) return null; // IMD plains threshold: >= 40°C

          let severity: AlertSeverity = 'WARNING';
          let heatType = 'Heatwave (IMD Yellow/Orange Alert)';
          let recs = ['Drink plenty of fluids. Avoid direct sun exposure between 11:00 AM and 4:00 PM.'];

          if (val >= 47.0) {
            severity = 'EMERGENCY';
            heatType = 'Extreme Heatwave Emergency (>= 47°C)';
            recs = ['High risk of heat stroke and cardiovascular stress. Activate municipal cool-roof centers.'];
          } else if (val >= 45.0) {
            severity = 'SEVERE';
            heatType = 'Severe Heatwave (IMD Red Alert >= 45°C)';
            recs = ['Vulnerable populations (infants, elderly, outdoor workers) require urgent thermal refuge.'];
          }

          return {
            isTriggered: true,
            severity,
            title: `Official Heatwave Warning: ${val.toFixed(1)}°C in ${obs.city_name}`,
            description: `Observed surface air temperature of ${val.toFixed(1)}°C exceeds IMD standard criteria for ${heatType}.`,
            threshold: '40.0°C (Heatwave baseline), 45.0°C (Severe Heatwave), 47.0°C (Emergency)',
            uncertainty_notes: 'Measured standard 2-meter shaded thermometer temperature.',
            recommended_actions: recs
          };
        }
      },
      // 5. LIGHTNING & CONVECTIVE STORMS
      {
        rule_id: 'RULE_LIGHTNING_SEVERE_THUNDERSTORM',
        name: 'WMO Severe Thunderstorm & Convective Hazard',
        hazard_category: 'LIGHTNING',
        target_variable: 'WEATHER_CODE_WMO',
        min_severity: 'WARNING',
        cooldown_seconds: 10800,
        evaluator: (obs) => {
          const code = typeof obs.value === 'number' ? obs.value : parseInt(String(obs.value), 10);
          // WMO 95: Thunderstorm, slight or moderate
          // WMO 96: Thunderstorm with slight and moderate hail
          // WMO 99: Thunderstorm, heavy, with hail
          if (code !== 95 && code !== 96 && code !== 99) return null;

          const severity: AlertSeverity = code === 99 ? 'SEVERE' : 'WARNING';
          return {
            isTriggered: true,
            severity,
            title: `Severe Thunderstorm & Lightning Alert (WMO Code ${code})`,
            description: `Active convective cell producing violent lightning and ${code === 99 ? 'heavy hail' : 'moderate thunderstorms'} detected in ${obs.city_name}.`,
            threshold: 'WMO 95 (Thunderstorm), 96/99 (Severe Thunderstorm with Hail)',
            uncertainty_notes: 'Derived from live synoptic weather reporting and Doppler radar convective indices.',
            recommended_actions: [
              'Do not shelter under isolated trees, metal towers, or tin roofs.',
              'Unplug sensitive electrical equipment and avoid open water bodies.'
            ]
          };
        }
      },
      // 6. EARTHQUAKE — USGS Richter Scale
      {
        rule_id: 'RULE_EARTHQUAKE_SEISMIC_MAGNITUDE',
        name: 'USGS Authoritative Earthquake Magnitude Scale',
        hazard_category: 'EARTHQUAKE',
        target_variable: 'EARTHQUAKE_MAGNITUDE',
        min_severity: 'WATCH',
        cooldown_seconds: 3600, // Short cooldown for earthquakes
        evaluator: (obs) => {
          const val = typeof obs.value === 'number' ? obs.value : parseFloat(String(obs.value));
          if (isNaN(val) || val < 4.0) return null;

          let severity: AlertSeverity = 'WATCH';
          let desc = 'Light to Moderate tremor recorded by global seismograph network.';
          let recs = ['Check surroundings for falling debris. Drop, Cover, and Hold On.'];

          if (val >= 7.0) {
            severity = 'EMERGENCY';
            desc = 'Great / Major earthquake causing widespread catastrophic structural damage.';
            recs = ['Immediately evacuate damaged buildings. Expect powerful aftershocks.', 'Shut off gas pipelines and main electrical breakers.'];
          } else if (val >= 6.0) {
            severity = 'SEVERE';
            desc = 'Strong seismic event capable of severe structural damage in populated areas.';
            recs = ['Inspect buildings for load-bearing wall fractures before re-entry.', 'Avoid bridges and flyovers until cleared by engineers.'];
          } else if (val >= 5.0) {
            severity = 'WARNING';
            desc = 'Moderate earthquake causing noticeable shaking and damage to fragile masonry.';
            recs = ['Be alert for aftershocks. Stay away from glass facades.'];
          }

          const depth = obs.metadata?.depth_km !== undefined ? `Depth: ${obs.metadata.depth_km} km` : 'Focal depth pending review';

          return {
            isTriggered: true,
            severity,
            title: `M${val.toFixed(1)} Seismic Event Detected near ${obs.city_name}`,
            description: `USGS Seismological Network recorded M${val.toFixed(1)} event at ${obs.latitude.toFixed(3)}, ${obs.longitude.toFixed(3)}. ${depth}. ${desc}`,
            threshold: 'M4.0 (Watch), M5.0 (Warning), M6.0 (Severe), M7.0+ (Emergency)',
            uncertainty_notes: 'Seismic location and magnitude determined from automated waveform telemetry; subject to authoritative review by NCS / USGS seismologists.',
            recommended_actions: recs
          };
        }
      },
      // 7. TSUNAMI — Oceanic Surge & Wave Advisory
      {
        rule_id: 'RULE_TSUNAMI_INCOIS_WARNING',
        name: 'INCOIS / PTWC Coastal Tsunami & Storm Surge Threat',
        hazard_category: 'TSUNAMI',
        target_variable: 'TSUNAMI_FLAG',
        min_severity: 'SEVERE',
        cooldown_seconds: 7200,
        evaluator: (obs) => {
          const isFlagged = obs.value === 1 || obs.value === true || String(obs.value).toLowerCase() === 'true';
          if (!isFlagged) return null;

          return {
            isTriggered: true,
            severity: 'EMERGENCY',
            title: `URGENT: Tsunami Threat Advisory for Coastal Region (${obs.city_name})`,
            description: `Official tsunami propagation flag triggered following major undersea tectonic dislocation. Threat to low-lying coastal beaches and ports.`,
            threshold: 'Tsunami propagation model trigger (INCOIS / PTWC / USGS)',
            uncertainty_notes: 'Based on ocean bottom pressure gauges and coastal tide-gauge telemetry.',
            recommended_actions: [
              'Move inland and to high ground immediately.',
              'Do not approach the coast to observe water recession.',
              'Follow instructions broadcast by Indian Coast Guard and State Disaster Management Authorities.'
            ]
          };
        }
      },
      // 8. LANDSLIDE — Slope & Rainfall Trigger
      {
        rule_id: 'RULE_LANDSLIDE_SLOPE_RAINFALL',
        name: 'GSI Landslide Rainfall Threshold on Steep Slopes',
        hazard_category: 'LANDSLIDE',
        target_variable: 'LANDSLIDE_SUSCEPTIBILITY_INDEX',
        min_severity: 'WARNING',
        cooldown_seconds: 21600,
        evaluator: (obs) => {
          const val = typeof obs.value === 'number' ? obs.value : parseFloat(String(obs.value));
          if (isNaN(val) || val < 0.70) return null;

          const severity: AlertSeverity = val >= 0.88 ? 'SEVERE' : 'WARNING';
          return {
            isTriggered: true,
            severity,
            title: `High Landslide Susceptibility Alert: ${obs.city_name}`,
            description: `Critical saturation and slope destabilization index of ${val.toFixed(2)} exceeds Geological Survey of India threshold along ghat / hilly corridors.`,
            threshold: '0.70 (Warning), 0.88 (Severe Slope Failure Danger)',
            uncertainty_notes: 'Calculated from antecedent 72h precipitation combined with high-resolution digital elevation slope gradient.',
            recommended_actions: [
              'Restrict travel on hilly highway cuttings and unstable ghat roads.',
              'Watch for sudden muddy water flow from hillside slopes.'
            ]
          };
        }
      },
      // 9. WILDFIRE — Fire Weather Index
      {
        rule_id: 'RULE_WILDFIRE_FIRE_WEATHER_CRITICAL',
        name: 'Forest Survey of India High Fire Danger Index',
        hazard_category: 'WILDFIRE',
        target_variable: 'FIRE_WEATHER_INDEX',
        min_severity: 'WARNING',
        cooldown_seconds: 21600,
        evaluator: (obs) => {
          const val = typeof obs.value === 'number' ? obs.value : parseFloat(String(obs.value));
          if (isNaN(val) || val < 25.0) return null;

          const severity: AlertSeverity = val >= 40.0 ? 'SEVERE' : 'WARNING';
          return {
            isTriggered: true,
            severity,
            title: `Forest Fire / Wildfire Risk Alert (FWI ${val.toFixed(1)})`,
            description: `Elevated Fire Weather Index (${val.toFixed(1)}) under high temperatures, low humidity, and gusting winds in peripheral peri-urban forest zone near ${obs.city_name}.`,
            threshold: '25.0 (High Danger), 40.0 (Very High / Extreme Danger)',
            uncertainty_notes: 'Calculated using Canadian FWI standard adapted for Indian subtropical forest fuel types.',
            recommended_actions: [
              'Zero open-field stubble burning or untended fires permitted.',
              'Deploy forest department fire-watch patrols along sanctuary boundaries.'
            ]
          };
        }
      },
      // 10. OTHER — Severe Urban Air Quality (AQI / PM2.5)
      {
        rule_id: 'RULE_AIR_QUALITY_SEVERE_CPCB',
        name: 'CPCB Severe Air Quality Emergency Index',
        hazard_category: 'OTHER',
        target_variable: 'PM25_UG_M3',
        min_severity: 'WARNING',
        cooldown_seconds: 21600,
        evaluator: (obs) => {
          const val = typeof obs.value === 'number' ? obs.value : parseFloat(String(obs.value));
          if (isNaN(val) || val < 120.0) return null; // CPCB: > 120 µg/m³ is Very Poor, > 250 is Severe

          const severity: AlertSeverity = val >= 250.0 ? 'SEVERE' : 'WARNING';
          return {
            isTriggered: true,
            severity,
            title: `Hazardous Air Quality Alert (PM2.5: ${val.toFixed(0)} µg/m³)`,
            description: `Continuous Ambient Air Quality station in ${obs.city_name} recorded PM2.5 concentration of ${val.toFixed(1)} µg/m³, exceeding CPCB Severe threshold.`,
            threshold: '120 µg/m³ (Very Poor), 250 µg/m³ (Severe / Hazardous)',
            uncertainty_notes: 'Measured by Beta Attenuation Monitor (BAM) surface ambient air quality sensor.',
            recommended_actions: [
              'Avoid all strenuous outdoor physical activity.',
              'High-efficiency particle masks (N95) recommended for vulnerable citizens.'
            ]
          };
        }
      }
    ];
  }

  /**
   * Evaluate a single incoming normalized observation against all relevant rules.
   */
  public async evaluateObservation(obs: NormalizedHazardObservation): Promise<HazardAlertRecord | null> {
    const matchedRules = this.rules.filter(
      r => r.hazard_category === obs.hazard_category && r.target_variable === obs.variable
    );

    if (matchedRules.length === 0) return null;

    for (const rule of matchedRules) {
      const evalResult = rule.evaluator(obs);
      if (!evalResult || !evalResult.isTriggered) continue;

      const idempotencyKey = `${obs.hazard_category}::${obs.city_id}::${rule.rule_id}`;
      const existingAlert = this.activeAlerts.get(idempotencyKey);
      const now = new Date();
      const nowIso = now.toISOString();

      // Check if this is an existing active alert
      if (existingAlert && existingAlert.is_active) {
        const prevWeight = HazardAlertEngine.severityWeight(existingAlert.severity);
        const newWeight = HazardAlertEngine.severityWeight(evalResult.severity);

        // Escalation check: if severity has increased, bypass cooldown!
        if (newWeight > prevWeight) {
          const transition: AlertTransition = {
            timestamp: nowIso,
            action: 'ESCALATION',
            from_severity: existingAlert.severity,
            to_severity: evalResult.severity,
            reason: `Observation ${obs.variable}=${obs.value} escalated severity from ${existingAlert.severity} to ${evalResult.severity}.`,
            actor: 'SYSTEM_RULE_ENGINE'
          };

          existingAlert.severity = evalResult.severity;
          existingAlert.action_type = 'ESCALATION';
          existingAlert.title = evalResult.title;
          existingAlert.description = evalResult.description;
          existingAlert.observation_timestamp = obs.observation_timestamp;
          existingAlert.received_timestamp = obs.received_timestamp;
          existingAlert.evidence_summary = {
            variable: obs.variable,
            value: obs.value,
            unit: obs.unit,
            threshold: evalResult.threshold,
            raw_hash: obs.raw_payload_hash
          };
          existingAlert.history.push(transition);
          existingAlert.email_dispatch_status = 'QUEUED';

          this.logAudit('ALERT_ESCALATED', { idempotencyKey, from: transition.from_severity, to: transition.to_severity });
          this.persistState();

          // Dispatch escalation email immediately
          EmailAlertService.getInstance().queueAlertEmail(existingAlert).catch(e => {
            console.warn(`[HazardAlertEngine] Failed to queue escalation email: ${e.message}`);
          });

          return existingAlert;
        }

        // Routine repeat within cooldown window -> suppress duplicate email
        const lastIssuedMs = new Date(existingAlert.issued_at).getTime();
        const elapsedSec = (now.getTime() - lastIssuedMs) / 1000;

        if (elapsedSec < rule.cooldown_seconds) {
          // Cooldown active: update latest observation timestamp without triggering duplicate email
          existingAlert.observation_timestamp = obs.observation_timestamp;
          existingAlert.received_timestamp = obs.received_timestamp;
          existingAlert.evidence_summary.value = obs.value;
          this.persistState();
          return existingAlert;
        }

        // Cooldown expired: emit UPDATE notification
        const transition: AlertTransition = {
          timestamp: nowIso,
          action: 'UPDATE',
          from_severity: existingAlert.severity,
          to_severity: evalResult.severity,
          reason: `Subsequent observation confirmed ongoing hazard condition after cooldown window.`,
          actor: 'SYSTEM_RULE_ENGINE'
        };

        existingAlert.action_type = 'UPDATE';
        existingAlert.issued_at = nowIso;
        existingAlert.observation_timestamp = obs.observation_timestamp;
        existingAlert.history.push(transition);
        existingAlert.email_dispatch_status = 'QUEUED';

        this.logAudit('ALERT_UPDATED', { idempotencyKey });
        this.persistState();

        EmailAlertService.getInstance().queueAlertEmail(existingAlert).catch(() => {});
        return existingAlert;
      }

      // New Alert
      const alertId = `ALT_${obs.hazard_category}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const initialTransition: AlertTransition = {
        timestamp: nowIso,
        action: 'NEW',
        to_severity: evalResult.severity,
        reason: `Initial trigger from rule ${rule.name}. Variable: ${obs.variable}=${obs.value} ${obs.unit}`,
        actor: 'SYSTEM_RULE_ENGINE'
      };

      const newAlert: HazardAlertRecord = {
        alert_id: alertId,
        idempotency_key: idempotencyKey,
        hazard_category: obs.hazard_category,
        severity: evalResult.severity,
        action_type: 'NEW',
        title: evalResult.title,
        description: evalResult.description,
        city_id: obs.city_id,
        city_name: obs.city_name,
        region_name: obs.metadata?.region || 'National Territory',
        latitude: obs.latitude,
        longitude: obs.longitude,
        affected_radius_km: obs.metadata?.radius_km || 15,
        triggering_rule_id: rule.rule_id,
        triggering_rule_name: rule.name,
        provenance_type: obs.provenance_type,
        source_id: obs.source_id,
        source_provider: obs.provider,
        source_advisory_url: obs.metadata?.source_url,
        observation_timestamp: obs.observation_timestamp,
        received_timestamp: obs.received_timestamp,
        issued_at: nowIso,
        valid_until: new Date(now.getTime() + rule.cooldown_seconds * 1000).toISOString(),
        is_active: true,
        is_acknowledged: false,
        email_dispatch_status: 'QUEUED',
        evidence_summary: {
          variable: obs.variable,
          value: obs.value,
          unit: obs.unit,
          threshold: evalResult.threshold,
          raw_hash: obs.raw_payload_hash
        },
        uncertainty_notes: evalResult.uncertainty_notes,
        recommended_actions: evalResult.recommended_actions,
        history: [initialTransition]
      };

      this.activeAlerts.set(idempotencyKey, newAlert);
      this.alertHistory.push(newAlert);
      this.logAudit('ALERT_CREATED', { alertId, idempotencyKey, severity: newAlert.severity });
      this.persistState();

      // Dispatch alert email
      EmailAlertService.getInstance().queueAlertEmail(newAlert).catch(e => {
        console.warn(`[HazardAlertEngine] Failed to queue email: ${e.message}`);
      });

      return newAlert;
    }

    return null;
  }

  /**
   * Human / Admin acknowledgement of an active alert.
   */
  public acknowledgeAlert(alertId: string, acknowledgedBy: string): { success: boolean; message: string; alert?: HazardAlertRecord } {
    let targetAlert: HazardAlertRecord | undefined;
    for (const alert of this.activeAlerts.values()) {
      if (alert.alert_id === alertId) {
        targetAlert = alert;
        break;
      }
    }

    if (!targetAlert) {
      return { success: false, message: 'Alert ID not found in active alerts.' };
    }

    targetAlert.is_acknowledged = true;
    targetAlert.acknowledged_by = acknowledgedBy;
    targetAlert.acknowledged_at = new Date().toISOString();

    const transition: AlertTransition = {
      timestamp: new Date().toISOString(),
      action: 'UPDATE',
      to_severity: targetAlert.severity,
      reason: `Alert acknowledged by authorized operator: ${acknowledgedBy}`,
      actor: 'ADMIN_USER'
    };
    targetAlert.history.push(transition);

    this.logAudit('ALERT_ACKNOWLEDGED', { alertId, acknowledgedBy });
    this.persistState();

    return { success: true, message: `Alert ${alertId} successfully acknowledged.`, alert: targetAlert };
  }

  /**
   * Explicit resolution or cancellation of an active alert.
   */
  public resolveAlert(alertId: string, resolvedBy: string, resolutionReason: string): { success: boolean; message: string } {
    let keyToRemove: string | null = null;
    let targetAlert: HazardAlertRecord | undefined;

    for (const [key, alert] of this.activeAlerts.entries()) {
      if (alert.alert_id === alertId) {
        keyToRemove = key;
        targetAlert = alert;
        break;
      }
    }

    if (!targetAlert || !keyToRemove) {
      return { success: false, message: 'Alert ID not found in active alerts.' };
    }

    const nowIso = new Date().toISOString();
    targetAlert.is_active = false;
    targetAlert.action_type = 'RESOLVED';

    const transition: AlertTransition = {
      timestamp: nowIso,
      action: 'RESOLVED',
      to_severity: targetAlert.severity,
      reason: `Alert resolved by operator (${resolvedBy}): ${resolutionReason}`,
      actor: 'ADMIN_USER'
    };
    targetAlert.history.push(transition);

    this.activeAlerts.delete(keyToRemove);
    this.logAudit('ALERT_RESOLVED', { alertId, resolvedBy, reason: resolutionReason });
    this.persistState();

    return { success: true, message: `Alert ${alertId} resolved.` };
  }

  public getActiveAlerts(): HazardAlertRecord[] {
    return Array.from(this.activeAlerts.values());
  }

  public getAlertHistory(limit = 100): HazardAlertRecord[] {
    return this.alertHistory.slice(-limit).reverse();
  }

  public getAuditLogs(limit = 100): Array<{ timestamp: string; event: string; details: any }> {
    return this.auditLog.slice(-limit).reverse();
  }
}
