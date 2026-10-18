/**
 * RESILIO CITY — GOOGLE APPS SCRIPT ALL-HAZARD RELAY & SCHEDULED RED-ZONE MONITOR (STAGE R13.1.3)
 *
 * Dual Mode Architecture:
 * 1. Web App Relay (doPost / doGet):
 *    Enables Resilio City backend (on Render Free) to dispatch operational warnings and test emails
 *    via Google MailApp without outbound SMTP port blocking.
 *
 * 2. Autonomous Scheduled Red-Zone Monitor (checkResilioRedZones):
 *    Executed on a 5-minute time-driven trigger.
 *    Polls GET /api/monitoring/alert-snapshot over HTTPS, waking up Render if asleep.
 *    Detects transitions into RED ZONE for any registered city/hazard.
 *    Dispatches consolidated, deduplicated warning emails strictly to seshasaipardhiv@gmail.com.
 *
 * SECURITY CONTRACT:
 * - Secrets are read exclusively from Script Properties ("RESILIO_SHARED_SECRET", "RESILIO_MONITOR_SECRET").
 * - Target recipient is STRICTLY LOCKED to "seshasaipardhiv@gmail.com".
 * - Never reflects secrets or internal stack traces in responses.
 */

var LOCKED_RECIPIENT = "seshasaipardhiv@gmail.com";
var MAX_BODY_BYTES = 65536;        // 64 KB total request payload ceiling
var MAX_SUBJECT_CHARS = 250;       // Max length for email subject line
var MAX_TEXT_CHARS = 32768;        // 32 KB plain-text content ceiling
var MAX_HTML_CHARS = 65536;        // 64 KB HTML content ceiling

// ============================================================================
// PART 1: WEB APP EMAIL RELAY (doGet & doPost)
// ============================================================================

/**
 * Health Check Endpoint (GET)
 * Returns non-sensitive operational status without exposing secrets or configuration values.
 */
function doGet(e) {
  var response = {
    success: true,
    service: "resilio-city-email-relay-and-monitor",
    version: "R13.1.3",
    status: "HEALTHY",
    provider: "google_apps_script",
    recipient_locked: LOCKED_RECIPIENT,
    timestamp: new Date().toISOString()
  };

  return ContentService.createTextOutput(JSON.stringify(response))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Secure Email Ingestion Endpoint (POST)
 * Verifies shared secret, sanitizes message content, and invokes MailApp.sendEmail().
 */
function doPost(e) {
  try {
    // 1. Guard against empty or missing request body
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({
        success: false,
        error: "BAD_REQUEST",
        code: "EMPTY_REQUEST_BODY",
        message: "Missing POST request body."
      });
    }

    var rawContents = e.postData.contents;

    // 2. Reject oversized payloads
    if (rawContents.length > MAX_BODY_BYTES) {
      return jsonResponse({
        success: false,
        error: "PAYLOAD_TOO_LARGE",
        code: "REQUEST_BODY_EXCEEDS_LIMIT",
        message: "Request payload exceeds maximum allowed size (" + MAX_BODY_BYTES + " bytes)."
      });
    }

    // 3. Parse JSON safely
    var payload;
    try {
      payload = JSON.parse(rawContents);
    } catch (parseErr) {
      return jsonResponse({
        success: false,
        error: "BAD_REQUEST",
        code: "MALFORMED_JSON",
        message: "Request body is not valid JSON."
      });
    }

    // 4. Retrieve and verify shared secret from Script Properties
    var scriptProperties = PropertiesService.getScriptProperties();
    var expectedSecret = scriptProperties.getProperty("RESILIO_SHARED_SECRET");

    if (!expectedSecret || expectedSecret.trim() === "") {
      return jsonResponse({
        success: false,
        error: "RELAY_MISCONFIGURED",
        code: "MISSING_SCRIPT_PROPERTY",
        message: "Relay is missing RESILIO_SHARED_SECRET script property. Configuration required in Apps Script settings."
      });
    }

    var providedSecret = payload.secret;
    if (!providedSecret || typeof providedSecret !== "string" || providedSecret !== expectedSecret) {
      return jsonResponse({
        success: false,
        error: "UNAUTHORIZED",
        code: "INVALID_SHARED_SECRET",
        message: "Authentication failed. Shared secret is missing or invalid."
      });
    }

    // 4b. Optional non-dispatch verification probe
    if (payload.action === "verify" || payload.ping === true) {
      return jsonResponse({
        success: true,
        status: "VERIFIED",
        provider: "google_apps_script",
        message: "Google Apps Script relay authentication verified successfully.",
        recipient_locked: LOCKED_RECIPIENT,
        timestamp: new Date().toISOString()
      });
    }

    // 5. Validate and sanitize subject
    if (!payload.subject || typeof payload.subject !== "string" || payload.subject.trim() === "") {
      return jsonResponse({
        success: false,
        error: "BAD_REQUEST",
        code: "MISSING_SUBJECT",
        message: "Email subject is required and cannot be empty."
      });
    }

    // Strip carriage returns and line feeds to prevent SMTP/header injection
    var sanitizedSubject = payload.subject.replace(/[\r\n]+/g, " ").trim();
    if (sanitizedSubject.length > MAX_SUBJECT_CHARS) {
      sanitizedSubject = sanitizedSubject.substring(0, MAX_SUBJECT_CHARS);
    }

    // 6. Validate plain-text body
    if (!payload.text || typeof payload.text !== "string" || payload.text.trim() === "") {
      return jsonResponse({
        success: false,
        error: "BAD_REQUEST",
        code: "MISSING_MESSAGE_TEXT",
        message: "Email message text is required and cannot be empty."
      });
    }

    var sanitizedText = payload.text;
    if (sanitizedText.length > MAX_TEXT_CHARS) {
      sanitizedText = sanitizedText.substring(0, MAX_TEXT_CHARS);
    }

    // 7. Optional HTML body validation
    var sanitizedHtml = null;
    if (payload.html && typeof payload.html === "string" && payload.html.trim() !== "") {
      sanitizedHtml = payload.html.length > MAX_HTML_CHARS
        ? payload.html.substring(0, MAX_HTML_CHARS)
        : payload.html;
    }

    // 8. Dispatch via Google MailApp service
    // Note: Recipient is STRICTLY LOCKED to LOCKED_RECIPIENT regardless of any payload parameter.
    var mailOptions = {
      to: LOCKED_RECIPIENT,
      subject: sanitizedSubject,
      body: sanitizedText
    };

    if (sanitizedHtml) {
      mailOptions.htmlBody = sanitizedHtml;
    }

    MailApp.sendEmail(mailOptions);

    // 9. Return structured success response
    return jsonResponse({
      success: true,
      status: "RELAY_ACCEPTED",
      recipient: LOCKED_RECIPIENT,
      message: "MailApp accepted message for delivery to " + LOCKED_RECIPIENT,
      subject_preview: sanitizedSubject.length > 50 ? sanitizedSubject.substring(0, 47) + "..." : sanitizedSubject,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    return jsonResponse({
      success: false,
      error: "RELAY_SEND_FAILED",
      code: "MAILAPP_EXECUTION_ERROR",
      message: "Google MailApp failed to execute send operation: " + (error && error.message ? error.message : "Unknown error"),
      timestamp: new Date().toISOString()
    });
  }
}

/**
 * Helper to build standard JSON ContentService output.
 */
function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

// ============================================================================
// PART 2: AUTONOMOUS SCHEDULED RED-ZONE MONITOR (STAGE R13.1.3)
// ============================================================================

/**
 * Periodic Monitoring Worker.
 * Scheduled to run every 5 minutes via time-driven trigger.
 * Fetches the alert snapshot from Resilio City backend, wakes Render Free from sleep,
 * compares current RED hazards with stored state, and alerts seshasaipardhiv@gmail.com
 * only on new transitions into the RED zone.
 */
function checkResilioRedZones() {
  var lock = LockService.getScriptLock();
  // 30-second timeout prevents overlapping executions from generating duplicate alerts
  var hasLock = lock.tryLock(30000);
  if (!hasLock) {
    Logger.log('[ResilioMonitor] Lock acquisition timeout (prior execution in progress). Skipping.');
    return;
  }

  try {
    var props = PropertiesService.getScriptProperties();
    var backendUrl = props.getProperty('RESILIO_BACKEND_URL');
    var monitorSecret = props.getProperty('RESILIO_MONITOR_SECRET');

    if (!backendUrl || backendUrl.trim() === '') {
      Logger.log('[ResilioMonitor] Error: Missing RESILIO_BACKEND_URL in Script Properties.');
      recordMonitoringFailure(props, 'CONFIG_ERROR', 'Missing RESILIO_BACKEND_URL in Script Properties.');
      return;
    }

    if (!monitorSecret || monitorSecret.trim() === '') {
      Logger.log('[ResilioMonitor] Error: Missing RESILIO_MONITOR_SECRET in Script Properties.');
      recordMonitoringFailure(props, 'CONFIG_ERROR', 'Missing RESILIO_MONITOR_SECRET in Script Properties.');
      return;
    }

    var snapshotUrl = backendUrl.replace(/\/+$/, '') + '/api/monitoring/alert-snapshot';
    Logger.log('[ResilioMonitor] Fetching snapshot: ' + snapshotUrl);

    // Fetch snapshot with cold-start tolerance and retry
    var snapshot = fetchSnapshotWithRetry(snapshotUrl, monitorSecret);
    if (!snapshot || !snapshot.success) {
      Logger.log('[ResilioMonitor] Snapshot fetch failed or returned unsuccessful status.');
      return;
    }

    // Reset failure counter on successful receipt
    props.setProperty('resilio_consecutive_failures', '0');

    // Load previously recorded red zones
    var storedRaw = props.getProperty('resilio_red_zones');
    var prevRedZones = {};
    if (storedRaw && storedRaw.trim() !== '') {
      try {
        prevRedZones = JSON.parse(storedRaw);
      } catch (e) {
        Logger.log('[ResilioMonitor] Warning: Could not parse stored resilio_red_zones, resetting.');
        prevRedZones = {};
      }
    }

    var nowIso = new Date().toISOString();
    var nextRedZones = {};
    var newRedTransitions = [];
    var activeRedCount = 0;

    var cities = snapshot.cities || [];
    for (var i = 0; i < cities.length; i++) {
      var city = cities[i];
      if (!city || !city.hazards) continue;

      var hazardKeys = Object.keys(city.hazards);
      for (var j = 0; j < hazardKeys.length; j++) {
        var hazardCat = hazardKeys[j];
        var h = city.hazards[hazardCat];

        if (h && h.zone === 'RED') {
          activeRedCount++;
          var stateKey = city.city_id + '::' + hazardCat;
          var isNewTransition = false;

          var prev = prevRedZones[stateKey];
          if (!prev) {
            // Brand new transition into RED!
            isNewTransition = true;
          } else if (prev.is_resolved === true || prev.resolved_at) {
            // Re-entered RED after previous resolution!
            isNewTransition = true;
          }

          var record = {
            city_id: city.city_id,
            city_name: city.city_name,
            state: city.state,
            country: city.country || 'India',
            hazard: hazardCat,
            severity: h.severity || 'SEVERE',
            title: h.title || (hazardCat + ' RED ZONE WARNING'),
            description: h.description || '',
            observed_value: h.observed_value !== undefined ? h.observed_value : 'Threshold Exceeded',
            unit: h.unit || '',
            threshold: h.threshold || '',
            triggering_rule_id: h.triggering_rule_id || '',
            triggering_rule_name: h.triggering_rule_name || '',
            source_provider: h.source_provider || 'Authoritative Ingestion',
            evidence_provenance: h.evidence_provenance || 'MEASURED_OBSERVATION',
            evaluation_timestamp: h.evaluation_timestamp || nowIso,
            first_detected_at: prev && prev.first_detected_at ? prev.first_detected_at : nowIso,
            last_alerted_at: isNewTransition ? nowIso : (prev ? prev.last_alerted_at : nowIso),
            is_resolved: false
          };

          nextRedZones[stateKey] = record;

          if (isNewTransition) {
            newRedTransitions.push(record);
          }
        }
      }
    }

    // Persist active state map
    props.setProperty('resilio_red_zones', JSON.stringify(nextRedZones));
    props.setProperty('resilio_last_successful_poll_at', nowIso);
    props.setProperty('resilio_active_red_count', String(activeRedCount));

    Logger.log('[ResilioMonitor] Poll success. Active RED: ' + activeRedCount + ', New transitions: ' + newRedTransitions.length);

    // Deduplication guard: Dispatch email ONLY when new transitions into RED occurred
    if (newRedTransitions.length > 0) {
      dispatchConsolidatedRedZoneAlert(newRedTransitions, backendUrl);
    }

  } catch (err) {
    Logger.log('[ResilioMonitor] Fatal error during monitoring cycle: ' + (err && err.message ? err.message : err));
    var p = PropertiesService.getScriptProperties();
    recordMonitoringFailure(p, 'UNHANDLED_EXCEPTION', err && err.message ? err.message : 'Unknown exception');
  } finally {
    lock.releaseLock();
  }
}

/**
 * Fetches the snapshot with Render Free cold-start retry tolerance.
 */
function fetchSnapshotWithRetry(url, secret) {
  var options = {
    method: 'get',
    headers: {
      'X-Resilio-Monitor-Secret': secret,
      'User-Agent': 'ResilioCity-Monitor-GAS/1.3'
    },
    muteHttpExceptions: true
  };

  var maxAttempts = 2;
  for (var attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      var response = UrlFetchApp.fetch(url, options);
      var code = response.getResponseCode();

      if (code === 200) {
        var content = response.getContentText();
        return JSON.parse(content);
      }

      Logger.log('[ResilioMonitor] Attempt ' + attempt + ' returned HTTP ' + code);

      // Handle Render Free cold starts (502 / 503 / 504)
      if ((code === 502 || code === 503 || code === 504) && attempt < maxAttempts) {
        Logger.log('[ResilioMonitor] Render container spinning up; waiting 12s before retry...');
        Utilities.sleep(12000);
        continue;
      }

      var p = PropertiesService.getScriptProperties();
      recordMonitoringFailure(p, 'HTTP_' + code, 'Server returned HTTP ' + code + ': ' + response.getContentText().substring(0, 150));
      return null;

    } catch (netErr) {
      Logger.log('[ResilioMonitor] Attempt ' + attempt + ' network error: ' + netErr.message);
      if (attempt < maxAttempts) {
        Utilities.sleep(10000);
        continue;
      }
      var p2 = PropertiesService.getScriptProperties();
      recordMonitoringFailure(p2, 'FETCH_NETWORK_ERROR', netErr.message);
      return null;
    }
  }
  return null;
}

/**
 * Tracks consecutive failure count and sends health warning email after 5 failures (6h cooldown).
 */
function recordMonitoringFailure(props, errorCode, message) {
  try {
    var currentFails = parseInt(props.getProperty('resilio_consecutive_failures') || '0', 10);
    currentFails++;
    props.setProperty('resilio_consecutive_failures', String(currentFails));
    props.setProperty('resilio_last_failure_at', new Date().toISOString());
    props.setProperty('resilio_last_failure_msg', errorCode + ': ' + message);

    Logger.log('[ResilioMonitor] Consecutive failures: ' + currentFails);

    if (currentFails >= 5) {
      var lastAlert = props.getProperty('resilio_last_health_alert_at');
      var nowMs = Date.now();
      var cooldownMs = 6 * 3600 * 1000; // 6-hour cooldown

      if (!lastAlert || (nowMs - new Date(lastAlert).getTime() > cooldownMs)) {
        sendHealthWarningEmail(currentFails, errorCode, message);
        props.setProperty('resilio_last_health_alert_at', new Date().toISOString());
      }
    }
  } catch (e) {
    Logger.log('[ResilioMonitor] Error recording failure: ' + e.message);
  }
}

/**
 * Sends health alert email to seshasaipardhiv@gmail.com when consecutive poller failures reach threshold.
 */
function sendHealthWarningEmail(failureCount, errorCode, errorDetail) {
  var subject = '[Resilio City] HEALTH WARNING — Monitoring Poller Offline (' + failureCount + ' Consecutive Failures)';
  var text = 'RESILIO CITY MONITORING HEALTH ALERT\n' +
    'Target Recipient: ' + LOCKED_RECIPIENT + '\n\n' +
    'The automated Google Apps Script monitoring worker has failed ' + failureCount + ' consecutive polling cycles.\n\n' +
    'Error Code: ' + errorCode + '\n' +
    'Details: ' + errorDetail + '\n' +
    'Timestamp: ' + new Date().toISOString() + '\n\n' +
    'Please inspect your Render instance (resilio-city-1) status and ensure CITY_ALERT_MONITOR_SECRET is configured properly.\n' +
    'Next health warning will be suppressed for 6 hours.';

  var html = '<div style="font-family: -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif; background: #0b0f19; color: #f1f5f9; padding: 24px; border-radius: 12px; border: 1px solid rgba(239, 68, 68, 0.4); max-width: 600px;">' +
    '<h2 style="color: #ef4444; margin-top: 0;">⚠️ Resilio City Poller Health Warning</h2>' +
    '<p>The automated Google Apps Script background monitor has encountered <strong>' + failureCount + ' consecutive failures</strong> when querying your Resilio City instance.</p>' +
    '<div style="background: rgba(239, 68, 68, 0.1); border-left: 4px solid #ef4444; padding: 12px; margin: 16px 0; font-family: monospace; font-size: 13px;">' +
    '<strong>Error:</strong> ' + errorCode + '<br/>' +
    '<strong>Message:</strong> ' + errorDetail + '<br/>' +
    '<strong>Time:</strong> ' + new Date().toISOString() +
    '</div>' +
    '<p style="font-size: 13px; color: #94a3b8;">Possible causes: Render instance is sleeping/restarting, CITY_ALERT_MONITOR_SECRET mismatch, or server error.</p>' +
    '<p style="font-size: 11px; color: #64748b; margin-top: 24px; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 12px;">Recipient locked to ' + LOCKED_RECIPIENT + ' · Resilio City National Urban Digital Twin</p>' +
    '</div>';

  MailApp.sendEmail({
    to: LOCKED_RECIPIENT,
    subject: subject,
    body: text,
    htmlBody: html
  });
}

/**
 * Dispatches a consolidated red-zone warning email to seshasaipardhiv@gmail.com
 * containing details for all newly transitioned red-zone hazards.
 */
function dispatchConsolidatedRedZoneAlert(transitions, backendUrl) {
  var count = transitions.length;
  var subject = '[Resilio City] RED-ZONE ALERT — ' + count + ' new city/hazard alert(s)';
  if (count === 1) {
    var first = transitions[0];
    subject = '[Resilio City] RED-ZONE ALERT — ' + first.city_name + ' (' + first.hazard + ' ' + first.severity + ')';
  }

  var plainText = '🚨 RESILIO CITY — CRITICAL RED-ZONE ALERT\n' +
    'Recipient: ' + LOCKED_RECIPIENT + '\n' +
    'Timestamp: ' + new Date().toISOString() + '\n\n' +
    'The following ' + count + ' critical hazard condition(s) have entered the RED ZONE across monitored municipalities:\n\n';

  for (var i = 0; i < transitions.length; i++) {
    var t = transitions[i];
    plainText += '------------------------------------------------------------\n';
    plainText += '📍 CITY: ' + t.city_name + ', ' + t.state + ' (' + t.city_id + ')\n';
    plainText += '⚠️ HAZARD: ' + t.hazard + ' — SEVERITY: ' + t.severity + '\n';
    plainText += '📢 TITLE: ' + t.title + '\n';
    plainText += '📝 DETAILS: ' + t.description + '\n';
    plainText += '📊 OBSERVED: ' + t.observed_value + ' ' + t.unit + ' (Threshold: ' + t.threshold + ')\n';
    plainText += '🛡️ RULE: ' + t.triggering_rule_name + ' (' + t.triggering_rule_id + ')\n';
    plainText += '🛰️ SOURCE: ' + t.source_provider + ' [' + t.evidence_provenance + ']\n';
    plainText += '⏱️ EVALUATION TIME: ' + t.evaluation_timestamp + '\n';
    plainText += '\n';
  }

  plainText += 'View live status on Resilio City Digital Twin: ' + backendUrl + '\n';
  plainText += 'Recipient locked to ' + LOCKED_RECIPIENT + '\n';

  // Responsive HTML cards
  var cardsHtml = '';
  for (var k = 0; k < transitions.length; k++) {
    var tr = transitions[k];
    cardsHtml += '<div style="background: rgba(255, 59, 107, 0.08); border: 1px solid rgba(255, 59, 107, 0.35); border-radius: 10px; padding: 18px; margin-bottom: 16px;">' +
      '<div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">' +
        '<span style="font-size: 18px; font-weight: 800; color: #ffffff;">📍 ' + tr.city_name + ', ' + tr.state + '</span>' +
        '<span style="background: #ef4444; color: #ffffff; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 800; letter-spacing: 0.5px;">' + tr.hazard + ' ' + tr.severity + '</span>' +
      '</div>' +
      '<div style="font-size: 14px; font-weight: 700; color: #ff3b6b; margin-bottom: 8px;">' + tr.title + '</div>' +
      '<p style="font-size: 13px; color: #e2e8f0; line-height: 1.5; margin: 0 0 12px 0;">' + tr.description + '</p>' +
      '<table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 12px; background: rgba(0,0,0,0.25); border-radius: 6px; overflow: hidden;">' +
        '<tr><td style="padding: 6px 10px; color: #94a3b8; width: 140px;">Observed Telemetry:</td><td style="padding: 6px 10px; color: #ffffff; font-weight: 700; font-family: monospace;">' + tr.observed_value + ' ' + tr.unit + '</td></tr>' +
        '<tr><td style="padding: 6px 10px; color: #94a3b8;">Trigger Threshold:</td><td style="padding: 6px 10px; color: #fca5a5; font-family: monospace;">' + tr.threshold + '</td></tr>' +
        '<tr><td style="padding: 6px 10px; color: #94a3b8;">Detection Rule:</td><td style="padding: 6px 10px; color: #cbd5e1;">' + tr.triggering_rule_name + '</td></tr>' +
        '<tr><td style="padding: 6px 10px; color: #94a3b8;">Authoritative Source:</td><td style="padding: 6px 10px; color: #38bdf8;">' + tr.source_provider + ' (' + tr.evidence_provenance + ')</td></tr>' +
      '</table>' +
      '<div style="font-size: 11px; color: #94a3b8;">Detected At: ' + tr.evaluation_timestamp + '</div>' +
    '</div>';
  }

  var html = '<!DOCTYPE html><html><head><meta charset="utf-8"></head>' +
    '<body style="margin: 0; padding: 20px; background: #030610; font-family: -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif; color: #f1f5f9;">' +
    '<div style="max-width: 640px; margin: 0 auto; background: #0a0f1d; border: 1px solid rgba(255, 59, 107, 0.4); border-radius: 14px; overflow: hidden; box-shadow: 0 12px 40px rgba(0,0,0,0.6);">' +
      '<div style="background: linear-gradient(135deg, #7f1d1d 0%, #450a0a 100%); padding: 24px; border-bottom: 1px solid rgba(255, 59, 107, 0.3); text-align: center;">' +
        '<div style="font-size: 13px; font-weight: 700; letter-spacing: 2px; color: #fca5a5; margin-bottom: 4px;">RESILIO CITY RESILIENCE PLATFORM</div>' +
        '<h1 style="margin: 0; font-size: 22px; color: #ffffff; letter-spacing: 0.5px;">🚨 CRITICAL RED-ZONE EARLY WARNING</h1>' +
        '<div style="margin-top: 8px; font-size: 12px; color: #fecaca;">Immediate Hazard Escalation Detected Across Monitored Municipalities</div>' +
      '</div>' +
      '<div style="padding: 24px;">' +
        '<p style="margin: 0 0 16px 0; font-size: 13px; color: #cbd5e1; line-height: 1.5;">' +
          'The Resilio City autonomous monitoring worker detected <strong>' + count + ' new hazard event(s)</strong> transitioning into the <strong>RED ZONE</strong> during the latest evaluation cycle.' +
        '</p>' +
        cardsHtml +
        '<div style="text-align: center; margin-top: 24px;">' +
          '<a href="' + backendUrl + '" style="background: linear-gradient(135deg, #ef4444 0%, #b91c1c 100%); color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-size: 13px; font-weight: 700; display: inline-block;">Open Resilio City Digital Twin</a>' +
        '</div>' +
      '</div>' +
      '<div style="background: rgba(0,0,0,0.4); padding: 16px 24px; border-top: 1px solid rgba(255,255,255,0.06); font-size: 11px; color: #64748b; text-align: center;">' +
        'Alert locked strictly to <strong style="color: #94a3b8;">' + LOCKED_RECIPIENT + '</strong> · Resilio City National Urban Digital Twin Platform · Automated Poller v1.3' +
      '</div>' +
    '</div></body></html>';

  MailApp.sendEmail({
    to: LOCKED_RECIPIENT,
    subject: subject,
    body: plainText,
    htmlBody: html
  });

  Logger.log('[ResilioMonitor] Consolidated RED-ZONE alert dispatched to ' + LOCKED_RECIPIENT + ' with ' + count + ' event(s).');
}

// ============================================================================
// PART 3: TRIGGER SETUP, DIAGNOSTICS & MANUAL TEST UTILITIES
// ============================================================================

/**
 * Idempotently installs a 5-minute time-driven trigger for checkResilioRedZones.
 * Safely clears any duplicate existing triggers first.
 */
function setupResilioMonitoringTrigger() {
  clearMonitoringTrigger();

  var trigger = ScriptApp.newTrigger('checkResilioRedZones')
    .timeBased()
    .everyMinutes(5)
    .create();

  Logger.log('[ResilioMonitor] Successfully installed 5-minute time-driven trigger. ID: ' + trigger.getUniqueId());
  return {
    success: true,
    message: '5-minute time-driven trigger for checkResilioRedZones installed successfully.',
    trigger_id: trigger.getUniqueId()
  };
}

/**
 * Clears all existing checkResilioRedZones triggers.
 */
function clearMonitoringTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  var cleared = 0;
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'checkResilioRedZones') {
      ScriptApp.deleteTrigger(triggers[i]);
      cleared++;
    }
  }
  Logger.log('[ResilioMonitor] Cleared ' + cleared + ' existing trigger(s).');
  return { success: true, cleared_count: cleared };
}

/**
 * Manual test runner for testing in Apps Script editor.
 */
function testCheckResilioRedZones() {
  Logger.log('[ResilioMonitor] Starting manual test run of checkResilioRedZones()...');
  checkResilioRedZones();
  Logger.log('[ResilioMonitor] Manual test run complete.');
}

/**
 * Diagnostic status inspector.
 */
function getMonitoringStatus() {
  var props = PropertiesService.getScriptProperties();
  var rawRed = props.getProperty('resilio_red_zones');
  var redMap = rawRed ? JSON.parse(rawRed) : {};
  var triggers = ScriptApp.getProjectTriggers();
  var activeTriggers = [];
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'checkResilioRedZones') {
      activeTriggers.push(triggers[i].getUniqueId());
    }
  }

  return {
    backend_url: props.getProperty('RESILIO_BACKEND_URL') || '(not set)',
    has_monitor_secret: !!props.getProperty('RESILIO_MONITOR_SECRET'),
    has_shared_secret: !!props.getProperty('RESILIO_SHARED_SECRET'),
    locked_recipient: LOCKED_RECIPIENT,
    active_triggers_count: activeTriggers.length,
    active_red_count: Object.keys(redMap).length,
    consecutive_failures: parseInt(props.getProperty('resilio_consecutive_failures') || '0', 10),
    last_successful_poll: props.getProperty('resilio_last_successful_poll_at'),
    last_failure_at: props.getProperty('resilio_last_failure_at'),
    last_failure_msg: props.getProperty('resilio_last_failure_msg'),
    last_health_alert_at: props.getProperty('resilio_last_health_alert_at')
  };
}
