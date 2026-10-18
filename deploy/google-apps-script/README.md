# Resilio City — Google Apps Script Email Relay & Autonomous Red-Zone Monitor Runbook (Stage R13.1.3)

## Overview

This directory contains the production-ready Google Apps Script implementation (`Code.gs`) that provides **two core operational capabilities** for Resilio City running on Render's Free tier:

1. **Outbound Web App Relay (`doPost`)**: Enables Resilio City backend to dispatch operational hazard warnings and operator test emails directly to **`seshasaipardhiv@gmail.com`** via Google's `MailApp` without outbound SMTP port blocking.
2. **Autonomous Scheduled Red-Zone Monitor (`checkResilioRedZones`)**: A Google-cloud time-driven worker running every 5 minutes that polls the protected `GET /api/monitoring/alert-snapshot` endpoint, keeps Render awake or handles cold starts, detects transitions into the **RED ZONE** across all registered Indian cities, and immediately dispatches consolidated alert emails to **`seshasaipardhiv@gmail.com`**.

---

## Architecture & Data Flow

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                Google Cloud Infrastructure                             │
│                                                                                        │
│   ┌────────────────────────────────┐                 ┌─────────────────────────────┐   │
│   │ Time-Driven Trigger (Every 5m) │ ──────────────> │ checkResilioRedZones()      │   │
│   └────────────────────────────────┘                 │ - LockService (30s)         │   │
│                                                      │ - State diffing (red_zones) │   │
│                                                      │ - Deduplication             │   │
│                                                      └──────────────┬──────────────┘   │
│                                                                     │                  │
│                                                              HTTPS GET                 │
│                                                     (X-Resilio-Monitor-Sec)            │
│                                                                     ▼                  │
└─────────────────────────────────────────────────────────────────────┼──────────────────┘
                                                                      │
                                                                      ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                              Render Free Tier (resilio-city-1)                         │
│                                                                                        │
│   ┌────────────────────────────────────────────────────────────────────────────────┐   │
│   │ GET /api/monitoring/alert-snapshot                                             │   │
│   │ - Constant-time secret auth (CITY_ALERT_MONITOR_SECRET)                        │   │
│   │ - Dynamic city registry (Municipal Corporations + Packages + Petitions)       │   │
│   │ - Authoritative risk calculation (IMD, CWC, USGS, CPCB, Copernicus)            │   │
│   │ - Zero fake data: Stale/missing data reported as UNKNOWN, never GREEN          │   │
│   └────────────────────────────────────────────────────────────────────────────────┘   │
│                                                                     │                  │
│   ┌─────────────────────────────────────────────────────────────────┼──────────────┐   │
│   │ POST /exec (Optional direct dispatch relay)                     │              │   │
│   └─────────────────────────────────────────────────────────────────┼──────────────┘   │
└─────────────────────────────────────────────────────────────────────┼──────────────────┘
                                                                      │
                                                      Consolidated Red Alert / Relay
                                                                      │
                                                                      ▼
                                                       ┌──────────────────────────────┐
                                                       │ Google MailApp.sendEmail()   │
                                                       └──────────────┬───────────────┘
                                                                      │
                                                                      ▼
                                                       ┌──────────────────────────────┐
                                                       │ seshasaipardhiv@gmail.com    │
                                                       └──────────────────────────────┘
```

---

## Security Guardrails

1. **Double Secret Isolation**:
   - `RESILIO_SHARED_SECRET`: Protects the Web App relay (`doPost`) for outbound messages from Render.
   - `RESILIO_MONITOR_SECRET`: Sent in `X-Resilio-Monitor-Secret` to authenticate the inbound poller against Render (`CITY_ALERT_MONITOR_SECRET`).
   - Secrets are stored exclusively in Apps Script **Script Properties** and Render Environment Variables. They are never committed to Git or exposed in client responses.
2. **Strict Recipient Lockdown**:
   - `LOCKED_RECIPIENT = "seshasaipardhiv@gmail.com"` is hardcoded in the script.
   - The relay strictly ignores or rejects any caller-specified recipient, preventing any open mail relay vulnerability.
3. **Execution Concurrency Protection**:
   - `LockService.getScriptLock()` with a 30-second timeout prevents overlapping triggers from firing duplicate alert emails.
4. **Header & Size Sanitization**:
   - Subject lines are stripped of line-breaks (`\r`, `\n`) to prevent header injection.
   - Payload, subject, text, and HTML size ceilings prevent abuse and memory exhaustion.

---

## Complete Deployment Guide

### Part 1: Configure Script Properties in Google Apps Script

1. Open your project in **[Google Apps Script](https://script.google.com/)**.
2. Replace all contents of `Code.gs` with the latest code from [`deploy/google-apps-script/Code.gs`](./Code.gs).
3. Open **Project Settings** (gear icon on the left sidebar).
4. Scroll to **Script Properties** and add the following 3 properties:

| Property | Value | Description |
| :--- | :--- | :--- |
| `RESILIO_BACKEND_URL` | `https://resilio-city-1.onrender.com` | Base URL of your Render web service |
| `RESILIO_MONITOR_SECRET` | `<64-character-hex-secret-A>` | Shared secret for `/api/monitoring/alert-snapshot` |
| `RESILIO_SHARED_SECRET` | `<64-character-hex-secret-B>` | Shared secret for Web App relay (`doPost`) |

> [!TIP]
> Generate secure secrets using Node:
> ```bash
> node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
> ```

5. Click **Save script properties**.

---

### Part 2: Deploy Web App Relay

1. Click **Deploy** -> **Manage deployments** (or **New deployment**).
2. Type: **Web app**.
3. Configuration:
   - **Description**: `Resilio City Relay & Monitor v1.3`
   - **Execute as**: **Me (`<your-email>@gmail.com`)**
   - **Who has access**: **Anyone**
4. Click **Deploy** and complete authorization.
5. Copy the **Web App URL** (e.g. `https://script.google.com/macros/s/.../exec`).

---

### Part 3: Configure Render Environment Variables

In your Render dashboard for `resilio-city-1` (or local `.env`), configure:

| Variable Name | Value | Description |
| :--- | :--- | :--- |
| `CITY_ALERT_MONITOR_SECRET` | `<64-character-hex-secret-A>` | Must match `RESILIO_MONITOR_SECRET` in Apps Script |
| `EMAIL_PROVIDER` | `google_apps_script` | Sets Google Apps Script as the email delivery provider |
| `GOOGLE_APPS_SCRIPT_URL` | `https://script.google.com/macros/s/.../exec` | The Web App `/exec` URL from Part 2 |
| `GOOGLE_APPS_SCRIPT_SECRET` | `<64-character-hex-secret-B>` | Must match `RESILIO_SHARED_SECRET` in Apps Script |
| `ALERT_PRIMARY_RECIPIENT` | `seshasaipardhiv@gmail.com` | Primary notification destination |

---

### Part 4: Install the Scheduled Monitoring Trigger

1. In the Apps Script editor, open `Code.gs`.
2. In the toolbar function dropdown, select **`setupResilioMonitoringTrigger`**.
3. Click **Run**.
4. Check the **Execution log**:
   ```
   [ResilioMonitor] Cleared 0 existing trigger(s).
   [ResilioMonitor] Successfully installed 5-minute time-driven trigger. ID: ...
   ```
5. Google Cloud will now automatically execute `checkResilioRedZones` every 5 minutes around the clock.

---

### Part 5: Operational Verifications

#### Test 1: Verify Scheduled Poller Manually
1. In the Apps Script function dropdown, select **`testCheckResilioRedZones`**.
2. Click **Run**.
3. The log will show:
   ```
   [ResilioMonitor] Fetching snapshot: https://resilio-city-1.onrender.com/api/monitoring/alert-snapshot
   [ResilioMonitor] Poll success. Active RED: 0, New transitions: 0
   ```

#### Test 2: Inspect Monitor Health Status
1. In the Apps Script function dropdown, select **`getMonitoringStatus`**.
2. Click **Run** and verify non-sensitive diagnostics (active trigger count, failure count, last poll time).

#### Test 3: Test Web App Relay Connection from UI
1. In the Resilio City dashboard, open **Live Monitoring (R13)** -> **Alert Email Settings**.
2. Click **Verify Apps Script Relay**.
3. Confirm that the UI reports `✓ Google Apps Script Relay Active & Verified`.
4. Click **Send Test Email** and check `seshasaipardhiv@gmail.com` inbox for confirmation.

---

## Deduplication & State Tracking Semantics

- **Snapshot Ingestion**: `checkResilioRedZones` receives all monitored hazards for all registered cities.
- **State Storage**: The script records active RED hazards in `ScriptProperties` under `resilio_red_zones`:
  `{ "city_id::hazard": { first_detected_at, last_alerted_at, severity, ... } }`.
- **Deduplication**:
  - If a hazard remains in RED between cycles, **no duplicate email is sent**.
  - If a **new** city/hazard enters the RED zone, an alert is triggered immediately.
  - If a hazard was resolved and subsequently **re-enters** the RED zone, it is detected and alerted.
  - If multiple cities/hazards enter the RED zone in the same cycle, they are batched into a **single consolidated email** to minimize inbox fatigue.

---

## Render Free Cold Start & Failure Handling

1. **Cold Start Tolerance**: Render Free services spin down after 15 minutes of inactivity. When Apps Script requests the snapshot, if Render returns HTTP `502`, `503`, or `504`, the script automatically waits 12 seconds and retries.
2. **Consecutive Failure Tracking**: If polling fails 5 consecutive times (e.g. Render crashed or secrets mismatched), the script sends a **Health Warning Email** to `seshasaipardhiv@gmail.com`.
3. **Health Alert Cooldown**: Health warning emails are suppressed for 6 hours after delivery to prevent alert spamming while you investigate.
