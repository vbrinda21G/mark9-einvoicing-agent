
Act as a senior SAP BTP solution architect, full-stack developer, UI/UX designer and QA engineer.

Develop a working, enterprise-grade application called:

Mark9 Electronic Invoice Management Agent

The application is intended for a Singapore enterprise customer, supporting inbound and outbound electronic invoicing through the Peppol network.

IMPORTANT – DEVELOPMENT SCOPE

This is Phase 1: Demo Application Development.

The application must:

1. Run locally from Visual Studio Code.
2. Use realistic fictional demonstration data.
3. Be fully interactive and suitable for an executive customer demonstration.
4. Be architecturally ready for deployment to SAP BTP Cloud Foundry runtime.
5. Be designed for future integration with SAP S/4HANA, Esker and an approved PEPPOL Service Provider.

DO NOT implement live integrations in this phase.

DO NOT require actual SAP S/4HANA connectivity, PEPPOL credentials, Esker connectivity, SAP AI Core or external LLM services.

All external system interactions must be simulated through backend mock services.

==================================================
1. TECHNOLOGY STACK
==================================================

Use the following technology stack:

Frontend:
- SAPUI5 freestyle application using XML Views and MVC architecture
- SAP Fiori design principles
- Responsive desktop and tablet layouts
- Enterprise-grade, professional visual design
- SAPUI5 charts, tables and status indicators where appropriate
- Mark9 branding using professional blue, green and white colors

Backend:
- SAP Cloud Application Programming Model (CAP)
- Node.js and TypeScript or JavaScript
- CDS data models
- OData V4 services
- Custom CAP service actions for invoice processing

Database:
- SQLite for local demonstration
- Preloaded demonstration data
- Use CAP-compatible database abstractions
- Maintain compatibility with future SAP HANA Cloud deployment

For the Cloud Foundry demo, support a single-instance deployment with a seeded, temporary demo database. Explicitly document that the demo database is not intended for production persistence.

Authentication:
- Mock authentication for local development
- Prepare SAP Authorization and Trust Management (XSUAA) configuration for authenticated Cloud Foundry deployment
- Role-based authorization architecture

Deployment:
- SAP BTP Cloud Foundry runtime
- Generate an MTA deployment descriptor
- Include xs-security.json where applicable
- Include all necessary build and deployment configuration
- Provide a README with local execution and Cloud Foundry deployment instructions

Do not deploy to any actual SAP BTP account unless explicitly instructed.

==================================================
2. APPLICATION NAVIGATION
==================================================

Create the following application modules:

1. Executive Dashboard
2. Customer Invoices
3. Supplier Invoices
4. Customer Peppol Readiness
5. Exception Management
6. Transaction Audit Trail
7. Business Rules and Configuration
8. AI Invoice Assistant

The AI Assistant must also be accessible from a persistent collapsible side panel throughout the application.

==================================================
3. EXECUTIVE DASHBOARD
==================================================

Create an executive dashboard with interactive KPI tiles at the top.

Customer Invoice KPIs:

- Total customer invoices
- Invoices sent to Peppol
- Delivered invoices
- Paid invoices
- Rejected invoices
- Pending transmission
- Overdue payments
- Customers not registered in Peppol

Supplier Invoice KPIs:

- Total received invoices
- Invoices sent to Esker
- Invoices sent to SAP S/4HANA
- Successfully processed invoices
- Pending processing
- Exceptions

Each KPI tile must display:

- Number of invoices
- Total invoice value in SGD
- Appropriate status color
- Clickable navigation to the corresponding filtered worklist

Use:

Green: Successfully processed or paid
Blue: Submitted or delivered
Amber: Pending or requires attention
Red: Rejected or failed
Grey: Not verified or not processed

Additional dashboard visualizations:

- Customer invoice status distribution
- Supplier invoice routing distribution
- Invoice processing trend
- Outstanding invoice aging
- Rejection reasons
- Recent transaction activity

All dashboard values must be dynamically calculated from the backend database.

Do not hardcode the KPI counts.

Clearly explain that the sent count can overlap with paid or subsequently rejected invoices.

==================================================
4. CUSTOMER INVOICE MANAGEMENT – OUTBOUND
==================================================

Develop a customer invoice worklist containing invoices retrieved from a simulated SAP S/4HANA system.

Display the following fields:

- Selection checkbox
- Company code
- Invoice number
- Invoice date
- Customer number
- Customer name
- Customer UEN
- Peppol Participant ID
- Invoice currency
- Net amount
- Tax amount
- Gross invoice amount
- Payment due date
- Peppol eligibility status
- Invoice validation status
- Transmission status
- Payment status
- Provider transaction reference
- Last updated timestamp

Provide search and filters by:

- Company code
- Customer
- Invoice number
- Date range
- Eligibility status
- Transmission status
- Payment status

Provide the following actions:

1. Retrieve Invoices from SAP
2. Check Peppol Eligibility
3. Validate Invoices
4. Send to Peppol
5. Refresh Transmission Status
6. Refresh Payment Status
7. View Invoice Details
8. Reprocess Eligible Failed Invoices
9. Export Results

Allow individual and multiple invoice selection.

Implement the following simulated process:

Step 1:
Retrieve customer invoices from the mock SAP S/4HANA service.

Step 2:
Allow users to select one or multiple invoices.

Step 3:
Check whether the customer is registered and supports the required invoice document capability through the mock PEPPOL Service Provider.

Possible eligibility results:

- Not Verified
- Eligible
- Not Registered
- Unsupported Capability
- Verification Unavailable

Step 4:
Validate eligible invoice data.

Step 5:
Display a confirmation dialog showing selected invoices, eligible invoices, blocked invoices and total transmission value in SGD.

Step 6:
Transmit only eligible and validated invoices to the mock PEPPOL Service Provider.

Step 7:
Generate a simulated provider transaction reference for every accepted submission.

Step 8:
Update transmission and delivery acknowledgement statuses through the simulated status refresh.

Prevent duplicate invoice transmission.

An invoice already accepted by the PEPPOL Service Provider must not be resent independently.

==================================================
5. CUSTOMER INVOICE PAYMENT STATUS
==================================================

Maintain payment status independently from Peppol transmission status.

Transmission statuses:

- Not Sent
- Ready to Send
- Submitted
- Delivered
- Rejected
- Transmission Failed
- Outcome Unknown

Payment statuses:

- Unpaid
- Partially Paid
- Paid
- Overdue

Payment status must come from the simulated SAP S/4HANA accounts receivable clearing records.

Do not mark an invoice as paid merely because it has been delivered through Peppol.

Maintain:

- Invoice amount
- Amount received
- Outstanding amount
- Payment date
- SAP clearing document reference
- Payment due date

The Refresh Payment Status action should update payment information from the mock SAP S/4HANA service.

Include a demonstration scenario where an unpaid invoice becomes paid after refreshing the payment status.

==================================================
6. SUPPLIER INVOICE MANAGEMENT – INBOUND
==================================================

Develop a supplier invoice worklist displaying invoices received from the mock PEPPOL Service Provider.

Display:

- Selection checkbox
- Supplier invoice number
- Supplier number
- Supplier name
- Supplier UEN
- Supplier Peppol Participant ID
- Buyer legal entity
- Company code
- Invoice date
- Received date
- Purchase order number
- Invoice type – PO or Non-PO
- Net amount
- Tax amount
- Gross amount in SGD
- Validation status
- Recommended processing destination
- Confirmed processing destination
- Processing status
- Peppol message reference
- Esker reference
- SAP invoice document reference

Provide the following actions:

1. Retrieve Invoices from PEPPOL Service Provider
2. View Invoice Details
3. Validate Supplier Invoice
4. Select Processing Destination
5. Send to Esker
6. Send to SAP S/4HANA
7. Process Selected Invoices
8. Refresh Processing Status
9. Reprocess Eligible Failed Invoices
10. Download Sample Invoice XML

Implement the following simulated process:

- Retrieve incoming supplier invoices.
- Parse simulated electronic invoice payloads.
- Identify supplier and receiving company code.
- Validate supplier information and purchase order reference.
- Determine recommended processing destination using configurable business rules.
- Allow authorized users to override the destination before submission.
- Route selected invoices to Esker or SAP S/4HANA.
- Generate corresponding simulated processing references.
- Update downstream processing statuses.

For direct SAP processing, simulate invoice parking rather than automatic financial posting.

Do not allow the same invoice to be independently submitted to both Esker and SAP S/4HANA.

==================================================
7. CUSTOMER PEPPOL READINESS
==================================================

Develop a customer readiness dashboard containing:

- Customer number
- Customer name
- UEN
- Peppol Participant ID
- Registration status
- Supported invoice capability
- Last verification date
- Number of pending invoices
- Total pending invoice value in SGD

Allow individual and bulk customer verification.

Display distinctions between:

- Registered and eligible
- Registered but unsupported document capability
- Not registered
- Not yet verified
- Verification unavailable
- Ambiguous or missing participant mapping

Include realistic simulation scenarios for all of the above.

==================================================
8. EXCEPTION MANAGEMENT
==================================================

Develop a centralized exception management worklist for inbound and outbound invoices.

Support the following exception scenarios:

- Customer not registered in Peppol
- Missing or ambiguous customer identifier
- Unsupported document capability
- Invoice validation failure
- Provider rejection
- Provider connectivity failure
- Duplicate invoice
- Missing supplier master mapping
- Invalid purchase order reference
- Esker processing failure
- SAP processing failure
- Unknown transmission outcome

Display:

- Invoice number
- Business partner
- Exception category
- Error description
- Recommended resolution
- Responsible role
- Failed timestamp
- Retry history
- Current status

Provide the following actions:

- View Error Details
- Revalidate
- Reprocess Eligible Failures
- Mark as Manually Handled
- View Transaction History
- Ask AI Assistant

Require mandatory remarks for manual handling.

Prevent retries when previous submission outcomes remain unknown.

==================================================
9. AI INVOICE ASSISTANT
==================================================

Develop an interactive conversational AI Assistant within the application.

For Phase 1, implement a rule-based natural language query engine in the CAP backend.

Do not make any external LLM API calls.

The assistant must dynamically query the current invoice database and respond based on actual demonstration data.

Do not hardcode responses or KPI values.

Support questions related to:

- Invoice transmission status
- Invoice payment status
- Invoice rejection status
- Customer Peppol eligibility
- Supplier invoice processing status
- Invoice routing
- Outstanding payments
- Overdue invoices
- Rejection reasons
- Recommended corrective actions
- Invoice summaries by company code or customer

Provide clickable sample prompts:

1. How many invoices have been sent to Peppol?
2. Show all paid customer invoices.
3. Which customer invoices are rejected and why?
4. Is invoice 90000102 paid?
5. What is the status of invoice 90000101?
6. Show all overdue customer payments.
7. Which customers are not registered in Peppol?
8. Show supplier invoices sent to Esker.
9. Show supplier invoices sent directly to SAP S/4HANA.
10. Which supplier invoices are pending processing?
11. Summarize sent, paid and rejected invoices.
12. What corrective action is required for this rejected invoice?

The assistant must:

- Understand invoice numbers, customer names, supplier names and company codes.
- Return invoice counts and amounts in SGD.
- Display supporting invoice references.
- Provide interactive links to invoice details.
- Explain the difference between submitted, delivered and paid.
- Provide recommendations for exception resolution.
- Reflect changes immediately after simulated transactions.
- Clearly state when a requested invoice or information is unavailable.

The assistant must be read-only.

All transaction-changing activities require explicit user confirmation through the application.

Design an AI service abstraction that can later be replaced with SAP AI Core, generative AI hub or a pro-code AI agent using SAP Cloud SDK for AI.

Clearly identify the current AI Assistant as an offline simulation.

==================================================
10. BACKEND DATA MODEL
==================================================

Create CDS entities for the following business objects:

- Companies
- Customers
- Suppliers
- PeppolParticipants
- CustomerInvoices
- CustomerInvoiceItems
- SupplierInvoices
- SupplierInvoiceItems
- PurchaseOrders
- PaymentRecords
- TransmissionRecords
- ProcessingRecords
- InvoiceAttachments
- EligibilityChecks
- BusinessRules
- ExceptionRecords
- AuditLogs
- IntegrationEvents
- DemoConfiguration

Define proper entity relationships, compositions, associations and primary keys.

Maintain separate data fields for:

- Eligibility status
- Validation status
- Transmission status
- Delivery status
- Payment status
- Destination processing status

Maintain unique correlation IDs and idempotency keys.

Use appropriate CDS data types for amounts and currencies.

Do not use floating-point arithmetic for financial totals.

Maintain created-by, created-at, modified-by and modified-at fields where appropriate.

==================================================
11. MOCK INTEGRATION ARCHITECTURE
==================================================

Implement separate adapter interfaces for each external system.

A. SAP S/4HANA Adapter

Methods:

- getCustomerInvoices()
- getCustomerMasterData()
- getSupplierMasterData()
- getPurchaseOrder()
- getPaymentStatus()
- parkSupplierInvoice()
- getSupplierInvoiceStatus()

B. PEPPOL Service Provider Adapter

Methods:

- verifyParticipant()
- verifyDocumentCapability()
- validateInvoicePayload()
- submitInvoice()
- getTransmissionStatus()
- receiveSupplierInvoices()
- getMessageDetails()

C. Esker Adapter

Methods:

- submitSupplierInvoice()
- getProcessingStatus()

D. AI Assistant Adapter

Methods:

- processNaturalLanguageQuery()
- retrieveInvoiceContext()
- summarizeInvoiceStatus()
- recommendExceptionResolution()

For Phase 1, implement mock versions of all adapters.

Mock services must support:

- Successful responses
- Business validation errors
- Rejections
- Timeout or unknown outcomes
- Duplicate responses
- Status updates

Use dependency injection or a service factory so that actual integrations can later replace the mock implementations without redesigning the frontend or business logic.

Separate integration logic from CAP business services.

==================================================
12. BUSINESS RULE ENGINE
==================================================

Create configurable demonstration business rules.

Examples:

Rule 1:
Only Peppol-eligible customer invoices can be transmitted.

Rule 2:
Only validated invoices can be submitted.

Rule 3:
Company code 1000 routes supplier invoices to Esker by default.

Rule 4:
Company code 2000 routes supplier invoices to SAP S/4HANA by default.

Rule 5:
Supplier invoices with missing or invalid purchase order references require review where a PO is mandatory.

Rule 6:
Duplicate invoices must be blocked.

Rule 7:
Rejected invoices require resolution before safe reprocessing.

Rule 8:
Payment status must be determined from SAP clearing records.

Rule 9:
Invoices successfully routed to one destination must not be submitted independently to another destination.

Allow administrators to maintain routing rules through the configuration screen.

==================================================
13. SINGAPORE DEMONSTRATION DATA
==================================================

Generate a comprehensive fictional sample dataset for a Singapore enterprise.

Country: Singapore
Currency: SGD
Timezone: Asia/Singapore

Include:

- 2 company codes
- At least 20 customers
- At least 15 suppliers
- At least 30 customer invoices
- At least 20 supplier invoices
- Multiple purchase orders
- Customer payment clearing records
- Peppol verification results
- Transaction and exception history

Use fictional Singapore company names, such as:

- Merlion Industrial Supplies Pte. Ltd.
- Straits Digital Services Pte. Ltd.
- Pacific Harbour Trading Pte. Ltd.
- Jurong Business Systems Pte. Ltd.
- Marina Facilities Pte. Ltd.
- Tuas Logistics Pte. Ltd.

Use explicitly fictional UENs and demonstration participant IDs.

Include sample invoices covering:

- Successfully sent
- Delivered but unpaid
- Fully paid
- Partially paid
- Overdue
- Rejected
- Not registered in Peppol
- Ready to transmit
- Not yet verified
- Successfully routed to Esker
- Successfully routed to SAP S/4HANA
- Duplicate invoice exceptions
- Supplier mapping failures

Use realistic SGD invoice amounts and internally consistent illustrative tax calculations.

Do not claim that the sample payloads or identifiers are certified or legally compliant.

==================================================
14. USER EXPERIENCE REQUIREMENTS
==================================================

Create a professional enterprise application suitable for CFOs, Finance Managers, Accounts Receivable and Accounts Payable teams.

Design requirements:

- Clean dashboard with large KPI values
- Clear inbound and outbound worklists
- Semantic status colors
- Interactive charts
- Searchable invoice tables
- Bulk invoice selection
- Confirmation dialogs before transmission
- Detailed invoice object pages
- Invoice timeline and audit history
- Human-readable electronic invoice preview
- Collapsible AI Assistant side panel
- Responsive layout for desktop and tablet
- Loading indicators for simulated integrations
- Clear success and error notifications
- Accessible keyboard navigation
- Consistent formatting of SGD amounts

Avoid unnecessary marketing text.

Prioritize an operational enterprise application experience.

==================================================
15. DEMO CONTROL PANEL
==================================================

Provide a dedicated demonstration configuration feature.

Allow the demonstrator to:

- Reset all sample data
- Simulate provider success
- Simulate provider rejection
- Simulate connectivity failure
- Simulate payment receipt
- Simulate new incoming supplier invoices
- Simulate Esker processing completion
- Simulate SAP invoice parking completion

Maintain audit records of simulated events.

Ensure the demonstrator can repeat the complete scenario during multiple customer meetings.

==================================================
16. PROJECT STRUCTURE
==================================================

Maintain a clean, modular project structure:

app/
  einvoicing/
    webapp/
      controller/
      view/
      model/
      fragment/
      formatter/
      i18n/
      css/

db/
  schema.cds
  data/

srv/
  einvoicing-service.cds
  einvoicing-service.js
  adapters/
    sap/
    peppol/
    esker/
    ai/
  services/
  rules/
  validation/
  mocks/

test/

reference/

package.json
mta.yaml
xs-security.json
README.md

Use appropriate SAP CAP project conventions.

Keep components reusable and maintainable.

Do not put all application code into a single file.

==================================================
17. TESTING AND QUALITY ASSURANCE
==================================================

Create automated backend and frontend tests for:

- Customer invoice retrieval
- Bulk Peppol eligibility verification
- Invoice validation
- Successful outbound submission
- Blocked ineligible invoice submission
- Duplicate transmission prevention
- Transmission status refresh
- Payment status refresh
- Incoming supplier invoice retrieval
- Supplier invoice validation
- Esker routing
- SAP S/4HANA routing
- Duplicate supplier invoice processing prevention
- Exception management
- Safe reprocessing
- AI Assistant queries
- Dashboard KPI reconciliation
- Demo data reset

Validate that AI Assistant responses reflect the current database state.

Validate that all dashboard KPI counts reconcile with the underlying worklists.

Use appropriate error handling, authorization checks and backend validation.

Do not rely solely on frontend controls to prevent duplicate processing.

==================================================
18. LOCAL EXECUTION
==================================================

Provide all required package dependencies and scripts.

Develop a local execution process using:

- npm install
- npm run setup
- npm start
- npm test

Configure the project so the developer can launch the CAP application and frontend from Visual Studio Code.

Document:

- Required Node.js version
- Required SAP CAP development tools
- Database initialization
- Sample data loading
- Local application URL
- Mock user accounts and roles
- How to run tests
- How to reset the application
- Any required SAPUI5 resource setup

Make the local application self-contained after dependencies and UI resources have been installed.

==================================================
19. SAP BTP CLOUD FOUNDRY READINESS
==================================================

Prepare the project for deployment to SAP BTP Cloud Foundry runtime.

Generate:

- Cloud Foundry build configuration
- MTA deployment descriptor
- Application routing configuration
- XSUAA security configuration
- Environment-specific configuration profiles
- Application startup configuration
- Production build scripts
- Deployment instructions

The Cloud Foundry configuration must use the same simulated integration adapters.

No S/4HANA destination or PEPPOL Service Provider credentials should be required for the demo deployment.

Clearly distinguish demo-only temporary database storage from future persistent production storage using SAP HANA Cloud.

Do not embed credentials, API keys or secrets in source code.

Document prerequisite SAP BTP entitlements and service instances.

==================================================
20. EXPECTED DELIVERABLES
==================================================

Deliver a complete working source-code repository with:

1. SAPUI5 frontend application.
2. SAP CAP backend application.
3. CDS database models.
4. Seeded demonstration data.
5. Mock integration adapters.
6. Dynamic executive dashboard.
7. Customer invoice worklist.
8. Supplier invoice worklist.
9. Peppol readiness dashboard.
10. Exception management.
11. Conversational AI Assistant simulation.
12. Business rules configuration.
13. Transaction audit trail.
14. Demo control panel.
15. Automated tests.
16. README and architecture documentation.
17. SAP BTP Cloud Foundry deployment configuration.

Do not stop at creating UI mockups.

Implement the end-to-end application, including the database, backend services, frontend screens and simulated business transactions.

==================================================
21. DEVELOPMENT APPROACH
==================================================

Before beginning development:

1. Review the FRD and existing HTML demo in the reference folder, if available.
2. Create a detailed implementation plan.
3. Create the proposed solution architecture and project structure.
4. Identify the CAP entities and services.
5. Identify the required UI screens and business flows.

Then proceed with implementation:

Milestone 1:
Project setup, CDS models and demonstration data.

Milestone 2:
CAP services and mock integration adapters.

Milestone 3:
Executive dashboard and customer invoice management.

Milestone 4:
Supplier invoice management and exception handling.

Milestone 5:
AI Assistant and business rules configuration.

Milestone 6:
Testing, demo reset functionality and documentation.

Milestone 7:
SAP BTP Cloud Foundry deployment readiness.

After each milestone:

- Build the application.
- Run relevant tests.
- Fix errors before proceeding.
- Maintain implementation progress in DEVELOPMENT_PROGRESS.md.

At the end, launch the application locally and verify the complete executive demonstration journey.

Do not connect to any actual external systems during this phase.
