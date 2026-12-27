/**
 * Resilio City — Stage R13.1.6 Decommissioned Email Subsystem
 *
 * NOTICE: Outbound email notification infrastructure (SMTP, Google Apps Script relay,
 * MailApp, and persistent alert outbox) has been completely decommissioned and removed
 * in Stage R13.1.6. Resilio City operates strictly as an in-platform multi-hazard
 * resilience monitoring, early warning, and decision support digital twin.
 */

export type EmailProviderType = 'NONE' | 'DECOMMISSIONED';

export class EmailAlertService {
  private static instance: EmailAlertService | null = null;

  public static getInstance(): EmailAlertService {
    if (!EmailAlertService.instance) {
      EmailAlertService.instance = new EmailAlertService();
    }
    return EmailAlertService.instance;
  }

  private constructor() {
    // Zero email transports configured.
  }

  public async queueAlertEmail(_alert: any): Promise<void> {
    // Decommissioned: No email is queued or dispatched.
  }

  public async processOutboxQueue(): Promise<{ processed: number; succeeded: number; failed: number }> {
    // Decommissioned: Zero outbox processing.
    return { processed: 0, succeeded: 0, failed: 0 };
  }

  public getSettingsSummary(): any {
    return {
      provider_type: 'NONE',
      is_configured: false,
      message: 'Email notification infrastructure has been decommissioned in Stage R13.1.6.'
    };
  }

  public async verifyConnection(): Promise<{ success: boolean; is_configured: boolean; message: string }> {
    return {
      success: false,
      is_configured: false,
      message: 'Email notification infrastructure has been decommissioned.'
    };
  }

  public async sendTestEmail(_recipient?: string): Promise<{ success: boolean; message: string }> {
    return {
      success: false,
      message: 'Email dispatch is permanently disabled.'
    };
  }

  public async retryQueuedEmail(_id: string): Promise<{ success: boolean; message: string }> {
    return {
      success: false,
      message: 'Email outbox has been decommissioned.'
    };
  }

  public getOutboxItems(_limit = 50): any[] {
    return [];
  }
}
