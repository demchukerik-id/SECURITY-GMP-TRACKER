// slack/modals.js — Slack Block Kit modal builders and payload parsers
// V8 Apps Script: var only, no const/let/arrows/template-literals

// ---------------------------------------------------------------------------
// Option builders
// ---------------------------------------------------------------------------

function buildSystemOptions_() {
  var options = [];
  for (var i = 0; i < GMP_SCHEMA.systemOrder.length; i++) {
    var sys = GMP_SCHEMA.systemOrder[i];
    options.push({
      text:  { type: 'plain_text', text: sys, emoji: false },
      value: sys
    });
  }
  return options;
}

function buildAccessLevelOptions_() {
  var levels = ['Admin', 'Full Access', 'Read-Write', 'Read-Only', 'Limited'];
  var options = [];
  for (var i = 0; i < levels.length; i++) {
    options.push({
      text:  { type: 'plain_text', text: levels[i], emoji: false },
      value: levels[i]
    });
  }
  return options;
}

function buildRequestTypeOptions_() {
  var types = [
    { value: 'new_access',    text: 'New Access' },
    { value: 'modify_access', text: 'Modify Access' },
    { value: 'revoke_access', text: 'Revoke Access' }
  ];
  var options = [];
  for (var i = 0; i < types.length; i++) {
    options.push({
      text:  { type: 'plain_text', text: types[i].text, emoji: false },
      value: types[i].value
    });
  }
  return options;
}

function buildSeverityOptions_() {
  var severities = ['High', 'Medium', 'Low'];
  var options = [];
  for (var i = 0; i < severities.length; i++) {
    options.push({
      text:  { type: 'plain_text', text: severities[i], emoji: false },
      value: severities[i]
    });
  }
  return options;
}

// ---------------------------------------------------------------------------
// Login Request modal (multi-system, dynamic add/remove)
// opts = { systemCount: 1, values: {...} } — values used to preserve user
// input across views.update calls when Add/Remove is clicked.
// ---------------------------------------------------------------------------

function buildLoginRequestModal_(opts) {
  opts = opts || {};
  var systemCount = opts.systemCount || 1;
  if (systemCount < 1) systemCount = 1;
  if (systemCount > 10) systemCount = 10;
  var values = opts.values || {};
  var systemsState = values.systems || [];

  var blocks = [];

  // --- Request Type ---
  var reqTypeOpts = buildRequestTypeOptions_();
  var initialReqType = values.request_type || 'new_access';
  var reqTypeBlock = {
    type: 'input',
    block_id: 'request_type',
    label: { type: 'plain_text', text: 'Request Type', emoji: false },
    element: {
      type: 'static_select',
      action_id: 'value',
      options: reqTypeOpts
    }
  };
  for (var ri = 0; ri < reqTypeOpts.length; ri++) {
    if (reqTypeOpts[ri].value === initialReqType) {
      reqTypeBlock.element.initial_option = reqTypeOpts[ri];
      break;
    }
  }
  blocks.push(reqTypeBlock);

  // --- Target User ---
  var targetBlock = {
    type: 'input',
    block_id: 'target_user',
    label: { type: 'plain_text', text: 'Target User', emoji: false },
    element: { type: 'plain_text_input', action_id: 'value' }
  };
  if (values.target_user) targetBlock.element.initial_value = values.target_user;
  blocks.push(targetBlock);

  // --- Company Email ---
  var emailBlock = {
    type: 'input',
    block_id: 'email',
    label: { type: 'plain_text', text: 'Company Email', emoji: false },
    element: { type: 'plain_text_input', action_id: 'value' }
  };
  if (values.email) emailBlock.element.initial_value = values.email;
  blocks.push(emailBlock);

  // --- Contact Person (optional) ---
  var contactBlock = {
    type: 'input',
    block_id: 'contact_person',
    optional: true,
    label: { type: 'plain_text', text: 'Contact Person (optional)', emoji: false },
    element: { type: 'plain_text_input', action_id: 'value' }
  };
  if (values.contact_person) contactBlock.element.initial_value = values.contact_person;
  blocks.push(contactBlock);

  // --- Department ---
  var deptBlock = {
    type: 'input',
    block_id: 'department',
    label: { type: 'plain_text', text: 'Department', emoji: false },
    element: { type: 'plain_text_input', action_id: 'value' }
  };
  if (values.department) deptBlock.element.initial_value = values.department;
  blocks.push(deptBlock);

  // --- Reason ---
  var reasonBlock = {
    type: 'input',
    block_id: 'reason',
    label: { type: 'plain_text', text: 'Reason', emoji: false },
    element: {
      type: 'plain_text_input',
      action_id: 'value',
      multiline: true
    }
  };
  if (values.reason) reasonBlock.element.initial_value = values.reason;
  blocks.push(reasonBlock);

  // --- Divider + systems header ---
  blocks.push({ type: 'divider' });
  blocks.push({
    type: 'context',
    elements: [{
      type: 'mrkdwn',
      text: '*Systems* — add at least one. Type the system name, then choose the access level. You can submit several systems in one submission.'
    }]
  });

  // --- System rows ---
  var accessLevelOpts = buildAccessLevelOptions_();
  for (var i = 0; i < systemCount; i++) {
    var slotNum = i + 1;
    var existing = systemsState[i] || {};

    var sysBlock = {
      type: 'input',
      block_id: 'system_' + slotNum,
      label: { type: 'plain_text', text: 'System ' + slotNum, emoji: false },
      element: { type: 'plain_text_input', action_id: 'value' }
    };
    if (existing.system) sysBlock.element.initial_value = existing.system;
    blocks.push(sysBlock);

    var levelBlock = {
      type: 'input',
      block_id: 'access_level_' + slotNum,
      label: { type: 'plain_text', text: 'Access Level ' + slotNum, emoji: false },
      element: {
        type: 'static_select',
        action_id: 'value',
        placeholder: { type: 'plain_text', text: 'Select access level', emoji: false },
        options: accessLevelOpts
      }
    };
    if (existing.accessLevel) {
      for (var li = 0; li < accessLevelOpts.length; li++) {
        if (accessLevelOpts[li].value === existing.accessLevel) {
          levelBlock.element.initial_option = accessLevelOpts[li];
          break;
        }
      }
    }
    blocks.push(levelBlock);

    if (systemCount > 1) {
      blocks.push({
        type: 'actions',
        block_id: 'remove_row_' + slotNum,
        elements: [{
          type: 'button',
          action_id: 'remove_system',
          value: String(slotNum),
          text: { type: 'plain_text', text: '- Remove system', emoji: false },
          style: 'danger'
        }]
      });
    }
  }

  // --- Add system button ---
  if (systemCount < 10) {
    blocks.push({
      type: 'actions',
      block_id: 'add_row',
      elements: [{
        type: 'button',
        action_id: 'add_system',
        text: { type: 'plain_text', text: '+ Add system', emoji: false }
      }]
    });
  }

  return {
    type: 'modal',
    callback_id: 'login_request_modal',
    title:  { type: 'plain_text', text: 'Login Request', emoji: false },
    submit: { type: 'plain_text', text: 'Submit',        emoji: false },
    close:  { type: 'plain_text', text: 'Cancel',        emoji: false },
    private_metadata: JSON.stringify({ systemCount: systemCount }),
    blocks: blocks
  };
}

// Extract the current state of the login modal so we can preserve user input
// across views.update (when Add/Remove is clicked).
function extractLoginModalState_(view) {
  var state = { systems: [] };
  if (!view) return state;
  var values = view.state && view.state.values ? view.state.values : {};

  // Request type (static_select)
  if (values.request_type &&
      values.request_type.value &&
      values.request_type.value.selected_option) {
    state.request_type = values.request_type.value.selected_option.value;
  }

  // Text fields
  var textFields = ['target_user', 'email', 'contact_person', 'department', 'reason'];
  for (var fi = 0; fi < textFields.length; fi++) {
    var fk = textFields[fi];
    if (values[fk] && values[fk].value && values[fk].value.value) {
      state[fk] = values[fk].value.value;
    }
  }

  // How many system rows are currently rendered (from private_metadata)
  var meta = {};
  try {
    if (view.private_metadata) meta = JSON.parse(view.private_metadata);
  } catch (metaErr) {
    // ignore
  }
  var count = meta.systemCount || 1;
  if (count < 1) count = 1;
  if (count > 10) count = 10;

  // Extract each system row
  for (var s = 1; s <= count; s++) {
    var sys = '';
    var lvl = '';
    var sysKey = 'system_' + s;
    var lvlKey = 'access_level_' + s;
    if (values[sysKey] && values[sysKey].value && values[sysKey].value.value) {
      sys = values[sysKey].value.value;
    }
    if (values[lvlKey] && values[lvlKey].value && values[lvlKey].value.selected_option) {
      lvl = values[lvlKey].value.selected_option.value;
    }
    state.systems.push({ system: sys, accessLevel: lvl });
  }

  return state;
}

function parseLoginRequestSubmission_(payload) {
  var state = extractLoginModalState_(payload.view);
  // Filter out completely empty system rows (user added then abandoned)
  var filtered = [];
  for (var i = 0; i < state.systems.length; i++) {
    var row = state.systems[i];
    if ((row.system && row.system !== '') || (row.accessLevel && row.accessLevel !== '')) {
      filtered.push(row);
    }
  }
  return {
    requestType:   state.request_type   || 'new_access',
    person:        state.target_user    || '',
    email:         state.email          || '',
    contactPerson: state.contact_person || '',
    department:    state.department     || '',
    reason:        state.reason         || '',
    systems:       filtered
  };
}

// ---------------------------------------------------------------------------
// Tech Help modal (unchanged — single-field)
// ---------------------------------------------------------------------------

function buildTechHelpModal_(userInfo) {
  return {
    type: 'modal',
    callback_id: 'tech_help_modal',
    title:  { type: 'plain_text', text: 'Tech Help',  emoji: false },
    submit: { type: 'plain_text', text: 'Submit',     emoji: false },
    close:  { type: 'plain_text', text: 'Cancel',     emoji: false },
    blocks: [
      {
        type:     'input',
        block_id: 'severity',
        label:    { type: 'plain_text', text: 'Severity', emoji: false },
        element:  {
          type:        'static_select',
          action_id:   'value',
          placeholder: { type: 'plain_text', text: 'Select severity', emoji: false },
          options:     buildSeverityOptions_()
        }
      },
      {
        type:     'input',
        block_id: 'system',
        label:    { type: 'plain_text', text: 'System', emoji: false },
        element:  {
          type:        'static_select',
          action_id:   'value',
          placeholder: { type: 'plain_text', text: 'Select a system', emoji: false },
          options:     buildSystemOptions_()
        }
      },
      {
        type:     'input',
        block_id: 'summary',
        label:    { type: 'plain_text', text: 'Summary', emoji: false },
        element:  {
          type:      'plain_text_input',
          action_id: 'value',
          multiline: true
        }
      }
    ]
  };
}

function parseTechHelpSubmission_(payload) {
  var values = payload.view.state.values;

  var severityVal = values.severity.value;
  var systemVal   = values.system.value;
  var summaryVal  = values.summary.value;

  return {
    severity: severityVal.selected_option ? severityVal.selected_option.value : (severityVal.value || ''),
    system:   systemVal.selected_option   ? systemVal.selected_option.value   : (systemVal.value || ''),
    summary:  summaryVal.value || ''
  };
}
