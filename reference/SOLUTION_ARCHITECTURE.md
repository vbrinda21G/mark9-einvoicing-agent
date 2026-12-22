# Mark9 E-Invoicing Demo — Solution Architecture

## Context and scope
A Phase 1, local-first executive demonstration of Singapore inbound/outbound e-invoicing. It uses fictional data and mock adapters only. There are no live SAP S/4HANA, Peppol, Esker, or AI services.

## Components
1. SAPUI5 freestyle MVC application (`app/einvoicing/webapp`) with XML views and an OData V4 CAP endpoint.
2. CAP service (`srv`) for business-facing entities and transactional actions.
3. CAP database model (`db/schema.cds`) for partners, invoices/items, payment and transmission/processing records, rules, exceptions, and audit.
4. Adapter interfaces with mock implementations and scenario configuration (`srv/adapters`). The service factory selects mock implementations now and provides a stable seam for future adapters.
5. SQLite local persistence, with CAP database abstraction retained for future HANA Cloud deployment.
6. MTA/XSUAA artifacts for Cloud Foundry readiness. The demo profile seeds the temporary SQLite DB at startup; single-instance only.

## Trust boundaries and controls
- Frontend never contacts third-party systems directly.
- Business validation, idempotency checks, routing, and audit are enforced in CAP, not only in UI controls.
- Unknown outbound submission outcomes are held and cannot be retried until reconciled.
- Outbound send requires eligibility + validation; accepted Peppol submissions cannot be resent.
- Inbound destination is exclusive (Esker or SAP parking) and cannot be independently submitted twice.
- Payment status is sourced only from mock SAP clearing data and remains separate from delivery.
- AI Assistant is read-only and rule-based; all mutations require explicit action confirmation.
- Local authentication is a mock role selection for demonstrations. Cloud Foundry uses XSUAA roles; demo credentials/secrets are not embedded.

## Logical flow
```text
SAPUI5 XML/MVC -> CAP OData V4 -> Application Services
                                    |-> Business Rules / Validation
                                    |-> Mock Adapter Factory (SAP / Peppol / Esker / AI)
                                    |-> CAP persistence (SQLite demo / HANA-ready abstraction)
                                    |-> Audit and integration event records
```

## Cloud Foundry constraints
The sample SQLite store is ephemeral and only acceptable for a single-instance, non-production demo. Restarts or rescheduling may lose data. Do not scale beyond one app instance. Production requires SAP HANA Cloud, durable backups/retention, operational monitoring, real identity and authorization review, certified provider integrations, and security/legal validation.
