# Development Progress — Mark9 Electronic Invoice Management Agent

## Review
- Reviewed `reference/DEVELOPMENT_PROMPT.md` and the starter CAP project.
- No separate FRD or HTML demo is present in `reference/`.
- Initial project contained only an empty `app/`, `db/`, and `srv/`, CAP 10, SQLite driver, and the default `cds watch` task.

## Proposed architecture
- **UI:** SAPUI5 freestyle MVC, XML views, OData V4 model, responsive Fiori shell. UI5 resources are loaded from the official SAPUI5 CDN for local demo convenience; no UI5 library bundle was initially present in the workspace.
- **Application/API:** CAP Node.js service exposing OData V4 entities and bound/unbound actions. Business rules and transaction orchestration remain server-side.
- **Persistence:** CAP persistence abstraction with SQLite locally and a seeded temporary SQLite store for a single-instance Cloud Foundry demo. Production persistence requires SAP HANA Cloud and a reviewed migration/retention design.
- **Adapters:** Factory-selected mock SAP S/4HANA, Peppol provider, Esker, and offline rule-based AI adapters. Adapters return deterministic outcomes with scenario controls and never make external calls.
- **Security:** Mock local roles for demo; XSUAA descriptor and role collections prepared for Cloud Foundry. No secrets or real-system destinations.
- **Data flow:** UI5 -> CAP OData actions -> application services -> business rules + adapters -> CAP persistence -> audit/events. Invoice status dimensions are persisted independently; idempotency is enforced in backend transactions.

## Project structure proposal
```text
app/einvoicing/webapp/{controller,view,model,fragment,formatter,i18n,css}
db/{schema.cds,data/}
srv/{einvoicing-service.cds,einvoicing-service.js,adapters/{sap,peppol,esker,ai},services,rules,mocks,validation}
test/
reference/
```

## Milestones
1. Project setup, CDS data model, and fictional seeded demo data.
2. CAP OData actions, service orchestration, mock adapters, rules, and audit.
3. Dashboard and customer invoice workflows.
4. Supplier invoice workflows and exception management.
5. Offline AI assistant and configurable business rules.
6. Automated tests, repeatable demo reset/control panel, and documentation.
7. Cloud Foundry/MTA/XSUAA readiness and final local verification.

## Status
- [x] Requirements and starter project reviewed.
- [x] Architecture and implementation plan recorded.
- [x] Milestone 1 — schema and seeded data (CAP model, SQLite schema, 2 companies, 20 customers, 15 suppliers, 30 customer invoices, 20 supplier invoices, POs, clearing, scenarios, rules, audit seed).
- [x] Milestone 2 — services and mock adapters (CAP OData V4 actions, SAP/Peppol/Esker/AI adapters, backend eligibility/validation/idempotency and audit orchestration).
- [x] Milestone 3 — dashboard and outbound invoices (live database KPIs, status aggregates, worklist filters/actions, confirmation, independent payment refresh, assistant-side panel).
- [x] Milestone 4 — inbound invoices and exceptions (exclusive routing, SAP parking, exception actions/manual remarks, audit/readiness pages).
- [x] Milestone 5 — assistant and configuration (rule-based read-only query actions, prompt samples, editable rules, provider/payment/inbound/reset controls).
- [x] Milestone 6 — tests and documentation (7 CAP integration tests, local README, architecture record).
- [x] Milestone 7 — deployment readiness and demo journey verification (MTA/AppRouter/XSUAA artifacts; no cloud deployment; CAP build/tests successful; local app launched and browser verified dashboard/worklist rendering).

## Demo safety notes
- All names, UEN-like values, participant IDs, invoices, and references are fictional, illustrative data, not certified Peppol payloads or legal advice.
- All external systems and AI are simulated; no live integration or external LLM is used.
- The seeded SQLite database is temporary demo storage and is not suitable for production persistence.

## Verification results
- `npx cds compile db/schema.cds srv/einvoicing-service.cds --to json` — passed.
- JavaScript syntax checks for CAP service, seed service, AI adapter, and UI controllers — passed.
- `npm test` — 7 passed, 0 failed.
- `npm run build` — passed.
- Local CAP server — launched at `http://localhost:4004`; UI loaded at `/einvoicing/webapp/index.html`, dynamic 30/20 invoice dashboard verified in browser.
- No SAP BTP deployment or external integration was attempted.

## AI Assistant regression fix — 2026-12-21
- **Root cause:** `RuleBasedAiAdapter` used a broad `customer|participant|eligible` regex before generic invoice totals. “How many customer invoices are available?” matched the customer/eligibility branch and returned invoices requiring readiness review instead of the full outbound worklist. Its invoice-number matcher also accepted ordinary words after “invoice” (for example “available”), masking the intent-resolution problem as a single-invoice lookup.
- **Fix:** Replaced implicit first-match behavior with explicit invoice/scope/status intent classification. Total count/value requests, Peppol eligibility, transmission, delivery, payment, and supplier processing now use separate filters over current CAP database records. Added safe invoice identifier patterns, contextual outbound/inbound inference, concise summaries, and explicit clarification for ambiguous/mixed questions. Customer readiness questions query customer records. Payment and transmission remain separate. Assistant action remains read-only and within the authenticated CAP service.
- **Regression coverage:** Added tests for the reported query and paraphrases, 30/SGD 253,591.25 reconciliation with dashboard/worklist, independent eligibility/transmission/delivery/payment filters, clarification responses, and no mutations from assistant queries.
- **Result:** `npm test` — 11 passed, 0 failed.

## Runtime/browser verification follow-up — 2026-12-21
- **Actual runtime root cause:** The original defect had already been corrected in source, but the browser was still reaching an old CAP process. PID `21006` (parent `npm start`, PID `20978`) owned port 4004, had started at 13:00:42, and ran from this repository. The active source files `srv/adapters/ai/rule-based-ai-adapter.js` and `srv/einvoicing-service.js` were modified at 14:27:53. The process had loaded the earlier module into memory before those changes and continued returning the previous 8-row readiness result after Chrome refresh. This was not a generated `gen/` build: the process command was the project `node_modules/.bin/cds-serve` entrypoint.
- **Request trace:** Browser network inspection observed `POST http://localhost:4004/odata/v4/einvoicing/askAssistant` with exact JSON body `{"question":"How many customer invoices are available?"}`. The payload was correct; the stale server supplied the obsolete query behavior.
- **Restart:** Stopped stale PIDs 20978/21006. Started current workspace with `npm start` (including SQLite schema deploy). New port-4004 owner is PID `26397`, started at 14:35:13 from `/Users/vbrinda/Documents/Mark9-Projects/mark9-einvoicing-agent`; CAP logs confirm `srv/einvoicing-service.js` is the served implementation.
- **Live backend check:** Exact assistant question returned `count: 30`, `totalSGD: "253591.25"`, and text `30 customer invoices available; total gross value SGD 253591.25.`. Dashboard action returned customer total `30`, `253591.25`.
- **Browser acceptance:** Reloaded `http://localhost:4004/einvoicing/webapp/index.html`, submitted the exact question from the AI Assistant input, and captured both request and response. Rendered response was `30 customer invoices available; total gross value SGD 253591.25.`; dashboard tile showed `Total customer invoices / 30 / SGD 253,591.25` on the same page.
- No code/data hardcoding was introduced for this runtime correction. No unrelated modules or generated build artifacts were changed. The previously added intent classifier remains the fix; restarting the stale in-memory process activated it.

## Assistant intent/filter review — 2026-12-21
- **Root causes:** “How many invoices have been delivered?” had no explicit customer/supplier scope and delivery intent did not resolve the domain default, so it asked for clarification. “Pending transmission” matched the broad `sent` keyword but not a specific pending intent and was counted with the sent/attempted set (16), rather than using the dashboard’s pending states (14). Dashboard delivery count also used `transmissionStatus === 'Delivered'`, while the intended business measure is a delivery acknowledgement.
- **Fixes:** Added shared `customerInvoicePredicates` used by both dashboard KPIs and AI count queries; delivered now means `deliveryStatus === 'Acknowledged'`, pending transmission means `Not Sent` or `Ready to Send`, and sent/rejected/paid/overdue/eligibility use their explicit status dimensions. Reworked status phrase resolution for delivered, pending-to-send, and paraphrases; pending intent wins over broad sent words. Bare status and scope ambiguity now clarify; status measures without a direction default to the customer outbound process. Customer readiness queries continue to use customer records; supplier routing queries are constrained to explicit routing/processing language.
- **Regression coverage:** Added database- and KPI-reconciled count/value assertions for total, sent, delivered, paid, rejected, pending transmission, overdue, eligible, not registered, unsupported capability, not verified, verification unavailable, and partial payment; added paraphrases for delivered and pending, customer-level readiness, supplier routing, and clarification coverage.
- **Automated validation:** `npm test` — 13 passed, 0 failed. CDS compile, JavaScript syntax checks, and `npm run build` passed.
- **Runtime/browser validation:** Restarted CAP after the last source change; the new port-4004 process started at 15:02:28 from this workspace, run via local `npm start`; reset demo baseline from seeded SQLite data. Reloaded browser and submitted each question through the Assistant input, observing the outgoing JSON payload and OData response. Delivered: 8 / SGD 87,205.44 (dashboard 8 / SGD 87,205.44). Pending transmission: 14 / SGD 111,333.71 (dashboard 14 / SGD 111,333.71). Other checked live results match dashboard: total 30 / 253,591.25; sent 14 / 121,497.95; paid 4 / 47,601.94; rejected 2 / 6,765.63; overdue 4 / 33,522.40; eligible 22 / 200,538.77; not registered 2 / 8,765.23. All recognized these queries without clarification.
