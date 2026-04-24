// Render functions: read records by ID prefix, sort/group in memory,
// then write sections sequentially from CONTENT_START_ROW.

var RENDER_ARCHIVE_CAP_   = 50;
var RENDER_DONE_CAP_      = 30;
var RENDER_RESOLVED_DAYS_ = 60;

// ── Public entry points ──────────────────────────────────────────────────────

function renderAccessControl() {
  var sheet = getSheet_(GMP_SCHEMA.tabs.ACCESS);
  var startRow = GMP_SCHEMA.layout.CONTENT_START_ROW;

  // Scan by prefix
  var reqRecords = findRecordsByPrefix_(sheet, startRow, 'REQ-', GMP_SCHEMA.access.requests.keys);
  var accRecords = findRecordsByPrefix_(sheet, startRow, 'ACC-', GMP_SCHEMA.access.accounts.keys);

  // Split requests into pending vs archived
  var pending  = [];
  var archived = [];
  for (var i = 0; i < reqRecords.length; i++) {
    var obj = reqRecords[i].data;
    var approval = normText_(obj.APPROVAL).toLowerCase();
    if (approval === 'approved' || approval === 'denied') {
      archived.push(obj);
    } else {
      pending.push(obj);
    }
  }

  // Sort pending: ascending submitted date
  pending.sort(function(a, b) {
    return compareDateAsc_(a.SUBMITTED_AT, b.SUBMITTED_AT);
  });

  // Sort archived: descending submitted date, cap 50
  archived.sort(function(a, b) {
    return compareDateDesc_(a.SUBMITTED_AT, b.SUBMITTED_AT);
  });
  if (archived.length > RENDER_ARCHIVE_CAP_) {
    archived = archived.slice(0, RENDER_ARCHIVE_CAP_);
  }

  // Active accounts: sort by system then person
  var accounts = [];
  for (var j = 0; j < accRecords.length; j++) {
    accounts.push(accRecords[j].data);
  }
  accounts.sort(function(a, b) {
    var sa = normText_(a.SYSTEM);
    var sb = normText_(b.SYSTEM);
    if (sa < sb) { return -1; }
    if (sa > sb) { return 1; }
    var pa = normText_(a.PERSON);
    var pb = normText_(b.PERSON);
    if (pa < pb) { return -1; }
    if (pa > pb) { return 1; }
    return 0;
  });

  clearRenderArea_(sheet, startRow);

  var row = startRow;
  row = writeSection_(sheet, row,
    GMP_SCHEMA.sections.ACCESS_REQUESTS, 'sectionReq',
    GMP_SCHEMA.access.requests, pending);

  row = writeGroupedSection_(sheet, row,
    GMP_SCHEMA.sections.ACCESS_ACCOUNTS, 'sectionAcc',
    GMP_SCHEMA.access.accounts, accounts);

  row = writeSection_(sheet, row,
    GMP_SCHEMA.sections.ACCESS_ARCHIVE, 'sectionArc',
    GMP_SCHEMA.access.requests, archived);
}

function renderIncidents() {
  var sheet = getSheet_(GMP_SCHEMA.tabs.INCIDENTS);
  var startRow = GMP_SCHEMA.layout.CONTENT_START_ROW;

  var incRecords = findRecordsByPrefix_(sheet, startRow, 'INC-', GMP_SCHEMA.incidents.keys);

  var today = new Date();
  var resolvedCutoff = new Date(today.getTime() - RENDER_RESOLVED_DAYS_ * 24 * 60 * 60 * 1000);

  var openList     = [];
  var resolvedList = [];

  for (var i = 0; i < incRecords.length; i++) {
    var obj = incRecords[i].data;
    var status = normText_(obj.STATUS).toLowerCase();
    if (status === 'open' || status === 'in progress') {
      openList.push(obj);
    } else if (status === 'resolved') {
      var resolvedAt = normalizeDateValue_(obj.RESOLVED_AT);
      if (resolvedAt !== null && resolvedAt.getTime() >= resolvedCutoff.getTime()) {
        resolvedList.push(obj);
      }
    }
  }

  // Sort open: severity asc, then date asc
  openList.sort(function(a, b) {
    var sr = severityRank_(normText_(a.SEVERITY)) - severityRank_(normText_(b.SEVERITY));
    if (sr !== 0) { return sr; }
    return compareDateAsc_(a.REPORTED_AT, b.REPORTED_AT);
  });

  // Sort resolved: descending resolved date
  resolvedList.sort(function(a, b) {
    return compareDateDesc_(a.RESOLVED_AT, b.RESOLVED_AT);
  });

  clearRenderArea_(sheet, startRow);

  var row = startRow;
  row = writeSection_(sheet, row,
    GMP_SCHEMA.sections.INCIDENT_OPEN, 'sectionIncOpen',
    GMP_SCHEMA.incidents, openList);

  row = writeSection_(sheet, row,
    GMP_SCHEMA.sections.INCIDENT_RESOLVED, 'sectionIncRes',
    GMP_SCHEMA.incidents, resolvedList);
}

// ── Private helpers ──────────────────────────────────────────────────────────

// Clear everything from startRow downward on the sheet.
// Breaks merges via getMergedRanges() first — never calls range.breakApart()
// directly, which would fail if a pre-existing merge extends outside the range.
function clearRenderArea_(sheet, startRow) {
  var lastRow = sheet.getMaxRows();
  if (lastRow < startRow) {
    return;
  }
  var rowCount = lastRow - startRow + 1;
  var colCount = sheet.getMaxColumns();
  var clearRange = sheet.getRange(startRow, 1, rowCount, colCount);

  // Break merges safely before clearing
  try {
    var merged = clearRange.getMergedRanges();
    for (var i = 0; i < merged.length; i++) {
      try {
        merged[i].breakApart();
      } catch (inner) {
        // ignore individual failures
      }
    }
  } catch (e) {
    // ignore
  }

  clearRange.clearContent();
  clearRange.clearFormat();
  clearRange.clearDataValidations();
}

// Write a flat (ungrouped) section.
// Returns the next available row number.
function writeSection_(sheet, startRow, sectionLabel, colorKey, schemaSection, dataObjs) {
  var keys     = schemaSection.keys;
  var headers  = schemaSection.headers;
  var colCount = keys.length;
  var row      = startRow;

  // Section label row
  applySectionStyle_(
    sheet.getRange(row, 1, 1, colCount),
    sectionLabel, colorKey
  );
  row++;

  // Header row
  applyHeaderStyle_(
    sheet.getRange(row, 1, 1, colCount),
    headers
  );
  row++;

  if (!dataObjs || dataObjs.length === 0) {
    // Empty state
    var emptyRange = sheet.getRange(row, 1, 1, colCount);
    safeBreakMergesInRange_(emptyRange);
    emptyRange.merge();
    emptyRange.setValue('— no records —');
    emptyRange.setBackground('#f8fafc');
    emptyRange.setFontColor('#94a3b8');
    emptyRange.setFontStyle('italic');
    emptyRange.setFontSize(10);
    row++;
    return row;
  }

  // Data rows
  var dataRows = [];
  for (var i = 0; i < dataObjs.length; i++) {
    dataRows.push(objToRow_(dataObjs[i], keys));
  }
  writeRows_(sheet, row, dataRows);
  applyDataStyle_(sheet.getRange(row, 1, dataObjs.length, colCount));
  applyDropdowns_(sheet, row, dataObjs.length, schemaSection);
  row += dataObjs.length;

  return row;
}

// Write a grouped section (grouped by SYSTEM field, with counts).
// Groups follow GMP_SCHEMA.systemOrder; unknowns inserted before 'Other'.
// Returns the next available row number.
function writeGroupedSection_(sheet, startRow, sectionLabel, colorKey, schemaSection, dataObjs) {
  var keys     = schemaSection.keys;
  var headers  = schemaSection.headers;
  var colCount = keys.length;
  var row      = startRow;

  // Section label row
  applySectionStyle_(
    sheet.getRange(row, 1, 1, colCount),
    sectionLabel, colorKey
  );
  row++;

  // Header row
  applyHeaderStyle_(
    sheet.getRange(row, 1, 1, colCount),
    headers
  );
  row++;

  if (!dataObjs || dataObjs.length === 0) {
    var emptyRange = sheet.getRange(row, 1, 1, colCount);
    safeBreakMergesInRange_(emptyRange);
    emptyRange.merge();
    emptyRange.setValue('— No records —');
    emptyRange.setBackground('#f8fafc');
    emptyRange.setFontColor('#94a3b8');
    emptyRange.setFontStyle('italic');
    emptyRange.setFontSize(10);
    row++;
    return row;
  }

  var groups = groupBySystem_(dataObjs, keys);

  for (var g = 0; g < groups.length; g++) {
    var group = groups[g];

    // Group label row: "Shopify (3)"
    var groupLabel = group.label + ' (' + group.count + ')';
    applyGroupLabelStyle_(
      sheet.getRange(row, 1, 1, colCount),
      groupLabel
    );
    row++;

    // Data rows for this group
    var dataRows = [];
    for (var i = 0; i < group.rows.length; i++) {
      dataRows.push(objToRow_(group.rows[i], keys));
    }
    writeRows_(sheet, row, dataRows);
    applyDataStyle_(sheet.getRange(row, 1, group.rows.length, colCount));
    applyDropdowns_(sheet, row, group.rows.length, schemaSection);
    row += group.rows.length;
  }

  return row;
}

// Group an array of data objects by their SYSTEM field.
// Groups are ordered according to GMP_SCHEMA.systemOrder.
// Unknown system names are inserted just before 'Other' in the order.
// Empty groups are excluded.
function groupBySystem_(objs, schemaKeys) {
  // Find SYSTEM key index to verify it exists in schema
  var hasSysKey = false;
  for (var k = 0; k < schemaKeys.length; k++) {
    if (schemaKeys[k] === 'SYSTEM') {
      hasSysKey = true;
      break;
    }
  }

  // Build a map of system -> [objs]
  var map = {};
  for (var i = 0; i < objs.length; i++) {
    var sys = hasSysKey ? normText_(objs[i].SYSTEM) : '';
    if (sys === '') { sys = 'Other'; }
    if (!map[sys]) { map[sys] = []; }
    map[sys].push(objs[i]);
  }

  // Build ordered list: start with systemOrder, collect unknowns
  var order     = GMP_SCHEMA.systemOrder;
  var otherIdx  = -1;
  for (var o = 0; o < order.length; o++) {
    if (order[o] === 'Other') { otherIdx = o; break; }
  }

  // Collect keys not in systemOrder
  var unknowns = [];
  for (var sys2 in map) {
    if (!map.hasOwnProperty(sys2)) { continue; }
    var found = false;
    for (var oi = 0; oi < order.length; oi++) {
      if (order[oi] === sys2) { found = true; break; }
    }
    if (!found) { unknowns.push(sys2); }
  }
  unknowns.sort();

  // Build final ordered list
  var finalOrder = [];
  for (var fi = 0; fi < order.length; fi++) {
    if (order[fi] === 'Other' && unknowns.length > 0) {
      for (var u = 0; u < unknowns.length; u++) {
        finalOrder.push(unknowns[u]);
      }
    }
    finalOrder.push(order[fi]);
  }

  // Build result, skipping empty groups
  var result = [];
  for (var ri = 0; ri < finalOrder.length; ri++) {
    var label = finalOrder[ri];
    if (!map[label] || map[label].length === 0) { continue; }
    result.push({
      label: label,
      count: map[label].length,
      rows:  map[label]
    });
  }
  return result;
}

// Severity sort rank: High=1, Medium=2, Low=3, else=99
function severityRank_(s) {
  var lower = normText_(s).toLowerCase();
  if (lower === 'high')   { return 1; }
  if (lower === 'medium') { return 2; }
  if (lower === 'low')    { return 3; }
  return 99;
}
