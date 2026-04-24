// sheet/edit.js — onEdit installable-trigger handler
// V8 Apps Script: var only, no const/let/arrows/template-literals
//
// Wired via setupTriggers() -> ScriptApp.newTrigger('onEditHandler_')
// Runs as the script owner, so it CAN call external services (UrlFetchApp).

function onEditHandler_(e) {
  try {
    if (!e || !e.range) return;

    var sheet = e.range.getSheet();
    if (!sheet || sheet.getName() !== GMP_SCHEMA.tabs.ACCESS) return;

    // Only single-cell edits on the Approval column matter
    var col = e.range.getColumn();
    var approvalColIdx = GMP_COLUMNS.requests.APPROVAL;
    if (col !== approvalColIdx) return;

    var newValue = e.value || '';
    if (newValue !== 'Approved' && newValue !== 'Denied') return;

    var row = e.range.getRow();
    // Request ID is always column A (index 1)
    var requestId = sheet.getRange(row, 1).getValue();
    if (!requestId || String(requestId).indexOf('REQ-') !== 0) return;

    var actor = '';
    try {
      actor = Session.getActiveUser().getEmail() || '';
    } catch (authErr) {
      actor = '';
    }

    if (newValue === 'Approved') {
      approveAccessRequest_(String(requestId), actor);
    } else if (newValue === 'Denied') {
      denyAccessRequest_(String(requestId), actor);
    }
  } catch (err) {
    Logger.log('onEditHandler_ error: ' + err);
  }
}
