var GMP_SCHEMA = {
  tabs: { ACCESS: 'Access Control', INCIDENTS: 'Incidents' },
  sections: {
    ACCESS_REQUESTS: 'PENDING REQUESTS',
    ACCESS_ACCOUNTS: 'ACTIVE ACCOUNTS',
    ACCESS_ARCHIVE: 'ARCHIVED REQUESTS',
    INCIDENT_OPEN: 'OPEN',
    INCIDENT_RESOLVED: 'RESOLVED'
  },
  layout: {
    TITLE_ROW: 1,
    NOTES_ROW: 2,
    CONTENT_START_ROW: 4
  },
  access: {
    requests: {
      keys:    ['REQUEST_ID','SUBMITTED_AT','PERSON','COMPANY_EMAIL','DEPARTMENT','CONTACT_PERSON','SYSTEM','ACCESS_LEVEL','REASON','APPROVAL','APPROVED_BY'],
      headers: ['Request ID','Submitted At','Person','Company Email','Department','Contact Person','System','Access Level','Reason','Approval','Approved By'],
      widths:  [16,18,18,24,16,16,14,14,32,14,16],
      dropdowns: [
        { key: 'SYSTEM', values: ['Katana','Shopify','ShipStation','1Password','Wasp','Grok','Other'] },
        { key: 'ACCESS_LEVEL', values: ['Admin','Full Access','Read-Write','Read-Only','Limited'] },
        { key: 'APPROVAL', values: ['Pending','Approved','Denied'] }
      ]
    },
    accounts: {
      keys:    ['ACCESS_ID','SYSTEM','PERSON','COMPANY_EMAIL','PLATFORM_LOGIN','ACCESS_LEVEL','STATUS','MFA','GRANTED_ON','GRANTED_BY','LAST_REVIEWED','LEVEL_CORRECT','MFA_OK','NEXT_REVIEW_DUE','NOTES'],
      headers: ['Access ID','System','Person','Company Email','Platform Login','Access Level','Status','MFA','Granted On','Granted By','Last Reviewed','Level Correct?','MFA OK?','Next Review Due','Notes'],
      widths:  [14,14,18,24,24,14,14,8,14,22,16,12,10,16,28],
      dropdowns: [
        { key: 'SYSTEM', values: ['Katana','Shopify','ShipStation','1Password','Wasp','Grok','Other'] },
        { key: 'ACCESS_LEVEL', values: ['Admin','Full Access','Read-Write','Read-Only','Limited'] },
        { key: 'STATUS', values: ['Setting Up','Active','Suspended','Offboarding','Revoked'] },
        { key: 'MFA', values: ['Yes','No'] },
        { key: 'LEVEL_CORRECT', values: ['Yes','No'] },
        { key: 'MFA_OK', values: ['Yes','No'] }
      ]
    }
  },
  incidents: {
    keys:    ['INCIDENT_ID','REPORTED_AT','REPORTER','SEVERITY','SYSTEM','SUMMARY','ASSIGNED_TO','STATUS','RESOLUTION','RESOLVED_AT'],
    headers: ['Incident ID','Reported At','Reporter','Severity','System','Summary','Assigned To','Status','Resolution','Resolved At'],
    widths:  [14,18,18,10,14,40,16,14,40,16],
    dropdowns: [
      { key: 'SEVERITY', values: ['High','Medium','Low'] },
      { key: 'SYSTEM', values: ['Katana','Shopify','ShipStation','1Password','Wasp','Grok','Other'] },
      { key: 'STATUS', values: ['Open','In Progress','Resolved'] }
    ]
  },
  systemOrder: ['Katana','Wasp','Shopify','ShipStation','1Password','Grok','Other']
};

function columnMap_(keys) { var m={}; for (var i=0;i<keys.length;i++) m[keys[i]]=i+1; return m; }

var GMP_COLUMNS = {
  requests:  columnMap_(GMP_SCHEMA.access.requests.keys),
  accounts:  columnMap_(GMP_SCHEMA.access.accounts.keys),
  incidents: columnMap_(GMP_SCHEMA.incidents.keys)
};
