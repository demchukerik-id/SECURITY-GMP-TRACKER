// ID generation and date utilities for security-gmp-tracker

function nextId_(prefix) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var today = new Date();
    var year = today.getFullYear();
    var propKey = 'GMP_COUNTER_' + prefix + '_' + year;
    var props = PropertiesService.getScriptProperties();
    var raw = props.getProperty(propKey);
    var counter = raw ? parseInt(raw, 10) + 1 : 1;
    props.setProperty(propKey, String(counter));
    var padded;
    if (counter < 10) {
      padded = '000' + counter;
    } else if (counter < 100) {
      padded = '00' + counter;
    } else if (counter < 1000) {
      padded = '0' + counter;
    } else {
      padded = String(counter);
    }
    return prefix + '-' + year + '-' + padded;
  } finally {
    lock.releaseLock();
  }
}

function todayIso_() {
  var tz;
  try {
    tz = Session.getScriptTimeZone();
  } catch (e) {
    tz = 'America/Vancouver';
  }
  if (!tz) {
    tz = 'America/Vancouver';
  }
  var d = new Date();
  var formatted = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  return formatted;
}

function formatDate_(d) {
  if (!d || !(d instanceof Date) || isNaN(d.getTime())) {
    return '';
  }
  try {
    var tz;
    try {
      tz = Session.getScriptTimeZone();
    } catch (e) {
      tz = 'America/Vancouver';
    }
    if (!tz) {
      tz = 'America/Vancouver';
    }
    return Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  } catch (e) {
    return '';
  }
}

function formatDateTime_(d) {
  if (!d || !(d instanceof Date) || isNaN(d.getTime())) {
    return '';
  }
  try {
    var tz;
    try {
      tz = Session.getScriptTimeZone();
    } catch (e) {
      tz = 'America/Vancouver';
    }
    if (!tz) {
      tz = 'America/Vancouver';
    }
    return Utilities.formatDate(d, tz, 'yyyy-MM-dd HH:mm');
  } catch (e) {
    return '';
  }
}

function addDays_(d, n) {
  var result = new Date(d.getTime());
  result.setDate(result.getDate() + n);
  return result;
}
