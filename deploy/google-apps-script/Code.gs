/**
 * RESILIO CITY — GOOGLE APPS SCRIPT EMAIL RELAY (STAGE R13.1.2)
 *
 * Production-aware, hardened Web App relay that enables Resilio City (running on Render Free)
 * to dispatch operational hazard warnings and verified test notifications via Google MailApp.
 *
 * SECURITY CONTRACT:
 * 1. Secret Protection: Reads shared secret exclusively from Script Properties ("RESILIO_SHARED_SECRET").
 *    The secret is NEVER hardcoded in this script or exposed in GET/POST responses.
 * 2. Recipient Lockdown: Target recipient is strictly locked to "seshasaipardhiv@gmail.com".
 *    The relay NEVER accepts or honors a recipient address from the request payload.
 * 3. Header & Size Sanitization: Subject is stripped of newline characters (\r, \n) to prevent
 *    header injection, with strict character limits (subject <= 250 chars, body <= 32KB).
 * 4. Error Transparency: Never returns internal exception stack traces or credentials in errors.
 */

var LOCKED_RECIPIENT = "seshasaipardhiv@gmail.com";
var MAX_BODY_BYTES = 65536;        // 64 KB total request payload ceiling
var MAX_SUBJECT_CHARS = 250;       // Max length for email subject line
var MAX_TEXT_CHARS = 32768;        // 32 KB plain-text content ceiling
var MAX_HTML_CHARS = 65536;        // 64 KB HTML content ceiling

/**
 * Health Check Endpoint (GET)
 * Returns non-sensitive operational status without exposing secrets or configuration values.
 */
function doGet(e) {
  var response = {
    success: true,
    service: "resilio-city-email-relay",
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
    // Semantics: RELAY_ACCEPTED means Google MailApp accepted the call for delivery.
    // It is not proof of arrival in recipient inbox until confirmed independently.
    return jsonResponse({
      success: true,
      status: "RELAY_ACCEPTED",
      recipient: LOCKED_RECIPIENT,
      message: "MailApp accepted message for delivery to " + LOCKED_RECIPIENT,
      subject_preview: sanitizedSubject.length > 50 ? sanitizedSubject.substring(0, 47) + "..." : sanitizedSubject,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    // Never expose stack trace, tokens or internal paths in output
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
