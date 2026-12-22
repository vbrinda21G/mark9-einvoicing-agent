sap.ui.define(["sap/ui/core/mvc/Controller", "sap/ui/core/mvc/XMLView", "sap/m/MessageToast", "sap/m/MessageStrip", "sap/m/Text", "sap/m/VBox", "sap/m/Button", "sap/ui/core/CustomData"], function (Controller, XMLView, MessageToast, MessageStrip, Text, VBox, Button, CustomData) {
  "use strict";
  const base = "/odata/v4/einvoicing";
  const localAuth = () => ["localhost", "127.0.0.1"].includes(location.hostname) ? { Authorization: "Basic " + btoa("demo.admin:demo") } : {};
  const screens = { Dashboard: "Dashboard", CustomerInvoices: "CustomerInvoices", SupplierInvoices: "SupplierInvoices", Readiness: "Readiness", Exceptions: "Exceptions", Audit: "Audit", Rules: "Rules", Assistant: "Assistant" };
  return Controller.extend("mark9.einvoicing.controller.App", {
    onInit: function () {
      if (window.innerWidth < 900) this.byId("assistantPanel").setVisible(false);
      this._loadScreen("Dashboard");
      sap.ui.getCore().getEventBus().subscribe("Mark9", "Navigate", this._onNavigate, this);
      sap.ui.getCore().getEventBus().subscribe("Mark9", "NavigateWithKpi", this._onNavigateWithKpi, this);
      sap.ui.getCore().getEventBus().subscribe("Mark9", "OpenAssistantQuestion", this._onAssistantQuestion, this);
    },
    onExit: function () {
      sap.ui.getCore().getEventBus().unsubscribe("Mark9", "Navigate", this._onNavigate, this);
      sap.ui.getCore().getEventBus().unsubscribe("Mark9", "NavigateWithKpi", this._onNavigateWithKpi, this);
      sap.ui.getCore().getEventBus().unsubscribe("Mark9", "OpenAssistantQuestion", this._onAssistantQuestion, this);
    },
    _onNavigate: function (_channel, _event, screen) { this._loadScreen(screens[screen] ? screen : "CustomerInvoices"); },
    _onNavigateWithKpi: function (_channel, _event, screen, code) {
      this._loadScreen(screens[screen] ? screen : "CustomerInvoices").then(() => sap.ui.getCore().getEventBus().publish("Mark9", "ApplyKpiFilter", code));
    },
    _onAssistantQuestion: function (_channel, _event, question) {
      this.byId("assistantPanel").setVisible(true);
      this.byId("assistantInput").setValue(question || "");
      if (question) this.onAskAssistant();
    },
    onNavigationSelect: function (event) { this._loadScreen(event.getParameter("item").getKey()); },
    onToggleSide: function () { this.byId("toolPage").setSideExpanded(!this.byId("toolPage").getSideExpanded()); },
    onToggleAssistant: function () { const panel = this.byId("assistantPanel"); panel.setVisible(!panel.getVisible()); },
    _loadScreen: async function (name) {
      const container = this.byId("mainApp");
      const existing = this._screenViews || (this._screenViews = {});
      if (!existing[name]) {
        existing[name] = await XMLView.create({ viewName: "mark9.einvoicing.view." + name });
        container.addPage(existing[name]);
      }
      container.to(existing[name].getId());
      sap.ui.getCore().getEventBus().publish("Mark9", "ScreenChanged", name);
    },
    _fetch: async function (path, options = {}) {
      const response = await fetch(base + path, { ...options, headers: { ...localAuth(), "Content-Type": "application/json", ...(options.headers || {}) } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message || response.statusText || "Request failed");
      return data;
    },
    onAskAssistant: async function () {
      const input = this.byId("assistantInput"); const question = input.getValue().trim();
      if (!question) return;
      this._appendChat("You", question, "userChatBubble"); input.setValue("");
      try {
        const response = await this._fetch("/askAssistant", { method: "POST", body: JSON.stringify({ question }) });
        const answer = response.value || response;
        this._appendChat("Offline Assistant", answer.text || "No response available.", "assistantChatBubble");
        const refs = JSON.parse(answer.references || "[]");
        refs.slice(0, 5).forEach(ref => {
          const button = new Button({ text: `${ref.invoiceNumber} · ${ref.status}`, type: "Transparent", press: () => { this._loadScreen(ref.direction === "Inbound" ? "SupplierInvoices" : "CustomerInvoices"); } });
          this.byId("chatHistory").addItem(button);
        });
      } catch (error) { this._appendChat("Assistant unavailable", error.message, "errorChatBubble"); }
    },
    _appendChat: function (speaker, text, style) {
      this.byId("chatHistory").addItem(new VBox({ items: [new Text({ text: speaker, wrapping: true }).addStyleClass("chatSpeaker"), new Text({ text, wrapping: true }).addStyleClass(style)] }));
    },
    onSamplePrompt: function (event) { this.byId("assistantInput").setValue(event.getSource().getText()); this.onAskAssistant(); }
  });
});
