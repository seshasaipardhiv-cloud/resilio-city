# Resilio City — Google Apps Script Decommissioning Runbook (Stage R13.1.6)

## Subsystem Status: RETIRED / DECOMMISSIONED

As part of **Stage R13.1.6**, the Google Apps Script email relay, `MailApp.sendEmail()`, and the autonomous red-zone email trigger have been completely removed from Resilio City.

Resilio City's multi-hazard early warning and urban resilience digital twin operates natively within the application and administrative dashboard without external email dispatch.

---

## Manual Cleanup Checklist

Follow these 5 steps in the Google Apps Script IDE to clean up external Google Cloud resources:

### 1. Delete Time-Driven Trigger
1. Navigate to [script.google.com](https://script.google.com) and open your Resilio City project.
2. In the left navigation bar, click the **Triggers** icon (alarm clock).
3. Look for any trigger running `checkResilioRedZones` (time-driven, every 5 minutes).
4. Click the three vertical dots (⋮) on the right and select **Delete trigger**.
5. Confirm deletion.

### 2. Archive or Delete Web App Deployment
1. At the top right of the editor, click **Deploy > Manage deployments**.
2. Select the active **Web App** deployment.
3. Click the **Archive** button (or click the three dots and select **Delete**).
4. Click **Done**.

### 3. Clean up Script Properties
1. In the left navigation bar, click **Project Settings** (gear icon ⚙️).
2. Scroll down to the **Script Properties** section.
3. Delete the following obsolete properties:
   - `RESILIO_SHARED_SECRET`
   - `RESILIO_MONITOR_SECRET`
4. Click **Save script properties**.

### 4. Render Environment Variables Cleanup
In your Render Dashboard ([dashboard.render.com](https://dashboard.render.com)) under `resilio-city-1` > **Environment**, safely delete these obsolete variables:
- `EMAIL_PROVIDER`
- `GOOGLE_APPS_SCRIPT_URL`
- `GOOGLE_APPS_SCRIPT_SECRET`
- `ALERT_PRIMARY_RECIPIENT`
- `CITY_ALERT_MONITOR_SECRET` (if only used for the retired external Apps Script poller)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (if present)

### 5. Archive Script Project (Optional)
If desired, rename the Apps Script project to `[ARCHIVED] Resilio City Email Relay (R13.1.2-R13.1.5)` or move it to trash.
