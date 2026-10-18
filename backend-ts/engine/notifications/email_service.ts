/**
 * Resilio City — Stage R13 Multi-Hazard Alert Email Service
 * Persistent Outbox Queue, SMTP / Transporter Management, Idempotent Dispatch,
 * and Authoritative Alert Template Formatting.
 *
 * Primary Alert Target: seshasaipardhiv@gmail.com
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { HazardAlertRecord } from '../monitoring/hazard_types.js';

export type EmailProviderType =
  | 'GOOGLE_APPS_SCRIPT'
  | 'SMTP'
  | 'GMAIL_SERVICE'
  | 'LOCAL_DEV_SIMULATOR';

export type EmailDeliveryStatus =
  | 'QUEUED'
  | 'SENDING'
  | 'SENT_TO_PROVIDER'
  | 'RELAY_ACCEPTED'
  | 'DELIVERED'
  | 'FAILED';

export type EmailErrorCategory =
  | 'TRANSIENT_NETWORK_ERROR'
  | 'PERMANENT_AUTH_ERROR'
  | 'INVALID_RECIPIENT'
  | 'UNCONFIGURED'
  | 'UNKNOWN';

export interface QueuedEmail {
  id: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  alert_id?: string | undefined;
  idempotency_key?: string | undefined;
  status: EmailDeliveryStatus;
  attempts: number;
  max_attempts: number;
  created_at: string;
  last_attempt_at?: string | undefined;
  next_retry_at?: string | undefined;
  error_message?: string | undefined;
  error_code?: string | undefined;
  error_category?: EmailErrorCategory | undefined;
  provider_message_id?: string | undefined;
}

export interface EmailSettingsSummary {
  primary_recipient: string;
  provider_type: EmailProviderType;
  is_configured: boolean;
  relay_url_masked?: string | undefined;
  host?: string | undefined;
  port?: number | undefined;
  secure?: boolean | undefined;
  sender_address: string;
  last_test_result?: {
    timestamp: string;
    success: boolean;
    recipient: string;
    message: string;
    message_id?: string | undefined;
    provider_type?: string | undefined;
  } | null | undefined;
  last_verify_result?: {
    timestamp: string;
    success: boolean;
    message: string;
    code?: string | undefined;
    provider_type?: string | undefined;
  } | null | undefined;
  outbox_queue_count: number;
  total_sent_count: number;
  total_failed_count: number;
  retryable_count: number;
  permanent_failed_count: number;
}

/**
 * Mask Google Apps Script Web App URL to protect deployment tokens.
 */
export function maskUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  try {
    const parsed = new URL(rawUrl);
    const parts = parsed.pathname.split('/');
    if (parts.length > 3) {
      const idIdx = parts.length - 2;
      const macroId = parts[idIdx];
      if (macroId && macroId.length > 8) {
        parts[idIdx] = macroId.substring(0, 4) + '...' + macroId.substring(macroId.length - 4);
        return `${parsed.origin}${parts.join('/')}`;
      }
    }
    return `${parsed.origin}/macros/s/****/exec`;
  } catch {
    return rawUrl.replace(/.(?=.{6})/g, '*');
  }
}

/**
 * Classify email errors into retryable transient network issues vs fatal permanent authentication/recipient rejections.
 */
export function classifyEmailError(err: any): {
  category: EmailErrorCategory;
  code: string;
  isRetryable: boolean;
} {
  if (!err) {
    return { category: 'UNKNOWN', code: 'UNKNOWN_ERROR', isRetryable: false };
  }
  const code = String(err.code || err.responseCode || err.name || 'UNKNOWN').toUpperCase();
  const msg = String(err.message || '').toLowerCase();

  // Ambiguous relay timeout
  if (code === 'AMBIGUOUS_RELAY_TIMEOUT' || msg.includes('ambiguous dispatch status') || msg.includes('relay timeout')) {
    return { category: 'TRANSIENT_NETWORK_ERROR', code: 'AMBIGUOUS_RELAY_TIMEOUT', isRetryable: true };
  }

  // Daily quota exceeded
  if (code === 'DAILY_QUOTA_EXCEEDED' || msg.includes('quota') || msg.includes('daily limit')) {
    return { category: 'TRANSIENT_NETWORK_ERROR', code: 'DAILY_QUOTA_EXCEEDED', isRetryable: true };
  }

  // Permanent authentication failure / invalid shared secret
  if (
    code === 'EAUTH' ||
    code === '535' ||
    code === 'INVALID_SHARED_SECRET' ||
    code === 'UNAUTHORIZED' ||
    msg.includes('invalid shared secret') ||
    msg.includes('auth') ||
    msg.includes('invalid credentials') ||
    msg.includes('username and password not accepted') ||
    msg.includes('bad credentials')
  ) {
    return { category: 'PERMANENT_AUTH_ERROR', code: code === 'UNKNOWN' ? 'INVALID_SHARED_SECRET' : code, isRetryable: false };
  }

  // Permanent recipient failure
  if (
    code === '550' ||
    code === '551' ||
    code === '553' ||
    code === 'EENVELOPE' ||
    code === 'RECIPIENT_LOCKED' ||
    code === 'INVALID_RECIPIENT' ||
    msg.includes('recipient address rejected') ||
    msg.includes('mailbox unavailable') ||
    msg.includes('user not found') ||
    msg.includes('unauthorized recipient') ||
    msg.includes('strictly locked')
  ) {
    return { category: 'INVALID_RECIPIENT', code: code === 'UNKNOWN' ? 'INVALID_RECIPIENT' : code, isRetryable: false };
  }

  // Unconfigured environment
  if (code === 'UNCONFIGURED' || msg.includes('smtp_not_configured') || msg.includes('not configured')) {
    return { category: 'UNCONFIGURED', code: 'UNCONFIGURED', isRetryable: false };
  }

  // Transient network or connection failures
  if (
    code === 'ETIMEDOUT' ||
    code === 'ECONNRESET' ||
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'ESOCKET' ||
    code === 'EDNS' ||
    code === '421' ||
    code === '451' ||
    code === '452' ||
    code === 'ABORTERROR' ||
    code === 'FETCHERROR' ||
    msg.includes('timeout') ||
    msg.includes('aborted') ||
    msg.includes('greeting') ||
    msg.includes('try again') ||
    msg.includes('temporarily unavailable')
  ) {
    return { category: 'TRANSIENT_NETWORK_ERROR', code, isRetryable: true };
  }

  return { category: 'UNKNOWN', code, isRetryable: false };
}

/**
 * Calculate exponential backoff retry delay in milliseconds.
 * 1st attempt: 30s; 2nd attempt: 2m; 3rd attempt: 10m; 4th attempt: 30m; 5th attempt: 1h.
 * Ambiguous timeouts use conservative initial backoff (5 min).
 */
export function computeNextRetryDelayMs(attemptNumber: number, errorCode?: string): number {
  if (errorCode === 'AMBIGUOUS_RELAY_TIMEOUT') {
    switch (attemptNumber) {
      case 1: return 300 * 1000;
      case 2: return 900 * 1000;
      default: return 3600 * 1000;
    }
  }
  switch (attemptNumber) {
    case 1: return 30 * 1000;
    case 2: return 120 * 1000;
    case 3: return 600 * 1000;
    case 4: return 1800 * 1000;
    default: return 3600 * 1000;
  }
}

export class EmailAlertService {
  private static instance: EmailAlertService | null = null;

  public static readonly DEFAULT_RECIPIENT = 'seshasaipardhiv@gmail.com';
  private static readonly DATA_DIR = path.join(process.cwd(), 'data');
  private static readonly OUTBOX_FILE = path.join(process.cwd(), 'data', 'alert_outbox.json');
  private static readonly SETTINGS_FILE = path.join(process.cwd(), 'data', 'email_settings.json');

  private outbox: Map<string, QueuedEmail> = new Map();
  private isProcessingOutbox = false;
  private lastTestResult: any = null;
  private lastVerifyResult: any = null;

  private constructor() {
    this.ensureStorage();
    this.loadOutbox();
    this.loadSettings();
  }

  public static getInstance(): EmailAlertService {
    if (!EmailAlertService.instance) {
      EmailAlertService.instance = new EmailAlertService();
    }
    return EmailAlertService.instance;
  }

  public static resetInstance(): void {
    EmailAlertService.instance = null;
  }

  public clearForTesting(): void {
    this.outbox.clear();
  }

  private ensureStorage(): void {
    if (!fs.existsSync(EmailAlertService.DATA_DIR)) {
      fs.mkdirSync(EmailAlertService.DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(EmailAlertService.OUTBOX_FILE)) {
      fs.writeFileSync(EmailAlertService.OUTBOX_FILE, '[]', 'utf-8');
    }
  }

  private loadOutbox(): void {
    try {
      if (!fs.existsSync(EmailAlertService.OUTBOX_FILE)) return;
      const raw = fs.readFileSync(EmailAlertService.OUTBOX_FILE, 'utf-8');
      const items: QueuedEmail[] = JSON.parse(raw);
      this.outbox.clear();
      for (const item of items) {
        // Crash/Restart recovery: reset unconfirmed in-flight SENDING status back to QUEUED
        if (item.status === 'SENDING') {
          item.status = 'QUEUED';
        }
        this.outbox.set(item.id, item);
      }
    } catch (e: any) {
      console.warn(`[EmailAlertService] Could not parse outbox file: ${e.message}`);
    }
  }

  private persistOutbox(): void {
    try {
      // Memory safety: retain most recent 200 emails in persisted history
      const items = Array.from(this.outbox.values())
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 200);
      const tmpPath = `${EmailAlertService.OUTBOX_FILE}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(items, null, 2), 'utf-8');
      fs.renameSync(tmpPath, EmailAlertService.OUTBOX_FILE);
    } catch (e: any) {
      console.error(`[EmailAlertService] Error saving outbox: ${e.message}`);
    }
  }

  private loadSettings(): void {
    try {
      if (fs.existsSync(EmailAlertService.SETTINGS_FILE)) {
        const raw = fs.readFileSync(EmailAlertService.SETTINGS_FILE, 'utf-8');
        const data = JSON.parse(raw);
        this.lastTestResult = data.last_test_result || null;
        this.lastVerifyResult = data.last_verify_result || null;
      }
    } catch {}
  }

  private persistSettings(): void {
    try {
      const tmpPath = `${EmailAlertService.SETTINGS_FILE}.tmp`;
      fs.writeFileSync(
        tmpPath,
        JSON.stringify({ last_test_result: this.lastTestResult, last_verify_result: this.lastVerifyResult }, null, 2),
        'utf-8'
      );
      fs.renameSync(tmpPath, EmailAlertService.SETTINGS_FILE);
    } catch {}
  }

  /**
   * Determine active email provider and configuration state.
   * Priority: Google Apps Script relay -> SMTP -> Gmail direct -> Simulator
   */
  public getProviderConfig(): {
    providerType: EmailProviderType;
    isConfigured: boolean;
    appsScriptUrl?: string | undefined;
    appsScriptSecret?: string | undefined;
  } {
    const explicitProvider = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
    const gasUrl = (process.env.GOOGLE_APPS_SCRIPT_URL || '').trim();
    const gasSecret = (process.env.GOOGLE_APPS_SCRIPT_SECRET || '').trim();

    // Priority 1: Google Apps Script Web App Relay
    if (explicitProvider === 'google_apps_script' || (explicitProvider === '' && gasUrl)) {
      const isConfigured = Boolean(gasUrl && gasSecret);
      return {
        providerType: 'GOOGLE_APPS_SCRIPT',
        isConfigured,
        appsScriptUrl: gasUrl || undefined,
        appsScriptSecret: gasSecret || undefined
      };
    }

    // Priority 2: Standard SMTP
    const smtpHost = process.env.SMTP_HOST;
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    if (explicitProvider === 'smtp' || (explicitProvider === '' && smtpHost && smtpUser && smtpPass)) {
      const isConfigured = Boolean(smtpHost && smtpUser && smtpPass);
      return {
        providerType: 'SMTP',
        isConfigured
      };
    }

    // Priority 3: Direct Gmail Service
    const emailUser = process.env.EMAIL_USER;
    const emailPass = process.env.EMAIL_PASS;
    if (explicitProvider === 'gmail' || (explicitProvider === '' && emailUser && emailPass)) {
      const isConfigured = Boolean(emailUser && emailPass);
      return {
        providerType: 'GMAIL_SERVICE',
        isConfigured
      };
    }

    return {
      providerType: 'LOCAL_DEV_SIMULATOR',
      isConfigured: false
    };
  }

  /**
   * Determine transporter configuration without exposing credentials (for SMTP / Gmail).
   */
  public getTransporter(): { transporter: nodemailer.Transporter; isConfigured: boolean; providerType: 'SMTP' | 'GMAIL_SERVICE' | 'LOCAL_DEV_SIMULATOR' } {
    const smtpHost = process.env.SMTP_HOST;
    const smtpPort = process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 587;
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    const smtpSecure = process.env.SMTP_SECURE === 'true' || smtpPort === 465;

    const emailUser = process.env.EMAIL_USER;
    const emailPass = process.env.EMAIL_PASS;

    if (smtpHost && smtpUser && smtpPass) {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: { user: smtpUser, pass: smtpPass },
        connectionTimeout: 10000,
        greetingTimeout: 10000
      });
      return { transporter, isConfigured: true, providerType: 'SMTP' };
    }

    if (emailUser && emailPass) {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: emailUser, pass: emailPass },
        connectionTimeout: 10000,
        greetingTimeout: 10000
      });
      return { transporter, isConfigured: true, providerType: 'GMAIL_SERVICE' };
    }

    // Unconfigured development simulator: logs structured emails safely
    const transporter = nodemailer.createTransport({
      jsonTransport: true
    });
    return { transporter, isConfigured: false, providerType: 'LOCAL_DEV_SIMULATOR' };
  }

  /**
   * Dispatch an alert or test email via the Google Apps Script HTTPS Relay Web App.
   */
  public async dispatchViaAppsScript(payload: {
    to: string;
    subject: string;
    html: string;
    text: string;
    alert_id?: string | undefined;
    action?: string | undefined;
  }): Promise<{
    success: boolean;
    status: 'RELAY_ACCEPTED' | 'FAILED';
    relay_id?: string | undefined;
    message?: string | undefined;
    code?: string | undefined;
    category?: EmailErrorCategory | undefined;
    isRetryable?: boolean | undefined;
  }> {
    const config = this.getProviderConfig();
    if (!config.isConfigured || !config.appsScriptUrl || !config.appsScriptSecret) {
      return {
        success: false,
        status: 'FAILED',
        message: 'Google Apps Script relay not configured in environment (missing GOOGLE_APPS_SCRIPT_URL or GOOGLE_APPS_SCRIPT_SECRET).',
        code: 'UNCONFIGURED',
        category: 'UNCONFIGURED',
        isRetryable: false
      };
    }

    // Strict recipient lock: only permit delivery to designated primary recipient
    const lockedRecipient = (process.env.ALERT_PRIMARY_RECIPIENT || EmailAlertService.DEFAULT_RECIPIENT).trim().toLowerCase();
    const targetRecipient = (payload.to || '').trim().toLowerCase();
    if (targetRecipient !== lockedRecipient && targetRecipient !== EmailAlertService.DEFAULT_RECIPIENT.toLowerCase()) {
      return {
        success: false,
        status: 'FAILED',
        message: `UNAUTHORIZED_RECIPIENT: Outbound emails are strictly locked to the authorized primary recipient (${EmailAlertService.DEFAULT_RECIPIENT}).`,
        code: 'RECIPIENT_LOCKED',
        category: 'INVALID_RECIPIENT',
        isRetryable: false
      };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(config.appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: payload.action || 'send_alert',
          secret: config.appsScriptSecret,
          to: lockedRecipient,
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
          alert_id: payload.alert_id
        }),
        redirect: 'follow',
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      const data: any = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        let code = data.code;
        if (!code) {
          if (response.status === 401 || response.status === 403) {
            code = 'INVALID_SHARED_SECRET';
          } else {
            code = `HTTP_${response.status}`;
          }
        }
        const classification = classifyEmailError({ code, message: data.error || `HTTP ${response.status}` });
        return {
          success: false,
          status: 'FAILED',
          message: data.error || `Apps Script relay rejected request with HTTP ${response.status}`,
          code,
          category: classification.category,
          isRetryable: classification.isRetryable
        };
      }

      return {
        success: true,
        status: 'RELAY_ACCEPTED',
        relay_id: data.relay_id || `GAS_${Date.now()}`,
        message: data.message || 'Alert message accepted by Google Apps Script MailApp relay.'
      };
    } catch (err: any) {
      clearTimeout(timeoutId);
      const isAbort = err.name === 'AbortError' || String(err.message).toLowerCase().includes('aborted');
      if (isAbort) {
        return {
          success: false,
          status: 'FAILED',
          message: 'Request to Google Apps Script timed out after 15000ms. Dispatch status ambiguous.',
          code: 'AMBIGUOUS_RELAY_TIMEOUT',
          category: 'TRANSIENT_NETWORK_ERROR',
          isRetryable: true
        };
      }
      const classification = classifyEmailError(err);
      return {
        success: false,
        status: 'FAILED',
        message: err.message || 'Network error communicating with Google Apps Script relay',
        code: classification.code,
        category: classification.category,
        isRetryable: classification.isRetryable
      };
    }
  }

  /**
   * Probe Google Apps Script Relay endpoint and verify shared secret without sending email.
   */
  public async probeAppsScriptRelay(): Promise<{
    success: boolean;
    provider_type: 'GOOGLE_APPS_SCRIPT';
    is_configured: boolean;
    message: string;
    code?: string;
    timestamp: string;
  }> {
    const config = this.getProviderConfig();
    const timestamp = new Date().toISOString();

    if (!config.isConfigured || !config.appsScriptUrl || !config.appsScriptSecret) {
      return {
        success: false,
        provider_type: 'GOOGLE_APPS_SCRIPT',
        is_configured: false,
        message: 'Google Apps Script relay not configured (missing GOOGLE_APPS_SCRIPT_URL or GOOGLE_APPS_SCRIPT_SECRET).',
        code: 'UNCONFIGURED',
        timestamp
      };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(config.appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify',
          secret: config.appsScriptSecret
        }),
        redirect: 'follow',
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      const data: any = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        const errorCode = data.code || (response.status === 401 || response.status === 403 ? 'INVALID_SHARED_SECRET' : `HTTP_${response.status}`);
        return {
          success: false,
          provider_type: 'GOOGLE_APPS_SCRIPT',
          is_configured: true,
          message: data.error || `Apps Script probe rejected with HTTP ${response.status}`,
          code: errorCode,
          timestamp
        };
      }

      return {
        success: true,
        provider_type: 'GOOGLE_APPS_SCRIPT',
        is_configured: true,
        message: data.message || 'Google Apps Script relay endpoint and shared secret verified successfully.',
        timestamp
      };
    } catch (err: any) {
      clearTimeout(timeoutId);
      const isAbort = err.name === 'AbortError' || String(err.message).toLowerCase().includes('aborted');
      return {
        success: false,
        provider_type: 'GOOGLE_APPS_SCRIPT',
        is_configured: true,
        message: isAbort ? 'Probe request to Google Apps Script timed out after 15000ms.' : `Probe failed: ${err.message}`,
        code: isAbort ? 'TIMEOUT' : 'CONNECTION_ERROR',
        timestamp
      };
    }
  }

  /**
   * Queue a comprehensive alert notification.
   */
  public async queueAlertEmail(alert: HazardAlertRecord): Promise<QueuedEmail> {
    const recipient = process.env.ALERT_PRIMARY_RECIPIENT || EmailAlertService.DEFAULT_RECIPIENT;
    const emailId = `EML_${alert.alert_id}_${Date.now()}`;
    const subject = this.formatSubject(alert);
    const html = this.renderAlertHtml(alert, recipient);
    const text = this.renderAlertPlainText(alert);

    const emailActionKey = `${alert.idempotency_key}::${alert.action_type}::${alert.severity}`;

    // Check for existing identical action key in queued/sent items
    for (const item of this.outbox.values()) {
      if (item.idempotency_key === emailActionKey && item.status !== 'FAILED') {
        return item; // Prevent duplicate queuing across server restarts
      }
    }

    const queuedItem: QueuedEmail = {
      id: emailId,
      to: recipient,
      subject,
      html,
      text,
      alert_id: alert.alert_id,
      idempotency_key: emailActionKey,
      status: 'QUEUED',
      attempts: 0,
      max_attempts: 5,
      created_at: new Date().toISOString()
    };

    this.outbox.set(emailId, queuedItem);
    this.persistOutbox();

    // Trigger asynchronous dispatch
    setImmediate(() => {
      this.processOutboxQueue().catch(err => {
        console.warn(`[EmailAlertService] Background outbox process error: ${err.message}`);
      });
    });

    return queuedItem;
  }

  /**
   * Process all queued or retryable items in the outbox.
   * Transient network errors are retried according to exponential backoff schedule.
   * Permanent auth / invalid recipient / unconfigured errors halt automatic retries.
   */
  public async processOutboxQueue(): Promise<{ processed: number; success: number; failed: number }> {
    if (this.isProcessingOutbox) {
      return { processed: 0, success: 0, failed: 0 };
    }

    this.isProcessingOutbox = true;
    let processed = 0;
    let success = 0;
    let failed = 0;

    try {
      const config = this.getProviderConfig();
      const nowMs = Date.now();

      const eligibleItems = Array.from(this.outbox.values()).filter(item => {
        if (item.status === 'QUEUED') return true;
        if (item.status === 'FAILED') {
          // Only retry transient errors that have not reached max_attempts and whose backoff elapsed
          if (item.error_category !== 'TRANSIENT_NETWORK_ERROR') return false;
          if (item.attempts >= item.max_attempts) return false;
          if (item.next_retry_at && new Date(item.next_retry_at).getTime() > nowMs) return false;
          return true;
        }
        return false;
      });

      for (const item of eligibleItems) {
        processed++;
        item.status = 'SENDING';
        item.attempts += 1;
        item.last_attempt_at = new Date().toISOString();

        if (!config.isConfigured) {
          item.status = 'FAILED';
          item.error_message = `${config.providerType === 'GOOGLE_APPS_SCRIPT' ? 'APPS_SCRIPT_NOT_CONFIGURED' : 'SMTP_NOT_CONFIGURED'}: Required credentials missing in environment.`;
          item.error_code = 'UNCONFIGURED';
          item.error_category = 'UNCONFIGURED';
          item.next_retry_at = undefined;
          console.warn(`[EmailAlertService] Cannot dispatch real email to ${item.to} (${config.providerType} not configured).`);
          failed++;
          continue;
        }

        if (config.providerType === 'GOOGLE_APPS_SCRIPT') {
          const dispatchRes = await this.dispatchViaAppsScript({
            to: item.to,
            subject: item.subject,
            html: item.html,
            text: item.text,
            alert_id: item.alert_id,
            action: 'send_alert'
          });

          if (dispatchRes.success) {
            item.status = 'RELAY_ACCEPTED';
            item.provider_message_id = dispatchRes.relay_id || `GAS_${Date.now()}`;
            item.error_message = undefined;
            item.error_code = undefined;
            item.error_category = undefined;
            item.next_retry_at = undefined;
            success++;
            console.log(`[EmailAlertService] Alert dispatched to ${item.to} via GOOGLE_APPS_SCRIPT (${item.provider_message_id}).`);
          } else {
            item.status = 'FAILED';
            item.error_message = dispatchRes.message || 'Apps Script relay rejection';
            item.error_code = dispatchRes.code || 'UNKNOWN';
            item.error_category = dispatchRes.category || 'UNKNOWN';

            if (dispatchRes.isRetryable && item.attempts < item.max_attempts) {
              const delayMs = computeNextRetryDelayMs(item.attempts, item.error_code);
              item.next_retry_at = new Date(Date.now() + delayMs).toISOString();
              console.warn(`[EmailAlertService] Transient delivery failure for ${item.id} (${item.error_code}). Next retry in ${delayMs / 1000}s.`);
            } else {
              item.next_retry_at = undefined;
              console.warn(`[EmailAlertService] Permanent or exhausted delivery failure for ${item.id} (${item.error_category} - ${item.error_code}). Automatic retry stopped.`);
            }
            failed++;
          }
          continue;
        }

        // SMTP / GMAIL_SERVICE path
        const { transporter, providerType } = this.getTransporter();
        const senderAddress = process.env.ALERT_FROM_EMAIL || process.env.EMAIL_USER || 'alerts@resiliocity.in';

        try {
          const info = await transporter.sendMail({
            from: `"Resilio City Early Warning" <${senderAddress}>`,
            to: item.to,
            subject: item.subject,
            html: item.html,
            text: item.text
          });

          item.status = 'SENT_TO_PROVIDER';
          item.provider_message_id = info.messageId || 'unknown_provider_id';
          item.error_message = undefined;
          item.error_code = undefined;
          item.error_category = undefined;
          item.next_retry_at = undefined;
          success++;
          console.log(`[EmailAlertService] Alert dispatched to ${item.to} via ${providerType} (${item.provider_message_id}).`);
        } catch (err: any) {
          const classification = classifyEmailError(err);
          item.status = 'FAILED';
          item.error_message = err.message || 'SMTP delivery rejection';
          item.error_code = classification.code;
          item.error_category = classification.category;

          if (classification.isRetryable && item.attempts < item.max_attempts) {
            const delayMs = computeNextRetryDelayMs(item.attempts, item.error_code);
            item.next_retry_at = new Date(Date.now() + delayMs).toISOString();
            console.warn(`[EmailAlertService] Transient delivery failure for ${item.id} (${classification.code}). Next retry in ${delayMs / 1000}s.`);
          } else {
            item.next_retry_at = undefined;
            console.warn(`[EmailAlertService] Permanent or exhausted delivery failure for ${item.id} (${classification.category} - ${classification.code}). Automatic retry stopped.`);
          }

          failed++;
        }
      }

      this.persistOutbox();
    } finally {
      this.isProcessingOutbox = false;
    }

    return { processed, success, failed };
  }

  /**
   * Verify email connection and authentication credentials without sending an email.
   * Safe for production health checking and administrative diagnostics.
   */
  public async verifyConnection(): Promise<{
    success: boolean;
    provider_type: EmailProviderType;
    is_configured: boolean;
    message: string;
    code?: string;
    timestamp: string;
  }> {
    const config = this.getProviderConfig();
    const timestamp = new Date().toISOString();

    if (config.providerType === 'GOOGLE_APPS_SCRIPT') {
      const probeRes = await this.probeAppsScriptRelay();
      this.lastVerifyResult = probeRes;
      this.persistSettings();
      return probeRes;
    }

    if (config.providerType === 'SMTP' || config.providerType === 'GMAIL_SERVICE') {
      const { transporter, isConfigured, providerType } = this.getTransporter();

      if (!isConfigured) {
        const result = {
          success: false,
          provider_type: providerType,
          is_configured: false,
          message: 'SMTP credentials not configured in environment (missing SMTP_HOST/USER/PASS or EMAIL_USER/PASS).',
          code: 'UNCONFIGURED',
          timestamp
        };
        this.lastVerifyResult = result;
        this.persistSettings();
        return result;
      }

      try {
        await Promise.race([
          transporter.verify(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('SMTP verification handshake timed out after 10000ms')), 10000))
        ]);

        const result = {
          success: true,
          provider_type: providerType,
          is_configured: true,
          message: `SMTP connection and authentication verified successfully with ${providerType}.`,
          timestamp
        };
        this.lastVerifyResult = result;
        this.persistSettings();
        return result;
      } catch (err: any) {
        const classification = classifyEmailError(err);
        const result = {
          success: false,
          provider_type: providerType,
          is_configured: true,
          message: `SMTP verification failed (${classification.category}): ${err.message}`,
          code: classification.code,
          timestamp
        };
        this.lastVerifyResult = result;
        this.persistSettings();
        return result;
      }
    }

    const unconfigured = {
      success: false,
      provider_type: 'LOCAL_DEV_SIMULATOR' as const,
      is_configured: false,
      message: 'Email credentials not configured in environment (set GOOGLE_APPS_SCRIPT_URL and GOOGLE_APPS_SCRIPT_SECRET, or SMTP_HOST/USER/PASS).',
      code: 'UNCONFIGURED',
      timestamp
    };
    this.lastVerifyResult = unconfigured;
    this.persistSettings();
    return unconfigured;
  }

  /**
   * Send an immediate verified test email to seshasaipardhiv@gmail.com
   */
  public async sendTestEmail(targetRecipient?: string): Promise<{
    success: boolean;
    recipient: string;
    message: string;
    message_id?: string | undefined;
    provider_type: EmailProviderType;
    code?: string | undefined;
    timestamp: string;
  }> {
    const config = this.getProviderConfig();
    const timestamp = new Date().toISOString();
    const configuredPrimary = (process.env.ALERT_PRIMARY_RECIPIENT || EmailAlertService.DEFAULT_RECIPIENT).trim().toLowerCase();
    const recipient = (targetRecipient || configuredPrimary).trim().toLowerCase();

    // Strict security lock: prevent arbitrary recipient relay abuse
    if (recipient !== configuredPrimary && recipient !== EmailAlertService.DEFAULT_RECIPIENT.toLowerCase()) {
      return {
        success: false,
        recipient,
        message: `UNAUTHORIZED_RECIPIENT: Outbound test emails are strictly locked to the authorized primary recipient (${EmailAlertService.DEFAULT_RECIPIENT}).`,
        provider_type: config.providerType,
        code: 'RECIPIENT_LOCKED',
        timestamp
      };
    }

    const subject = `[RESILIO TEST] System Operational Verification — ${new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}`;
    const html = this.renderTestEmailHtml(recipient, timestamp);
    const text = `Resilio City Early Warning System Test.\nRecipient: ${recipient}\nTimestamp: ${timestamp}\nPlatform Status: OPERATIONAL.`;

    if (config.providerType === 'GOOGLE_APPS_SCRIPT') {
      if (!config.isConfigured) {
        const result = {
          success: false,
          recipient,
          message: 'Google Apps Script relay not configured in environment (missing GOOGLE_APPS_SCRIPT_URL or GOOGLE_APPS_SCRIPT_SECRET).',
          provider_type: 'GOOGLE_APPS_SCRIPT' as const,
          code: 'UNCONFIGURED',
          timestamp
        };
        this.lastTestResult = result;
        this.persistSettings();
        return result;
      }

      const dispatchRes = await this.dispatchViaAppsScript({
        to: recipient,
        subject,
        html,
        text,
        action: 'test'
      });

      if (!dispatchRes.success) {
        const result = {
          success: false,
          recipient,
          message: `Apps Script relay dispatch failed: ${dispatchRes.message}`,
          provider_type: 'GOOGLE_APPS_SCRIPT' as const,
          code: dispatchRes.code,
          timestamp
        };
        this.lastTestResult = result;
        this.persistSettings();
        return result;
      }

      const result = {
        success: true,
        recipient,
        message: `Test email successfully accepted by Google Apps Script relay (Relay ID: ${dispatchRes.relay_id}).`,
        message_id: dispatchRes.relay_id,
        provider_type: 'GOOGLE_APPS_SCRIPT' as const,
        timestamp
      };
      this.lastTestResult = result;
      this.persistSettings();
      return result;
    }

    if (config.providerType === 'SMTP' || config.providerType === 'GMAIL_SERVICE') {
      const { transporter, isConfigured, providerType } = this.getTransporter();
      const senderAddress = process.env.ALERT_FROM_EMAIL || process.env.EMAIL_USER || 'alerts@resiliocity.in';

      if (!isConfigured) {
        const result = {
          success: false,
          recipient,
          message: 'SMTP credentials not configured in environment (missing SMTP_HOST/USER/PASS or EMAIL_USER/PASS).',
          provider_type: providerType,
          code: 'UNCONFIGURED',
          timestamp
        };
        this.lastTestResult = result;
        this.persistSettings();
        return result;
      }

      try {
        const info = await transporter.sendMail({
          from: `"Resilio City National Early Warning" <${senderAddress}>`,
          to: recipient,
          subject,
          html,
          text
        });

        const result = {
          success: true,
          recipient,
          message: `Test email successfully transmitted to ${recipient} via ${providerType}.`,
          message_id: info.messageId,
          provider_type: providerType,
          timestamp
        };
        this.lastTestResult = result;
        this.persistSettings();
        return result;
      } catch (err: any) {
        const classification = classifyEmailError(err);
        const result = {
          success: false,
          recipient,
          message: `Transmission rejected by mail provider (${classification.category}): ${err.message}`,
          provider_type: providerType,
          code: classification.code,
          timestamp
        };
        this.lastTestResult = result;
        this.persistSettings();
        return result;
      }
    }

    const unconfigured = {
      success: false,
      recipient,
      message: 'Email credentials not configured in environment (missing GOOGLE_APPS_SCRIPT_URL/SECRET or SMTP credentials).',
      provider_type: 'LOCAL_DEV_SIMULATOR' as const,
      code: 'UNCONFIGURED',
      timestamp
    };
    this.lastTestResult = unconfigured;
    this.persistSettings();
    return unconfigured;
  }

  /**
   * Manual retry for a specific queued item.
   */
  public async retryQueuedEmail(emailId: string): Promise<{ success: boolean; message: string }> {
    const item = this.outbox.get(emailId);
    if (!item) {
      return { success: false, message: 'Email ID not found in outbox.' };
    }
    item.status = 'QUEUED';
    item.attempts = 0;
    item.error_message = undefined;
    item.error_code = undefined;
    item.error_category = undefined;
    item.next_retry_at = undefined;
    this.persistOutbox();

    this.processOutboxQueue().catch(() => {});
    return { success: true, message: `Email ${emailId} reset to QUEUED for immediate dispatch.` };
  }

  /**
   * Get safe diagnostic metadata without exposing secrets.
   */
  public getSettingsSummary(): EmailSettingsSummary {
    const config = this.getProviderConfig();
    const primaryRecipient = process.env.ALERT_PRIMARY_RECIPIENT || EmailAlertService.DEFAULT_RECIPIENT;
    const senderAddress = process.env.ALERT_FROM_EMAIL || process.env.EMAIL_USER || 'alerts@resiliocity.in';

    let totalSent = 0;
    let totalFailed = 0;
    let queueCount = 0;
    let retryableCount = 0;
    let permanentFailedCount = 0;

    for (const item of this.outbox.values()) {
      if (item.status === 'SENT_TO_PROVIDER' || item.status === 'RELAY_ACCEPTED' || item.status === 'DELIVERED') {
        totalSent++;
      } else if (item.status === 'FAILED') {
        totalFailed++;
        if (item.error_category === 'TRANSIENT_NETWORK_ERROR' && item.attempts < item.max_attempts) {
          retryableCount++;
        } else {
          permanentFailedCount++;
        }
      } else if (item.status === 'QUEUED' || item.status === 'SENDING') {
        queueCount++;
      }
    }

    return {
      primary_recipient: primaryRecipient,
      provider_type: config.providerType,
      is_configured: config.isConfigured,
      relay_url_masked: maskUrl(config.appsScriptUrl),
      host: process.env.SMTP_HOST ? process.env.SMTP_HOST.replace(/.(?=.{4})/g, '*') : undefined,
      port: process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : undefined,
      secure: process.env.SMTP_SECURE === 'true',
      sender_address: senderAddress,
      last_test_result: this.lastTestResult,
      last_verify_result: this.lastVerifyResult,
      outbox_queue_count: queueCount,
      total_sent_count: totalSent,
      total_failed_count: totalFailed,
      retryable_count: retryableCount,
      permanent_failed_count: permanentFailedCount
    };
  }

  public getOutboxItems(limit = 50): QueuedEmail[] {
    return Array.from(this.outbox.values())
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, limit);
  }

  // ── Template Rendering ────────────────────────────────────────────────────────

  private formatSubject(alert: HazardAlertRecord): string {
    const icon = this.getCategoryIcon(alert.hazard_category);
    return `[RESILIO ${alert.severity}] ${icon} ${alert.action_type}: ${alert.title} — ${alert.city_name}`;
  }

  private getCategoryIcon(cat: string): string {
    switch (cat) {
      case 'FLOOD': return '🌊';
      case 'CYCLONE': return '🌀';
      case 'HEATWAVE': return '🔥';
      case 'LIGHTNING': return '⚡';
      case 'EARTHQUAKE': return '🌋';
      case 'TSUNAMI': return '🌊⚠️';
      case 'LANDSLIDE': return '⛰️';
      case 'WILDFIRE': return '🌲🔥';
      case 'DROUGHT': return '☀️';
      default: return '🚨';
    }
  }

  private getSeverityColor(sev: string): string {
    switch (sev) {
      case 'EMERGENCY': return '#ff0055';
      case 'SEVERE': return '#ff3b6b';
      case 'WARNING': return '#f59e0b';
      case 'WATCH': return '#38bdf8';
      default: return '#10b981';
    }
  }

  private renderAlertHtml(alert: HazardAlertRecord, recipient: string): string {
    const appUrl = process.env.RESILIO_PUBLIC_APP_URL || 'https://resilio-city-1.onrender.com';
    const color = this.getSeverityColor(alert.severity);
    const icon = this.getCategoryIcon(alert.hazard_category);

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${alert.title}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #030610; color: #e2e8f0; margin: 0; padding: 20px; line-height: 1.5; }
    .card { max-width: 650px; margin: 0 auto; background: #070e20; border: 1px solid ${color}44; border-radius: 14px; overflow: hidden; box-shadow: 0 16px 40px rgba(0,0,0,0.7); }
    .header { background: linear-gradient(135deg, ${color}22 0%, #030610 100%); padding: 24px; border-bottom: 1px solid ${color}33; }
    .badge-bar { display: flex; gap: 8px; margin-bottom: 12px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; }
    .badge-sev { background: ${color}; color: #000; }
    .badge-action { background: rgba(255,255,255,0.1); color: #fff; border: 1px solid rgba(255,255,255,0.2); }
    .badge-prov { background: rgba(56,189,248,0.15); color: #38bdf8; border: 1px solid rgba(56,189,248,0.3); }
    .title { font-size: 22px; font-weight: 800; color: #ffffff; margin: 0 0 8px 0; }
    .location { font-size: 14px; color: #94a3b8; }
    .content { padding: 24px; }
    .section-title { font-size: 12px; text-transform: uppercase; letter-spacing: 1px; color: #64748b; font-weight: 700; margin-top: 18px; margin-bottom: 8px; }
    .info-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 16px; background: rgba(255,255,255,0.02); border-radius: 8px; overflow: hidden; }
    .info-table td { padding: 8px 12px; border-bottom: 1px solid rgba(255,255,255,0.05); }
    .info-table td.label { width: 35%; color: #94a3b8; font-weight: 600; }
    .info-table td.val { color: #f1f5f9; font-weight: 700; font-family: monospace; }
    .desc-box { background: rgba(255,255,255,0.04); border-left: 4px solid ${color}; padding: 14px 16px; border-radius: 0 8px 8px 0; font-size: 14px; color: #e2e8f0; margin-bottom: 16px; }
    .actions-box { background: rgba(16,185,129,0.08); border: 1px solid rgba(16,185,129,0.25); border-radius: 8px; padding: 14px 16px; margin-bottom: 16px; }
    .actions-box li { color: #a7f3d0; font-size: 13px; margin-bottom: 4px; }
    .btn { display: inline-block; background: #0284c7; color: #ffffff !important; padding: 10px 20px; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 13px; margin-top: 10px; }
    .footer { padding: 18px 24px; background: #030610; border-top: 1px solid rgba(255,255,255,0.05); font-size: 11px; color: #64748b; }
    .disclaimer { font-size: 11px; color: #64748b; font-style: italic; margin-top: 12px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div class="badge-bar">
        <span class="badge badge-sev">${alert.severity}</span>
        <span class="badge badge-action">${alert.action_type}</span>
        <span class="badge badge-prov">${alert.provenance_type}</span>
      </div>
      <h1 class="title">${icon} ${alert.title}</h1>
      <div class="location">📍 ${alert.city_name}, ${alert.region_name} | Lat: ${alert.latitude.toFixed(4)}, Lon: ${alert.longitude.toFixed(4)}</div>
    </div>
    <div class="content">
      <div class="desc-box">
        ${alert.description}
      </div>

      <div class="section-title">Forensic Evidence & Provenance</div>
      <table class="info-table">
        <tr>
          <td class="label">Disaster Category</td>
          <td class="val">${alert.hazard_category}</td>
        </tr>
        <tr>
          <td class="label">Triggering Rule</td>
          <td class="val">${alert.triggering_rule_name} (${alert.triggering_rule_id})</td>
        </tr>
        <tr>
          <td class="label">Measured Variable</td>
          <td class="val">${alert.evidence_summary.variable} = ${alert.evidence_summary.value} ${alert.evidence_summary.unit} (Threshold: ${alert.evidence_summary.threshold})</td>
        </tr>
        <tr>
          <td class="label">Issuing Authority / Feed</td>
          <td class="val">${alert.source_provider} (${alert.source_id})</td>
        </tr>
        <tr>
          <td class="label">Observation Timestamp</td>
          <td class="val">${alert.observation_timestamp}</td>
        </tr>
        <tr>
          <td class="label">Resilio Ingested Timestamp</td>
          <td class="val">${alert.received_timestamp}</td>
        </tr>
        ${alert.valid_until ? `<tr><td class="label">Valid Until</td><td class="val">${alert.valid_until}</td></tr>` : ''}
        <tr>
          <td class="label">Cryptographic Hash</td>
          <td class="val" style="font-size: 10px;">${alert.evidence_summary.raw_hash}</td>
        </tr>
      </table>

      ${alert.recommended_actions.length > 0 ? `
        <div class="section-title">Authoritative Recommended Actions</div>
        <div class="actions-box">
          <ul style="margin: 0; padding-left: 20px;">
            ${alert.recommended_actions.map(act => `<li>${act}</li>`).join('')}
          </ul>
        </div>
      ` : ''}

      <div style="text-align: center; margin: 20px 0;">
        <a class="btn" href="${appUrl}?city=${alert.city_id}" target="_blank">🌐 Open Resilio Digital Twin Map</a>
      </div>

      <div class="disclaimer">
        <strong>Scientific Notice:</strong> ${alert.uncertainty_notes}
      </div>
    </div>
    <div class="footer">
      <div>This early-warning notification was generated by <strong>Resilio City Live Monitoring</strong> for <code>${recipient}</code>.</div>
      <div style="margin-top: 4px;">Alert ID: <code>${alert.alert_id}</code> | Idempotency Key: <code>${alert.idempotency_key}</code></div>
      <div style="margin-top: 4px;">In case of immediate life hazard, contact National Emergency Services (112) or NDMA (1078).</div>
    </div>
  </div>
</body>
</html>`;
  }

  private renderAlertPlainText(alert: HazardAlertRecord): string {
    return `[RESILIO ${alert.severity}] ${alert.action_type}: ${alert.title}\n` +
      `Location: ${alert.city_name}, ${alert.region_name} (${alert.latitude}, ${alert.longitude})\n` +
      `Category: ${alert.hazard_category}\n` +
      `Rule: ${alert.triggering_rule_name}\n` +
      `Evidence: ${alert.evidence_summary.variable} = ${alert.evidence_summary.value} ${alert.evidence_summary.unit}\n` +
      `Source: ${alert.source_provider} (${alert.source_id})\n` +
      `Observed: ${alert.observation_timestamp}\n` +
      `Description: ${alert.description}\n` +
      `Actions:\n${alert.recommended_actions.map(a => ` - ${a}`).join('\n')}\n` +
      `Alert ID: ${alert.alert_id}\n`;
  }

  private renderTestEmailHtml(recipient: string, timestamp: string): string {
    const appUrl = process.env.RESILIO_PUBLIC_APP_URL || 'https://resilio-city-1.onrender.com';
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #030610; color: #e2e8f0; padding: 24px; }
    .card { max-width: 600px; margin: 0 auto; background: #070e20; border: 1px solid rgba(0,212,255,0.4); border-radius: 12px; padding: 24px; box-shadow: 0 10px 30px rgba(0,0,0,0.5); }
    .header { font-size: 20px; font-weight: 800; color: #38bdf8; margin-bottom: 12px; display: flex; align-items: center; gap: 8px; }
    .info { font-size: 13px; line-height: 1.6; color: #cbd5e1; }
    .badge { background: rgba(16,185,129,0.2); border: 1px solid #10b981; color: #10b981; padding: 4px 10px; border-radius: 6px; font-weight: 700; font-size: 11px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <span>🚨</span> Resilio City — Stage R13 Early Warning Verification
    </div>
    <div style="margin-bottom: 16px;"><span class="badge">SYSTEM TEST PASSED</span></div>
    <div class="info">
      <p>This is a verified test dispatch confirming operational integration between the <strong>Resilio City Multi-Hazard Detection Engine</strong> and the automated notification subsystem.</p>
      <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin: 16px 0;">
        <tr><td style="color:#94a3b8; padding: 6px 0;">Designated Recipient:</td><td style="font-weight:700; color:#fff;">${recipient}</td></tr>
        <tr><td style="color:#94a3b8; padding: 6px 0;">Dispatch Timestamp:</td><td style="font-family:monospace; color:#fff;">${timestamp}</td></tr>
        <tr><td style="color:#94a3b8; padding: 6px 0;">Service Status:</td><td style="color:#10b981; font-weight:700;">OPERATIONAL</td></tr>
        <tr><td style="color:#94a3b8; padding: 6px 0;">Dashboard URL:</td><td><a href="${appUrl}" style="color:#38bdf8;">${appUrl}</a></td></tr>
      </table>
      <p style="font-size: 12px; color: #64748b; margin-top: 20px;">
        Resilio City · National Urban Digital Twin & Multi-Hazard Early Warning Platform for Indian Cities.
      </p>
    </div>
  </div>
</body>
</html>`;
  }
}
