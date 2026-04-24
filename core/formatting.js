// Formatting helpers and style palette for security-gmp-tracker

var GMP_COLORS = {
  title:          { bg: '#0b2948', fg: '#ffffff' },
  notes:          { bg: '#ffffff', fg: '#64748b' },
  sectionReq:     { bg: '#8b5e2b', fg: '#ffffff' },
  sectionAcc:     { bg: '#0b2948', fg: '#ffffff' },
  sectionArc:     { bg: '#6b7280', fg: '#ffffff' },
  sectionOpen:    { bg: '#dbeafe', fg: '#163b65' },
  sectionUp:      { bg: '#fef3c7', fg: '#92400e' },
  sectionDone:    { bg: '#e2e8f0', fg: '#334155' },
  sectionIncOpen: { bg: '#fee2e2', fg: '#991b1b' },
  sectionIncRes:  { bg: '#dcfce7', fg: '#166534' },
  header:         { bg: '#163b65', fg: '#ffffff' },
  groupLabel:     { bg: '#e8f1fb', fg: '#163b65' }
};

// Break all merged regions on the entire sheet before applying new layout
function breakAllMergesOnSheet_(sheet) {
  try {
    var lastRow = sheet.getMaxRows();
    var lastCol = sheet.getMaxColumns();
    if (lastRow < 1 || lastCol < 1) {
      return;
    }
    var fullRange = sheet.getRange(1, 1, lastRow, lastCol);
    var merged = fullRange.getMergedRanges();
    for (var i = 0; i < merged.length; i++) {
      try {
        merged[i].breakApart();
      } catch (inner) {
        // ignore individual break failures
      }
    }
  } catch (e) {
    // silent — sheet may be empty
  }
}

// Safe merge-break for an arbitrary range:
// retrieves merged sub-ranges and breaks each individually.
// Never calls range.breakApart() directly because that fails when
// an existing merge extends beyond the supplied range boundary.
function safeBreakMergesInRange_(range) {
  try {
    var merged = range.getMergedRanges();
    for (var i = 0; i < merged.length; i++) {
      try {
        merged[i].breakApart();
      } catch (inner) {
        // ignore
      }
    }
  } catch (e) {
    // ignore
  }
}

// Row 1 title: dark navy, white bold 13pt, merged across all columns
function applyTitleStyle_(range, label) {
  safeBreakMergesInRange_(range);
  range.merge();
  range.setValue(label);
  range.setBackground(GMP_COLORS.title.bg);
  range.setFontColor(GMP_COLORS.title.fg);
  range.setFontWeight('bold');
  range.setFontSize(13);
  range.setVerticalAlignment('middle');
}

// Row 2 notes: white bg, italic slate 10pt, merged
function applyNotesStyle_(range, note) {
  safeBreakMergesInRange_(range);
  range.merge();
  range.setValue(note);
  range.setBackground(GMP_COLORS.notes.bg);
  range.setFontColor(GMP_COLORS.notes.fg);
  range.setFontStyle('italic');
  range.setFontSize(10);
  range.setVerticalAlignment('middle');
}

// Section label row: merged, bold, color from palette key
function applySectionStyle_(range, label, colorKey) {
  safeBreakMergesInRange_(range);
  range.merge();
  range.setValue(label);
  var color = GMP_COLORS[colorKey];
  if (!color) {
    color = GMP_COLORS.header;
  }
  range.setBackground(color.bg);
  range.setFontColor(color.fg);
  range.setFontWeight('bold');
  range.setFontSize(10);
  range.setVerticalAlignment('middle');
}

// Column header row: dark bg, white bold, NOT merged (each cell separate)
function applyHeaderStyle_(range, headers) {
  range.setValues([headers]);
  range.setBackground(GMP_COLORS.header.bg);
  range.setFontColor(GMP_COLORS.header.fg);
  range.setFontWeight('bold');
  range.setFontSize(10);
  range.setVerticalAlignment('middle');
}

// Grouped system label (e.g. "Shopify (3)"): merged, light blue
function applyGroupLabelStyle_(range, label) {
  safeBreakMergesInRange_(range);
  range.merge();
  range.setValue(label);
  range.setBackground(GMP_COLORS.groupLabel.bg);
  range.setFontColor(GMP_COLORS.groupLabel.fg);
  range.setFontWeight('bold');
  range.setFontSize(10);
  range.setVerticalAlignment('middle');
}

// Data rows: white bg, black text, subtle bottom border
function applyDataStyle_(range) {
  range.setBackground('#ffffff');
  range.setFontColor('#000000');
  range.setFontWeight('normal');
  range.setFontStyle('normal');
  range.setFontSize(10);
  range.setBorder(false, false, true, false, false, false, GMP_COLORS.sectionDone.bg, SpreadsheetApp.BorderStyle.SOLID);
}

// Apply data-validation dropdowns to a range of data rows.
// schemaSection must have a .dropdowns array of {key, values}.
// keys array used to find column index (1-based).
function applyDropdowns_(sheet, startRow, rowCount, schemaSection) {
  if (!schemaSection || !schemaSection.dropdowns || rowCount <= 0) {
    return;
  }
  var keys = schemaSection.keys;
  var dropdowns = schemaSection.dropdowns;
  for (var i = 0; i < dropdowns.length; i++) {
    var dd = dropdowns[i];
    var colIdx = -1;
    for (var k = 0; k < keys.length; k++) {
      if (keys[k] === dd.key) {
        colIdx = k + 1;
        break;
      }
    }
    if (colIdx < 1) {
      continue;
    }
    var rule = SpreadsheetApp.newDataValidation()
      .requireValueInList(dd.values, false)
      .setAllowInvalid(true)
      .build();
    sheet.getRange(startRow, colIdx, rowCount, 1).setDataValidation(rule);
  }
}

// Apply column widths from a widths array (character units -> pixels via *7).
function applyColumnWidths_(sheet, widthsArray) {
  if (!widthsArray) {
    return;
  }
  for (var i = 0; i < widthsArray.length; i++) {
    var px = widthsArray[i] * 7;
    sheet.setColumnWidth(i + 1, px);
  }
}
