// triggers.js — Apps Script time-based trigger management
// V8 Apps Script: var only, no const/let/arrows/template-literals

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function deleteAllTriggers_() {
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    ScriptApp.deleteTrigger(existing[i]);
  }
}

// ---------------------------------------------------------------------------
// sendHeartbeatKeepalive_ — safe wrapper, called every 15 minutes
// ---------------------------------------------------------------------------

function sendHeartbeatKeepalive_() {
  if (typeof sendHeartbeat_ === 'function') {
    sendHeartbeat_('keepalive');
  }
}

// ---------------------------------------------------------------------------
// Public menu functions
// ---------------------------------------------------------------------------

function setupTriggers() {
  deleteAllTriggers_();

  // 1. Drain command queue every 1 minute
  ScriptApp.newTrigger('drainCommandQueue')
    .timeBased()
    .everyMinutes(1)
    .create();

  // 2. Installable onEdit — fires approveAccessRequest_/denyAccessRequest_
  //    when the Approval dropdown is changed on the Access Control tab.
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ScriptApp.newTrigger('onEditHandler_')
    .forSpreadsheet(ss)
    .onEdit()
    .create();

  // 3. Heartbeat keepalive every 15 minutes (guarded: only if sendHeartbeat_ exists)
  if (typeof sendHeartbeat_ === 'function') {
    ScriptApp.newTrigger('sendHeartbeatKeepalive_')
      .timeBased()
      .everyMinutes(15)
      .create();
  }

  try {
    SpreadsheetApp.getUi().alert('Triggers installed successfully.');
  } catch (err) {
    Logger.log('setupTriggers: UI alert skipped (no UI context)');
  }
}

function removeTriggers() {
  deleteAllTriggers_();
  try {
    SpreadsheetApp.getUi().alert('All triggers removed.');
  } catch (err) {
    Logger.log('removeTriggers: UI alert skipped (no UI context)');
  }
}

function listTriggers() {
  var triggers = ScriptApp.getProjectTriggers();
  if (triggers.length === 0) {
    try {
      SpreadsheetApp.getUi().alert('No triggers installed.');
    } catch (err) {
      Logger.log('listTriggers: no triggers; UI alert skipped');
    }
    return;
  }

  var lines = [];
  for (var i = 0; i < triggers.length; i++) {
    var t = triggers[i];
    lines.push((i + 1) + '. ' + t.getHandlerFunction() + ' (' + t.getEventType() + ')');
  }
  var msg = lines.join('\n');

  try {
    SpreadsheetApp.getUi().alert('Installed triggers:\n\n' + msg);
  } catch (err) {
    Logger.log('listTriggers: ' + msg);
  }
}
