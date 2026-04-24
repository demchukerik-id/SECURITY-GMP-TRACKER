// Sheet primitive helpers for security-gmp-tracker

function getSheet_(name) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      throw 'Missing tab: ' + name;
    }
    return sheet;
  } catch (e) {
    Logger.log('getSheet_ error: ' + e);
    throw e;
  }
}

function ensureSheet_(name) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    return sheet;
  } catch (e) {
    Logger.log('ensureSheet_ error: ' + e);
    throw e;
  }
}

function getAllRows_(sheet, startRow, colCount) {
  try {
    var lastRow = sheet.getLastRow();
    if (lastRow < startRow) {
      return [];
    }
    var numRows = lastRow - startRow + 1;
    if (numRows <= 0) {
      return [];
    }
    return sheet.getRange(startRow, 1, numRows, colCount).getValues();
  } catch (e) {
    Logger.log('getAllRows_ error: ' + e);
    throw e;
  }
}

function writeRows_(sheet, startRow, rows) {
  try {
    if (!rows || rows.length === 0) {
      return;
    }
    var colCount = rows[0].length;
    sheet.getRange(startRow, 1, rows.length, colCount).setValues(rows);
  } catch (e) {
    Logger.log('writeRows_ error: ' + e);
    throw e;
  }
}

function appendRow_(sheet, values) {
  try {
    sheet.appendRow(values);
    return sheet.getLastRow();
  } catch (e) {
    Logger.log('appendRow_ error: ' + e);
    throw e;
  }
}

function clearRows_(sheet, startRow, rowCount, colCount) {
  try {
    if (rowCount <= 0) {
      return;
    }
    sheet.getRange(startRow, 1, rowCount, colCount).clearContent();
  } catch (e) {
    Logger.log('clearRows_ error: ' + e);
    throw e;
  }
}

function rowToObj_(rowValues, keys) {
  var obj = {};
  for (var i = 0; i < keys.length; i++) {
    obj[keys[i]] = (i < rowValues.length) ? rowValues[i] : '';
  }
  return obj;
}

function objToRow_(obj, keys) {
  var row = [];
  for (var i = 0; i < keys.length; i++) {
    var v = obj[keys[i]];
    row.push((v === undefined || v === null) ? '' : v);
  }
  return row;
}

function isBlankRow_(row) {
  for (var i = 0; i < row.length; i++) {
    if (normText_(row[i]) !== '') {
      return false;
    }
  }
  return true;
}

function isGroupLabelRow_(row) {
  if (normText_(row[0]) === '') {
    return false;
  }
  for (var i = 1; i < row.length; i++) {
    if (normText_(row[i]) !== '') {
      return false;
    }
  }
  return true;
}

function normText_(v) {
  if (v === null || v === undefined) {
    return '';
  }
  return String(v).trim();
}

function normalizeDateValue_(v) {
  if (!v) {
    return null;
  }
  if (v instanceof Date) {
    if (isNaN(v.getTime())) {
      return null;
    }
    return v;
  }
  var s = String(v).trim();
  if (s === '') {
    return null;
  }
  var d = new Date(s);
  if (isNaN(d.getTime())) {
    return null;
  }
  return d;
}

function compareDateAsc_(a, b) {
  var da = normalizeDateValue_(a);
  var db = normalizeDateValue_(b);
  if (da === null && db === null) {
    return 0;
  }
  if (da === null) {
    return 1;
  }
  if (db === null) {
    return -1;
  }
  return da.getTime() - db.getTime();
}

function compareDateDesc_(a, b) {
  return compareDateAsc_(b, a);
}

function buildBlankRow_(length) {
  var row = [];
  for (var i = 0; i < length; i++) {
    row.push('');
  }
  return row;
}

function findRecordsByPrefix_(sheet, startRow, prefix, keys) {
  try {
    var lastRow = sheet.getLastRow();
    if (lastRow < startRow) {
      return [];
    }
    var colCount = keys.length;
    var numRows = lastRow - startRow + 1;
    var rows = sheet.getRange(startRow, 1, numRows, colCount).getValues();
    var results = [];
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var cellVal = normText_(row[0]);
      if (cellVal.indexOf(prefix) === 0) {
        results.push({
          rowNumber: startRow + i,
          data: rowToObj_(row, keys)
        });
      }
    }
    return results;
  } catch (e) {
    Logger.log('findRecordsByPrefix_ error: ' + e);
    throw e;
  }
}

function findRecordByField_(sheet, startRow, prefix, keys, fieldKey, value) {
  try {
    var records = findRecordsByPrefix_(sheet, startRow, prefix, keys);
    var searchVal = normText_(value).toLowerCase();
    for (var i = 0; i < records.length; i++) {
      var rec = records[i];
      if (normText_(rec.data[fieldKey]).toLowerCase() === searchVal) {
        return rec;
      }
    }
    return null;
  } catch (e) {
    Logger.log('findRecordByField_ error: ' + e);
    throw e;
  }
}
