sap.ui.define(["sap/ui/core/UIComponent", "sap/ui/model/json/JSONModel", "sap/ui/core/mvc/XMLView"], function (UIComponent, JSONModel, XMLView) {
  "use strict";
  return UIComponent.extend("mark9.einvoicing.Component", {
    metadata: { manifest: "json", interfaces: ["sap.ui.core.IAsyncContentCreation"] },
    init: function () {
      UIComponent.prototype.init.apply(this, arguments);
      this.setModel(new JSONModel({ user: "demo.admin", role: "Demo Administrator", assistantOpen: true }), "app");
      },
      createContent: function () {
        return XMLView.create({ id: "rootView", viewName: "mark9.einvoicing.view.App" });
    }
  });
});
