// slack/notify.js — Slack messaging helpers for security-gmp-tracker
// V8 Apps Script: var only, no const/let/arrows/template-literals

var NOTIFICATIONS_MUTED_PROPERTY = 'NOTIFICATIONS_MUTED';

// ---------------------------------------------------------------------------
// Low-level HTTP helpers
// ---------------------------------------------------------------------------

function postSlackMessage_(channel, text, attachments) {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty(GMP_CONFIG.BOT_TOKEN_PROPERTY);
  if (!token) {
    Logger.log('postSlackMessage_: bot token not configured');
    return null;
  }
  var body = {
    channel: channel,
    text: text,
    attachments: attachments || []
  };
  var options = {
    method: 'post',
    contentType: 'application/json; charset=utf-8',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  };
  try {
    var resp = UrlFetchApp.fetch('https://slack.com/api/chat.postMessage', options);
    var parsed = JSON.parse(resp.getContentText());
    if (!parsed.ok) {
      Logger.log('postSlackMessage_ error: ' + parsed.error + ' | channel=' + channel);
    }
    return parsed;
  } catch (err) {
    Logger.log('postSlackMessage_ exception: ' + err);
    return null;
  }
}

function openSlackModal_(triggerId, view) {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty(GMP_CONFIG.BOT_TOKEN_PROPERTY);
  if (!token) {
    Logger.log('openSlackModal_: bot token not configured');
    return null;
  }
  var body = {
    trigger_id: triggerId,
    view: view
  };
  var options = {
    method: 'post',
    contentType: 'application/json; charset=utf-8',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  };
  try {
    var resp = UrlFetchApp.fetch('https://slack.com/api/views.open', options);
    var parsed = JSON.parse(resp.getContentText());
    if (!parsed.ok) {
      Logger.log('openSlackModal_ error: ' + parsed.error);
    }
    return parsed;
  } catch (err) {
    Logger.log('openSlackModal_ exception: ' + err);
    return null;
  }
}

// views.update — replace an existing modal's blocks in place.
// Used by the login-request modal's +Add / -Remove system buttons.
function updateSlackModal_(viewId, viewHash, view) {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty(GMP_CONFIG.BOT_TOKEN_PROPERTY);
  if (!token) {
    Logger.log('updateSlackModal_: bot token not configured');
    return null;
  }
  var body = {
    view_id: viewId,
    view: view
  };
  if (viewHash) body.hash = viewHash;
  var options = {
    method: 'post',
    contentType: 'application/json; charset=utf-8',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  };
  try {
    var resp = UrlFetchApp.fetch('https://slack.com/api/views.update', options);
    var parsed = JSON.parse(resp.getContentText());
    if (!parsed.ok) {
      Logger.log('updateSlackModal_ error: ' + parsed.error);
    }
    return parsed;
  } catch (err) {
    Logger.log('updateSlackModal_ exception: ' + err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Channel helpers
// ---------------------------------------------------------------------------

function getSupportChannel_() {
  var props = PropertiesService.getScriptProperties();
  return props.getProperty(GMP_CONFIG.SUPPORT_CHANNEL_PROPERTY) || GMP_CONFIG.SUPPORT_CHANNEL;
}

function notificationsMuted_() {
  var props = PropertiesService.getScriptProperties();
  var val = props.getProperty(NOTIFICATIONS_MUTED_PROPERTY);
  return val === 'true';
}

// ---------------------------------------------------------------------------
// Attachment builders
// ---------------------------------------------------------------------------

function buildAccessRequestAttachments_(request) {
  return [
    {
      color: '#f59e0b',
      title: 'Access Request: ' + request.REQUEST_ID,
      callback_id: 'access_request_decision',
      fields: [
        { title: 'Person',       value: request.PERSON || '',        short: true },
        { title: 'Email',        value: request.COMPANY_EMAIL || '', short: true },
        { title: 'System',       value: request.SYSTEM || '',        short: true },
        { title: 'Access Level', value: request.ACCESS_LEVEL || '',  short: true },
        { title: 'Reason',       value: request.REASON || '',        short: false }
      ],
      actions: [
        {
          name:  'approve_request',
          text:  'Approve',
          type:  'button',
          style: 'primary',
          value: request.REQUEST_ID
        },
        {
          name:  'deny_request',
          text:  'Deny',
          type:  'button',
          style: 'danger',
          value: request.REQUEST_ID
        }
      ]
    }
  ];
}

function buildIncidentAttachments_(incident) {
  var colorMap = { High: '#dc2626', Medium: '#f59e0b', Low: '#6b7280' };
  var color = colorMap[incident.SEVERITY] || '#6b7280';
  return [
    {
      color: color,
      title: 'Incident: ' + (incident.INCIDENT_ID || ''),
      fields: [
        { title: 'Reporter',  value: incident.REPORTER || '',  short: true },
        { title: 'Severity',  value: incident.SEVERITY || '',  short: true },
        { title: 'System',    value: incident.SYSTEM || '',    short: true },
        { title: 'Summary',   value: incident.SUMMARY || '',   short: false }
      ]
    }
  ];
}

// ---------------------------------------------------------------------------
// High-level notification helpers
// ---------------------------------------------------------------------------

function postApprovalRequest_(channel, request) {
  if (notificationsMuted_()) return;
  var attachments = buildAccessRequestAttachments_(request);
  postSlackMessage_(channel, 'New access request — ' + request.REQUEST_ID, attachments);
}

// Post one Slack message summarizing a submission that spans N systems.
// payload carries person/email/department/contactPerson/reason.
// requests is an array of { REQUEST_ID, SYSTEM, ACCESS_LEVEL }.
// Renders a single "View in Sheet" button that links to the spreadsheet.
function postAccessRequestSummary_(channel, payload, requests) {
  if (notificationsMuted_()) return;
  if (!requests || !requests.length) return;

  var sheetUrl = '';
  try {
    sheetUrl = SpreadsheetApp.getActiveSpreadsheet().getUrl();
  } catch (e) {
    sheetUrl = 'https://docs.google.com/spreadsheets';
  }

  var count = requests.length;
  var titleText = count === 1
    ? 'New access request'
    : 'New access request — ' + count + ' systems';

  var lines = [];
  lines.push('*Requester:* ' + (payload.person || '—'));
  if (payload.email)         lines.push('*Email:* ' + payload.email);
  if (payload.department)    lines.push('*Department:* ' + payload.department);
  if (payload.contactPerson) lines.push('*Contact:* ' + payload.contactPerson);
  lines.push('');
  lines.push('*Requests:*');
  for (var i = 0; i < requests.length; i++) {
    var r = requests[i];
    lines.push('• `' + (r.REQUEST_ID || '—') + '` — ' +
               (r.SYSTEM || '—') + ' (' + (r.ACCESS_LEVEL || '—') + ')');
  }
  if (payload.reason) {
    lines.push('');
    lines.push('_Reason: ' + payload.reason + '_');
  }

  var blocks = [
    {
      type: 'header',
      text: { type: 'plain_text', text: titleText, emoji: false }
    },
    {
      type: 'section',
      text: { type: 'mrkdwn', text: lines.join('\n') }
    },
    {
      type: 'actions',
      elements: [{
        type: 'button',
        text: { type: 'plain_text', text: 'View in Sheet', emoji: false },
        url:  sheetUrl,
        style: 'primary'
      }]
    }
  ];

  postSlackBlockMessage_(channel, titleText, blocks);
}

// Like postSlackMessage_ but uses Block Kit instead of legacy attachments.
function postSlackBlockMessage_(channel, fallbackText, blocks) {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty(GMP_CONFIG.BOT_TOKEN_PROPERTY);
  if (!token) {
    Logger.log('postSlackBlockMessage_: bot token not configured');
    return null;
  }
  var body = {
    channel: channel,
    text:    fallbackText || '',
    blocks:  blocks || []
  };
  var options = {
    method: 'post',
    contentType: 'application/json; charset=utf-8',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  };
  try {
    var resp = UrlFetchApp.fetch('https://slack.com/api/chat.postMessage', options);
    var parsed = JSON.parse(resp.getContentText());
    if (!parsed.ok) {
      Logger.log('postSlackBlockMessage_ error: ' + parsed.error);
    }
    return parsed;
  } catch (err) {
    Logger.log('postSlackBlockMessage_ exception: ' + err);
    return null;
  }
}

function postAccessGrantedNotice_(channel, account) {
  if (notificationsMuted_()) return;
  var attachments = [
    {
      color: '#16a34a',
      fields: [
        { title: 'Access ID', value: account.ACCESS_ID || account.accessId || '', short: true }
      ]
    }
  ];
  postSlackMessage_(channel, 'Access granted.', attachments);
}

function postIncidentAlert_(channel, incident) {
  if (notificationsMuted_()) return;
  var attachments = buildIncidentAttachments_(incident);
  postSlackMessage_(channel, 'Incident reported: ' + (incident.INCIDENT_ID || ''), attachments);
}
