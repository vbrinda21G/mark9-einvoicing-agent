# Mark9 Electronic Invoice Management Agent

A local-first Phase 1 demo for Singapore inbound and outbound electronic invoicing through simulated Peppol workflows. Built with SAP CAP (Node.js), CDS, OData V4, SQLite, and a SAPUI5 freestyle MVC application.

> **Demo-only:** All customer, supplier, UEN-like values, participant IDs, invoices, XML snippets, and references are fictional. Nothing here is certified Peppol payload or legal/tax advice. There are no live SAP S/4HANA, Peppol Service Provider, Esker, AI Core, or external LLM calls.

## What is included

- Executive dashboard whose KPI totals, statuses, aging, route distribution, and recent activity are calculated from the database.
- Customer invoice worklist with eligibility and validation checks, confirmed send, transmission status refresh, independent mock SAP payment refresh, safe retry guards, and CSV export.
- Supplier invoice worklist with validation, configurable/recommended route, exclusive Esker or SAP parking destination, status refresh, and fictional sample XML download.
- Customer Peppol readiness, centralized exceptions, transaction audit, editable business routing rules, demo controls, and an always-available collapsible offline AI Assistant.
- CAP service actions enforce validation and idempotency rules server-side. OData V4 service is at `/odata/v4/einvoicing`.
- Mock adapter seams are provided for SAP, Peppol, Esker, and AI. All are offline.
- CAP database model covers companies, customers, suppliers, Peppol participants, both invoice types and lines, POs, clearing, transmission, processing, attachments, eligibility, business rules, exceptions, audit, events, and demo configuration.

## Requirements

- Node.js 20 LTS or 22 LTS (Node 24 may emit dependency engine warnings).
- npm 10 or later.
- SAP CAP CLI is provided by the project dependency; no global installation required.
- Internet access is needed on first browser load for SAPUI5 resources from the SAPUI5 CDN. After dependencies are installed and SAPUI5 has been cached by the browser, no external business service is used. To make UI5 entirely offline, place a licensed SAPUI5 SDK distribution in the web app and adjust the bootstrap URL.

## Local run in VS Code

1. Open this repository in VS Code.
2. Install packages with `npm install` (or `npm ci` for a clean install from the lock file).
3. Initialize the SQLite schema with `npm run setup`. The `npm start` prestart hook also deploys the current schema to `db/demo.sqlite`.
4. Start CAP with `npm start` or use the included **cds watch** VS Code task for live reload.
5. Open [http://localhost:4004/einvoicing/index.html](http://localhost:4004/einvoicing/index.html). CAP OData service root: [http://localhost:4004/odata/v4/einvoicing](http://localhost:4004/odata/v4/einvoicing).

The frontend uses the local mock account only from localhost. Demo users:

| Username | Password | Local demo roles |
|---|---|---|
| `demo.finance` | `demo` | FinanceUser, FinanceViewer |
| `demo.ap` | `demo` | APProcessor, FinanceViewer |
| `demo.admin` | `demo` | DemoAdmin, FinanceUser, APProcessor, FinanceViewer |

These are public demonstration credentials for local-only mock authentication and must never be reused in production. Cloud Foundry authentication uses XSUAA rather than these mock credentials.

## Demo journey

1. Open Executive Dashboard and review the live KPI reconciliation. “Sent” is a lifecycle milestone and may overlap with delivery, payment, rejection, or later updates. Payment only comes from mock SAP clearing records.
2. Open Customer Invoices; select rows and run **Check eligibility**, then **Validate**, then **Send to Peppol**. Review the confirmation counts/value. Accepted submissions cannot be sent again.
3. Use **Refresh transmission** to advance submitted records to delivered acknowledgement. Delivery does not change payment status.
4. Open an unpaid invoice detail and select **Simulate payment receipt**, then return to the worklist and choose **Refresh payment**. This applies a mock SAP clearing record and updates payment independently.
5. Open Supplier Invoices; retrieve/validate records, choose a destination override if required, and confirm routing. Direct SAP handling simulates parking only, never financial posting.
6. Review Exceptions and Audit Trail. Manual exception handling requires remarks. An unknown Peppol outcome is held from retry until reconciliation.
7. In Rules & Configuration, edit enabled/routing values, choose provider success/rejection/connectivity-failure scenarios, simulate a new inbound invoice, or reset the fictional dataset.
8. Ask the assistant questions in the persistent side panel or the dedicated page. Responses are read-only and query the current database.

## Tests and build

- `npm test` runs CAP OData integration tests with an isolated in-memory test server. Tests cover seeded counts/KPI reconciliation, assistant queries, blocked/duplicate outbound sends, mock payment refresh, exclusive supplier destination routing, mandatory exception remarks, audit events, and reset.
- `npm run build` runs `cds build --production`.
- `npm run setup` resets/initializes the local demo SQLite schema. Use the UI **Reset demo data** action to restore fictional records without redeploying the schema.

## Architecture

See [reference/SOLUTION_ARCHITECTURE.md](reference/SOLUTION_ARCHITECTURE.md) and [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md) for the architecture and milestone tracking. Frontend UI5 -> CAP OData V4 -> CAP service handlers -> validation/business rules -> mock adapter factory -> CAP persistence, with audit/events written by backend services. No frontend makes calls to external business systems.

### Database and mock adapter behavior

SQLite is configured through the CAP `db` abstraction. Schema is in `db/schema.cds`, fictional startup data in `srv/services/demo-data.js`. CAP `managed` aspects provide created/modified metadata. Financial values are represented as `Decimal(15,2)`; calculations in service code use decimal-safe two-place amounts (no floating-point database columns). Future SAP HANA Cloud persistence should be introduced by changing the CAP database binding/profile and validating database-specific deployment and migration behavior.

Mock adapter interfaces live under `srv/adapters/`:

- SAP mock: invoice/master/PO/payment lookups and simulated supplier invoice parking.
- Peppol mock: participant/capability checks, invoice payload validation, provider submission, status reconciliation, inbound messages.
- Esker mock: submission and processing status.
- AI mock: offline rule-based query engine over current invoice data.

Use adapter factory injection for replacing implementations in a future integration phase; do not add real credentials to this repository.

## Cloud Foundry readiness

Deployment descriptors are provided: `mta.yaml`, `manifest.yml`, `xs-security.json`, and `approuter/`. The MTA deploys CAP and an XSUAA-protected AppRouter, expects one CAP instance, and retains mock adapters. A Cloud Foundry deployment is **not performed** by this project setup.

Prerequisites for a future demo deployment:

- SAP BTP subaccount with Cloud Foundry enabled and a target org/space.
- Cloud Foundry CLI and the MultiApps MTA plugin (`mbt` build tooling).
- Entitlement/quotas for Cloud Foundry runtime and XSUAA application plan. No SAP HANA Cloud, S/4HANA, Peppol provider, Esker, or AI Core instance is required for the mock demo.
- Build the MTA archive (`mbt build`) and deploy it using the Cloud Foundry MultiApps plugin (`cf deploy mta_archives/mark9-einvoicing-agent_1.0.0.mtar`) after logging into the intended demo org/space and reviewing generated resources. These commands do not run automatically.

**Important persistence limitation:** The Cloud Foundry demo uses a seeded, temporary SQLite file inside the app container, with one instance only. It is not a production database: restarts, restaging, rescheduling, or replacement can lose data, and it must not be scaled horizontally. Production requires SAP HANA Cloud, durable backups/retention, migration strategy, operational monitoring, real role and security review, verified integration adapters, and legal/certification review.

## Security boundaries and role architecture

- Local: CAP mocked authentication; demo credentials are public and intended only for localhost.
- Cloud Foundry: AppRouter with XSUAA configured in `xs-security.json`. Role templates cover FinanceViewer, FinanceUser, APProcessor, and DemoAdmin. Assign role collections through the BTP cockpit before access.
- The current phase is a demo scaffold; production-grade fine-grained authorization, privacy, audit retention, input/payload security, threat modeling, and regulatory controls must be reviewed before production use.
- The offline assistant is read-only. Mutating actions are separate CAP operations and require application confirmation. Backend validation prevents duplicate routing/submission independent of frontend state.

## Known demo limitations

- The dashboard uses SAPUI5 standard controls and list-based summaries; visualizations are operational summaries rather than a certified financial analytics product.
- UI5 resources are loaded from SAPUI5 CDN; no UI5 SDK is vendored into the repository.
- All external adapters return deterministic simulated results. Real partner onboarding, Peppol validation/certification, transport security, country-specific e-invoice rules, and S/4HANA/Esker mapping are outside Phase 1.
- Temporary demo data is synthetic and should be reset before each repeated customer demo.
