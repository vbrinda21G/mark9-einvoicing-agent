export class EskerMockAdapter {
  async submitSupplierInvoice(invoice) {
    if (invoice.demoScenario === 'esker-failure') return { outcome: 'failed', status: 'Failed', message: 'Simulated Esker intake failure.' };
    return { outcome: 'success', status: 'Submitted', reference: `ESK-${invoice.invoiceNumber}` };
  }
  async getProcessingStatus(record) { return { status: record.status === 'Submitted' ? 'Processed' : record.status }; }
}
