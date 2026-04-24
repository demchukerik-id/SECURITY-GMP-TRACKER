/**
 * menu.js
 * Spreadsheet UI menu for Security GMP Tracker
 * Google Apps Script V8 — ES5 syntax only (var, function declarations)
 *
 * onOpen() is invoked automatically by Apps Script when the spreadsheet opens.
 * All menu item string names must exactly match the public function names they
 * reference, as Apps Script resolves them reflectively at click time.
 */

/**
 * Builds and attaches the "System Security" top-level menu to the spreadsheet UI.
 * Called automatically by Apps Script on spreadsheet open.
 */
function onOpen() {
  var ui = SpreadsheetApp.getUi();

  ui.createMenu('System Security')
    .addItem('Refresh Sheet',           'refreshSheet')
    .addItem('Refresh Katana Accounts', 'refreshKatanaAccounts')
    .addItem('Refresh Shopify Accounts','refreshShopifyAccounts')
    .addSeparator()
    .addSubMenu(
      ui.createMenu('Advanced')
        .addItem('Setup Sheet',      'setupSheet')
        .addItem('Setup Triggers',   'setupTriggers')
        .addItem('Remove Triggers',  'removeTriggers')
        .addItem('Test Slack',       'testSlackConnection')
    )
    .addToUi();
}

/**
 * PUBLIC — menu action.
 * Re-renders all sheet tabs. Each render function is wrapped in its own
 * try/catch so a single tab failure does not abort the others.
 * Shows a single alert only if one or more errors occurred.
 */
function refreshSheet() {
  var errors = [];

  try {
    renderAccessControl();
  } catch (e) {
    errors.push('renderAccessControl: ' + e.message);
    Logger.log('refreshSheet renderAccessControl error: ' + e.message);
  }

  try {
    renderIncidents();
  } catch (e) {
    errors.push('renderIncidents: ' + e.message);
    Logger.log('refreshSheet renderIncidents error: ' + e.message);
  }

  if (errors.length) {
    SpreadsheetApp.getUi().alert(
      'Refresh Sheet — Errors',
      errors.length + ' error(s) occurred during refresh:\n\n' + errors.join('\n'),
      SpreadsheetApp.getUi().ButtonSet.OK
    );
  }
}
