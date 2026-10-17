/**
 * Resilio City — Stage R13 Multi-Hazard Monitoring & Alerting REST Routes
 * Authoritative feeds, real-time health, alert management, and email dispatch APIs.
 */

import { Router, Request, Response } from 'express';
import { MonitoringScheduler } from './monitoring_scheduler.js';
import { HazardAlertEngine } from './alert_engine.js';
import { EmailAlertService } from '../notifications/email_service.js';
import { HazardCategory } from './hazard_types.js';

export const monitoringRouter = Router();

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
monitoringRouter.post(['/api/monitoring/cycle', '/monitoring/cycle'], async (_req: Request, res: Response) => {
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

// ── 7. Alert Acknowledgement ─────────────────────────────────────────────────
monitoringRouter.post(['/api/alerts/:id/acknowledge', '/alerts/:id/acknowledge'], (req: Request, res: Response) => {
  try {
    const alertId = req.params.id as string;
    const acknowledgedBy = req.body.acknowledged_by || 'Control Room Operator';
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

// ── 8. Alert Resolution ──────────────────────────────────────────────────────
monitoringRouter.post(['/api/alerts/:id/resolve', '/alerts/:id/resolve'], (req: Request, res: Response) => {
  try {
    const alertId = req.params.id as string;
    const resolvedBy = req.body.resolved_by || 'Control Room Operator';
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

// ── 10. Send Controlled Test Email to seshasaipardhiv@gmail.com ──────────────
monitoringRouter.post(['/api/alerts/test-email', '/alerts/test-email'], async (req: Request, res: Response) => {
  try {
    const targetRecipient = req.body.recipient || process.env.ALERT_PRIMARY_RECIPIENT || EmailAlertService.DEFAULT_RECIPIENT;
    const result = await EmailAlertService.getInstance().sendTestEmail(targetRecipient);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 11. Outbox Queue Inspection & Retry ──────────────────────────────────────
monitoringRouter.get(['/api/alerts/outbox', '/alerts/outbox'], (req: Request, res: Response) => {
  try {
    const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 50;
    const outbox = EmailAlertService.getInstance().getOutboxItems(limit);
    res.json({ success: true, outbox, count: outbox.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

monitoringRouter.post(['/api/alerts/outbox/:id/retry', '/alerts/outbox/:id/retry'], async (req: Request, res: Response) => {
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
