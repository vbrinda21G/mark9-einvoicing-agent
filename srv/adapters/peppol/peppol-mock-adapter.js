export class PeppolMockAdapter {
  async verifyParticipant(customer) {
    if (customer.participantMapping === 'Ambiguous' || customer.participantMapping === 'Missing') return { status: 'Ambiguous mapping', message: 'Participant mapping requires master-data review.' };
    if (customer.demoScenario === 'verification-unavailable' || customer.registrationStatus === 'Verification Unavailable') return { status: 'Verification Unavailable', message: 'Mock provider verification timed out.' };
    if (customer.registrationStatus === 'Not Registered') return { status: 'Not Registered', message: 'No active participant registration found.' };
    if (customer.documentCapability === 'Unsupported') return { status: 'Unsupported Capability', message: 'Required invoice document capability is not registered.' };
    return { status: 'Eligible', message: 'Participant and invoice capability verified.' };
  }
  async verifyDocumentCapability(customer) { return customer.documentCapability !== 'Unsupported'; }
  async validateInvoicePayload(invoice) { return invoice.demoScenario === 'validation-error' ? { valid: false, message: 'Tax amount does not reconcile with invoice lines.' } : { valid: true, message: 'Payload validation passed.' }; }
  async submitInvoice(invoice, scenario = 'success') {
    if (invoice.transmissionStatus !== 'Not Sent' && invoice.transmissionStatus !== 'Ready to Send' && invoice.transmissionStatus !== 'Transmission Failed' && invoice.transmissionStatus !== 'Rejected') return { outcome: 'duplicate', status: invoice.transmissionStatus };
    if (scenario === 'connectivity-failure') return { outcome: 'unknown', status: 'Outcome Unknown', message: 'Connection interrupted; reconcile provider status before retry.' };
    if (scenario === 'provider-rejection' || invoice.demoScenario === 'provider-rejection') return { outcome: 'rejected', status: 'Rejected', message: 'Receiver business validation rejected the invoice.' };
    return { outcome: 'success', status: 'Submitted', providerReference: `PP-${invoice.invoiceNumber}-${Date.now().toString().slice(-6)}` };
  }
  async getTransmissionStatus(record) {
    if (record.status === 'Submitted') return { status: 'Delivered', deliveryStatus: 'Acknowledged' };
    if (record.status === 'Outcome Unknown') return { status: 'Submitted', deliveryStatus: 'Pending reconciliation' };
    return { status: record.status, deliveryStatus: record.deliveryStatus };
  }
  async receiveSupplierInvoices() { return { outcome: 'success', invoices: [] }; }
  async getMessageDetails(reference) { return { reference, state: 'Demonstration message' }; }
}
