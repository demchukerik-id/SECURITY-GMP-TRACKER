// Tab setup (title rows, notes rows, column widths, freeze).
// Does NOT write section labels or header rows — render functions own those.

var SETUP_MIN_ROWS_ = 200;

function setupSheet() {
  try {
    var accessSheet    = ensureSheet_(GMP_SCHEMA.tabs.ACCESS);
    var incidentsSheet = ensureSheet_(GMP_SCHEMA.tabs.INCIDENTS);

    breakAllMergesOnSheet_(accessSheet);
    breakAllMergesOnSheet_(incidentsSheet);

    ensureMinRows_(accessSheet, SETUP_MIN_ROWS_);
    ensureMinRows_(incidentsSheet, SETUP_MIN_ROWS_);

    ensureAccessTabLayout_(accessSheet);
    ensureIncidentsTabLayout_(incidentsSheet);

    PropertiesService.getScriptProperties().setProperty(
      GMP_CONFIG.SCHEMA_VERSION_PROPERTY,
      GMP_CONFIG.SCHEMA_VERSION
    );

    try { renderAccessControl(); } catch (e) { Logger.log('renderAccessControl error: ' + e); }
    try { renderIncidents(); }    catch (e) { Logger.log('renderIncidents error: ' + e); }

    SpreadsheetApp.getActiveSpreadsheet().toast('Setup complete (' + GMP_CONFIG.SCHEMA_VERSION + ')', 'GMP Tracker', 5);
  } catch (e) {
    Logger.log('setupSheet error: ' + e);
    throw e;
  }
}

function ensureAccessTabLayout_(sheet) {
  var colCount = GMP_SCHEMA.access.accounts.keys.length;

  applyTitleStyle_(
    sheet.getRange(GMP_SCHEMA.layout.TITLE_ROW, 1, 1, colCount),
    'System Access Control'
  );

  applyNotesStyle_(
    sheet.getRange(GMP_SCHEMA.layout.NOTES_ROW, 1, 1, colCount),
    'Approve pending at top. Active accounts in middle. Archive bottom.'
  );

  sheet.setFrozenRows(2);

  applyColumnWidths_(sheet, GMP_SCHEMA.access.accounts.widths);
}

function ensureIncidentsTabLayout_(sheet) {
  var colCount = GMP_SCHEMA.incidents.keys.length;

  applyTitleStyle_(
    sheet.getRange(GMP_SCHEMA.layout.TITLE_ROW, 1, 1, colCount),
    'Incidents'
  );

  applyNotesStyle_(
    sheet.getRange(GMP_SCHEMA.layout.NOTES_ROW, 1, 1, colCount),
    'Tech help and security incidents from /tech-help.'
  );

  sheet.setFrozenRows(2);

  applyColumnWidths_(sheet, GMP_SCHEMA.incidents.widths);
}

function ensureMinRows_(sheet, min) {
  var current = sheet.getMaxRows();
  if (current < min) {
    sheet.insertRowsAfter(current, min - current);
  }
}
