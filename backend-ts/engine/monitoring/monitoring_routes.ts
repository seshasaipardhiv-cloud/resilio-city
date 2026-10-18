/**
 * Resilio City — Stage R13 Multi-Hazard Monitoring & Alerting REST Routes
 * Authoritative feeds, real-time health, alert management, and email dispatch APIs.
 */

import crypto from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import { MonitoringScheduler } from './monitoring_scheduler.js';
import { HazardAlertEngine } from './alert_engine.js';
import { EmailAlertService } from '../notifications/email_service.js';
import { HazardCategory, AlertSeverity, ProvenanceType } from './hazard_types.js';
import { verifyToken, getTokenFromHeader, getAllPetitions } from '../auth_petition_engine.js';
import { CityRegistry } from '../city_registry.js';
import { CityPackageService } from '../canonical_city_package.js';

export const monitoringRouter = Router();

export const ALL_MONITORED_HAZARD_CATEGORIES: HazardCategory[] = [
  'FLOOD',
  'CYCLONE',
  'HEATWAVE',
  'LIGHTNING',
  'EARTHQUAKE',
  'TSUNAMI',
  'LANDSLIDE',
  'WILDFIRE',
  'DROUGHT',
  'OTHER'
];

/**
 * Authentication & Authorization Guard for Alert Operations.
 * Protects alert acknowledgement, resolution, test email dispatch, and SMTP verification.
 * Enforces strict role-based access control (admin or operator role required).
 */
export function requireAlertsAuth(req: Request, res: Response, next: NextFunction): void {
  const token = getTokenFromHeader(req.headers.authorization);
  if (!token) {
    res.status(401).json({
      success: false,
      error: 'UNAUTHORIZED: Authentication token required for alert modifications and dispatch operations.'
    });
    return;
  }

  const payload = verifyToken(token);
  if (!payload) {
    res.status(403).json({
      success: false,
      error: 'FORBIDDEN: Invalid or expired authentication token.'
    });
    return;
  }

  // Role-Based Authorization Guard: Only admin and operator roles are permitted
  if (payload.role !== 'admin' && payload.role !== 'operator') {
    res.status(403).json({
      success: false,
      error: 'FORBIDDEN: Insufficient permissions for alert operations (requires admin or operator role).'
    });
    return;
  }

  (req as any).user = payload;
  next();
}

// ── 1. System Health & Summary ───────────────────────────────────────────────
monitoringRouter.get(['/api/monitoring/health', '/monitoring/health'], (_req: Request, res: Response) => {
  try {
    const health = MonitoringScheduler.getInstance().getSystemHealth();
    res.json({ success: true, health });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 2. Monitored Feeds & Operational Health ──────────────────────────────────
monitoringRouter.get(['/api/monitoring/sources', '/monitoring/sources'], (_req: Request, res: Response) => {
  try {
    const sources = MonitoringScheduler.getInstance().getAllFeedHealth();
    res.json({ success: true, sources, total: sources.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 3. Latest Normalized Hazard Observations ─────────────────────────────────
monitoringRouter.get(['/api/monitoring/observations', '/monitoring/observations'], (req: Request, res: Response) => {
  try {
    const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 100;
    const category = req.query.category as HazardCategory | undefined;
    const cityId = req.query.city_id as string | undefined;

    let observations = MonitoringScheduler.getInstance().getRecentObservations(limit);

    if (category) {
      observations = observations.filter(o => o.hazard_category === category);
    }
    if (cityId) {
      observations = observations.filter(o => o.city_id === cityId);
    }

    res.json({ success: true, observations, count: observations.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 4. Trigger Immediate Monitoring Ingestion Cycle ──────────────────────────
monitoringRouter.post(['/api/monitoring/cycle', '/monitoring/cycle'], requireAlertsAuth, async (_req: Request, res: Response) => {
  try {
    const result = await MonitoringScheduler.getInstance().executeCycle();
    res.json({ success: true, message: 'Monitoring cycle executed successfully.', result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 5. Active Hazard Alerts ──────────────────────────────────────────────────
monitoringRouter.get(['/api/alerts/active', '/alerts/active'], (_req: Request, res: Response) => {
  try {
    const alerts = HazardAlertEngine.getInstance().getActiveAlerts();
    res.json({ success: true, alerts, count: alerts.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 6. Alert History & Audit Trail ───────────────────────────────────────────
monitoringRouter.get(['/api/alerts/history', '/alerts/history'], (req: Request, res: Response) => {
  try {
    const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 100;
    const history = HazardAlertEngine.getInstance().getAlertHistory(limit);
    res.json({ success: true, history, count: history.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

monitoringRouter.get(['/api/alerts/audit', '/alerts/audit'], (req: Request, res: Response) => {
  try {
    const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 100;
    const auditLogs = HazardAlertEngine.getInstance().getAuditLogs(limit);
    res.json({ success: true, auditLogs, count: auditLogs.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 7. Alert Acknowledgement (Protected) ─────────────────────────────────────
monitoringRouter.post(['/api/alerts/:id/acknowledge', '/alerts/:id/acknowledge'], requireAlertsAuth, (req: Request, res: Response) => {
  try {
    const alertId = req.params.id as string;
    const user = (req as any).user;
    const acknowledgedBy = user?.username || user?.name || req.body.acknowledged_by || 'Control Room Operator';
    const result = HazardAlertEngine.getInstance().acknowledgeAlert(alertId, acknowledgedBy);
    if (!result.success) {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 8. Alert Resolution (Protected) ──────────────────────────────────────────
monitoringRouter.post(['/api/alerts/:id/resolve', '/alerts/:id/resolve'], requireAlertsAuth, (req: Request, res: Response) => {
  try {
    const alertId = req.params.id as string;
    const user = (req as any).user;
    const resolvedBy = user?.username || user?.name || req.body.resolved_by || 'Control Room Operator';
    const reason = req.body.reason || 'Hazard condition normalized / official advisory expired';
    const result = HazardAlertEngine.getInstance().resolveAlert(alertId, resolvedBy, reason);
    if (!result.success) {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 9. Email Settings & Diagnostics ──────────────────────────────────────────
monitoringRouter.get(['/api/alerts/email-settings', '/alerts/email-settings'], (_req: Request, res: Response) => {
  try {
    const settings = EmailAlertService.getInstance().getSettingsSummary();
    res.json({ success: true, settings });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 10. Verify Relay / SMTP Credentials without Email Dispatch (Protected) ───────────
monitoringRouter.post(
  ['/api/alerts/verify-relay', '/alerts/verify-relay', '/api/alerts/verify-smtp', '/alerts/verify-smtp'],
  requireAlertsAuth,
  async (_req: Request, res: Response) => {
    try {
      const result = await EmailAlertService.getInstance().verifyConnection();
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
);

// ── 11. Send Controlled Test Email to seshasaipardhiv@gmail.com (Protected) ──
monitoringRouter.post(['/api/alerts/test-email', '/alerts/test-email'], requireAlertsAuth, async (req: Request, res: Response) => {
  try {
    const configuredPrimary = (process.env.ALERT_PRIMARY_RECIPIENT || EmailAlertService.DEFAULT_RECIPIENT).trim().toLowerCase();
    const requestedRecipient = req.body.recipient ? String(req.body.recipient).trim().toLowerCase() : configuredPrimary;

    if (requestedRecipient !== configuredPrimary && requestedRecipient !== EmailAlertService.DEFAULT_RECIPIENT.toLowerCase()) {
      res.status(400).json({
        success: false,
        error: `INVALID_RECIPIENT: Outbound test emails are strictly locked to the authorized primary recipient (${EmailAlertService.DEFAULT_RECIPIENT}). Arbitrary relaying is prohibited.`
      });
      return;
    }

    const result = await EmailAlertService.getInstance().sendTestEmail(configuredPrimary);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 12. Outbox Queue Inspection & Retry ──────────────────────────────────────
monitoringRouter.get(['/api/alerts/outbox', '/alerts/outbox'], (req: Request, res: Response) => {
  try {
    const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 50;
    const outbox = EmailAlertService.getInstance().getOutboxItems(limit);
    res.json({ success: true, outbox, count: outbox.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

monitoringRouter.post(['/api/alerts/outbox/:id/retry', '/alerts/outbox/:id/retry'], requireAlertsAuth, async (req: Request, res: Response) => {
  try {
    const emailId = req.params.id as string;
    const result = await EmailAlertService.getInstance().retryQueuedEmail(emailId);
    if (!result.success) {
      res.status(404).json(result);
      return;
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 13. Stage R13.1.3: Red-Zone Monitoring Alert Snapshot ────────────────────

export interface MonitoredCityInfo {
  city_id: string;
  city_name: string;
  state: string;
  country: string;
  center: [number, number];
  municipality_name?: string;
  source_type: 'VERIFIED_MUNICIPALITY' | 'CANONICAL_PACKAGE' | 'USER_PETITION';
}

export interface CityHazardSnapshotDetail {
  zone: 'RED' | 'AMBER' | 'GREEN' | 'UNKNOWN';
  severity?: AlertSeverity | undefined;
  alert_id?: string | undefined;
  title?: string | undefined;
  description?: string | undefined;
  triggering_rule_id?: string | undefined;
  triggering_rule_name?: string | undefined;
  threshold?: number | string | undefined;
  observed_value?: any;
  unit?: string | undefined;
  evidence_provenance?: ProvenanceType | undefined;
  source_provider?: string | undefined;
  source_timestamp?: string | undefined;
  evaluation_timestamp: string;
  is_fresh: boolean;
  freshness_status: 'FRESH' | 'AGING' | 'STALE' | 'UNKNOWN';
  rationale: string;
  dashboard_url?: string | undefined;
}

export interface CityAlertSnapshotEntry {
  city_id: string;
  city_name: string;
  state: string;
  country: string;
  center: [number, number];
  overall_zone: 'RED' | 'AMBER' | 'GREEN' | 'UNKNOWN';
  highest_severity?: AlertSeverity | undefined;
  active_red_hazards: HazardCategory[];
  hazards: Record<HazardCategory, CityHazardSnapshotDetail>;
  source_type: 'VERIFIED_MUNICIPALITY' | 'CANONICAL_PACKAGE' | 'USER_PETITION';
}

/**
 * Dynamically queries all registered municipal entities eligible for monitoring.
 * Discovers verified municipalities, canonical city packages, and user-submitted petitions.
 */
export function getAllMonitoredCities(): MonitoredCityInfo[] {
  const citiesMap = new Map<string, MonitoredCityInfo>();

  // 1. From CityRegistry (verified municipal corporations)
  try {
    const regCities = CityRegistry.getAllCities();
    for (const c of regCities) {
      const normId = CityRegistry.normalizeCityId(c.city_id);
      if (!citiesMap.has(normId)) {
        citiesMap.set(normId, {
          city_id: normId,
          city_name: c.display_name,
          state: c.state,
          country: c.country || 'India',
          center: c.center,
          municipality_name: c.municipality_name,
          source_type: 'VERIFIED_MUNICIPALITY'
        });
      }
    }
  } catch (e: any) {
    console.warn('[AlertSnapshot] Notice: CityRegistry lookup warning:', e.message);
  }

  // 2. From CityPackageService (packages stored on disk)
  try {
    const pkgs = CityPackageService.getAllCityPackages();
    for (const p of pkgs) {
      const normId = CityRegistry.normalizeCityId(p.city_id);
      if (!citiesMap.has(normId)) {
        const centerLon = p.center_lon || (p.boundary?.bbox ? (p.boundary.bbox[0] + p.boundary.bbox[2]) / 2 : 77.0);
        const centerLat = p.center_lat || (p.boundary?.bbox ? (p.boundary.bbox[1] + p.boundary.bbox[3]) / 2 : 20.0);
        citiesMap.set(normId, {
          city_id: normId,
          city_name: p.official_name,
          state: p.state || 'India',
          country: p.country || 'India',
          center: [centerLon, centerLat],
          municipality_name: p.municipality_name,
          source_type: 'CANONICAL_PACKAGE'
        });
      }
    }
  } catch (e: any) {
    console.warn('[AlertSnapshot] Notice: CityPackage lookup warning:', e.message);
  }

  // 3. From Petitions (user-added cities in petitions.json)
  try {
    const petitions = getAllPetitions();
    for (const pet of petitions) {
      const id = pet.city_id || pet.city_name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      const normId = CityRegistry.normalizeCityId(id);
      if (!citiesMap.has(normId)) {
        const centerLon = pet.longitude || 77.0;
        const centerLat = pet.latitude || 20.0;
        citiesMap.set(normId, {
          city_id: normId,
          city_name: pet.city_name,
          state: pet.state || 'India',
          country: pet.country || 'India',
          center: [centerLon, centerLat],
          source_type: 'USER_PETITION'
        });
      }
    }
  } catch (e: any) {
    console.warn('[AlertSnapshot] Notice: Petitions lookup warning:', e.message);
  }

  return Array.from(citiesMap.values());
}

/**
 * Authenticates requests to the protected alert snapshot endpoint.
 * Accepts:
 *  1. Dedicated constant-time server-to-server secret: `X-Resilio-Monitor-Secret`
 *     matching environment variable `CITY_ALERT_MONITOR_SECRET`.
 *  2. Authenticated operator or admin JWT Bearer token (for UI / operator tools).
 * Returns 401 UNAUTHORIZED on invalid or missing credentials.
 */
export function authenticateMonitorSecret(req: Request, res: Response, next: NextFunction): void {
  const configuredSecret = process.env.CITY_ALERT_MONITOR_SECRET?.trim();
  const providedSecret = (req.headers['x-resilio-monitor-secret'] as string | undefined)?.trim();

  // If a valid operator or admin JWT is present, allow access
  const authHeader = req.headers.authorization;
  if (authHeader) {
    const token = getTokenFromHeader(authHeader);
    if (token) {
      const payload = verifyToken(token);
      if (payload && (payload.role === 'admin' || payload.role === 'operator')) {
        (req as any).user = payload;
        return next();
      }
    }
  }

  // Constant-time server-to-server secret validation
  if (!configuredSecret) {
    res.status(401).json({
      success: false,
      error: 'UNAUTHORIZED: Server environment variable CITY_ALERT_MONITOR_SECRET is not configured.'
    });
    return;
  }

  if (!providedSecret) {
    res.status(401).json({
      success: false,
      error: 'UNAUTHORIZED: Missing X-Resilio-Monitor-Secret header.'
    });
    return;
  }

  // Use sha256 buffer hash comparison to guarantee equal length and prevent timing side channels
  const hashProvided = crypto.createHash('sha256').update(providedSecret).digest();
  const hashConfigured = crypto.createHash('sha256').update(configuredSecret).digest();

  if (!crypto.timingSafeEqual(hashProvided, hashConfigured)) {
    res.status(401).json({
      success: false,
      error: 'UNAUTHORIZED: Invalid X-Resilio-Monitor-Secret header.'
    });
    return;
  }

  next();
}

/**
 * GET /api/monitoring/alert-snapshot
 * Returns a complete, canonical hazard-zone status snapshot across all registered cities.
 * Integrates directly with the Google Apps Script scheduled polling worker to trigger red-zone alerts.
 */
monitoringRouter.get(
  ['/api/monitoring/alert-snapshot', '/monitoring/alert-snapshot'],
  authenticateMonitorSecret,
  (req: Request, res: Response) => {
    try {
      const nowIso = new Date().toISOString();
      const registeredCities = getAllMonitoredCities();
      const activeAlerts = HazardAlertEngine.getInstance().getActiveAlerts();
      const recentObservations = MonitoringScheduler.getInstance().getRecentObservations(500);

      const filterCityId = req.query.city_id ? String(req.query.city_id).trim().toLowerCase() : undefined;
      const filterZone = req.query.zone ? String(req.query.zone).trim().toUpperCase() : undefined;

      let redZoneCount = 0;
      let amberZoneCount = 0;
      let greenZoneCount = 0;
      let unknownCount = 0;
      let totalActiveRedHazards = 0;

      const processedCities: CityAlertSnapshotEntry[] = [];

      for (const city of registeredCities) {
        const normCityId = CityRegistry.normalizeCityId(city.city_id);

        // Filter alerts for this city
        const cityAlerts = activeAlerts.filter(a => {
          const alertNorm = CityRegistry.normalizeCityId(a.city_id);
          return alertNorm === normCityId || a.city_id === normCityId;
        });

        // Filter observations for this city
        const cityObservations = recentObservations.filter(o => {
          const obsNorm = CityRegistry.normalizeCityId(o.city_id);
          return obsNorm === normCityId || o.city_id === normCityId;
        });

        const hazardsMap = {} as Record<HazardCategory, CityHazardSnapshotDetail>;
        const activeRedHazards: HazardCategory[] = [];

        for (const cat of ALL_MONITORED_HAZARD_CATEGORIES) {
          const categoryAlerts = cityAlerts.filter(a => a.hazard_category === cat);

          if (categoryAlerts.length > 0) {
            // Sort alerts by highest severity
            categoryAlerts.sort((a, b) => HazardAlertEngine.severityWeight(b.severity) - HazardAlertEngine.severityWeight(a.severity));
            const topAlert = categoryAlerts[0]!;
            const isRed = topAlert.severity === 'SEVERE' || topAlert.severity === 'EMERGENCY';
            const isAmber = topAlert.severity === 'WARNING' || topAlert.severity === 'WATCH';
            const zone: 'RED' | 'AMBER' | 'GREEN' | 'UNKNOWN' = isRed ? 'RED' : (isAmber ? 'AMBER' : 'AMBER');

            if (isRed) {
              activeRedHazards.push(cat);
              totalActiveRedHazards++;
            }

            hazardsMap[cat] = {
              zone,
              severity: topAlert.severity,
              alert_id: topAlert.alert_id,
              title: topAlert.title,
              description: topAlert.description,
              triggering_rule_id: topAlert.triggering_rule_id,
              triggering_rule_name: topAlert.triggering_rule_name,
              threshold: topAlert.evidence_summary?.threshold,
              observed_value: topAlert.evidence_summary?.value,
              unit: topAlert.evidence_summary?.unit,
              evidence_provenance: topAlert.provenance_type,
              source_provider: topAlert.source_provider,
              source_timestamp: topAlert.observation_timestamp,
              evaluation_timestamp: topAlert.issued_at || nowIso,
              is_fresh: true,
              freshness_status: 'FRESH',
              rationale: topAlert.description || `Active ${topAlert.severity} alert triggered by authoritative rule ${topAlert.triggering_rule_name}.`,
              dashboard_url: `/monitoring/alerts/${topAlert.alert_id}`
            };
          } else {
            // No active alert: check observations for safe conditions vs missing/stale telemetry
            const categoryObs = cityObservations.filter(o => o.hazard_category === cat);

            if (categoryObs.length > 0) {
              const latestObs = categoryObs[categoryObs.length - 1]!;
              const obsTime = new Date(latestObs.observation_timestamp || latestObs.received_timestamp).getTime();
              const ageMs = Date.now() - obsTime;
              const maxFreshMs = 24 * 3600 * 1000; // 24 hours

              if (ageMs <= maxFreshMs) {
                // Authoritative data is fresh and within safe limits
                hazardsMap[cat] = {
                  zone: 'GREEN',
                  evaluation_timestamp: nowIso,
                  observed_value: latestObs.value,
                  unit: latestObs.unit,
                  evidence_provenance: latestObs.provenance_type,
                  source_provider: latestObs.provider,
                  source_timestamp: latestObs.observation_timestamp,
                  is_fresh: true,
                  freshness_status: ageMs <= 3600 * 1000 ? 'FRESH' : 'AGING',
                  rationale: `Authoritative observation (${latestObs.variable}: ${latestObs.value} ${latestObs.unit}) is within normal parameters.`
                };
              } else {
                // Telemetry is older than 24 hours -> UNKNOWN / STALE. Never report stale data as GREEN!
                hazardsMap[cat] = {
                  zone: 'UNKNOWN',
                  evaluation_timestamp: nowIso,
                  observed_value: latestObs.value,
                  unit: latestObs.unit,
                  source_provider: latestObs.provider,
                  source_timestamp: latestObs.observation_timestamp,
                  is_fresh: false,
                  freshness_status: 'STALE',
                  rationale: `Telemetry is stale (${Math.round(ageMs / 3600000)}h old). Stale telemetry cannot be confirmed GREEN.`
                };
              }
            } else {
              // No observations available for this city/hazard -> UNKNOWN / UNAVAILABLE. Never report missing data as GREEN!
              hazardsMap[cat] = {
                zone: 'UNKNOWN',
                evaluation_timestamp: nowIso,
                is_fresh: false,
                freshness_status: 'UNKNOWN',
                rationale: `No authoritative observations ingested for ${cat} in this municipality. Cannot be confirmed GREEN.`
              };
            }
          }
        }

        // Compute overall zone
        const redCats = Object.keys(hazardsMap).filter(k => hazardsMap[k as HazardCategory].zone === 'RED') as HazardCategory[];
        const amberCats = Object.keys(hazardsMap).filter(k => hazardsMap[k as HazardCategory].zone === 'AMBER') as HazardCategory[];
        const greenCats = Object.keys(hazardsMap).filter(k => hazardsMap[k as HazardCategory].zone === 'GREEN') as HazardCategory[];

        let overallZone: 'RED' | 'AMBER' | 'GREEN' | 'UNKNOWN' = 'UNKNOWN';
        if (redCats.length > 0) {
          overallZone = 'RED';
          redZoneCount++;
        } else if (amberCats.length > 0) {
          overallZone = 'AMBER';
          amberZoneCount++;
        } else if (greenCats.length > 0) {
          overallZone = 'GREEN';
          greenZoneCount++;
        } else {
          overallZone = 'UNKNOWN';
          unknownCount++;
        }

        let highestSeverity: AlertSeverity | undefined = undefined;
        if (cityAlerts.length > 0) {
          cityAlerts.sort((a, b) => HazardAlertEngine.severityWeight(b.severity) - HazardAlertEngine.severityWeight(a.severity));
          highestSeverity = cityAlerts[0]?.severity;
        }

        const cityEntry: CityAlertSnapshotEntry = {
          city_id: normCityId,
          city_name: city.city_name,
          state: city.state,
          country: city.country,
          center: city.center,
          overall_zone: overallZone,
          highest_severity: highestSeverity,
          active_red_hazards: activeRedHazards,
          hazards: hazardsMap,
          source_type: city.source_type
        };

        // Filter checks if requested
        if (filterCityId && normCityId !== filterCityId && !city.city_id.toLowerCase().includes(filterCityId)) {
          continue;
        }
        if (filterZone && overallZone !== filterZone) {
          continue;
        }

        processedCities.push(cityEntry);
      }

      res.json({
        success: true,
        snapshot_timestamp: nowIso,
        total_cities_registered: registeredCities.length,
        cities_in_snapshot: processedCities.length,
        red_zone_count: redZoneCount,
        amber_zone_count: amberZoneCount,
        green_zone_count: greenZoneCount,
        unknown_count: unknownCount,
        total_active_red_hazards: totalActiveRedHazards,
        monitored_hazard_categories: ALL_MONITORED_HAZARD_CATEGORIES,
        cities: processedCities
      });
    } catch (err: any) {
      console.error('[AlertSnapshot] Snapshot generation failed:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }
);
