// domain/incidents.js — Incident management for security-gmp-tracker

function createIncident_(params) {
  var reporter = params.reporter;
  var severity = params.severity;
  var system = params.system;
  var summary = params.summary;
  var slackUser = params.slackUser;

  if (!normText_(reporter)) {
    throw new Error('createIncident_: reporter is required');
  }
  if (!normText_(severity)) {
    throw new Error('createIncident_: severity is required');
  }
  if (!normText_(summary)) {
    throw new Error('createIncident_: summary is required');
  }

  var normalizedSystem = normalizeSystem_(system);

  var incidentId = nextId_('INC');
  var now = new Date();

  var obj = {};
  obj['INCIDENT_ID'] = incidentId;
  obj['REPORTED_AT'] = now;
  obj['REPORTER'] = normText_(reporter);
  obj['SEVERITY'] = normText_(severity);
  obj['SYSTEM'] = normalizedSystem;
  obj['SUMMARY'] = normText_(summary);
  obj['ASSIGNED_TO'] = '';
  obj['STATUS'] = 'Open';
  obj['RESOLUTION'] = '';
  obj['RESOLVED_AT'] = '';

  var keys = GMP_SCHEMA.incidents.keys;
  var row = objToRow_(obj, keys);
  var sheet = getSheet_(GMP_SCHEMA.tabs.INCIDENTS);
  var rowNumber = appendRow_(sheet, row);

  try {
    renderIncidents();
  } catch (e) {
    Logger.log('createIncident_: renderIncidents failed: ' + e);
  }

  return { incidentId: incidentId, rowNumber: rowNumber };
}

function resolveIncident_(incidentId, resolution, resolvedBy) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw new Error('resolveIncident_: could not acquire lock for ' + incidentId);
  }
  try {
    var sheet = getSheet_(GMP_SCHEMA.tabs.INCIDENTS);
    var startRow = GMP_SCHEMA.layout.CONTENT_START_ROW;
    var keys = GMP_SCHEMA.incidents.keys;

    var rec = findRecordByField_(sheet, startRow, 'INC-', keys, 'INCIDENT_ID', incidentId);
    if (!rec) {
      throw new Error('resolveIncident_: incident not found: ' + incidentId);
    }

    if (normText_(rec.data['STATUS']) === 'Resolved') {
      return;
    }

    var now = new Date();
    rec.data['STATUS'] = 'Resolved';
    rec.data['RESOLVED_AT'] = now;
    rec.data['RESOLUTION'] = normText_(resolution) || '';

    if (!normText_(rec.data['ASSIGNED_TO'])) {
      rec.data['ASSIGNED_TO'] = normText_(resolvedBy) || '';
    }

    var row = objToRow_(rec.data, keys);
    writeRows_(sheet, rec.rowNumber, [row]);

    try {
      renderIncidents();
    } catch (e) {
      Logger.log('resolveIncident_: renderIncidents failed: ' + e);
    }
  } finally {
    lock.releaseLock();
  }
}

function listOpenIncidents_() {
  var sheet = getSheet_(GMP_SCHEMA.tabs.INCIDENTS);
  var startRow = GMP_SCHEMA.layout.CONTENT_START_ROW;
  var keys = GMP_SCHEMA.incidents.keys;
  var all = findRecordsByPrefix_(sheet, startRow, 'INC-', keys);
  var results = [];
  for (var i = 0; i < all.length; i++) {
    var status = normText_(all[i].data['STATUS']);
    if (status === 'Open' || status === 'In Progress') {
      results.push(all[i]);
    }
  }
  return results;
}
