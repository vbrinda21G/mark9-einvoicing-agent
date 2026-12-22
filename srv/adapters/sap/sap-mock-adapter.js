export class SapMockAdapter {
  async getCustomerInvoices() { return { outcome: 'success', invoices: [] }; }
  async getCustomerMasterData(customer) { return customer; }
  async getSupplierMasterData(supplier) { return supplier; }
  async getPurchaseOrder(po) { return { found: Boolean(po), poNumber: po }; }
  async getPaymentStatus(invoice) {
    return { amountReceived: invoice.demoPaymentAmount ?? invoice.amountReceived, clearingDocument: invoice.demoClearingDocument ?? invoice.clearingDocument, paymentDate: invoice.demoPaymentDate ?? invoice.paymentDate };
  }
  async parkSupplierInvoice(invoice) { return { outcome: invoice.demoScenario === 'sap-failure' ? 'failed' : 'success', reference: `SAP-PARK-${invoice.invoiceNumber}`, status: invoice.demoScenario === 'sap-failure' ? 'Failed' : 'Parked' }; }
  async getSupplierInvoiceStatus(record) { return { status: record.status === 'Submitted' ? 'Parked' : record.status }; }
}
