/**
 * Resilio City — Stage R13 Multi-Hazard Monitoring & Alerting REST Routes
 * Authoritative feeds, real-time health, alert management, and email dispatch APIs.
 */

import { Router, Request, Response, NextFunction } from 'express';
import { MonitoringScheduler } from './monitoring_scheduler.js';
import { HazardAlertEngine } from './alert_engine.js';
import { EmailAlertService } from '../notifications/email_service.js';
import { HazardCategory } from './hazard_types.js';
import { verifyToken, getTokenFromHeader } from '../auth_petition_engine.js';

export const monitoringRouter = Router();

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
