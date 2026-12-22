sap.ui.define(["sap/ui/core/mvc/Controller", "sap/ui/model/json/JSONModel", "sap/m/MessageToast", "sap/m/MessageBox", "sap/m/Dialog", "sap/m/Button", "sap/m/Text", "sap/m/VBox", "sap/m/TextArea", "sap/m/Label"], function (Controller, JSONModel, MessageToast, MessageBox, Dialog, Button, Text, VBox, TextArea, Label) {
  "use strict";
  const base = "/odata/v4/einvoicing";
  const localAuth = () => ["localhost", "127.0.0.1"].includes(location.hostname) ? { Authorization: "Basic " + btoa("demo.admin:demo") } : {};
  const statuses = { Paid: "Success", Delivered: "Information", Submitted: "Information", Valid: "Success", Eligible: "Success", Processed: "Success", Parked: "Success", Rejected: "Error", Invalid: "Error", Failed: "Error", Overdue: "Error", "Outcome Unknown": "Warning", "Verification Unavailable": "Warning", "Not Registered": "None", "Unsupported Capability": "Warning", "Needs Review": "Warning", Pending: "Warning", "Not yet verified": "None", "Manually Handled": "Information" };
  const actionByText = {
    "Retrieve from SAP": "retrieveCustomerInvoices", "Check eligibility": "checkEligibility", Validate: "validateCustomerInvoices", "Send to Peppol": "transmitCustomerInvoices", "Refresh transmission": "refreshTransmissionStatus", "Refresh payment": "refreshPaymentStatus", "Reprocess eligible failures": "reprocessCustomerFailures",
    "Retrieve from Peppol": "retrieveSupplierInvoices", "Validate selected": "validateSupplierInvoices", "Process selected": "routeSupplierInvoices", "Refresh processing": "refreshSupplierProcessingStatus", "Reprocess failures": "reprocessSupplierFailures", "Verify selected": "verifyCustomers", "Verify all customers": "verifyCustomers"
  };
  const entityByScreen = { CustomerInvoices: "CustomerInvoices", SupplierInvoices: "SupplierInvoices", Readiness: "Customers", Exceptions: "ExceptionRecords", Audit: "AuditLogs", Rules: "BusinessRules" };
  const promptList = [
    "How many invoices have been sent to Peppol?", "Show all paid customer invoices.", "Which customer invoices are rejected and why?", "Is invoice 90000102 paid?", "What is the status of invoice 90000101?", "Show all overdue customer payments.", "Which customers are not registered in Peppol?", "Show supplier invoices sent to Esker.", "Show supplier invoices sent directly to SAP S/4HANA.", "Which supplier invoices are pending processing?", "Summarize sent, paid and rejected invoices.", "What corrective action is required for this rejected invoice?"
  ];
  return Controller.extend("mark9.einvoicing.controller.Screen", {
    onInit: function () {
      this._screen = this.getView().getViewName().split(".").pop();
      this.getView().setModel(new JSONModel({ rows: [] }), "work");
      this.getView().setModel(new JSONModel({ items: promptList.map(text => ({ text })) }), "prompts");
      this.getView().setModel(new JSONModel({ kpisOutbound: [], kpisInbound: [], customerStatuses: [], supplierRouting: [], trends: [], aging: [], rejectionReasons: [], recentActivity: [] }), "dash");
      this._load();
      sap.ui.getCore().getEventBus().subscribe("Mark9", "ScreenChanged", this._onScreenChanged, this);
      sap.ui.getCore().getEventBus().subscribe("Mark9", "ApplyKpiFilter", this._onKpiFilter, this);
    },
    onExit: function () {
      sap.ui.getCore().getEventBus().unsubscribe("Mark9", "ScreenChanged", this._onScreenChanged, this);
      sap.ui.getCore().getEventBus().unsubscribe("Mark9", "ApplyKpiFilter", this._onKpiFilter, this);
    },
    _onScreenChanged: function (_channel, _event, screen) { if (screen === this._screen) this._load(); },
    _request: async function (path, options = {}) {
      const response = await fetch(base + path, { ...options, headers: { ...localAuth(), "Content-Type": "application/json", ...(options.headers || {}) } });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error?.message || response.statusText || "Request failed");
      return body;
    },
    _load: async function () {
      try {
        if (this._screen === "Dashboard") return await this._loadDashboard();
        if (this._screen === "Assistant") return;
        let entity = entityByScreen[this._screen];
        if (!entity) return;
        const body = await this._request(`/${entity}?$top=1000&$orderby=createdAt desc`);
        let rows = body.value || [];
        if (this._screen === "CustomerInvoices") rows = await this._joinCustomers(rows);
        if (this._screen === "SupplierInvoices") rows = await this._joinSuppliers(rows);
        if (this._screen === "Readiness") rows = await this._enrichReadiness(rows);
        rows = rows.map(row => this._decorate(row));
        this._allRows = rows;
        this.getView().getModel("work").setProperty("/rows", rows);
      } catch (error) { MessageBox.error(`Unable to load ${this._screen}: ${error.message}`); }
    },
    _loadDashboard: async function () {
      const data = await this._request("/getDashboard()");
      const result = data.value || data;
      const colors = { green: "Good", blue: "Neutral", amber: "Critical", red: "Error", grey: "Neutral" };
      const kpis = (result.kpis || []).map(kpi => ({ ...kpi, tileColor: colors[kpi.color] || "Neutral", totalSGD: Number(kpi.totalSGD).toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }));
      const model = this.getView().getModel("dash");
      model.setData({ ...result, kpisOutbound: kpis.slice(0, 8), kpisInbound: kpis.slice(8), customerStatuses: JSON.parse(result.customerStatuses || "[]"), supplierRouting: JSON.parse(result.supplierRouting || "[]"), trends: JSON.parse(result.trends || "[]"), aging: JSON.parse(result.aging || "[]"), rejectionReasons: JSON.parse(result.rejectionReasons || "[]"), recentActivity: JSON.parse(result.recentActivity || "[]") });
    },
    _joinCustomers: async function (rows) {
      const response = await this._request("/Customers?$top=1000"); const map = Object.fromEntries((response.value || []).map(c => [c.ID, c]));
      return rows.map(row => { const customer = map[row.customer_ID] || {}; return { ...row, customerNumber: customer.customerNumber, customerName: customer.name, customerUen: customer.uen, participantID: customer.participantID }; });
    },
    _joinSuppliers: async function (rows) {
      const response = await this._request("/Suppliers?$top=1000"); const map = Object.fromEntries((response.value || []).map(c => [c.ID, c]));
      return rows.map(row => { const supplier = map[row.supplier_ID] || {}; return { ...row, supplierNumber: supplier.supplierNumber, supplierName: supplier.name, supplierUen: supplier.uen, participantID: supplier.participantID }; });
    },
    _enrichReadiness: async function (customers) {
      const invoices = await this._request("/CustomerInvoices?$top=1000"); const rows = invoices.value || [];
      return customers.map(customer => {
        const pending = rows.filter(invoice => invoice.customer_ID === customer.ID && ["Not Sent", "Ready to Send"].includes(invoice.transmissionStatus));
        return { ...customer, pendingCount: pending.length, pendingValue: pending.reduce((total, x) => total + Number(x.grossAmount || 0), 0).toLocaleString("en-SG", { minimumFractionDigits: 2 }), readinessState: statuses[customer.registrationStatus] || "None" };
      });
    },
    _decorate: function (row) {
      const decorated = { ...row };
      ["eligibilityStatus", "validationStatus", "transmissionStatus", "paymentStatus", "processingStatus", "currentStatus", "outcome", "registrationStatus"].forEach(field => { decorated[field.replace("Status", "State")] = statuses[row[field]] || "None"; });
      decorated.exceptionState = statuses[row.currentStatus] || "None";
      decorated.auditState = statuses[row.outcome] || "None";
      ["netAmount", "taxAmount", "grossAmount", "amountReceived", "outstandingAmount"].forEach(field => { if (row[field] != null) decorated[field] = Number(row[field]).toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); });
      return decorated;
    },
    _onKpiFilter: function (_channel, _event, code) {
      if (this._screen !== "CustomerInvoices" && this._screen !== "SupplierInvoices" && this._screen !== "Exceptions") return;
      const filters = {
        sent: row => ["Submitted", "Delivered", "Rejected", "Outcome Unknown"].includes(row.transmissionStatus),
        delivered: row => row.transmissionStatus === "Delivered",
        paid: row => row.paymentStatus === "Paid",
        rejected: row => row.transmissionStatus === "Rejected",
        pendingTransmission: row => ["Not Sent", "Ready to Send"].includes(row.transmissionStatus),
        overdue: row => row.paymentStatus === "Overdue",
        notRegistered: row => row.eligibilityStatus === "Not Registered",
        sentEsker: row => row.confirmedDestination === "Esker",
        sentSap: row => row.confirmedDestination === "SAP S/4HANA",
        supplierProcessed: row => ["Processed", "Parked"].includes(row.processingStatus),
        supplierPending: row => row.processingStatus === "Pending",
        exceptions: row => row.currentStatus === "Open"
      }[code];
      if (!filters) return;
      const rows = (this._allRows || []).filter(filters);
      this.getView().getModel("work").setProperty("/rows", rows);
    },
    _table: function () { return this.byId(({ CustomerInvoices: "invoiceTable", SupplierInvoices: "supplierTable", Readiness: "readinessTable", Exceptions: "exceptionTable", Rules: "rulesTable" })[this._screen]); },
    _selected: function () {
      const table = this._table(); if (!table) return [];
      const indices = table.getSelectedIndices ? table.getSelectedIndices() : [];
      return indices.map(index => table.getContextByIndex(index)?.getObject()).filter(Boolean);
    },
    _refresh: async function () { await this._load(); },
    onRefresh: function () { this._refresh().catch(error => MessageBox.error(error.message)); },
    onSearch: function (event) {
      const searchId = { CustomerInvoices: "invoiceSearch", SupplierInvoices: "supplierSearch", Readiness: "readinessSearch", Exceptions: "exceptionSearch", Audit: "auditSearch" }[this._screen];
      const query = String(this.byId(searchId)?.getValue() || "").toLowerCase();
      let rows = this._allRows || [];
      if (query) rows = rows.filter(row => Object.values(row).some(value => String(value ?? "").toLowerCase().includes(query)));
      if (this._screen === "CustomerInvoices") {
        const code = this.byId("companyFilter").getValue().trim(); if (code) rows = rows.filter(row => row.companyCode?.includes(code));
        const eligibility = this.byId("eligibilityFilter").getSelectedKey(); if (eligibility) rows = rows.filter(row => row.eligibilityStatus === eligibility);
        const transmission = this.byId("statusFilter").getSelectedKey(); if (transmission) rows = rows.filter(row => row.transmissionStatus === transmission);
        const payment = this.byId("paymentFilter").getSelectedKey(); if (payment) rows = rows.filter(row => row.paymentStatus === payment);
        const from = this.byId("dateFromFilter").getValue(); if (from) rows = rows.filter(row => row.invoiceDate >= from);
        const to = this.byId("dateToFilter").getValue(); if (to) rows = rows.filter(row => row.invoiceDate <= to);
      }
      if (this._screen === "SupplierInvoices") { const destination = this.byId("destinationFilter").getSelectedKey(); if (destination) rows = rows.filter(row => (row.confirmedDestination || "Unassigned") === destination); }
      this.getView().getModel("work").setProperty("/rows", rows);
    },
    onAction: async function (event) {
      const buttonText = event.getSource().getText(); let action = actionByText[buttonText];
      if (this._screen === "Exceptions") {
        const exception = this._selected()[0];
        if (!exception) return MessageToast.show("Select an exception first.");
        try {
          if (buttonText === "Revalidate") return await this.onRevalidateSelected(exception);
          if (buttonText === "Reprocess eligible failures") {
            if (exception.customerInvoice_ID) action = "reprocessCustomerFailures";
            else if (exception.supplierInvoice_ID) action = "reprocessSupplierFailures";
            else return MessageToast.show("This exception is not linked to a processable invoice.");
            const ids = JSON.stringify([exception.customerInvoice_ID || exception.supplierInvoice_ID]);
            const response = await this._request(`/${action}`, { method: "POST", body: JSON.stringify({ invoiceIDs: ids }) });
            MessageToast.show((response.value || response).message || "Reprocess completed.");
            return await this._refresh();
          }
        } catch (error) { return MessageBox.error(error.message); }
        return;
      }
      if (!action) return;
      const selected = this._selected();
      const all = buttonText === "Verify all customers";
      if (this._screen === "CustomerInvoices" && !["retrieveCustomerInvoices"].includes(action) && !selected.length) return MessageToast.show("Select one or more customer invoices first.");
      if (this._screen === "SupplierInvoices" && !["retrieveSupplierInvoices"].includes(action) && !selected.length) return MessageToast.show("Select one or more supplier invoices first.");
      if (this._screen === "Readiness" && !all && !selected.length) return MessageToast.show("Select one or more customers first.");
      const ids = selected.map(row => row.ID);
      const execute = async () => {
        try {
          let payload = {};
          if (["checkEligibility", "validateCustomerInvoices", "transmitCustomerInvoices", "refreshTransmissionStatus", "refreshPaymentStatus", "reprocessCustomerFailures", "validateSupplierInvoices", "refreshSupplierProcessingStatus", "reprocessSupplierFailures"].includes(action)) payload.invoiceIDs = JSON.stringify(ids);
          if (action === "verifyCustomers") payload.customerIDs = JSON.stringify(all ? [] : ids);
          if (action === "routeSupplierInvoices") { payload.invoiceIDs = JSON.stringify(ids); payload.destination = this.byId("routeDestination").getSelectedKey() || null; }
          if (action === "transmitCustomerInvoices") {
            const eligible = selected.filter(row => row.eligibilityStatus === "Eligible" && row.validationStatus === "Valid");
            const amount = eligible.reduce((sum, row) => sum + Number(row.grossAmount || 0), 0);
            const confirmed = await new Promise(resolve => MessageBox.confirm(`Selected: ${selected.length}\nEligible and validated: ${eligible.length}\nBlocked: ${selected.length - eligible.length}\nEligible transmission value: SGD ${amount.toFixed(2)}\n\nOnly valid, eligible invoices will be sent.`, { title: "Confirm Peppol submission", actions: [MessageBox.Action.CANCEL, MessageBox.Action.OK], emphasizedAction: MessageBox.Action.OK, onClose: actionName => resolve(actionName === MessageBox.Action.OK) }));
            if (!confirmed) return;
          }
          if (action === "routeSupplierInvoices") {
            const destination = payload.destination || "recommended destinations";
            const amount = selected.reduce((sum, row) => sum + Number(row.grossAmount || 0), 0);
            const confirmed = await new Promise(resolve => MessageBox.confirm(`Selected supplier invoices: ${selected.length}\nDestination: ${destination}\nGross value: SGD ${amount.toFixed(2)}\n\nEach invoice can be routed to only one destination. Direct SAP processing parks the invoice and does not post it.`, { title: "Confirm supplier invoice routing", actions: [MessageBox.Action.CANCEL, MessageBox.Action.OK], emphasizedAction: MessageBox.Action.OK, onClose: actionName => resolve(actionName === MessageBox.Action.OK) }));
            if (!confirmed) return;
          }
          const response = await this._request(`/${action}`, { method: "POST", body: JSON.stringify(payload) });
          const outcome = response.value || response;
          MessageToast.show(outcome.message || "Action completed.");
          await this._refresh();
        } catch (error) { MessageBox.error(error.message); }
      };
      if (action === "transmitCustomerInvoices" || action === "routeSupplierInvoices") await execute(); else await execute();
    },
    onKpiPress: function (event) {
      const target = event.getSource().data("code") || "customerTotal";
      const screen = target.startsWith("supplier") || target === "sentEsker" || target === "sentSap" ? "SupplierInvoices" : target === "exceptions" ? "Exceptions" : "CustomerInvoices";
      sap.ui.getCore().getEventBus().publish("Mark9", "NavigateWithKpi", screen, target);
    },
    onViewDetails: function (event) {
      const row = event.getSource().getBindingContext("work")?.getObject() || this._selected()[0];
      if (!row) return;
      const dialog = new Dialog({ title: `Invoice ${row.invoiceNumber}`, contentWidth: "42rem", content: [new VBox({ items: [new Text({ text: `Business partner: ${row.customerName || row.supplierName || row.businessPartner || "—"}` }), new Text({ text: `Gross amount: SGD ${row.grossAmount || "—"}` }), new Text({ text: `Transmission / processing: ${row.transmissionStatus || row.processingStatus || "—"}` }), new Text({ text: `Payment: ${row.paymentStatus || "Not applicable"}` }), new Text({ text: `Eligibility / validation: ${row.eligibilityStatus || "—"} / ${row.validationStatus || "—"}` }), new Text({ text: `Provider / message reference: ${row.providerReference || row.peppolMessageReference || "—"}` }), new Text({ text: `Rejection / exception: ${row.rejectionReason || row.errorDescription || "None recorded"}` }), new Text({ text: `Correlation ID: ${row.correlationID || "—"}` }), new Text({ text: "Illustrative demo payload only; not certified or legally compliant." }).addStyleClass("mutedText") ] })], beginButton: new Button({ text: "Close", press: () => dialog.close() }) });
      if (row.paymentStatus && row.paymentStatus !== "Paid") dialog.addButton(new Button({ text: "Simulate payment receipt", type: "Emphasized", press: async () => { try { await this._request("/simulatePayment", { method: "POST", body: JSON.stringify({ invoiceID: row.ID }) }); MessageToast.show("Payment staged in mock SAP clearing. Refresh payment status to apply."); dialog.close(); } catch (error) { MessageBox.error(error.message); } } }));
      dialog.open();
    },
    onExport: function () {
      const rows = this.getView().getModel("work").getProperty("/rows") || [];
      if (!rows.length) return MessageToast.show("No rows to export.");
      const headers = Object.keys(rows[0]); const csv = [headers.join(","), ...rows.map(row => headers.map(key => `"${String(row[key] ?? "").replaceAll('"', '""')}"`).join(","))].join("\n");
      const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); link.download = `${this._screen.toLowerCase()}-demo.csv`; link.click(); URL.revokeObjectURL(link.href);
    },
    onDownloadXml: function () {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<Invoice><ID>SUP-DEMO-700001</ID><DocumentCurrencyCode>SGD</DocumentCurrencyCode><TaxTotal>90.00</TaxTotal><LegalNote>Fictional demonstration payload only; not certified or legally compliant.</LegalNote></Invoice>`;
      const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([xml], { type: "application/xml" })); link.download = "sample-supplier-invoice-demo.xml"; link.click(); URL.revokeObjectURL(link.href);
    },
    onMarkHandled: async function () {
      const exception = this._selected()[0]; if (!exception) return MessageToast.show("Select an exception first.");
      const remarks = new TextArea({ width: "100%", rows: 4, placeholder: "Required: explain how this exception was handled." });
      const dialog = new Dialog({ title: "Mark exception as manually handled", content: [new VBox({ items: [new Label({ text: "Mandatory remarks" }), remarks] })], beginButton: new Button({ text: "Confirm", type: "Emphasized", press: async () => { if (!remarks.getValue().trim()) return MessageBox.warning("Remarks are mandatory."); try { const r = await this._request("/markExceptionHandled", { method: "POST", body: JSON.stringify({ exceptionID: exception.ID, remarks: remarks.getValue() }) }); MessageToast.show((r.value || r).message); dialog.close(); await this._refresh(); } catch (error) { MessageBox.error(error.message); } } }), endButton: new Button({ text: "Cancel", press: () => dialog.close() }) }); dialog.open();
    },
    onViewException: function (event) { const row = event.getSource().getBindingContext("work")?.getObject() || this._selected()[0]; if (row) MessageBox.information(`${row.errorDescription}\n\nRecommended: ${row.recommendation}\nRetries: ${row.retryHistory}\nStatus: ${row.currentStatus}`, { title: `${row.invoiceNumber} · ${row.category}` }); },
    onViewHistory: function () { sap.ui.getCore().getEventBus().publish("Mark9", "Navigate", "Audit"); },
    onAskAboutException: function () { const row = this._selected()[0]; sap.ui.getCore().getEventBus().publish("Mark9", "OpenAssistantQuestion", row ? `What corrective action is required for invoice ${row.invoiceNumber}?` : "Which customer invoices are rejected and why?"); },
    onRevalidateSelected: async function (exception) { const response = await this._request("/revalidateException", { method: "POST", body: JSON.stringify({ exceptionID: exception.ID }) }); MessageToast.show((response.value || response).message); await this._refresh(); },
    onChoosePrompt: function (event) { sap.ui.getCore().getEventBus().publish("Mark9", "OpenAssistantQuestion", event.getSource().getText()); },
    onSetScenario: async function () { try { const scenario = this.byId("scenarioSelect").getSelectedKey(); const r = await this._request("/setDemoScenario", { method: "POST", body: JSON.stringify({ scenario }) }); MessageToast.show((r.value || r).message); } catch (error) { MessageBox.error(error.message); } },
    onSimulateIncoming: async function () { try { const r = await this._request("/simulateIncomingInvoices", { method: "POST", body: "{}" }); MessageToast.show((r.value || r).message); await this._refresh(); } catch (error) { MessageBox.error(error.message); } },
    onResetDemo: function () { MessageBox.confirm("Reset all demo records to the original fictional baseline? This cannot be undone.", { title: "Reset demo data", actions: [MessageBox.Action.CANCEL, MessageBox.Action.OK], emphasizedAction: MessageBox.Action.OK, onClose: async action => { if (action !== MessageBox.Action.OK) return; try { const r = await this._request("/resetDemoData", { method: "POST", body: "{}" }); MessageToast.show((r.value || r).message); await this._load(); } catch (error) { MessageBox.error(error.message); } } }); },
    onSaveRule: async function () { const rule = this._selected()[0]; if (!rule) return MessageToast.show("Select a business rule first."); try { const r = await this._request("/updateBusinessRule", { method: "POST", body: JSON.stringify({ ruleID: rule.ID, enabled: rule.enabled, destination: rule.destination || null }) }); MessageToast.show((r.value || r).message); await this._load(); } catch (error) { MessageBox.error(error.message); } }
  });
});
