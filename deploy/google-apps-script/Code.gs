/**
 * RESILIO CITY — STAGE R13.1.6 DECOMMISSIONED APPS SCRIPT RELAY
 *
 * STATUS: RETIRED / DECOMMISSIONED
 *
 * The Google Apps Script email relay (doPost) and the autonomous
 * red-zone email polling trigger (checkResilioRedZones) have been permanently retired
 * in Stage R13.1.6. Resilio City no longer dispatches outbound email notifications.
 *
 * MANUAL DECOMMISSIONING INSTRUCTIONS:
 * 1. Open your project in Google Apps Script (https://script.google.com).
 * 2. Click the "Triggers" (alarm clock) icon in the left sidebar.
 * 3. Locate the time-driven trigger for "checkResilioRedZones" (or any Resilio trigger).
 * 4. Click the three dots (More options) -> "Delete trigger".
 * 5. Click "Deploy" -> "Manage deployments".
 * 6. Select the active Web App deployment -> click "Archive" or "Delete".
 * 7. Click "Project Settings" (gear icon) -> Scroll to "Script Properties".
 * 8. Remove the obsolete properties:
 *    - RESILIO_SHARED_SECRET
 *    - RESILIO_MONITOR_SECRET
 */

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({
    success: false,
    status: "DECOMMISSIONED",
    service: "resilio-city-email-relay",
    message: "Email relay functionality has been permanently removed in Stage R13.1.6.",
    timestamp: new Date().toISOString()
  })).setMimeType(ContentService.MimeType.JSON);
}

function doPost() {
  return ContentService.createTextOutput(JSON.stringify({
    success: false,
    error: "DECOMMISSIONED",
    message: "Email relay doPost operations are permanently disabled. No emails can be sent."
  })).setMimeType(ContentService.MimeType.JSON);
}

function checkResilioRedZones() {
  Logger.log("[Resilio City] Notice: checkResilioRedZones is retired in Stage R13.1.6. Delete this trigger in the Triggers panel.");
}
