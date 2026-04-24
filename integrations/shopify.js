/**
 * integrations/shopify.js
 * Shopify staff sync for Security GMP Tracker
 * Google Apps Script V8 — ES5 syntax only (var, function declarations)
 *
 * Note: The Shopify Staff API (/admin/api/{version}/users.json) is only available
 * on Shopify Plus plans. On non-Plus stores a 403 is returned. This module
 * falls back to /shop.json to verify that the credentials are at least valid,
 * and reports the limitation to the user rather than raising an unhandled error.
 */

/**
 * Fetches staff members from a Shopify store.
 * Requires Shopify Plus — returns [] on non-Plus (403) or any other failure.
 * @param {string} token - X-Shopify-Access-Token value.
 * @param {string} store - Store sub-domain (e.g. "my-store" for my-store.myshopify.com).
 * @return {Array} Array of staff user objects, or [].
 */
function shopifyFetchStaff_(token, store) {
  try {
    var url = 'https://' + store + '.myshopify.com/admin/api/2024-07/users.json';
    var response = UrlFetchApp.fetch(url, {
      method: 'get',
      headers: {
        'X-Shopify-Access-Token': token,
        'Content-Type': 'application/json'
      },
      muteHttpExceptions: true
    });

    var code = response.getResponseCode();
    if (code !== 200) {
      Logger.log('shopifyFetchStaff_: non-200 response ' + code + ' for store ' + store);
      return [];
    }

    var raw = JSON.parse(response.getContentText());

    // Shopify wraps the array: { "users": [...] }
    if (raw && Array.isArray(raw.users)) {
      return raw.users;
    }
    if (Array.isArray(raw)) {
      return raw;
    }

    Logger.log('shopifyFetchStaff_: unexpected response shape');
    return [];
  } catch (e) {
    Logger.log('shopifyFetchStaff_ exception: ' + e.message);
    return [];
  }
}

/**
 * Verifies Shopify credentials by fetching /shop.json (works on all plans).
 * Returns true when credentials are valid, false otherwise.
 * @param {string} token
 * @param {string} store
 * @return {boolean}
 */
function shopifyVerifyCredentials_(token, store) {
  try {
    var url = 'https://' + store + '.myshopify.com/admin/api/2024-07/shop.json';
    var response = UrlFetchApp.fetch(url, {
      method: 'get',
      headers: {
        'X-Shopify-Access-Token': token,
        'Content-Type': 'application/json'
      },
      muteHttpExceptions: true
    });
    return response.getResponseCode() === 200;
  } catch (e) {
    Logger.log('shopifyVerifyCredentials_ exception: ' + e.message);
    return false;
  }
}

/**
 * Case-insensitive email match of an account row against a list of Shopify staff users.
 * @param {Object} account - Account record with COMPANY_EMAIL and PLATFORM_LOGIN fields.
 * @param {Array}  users   - Array of Shopify user objects (each has .email).
 * @return {Object|null} Matched user object, or null.
 */
function matchAccountToShopifyUser_(account, users) {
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
 * Reads Shopify staff from the API, matches against active Access Control rows,
 * then refreshes the Access Control sheet tab.
 */
function refreshShopifyAccounts() {
  try {
    var ui = SpreadsheetApp.getUi();

    // Read credentials from Script Properties
    var token = PropertiesService.getScriptProperties()
                  .getProperty(GMP_CONFIG.SHOPIFY_TOKEN_PROPERTY);
    var store = PropertiesService.getScriptProperties()
                  .getProperty(GMP_CONFIG.SHOPIFY_STORE_PROPERTY);

    if (!token || !store) {
      ui.alert(
        'Shopify Credentials Missing',
        'Script Properties "' + GMP_CONFIG.SHOPIFY_TOKEN_PROPERTY + '" and/or ' +
        '"' + GMP_CONFIG.SHOPIFY_STORE_PROPERTY + '" are not set. ' +
        'Add them via Project Settings > Script Properties.',
        ui.ButtonSet.OK
      );
      return;
    }

    // Attempt to fetch staff (Shopify Plus only)
    var users   = shopifyFetchStaff_(token, store);
    var plusNote = '';

    if (!users.length) {
      // Fall back: verify credentials work at all
      var credentialsValid = shopifyVerifyCredentials_(token, store);
      if (credentialsValid) {
        plusNote = '\n\nNote: Staff API returned no data — this endpoint requires ' +
                   'Shopify Plus. Your credentials are valid (shop.json confirmed), ' +
                   'but user matching is unavailable on this plan.';
      } else {
        plusNote = '\n\nWarning: Could not verify Shopify credentials. ' +
                   'Check that your token and store name are correct.';
      }
    }

    // Read active Access Control rows
    var sheet = getSheet_(GMP_SCHEMA.tabs.ACCESS);
    var rows  = findRecordsByPrefix_(
      sheet,
      GMP_SCHEMA.layout.CONTENT_START_ROW,
      'ACC-',
      GMP_SCHEMA.access.accounts.keys
    );

    var matched    = 0;
    var unmatched  = 0;
    var shopifyRows = 0;

    for (var i = 0; i < rows.length; i++) {
      var account = rows[i];
      var system  = normText_(account[GMP_SCHEMA.access.accounts.keys.SYSTEM] || '');
      if (system !== 'shopify') {
        continue;
      }

      shopifyRows++;
      var user = matchAccountToShopifyUser_(account, users);
      if (user) {
        matched++;
        Logger.log('Shopify match: ACC row matched user ' + (user.email || '(no email)'));
      } else {
        unmatched++;
        Logger.log('Shopify unmatched: ' +
          (account[GMP_SCHEMA.access.accounts.keys.COMPANY_EMAIL] || '(no email)'));
      }
    }

    // Refresh the sheet tab regardless of match results
    renderAccessControl();

    ui.alert(
      'Shopify Sync Complete',
      'Shopify rows found: ' + shopifyRows + '\n' +
      'Matched: '   + matched   + '\n' +
      'Unmatched: ' + unmatched + '\n' +
      'Total Shopify staff fetched: ' + users.length +
      plusNote,
      ui.ButtonSet.OK
    );
  } catch (e) {
    Logger.log('refreshShopifyAccounts error: ' + e.message);
    try {
      SpreadsheetApp.getUi().alert(
        'Shopify Sync Error',
        'An unexpected error occurred: ' + e.message,
        SpreadsheetApp.getUi().ButtonSet.OK
      );
    } catch (ignore) {
      // silently swallow if UI unavailable
    }
  }
}
