# Security & GMP Access Tracker

Google Apps Script system for tracking IT access across manufacturing systems with Slack intake and inline approval workflow on a Google Sheet. Built for a small Natural Health Products (NHP) manufacturer compliant with Health Canada NHPR and FDA 21 CFR Part 111/Part 11 for GMP-relevant records.

## Architecture

Two-tab Google Sheet:
- **System Access Control** — pending requests (top) → active accounts grouped by system (middle) → archived requests (bottom). Review state lives inline per account row.
- **Incidents** — tech help + security incidents from `/tech-help`.

Slack commands route through a single Apps Script web app endpoint:
- `/login-request` → multi-system modal → creates N `REQ-YYYY-NNNN` rows → posts one summary message with "View in Sheet" button
- `/tech-help` → incident modal → creates `INC-YYYY-NNNN` row → posts alert card

Approval happens on the sheet by changing the Approval dropdown cell (`Pending` → `Approved` / `Denied`). An installable `onEdit` trigger fires the approval flow, creates the matching `ACC-YYYY-NNNN` row under the correct system group, and re-renders.

## File layout

```
├── config.js                # GMP_CONFIG constants
├── schema.js                # GMP_SCHEMA — tabs, columns, widths, dropdowns
├── core/
│   ├── workbook.js          # Sheet primitives, prefix-based record scan, date helpers
│   ├── ids.js               # nextId_ counter via Script Properties (LockService-protected)
│   └── formatting.js        # GMP_COLORS palette, style helpers, merge-safe utilities
├── sheet/
│   ├── setup.js             # setupSheet() — title / notes / widths / freeze
│   ├── render.js            # renderAccessControl, renderIncidents
│   └── edit.js              # onEditHandler_ — wires Approval dropdown
├── domain/
│   ├── access.js            # submitAccessRequest_, approveAccessRequest_, denyAccessRequest_
│   └── incidents.js         # createIncident_, resolveIncident_
├── slack/
│   ├── commands.js          # doPost, drainCommandQueue, job processor
│   ├── modals.js            # Multi-system login modal + tech help modal
│   └── notify.js            # chat.postMessage, views.open, views.update helpers
├── integrations/
│   ├── katana.js            # Optional — refreshKatanaAccounts
│   └── shopify.js           # Optional — refreshShopifyAccounts (Plus-plan fallback)
├── menu.js                  # onOpen "System Security" menu
├── triggers.js              # setupTriggers (drain queue + onEdit + heartbeat)
├── heartbeat.js             # sendHeartbeat_ / testSlackConnection
└── appsscript.json
```

## Runtime

Apps Script V8 runtime. Strict ES5 syntax — `var` only, no arrow functions, no template literals, no destructuring, function declarations only.

## Deployment

Deployed via [clasp](https://github.com/google/clasp). `.clasp.json` carries the bound `scriptId`.

```bash
clasp login                       # browser OAuth
clasp push --force                # update code at HEAD
clasp deploy --deploymentId <id>  # update existing deployment in place (stable URL)
```

## Script Properties (configure before first use)

| Key | Purpose |
|-----|---------|
| `SLACK_BOT_TOKEN` | `xoxb-...` for posting + opening modals |
| `SLACK_VERIFICATION_TOKEN` | Optional — verifies inbound Slack payloads |
| `SLACK_SUPPORT_CHANNEL` | Defaults to `#it-support` |
| `KATANA_API_KEY` | Optional — enables Katana staff sync |
| `SHOPIFY_TOKEN` + `SHOPIFY_STORE` | Optional — enables Shopify staff sync (Plus only) |
| `NOTIFICATIONS_MUTED` | Set to `'true'` to silence Slack during testing |

## Setup checklist

1. Bind Apps Script project to Google Sheet (already done via `scriptId` in `.clasp.json`)
2. `clasp push --force`
3. Open the sheet → **System Security → Advanced → Setup Sheet**
4. **System Security → Advanced → Setup Triggers** (authorize when prompted)
5. Deploy as Web App: `clasp deploy --description "initial"` → copy `/exec` URL
6. In Slack app config, set the same `/exec` URL for:
   - Slash command `/login-request`
   - Slash command `/tech-help`
   - Interactivity & Shortcuts Request URL

## ID schemes

- `REQ-YYYY-NNNN` — access request
- `ACC-YYYY-NNNN` — active account
- `INC-YYYY-NNNN` — incident

Counters stored in Script Properties as `GMP_COUNTER_<PREFIX>_<YEAR>`.

## Review cadence (not enforced — reviewer convention)

| Role | Cadence |
|------|---------|
| Admin on Katana / WASP (GMP-scoped) | 90 days |
| Admin on Shopify / ShipStation / 1Password | 180 days |
| Any non-admin | 365 days |
| Role change / termination | immediate |

## License

Private / internal use.
