/**
 * integrations/katana.js
 * Katana MRP user sync for Security GMP Tracker
 * Google Apps Script V8 — ES5 syntax only (var, function declarations)
 */

/**
 * Fetches all users from the Katana MRP API.
 * @param {string} key - Bearer token / API key.
 * @return {Array} Array of user objects, or [] on any failure.
 */
function katanaFetchUsers_(key) {
  try {
    var response = UrlFetchApp.fetch('https://api.katanamrp.com/v1/users', {
      method: 'get',
      headers: {
        'Authorization': 'Bearer ' + key,
        'Accept': 'application/json'
      },
      muteHttpExceptions: true
    });

    var code = response.getResponseCode();
    if (code !== 200) {
      Logger.log('katanaFetchUsers_: non-200 response ' + code);
      return [];
    }

    var raw = JSON.parse(response.getContentText());

    // Handle both {data:[...]} and bare [...] response shapes
    if (raw && Array.isArray(raw.data)) {
      return raw.data;
    }
    if (Array.isArray(raw)) {
      return raw;
    }

    Logger.log('katanaFetchUsers_: unexpected response shape');
    return [];
  } catch (e) {
    Logger.log('katanaFetchUsers_ exception: ' + e.message);
    return [];
  }
}

/**
 * Case-insensitive email match of an account row against a list of Katana users.
 * @param {Object} account - Account record with COMPANY_EMAIL and PLATFORM_LOGIN fields.
 * @param {Array}  users   - Array of Katana user objects (each has .email).
 * @return {Object|null} Matched user object, or null.
 */
function matchAccountToKatanaUser_(account, users) {
  if (!account || !users || !users.length) {
    return null;
  }

  var companyEmail  = normText_(account[GMP_SCHEMA.access.accounts.keys.COMPANY_EMAIL]  || '');
  var platformLogin = normText_(account[GMP_SCHEMA.access.accounts.keys.PLATFORM_LOGIN] || '');

  for (var i = 0; i < users.length; i++) {
    var userEmail = normText_(users[i].email || '');
    if (!userEmail) {
      continue;
    }
    if (userEmail === companyEmail || userEmail === platformLogin) {
      return users[i];
    }
  }

  return null;
}

/**
 * PUBLIC — menu action.
 * Reads Katana users from the API, matches them against active Access Control rows,
 * then refreshes the Access Control sheet tab.
 */
function refreshKatanaAccounts() {
  try {
    var ui = SpreadsheetApp.getUi();

    // Read API key from Script Properties
    var key = PropertiesService.getScriptProperties()
                .getProperty(GMP_CONFIG.KATANA_API_KEY_PROPERTY);
    if (!key) {
      ui.alert(
        'Katana API Key Missing',
        'Script Property "' + GMP_CONFIG.KATANA_API_KEY_PROPERTY + '" is not set. ' +
        'Add it via Project Settings > Script Properties.',
        ui.ButtonSet.OK
      );
      return;
    }

    // Fetch users — wrapped so a 403 / network error doesn't crash the menu
    var users = katanaFetchUsers_(key);

    // Read active Access Control rows
    var sheet = getSheet_(GMP_SCHEMA.tabs.ACCESS);
    var rows  = findRecordsByPrefix_(
      sheet,
      GMP_SCHEMA.layout.CONTENT_START_ROW,
      'ACC-',
      GMP_SCHEMA.access.accounts.keys
    );

    var matched   = 0;
    var unmatched = 0;
    var katanaRows = 0;

    for (var i = 0; i < rows.length; i++) {
      var account = rows[i];
      var system  = normText_(account[GMP_SCHEMA.access.accounts.keys.SYSTEM] || '');
      if (system !== 'katana') {
        continue;
      }

      katanaRows++;
      var user = matchAccountToKatanaUser_(account, users);
      if (user) {
        matched++;
        Logger.log('Katana match: ACC row matched user ' + (user.email || '(no email)'));
      } else {
        unmatched++;
        Logger.log('Katana unmatched: ' +
          (account[GMP_SCHEMA.access.accounts.keys.COMPANY_EMAIL] || '(no email)'));
      }
    }

    // Refresh the sheet tab regardless of match results
    renderAccessControl();

    ui.alert(
      'Katana Sync Complete',
      'Katana rows found: ' + katanaRows + '\n' +
      'Matched: '   + matched   + '\n' +
      'Unmatched: ' + unmatched + '\n' +
      'Total Katana users fetched: ' + users.length,
      ui.ButtonSet.OK
    );
  } catch (e) {
    Logger.log('refreshKatanaAccounts error: ' + e.message);
    try {
      SpreadsheetApp.getUi().alert(
        'Katana Sync Error',
        'An unexpected error occurred: ' + e.message,
        SpreadsheetApp.getUi().ButtonSet.OK
      );
    } catch (ignore) {
      // silently swallow if UI unavailable
    }
  }
}
