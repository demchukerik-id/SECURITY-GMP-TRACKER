// domain/access.js — Access request and account management for security-gmp-tracker

function normalizeSystem_(raw) {
  if (!raw) {
    return 'Other';
  }
  var s = normText_(raw).toLowerCase();
  var order = GMP_SCHEMA.systemOrder;
  for (var i = 0; i < order.length; i++) {
    if (order[i].toLowerCase() === s) {
      return order[i];
    }
  }
  return 'Other';
}

function cycleLabelForDate_(d) {
  if (!d || !(d instanceof Date)) {
    d = new Date();
  }
  var month = d.getMonth(); // 0-based
  var year = d.getFullYear();
  var quarter;
  if (month < 3) {
    quarter = 'Q1';
  } else if (month < 6) {
    quarter = 'Q2';
  } else if (month < 9) {
    quarter = 'Q3';
  } else {
    quarter = 'Q4';
  }
  return quarter + ' ' + year;
}

function submitAccessRequest_(params) {
  var person = params.person;
  var email = params.email;
  var system = params.system;
  var accessLevel = params.accessLevel;
  var reason = params.reason;
  var department = params.department;
  var contactPerson = params.contactPerson;
  var slackUser = params.slackUser;

  if (!normText_(person)) {
    throw new Error('submitAccessRequest_: person is required');
  }
  if (!normText_(email)) {
    throw new Error('submitAccessRequest_: email is required');
  }
  if (!normText_(system)) {
    throw new Error('submitAccessRequest_: system is required');
  }
  if (!normText_(accessLevel)) {
    throw new Error('submitAccessRequest_: accessLevel is required');
  }

  var normalizedEmail = normText_(email).toLowerCase();
  var normalizedSystem = normalizeSystem_(system);

  var requestId = nextId_('REQ');
  var now = new Date();

  var obj = {};
  obj['REQUEST_ID'] = requestId;
  obj['SUBMITTED_AT'] = now;
  obj['PERSON'] = normText_(person);
  obj['COMPANY_EMAIL'] = normalizedEmail;
  obj['DEPARTMENT'] = normText_(department) || '';
  obj['CONTACT_PERSON'] = normText_(contactPerson) || '';
  obj['SYSTEM'] = normalizedSystem;
  obj['ACCESS_LEVEL'] = normText_(accessLevel);
  obj['REASON'] = normText_(reason) || '';
  obj['APPROVAL'] = 'Pending';
  obj['APPROVED_BY'] = '';

  var keys = GMP_SCHEMA.access.requests.keys;
  var row = objToRow_(obj, keys);
  var sheet = getSheet_(GMP_SCHEMA.tabs.ACCESS);
  var rowNumber = appendRow_(sheet, row);

  try {
    renderAccessControl();
  } catch (e) {
    Logger.log('submitAccessRequest_: renderAccessControl failed: ' + e);
  }

  return { requestId: requestId, rowNumber: rowNumber };
}

function approveAccessRequest_(requestId, approvedBy) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error('approveAccessRequest_: could not acquire lock for ' + requestId);
  }
  try {
    var reqSheet = getSheet_(GMP_SCHEMA.tabs.ACCESS);
    var startRow = GMP_SCHEMA.layout.CONTENT_START_ROW;
    var reqKeys = GMP_SCHEMA.access.requests.keys;

    var reqRec = findRecordByField_(reqSheet, startRow, 'REQ-', reqKeys, 'REQUEST_ID', requestId);
    if (!reqRec) {
      throw new Error('approveAccessRequest_: request not found: ' + requestId);
    }

    var approval = normText_(reqRec.data['APPROVAL']);
    if (approval === 'Approved' || approval === 'Denied') {
      // Idempotent: find the linked account if already approved
      var existingAccessId = '';
      if (approval === 'Approved') {
        var emailCheck = normText_(reqRec.data['COMPANY_EMAIL']).toLowerCase();
        var systemCheck = normText_(reqRec.data['SYSTEM']).toLowerCase();
        var accAll = findRecordsByPrefix_(reqSheet, startRow, 'ACC-', GMP_SCHEMA.access.accounts.keys);
        for (var ai = 0; ai < accAll.length; ai++) {
          var aRec = accAll[ai];
          if (normText_(aRec.data['COMPANY_EMAIL']).toLowerCase() === emailCheck &&
              normText_(aRec.data['SYSTEM']).toLowerCase() === systemCheck &&
              normText_(aRec.data['STATUS']) !== 'Revoked') {
            existingAccessId = normText_(aRec.data['ACCESS_ID']);
            break;
          }
        }
      }
      return { accessId: existingAccessId };
    }

    // Mark request approved
    reqRec.data['APPROVAL'] = 'Approved';
    reqRec.data['APPROVED_BY'] = normText_(approvedBy) || '';
    var reqRow = objToRow_(reqRec.data, reqKeys);
    writeRows_(reqSheet, reqRec.rowNumber, [reqRow]);

    var now = new Date();
    var email = normText_(reqRec.data['COMPANY_EMAIL']).toLowerCase();
    var system = normText_(reqRec.data['SYSTEM']);
    var accKeys = GMP_SCHEMA.access.accounts.keys;

    // Check for existing active account
    var accRecords = findRecordsByPrefix_(reqSheet, startRow, 'ACC-', accKeys);
    var existingAccount = null;
    for (var j = 0; j < accRecords.length; j++) {
      var ar = accRecords[j];
      if (normText_(ar.data['COMPANY_EMAIL']).toLowerCase() === email &&
          normText_(ar.data['SYSTEM']).toLowerCase() === system.toLowerCase() &&
          normText_(ar.data['STATUS']) !== 'Revoked') {
        existingAccount = ar;
        break;
      }
    }

    var accessId;
    var accountObj;
    if (existingAccount) {
      accessId = normText_(existingAccount.data['ACCESS_ID']);
      accountObj = existingAccount.data;
    } else {
      accessId = nextId_('ACC');
      accountObj = {};
      accountObj['ACCESS_ID'] = accessId;
      accountObj['SYSTEM'] = system;
      accountObj['PERSON'] = normText_(reqRec.data['PERSON']);
      accountObj['COMPANY_EMAIL'] = email;
      accountObj['PLATFORM_LOGIN'] = '';
      accountObj['ACCESS_LEVEL'] = normText_(reqRec.data['ACCESS_LEVEL']);
      accountObj['STATUS'] = 'Setting Up';
      accountObj['MFA'] = 'No';
      accountObj['GRANTED_ON'] = now;
      accountObj['GRANTED_BY'] = normText_(approvedBy) || '';
      accountObj['LAST_REVIEWED'] = '';
      accountObj['LEVEL_CORRECT'] = '';
      accountObj['MFA_OK'] = '';
      accountObj['NEXT_REVIEW_DUE'] = addDays_(now, GMP_CONFIG.REVIEW_CYCLE_DAYS);
      accountObj['NOTES'] = '';
      var accRow = objToRow_(accountObj, accKeys);
      appendRow_(reqSheet, accRow);
    }

    try {
      renderAccessControl();
    } catch (e) {
      Logger.log('approveAccessRequest_: renderAccessControl failed: ' + e);
    }

    return { accessId: accessId };
  } finally {
    lock.releaseLock();
  }
}

function denyAccessRequest_(requestId, deniedBy) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error('denyAccessRequest_: could not acquire lock for ' + requestId);
  }
  try {
    var sheet = getSheet_(GMP_SCHEMA.tabs.ACCESS);
    var startRow = GMP_SCHEMA.layout.CONTENT_START_ROW;
    var keys = GMP_SCHEMA.access.requests.keys;

    var rec = findRecordByField_(sheet, startRow, 'REQ-', keys, 'REQUEST_ID', requestId);
    if (!rec) {
      throw new Error('denyAccessRequest_: request not found: ' + requestId);
    }

    var approval = normText_(rec.data['APPROVAL']);
    if (approval === 'Approved' || approval === 'Denied') {
      return;
    }

    rec.data['APPROVAL'] = 'Denied';
    rec.data['APPROVED_BY'] = normText_(deniedBy) || '';
    var row = objToRow_(rec.data, keys);
    writeRows_(sheet, rec.rowNumber, [row]);

    try {
      renderAccessControl();
    } catch (e) {
      Logger.log('denyAccessRequest_: renderAccessControl failed: ' + e);
    }
  } finally {
    lock.releaseLock();
  }
}

function getRequestById_(requestId) {
  var sheet = getSheet_(GMP_SCHEMA.tabs.ACCESS);
  var startRow = GMP_SCHEMA.layout.CONTENT_START_ROW;
  var keys = GMP_SCHEMA.access.requests.keys;
  return findRecordByField_(sheet, startRow, 'REQ-', keys, 'REQUEST_ID', requestId);
}

function getActiveAccountById_(accessId) {
  var sheet = getSheet_(GMP_SCHEMA.tabs.ACCESS);
  var startRow = GMP_SCHEMA.layout.CONTENT_START_ROW;
  var keys = GMP_SCHEMA.access.accounts.keys;
  var rec = findRecordByField_(sheet, startRow, 'ACC-', keys, 'ACCESS_ID', accessId);
  if (!rec) {
    return null;
  }
  if (normText_(rec.data['STATUS']) === 'Revoked') {
    return null;
  }
  return rec;
}

function listActiveAccounts_() {
  var sheet = getSheet_(GMP_SCHEMA.tabs.ACCESS);
  var startRow = GMP_SCHEMA.layout.CONTENT_START_ROW;
  var keys = GMP_SCHEMA.access.accounts.keys;
  var all = findRecordsByPrefix_(sheet, startRow, 'ACC-', keys);
  var results = [];
  for (var i = 0; i < all.length; i++) {
    if (normText_(all[i].data['STATUS']) !== 'Revoked') {
      results.push(all[i]);
    }
  }
  return results;
}

function listPendingRequests_() {
  var sheet = getSheet_(GMP_SCHEMA.tabs.ACCESS);
  var startRow = GMP_SCHEMA.layout.CONTENT_START_ROW;
  var keys = GMP_SCHEMA.access.requests.keys;
  var all = findRecordsByPrefix_(sheet, startRow, 'REQ-', keys);
  var results = [];
  for (var i = 0; i < all.length; i++) {
    var approval = normText_(all[i].data['APPROVAL']);
    if (approval === 'Pending' || approval === '') {
      results.push(all[i]);
    }
  }
  return results;
}
