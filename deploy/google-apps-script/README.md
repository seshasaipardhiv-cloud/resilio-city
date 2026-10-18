# Resilio City — Google Apps Script Email Relay Deployment Runbook

## Overview

This directory contains the production-aware Google Apps Script relay (`Code.gs`) that allows Resilio City to deliver operational disaster early warnings and verified test alerts directly to **`seshasaipardhiv@gmail.com`** while running on Render's Free tier container environment.

---

## Architecture & Security Model

```
┌─────────────────────────────────┐                 ┌─────────────────────────────────┐                 ┌──────────────────────┐
│  Resilio City Backend (Render)  │ ──HTTPS POST──> │ Google Apps Script Web App      │ ──MailApp.send──> │ Gmail Destination    │
│  - EmailAlertService            │   (Shared Sec)  │ - Verified Script Property      │                   │ seshasaipardhiv@...  │
│  - Persistent Outbox & Backoff  │                 │ - Locked Recipient Enforcement  │                   │                      │
└─────────────────────────────────┘                 └─────────────────────────────────┘                   └──────────────────────┘
```

### Security Guardrails:
1. **Script Properties Storage**: The secret is stored exclusively in Apps Script `Script Properties` (`RESILIO_SHARED_SECRET`). It is never hardcoded in source code or committed to Git.
2. **Strict Recipient Lockdown**: The relay hardcodes `LOCKED_RECIPIENT = "seshasaipardhiv@gmail.com"`. It **never** accepts or honors a recipient address supplied by the caller, preventing any possibility of open mail relay abuse.
3. **Payload & Header Sanitization**: Email subjects are stripped of newline characters (`\r`, `\n`) to prevent SMTP/header injection, and strict size bounds are enforced (Payload <= 64KB, Subject <= 250 characters, Text <= 32KB).
4. **Internet-Exposed Endpoint Notice**: The Apps Script endpoint is accessible over HTTPS. While access is strictly guarded by the shared secret and recipient locking, it is not an internal VPC network. Do not share the `/exec` URL publicly or commit the shared secret.

---

## Step-by-Step Deployment Guide

### Part 1: Create and Configure Google Apps Script

1. Open **[Google Apps Script](https://script.google.com/home/start)** in your browser (signed in with your Google account).
2. Click **New Project** (top left).
3. Name the project: `Resilio City Email Relay`.
4. Replace the default `Code.gs` content with the code from [`deploy/google-apps-script/Code.gs`](./Code.gs).
5. Generate a cryptographically strong shared secret locally. For example, in PowerShell or Node:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
6. In the Apps Script editor, open **Project Settings** (gear icon on the left sidebar).
7. Scroll down to **Script Properties** and click **Add script property**:
   - **Property**: `RESILIO_SHARED_SECRET`
   - **Value**: `<paste your 64-character random hex secret>`
8. Click **Save script properties**.

---

### Part 2: Deploy as a Web App

1. Click the blue **Deploy** button (top right) -> **New deployment**.
2. Click the gear icon next to "Select type" and select **Web app**.
3. Configure the deployment settings:
   - **Description**: `Resilio City Multi-Hazard Email Relay v1.0`
   - **Execute as**: **Me (`<your-email>@gmail.com`)** *(CRITICAL: The script sends email from this authorized account)*
   - **Who has access**: **Anyone** *(REQUIRED: Allows the Render container to invoke the endpoint server-to-server with the shared secret without requiring interactive OAuth login)*
4. Click **Deploy**.
5. When prompted with **Authorization required**:
   - Click **Authorize access**.
   - Select your Google Account.
   - Click **Advanced** -> **Go to Resilio City Email Relay (unsafe)** *(standard Google prompt for unverified custom scripts)*.
   - Click **Allow** to grant permission for `MailApp.sendEmail()`.
6. Copy the **Web App URL**. It will look like:
   ```
   https://script.google.com/macros/s/AKfycbx.../exec
   ```

---

### Part 3: Configure Render Environment Variables

In your Render dashboard for `resilio-city-1` (or your local `.env` for testing), set the following environment variables:

| Variable Name | Required Value | Description |
| :--- | :--- | :--- |
| `EMAIL_PROVIDER` | `google_apps_script` | Enables the Google Apps Script delivery provider |
| `GOOGLE_APPS_SCRIPT_URL` | `https://script.google.com/macros/s/.../exec` | The Web App `/exec` URL copied in Part 2 |
| `GOOGLE_APPS_SCRIPT_SECRET` | `<your-64-character-hex-secret>` | The exact same secret stored in Script Properties |
| `ALERT_PRIMARY_RECIPIENT` | `seshasaipardhiv@gmail.com` | Strictly locked alert recipient |

> [!WARNING]
> Do NOT set `GOOGLE_APPS_SCRIPT_SECRET` or `GOOGLE_APPS_SCRIPT_URL` in frontend environment variables. These must remain exclusively on the backend server.

---

### Part 4: Verification and Test Delivery

1. In the Resilio City application, navigate to **Live Monitoring (R13)** -> **Alert Email Settings**.
2. Click **Verify Relay Connection**:
   - Resilio City will send an authorized probe to the Apps Script endpoint.
   - The UI will display `✓ Google Apps Script Relay Active & Verified`.
3. Click **Send Test Email**:
   - Resilio City dispatches a verified test email through the relay.
   - Relay returns `RELAY_ACCEPTED`.
4. Open `seshasaipardhiv@gmail.com` and check the **Inbox** (or Spam folder) for the test message:
   - Subject: `[RESILIO TEST] System Operational Verification — <Date>`
   - Confirm receipt of message.

---

## Delivery State Semantics

- **`UNCONFIGURED`**: Required settings (`GOOGLE_APPS_SCRIPT_URL` or `GOOGLE_APPS_SCRIPT_SECRET`) are missing.
- **`QUEUED`**: Alert stored in local persistent outbox (`data/alert_outbox.json`) awaiting dispatch.
- **`SENDING`**: In-flight HTTPS request to Apps Script relay.
- **`RELAY_ACCEPTED`**: Apps Script confirms that `MailApp.sendEmail()` accepted the dispatch call. *(Note: This confirms handover to Google mail servers; final inbox placement depends on Google deliverability)*.
- **`FAILED`**: The HTTPS request failed, timed out, or Apps Script returned an error. Transient failures enter exponential backoff retry.
- **`DELIVERY_CONFIRMED`**: Reserved strictly for verifiable end-to-end receipt confirmation.

---

## Render Free Tier Operational Constraints

1. **Service Sleep**: On Render Free tier, web services spin down after 15 minutes of inactivity without incoming traffic. Background schedulers pause while the instance is sleeping.
2. **Cold Start Wakeup**: When incoming traffic arrives, Render wakes the service in ~30–50 seconds. Upon wakeup, the Resilio City server automatically recovers any pending emails in `data/alert_outbox.json` and resumes the monitoring loop.
3. **Daily Mail Quota**: Free consumer Gmail accounts have a Google Apps Script limit of 100 emails/day. This is more than sufficient for high-severity hazard alerts and administrative tests.
