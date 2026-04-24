/**
 * heartbeat.js
 * Health-monitor heartbeat and Slack connection test for Security GMP Tracker
 * Google Apps Script V8 — ES5 syntax only (var, function declarations)
 */

/**
 * PRIVATE — safe to call from time-driven triggers.
 * POSTs a heartbeat JSON payload to the configured health-monitor URL.
 * Silently returns (never throws) when the URL property is missing or the
 * request fails, so a bad endpoint cannot break scheduled trigger execution.
 *
 * @param {string} msg - Short status message to include in the payload.
 */
function sendHeartbeat_(msg) {
  try {
    var url = PropertiesService.getScriptProperties()
                .getProperty(GMP_CONFIG.HEALTH_MONITOR_URL_PROPERTY);
    if (!url) {
      return; // not configured — silently skip
    }

    var payload = JSON.stringify({
      source:    'security-gmp-tracker',
      msg:       msg,
      timestamp: new Date().toISOString()
    });

    UrlFetchApp.fetch(url, {
      method:             'post',
      contentType:        'application/json',
      payload:            payload,
      muteHttpExceptions: true
    });
  } catch (e) {
    Logger.log('sendHeartbeat_ error: ' + e.message);
    // never re-throw — heartbeat must not crash callers
  }
}

/**
 * PUBLIC — menu action.
 * Sends a manual test heartbeat and alerts the user with the result.
 */
function sendHeartbeat() {
  var ui = SpreadsheetApp.getUi();
  try {
    sendHeartbeat_('manual test');
    ui.alert(
      'Heartbeat Sent',
      'A test heartbeat was sent to the health monitor.',
      ui.ButtonSet.OK
    );
  } catch (e) {
    ui.alert(
      'Heartbeat Error',
      'Failed to send heartbeat: ' + e.message,
      ui.ButtonSet.OK
    );
  }
}

/**
 * PUBLIC — menu action.
 * Posts a test message to the configured Slack support channel and
 * alerts the user with the result.
 */
function testSlackConnection() {
  var ui = SpreadsheetApp.getUi();
  try {
    postSlackMessage_(
      GMP_CONFIG.SUPPORT_CHANNEL,
      ':wave: Security Tracker test — ' + new Date(),
      []
    );
    ui.alert(
      'Slack Test Sent',
      'A test message was posted to the Slack support channel.',
      ui.ButtonSet.OK
    );
  } catch (e) {
    ui.alert(
      'Slack Test Error',
      'Failed to send Slack test message: ' + e.message,
      ui.ButtonSet.OK
    );
  }
}
