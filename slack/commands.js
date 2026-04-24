// slack/commands.js — Slack slash-command & interactive-payload webhook handler
// V8 Apps Script: var only, no const/let/arrows/template-literals
//
// doPost(e) must respond in <3 s — slow domain work is always queued.

// ---------------------------------------------------------------------------
// Verification
// ---------------------------------------------------------------------------

function verifySlackToken_(tokenFromPayload) {
  var props = PropertiesService.getScriptProperties();
  var configured = props.getProperty(GMP_CONFIG.VERIFICATION_TOKEN_PROPERTY);
  if (!configured) {
    // Dev mode: no token configured — allow all
    return true;
  }
  return tokenFromPayload === configured;
}

// ---------------------------------------------------------------------------
// Response helpers
// ---------------------------------------------------------------------------

function respondOk_() {
  return ContentService.createTextOutput('');
}

function slackUserDisplay_(slackUser) {
  if (!slackUser) return '';
  if (slackUser.name) return '@' + slackUser.name;
  if (slackUser.id)   return '<@' + slackUser.id + '>';
  return String(slackUser);
}

// ---------------------------------------------------------------------------
// Queue helpers
// ---------------------------------------------------------------------------

function queueJob_(type, payload) {
  var props = PropertiesService.getScriptProperties();
  var key   = GMP_CONFIG.COMMAND_QUEUE_PREFIX + Utilities.getUuid();
  props.setProperty(key, JSON.stringify({ type: type, payload: payload }));
}

// ---------------------------------------------------------------------------
// Job processor — called by drainCommandQueue, never inline in doPost
// ---------------------------------------------------------------------------

function processJob_(type, payload) {
  var supportChannel = getSupportChannel_();

  if (type === 'login_submit') {
    // New multi-system payload: { person, email, contactPerson, department,
    //   reason, systems: [{system, accessLevel}, ...] }
    // Fallback to single-system payload for backwards compatibility.
    var systems = payload.systems;
    if (!systems || !systems.length) {
      if (payload.system) {
        systems = [{ system: payload.system, accessLevel: payload.accessLevel || '' }];
      } else {
        systems = [];
      }
    }
    if (!systems.length) {
      Logger.log('processJob_ login_submit: no systems in payload');
      return;
    }

    var createdRequests = [];
    for (var si = 0; si < systems.length; si++) {
      var row = systems[si];
      if (!row.system && !row.accessLevel) continue;
      var result = submitAccessRequest_({
        person:        payload.person,
        email:         payload.email,
        department:    payload.department,
        contactPerson: payload.contactPerson,
        system:        row.system,
        accessLevel:   row.accessLevel,
        reason:        payload.reason,
        slackUser:     payload.slackUser
      });
      var requestId = result && result.requestId ? result.requestId : '';
      createdRequests.push({
        REQUEST_ID:   requestId,
        SYSTEM:       row.system      || '',
        ACCESS_LEVEL: row.accessLevel || ''
      });
    }

    if (createdRequests.length) {
      postAccessRequestSummary_(supportChannel, payload, createdRequests);
    }
    return;
  }

  if (type === 'tech_help_submit') {
    var incResult = createIncident_(payload);
    var incidentId = incResult && incResult.incidentId ? incResult.incidentId : '';
    var incident = {
      INCIDENT_ID: incidentId,
      REPORTER:    payload.reporter  || slackUserDisplay_(payload.slackUser),
      SEVERITY:    payload.severity  || '',
      SYSTEM:      payload.system    || '',
      SUMMARY:     payload.summary   || ''
    };
    postIncidentAlert_(supportChannel, incident);
    return;
  }

  if (type === 'approve_decision') {
    var approveResult = approveAccessRequest_(payload.requestId, payload.approvedBy);
    var accessId = approveResult && approveResult.accessId ? approveResult.accessId : '';
    var account  = { ACCESS_ID: accessId, accessId: accessId };
    postAccessGrantedNotice_(supportChannel, account);
    return;
  }

  if (type === 'deny_decision') {
    denyAccessRequest_(payload.requestId, payload.deniedBy);
    postSlackMessage_(
      supportChannel,
      'Request ' + payload.requestId + ' denied by ' + (payload.deniedBy || 'unknown')
    );
    return;
  }

  Logger.log('processJob_: unknown job type: ' + type);
}

// ---------------------------------------------------------------------------
// Queue drain — called by the 1-minute trigger
// ---------------------------------------------------------------------------

function drainCommandQueue() {
  var props = PropertiesService.getScriptProperties();
  var all   = props.getProperties();
  var prefix = GMP_CONFIG.COMMAND_QUEUE_PREFIX;

  for (var key in all) {
    if (key.indexOf(prefix) !== 0) continue;
    try {
      var job = JSON.parse(all[key]);
      processJob_(job.type, job.payload);
      props.deleteProperty(key);
    } catch (err) {
      Logger.log('drainCommandQueue: failed key=' + key + ' err=' + err);
    }
  }
}

// ---------------------------------------------------------------------------
// Internal route helpers
// ---------------------------------------------------------------------------

function handleViewSubmission_(payload) {
  var callbackId = payload.view && payload.view.callback_id ? payload.view.callback_id : '';
  var user       = payload.user || {};

  if (callbackId === 'login_request_modal') {
    var parsed = parseLoginRequestSubmission_(payload);
    parsed.slackUser = user;
    queueJob_('login_submit', parsed);
    return;
  }

  if (callbackId === 'tech_help_modal') {
    var techParsed = parseTechHelpSubmission_(payload);
    techParsed.slackUser = user;
    techParsed.reporter  = slackUserDisplay_(user);
    queueJob_('tech_help_submit', techParsed);
    return;
  }

  Logger.log('handleViewSubmission_: unknown callback_id=' + callbackId);
}

function handleBlockActions_(payload) {
  var actions  = payload.actions || [];
  var user     = payload.user || {};
  var userDisplay = slackUserDisplay_(user);

  for (var i = 0; i < actions.length; i++) {
    var action = actions[i];
    var name   = action.action_id || action.name || '';
    var value  = action.value || '';

    // Login modal +Add / -Remove system row handlers
    if (name === 'add_system' || name === 'remove_system') {
      if (payload.view && payload.view.callback_id === 'login_request_modal') {
        handleLoginModalRowChange_(payload, name, value);
      }
      continue;
    }

    if (name === 'approve_request') {
      queueJob_('approve_decision', {
        requestId:  value,
        approvedBy: userDisplay
      });
    } else if (name === 'deny_request') {
      queueJob_('deny_decision', {
        requestId: value,
        deniedBy:  userDisplay
      });
    } else {
      Logger.log('handleBlockActions_: unhandled action=' + name);
    }
  }
}

// Respond to +Add system / -Remove system buttons on the login modal.
// Preserves user input in the other fields by extracting current state,
// mutating the systems array, and calling views.update.
function handleLoginModalRowChange_(payload, actionName, actionValue) {
  var state = extractLoginModalState_(payload.view);

  if (actionName === 'add_system') {
    state.systems.push({ system: '', accessLevel: '' });
  } else if (actionName === 'remove_system') {
    var slot = parseInt(actionValue, 10);
    if (!isNaN(slot) && slot >= 1 && slot <= state.systems.length) {
      state.systems.splice(slot - 1, 1);
    }
  }

  var newCount = state.systems.length;
  if (newCount < 1) newCount = 1;

  var newView = buildLoginRequestModal_({
    systemCount: newCount,
    values: {
      request_type:   state.request_type,
      target_user:    state.target_user,
      email:          state.email,
      contact_person: state.contact_person,
      department:     state.department,
      reason:         state.reason,
      systems:        state.systems
    }
  });

  updateSlackModal_(payload.view.id, payload.view.hash, newView);
}

function handleInteractiveMessage_(payload) {
  // Legacy attachments callback
  if (payload.callback_id !== 'access_request_decision') return;

  var actions     = payload.actions || [];
  var user        = payload.user || {};
  var userDisplay = slackUserDisplay_(user);

  for (var i = 0; i < actions.length; i++) {
    var action = actions[i];
    var name   = action.name  || '';
    var value  = action.value || '';

    if (name === 'approve_request') {
      queueJob_('approve_decision', {
        requestId:  value,
        approvedBy: userDisplay
      });
    } else if (name === 'deny_request') {
      queueJob_('deny_decision', {
        requestId: value,
        deniedBy:  userDisplay
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Webhook entry point
// ---------------------------------------------------------------------------

function doPost(e) {
  try {
    // --- Slash commands ---
    var cmd = e.parameter && e.parameter.command ? e.parameter.command : '';
    if (cmd === '/login-request') {
      var triggerId = e.parameter.trigger_id || '';
      var userInfo  = { id: e.parameter.user_id, name: e.parameter.user_name };
      var view      = buildLoginRequestModal_(userInfo);
      openSlackModal_(triggerId, view);
      return respondOk_();
    }

    if (cmd === '/tech-help') {
      var techTriggerId = e.parameter.trigger_id || '';
      var techUserInfo  = { id: e.parameter.user_id, name: e.parameter.user_name };
      var techView      = buildTechHelpModal_(techUserInfo);
      openSlackModal_(techTriggerId, techView);
      return respondOk_();
    }

    // --- Interactive payloads ---
    var rawPayload = e.parameter && e.parameter.payload ? e.parameter.payload : null;
    if (rawPayload) {
      var payload = JSON.parse(rawPayload);

      // Token verification (legacy payloads carry token at root)
      if (payload.token && !verifySlackToken_(payload.token)) {
        Logger.log('doPost: invalid verification token');
        return respondOk_();
      }

      var pType = payload.type || '';

      if (pType === 'view_submission') {
        handleViewSubmission_(payload);
        return respondOk_();
      }

      if (pType === 'block_actions') {
        handleBlockActions_(payload);
        return respondOk_();
      }

      if (pType === 'interactive_message') {
        handleInteractiveMessage_(payload);
        return respondOk_();
      }

      Logger.log('doPost: unhandled payload type=' + pType);
      return respondOk_();
    }

    // Unknown request
    return respondOk_();

  } catch (err) {
    Logger.log('doPost: unhandled exception: ' + err);
    return respondOk_();
  }
}
